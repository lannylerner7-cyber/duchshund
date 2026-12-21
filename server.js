require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const pages = require('./lib/pages');
const { alertAdmin, enabled: alertsEnabled } = require('./lib/mailer');
const zlib = require('zlib');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || '';
const ADMIN_PASSWORD_SALT = process.env.ADMIN_PASSWORD_SALT || '';
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const adminSessions = new Map();
const SESSION_TTL_MS = 8 *  60 * 60 * 1000;
if (!ADMIN_USERNAME || !ADMIN_PASSWORD_SALT || !ADMIN_PASSWORD_HASH || !SESSION_SECRET) {
  console.error('Admin credentials are not configured. Set ADMIN_USERNAME, ADMIN_PASSWORD_SALT, ADMIN_PASSWORD_HASH and SESSION_SECRET.');
  process.exit(1);
}
// The staff sign-in lives at a private, unlisted path. It is never linked from the public site.
// Set ADMIN_PATH yourself; if unset, a stable unguessable path is derived from SESSION_SECRET and printed at startup.
const RESERVED = ['api', 'assets', 'css', 'js', 'ws'];
let PORTAL = (process.env.ADMIN_PATH || '').trim();
if (!PORTAL) PORTAL = '/p-' + crypto.createHmac('sha256', SESSION_SECRET).update('portal-path').digest('hex').slice(0, 14);
PORTAL = '/' + PORTAL.replace(/^\/+|\/+$/g, '');
if (!/^\/[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/.test(PORTAL) || RESERVED.includes(PORTAL.split('/')[1])) {
  console.error('ADMIN_PATH is invalid or reserved. Use letters, digits, - . _ ~ and do not start with api, assets, css, js or ws.');
  process.exit(1);
}
// Failed-login throttle: 5 failures per IP per 15 minutes.
const loginFails = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000, LOGIN_MAX_FAILS = 5;
function loginBlocked(ip) { const r = loginFails.get(ip); if (!r) return false; if (Date.now() - r.first > LOGIN_WINDOW_MS) { loginFails.delete(ip); return false; } return r.count >= LOGIN_MAX_FAILS; }
function noteLoginFail(ip) { const r = loginFails.get(ip); if (!r || Date.now() - r.first > LOGIN_WINDOW_MS) loginFails.set(ip, { count: 1, first: Date.now() }); else r.count++; }
setInterval(() => { const now = Date.now(); for (const [k, r] of loginFails) if (now - r.first > LOGIN_WINDOW_MS) loginFails.delete(k); for (const [k, r] of adminSessions) if (r.expiresAt < now) adminSessions.delete(k); }, 5 * 60 * 1000).unref();
function safeEqual(a, b) {
  const aa = Buffer.from(String(a)); const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
// Session cookie = <random token>.<HMAC-SHA256(token, SESSION_SECRET)>.
// The token is looked up in memory; the signature means a forged or tampered
// cookie is rejected before any lookup, and rotating SESSION_SECRET invalidates all sessions.
function signToken(token) { return crypto.createHmac('sha256', SESSION_SECRET).update(token).digest('hex'); }
function sessionTokenFromCookie(header) {
  const m = String(header || '').match(/(?:^|; )lth_admin_session=([^;]+)/);
  if (!m) return null;
  const [token, sig] = decodeURIComponent(m[1]).split('.');
  if (!token || !sig || !safeEqual(sig, signToken(token))) return null;
  return token;
}
function getSession(req) {
  const token = sessionTokenFromCookie(req.headers.cookie);
  if (!token) return null;
  const record = adminSessions.get(token);
  if (!record || record.expiresAt < Date.now()) { adminSessions.delete(token); return null; }
  return record;
}
// All private records (orders, receipts, chat, listings, uploads) live under DATA_DIR,
// which is outside the static web root. Mount ONE persistent volume here.
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'orders.json');
const DOGS_FILE = path.join(DATA_DIR, 'dogs.json');
const MESSAGES_FILE = path.join(DATA_DIR, 'messages.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
// Media on a listing must be our own files (/assets/...) or an https URL: javascript:, data: and http: are refused.
const okMediaUrl = u => typeof u === 'string' && u.length <= 300 && !u.includes('..') && /^(\/?assets\/[A-Za-z0-9._\/-]+|https:\/\/[^\s"'<>]+)$/.test(u);
const cleanMedia = (list, max) => { if (!Array.isArray(list)) return null; const out = list.slice(0, max); return out.every(okMediaUrl) ? out : false; };
// Delete uploaded files that no listing references any more (called after a listing is edited or deleted).
function pruneUploads(removed) {
  const keep = new Set(readDogs().flatMap(d => [...(d.photos || []), ...(d.videos || [])]));
  for (const u of removed) {
    const m = /^\/?assets\/uploads\/(images|videos)\/([A-Za-z0-9._-]+)$/.exec(u || ''); if (!m || keep.has(u)) continue;
    const f = path.join(UPLOAD_DIR, m[1], m[2]); if (f.startsWith(UPLOAD_DIR + path.sep)) { try { fs.unlinkSync(f); } catch {} }
  }
}
// The declared MIME type is attacker-controlled; check the file's real header bytes too.
function magicOk(mime, b) {
  if (mime === 'image/jpeg') return b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
  if (mime === 'image/png') return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
  if (mime === 'image/webp') return b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP';
  if (mime === 'video/mp4') return b.subarray(4, 8).toString('latin1') === 'ftyp';
  if (mime === 'video/webm') return b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3;
  return false;
}
function readDogs() { try { if (!fs.existsSync(DOGS_FILE)) { fs.mkdirSync(DATA_DIR,{recursive:true}); fs.copyFileSync(path.join(__dirname,'seed','dogs.json'), DOGS_FILE); } const value=JSON.parse(fs.readFileSync(DOGS_FILE,'utf8')); return Array.isArray(value)?value:[]; } catch { return []; } }
function writeDogs(dogs) { fs.mkdirSync(DATA_DIR,{recursive:true}); const tmp=DOGS_FILE+'.tmp'; fs.writeFileSync(tmp,JSON.stringify(dogs,null,2)); fs.renameSync(tmp,DOGS_FILE); }

app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cache-Control', req.path.startsWith('/api/') ? 'no-store' : 'public, max-age=300');
  next();
});
app.use(cors({ origin: false }));
// Pre-compressed text assets, cached in memory for the life of the process.
const gz = new Map();
app.get(['/css/styles.css', '/js/extras.js', '/js/app.js', '/js/config.js'], (req, res, next) => {
  if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
  if (!gz.has(req.path)) gz.set(req.path, zlib.gzipSync(fs.readFileSync(path.join(__dirname, 'public', req.path))));
  res.set({ 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }).type(path.extname(req.path)).send(gz.get(req.path));
});
// ---- Search engine files. Nothing here ever mentions the private staff path. ----
const publicOrigin = req => {
  const fixed = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(fixed)) return fixed;
  const host = String(req.headers.host || '');
  return /^[A-Za-z0-9.-]+(:\d+)?$/.test(host) ? (req.protocol || 'https') + '://' + host : '';
};
app.get('/robots.txt', (req, res) => { const o = publicOrigin(req); res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /api/\n' + (o ? 'Sitemap: ' + o + '/sitemap.xml\n' : '')); });
app.get('/sitemap.xml', (req, res) => { const o = publicOrigin(req); res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>' + (o || '') + '/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n'); });
app.get(['/', '/index.html'], (req, res) => res.type('html').send(pages.publicHtml(publicOrigin(req))));
app.use(express.json({ limit: '32mb' }));
// Only files deliberately placed in /public are web-accessible. Project files,
// .env, data/, migrations/, and server source remain outside the static root.
app.use('/assets/uploads', express.static(UPLOAD_DIR, { index: false, dotfiles: 'deny', fallthrough: false, redirect: false }));
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', dotfiles: 'deny', fallthrough: true, redirect: false }));

// Private staff portal: signed-in session gets the dashboard, everyone else gets the sign-in form.
const noStore = res => { res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); };
app.get(PORTAL, (req, res) => { noStore(res); res.type('html').send(getSession(req) ? pages.staffHtml(PORTAL) : pages.loginHtml(PORTAL)); });
app.get(PORTAL + '/manifest.webmanifest', (req, res) => { noStore(res); res.type('application/manifest+json').send(pages.manifestJson(PORTAL)); });
app.get(PORTAL + '/sw.js', (req, res) => { noStore(res); res.setHeader('Service-Worker-Allowed', PORTAL); res.type('application/javascript').send(pages.workerJs(PORTAL)); });
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  if (loginBlocked(req.ip)) return res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });
  if (typeof username !== 'string' || typeof password !== 'string' || username.length > 128 || password.length > 256) return res.status(400).json({ error: 'Enter valid login details.' });
  const suppliedHash = crypto.scryptSync(password, Buffer.from(ADMIN_PASSWORD_SALT, 'hex'), 64).toString('hex');
  if (!safeEqual(username, ADMIN_USERNAME) || !safeEqual(suppliedHash, ADMIN_PASSWORD_HASH)) { noteLoginFail(req.ip); return res.status(401).json({ error: 'Incorrect username or password.' }); }
  loginFails.delete(req.ip);
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
  res.setHeader('Set-Cookie', `lth_admin_session=${token}.${signToken(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  res.json({ ok: true });
});
app.get('/api/admin/session', (req, res) => res.json({ authenticated: Boolean(getSession(req)) }));
app.post('/api/admin/logout', (req, res) => {
  const token = sessionTokenFromCookie(req.headers.cookie);
  if (token) adminSessions.delete(token);
  res.setHeader('Set-Cookie', 'lth_admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  res.json({ ok: true });
});

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

function readOrders() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Error reading orders.json:', err);
    return [];
  }
}

function writeOrders(orders) {
  ensureDataFile();
  const tmpFile = DATA_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(orders, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}


function readMessages(){try{return JSON.parse(fs.readFileSync(MESSAGES_FILE,'utf8'))||{}}catch{return {}}}
function writeMessages(v){fs.mkdirSync(DATA_DIR,{recursive:true});const t=MESSAGES_FILE+'.tmp';fs.writeFileSync(t,JSON.stringify(v,null,2));fs.renameSync(t,MESSAGES_FILE)}
function validApplicant(trackingId,email){const o=readOrders().find(x=>(x.trackingId||'').toUpperCase()===String(trackingId||'').toUpperCase());return o && String(o.applicant?.email||'').trim().toLowerCase()===String(email||'').trim().toLowerCase()?o:null}
function broadcastChat(trackingId,message){for(const client of wss.clients){if(client.readyState===WebSocket.OPEN && (client.isAdmin || client.trackingId===trackingId))client.send(JSON.stringify({type:'message',trackingId,message}))}}
function broadcastAdmin(payload){for(const client of wss.clients){if(client.readyState===WebSocket.OPEN&&client.isAdmin)client.send(JSON.stringify(payload))}}

function verifyAdmin(req, res, next) {
  if (!getSession(req)) return res.status(401).json({ error: 'Admin login required.' });
  next();
}

const extras = require('./lib/extras')({ app, verifyAdmin, dataDir: DATA_DIR, readMessages, writeMessages, readOrders, validApplicant, broadcastChat });

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'personal-paws-rehoming',
    adminLoginRequired: true,
    timestamp: new Date().toISOString()
  });
});

// List all orders (Admin)
app.get('/api/orders', verifyAdmin, (req, res) => {
  const orders = readOrders().sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ orders });
});

// Track a specific order by Tracking ID (Public)
app.get('/api/orders/:trackingId', (req, res) => {
  const target = (req.params.trackingId || '').trim().toUpperCase();
  const orders = readOrders();
  const found = orders.find((o) => (o.trackingId || '').toUpperCase() === target);
  if (!found) {
    return res.status(404).json({ error: 'Order tracking number not found.' });
  }
  const publicOrder = {
    trackingId: found.trackingId, createdAt: found.createdAt, updatedAt: found.updatedAt,
    applicationStatus: found.applicationStatus, paymentStatus: found.paymentStatus,
    puppies: found.puppies, totalFee: found.totalFee,
    adminDecision: { applicationNote: found.adminDecision?.applicationNote || '', paymentDeclineReason: found.adminDecision?.paymentDeclineReason || '', pickupName: found.paymentStatus === 'received' ? (found.adminDecision?.pickupName || '') : '', pickupAddress: found.paymentStatus === 'received' ? (found.adminDecision?.pickupAddress || '') : '', pickupPhone: found.paymentStatus === 'received' ? (found.adminDecision?.pickupPhone || '') : '', pickupNotes: found.paymentStatus === 'received' ? (found.adminDecision?.pickupNotes || '') : '' },
    payment: { receiptName: found.payment?.receiptName || '', receiptType: found.payment?.receiptType || '', submittedAt: found.payment?.submittedAt || '' }
  };
  res.json({ order: publicOrder });
});

// Create a new adoption order + payment receipt
app.post('/api/orders', (req, res) => {
  const payload = req.body || {};
  if (!payload.trackingId || !payload.applicant || !payload.applicant.fullName) {
    return res.status(400).json({ error: 'Missing required adoption application fields.' });
  }
  if (!extras.available(payload.payment?.method)) return res.status(400).json({ error: 'That payment method is currently unavailable.' });
  const orders = readOrders();
  const now = new Date().toISOString();
  const record = {
    trackingId: String(payload.trackingId).trim().toUpperCase(),
    createdAt: payload.createdAt || now,
    updatedAt: now,
    applicationStatus: 'pending',
    paymentStatus: 'pending',
    puppies: Array.isArray(payload.puppies) ? payload.puppies : [],
    totalFee: Number(payload.totalFee) || 0,
    location: payload.location || {},
    applicant: payload.applicant,
    payment: payload.payment || {},
    adminDecision: {
      applicationNote: '',
      pickupName: '',
      pickupAddress: '',
      pickupPhone: '',
      pickupNotes: '',
      paymentDeclineReason: '',
      decidedAt: ''
    }
  };

  const existingIdx = orders.findIndex(
    (o) => (o.trackingId || '').toUpperCase() === record.trackingId
  );
  if (existingIdx >= 0) {
    return res.status(409).json({ error: 'That tracking number already exists.' });
  }
  orders.unshift(record);
  writeOrders(orders);
  broadcastAdmin({type:'new_application',trackingId:record.trackingId,createdAt:record.createdAt});
  alertAdmin('New adoption application ' + record.trackingId, `Applicant: ${record.applicant.fullName}\nEmail: ${record.applicant.email || '-'}\nPhone: ${record.applicant.phone || '-'}\nTracking: ${record.trackingId}\n\nSign in to the staff panel to review.`);
  res.status(201).json({ order: record });
});

// Admin Decision Endpoint (Approve/Decline Application, Payment Received/Declined)
app.patch('/api/orders/:trackingId/decision', verifyAdmin, (req, res) => {
  const target = (req.params.trackingId || '').trim().toUpperCase();
  const { action, reason, pickupName, pickupAddress, pickupPhone, pickupNotes } = req.body || {};
  const orders = readOrders();
  const idx = orders.findIndex((o) => (o.trackingId || '').toUpperCase() === target);

  if (idx === -1) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const order = orders[idx];
  const now = new Date().toISOString();
  order.adminDecision = order.adminDecision || {};

  if (action === 'approve_application') {
    order.applicationStatus = 'approved';
    order.adminDecision.applicationNote = reason || 'Application reviewed and approved.';
  } else if (action === 'decline_application') {
    if (!reason || !reason.trim()) {
      return res.status(400).json({ error: 'A decline reason is required.' });
    }
    order.applicationStatus = 'declined';
    order.adminDecision.applicationNote = reason.trim();
  } else if (action === 'payment_received') {
    if (!pickupName || !pickupAddress || !pickupPhone) {
      return res.status(400).json({
        error: 'Pickup Contact Name, Pickup Address, and Pickup Phone Number are required.'
      });
    }
    const mine = new Set((order.puppies || []).map(p => p.id));
    if (orders.some(o => o !== order && o.paymentStatus === 'received' && (o.puppies || []).some(p => mine.has(p.id)))) return res.status(409).json({ error: 'A selected dog is already sold to another applicant. Use Refund by check.' });
    order.paymentStatus = 'received';
    if (order.applicationStatus === 'pending') {
      order.applicationStatus = 'approved';
    }
    order.adminDecision.pickupName = pickupName.trim();
    order.adminDecision.pickupAddress = pickupAddress.trim();
    order.adminDecision.pickupPhone = pickupPhone.trim();
    order.adminDecision.pickupNotes = (pickupNotes || '').trim();
    order.adminDecision.paymentDeclineReason = '';
  } else if (action === 'refund_check') {
    if (!String(reason || '').trim()) return res.status(400).json({ error: 'Enter the mailed check number.' });
    order.paymentStatus = 'refunded';
    order.applicationStatus = 'declined';
    order.adminDecision.refundCheckNumber = String(reason).trim().slice(0, 40);
    order.adminDecision.applicationNote = `Your selected dog was already sold. Refund check #${order.adminDecision.refundCheckNumber} was mailed on ${now.slice(0, 10)} to the address on your application.`;
    order.adminDecision.pickupName = order.adminDecision.pickupAddress = order.adminDecision.pickupPhone = order.adminDecision.pickupNotes = '';
  } else if (action === 'payment_declined') {
    if (!reason || !reason.trim()) {
      return res.status(400).json({ error: 'A payment decline reason is required.' });
    }
    order.paymentStatus = 'declined';
    order.adminDecision.paymentDeclineReason = reason.trim();
    order.adminDecision.pickupName = '';
    order.adminDecision.pickupAddress = '';
    order.adminDecision.pickupPhone = '';
    order.adminDecision.pickupNotes = '';
  } else {
    return res.status(400).json({ error: 'Unsupported admin action.' });
  }

  // Payment confirmed: the selected dogs leave the public list (admin can republish).
  if (action === 'payment_received') { const ids = new Set((order.puppies || []).map(p => p.id)); writeDogs(readDogs().map(d => ids.has(d.id) ? { ...d, status: 'draft' } : d)); }
  order.adminDecision.decidedAt = now;
  order.updatedAt = now;
  orders[idx] = order;
  writeOrders(orders);

  res.json({ order });
});

