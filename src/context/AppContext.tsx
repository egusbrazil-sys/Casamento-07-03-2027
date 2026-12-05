import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { 
  getGeneralSettings, 
  saveGeneralSettings, 
  getGifts, 
  saveGift, 
  deleteGift, 
  getSongs, 
  saveSong, 
  deleteSong, 
  getRSVPs, 
  saveRSVP, 
  deleteRSVP, 
  getGuestbookMessages, 
  submitGuestbookMessage, 
  deleteGuestbookMessage, 
  updateGuestbookMessageStatus,
  getUnifiedWhitelist,
  saveWhitelistNames,
  Settings,
  Gift,
  Song,
  RSVP,
  GuestbookMessage,
  DEFAULT_SETTINGS
} from '../lib/db';
import { 
  onAuthStateChanged, 
  signOut, 
  GoogleAuthProvider, 
  FacebookAuthProvider, 
  OAuthProvider, 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword 
} from 'firebase/auth';
import { firebaseAuth, isFirebaseEnabled } from '../lib/db';

interface AppContextType {
  settings: Settings;
  gifts: Gift[];
  songs: Song[];
  rsvps: RSVP[];
  messages: GuestbookMessage[];
  whitelist: string[];
  currentUser: any;
  isAdminUser: boolean;
  loading: boolean;
  isVisualEditing: boolean;
  setIsVisualEditing: (val: boolean) => void;
  isAdminPanelOpen: boolean;
  setIsAdminPanelOpen: (val: boolean) => void;
  activeAdminTab: 'geral' | 'presentes' | 'musicas' | 'rsvps' | 'convidados' | 'mensagens' | 'alteracao_manual';
  setActiveAdminTab: (tab: any) => void;
  startGiftEditing: (giftId: string) => void;
  reloadAllData: () => Promise<void>;
  updateSettings: (newSettings: Settings) => Promise<void>;
  addOrUpdateGift: (gift: Gift) => Promise<void>;
  removeGift: (id: string) => Promise<void>;
  addOrUpdateSong: (song: Song) => Promise<void>;
  removeSong: (id: string) => Promise<void>;
  submitRSVP: (rsvp: Omit<RSVP, 'id' | 'submittedAt'>) => Promise<{ success: boolean; error?: string }>;
  submitMessage: (name: string, content: string) => Promise<void>;
  removeMessage: (id: string) => Promise<void>;
  toggleMessageApproval: (id: string, approved: boolean, adminReply?: string) => Promise<void>;
  updateWhitelist: (names: string[]) => Promise<void>;
  removeRSVP: (id: string) => Promise<void>;
  loginWithGoogle: () => Promise<any>;
  loginWithFacebook: () => Promise<any>;
  loginWithApple: () => Promise<any>;
  logout: () => Promise<void>;
  loginManual: (email: string, pass: string) => Promise<any>;
  registerManual: (email: string, pass: string) => Promise<any>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [rsvps, setRsvps] = useState<RSVP[]>([]);
  const [messages, setMessages] = useState<GuestbookMessage[]>([]);
  const [whitelist, setWhitelist] = useState<string[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isAdminUser, setIsAdminUser] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [isVisualEditing, setIsVisualEditing] = useState<boolean>(false);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState<boolean>(false);
  const [activeAdminTab, setActiveAdminTab] = useState<'geral' | 'presentes' | 'musicas' | 'rsvps' | 'convidados' | 'mensagens' | 'alteracao_manual'>('geral');
  const [editingGiftTrigger, setEditingGiftTrigger] = useState<string | null>(null);

  // Check custom claims or predefined email
  const evaluateAdminStatus = (user: any) => {
    if (!user) {
      setIsAdminUser(false);
      return;
    }
    // Bootstrapped admin email check per instructions
    const isAdminEmail = user.email && user.email.toLowerCase() === 'laiannylealmelo@gmail.com';
    setIsAdminUser(!!isAdminEmail);
  };

