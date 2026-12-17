// Cache em memória dos textos do site e dos cadastros. Qualquer alteração no painel limpa o cache.
const db = require('./db');
const { defaults } = require('./config');

let cache = null;
let loading = null;
let version = Date.now().toString(36);

async function load() {
  const s = await db.query('SELECT key, value FROM settings');
  const it = await db.query('SELECT id, kind, data, sort, active, created_at FROM items ORDER BY sort, id');
  const settings = defaults();
  for (const r of s.rows) settings[r.key] = r.value;
  const items = {};
  for (const r of it.rows) {
    (items[r.kind] = items[r.kind] || []).push(Object.assign({}, r.data, { id: r.id, sort: r.sort, active: r.active, createdAt: r.created_at }));
  }
  cache = { settings, items };
  return cache;
}

async function get() {
  if (cache) return cache;
  if (!loading) loading = load().finally(() => { loading = null; });
  return loading;
}

function invalidate() { cache = null; version = Date.now().toString(36); }
const getVersion = () => version;

// ---------- cadastros ----------
async function list(kind, opts = {}) {
  const c = await get();
  let arr = (c.items[kind] || []);
  if (opts.onlyActive) arr = arr.filter((x) => x.active);
  return arr;
}

async function saveSettings(obj) {
  for (const [k, v] of Object.entries(obj)) {
    await db.query('INSERT INTO settings(key, value) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, JSON.stringify(v === undefined ? null : v)]);
  }
  invalidate();
}

async function createItem(kind, data, sort = 0, active = true) {
  const r = await db.query('INSERT INTO items(kind, data, sort, active) VALUES ($1, $2::jsonb, $3, $4) RETURNING id', [kind, JSON.stringify(data), sort, active]);
  invalidate();
  return r.rows[0].id;
}

async function updateItem(kind, id, data, sort, active) {
  const r = await db.query('UPDATE items SET data = $3::jsonb, sort = $4, active = $5, updated_at = now() WHERE id = $1 AND kind = $2', [id, kind, JSON.stringify(data), sort, active]);
  invalidate();
  return r.rowCount > 0;
}

async function deleteItem(kind, id) {
  const r = await db.query('DELETE FROM items WHERE id = $1 AND kind = $2', [id, kind]);
  invalidate();
  return r.rowCount > 0;
}

module.exports = { get, invalidate, getVersion, list, saveSettings, createItem, updateItem, deleteItem };
