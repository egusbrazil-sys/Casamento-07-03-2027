import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Lock, LogOut, Settings as SettingsIcon, Music, Gift as GiftIcon, 
  Users, Check, Trash2, Plus, Edit2, AlertCircle, Sparkles, MessageSquare, Save, ExternalLink, Copy, Image,
  Clock, MapPin, DollarSign, Heart, ChevronUp, ChevronDown
} from 'lucide-react';
import { Gift, Song, RSVP, Settings, DEFAULT_SETTINGS } from '../lib/db';
import { EXTENDED_GIFTS } from '../data/gifts';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AdminPanel({ isOpen, onClose }: AdminPanelProps) {
  const { 
    settings, updateSettings,
    gifts, addOrUpdateGift, removeGift,
    songs, addOrUpdateSong, removeSong,
    rsvps, removeRSVP, submitRSVP,
    messages, removeMessage, toggleMessageApproval,
    whitelist, updateWhitelist,
    currentUser, isAdminUser, logout, loginWithGoogle, loginWithFacebook, loginWithApple, loginManual, registerManual,
    isVisualEditing, setIsVisualEditing,
    activeAdminTab: activeTab, setActiveAdminTab: setActiveTab,
    editingGiftTrigger, startGiftEditing
  } = useApp();

  // Sync tab with visual editing mode
  useEffect(() => {
    if (activeTab === 'alteracao_manual') {
      setIsVisualEditing(true);
    } else {
      setIsVisualEditing(false);
    }
  }, [activeTab]);

  const [editingGiftId, setEditingGiftId] = useState<string | null>(null);
  const [showGiftForm, setShowGiftForm] = useState(false);

  // New gift form
  const [newGift, setNewGift] = useState<Partial<Gift>>({ 
    title: '', 
    value: 100, 
    coverUrl: '', 
    link: '',
    qrCode: '',
    paymentMessage: '',
    totalShares: 0,
    availableShares: 0,
    quantity: 1,
    pixLink: ''
  });

  const combinedGifts = React.useMemo(() => {
    const defaultList = EXTENDED_GIFTS.map(g => ({
      id: g.id,
      title: g.name || '',
      value: g.price || 0,
      coverUrl: g.image || '',
      link: '',
      qrCode: '',
      paymentMessage: '',
      totalShares: 0,
      availableShares: 0,
      quantity: 1,
      pixLink: '',
      order: 0
    }));

    const manualIds = new Set(gifts.map(g => g.id));
    const manualNames = new Set(gifts.map(g => (g.title || '').toLowerCase()));

    const uniqueDefaults = defaultList.filter(d => 
      !manualIds.has(d.id) && !manualNames.has((d.title || '').toLowerCase())
    ).map((d, i) => ({ ...d, order: (d as any).order || (1000 + i) }));

    return [...gifts, ...uniqueDefaults].sort((a, b) => ((a as any).order || 0) - ((b as any).order || 0));
  }, [gifts]);

  // Handle direct gift editing trigger from layout
  useEffect(() => {
    if (editingGiftTrigger) {
      const giftToEdit = combinedGifts.find(g => g.id === editingGiftTrigger);
      if (giftToEdit) {
        setNewGift(giftToEdit);
        setEditingGiftId(giftToEdit.id);
        setShowGiftForm(true);
      }
    }
  }, [editingGiftTrigger, combinedGifts]);

  // Clean up on unmount
  useEffect(() => {
    return () => setIsVisualEditing(false);
  }, []);
  
  // Auth Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Form states for general settings
  const [formSettings, setFormSettings] = useState(settings);
  const [savedSettingsSuccess, setSavedSettingsSuccess] = useState(false);

  // Sync form settings with real setting records whenever they load or change in the app
  useEffect(() => {
    setFormSettings(settings);
  }, [settings]);

  // Sync form settings also when the panel is opened, to pull any visual modifications
  useEffect(() => {
    if (isOpen) {
      setFormSettings(settings);
    }
  }, [isOpen]);

  // New song form
  const [newSong, setNewSong] = useState<Partial<Song>>({ title: '', artist: '', spotifyUri: '', coverUrl: '' });

  // RSVP manual form
  const [editingRSVPId, setEditingRSVPId] = useState<string | null>(null);
  const [newRSVP, setNewRSVP] = useState<Partial<RSVP>>({
    nome: '',
    ira: 'SIM',
    adultos: 1,
    criancas: 0,
    telefone: '',
    observacoes: ''
  });

  // Message reply states
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});

  // Whitelist raw input state (one name per line)
  const [whitelistInput, setWhitelistInput] = useState(whitelist.join('\n'));
  const [savedWhitelistSuccess, setSavedWhitelistSuccess] = useState(false);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (isRegistering) {
        await registerManual(email, password);
      } else {
        await loginManual(email, password);
      }
    } catch (err: any) {
      setAuthError(err.message || "Erro de autenticação");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setAuthError(err.message || "Erro no login com Google");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFacebookLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await loginWithFacebook();
    } catch (err: any) {
      setAuthError(err.message || "Erro no login com Facebook");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAppleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await loginWithApple();
    } catch (err: any) {
      setAuthError(err.message || "Erro no login com Apple");
    } finally {
      setAuthLoading(false);
    }
  };

  const compressImage = (base64Str: string, maxWidth = 1200, maxHeight = 1200, quality = 0.7): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } else {
          resolve(base64Str);
        }
      };
      img.onerror = () => {
        resolve(base64Str);
      };
    });
  };

  const handleSaveSettings = async () => {
    setSavedSettingsSuccess(false);
    try {
      const settingsToSave = isVisualEditing ? settings : formSettings;
      await updateSettings(settingsToSave);
      setSavedSettingsSuccess(true);
      setTimeout(() => setSavedSettingsSuccess(false), 3000);
    } catch {
       alert("Erro ao salvar configurações");
    }
  };

  const handleAddGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGift.title || !newGift.value || !newGift.coverUrl) {
      alert("Preencha todos os campos obrigatórios");
      return;
    }
    const giftToSave: Gift = {
      id: editingGiftId || 'gift-' + Date.now(),
      title: newGift.title,
      value: Number(newGift.value),
      coverUrl: newGift.coverUrl,
      link: newGift.link || '',
      qrCode: newGift.qrCode || '',
      paymentMessage: newGift.paymentMessage || '',
      totalShares: Number(newGift.totalShares || 0),
      availableShares: Number(newGift.availableShares || 0),
      quantity: Number(newGift.quantity || 0),
      pixLink: newGift.pixLink || '',
      order: Number(newGift.order || 0)
    };
    await addOrUpdateGift(giftToSave);
    setNewGift({ 
      title: '', 
      value: 100, 
      coverUrl: '', 
      link: '', 
      qrCode: '', 
      paymentMessage: '',
      totalShares: 0,
      availableShares: 0,
      quantity: 1,
      pixLink: ''
    });
    setEditingGiftId(null);
    setShowGiftForm(false);
  };

  const moveGift = async (giftId: string, direction: 'up' | 'down') => {
    const list = [...combinedGifts].sort((a, b) => (a as any).order - (b as any).order);
    const index = list.findIndex(g => g.id === giftId);
    if (index === -1) return;

    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= list.length) return;

    // Swap orders
    const currentGift = { ...list[index] };
    const neighborGift = { ...list[newIndex] };

    // If they have same order or no order, normalize first
    const currentOrder = (currentGift as any).order || index;
    const neighborOrder = (neighborGift as any).order || newIndex;

    // To ensure they move, we can just swap or set explicit sequential orders
    const tempOrder = currentOrder;
    (currentGift as any).order = neighborOrder;
    (neighborGift as any).order = tempOrder;

    // If orders are identical, force a difference
    if ((currentGift as any).order === (neighborGift as any).order) {
       (currentGift as any).order = direction === 'up' ? neighborOrder - 1 : neighborOrder + 1;
    }

    await addOrUpdateGift(currentGift as any);
    await addOrUpdateGift(neighborGift as any);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, callback: (url: string) => void) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const compressed = await compressImage(reader.result as string);
          callback(compressed);
        } catch {
          callback(reader.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSong.title || !newSong.artist) {
      alert("Preencha título e artista");
      return;
    }
    // Extract ID if full spotify URL is provided
    let spotifyUri = newSong.spotifyUri || '';
    if (spotifyUri.includes('open.spotify.com/track/')) {
      const parts = spotifyUri.split('/track/');
      const trackId = parts[1].split('?')[0];
      spotifyUri = `spotify:track:${trackId}`;
    }
    const capId = 'song-' + Date.now();
    const songToSave: Song = {
      id: capId,
      title: newSong.title,
      artist: newSong.artist,
      spotifyUri: spotifyUri || `spotify:track:default`,
      coverUrl: newSong.coverUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&q=80&w=200'
    };
    await addOrUpdateSong(songToSave);
    setNewSong({ title: '', artist: '', spotifyUri: '', coverUrl: '' });
  };

  const handleSaveWhitelist = async () => {
    setSavedWhitelistSuccess(false);
    const names = whitelistInput.split('\n')
      .map(name => name.trim())
      .filter(name => name.length > 0);
    
    await updateWhitelist(names);
    setSavedWhitelistSuccess(true);
    setTimeout(() => setSavedWhitelistSuccess(false), 3000);
  };

  // Stats calculation
  const totalRsvps = rsvps.length;
  const confirmedCount = rsvps.filter(r => r.ira === 'SIM').length;
  const declindedCount = rsvps.filter(r => r.ira === 'NÃO').length;
  const totalGuestEstimate = rsvps
    .filter(r => r.ira === 'SIM')
    .reduce((acc, curr) => acc + Number(curr.adultos || 0) + Number(curr.criancas || 0), 0);

  if (isVisualEditing && isAdminUser) {
    return (
       <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-full max-w-2xl px-4 pointer-events-auto">
          <motion.div 
            initial={{ y: -50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="bg-[#1b3022] text-white p-3 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.4)] flex items-center justify-between border border-white/10 backdrop-blur-md"
          >
             <div className="flex items-center gap-4 pl-2">
                <div className="w-10 h-10 rounded-full bg-gold-soft/20 flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-gold-soft animate-pulse" />
                </div>
                <div>
                   <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37] font-serif">Modo Edição Direta</p>
                   <p className="text-[9px] text-gray-400 font-sans tracking-wide">Clique e altere qualquer texto ou foto no layout abaixo</p>
                </div>
             </div>
             <div className="flex gap-2">
                <button 
                  onClick={async () => {
                     await handleSaveSettings();
                     alert("Suas alterações de design foram salvas permanentemente!");
                  }}
                  className="bg-gold-soft hover:bg-gold-soft/90 text-[#1b3022] text-[10px] uppercase font-bold px-5 py-2.5 rounded-xl transition-all flex items-center gap-2 shadow-lg active:scale-95"
                >
                   <Save className="w-3.5 h-3.5" /> Salvar Design
                </button>
                <button 
                  onClick={() => {
                     setActiveTab('geral');
                     setIsVisualEditing(false);
                  }}
                  className="bg-white/10 hover:bg-white/20 text-white text-[10px] uppercase font-bold px-5 py-2.5 rounded-xl transition-all border border-white/5"
                >
                   Fechar Editor
                </button>
             </div>
          </motion.div>
       </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-white rounded-3xl w-full max-w-6xl shadow-2xl overflow-hidden border border-[#1b3022]/10 flex flex-col max-h-[92vh]"
      >
        {/* Header bar */}
        <div className="bg-[#1b3022] text-white px-6 py-4 flex justify-between items-center z-13 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-gold-soft" />
            <span className="font-serif text-lg tracking-wider font-semibold">
              Painel de Administração {isAdminUser && "• Conectado"}
            </span>
          </div>
          <button 
            onClick={onClose}
            className="p-1 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto flex flex-col md:flex-row min-h-[50vh]">
          
          {/* Conditional authentication wall */}
          {!currentUser ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12">
              <div className="w-full max-w-sm bg-white rounded-2xl shadow-[0_20px_50px_-20px_rgba(27,48,34,0.3)] border border-gray-100 p-8 sm:p-10 text-center">
                <div className="w-20 h-20 rounded-full bg-[#1b3022]/5 flex items-center justify-center mb-6 mx-auto relative">
                  <div className="absolute inset-0 bg-gold-soft/10 rounded-full animate-pulse" />
                  <Lock className="w-10 h-10 text-[#1b3022] relative z-10" />
                </div>
                
                <h3 className="font-serif text-3xl font-bold text-[#1b3022] mb-2 tracking-tight">Painel Exclusivo</h3>
                <p className="font-sans text-[11px] text-gray-500 mb-8 leading-relaxed px-4">
                  Acesse sua central de gestão do casamento para gerenciar presentes, convidados e configurações.
                </p>

                {authError && (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-red-50 text-red-700 text-[10px] sm:text-xs rounded-xl p-3.5 mb-6 w-full flex items-center gap-2.5 text-left border border-red-100"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="font-medium">{authError}</span>
                  </motion.div>
                )}

                <form onSubmit={handleLogin} className="w-full space-y-4">
                  <div className="space-y-1 text-left">
                    <label className="text-[10px] font-bold text-[#1b3022] uppercase tracking-widest pl-1">E-mail</label>
                    <input
                      type="email"
                      placeholder="seu@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-100 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1b3022]/10 focus:bg-white transition-all"
                      required
                    />
                  </div>
                  <div className="space-y-1 text-left">
                    <label className="text-[10px] font-bold text-[#1b3022] uppercase tracking-widest pl-1">Senha</label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-100 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1b3022]/10 focus:bg-white transition-all"
                      required
                    />
                  </div>
                  
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full bg-[#1b3022] text-gold-soft py-3.5 rounded-xl font-serif text-sm tracking-[0.2em] uppercase hover:bg-[#112016] transition-all disabled:opacity-50 cursor-pointer shadow-lg active:scale-[0.98] mt-2 font-bold"
                  >
                    {authLoading ? "Autenticando..." : (isRegistering ? "Criar Minha Conta" : "Entrar no Sistema")}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => setIsRegistering(!isRegistering)}
                  className="text-[10px] font-bold uppercase tracking-wider text-[#1b3022] hover:text-gold-soft mt-6 transition-colors focus:outline-none block w-full text-center"
                >
                  {isRegistering ? "Já sou cadastrado? Entrar" : "Ainda não tem conta? Clique aqui"}
                </button>

                <div className="relative flex py-8 items-center w-full">
                  <div className="flex-grow border-t border-gray-100"></div>
                  <span className="flex-shrink mx-4 text-[9px] font-bold text-gray-400 uppercase tracking-widest">Acesso Rápido</span>
                  <div className="flex-grow border-t border-gray-100"></div>
                </div>

                <div className="grid grid-cols-3 gap-3 w-full">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={authLoading}
                    className="group border border-gray-100 rounded-xl py-3 flex items-center justify-center hover:bg-red-50 hover:border-red-100 transition-all cursor-pointer focus:outline-none"
                    title="Google"
                  >
                    <div className="w-5 h-5 flex items-center justify-center">
                      <svg className="w-full h-full text-red-500 fill-current opacity-70 group-hover:opacity-100 transition-opacity" viewBox="0 0 24 24"><path d="M12.48 10.92v3.28h7.84c-.24 1.84-.9 3.32-2.11 4.53-1.48 1.49-3.72 2.62-7.73 2.62-6.17 0-11-4.83-11-11s4.83-11 11-11c3.22 0 5.61 1.25 7.42 2.97l2.35-2.35C18.2 1.35 15.65 0 12.48 0 5.92 0 0 5.92 0 12.48s5.92 12.48 12.48 12.48c3.55 0 6.22-1.18 8.16-3.22 2.02-2.02 2.66-4.83 2.66-7.22 0-.66-.05-1.29-.15-1.91h-10.67z" /></svg>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleFacebookLogin}
                    disabled={authLoading}
                    className="group border border-gray-100 rounded-xl py-3 flex items-center justify-center hover:bg-blue-50 hover:border-blue-100 transition-all cursor-pointer focus:outline-none"
                    title="Facebook"
                  >
                    <div className="w-5 h-5 flex items-center justify-center">
                      <svg className="w-full h-full text-blue-600 fill-current opacity-70 group-hover:opacity-100 transition-opacity" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleAppleLogin}
                    disabled={authLoading}
                    className="group border border-gray-100 rounded-xl py-3 flex items-center justify-center hover:bg-gray-50 hover:border-black transition-all cursor-pointer focus:outline-none"
                    title="Apple"
                  >
                    <div className="w-5 h-5 flex items-center justify-center">
                      <svg className="w-full h-full text-black fill-current opacity-70 group-hover:opacity-100 transition-opacity" viewBox="0 0 24 24"><path d="M17.065 4.31a4.914 4.914 0 011.085-3.327A4.666 4.666 0 0121.2.031c.071 1.25-.41 2.508-1.127 3.327a4.116 4.116 0 01-3.155 1.637 4.52 4.52 0 01-.061-1.3l.208-.387zm1.65 4.51c-.818 0-2.316.543-3.21.543-.889 0-2.02-.504-2.887-.504-2.037 0-4.14 1.436-5.12 3.14-1.01 1.76-1.547 4.113-.805 6.257.542 1.583 1.275 3.01 2.22 4.417.868 1.274 1.88 2.373 3.124 2.373.812 0 1.94-.52 2.94-.52 1.015 0 2.052.512 2.91.512 1.265 0 2.28-1.266 3.11-2.49.972-1.42 1.371-2.81 1.39-2.875-.02-.01-2.67-.935-2.7-3.953-.027-2.52 2.054-3.731 2.152-3.791a5.617 5.617 0 00-4.004-3.11z" /></svg>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          ) : !isAdminUser ? (
            /* Logged in but not dynamic admin */
            <div className="flex-1 flex flex-col items-center justify-center py-16 px-6 text-center max-w-sm mx-auto">
              <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mb-4">
                <AlertCircle className="w-7 h-7 text-red-600" />
              </div>
              <h4 className="font-serif text-xl font-bold text-gray-800">Acesso Restrito</h4>
              <p className="font-sans text-xs text-gray-500 mt-2 mb-6 leading-relaxed">
                Você fez login com o e-mail <strong className="text-gray-700">{currentUser.email}</strong>. 
                Somente o e-mail de administrador cadastrado (<strong className="text-[#102416]">laiannylealmelo@gmail.com</strong>) possui acesso de edição completa.
              </p>
              <button 
                onClick={logout}
                className="bg-red-600 text-white font-serif text-xs uppercase tracking-widest px-6 py-2.5 rounded-xl hover:bg-red-700 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair e trocar conta</span>
              </button>
            </div>
          ) : (
            /* Fully Authed Admin layout split in sidebar tabs and main panel */
            <>
              {/* Left tab sidebar */}
              <div className="w-full md:w-56 bg-gray-50 border-r border-[#1b3022]/5 flex flex-col p-4 gap-1.5 shrink-0">
                <div className="px-3 py-2 mb-2">
                  <p className="font-sans text-[10px] uppercase tracking-wider text-gray-400 font-semibold">Navegação Admin</p>
                </div>
                
                {[
                  { id: 'geral', label: 'Geral e Textos', icon: SettingsIcon },
                  { id: 'presentes', label: 'Lista de Presentes', icon: GiftIcon },
                  { id: 'musicas', label: 'Músicas Sugeridas', icon: Music },
                  { id: 'rsvps', label: 'Confirmações (RSVPs)', icon: Users },
                  { id: 'convidados', label: 'Lista de Convidados', icon: Check },
                  { id: 'mensagens', label: 'Mural / Mensagens', icon: MessageSquare },
                  { id: 'alteracao_manual', label: 'Alteração Manual', icon: Sparkles },
                ].map((tab) => {
                  const IconComp = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-left text-xs uppercase font-serif tracking-widest font-medium transition-all cursor-pointer select-none ${activeTab === tab.id ? 'bg-[#1b3022] text-white shadow-md' : 'text-[#1b3022]/80 hover:bg-[#1b3022]/5'}`}
                    >
                      <IconComp className="w-4 h-4" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}

                <div className="mt-8 border-t border-[#1b3022]/5 pt-4">
                  <div className="bg-emerald-deep/5 rounded-xl p-3 text-[10px] font-mono text-emerald-deep mb-3">
                    Conectado: {currentUser?.email}
                  </div>
                  <button 
                    onClick={logout}
                    className="w-full flex items-center gap-2 px-4 py-2 text-rose-700 hover:bg-rose-50 rounded-xl text-left text-xs uppercase font-mono font-bold transition-all cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Desconectar</span>
                  </button>
                </div>
              </div>

              {/* Right content page details */}
              <div className="flex-1 p-6 md:p-8 bg-white">
                
                {activeTab === 'geral' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex justify-between items-center">
                      <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Configurações do Casamento</h3>
                      <button 
                        onClick={handleSaveSettings}
                        className="bg-[#1b3022] hover:bg-[#112016] text-white text-xs uppercase font-serif tracking-widest font-bold py-2 px-4 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Save className="w-4 h-4" />
                        <span>Salvar Tudo</span>
                      </button>
                    </div>

                    {savedSettingsSuccess && (
                      <div className="bg-emerald-50 text-emerald-800 text-xs font-semibold rounded-xl p-3 flex items-center gap-2">
                        <Check className="w-4 h-4" />
                        <span>Alterações salvas com sucesso no banco de dados!</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Título da Seção de Localização</label>
                        <input 
                          type="text" 
                          value={formSettings.eventLocationTitle || 'Local e Informações'}
                          onChange={(e) => setFormSettings({...formSettings, eventLocationTitle: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Descrição do Local (Texto Principal)</label>
                        <textarea 
                          rows={3}
                          value={formSettings.eventDescription}
                          onChange={(e) => setFormSettings({...formSettings, eventDescription: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 border-t border-gray-100 pt-4 mt-2 space-y-1">
                        <h4 className="font-serif text-base font-bold text-[#1b3022] mb-1">Textos da Playlist</h4>
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Título da Playlist</label>
                            <input 
                              type="text" 
                              value={formSettings.playlistTitle || ''}
                              onChange={(e) => setFormSettings({...formSettings, playlistTitle: e.target.value})}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Subtítulo da Playlist</label>
                            <textarea 
                              rows={2}
                              value={formSettings.playlistSubtitle || ''}
                              onChange={(e) => setFormSettings({...formSettings, playlistSubtitle: e.target.value})}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>

                          {/* Playlist Cover Overrides */}
                          <div className="space-y-2 pt-2">
                             <label className="text-[10px] font-semibold text-gray-500 uppercase">Capas das Músicas Padrão</label>
                             <div className="grid grid-cols-5 gap-2">
                               {[1, 2, 3, 4, 5].map((num) => (
                                 <div key={num} className="relative aspect-square bg-gray-50 rounded-lg border border-dashed border-gray-300 flex items-center justify-center overflow-hidden group">
                                   {formSettings[`playlistCover${num}` as keyof Settings] ? (
                                      <>
                                        <img src={formSettings[`playlistCover${num}` as keyof Settings] as string} className="w-full h-full object-cover" alt="" />
                                        <button 
                                          onClick={() => setFormSettings({...formSettings, [`playlistCover${num}`]: ''})}
                                          className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </>
                                   ) : (
                                      <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer hover:bg-gray-100 transition-colors">
                                        <Plus className="w-4 h-4 text-gray-400" />
                                        <input 
                                          type="file" 
                                          className="hidden" 
                                          accept="image/*"
                                          onChange={(e) => handleFileUpload(e, (url) => setFormSettings({...formSettings, [`playlistCover${num}`]: url}))}
                                        />
                                      </label>
                                   )}
                                 </div>
                               ))}
                             </div>
                             <p className="text-[9px] text-gray-400 italic">Altere as fotos das capas das 5 primeiras músicas padrão.</p>
                          </div>
                        </div>
                      </div>

                      <div className="col-span-1 border-t border-gray-100 pt-4 mt-2 space-y-1">
                        <h4 className="font-serif text-base font-bold text-[#1b3022] mb-1">Textos da Lista de Presentes</h4>
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Título da Lista</label>
                            <input 
                              type="text" 
                              value={formSettings.giftListTitle || ''}
                              onChange={(e) => setFormSettings({...formSettings, giftListTitle: e.target.value})}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Subtítulo da Lista</label>
                            <input 
                              type="text" 
                              value={formSettings.giftListSubtitle || ''}
                              onChange={(e) => setFormSettings({...formSettings, giftListSubtitle: e.target.value})}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1 mt-1">
                        <label className="text-[10px] font-semibold text-gray-500 uppercase">Descrição da Lista de Presentes</label>
                        <textarea 
                          rows={3}
                          value={formSettings.giftListDescription || ''}
                          onChange={(e) => setFormSettings({...formSettings, giftListDescription: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 border-t border-gray-100 pt-4 mt-2 space-y-1">
                        <h4 className="font-serif text-base font-bold text-[#1b3022] mb-1">Seção "Carta pra Você"</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Título da Seção</label>
                            <input 
                              type="text" 
                              value={formSettings.openLetterSectionTitle || ''}
                              onChange={(e) => setFormSettings({...formSettings, openLetterSectionTitle: e.target.value})}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Subtítulo da Seção</label>
                            <input 
                              type="text" 
                              value={formSettings.openLetterSectionSubtitle || ''}
                              onChange={(e) => setFormSettings({...formSettings, openLetterSectionSubtitle: e.target.value})}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="col-span-1 md:col-span-2 border-t border-gray-100 pt-4 mt-2 space-y-1">
                        <h4 className="font-serif text-base font-bold text-[#1b3022] mb-1">Seção de Confirmação (RSVP)</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Título da Seção RSVP</label>
                            <input 
                              type="text" 
                              value={formSettings.rsvpSectionTitle || ''}
                              onChange={(e) => setFormSettings({...formSettings, rsvpSectionTitle: e.target.value})}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Texto de Prazo (Subtitle)</label>
                            <input 
                              type="text" 
                              value={formSettings.rsvpSectionSubtitle || ''}
                              onChange={(e) => setFormSettings({...formSettings, rsvpSectionSubtitle: e.target.value})}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="col-span-1 md:col-span-2 border-t border-gray-100 pt-4 mt-2">
                        <h4 className="font-serif text-base font-bold text-[#1b3022] mb-3">Cores Restritas (Dress Code)</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {(formSettings.restrictedColors || []).map((c, i) => (
                            <div key={i} className="flex items-center gap-2 p-2 bg-gray-50 rounded-xl border border-gray-100">
                              <input 
                                type="color" 
                                value={c.color}
                                onChange={(e) => {
                                  const newColors = [...(formSettings.restrictedColors || [])];
                                  newColors[i].color = e.target.value;
                                  setFormSettings({...formSettings, restrictedColors: newColors});
                                }}
                                className="w-8 h-8 rounded-lg cursor-pointer border-none bg-transparent"
                              />
                              <input 
                                type="text" 
                                value={c.name}
                                onChange={(e) => {
                                  const newColors = [...(formSettings.restrictedColors || [])];
                                  newColors[i].name = e.target.value;
                                  setFormSettings({...formSettings, restrictedColors: newColors});
                                }}
                                className="flex-1 bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs"
                              />
                              <button 
                                onClick={() => {
                                  const newColors = (formSettings.restrictedColors || []).filter((_, idx) => idx !== i);
                                  setFormSettings({...formSettings, restrictedColors: newColors});
                                }}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          <button 
                            onClick={() => {
                              const newColors = [...(formSettings.restrictedColors || []), { name: 'Nova Cor', color: '#000000' }];
                              setFormSettings({...formSettings, restrictedColors: newColors});
                            }}
                            className="flex items-center justify-center gap-2 border-2 border-dashed border-gray-200 rounded-xl p-3 text-gray-400 hover:text-[#1b3022] hover:border-[#1b3022]/20 transition-all text-xs font-bold uppercase"
                          >
                            <Plus className="w-4 h-4" /> Add Cor
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Data do Casamento</label>
                        <input 
                          type="text" 
                          value={formSettings.eventDate}
                          onChange={(e) => setFormSettings({...formSettings, eventDate: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>
                      
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Horário</label>
                        <input 
                          type="text" 
                          value={formSettings.eventTime}
                          onChange={(e) => setFormSettings({...formSettings, eventTime: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Localização / Nome do Local</label>
                        <input 
                          type="text" 
                          value={formSettings.eventLocation}
                          onChange={(e) => setFormSettings({...formSettings, eventLocation: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Endereço Completo</label>
                        <input 
                          type="text" 
                          value={formSettings.eventAddress}
                          onChange={(e) => setFormSettings({...formSettings, eventAddress: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Iframe Iframe Google Maps Link (Código src)</label>
                        <input 
                          type="text" 
                          value={formSettings.eventMapsLink}
                          onChange={(e) => setFormSettings({...formSettings, eventMapsLink: e.target.value})}
                          placeholder="https://www.google.com/maps/embed?..."
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Chave Pix</label>
                        <input 
                          type="text" 
                          value={formSettings.pixKey}
                          onChange={(e) => setFormSettings({...formSettings, pixKey: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Nome do Beneficiário Pix</label>
                        <input 
                          type="text" 
                          value={formSettings.pixName}
                          onChange={(e) => setFormSettings({...formSettings, pixName: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Link de Pagamento da Infinity Pay (Opcional)</label>
                        <input 
                          type="text" 
                          value={formSettings.infinitePayLink}
                          placeholder="https://pay.infinitypay.com/..."
                          onChange={(e) => setFormSettings({...formSettings, infinitePayLink: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Título da Carta Aberta</label>
                        <input 
                          type="text" 
                          value={formSettings.coverLetterTitle}
                          onChange={(e) => setFormSettings({...formSettings, coverLetterTitle: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Conteúdo da Carta Aberta</label>
                        <textarea 
                          rows={4}
                          value={formSettings.coverLetterContent}
                          onChange={(e) => setFormSettings({...formSettings, coverLetterContent: e.target.value})}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase font-bold">Foto de Capa Principal (Hero Image)</label>
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            placeholder="Link da foto de fundo principal" 
                            value={formSettings.heroImage || ''}
                            onChange={(e) => setFormSettings({...formSettings, heroImage: e.target.value})}
                            className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                          />
                          <label className="bg-[#1b3022] text-white p-2 rounded-xl cursor-pointer hover:bg-[#112016] transition-all flex items-center justify-center">
                            <Plus className="w-4 h-4" />
                            <input 
                              type="file" 
                              accept="image/*" 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, (url) => setFormSettings({...formSettings, heroImage: url}))}
                            />
                          </label>
                        </div>
                        <p className="text-[9px] text-gray-400">Essa é a imagem que aparece logo no topo do site.</p>
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase font-bold">Mídia da Carta (Vídeo ou Foto)</label>
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            placeholder="Link do vídeo (YouTube/Drive) ou foto" 
                            value={formSettings.coverLetterMediaUrl || ''}
                            onChange={(e) => setFormSettings({...formSettings, coverLetterMediaUrl: e.target.value})}
                            className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                          />
                          <label className="bg-[#1b3022] text-white p-2 rounded-xl cursor-pointer hover:bg-[#112016] transition-all flex items-center justify-center">
                            <Plus className="w-4 h-4" />
                            <input 
                              type="file" 
                              accept="image/*,video/*" 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, (url) => setFormSettings({...formSettings, coverLetterMediaUrl: url}))}
                            />
                          </label>
                        </div>
                        <p className="text-[9px] text-gray-400">Pode ser um link do YouTube, Google Drive compartillhado ou faça upload de uma foto do casal.</p>
                      </div>

                      <div className="col-span-1 md:col-span-2 border-t border-gray-100 pt-4 mt-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-serif text-sm font-semibold text-[#1b3022] block">Ativar Restrição de RSVP (Lista Oficial)</span>
                            <span className="text-[10px] text-gray-500 block">
                              Se ativo, os convidados que tentarem confirmar presença e não estiverem cadastrados na aba 'Lista de Convidados' terão seus RSVPs rejeitados.
                            </span>
                          </div>
                          <input 
                            type="checkbox" 
                            checked={formSettings.useWhitelist}
                            onChange={(e) => setFormSettings({...formSettings, useWhitelist: e.target.checked})}
                            className="w-5 h-5 accent-[#1b3022] cursor-pointer"
                          />
                        </div>
                      </div>

                      {/* Compartilhar e Personalizar Visualização do Link */}
                      <div className="col-span-1 md:col-span-2 border-t border-gray-100 pt-6 mt-4">
                        <h4 className="font-serif text-base font-bold text-[#1b3022] mb-1">Compartilhar Link & Personalizar Convites</h4>
                        <p className="text-[10px] text-gray-500 mb-4">
                          Personalize o convite rápido para enviar aos convidados por WhatsApp ou copiar nas redes sociais. Muito prático!
                        </p>
                        
                        <div className="bg-[#f0f4f1] p-5 rounded-2xl border border-[#1b3022]/15 space-y-4 text-left">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-[#1b3022] uppercase tracking-wider">Título de Destaque no Convite</label>
                            <input 
                              type="text" 
                              defaultValue="Laianny & João — Piquenique de Casamento • 27.06.2026"
                              className="w-full bg-white border border-[#1b3022]/15 rounded-xl px-3 py-2 text-xs focus:outline-[#1b3022]"
                              id="share-title"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-[#1b3022] uppercase tracking-wider">Texto de Convite do Casal</label>
                            <textarea 
                              rows={3}
                              defaultValue="Queridos convidados! Gostaríamos muito de compartilhar a nossa alegria com vocês no piquenique. Acessem nosso site para confirmar a presença, escutar nossa trilha sonora e muito mais! ❤️"
                              className="w-full bg-white border border-[#1b3022]/15 rounded-xl px-3 py-2 text-xs focus:outline-[#1b3022] leading-relaxed"
                              id="share-text"
                            />
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                const titleVal = (document.getElementById('share-title') as HTMLInputElement)?.value || 'Laianny & João — Casamento Piquenique';
                                const textVal = (document.getElementById('share-text') as HTMLTextAreaElement)?.value || 'Queridos amigos! Convidamos você a celebrar este dia especial conosco. Confirme presença no site!';
                                const currentUrl = window.location.origin;
                                const finalMsg = `*${titleVal}*\n\n${textVal}\n\nAcesse nosso site oficial: ${currentUrl}`;
                                
                                navigator.clipboard.writeText(finalMsg);
                                alert("Mensagem personalizada de compartilhamento copiada com sucesso!");
                              }}
                              className="flex-1 bg-[#1b3022] hover:bg-[#112016] text-[#dfccb7] py-2.5 px-4 rounded-xl text-xs uppercase tracking-widest font-bold font-serif flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copiar Texto de Convite
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const titleVal = (document.getElementById('share-title') as HTMLInputElement)?.value || 'Laianny & João — Casamento Piquenique';
                                const textVal = (document.getElementById('share-text') as HTMLTextAreaElement)?.value || 'Queridos amigos! Convidamos você a celebrar este dia especial conosco. Confirme presença no site!';
                                const currentUrl = window.location.origin;
                                const finalMsg = `*${titleVal}*\n\n${textVal}\n\nAcesse nosso site oficial: ${currentUrl}`;
                                
                                const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(finalMsg)}`;
                                window.open(whatsappUrl, '_blank');
                              }}
                              className="bg-emerald-deep hover:bg-emerald-800 text-white py-2.5 px-4 rounded-xl text-xs uppercase tracking-widest font-bold font-serif flex items-center justify-center gap-2 transition-all cursor-pointer border border-[#1b3022]/15 active:scale-95"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Compartilhar no WhatsApp
                            </button>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>
                )}

                {activeTab === 'presentes' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex justify-between items-center">
                      <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Administrar Presentes</h3>
                      {!showGiftForm && (
                        <button 
                          onClick={() => {
                            setEditingGiftId(null);
                            setNewGift({
                              title: '', 
                              value: 100, 
                              coverUrl: '', 
                              link: '', 
                              qrCode: '', 
                              paymentMessage: '',
                              totalShares: 0,
                              availableShares: 0,
                              quantity: 1,
                              pixLink: ''
                            });
                            setShowGiftForm(true);
                          }}
                          className="bg-emerald-deep hover:bg-[#112016] text-white text-xs uppercase font-serif tracking-widest font-bold py-2.5 px-6 rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-lg active:scale-95"
                        >
                          <Plus className="w-5 h-5" />
                          <span>Novo Presente</span>
                        </button>
                      )}
                    </div>

                    <AnimatePresence mode="wait">
                      {showGiftForm ? (
                        <motion.div 
                          key="gift-form"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          className="bg-gray-50 rounded-3xl p-6 sm:p-8 border border-[#1b3022]/10 shadow-sm"
                        >
                          <div className="flex items-center justify-between mb-8">
                             <div className="flex items-center gap-3">
                               <div className="w-12 h-12 rounded-2xl bg-[#1b3022] text-white flex items-center justify-center shadow-lg">
                                 {editingGiftId ? <Edit2 className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
                               </div>
                               <div>
                                 <h4 className="font-serif text-xl font-bold text-[#1b3022]">
                                   {editingGiftId ? "Editar Detalhes do Presente" : "Configurar Novo Presente"}
                                 </h4>
                                 <p className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">Preencha os campos abaixo para atualizar o site</p>
                               </div>
                             </div>
                             <button 
                               onClick={() => setShowGiftForm(false)}
                               className="text-gray-400 hover:text-rose-600 transition-colors"
                             >
                               <X className="w-6 h-6" />
                             </button>
                          </div>

                          <form onSubmit={handleAddGift} className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Nome do Presente</label>
                                <input 
                                  type="text" 
                                  placeholder="Ex: Robô Aspirador ou Jogo de Panelas" 
                                  value={newGift.title}
                                  onChange={(e) => setNewGift({...newGift, title: e.target.value})}
                                  className="w-full bg-white border border-gray-200 rounded-2xl px-5 py-3.5 text-sm focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm"
                                  required
                                />
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Valor do Item (R$)</label>
                                <div className="relative">
                                  <span className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 font-mono text-sm">R$</span>
                                  <input 
                                    type="number" 
                                    placeholder="0,00" 
                                    value={newGift.value || ''}
                                    onChange={(e) => setNewGift({...newGift, value: Number(e.target.value)})}
                                    className="w-full bg-white border border-gray-200 rounded-2xl pl-12 pr-5 py-3.5 text-sm focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm font-mono"
                                    required
                                  />
                                </div>
                              </div>

                              <div className="col-span-1 md:col-span-2 space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Foto do Presente (URL ou Clique no + para Upload)</label>
                                <div className="flex gap-3">
                                  <div className="relative flex-1">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2">
                                      <Image className="w-4 h-4 text-gray-400" />
                                    </div>
                                    <input 
                                      type="text" 
                                      placeholder="https://link-da-foto.com/imagem.jpg" 
                                      value={newGift.coverUrl}
                                      onChange={(e) => setNewGift({...newGift, coverUrl: e.target.value})}
                                      className="w-full bg-white border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-xs focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm truncate"
                                      required
                                    />
                                  </div>
                                  <label className="bg-[#1b3022] text-white w-14 h-14 rounded-2xl cursor-pointer hover:bg-[#112016] transition-all flex items-center justify-center shadow-lg group active:scale-95 shrink-0">
                                    <Plus className="w-6 h-6 group-hover:scale-110 transition-transform" />
                                    <input 
                                      type="file" 
                                      accept="image/*" 
                                      className="hidden" 
                                      onChange={(e) => handleFileUpload(e, (url) => setNewGift({...newGift, coverUrl: url}))}
                                    />
                                  </label>
                                </div>
                                {newGift.coverUrl && (
                                  <div className="mt-2 w-32 h-32 rounded-xl overflow-hidden border-2 border-dashed border-[#1b3022]/20 relative">
                                    <img src={newGift.coverUrl} className="w-full h-full object-cover" />
                                    <button 
                                      type="button"
                                      onClick={() => setNewGift({...newGift, coverUrl: ''})}
                                      className="absolute top-1 right-1 bg-white/80 p-1 rounded-full text-rose-600 shadow-sm"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Quantidade de Cotas (0 = Item Único)</label>
                                <input 
                                  type="number" 
                                  placeholder="Ex: 5 cotas de R$ 200,00" 
                                  value={newGift.totalShares || ''}
                                  onChange={(e) => setNewGift({...newGift, totalShares: Number(e.target.value), availableShares: Number(e.target.value)})}
                                  className="w-full bg-white border border-gray-200 rounded-2xl px-5 py-3.5 text-sm focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm"
                                />
                                <p className="text-[9px] text-gray-400 px-1">Se colocar 5 cotas, o valor total será dividido entre 5 pessoas.</p>
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Estoque / Quantidade</label>
                                <input 
                                  type="number" 
                                  placeholder="Quantidade disponível" 
                                  value={newGift.quantity || ''}
                                  onChange={(e) => setNewGift({...newGift, quantity: Number(e.target.value)})}
                                  className="w-full bg-white border border-gray-200 rounded-2xl px-5 py-3.5 text-sm focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm"
                                />
                              </div>

                              <div className="col-span-1 md:col-span-2 space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1 text-emerald-deep flex items-center gap-1.5">
                                  <DollarSign className="w-3 h-3" /> Link Pix Copia e Cola / Checkout Link
                                </label>
                                <input 
                                  type="text" 
                                  placeholder="Link de redirecionamento ou código pix longo" 
                                  value={newGift.pixLink || ''}
                                  onChange={(e) => setNewGift({...newGift, pixLink: e.target.value})}
                                  className="w-full bg-white border border-gray-200 rounded-2xl px-5 py-3.5 text-xs font-mono focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm"
                                />
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Link de Pagamento (InfinityPay)</label>
                                <input 
                                  type="text" 
                                  placeholder="https://pay.infinitypay.com/..." 
                                  value={newGift.link || ''}
                                  onChange={(e) => setNewGift({...newGift, link: e.target.value})}
                                  className="w-full bg-white border border-gray-200 rounded-2xl px-5 py-3.5 text-xs font-mono focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm"
                                />
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">QR Code Pix (Imagem)</label>
                                <div className="flex gap-2">
                                  <input 
                                    type="text" 
                                    placeholder="URL do QR Code" 
                                    value={newGift.qrCode || ''}
                                    onChange={(e) => setNewGift({...newGift, qrCode: e.target.value})}
                                    className="flex-1 bg-white border border-gray-200 rounded-2xl px-5 py-3.5 text-xs font-mono focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm truncate"
                                  />
                                  <label className="bg-[#1b3022] text-white p-3 rounded-2xl cursor-pointer hover:bg-[#112016] transition-all flex items-center justify-center shadow-lg active:scale-95">
                                    <Plus className="w-5 h-5" />
                                    <input 
                                      type="file" 
                                      accept="image/*" 
                                      className="hidden" 
                                      onChange={(e) => handleFileUpload(e, (url) => setNewGift({...newGift, qrCode: url}))}
                                    />
                                  </label>
                                </div>
                              </div>

                              <div className="col-span-1 md:col-span-2 space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Mensagem de Instrução ao Comprar</label>
                                <textarea 
                                  rows={2}
                                  placeholder="Aparece após o convidado escolher este presente..." 
                                  value={newGift.paymentMessage || ''}
                                  onChange={(e) => setNewGift({...newGift, paymentMessage: e.target.value})}
                                  className="w-full bg-white border border-gray-200 rounded-2xl px-5 py-3.5 text-sm focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm italic"
                                />
                              </div>
                            </div>

                            <div className="mt-8 flex flex-col sm:flex-row justify-end gap-3 pt-6 border-t border-gray-200">
                              <button 
                                type="button" 
                                onClick={() => {
                                  setShowGiftForm(false);
                                  setEditingGiftId(null);
                                }}
                                className="order-2 sm:order-1 px-10 py-4 rounded-2xl border border-gray-200 text-gray-500 font-serif text-xs uppercase tracking-widest font-bold hover:bg-gray-100 transition-all cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button 
                                type="submit" 
                                className="order-1 sm:order-2 bg-[#1b3022] text-white px-12 py-4 rounded-2xl font-serif text-sm uppercase tracking-[0.2em] font-bold hover:bg-[#112016] transition-all cursor-pointer shadow-xl active:scale-[0.98]"
                              >
                                {editingGiftId ? "Salvar Alterações" : "Publicar Presente"}
                              </button>
                            </div>
                          </form>
                        </motion.div>
                      ) : (
                        <motion.div 
                          key="gift-list"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="space-y-6"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
                            {combinedGifts.length === 0 ? (
                              <div className="col-span-full py-20 flex flex-col items-center justify-center text-gray-400 bg-gray-50 rounded-[40px] border-2 border-dashed border-gray-200">
                                <GiftIcon className="w-16 h-16 opacity-20 mb-4" />
                                <p className="font-serif text-lg italic">Nenhum presente cadastrado ainda.</p>
                                <p className="text-xs uppercase tracking-widest mt-2">Clique em "+ Novo Presente" para começar</p>
                              </div>
                            ) : (
                              combinedGifts.map(g => (
                                <div key={g.id} className="group bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-[0_10px_35px_-15px_rgba(27,48,34,0.15)] hover:shadow-2xl hover:border-[#1b3022]/20 transition-all flex flex-col">
                                  <div className="relative aspect-[4/3] overflow-hidden">
                                     <img 
                                      src={g.coverUrl || 'https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&q=80&w=300'} 
                                      alt={g.title} 
                                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" 
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-4">
                                      <div className="flex gap-2 w-full">
                                        <button 
                                          onClick={() => {
                                            setNewGift(g);
                                            setEditingGiftId(g.id);
                                            setShowGiftForm(true);
                                          }}
                                          className="flex-1 bg-white text-[#1b3022] rounded-xl py-2 font-serif text-[10px] font-bold uppercase tracking-widest shadow-lg hover:bg-gold-soft transition-all"
                                        >
                                          Editar
                                        </button>
                                        <div className="flex flex-col gap-1">
                                          <button 
                                            onClick={() => moveGift(g.id, 'up')}
                                            className="bg-white/90 text-[#1b3022] rounded-lg p-1 hover:bg-white transition-all shadow"
                                            title="Mover para cima"
                                          >
                                            <ChevronUp className="w-3.5 h-3.5" />
                                          </button>
                                          <button 
                                            onClick={() => moveGift(g.id, 'down')}
                                            className="bg-white/90 text-[#1b3022] rounded-lg p-1 hover:bg-white transition-all shadow"
                                            title="Mover para baixo"
                                          >
                                            <ChevronDown className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                        <button 
                                          onClick={async () => {
                                            if(confirm(`Remover presente "${g.title}"?`)) {
                                              await removeGift(g.id);
                                            }
                                          }}
                                          className="bg-rose-600 text-white rounded-xl p-2 shadow-lg hover:bg-rose-700 transition-all"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="p-5 flex-1 flex flex-col justify-between">
                                    <div>
                                      <h4 className="font-serif font-bold text-[#1b3022] line-clamp-1">{g.title}</h4>
                                      <div className="flex items-center justify-between mt-2">
                                        <span className="font-mono text-emerald-deep font-bold text-sm">
                                          R$ {Number(g.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </span>
                                        {g.totalShares ? (
                                          <span className="bg-gold-soft/10 text-gold-soft text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border border-gold-soft/20">
                                            {g.totalShares} Cotas
                                          </span>
                                        ) : (
                                          <span className="bg-gray-100 text-gray-500 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full">Item Único</span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="mt-4 pt-4 border-t border-gray-50 grid grid-cols-2 gap-2">
                                       <div className="text-[9px] uppercase tracking-wider text-gray-400 font-bold">Estoque: <span className="text-gray-900">{g.quantity || 1}</span></div>
                                       <div className="text-[9px] uppercase tracking-wider text-gray-400 font-bold text-right">Cot. Disponíveis: <span className="text-gold-soft">{g.availableShares || 0}</span></div>
                                    </div>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {activeTab === 'musicas' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3">
                      <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Playlist de Músicas</h3>
                    </div>

                    <form onSubmit={handleAddSong} className="bg-gray-50 rounded-2xl p-4 sm:p-5 border border-[#1b3022]/5 flex flex-col gap-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        <input 
                          type="text" 
                          placeholder="Título da Canção" 
                          value={newSong.title}
                          onChange={(e) => setNewSong({...newSong, title: e.target.value})}
                          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                          required
                        />
                        <input 
                          type="text" 
                          placeholder="Nome do Artista" 
                          value={newSong.artist}
                          onChange={(e) => setNewSong({...newSong, artist: e.target.value})}
                          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                          required
                        />
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            placeholder="Capa (Link ou Upload)" 
                            value={newSong.coverUrl || ''}
                            onChange={(e) => setNewSong({...newSong, coverUrl: e.target.value})}
                            className="flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                          />
                          <label className="bg-white border border-gray-200 text-[#1b3022] p-2 rounded-xl cursor-pointer hover:bg-gray-50 transition-all flex items-center justify-center aspect-square shrink-0">
                            <Image className="w-4 h-4" />
                            <input 
                              type="file" 
                              accept="image/*" 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, (url) => setNewSong({...newSong, coverUrl: url}))}
                            />
                          </label>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <input 
                          type="text" 
                          placeholder="Spotify Track URL (ex: https://open.spotify.com/track/...)" 
                          value={newSong.spotifyUri}
                          onChange={(e) => setNewSong({...newSong, spotifyUri: e.target.value})}
                          className="flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                        />
                        <button 
                          type="submit"
                          className="bg-[#1b3022] hover:bg-[#112016] text-white rounded-xl px-6 py-2 text-xs uppercase tracking-widest font-serif font-bold cursor-pointer transition-all"
                        >
                          Adicionar Música
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2">
                      <h4 className="font-serif font-bold text-[#1b3022] text-sm mb-3">Músicas Oficiais ({songs.length})</h4>
                      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden divide-y divide-gray-50">
                        {songs.map(s => (
                          <div key={s.id} className="px-4 py-3 flex items-center justify-between hover:bg-gray-50 transition-colors">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-gray-100 overflow-hidden shrink-0">
                                <img src={s.coverUrl} defaultValue="https://visuals.unsplash.com" className="w-full h-full object-cover" />
                              </div>
                              <div>
                                <h5 className="font-serif text-sm font-semibold text-[#1b3022]">{s.title}</h5>
                                <p className="text-[11px] text-gray-500 font-sans italic">{s.artist}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-[9px] font-mono text-gray-400 bg-gray-100 py-0.5 px-2 rounded-full truncate max-w-[120px]">{s.spotifyUri}</span>
                              <button 
                                onClick={async () => {
                                  if(confirm(`Apagar música "${s.title}"?`)) {
                                    await removeSong(s.id);
                                  }
                                }}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'rsvps' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex justify-between items-center flex-wrap gap-2">
                      <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Lista de RSVPs (Confirmação)</h3>
                      <div className="bg-emerald-50 border border-emerald-100 px-4 py-1.5 rounded-2xl flex items-center gap-4 text-emerald-900 font-serif text-xs">
                        <div>Confirmados: <strong className="text-sm font-mono text-emerald-deep">{confirmedCount}</strong></div>
                        <div>Adultos: <strong className="text-sm font-mono text-emerald-deep">{rsvps.filter(r => r.ira === 'SIM').reduce((s,c) => s + (c.adultos || 0), 0)}</strong></div>
                        <div>Crianças/Bebês: <strong className="text-sm font-mono text-emerald-deep">{rsvps.filter(r => r.ira === 'SIM').reduce((s,c) => s + (c.criancas || 0), 0)}</strong></div>
                        <div>Total Pessoas Estimadas: <strong className="text-sm font-mono text-emerald-deep">{totalGuestEstimate}</strong></div>
                      </div>
                    </div>

                    {/* Manual RSVP entry form */}
                    <div className="bg-gray-50 p-5 rounded-2xl border border-[#1b3022]/10">
                       <p className="text-[10px] uppercase tracking-widest font-bold text-[#1b3022] mb-4 flex items-center gap-2">
                         {editingRSVPId ? <Edit2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                         {editingRSVPId ? "Alterar RSVP Manual" : "Lançar RSVP Manualmente"}
                       </p>
                       <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                          <div className="space-y-1">
                             <label className="text-[10px] font-bold text-gray-500 uppercase">Nome do Convidado</label>
                             <input 
                                type="text"
                                value={newRSVP.nome}
                                onChange={e => setNewRSVP({...newRSVP, nome: e.target.value})}
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                             />
                          </div>
                          <div className="space-y-1">
                             <label className="text-[10px] font-bold text-gray-500 uppercase">Presença</label>
                             <select 
                                value={newRSVP.ira}
                                onChange={e => setNewRSVP({...newRSVP, ira: e.target.value as 'SIM' | 'NÃO'})}
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                             >
                                <option value="SIM">SIM (Confirmado)</option>
                                <option value="NÃO">NÃO (Recusado)</option>
                             </select>
                          </div>
                          <div className="space-y-1">
                             <label className="text-[10px] font-bold text-gray-500 uppercase">WhatsApp</label>
                             <input 
                                type="text"
                                value={newRSVP.telefone}
                                onChange={e => setNewRSVP({...newRSVP, telefone: e.target.value})}
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                             />
                          </div>
                          <div className="space-y-1">
                             <label className="text-[10px] font-bold text-gray-500 uppercase">Adultos</label>
                             <input 
                                type="number"
                                value={newRSVP.adultos}
                                onChange={e => setNewRSVP({...newRSVP, adultos: Number(e.target.value)})}
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                             />
                          </div>
                          <div className="space-y-1">
                             <label className="text-[10px] font-bold text-gray-500 uppercase">Crianças</label>
                             <input 
                                type="number"
                                value={newRSVP.criancas}
                                onChange={e => setNewRSVP({...newRSVP, criancas: Number(e.target.value)})}
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                             />
                          </div>
                          <div className="flex items-end gap-2">
                             <button 
                                onClick={async () => {
                                   if (!newRSVP.nome) return alert("Digite o nome");
                                   // We use context submitRSVP which returns a saved object we add to state
                                   // But if we are editing, we should probably delete and re-add or we need an updateRSVP function
                                   // Let's use remove and then sumbit if editing
                                   if (editingRSVPId) {
                                      await removeRSVP(editingRSVPId);
                                   }
                                   await submitRSVP(newRSVP as any);
                                   setNewRSVP({ nome: '', ira: 'SIM', adultos: 1, criancas: 0, telefone: '', observacoes: '' });
                                   setEditingRSVPId(null);
                                }}
                                className="flex-1 bg-[#1b3022] text-white py-2 rounded-xl text-[10px] uppercase font-bold tracking-widest font-serif"
                             >
                                {editingRSVPId ? "Salvar Alteração" : "Adicionar na Lista"}
                             </button>
                             {editingRSVPId && (
                                <button 
                                   onClick={() => {
                                      setEditingRSVPId(null);
                                      setNewRSVP({ nome: '', ira: 'SIM', adultos: 1, criancas: 0, telefone: '', observacoes: '' });
                                   }}
                                   className="bg-gray-200 px-3 py-2 rounded-xl text-[10px] font-bold text-gray-500"
                                >
                                   Cancelar
                                </button>
                             )}
                          </div>
                       </div>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-gray-100 shadow-sm">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-100 font-serif text-[10px] uppercase tracking-wider text-gray-500">
                            <th className="p-3.5 font-semibold">Convidado</th>
                            <th className="p-3.5 font-semibold">Presença</th>
                            <th className="p-3.5 font-semibold">Adultos</th>
                            <th className="p-3.5 font-semibold">Crianças</th>
                            <th className="p-3.5 font-semibold">WhatsApp</th>
                            <th className="p-3.5 font-semibold">Observações</th>
                            <th className="p-3.5 font-semibold">Minha Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {rsvps.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-8 text-center text-gray-400 italic">Nenhuma confirmação de presença recebida ainda.</td>
                            </tr>
                          ) : rsvps.map(r => {
                            const cleanPhone = r.telefone.replace(/\D/g, '');
                            const waLink = `https://api.whatsapp.com/send?phone=+55${cleanPhone}`;
                            return (
                              <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                                <td className="p-3 font-serif font-bold text-[#1b3022]">{r.nome}</td>
                                <td className="p-3">
                                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-semibold tracking-wide uppercase ${r.ira === 'SIM' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-red-50 text-red-700 border border-red-100'}`}>
                                    {r.ira === 'SIM' ? 'Confirmado' : 'Não vai'}
                                  </span>
                                </td>
                                <td className="p-3 font-mono">{r.adultos || 0}</td>
                                <td className="p-3 font-mono">{r.criancas || 0}</td>
                                <td className="p-3">
                                  <a 
                                    href={waLink} 
                                    target="_blank" 
                                    rel="noreferrer" 
                                    className="text-[#1b3022] hover:underline font-mono inline-flex items-center gap-1 font-semibold"
                                  >
                                    <span>{r.telefone}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </td>
                                <td className="p-3 text-gray-500 max-w-xs truncate" title={r.observacoes}>{r.observacoes || <span className="text-gray-300">-</span>}</td>
                                <td className="p-3">
                                  <div className="flex gap-1">
                                     <button 
                                       onClick={() => {
                                          setEditingRSVPId(r.id);
                                          setNewRSVP(r);
                                       }}
                                       className="text-[#1b3022] hover:bg-[#1b3022]/5 p-1.5 rounded-lg cursor-pointer transition-colors"
                                     >
                                       <Edit2 className="w-4 h-4" />
                                     </button>
                                     <button 
                                       onClick={async () => {
                                         if(confirm(`Excluir RSVP de "${r.nome}"?`)) {
                                           await removeRSVP(r.id);
                                         }
                                       }}
                                       className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer transition-colors"
                                     >
                                       <Trash2 className="w-4 h-4" />
                                     </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === 'convidados' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex justify-between items-center">
                      <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Lista de Convidados Autorizados (Whitelist)</h3>
                      <button 
                        onClick={handleSaveWhitelist}
                        className="bg-[#1b3022] hover:bg-[#112016] text-white text-xs uppercase font-serif tracking-widest font-bold py-2 px-4 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Save className="w-4 h-4" />
                        <span>Salvar Lista</span>
                      </button>
                    </div>

                    {savedWhitelistSuccess && (
                      <div className="bg-emerald-50 text-emerald-800 text-xs font-semibold rounded-xl p-3 flex items-center gap-2">
                        <Check className="w-4 h-4" />
                        <span>Lista de convidados atualizada com sucesso!</span>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-gray-500 uppercase">Escreva os nomes permitidos para RSVP (Um por linha)</label>
                      <textarea
                        rows={10}
                        value={whitelistInput}
                        onChange={(e) => setWhitelistInput(e.target.value)}
                        placeholder="Ex:&#10;Laianny Melo&#10;João da Silva&#10;Maria Clara"
                        className="w-full border border-gray-200 rounded-2xl px-4 py-3 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                      />
                      <p className="text-[10px] text-gray-400 mt-1">
                        * O sistema fará comparações tolerantes e flexíveis (case insensitive), para que variações de grafias não barrem o convidado injustamente, mas apenas pessoas descritas acima poderão submeter presença se a trava estiver habilitada no painel principal.
                      </p>
                    </div>

                    <div className="bg-amber-50 text-amber-900 rounded-2xl p-4 border border-amber-100 text-xs leading-relaxed space-y-1">
                      <div className="flex items-center gap-1.5 font-serif font-bold text-amber-950 mb-1">
                        <AlertCircle className="w-4 h-4 text-amber-700" />
                        <span>Dica importante</span>
                      </div>
                      <p>
                        Para a trava funcionar corretamente, verifique na aba <strong>Geral e Textos</strong> se a caixa "Ativar Restrição de RSVP" está acionada. Se estiver desligada, qualquer pessoa poderá colocar o nome e confirmar presença!
                      </p>
                    </div>

                  </div>
                )}

                {activeTab === 'mensagens' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3">
                      <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Administrar Mensagens do Mural ({messages.length})</h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {messages.map(m => (
                        <div key={m.id} className="bg-gray-50 border border-gray-100 p-4 rounded-2xl flex flex-col justify-between items-start text-left relative gap-4">
                          <div className="w-full">
                             <p className="font-serif text-xs md:text-sm text-[#1b3022] italic mb-3 leading-relaxed bg-white p-3 rounded-xl border border-gray-100 w-full">
                               "{m.content}"
                             </p>
                             <div className="flex items-center justify-between px-1">
                                <div>
                                   <p className="font-serif text-xs font-bold text-[#1b3022]">{m.name}</p>
                                   <p className="font-mono text-[9px] uppercase text-[#1b3022]/50">
                                     {new Date(m.createdAt).toLocaleDateString('pt-BR')}
                                   </p>
                                </div>
                                <div className="flex gap-1.5">
                                   <button
                                     onClick={async () => {
                                       await toggleMessageApproval(m.id, !m.approved, replyTexts[m.id]);
                                     }}
                                     className={`px-2.5 py-1 rounded-lg text-[9px] uppercase tracking-widest font-bold cursor-pointer transition-colors ${m.approved ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'}`}
                                   >
                                     {m.approved ? "Aprovado" : "Pendente"}
                                   </button>
                                   <button 
                                     onClick={async () => {
                                       if(confirm(`Tem certeza que quer apagar a mensagem de "${m.name}"?`)) {
                                         await removeMessage(m.id);
                                       }
                                     }}
                                     className="text-rose-600 hover:bg-rose-50 p-1 rounded-lg cursor-pointer"
                                   >
                                     <Trash2 className="w-4 h-4" />
                                   </button>
                                </div>
                             </div>
                          </div>
                          
                          <div className="w-full pt-3 border-t border-gray-200/50 space-y-2">
                             <label className="text-[10px] font-bold text-[#1b3022] uppercase tracking-wider block">Responder ao Convidado:</label>
                             <textarea 
                                value={replyTexts[m.id] !== undefined ? replyTexts[m.id] : (m.adminReply || '')}
                                onChange={(e) => setReplyTexts({...replyTexts, [m.id]: e.target.value})}
                                placeholder="Diga algo de volta... (ex: Obrigado pelo carinho!)"
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                                rows={2}
                             />
                             <button
                                onClick={async () => {
                                   await toggleMessageApproval(m.id, m.approved, replyTexts[m.id] || m.adminReply || "");
                                   alert("Resposta salva com sucesso!");
                                }}
                                className="bg-[#1b3022] text-white py-1.5 px-4 rounded-xl text-[10px] font-bold uppercase tracking-widest font-serif flex items-center gap-2 hover:bg-[#112016] transition-colors"
                             >
                                <Save className="w-3 h-3" />
                                Salvar Resposta
                             </button>
                          </div>
                        </div>
                      ))}
                    </div>

                  </div>
                )}

                {activeTab === 'alteracao_manual' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                      <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Alteração Manual (Design)</h3>
                      <div className="flex flex-wrap gap-2">
                        <button 
                          type="button"
                          onClick={async () => {
                            if (confirm("Deseja redefinir todo o layout, textos e fotos de volta aos originais? (Isso limpará imagens de teste carregadas)")) {
                              await updateSettings(DEFAULT_SETTINGS);
                              setFormSettings(DEFAULT_SETTINGS);
                              alert("Design original restaurado com sucesso!");
                            }
                          }}
                          className="bg-red-50 hover:bg-red-100 text-red-650 hover:text-red-700 text-xs uppercase font-serif tracking-widest font-bold py-2 px-4 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer border border-red-200"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Restaurar Padrão</span>
                        </button>
                        <button 
                          type="button"
                          onClick={handleSaveSettings}
                          className="bg-[#1b3022] hover:bg-[#112016] text-white text-xs uppercase font-serif tracking-widest font-bold py-2 px-4 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Save className="w-4 h-4" />
                          <span>Salvar Design</span>
                        </button>
                      </div>
                    </div>

                    <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200 text-amber-900 text-xs text-left text-teal-900 border-teal-200 bg-teal-50">
                      <p className="flex items-center gap-2 font-bold mb-1 text-teal-950">
                         <Sparkles className="w-4 h-4 text-emerald-deep" />
                         Modo de Edição Direta & Alteração Manual
                      </p>
                      <p className="text-teal-900/95 leading-relaxed">Você pode editar os textos, frases, horários e carregar novas fotos tanto clicando diretamente nos elementos do site (no modo de edição direta) quanto preenchendo os campos abaixo. Ao clicar em "Salvar Design", todas as suas alterações serão aplicadas globalmente.</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                       <div className="space-y-6">
                          {/* 1. TOP SECTION / HERO */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-gold-soft/10 text-gold-soft px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-gold-soft/20">Seção Capa</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Edit2 className="w-5 h-5 text-emerald-deep" />
                                Topo do Site e Capa
                             </h4>
                             <div className="space-y-4">
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Foto de Fundo (Capa)</label>
                                   <div className="relative group w-full h-44 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.heroImage ? (
                                         <img src={formSettings.heroImage} className="w-full h-full object-cover" />
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
                                            <Plus className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Nenhuma foto de capa</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Capa</span>
                                         <input 
                                            type="file" 
                                            accept="image/*" 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => setFormSettings({...formSettings, heroImage: url}))} 
                                          />
                                      </label>
                                   </div>
                                    {formSettings.heroImage && (
                                       <button 
                                          type="button"
                                          onClick={() => setFormSettings({...formSettings, heroImage: ''})}
                                          className="mt-2 text-[10px] text-rose-650 hover:text-rose-700 font-bold flex items-center gap-1 transition-colors pl-1 cursor-pointer"
                                       >
                                          <Trash2 className="w-3.5 h-3.5" /> Restaurar Foto Original da Capa
                                       </button>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título de Boas Vindas ou Iniciais</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.coverLetterTitle} 
                                        onChange={e => setFormSettings({...formSettings, coverLetterTitle: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-serif shadow-sm focus:ring-2 focus:ring-emerald-deep/10 focus:border-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Data que aparece no Topo</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.eventDate} 
                                        onChange={e => setFormSettings({...formSettings, eventDate: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-serif shadow-sm focus:ring-2 focus:ring-emerald-deep/10 focus:border-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                             </div>
                          </div>

                          {/* 2. FORMAL INVITATION */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-gold-soft/10 text-gold-soft px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-gold-soft/20">Convite Principal</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Image className="w-5 h-5 text-emerald-deep" />
                                Convite Formal
                             </h4>
                             <div className="space-y-4">
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Imagem do Convite (Arte Final)</label>
                                   <div className="relative group w-full h-44 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.invitationImageUrl ? (
                                         <img src={formSettings.invitationImageUrl} className="w-full h-full object-contain" />
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
                                            <Plus className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Nenhuma foto no convite</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Imagem</span>
                                         <input 
                                            type="file" 
                                            accept="image/*" 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => setFormSettings({...formSettings, invitationImageUrl: url}))} 
                                          />
                                      </label>
                                   </div>
                                    {formSettings.invitationImageUrl && (
                                       <button 
                                          type="button"
                                          onClick={() => setFormSettings({...formSettings, invitationImageUrl: ''})}
                                          className="mt-2 text-[10px] text-rose-650 hover:text-rose-700 font-bold flex items-center gap-1 transition-colors pl-1 cursor-pointer"
                                       >
                                          <Trash2 className="w-3.5 h-3.5" /> Restaurar Imagem do Convite Original
                                       </button>
                                    )}
                                </div>
                             </div>
                          </div>

                          {/* 3. OPEN LETTER / ENVELOPE */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Carta Aberta</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Users className="w-5 h-5 text-emerald-deep" />
                                Mensagem de Convite & Envelope
                             </h4>
                             <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título da Seção do Envelope</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.openLetterSectionTitle || ''} 
                                        onChange={e => setFormSettings({...formSettings, openLetterSectionTitle: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Subtítulo da Seção do Envelope</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.openLetterSectionSubtitle || ''} 
                                        onChange={e => setFormSettings({...formSettings, openLetterSectionSubtitle: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Bloco de Texto Principal da Carta</label>
                                   <textarea 
                                      rows={4}
                                      value={formSettings.coverLetterContent} 
                                      onChange={e => setFormSettings({...formSettings, coverLetterContent: e.target.value})}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-xs leading-relaxed font-serif shadow-sm focus:ring-2 focus:ring-emerald-deep/10 focus:border-emerald-deep outline-none transition-all"
                                      placeholder="Escreva as palavras carinhosas que todos os convidados lerão ao abrir..."
                                   />
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Mídia de Destaque da Carta (Vídeo ou Foto)</label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.coverLetterMediaUrl ? (
                                         formSettings.coverLetterMediaUrl.includes('video') || formSettings.coverLetterMediaUrl.includes('mp4') ? (
                                            <div className="w-full h-full bg-[#1b3022] flex items-center justify-center text-white text-xs font-serif italic">Vídeo carregado</div>
                                         ) : (
                                            <img src={formSettings.coverLetterMediaUrl} className="w-full h-full object-cover" />
                                         )
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
                                            <Plus className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Nenhum vídeo/foto carregado</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Mídia</span>
                                         <input 
                                            type="file" 
                                            accept="image/*,video/*" 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => setFormSettings({...formSettings, coverLetterMediaUrl: url}))} 
                                          />
                                      </label>
                                   </div>
                                    {formSettings.coverLetterMediaUrl && (
                                       <button 
                                          type="button"
                                          onClick={() => setFormSettings({...formSettings, coverLetterMediaUrl: ''})}
                                          className="mt-2 text-[10px] text-rose-650 hover:text-rose-700 font-bold flex items-center gap-1 transition-colors pl-1 cursor-pointer"
                                       >
                                          <Trash2 className="w-3.5 h-3.5" /> Restaurar Mídia Original da Carta
                                       </button>
                                    )}
                                </div>
                             </div>
                          </div>
                       </div>

                       <div className="space-y-6">
                          {/* 4. COUNTDOWN SECTION */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Contagem</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Clock className="w-5 h-5 text-emerald-deep" />
                                Contagem Regressiva
                             </h4>
                             <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título Superior</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.countdownTitle || ''} 
                                        onChange={e => setFormSettings({...formSettings, countdownTitle: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Subtítulo (Contando dias)</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.countdownSubtitle || ''} 
                                        onChange={e => setFormSettings({...formSettings, countdownSubtitle: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Frase Inspiradora / Citação</label>
                                   <textarea 
                                     rows={2}
                                     value={formSettings.countdownPhrase || ''} 
                                     onChange={e => setFormSettings({...formSettings, countdownPhrase: e.target.value})}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all font-serif"
                                   />
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Foto de Fundo do Cronômetro</label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.countdownImage ? (
                                         <img src={formSettings.countdownImage} className="w-full h-full object-cover" />
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
                                            <Plus className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Nenhuma foto no cronômetro</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Imagem</span>
                                         <input 
                                            type="file" 
                                            accept="image/*" 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => setFormSettings({...formSettings, countdownImage: url}))} 
                                          />
                                      </label>
                                   </div>
                                    {formSettings.countdownImage && (
                                       <button 
                                          type="button"
                                          onClick={() => setFormSettings({...formSettings, countdownImage: ''})}
                                          className="mt-2 text-[10px] text-rose-650 hover:text-rose-700 font-bold flex items-center gap-1 transition-colors pl-1 cursor-pointer"
                                       >
                                          <Trash2 className="w-3.5 h-3.5" /> Restaurar Foto do Cronômetro Original
                                       </button>
                                    )}
                                </div>
                             </div>
                          </div>

                          {/* 5. VENUE & DETAILS */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Local & Hora</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <MapPin className="w-5 h-5 text-emerald-deep" />
                                Informações do Local
                             </h4>
                             <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Nome do Local</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.eventLocation} 
                                        onChange={e => setFormSettings({...formSettings, eventLocation: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Horário de Início</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.eventTime} 
                                        onChange={e => setFormSettings({...formSettings, eventTime: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Endereço Completo</label>
                                   <input 
                                     type="text" 
                                     value={formSettings.eventAddress} 
                                     onChange={e => setFormSettings({...formSettings, eventAddress: e.target.value})}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                   />
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Link de incorporação (Iframe Src do Maps)</label>
                                   <input 
                                     type="text" 
                                     value={formSettings.eventMapsLink} 
                                     onChange={e => setFormSettings({...formSettings, eventMapsLink: e.target.value})}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-[10px] font-mono focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                     placeholder="https://www.google.com/maps/embed?..."
                                   />
                                </div>
                             </div>
                          </div>

                          {/* 6. PIX & FINANCE */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-gold-soft/10 text-gold-soft px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-gold-soft/20">Financeiro</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <DollarSign className="w-5 h-5 text-emerald-deep" />
                                Dados de doações Pix e Cartão
                             </h4>
                             <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Chave PIX</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.pixKey} 
                                        onChange={e => setFormSettings({...formSettings, pixKey: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all font-mono"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Nome do Beneficiário PIX</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.pixName} 
                                        onChange={e => setFormSettings({...formSettings, pixName: e.target.value})}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Link para Pagamento por Cartão (InfinitePay)</label>
                                   <input 
                                     type="text" 
                                     value={formSettings.infinitePayLink || ''} 
                                     onChange={e => setFormSettings({...formSettings, infinitePayLink: e.target.value})}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all font-mono"
                                     placeholder="https://pay.infinitepay.com/..."
                                   />
                                </div>
                             </div>
                          </div>
                       </div>
                    </div>
                  </div>
                )}

              </div>
            </>
          )}

        </div>
      </motion.div>
    </div>
  );
}