// User re-uploads corrected payment receipt after a Payment Decline
app.patch('/api/orders/:trackingId/receipt', (req, res) => {
  const target = (req.params.trackingId || '').trim().toUpperCase();
  const { receiptName, receiptType, receiptDataUrl, referenceNote } = req.body || {};
  if (!receiptDataUrl) {
    return res.status(400).json({ error: 'Payment receipt file is required.' });
  }

  const orders = readOrders();
  const idx = orders.findIndex((o) => (o.trackingId || '').toUpperCase() === target);
  if (idx === -1) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const order = orders[idx];
  if (order.paymentStatus !== 'declined') return res.status(403).json({ error: 'A corrected receipt can only be submitted after payment has been declined.' });
  const now = new Date().toISOString();
  order.payment = {
    ...(order.payment || {}),
    receiptName: receiptName || 'corrected-receipt.png',
    receiptType: receiptType || 'image/png',
    receiptDataUrl,
    referenceNote: referenceNote !== undefined ? referenceNote : (order.payment?.referenceNote || ''),
    submittedAt: now
  };
  order.paymentStatus = 'pending';
  order.updatedAt = now;
  orders[idx] = order;
  writeOrders(orders);
  alertAdmin('Corrected receipt for ' + order.trackingId, 'A corrected payment receipt is waiting for review in the staff panel.');

  res.json({ order });
});

