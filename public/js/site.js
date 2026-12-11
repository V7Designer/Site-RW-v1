/* RW E-SPORTS — scripts leves, sem bibliotecas.
   Regras de desempenho: só transform/opacity, 1 listener de scroll passivo
   com requestAnimationFrame, e nada roda enquanto o hero está fora da tela. */
(function () {
  'use strict';
  var doc = document.documentElement;
  doc.classList.add('js');

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nav = document.getElementById('nav');
  var menu = document.getElementById('menu');
  var toggle = document.getElementById('toggle');

  /* ----- menu de celular ----- */
  function setMenu(open) {
    menu.classList.toggle('is-open', open);
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  }
  toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('is-open')); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

  /* ----- aparecer ao rolar (IntersectionObserver) ----- */
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  /* ----- link ativo no menu ----- */
  var links = {};
  menu.querySelectorAll('a[href^="#"]').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
  if ('IntersectionObserver' in window) {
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


  /* ----- formulário: monta a mensagem e abre o WhatsApp ----- */
  var form = document.getElementById('form');
  if (form) {
    var err = document.getElementById('f-err');
    var nome = document.getElementById('f-nome');
    var count = document.getElementById('f-count');
    var msg = document.getElementById('f-msg');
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
      var text = 'Olá, RW E-SPORTS! Meu nome é ' + n + '.\nAssunto: ' + form.elements.assunto.value + '\n\n' + m;
      var url = 'https://wa.me/5573982077244?text=' + encodeURIComponent(text);
      var w = window.open(url, '_blank', 'noopener');
      if (!w) window.location.href = url;
    });
  }

  /* ----- scroll: menu sólido + parallax do hero ----- */
  var hero = document.getElementById('inicio');
  var bg = hero.querySelector('[data-layer="bg"]');
  var logoBox = hero.querySelector('[data-layer="logo"]');
  var text = hero.querySelector('[data-layer="text"]');
  var hint = hero.querySelector('[data-layer="hint"]');

  var ticking = false, heroVisible = true, y = 0, solid = false;

  function frame() {
    ticking = false;
    var s = y > 24;
    if (s !== solid) { solid = s; nav.classList.toggle('is-solid', s); }
    if (reduce || !heroVisible) return;

    var h = hero.offsetHeight || 1;
    var p = Math.min(Math.max(y / h, 0), 1);          // 0 → 1 enquanto o hero sai da tela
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

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { heroVisible = en[0].isIntersecting; }).observe(hero);
  }
  onScroll();
})();
