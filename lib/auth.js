// Login, sessões, permissões e proteção CSRF do painel admin.
const bcrypt = require('bcryptjs');
const db = require('./db');
const { sha256, token, limiter } = require('./util');

const COOKIE = 'rwsid';
const TTL_H = 12;
const PROD = process.env.NODE_ENV === 'production';
const DUMMY = bcrypt.hashSync('nao-existe-usuario', 10);
const loginIp = limiter(40, 15 * 60 * 1000);
const loginMail = limiter(8, 15 * 60 * 1000);

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, owner: u.owner, perms: u.perms, active: u.active });

function parseCookies(h) {
  const out = {};
  for (const p of String(h || '').split(';')) {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  }
  return out;
}

function setCookie(res, value, maxAge) {
  res.append('Set-Cookie', `${COOKIE}=${encodeURIComponent(value)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${PROD ? '; Secure' : ''}`);
}

async function hashPassword(pw) { return bcrypt.hash(pw, 12); }

function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (pw.length > 100) return 'Senha muito longa.';
  return null;
}

async function ensureOwner() {
  const { rows } = await db.query('SELECT id FROM users WHERE owner = true LIMIT 1');
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD || '';
  if (rows.length) {
    // Recuperação de acesso: ADMIN_FORCE_RESET=1 redefine a senha do dono para ADMIN_PASSWORD.
    if (process.env.ADMIN_FORCE_RESET === '1' && email && !checkPassword(pw)) {
      await db.query('UPDATE users SET password_hash = $1, active = true WHERE owner = true AND email = $2', [await hashPassword(pw), email]);
      await db.query('DELETE FROM sessions');
      console.log('Senha do administrador redefinida. Remova ADMIN_FORCE_RESET do Render.');
    }
    return;
  }
  if (!email || checkPassword(pw)) {
    console.warn('ATENÇÃO: nenhum administrador existe. Defina ADMIN_EMAIL e ADMIN_PASSWORD (mín. 8 caracteres) no Render para criar o primeiro acesso.');
    return;
  }
  await db.query('INSERT INTO users(email, name, password_hash, owner) VALUES ($1, $2, $3, true)', [email, 'Administrador', await hashPassword(pw)]);
  console.log('Administrador criado:', email);
}

async function login(req, res) {
  const email = String((req.body && req.body.email) || '').trim().toLowerCase().slice(0, 200);
  const password = String((req.body && req.body.password) || '').slice(0, 200);
  if (!loginIp(req.ip) || !loginMail(email)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
  const u = rows[0];
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY);
  if (!u || !ok || !u.active) return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  const t = token(32);
  const csrf = token(24);
  await db.query('INSERT INTO sessions(token_hash, user_id, csrf, expires_at) VALUES ($1, $2, $3, $4::timestamptz)', [sha256(t), u.id, csrf, new Date(Date.now() + TTL_H * 3600e3).toISOString()]);
  db.query('DELETE FROM sessions WHERE expires_at < now()').catch(() => {});
  setCookie(res, t, TTL_H * 3600);
  res.json({ user: publicUser(u), csrf });
}

async function logout(req, res) {
  const t = parseCookies(req.headers.cookie)[COOKIE];
  if (t) await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(t)]);
  setCookie(res, '', 0);
  res.json({ ok: true });
}

// Carrega o usuário da sessão em req.user / req.csrf
async function attach(req, res, next) {
  try {
    const t = parseCookies(req.headers.cookie)[COOKIE];
    if (t) {
      const { rows } = await db.query(
        `SELECT u.*, s.csrf FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active = true`, [sha256(t)]);
      if (rows[0]) { req.user = rows[0]; req.csrf = rows[0].csrf; }
    }
    next();
  } catch (e) { next(e); }
}

function required(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
  if (!['GET', 'HEAD'].includes(req.method)) {
    if (req.headers['x-csrf-token'] !== req.csrf) return res.status(403).json({ error: 'Pedido recusado (token de segurança). Recarregue a página.' });
  }
  next();
}

const can = (user, perm) => !!user && (user.owner || (user.perms || []).includes(perm));

function perm(p) {
  return (req, res, next) => (can(req.user, p) ? next() : res.status(403).json({ error: 'Você não tem permissão para isso.' }));
}

const ownerOnly = (req, res, next) => (req.user && req.user.owner ? next() : res.status(403).json({ error: 'Só o administrador geral pode fazer isso.' }));

module.exports = { publicUser, hashPassword, checkPassword, ensureOwner, login, logout, attach, required, perm, can, ownerOnly };