// Delete order (Admin)
app.delete('/api/orders/:trackingId', verifyAdmin, (req, res) => {
  const target = (req.params.trackingId || '').trim().toUpperCase();
  const orders = readOrders();
  const nextOrders = orders.filter((o) => (o.trackingId || '').toUpperCase() !== target);
  writeOrders(nextOrders);
  res.json({ deleted: true, trackingId: target });
});


// Tracking conversation: applicants authenticate with tracking number + their application email.
app.get('/api/orders/:trackingId/messages',(req,res)=>{const order=validApplicant(req.params.trackingId,req.query.email);if(!order)return res.status(403).json({error:'Tracking number and applicant email could not be verified.'});const all=readMessages();res.json({messages:all[order.trackingId]||[]})});
app.post('/api/orders/:trackingId/messages',(req,res)=>{const order=validApplicant(req.params.trackingId,req.body?.email);if(!order)return res.status(403).json({error:'Tracking number and applicant email could not be verified.'});const body=String(req.body?.message||'').trim();if(!body||body.length>2000)return res.status(400).json({error:'Message must be 1–2000 characters.'});const message=extras.post(order.trackingId,'applicant',body);alertAdmin('Applicant message on '+order.trackingId,body);res.status(201).json({message})});
app.get('/api/admin/orders/:trackingId/messages',verifyAdmin,(req,res)=>res.json({messages:readMessages()[req.params.trackingId.toUpperCase()]||[]}));
app.post('/api/admin/orders/:trackingId/messages',verifyAdmin,(req,res)=>{const id=req.params.trackingId.toUpperCase(),body=String(req.body?.message||'').trim();if(!body||body.length>2000)return res.status(400).json({error:'Message must be 1–2000 characters.'});if(!readOrders().some(o=>(o.trackingId||'').toUpperCase()===id))return res.status(404).json({error:'Order not found.'});const message=extras.post(id,'admin',body);res.status(201).json({message})});

