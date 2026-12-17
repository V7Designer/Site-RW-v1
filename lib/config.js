// Define TUDO o que pode ser editado no painel: textos do site (settings) e cadastros (entities).
// O painel admin monta os formulários a partir daqui, e o servidor usa o mesmo desenho para validar.

const SECTIONS = [
  ['elenco', 'Elenco', 'Free Fire', 'Elenco', 'O elenco de Free Fire da RW será apresentado aqui. A matilha está sendo formada.'],
  ['staff', 'Staff', 'Liderança', 'Staff *da RW*', 'Em breve: a liderança e a staff da RW.'],
  ['agenda', 'Agenda', 'Próximos jogos', 'Agenda e *resultados*', 'Em breve: os próximos campeonatos e jogos da RW.'],
  ['loja', 'Loja', 'Loja oficial', 'Loja da *RW*', 'Em breve: os produtos oficiais da RW.'],
  ['noticias', 'Notícias', 'Novidades', 'Notícias', 'Em breve: as novidades da RW.'],
  ['conquistas', 'Conquistas', 'Troféus', 'Conquistas', 'Os títulos e campeonatos da RW vão aparecer aqui. A caçada está só começando.'],
  ['parceiros', 'Parceiros', 'Patrocínio', 'Parceiros', 'Nossos patrocinadores e parceiros serão apresentados aqui. Quer apoiar a RW?']
];

const f = (key, label, type, def, extra) => Object.assign({ key, label, type, default: def }, extra || {});

