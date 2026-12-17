// Valida e converte o que vem do painel, campo a campo, seguindo lib/config.js.
const { parseMoney, slugify } = require('./util');

const IMG = /^(\/media\/[A-Za-z0-9_-]{8,64}|\/img\/[\w./-]+|\/favicon\.png|https:\/\/[^\s"'<>]+)$/;

function coerceField(fl, raw) {
  const t = fl.type;
  const empty = raw === undefined || raw === null || raw === '';
  switch (t) {
    case 'bool': return raw === true || raw === 'true' || raw === 1 || raw === '1';
    case 'int': {
      if (empty) return null;
      const n = Number(raw); if (!Number.isInteger(n) || n < 0 || n > 1e9) throw new Error('precisa ser um número inteiro');
      return n;
    }
    case 'number': {
      if (empty) return null;
      const n = Number(String(raw).replace(',', '.')); if (!Number.isFinite(n) || n < 0 || n > 1e9) throw new Error('precisa ser um número');
      return n;
    }
    case 'money': {
      if (empty) return null;
      const c = parseMoney(raw); if (c === null || c < 0 || c > 1e9) throw new Error('valor em reais inválido');
      return c;
    }
    case 'datetime': {
      if (empty) return null;
      const d = new Date(raw); if (isNaN(d)) throw new Error('data inválida');
      return d.toISOString();
    }
    case 'select': {
      if (empty) return null;
      if (!fl.options.some((o) => o[0] === raw)) throw new Error('opção inválida');
      return raw;
    }
    case 'color': {
      if (!/^#[0-9a-fA-F]{6}$/.test(String(raw || ''))) throw new Error('cor inválida (use o formato #rrggbb)');
      return String(raw).toLowerCase();
    }
    case 'image': {
      const s = String(raw || '').trim();
      if (s && !IMG.test(s)) throw new Error('imagem inválida');
      return s;
    }
    case 'images': {
      const arr = Array.isArray(raw) ? raw : [];
      if (arr.length > 12) throw new Error('máximo de 12 fotos');
      return arr.map((x) => String(x).trim()).filter(Boolean).map((s) => { if (!IMG.test(s)) throw new Error('imagem inválida'); return s; });
    }
    case 'textarea': case 'md': case 'lines': return String(raw == null ? '' : raw).replace(/\r/g, '').slice(0, 30000);
    default: return String(raw == null ? '' : raw).trim().slice(0, 500); // text
  }
}

function coerceObject(fields, input) {
  const data = {}; const errors = [];
  for (const fl of fields) {
    try {
      const v = coerceField(fl, input[fl.key]);
      if (fl.required && (v === null || v === '')) { errors.push(`${fl.label}: obrigatório`); continue; }
      data[fl.key] = v;
    } catch (e) { errors.push(`${fl.label}: ${e.message}`); }
  }
  return { data, errors };
}

function makeSlug(data, taken, selfId) {
  let base = slugify(data.slug || data.title || data.name);
  let s = base; let i = 2;
  while (taken.some((x) => x.slug === s && x.id !== selfId)) s = `${base}-${i++}`;
  return s;
}

module.exports = { coerceField, coerceObject, makeSlug };
