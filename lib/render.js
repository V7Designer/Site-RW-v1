// Monta as páginas públicas (HTML) a partir do que está no banco. Todo texto passa por esc() antes de sair.
const store = require('./store');
const { SECTIONS } = require('./config');
const { esc, hl, md, money, safeUrl, fmtDate } = require('./util');
const shop = require('./shop');

const BUILD = Date.now().toString(36);
const TZ = 'America/Sao_Paulo';

const SVG = {
  ig: '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5"/><circle cx="12" cy="12" r="4.1"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  phone: '<path d="M6 3h4l2 5-2.5 1.5a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M3 4h2.5l2.2 11h10.6L20.5 7H6.2"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6"/>',
  link: '<path d="M8 12l3 3a2 2 0 0 0 3 0l5-5a2 2 0 0 0-3-3l-1.5 1.5M16 12l-3-3a2 2 0 0 0-3 0l-5 5a2 2 0 0 0 3 3l1.5-1.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>'
};
const icon = (n, cls) => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${SVG[n]}</svg>`;

const NETWORKS = [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['twitch', 'Twitch'], ['x', 'X'], ['discord', 'Discord'], ['facebook', 'Facebook']];

function igUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return safeUrl(s);
  const h = s.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(h) ? `https://www.instagram.com/${h}/` : '';
}

const inWindow = (x, now = Date.now()) => (!x.startsAt || new Date(x.startsAt).getTime() <= now) && (!x.endsAt || new Date(x.endsAt).getTime() >= now);
const sectionOn = (S, id) => S[`sections.${id}.show`] !== false;
const publishedNews = (c) => (c.items.news || []).filter((n) => n.active && (!n.publishedAt || new Date(n.publishedAt).getTime() <= Date.now()))
  .sort((a, b) => new Date(b.publishedAt || b.createdAt) - new Date(a.publishedAt || a.createdAt));