  // Setup auth state
  useEffect(() => {
    if (isFirebaseEnabled && firebaseAuth) {
      const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
        setCurrentUser(user);
        evaluateAdminStatus(user);
      });
      return () => unsubscribe();
    } else {
      // Mock auth from localStorage
      const cached = localStorage.getItem('mock_user_v1');
      if (cached) {
        try {
          const user = JSON.parse(cached);
          setCurrentUser(user);
          evaluateAdminStatus(user);
        } catch {
          setCurrentUser(null);
        }
      }
    }
  }, []);

  const reloadAllData = async () => {
    try {
      const [
        fetchedSettings,
        fetchedGifts,
        fetchedSongs,
        fetchedMessages,
        fetchedWhitelist
      ] = await Promise.all([
        getGeneralSettings(),
        getGifts(),
        getSongs(),
        getGuestbookMessages(),
        getUnifiedWhitelist()
      ]);

      setSettings(fetchedSettings);
      
      // Data migration for specific user requested text updates
      // This ensures that if they were using old default strings, they get the new requested ones
      const oldPlaylistText = "Escolha uma música para se emocionar lendo a carta especial que fizemos pra você! Escolha a música e clique no play do Spotify";
      const oldGiftText = "Caso queira nos presentear (sendo totalmente opcional) criamos essa lista para evitar trocas e facilitar nossa mudança de cidade. Você pode contribuir via Pix ou parcelar em quantas vezes preferir. Cada gesto, grande ou pequeno, será guardado com carinho. Sua presença, no fim, continuará sendo o maior presente.";
      
      let needsUpdate = false;
      const migratedSettings = { ...fetchedSettings };
      
      if (fetchedSettings.playlistSubtitle === oldPlaylistText || fetchedSettings.playlistSubtitle === "Escolha a trilha sonora para se emocionar lendo a carta que fizemos para você! Abaixo escolha a música que mais gostar e clique no player no Spotify") {
        migratedSettings.playlistSubtitle = DEFAULT_SETTINGS.playlistSubtitle;
        needsUpdate = true;
      }
      
      if (fetchedSettings.giftListDescription === oldGiftText) {
        migratedSettings.giftListDescription = DEFAULT_SETTINGS.giftListDescription;
        needsUpdate = true;
      }

      if (needsUpdate) {
        setSettings(migratedSettings);
      }

      setGifts(fetchedGifts);
      setSongs(fetchedSongs);
      setMessages(fetchedMessages);
      setWhitelist(fetchedWhitelist);
    } catch (e) {
      console.error("Failed to load initial wedding dynamic content:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reloadAllData();
  }, []);

  useEffect(() => {
    if (!isFirebaseEnabled || isAdminUser) {
      getRSVPs()
        .then(setRsvps)
        .catch((e) => console.error("Failed to load RSVPs:", e));
    } else {
      setRsvps([]);
    }
  }, [isAdminUser]);

  const updateSettings = async (newSettings: Settings) => {
    await saveGeneralSettings(newSettings);
    setSettings(newSettings);
  };

  const startGiftEditing = (giftId: string) => {
    setActiveAdminTab('presentes');
    setIsAdminPanelOpen(true);
    setEditingGiftTrigger(giftId);
    // Auto-reset trigger with more time to ensure AdminPanel caught it
    setTimeout(() => {
      setEditingGiftTrigger(prev => prev === giftId ? null : prev);
    }, 1000);
  };

  const addOrUpdateGift = async (gift: Gift) => {
    await saveGift(gift);
    const updated = await getGifts();
    setGifts(updated);
  };

  const removeGift = async (id: string) => {
    await deleteGift(id);
    const updated = await getGifts();
    setGifts(updated);
  };

  const addOrUpdateSong = async (song: Song) => {
    await saveSong(song);
    const updated = await getSongs();
    setSongs(updated);
  };

  const removeSong = async (id: string) => {
    await deleteSong(id);
    const updated = await getSongs();
    setSongs(updated);
  };

  const submitRSVP = async (rsvp: Omit<RSVP, 'id' | 'submittedAt'>): Promise<{ success: boolean; error?: string }> => {
    // Check guest list restriction if active
    if (settings.useWhitelist && whitelist.length > 0) {
      const guestNameClean = rsvp.nome.trim().toLowerCase();
      const isAllowed = whitelist.some(w => {
        const whiteNameClean = w.trim().toLowerCase();
        return guestNameClean === whiteNameClean || guestNameClean.includes(whiteNameClean) || whiteNameClean.includes(guestNameClean);
      });
      
      if (!isAllowed) {
        return { 
          success: false, 
          error: "Desculpe, o seu nome não foi encontrado na lista oficial de convidados. Favor digitar o nome completo ou contatar os noivos." 
        };
      }
    }

    const saved = await saveRSVP(rsvp);
    setRsvps(prev => [...prev, saved]);
    return { success: true };
  };

  const removeRSVP = async (id: string) => {
    await deleteRSVP(id);
    const updated = await getRSVPs();
    setRsvps(updated);
  };

  const submitMessage = async (name: string, content: string) => {
    const saved = await submitGuestbookMessage(name, content);
    setMessages(prev => [saved, ...prev]);
  };

  const removeMessage = async (id: string) => {
    await deleteGuestbookMessage(id);
    const updated = await getGuestbookMessages();
    setMessages(updated);
  };

  const toggleMessageApproval = async (id: string, approved: boolean, adminReply?: string) => {
    await updateGuestbookMessageStatus(id, approved, adminReply);
    const updated = await getGuestbookMessages();
    setMessages(updated);
  };

  const updateWhitelist = async (names: string[]) => {
    await saveWhitelistNames(names);
    setWhitelist(names);
  };

  // Auth Operations
  const loginWithGoogle = async () => {
    if (isFirebaseEnabled && firebaseAuth) {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(firebaseAuth, provider);
      evaluateAdminStatus(result.user);
      return result.user;
    } else {
      // High fidelity Mock Google Authentication for preview!
      const mockUser = {
        uid: "mock-google-user",
        displayName: "Laianny Melo (Google)",
        email: "laiannylealmelo@gmail.com",
        photoURL: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200",
        emailVerified: true
      };
      localStorage.setItem('mock_user_v1', JSON.stringify(mockUser));
      setCurrentUser(mockUser);
      setIsAdminUser(true);
      return mockUser;
    }
  };

  const loginWithFacebook = async () => {
    if (isFirebaseEnabled && firebaseAuth) {
      const provider = new FacebookAuthProvider();
      const result = await signInWithPopup(firebaseAuth, provider);
      evaluateAdminStatus(result.user);
      return result.user;
    } else {
      const mockUser = {
        uid: "mock-facebook-user",
        displayName: "Laianny Melo (Facebook)",
        email: "laiannylealmelo@gmail.com",
        photoURL: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200",
        emailVerified: true
      };
      localStorage.setItem('mock_user_v1', JSON.stringify(mockUser));
      setCurrentUser(mockUser);
      setIsAdminUser(true);
      return mockUser;
    }
  };

  const loginWithApple = async () => {
    if (isFirebaseEnabled && firebaseAuth) {
      const provider = new OAuthProvider('apple.com');
      const result = await signInWithPopup(firebaseAuth, provider);
      evaluateAdminStatus(result.user);
      return result.user;
    } else {
      const mockUser = {
        uid: "mock-apple-user",
        displayName: "Laianny Melo (Apple)",
        email: "laiannylealmelo@gmail.com",
        photoURL: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200",
        emailVerified: true
      };
      localStorage.setItem('mock_user_v1', JSON.stringify(mockUser));
      setCurrentUser(mockUser);
      setIsAdminUser(true);
      return mockUser;
    }
  };

  const loginManual = async (email: string, pass: string) => {
    if (isFirebaseEnabled && firebaseAuth) {
      const result = await signInWithEmailAndPassword(firebaseAuth, email, pass);
      evaluateAdminStatus(result.user);
      return result.user;
    } else {
      // Mock validation
      if (!email.trim() || pass.length < 4) {
        throw new Error("Digite um email válido e senha (mínimo 4 caracteres)");
      }
      const mockUser = {
        uid: "mock-manual-user-" + Date.now(),
        displayName: email.split('@')[0],
        email: email.trim().toLowerCase(),
        emailVerified: true
      };
      localStorage.setItem('mock_user_v1', JSON.stringify(mockUser));
      setCurrentUser(mockUser);
      evaluateAdminStatus(mockUser);
      return mockUser;
    }
  };

  const registerManual = async (email: string, pass: string) => {
    if (isFirebaseEnabled && firebaseAuth) {
      const result = await createUserWithEmailAndPassword(firebaseAuth, email, pass);
      evaluateAdminStatus(result.user);
      return result.user;
    } else {
      return loginManual(email, pass);
    }
  };

  const logout = async () => {
    if (isFirebaseEnabled && firebaseAuth) {
      await signOut(firebaseAuth);
    }
    localStorage.removeItem('mock_user_v1');
    setCurrentUser(null);
    setIsAdminUser(false);
  };

  return (
    <AppContext.Provider value={{
      settings,
      gifts,
      songs,
      rsvps,
      messages,
      whitelist,
      currentUser,
      isAdminUser,
      loading,
      isVisualEditing,
      setIsVisualEditing,
      isAdminPanelOpen,
      setIsAdminPanelOpen,
      activeAdminTab,
      setActiveAdminTab,
      editingGiftTrigger,
      startGiftEditing,
      reloadAllData,
      updateSettings,
      addOrUpdateGift,
      removeGift,
      addOrUpdateSong,
      removeSong,
      submitRSVP,
      submitMessage,
      removeMessage,
      toggleMessageApproval,
      updateWhitelist,
      removeRSVP,
      loginWithGoogle,
      loginWithFacebook,
      loginWithApple,
      logout,
      loginManual,
      registerManual
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return context;
}
