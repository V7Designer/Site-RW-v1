# RW E-SPORTS: site, painel admin e loja

Node.js + Express + PostgreSQL + Stripe. Tudo que aparece no site é editado em **/admin**.

## 1. Banco de dados (Render)
1. No Render: **New > PostgreSQL**. Dê um nome (ex.: `rw-db`) e crie.
2. Abra o banco e copie a **Internal Database URL**.
   (Confira no Render as condições atuais do plano gratuito do banco: o prazo de validade e os limites mudam com o tempo. Para loja de verdade, use um plano pago.)

## 2. Site (Web Service)
- Build Command: `npm install`
- Start Command: `npm start`
- Em **Environment**, crie:

| Variável | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | a Internal Database URL do passo 1 |
| `ADMIN_EMAIL` | e-mail do administrador geral |
| `ADMIN_PASSWORD` | senha forte (mínimo 8 caracteres) |
| `PUBLIC_URL` | endereço do site, ex.: `https://rwesportes.onrender.com` |
| `STRIPE_SECRET_KEY` | chave secreta da Stripe (`sk_test_...` para testar, `sk_live_...` para vender de verdade) |
| `STRIPE_WEBHOOK_SECRET` | segredo do webhook (`whsec_...`) |

Na primeira vez que o site sobe, ele cria as tabelas, o administrador e o conteúdo inicial. Depois entre em `/admin`.
Depois do primeiro acesso, troque a senha em **Minha conta**.

## 3. Stripe (pagamento com cartão e Pix)
1. Crie a conta em stripe.com (Brasil) e ative os pagamentos.
2. **Desenvolvedores > Chaves de API**: copie a chave secreta para `STRIPE_SECRET_KEY`.
3. **Desenvolvedores > Webhooks > Adicionar endpoint**: endereço `https://SEU-SITE/api/stripe/webhook`, com os eventos
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` e `checkout.session.expired`.
4. Copie o **segredo de assinatura** (`whsec_...`) para `STRIPE_WEBHOOK_SECRET`.
5. **Configurações > Formas de pagamento**: ative Cartão e Pix.
6. Teste primeiro com `sk_test_...` e o cartão de teste `4242 4242 4242 4242`. Depois troque pelas chaves reais.
O painel mostra, em **Loja > Pagamento (Stripe)**, o que já está configurado.

## 4. E-mails automáticos (opcional)
Para o cliente receber a confirmação do pedido e o aviso de envio: `SMTP_HOST`, `SMTP_PORT` (465), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
Com Gmail: `smtp.gmail.com`, porta 465, e uma "senha de app" (precisa de verificação em duas etapas).
Sem isso a loja funciona normalmente; só não envia e-mails.

## 5. Segurança e recuperação de acesso
- Senhas guardadas com bcrypt; login com limite de tentativas; sessões de 12 horas; proteção CSRF.
- Chaves da Stripe ficam só no Render, nunca no painel nem no banco.
- Esqueceu a senha do administrador? No Render, crie `ADMIN_FORCE_RESET=1` e defina `ADMIN_PASSWORD` com a nova senha. Depois do deploy, **apague** `ADMIN_FORCE_RESET`.
- Reembolsos são feitos no painel da Stripe; depois marque o pedido como "Reembolsado" no /admin.

## 6. Rodar no seu computador (opcional)
Precisa de um PostgreSQL local. `DATABASE_URL=postgres://... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm start`

## Estrutura
- `server.js`: servidor e segurança · `lib/`: banco, login, loja, páginas · `routes/`: rotas do site e do admin
- `public/`: CSS, JS, fontes e imagens · `views/admin.html`: casca do painel
- `lib/config.js`: **lista de tudo que é editável** (textos, campos de produtos, etc.)
