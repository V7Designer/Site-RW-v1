const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.disable('x-powered-by');

// Segurança: todo JS e CSS fica em arquivos próprios, então a CSP não precisa de 'unsafe-inline' em scripts.
app.use(helmet({
    contentSecurityPolicy: {
        useDefaults: false,
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'"],
            styleSrcAttr: ["'unsafe-inline'"],
            imgSrc: ["'self'", 'data:'],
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

// Fontes e imagens mudam raramente: cache longo. CSS/JS: cache curto, para atualizações chegarem rápido.
app.use(express.static(path.join(__dirname, 'public'), {
    extensions: ['html'],
    index: 'index.html',
    setHeaders(res, file) {
        // Fontes não mudam de nome: cache longo. Imagens: 1 dia. CSS/JS/HTML: sempre conferem se há versão nova.
        if (/\.woff2$/i.test(file)) res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
        else if (/\.(webp|png|jpg|svg)$/i.test(file)) res.setHeader('Cache-Control', 'public, max-age=86400');
        else res.setHeader('Cache-Control', 'no-cache');
    }
}));

app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => console.log(`RW E-SPORTS no ar: http://localhost:${PORT}`));
