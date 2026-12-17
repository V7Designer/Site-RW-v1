// Loja: preços, estoque, frete, cupons, criação do pagamento na Stripe e confirmação por webhook.
const crypto = require('crypto');
const db = require('./db');
const store = require('./store');
const mail = require('./mail');
const { esc, money, parseMoney, UFS } = require('./util');

// ---------- Stripe ----------
let client = null;
function stripe() {
  if (client) return client;
  const key = process.env.STRIPE_SECRET_KEY;
  if (db.isTest && process.env.STRIPE_STUB === '1') {
    const real = new (require('stripe'))('sk_test_placeholder');
    client = {
      webhooks: real.webhooks,
      coupons: { create: async () => ({ id: 'cp_' + crypto.randomBytes(4).toString('hex') }) },
      checkout: { sessions: { create: async (p) => { const id = 'cs_test_' + crypto.randomBytes(6).toString('hex'); client._last = p; return { id, url: 'https://checkout.stripe.test/' + id }; } } }
    };
    return client;
  }
  if (!key) return null;
  client = new (require('stripe'))(key);
  return client;
}
const stripeReady = () => !!process.env.STRIPE_SECRET_KEY || (db.isTest && process.env.STRIPE_STUB === '1');

// ---------- produtos ----------
function parseSizes(p) {
  return String(p.sizes || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /^(.*?)\s*=\s*(\d+)\s*$/.exec(l);
    return m ? { name: m[1].trim(), stock: Number(m[2]) } : { name: l, stock: null };
  });
}
const sizesToText = (arr) => arr.map((s) => (s.stock == null ? s.name : `${s.name} = ${s.stock}`)).join('\n');

function unitPrice(p, now = Date.now()) {
  const promo = p.promoPrice != null && p.promoPrice < p.price && (!p.promoEnds || new Date(p.promoEnds).getTime() > now);
  return { cents: promo ? p.promoPrice : p.price, promo, old: promo ? p.price : null, off: promo ? Math.round((1 - p.promoPrice / p.price) * 100) : 0 };
}

function stockOf(p) {
  const sz = parseSizes(p);
  if (sz.length) { const t = sz.map((s) => s.stock); return t.some((x) => x == null) ? null : t.reduce((a, b) => a + b, 0); }
  return p.stock == null ? null : p.stock;
}
const soldOut = (p) => { const s = stockOf(p); return s !== null && s <= 0; };

// ---------- frete ----------
function parseRegions(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const m = /^\s*(.*?)\s*:\s*([A-Za-z,\s]+?)\s*=\s*(.+)$/.exec(line);
    if (!m) continue;
    const ufs = m[2].toUpperCase().split(/[\s,]+/).filter((u) => UFS.includes(u));
    const cents = parseMoney(m[3]);
    if (ufs.length && cents !== null) out.push({ name: m[1], ufs, cents });
  }
  return out;
}

function shippingFor(S, uf, subtotalAfterDiscount, pickup) {
  if (pickup && S['shipping.pickup']) return { cents: 0, label: 'Retirada combinada' };
  if (!uf) return { cents: null, label: 'Informe o estado' };
  const free = S['shipping.freeOver'];
  if (free != null && subtotalAfterDiscount >= free) return { cents: 0, label: 'Frete grátis' };
  const reg = parseRegions(S['shipping.regions']).find((r) => r.ufs.includes(uf));
  return { cents: reg ? reg.cents : (S['shipping.flat'] || 0), label: 'Frete' };
}

// ---------- cupons ----------
function couponCheck(coupon, subtotal, now = Date.now()) {
  if (!coupon || !coupon.active) return 'Cupom inválido.';
  if (coupon.startsAt && new Date(coupon.startsAt).getTime() > now) return 'Este cupom ainda não começou.';
  if (coupon.endsAt && new Date(coupon.endsAt).getTime() < now) return 'Este cupom expirou.';
  if (coupon.maxUses != null && (coupon.used || 0) >= coupon.maxUses) return 'Este cupom atingiu o limite de usos.';
  if (coupon.minOrder != null && subtotal < coupon.minOrder) return `Cupom válido para pedidos a partir de ${money(coupon.minOrder)}.`;
  return null;
}
const couponDiscount = (coupon, subtotal) => Math.min(subtotal, coupon.kind === 'percent' ? Math.round(subtotal * coupon.value / 100) : Math.round(coupon.value * 100));