// Dog listings and media management
app.get('/api/dogs', (req,res)=>{const all=readDogs();res.json({managed:all.length>0,dogs:all.filter(d=>d.status==='published')});});
app.get('/api/admin/dogs', verifyAdmin, (req,res)=>res.json({dogs:readDogs()}));
app.post('/api/admin/dogs', verifyAdmin, (req,res)=>{const b=req.body||{},name=String(b.name||'').trim();if(!name||name.length>80)return res.status(400).json({error:'A dog name (1–80 characters) is required.'});const ph=b.photos===undefined?[]:cleanMedia(b.photos,20),vd=b.videos===undefined?[]:cleanMedia(b.videos,10);if(!ph||!vd)return res.status(400).json({error:'Photo and video links must be files in /assets or https:// URLs.'});const dogs=readDogs(),id=String(b.id||crypto.randomUUID());if(dogs.some(d=>d.id===id))return res.status(409).json({error:'Listing already exists.'});const dog={id,name,breed:String(b.breed||'').slice(0,100),age:String(b.age||'').slice(0,80),sex:String(b.sex||'').slice(0,30),description:String(b.description||'').slice(0,3000),price:Math.max(0,Number(b.price)||0),status:['published','draft','reserved','rehomed'].includes(b.status)?b.status:'draft',photos:ph,videos:vd,updatedAt:new Date().toISOString()};dogs.unshift(dog);writeDogs(dogs);res.status(201).json({dog});});
app.put('/api/admin/dogs/:id', verifyAdmin, (req,res)=>{const dogs=readDogs(),i=dogs.findIndex(d=>d.id===req.params.id);if(i<0)return res.status(404).json({error:'Listing not found.'});const b=req.body||{},old=dogs[i],name=String(b.name??old.name).trim();if(!name||name.length>80)return res.status(400).json({error:'A valid dog name is required.'});const ph=b.photos===undefined?old.photos:cleanMedia(b.photos,20),vd=b.videos===undefined?old.videos:cleanMedia(b.videos,10);if(!ph||!vd)return res.status(400).json({error:'Photo and video links must be files in /assets or https:// URLs.'});dogs[i]={...old,name,breed:String(b.breed??old.breed).slice(0,100),age:String(b.age??old.age).slice(0,80),sex:String(b.sex??old.sex).slice(0,30),description:String(b.description??old.description).slice(0,3000),price:Math.max(0,Number(b.price??old.price)||0),status:['published','draft','reserved','rehomed'].includes(b.status)?b.status:old.status,photos:ph,videos:vd,updatedAt:new Date().toISOString()};writeDogs(dogs);pruneUploads([...(old.photos||[]),...(old.videos||[])]);res.json({dog:dogs[i]});});
app.delete('/api/admin/dogs/:id', verifyAdmin, (req,res)=>{const dogs=readDogs(),gone=dogs.find(d=>d.id===req.params.id),next=dogs.filter(d=>d.id!==req.params.id);if(!gone)return res.status(404).json({error:'Listing not found.'});writeDogs(next);pruneUploads([...(gone.photos||[]),...(gone.videos||[])]);res.json({deleted:true});});
app.post('/api/admin/media', verifyAdmin, (req,res)=>{const {fileName,mimeType,dataUrl}=req.body||{},types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/webm':'webm'};if(!types[mimeType]||typeof dataUrl!=='string'||!dataUrl.startsWith(`data:${mimeType};base64,`))return res.status(400).json({error:'Only JPG, PNG, WebP, MP4 and WebM files are accepted.'});const raw=Buffer.from(dataUrl.split(',')[1],'base64');if(!raw.length||raw.length>18*1024*1024)return res.status(413).json({error:'Each media file must be 18 MB or smaller.'});if(!magicOk(mimeType,raw))return res.status(400).json({error:'That file is not a valid '+types[mimeType].toUpperCase()+' file.'});const kind=mimeType.startsWith('video/')?'video':'image',subdir=kind==='video'?'videos':'images',targetDir=path.join(UPLOAD_DIR,subdir);fs.mkdirSync(targetDir,{recursive:true});const safe=String(fileName||'media').replace(/[^a-z0-9_-]/gi,'-').slice(0,48),file=`${Date.now()}-${crypto.randomBytes(5).toString('hex')}-${safe}.${types[mimeType]}`;fs.writeFileSync(path.join(targetDir,file),raw,{flag:'wx'});res.status(201).json({url:`/assets/uploads/${subdir}/${file}`,kind});});

// SPA fallback
// Unknown URLs get a real 404 status (so search engines do not index junk URLs) but still show the site.
app.get('*', (req, res) => {
  res.status(404).type('html').send(pages.publicHtml(publicOrigin(req)));
});
// Always answer errors as JSON so the dashboard can show a clear message (oversized upload, bad JSON, etc.).
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({ error: status === 413 ? 'That upload is too large. Keep each file under 18 MB.' : status === 400 ? 'The request could not be read.' : status === 404 ? 'Not found.' : 'Server error. Please try again.' });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
server.on('upgrade',(req,socket,head)=>{const url=new URL(req.url,'http://localhost');if(url.pathname!=='/ws'){socket.destroy();return;}const tk=sessionTokenFromCookie(req.headers.cookie),rec=tk?adminSessions.get(tk):null,admin=rec&&rec.expiresAt>Date.now()?rec:null;let order=null;if(!admin){order=validApplicant(url.searchParams.get('trackingId'),url.searchParams.get('email'));if(!order){socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');socket.destroy();return;}}wss.handleUpgrade(req,socket,head,ws=>{ws.isAdmin=Boolean(admin);ws.trackingId=order?.trackingId||null;wss.emit('connection',ws);});});
setInterval(()=>{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue}ws.alive=false;ws.ping()}},25000).unref();
wss.on('connection',ws=>{ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('error',()=>{});ws.send(JSON.stringify({type:'connected'}));});
server.listen(PORT,()=>{ensureDataFile();console.log(`Personal Paws Rehoming server running on port ${PORT}`);console.log(`Staff sign-in path: ${PORTAL}`);console.log(`Admin email alerts: ${alertsEnabled()?'ON':'OFF'}`);});
