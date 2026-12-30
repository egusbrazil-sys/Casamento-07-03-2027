import { useState, useMemo, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'qrcode';
import {
  ShoppingBag,
  ShoppingCart,
  Plus,
  Minus,
  X,
  CreditCard,
  Check,
  ExternalLink,
  ArrowRight,
  ArrowLeft,
  Edit2,
  Trash2,
  MessageSquare,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  Lock,
  Loader2,
  Sparkles,
  Copy,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  Maximize2,
  Gift as GiftIcon
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Gift as DbGift, GiftEventTag, isVideoMediaUrl, normalizeGitHubUploadsUrl } from '../lib/db';
import {
  EXTENDED_GIFTS,
  findRecoveredGiftImage,
  isKnownStaleGiftImageUrl,
  canonicalGiftImageUrl,
} from '../data/gifts';
import { CHA_PANELA_50_GIFTS } from '../data/chaPanelaGifts';
import { generatePixPayload } from '../lib/pix';
import EditableElement from './EditableElement';
import SmartVideoPlayer from './SmartVideoPlayer';
import giftLingerieRendaImg from '../assets/images/gift_lingerie_renda_marfim_1797452781466.jpg';
import giftCamisolaSedaImg from '../assets/images/gift_camisola_seda_lilas_1797452782061.jpg';
import giftAutocuidadoSpaImg from '../assets/images/gift_autocuidado_laser_spa_1797452782843.jpg';
import giftBrindeJogosImg from '../assets/images/gift_brinde_jogos_casal_1797452782036.jpg';
import {
  GiftCategoryMain,
  GiftCategorySub,
  isBrincadeiraGift,
  isCasamentoGift,
  isChaLingerieGift,
  isChaPanelaGift,
} from '../utils/giftCategories';

export interface GiftListProps {
  lockedCategory?: GiftCategoryMain;
  defaultCategory?: GiftCategoryMain;
  sectionId?: string;
  titleOverride?: string;
  subtitleOverride?: string;
  showSubFilters?: boolean;
}

interface GiftItem {
  id: string;
  name: string;
  price: number;
  image: string;
  description?: string;
  event?: GiftEventTag;
  scope?: GiftEventTag;
}

const CHA_LINGERIE_DEFAULT_GIFTS: GiftItem[] = [
  {
    id: 'lingerie-renda-marfim',
    name: 'Conjunto Renda Marfim Delicate',
    price: 145,
    image: giftLingerieRendaImg,
    description: 'Medidas da noiva · Sutiã P · Calcinha P',
  },
  {
    id: 'lingerie-camisola-seda',
    name: 'Camisola & Robe de Seda Lilás Sutil',
    price: 195,
    image: giftCamisolaSedaImg,
    description: 'Tamanho M ou 38 · Toque acetinado suave',
  },
  {
    id: 'lingerie-autocuidado-laser',
    name: 'Kit Autocuidado · Depilação a Laser & Spa',
    price: 260,
    image: giftAutocuidadoSpaImg,
    description: 'Cuidado estético caseiro, óleos e séruns botânicos',
  },
  {
    id: 'lingerie-jogos-brinde',
    name: 'Caixa Jogos & Brinde para o Casal',
    price: 120,
    image: giftBrindeJogosImg,
    description: 'Cartas românticas e taças para a lua de mel',
  },
  {
    id: 'lingerie-tule-champagne',
    name: 'Conjunto Tule & Renda Champagne',
    price: 165,
    image: giftLingerieRendaImg,
    description: 'Medidas da noiva · Sutiã P · Calcinha P',
  },
  {
    id: 'lingerie-pijama-acetinado',
    name: 'Baby Doll & Pijama Acetinado Noiva',
    price: 155,
    image: giftCamisolaSedaImg,
    description: 'Tamanho M ou 38 · Leveza e conforto editorial',
  },
];

const DEFAULT_CHA_PANELA_ITEMS: GiftItem[] = CHA_PANELA_50_GIFTS.map((g) => ({
  id: g.id,
  name: g.title,
  price: g.value,
  image: g.coverUrl,
  description: g.description,
  event: 'panela',
  scope: 'panela',
}));

const DEFAULT_GIFTS: GiftItem[] = [
  ...EXTENDED_GIFTS,
  ...DEFAULT_CHA_PANELA_ITEMS,
  ...CHA_LINGERIE_DEFAULT_GIFTS.map((g) => ({
    ...g,
    event: 'lingerie' as GiftEventTag,
    scope: 'lingerie' as GiftEventTag,
  })),
];

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

interface ConfirmedOrderSummary {
  total: number;
  totalItems: number;
  paymentMethod: 'pix' | 'card';
  installments: number;
  installmentValue?: number;
  guestName: string;
  messageSaved: boolean;
  receiptUrl?: string;
  items: { id: string; name: string; qty: number; subtotal: number }[];
}

const PENDING_INFINITEPAY_KEY = 'wedding_pending_infinitepay_order';

function AcceptedBrandsStrip({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex flex-col items-center gap-2.5 ${compact ? 'pt-1' : 'pt-3 border-t border-[#1b3022]/10'}`}>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-700/25 bg-emerald-50 text-[10px] font-mono font-bold text-emerald-900 tracking-wide">
          PIX
        </span>
        <span className="inline-flex items-center px-2 py-1 rounded border border-[#1b3022]/15 bg-white text-[10px] font-sans font-extrabold text-[#1A1F71] tracking-wider">
          VISA
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#1b3022]/15 bg-white text-[10px] font-sans font-bold text-[#1b3022]">
          <span className="inline-flex items-center">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EB001B] inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#F79E1B] -ml-1 inline-block opacity-90" />
          </span>
          <span>Mastercard</span>
        </span>
        <span className="inline-flex items-center px-2 py-1 rounded border border-[#1b3022]/15 bg-white text-[10px] font-sans font-bold text-[#1b3022]">
          elo
        </span>
        <span className="inline-flex items-center px-2 py-1 rounded border border-[#1b3022]/15 bg-white text-[10px] font-sans font-bold text-[#006FCF]">
          AMEX
        </span>
        <span className="inline-flex items-center px-2 py-1 rounded border border-[#1b3022]/15 bg-white text-[10px] font-sans font-bold text-[#B31B1B]">
          Hipercard
        </span>
      </div>
      <div className="flex items-center justify-center gap-2 text-[11px] font-sans text-[#1b3022]/65">
        <Lock className="w-3 h-3 text-emerald-700 shrink-0" />
        <span>Compra 100% segura</span>
        <span aria-hidden="true">·</span>
        <span>Pix &amp; Cartão de Crédito</span>
      </div>
    </div>
  );
}

export default function GiftList({
  lockedCategory,
  defaultCategory = 'casamento',
  sectionId = 'presentes',
  titleOverride,
  subtitleOverride,
  showSubFilters = true,
}: GiftListProps = {}) {
  const {
    gifts: dbGifts,
    giftsInitialized,
    giftsLoading,
    giftsError,
    reloadGifts,
    settings,
    isAdminUser,
    isVisualEditing,
    setIsAdminPanelOpen,
    setActiveAdminTab,
    startGiftEditing,
    reorderGifts,
    submitMessage
  } = useApp();

  const [isReordering, setIsReordering] = useState(false);

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [selectedGiftDetailId, setSelectedGiftDetailId] = useState<string | null>(null);
  const [showCart, setShowCart] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card'>('pix');
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'payment' | 'confirmed'>('cart');

  // Checkout Mural Message & Payment state
  const [guestName, setGuestName] = useState('');
  const [muralMessage, setMuralMessage] = useState('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrderSummary | null>(null);

  // Dynamic QR code data URL & Direct Pix fallback state
  const [pixQrDataUrl, setPixQrDataUrl] = useState<string>('');
  const [copiedPixCode, setCopiedPixCode] = useState(false);
  const [copiedPixKey, setCopiedPixKey] = useState(false);
  const [isConfirmingPix, setIsConfirmingPix] = useState(false);

  // Automatic Checkout & Polling state (Pix & Credit Card)
  const [hasServerInfinitePayApi, setHasServerInfinitePayApi] = useState(false);
  const [serverInfinitePayHandle, setServerInfinitePayHandle] = useState<string>('');
  const [generatedInfinitePayUrl, setGeneratedInfinitePayUrl] = useState<string>('');
  const [activeOrderNsu, setActiveOrderNsu] = useState<string>('');
  const [isGeneratingInfinitePay, setIsGeneratingInfinitePay] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [infinitePayError, setInfinitePayError] = useState<string | null>(null);

  // Category, Filtering and Expand States
  const [categoryFilter, setCategoryFilter] = useState<GiftCategoryMain>(lockedCategory || defaultCategory);
  const [weddingSubFilter, setWeddingSubFilter] = useState<GiftCategorySub>('todos');
  const [visibleCount, setVisibleCount] = useState(12);
  const [sortOption, setSortOption] = useState<'default' | 'price-asc' | 'price-desc'>('default');
  const [failedImageGiftIds, setFailedImageGiftIds] = useState<Record<string, boolean>>({});

  const effectiveCategory: GiftCategoryMain = lockedCategory || categoryFilter;

  const { giftsList, usedGiftImagesSet } = useMemo(() => {
    const hiddenSet = new Set<string>(
      Array.isArray(settings.hiddenDefaultGiftIds) ? settings.hiddenDefaultGiftIds : []
    );
    const savedOrderIds = Array.isArray(settings.giftOrderIds) ? settings.giftOrderIds : [];
    const orderRankMap = new Map<string, number>(savedOrderIds.map((id, idx) => [id, idx]));

    if ((!dbGifts || dbGifts.length === 0) && !giftsInitialized) {
      const visibleDefaultCatalog = DEFAULT_GIFTS.filter((d) => !hiddenSet.has(d.id));
      const defaultList = visibleDefaultCatalog.map((g, idx) => ({
        id: g.id,
        name: g.name,
        description: g.description || '',
        paymentMessage: '',
        price: g.price,
        image: g.image,
        directLink: '',
        totalShares: 0,
        availableShares: 0,
        pixLink: '',
        quantity: 1,
        event: g.event,
        scope: g.scope,
        order: orderRankMap.has(g.id) ? orderRankMap.get(g.id)! : idx,
      }));
      if (sortOption === 'default') {
        defaultList.sort((a, b) => a.order - b.order);
      }
      return {
        giftsList: defaultList,
        usedGiftImagesSet: new Set(defaultList.map((d) => d.image.trim()).filter(Boolean)),
      };
    }

    const presentGifts = dbGifts;
    const usedUrls = new Set<string>(
      presentGifts
        .map((g) => canonicalGiftImageUrl(g.coverUrl))
        .filter((u) => Boolean(u) && !isKnownStaleGiftImageUrl(u))
    );

    const seenDbIds = new Set<string>();

    const dbList: Array<{
      id: string;
      name: string;
      description: string;
      paymentMessage: string;
      price: number;
      image: string;
      directLink: string;
      totalShares: number;
      availableShares: number;
      pixLink: string;
      quantity: number;
      event?: GiftEventTag;
      scope?: GiftEventTag;
      order: number;
    }> = [];

    const panelaSeedMap = new Map(CHA_PANELA_50_GIFTS.map((p) => [p.id, p]));

    presentGifts.forEach((g, idx) => {
      if (hiddenSet.has(g.id) || seenDbIds.has(g.id)) {
        return;
      }

      const rawUrl = normalizeGitHubUploadsUrl(g.coverUrl);
      const panelaRef = panelaSeedMap.get(g.id);
      const OLD_UTENSIL_TITLES = new Set([
        'Espátula de Silicone', 'Pincel Culinário', 'Descascador de Legumes',
        'Peneira de Inox', 'Funil Dobrável', 'Colher de Bambu', 'Escova de Pia',
        'Amassador de Alho', 'Cortador de Pizza', 'Concha de Silicone',
        'Saboneteira de Cerâmica', 'Porta-Esponja', 'Dispenser de Detergente',
        'Mini Bowls',
      ]);
      const shouldUpgradePanelaPlaceholder =
        Boolean(panelaRef) &&
        (!rawUrl ||
          rawUrl.includes('images.unsplash.com') ||
          rawUrl.includes('mlcdn.com.br') ||
          rawUrl.includes('676314-MLB82164010828') ||
          OLD_UTENSIL_TITLES.has(String(g.title || '').trim()));

      let resolvedImage = shouldUpgradePanelaPlaceholder ? panelaRef!.coverUrl : rawUrl;
      const resolvedTitle = shouldUpgradePanelaPlaceholder ? panelaRef!.title : g.title;
      const resolvedDescription = shouldUpgradePanelaPlaceholder
        ? panelaRef!.description || ''
        : g.description || '';

      if (isKnownStaleGiftImageUrl(resolvedImage)) {
        const recovered = findRecoveredGiftImage(g.id, resolvedTitle, usedUrls);
        if (recovered) {
          usedUrls.add(canonicalGiftImageUrl(recovered));
          resolvedImage = recovered;
        } else {
          resolvedImage = '';
        }
      }

      const finalCanonImg = canonicalGiftImageUrl(resolvedImage);
      if (finalCanonImg) {
        usedUrls.add(finalCanonImg);
      }
      seenDbIds.add(g.id);

      dbList.push({
        id: g.id,
        name: resolvedTitle,
        description: resolvedDescription,
        paymentMessage: g.paymentMessage || '',
        price: Number(g.value),
        image: resolvedImage,
        directLink: g.link || '',
        totalShares: g.totalShares || 0,
        availableShares: g.availableShares || 0,
        pixLink: g.pixLink || '',
        quantity: g.quantity || 1,
        event: g.event,
        scope: g.scope,
        order: Number.isFinite(Number(g.order)) ? Number(g.order) : idx
      });
    });

    CHA_PANELA_50_GIFTS.forEach((g, idx) => {
      if (hiddenSet.has(g.id) || seenDbIds.has(g.id)) {
        return;
      }
      seenDbIds.add(g.id);
      if (g.coverUrl) {
        usedUrls.add(canonicalGiftImageUrl(g.coverUrl));
      }
      dbList.push({
        id: g.id,
        name: g.title,
        description: g.description || '',
        paymentMessage: '',
        price: Number(g.value),
        image: g.coverUrl,
        directLink: '',
        totalShares: 0,
        availableShares: 0,
        pixLink: '',
        quantity: 1,
        event: 'panela',
        scope: 'panela',
        order: orderRankMap.has(g.id) ? orderRankMap.get(g.id)! : 1001 + idx,
      });
    });

    CHA_LINGERIE_DEFAULT_GIFTS.forEach((g, idx) => {
      if (hiddenSet.has(g.id) || seenDbIds.has(g.id)) {
        return;
      }
      seenDbIds.add(g.id);
      if (g.image) {
        usedUrls.add(canonicalGiftImageUrl(g.image));
      }
      dbList.push({
        id: g.id,
        name: g.name,
        description: g.description || '',
        paymentMessage: '',
        price: g.price,
        image: g.image,
        directLink: '',
        totalShares: 0,
        availableShares: 0,
        pixLink: '',
        quantity: 1,
        event: 'lingerie',
        scope: 'lingerie',
        order: orderRankMap.has(g.id) ? orderRankMap.get(g.id)! : 500 + idx,
      });
    });

    if (sortOption === 'default') {
      dbList.sort((a, b) => {
        const ordA = Number.isFinite(Number(a.order)) ? Number(a.order) : 999;
        const ordB = Number.isFinite(Number(b.order)) ? Number(b.order) : 999;
        if (ordA !== ordB) return ordA - ordB;
        const rankA = orderRankMap.has(a.id) ? orderRankMap.get(a.id)! : 999;
        const rankB = orderRankMap.has(b.id) ? orderRankMap.get(b.id)! : 999;
        if (rankA !== rankB) return rankA - rankB;
        return a.id.localeCompare(b.id);
      });
    }

    return { giftsList: dbList, usedGiftImagesSet: usedUrls };
  }, [dbGifts, giftsInitialized, sortOption, settings.hiddenDefaultGiftIds, settings.giftOrderIds]);

  const sortedAndFilteredGifts = useMemo(() => {
    let list = giftsList.filter((gift) => {
      if (effectiveCategory === 'cha_lingerie') {
        return isChaLingerieGift(gift);
      }
      if (effectiveCategory === 'cha_panela') {
        return isChaPanelaGift(gift);
      }
      if (!isCasamentoGift(gift)) return false;
      if (weddingSubFilter === 'brincadeiras') {
        return isBrincadeiraGift(gift);
      }
      if (weddingSubFilter === 'casa') {
        return !isBrincadeiraGift(gift) && gift.price >= 100;
      }
      return true;
    });

    if (list.length === 0 && giftsList.length > 0 && effectiveCategory === 'casamento' && weddingSubFilter === 'todos') {
      list = giftsList.filter((g) => isCasamentoGift(g));
    } else {
      list = [...list];
    }

    if (sortOption === 'price-asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortOption === 'price-desc') {
      list.sort((a, b) => b.price - a.price);
    }
    return list;
  }, [giftsList, sortOption, effectiveCategory, weddingSubFilter]);

  const giftsToRender = useMemo(() => {
    if (sortedAndFilteredGifts.length > visibleCount) {
      // Ensure collapsed count is always even so mobile 2-col grid never displays an orphaned trailing cell above "Ver mais"
      const evenCount = visibleCount % 2 === 0 ? visibleCount : Math.max(2, visibleCount - 1);
      return sortedAndFilteredGifts.slice(0, evenCount);
    }
    return sortedAndFilteredGifts;
  }, [sortedAndFilteredGifts, visibleCount]);

  const activeGiftDetail = useMemo(
    () => (selectedGiftDetailId ? giftsList.find((g) => g.id === selectedGiftDetailId) || null : null),
    [giftsList, selectedGiftDetailId]
  );

  useEffect(() => {
    if (!selectedGiftDetailId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedGiftDetailId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedGiftDetailId]);

  const realPixKey = settings.pixKey || 'laiannylealmelo@gmail.com';
  const realPixReceiver = settings.pixName || 'Laianny Leal Melo';

  const getUnitPrice = (gift: { price: number; totalShares: number }) => {
    return gift.totalShares > 0 ? gift.price / gift.totalShares : gift.price;
  };

  const updateQuantity = (id: string, delta: number) => {
    setQuantities(prev => {
      const fresh = { ...prev };
      const current = fresh[id] || 0;
      const next = current + delta;
      if (next <= 0) {
        delete fresh[id];
      } else {
        fresh[id] = next;
      }
      return fresh;
    });
  };

  const removeFromCart = (id: string) => {
    setQuantities(prev => {
      const fresh = { ...prev };
      delete fresh[id];
      return fresh;
    });
  };

  const getQuantity = (id: string) => quantities[id] || 0;

  const totalItems: number = Object.values(quantities).reduce<number>((acc, q) => acc + (q as number), 0);
  const isCartBarVisible = totalItems > 0 && !showCart && !activeGiftDetail;

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    if (isCartBarVisible) {
      document.body.dataset.giftCartVisible = 'true';
    } else {
      delete document.body.dataset.giftCartVisible;
    }
    window.dispatchEvent(
      new CustomEvent('wedding:gift-cart-bar', { detail: { visible: isCartBarVisible } })
    );
    return () => {
      delete document.body.dataset.giftCartVisible;
      window.dispatchEvent(new CustomEvent('wedding:gift-cart-bar', { detail: { visible: false } }));
    };
  }, [isCartBarVisible]);

  const cartItems = useMemo(() => {
    return Object.entries(quantities)
      .map(([id, qty]) => {
        const gift = giftsList.find(g => g.id === id);
        if (!gift || (qty as number) <= 0) return null;
        const unitPrice = getUnitPrice(gift);
        return {
          ...gift,
          qty: qty as number,
          unitPrice,
          subtotal: unitPrice * (qty as number)
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [quantities, giftsList]);

  const cartTotal: number = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + item.subtotal, 0);
  }, [cartItems]);

  const activeItemInfo = useMemo(() => {
    const activeIds = Object.keys(quantities);
    if (activeIds.length === 1) {
      const originalGift = dbGifts.find(g => g.id === activeIds[0]);
      if (originalGift) {
        return {
          qrCode: originalGift.qrCode,
          link: originalGift.link,
          pixLink: originalGift.pixLink,
          message: originalGift.paymentMessage
        };
      }
    }
    return null;
  }, [quantities, dbGifts]);

  // Generate dynamic BR Code Pix payload for the exact cart total
  const pixCopyPasteCode = useMemo(() => {
    if (activeItemInfo?.pixLink && Object.keys(quantities).length === 1 && (quantities[Object.keys(quantities)[0]] || 0) === 1) {
      return activeItemInfo.pixLink;
    }
    if (cartTotal <= 0) return '';
    return generatePixPayload({
      key: realPixKey,
      name: realPixReceiver,
      city: 'Barreiras',
      amount: cartTotal,
      txId: 'CASAMENTOLJ'
    });
  }, [activeItemInfo, quantities, cartTotal, realPixKey, realPixReceiver]);

  useEffect(() => {
    let active = true;
    if (!pixCopyPasteCode) {
      setPixQrDataUrl('');
      return;
    }
    QRCode.toDataURL(pixCopyPasteCode, {
      width: 260,
      margin: 2,
      color: {
        dark: '#1b3022',
        light: '#ffffff'
      }
    })
      .then(url => {
        if (active) setPixQrDataUrl(url);
      })
      .catch(err => {
        console.error('Erro ao gerar QR Code Pix:', err);
      });
    return () => {
      active = false;
    };
  }, [pixCopyPasteCode]);

  const openCart = () => {
    setCheckoutError(null);
    setCheckoutStep('cart');
    setShowCart(true);
  };

  const handleProceedToPayment = () => {
    setCheckoutError(null);
    if (muralMessage.trim() && !guestName.trim()) {
      setCheckoutError('Por favor, informe seu nome para que sua mensagem apareça no mural.');
      return;
    }
    setPaymentMethod('pix');
    setCheckoutStep('payment');
  };

  const completeConfirmedPayment = useCallback(
    async (params: {
      total: number;
      totalItems: number;
      paymentMethod: 'pix' | 'card';
      installments: number;
      guestName: string;
      muralMessageText: string;
      receiptUrl?: string;
      items: { id: string; name: string; qty: number; subtotal: number }[];
    }) => {
      let messageSaved = false;
      if (params.muralMessageText.trim()) {
        try {
          const res = await submitMessage({
            name: params.guestName.trim() || 'Convidado(a) Especial',
            content: params.muralMessageText.trim()
          });
          messageSaved = Boolean(res?.success);
        } catch {
          messageSaved = false;
        }
      }

      setConfirmedOrder({
        total: params.total,
        totalItems: params.totalItems,
        paymentMethod: params.paymentMethod,
        installments: params.installments,
        guestName: params.guestName.trim(),
        messageSaved,
        receiptUrl: params.receiptUrl,
        items: params.items
      });

      setQuantities({});
      setMuralMessage('');
      setActiveOrderNsu('');
      setGeneratedInfinitePayUrl('');
      setCheckoutError(null);
      setCheckoutStep('confirmed');
      setShowCart(true);

      try {
        localStorage.removeItem(PENDING_INFINITEPAY_KEY);
      } catch {
        // ignore storage errors
      }
    },
    [submitMessage]
  );

  // Check if server-level InfinitePay API Key or handle is configured
  useEffect(() => {
    let active = true;
    fetch('/api/infinitepay/status')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!active || !data) return;
        setHasServerInfinitePayApi(Boolean(data.configured));
        if (data.serverHandle) {
          setServerInfinitePayHandle(String(data.serverHandle));
        }
      })
      .catch(() => {
        // Silent fallback if endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  // Detect return redirect from InfinitePay checkout and strictly verify paid === true before confirming
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isReturnFromInfinitePay =
      params.get('pagamento') === 'confirmado' ||
      Boolean(params.get('transaction_nsu')) ||
      Boolean(params.get('receipt_url'));

    if (!isReturnFromInfinitePay) return;

    const receiptUrl = params.get('receipt_url') || undefined;
    const transactionNsu = params.get('transaction_nsu') || '';
    const orderNsu = params.get('order_nsu') || '';
    const slug = params.get('slug') || '';
    const captureMethodParam = params.get('capture_method') || '';

    let pendingRaw: string | null = null;
    try {
      pendingRaw = localStorage.getItem(PENDING_INFINITEPAY_KEY);
    } catch {
      pendingRaw = null;
    }

    const finalizeReturnedOrder = async () => {
      let pendingData: {
        total: number;
        totalItems: number;
        paymentMethod?: 'pix' | 'card';
        guestName: string;
        muralMessage: string;
        orderNsu?: string;
        items: { id: string; name: string; qty: number; subtotal: number }[];
      } | null = null;

      if (pendingRaw) {
        try {
          pendingData = JSON.parse(pendingRaw);
        } catch {
          pendingData = null;
        }
      }

      const effectiveOrderNsu = orderNsu || pendingData?.orderNsu || '';
      let isVerifiedPaid = false;
      let resolvedInstallments = 1;
      let resolvedMethod: 'pix' | 'card' =
        captureMethodParam === 'pix' || pendingData?.paymentMethod === 'pix' ? 'pix' : 'card';
      let resolvedTotal = pendingData?.total ?? 0;

      if (transactionNsu && effectiveOrderNsu && slug) {
        try {
          const checkRes = await fetch('/api/infinitepay/payment-check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              order_nsu: effectiveOrderNsu,
              transaction_nsu: transactionNsu,
              slug
            })
          });
          if (checkRes.ok) {
            const checkData = await checkRes.json();
            if (checkData?.paid === true) {
              isVerifiedPaid = true;
            }
            if (checkData?.installments) {
              resolvedInstallments = Number(checkData.installments);
            }
            if (checkData?.paid_amount) {
              resolvedTotal = Number(checkData.paid_amount) / 100;
            }
            if (checkData?.capture_method === 'pix') {
              resolvedMethod = 'pix';
            }
          }
        } catch {
          isVerifiedPaid = false;
        }
      }

      if (!isVerifiedPaid && effectiveOrderNsu) {
        try {
          const statusRes = await fetch(`/api/infinitepay/order-status/${encodeURIComponent(effectiveOrderNsu)}`);
          if (statusRes.ok) {
            const statusData = await statusRes.json();
            if (statusData?.paid === true) {
              isVerifiedPaid = true;
              if (statusData.installments) resolvedInstallments = Number(statusData.installments);
              if (statusData.paid_amount) resolvedTotal = Number(statusData.paid_amount) / 100;
              if (statusData.capture_method === 'pix') resolvedMethod = 'pix';
            }
          }
        } catch {
          isVerifiedPaid = false;
        }
      }

      if (isVerifiedPaid) {
        await completeConfirmedPayment({
          total: resolvedTotal,
          totalItems: pendingData?.totalItems ?? 0,
          paymentMethod: resolvedMethod,
          installments: resolvedInstallments,
          guestName: pendingData?.guestName ?? '',
          muralMessageText: pendingData?.muralMessage ?? '',
          receiptUrl,
          items: pendingData?.items ?? []
        });
      } else {
        if (effectiveOrderNsu) {
          setActiveOrderNsu(effectiveOrderNsu);
        }
        setPaymentMethod(resolvedMethod);
        setCheckoutStep('payment');
        setShowCart(true);
        setCheckoutError(
          'Aguardando confirmação automática da instituição financeira. Assim que o pagamento for compensado, a confirmação aparecerá aqui.'
        );
      }

      const cleanUrl = `${window.location.pathname}#presentes`;
      window.history.replaceState({}, '', cleanUrl);
    };

    void finalizeReturnedOrder();
  }, [completeConfirmedPayment]);

  useEffect(() => {
    setGeneratedInfinitePayUrl('');
    setActiveOrderNsu('');
    setInfinitePayError(null);
  }, [cartTotal, quantities, settings.infinitePayApiUrl]);

  const rawSettingsHandle = (settings.infinitePayHandle || '').trim().replace(/^@|^\$/, '');
  const infinitePayHandle =
    rawSettingsHandle && !rawSettingsHandle.startsWith('inchk_')
      ? rawSettingsHandle
      : serverInfinitePayHandle;
  const isInfinitePayReady = hasServerInfinitePayApi || Boolean(infinitePayHandle);
  const staticInfinitePayUrl = activeItemInfo?.link || settings.infinitePayLink;

  const persistPendingInfinitePayOrder = (orderNsu?: string, methodOverride?: 'pix' | 'card') => {
    try {
      let existingOrderNsu: string | undefined = orderNsu || activeOrderNsu || undefined;
      if (!existingOrderNsu) {
        const prevRaw = localStorage.getItem(PENDING_INFINITEPAY_KEY);
        if (prevRaw) {
          const prevParsed = JSON.parse(prevRaw);
          if (prevParsed?.orderNsu) existingOrderNsu = prevParsed.orderNsu;
        }
      }
      localStorage.setItem(
        PENDING_INFINITEPAY_KEY,
        JSON.stringify({
          total: cartTotal,
          totalItems,
          paymentMethod: methodOverride || paymentMethod,
          orderNsu: existingOrderNsu,
          guestName: guestName.trim(),
          muralMessage: muralMessage.trim(),
          items: cartItems.map(item => ({
            id: item.id,
            name: item.name,
            qty: item.qty,
            subtotal: item.subtotal
          }))
        })
      );
    } catch {
      // ignore localStorage quota issues
    }
  };

  const handleGenerateInfinitePayLink = useCallback(async () => {
    if (!isInfinitePayReady || cartItems.length === 0) return;
    setIsGeneratingInfinitePay(true);
    setInfinitePayError(null);
    const orderNsu = `casamento-${Date.now()}`;
    setActiveOrderNsu(orderNsu);
    persistPendingInfinitePayOrder(orderNsu, paymentMethod);

    try {
      const redirectUrl = `${window.location.origin}/?pagamento=confirmado#presentes`;
      const response = await fetch('/api/infinitepay/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: infinitePayHandle || undefined,
          apiUrl: settings.infinitePayApiUrl?.trim() || undefined,
          order_nsu: orderNsu,
          redirect_url: redirectUrl,
          items: cartItems.map(item => ({
            quantity: item.qty,
            price: Math.max(100, Math.round(item.unitPrice * 100)),
            description: item.name
          }))
        })
      });
      const data = await response.json();
      if (!response.ok || !data?.url) {
        setInfinitePayError(data?.error || 'Não foi possível gerar o link na API de pagamento.');
      } else {
        setGeneratedInfinitePayUrl(data.url);
        if (data?.order_nsu) {
          setActiveOrderNsu(data.order_nsu);
        }
      }
    } catch {
      setInfinitePayError('Erro de conexão ao gerar link de pagamento.');
    } finally {
      setIsGeneratingInfinitePay(false);
    }
  }, [isInfinitePayReady, cartItems, infinitePayHandle, settings.infinitePayApiUrl, paymentMethod]);

  const copyTextSafely = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below for iframe permissions
    }
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      return true;
    } catch {
      return false;
    }
  };

  const handleCopyPixCode = async () => {
    if (!pixCopyPasteCode) return;
    const ok = await copyTextSafely(pixCopyPasteCode);
    if (ok) {
      setCopiedPixCode(true);
      window.setTimeout(() => setCopiedPixCode(false), 2600);
    }
  };

  const handleCopyPixKey = async () => {
    if (!realPixKey) return;
    const ok = await copyTextSafely(realPixKey);
    if (ok) {
      setCopiedPixKey(true);
      window.setTimeout(() => setCopiedPixKey(false), 2600);
    }
  };

  const handleFinishDirectPix = async () => {
    if (isConfirmingPix) return;
    setIsConfirmingPix(true);
    try {
      await completeConfirmedPayment({
        total: cartTotal,
        totalItems,
        paymentMethod: 'pix',
        installments: 1,
        guestName: guestName.trim(),
        muralMessageText: muralMessage.trim(),
        items: cartItems.map(i => ({ id: i.id, name: i.name, qty: i.qty, subtotal: i.subtotal }))
      });
    } finally {
      setIsConfirmingPix(false);
    }
  };

  const checkOrderPaymentStatusOnce = useCallback(async (orderNsuToCheck: string) => {
    if (!orderNsuToCheck) return false;
    setIsCheckingStatus(true);
    try {
      const res = await fetch(`/api/infinitepay/order-status/${encodeURIComponent(orderNsuToCheck)}`);
      if (!res.ok) return false;
      const data = await res.json();
      if (data?.paid === true) {
        let pendingData: any = null;
        try {
          const raw = localStorage.getItem(PENDING_INFINITEPAY_KEY);
          if (raw) pendingData = JSON.parse(raw);
        } catch {
          pendingData = null;
        }
        await completeConfirmedPayment({
          total: data.paid_amount ? Number(data.paid_amount) / 100 : (pendingData?.total ?? cartTotal),
          totalItems: pendingData?.totalItems ?? totalItems,
          paymentMethod: data.capture_method === 'pix' || paymentMethod === 'pix' ? 'pix' : 'card',
          installments: Number(data.installments || 1),
          guestName: guestName.trim() || pendingData?.guestName || '',
          muralMessageText: muralMessage.trim() || pendingData?.muralMessage || '',
          receiptUrl: data.receipt_url,
          items:
            cartItems.length > 0
              ? cartItems.map(i => ({ id: i.id, name: i.name, qty: i.qty, subtotal: i.subtotal }))
              : (pendingData?.items ?? [])
        });
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      setIsCheckingStatus(false);
    }
  }, [cartItems, cartTotal, completeConfirmedPayment, guestName, muralMessage, paymentMethod, totalItems]);

  // Poll automatic webhook confirmation every 3s for both Pix & Credit Card
  useEffect(() => {
    if (!showCart || checkoutStep !== 'payment' || !activeOrderNsu || !isInfinitePayReady) return;
    const interval = window.setInterval(() => {
      void checkOrderPaymentStatusOnce(activeOrderNsu);
    }, 3000);
    return () => window.clearInterval(interval);
  }, [showCart, checkoutStep, activeOrderNsu, isInfinitePayReady, checkOrderPaymentStatusOnce]);

  // Auto-generate checkout link when payment step opens (for both Pix & Credit Card)
  useEffect(() => {
    if (
      showCart &&
      checkoutStep === 'payment' &&
      isInfinitePayReady &&
      cartItems.length > 0 &&
      !generatedInfinitePayUrl &&
      !isGeneratingInfinitePay &&
      !infinitePayError
    ) {
      void handleGenerateInfinitePayLink();
    }
  }, [
    showCart,
    checkoutStep,
    paymentMethod,
    isInfinitePayReady,
    cartItems.length,
    generatedInfinitePayUrl,
    isGeneratingInfinitePay,
    infinitePayError,
    handleGenerateInfinitePayLink
  ]);

  const persistNewGiftOrder = async (nextItems: typeof giftsList) => {
    if (isReordering) return;
    setIsReordering(true);
    try {
      const dbLookup = new Map<string, DbGift>((dbGifts || []).map((g) => [g.id, g]));
      const serialized = nextItems.map((item, idx) => {
        const existing = dbLookup.get(item.id);
        return {
          id: item.id,
          title: item.name,
          description: existing?.description || item.description || '',
          value: item.price,
          coverUrl: existing?.coverUrl || item.image,
          link: existing?.link || item.directLink || '',
          qrCode: existing?.qrCode || '',
          paymentMessage: existing?.paymentMessage || '',
          totalShares: existing?.totalShares || item.totalShares || 0,
          availableShares: existing?.availableShares || item.availableShares || 0,
          quantity: existing?.quantity || item.quantity || 1,
          pixLink: existing?.pixLink || item.pixLink || '',
          event: existing?.event || item.event,
          scope: existing?.scope || item.scope,
          order: idx,
        };
      });
      await reorderGifts(serialized);
    } catch (err) {
      console.error('Erro ao reordenar presentes:', err);
    } finally {
      setIsReordering(false);
    }
  };

  const handleMoveGiftStep = (giftId: string, delta: -1 | 1) => {
    const currentFilteredIdx = sortedAndFilteredGifts.findIndex((g) => g.id === giftId);
    const targetFilteredIdx = currentFilteredIdx + delta;
    if (currentFilteredIdx === -1 || targetFilteredIdx < 0 || targetFilteredIdx >= sortedAndFilteredGifts.length) {
      return;
    }
    const neighborId = sortedAndFilteredGifts[targetFilteredIdx].id;
    const copy = [...giftsList];
    const idxA = copy.findIndex((g) => g.id === giftId);
    const idxB = copy.findIndex((g) => g.id === neighborId);
    if (idxA === -1 || idxB === -1) return;
    const [moved] = copy.splice(idxA, 1);
    copy.splice(idxB, 0, moved);
    void persistNewGiftOrder(copy);
  };

  const currentStepNumber = checkoutStep === 'cart' ? 1 : checkoutStep === 'payment' ? 2 : 3;

  return (
    <section
      id={sectionId}
      className="relative bg-beige-linen py-8 px-4 md:px-8 flex flex-col items-center justify-start overflow-hidden pb-12"
    >
      <div className="absolute inset-0 opacity-5 bg-[radial-gradient(#1b3022_1.5px,transparent_1.5px)] [background-size:24px_24px] pointer-events-none" />

      <div className="w-full max-w-4xl z-10 flex flex-col items-center gap-6 text-center">
        {/* Header */}
        <div className="space-y-1 max-w-xl mx-auto relative group">
          <div className="flex items-center justify-center gap-4">
            {titleOverride ? (
              <h2 className="font-display text-4xl md:text-5xl text-[#1b3022] tracking-wide">
                {titleOverride}
              </h2>
            ) : (
              <EditableElement
                id="gift_list_title"
                field="giftListTitle"
                defaultContent="Lista de Presentes"
                className="font-display text-5xl md:text-6xl text-[#1b3022] tracking-wide"
              />
            )}
            {isAdminUser && isVisualEditing && (
              <button
                onClick={() => {
                  setActiveAdminTab('presentes');
                  setIsAdminPanelOpen(true);
                }}
                className="bg-gold-soft text-[#1b3022] p-2 rounded-full hover:scale-110 transition-transform active:scale-95 cursor-pointer"
                title="Adicionar Novo Presente"
              >
                <Plus className="w-6 h-6" />
              </button>
            )}
          </div>
          <div className="w-16 h-[1px] bg-gold-soft mx-auto my-3" />

          {subtitleOverride ? (
            <p className="font-serif text-sm italic text-[#1b3022]/80 leading-relaxed mt-2 max-w-lg mx-auto">
              {subtitleOverride}
            </p>
          ) : (
            <EditableElement
              id="gift_list_description"
              field="giftListDescription"
              type="textarea"
              defaultContent="Caso queira nos presentear (sendo totalmente opcional) criamos essa lista para evitar trocas e facilitar nossa mudança de cidade. Você pode contribuir avista ou parcelar em mais vezes. Cada gesto, grande ou pequeno, será guardado com carinho. Sua presença, no fim, continuará sendo o maior presente."
              className="font-serif text-sm italic text-[#1b3022]/80 leading-relaxed mt-2 max-w-lg mx-auto"
            />
          )}
        </div>

        {/* Category Switcher (Casamento vs Chá de Panela) */}
        {!lockedCategory && (
          <div className="w-full max-w-4xl flex flex-col items-center gap-3">
            <div className="inline-flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('casamento');
                  setVisibleCount(12);
                }}
                className={`px-5 py-2.5 rounded-full font-serif text-xs sm:text-sm uppercase tracking-[0.12em] transition-all cursor-pointer whitespace-nowrap border ${
                  effectiveCategory === 'casamento'
                    ? 'bg-[#1b3022] border-[#1b3022] text-white font-semibold shadow-sm'
                    : 'bg-white/80 border-[#1b3022]/15 text-[#1b3022]/75 hover:border-[#9b7a3c] hover:text-[#1b3022]'
                }`}
              >
                Presentes para o casamento
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('cha_panela');
                  setWeddingSubFilter('todos');
                  setVisibleCount(12);
                }}
                className={`px-5 py-2.5 rounded-full font-serif text-xs sm:text-sm uppercase tracking-[0.12em] transition-all cursor-pointer whitespace-nowrap border ${
                  effectiveCategory === 'cha_panela'
                    ? 'bg-[#1b3022] border-[#1b3022] text-white font-semibold shadow-sm'
                    : 'bg-white/80 border-[#1b3022]/15 text-[#1b3022]/75 hover:border-[#9b7a3c] hover:text-[#1b3022]'
                }`}
              >
                Presentes para chá de panela
              </button>
            </div>

            {showSubFilters && effectiveCategory === 'casamento' && (
              <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs font-serif pt-0.5">
                {[
                  { id: 'todos' as const, label: 'Todos do casamento' },
                  { id: 'brincadeiras' as const, label: 'Brincadeiras' },
                  { id: 'casa' as const, label: 'Casa & Cotas (a partir de R$ 100)' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setWeddingSubFilter(sub.id);
                      setVisibleCount(12);
                    }}
                    className={`px-3.5 py-1.5 rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                      weddingSubFilter === sub.id
                        ? 'bg-[#9b7a3c]/15 border-[#9b7a3c] text-[#1b3022] font-semibold'
                        : 'bg-white/60 border-[#1b3022]/15 text-[#1b3022]/65 hover:text-[#1b3022]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Filtering, Sorting & Cart Access Bar */}
        <div className="w-full max-w-4xl flex flex-col sm:flex-row justify-between items-center pb-3.5 border-b border-[#1b3022]/15 gap-3 text-center sm:text-left mt-1">
          <div className="flex flex-col sm:items-start items-center gap-0.5">
            <p className="font-mono text-xs text-[#1b3022]/75 tracking-wide font-semibold tabular-nums">
              Exibindo {giftsToRender.length} de {sortedAndFilteredGifts.length} presentes
            </p>
            <p className="font-sans text-[11px] text-[#1b3022]/60">
              {effectiveCategory === 'cha_panela'
                ? 'Itens para casa (R$ 20 a R$ 200) · Pix ou Cartão em até 12x'
                : effectiveCategory === 'cha_lingerie'
                ? 'Sugestões entre amigas · Pix ou Cartão em até 12x'
                : 'Pix sem taxas · Cartão de Crédito em até 12x'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <div className="flex items-center gap-2">
              <span className="font-serif text-xs text-[#1b3022]/75 font-semibold">Ordenar:</span>
              <select
                value={sortOption}
                onChange={(e) => {
                  setSortOption(e.target.value as 'default' | 'price-asc' | 'price-desc');
                  setVisibleCount(12);
                }}
                className="bg-white/80 rounded-xl border border-[#1b3022]/20 px-3 py-1.5 font-sans text-xs text-[#1b3022] focus:outline-none focus:border-[#1b3022] cursor-pointer"
              >
                <option value="default">Ordem Padrão</option>
                <option value="price-asc">Menor Preço primeiro</option>
                <option value="price-desc">Maior Preço primeiro</option>
              </select>
            </div>

            <button
              onClick={openCart}
              className="rounded-full bg-[#1b3022] hover:bg-[#112016] text-white px-5 py-2.5 font-sans text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0 shadow-sm"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-gold-soft" />
              <span className="tabular-nums">Carrinho ({totalItems})</span>
            </button>
          </div>
        </div>

        {giftsError && (
          <div className="w-full max-w-4xl rounded-2xl bg-red-50 border border-red-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-red-800 text-xs">
            <span className="font-medium break-words">{giftsError}</span>
            <button
              type="button"
              onClick={() => void reloadGifts()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Tentar novamente</span>
            </button>
          </div>
        )}

        {giftsLoading && (!dbGifts || dbGifts.length === 0) && (
          <div className="w-full max-w-4xl flex items-center justify-center gap-2 py-2 text-xs font-serif text-[#1b3022]/75">
            <Loader2 className="w-4 h-4 animate-spin text-[#1b3022]" />
            <span>Sincronizando presentes com o Firestore...</span>
          </div>
        )}

        {/* Product Grid — Zero Boxes, Zero Borders, Zero Shadows */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-10 sm:gap-x-8 sm:gap-y-12 w-full max-w-4xl items-stretch">
          {giftsToRender.map((gift, index) => {
            const qty = getQuantity(gift.id);
            const unitPrice = getUnitPrice(gift);
            const canReorderInline = isAdminUser && isVisualEditing && sortOption === 'default';
            const showPlaceholder = !gift.image || failedImageGiftIds[gift.id];
            return (
              <div
                key={gift.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedGiftDetailId(gift.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedGiftDetailId(gift.id);
                  }
                }}
                aria-label={`Ver detalhes do presente ${gift.name}`}
                className="gift-card-perf flex flex-col justify-between h-full bg-white/85 rounded-3xl border border-[#1b3022]/10 p-3 sm:p-4 shadow-sm hover:shadow-md overflow-hidden relative group transition-all cursor-pointer focus-visible:outline-none"
              >
                <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-[#f8f6f2] mb-3">
                  {showPlaceholder ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[#eeede7]/55 rounded-2xl">
                      <GiftIcon className="w-8 h-8 text-[#1b3022]/35 mb-2" />
                      <span className="font-serif text-xs text-[#1b3022]/70 line-clamp-2">{gift.name}</span>
                    </div>
                  ) : isVideoMediaUrl(gift.image) ? (
                    <SmartVideoPlayer
                      src={gift.image}
                      loop
                      initialMuted
                      controlsMode="compact"
                      controlsPositionClass="bottom-2 right-2"
                      className="w-full h-full"
                      videoClassName="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={gift.image}
                      alt={gift.name}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.recoveredTried) {
                          img.dataset.recoveredTried = '1';
                          const recovered = findRecoveredGiftImage(gift.id, gift.name, usedGiftImagesSet);
                          if (recovered && !img.src.endsWith(recovered)) {
                            img.src = recovered;
                            return;
                          }
                        }
                        setFailedImageGiftIds((prev) =>
                          prev[gift.id] ? prev : { ...prev, [gift.id]: true }
                        );
                      }}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  {qty > 0 && (
                    <div className="absolute top-2 left-2 rounded-full bg-[#1b3022] text-[#fdfaf6] font-mono text-[10px] font-bold px-2.5 py-1 tabular-nums shadow-xs">
                      {qty} no carrinho
                    </div>
                  )}
                  <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1b3022]/80 text-white text-[10px] font-sans font-semibold backdrop-blur-xs opacity-0 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="w-2.5 h-2.5 text-gold-soft" />
                    <span>Ver foto</span>
                  </span>
                </div>

                <div className="text-center space-y-1.5 flex-1 flex flex-col justify-between items-center px-1">
                  <div className="mb-2 w-full">
                    <h3 className="font-serif text-sm sm:text-base font-semibold text-[#1b3022] leading-snug line-clamp-4">
                      {gift.name}
                    </h3>
                    {gift.description && (
                      <p className="font-sans text-xs text-[#1b3022]/70 leading-relaxed line-clamp-4 mt-1">
                        {gift.description}
                      </p>
                    )}
                    <div className="flex flex-col items-center gap-0.5 mt-2">
                      <p className="font-mono text-sm font-bold text-[#1b3022] tabular-nums">
                        {gift.totalShares > 0
                          ? `Cota: R$ ${formatBRL(unitPrice)}`
                          : `R$ ${formatBRL(gift.price)}`}
                      </p>
                      <span className="font-sans text-[11px] text-[#1b3022]/60">
                        Pix ou Cartão de Crédito em até 12x
                      </span>
                      {gift.totalShares > 0 && (
                        <span className="text-[10px] text-gold-soft font-semibold">
                          {gift.availableShares} de {gift.totalShares} cotas livres
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Inline Editing & Reordering Controls for Admin */}
                  {isAdminUser && isVisualEditing && (
                    <div
                      className="absolute top-2 right-2 z-20 flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canReorderInline && (
                        <div className="flex items-center bg-[#1b3022]/90 text-white rounded-full p-0.5 shadow-lg border border-white/15">
                          <button
                            type="button"
                            disabled={index === 0 || isReordering}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveGiftStep(gift.id, -1);
                            }}
                            className="p-1 rounded-full hover:bg-white/15 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                            title="Subir posição"
                            aria-label="Subir presente"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index >= sortedAndFilteredGifts.length - 1 || isReordering}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveGiftStep(gift.id, 1);
                            }}
                            className="p-1 rounded-full hover:bg-white/15 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                            title="Descer posição"
                            aria-label="Descer presente"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startGiftEditing(gift.id);
                        }}
                        className="bg-gold-soft text-[#1b3022] p-2 rounded-full shadow-lg hover:scale-110 transition-transform active:scale-95 cursor-pointer"
                        title="Editar Presente"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Add to Cart / Quantity Selector */}
                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateQuantity(gift.id, 1);
                      }}
                      className="w-full rounded-full bg-[#1b3022] hover:bg-[#112016] text-white py-2.5 px-3 font-sans text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer mt-2 whitespace-nowrap shadow-xs"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 text-gold-soft" />
                      <span>Adicionar</span>
                    </button>
                  ) : (
                    <div
                      className="w-full rounded-full flex items-center justify-between border border-[#1b3022]/20 bg-[#fdfaf6] p-1 mt-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateQuantity(gift.id, -1);
                        }}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[#1b3022] hover:bg-[#1b3022]/10 active:scale-90 transition-all cursor-pointer"
                        title="Diminuir quantidade"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <span className="font-mono font-bold text-[#1b3022] tabular-nums min-w-[20px]">
                        {qty}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateQuantity(gift.id, 1);
                        }}
                        className="w-8 h-8 rounded-full bg-[#1b3022] hover:bg-[#112016] flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
                        title="Adicionar mais um"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Ver Mais / Ver Menos expansion panel */}
        {sortedAndFilteredGifts.length > giftsToRender.length && (
          <div className="mt-4 flex justify-center w-full">
            <button
              onClick={() => setVisibleCount(sortedAndFilteredGifts.length)}
              className="px-8 py-3 rounded-full bg-[#1b3022] hover:bg-[#112016] text-[#dfccb7] font-serif font-bold text-xs uppercase tracking-[0.2em] transition-all flex items-center gap-2 cursor-pointer active:scale-95 shadow-md"
            >
              Ver mais presentes
            </button>
          </div>
        )}
        {visibleCount > 12 && sortedAndFilteredGifts.length <= giftsToRender.length && (
          <div className="mt-4 flex justify-center w-full">
            <button
              onClick={() => setVisibleCount(12)}
              className="px-8 py-3 rounded-full border border-[#1b3022]/25 hover:border-[#9b7a3c] hover:text-[#9b7a3c] text-[#1b3022] font-serif font-bold text-xs uppercase tracking-[0.2em] transition-all flex items-center gap-2 cursor-pointer active:scale-95"
            >
              Ver menos presentes
            </button>
          </div>
        )}
      </div>

      {/* Floating Finalizar Compra Bar rendered via portal so content-visibility never clips fixed positioning */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isCartBarVisible && (
              <motion.div
                initial={{ y: 100, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 100, opacity: 0 }}
                className="fixed bottom-5 left-0 right-0 z-[60] flex justify-center px-4 pointer-events-none"
              >
                <button
                  type="button"
                  onClick={openCart}
                  className="pointer-events-auto bg-[#1b3022] hover:bg-[#112016] text-white py-3.5 px-5 rounded-2xl shadow-2xl flex items-center gap-4 cursor-pointer active:scale-98 transition-all w-full max-w-md border border-gold-soft/30"
                >
                  <div className="bg-white/10 p-2.5 rounded-xl relative shrink-0">
                    <ShoppingCart className="w-5 h-5 text-gold-soft" />
                    <span className="absolute -top-1.5 -right-1.5 bg-gold-soft text-[#1b3022] w-5 h-5 text-[10px] font-bold rounded-full flex items-center justify-center border border-[#1b3022] tabular-nums">
                      {totalItems}
                    </span>
                  </div>
                  <div className="flex flex-col text-left flex-1 min-w-0">
                    <span className="font-sans text-[11px] font-medium text-white/75 truncate">
                      {totalItems} {totalItems === 1 ? 'presente no carrinho' : 'presentes no carrinho'} · Pix ou Cartão
                    </span>
                    <span className="font-mono text-base font-bold text-gold-soft tabular-nums">
                      R$ {formatBRL(cartTotal)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-gold-soft text-[#1b3022] px-3.5 py-2 rounded-lg text-xs font-bold shrink-0 whitespace-nowrap shadow-xs">
                    <span>Comprar Presente</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Major-Brand Trustworthy Checkout Modal rendered via portal above navigation */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showCart && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9990] bg-[#0d1811]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
              >
                <motion.div
                  initial={{ scale: 0.96, y: 16 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.96, y: 16 }}
                  transition={{ duration: 0.2 }}
                  className="bg-[#fdfaf6] w-full max-w-2xl rounded-2xl shadow-2xl relative overflow-hidden border border-[#1b3022]/15 flex flex-col max-h-[92vh] text-left"
                >
                  {/* Top Checkout Header with Explicit Return Button */}
                  <div className="bg-white border-b border-[#1b3022]/10 px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (checkoutStep === 'payment') {
                            setCheckoutError(null);
                            setCheckoutStep('cart');
                          } else {
                            setShowCart(false);
                            setCheckoutStep('cart');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fdfaf6] border border-[#1b3022]/15 text-[#1b3022] hover:bg-[#1b3022] hover:text-white text-[11px] font-serif font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Voltar</span>
                      </button>

                      <div className="w-9 h-9 rounded-lg bg-[#1b3022] text-gold-soft flex items-center justify-center shrink-0">
                        {checkoutStep === 'confirmed' ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <ShoppingCart className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-serif text-base sm:text-xl font-bold text-[#1b3022] leading-tight truncate">
                          {checkoutStep === 'cart'
                            ? 'Carrinho de Presentes'
                            : checkoutStep === 'payment'
                            ? 'Pagamento'
                            : 'Pagamento Confirmado'}
                        </h3>
                        <div className="flex items-center gap-1.5 text-[11px] font-sans text-[#1b3022]/60">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate">Laianny &amp; João · Ambiente protegido</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowCart(false)}
                      className="p-2 rounded-lg text-[#1b3022]/70 hover:text-[#1b3022] hover:bg-[#1b3022]/5 transition-colors cursor-pointer shrink-0"
                      title="Fechar"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

              {/* 3-Step Checkout Stepper */}
              <div className="bg-[#fdfaf6] border-b border-[#1b3022]/10 px-5 sm:px-6 py-2.5 shrink-0">
                <div className="flex items-center justify-between max-w-md mx-auto">
                  {[
                    { num: 1, label: 'Carrinho' },
                    { num: 2, label: 'Pagamento' },
                    { num: 3, label: 'Confirmação' }
                  ].map((step, idx) => {
                    const isCompleted = currentStepNumber > step.num;
                    const isActive = currentStepNumber === step.num;
                    return (
                      <div key={step.num} className="flex items-center flex-1 last:flex-none">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-6 h-6 rounded-full text-[11px] font-mono font-bold flex items-center justify-center border transition-colors tabular-nums ${
                              isCompleted
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : isActive
                                ? 'bg-[#1b3022] border-[#1b3022] text-gold-soft'
                                : 'bg-white border-[#1b3022]/20 text-[#1b3022]/45'
                            }`}
                          >
                            {isCompleted ? <Check className="w-3.5 h-3.5" /> : step.num}
                          </div>
                          <span
                            className={`font-sans text-xs font-semibold whitespace-nowrap ${
                              isActive || isCompleted ? 'text-[#1b3022]' : 'text-[#1b3022]/45'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                        {idx < 2 && (
                          <div
                            className={`flex-1 h-[1px] mx-3 ${
                              currentStepNumber > step.num ? 'bg-emerald-700' : 'bg-[#1b3022]/15'
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Checkout Body */}
              <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
                {checkoutStep === 'cart' && (
                  <>
                    {cartItems.length === 0 ? (
                      <div className="py-12 px-6 bg-white rounded-2xl border border-[#1b3022]/10 text-center space-y-4">
                        <div className="w-12 h-12 rounded-full bg-[#fdfaf6] border border-[#1b3022]/10 flex items-center justify-center mx-auto text-[#1b3022]/60">
                          <ShoppingCart className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <p className="font-serif text-lg font-semibold text-[#1b3022]">
                            Seu carrinho está vazio
                          </p>
                          <p className="font-sans text-xs text-[#1b3022]/65 max-w-xs mx-auto">
                            Adicione quantos presentes desejar da lista para continuar para o pagamento via Pix ou cartão.
                          </p>
                        </div>
                        <button
                          onClick={() => setShowCart(false)}
                          className="bg-[#1b3022] hover:bg-[#112016] text-white px-6 py-2.5 rounded-xl font-sans text-xs font-semibold cursor-pointer transition-colors"
                        >
                          Escolher Presentes
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Itemized Cart Container */}
                        <div className="bg-white rounded-2xl border border-[#1b3022]/10 overflow-hidden">
                          <div className="px-4 py-3 bg-[#fdfaf6]/70 border-b border-[#1b3022]/10 flex items-center justify-between">
                            <span className="font-sans text-xs font-semibold text-[#1b3022]">
                              Itens selecionados ({totalItems})
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowCart(false)}
                              className="font-sans text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                            >
                              + Adicionar mais presentes
                            </button>
                          </div>

                          <div className="divide-y divide-[#1b3022]/10">
                            {cartItems.map(item => (
                              <div
                                key={item.id}
                                className="flex items-center gap-3.5 p-4"
                              >
                                {!item.image || failedImageGiftIds[item.id] ? (
                                  <div className="w-16 h-16 rounded-xl shrink-0 border border-[#1b3022]/10 bg-[#fdfaf6] flex items-center justify-center">
                                    <GiftIcon className="w-6 h-6 text-[#1b3022]/35" />
                                  </div>
                                ) : isVideoMediaUrl(item.image) ? (
                                  <video
                                    src={item.image}
                                    preload="none"
                                    muted
                                    playsInline
                                    className="w-16 h-16 rounded-xl object-cover shrink-0 border border-[#1b3022]/10 bg-[#fdfaf6]"
                                  />
                                ) : (
                                  <img
                                    src={item.image}
                                    alt={item.name}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      const img = e.currentTarget;
                                      if (!img.dataset.recoveredTried) {
                                        img.dataset.recoveredTried = '1';
                                        const recovered = findRecoveredGiftImage(item.id, item.name, usedGiftImagesSet);
                                        if (recovered && !img.src.endsWith(recovered)) {
                                          img.src = recovered;
                                          return;
                                        }
                                      }
                                      setFailedImageGiftIds((prev) =>
                                        prev[item.id] ? prev : { ...prev, [item.id]: true }
                                      );
                                    }}
                                    className="w-16 h-16 rounded-xl object-cover shrink-0 border border-[#1b3022]/10 bg-[#fdfaf6]"
                                  />
                                )}
                                <div className="flex-1 min-w-0 space-y-1">
                                  <h4 className="font-serif text-sm sm:text-base font-semibold text-[#1b3022] truncate">
                                    {item.name}
                                  </h4>
                                  <p className="font-mono text-[11px] text-[#1b3022]/60 tabular-nums">
                                    R$ {formatBRL(item.unitPrice)} cada
                                  </p>
                                  <div className="flex items-center gap-2 pt-0.5">
                                    <div className="inline-flex items-center bg-[#fdfaf6] border border-[#1b3022]/15 rounded-lg p-0.5">
                                      <button
                                        onClick={() => updateQuantity(item.id, -1)}
                                        className="w-6 h-6 rounded flex items-center justify-center text-[#1b3022] hover:bg-white cursor-pointer"
                                        title="Diminuir"
                                      >
                                        <Minus className="w-3 h-3" />
                                      </button>
                                      <span className="font-mono text-xs font-bold w-6 text-center text-[#1b3022] tabular-nums">
                                        {item.qty}
                                      </span>
                                      <button
                                        onClick={() => updateQuantity(item.id, 1)}
                                        className="w-6 h-6 rounded flex items-center justify-center text-[#1b3022] hover:bg-white cursor-pointer"
                                        title="Aumentar"
                                      >
                                        <Plus className="w-3 h-3" />
                                      </button>
                                    </div>
                                    <button
                                      onClick={() => removeFromCart(item.id)}
                                      className="inline-flex items-center gap-1 text-[11px] font-sans text-rose-700 hover:underline cursor-pointer ml-1"
                                      title="Remover item"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span className="hidden sm:inline">Remover</span>
                                    </button>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <p className="font-mono text-sm font-bold text-[#1b3022] tabular-nums">
                                    R$ {formatBRL(item.subtotal)}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Optional Mural Message at Checkout */}
                        <div className="bg-white border border-[#1b3022]/10 rounded-2xl p-4 sm:p-5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[#1b3022]">
                              <MessageSquare className="w-4 h-4 text-gold-soft shrink-0" />
                              <span className="font-serif text-sm font-bold">
                                Mensagem para o Mural dos Noivos
                              </span>
                            </div>
                            <span className="font-sans text-[11px] text-[#1b3022]/55">
                              Opcional
                            </span>
                          </div>
                          <p className="font-sans text-xs text-[#1b3022]/65 leading-relaxed">
                            Sua dedicatória será enviada e publicada automaticamente no Mural ao finalizar o presente.
                          </p>
                          <div className="grid grid-cols-1 gap-2.5">
                            <input
                              type="text"
                              value={guestName}
                              onChange={e => setGuestName(e.target.value)}
                              placeholder="Seu nome completo"
                              className="w-full bg-[#fdfaf6] border border-[#1b3022]/15 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#1b3022] font-sans focus:outline-none focus:border-[#1b3022]"
                            />
                            <textarea
                              rows={2}
                              value={muralMessage}
                              onChange={e => setMuralMessage(e.target.value)}
                              placeholder="Escreva uma mensagem especial para Laianny & João..."
                              className="w-full bg-[#fdfaf6] border border-[#1b3022]/15 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#1b3022] font-sans focus:outline-none focus:border-[#1b3022] leading-relaxed"
                            />
                          </div>
                        </div>

                        {checkoutError && (
                          <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3">
                            {checkoutError}
                          </div>
                        )}

                        {/* Order Summary Box */}
                        <div className="bg-white rounded-2xl border border-[#1b3022]/15 p-4 sm:p-5 space-y-3">
                          <div className="space-y-2 text-xs font-sans">
                            <div className="flex justify-between text-[#1b3022]/70">
                              <span>Subtotal ({totalItems} {totalItems === 1 ? 'item' : 'itens'})</span>
                              <span className="font-mono tabular-nums">R$ {formatBRL(cartTotal)}</span>
                            </div>
                            <div className="flex justify-between text-[#1b3022]/70">
                              <span>Taxa de conveniência (Pix)</span>
                              <span className="font-semibold text-emerald-700">Grátis</span>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-[#1b3022]/10 flex items-baseline justify-between gap-4">
                            <span className="font-serif text-base font-bold text-[#1b3022]">
                              Total do Pedido
                            </span>
                            <div className="text-right">
                              <p className="font-mono text-xl font-bold text-[#1b3022] tabular-nums">
                                R$ {formatBRL(cartTotal)}
                              </p>
                              <p className="font-sans text-[11px] text-[#1b3022]/65">
                                à vista no Pix ou parcelado no Cartão de Crédito
                              </p>
                            </div>
                          </div>

                          <button
                            onClick={handleProceedToPayment}
                            className="w-full bg-[#1b3022] hover:bg-[#112016] text-gold-soft py-3.5 px-5 rounded-xl font-sans text-xs sm:text-sm uppercase tracking-wider font-bold shadow-md active:scale-99 transition-all cursor-pointer flex items-center justify-center gap-2 mt-2"
                          >
                            <span>Continuar para o Pagamento</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <AcceptedBrandsStrip />
                        </div>
                      </>
                    )}
                  </>
                )}

                {checkoutStep === 'payment' && (
                  <div className="space-y-4">
                    {/* Compact Order Recap Strip */}
                    <div className="bg-white border border-[#1b3022]/10 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-sans text-[11px] text-[#1b3022]/60">
                          {totalItems} {totalItems === 1 ? 'presente' : 'presentes'} · Para {realPixReceiver}
                        </p>
                        <p className="font-mono text-base font-bold text-[#1b3022] tabular-nums">
                          Total base: R$ {formatBRL(cartTotal)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCheckoutStep('cart')}
                        className="font-sans text-xs font-semibold text-emerald-800 hover:underline cursor-pointer shrink-0"
                      >
                        Editar carrinho
                      </button>
                    </div>

                    {/* Payment Method Cards */}
                    <div className="space-y-2">
                      <p className="font-sans text-xs font-semibold text-[#1b3022]/80">
                        Escolha como prefere pagar:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[#1b3022]">
                        <button
                          type="button"
                          onClick={() => {
                            setCheckoutError(null);
                            setPaymentMethod('pix');
                          }}
                          className={`flex sm:flex-col items-center sm:items-start justify-between gap-2 p-3.5 border rounded-xl text-left transition-all cursor-pointer ${
                            paymentMethod === 'pix'
                              ? 'border-[#1b3022] bg-white shadow-sm ring-1 ring-[#1b3022]'
                              : 'border-[#1b3022]/15 bg-white/60 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <QrCode className="w-5 h-5 text-emerald-700 shrink-0" />
                            <div>
                              <span className="font-serif text-sm font-bold block leading-tight">Pix Automático</span>
                              <span className="font-sans text-[11px] text-emerald-700 font-medium">Confirmação automática · 0% taxa</span>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#1b3022] tabular-nums sm:mt-1">
                            R$ {formatBRL(cartTotal)}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setCheckoutError(null);
                            setPaymentMethod('card');
                          }}
                          className={`flex sm:flex-col items-center sm:items-start justify-between gap-2 p-3.5 border rounded-xl text-left transition-all cursor-pointer ${
                            paymentMethod === 'card'
                              ? 'border-[#1b3022] bg-white shadow-sm ring-1 ring-[#1b3022]'
                              : 'border-[#1b3022]/15 bg-white/60 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <CreditCard className="w-5 h-5 text-[#1b3022] shrink-0" />
                            <div>
                              <span className="font-serif text-sm font-bold block leading-tight">Cartão de Crédito</span>
                              <span className="font-sans text-[11px] text-[#1b3022]/65">À vista ou parcelado em até 12x</span>
                            </div>
                          </div>
                          <span className="font-sans text-xs font-bold text-emerald-800 sm:mt-1">
                            Pagar no Cartão →
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Active Payment Panel */}
                    <div className="bg-white border border-[#1b3022]/10 rounded-2xl p-4 sm:p-5 space-y-4">
                      {paymentMethod === 'pix' && (
                        <div className="space-y-4">
                          <div className="flex items-start justify-between gap-3 border-b border-[#1b3022]/10 pb-3">
                            <div>
                              <h4 className="font-serif text-base font-bold text-[#1b3022]">
                                Pagamento via Pix Automático
                              </h4>
                              <p className="font-sans text-xs text-[#1b3022]/70 mt-0.5 leading-relaxed">
                                {isInfinitePayReady
                                  ? 'Pague com QR Code ou Copia e Cola pelo checkout seguro e o site identifica automaticamente quando o Pix for concluído — sem precisar enviar comprovante!'
                                  : 'Escaneie o QR Code abaixo ou copie o código Pix Copia e Cola com o valor exato para transferir direto para os noivos — sem taxas.'}
                              </p>
                            </div>
                            <span className="font-mono text-sm font-bold text-emerald-800 tabular-nums shrink-0">
                              R$ {formatBRL(cartTotal)}
                            </span>
                          </div>

                          {isInfinitePayReady ? (
                            <div className="space-y-3">
                              {isGeneratingInfinitePay ? (
                                <div className="w-full bg-[#fdfaf6] border border-[#1b3022]/15 text-[#1b3022] py-4 px-4 rounded-xl font-sans text-xs flex items-center justify-center gap-2.5">
                                  <Loader2 className="w-4 h-4 animate-spin text-[#1b3022]" />
                                  <span>Preparando pagamento Pix automático...</span>
                                </div>
                              ) : generatedInfinitePayUrl ? (
                                <div className="space-y-3 bg-emerald-50/75 border border-emerald-200 rounded-xl p-4">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-emerald-900">
                                      <Loader2 className="w-4 h-4 animate-spin text-emerald-700 shrink-0" />
                                      <span className="font-sans text-xs font-bold">
                                        Aguardando confirmação automática do seu Pix...
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isCheckingStatus}
                                      onClick={() => void checkOrderPaymentStatusOnce(activeOrderNsu)}
                                      className="inline-flex items-center gap-1 text-[11px] font-sans font-bold text-emerald-900 hover:underline cursor-pointer disabled:opacity-60 shrink-0"
                                    >
                                      <RefreshCw className={`w-3 h-3 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                                      <span>Verificar agora</span>
                                    </button>
                                  </div>

                                  <a
                                    href={generatedInfinitePayUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => persistPendingInfinitePayOrder(activeOrderNsu, 'pix')}
                                    className="w-full bg-[#1b3022] hover:bg-[#0f1f15] text-gold-soft py-4 px-4 rounded-xl font-sans text-xs sm:text-sm uppercase tracking-wider font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                                  >
                                    <QrCode className="w-4 h-4" />
                                    <span>Pagar com Pix (R$ {formatBRL(cartTotal)})</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>

                                  <p className="font-sans text-[11px] text-emerald-950/75 text-center leading-relaxed">
                                    Ao concluir o Pix no aplicativo do seu banco, esta página reconhece o pagamento automaticamente e exibe os parabéns!
                                  </p>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleGenerateInfinitePayLink()}
                                  className="w-full bg-[#1b3022] hover:bg-[#0f1f15] text-white py-4 px-4 rounded-xl font-sans text-xs uppercase tracking-wider font-semibold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                                >
                                  <QrCode className="w-4 h-4 text-gold-soft" />
                                  <span>Gerar Pix para Pagamento</span>
                                </button>
                              )}

                              {infinitePayError && (
                                <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3 space-y-1.5">
                                  <p>{infinitePayError}</p>
                                  <button
                                    type="button"
                                    onClick={() => void handleGenerateInfinitePayLink()}
                                    className="font-sans font-bold text-xs underline cursor-pointer"
                                  >
                                    Tentar novamente →
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-col sm:flex-row items-center gap-5 bg-[#fdfaf6] border border-[#1b3022]/10 rounded-2xl p-4">
                                <div className="p-3 bg-white rounded-xl border border-[#1b3022]/15 shadow-xs shrink-0 flex flex-col items-center gap-2">
                                  {activeItemInfo?.qrCode ? (
                                    <img
                                      src={activeItemInfo.qrCode}
                                      alt="QR Code Pix"
                                      className="w-44 h-44 object-contain"
                                    />
                                  ) : pixQrDataUrl ? (
                                    <img
                                      src={pixQrDataUrl}
                                      alt="QR Code Pix com valor total"
                                      className="w-44 h-44 object-contain"
                                    />
                                  ) : (
                                    <div className="w-44 h-44 flex items-center justify-center text-xs text-gray-400">
                                      Gerando QR Code...
                                    </div>
                                  )}
                                  <span className="font-mono text-xs font-bold text-emerald-800 tabular-nums">
                                    R$ {formatBRL(cartTotal)}
                                  </span>
                                </div>

                                <div className="flex-1 w-full space-y-3 text-left">
                                  <div className="bg-white border border-[#1b3022]/10 rounded-xl p-3 space-y-1.5">
                                    <p className="font-sans text-[11px] text-[#1b3022]/60">
                                      Favorecido: <strong className="text-[#1b3022]">{realPixReceiver}</strong>
                                    </p>
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="font-mono text-xs text-[#1b3022] font-semibold truncate">
                                        Chave Pix: {realPixKey}
                                      </p>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyPixKey()}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#fdfaf6] border border-[#1b3022]/15 text-[11px] font-sans font-semibold text-[#1b3022] hover:bg-[#1b3022] hover:text-white transition-colors cursor-pointer shrink-0"
                                      >
                                        {copiedPixKey ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                        <span>{copiedPixKey ? 'Copiada!' : 'Copiar Chave'}</span>
                                      </button>
                                    </div>
                                  </div>

                                  {pixCopyPasteCode && (
                                    <div className="space-y-2">
                                      <input
                                        type="text"
                                        readOnly
                                        value={pixCopyPasteCode}
                                        onClick={(e) => e.currentTarget.select()}
                                        aria-label="Código Pix Copia e Cola"
                                        className="w-full bg-white border border-[#1b3022]/15 rounded-xl px-3 py-2 font-mono text-[10px] text-[#1b3022]/80 focus:outline-none select-all"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyPixCode()}
                                        className="w-full bg-white hover:bg-emerald-50 border border-[#1b3022]/20 text-[#1b3022] py-2.5 px-3.5 rounded-xl font-sans text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                      >
                                        {copiedPixCode ? (
                                          <>
                                            <Check className="w-4 h-4 text-emerald-700" />
                                            <span className="text-emerald-800">Código Pix Copia e Cola copiado!</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="w-3.5 h-3.5 text-emerald-700" />
                                            <span>Copiar Código Pix (Copia e Cola)</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={isConfirmingPix}
                                onClick={() => void handleFinishDirectPix()}
                                className="w-full bg-[#1b3022] hover:bg-[#0f1f15] disabled:opacity-60 text-gold-soft py-4 px-4 rounded-xl font-sans text-xs sm:text-sm uppercase tracking-wider font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer active:scale-99"
                              >
                                {isConfirmingPix ? (
                                  <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>Confirmando seu Pix...</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>Já finalizei o Pix — Confirmar Pagamento</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}

                          {activeItemInfo?.message && (
                            <div className="bg-[#fdfaf6] p-3 rounded-xl border border-gold-soft/30 text-center">
                              <p className="font-serif text-xs italic text-[#1b3022]">{activeItemInfo.message}</p>
                            </div>
                          )}
                        </div>
                      )}

                      {paymentMethod === 'card' && (
                        <div className="space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#1b3022]/10">
                            <div>
                              <h4 className="font-serif text-base font-bold text-[#1b3022]">
                                Pagamento no Cartão de Crédito
                              </h4>
                              <p className="font-sans text-xs text-[#1b3022]/70 mt-0.5 leading-relaxed">
                                Os valores exatos das parcelas (1x a 12x) e a proteção da compra são exibidos diretamente no checkout seguro do Cartão de Crédito.
                              </p>
                            </div>
                          </div>

                          {/* Credit Card Checkout Link Action */}
                          {isInfinitePayReady ? (
                            <div className="space-y-3">
                              {isGeneratingInfinitePay ? (
                                <div className="w-full bg-[#fdfaf6] border border-[#1b3022]/15 text-[#1b3022] py-4 px-4 rounded-xl font-sans text-xs flex items-center justify-center gap-2.5">
                                  <Loader2 className="w-4 h-4 animate-spin text-[#1b3022]" />
                                  <span>Preparando checkout do Cartão de Crédito...</span>
                                </div>
                              ) : generatedInfinitePayUrl ? (
                                <div className="space-y-3 bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
                                  <div className="flex items-center justify-between gap-2">
                                    <div>
                                      <p className="font-sans text-xs font-bold text-emerald-950">
                                        Checkout de Cartão de Crédito pronto
                                      </p>
                                      <p className="font-sans text-[11px] text-emerald-900/80">
                                        Consulte o valor exato de cada parcela e finalize diretamente no link seguro abaixo.
                                      </p>
                                    </div>
                                    <span className="font-mono text-sm font-bold text-emerald-900 tabular-nums shrink-0">
                                      R$ {formatBRL(cartTotal)}
                                    </span>
                                  </div>
                                  <a
                                    href={generatedInfinitePayUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => persistPendingInfinitePayOrder(activeOrderNsu, 'card')}
                                    className="w-full bg-[#1b3022] hover:bg-[#0f1f15] text-gold-soft py-4 px-4 rounded-xl font-sans text-xs sm:text-sm uppercase tracking-wider font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                                  >
                                    <ExternalLink className="w-4 h-4" />
                                    <span>Pagar com Cartão de Crédito</span>
                                  </a>
                                  <p className="font-sans text-[11px] text-emerald-900/75 text-center">
                                    Após concluir o pagamento no Cartão de Crédito, esta tela confirma automaticamente com sucesso.
                                  </p>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleGenerateInfinitePayLink()}
                                  className="w-full bg-[#1b3022] hover:bg-[#0f1f15] text-white py-4 px-4 rounded-xl font-sans text-xs uppercase tracking-wider font-semibold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                                >
                                  <CreditCard className="w-4 h-4 text-gold-soft" />
                                  <span>Pagar com Cartão de Crédito</span>
                                </button>
                              )}

                              {infinitePayError && (
                                <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3 space-y-1.5">
                                  <p>{infinitePayError}</p>
                                  <button
                                    type="button"
                                    onClick={() => void handleGenerateInfinitePayLink()}
                                    className="font-sans font-bold text-xs underline cursor-pointer"
                                  >
                                    Tentar gerar novamente →
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : staticInfinitePayUrl ? (
                            <div className="space-y-3 bg-[#fdfaf6] border border-[#1b3022]/15 rounded-xl p-4">
                              <p className="font-sans text-xs text-[#1b3022]/75">
                                Clique abaixo para visualizar as parcelas e finalizar seu pagamento com segurança no Cartão de Crédito.
                              </p>
                              <a
                                href={staticInfinitePayUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => persistPendingInfinitePayOrder(activeOrderNsu, 'card')}
                                className="w-full bg-[#1b3022] hover:bg-[#0f1f15] text-gold-soft py-4 px-4 rounded-xl font-sans text-xs sm:text-sm uppercase tracking-wider font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                              >
                                <ExternalLink className="w-4 h-4" />
                                <span>Pagar com Cartão de Crédito</span>
                              </a>
                            </div>
                          ) : (
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                              <p className="font-sans text-xs font-bold text-amber-950">
                                Pagamento parcelado via API indisponível no momento
                              </p>
                              <p className="font-sans text-xs text-amber-900 leading-relaxed">
                                {isAdminUser
                                  ? 'Verifique a variável INFINITEPAY_API_KEY no servidor ou configure o link alternativo no Painel Admin.'
                                  : 'Você pode pagar via Pix na aba ao lado.'}
                              </p>
                              <div className="flex flex-wrap gap-3">
                                {isAdminUser && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowCart(false);
                                      setActiveAdminTab('geral');
                                      setIsAdminPanelOpen(true);
                                    }}
                                    className="text-xs font-sans font-bold text-emerald-900 underline cursor-pointer"
                                  >
                                    Abrir Admin →
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setPaymentMethod('pix')}
                                  className="text-xs font-sans font-bold text-[#1b3022] underline cursor-pointer"
                                >
                                  Ir para Pix →
                                </button>
                              </div>
                            </div>
                          )}

                          {activeItemInfo?.message && (
                            <p className="font-serif text-xs italic text-[#1b3022]/70 text-center">
                              {activeItemInfo.message}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {checkoutError && (
                      <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl p-3">
                        {checkoutError}
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutError(null);
                          setCheckoutStep('cart');
                        }}
                        className="w-full py-2.5 px-4 rounded-xl border border-[#1b3022]/20 text-[#1b3022] hover:bg-[#1b3022]/5 font-serif text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Voltar para o carrinho</span>
                      </button>

                      <AcceptedBrandsStrip compact />
                    </div>
                  </div>
                )}

                {checkoutStep === 'confirmed' && confirmedOrder && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="py-2 space-y-5 text-center"
                  >
                    <div className="relative w-20 h-20 rounded-full bg-emerald-50 border-2 border-emerald-400 flex items-center justify-center mx-auto text-emerald-700 shadow-lg">
                      <CheckCircle2 className="w-10 h-10" />
                      <Sparkles className="w-5 h-5 text-gold-soft absolute -top-1 -right-1 animate-pulse" />
                    </div>

                    <div className="space-y-1.5">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono text-[10px] uppercase tracking-widest font-bold">
                        <Check className="w-3 h-3" />
                        {confirmedOrder.paymentMethod === 'pix'
                          ? 'Pix Confirmado Automaticamente'
                          : 'Pagamento Aprovado'}
                      </span>
                      <h3 className="font-display text-4xl sm:text-5xl text-[#1b3022] pt-1">
                        {confirmedOrder.paymentMethod === 'pix'
                          ? 'Parabéns! Pix realizado com sucesso!'
                          : 'Parabéns! Pagamento realizado com sucesso!'}
                      </h3>
                      <p className="font-serif text-sm italic text-[#1b3022]/80 px-2 max-w-md mx-auto">
                        Muito obrigado{confirmedOrder.guestName ? `, ${confirmedOrder.guestName}` : ''}! Seu presente foi identificado e confirmado pelo sistema.
                      </p>
                    </div>

                    <div className="bg-white border border-[#1b3022]/10 rounded-2xl p-4 sm:p-5 text-left space-y-3">
                      <div className="flex justify-between items-center border-b border-[#1b3022]/10 pb-2.5">
                        <span className="font-sans text-xs font-semibold text-[#1b3022]/70">
                          {confirmedOrder.total > 0 ? 'Total Confirmado' : 'Status do Pagamento'}
                        </span>
                        <span className="font-mono text-base font-bold text-emerald-deep tabular-nums">
                          {confirmedOrder.total > 0 ? `R$ ${formatBRL(confirmedOrder.total)}` : 'Aprovado'}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-xs font-sans">
                        <span className="text-[#1b3022]/70">Forma de Pagamento</span>
                        <span className="font-semibold text-[#1b3022] tabular-nums">
                          {confirmedOrder.paymentMethod === 'pix'
                            ? 'Pix'
                            : confirmedOrder.installments > 1
                            ? confirmedOrder.installmentValue
                              ? `Cartão de Crédito (${confirmedOrder.installments}x de R$ ${formatBRL(confirmedOrder.installmentValue)})`
                              : `Cartão de Crédito (${confirmedOrder.installments}x)`
                            : 'Cartão de Crédito'}
                        </span>
                      </div>

                      {confirmedOrder.items.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-[#1b3022]/10">
                          <p className="font-sans text-[11px] text-[#1b3022]/60 font-semibold">
                            Itens ({confirmedOrder.totalItems}):
                          </p>
                          {confirmedOrder.items.map(item => (
                            <div key={item.id} className="flex justify-between text-xs font-sans text-[#1b3022]">
                              <span className="truncate pr-2">
                                {item.qty}x {item.name}
                              </span>
                              <span className="font-mono shrink-0 tabular-nums">
                                R$ {formatBRL(item.subtotal)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {confirmedOrder.receiptUrl && (
                        <a
                          href={confirmedOrder.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 py-2.5 px-3 rounded-xl font-sans text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Ver Comprovante do Pagamento</span>
                        </a>
                      )}

                      {confirmedOrder.messageSaved && (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-2 text-emerald-800 text-xs font-sans">
                          <MessageSquare className="w-4 h-4 shrink-0" />
                          <span>Sua mensagem já foi publicada no Mural de Mensagens!</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowCart(false);
                        setCheckoutStep('cart');
                      }}
                      className="w-full bg-[#1b3022] hover:bg-[#112016] text-gold-soft py-3.5 rounded-xl font-sans text-xs uppercase tracking-wider font-bold shadow-md cursor-pointer transition-all inline-flex items-center justify-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Voltar para o Convite</span>
                    </button>
                  </motion.div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
          </AnimatePresence>,
          document.body
        )}

      {/* Gift Detail Modal — Uncropped Legible Photo, Full Info & Traditional Cart CTA */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {activeGiftDetail && (() => {
              const detailQty = getQuantity(activeGiftDetail.id);
              const detailUnitPrice = getUnitPrice(activeGiftDetail);
              const detailIsVideo = Boolean(activeGiftDetail.image && isVideoMediaUrl(activeGiftDetail.image));
              const detailMissingMedia = !activeGiftDetail.image || failedImageGiftIds[activeGiftDetail.id];

              return (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setSelectedGiftDetailId(null)}
                  className="fixed inset-0 z-[9985] bg-[#0d1811]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
                >
                  <motion.div
                    initial={{ scale: 0.96, y: 16 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.96, y: 16 }}
                    transition={{ duration: 0.2 }}
                    onClick={(e) => e.stopPropagation()}
                    className="bg-[#fdfaf6] w-full max-w-2xl rounded-2xl shadow-2xl relative overflow-hidden border border-[#1b3022]/15 flex flex-col max-h-[92vh] text-left"
                  >
                    {/* Header */}
                    <div className="bg-white border-b border-[#1b3022]/10 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedGiftDetailId(null)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fdfaf6] border border-[#1b3022]/15 text-[#1b3022] hover:bg-[#1b3022] hover:text-white text-[11px] font-serif font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Voltar</span>
                      </button>

                      <span className="font-serif text-sm sm:text-base font-bold text-[#1b3022] truncate">
                        Detalhes do Presente
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedGiftDetailId(null)}
                        aria-label="Fechar detalhes do presente"
                        className="p-2 rounded-lg text-[#1b3022]/70 hover:text-[#1b3022] hover:bg-[#1b3022]/5 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Scrollable Photo + Details Body */}
                    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
                      <div className="w-full rounded-2xl bg-white border border-[#1b3022]/10 p-3 flex items-center justify-center min-h-[220px] max-h-[50vh] overflow-hidden shadow-xs">
                        {detailMissingMedia ? (
                          <div className="py-10 flex flex-col items-center justify-center text-center gap-2">
                            <GiftIcon className="w-12 h-12 text-[#1b3022]/30" />
                            <span className="font-serif text-sm text-[#1b3022]/70">
                              {activeGiftDetail.name}
                            </span>
                          </div>
                        ) : detailIsVideo ? (
                          <SmartVideoPlayer
                            src={activeGiftDetail.image}
                            autoPlay
                            loop
                            initialMuted={false}
                            controlsMode="full"
                            preserveNaturalRatio
                            className="w-full max-h-[44vh] rounded-xl overflow-hidden flex items-center justify-center !bg-transparent"
                            videoClassName="max-h-[44vh] w-auto max-w-full mx-auto rounded-xl object-contain"
                          />
                        ) : (
                          <img
                            src={activeGiftDetail.image}
                            alt={activeGiftDetail.name}
                            referrerPolicy="no-referrer"
                            onError={() => {
                              setFailedImageGiftIds((prev) =>
                                prev[activeGiftDetail.id] ? prev : { ...prev, [activeGiftDetail.id]: true }
                              );
                            }}
                            className="max-h-[45vh] w-auto max-w-full object-contain rounded-xl mx-auto"
                          />
                        )}
                      </div>

                      <div className="bg-white rounded-2xl border border-[#1b3022]/10 p-4 sm:p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <h3 className="font-serif text-lg sm:text-2xl font-bold text-[#1b3022] leading-snug flex-1 min-w-[200px]">
                            {activeGiftDetail.name}
                          </h3>
                          <div className="text-left sm:text-right shrink-0">
                            <p className="font-mono text-xl sm:text-2xl font-bold text-[#1b3022] tabular-nums">
                              {activeGiftDetail.totalShares > 0
                                ? `Cota: R$ ${formatBRL(detailUnitPrice)}`
                                : `R$ ${formatBRL(activeGiftDetail.price)}`}
                            </p>
                            {activeGiftDetail.totalShares > 0 && (
                              <p className="text-xs font-sans font-semibold text-emerald-800 mt-0.5 tabular-nums">
                                {activeGiftDetail.availableShares} de {activeGiftDetail.totalShares} cotas livres
                              </p>
                            )}
                          </div>
                        </div>

                        <p className="font-sans text-xs text-[#1b3022]/65">
                          Pix sem taxas · Cartão de Crédito em até 12x
                        </p>

                        {activeGiftDetail.description && (
                          <div className="pt-3 border-t border-[#1b3022]/10">
                            <p className="font-sans text-sm text-[#1b3022]/85 leading-relaxed whitespace-pre-line">
                              {activeGiftDetail.description}
                            </p>
                          </div>
                        )}

                        {activeGiftDetail.paymentMessage && (
                          <div className="bg-[#fdfaf6] border border-gold-soft/40 rounded-xl p-3.5">
                            <p className="font-serif italic text-xs sm:text-sm text-[#1b3022]/90 leading-relaxed">
                              &ldquo;{activeGiftDetail.paymentMessage}&rdquo;
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Sticky Cart & Buy Action Footer */}
                    <div className="bg-white border-t border-[#1b3022]/10 px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                      <div className="flex items-center justify-between sm:justify-start gap-3">
                        <div className="inline-flex items-center bg-[#fdfaf6] p-1 rounded-xl border border-[#1b3022]/15">
                          <button
                            type="button"
                            disabled={detailQty <= 0}
                            onClick={() => updateQuantity(activeGiftDetail.id, -1)}
                            className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-[#1b3022] shadow-xs border border-[#1b3022]/10 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                            title="Diminuir quantidade"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="font-mono font-bold text-sm text-[#1b3022] tabular-nums min-w-[34px] text-center">
                            {detailQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(activeGiftDetail.id, 1)}
                            className="w-9 h-9 rounded-lg bg-[#1b3022] hover:bg-[#112016] flex items-center justify-center text-white shadow-xs cursor-pointer"
                            title="Adicionar mais um"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (detailQty === 0) {
                              updateQuantity(activeGiftDetail.id, 1);
                            } else {
                              setSelectedGiftDetailId(null);
                              openCart();
                            }
                          }}
                          className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-[#1b3022]/25 bg-[#fdfaf6] hover:bg-[#1b3022]/5 text-[#1b3022] font-sans text-xs font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
                        >
                          <ShoppingCart className="w-4 h-4 text-[#1b3022]" />
                          <span>
                            {detailQty === 0
                              ? 'Adicionar ao Carrinho'
                              : `Ver Carrinho (${totalItems})`}
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (detailQty === 0) {
                            updateQuantity(activeGiftDetail.id, 1);
                          }
                          setSelectedGiftDetailId(null);
                          openCart();
                        }}
                        className="flex-1 bg-[#1b3022] hover:bg-[#112016] text-gold-soft py-3 px-5 rounded-xl font-sans text-xs sm:text-sm uppercase tracking-wider font-bold shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-99 whitespace-nowrap"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>
                          Comprar Presente · R${' '}
                          {formatBRL(detailUnitPrice * Math.max(1, detailQty))}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              );
            })()}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
}
