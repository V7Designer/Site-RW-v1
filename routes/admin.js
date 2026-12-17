// API do painel admin. Tudo exige login (exceto /login) e, para alterar dados, o token CSRF.
const express = require('express');
const db = require('../lib/db');
const store = require('../lib/store');
const auth = require('../lib/auth');
const shop = require('../lib/shop');
const mail = require('../lib/mail');
const { SETTINGS, ENTITIES, PERMS, ORDER_STATUS } = require('../lib/config');
const { coerceField, coerceObject, makeSlug } = require('../lib/validate');
const { slugify, token, limiter, money } = require('../lib/util');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const rlUpload = limiter(80, 10 * 60 * 1000);

router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

router.post('/login', express.json({ limit: '5kb' }), wrap(auth.login));
router.post('/logout', wrap(auth.logout));
router.use(wrap(auth.attach));

router.get('/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Não autenticado.' });
  res.json({ user: auth.publicUser(req.user), csrf: req.csrf, perms: PERMS, orderStatus: ORDER_STATUS });
});

// A partir daqui: login obrigatório.
router.use(auth.required);

// ---------- esquema (o painel monta os formulários com isto) ----------
router.get('/schema', (req, res) => {
  const settings = SETTINGS.filter((g) => auth.can(req.user, g.perm));
  const entities = {};
  for (const [k, e] of Object.entries(ENTITIES)) if (auth.can(req.user, e.perm)) entities[k] = e;
  res.json({ settings, entities });
});

router.get('/system', wrap(async (req, res) => {
  const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  res.json({
    stripeKey: !!process.env.STRIPE_SECRET_KEY, stripeWebhook: !!process.env.STRIPE_WEBHOOK_SECRET,
    stripeTest: String(process.env.STRIPE_SECRET_KEY || '').startsWith('sk_test_'),
    mail: mail.enabled(), publicUrl: base, webhookUrl: `${base}/api/stripe/webhook`
  });
}));

// ---------- painel inicial ----------
router.get('/dashboard', wrap(async (req, res) => {
  const out = {};
  if (auth.can(req.user, 'orders')) {
    const s = await db.query("SELECT status, count(*)::int AS n FROM orders GROUP BY status");
    out.orders = Object.fromEntries(s.rows.map((r) => [r.status, r.n]));
    const r = await db.query("SELECT coalesce(sum(total),0)::int AS t, count(*)::int AS n FROM orders WHERE status IN ('paid','shipped','delivered') AND paid_at > now() - interval '30 days'");
    out.revenue30 = r.rows[0].t; out.paid30 = r.rows[0].n;
  }
  if (auth.can(req.user, 'shop')) {
    const c = await store.get();
    out.lowStock = (c.items.product || []).filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, stock: shop.stockOf(p) })).filter((p) => p.stock !== null && p.stock <= 3);
  }
  if (auth.can(req.user, 'messages')) {
    const r = await db.query('SELECT count(*)::int AS n FROM messages WHERE handled = false');
    out.newMessages = r.rows[0].n;
  }
  res.json(out);
}));

// ---------- textos do site ----------
router.get('/settings', wrap(async (req, res) => {
  const c = await store.get();
  const values = {};
  for (const g of SETTINGS) if (auth.can(req.user, g.perm)) for (const f of g.fields) values[f.key] = c.settings[f.key];
  res.json({ values });
}));

router.put('/settings', express.json({ limit: '200kb' }), wrap(async (req, res) => {
  const input = (req.body && req.body.values) || {};
  const allowed = {};
  for (const g of SETTINGS) if (auth.can(req.user, g.perm)) for (const f of g.fields) allowed[f.key] = f;
  const out = {}; const errors = [];
  for (const [k, v] of Object.entries(input)) {
    const f = allowed[k]; if (!f) continue;
    try {
      let val = coerceField(f, v);
      if (f.type === 'text' && f.key.includes('Link')) val = String(val);
      out[k] = val;
    } catch (e) { errors.push(`${f.label}: ${e.message}`); }
  }
  if (errors.length) return res.status(400).json({ error: errors.join(' | ') });
  if (out['contact.whatsapp'] !== undefined) {
    out['contact.whatsapp'] = String(out['contact.whatsapp']).replace(/\D/g, '');
    if (out['contact.whatsapp'].length < 12) return res.status(400).json({ error: 'WhatsApp: use só números, com 55 + DDD + número (ex.: 5573981911072).' });
  }
  await store.saveSettings(out);
  const warnings = [];
  if (out['shipping.regions'] !== undefined) {
    const lines = out['shipping.regions'].split('\n').filter((l) => l.trim()).length;
    const ok = shop.parseRegions(out['shipping.regions']).length;
    if (lines !== ok) warnings.push(`${lines - ok} linha(s) de regiões de frete não foram entendidas. Use: Nome: UF, UF = 25,00`);
  }
  res.json({ ok: true, warnings });
}));

