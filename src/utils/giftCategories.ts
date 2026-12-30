import { normalizeGiftKey } from '../data/gifts';

export type GiftCategoryMain = 'casamento' | 'cha_panela' | 'cha_lingerie';
export type GiftCategorySub = 'todos' | 'brincadeiras' | 'casa';

export interface CategorizableGift {
  id?: string;
  title?: string;
  name?: string;
  value?: number;
  price?: number;
  event?: string;
  scope?: string;
}

const BRINCADEIRA_GIFT_IDS = new Set<string>([
  'rec-massagem',
  'rec-toalha-cama',
  'rec-filhos',
  'rec-aluguel',
  'rec-50-reais',
  'rec-eu-sou-rica',
  'rec-culinaria-noiva',
  'sug-paciencia',
  'sug-paciencia-joao',
  'f1',
  'f2',
  'f3',
  'f4',
  'f6',
  'f7',
  'f8',
  'f14',
  'f15',
  'f16',
  'f-julius',
  'f-sabedoria',
  'f-cozinha-incendio',
  'f-carinho-gato',
  'f-abraco',
  'gift-1796496501016',
  'gift-1796497014188',
  'gift-1796495944726',
  'gift-1796834489084',
  'gift-1796497128604',
  'gift-1796495592203',
  'gift-1796495532528',
  'gift-1796497094877',
  'gift-1796495712110',
  'gift-1796496974604',
  'gift-1796495658091',
  'gift-1796497069631',
  'gift-1796495770427',
  'gift-1796495856673',
  'gift-1796495815443',
  'gift-1796480154471',
  'gift-1796495903021',
  'gift-1796496050811',
  'gift-1796496095259',
  'gift-1796495494966',
  'gift-1796495981330',
  'gift-1796496138574',
  'gift-1796496180954',
  'gift-1796496243954',
  'gift-1796496313855',
]);

const BRINCADEIRA_TITLE_KEYWORDS: string[] = [
  'massagem',
  'conta do casamento',
  'curso de culinaria',
  'toalha na cama',
  'experimentos na cozinha',
  '50 reais',
  'nao dei nada',
  'intervencao divina',
  'ar condicionado',
  'voltando pra barreiras',
  'ajuda no aluguel',
  'aluguel',
  'quando vem os filhos',
  'eu sou rica',
  'tirar foto',
  'lanche para noivos',
  'almoco para os noivos',
  'liberar laianny',
  'cozinhar sozinho',
  'supermercado juntos',
  'parente favorito',
  'amigos para sempre',
  'abraco apertado',
  'dinheiro no look',
  'gastei quase todo',
  'lua de mel',
  'carinho extra',
  'decisoes sabias',
  'zero pitacos',
  'vale gasolina',
  'streamings',
  'poltrona confortavel',
  'esperar a noiva',
  'julius',
  'paciencia',
];

const LINGERIE_TITLE_KEYWORDS: string[] = [
  'lingerie',
  'camisola',
  'baby doll',
  'babydoll',
  'pijama',
  'robe',
  'renda marfim',
  'tule',
  'cetim',
  'autocuidado',
  'depilacao',
  'laser',
  'spa',
  'sais aromaticos',
  'oleo corporal',
  'brinde',
  'jogos para o casal',
];

export function resolveGiftPrice(gift: CategorizableGift): number {
  const raw = gift.price !== undefined ? gift.price : gift.value;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

export function isExplicitlyPanelaScopedGift(gift: CategorizableGift): boolean {
  const ev = String(gift.event || '').trim().toLowerCase();
  const sc = String(gift.scope || '').trim().toLowerCase();
  if (ev === 'panela' || ev === 'cha_panela' || sc === 'panela' || sc === 'cha_panela') {
    return true;
  }
  if (gift.id && gift.id.startsWith('panela-')) {
    return true;
  }
  return false;
}

export function isExplicitlyLingerieScopedGift(gift: CategorizableGift): boolean {
  const ev = String(gift.event || '').trim().toLowerCase();
  const sc = String(gift.scope || '').trim().toLowerCase();
  if (ev === 'lingerie' || ev === 'cha_lingerie' || sc === 'lingerie' || sc === 'cha_lingerie') {
    return true;
  }
  if (gift.id && gift.id.startsWith('lingerie-')) {
    return true;
  }
  return false;
}

export function isBrincadeiraGift(gift: CategorizableGift): boolean {
  if (isExplicitlyPanelaScopedGift(gift) || isExplicitlyLingerieScopedGift(gift)) return false;
  if (gift.id && BRINCADEIRA_GIFT_IDS.has(gift.id)) {
    return true;
  }
  const normalized = normalizeGiftKey(gift.title || gift.name || '');
  if (!normalized) return false;
  return BRINCADEIRA_TITLE_KEYWORDS.some((kw) => normalized.includes(kw));
}

export function isChaLingerieGift(gift: CategorizableGift): boolean {
  if (isExplicitlyPanelaScopedGift(gift)) return false;
  if (isExplicitlyLingerieScopedGift(gift)) return true;
  const normalized = normalizeGiftKey(gift.title || gift.name || '');
  if (!normalized) return false;
  return LINGERIE_TITLE_KEYWORDS.some((kw) => normalized.includes(kw));
}

export function isChaPanelaGift(gift: CategorizableGift): boolean {
  if (isExplicitlyLingerieScopedGift(gift)) return false;
  if (isExplicitlyPanelaScopedGift(gift)) return true;
  const ev = String(gift.event || '').trim().toLowerCase();
  const sc = String(gift.scope || '').trim().toLowerCase();
  if (ev === 'casamento' || sc === 'casamento') return false;
  const price = resolveGiftPrice(gift);
  return price >= 20 && price <= 200 && !isBrincadeiraGift(gift) && !isChaLingerieGift(gift);
}

export function isCasamentoGift(gift: CategorizableGift): boolean {
  if (isExplicitlyPanelaScopedGift(gift) || isExplicitlyLingerieScopedGift(gift)) return false;
  const price = resolveGiftPrice(gift);
  return (isBrincadeiraGift(gift) || price >= 100) && !isChaLingerieGift(gift);
}
