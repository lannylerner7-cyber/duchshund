// Admin-managed payment methods, chat sessions, socket heartbeat.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FIELDS = { paypal: ['handle'], cashapp: ['handle'], zelle: ['handle'], crypto: ['BTC', 'ETH', 'USDT', 'USDC'], ach: ['bankName', 'accountName', 'routingNumber', 'accountNumber'] };
module.exports = ({ app, verifyAdmin, dataDir, readMessages, writeMessages, readOrders, validApplicant, broadcastChat }) => {
  const file = path.join(dataDir, 'payments.json');
  const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };
  app.get('/api/payments', (req, res) => res.json({ methods: read() }));
  app.put('/api/admin/payments', verifyAdmin, (req, res) => {
    const out = {};
    for (const [id, keys] of Object.entries(FIELDS)) {
      const b = (req.body || {})[id] || {}, m = out[id] = {};
      for (const k of keys) m[k] = String(b[k] || '').trim().slice(0, 200);
      m.available = b.available === true && (id === 'crypto' ? keys.some(k => m[k]) : keys.every(k => m[k]));
    }
    fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(out, null, 2)); fs.renameSync(file + '.tmp', file);
    res.json({ methods: out });
  });
  const add = (id, sender, body) => { const all = readMessages(), m = { id: crypto.randomUUID(), sender, body, createdAt: new Date().toISOString() }; (all[id] = all[id] || []).push(m); writeMessages(all); broadcastChat(id, m); return m; };
  const isOpen = id => { const s = (readMessages()[id] || []).filter(m => m.sender === 'system').pop(); return !!s && s.body.startsWith('Chat started'); };
  const post = (id, sender, body) => { if (!isOpen(id)) add(id, 'system', 'Chat started'); return add(id, sender, body); };
  const end = (id, who) => { if (isOpen(id)) add(id, 'system', 'Chat ended by ' + who); };
  app.post('/api/orders/:trackingId/chat/end', (req, res) => { const o = validApplicant(req.params.trackingId, req.body?.email); if (!o) return res.status(403).json({ error: 'Could not verify applicant.' }); end(o.trackingId, 'applicant'); res.json({ ok: true }); });
  app.post('/api/admin/orders/:trackingId/chat/end', verifyAdmin, (req, res) => { end(req.params.trackingId.toUpperCase(), 'Personal Paws team'); res.json({ ok: true }); });
  return { post, available: id => !!read()[id]?.available };
};