const SETTINGS = [
  {
    id: 'marca', title: 'Marca e cores', perm: 'site', fields: [
      f('brand.name', 'Nome da organização', 'text', 'RW E-SPORTS'),
      f('brand.logo', 'Logo grande (início)', 'image', '/img/logo.webp', { help: 'PNG ou WebP com fundo transparente, de preferência quadrado e com 800 px ou mais.' }),
      f('brand.logoNav', 'Logo pequeno (menu e rodapé)', 'image', '/img/logo-640.webp'),
      f('brand.favicon', 'Ícone da aba do navegador', 'image', '/favicon.png'),
      f('brand.og', 'Imagem ao compartilhar o link (1200x630)', 'image', '/img/og.jpg'),
      f('theme.orange', 'Cor laranja', 'color', '#ff6a00'),
      f('theme.orange2', 'Cor laranja clara', 'color', '#ffa21a'),
      f('theme.blue', 'Cor azul', 'color', '#1e6bff'),
      f('theme.blue2', 'Cor azul clara', 'color', '#38b6ff'),
      f('theme.bg', 'Cor de fundo', 'color', '#07090f'),
      f('theme.bg2', 'Cor de fundo (blocos alternados)', 'color', '#0c111c'),
      f('theme.text', 'Cor do texto', 'color', '#f2f5fb')
    ]
  },
  {
    id: 'seo', title: 'Google e compartilhamento', perm: 'site', fields: [
      f('seo.title', 'Título da página (aba do navegador)', 'text', 'RW E-SPORTS | Cada partida, uma caçada'),
      f('seo.description', 'Descrição para o Google e redes sociais', 'textarea', 'RW E-SPORTS: organização de esports criada em 2026, focada em Free Fire. Cada partida, uma caçada.')
    ]
  },
  {
    id: 'inicio', title: 'Início (primeira tela)', perm: 'site', fields: [
      f('hero.kicker', 'Frase pequena acima do título', 'text', 'Free Fire · Desde 2026'),
      f('hero.title', 'Título (use *asteriscos* para destacar em laranja; Enter quebra a linha)', 'textarea', 'Cada partida,\n*uma caçada.*'),
      f('hero.lead', 'Texto de apoio', 'textarea', 'A RW E-SPORTS nasceu para ser cada vez maior no cenário. Junte-se à matilha.'),
      f('hero.cta1Text', 'Botão 1: texto', 'text', 'Fale conosco'),
      f('hero.cta1Link', 'Botão 1: link', 'text', '#contato'),
      f('hero.cta2Text', 'Botão 2: texto', 'text', 'Conheça a RW'),
      f('hero.cta2Link', 'Botão 2: link', 'text', '#sobre'),
      f('marquee.items', 'Faixa rolando (uma frase por linha)', 'lines', 'RW E-SPORTS\nFree Fire\nDesde 2026\nCada partida, uma caçada')
    ]
  },
  {
    id: 'sobre', title: 'Sobre', perm: 'site', fields: [
      f('about.eyebrow', 'Frase pequena', 'text', 'Sobre a RW'),
      f('about.title', 'Título', 'textarea', 'Fome de vitória.\n*Lugar de lobo é na frente.*'),
      f('about.p1', 'Parágrafo 1 (história)', 'textarea', 'Em 2026, nasceu a RW E-SPORTS: uma organização criada com fome de vitória e a certeza de que lugar de lobo é na frente da matilha. No Free Fire, cada partida é uma caçada, e a RW chegou para provar que o crescimento não tem teto.'),
      f('about.p2', 'Parágrafo 2', 'textarea', 'Começamos do zero, mas com um objetivo claro: ficar maiores a cada campeonato, a cada squad e a cada fã que se junta ao uivo.'),
      f('about.missionTag', 'Rótulo da missão', 'text', 'Missão'),
      f('about.mission', 'Missão', 'textarea', 'Tornar a RW E-SPORTS cada vez maior no cenário competitivo, crescendo em resultados, estrutura e comunidade.'),
      f('about.image', 'Imagem (escudo)', 'image', '/img/escudo.webp')
    ]
  },
  {
    id: 'secoes', title: 'Seções (mostrar, títulos e textos "Em breve")', perm: 'site',
    fields: SECTIONS.flatMap(([id, name, eyebrow, title, soon]) => [
      f(`sections.${id}.show`, `${name}: mostrar no site`, 'bool', true),
      f(`sections.${id}.eyebrow`, `${name}: frase pequena`, 'text', eyebrow),
      f(`sections.${id}.title`, `${name}: título`, 'text', title),
      f(`sections.${id}.soon`, `${name}: texto quando estiver vazio ("Em breve")`, 'textarea', soon)
    ])
  },
  {
    id: 'contato', title: 'Contato e formulário', perm: 'site', fields: [
      f('contact.eyebrow', 'Frase pequena', 'text', 'Contato'),
      f('contact.title', 'Título', 'text', 'Fale com a *matilha*'),
      f('contact.lead', 'Texto de apoio', 'textarea', 'Quer fazer parte, fechar uma parceria ou tirar uma dúvida? Escolha o canal que preferir.'),
      f('contact.whatsapp', 'WhatsApp (só números, com 55 e DDD)', 'text', '5573981911072', { help: 'Exemplo: 5573981911072' }),
      f('contact.phone', 'Telefone como aparece escrito', 'text', '(73) 98191-1072'),
      f('contact.email', 'E-mail de contato', 'text', 'yan834204@gmail.com'),
      f('contact.subjects', 'Assuntos do formulário (um por linha)', 'lines', 'Quero fazer parte da RW\nParceria ou patrocínio\nDúvidas\nOutro assunto'),
      f('contact.greeting', 'Início da mensagem no WhatsApp', 'text', 'Olá, RW E-SPORTS!'),
      f('contact.formTitle', 'Título do formulário', 'text', 'Envie sua mensagem'),
      f('contact.formNote', 'Aviso abaixo do botão', 'text', 'O WhatsApp abre com a mensagem pronta. Você confirma antes de enviar.'),
      f('contact.showFloat', 'Mostrar botão flutuante de WhatsApp', 'bool', true)
    ]
  },
  {
    id: 'redes', title: 'Redes sociais', perm: 'site', fields: [
      f('social.instagram', 'Instagram (link completo)', 'text', 'https://www.instagram.com/rwteam2k26_/'),
      f('social.tiktok', 'TikTok', 'text', ''),
      f('social.youtube', 'YouTube', 'text', ''),
      f('social.twitch', 'Twitch', 'text', ''),
      f('social.x', 'X (Twitter)', 'text', ''),
      f('social.discord', 'Discord (convite)', 'text', ''),
      f('social.facebook', 'Facebook', 'text', '')
    ]
  },
  {
    id: 'rodape', title: 'Rodapé', perm: 'site', fields: [
      f('footer.slogan', 'Slogan', 'text', 'Cada partida, uma caçada.'),
      f('footer.legal', 'Identificação da empresa (nome, CNPJ/CPF, endereço)', 'textarea', '', { help: 'Recomendado para quem vende online. Aparece no rodapé.' }),
      f('footer.copy', 'Direitos autorais', 'text', '© 2026 RW E-SPORTS. Todos os direitos reservados.')
    ]
  },
  {
    id: 'loja', title: 'Loja: textos e opções', perm: 'shop', fields: [
      f('shop.enabled', 'Loja ligada (permite comprar)', 'bool', true),
      f('shop.lead', 'Texto de apoio na loja', 'textarea', 'Produtos oficiais da RW E-SPORTS. Vista a camisa da matilha.'),
      f('shop.processing', 'Prazo de envio (texto exibido ao cliente)', 'text', 'Enviamos em até 5 dias úteis após a confirmação do pagamento.'),
      f('shop.orderEmail', 'E-mail que recebe aviso de novo pedido', 'text', 'yan834204@gmail.com'),
      f('shop.maxQty', 'Quantidade máxima por produto no carrinho', 'int', 10),
      f('shop.deliveryNote', 'Aviso de entrega no pagamento', 'textarea', 'Confira o endereço com atenção. Depois de pago, avisaremos o envio por e-mail e WhatsApp.')
    ]
  },
  {
    id: 'frete', title: 'Frete', perm: 'shop', fields: [
      f('shipping.flat', 'Frete padrão (R$)', 'money', 2500, { help: 'Valor cobrado para qualquer estado que não esteja nas regiões abaixo.' }),
      f('shipping.freeOver', 'Frete grátis a partir de (R$)', 'money', null, { help: 'Deixe vazio para nunca dar frete grátis.' }),
      f('shipping.regions', 'Valores por região (opcional)', 'textarea', '', {
        help: 'Uma região por linha, no formato: Nome: UF, UF, UF = valor. Exemplo:\nNordeste: BA, SE, AL, PE = 18,00\nSudeste: SP, RJ, MG, ES = 25,00'
      }),
      f('shipping.pickup', 'Permitir retirada combinada (frete R$ 0)', 'bool', false)
    ]
  }
];

