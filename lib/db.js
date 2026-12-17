// Acesso ao PostgreSQL. Em teste local usa PGlite (um Postgres em memória), em produção usa a DATABASE_URL do Render.
const TEST = process.env.TEST_PGLITE === '1' && process.env.NODE_ENV !== 'production';
let pool = null;
let lite = null;

async function init() {
  if (TEST) {
    const { PGlite } = require('@electric-sql/pglite');
    lite = new PGlite();
    await lite.waitReady;
  } else {
    const { Pool } = require('pg');
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL não definida. Crie o banco PostgreSQL no Render e copie a "Internal Database URL".');
    let ssl = false;
    try {
      const host = new URL(url).hostname;
      // Endereço externo (com domínio) exige SSL; o endereço interno do Render não.
      ssl = process.env.DATABASE_SSL === 'false' ? false : (process.env.DATABASE_SSL === 'true' || (host.includes('.') && host !== 'localhost')) ? { rejectUnauthorized: false } : false;
    } catch (e) { /* mantém sem SSL */ }
    pool = new Pool({ connectionString: url, ssl, max: 8, idleTimeoutMillis: 30000 });
    pool.on('error', (e) => console.error('Erro no banco:', e.message));
  }
  await migrate();
}

async function query(text, params = []) {
  if (lite) {
    const r = await lite.query(text, params);
    return { rows: r.rows, rowCount: r.affectedRows != null ? r.affectedRows : r.rows.length };
  }
  return pool.query(text, params);
}

async function tx(fn) {
  if (lite) {
    await lite.query('BEGIN');
    try { const r = await fn({ query }); await lite.query('COMMIT'); return r; }
    catch (e) { await lite.query('ROLLBACK'); throw e; }
  }
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    try { await c.query('ROLLBACK'); } catch (x) { /* ignora */ }
    throw e;
  } finally { c.release(); }
}

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password_hash TEXT NOT NULL,
    owner BOOLEAN NOT NULL DEFAULT false, perms TEXT[] NOT NULL DEFAULT '{}', active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value JSONB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS media (
    id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS items (
    id SERIAL PRIMARY KEY, kind TEXT NOT NULL, data JSONB NOT NULL DEFAULT '{}',
    sort INT NOT NULL DEFAULT 0, active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS items_kind ON items(kind)`,
  `CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY, status TEXT NOT NULL DEFAULT 'pending', customer JSONB NOT NULL, address JSONB NOT NULL,
    lines JSONB NOT NULL, subtotal INT NOT NULL, discount INT NOT NULL DEFAULT 0, shipping INT NOT NULL DEFAULT 0,
    total INT NOT NULL, coupon TEXT, stripe_session TEXT UNIQUE, tracking TEXT, notes TEXT, flags TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), paid_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY, name TEXT, subject TEXT, text TEXT, handled BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`
];

async function migrate() {
  for (const sql of MIGRATIONS) await query(sql);
}

module.exports = { init, query, tx, isTest: TEST };
