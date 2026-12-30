export interface GiftItem {
  id: string;
  name: string;
  price: number;
  image: string;
}

export const EXTENDED_GIFTS: GiftItem[] = [
  // Presentes recuperados do painel administrativo (exatamente como no layout anterior, servidos localmente)
  { id: 'rec-penteadeira', name: 'Penteadeira', price: 350, image: '/gifts/penteadeira.webp' },
  { id: 'rec-poltrona', name: 'Poltrona', price: 300, image: '/gifts/poltrona.jpg' },
  { id: 'rec-tapete', name: 'Tapete', price: 150, image: '/gifts/tapete.jpg' },
  { id: 'rec-mesa-centro', name: 'Mesa de centro', price: 100, image: '/gifts/mesa-centro.jpg' },
  { id: 'rec-raque-tv', name: 'Raque de televisão', price: 250, image: '/gifts/raque-tv.jpg' },
  { id: 'rec-massagem', name: 'Massagem relaxante para o noivo quando ver a conta do casamento', price: 40, image: '/gifts/massagem.jpg' },
  { id: 'rec-toalha-cama', name: 'Curso de não deixar toalha na cama pro noivo', price: 100, image: '/gifts/toalha-cama.jpg' },
  { id: 'rec-filhos', name: 'Cota para perguntar quando vem os filhos', price: 450, image: '/gifts/filhos.jpg' },
  { id: 'rec-aluguel', name: 'Ajuda no aluguel', price: 100, image: '/gifts/aluguel.webp' },
  { id: 'rec-50-reais', name: 'Toma aqui 50 reais 🎵', price: 50, image: '/gifts/50-reais.jpg' },
  { id: 'rec-eu-sou-rica', name: 'EU SOU RICA', price: 1500, image: '/gifts/eu-sou-rica.jpg' },
  { id: 'rec-culinaria-noiva', name: 'Curso de culinária para a noiva', price: 110, image: '/gifts/culinaria-noiva.jpg' },
  { id: 'g1', name: 'Caneca personalizada', price: 20, image: '/gifts/caneca.jpg' },
  { id: 'sug-paciencia', name: 'Cota para Não Deixar João Cozinhar Sozinho', price: 120, image: '/gifts/cozinhar-sozinho.jpg' },
  { id: 'f16', name: 'Cota para João tirar foto', price: 104.05, image: '/gifts/joao-foto.jpg' },

  // Cotas divertidas enviadas pelo casal
  { id: 'f-julius', name: 'Desconto do Julius (se não comprar nada, o desconto é maior)', price: 75, image: '/IMG_0527.jpeg' },
  { id: 'f-sabedoria', name: 'Cota para decisões sábias e zero pitacos', price: 200, image: '/IMG_0525.jpeg' },
  { id: 'f-cozinha-incendio', name: 'Seguro contra os primeiros experimentos na cozinha', price: 180, image: '/IMG_0526.jpeg' },
  { id: 'f-carinho-gato', name: 'Carinho extra e boa sorte para os noivos', price: 60, image: '/IMG_0528.jpeg' },
  { id: 'f-abraco', name: 'Abraço apertado e bênçãos para a vida a dois', price: 90, image: '/IMG_0529.jpeg' },

  // Itens da casa e eletrodomésticos reais
  { id: 'g2', name: 'Toalha de mesa bordada', price: 120, image: '/IMG_0493.jpeg' },
  { id: 'g3', name: 'Kit colher de silicone', price: 45, image: '/IMG_0492.jpeg' },
  { id: 'g4', name: 'Porta-temperos giratório', price: 65, image: '/IMG_0496.jpeg' },
  { id: 'g7', name: 'Cabides de veludo (kit)', price: 50, image: '/IMG_0494.jpeg' },
  { id: 'g8', name: 'Tapete de banheiro', price: 60, image: '/IMG_0495.jpeg' },
  { id: 'g9', name: 'Forma de bolo', price: 65, image: '/IMG_0497.jpeg' },
  { id: 'g10', name: 'Organizadores de geladeira', price: 70, image: '/IMG_0498.jpeg' },
  { id: 'g11', name: 'Frigideira antiaderente', price: 80, image: '/IMG_0499.webp' },
  { id: 'g12', name: 'Kit taças de cristal', price: 90, image: '/IMG_0490.webp' },
  { id: 'g13', name: 'Jogo americano (4 lugares)', price: 100, image: '/IMG_0500.png' },
  { id: 'g14', name: 'Escorredor de louça inox', price: 120, image: '/IMG_0502.png' },
  { id: 'g15', name: 'Kit facas de cozinha Cuisinart', price: 130, image: '/IMG_0504.webp' },
  { id: 'g16', name: 'Vaporizador e ferro de passar portátil', price: 150, image: '/IMG_0505.png' },
  { id: 'g17', name: 'Liquidificador Mondial 1200W', price: 180, image: '/IMG_0488.webp' },
  { id: 'g18', name: 'Cafeteira elétrica', price: 200, image: '/IMG_0506.png' },
  { id: 'g18b', name: 'Cafeteira Espresso & Cappuccino', price: 480, image: '/IMG_0507.png' },
  { id: 'g19', name: 'Conjunto de panelas cerâmica', price: 320, image: '/IMG_0508.webp' },
  { id: 'g6', name: 'Jogo de toalhas banho e rosto', price: 95, image: '/IMG_0491.webp' },
  { id: 'g21', name: 'Jogo de cama casal', price: 280, image: '/IMG_0511.jpeg' },
  { id: 'g22', name: 'Edredom casal', price: 300, image: '/IMG_0510.jpeg' },
  { id: 'g23', name: 'Ventilador', price: 350, image: '/IMG_0513.jpeg' },
  { id: 'g24', name: 'Air fryer Mondial', price: 400, image: '/IMG_0512.jpeg' },
  { id: 'g25', name: 'Faqueiro completo', price: 450, image: '/gifts/faqueiro.jpg' },
  { id: 'g26', name: 'Purificador de água', price: 500, image: '/IMG_0514.webp' },
  { id: 'g42', name: 'Batedeira planetária Smeg', price: 550, image: '/IMG_0524.jpeg' },
  { id: 'g27', name: 'Forno elétrico de embutir', price: 650, image: '/IMG_0518.jpeg' },
  { id: 'f2', name: 'Robô aspirador (liberar Laianny e João)', price: 1248.57, image: '/IMG_0515.jpeg' },
  { id: 'g-mesa-jantar', name: 'Mesa de jantar 4 cadeiras', price: 1400, image: '/IMG_0517.jpeg' },
  { id: 'g-sofa', name: 'Sofá retrátil dos sonhos', price: 1800, image: '/IMG_0523.png' },
  { id: 'g-cama-box', name: 'Cama box casal com colchão', price: 1600, image: '/IMG_0516.jpeg' },
  { id: 'g-geladeira', name: 'Geladeira Frost Free', price: 2400, image: '/IMG_0521.jpeg' },
  { id: 'g-lava-seca', name: 'Máquina de lavar e secar', price: 2200, image: '/IMG_0522.jpeg' },
  { id: 'f8', name: '1 mês de almoço para os noivos', price: 416.19, image: '/gifts/almoco-noivos.jpg' },
  { id: 'f1', name: 'Cota para ser o parente favorito', price: 832.38, image: '/gifts/parente-favorito.jpg' },
  { id: 'f6', name: 'Cota dos amigos para sempre', price: 728.33, image: '/gifts/amigos-sempre.jpg' },
  { id: 'f3', name: 'Vale gasolina para o casamento', price: 145.67, image: '/gifts/gasolina.jpg' },
  { id: 'f4', name: 'Ajuda na lua de mel', price: 208.09, image: '/gifts/lua-de-mel.jpg' },
  { id: 'f14', name: 'Primeira ida ao supermercado juntos', price: 624.28, image: '/gifts/supermercado.jpg' },
  { id: 'f15', name: 'Vale 1 mês de streamings', price: 249.71, image: '/gifts/streamings.jpg' }
];

