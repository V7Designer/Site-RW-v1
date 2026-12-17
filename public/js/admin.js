/* Painel admin da RW E-SPORTS. Tudo é montado com textContent (sem HTML de terceiros). */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var S = { me: null, csrf: '', perms: [], statuses: {}, schema: null, dash: null };
  var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var money = function (c) { return BRL.format((c || 0) / 100); };
  var dt = function (d) { return d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''; };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'class') el.className = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    [].concat(kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  function toast(m, bad) {
    var t = h('div', { class: 'toast' + (bad ? ' bad' : ''), text: m });
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, bad ? 5000 : 2500);
  }

  function api(method, path, body, raw) {
    var o = { method: method, headers: {}, credentials: 'same-origin' };
    if (S.csrf) o.headers['X-CSRF-Token'] = S.csrf;
    if (raw) { o.headers['Content-Type'] = raw.type; o.body = raw; }
    else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch('/api/admin' + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && path !== '/login' && path !== '/me') { S.me = null; boot(); throw new Error(j.error || 'Sessão expirada.'); }
        if (!r.ok) throw new Error(j.error || 'Erro ' + r.status);
        return j;
      });
    });
  }

  /* ---------- campos ---------- */
  function fmtMoneyIn(c) { return c === null || c === undefined || c === '' ? '' : (c / 100).toFixed(2).replace('.', ','); }
  function toLocalInput(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // Reduz a imagem no navegador antes de enviar (mais rápido e economiza espaço no banco).
  function prepareImage(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return reject(new Error('Use uma imagem JPG, PNG ou WebP.'));
      if (file.type === 'image/gif') return resolve(file);
      var url = URL.createObjectURL(file); var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var max = 1600; var sc = Math.min(1, max / Math.max(img.width, img.height));
        if (sc === 1 && file.size < 600 * 1024) return resolve(file);
        var c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) { b ? resolve(b) : resolve(file); }, 'image/webp', 0.88);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Não consegui abrir essa imagem.')); };
      img.src = url;
    });
  }
  function upload(file) {
    return prepareImage(file).then(function (blob) {
      if (blob.size > 6 * 1024 * 1024) throw new Error('Imagem maior que 6 MB.');
      return api('POST', '/media', undefined, blob);
    }).then(function (r) { return r.url; });
  }

  function imageField(value, onchange) {
    var cur = value || '';
    var thumb = h('div', { class: 'thumb' });
    var paint = function () { thumb.style.backgroundImage = cur ? 'url("' + cur.replace(/"/g, '%22') + '")' : ''; thumb.textContent = cur ? '' : 'sem imagem'; };
    var file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
    var btn = h('button', { type: 'button', class: 'btn sec sm', text: 'Enviar imagem', onclick: function () { file.click(); } });
    var rm = h('button', { type: 'button', class: 'btn sec sm', text: 'Remover', onclick: function () { cur = ''; paint(); if (onchange) onchange(cur); } });
    file.addEventListener('change', function () {
      if (!file.files[0]) return;
      btn.disabled = true; btn.textContent = 'Enviando...';
      upload(file.files[0]).then(function (u) { cur = u; paint(); if (onchange) onchange(cur); })
        .catch(function (e) { toast(e.message, true); })
        .then(function () { btn.disabled = false; btn.textContent = 'Enviar imagem'; file.value = ''; });
    });
    paint();
    return { el: h('div', { class: 'imgfield' }, [thumb, h('div', { class: 'row' }, [btn, rm, file])]), get: function () { return cur; } };
  }

  function imagesField(value) {
    var list = (value || []).slice();
    var box = h('div', { class: 'thumbs' });
    var file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true, hidden: true });
    var add = h('button', { type: 'button', class: 'btn sec sm', text: 'Adicionar fotos', onclick: function () { file.click(); } });
    var draw = function () {
      box.textContent = '';
      list.forEach(function (u, i) {
        var t = h('div', { class: 'thumb' }); t.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")';
        box.appendChild(h('div', { class: 'it' }, [t, h('div', { class: 'row' }, [
          h('button', { type: 'button', class: 'btn sec sm', text: '←', title: 'Mover para antes', onclick: function () { if (i > 0) { list.splice(i - 1, 0, list.splice(i, 1)[0]); draw(); } } }),
          h('button', { type: 'button', class: 'btn sec sm', text: '→', title: 'Mover para depois', onclick: function () { if (i < list.length - 1) { list.splice(i + 1, 0, list.splice(i, 1)[0]); draw(); } } }),
          h('button', { type: 'button', class: 'btn danger sm', text: '×', title: 'Remover', onclick: function () { list.splice(i, 1); draw(); } })
        ])]));
      });
    };
    file.addEventListener('change', function () {
      var files = [].slice.call(file.files); if (!files.length) return;
      add.disabled = true; add.textContent = 'Enviando...';
      files.reduce(function (p, f) { return p.then(function () { return upload(f).then(function (u) { list.push(u); draw(); }); }); }, Promise.resolve())
        .catch(function (e) { toast(e.message, true); })
        .then(function () { add.disabled = false; add.textContent = 'Adicionar fotos'; file.value = ''; });
    });
    draw();
    return { el: h('div', {}, [box, h('div', { class: 'row', style: 'margin-top:10px' }, [add, file])]), get: function () { return list; } };
  }

  // Cria o controle de um campo. Retorna {el, get}
  function field(f, value) {
    var inp, get, ctl;
    var wrap = function (control) {
      return h('div', { class: 'field' }, [h('label', { text: f.label }), control, f.help ? h('span', { class: 'help', text: f.help }) : null]);
    };
    switch (f.type) {
      case 'bool':
        inp = h('input', { type: 'checkbox', checked: value === undefined ? f.default : value });
        return { el: h('div', { class: 'field' }, [h('label', { class: 'check' }, [inp, h('span', { text: f.label })]), f.help ? h('span', { class: 'help', text: f.help }) : null]), get: function () { return inp.checked; } };
      case 'image': ctl = imageField(value, null); return { el: wrap(ctl.el), get: ctl.get };
      case 'images': ctl = imagesField(value); return { el: wrap(ctl.el), get: ctl.get };
      case 'color':
        inp = h('input', { type: 'color', value: value || f.default || '#000000' });
        return { el: wrap(h('div', { class: 'row' }, [inp, h('span', { class: 'help', text: 'Padrão: ' + (f.default || '') })])), get: function () { return inp.value; } };
      case 'textarea': case 'lines': case 'md':
        inp = h('textarea', { class: f.type === 'md' ? 'big' : '', value: value === undefined || value === null ? '' : value });
        return { el: wrap(inp), get: function () { return inp.value; } };
      case 'select':
        inp = h('select', {}, [h('option', { value: '', text: 'Escolha...' })].concat(f.options.map(function (o) { return h('option', { value: o[0], text: o[1] }); })));
        inp.value = value || f.default || '';
        return { el: wrap(inp), get: function () { return inp.value; } };
      case 'money':
        inp = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00', value: fmtMoneyIn(value) });
        return { el: wrap(h('div', { class: 'row' }, [h('span', { text: 'R$' }), inp])), get: function () { return inp.value; } };
      case 'datetime':
        inp = h('input', { type: 'datetime-local', value: toLocalInput(value) });
        return { el: wrap(inp), get: function () { return inp.value ? new Date(inp.value).toISOString() : ''; } };
      case 'int': case 'number':
        inp = h('input', { type: 'text', inputmode: 'decimal', value: value === null || value === undefined ? '' : String(value) });
        return { el: wrap(inp), get: function () { return inp.value; } };
      default:
        inp = h('input', { type: 'text', value: value === undefined || value === null ? (f.default || '') : value });
        return { el: wrap(inp), get: function () { return inp.value; } };
    }
  }

  function buildForm(fields, values) {
    var ctl = {}; var form = h('div', { class: 'form' });
    fields.forEach(function (f) {
      var v = values ? values[f.key] : undefined;
      ctl[f.key] = field(f, v); form.appendChild(ctl[f.key].el);
    });
    return { el: form, values: function () { var o = {}; fields.forEach(function (f) { o[f.key] = ctl[f.key].get(); }); return o; } };
  }

  function guard(btn, fn) {
    btn.disabled = true; var t = btn.textContent;
    return Promise.resolve().then(fn).catch(function (e) { toast(e.message, true); }).then(function () { btn.disabled = false; btn.textContent = t; });
  }

  /* ---------- layout ---------- */
  var can = function (p) { return S.me && (S.me.owner || S.me.perms.indexOf(p) >= 0); };

  function shell(active, title, content, actions) {
    var nav = [];
    var item = function (hash, label, badge) { nav.push(h('a', { class: 'nav' + (active === hash ? ' on' : ''), href: '#/' + hash }, [h('span', { text: label }), badge ? h('span', { class: 'dot', text: String(badge) }) : null])); };
    var sec = function (t) { nav.push(h('h4', { text: t })); };
    item('dashboard', 'Início');
    if (can('site')) { sec('Site'); S.schema.settings.filter(function (g) { return g.perm === 'site'; }).forEach(function (g) { item('settings/' + g.id, g.title); }); }
    if (can('team') || can('content')) sec('Conteúdo');
    ['team', 'achievement', 'partner', 'news', 'match', 'page'].forEach(function (k) { if (S.schema.entities[k]) item('e/' + k, S.schema.entities[k].label); });
    if (can('shop') || can('orders')) sec('Loja');
    if (can('orders')) item('orders', 'Pedidos', S.dash && S.dash.orders && (S.dash.orders.paid || 0));
    ['product', 'offer', 'coupon'].forEach(function (k) { if (S.schema.entities[k]) item('e/' + k, S.schema.entities[k].label); });
    if (can('shop')) { S.schema.settings.filter(function (g) { return g.perm === 'shop'; }).forEach(function (g) { item('settings/' + g.id, g.title); }); item('system', 'Pagamento (Stripe)'); }
    sec('Administração');
    if (can('messages')) item('messages', 'Mensagens', S.dash && S.dash.newMessages);
    if (S.me.owner) item('users', 'Usuários e permissões');
    item('account', 'Minha conta');

    var side = h('aside', { class: 'side', id: 'side' }, [
      h('div', { class: 'brand' }, [h('img', { src: '/img/logo-640.webp', alt: '' }), h('span', { text: 'Painel RW' })]),
      h('nav', {}, nav),
      h('div', { class: 'me' }, [h('div', { text: S.me.name + ' · ' + S.me.email }), h('a', { href: '/', target: '_blank', rel: 'noopener', text: 'Ver o site ↗', style: 'display:block;margin:6px 0;color:#ffa21a' }),
        h('button', { class: 'btn sec sm', text: 'Sair', onclick: function () { api('POST', '/logout').then(function () { S.me = null; boot(); }); } })])
    ]);
    var top = h('div', { class: 'top' }, [h('div', { class: 'row' }, [h('button', { class: 'btn sec sm menu-btn', text: '☰ Menu', onclick: function () { document.getElementById('side').classList.toggle('open'); } }), h('h1', { text: title })]), h('div', { class: 'row' }, actions || [])]);
    app.textContent = '';
    app.appendChild(h('div', { class: 'shell' }, [side, h('main', { class: 'main' }, [top].concat(content))]));
    window.scrollTo(0, 0);
  }

  /* ---------- telas ---------- */
  function login() {
    var email = h('input', { type: 'email', autocomplete: 'username', placeholder: 'E-mail' });
    var pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Senha' });
    var err = h('div', { class: 'msg err', hidden: true });
    var btn = h('button', { class: 'btn', type: 'submit', text: 'Entrar' });
    var form = h('form', {}, [h('img', { src: '/img/logo-640.webp', alt: '' }), h('h1', { text: 'Painel RW E-SPORTS' }), email, pw, err, btn]);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); err.hidden = true; btn.disabled = true;
      api('POST', '/login', { email: email.value, password: pw.value }).then(function () { return boot(); })
        .catch(function (x) { err.textContent = x.message; err.hidden = false; btn.disabled = false; });
    });
    app.textContent = ''; app.appendChild(h('div', { class: 'login' }, [form])); email.focus();
  }

  function dashboard() {
    var d = S.dash || {}; var cards = [];
    if (d.orders) {
      cards.push(h('div', { class: 'stat' }, [h('b', { text: money(d.revenue30) }), h('span', { text: 'Vendas pagas (30 dias)' })]));
      cards.push(h('div', { class: 'stat' }, [h('b', { text: String(d.paid30) }), h('span', { text: 'Pedidos pagos (30 dias)' })]));
      cards.push(h('div', { class: 'stat' }, [h('b', { text: String(d.orders.paid || 0) }), h('span', { text: 'Pagos, aguardando envio' })]));
    }
    if (d.newMessages !== undefined) cards.push(h('div', { class: 'stat' }, [h('b', { text: String(d.newMessages) }), h('span', { text: 'Mensagens novas' })]));
    var content = [h('div', { class: 'cards' }, cards)];
    if (d.lowStock && d.lowStock.length) content.push(h('div', { class: 'card' }, [h('h2', { text: 'Estoque baixo' }), h('table', { class: 'table' }, d.lowStock.map(function (p) { return h('tr', {}, [h('td', { text: p.name }), h('td', { text: p.stock <= 0 ? 'Esgotado' : 'Restam ' + p.stock })]); }))]));
    content.push(h('div', { class: 'card' }, [h('h2', { text: 'Como usar' }), h('ol', { class: 'steps' }, [
      h('li', { text: 'Menu "Site": edite todos os textos, cores, logo, contato e redes sociais.' }),
      h('li', { text: 'Menu "Conteúdo": elenco e staff, conquistas, parceiros, notícias, agenda e páginas.' }),
      h('li', { text: 'Menu "Loja": produtos, ofertas, cupons, frete e pedidos.' }),
      h('li', { text: 'Tudo que você salvar aparece no site na hora.' })
    ])]));
    shell('dashboard', 'Início', content);
  }

  function settingsPage(gid) {
    var g = S.schema.settings.filter(function (x) { return x.id === gid; })[0];
    if (!g) return dashboard();
    api('GET', '/settings').then(function (r) {
      var f = buildForm(g.fields, r.values);
      var save = h('button', { class: 'btn', text: 'Salvar alterações' });
      save.addEventListener('click', function () {
        guard(save, function () {
          return api('PUT', '/settings', { values: f.values() }).then(function (r2) { toast('Salvo! Já está no site.'); (r2.warnings || []).forEach(function (w) { toast(w, true); }); });
        });
      });
      shell('settings/' + gid, g.title, [h('div', { class: 'card' }, [f.el, h('div', { class: 'row', style: 'margin-top:18px' }, [save, h('a', { class: 'btn sec', href: '/', target: '_blank', rel: 'noopener', text: 'Ver o site' })])])]);
    }).catch(function (e) { toast(e.message, true); });
  }

  function summarize(ent, it) {
    var v = it.data[ent.sub];
    if (ent.subType === 'money') return money(v);
    if (/At$|ends|Ends$/.test(ent.sub) && v) return dt(v);
    if (ent.sub === 'value') return it.data.kind === 'percent' ? v + '%' : money(Math.round(v * 100));
    return v || '';
  }

  function entityList(kind) {
    var ent = S.schema.entities[kind];
    api('GET', '/e/' + kind).then(function (r) {
      var items = r.items.slice();
      var reorderable = ent.order !== 'date';
      var rows = items.map(function (it, i) {
        var mv = function (d) {
          var j = i + d; if (j < 0 || j >= items.length) return;
          items.splice(j, 0, items.splice(i, 1)[0]);
          api('POST', '/e/' + kind + '/reorder', { ids: items.map(function (x) { return x.id; }) }).then(function () { entityList(kind); });
        };
        return h('tr', {}, [
          h('td', {}, [h('b', { text: it.data[ent.title] || '(sem título)' })]),
          h('td', { text: String(summarize(ent, it)) }),
          h('td', {}, [h('span', { class: 'pill ' + (it.active ? 'ok' : 'warn'), text: it.active ? 'No site' : 'Escondido' })]),
          h('td', {}, [h('div', { class: 'row' }, [
            reorderable ? h('button', { class: 'btn sec sm', text: '↑', title: 'Subir', onclick: function () { mv(-1); } }) : null,
            reorderable ? h('button', { class: 'btn sec sm', text: '↓', title: 'Descer', onclick: function () { mv(1); } }) : null,
            h('a', { class: 'btn sm', href: '#/e/' + kind + '/' + it.id, text: 'Editar' }),
            h('button', { class: 'btn danger sm', text: 'Excluir', onclick: function () { if (confirm('Excluir "' + (it.data[ent.title] || '') + '"? Isso não pode ser desfeito.')) api('DELETE', '/e/' + kind + '/' + it.id).then(function () { toast('Excluído.'); entityList(kind); }).catch(function (e) { toast(e.message, true); }); } })
          ])])
        ]);
      });
      var body = items.length ? h('table', { class: 'table resp' }, [h('thead', {}, [h('tr', {}, [h('th', { text: 'Nome' }), h('th', { text: 'Detalhe' }), h('th', { text: 'Status' }), h('th', { text: '' })])]), h('tbody', {}, rows)]) : h('p', { class: 'help', text: 'Nada cadastrado ainda. Clique em "Adicionar".' });
      shell('e/' + kind, ent.label, [h('div', { class: 'card' }, [body])], [h('a', { class: 'btn', href: '#/e/' + kind + '/new', text: '+ Adicionar ' + ent.single })]);
    }).catch(function (e) { toast(e.message, true); });
  }

  function entityForm(kind, id) {
    var ent = S.schema.entities[kind];
    var load = id === 'new' ? Promise.resolve({ data: {}, active: true }) : api('GET', '/e/' + kind + '/' + id);
    load.then(function (it) {
      var vals = Object.assign({}, it.data);
      if (id === 'new') ent.fields.forEach(function (f) { if (f.default !== undefined) vals[f.key] = f.default; });
      var f = buildForm(ent.fields, vals);
      var active = h('input', { type: 'checkbox', checked: it.active });
      var err = h('div', { class: 'msg err', hidden: true });
      var save = h('button', { class: 'btn', text: 'Salvar' });
      save.addEventListener('click', function () {
        err.hidden = true;
        guard(save, function () {
          var body = { data: f.values(), active: active.checked };
          return (id === 'new' ? api('POST', '/e/' + kind, body) : api('PUT', '/e/' + kind + '/' + id, body))
            .then(function () { toast('Salvo!'); location.hash = '#/e/' + kind; })
            .catch(function (e) { err.textContent = e.message; err.hidden = false; err.scrollIntoView({ block: 'center' }); throw e; });
        });
      });
      shell('e/' + kind, (id === 'new' ? 'Novo(a) ' : 'Editar ') + ent.single, [h('div', { class: 'card' }, [err, f.el,
        h('label', { class: 'check', style: 'margin-top:16px' }, [active, h('span', { text: 'Aparece no site' })]),
        h('div', { class: 'row', style: 'margin-top:18px' }, [save, h('a', { class: 'btn sec', href: '#/e/' + kind, text: 'Cancelar' })])])]);
    }).catch(function (e) { toast(e.message, true); location.hash = '#/e/' + kind; });
  }

  function ordersList() {
    var st = (new URLSearchParams(location.hash.split('?')[1] || '')).get('s') || '';
    api('GET', '/orders' + (st ? '?status=' + st : '')).then(function (r) {
      var tabs = h('div', { class: 'tabs' }, [h('a', { class: st ? '' : 'on', href: '#/orders', text: 'Todos' })].concat(Object.keys(S.statuses).map(function (k) { return h('a', { class: st === k ? 'on' : '', href: '#/orders?s=' + k, text: S.statuses[k] }); })));
      var cls = function (s) { return s === 'paid' || s === 'delivered' ? 'ok' : (s === 'canceled' || s === 'refunded' ? 'bad' : 'warn'); };
      var body = r.orders.length ? h('table', { class: 'table resp' }, [h('thead', {}, [h('tr', {}, ['Pedido', 'Cliente', 'Total', 'Status', 'Data'].map(function (t) { return h('th', { text: t }); }))]),
        h('tbody', {}, r.orders.map(function (o) { return h('tr', { class: 'link', onclick: function () { location.hash = '#/orders/' + o.id; } }, [h('td', {}, [h('b', { text: 'RW-' + o.number })]), h('td', { text: o.name }), h('td', { text: money(o.total) }), h('td', {}, [h('span', { class: 'pill ' + cls(o.status), text: S.statuses[o.status] }), o.flags ? h('span', { class: 'pill bad', text: ' atenção', title: o.flags }) : null]), h('td', { text: dt(o.createdAt) })]); }))]) : h('p', { class: 'help', text: 'Nenhum pedido ainda.' });
      shell('orders', 'Pedidos', [tabs, h('div', { class: 'card' }, [body])]);
    }).catch(function (e) { toast(e.message, true); });
  }

  function orderDetail(id) {
    api('GET', '/orders/' + id).then(function (o) {
      var a = o.address || {};
      var addr = a.pickup ? 'Retirada combinada' : [a.street + ', ' + a.number + (a.complement ? ' - ' + a.complement : ''), a.district, a.city + '/' + a.uf, 'CEP ' + a.cep].join(' · ');
      var status = h('select', {}, Object.keys(S.statuses).map(function (k) { return h('option', { value: k, text: S.statuses[k] }); })); status.value = o.status;
      var tracking = h('input', { type: 'text', value: o.tracking || '', placeholder: 'Código de rastreio (opcional)' });
      var notes = h('textarea', { value: o.notes || '', placeholder: 'Anotações internas' });
      var save = h('button', { class: 'btn', text: 'Salvar pedido' });
      save.addEventListener('click', function () { guard(save, function () { return api('PUT', '/orders/' + id, { status: status.value, tracking: tracking.value, notes: notes.value }).then(function () { toast('Pedido atualizado.'); }); }); });
      var wa = (o.customer.phone || '').replace(/\D/g, ''); if (wa.length <= 11) wa = '55' + wa;
      shell('orders', 'Pedido RW-' + o.number, [
        o.flags ? h('div', { class: 'msg err', text: 'Atenção: ' + o.flags }) : null,
        h('div', { class: 'grid2' }, [
          h('div', { class: 'card' }, [h('h2', { text: 'Cliente' }), h('dl', { class: 'kv' }, [h('dt', { text: 'Nome' }), h('dd', { text: o.customer.name }), h('dt', { text: 'E-mail' }), h('dd', { text: o.customer.email }), h('dt', { text: 'Telefone' }), h('dd', {}, [o.customer.phone + ' ', h('a', { href: 'https://wa.me/' + wa, target: '_blank', rel: 'noopener', text: '(abrir WhatsApp)', style: 'color:#ffa21a' })]), h('dt', { text: 'Entrega' }), h('dd', { text: addr })])]),
          h('div', { class: 'card' }, [h('h2', { text: 'Pagamento' }), h('dl', { class: 'kv' }, [h('dt', { text: 'Criado' }), h('dd', { text: dt(o.createdAt) }), h('dt', { text: 'Pago em' }), h('dd', { text: o.paidAt ? dt(o.paidAt) : '—' }), h('dt', { text: 'Subtotal' }), h('dd', { text: money(o.subtotal) }), h('dt', { text: 'Desconto' }), h('dd', { text: o.discount ? '− ' + money(o.discount) + (o.coupon ? ' (' + o.coupon + ')' : '') : '—' }), h('dt', { text: 'Frete' }), h('dd', { text: money(o.shipping) }), h('dt', { text: 'Total' }), h('dd', {}, [h('b', { text: money(o.total) })])]),
            h('p', { class: 'help', text: 'Reembolsos são feitos no painel da Stripe (stripe.com). Depois, mude o status aqui para "Reembolsado".' })])]),
        h('div', { class: 'card' }, [h('h2', { text: 'Itens' }), h('table', { class: 'table' }, o.lines.map(function (l) { return h('tr', {}, [h('td', { text: l.name + (l.variant ? ' (' + l.variant + ')' : '') }), h('td', { text: l.qty + ' × ' + money(l.unit) }), h('td', { text: money(l.total) })]); }))]),
        h('div', { class: 'card' }, [h('h2', { text: 'Andamento' }), h('div', { class: 'form' }, [h('div', { class: 'field' }, [h('label', { text: 'Status' }), status]), h('div', { class: 'field' }, [h('label', { text: 'Rastreio (o cliente recebe por e-mail ao marcar "Enviado")' }), tracking]), h('div', { class: 'field' }, [h('label', { text: 'Anotações' }), notes]), h('div', { class: 'row' }, [save, h('a', { class: 'btn sec', href: '#/orders', text: 'Voltar' })])])])
      ]);
    }).catch(function (e) { toast(e.message, true); location.hash = '#/orders'; });
  }

  function messagesPage() {
    api('GET', '/messages').then(function (r) {
      var body = r.messages.length ? r.messages.map(function (m) {
        return h('div', { class: 'card' }, [h('div', { class: 'row', style: 'justify-content:space-between' }, [h('b', { text: m.name + ' · ' + (m.subject || '') }), h('span', { class: 'help', text: dt(m.created_at) })]), h('p', { text: m.text, style: 'white-space:pre-wrap' }),
          h('div', { class: 'row' }, [h('button', { class: 'btn sec sm', text: m.handled ? 'Marcar como novo' : 'Marcar como atendido', onclick: function () { api('PUT', '/messages/' + m.id, { handled: !m.handled }).then(messagesPage); } }), h('button', { class: 'btn danger sm', text: 'Excluir', onclick: function () { if (confirm('Excluir esta mensagem?')) api('DELETE', '/messages/' + m.id).then(messagesPage); } }), h('span', { class: 'pill ' + (m.handled ? 'ok' : 'warn'), text: m.handled ? 'Atendido' : 'Novo' })])]);
      }) : [h('div', { class: 'card' }, [h('p', { class: 'help', text: 'Nenhuma mensagem recebida ainda. As mensagens do formulário do site aparecem aqui (além de abrir o WhatsApp).' })])];
      api('GET', '/dashboard').then(function (d) { S.dash = d; }).then(function () { shell('messages', 'Mensagens', body); });
    }).catch(function (e) { toast(e.message, true); });
  }

  function usersPage(editId) {
    api('GET', '/users').then(function (r) {
      var rows = r.users.map(function (u) {
        return h('tr', {}, [h('td', {}, [h('b', { text: u.name }), h('div', { class: 'help', text: u.email })]), h('td', { text: u.owner ? 'Administrador geral' : (u.perms.map(function (p) { return (S.perms.filter(function (x) { return x[0] === p; })[0] || [0, p])[1]; }).join(', ') || 'Sem permissões') }), h('td', {}, [h('span', { class: 'pill ' + (u.active ? 'ok' : 'bad'), text: u.active ? 'Ativo' : 'Desativado' })]),
          h('td', {}, [u.owner ? null : h('div', { class: 'row' }, [h('button', { class: 'btn sm', text: 'Editar', onclick: function () { userForm(u); } }), h('button', { class: 'btn danger sm', text: 'Excluir', onclick: function () { if (confirm('Excluir o acesso de ' + u.name + '?')) api('DELETE', '/users/' + u.id).then(usersPage).catch(function (e) { toast(e.message, true); }); } })])])]);
      });
      shell('users', 'Usuários e permissões', [h('div', { class: 'card' }, [h('table', { class: 'table resp' }, [h('thead', {}, [h('tr', {}, ['Pessoa', 'Pode mexer em', 'Status', ''].map(function (t) { return h('th', { text: t }); }))]), h('tbody', {}, rows)])])], [h('button', { class: 'btn', text: '+ Novo usuário', onclick: function () { userForm(null); } })]);
    }).catch(function (e) { toast(e.message, true); });
  }

  function userForm(u) {
    var name = h('input', { type: 'text', value: u ? u.name : '', placeholder: 'Nome' });
    var email = h('input', { type: 'email', value: u ? u.email : '', placeholder: 'E-mail (será o login)' }); if (u) email.disabled = true;
    var pw = h('input', { type: 'password', autocomplete: 'new-password', placeholder: u ? 'Nova senha (deixe vazio para manter)' : 'Senha (mínimo 8 caracteres)' });
    var checks = S.perms.map(function (p) { var c = h('input', { type: 'checkbox', checked: u && u.perms.indexOf(p[0]) >= 0 }); return { key: p[0], c: c, el: h('label', { class: 'check' }, [c, h('span', { text: p[1] })]) }; });
    var active = h('input', { type: 'checkbox', checked: u ? u.active : true });
    var err = h('div', { class: 'msg err', hidden: true });
    var save = h('button', { class: 'btn', text: 'Salvar' });
    save.addEventListener('click', function () {
      err.hidden = true;
      guard(save, function () {
        var body = { name: name.value, email: email.value, password: pw.value, perms: checks.filter(function (x) { return x.c.checked; }).map(function (x) { return x.key; }), active: active.checked };
        return (u ? api('PUT', '/users/' + u.id, body) : api('POST', '/users', body)).then(function () { toast('Salvo!'); usersPage(); }).catch(function (e) { err.textContent = e.message; err.hidden = false; throw e; });
      });
    });
    shell('users', u ? 'Editar usuário' : 'Novo usuário', [h('div', { class: 'card' }, [err, h('div', { class: 'form' }, [
      h('div', { class: 'field' }, [h('label', { text: 'Nome' }), name]), h('div', { class: 'field' }, [h('label', { text: 'E-mail' }), email]), h('div', { class: 'field' }, [h('label', { text: 'Senha' }), pw]),
      h('div', { class: 'field' }, [h('span', { class: 'lbl', text: 'O que essa pessoa pode mexer' }), h('div', { class: 'perms' }, checks.map(function (x) { return x.el; }))]),
      h('label', { class: 'check' }, [active, h('span', { text: 'Acesso ativo' })]),
      h('div', { class: 'row' }, [save, h('button', { class: 'btn sec', text: 'Cancelar', onclick: function () { usersPage(); } })])])])]);
  }

  function accountPage() {
    var cur = h('input', { type: 'password', autocomplete: 'current-password' });
    var nw = h('input', { type: 'password', autocomplete: 'new-password' });
    var save = h('button', { class: 'btn', text: 'Trocar senha' });
    save.addEventListener('click', function () { guard(save, function () { return api('PUT', '/me/password', { current: cur.value, next: nw.value }).then(function () { cur.value = ''; nw.value = ''; toast('Senha alterada.'); }); }); });
    shell('account', 'Minha conta', [h('div', { class: 'card' }, [h('p', { text: S.me.name + ' · ' + S.me.email }), h('div', { class: 'form', style: 'max-width:420px' }, [h('div', { class: 'field' }, [h('label', { text: 'Senha atual' }), cur]), h('div', { class: 'field' }, [h('label', { text: 'Nova senha (mínimo 8 caracteres)' }), nw]), h('div', {}, [save])])])]);
  }

  function systemPage() {
    api('GET', '/system').then(function (s) {
      var yes = function (b, t) { return h('span', { class: 'pill ' + (b ? 'ok' : 'bad'), text: b ? t + ': ok' : t + ': falta configurar' }); };
      shell('system', 'Pagamento (Stripe)', [
        h('div', { class: 'card' }, [h('h2', { text: 'Situação' }), h('div', { class: 'row' }, [yes(s.stripeKey, 'Chave da Stripe'), yes(s.stripeWebhook, 'Webhook'), yes(s.mail, 'E-mail automático (opcional)')]),
          s.stripeKey ? h('p', { class: 'help', text: s.stripeTest ? 'Você está em MODO DE TESTE: os pagamentos não são reais. Troque pela chave real (sk_live_...) quando for vender de verdade.' : 'Modo real: os pagamentos são cobrados de verdade.' }) : null]),
        h('div', { class: 'card' }, [h('h2', { text: 'Como configurar (uma vez só)' }), h('ol', { class: 'steps' }, [
          h('li', { text: 'Crie sua conta em stripe.com e ative o Brasil. Em "Desenvolvedores > Chaves de API", copie a chave secreta (sk_test_... para testar).' }),
          h('li', { text: 'No Render, abra o serviço do site > Environment e crie STRIPE_SECRET_KEY com essa chave.' }),
          h('li', { text: 'Na Stripe, vá em "Desenvolvedores > Webhooks > Adicionar endpoint" e cole este endereço:' }),
          h('li', {}, [h('code', { class: 'copy', text: s.webhookUrl })]),
          h('li', { text: 'Escolha os eventos: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed e checkout.session.expired.' }),
          h('li', { text: 'Copie o "Segredo de assinatura" (whsec_...) e crie STRIPE_WEBHOOK_SECRET no Render.' }),
          h('li', { text: 'Na Stripe, em Configurações > Formas de pagamento, ative Cartão e Pix.' }),
          h('li', { text: 'Opcional: e-mails automáticos para o cliente (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM). Veja o README.' })]),
        h('p', { class: 'help', text: 'Por segurança, as chaves ficam no Render e não neste painel.' })])
      ]);
    }).catch(function (e) { toast(e.message, true); });
  }

  /* ---------- rotas ---------- */
  function route() {
    if (!S.me) return;
    var parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
    var a = parts[0] || 'dashboard';
    var perm = { settings: null, e: null };
    try {
      if (a === 'dashboard') return dashboard();
      if (a === 'settings') return settingsPage(parts[1]);
      if (a === 'e') return parts[2] ? entityForm(parts[1], parts[2]) : entityList(parts[1]);
      if (a === 'orders' && can('orders')) return parts[1] ? orderDetail(parts[1]) : ordersList();
      if (a === 'messages' && can('messages')) return messagesPage();
      if (a === 'users' && S.me.owner) return usersPage();
      if (a === 'system' && can('shop')) return systemPage();
      if (a === 'account') return accountPage();
    } catch (e) { toast(e.message, true); }
    dashboard();
  }

  function boot() {
    return api('GET', '/me').then(function (m) {
      S.me = m.user; S.csrf = m.csrf; S.perms = m.perms; S.statuses = m.orderStatus;
      return Promise.all([api('GET', '/schema'), api('GET', '/dashboard')]);
    }).then(function (r) { S.schema = r[0]; S.dash = r[1]; route(); })
      .catch(function () { S.me = null; login(); });
  }

  window.addEventListener('hashchange', route);
  boot();
})();