// ---------------- estrutura comum ----------------
function layout(c, o) {
  const S = c.settings;
  const base = o.home ? '' : '/';
  const name = S['brand.name'];
  const offers = (c.items.offer || []).filter((x) => x.active && x.showOnHome && inWindow(x));
  const offer = offers[0];
  const shopOn = sectionOn(S, 'loja') && S['shop.enabled'];
  const nav = [['inicio', 'Início', `${base}#inicio`], ['sobre', 'Sobre', `${base}#sobre`]];
  if (sectionOn(S, 'elenco')) nav.push(['elenco', S['sections.elenco.title'].replace(/\*/g, ''), `${base}#elenco`]);
  if (sectionOn(S, 'staff')) nav.push(['staff', 'Staff', `${base}#staff`]);
  if (sectionOn(S, 'loja')) nav.push(['loja', 'Loja', '/loja']);
  if (sectionOn(S, 'noticias')) nav.push(['noticias', 'Notícias', '/noticias']);
  const title = o.title ? `${o.title} | ${name}` : S['seo.title'];
  const desc = o.desc || S['seo.description'];
  const og = o.og || S['brand.og'];
  const css = ['site'].concat(o.css || []);
  const footPages = (c.items.page || []).filter((p) => p.active && p.inFooter);
  const socials = NETWORKS.filter(([k]) => safeUrl(S[`social.${k}`]));
  const wa = String(S['contact.whatsapp']).replace(/\D/g, '');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="${esc(S['theme.bg'])}">
${o.noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(og)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${esc(S['brand.favicon'])}">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/barlow-condensed-latin-800-italic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/barlow-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
${css.map((n) => `<link rel="stylesheet" href="/css/${n}.css?v=${BUILD}">`).join('\n')}
<link rel="stylesheet" href="/css/theme.css?v=${store.getVersion()}">
</head>
<body${offer ? ' class="has-offer"' : ''}>
<a class="skip" href="#conteudo">Ir para o conteúdo</a>
${offer ? offerBar(offer) : ''}
<header class="nav" id="nav">
  <div class="nav__in">
    <a class="nav__brand" href="${base}#inicio" aria-label="${esc(name)}, início">
      <img src="${esc(S['brand.logoNav'])}" width="40" height="40" alt="">
      <span>${esc(name).replace(/^(\S+)\s+(.*)$/, '$1 <b>$2</b>')}</span>
    </a>
    <nav class="nav__links" id="menu" aria-label="Principal">
      ${nav.map(([id, label, href]) => `<a href="${esc(href)}"${o.active === id ? ' class="is-active"' : ''}>${esc(label)}</a>`).join('\n      ')}
      <a class="btn btn--sm" href="${base}#contato">Contato</a>
    </nav>
    <div class="nav__right">
      ${shopOn ? `<a class="cart" href="/carrinho" aria-label="Carrinho de compras">${icon('cart')}<span id="cartCount" hidden>0</span></a>` : ''}
      <button class="nav__toggle" id="toggle" aria-label="Abrir menu" aria-expanded="false" aria-controls="menu"><i></i><i></i></button>
    </div>
  </div>
</header>

<main id="conteudo">
${o.body}
</main>

<footer class="foot">
  <div class="wrap foot__in">
    <div class="foot__brand">
      <a class="nav__brand" href="${base}#inicio" aria-label="${esc(name)}, início"><img src="${esc(S['brand.logoNav'])}" width="40" height="40" alt=""><span>${esc(name).replace(/^(\S+)\s+(.*)$/, '$1 <b>$2</b>')}</span></a>
      <p class="foot__slogan">${esc(S['footer.slogan'])}</p>
    </div>
    <div class="foot__col">
      <span>Contato</span>
      <a href="mailto:${esc(S['contact.email'])}">${esc(S['contact.email'])}</a>
      <a href="tel:+${esc(wa)}">${esc(S['contact.phone'])}</a>
    </div>
    <div class="foot__col">
      <span>Redes sociais</span>
      ${socials.length ? socials.map(([k, label]) => `<a class="${k === 'instagram' ? 'foot__ig' : ''}" href="${esc(safeUrl(S['social.' + k]))}" target="_blank" rel="noopener noreferrer">${k === 'instagram' ? icon('ig') : ''}${esc(label)}</a>`).join('') : '<em>Em breve</em>'}
    </div>
    <div class="foot__col">
      <span>Explore</span>
      ${sectionOn(S, 'agenda') ? `<a href="${base}#agenda">Agenda</a>` : ''}
      ${sectionOn(S, 'conquistas') ? `<a href="${base}#conquistas">Conquistas</a>` : ''}
      ${sectionOn(S, 'parceiros') ? `<a href="${base}#parceiros">Parceiros</a>` : ''}
      ${footPages.map((p) => `<a href="/p/${esc(p.slug)}">${esc(p.title)}</a>`).join('')}
    </div>
  </div>
  ${S['footer.legal'] ? `<p class="foot__legal">${esc(S['footer.legal']).replace(/\n/g, '<br>')}</p>` : ''}
  <p class="foot__copy">${esc(S['footer.copy'])}</p>
</footer>

${S['contact.showFloat'] ? `<a class="wa" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer" aria-label="Falar no WhatsApp">${icon('chat')}</a>` : ''}
<script src="/js/site.js?v=${BUILD}" defer></script>
${(o.js || []).map((n) => `<script src="/js/${n}.js?v=${BUILD}" defer></script>`).join('\n')}
</body>
</html>`;
}

function offerBar(of) {
  const link = safeUrl(of.ctaLink);
  return `<div class="offerbar" id="offerbar" data-id="${of.id}-${esc(of.updatedKey || of.title)}">
  <p><b>Oferta</b> ${esc(of.title)}${of.text ? ' <span>' + esc(of.text) + '</span>' : ''}${of.couponCode ? ` <code>${esc(of.couponCode)}</code>` : ''}</p>
  ${link && of.ctaText ? `<a href="${esc(link)}">${esc(of.ctaText)}</a>` : ''}
  <button type="button" id="offerclose" aria-label="Fechar aviso">×</button>
</div>`;
}

const soon = (S, id, extra) => `<div class="soon reveal" style="--d:.12s">
        <img src="${esc(S['brand.logoNav'])}" width="120" height="120" loading="lazy" decoding="async" alt="">
        <span class="soon__tag">Em breve</span>
        <p>${esc(S[`sections.${id}.soon`])}</p>${extra || ''}
      </div>`;

function head(S, id, plain) {
  return `<div class="head">
        <p class="eyebrow reveal">${esc(S[`sections.${id}.eyebrow`])}</p>
        <h2 class="h2 reveal" style="--d:.08s">${plain ? esc(S[`sections.${id}.title`].replace(/\*/g, '')) : hl(S[`sections.${id}.title`])}</h2>
      </div>`;
}

function teamCard(S, m, i) {
  const ig = igUrl(m.instagram);
  const handle = String(m.instagram || '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
  return `<article class="card reveal" style="--d:${(i % 3) * 0.08}s">
        <div class="card__art">${m.image ? `<img src="${esc(m.image)}" width="540" height="720" loading="lazy" decoding="async" alt="Arte de apresentação de ${esc(m.name)}">` : `<div class="card__ph"><img src="${esc(S['brand.logoNav'])}" alt="" width="120" height="120"></div>`}</div>
        <div class="card__info">
          <div class="card__txt">
            <span class="card__role">${esc(m.role)}</span>
            <h3 class="card__name">${esc(m.name)}${m.realName ? `<small>${esc(m.realName)}</small>` : ''}</h3>
          </div>
          ${ig ? `<a class="ig" href="${esc(ig)}" target="_blank" rel="noopener noreferrer" aria-label="Instagram de ${esc(m.name)}: @${esc(handle)}" title="@${esc(handle)}">${icon('ig')}</a>` : ''}
        </div>
      </article>`;
}

function productCard(S, p) {
  const pr = shop.unitPrice(p);
  const out = shop.soldOut(p);
  const img = (p.images || [])[0];
  return `<a class="pcard reveal" href="/loja/${esc(p.slug)}">
        <div class="pcard__img">${img ? `<img src="${esc(img)}" loading="lazy" decoding="async" alt="${esc(p.name)}">` : `<div class="card__ph"><img src="${esc(S['brand.logoNav'])}" alt="" width="120" height="120"></div>`}
          ${out ? '<span class="badge badge--out">Esgotado</span>' : pr.promo ? `<span class="badge">-${pr.off}%</span>` : ''}</div>
        <div class="pcard__body">
          ${p.category ? `<span class="pcard__cat">${esc(p.category)}</span>` : ''}
          <h3>${esc(p.name)}</h3>
          <p class="price">${pr.promo ? `<s>${money(pr.old)}</s> ` : ''}<b>${money(pr.cents)}</b></p>
        </div>
      </a>`;
}

const newsCard = (n) => `<a class="ncard reveal" href="/noticias/${esc(n.slug)}">
        ${n.image ? `<div class="ncard__img"><img src="${esc(n.image)}" loading="lazy" decoding="async" alt=""></div>` : ''}
        <div class="ncard__body"><time>${esc(fmtDate(n.publishedAt || n.createdAt, { dateStyle: 'long', timeZone: TZ }))}</time><h3>${esc(n.title)}</h3>${n.excerpt ? `<p>${esc(n.excerpt)}</p>` : ''}</div>
      </a>`;

function matchRow(m) {
  const d = new Date(m.startsAt);
  const day = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', timeZone: TZ }).format(d);
  const mon = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: TZ }).format(d).replace('.', '');
  const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d);
  const link = safeUrl(m.link);
  return `<li class="match reveal">
        <div class="match__date"><b>${esc(day)}</b><span>${esc(mon)}</span></div>
        <div class="match__info"><h3>${esc(m.title)}</h3><p>${esc([m.game, m.opponent ? 'vs ' + m.opponent : '', time, m.location].filter(Boolean).join(' · '))}</p></div>
        ${m.result ? `<span class="match__res">${esc(m.result)}</span>` : (link ? `<a class="btn btn--sm" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Assistir</a>` : '')}
      </li>`;
}

// ---------------- páginas ----------------
async function home() {
  const c = await store.get(); const S = c.settings;
  const wa = String(S['contact.whatsapp']).replace(/\D/g, '');
  const heroLines = String(S['hero.title']).split('\n').filter(Boolean);
  const cta1 = safeUrl(S['hero.cta1Link']) || '#contato'; const cta2 = safeUrl(S['hero.cta2Link']) || '#sobre';
  const marq = String(S['marquee.items']).split('\n').map((x) => x.trim()).filter(Boolean);
  const marqHtml = (marq.length ? marq : [S['brand.name']]).map((t) => `<span>${esc(t)}</span><em>&#10035;</em>`).join('');
  const team = (c.items.team || []).filter((m) => m.active);
  const elenco = team.filter((m) => m.group === 'elenco');
  const staff = team.filter((m) => m.group === 'staff');
  const now = Date.now();
  const matches = (c.items.match || []).filter((m) => m.active && m.startsAt);
  const upcoming = matches.filter((m) => new Date(m.startsAt).getTime() >= now - 3 * 3600e3 && !m.result).sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)).slice(0, 6);
  const past = matches.filter((m) => m.result).sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt)).slice(0, 3);
  const products = (c.items.product || []).filter((p) => p.active);
  const feat = products.filter((p) => p.featured).concat(products.filter((p) => !p.featured)).slice(0, 4);
  const news = publishedNews(c).slice(0, 3);
  const ach = (c.items.achievement || []).filter((x) => x.active);
  const partners = (c.items.partner || []).filter((x) => x.active);
  const subjects = String(S['contact.subjects']).split('\n').map((x) => x.trim()).filter(Boolean);
  const socials = NETWORKS.filter(([k]) => safeUrl(S[`social.${k}`]));

  const body = `
  <section class="hero" id="inicio">
    <div class="hero__bg" data-layer="bg" aria-hidden="true">
      <span class="glow glow--o"></span><span class="glow glow--b"></span><span class="slash slash--1"></span><span class="slash slash--2"></span>
    </div>
    <div class="embers" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <div class="wrap hero__in">
      <div class="hero__text" data-layer="text">
        <p class="kicker"><span></span>${esc(S['hero.kicker'])}</p>
        <h1 class="title">${heroLines.map((l) => `<span class="line"><span>${hl(l)}</span></span>`).join('')}</h1>
        <p class="lead">${esc(S['hero.lead'])}</p>
        <div class="cta">
          <a class="btn" href="${esc(cta1)}">${esc(S['hero.cta1Text'])}</a>
          <a class="btn btn--ghost" href="${esc(cta2)}">${esc(S['hero.cta2Text'])}</a>
        </div>
      </div>
      <div class="hero__logo" data-layer="logo">
        <div class="hero__enter">
          <div class="hero__aura" aria-hidden="true"></div>
          <img class="logo" src="${esc(S['brand.logo'])}" width="859" height="862" alt="Logo da ${esc(S['brand.name'])}" fetchpriority="high">
        </div>
      </div>
    </div>
    <a class="scroll" href="#sobre" aria-label="Rolar para baixo" data-layer="hint"><span></span></a>
  </section>

  <div class="marquee" aria-hidden="true"><div class="marquee__track">${marqHtml}${marqHtml}</div></div>

  <section class="sec about" id="sobre">
    <div class="wrap about__grid">
      <div>
        <p class="eyebrow reveal">${esc(S['about.eyebrow'])}</p>
        <h2 class="h2 reveal" style="--d:.08s">${hl(S['about.title'])}</h2>
        ${S['about.image'] ? `<div class="shield reveal" style="--d:.2s"><img src="${esc(S['about.image'])}" width="640" height="640" loading="lazy" decoding="async" alt=""></div>` : ''}
      </div>
      <div class="about__body">
        <p class="reveal" style="--d:.12s">${esc(S['about.p1'])}</p>
        <p class="reveal" style="--d:.2s">${esc(S['about.p2'])}</p>
        <div class="mission reveal" style="--d:.28s"><span class="mission__tag">${esc(S['about.missionTag'])}</span><p>${esc(S['about.mission'])}</p></div>
      </div>
    </div>
  </section>

  ${sectionOn(S, 'elenco') ? `<section class="sec" id="elenco"><div class="wrap">${head(S, 'elenco')}
      ${elenco.length ? `<div class="cards">${elenco.map((m, i) => teamCard(S, m, i)).join('')}</div>` : soon(S, 'elenco')}
  </div></section>` : ''}

  ${sectionOn(S, 'staff') ? `<section class="sec sec--alt" id="staff"><div class="wrap">${head(S, 'staff')}
      ${staff.length ? `<div class="cards">${staff.map((m, i) => teamCard(S, m, i)).join('')}</div>` : soon(S, 'staff')}
  </div></section>` : ''}

  ${sectionOn(S, 'agenda') ? `<section class="sec" id="agenda"><div class="wrap">${head(S, 'agenda')}
      ${upcoming.length || past.length ? `<ul class="matches">${upcoming.map(matchRow).join('')}${past.map(matchRow).join('')}</ul>` : soon(S, 'agenda')}
  </div></section>` : ''}

  ${sectionOn(S, 'loja') ? `<section class="sec sec--alt" id="loja"><div class="wrap">${head(S, 'loja')}
      ${feat.length ? `<div class="pgrid">${feat.map((p) => productCard(S, p)).join('')}</div><p class="center"><a class="btn" href="/loja">Ver toda a loja</a></p>` : soon(S, 'loja')}
  </div></section>` : ''}

  ${sectionOn(S, 'noticias') ? `<section class="sec" id="noticias"><div class="wrap">${head(S, 'noticias')}
      ${news.length ? `<div class="ngrid">${news.map(newsCard).join('')}</div><p class="center"><a class="btn btn--ghost" href="/noticias">Todas as notícias</a></p>` : soon(S, 'noticias')}
  </div></section>` : ''}

  ${sectionOn(S, 'conquistas') ? `<section class="sec sec--alt" id="conquistas"><div class="wrap">${head(S, 'conquistas')}
      ${ach.length ? `<div class="agrid">${ach.map((a) => `<article class="acard reveal">${icon('trophy', 'acard__ico')}${a.when ? `<span class="acard__when">${esc(a.when)}</span>` : ''}<h3>${esc(a.title)}</h3>${a.description ? `<p>${esc(a.description)}</p>` : ''}${a.image ? `<img src="${esc(a.image)}" loading="lazy" decoding="async" alt="">` : ''}</article>`).join('')}</div>` : soon(S, 'conquistas')}
  </div></section>` : ''}

  ${sectionOn(S, 'parceiros') ? `<section class="sec" id="parceiros"><div class="wrap">${head(S, 'parceiros')}
      ${partners.length ? `<div class="partners">${partners.map((p) => { const u = safeUrl(p.url); const inner = p.logo ? `<img src="${esc(p.logo)}" loading="lazy" decoding="async" alt="${esc(p.name)}">` : `<span>${esc(p.name)}</span>`; return u ? `<a class="partner reveal" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(p.name)}">${inner}</a>` : `<div class="partner reveal" title="${esc(p.name)}">${inner}</div>`; }).join('')}</div><p class="center"><a class="btn btn--sm" href="#contato">Seja parceiro</a></p>` : soon(S, 'parceiros', '<a class="btn btn--sm" href="#contato">Seja parceiro</a>')}
  </div></section>` : ''}

  <section class="sec sec--alt" id="contato">
    <div class="wrap contact">
      <div>
        <p class="eyebrow reveal">${esc(S['contact.eyebrow'])}</p>
        <h2 class="h2 reveal" style="--d:.08s">${hl(S['contact.title'])}</h2>
        <p class="contact__lead reveal" style="--d:.12s">${esc(S['contact.lead'])}</p>
        <ul class="channels">
          <li class="reveal" style="--d:.16s"><a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer"><i aria-hidden="true">${icon('chat')}</i><b>WhatsApp</b><span>${esc(S['contact.phone'])}</span></a></li>
          <li class="reveal" style="--d:.22s"><a href="mailto:${esc(S['contact.email'])}"><i aria-hidden="true">${icon('mail')}</i><b>E-mail</b><span>${esc(S['contact.email'])}</span></a></li>
          <li class="reveal" style="--d:.28s"><a href="tel:+${esc(wa)}"><i aria-hidden="true">${icon('phone')}</i><b>Telefone</b><span>${esc(S['contact.phone'])}</span></a></li>
          ${socials.map(([k, label], i) => `<li class="reveal" style="--d:${0.34 + i * 0.05}s"><a href="${esc(safeUrl(S['social.' + k]))}" target="_blank" rel="noopener noreferrer"><i aria-hidden="true">${k === 'instagram' ? icon('ig') : icon('link')}</i><b>${esc(label)}</b><span>Abrir perfil</span></a></li>`).join('')}
        </ul>
      </div>
      <form class="form reveal" id="form" action="https://wa.me/${esc(wa)}" method="get" target="_blank" style="--d:.14s" novalidate data-wa="${esc(wa)}" data-greeting="${esc(S['contact.greeting'])}">
        <div class="form__head">
          <span class="form__ico" aria-hidden="true">${icon('chat')}</span>
          <div><h3>${esc(S['contact.formTitle'])}</h3><p>Respondemos pelo WhatsApp.</p></div>
        </div>
        <div class="field"><label for="f-nome">Seu nome</label><input type="text" id="f-nome" name="nome" autocomplete="name" maxlength="80" placeholder="Como podemos te chamar?" required></div>
        <fieldset class="field pills"><legend>Assunto</legend>
          ${subjects.map((s, i) => `<label><input type="radio" name="assunto" value="${esc(s)}"${i === 0 ? ' checked' : ''}><span>${esc(s)}</span></label>`).join('')}
        </fieldset>
        <div class="field"><label for="f-msg">Mensagem</label><textarea id="f-msg" name="text" rows="4" maxlength="600" placeholder="Conte como podemos ajudar..." required></textarea><span class="count" id="f-count" aria-hidden="true">0 / 600</span></div>
        <input class="hp" type="text" name="site" id="f-site" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="form__err" id="f-err" role="alert" hidden></p>
        <button class="btn btn--wide" type="submit">Enviar pelo WhatsApp ${icon('arrow')}</button>
        <p class="form__note">${icon('lock')}${esc(S['contact.formNote'])}</p>
      </form>
    </div>
  </section>`;
  return layout(c, { home: true, body });
}

