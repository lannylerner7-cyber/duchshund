// Dependency-free SMTP admin alerts (implicit TLS on 465, STARTTLS otherwise).
const net = require('net'), tls = require('tls');
const env = k => (process.env[k] || '').trim();
const enabled = () => env('SMTP_APPLICANT_ALERTS') === 'true' && !!env('SMTP_HOST') && !!env('SMTP_FROM') && !!env('ADMIN_ALERT_EMAIL');
const clean = s => String(s).replace(/[\r\n]+/g, ' ').slice(0, 200);
const addr = s => clean((s.match(/<([^>]+)>/) || [, s])[1]).trim();

async function send(subject, text) {
  const host = env('SMTP_HOST'), port = Number(env('SMTP_PORT') || 587), secure = env('SMTP_SECURE') === 'true' || port === 465;
  const to = env('ADMIN_ALERT_EMAIL').split(',').map(s => s.trim()).filter(Boolean);
  let sock = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
  let buf = '', waiter = null, failed = null;
  const pump = () => { if (!waiter) return; const m = buf.match(/^(?:\d{3}-.*\r\n)*(\d{3}) .*\r\n/); if (m) { buf = buf.slice(m[0].length); const w = waiter; waiter = null; w.ok([Number(m[1]), m[0]]); } };
  const listen = s => { s.on('data', d => { buf += d; pump(); }); s.on('error', fail); s.on('close', () => fail(new Error('SMTP connection closed'))); s.setTimeout(15000, () => fail(new Error('SMTP timeout'))); };
  const fail = e => { failed = e; if (waiter) { const w = waiter; waiter = null; w.no(e); } sock.destroy(); };
  const read = () => new Promise((ok, no) => { if (failed) return no(failed); waiter = { ok, no }; pump(); });
  const cmd = async (line, want) => { if (line !== null) sock.write(line + '\r\n'); const [code, full] = await read(); if (!want.includes(code)) throw new Error('SMTP ' + code + ': ' + full.trim()); return full; };
  listen(sock);
  try {
    await cmd(null, [220]);
    let hello = await cmd('EHLO localhost', [250]);
    if (!secure && /STARTTLS/i.test(hello)) {
      await cmd('STARTTLS', [220]);
      sock.removeAllListeners('data'); sock.removeAllListeners('close'); sock.setTimeout(0);
      sock = tls.connect({ socket: sock, servername: host }); listen(sock);
      hello = await cmd('EHLO localhost', [250]);
    }
    if (env('SMTP_USER')) {
      if (!sock.encrypted && !['localhost', '127.0.0.1'].includes(host)) throw new Error('Refusing to send password without TLS');
      await cmd('AUTH PLAIN ' + Buffer.from('\0' + env('SMTP_USER') + '\0' + env('SMTP_PASS')).toString('base64'), [235]);
    }
    await cmd('MAIL FROM:<' + addr(env('SMTP_FROM')) + '>', [250]);
    for (const t of to) await cmd('RCPT TO:<' + addr(t) + '>', [250, 251]);
    await cmd('DATA', [354]);
    const body = Buffer.from(text).toString('base64').match(/.{1,76}/g).join('\r\n');
    await cmd(['From: ' + clean(env('SMTP_FROM')), 'To: ' + clean(to.join(', ')), 'Subject: ' + clean(subject), 'Date: ' + new Date().toUTCString(), 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', body, '.'].join('\r\n'), [250]);
    sock.write('QUIT\r\n');
  } finally { sock.end(); }
}
// Fire-and-forget: a mail failure never blocks or fails an applicant's request.
function alertAdmin(subject, text) {
  if (!enabled()) return;
  send(subject, text).catch(() => send(subject, text)).catch(e => console.error('Admin alert email failed:', e.message));
}
module.exports = { alertAdmin, send, enabled };