// ---------- cotação ----------
async function quote({ items, uf, code, pickup }) {
  const c = await store.get();
  const S = c.settings;
  const products = c.items.product || [];
  const maxQty = Math.max(1, S['shop.maxQty'] || 10);
  const lines = []; const errors = [];
  if (!S['shop.enabled']) errors.push('A loja está temporariamente fechada.');
  const list = Array.isArray(items) ? items.slice(0, 30) : [];
  if (!list.length) errors.push('Seu carrinho está vazio.');
  for (const it of list) {
    const p = products.find((x) => x.id === Number(it.id) && x.active);
    if (!p) { errors.push('Um produto do carrinho não está mais disponível.'); continue; }
    const sizes = parseSizes(p);
    let variant = ''; let stock = p.stock == null ? null : p.stock;
    if (sizes.length) {
      const v = sizes.find((s) => s.name === it.v);
      if (!v) { errors.push(`Escolha o tamanho de ${p.name}.`); continue; }
      variant = v.name; stock = v.stock;
    }
    const qty = Math.min(Math.max(parseInt(it.q, 10) || 1, 1), maxQty);
    if (stock !== null && stock <= 0) { errors.push(`${p.name}${variant ? ' (' + variant + ')' : ''} está esgotado.`); continue; }
    if (stock !== null && qty > stock) { errors.push(`Só restam ${stock} unidade(s) de ${p.name}${variant ? ' (' + variant + ')' : ''}.`); continue; }
    const price = unitPrice(p);
    lines.push({ productId: p.id, slug: p.slug, name: p.name, variant, qty, unit: price.cents, old: price.old, image: (p.images || [])[0] || '', total: price.cents * qty });
  }
  const subtotal = lines.reduce((a, l) => a + l.total, 0);
  let discount = 0; let coupon = null; let couponError = null;
  const codeNorm = String(code || '').trim().toUpperCase();
  if (codeNorm) {
    const cp = (c.items.coupon || []).find((x) => String(x.code).toUpperCase() === codeNorm);
    couponError = couponCheck(cp, subtotal);
    if (!couponError) { coupon = { code: cp.code, kind: cp.kind, value: cp.value }; discount = couponDiscount(cp, subtotal); }
  }
  const ship = shippingFor(S, uf, subtotal - discount, pickup);
  const total = subtotal - discount + (ship.cents || 0);
  return { ok: !errors.length, errors, lines, subtotal, discount, coupon, couponError, shipping: ship.cents, shippingLabel: ship.label, total, pickupAllowed: !!S['shipping.pickup'] };
}

// ---------- checkout ----------
const clean = (s, n = 120) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