async function shopList(query) {
  const c = await store.get(); const S = c.settings;
  const products = (c.items.product || []).filter((p) => p.active);
  const cats = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const cat = cats.includes(query.c) ? query.c : '';
  const shown = cat ? products.filter((p) => p.category === cat) : products;
  const offers = (c.items.offer || []).filter((x) => x.active && inWindow(x));
  const body = `<section class="sec page-top"><div class="wrap">
    <div class="head"><p class="eyebrow">${esc(S['sections.loja.eyebrow'])}</p><h1 class="h2">${hl(S['sections.loja.title'])}</h1><p class="contact__lead">${esc(S['shop.lead'])}</p></div>
    ${S['shop.enabled'] ? '' : '<p class="notice">A loja está temporariamente fechada para compras.</p>'}
    ${offers.length ? `<div class="offers">${offers.map((o) => `<div class="ocard">${o.image ? `<img src="${esc(o.image)}" loading="lazy" alt="">` : ''}<div><h2>${esc(o.title)}</h2>${o.text ? `<p>${esc(o.text)}</p>` : ''}${o.couponCode ? `<p>Use o cupom <code>${esc(o.couponCode)}</code></p>` : ''}${o.endsAt ? `<small>Até ${esc(fmtDate(o.endsAt, { dateStyle: 'long', timeZone: TZ }))}</small>` : ''}</div></div>`).join('')}</div>` : ''}
    ${cats.length ? `<nav class="chips" aria-label="Categorias"><a href="/loja"${!cat ? ' class="is-on"' : ''}>Todos</a>${cats.map((x) => `<a href="/loja?c=${encodeURIComponent(x)}"${cat === x ? ' class="is-on"' : ''}>${esc(x)}</a>`).join('')}</nav>` : ''}
    ${shown.length ? `<div class="pgrid">${shown.map((p) => productCard(S, p)).join('')}</div>` : soon(S, 'loja')}
  </div></section>`;
  return layout(c, { body, title: 'Loja', css: ['shop'], active: 'loja', desc: S['shop.lead'] });
}

