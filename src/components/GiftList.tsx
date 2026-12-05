import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShoppingBag, Plus, Minus, X, Wallet, CreditCard, Landmark, FileText, Check, Copy, ExternalLink, ArrowRight, Edit2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EXTENDED_GIFTS } from '../data/gifts';
import EditableElement from './EditableElement';

interface GiftItem {
  id: string;
  name: string;
  price: number;
  image: string;
}

const DEFAULT_GIFTS: GiftItem[] = [
  ...EXTENDED_GIFTS
];

export default function GiftList() {
  const { 
    gifts: dbGifts, settings, isAdminUser, isVisualEditing, 
    setIsAdminPanelOpen, setActiveAdminTab, startGiftEditing 
  } = useApp();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [showCart, setShowCart] = useState(false);
  const [copied, setCopied] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card' | 'boleto' | 'transfer'>('pix');
  const [installments, setInstallments] = useState<number>(1);
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'payment'>('cart');
  
  // Filtering and expand States
  const [visibleCount, setVisibleCount] = useState(6);
  const [sortOption, setSortOption] = useState<'default' | 'price-asc' | 'price-desc'>('default');
  
  const giftsList = useMemo(() => {
    // Start with the default gifts mapped to the component structure
    const defaultList = DEFAULT_GIFTS.map(g => ({
      id: g.id,
      name: g.name,
      price: g.price,
      image: g.image,
      directLink: '',
      totalShares: 0,
      availableShares: 0,
      pixLink: '',
      quantity: 1
    }));

    // If there are no database gifts, just return the defaults
    if (!dbGifts || dbGifts.length === 0) {
      return defaultList;
    }

    // Map database gifts
    const dbList = dbGifts.map(g => ({
      id: g.id,
      name: g.title,
      price: Number(g.value),
      image: g.coverUrl || 'https://images.unsplash.com/photo-1581553680321-4fffae59fdd9?auto=format&fit=crop&q=80&w=300',
      directLink: g.link,
      totalShares: g.totalShares || 0,
      availableShares: g.availableShares || 0,
      pixLink: g.pixLink,
      quantity: g.quantity || 1,
      order: g.order || 0
    }));

    // Create a set of IDs that exist in DB to filter defaults
    const dbIds = new Set(dbList.map(g => g.id));
    
    // Also check for name duplicates to avoid showing the same item twice if ID changed
    const dbNames = new Set(dbList.map(g => g.name.toLowerCase()));

    const uniqueDefaults = defaultList.filter(d => 
      !dbIds.has(d.id) && !dbNames.has((d.name || '').toLowerCase())
    ).map((d, i) => ({ ...d, order: 1000 + i }));

    // Combine them
    const combined = [...dbList, ...uniqueDefaults];
    
    // If not sorting by price, sort by order
    if (sortOption === 'default') {
      combined.sort((a, b) => (a as any).order - (b as any).order);
    }

    return combined;
  }, [dbGifts, sortOption]);

  const sortedAndFilteredGifts = useMemo(() => {
    let list = [...giftsList];
    if (sortOption === 'price-asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortOption === 'price-desc') {
      list.sort((a, b) => b.price - a.price);
    }
    return list;
  }, [giftsList, sortOption]);

  const giftsToRender = useMemo(() => {
    return sortedAndFilteredGifts.slice(0, visibleCount);
  }, [sortedAndFilteredGifts, visibleCount]);

  const realPixKey = settings.pixKey || 'laiannylealmelo@gmail.com';
  const realPixReceiver = settings.pixName || 'Laianny Leal Melo';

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

  const getQuantity = (id: string) => quantities[id] || 0;

  const totalItems: number = Object.values(quantities).reduce<number>((acc, q) => acc + (q as number), 0);

  const cartTotal: number = useMemo(() => {
    let total = 0;
    Object.entries(quantities).forEach(([id, qty]) => {
      const gift = giftsList.find(g => g.id === id);
      if (gift) {
        const itemPrice = gift.totalShares > 0 ? (gift.price / gift.totalShares) : gift.price;
        total += itemPrice * (qty as number);
      }
    });
    return total;
  }, [quantities, giftsList]);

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

  const handleCopyKey = () => {
    navigator.clipboard.writeText(realPixKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const openCart = () => {
    setCheckoutStep('cart');
    setShowCart(true);
  };

  const calculateInstallmentValue = (total: number, parts: number) => {
      const fee = parts > 1 ? 1.05 : 1;
      return (total * fee) / parts;
  };

  return (
    <section 
      id="presentes"
      className="relative bg-beige-linen py-8 px-4 md:px-8 flex flex-col items-center justify-start overflow-hidden pb-12"
    >
      <div className="absolute inset-0 opacity-5 bg-[radial-gradient(#1b3022_1.5px,transparent_1.5px)] [background-size:24px_24px] pointer-events-none" />

      <div className="w-full max-w-4xl z-10 flex flex-col items-center gap-6 text-center">
        
        {/* Header */}
        <div className="space-y-1 max-w-xl mx-auto relative group">
          <div className="flex items-center justify-center gap-4">
            <EditableElement 
              id="gift_list_title"
              field="giftListTitle"
              defaultContent="Lista de Presentes"
              className="font-display text-5xl md:text-6xl text-[#1b3022] tracking-wide drop-shadow-sm"
            />
            {isAdminUser && isVisualEditing && (
              <button 
                onClick={() => {
                  setActiveAdminTab('presentes');
                  setIsAdminPanelOpen(true);
                }}
                className="bg-gold-soft text-[#1b3022] p-2 rounded-full shadow-lg hover:scale-110 transition-transform active:scale-95 cursor-pointer"
                title="Adicionar Novo Presente"
              >
                <Plus className="w-6 h-6" />
              </button>
            )}
          </div>
          <div className="w-16 h-[1px] bg-gold-soft mx-auto my-3" />
          
          <EditableElement 
            id="gift_list_description"
            field="giftListDescription"
            type="textarea"
            defaultContent="Caso queira nos presentear (sendo totalmente opcional) criamos essa lista para evitar trocas e facilitar nossa mudança de cidade. Você pode contribuir avista ou parcelar em mais vezes. Cada gesto, grande ou pequeno, será guardado com carinho. Sua presença, no fim, continuará sendo o maior presente."
            className="font-serif text-sm italic text-[#1b3022]/80 leading-relaxed mt-2 max-w-lg mx-auto"
          />
        </div>

        {/* Filtering & Sorting Panel */}
        <div className="w-full max-w-4xl flex flex-col sm:flex-row justify-between items-center px-4 py-2 bg-white/40 backdrop-blur-xs rounded-2xl border border-gold-soft/10 gap-3 text-center sm:text-left mt-2">
          <p className="font-mono text-xs text-[#1b3022]/75 uppercase tracking-widest font-semibold">
            Exibindo {giftsToRender.length} de {sortedAndFilteredGifts.length} presentes
          </p>
          <div className="flex items-center gap-2">
            <span className="font-serif text-[11px] text-[#1b3022]/75 uppercase tracking-wider font-bold">Filtrar por:</span>
            <select
              value={sortOption}
              onChange={(e) => {
                setSortOption(e.target.value as any);
                // Reset visible view to standard amount upon toggling filters to enable clean page exploration
                setVisibleCount(6);
              }}
              className="bg-white border border-gold-soft/30 rounded-xl px-3 py-1.5 font-serif text-xs text-[#1b3022] focus:outline-none focus:ring-1 focus:ring-[#1b3022] shadow-sm cursor-pointer"
            >
              <option value="default">Ordem Padrão</option>
              <option value="price-asc">Menor Preço primeiro</option>
              <option value="price-desc">Maior Preço primeiro</option>
            </select>
          </div>
        </div>

        {/* Bento Grid layout of products */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-6 w-full max-w-4xl">
          {giftsToRender.map((gift) => (
            <motion.div
              key={gift.id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="bg-white rounded-2xl p-3 border border-gold-soft/20 shadow-xl flex flex-col justify-between overflow-hidden relative group"
            >
              <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-beige-linen mb-3 shadow-inner">
                <img 
                  src={gift.image} 
                  alt={gift.name} 
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>

              <div className="text-center space-y-1.5 flex-1 flex flex-col justify-between items-center px-1">
                <div className="mb-2">
                  <h3 className="font-serif text-sm font-semibold text-[#1b3022] leading-tight line-clamp-2">
                    {gift.name}
                  </h3>
                  <div className="flex flex-col items-center gap-0.5 mt-1">
                    <p className="font-mono text-xs font-bold text-emerald-deep">
                      {gift.totalShares > 0 
                        ? `Cota: R$ ${(gift.price / gift.totalShares).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                        : `R$ ${gift.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                      }
                    </p>
                    {gift.totalShares > 0 && (
                      <span className="text-[9px] uppercase tracking-wider text-gold-soft font-bold">
                        {gift.availableShares} de {gift.totalShares} cotas livres
                      </span>
                    )}
                  </div>
                </div>

                {/* Inline Editing Trigger for Admin */}
                {isAdminUser && isVisualEditing && (
                  <button 
                    onClick={() => startGiftEditing(gift.id)}
                    className="absolute top-2 right-2 bg-gold-soft text-[#1b3022] p-2 rounded-full shadow-lg z-20 hover:scale-110 transition-transform active:scale-95 cursor-pointer"
                    title="Editar Presente"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Quantity Selector */}
                <div className="w-full flex items-center justify-between bg-[#1b3022]/5 p-1 rounded-full border border-[#1b3022]/10 mt-2">
                  <button 
                    onClick={() => updateQuantity(gift.id, -1)}
                    className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-[#1b3022] shadow border border-[#1b3022]/5 active:scale-90 transition-all cursor-pointer disabled:opacity-30"
                    disabled={getQuantity(gift.id) === 0}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  
                  <span className="font-mono font-bold text-[#1b3022] tabular-nums min-w-[20px]">
                    {getQuantity(gift.id)}
                  </span>
                  
                  <button 
                    onClick={() => updateQuantity(gift.id, 1)}
                    className="w-8 h-8 rounded-full bg-[#1b3022] hover:bg-[#112016] flex items-center justify-center text-white shadow active:scale-90 transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Ver Mais / Ver Menos expansion panel */}
        {sortedAndFilteredGifts.length > visibleCount && (
          <div className="mt-4 flex justify-center w-full">
            <button
              onClick={() => setVisibleCount(sortedAndFilteredGifts.length)}
              className="px-8 py-3 bg-[#1b3022] hover:bg-[#112016] text-[#dfccb7] font-serif font-bold text-xs uppercase tracking-[0.2em] rounded-full transition-all shadow-md flex items-center gap-2 cursor-pointer active:scale-95 border border-gold-soft/20"
            >
              Ver mais presentes
            </button>
          </div>
        )}
        {visibleCount > 6 && sortedAndFilteredGifts.length <= visibleCount && (
          <div className="mt-4 flex justify-center w-full">
            <button
              onClick={() => setVisibleCount(6)}
              className="px-8 py-3 border-2 border-[#1b3022] hover:bg-[#1b3022]/10 text-[#1b3022] font-serif font-bold text-xs uppercase tracking-[0.2em] rounded-full transition-all flex items-center gap-2 cursor-pointer active:scale-95"
            >
              Ver menos presentes
            </button>
          </div>
        )}

      </div>

      {/* Floating Finalizar Compra Button */}
      <AnimatePresence>
        {totalItems > 0 && !showCart && (
          <motion.div 
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-6 left-0 right-0 z-40 flex justify-center px-4"
          >
            <button 
              onClick={openCart}
              className="bg-[#1b3022] hover:bg-[#112016] text-white py-4 px-8 rounded-full shadow-2xl flex items-center gap-4 cursor-pointer active:scale-95 transition-all w-full max-w-sm border border-gold-soft/30"
            >
              <div className="bg-white/20 p-2 rounded-full relative">
                <ShoppingBag className="w-5 h-5 text-gold-soft" />
                <span className="absolute -top-1 -right-1 bg-gold-soft text-[#1b3022] w-5 h-5 text-[10px] font-bold rounded-full flex items-center justify-center border border-[#1b3022]">
                  {totalItems}
                </span>
              </div>
              <div className="flex flex-col text-left flex-1">
                <span className="font-serif text-[10px] uppercase tracking-widest text-[#d1d5db]">Finalizar Compra</span>
                <span className="font-mono text-sm font-bold text-gold-soft">R$ {cartTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </div>
              <ArrowRight className="w-5 h-5 text-[#d1d5db]" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cart & Checkout Drawer modal */}
      <AnimatePresence>
        {showCart && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#1b3022]/90 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-[#fdfaf6] w-full max-w-md rounded-[32px] p-6 text-center shadow-2xl relative overflow-hidden border border-gold-soft/30 flex flex-col max-h-[90vh]"
            >
              <button 
                onClick={() => setShowCart(false)}
                className="absolute top-5 right-5 p-2 bg-white text-[#1b3022] hover:text-red-500 rounded-full shadow transition-colors cursor-pointer z-10"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Steps Area */}
              <div className="flex-1 overflow-y-auto px-1 custom-scrollbar pb-6 mt-4">
                {checkoutStep === 'cart' ? (
                  <div className="space-y-6">
                    <div className="flex flex-col items-center">
                      <div className="w-12 h-12 rounded-full bg-[#1b3022]/5 flex items-center justify-center text-[#1b3022] mb-3">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                      <h3 className="font-serif text-xl font-bold uppercase tracking-widest text-[#1b3022]">Seu Carrinho</h3>
                    </div>

                    <div className="space-y-3">
                      {Object.entries(quantities).map(([id, qty]) => {
                        const gift = giftsList.find(g => g.id === id);
                        if (!gift) return null;
                        return (
                          <div key={id} className="flex bg-white items-center gap-3 border border-[#1b3022]/10 p-3 rounded-xl shadow-sm text-left">
                            <img src={gift.image} className="w-12 h-12 rounded-lg object-cover" />
                            <div className="flex-1 min-w-0">
                               <h4 className="font-serif text-xs font-semibold text-[#1b3022] truncate">{gift.name}</h4>
                               <p className="font-mono text-[10px] text-emerald-deep mt-0.5">{(qty as number)}x R$ {gift.price.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</p>
                            </div>
                            <div className="font-mono text-xs font-bold text-[#1b3022]">
                               R$ {(gift.price * (qty as number)).toLocaleString('pt-BR', {minimumFractionDigits: 2})}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="bg-[#1b3022]/5 rounded-xl p-4 flex justify-between items-center border border-[#1b3022]/10">
                       <span className="font-serif text-sm font-semibold uppercase tracking-widest text-[#1b3022]">Total da Compra</span>
                       <span className="font-mono text-lg font-bold text-emerald-deep truncate ml-4">
                         R$ {cartTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                       </span>
                    </div>

                    <button
                      onClick={() => setCheckoutStep('payment')}
                      className="w-full bg-[#1b3022] text-gold-soft py-4 rounded-xl font-serif text-xs uppercase tracking-widest font-bold shadow-xl active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      Avançar para Pagamento
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-col items-center">
                      <div className="w-12 h-12 rounded-full bg-[#1b3022]/5 flex items-center justify-center text-[#1b3022] mb-3">
                        <Wallet className="w-5 h-5" />
                      </div>
                      <h3 className="font-serif text-lg font-bold uppercase tracking-widest text-[#1b3022] text-center px-4 leading-tight">Escolha uma forma de pagamento</h3>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[#1b3022]">
                      <button onClick={() => { setPaymentMethod('pix'); setInstallments(1); }} className={`flex flex-col items-center gap-2 py-3 border rounded-xl transition-all ${paymentMethod === 'pix' ? 'border-[#1b3022] bg-white shadow-md' : 'border-black/5 bg-transparent opacity-60'}`}>
                        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v4h-2zm0 6h2v2h-2z" /></svg>
                        <span className="font-serif text-xs font-semibold">Pix</span>
                      </button>
                      <button onClick={() => setPaymentMethod('card')} className={`flex flex-col items-center gap-2 py-3 border rounded-xl transition-all ${paymentMethod === 'card' ? 'border-[#1b3022] bg-white shadow-md' : 'border-black/5 bg-transparent opacity-60'}`}>
                        <CreditCard className="w-5 h-5" />
                        <span className="font-serif text-xs font-semibold">Cartão Crédito</span>
                      </button>
                      <button onClick={() => setPaymentMethod('transfer')} className={`flex flex-col items-center gap-2 py-3 border rounded-xl transition-all ${paymentMethod === 'transfer' ? 'border-[#1b3022] bg-white shadow-md' : 'border-black/5 bg-transparent opacity-60'}`}>
                        <Landmark className="w-5 h-5" />
                        <span className="font-serif text-xs font-semibold">Transferência</span>
                      </button>
                      <button onClick={() => setPaymentMethod('boleto')} className={`flex flex-col items-center gap-2 py-3 border rounded-xl transition-all ${paymentMethod === 'boleto' ? 'border-[#1b3022] bg-white shadow-md' : 'border-black/5 bg-transparent opacity-60'}`}>
                        <FileText className="w-5 h-5" />
                        <span className="font-serif text-xs font-semibold">Boleto</span>
                      </button>
                    </div>

                    <div className="bg-white border border-[#1b3022]/10 rounded-2xl p-4 text-left shadow-sm">
                        {paymentMethod === 'pix' && (
                          <div className="space-y-4">
                            <p className="font-serif text-xs italic text-center">Escaneie o QR Code ou copie a chave Pix (E-mail).</p>
                            
                            {activeItemInfo?.qrCode && (
                              <div className="flex justify-center p-2 bg-white rounded-xl shadow-inner border border-gray-100 mb-2">
                                <img src={activeItemInfo.qrCode} alt="Gift QR Code" className="w-32 h-32 object-contain" />
                              </div>
                            )}

                            <div className="bg-white/5 border border-[#1b3022]/10 rounded-2xl p-3 text-center space-y-1">
                               <p className="font-serif text-[11px] font-bold text-[#1b3022]">{realPixReceiver}</p>
                               <p className="font-mono text-[10px] text-[#1b3022]/60">{realPixKey}</p>
                            </div>
                            
                            {(activeItemInfo?.pixLink || realPixKey) && (
                              <button 
                                onClick={() => {
                                  const text = activeItemInfo?.pixLink || realPixKey;
                                  navigator.clipboard.writeText(text);
                                  setCopied(true);
                                  setTimeout(() => setCopied(false), 2000);
                                }} 
                                className="w-full bg-[#1b3022] text-white py-3 rounded-xl font-serif text-[11px] uppercase tracking-widest font-semibold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                              >
                                  {copied ? <><Check className="w-4 h-4 text-green-300" />Copiado!</> : <><Copy className="w-4 h-4" />Copiar Chave/Link Pix</>}
                              </button>
                            )}
                            
                            {activeItemInfo?.message && (
                              <div className="bg-gold-soft/10 p-3 rounded-xl border border-gold-soft/20 text-center">
                                <p className="font-serif text-[10px] italic text-[#1b3022]">{activeItemInfo.message}</p>
                              </div>
                            )}
                          </div>
                        )}
                        {paymentMethod === 'card' && (
                          <div className="space-y-3">
                            <label className="block max-w-full">
                                <span className="font-serif text-xs font-semibold text-[#1b3022] block mb-2">Opção de Parcelamento</span>
                                <select 
                                  value={installments}
                                  onChange={(e) => setInstallments(Number(e.target.value))}
                                  className="w-full font-mono text-[10px] sm:text-xs bg-gray-50 border border-gray-200 rounded-lg py-2 px-3 focus:outline-none"
                                >
                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(num => (
                                        <option key={num} value={num}>
                                            {num}x de R$ {calculateInstallmentValue(cartTotal, num).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} {num > 1 ? '(com juros base)' : ''}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <button 
                              onClick={() => {
                                const targetLink = activeItemInfo?.link || settings.infinitePayLink;
                                if (targetLink) {
                                  window.open(targetLink, '_blank', 'noreferrer,noopener');
                                } else {
                                  alert("Laianny & João: Você será direcionado para o checkout oficial. Redirecionando para pix manual...");
                                  setPaymentMethod('pix');
                                }
                              }} 
                              className="w-full bg-[#1b3022] hover:bg-[#0f1f15] text-white py-3 px-4 rounded-xl font-serif text-[11px] uppercase tracking-widest font-semibold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                            >
                              <ExternalLink className="w-4 h-4" /> Pagar { (activeItemInfo?.link || settings.infinitePayLink) ? "InfinityPay / Cartão" : "com Cartão"}
                            </button>
                            {activeItemInfo?.message && (
                              <p className="font-serif text-[9px] italic text-[#1b3022]/60 text-center">{activeItemInfo.message}</p>
                            )}
                          </div>
                        )}
                        {paymentMethod === 'transfer' && (
                          <div className="space-y-3 text-center">
                             <p className="font-serif text-xs pb-2 border-b border-[#1b3022]/10 uppercase tracking-widest text-[#1b3022]/60">Dados Bancários L & J</p>
                             <div className="font-mono text-xs text-[#1b3022] font-semibold space-y-1">
                                <p>Banco do Brasil (001)</p>
                                <p>Agência: 1234-5</p>
                                <p>Conta Corrente: 98765-4</p>
                             </div>
                          </div>
                        )}
                        {paymentMethod === 'boleto' && (
                          <div className="text-center space-y-3">
                             <p className="font-serif text-[10px] text-[#1b3022]/80 uppercase tracking-widest mb-4">Gerar Boleto Bancário Padrão</p>
                             <button onClick={() => alert("Gerando PDF...")} className="w-full border-2 border-[#1b3022] text-[#1b3022] py-2 rounded-xl font-serif text-xs font-bold uppercase transition-all shadow-sm hover:bg-[#1b3022] hover:text-white cursor-pointer active:scale-95">Gerar e Baixar Boleto</button>
                             <p className="font-serif text-[9px] text-[#1b3022]/50 italic">Compensação em até 48 horas úteis.</p>
                          </div>
                        )}
                    </div>
                    
                    {/* Back to Cart link */}
                    <button onClick={() => setCheckoutStep('cart')} className="w-full text-center mt-2 font-serif text-xs text-[#1b3022]/60 hover:text-[#1b3022] uppercase tracking-widest border-b border-transparent hover:border-[#1b3022] pb-1 mx-auto transition-colors inline-block cursor-pointer">
                        ← Voltar ao Carrinho
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </section>
  );
}
