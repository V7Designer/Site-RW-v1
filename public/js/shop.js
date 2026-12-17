/* Loja: produto, carrinho, checkout e confirmação. O preço final é sempre recalculado no servidor. */
(function () {
  'use strict';
  var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var money = function (c) { return BRL.format((c || 0) / 100); };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'class') el.className = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  function loadCart() { try { var a = JSON.parse(localStorage.getItem('rwcart') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function saveCart(a) { try { localStorage.setItem('rwcart', JSON.stringify(a)); } catch (e) { /* sem armazenamento */ } window.dispatchEvent(new Event('cart:change')); }

  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Erro. Tente novamente.'); return j; }); });
  }

  /* ---------- página do produto ---------- */
  var buy = document.getElementById('buy');
  if (buy) {
    var main = document.getElementById('gmain');
    document.querySelectorAll('.gthumb').forEach(function (b) {
      b.addEventListener('click', function () {
        if (main) main.src = b.getAttribute('data-src');
        document.querySelectorAll('.gthumb').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      });
    });
    var qty = document.getElementById('qty'); var max = parseInt(buy.dataset.max, 10) || 10;
    var clamp = function () { var v = parseInt(qty.value, 10) || 1; qty.value = Math.min(Math.max(v, 1), max); };
    document.getElementById('qminus').addEventListener('click', function () { qty.value = (parseInt(qty.value, 10) || 1) - 1; clamp(); });
    document.getElementById('qplus').addEventListener('click', function () { qty.value = (parseInt(qty.value, 10) || 1) + 1; clamp(); });
    qty.addEventListener('change', clamp);
    document.getElementById('addcart').addEventListener('click', function () {
      var err = document.getElementById('buyerr'); clamp();
      var radios = buy.querySelectorAll('input[name=size]');
      var size = '';
      if (radios.length) {
        var sel = buy.querySelector('input[name=size]:checked');
        if (!sel) { err.textContent = 'Escolha o tamanho.'; err.hidden = false; return; }
        size = sel.value;
      }
      err.hidden = true;
      var cart = loadCart(); var id = parseInt(buy.dataset.id, 10); var q = parseInt(qty.value, 10);
      var hit = cart.filter(function (i) { return i.id === id && (i.v || '') === size; })[0];
      if (hit) hit.q = Math.min(hit.q + q, max); else cart.push({ id: id, v: size, q: q });
      saveCart(cart);
      window.location.href = '/carrinho';
    });
  }

  /* ---------- carrinho ---------- */
  var cartEl = document.getElementById('cart');
  if (cartEl) {
    var drawCart = function () {
      var cart = loadCart();
      cartEl.textContent = '';
      if (!cart.length) {
        cartEl.appendChild(h('div', { class: 'empty' }, [h('p', { text: 'Seu carrinho está vazio.' }), h('a', { class: 'btn', href: '/loja', text: 'Ver a loja' })]));
        return;
      }
      post('/api/shop/quote', { items: cart }).then(function (q) {
        cartEl.textContent = '';
        var list = h('div', { class: 'cart-list' });
        q.lines.forEach(function (l) {
          var item = cart.filter(function (i) { return i.id === l.productId && (i.v || '') === l.variant; })[0];
          var set = function (n) { if (n < 1) { cart = cart.filter(function (i) { return i !== item; }); } else item.q = n; saveCart(cart); drawCart(); };
          list.appendChild(h('div', { class: 'cline' }, [
            l.image ? h('img', { src: l.image, alt: '', loading: 'lazy' }) : h('div', { class: 'card__ph' }),
            h('div', {}, [h('h3', { text: l.name }), l.variant ? h('small', { text: 'Tamanho: ' + l.variant }) : null, h('div', {}, [h('small', { text: money(l.unit) + ' cada' })])]),
            h('div', { class: 'cline__side' }, [
              h('b', { text: money(l.total) }),
              h('div', { class: 'qty' }, [h('button', { type: 'button', 'aria-label': 'Diminuir', text: '−', onclick: function () { set(l.qty - 1); } }), h('input', { type: 'number', value: String(l.qty), min: '1', 'aria-label': 'Quantidade', onchange: function (e) { set(parseInt(e.target.value, 10) || 1); } }), h('button', { type: 'button', 'aria-label': 'Aumentar', text: '+', onclick: function () { set(l.qty + 1); } })]),
              h('button', { class: 'linkbtn', type: 'button', text: 'Remover', onclick: function () { set(0); } })
            ])
          ]));
        });
        // itens indisponíveis: oferece remover
        var side = h('aside', { class: 'summary' }, [h('h3', { text: 'Resumo' }), h('div', { class: 'sumrow' }, [h('span', { text: 'Subtotal' }), h('b', { text: money(q.subtotal) })]), h('p', { class: 'note', text: 'Frete e cupom são calculados na próxima etapa.' })]);
        if (q.errors.length) {
          var box = h('p', { class: 'notice' }, [q.errors.join(' ')]);
          side.appendChild(box);
        }
        var go = h('a', { class: 'btn' + (q.ok ? '' : ' btn--ghost'), href: q.ok ? '/checkout' : '#', text: 'Finalizar compra' });
        if (!q.ok) go.addEventListener('click', function (e) { e.preventDefault(); });
        side.appendChild(go);
        side.appendChild(h('p', { class: 'center' }, [h('a', { class: 'linkbtn', href: '/loja', text: 'Continuar comprando' })]));
        cartEl.appendChild(h('div', { class: 'cart-grid' }, [list, side]));
      }).catch(function (e) { cartEl.textContent = ''; cartEl.appendChild(h('p', { class: 'notice', text: e.message })); });
    };
    drawCart();
  }

  /* ---------- checkout ---------- */
  var co = document.getElementById('checkout');
  if (co) {
    var form = document.getElementById('coform');
    var sum = document.getElementById('sumbody');
    var errEl = document.getElementById('co-err');
    var cpInput = document.getElementById('coupon');
    var cpMsg = document.getElementById('couponmsg');
    var uf = document.getElementById('a-uf');
    var applied = '';
    var last = null;
    var pickup = function () { var r = form.querySelector('input[name=delivery]:checked'); return !!r && r.value === 'pickup'; };

    var showErr = function (m) { errEl.textContent = m; errEl.hidden = !m; if (m) errEl.scrollIntoView({ block: 'center', behavior: 'smooth' }); };

    var requote = function () {
      var cart = loadCart();
      if (!cart.length) { window.location.href = '/carrinho'; return; }
      post('/api/shop/quote', { items: cart, uf: uf.value, coupon: applied, delivery: pickup() ? 'pickup' : 'ship' }).then(function (q) {
        last = q; sum.textContent = '';
        q.lines.forEach(function (l) { sum.appendChild(h('div', { class: 'sumrow' }, [h('span', { text: l.qty + '× ' + l.name + (l.variant ? ' (' + l.variant + ')' : '') }), h('span', { text: money(l.total) })])); });
        sum.appendChild(h('div', { class: 'sumrow' }, [h('span', { text: 'Subtotal' }), h('span', { text: money(q.subtotal) })]));
        if (q.discount) sum.appendChild(h('div', { class: 'sumrow sumrow--disc' }, [h('span', { text: 'Cupom ' + q.coupon.code }), h('span', { text: '− ' + money(q.discount) })]));
        sum.appendChild(h('div', { class: 'sumrow' }, [h('span', { text: q.shippingLabel }), h('span', { text: q.shipping === null ? 'escolha o estado' : (q.shipping === 0 ? 'Grátis' : money(q.shipping)) })]));
        sum.appendChild(h('div', { class: 'sumrow sumrow--total' }, [h('span', { text: 'Total' }), h('span', { text: money(q.total) })]));
        if (q.errors.length) sum.appendChild(h('p', { class: 'notice', text: q.errors.join(' ') }));
        cpMsg.hidden = true;
        if (applied) {
          cpMsg.hidden = false;
          cpMsg.textContent = q.couponError ? q.couponError : 'Cupom aplicado!';
          if (q.couponError) applied = '';
        }
      }).catch(function (e) { sum.textContent = e.message; });
    };

    document.getElementById('applycoupon').addEventListener('click', function () { applied = cpInput.value.trim(); if (!applied) { cpMsg.hidden = true; } requote(); });
    uf.addEventListener('change', requote);
    form.querySelectorAll('input[name=delivery]').forEach(function (r) {
      r.addEventListener('change', function () { document.getElementById('addr').hidden = pickup(); requote(); });
    });
    document.getElementById('a-cep').addEventListener('input', function (e) {
      var d = e.target.value.replace(/\D/g, '').slice(0, 8);
      e.target.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault(); showErr('');
      var g = function (n) { return (form.elements[n] && form.elements[n].value || '').trim(); };
      if (last && !last.ok) return showErr(last.errors[0]);
      var btn = document.getElementById('pay');
      btn.disabled = true; btn.style.opacity = '.6';
      post('/api/shop/checkout', {
        items: loadCart(), coupon: applied, delivery: pickup() ? 'pickup' : 'ship', acceptTerms: form.elements.acceptTerms.checked,
        name: g('name'), email: g('email'), phone: g('phone'), site: g('site'),
        address: { cep: g('cep'), street: g('street'), number: g('number'), complement: g('complement'), district: g('district'), city: g('city'), uf: g('uf') }
      }).then(function (r) { window.location.href = r.url; })
        .catch(function (err) { showErr(err.message); btn.disabled = false; btn.style.opacity = ''; });
    });
    requote();
  }

  /* ---------- confirmação ---------- */
  var ok = document.getElementById('ok');
  if (ok) {
    var s = new URLSearchParams(location.search).get('s');
    var msg = document.getElementById('okmsg');
    try { localStorage.removeItem('rwcart'); } catch (e) { /* ok */ }
    window.dispatchEvent(new Event('cart:change'));
    var tries = 0;
    var poll = function () {
      if (!s) return;
      fetch('/api/shop/order?s=' + encodeURIComponent(s)).then(function (r) { return r.ok ? r.json() : null; }).then(function (o) {
        if (!o) return;
        if (o.status === 'paid' || o.status === 'shipped' || o.status === 'delivered') msg.textContent = 'Pagamento confirmado! Seu pedido é o RW-' + o.number + '. Enviaremos os detalhes por e-mail e WhatsApp.';
        else if (o.status === 'canceled') msg.textContent = 'O pagamento do pedido RW-' + o.number + ' não foi concluído. Você pode tentar de novo pela loja.';
        else { msg.textContent = 'Pedido RW-' + o.number + ' recebido. Estamos aguardando a confirmação do pagamento (Pix pode levar alguns instantes).'; if (++tries < 8) setTimeout(poll, 3000); }
      }).catch(function () {});
    };
    poll();
  }
})();
