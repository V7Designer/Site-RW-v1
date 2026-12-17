// Páginas públicas, mídia e APIs da loja/contato.
const express = require('express');
const db = require('../lib/db');
const store = require('../lib/store');
const render = require('../lib/render');
const shop = require('../lib/shop');
const { ORDER_STATUS } = require('../lib/config');
const { limiter } = require('../lib/util');

const router = express.Router();
const rlQuote = limiter(90, 60 * 1000);
const rlCheckout = limiter(10, 10 * 60 * 1000);
const rlContact = limiter(6, 10 * 60 * 1000);

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const html = (res, s, status) => { res.status(status || 200).set('Cache-Control', 'no-cache').type('html').send(s); };
const baseUrl = (req) => (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

router.get('/', wrap(async (req, res) => html(res, await render.home())));
router.get('/loja', wrap(async (req, res) => html(res, await render.shopList(req.query))));
router.get('/loja/:slug', wrap(async (req, res) => { const s = await render.product(req.params.slug); s ? html(res, s) : html(res, await render.notFound(), 404); }));
router.get('/carrinho', wrap(async (req, res) => html(res, await render.cartPage())));
router.get('/checkout', wrap(async (req, res) => html(res, await render.checkoutPage())));
router.get('/pedido/sucesso', wrap(async (req, res) => html(res, await render.successPage())));
router.get('/noticias', wrap(async (req, res) => html(res, await render.newsList())));
router.get('/noticias/:slug', wrap(async (req, res) => { const s = await render.newsPost(req.params.slug); s ? html(res, s) : html(res, await render.notFound(), 404); }));
router.get('/p/:slug', wrap(async (req, res) => { const s = await render.pagePage(req.params.slug); s ? html(res, s) : html(res, await render.notFound(), 404); }));

router.get('/css/theme.css', wrap(async (req, res) => {
  const c = await store.get();
  res.set('Cache-Control', 'no-cache').type('css').send(render.themeCss(c.settings));
}));

router.get('/media/:id', wrap(async (req, res) => {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(req.params.id)) return res.status(404).end();
  const { rows } = await db.query('SELECT mime, data FROM media WHERE id = $1', [req.params.id]);
  if (!rows[0]) return res.status(404).end();
  res.set({ 'Content-Type': rows[0].mime, 'Cache-Control': 'public, max-age=31536000, immutable', ETag: `"${req.params.id}"` });
  res.send(Buffer.from(rows[0].data));
}));

router.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /checkout\nDisallow: /carrinho\nSitemap: ${baseUrl(req)}/sitemap.xml\n`));

router.get('/sitemap.xml', wrap(async (req, res) => {
  const c = await store.get(); const b = baseUrl(req);
  const urls = ['/', '/loja', '/noticias']
    .concat((c.items.product || []).filter((p) => p.active).map((p) => `/loja/${p.slug}`))
    .concat((c.items.news || []).filter((n) => n.active).map((n) => `/noticias/${n.slug}`))
    .concat((c.items.page || []).filter((p) => p.active).map((p) => `/p/${p.slug}`));
  res.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${b}${u.replace(/&/g, '&amp;')}</loc></url>`).join('')}</urlset>`);
}));

// ---------- APIs públicas ----------
const json = express.json({ limit: '50kb' });

router.post('/api/contact', json, wrap(async (req, res) => {
  const b = req.body || {};
  if (b.site) return res.json({ ok: true }); // robô preencheu o campo escondido
  if (!rlContact(req.ip)) return res.status(429).json({ error: 'Muitas mensagens. Tente mais tarde.' });
  const name = String(b.name || '').trim().slice(0, 80);
  const text = String(b.text || '').trim().slice(0, 600);
  if (!name || !text) return res.status(400).json({ error: 'Preencha nome e mensagem.' });
  await db.query('INSERT INTO messages(name, subject, text) VALUES ($1, $2, $3)', [name, String(b.subject || '').slice(0, 100), text]);
  res.json({ ok: true });
}));

router.post('/api/shop/quote', json, wrap(async (req, res) => {
  if (!rlQuote(req.ip)) return res.status(429).json({ error: 'Muitas consultas. Aguarde um instante.' });
  const b = req.body || {};
  const q = await shop.quote({ items: b.items, uf: String(b.uf || '').toUpperCase().slice(0, 2), code: b.coupon, pickup: b.delivery === 'pickup' });
  res.json(q);
}));

router.post('/api/shop/checkout', json, wrap(async (req, res) => {
  if (req.body && req.body.site) return res.status(400).json({ error: 'Pedido recusado.' });
  if (!rlCheckout(req.ip)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  try { res.json(await shop.checkout(req.body || {}, baseUrl(req))); }
  catch (e) { res.status(e.status || 500).json({ error: e.status ? e.message : 'Erro ao processar o pedido.' }); if (!e.status) console.error(e); }
}));

router.get('/api/shop/order', wrap(async (req, res) => {
  const s = String(req.query.s || '');
  if (!/^cs_[A-Za-z0-9_]{6,200}$/.test(s)) return res.status(400).json({ error: 'Pedido inválido.' });
  const { rows } = await db.query('SELECT id, status FROM orders WHERE stripe_session = $1', [s]);
  if (!rows[0]) return res.status(404).json({ error: 'Pedido não encontrado.' });
  res.json({ number: 1000 + rows[0].id, status: rows[0].status, label: ORDER_STATUS[rows[0].status] });
}));

// Webhook da Stripe: precisa do corpo "cru", por isso é montado separadamente no server.js
const webhook = wrap(async (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const st = shop.stripe();
  if (!secret || !st) return res.status(503).send('Stripe não configurada');
  let event;
  try { event = st.webhooks.constructEvent(req.body, req.headers['stripe-signature'], secret); }
  catch (e) { return res.status(400).send('Assinatura inválida'); }
  await shop.handleEvent(event);
  res.json({ received: true });
});

module.exports = { router, webhook };