// ---------- cadastros (elenco, produtos, notícias...) ----------
function entity(req, res, next) {
  const e = ENTITIES[req.params.kind];
  if (!e) return res.status(404).json({ error: 'Cadastro desconhecido.' });
  if (!auth.can(req.user, e.perm)) return res.status(403).json({ error: 'Você não tem permissão para isso.' });
  req.entity = e; next();
}

const row = (r) => ({ id: r.id, active: r.active, sort: r.sort, createdAt: r.created_at, data: r.data });

router.get('/e/:kind', entity, wrap(async (req, res) => {
  const { rows } = await db.query('SELECT id, data, sort, active, created_at FROM items WHERE kind = $1 ORDER BY sort, id', [req.params.kind]);
  res.json({ items: rows.map(row) });
}));

router.get('/e/:kind/:id', entity, wrap(async (req, res) => {
  const { rows } = await db.query('SELECT id, data, sort, active, created_at FROM items WHERE kind = $1 AND id = $2', [req.params.kind, Number(req.params.id) || 0]);
  if (!rows[0]) return res.status(404).json({ error: 'Não encontrado.' });
  res.json(row(rows[0]));
}));

async function buildItem(kind, e, body, existing) {
  const { data, errors } = coerceObject(e.fields, body.data || {});
  const all = await db.query("SELECT id, data FROM items WHERE kind = $1", [kind]);
  const others = all.rows.filter((r) => !existing || r.id !== existing.id).map((r) => Object.assign({ id: r.id }, r.data));
  if (kind === 'product') {
    if (data.promoPrice != null && data.price != null && data.promoPrice >= data.price) errors.push('Preço promocional: precisa ser menor que o preço normal.');
    if (data.price != null && data.price < 50) errors.push('Preço: mínimo de R$ 0,50.');
  }
  if (kind === 'coupon') {
    data.code = String(data.code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30);
    if (!data.code) errors.push('Código: use letras e números.');
    if (others.some((x) => String(x.code).toUpperCase() === data.code)) errors.push('Já existe um cupom com esse código.');
    if (data.kind === 'percent' && data.value > 100) errors.push('Valor: a porcentagem máxima é 100.');
    data.used = existing ? (existing.data.used || 0) : 0;
  }
  if (kind === 'page') {
    data.slug = slugify(data.slug);
    if (others.some((x) => x.slug === data.slug)) errors.push('Já existe uma página com esse endereço.');
  }
  if (['news', 'product'].includes(kind)) data.slug = makeSlug(data, others, existing && existing.id);
  if (kind === 'news' && !data.publishedAt) data.publishedAt = new Date().toISOString();
  if (kind === 'team' && data.instagram) data.instagram = data.instagram.replace(/\s+/g, '');
  return { data, errors };
}

router.post('/e/:kind', entity, express.json({ limit: '300kb' }), wrap(async (req, res) => {
  const { data, errors } = await buildItem(req.params.kind, req.entity, req.body || {}, null);
  if (errors.length) return res.status(400).json({ error: errors.join(' | ') });
  const m = await db.query('SELECT coalesce(max(sort), 0) + 1 AS n FROM items WHERE kind = $1', [req.params.kind]);
  const id = await store.createItem(req.params.kind, data, m.rows[0].n, req.body.active !== false);
  res.json({ ok: true, id });
}));