const MONEY = 'money';

// Cadastros editáveis. Todos ficam na tabela "items" (kind = nome do cadastro).
const ENTITIES = {
  team: {
    label: 'Elenco e staff', single: 'pessoa', perm: 'team', title: 'name', sub: 'role',
    fields: [
      { key: 'group', label: 'Grupo', type: 'select', options: [['elenco', 'Elenco (jogadores)'], ['staff', 'Staff, coach, manager e CEO']], required: true, default: 'staff' },
      { key: 'name', label: 'Nome ou apelido', type: 'text', required: true },
      { key: 'realName', label: 'Nome real (aparece pequeno)', type: 'text' },
      { key: 'role', label: 'Cargo (CEO, Manager, Coach, Staff, Player...)', type: 'text', required: true },
      { key: 'instagram', label: 'Instagram (@usuario ou link)', type: 'text' },
      { key: 'image', label: 'Arte do card (proporção 3:4, em pé)', type: 'image' }
    ]
  },
  achievement: {
    label: 'Conquistas', single: 'conquista', perm: 'content', title: 'title', sub: 'when',
    fields: [
      { key: 'title', label: 'Título', type: 'text', required: true },
      { key: 'when', label: 'Quando / onde (ex.: Dez 2026, Liga X)', type: 'text' },
      { key: 'description', label: 'Descrição', type: 'textarea' },
      { key: 'image', label: 'Imagem (opcional)', type: 'image' }
    ]
  },
  partner: {
    label: 'Parceiros e patrocinadores', single: 'parceiro', perm: 'content', title: 'name',
    fields: [
      { key: 'name', label: 'Nome', type: 'text', required: true },
      { key: 'url', label: 'Link do site ou rede', type: 'text' },
      { key: 'logo', label: 'Logo', type: 'image' }
    ]
  },
  news: {
    label: 'Notícias', single: 'notícia', perm: 'content', title: 'title', sub: 'publishedAt', order: 'date',
    fields: [
      { key: 'title', label: 'Título', type: 'text', required: true },
      { key: 'slug', label: 'Endereço (deixe vazio para gerar automático)', type: 'text' },
      { key: 'excerpt', label: 'Resumo (aparece na listagem)', type: 'textarea' },
      { key: 'body', label: 'Texto completo', type: 'md' },
      { key: 'image', label: 'Imagem de capa', type: 'image' },
      { key: 'publishedAt', label: 'Data de publicação', type: 'datetime' }
    ]
  },
  match: {
    label: 'Agenda de partidas', single: 'partida', perm: 'content', title: 'title', sub: 'startsAt', order: 'date',
    fields: [
      { key: 'title', label: 'Campeonato ou título', type: 'text', required: true },
      { key: 'game', label: 'Jogo', type: 'text', default: 'Free Fire' },
      { key: 'opponent', label: 'Adversário (opcional)', type: 'text' },
      { key: 'startsAt', label: 'Data e hora', type: 'datetime', required: true },
      { key: 'location', label: 'Local ou plataforma', type: 'text' },
      { key: 'link', label: 'Link da transmissão', type: 'text' },
      { key: 'result', label: 'Resultado (preencha depois do jogo)', type: 'text' }
    ]
  },
  product: {
    label: 'Produtos', single: 'produto', perm: 'shop', title: 'name', sub: 'price', subType: MONEY,
    fields: [
      { key: 'name', label: 'Nome do produto', type: 'text', required: true },
      { key: 'slug', label: 'Endereço (deixe vazio para gerar automático)', type: 'text' },
      { key: 'category', label: 'Categoria (ex.: Camisas, Acessórios)', type: 'text' },
      { key: 'price', label: 'Preço (R$)', type: 'money', required: true },
      { key: 'promoPrice', label: 'Preço promocional (R$, opcional)', type: 'money' },
      { key: 'promoEnds', label: 'Promoção termina em (opcional)', type: 'datetime' },
      { key: 'description', label: 'Descrição', type: 'md' },
      { key: 'images', label: 'Fotos (a primeira é a capa)', type: 'images' },
      { key: 'sizes', label: 'Tamanhos ou opções, um por linha. Estoque opcional: "M = 10"', type: 'lines', help: 'Deixe vazio se o produto não tem tamanhos.' },
      { key: 'stock', label: 'Estoque (se não tem tamanhos; vazio = sem controle)', type: 'int' },
      { key: 'featured', label: 'Destacar na página inicial', type: 'bool', default: false }
    ]
  },
  offer: {
    label: 'Ofertas e promoções (faixas e campanhas)', single: 'oferta', perm: 'shop', title: 'title', sub: 'endsAt',
    fields: [
      { key: 'title', label: 'Título da oferta', type: 'text', required: true },
      { key: 'text', label: 'Texto', type: 'textarea' },
      { key: 'couponCode', label: 'Cupom para mostrar (opcional)', type: 'text', help: 'O cupom em si é criado em "Cupons".' },
      { key: 'ctaText', label: 'Texto do botão', type: 'text', default: 'Ver ofertas' },
      { key: 'ctaLink', label: 'Link do botão', type: 'text', default: '/loja' },
      { key: 'image', label: 'Imagem (opcional)', type: 'image' },
      { key: 'startsAt', label: 'Começa em (opcional)', type: 'datetime' },
      { key: 'endsAt', label: 'Termina em (opcional)', type: 'datetime' },
      { key: 'showOnHome', label: 'Mostrar faixa no topo do site', type: 'bool', default: true }
    ]
  },
  coupon: {
    label: 'Cupons de desconto', single: 'cupom', perm: 'shop', title: 'code', sub: 'value',
    fields: [
      { key: 'code', label: 'Código (ex.: LOBO10)', type: 'text', required: true },
      { key: 'kind', label: 'Tipo de desconto', type: 'select', options: [['percent', 'Porcentagem (%)'], ['fixed', 'Valor fixo (R$)']], required: true, default: 'percent' },
      { key: 'value', label: 'Valor (em % ou em R$)', type: 'number', required: true },
      { key: 'minOrder', label: 'Pedido mínimo (R$, opcional)', type: 'money' },
      { key: 'maxUses', label: 'Limite de usos (vazio = ilimitado)', type: 'int' },
      { key: 'startsAt', label: 'Válido a partir de (opcional)', type: 'datetime' },
      { key: 'endsAt', label: 'Válido até (opcional)', type: 'datetime' }
    ]
  },
  page: {
    label: 'Páginas (termos, trocas, privacidade...)', single: 'página', perm: 'content', title: 'title', sub: 'slug',
    fields: [
      { key: 'title', label: 'Título', type: 'text', required: true },
      { key: 'slug', label: 'Endereço (ex.: termos)', type: 'text', required: true },
      { key: 'body', label: 'Texto', type: 'md' },
      { key: 'inFooter', label: 'Mostrar link no rodapé', type: 'bool', default: true }
    ]
  }
};

const PERMS = [
  ['site', 'Textos, cores e visual do site'],
  ['team', 'Elenco e staff'],
  ['content', 'Conquistas, parceiros, notícias, agenda e páginas'],
  ['shop', 'Loja, ofertas, cupons e frete'],
  ['orders', 'Pedidos'],
  ['messages', 'Mensagens recebidas']
];

const ORDER_STATUS = {
  pending: 'Aguardando pagamento',
  awaiting: 'Pagamento em análise (Pix/boleto)',
  paid: 'Pago',
  shipped: 'Enviado',
  delivered: 'Entregue',
  canceled: 'Cancelado',
  refunded: 'Reembolsado'
};

function defaults() {
  const d = {};
  for (const g of SETTINGS) for (const fl of g.fields) d[fl.key] = fl.default;
  return d;
}

module.exports = { SECTIONS, SETTINGS, ENTITIES, PERMS, ORDER_STATUS, defaults };
