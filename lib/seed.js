// Conteúdo inicial, criado só na primeira vez que o site sobe com o banco vazio.
const db = require('./db');
const store = require('./store');

const TEAM = [
  { name: 'Yank7', realName: 'Yan', role: 'CEO', instagram: 'Yanstzy073_', image: '/img/ceo.webp' },
  { name: 'Maria', realName: '', role: 'Manager', instagram: 'gatvena__7', image: '/img/manager.webp' },
  { name: 'Jota', realName: '', role: 'Coach', instagram: 'souzzasete', image: '/img/coach.webp' },
  { name: 'Isa', realName: 'Isabelle', role: 'Staff', instagram: 'xr7.colombia', image: '/img/isa.webp' },
  { name: 'Engel', realName: 'Amanda', role: 'Staff', instagram: 'a.engeel_', image: '/img/engel.webp' }
];

const PAGES = [
  {
    title: 'Termos de uso', slug: 'termos', inFooter: true, body: `# Termos de uso

Estes termos valem para o uso do site e para as compras feitas na loja oficial da RW E-SPORTS.

## Compras
- Os preços, as promoções e os prazos exibidos no site valem no momento da compra.
- O pagamento é processado pela Stripe, com cartão ou Pix. A RW E-SPORTS não armazena dados do seu cartão.
- O pedido só é confirmado depois da aprovação do pagamento.
- Os produtos têm estoque limitado. Se algum item não estiver disponível, entraremos em contato para oferecer troca ou reembolso.

## Entrega
O prazo de envio é informado na página do produto e no pagamento. O prazo de entrega depende da transportadora e do endereço informado. Confira seus dados com atenção antes de pagar.

## Contato
Dúvidas sobre pedidos: fale conosco pelo WhatsApp ou e-mail indicados no rodapé do site.`
  },
  {
    title: 'Política de troca e devolução', slug: 'troca-e-devolucao', inFooter: true, body: `# Política de troca e devolução

## Direito de arrependimento
Em compras feitas pela internet, você pode desistir da compra em até **7 dias corridos** após o recebimento do produto, sem precisar justificar. O produto deve estar sem uso e na embalagem original. O valor pago é devolvido pelo mesmo meio de pagamento.

## Produtos com defeito
Se o produto chegar com defeito, avise-nos o quanto antes. Os prazos legais do Código de Defesa do Consumidor são respeitados.

## Troca de tamanho
Pedimos que entre em contato em até 7 dias após o recebimento. A troca depende da disponibilidade em estoque.

## Como pedir
Envie uma mensagem pelo WhatsApp ou e-mail do rodapé, informando o número do pedido (começa com RW-) e o motivo.`
  },
  {
    title: 'Política de privacidade', slug: 'privacidade', inFooter: true, body: `# Política de privacidade

## Quais dados coletamos
- Ao comprar: nome, e-mail, telefone e endereço de entrega.
- Ao usar o formulário de contato: nome e a mensagem enviada.

## Para que usamos
Para processar e entregar pedidos, responder mensagens e cumprir obrigações legais.

## Com quem compartilhamos
Com a Stripe, que processa o pagamento, e com a transportadora, que faz a entrega. Não vendemos seus dados.

## Cookies e armazenamento
O site guarda o conteúdo do seu carrinho no próprio navegador. Não usamos cookies de rastreamento ou de publicidade.

## Seus direitos
Você pode pedir acesso, correção ou exclusão dos seus dados (Lei Geral de Proteção de Dados) pelo e-mail ou WhatsApp do rodapé.`
  }
];

async function seed() {
  const done = await db.query("SELECT 1 FROM settings WHERE key = '_seeded'");
  if (done.rows[0]) return;
  const has = await db.query('SELECT count(*)::int AS n FROM items');
  if (has.rows[0].n === 0) {
    let i = 1;
    for (const t of TEAM) await store.createItem('team', Object.assign({ group: 'staff' }, t), i++);
    i = 1;
    for (const p of PAGES) await store.createItem('page', p, i++);
  }
  await store.saveSettings({ _seeded: true });
  console.log('Conteúdo inicial criado.');
}

module.exports = { seed };