async function checkout(body, baseUrl) {
  const st = stripe();
  if (!st) throw Object.assign(new Error('Pagamento ainda não configurado.'), { status: 503 });
  const pickup = body.delivery === 'pickup';
  const cust = { name: clean(body.name), email: clean(body.email, 160).toLowerCase(), phone: clean(body.phone, 30) };
  const a = body.address || {};
  const addr = { cep: clean(a.cep, 12), street: clean(a.street), number: clean(a.number, 20), complement: clean(a.complement, 80), district: clean(a.district), city: clean(a.city), uf: clean(a.uf, 2).toUpperCase() };
  const bad = (m) => Object.assign(new Error(m), { status: 400 });
  if (cust.name.length < 3) throw bad('Informe seu nome completo.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cust.email)) throw bad('Informe um e-mail válido.');
  if (cust.phone.replace(/\D/g, '').length < 10) throw bad('Informe um telefone com DDD.');
  if (!body.acceptTerms) throw bad('É preciso aceitar os termos e a política de troca.');
  if (!pickup) {
    if (!UFS.includes(addr.uf)) throw bad('Escolha o estado.');
    if (addr.cep.replace(/\D/g, '').length !== 8) throw bad('Informe o CEP com 8 números.');
    if (!addr.street || !addr.number || !addr.district || !addr.city) throw bad('Preencha o endereço completo.');
  }
  const q = await quote({ items: body.items, uf: pickup ? '' : addr.uf, code: body.coupon, pickup });
  if (!q.ok) throw bad(q.errors[0]);
  if (q.couponError) throw bad(q.couponError);
  if (q.total < 50) throw bad('O valor mínimo do pedido é R$ 0,50.');
  if (q.shipping === null) throw bad('Informe o estado para calcular o frete.');

  const ins = await db.query(
    `INSERT INTO orders(status, customer, address, lines, subtotal, discount, shipping, total, coupon)
     VALUES ('pending', $1::jsonb, $2::jsonb, $3::jsonb, $4, $5, $6, $7, $8) RETURNING id`,
    [JSON.stringify(cust), JSON.stringify(pickup ? { pickup: true } : addr), JSON.stringify(q.lines), q.subtotal, q.discount, q.shipping, q.total, q.coupon ? q.coupon.code : null]);
  const orderId = ins.rows[0].id;
  try {
    const params = {
      mode: 'payment',
      locale: 'pt-BR',
      customer_email: cust.email,
      client_reference_id: String(orderId),
      metadata: { order_id: String(orderId) },
      payment_intent_data: { description: `Pedido RW-${1000 + orderId}`, metadata: { order_id: String(orderId) } },
      line_items: q.lines.map((l) => ({
        quantity: l.qty,
        price_data: {
          currency: 'brl', unit_amount: l.unit,
          product_data: Object.assign({ name: l.variant ? `${l.name} (${l.variant})` : l.name },
            baseUrl.startsWith('https://') && l.image ? { images: [new URL(l.image, baseUrl).toString()] } : {})
        }
      })),
      shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', display_name: q.shippingLabel, fixed_amount: { amount: q.shipping, currency: 'brl' } } }],
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      success_url: `${baseUrl}/pedido/sucesso?s={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/carrinho`
    };
    if (q.discount > 0) {
      const cp = await st.coupons.create({ amount_off: q.discount, currency: 'brl', duration: 'once', max_redemptions: 1, name: q.coupon.code });
      params.discounts = [{ coupon: cp.id }];
    }
    const session = await st.checkout.sessions.create(params);
    await db.query('UPDATE orders SET stripe_session = $2 WHERE id = $1', [orderId, session.id]);
    return { url: session.url, order: 1000 + orderId };
  } catch (e) {
    await db.query("UPDATE orders SET status = 'canceled', notes = $2, updated_at = now() WHERE id = $1", [orderId, 'Falha ao criar pagamento: ' + String(e.message).slice(0, 200)]);
    console.error('Stripe:', e.message);
    throw Object.assign(new Error('Não foi possível iniciar o pagamento. Tente novamente em instantes.'), { status: 502 });
  }
}

// ---------- confirmação (webhook) ----------
async function markPaid(orderId, session) {
  const result = await db.tx(async (c) => {
    const { rows } = await c.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    const o = rows[0];
    if (!o || ['paid', 'shipped', 'delivered', 'refunded'].includes(o.status)) return null;
    const flags = [];
    if (session && session.amount_total != null && session.amount_total !== o.total) flags.push(`Valor pago (${money(session.amount_total)}) diferente do pedido (${money(o.total)}).`);
    for (const l of o.lines) {
      const r = await c.query("SELECT id, data FROM items WHERE id = $1 AND kind = 'product' FOR UPDATE", [l.productId]);
      if (!r.rows[0]) continue;
      const d = r.rows[0].data;
      const sizes = parseSizes(d);
      let changed = false;
      if (sizes.length) {
        const v = sizes.find((s) => s.name === l.variant);
        if (v && v.stock !== null) { if (v.stock < l.qty) flags.push(`Estoque insuficiente: ${l.name} (${l.variant}).`); v.stock = Math.max(0, v.stock - l.qty); d.sizes = sizesToText(sizes); changed = true; }
      } else if (d.stock != null) {
        if (d.stock < l.qty) flags.push(`Estoque insuficiente: ${l.name}.`);
        d.stock = Math.max(0, d.stock - l.qty); changed = true;
      }
      if (changed) await c.query('UPDATE items SET data = $2::jsonb, updated_at = now() WHERE id = $1', [l.productId, JSON.stringify(d)]);
    }
    if (o.coupon) {
      const r = await c.query("SELECT id, data FROM items WHERE kind = 'coupon' AND upper(data->>'code') = upper($1) FOR UPDATE", [o.coupon]);
      if (r.rows[0]) { const d = r.rows[0].data; d.used = (d.used || 0) + 1; await c.query('UPDATE items SET data = $2::jsonb WHERE id = $1', [r.rows[0].id, JSON.stringify(d)]); }
    }
    await c.query("UPDATE orders SET status = 'paid', paid_at = now(), updated_at = now(), flags = $2 WHERE id = $1", [orderId, flags.join(' ') || null]);
    return Object.assign({}, o, { status: 'paid', flags: flags.join(' ') });
  });
  if (result) { store.invalidate(); notifyPaid(result).catch((e) => console.error('E-mail:', e.message)); }
  return !!result;
}

function orderHtml(o) {
  const rows = o.lines.map((l) => `<tr><td style="padding:6px 0">${esc(l.name)}${l.variant ? ' (' + esc(l.variant) + ')' : ''} × ${l.qty}</td><td style="text-align:right">${money(l.total)}</td></tr>`).join('');
  const addr = o.address && o.address.pickup ? 'Retirada combinada' : `${esc(o.address.street)}, ${esc(o.address.number)} ${esc(o.address.complement || '')} - ${esc(o.address.district)}, ${esc(o.address.city)}/${esc(o.address.uf)} - CEP ${esc(o.address.cep)}`;
  return `<table style="width:100%;border-collapse:collapse;color:#f2f5fb">${rows}
    <tr><td style="padding-top:10px;color:#8b95a8">Frete</td><td style="text-align:right;padding-top:10px">${money(o.shipping)}</td></tr>
    ${o.discount ? `<tr><td style="color:#8b95a8">Desconto${o.coupon ? ' (' + esc(o.coupon) + ')' : ''}</td><td style="text-align:right">- ${money(o.discount)}</td></tr>` : ''}
    <tr><td style="padding-top:8px"><b>Total</b></td><td style="text-align:right;padding-top:8px"><b>${money(o.total)}</b></td></tr></table>
    <p style="margin-top:16px;color:#c3cbd9">Entrega: ${addr}</p>`;
}

async function notifyPaid(o) {
  if (!mail.enabled()) return;
  const S = (await store.get()).settings;
  const num = 1000 + o.id;
  await mail.send({ to: o.customer.email, subject: `Pedido RW-${num} confirmado`, html: mail.wrap(`Pedido RW-${num} confirmado`, `<p>Olá, ${esc(o.customer.name)}! Recebemos seu pagamento. ${esc(S['shop.processing'] || '')}</p>${orderHtml(o)}`) });
  const owner = S['shop.orderEmail'];
  if (owner) await mail.send({ to: owner, subject: `Novo pedido pago RW-${num} (${money(o.total)})`, html: mail.wrap(`Novo pedido RW-${num}`, `<p>${esc(o.customer.name)} · ${esc(o.customer.email)} · ${esc(o.customer.phone)}</p>${orderHtml(o)}${o.flags ? `<p style="color:#ffa21a">Atenção: ${esc(o.flags)}</p>` : ''}`) });
}

async function setStatusFromStripe(orderId, status, note) {
  await db.query("UPDATE orders SET status = $2, notes = coalesce(notes || E'\\n', '') || $3, updated_at = now() WHERE id = $1 AND status IN ('pending','awaiting')", [orderId, status, note]);
}

async function handleEvent(event) {
  const s = event.data && event.data.object;
  if (!s || !String(event.type).startsWith('checkout.session.')) return;
  const orderId = parseInt(s.client_reference_id || (s.metadata && s.metadata.order_id), 10);
  if (!orderId) return;
  if (event.type === 'checkout.session.completed') {
    if (s.payment_status === 'paid') await markPaid(orderId, s);
    else await setStatusFromStripe(orderId, 'awaiting', 'Aguardando confirmação do pagamento.');
  } else if (event.type === 'checkout.session.async_payment_succeeded') {
    await markPaid(orderId, s);
  } else if (event.type === 'checkout.session.async_payment_failed') {
    await setStatusFromStripe(orderId, 'canceled', 'Pagamento não aprovado.');
  } else if (event.type === 'checkout.session.expired') {
    await setStatusFromStripe(orderId, 'canceled', 'Pagamento não concluído (sessão expirada).');
  }
  store.invalidate();
}

async function notifyShipped(o) {
  if (!mail.enabled()) return;
  const num = 1000 + o.id;
  await mail.send({ to: o.customer.email, subject: `Pedido RW-${num} enviado`, html: mail.wrap(`Pedido RW-${num} enviado`, `<p>Olá, ${esc(o.customer.name)}! Seu pedido saiu para entrega.</p>${o.tracking ? `<p>Código de rastreio: <b>${esc(o.tracking)}</b></p>` : ''}`) });
}

module.exports = { stripe, stripeReady, parseSizes, sizesToText, unitPrice, stockOf, soldOut, parseRegions, quote, checkout, handleEvent, markPaid, notifyShipped };