export interface GiftSuggestion {
  id: string;
  title: string;
  value: number;
  coverUrl: string;
  totalShares?: number;
  paymentMessage?: string;
  category: string;
}

export const GIFT_SUGGESTIONS: GiftSuggestion[] = [
  {
    id: 'sug-geladeira',
    title: 'Geladeira Frost Free Inox',
    value: 3400,
    totalShares: 10,
    coverUrl: '/IMG_0521.jpeg',
    paymentMessage: 'Obrigado por nos ajudar com a nossa cozinha dos sonhos!',
    category: 'Eletrodomésticos'
  },
  {
    id: 'sug-maquina-lavar',
    title: 'Lava e Seca Automática',
    value: 3200,
    totalShares: 8,
    coverUrl: '/IMG_0522.jpeg',
    paymentMessage: 'Sua ajuda deixa nosso novo lar ainda mais prático!',
    category: 'Casa & Lavanderia'
  },
  {
    id: 'sug-airfryer',
    title: 'Fritadeira Air Fryer Digital',
    value: 450,
    totalShares: 0,
    coverUrl: '/IMG_0512.jpeg',
    paymentMessage: 'Já vamos estrear preparando receitas especiais!',
    category: 'Cozinha'
  },
  {
    id: 'sug-cafeteira',
    title: 'Cafeteira Espresso & Cappuccino',
    value: 680,
    totalShares: 2,
    coverUrl: '/IMG_0507.png',
    paymentMessage: 'Nossas manhãs serão ainda mais especiais com esse café!',
    category: 'Cozinha'
  },
  {
    id: 'sug-panelas',
    title: 'Jogo de Panelas Cerâmica Antiaderente',
    value: 520,
    totalShares: 0,
    coverUrl: '/IMG_0508.webp',
    paymentMessage: 'Prometemos convidar você para o primeiro jantar!',
    category: 'Cozinha'
  },
  {
    id: 'sug-tv',
    title: 'Smart TV 4K para Maratonar Filmes',
    value: 2600,
    totalShares: 10,
    coverUrl: '/gifts/smart-tv.jpg',
    paymentMessage: 'Sessão cinema garantida na nossa sala nova!',
    category: 'Sala'
  },
  {
    id: 'sug-sofa',
    title: 'Cota para o Sofá Retrátil dos Sonhos',
    value: 2800,
    totalShares: 8,
    coverUrl: '/IMG_0523.png',
    paymentMessage: 'Você já tem lugar reservado no nosso sofá!',
    category: 'Sala'
  },
  {
    id: 'sug-cama',
    title: 'Jogo de Cama Casal Completo',
    value: 390,
    totalShares: 0,
    coverUrl: '/IMG_0511.jpeg',
    paymentMessage: 'Noites tranquilas e cheias de carinho com esse presente!',
    category: 'Quarto'
  },
  {
    id: 'sug-jantar-lua',
    title: 'Jantar Romântico na Lua de Mel',
    value: 350,
    totalShares: 0,
    coverUrl: '/gifts/jantar-lua.jpg',
    paymentMessage: 'Vamos brindar à nossa união e à sua amizade!',
    category: 'Lua de Mel'
  },
  {
    id: 'sug-passagem',
    title: 'Cota Passagens Aéreas da Lua de Mel',
    value: 1500,
    totalShares: 6,
    coverUrl: '/gifts/passagens.jpg',
    paymentMessage: 'Obrigado por nos ajudar a decolar rumo a novas memórias!',
    category: 'Lua de Mel'
  },
  {
    id: 'sug-passeio-praia',
    title: 'Passeio de Barco na Lua de Mel',
    value: 280,
    totalShares: 0,
    coverUrl: '/gifts/lua-de-mel.jpg',
    paymentMessage: 'Um dia inesquecível graças ao seu carinho!',
    category: 'Lua de Mel'
  },
  {
    id: 'sug-alexa',
    title: 'Assistente Inteligente Echo Dot',
    value: 320,
    totalShares: 0,
    coverUrl: '/gifts/echo-dot.jpg',
    paymentMessage: 'Agora temos quem toque nossa playlist pela casa toda!',
    category: 'Casa Conectada'
  },
  {
    id: 'sug-aparelho-jantar',
    title: 'Aparelho de Jantar Porcelana 20 Peças',
    value: 420,
    totalShares: 0,
    coverUrl: '/gifts/aparelho-jantar.jpg',
    paymentMessage: 'Mesa posta com muito amor e gratidão por você!',
    category: 'Cozinha'
  },
  {
    id: 'sug-paciencia-joao',
    title: 'Cota para Não Deixar João Cozinhar Sozinho',
    value: 120,
    totalShares: 0,
    coverUrl: '/gifts/cozinhar-sozinho.jpg',
    paymentMessage: 'Nossa cozinha agradece profundamente o investimento!',
    category: 'Divertidos'
  }
];

