/* RW E-SPORTS: scripts leves, sem bibliotecas.
   Desempenho: só transform/opacity, 1 listener de scroll passivo com requestAnimationFrame,
   e nada de animação roda enquanto o hero está fora da tela. */
(function () {
  'use strict';
  var doc = document.documentElement;
  doc.classList.add('js');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nav = document.getElementById('nav');
  var menu = document.getElementById('menu');
  var toggle = document.getElementById('toggle');

  function store(fn) { try { return fn(); } catch (e) { return null; } }

  /* ----- menu de celular ----- */
  function setMenu(open) {
    menu.classList.toggle('is-open', open);
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  }
  if (toggle && menu) {
    toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('is-open')); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  /* ----- faixa de oferta ----- */
  var bar = document.getElementById('offerbar');
  if (bar) {
    var key = bar.getAttribute('data-id');
    if (store(function () { return localStorage.getItem('rwoffer'); }) === key) { bar.remove(); document.body.classList.remove('has-offer'); }
    else document.getElementById('offerclose').addEventListener('click', function () {
      store(function () { localStorage.setItem('rwoffer', key); });
      bar.remove(); document.body.classList.remove('has-offer');
    });
  }

  /* ----- contador do carrinho ----- */
  function cartCount() {
    var n = 0;
    var raw = store(function () { return JSON.parse(localStorage.getItem('rwcart') || '[]'); }) || [];
    raw.forEach(function (i) { n += parseInt(i.q, 10) || 0; });
    var el = document.getElementById('cartCount');
    if (el) { el.textContent = n > 99 ? '99+' : String(n); el.hidden = n === 0; }
  }
  cartCount();
  window.addEventListener('storage', cartCount);
  window.addEventListener('cart:change', cartCount);

  /* ----- aparecer ao rolar ----- */
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  /* ----- link ativo (só na página inicial) ----- */
  var hero = document.getElementById('inicio');
  if (hero && menu && 'IntersectionObserver' in window) {
    var links = {};
    menu.querySelectorAll('a[href]').forEach(function (a) {
      var m = /^\/?#(.+)$/.exec(a.getAttribute('href'));
      if (m) links[m[1]] = a;
    });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && links[en.target.id]) {
          Object.keys(links).forEach(function (k) { links[k].classList.remove('is-active'); });
          links[en.target.id].classList.add('is-active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main section[id]').forEach(function (s) { spy.observe(s); });
  }

  /* ----- formulário de contato: salva a mensagem e abre o WhatsApp ----- */
  var form = document.getElementById('form');
  if (form) {
    var err = document.getElementById('f-err');
    var nome = document.getElementById('f-nome');
    var msg = document.getElementById('f-msg');
    var count = document.getElementById('f-count');
    msg.addEventListener('input', function () { count.textContent = msg.value.length + ' / 600'; });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var n = nome.value.trim(), m = msg.value.trim();
      nome.classList.toggle('is-bad', !n);
      msg.classList.toggle('is-bad', !m);
      if (!n || !m) {
        err.textContent = 'Preencha seu nome e a mensagem para continuar.';
        err.hidden = false;
        (!n ? nome : msg).focus();
        return;
      }
      err.hidden = true;
      var subject = (form.elements.assunto && form.elements.assunto.value) || '';
      var text = (form.dataset.greeting || '') + ' Meu nome é ' + n + '.\nAssunto: ' + subject + '\n\n' + m;
      var url = 'https://wa.me/' + form.dataset.wa + '?text=' + encodeURIComponent(text);
      try {
        fetch('/api/contact', {
          method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: n, subject: subject, text: m, site: (document.getElementById('f-site') || {}).value || '' })
        }).catch(function () {});
      } catch (x) { /* o WhatsApp abre de qualquer forma */ }
      var w = window.open(url, '_blank', 'noopener');
      if (!w) window.location.href = url;
    });
  }

  /* ----- scroll: menu sólido + parallax do hero ----- */
  var ticking = false, heroVisible = true, y = 0, solid = false;
  var bg = hero && hero.querySelector('[data-layer="bg"]');
  var logoBox = hero && hero.querySelector('[data-layer="logo"]');
  var text = hero && hero.querySelector('[data-layer="text"]');
  var hint = hero && hero.querySelector('[data-layer="hint"]');

  function frame() {
    ticking = false;
    var s = y > 24;
    if (s !== solid) { solid = s; nav.classList.toggle('is-solid', s); }
    if (!hero || reduce || !heroVisible) return;
    var h = hero.offsetHeight || 1;
    var p = Math.min(Math.max(y / h, 0), 1);
    bg.style.transform = 'translate3d(0,' + (p * 120).toFixed(1) + 'px,0)';
    logoBox.style.transform = 'translate3d(0,' + (p * -70).toFixed(1) + 'px,0) scale(' + (1 - p * 0.16).toFixed(3) + ') rotate(' + (p * -4).toFixed(2) + 'deg)';
    text.style.transform = 'translate3d(0,' + (p * -40).toFixed(1) + 'px,0)';
    text.style.opacity = (1 - p * 1.25).toFixed(3);
    hint.style.opacity = (1 - p * 4).toFixed(3);
  }
  function onScroll() {
    y = window.pageYOffset || doc.scrollTop;
    if (!ticking) { ticking = true; requestAnimationFrame(frame); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { heroVisible = en[0].isIntersecting; }).observe(hero);
  }
  if (!hero) nav.classList.add('is-solid');
  onScroll();
})();