router.put('/e/:kind/:id', entity, express.json({ limit: '300kb' }), wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const cur = await db.query('SELECT id, data, sort, active FROM items WHERE kind = $1 AND id = $2', [req.params.kind, id]);
  if (!cur.rows[0]) return res.status(404).json({ error: 'Não encontrado.' });
  const { data, errors } = await buildItem(req.params.kind, req.entity, req.body || {}, cur.rows[0]);
  if (errors.length) return res.status(400).json({ error: errors.join(' | ') });
  const active = req.body.active === undefined ? cur.rows[0].active : req.body.active !== false;
  await store.updateItem(req.params.kind, id, data, cur.rows[0].sort, active);
  res.json({ ok: true });
}));

router.delete('/e/:kind/:id', entity, wrap(async (req, res) => {
  await store.deleteItem(req.params.kind, Number(req.params.id) || 0);
  res.json({ ok: true });
}));

router.post('/e/:kind/reorder', entity, express.json({ limit: '20kb' }), wrap(async (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(Number).filter(Number.isInteger).slice(0, 500) : [];
  for (let i = 0; i < ids.length; i++) await db.query('UPDATE items SET sort = $3 WHERE kind = $1 AND id = $2', [req.params.kind, ids[i], i + 1]);
  store.invalidate();
  res.json({ ok: true });
}));

// ---------- imagens ----------
function sniff(b) {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.slice(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.slice(0, 4).toString() === 'GIF8') return 'image/gif';
  return null;
}

router.post('/media', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], limit: '6mb' }), wrap(async (req, res) => {
  if (!rlUpload(String(req.user.id))) return res.status(429).json({ error: 'Muitos envios. Aguarde um pouco.' });
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'Envie uma imagem JPG, PNG ou WebP de até 6 MB.' });
  const mime = sniff(buf);
  if (!mime) return res.status(400).json({ error: 'Arquivo não reconhecido como imagem.' });
  const id = token(12);
  await db.query('INSERT INTO media(id, mime, data) VALUES ($1, $2, $3)', [id, mime, buf]);
  res.json({ url: `/media/${id}` });
}));

// ---------- pedidos ----------
router.get('/orders', auth.perm('orders'), wrap(async (req, res) => {
  const st = String(req.query.status || '');
  const { rows } = await db.query(
    `SELECT id, status, customer, total, created_at, paid_at, flags FROM orders ${ORDER_STATUS[st] ? 'WHERE status = $1' : ''} ORDER BY id DESC LIMIT 300`,
    ORDER_STATUS[st] ? [st] : []);
  res.json({ orders: rows.map((o) => ({ id: o.id, number: 1000 + o.id, status: o.status, name: o.customer.name, total: o.total, createdAt: o.created_at, paidAt: o.paid_at, flags: o.flags })) });
}));

router.get('/orders/:id', auth.perm('orders'), wrap(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM orders WHERE id = $1', [Number(req.params.id) || 0]);
  if (!rows[0]) return res.status(404).json({ error: 'Pedido não encontrado.' });
  const o = rows[0];
  res.json({ id: o.id, number: 1000 + o.id, status: o.status, customer: o.customer, address: o.address, lines: o.lines, subtotal: o.subtotal, discount: o.discount, shipping: o.shipping, total: o.total, coupon: o.coupon, tracking: o.tracking, notes: o.notes, flags: o.flags, createdAt: o.created_at, paidAt: o.paid_at, stripe: o.stripe_session });
}));

router.put('/orders/:id', auth.perm('orders'), express.json({ limit: '20kb' }), wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const b = req.body || {};
  const cur = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
  if (!cur.rows[0]) return res.status(404).json({ error: 'Pedido não encontrado.' });
  const status = ORDER_STATUS[b.status] ? b.status : cur.rows[0].status;
  const tracking = String(b.tracking || '').trim().slice(0, 60);
  const notes = String(b.notes || '').slice(0, 2000);
  await db.query('UPDATE orders SET status = $2, tracking = $3, notes = $4, updated_at = now() WHERE id = $1', [id, status, tracking || null, notes || null]);
  if (status === 'shipped' && cur.rows[0].status !== 'shipped') shop.notifyShipped(Object.assign({}, cur.rows[0], { tracking })).catch(() => {});
  res.json({ ok: true });
}));

