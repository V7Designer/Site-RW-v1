// RW E-SPORTS: site + painel admin + loja (Express + PostgreSQL + Stripe).
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');

const db = require('./lib/db');
const auth = require('./lib/auth');
const { seed } = require('./lib/seed');
const render = require('./lib/render');
const adminApi = require('./routes/admin');
const pub = require('./routes/public');

const app = express();
const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      styleSrcAttr: ["'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'", 'https://wa.me'],
      frameAncestors: ["'none'"],
      ...(PROD ? { upgradeInsecureRequests: [] } : {})
    }
  },
  hsts: PROD ? { maxAge: 31536000, includeSubDomains: true } : false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
  crossOriginOpenerPolicy: { policy: 'same-origin' }
}));

app.use(compression());
app.get('/healthz', (req, res) => res.type('text').send('ok'));

// Webhook da Stripe: corpo cru, antes de qualquer parser JSON.
app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), pub.webhook);

app.use('/api/admin', adminApi);

// Painel admin (página única; os dados vêm da API acima)
app.get(['/admin', '/admin/*'], (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  res.sendFile(path.join(__dirname, 'views', 'admin.html'));
});

app.use(pub.router);

app.use(express.static(path.join(__dirname, 'public'), {
  index: false,
  setHeaders(res, file) {
    if (/\.woff2$/i.test(file)) res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    else if (/\.(webp|png|jpg|svg)$/i.test(file)) res.setHeader('Cache-Control', 'public, max-age=86400');
    else res.setHeader('Cache-Control', 'no-cache');
  }
}));

app.use(async (req, res, next) => {
  try { res.status(404).type('html').send(await render.notFound()); } catch (e) { next(e); }
});

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).type('text').send('Erro interno. Tente novamente em instantes.');
});

(async () => {
  await db.init();
  await auth.ensureOwner();
  await seed();
  app.listen(PORT, () => console.log(`RW E-SPORTS no ar na porta ${PORT}`));
})().catch((e) => { console.error('Falha ao iniciar:', e.message); process.exit(1); });
