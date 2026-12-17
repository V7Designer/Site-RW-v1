// Envio de e-mail (opcional). Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS e MAIL_FROM no Render.
const { esc } = require('./util');
let transport = null;

const enabled = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

function get() {
  if (!enabled()) return null;
  if (!transport) {
    transport = require('nodemailer').createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
  }
  return transport;
}

async function send({ to, subject, html }) {
  const t = get();
  if (!t || !to) return false;
  try {
    await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, html });
    return true;
  } catch (e) {
    console.error('Falha ao enviar e-mail:', e.message);
    return false;
  }
}

function wrap(title, body) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;background:#0c111c;color:#f2f5fb;padding:28px;border-radius:12px">
  <h2 style="margin:0 0 16px;color:#ffa21a">${esc(title)}</h2>${body}
  <p style="margin-top:28px;color:#8b95a8;font-size:12px">Mensagem automática da loja RW E-SPORTS.</p></div>`;
}

module.exports = { send, enabled, wrap };