async function product(slug) {
  const c = await store.get(); const S = c.settings;
  const p = (c.items.product || []).find((x) => x.active && x.slug === slug);
  if (!p) return null;
  const pr = shop.unitPrice(p); const sizes = shop.parseSizes(p); const out = shop.soldOut(p);
  const imgs = p.images || [];
  const related = (c.items.product || []).filter((x) => x.active && x.id !== p.id).slice(0, 4);
  const body = `<section class="sec page-top"><div class="wrap">
    <p class="crumbs"><a href="/loja">Loja</a> / ${esc(p.name)}</p>
    <div class="pdp">
      <div class="gallery">
        <div class="gallery__main">${imgs[0] ? `<img id="gmain" src="${esc(imgs[0])}" alt="${esc(p.name)}">` : `<div class="card__ph"><img src="${esc(S['brand.logoNav'])}" alt="" width="120" height="120"></div>`}</div>
        ${imgs.length > 1 ? `<div class="gallery__thumbs">${imgs.map((u, i) => `<button type="button" class="gthumb${i === 0 ? ' is-on' : ''}" data-src="${esc(u)}" aria-label="Foto ${i + 1}"><img src="${esc(u)}" loading="lazy" alt=""></button>`).join('')}</div>` : ''}
      </div>
      <div class="pdp__info">
        ${p.category ? `<span class="pcard__cat">${esc(p.category)}</span>` : ''}
        <h1 class="pdp__name">${esc(p.name)}</h1>
        <p class="price price--lg">${pr.promo ? `<s>${money(pr.old)}</s> ` : ''}<b>${money(pr.cents)}</b>${pr.promo ? `<span class="badge badge--inline">-${pr.off}%</span>` : ''}</p>
        ${pr.promo && p.promoEnds ? `<p class="promo-end">Promoção até ${esc(fmtDate(p.promoEnds, { dateStyle: 'long', timeStyle: 'short', timeZone: TZ }))}</p>` : ''}
        <div class="prose">${md(p.description)}</div>
        ${S['shop.enabled'] && !out ? `<div id="buy" data-id="${p.id}" data-max="${Math.max(1, S['shop.maxQty'] || 10)}">
          ${sizes.length ? `<fieldset class="field pills"><legend>Tamanho</legend>${sizes.map((s) => `<label><input type="radio" name="size" value="${esc(s.name)}"${s.stock === 0 ? ' disabled' : ''}><span>${esc(s.name)}${s.stock === 0 ? ' (esgotado)' : s.stock !== null && s.stock <= 3 ? ` (restam ${s.stock})` : ''}</span></label>`).join('')}</fieldset>` : ''}
          <div class="buyrow">
            <div class="qty"><button type="button" id="qminus" aria-label="Diminuir">−</button><input id="qty" type="number" value="1" min="1" max="${Math.max(1, S['shop.maxQty'] || 10)}" inputmode="numeric" aria-label="Quantidade"><button type="button" id="qplus" aria-label="Aumentar">+</button></div>
            <button class="btn btn--wide" id="addcart" type="button">Adicionar ao carrinho</button>
          </div>
          <p class="form__err" id="buyerr" role="alert" hidden></p>
          <p class="note">${icon('lock')}Pagamento seguro pela Stripe (cartão e Pix). ${esc(S['shop.processing'])}</p>
        </div>` : `<p class="notice">${out ? 'Produto esgotado no momento.' : 'A loja está temporariamente fechada.'}</p>`}
      </div>
    </div>
    ${related.length ? `<h2 class="h3">Veja também</h2><div class="pgrid">${related.map((x) => productCard(S, x)).join('')}</div>` : ''}
  </div></section>`;
  return layout(c, { body, title: p.name, css: ['shop'], js: ['shop'], active: 'loja', og: imgs[0], desc: String(p.description || '').replace(/[#*\[\]()]/g, '').slice(0, 160) || S['shop.lead'] });
}

async function cartPage() {
  const c = await store.get();
  const body = `<section class="sec page-top"><div class="wrap">
    <h1 class="h2">Seu <span class="grad">carrinho</span></h1>
    <div id="cart" class="cart-page" data-page="cart"><p class="muted">Carregando...</p></div>
    <noscript><p class="notice">Ative o JavaScript para usar o carrinho.</p></noscript>
  </div></section>`;
  return layout(c, { body, title: 'Carrinho', css: ['shop'], js: ['shop'], active: 'loja', noindex: true });
}

async function checkoutPage() {
  const c = await store.get(); const S = c.settings;
  const { UFS } = require('./util');
  const pages = (c.items.page || []).filter((p) => p.active);
  const terms = pages.find((p) => /termos/.test(p.slug)); const troca = pages.find((p) => /troca|devol/.test(p.slug));
  const body = `<section class="sec page-top"><div class="wrap">
    <h1 class="h2">Finalizar <span class="grad">compra</span></h1>
    <div class="co" id="checkout" data-page="checkout" data-pickup="${S['shipping.pickup'] ? '1' : '0'}">
      <form class="form co__form" id="coform" novalidate>
        <h3>Seus dados</h3>
        <div class="grid2">
          <div class="field"><label for="c-name">Nome completo</label><input type="text" id="c-name" name="name" autocomplete="name" maxlength="120" required></div>
          <div class="field"><label for="c-email">E-mail</label><input type="text" inputmode="email" id="c-email" name="email" autocomplete="email" maxlength="160" required></div>
          <div class="field"><label for="c-phone">Telefone / WhatsApp</label><input type="text" inputmode="tel" id="c-phone" name="phone" autocomplete="tel" maxlength="30" placeholder="(73) 90000-0000" required></div>
        </div>
        ${S['shipping.pickup'] ? `<fieldset class="field pills"><legend>Entrega</legend><label><input type="radio" name="delivery" value="ship" checked><span>Receber em casa</span></label><label><input type="radio" name="delivery" value="pickup"><span>Retirada combinada</span></label></fieldset>` : ''}
        <div id="addr">
          <h3>Endereço de entrega</h3>
          <div class="grid2">
            <div class="field"><label for="a-cep">CEP</label><input type="text" inputmode="numeric" id="a-cep" name="cep" autocomplete="postal-code" maxlength="9" placeholder="00000-000"></div>
            <div class="field"><label for="a-uf">Estado</label><select id="a-uf" name="uf" autocomplete="address-level1"><option value="">Escolha</option>${UFS.map((u) => `<option>${u}</option>`).join('')}</select></div>
            <div class="field"><label for="a-city">Cidade</label><input type="text" id="a-city" name="city" autocomplete="address-level2" maxlength="120"></div>
            <div class="field"><label for="a-district">Bairro</label><input type="text" id="a-district" name="district" maxlength="120"></div>
            <div class="field"><label for="a-street">Rua</label><input type="text" id="a-street" name="street" autocomplete="address-line1" maxlength="120"></div>
            <div class="field"><label for="a-number">Número</label><input type="text" id="a-number" name="number" maxlength="20"></div>
            <div class="field"><label for="a-comp">Complemento (opcional)</label><input type="text" id="a-comp" name="complement" autocomplete="address-line2" maxlength="80"></div>
          </div>
          <p class="note">${esc(S['shop.deliveryNote'])}</p>
        </div>
        <label class="check"><input type="checkbox" id="c-terms" name="acceptTerms"><span>Li e aceito ${terms ? `os <a href="/p/${esc(terms.slug)}" target="_blank">termos de uso</a>` : 'os termos de uso'} e ${troca ? `a <a href="/p/${esc(troca.slug)}" target="_blank">política de troca e devolução</a>` : 'a política de troca e devolução'}.</span></label>
        <input class="hp" type="text" name="site" id="c-site" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="form__err" id="co-err" role="alert" hidden></p>
        <button class="btn btn--wide" id="pay" type="submit">Ir para o pagamento ${icon('arrow')}</button>
        <p class="form__note">${icon('lock')}Você será levado ao ambiente seguro da Stripe. Não guardamos dados do seu cartão.</p>
      </form>
      <aside class="summary" id="summary"><h3>Resumo</h3><div id="sumbody"><p class="muted">Carregando...</p></div>
        <div class="coupon"><input type="text" id="coupon" placeholder="Cupom de desconto" maxlength="40" aria-label="Cupom de desconto"><button type="button" class="btn btn--sm btn--ghost" id="applycoupon">Aplicar</button></div>
        <p class="note" id="couponmsg" hidden></p>
      </aside>
    </div>
  </div></section>`;
  return layout(c, { body, title: 'Finalizar compra', css: ['shop'], js: ['shop'], active: 'loja', noindex: true });
}

async function successPage() {
  const c = await store.get();
  const body = `<section class="sec page-top"><div class="wrap narrow"><div class="soon" id="ok" data-page="success">
    ${icon('trophy', 'soon__ico')}<span class="soon__tag">Obrigado!</span>
    <p id="okmsg">Estamos confirmando seu pagamento. Você receberá os detalhes por e-mail e WhatsApp.</p>
    <a class="btn" href="/loja">Voltar para a loja</a></div></div></section>`;
  return layout(c, { body, title: 'Pedido recebido', css: ['shop'], js: ['shop'], noindex: true });
}

async function newsList() {
  const c = await store.get(); const S = c.settings;
  const news = publishedNews(c);
  const body = `<section class="sec page-top"><div class="wrap">${head(S, 'noticias')}
    ${news.length ? `<div class="ngrid">${news.map(newsCard).join('')}</div>` : soon(S, 'noticias')}</div></section>`;
  return layout(c, { body, title: 'Notícias', css: ['shop'], active: 'noticias' });
}

async function newsPost(slug) {
  const c = await store.get();
  const n = publishedNews(c).find((x) => x.slug === slug);
  if (!n) return null;
  const body = `<article class="sec page-top"><div class="wrap narrow">
    <p class="crumbs"><a href="/noticias">Notícias</a> / ${esc(n.title)}</p>
    <time class="muted">${esc(fmtDate(n.publishedAt || n.createdAt, { dateStyle: 'long', timeZone: TZ }))}</time>
    <h1 class="h2">${esc(n.title)}</h1>
    ${n.image ? `<img class="post__img" src="${esc(n.image)}" alt="">` : ''}
    <div class="prose">${md(n.body)}</div></div></article>`;
  return layout(c, { body, title: n.title, css: ['shop'], active: 'noticias', og: n.image, desc: n.excerpt });
}

async function pagePage(slug) {
  const c = await store.get();
  const p = (c.items.page || []).find((x) => x.active && x.slug === slug);
  if (!p) return null;
  const body = `<article class="sec page-top"><div class="wrap narrow"><h1 class="h2">${esc(p.title)}</h1><div class="prose">${md(p.body)}</div></div></article>`;
  return layout(c, { body, title: p.title, css: ['shop'] });
}

async function notFound() {
  const c = await store.get();
  const body = `<section class="sec page-top"><div class="wrap narrow"><div class="soon"><span class="soon__tag">404</span><p>Página não encontrada. A caçada continua em outro lugar.</p><a class="btn" href="/">Voltar ao início</a></div></div></section>`;
  return layout(c, { body, title: 'Página não encontrada', noindex: true, css: ['shop'] });
}

function themeCss(S) {
  const v = (k) => String(S[k]).match(/^#[0-9a-fA-F]{6}$/) ? S[k] : '';
  const map = { '--orange': 'theme.orange', '--orange2': 'theme.orange2', '--blue': 'theme.blue', '--blue2': 'theme.blue2', '--bg': 'theme.bg', '--bg2': 'theme.bg2', '--text': 'theme.text' };
  return ':root{' + Object.entries(map).map(([k, s]) => (v(s) ? `${k}:${v(s)};` : '')).join('') + '}';
}

module.exports = { home, shopList, product, cartPage, checkoutPage, successPage, newsList, newsPost, pagePage, notFound, themeCss, BUILD };