export function normalizeGiftKey(text?: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalGiftImageUrl(url?: string): string {
  let raw = (url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:')) return raw;
  const ghMatch = raw.match(
    /^https?:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/(?:.*\/)?public\/uploads\/(images|videos|audio)\/([^/?#]+)(?:[?#].*)?$/i
  );
  if (ghMatch?.[1] && ghMatch?.[2]) {
    raw = `/uploads/${ghMatch[1].toLowerCase()}/${ghMatch[2]}`;
  } else {
    const ghFlatMatch = raw.match(
      /^https?:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/(?:.*\/)?public\/uploads\/([^/?#]+)(?:[?#].*)?$/i
    );
    if (ghFlatMatch?.[1]) {
      raw = `/uploads/${ghFlatMatch[1]}`;
    }
  }
  const withoutHash = raw.split('#')[0];
  try {
    if (/^https?:\/\//i.test(withoutHash)) {
      const parsed = new URL(withoutHash);
      // Preserve unique identifiers (e.g. Google Drive ?id=..., Firebase ?alt=media&token=...) while stripping cache-busters
      parsed.searchParams.delete('_r');
      parsed.searchParams.delete('t');
      parsed.searchParams.delete('_');
      const hostAndPath = `${parsed.origin}${parsed.pathname}`.toLowerCase();
      const qs = parsed.searchParams.toString();
      return qs ? `${hostAndPath}?${qs}` : hostAndPath;
    }
  } catch {
    // Fallback below for relative URLs
  }
  const withoutQuery = withoutHash.split('?')[0];
  return withoutQuery.toLowerCase();
}

const KEYWORD_IMAGE_FALLBACKS: Array<{ keywords: string[]; image: string }> = [
  // Mobília e itens recuperados específicos (ordem do mais específico para o mais genérico)
  { keywords: ['raque de televisao', 'rack de televisao', 'raque'], image: '/gifts/raque-tv.jpg' },
  { keywords: ['painel de tv'], image: '/gifts/painel-tv.jpg' },
  { keywords: ['televisao', 'smart tv', 'tv 4k'], image: '/gifts/televisao.jpg' },
  { keywords: ['penteadeira'], image: '/gifts/penteadeira.webp' },
  { keywords: ['poltrona'], image: '/gifts/poltrona.jpg' },
  { keywords: ['tapete de banheiro'], image: '/IMG_0495.jpeg' },
  { keywords: ['tapete'], image: '/gifts/tapete.jpg' },
  { keywords: ['mesa de centro'], image: '/gifts/mesa-centro.jpg' },
  { keywords: ['mesa de cabeceira'], image: '/gifts/mesa-cabeceira.jpg' },
  { keywords: ['conjunto de mesa e cadeira', 'mesa de jantar'], image: '/IMG_0517.jpeg' },
  { keywords: ['armario aparador', 'aparador'], image: '/gifts/armario-aparador.jpg' },

  // Memes & cotas divertidas
  { keywords: ['massagem'], image: '/gifts/massagem.jpg' },
  { keywords: ['toalha na cama', 'toalha molhada'], image: '/gifts/toalha-cama.jpg' },
  { keywords: ['quando vem os filhos', 'filhos'], image: '/gifts/filhos.jpg' },
  { keywords: ['aluguel'], image: '/gifts/aluguel.webp' },
  { keywords: ['50 reais', 'cinquenta reais'], image: '/gifts/50-reais.jpg' },
  { keywords: ['eu sou rica', 'sou rica'], image: '/gifts/eu-sou-rica.jpg' },
  { keywords: ['culinaria', 'ratatouille'], image: '/gifts/culinaria-noiva.jpg' },
  { keywords: ['caneca'], image: '/gifts/caneca.jpg' },
  { keywords: ['cozinhar sozinho'], image: '/gifts/cozinhar-sozinho.jpg' },
  { keywords: ['tirar foto'], image: '/gifts/joao-foto.jpg' },
  { keywords: ['so para nao dizer que nao dei nada', 'nao dei nada'], image: '/gifts/so-nao-dei-nada.jpg' },
  { keywords: ['julius', 'desconto'], image: '/IMG_0527.jpeg' },
  { keywords: ['decisoes sabias', 'pitacos'], image: '/IMG_0525.jpeg' },
  { keywords: ['experimentos na cozinha'], image: '/IMG_0526.jpeg' },
  { keywords: ['carinho extra', 'boa sorte'], image: '/IMG_0528.jpeg' },
  { keywords: ['abraco apertado', 'bencaos'], image: '/IMG_0529.jpeg' },

  // Eletrodomésticos e casa
  { keywords: ['ar condicionado', 'barreiras'], image: 'https://i.pinimg.com/736x/60/8c/fa/608cfa2194fef2122f4818377d2e5da6.jpg' },
  { keywords: ['intervencao divina', 'deus tocar seu coracao'], image: 'https://i.pinimg.com/736x/04/9d/83/049d838fbcb1f375c3015f0d66a9efaf.jpg' },
  { keywords: ['poltrona confortavel', 'esperar a noiva'], image: 'https://www.shutterstock.com/image-photo/waiting-concept-human-skeleton-sitting-260nw-2479897853.jpg' },
  { keywords: ['gastei quase todo meu dinheiro', 'dinheiro no look'], image: 'https://d.fashiontimes.com/en/full/44622/2025-golden-globe-awards-red-carpet.jpg?w=900&f=a0838e22a146790f964fbd6428449e00' },
  { keywords: ['jogo de pratos'], image: 'https://i.pinimg.com/originals/3b/db/14/3bdb1451f3f49af125283577c88e8cc5.jpg' },
  { keywords: ['pipoqueira'], image: 'https://a-static.mlcdn.com.br/1500x1500/pipoqueira-eletrica-amvox-apc-027-1200w/magazineluiza/237624300/b03947fbe092c508823c0e90fd788cd4.jpg' },
  { keywords: ['mop de limpeza', 'mop'], image: 'https://down-br.img.susercontent.com/file/br-11134207-7r98o-m2vkvu744rgzdc' },
  { keywords: ['robo aspirador'], image: '/IMG_0515.jpeg' },
  { keywords: ['aspirador de po', 'aspirador'], image: '/gifts/aspirador-po.jpg' },
  { keywords: ['triturador'], image: '/gifts/triturador.jpg' },
  { keywords: ['espelho'], image: '/gifts/espelho.jpg' },
  { keywords: ['lava louca', 'lava-louca'], image: '/gifts/lava-louca.jpg' },
  { keywords: ['maquina de lavar e secar', 'lavar e secar', 'lava e seca', 'maquina de lavar'], image: '/IMG_0522.jpeg' },
  { keywords: ['lixeiro', 'lixeira'], image: '/gifts/lixeiro.jpg' },
  { keywords: ['utensilios para banheiro', 'banheiro'], image: '/gifts/utensilios-banheiro.jpg' },
  { keywords: ['travesseiro'], image: '/gifts/travesseiro.jpg' },
  { keywords: ['abajur'], image: '/gifts/abajur.jpg' },
  { keywords: ['micro ondas', 'microondas'], image: '/gifts/microondas.jpg' },
  { keywords: ['panela de pressao'], image: '/gifts/panela-pressao.jpg' },
  { keywords: ['sanduicheira', 'grill'], image: '/gifts/sanduicheira-grill.jpg' },
  { keywords: ['mixer'], image: '/gifts/mixer.jpg' },
  { keywords: ['kit copos', 'copos'], image: '/gifts/kit-copos.jpg' },
  { keywords: ['kit de xicaras', 'xicaras'], image: '/gifts/kit-xicaras.jpg' },
  { keywords: ['toalha de mesa', 'pano de mesa', 'pano de prato'], image: '/IMG_0493.jpeg' },
  { keywords: ['colher de silicone'], image: '/IMG_0492.jpeg' },
  { keywords: ['temperos', 'porta tempero'], image: '/IMG_0496.jpeg' },
  { keywords: ['cabides'], image: '/IMG_0494.jpeg' },
  { keywords: ['forma de bolo'], image: '/IMG_0497.jpeg' },
  { keywords: ['geladeira'], image: '/IMG_0521.jpeg' },
  { keywords: ['organizador', 'potes'], image: '/IMG_0498.jpeg' },
  { keywords: ['frigideira'], image: '/IMG_0499.webp' },
  { keywords: ['tacas'], image: '/IMG_0490.webp' },
  { keywords: ['jogo americano'], image: '/IMG_0500.png' },
  { keywords: ['escorredor'], image: '/IMG_0502.png' },
  { keywords: ['facas'], image: '/IMG_0504.webp' },
  { keywords: ['vaporizador', 'ferro de passar'], image: '/IMG_0505.png' },
  { keywords: ['liquidificador'], image: '/IMG_0488.webp' },
  { keywords: ['espresso', 'cappuccino', 'cafeteira'], image: '/IMG_0507.png' },
  { keywords: ['panelas'], image: '/IMG_0508.webp' },
  { keywords: ['toalhas premium', 'toalha de rosto', 'jogo de toalha'], image: '/IMG_0491.webp' },
  { keywords: ['toalhas'], image: '/IMG_0509.jpeg' },
  { keywords: ['jogo de cama'], image: '/gifts/jogo-de-cama.jpg' },
  { keywords: ['edredom'], image: '/IMG_0510.jpeg' },
  { keywords: ['ventilador'], image: '/IMG_0513.jpeg' },
  { keywords: ['air fryer', 'airfryer'], image: '/IMG_0512.jpeg' },
  { keywords: ['faqueiro'], image: '/gifts/faqueiro.jpg' },
  { keywords: ['purificador'], image: '/IMG_0514.webp' },
  { keywords: ['batedeira'], image: '/IMG_0524.jpeg' },
  { keywords: ['forno'], image: '/IMG_0518.jpeg' },
  { keywords: ['sofa'], image: '/IMG_0523.png' },
  { keywords: ['cama box casal bege'], image: '/IMG_0520.jpeg' },
  { keywords: ['cama box'], image: '/IMG_0516.jpeg' },
  { keywords: ['echo dot', 'alexa'], image: '/gifts/echo-dot.jpg' },
  { keywords: ['aparelho de jantar'], image: '/gifts/aparelho-jantar.jpg' },
  { keywords: ['passagens aereas'], image: '/gifts/passagens.jpg' },
  { keywords: ['jantar romantico'], image: '/gifts/jantar-lua.jpg' },
  { keywords: ['lua de mel', 'passeio de barco'], image: '/gifts/lua-de-mel.jpg' },
  { keywords: ['almoco', 'lanche para noivos'], image: '/gifts/almoco-noivos.jpg' },
  { keywords: ['parente favorito'], image: '/gifts/parente-favorito.jpg' },
  { keywords: ['amigos para sempre'], image: '/gifts/amigos-sempre.jpg' },
  { keywords: ['gasolina'], image: '/gifts/gasolina.jpg' },
  { keywords: ['supermercado'], image: '/gifts/supermercado.jpg' },
  { keywords: ['streamings'], image: '/gifts/streamings.jpg' }
];

export function findRecoveredGiftImage(
  id?: string,
  title?: string,
  excludeUrls?: Set<string>
): string | null {
  const isAvailable = (candidate?: string | null): candidate is string => {
    if (!candidate) return false;
    const trimmed = candidate.trim();
    if (!trimmed) return false;
    return !excludeUrls || !excludeUrls.has(trimmed);
  };

  // Match by normalized title FIRST so custom Firestore titles never pick wrong images from reused template IDs
  const normTitle = normalizeGiftKey(title);
  if (normTitle) {
    const exactGift = EXTENDED_GIFTS.find((g) => normalizeGiftKey(g.name) === normTitle);
    if (isAvailable(exactGift?.image)) return exactGift.image;

    const exactSug = GIFT_SUGGESTIONS.find((s) => normalizeGiftKey(s.title) === normTitle);
    if (isAvailable(exactSug?.coverUrl)) return exactSug.coverUrl;

    for (const entry of KEYWORD_IMAGE_FALLBACKS) {
      if (entry.keywords.some((kw) => normTitle.includes(kw)) && isAvailable(entry.image)) {
        return entry.image;
      }
    }
  }

  if (id) {
    const byId = EXTENDED_GIFTS.find((g) => g.id === id);
    if (isAvailable(byId?.image)) return byId.image;
    const bySugId = GIFT_SUGGESTIONS.find((s) => s.id === id);
    if (isAvailable(bySugId?.coverUrl)) return bySugId.coverUrl;
  }

  return null;
}

const KNOWN_DEAD_GIFT_URL_SNIPPETS = [
  'photo-1549465220-1a8b9238cd48',
  'photo-1586023492125-27b2c045efd7',
  'photo-1595428774223-ef52624120d2',
  'photo-1555041469-a586c61ea9bc',
  'photo-1574158622682-e40e69881006',
  'photo-1522708323590-d24dbb6b0267',
  'photo-1505691938895-1758d7feb511',
  'photo-1519824145371-296894a0daa9',
  'photo-1540518614846-7eded433c457',
  'photo-1560518883-ce09059eeffa',
  'photo-1554224155-6726b3ff858f',
  'photo-1514228742587-6b1558fcca3d',
  'photo-1574717024653-61fd2cf4d44d',
  'photo-1513558161293-cdaf765ed2fd',
  'photo-1518057111178-44a106bad636',
  'photo-1616627561839-074385245ff6',
  'photo-1556910103-1c02745aae4d',
  'photo-1565299624946-b28f40a0ae38',
  'admin_media-1796673795840-ef94c28d-793a-4eeb-9a0a-c858db6b513d.jpg',
  'admin_media-1796667841803-75525684-cc2b-4f7f-af5a-3b8f4b797631.webp',
  'admin_media-1796680851668-e1248e3c-7634-46a9-ba27-dd17d39badbf.jpg',
  'admin_media-1796681398753-9bb446bf-0708-4f01-a1ab-bc219ecd7665.jpg',
  'admin_media-1796681362451-d3b74184-c940-428c-95e6-a0bfd69e8060.jpg',
  'admin_media-1796683654508-211151c1-75bd-4ec0-8fb4-61beb702e597.jpg'
];

/**
 * Sinaliza apenas URLs comprovadamente vazias ou links legados mortos conhecidos.
 * NÃO bloqueia links externos válidos salvos pelo administrador (Shopee, Mercado Livre, etc.) —
 * caso algum link externo caia no futuro, o próprio onError da tag <img> aciona a recuperação única.
 */
export function isKnownStaleGiftImageUrl(url?: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return true;
  if (KNOWN_DEAD_GIFT_URL_SNIPPETS.some((s) => trimmed.includes(s))) return true;
  return false;
}