// ---------- mensagens ----------
router.get('/messages', auth.perm('messages'), wrap(async (req, res) => {
  const { rows } = await db.query('SELECT id, name, subject, text, handled, created_at FROM messages ORDER BY id DESC LIMIT 300');
  res.json({ messages: rows });
}));
router.put('/messages/:id', auth.perm('messages'), express.json({ limit: '5kb' }), wrap(async (req, res) => {
  await db.query('UPDATE messages SET handled = $2 WHERE id = $1', [Number(req.params.id) || 0, !!(req.body && req.body.handled)]);
  res.json({ ok: true });
}));
router.delete('/messages/:id', auth.perm('messages'), wrap(async (req, res) => {
  await db.query('DELETE FROM messages WHERE id = $1', [Number(req.params.id) || 0]);
  res.json({ ok: true });
}));

// ---------- minha conta e usuários ----------
router.put('/me/password', express.json({ limit: '5kb' }), wrap(async (req, res) => {
  const bcrypt = require('bcryptjs');
  const { current, next } = req.body || {};
  const err = auth.checkPassword(next);
  if (err) return res.status(400).json({ error: err });
  if (!(await bcrypt.compare(String(current || ''), req.user.password_hash))) return res.status(400).json({ error: 'A senha atual está incorreta.' });
  await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user.id, await auth.hashPassword(next)]);
  res.json({ ok: true });
}));

const validPerms = (arr) => (Array.isArray(arr) ? arr : []).filter((p) => PERMS.some((x) => x[0] === p));

router.get('/users', auth.ownerOnly, wrap(async (req, res) => {
  const { rows } = await db.query('SELECT id, email, name, owner, perms, active, created_at FROM users ORDER BY id');
  res.json({ users: rows });
}));

router.post('/users', auth.ownerOnly, express.json({ limit: '10kb' }), wrap(async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase().slice(0, 200);
  const name = String(b.name || '').trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'E-mail inválido.' });
  if (!name) return res.status(400).json({ error: 'Informe o nome.' });
  const err = auth.checkPassword(b.password); if (err) return res.status(400).json({ error: err });
  const dup = await db.query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (dup.rows[0]) return res.status(400).json({ error: 'Já existe um usuário com esse e-mail.' });
  await db.query('INSERT INTO users(email, name, password_hash, perms) VALUES ($1, $2, $3, $4)', [email, name, await auth.hashPassword(b.password), validPerms(b.perms)]);
  res.json({ ok: true });
}));

router.put('/users/:id', auth.ownerOnly, express.json({ limit: '10kb' }), wrap(async (req, res) => {
  const id = Number(req.params.id) || 0; const b = req.body || {};
  const cur = await db.query('SELECT * FROM users WHERE id = $1', [id]);
  const u = cur.rows[0];
  if (!u) return res.status(404).json({ error: 'Usuário não encontrado.' });
  if (u.owner) return res.status(400).json({ error: 'O administrador geral não pode ser alterado por aqui. Use "Minha conta" para trocar a senha.' });
  const name = String(b.name || u.name).trim().slice(0, 80);
  if (b.password) { const err = auth.checkPassword(b.password); if (err) return res.status(400).json({ error: err }); await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [id, await auth.hashPassword(b.password)]); }
  await db.query('UPDATE users SET name = $2, perms = $3, active = $4 WHERE id = $1', [id, name, validPerms(b.perms), b.active !== false]);
  if (b.active === false || b.password) await db.query('DELETE FROM sessions WHERE user_id = $1', [id]);
  res.json({ ok: true });
}));

router.delete('/users/:id', auth.ownerOnly, wrap(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const cur = await db.query('SELECT owner FROM users WHERE id = $1', [id]);
  if (!cur.rows[0]) return res.status(404).json({ error: 'Usuário não encontrado.' });
  if (cur.rows[0].owner) return res.status(400).json({ error: 'O administrador geral não pode ser removido.' });
  await db.query('DELETE FROM users WHERE id = $1', [id]);
  res.json({ ok: true });
}));

router.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Arquivo grande demais.' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dados inválidos.' });
  console.error(err);
  res.status(500).json({ error: 'Erro interno. Tente de novo.' });
});

module.exports = router;
