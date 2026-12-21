(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const api = async (url, opt = {}) => { const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, cache: 'no-store', ...opt }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Request failed'); return d; };
  let sock, timer;
  // One live chat at a time: reconnects with backoff and reloads history after each reconnect.
  function chat(host, id, email) {
    clearTimeout(timer); if (sock) { sock.onclose = null; sock.close(); }
    const admin = !email, base = (admin ? '/api/admin/orders/' : '/api/orders/') + encodeURIComponent(id);
    let delay = 1000;
    host.innerHTML = '<div class="chat-state" role="status">Connecting…</div><div class="chat-log"></div><button type="button" class="btn btn-secondary btn-sm">End chat</button>';
    const [state, log, endBtn] = host.children;
    const load = async () => {
      try {
        const { messages } = await api(base + '/messages' + (admin ? '' : '?email=' + encodeURIComponent(email)));
        log.innerHTML = messages.map(m => { const t = esc(new Date(m.createdAt).toLocaleString()); return m.sender === 'system' ? '<p class="chat-mark">' + esc(m.body) + ' · ' + t + '</p>' : '<div class="detail-block"><strong>' + (m.sender === 'admin' ? 'Personal Paws team' : admin ? 'Applicant' : 'You') + '</strong><p>' + esc(m.body) + '</p><small>' + t + '</small></div>'; }).join('') || '<p class="field-hint">No messages yet.</p>';
        log.scrollTop = log.scrollHeight;
      } catch (e) { log.textContent = e.message; }
    };
    const connect = () => {
      if (!host.isConnected) return;
      sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws' + (admin ? '' : '?trackingId=' + encodeURIComponent(id) + '&email=' + encodeURIComponent(email)));
      sock.onopen = () => { delay = 1000; state.textContent = 'Live'; load(); };
      sock.onmessage = e => { if (JSON.parse(e.data).trackingId === id) load(); };
      sock.onclose = () => { state.textContent = 'Reconnecting…'; timer = setTimeout(connect, delay); delay = Math.min(delay * 2, 15000); };
    };
    endBtn.onclick = () => api(base + '/chat/end', { method: 'POST', body: JSON.stringify({ email }) }).then(load).catch(e => alert(e.message));
    load(); connect();
    return load;
  }
  function adminChat(id) {
    document.getElementById('adminChatBox')?.remove();
    const box = document.createElement('div'); box.id = 'adminChatBox'; box.className = 'modal-backdrop';
    box.innerHTML = '<div class="modal-box"><div class="modal-head"><h3>Chat ' + esc(id) + '</h3><button type="button" class="btn btn-secondary btn-sm">Close</button></div><div></div><form><textarea rows="3" maxlength="2000" required style="width:100%"></textarea><button class="btn btn-primary btn-sm">Send</button></form></div>';
    document.body.appendChild(box);
    const load = chat(box.querySelector('.modal-head').nextElementSibling, id);
    box.querySelector('.modal-head button').onclick = () => { clearTimeout(timer); sock.onclose = null; sock.close(); box.remove(); };
    box.querySelector('form').onsubmit = async e => { e.preventDefault(); const t = e.target.querySelector('textarea'); try { await api('/api/admin/orders/' + encodeURIComponent(id) + '/messages', { method: 'POST', body: JSON.stringify({ message: t.value }) }); t.value = ''; load(); } catch (x) { alert(x.message); } };
  }
  const LABEL = { paypal: 'PayPal', cashapp: 'Cash App', zelle: 'Zelle', crypto: 'Crypto', ach: 'ACH bank transfer', handle: 'Receiving email / tag / phone', bankName: 'Bank name', accountName: 'Account name', routingNumber: 'Routing number', accountNumber: 'Account number' };
  const FIELDS = { paypal: ['handle'], cashapp: ['handle'], zelle: ['handle'], crypto: ['BTC', 'ETH', 'USDT', 'USDC'], ach: ['bankName', 'accountName', 'routingNumber', 'accountNumber'] };
  async function paymentAdmin() {
    const form = document.getElementById('paymentAdminForm'); if (!form) return;
    const { methods } = await api('/api/payments');
    form.innerHTML = Object.entries(FIELDS).map(([id, keys]) => '<fieldset class="pay-admin"><legend>' + LABEL[id] + '</legend><label><input type="checkbox" name="' + id + '.available"' + (methods[id]?.available ? ' checked' : '') + '> Available to applicants</label>' + keys.map(k => '<label>' + (LABEL[k] || k + ' wallet address') + '<input name="' + id + '.' + k + '" value="' + esc(methods[id]?.[k]) + '"></label>').join('') + '</fieldset>').join('') + '<button class="btn btn-primary btn-sm">Save payment details</button><p role="status"></p>';
    form.onsubmit = async e => {
      e.preventDefault(); const body = {};
      for (const el of form.querySelectorAll('input')) { const [id, k] = el.name.split('.'); (body[id] = body[id] || {})[k] = el.type === 'checkbox' ? el.checked : el.value; }
      const status = form.querySelector('[role=status]');
      try { const { methods: saved } = await api('/api/admin/payments', { method: 'PUT', body: JSON.stringify(body) }); for (const id in saved) form.querySelector('[name="' + id + '.available"]').checked = saved[id].available; status.textContent = 'Saved. A method with missing details stays unavailable.'; } catch (x) { status.textContent = x.message; }
    };
  }
  // A photo that fails to load is retried once, then replaced by the brand mark.
  document.addEventListener('error', e => { const i = e.target; if (i.tagName !== 'IMG' || i.closest('.pay-logo-badge') || i.dataset.failed === '2') return; const n = Number(i.dataset.failed || 0) + 1; i.dataset.failed = n; i.src = n === 1 ? i.src.split('?')[0] + '?retry' : '/assets/favicon.png'; }, true);
  document.addEventListener('DOMContentLoaded', () => { if (document.body.dataset.staff) paymentAdmin().catch(() => {}); });
  window.PawsExtras = { chat, adminChat };
})();
