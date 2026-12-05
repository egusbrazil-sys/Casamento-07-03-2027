import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  getDoc, 
  getDocFromServer,
  getDocs, 
  setDoc, 
  deleteDoc, 
  query,
  orderBy,
  updateDoc
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase only if we have a valid configuration
const isFirebaseEnabled = Boolean(firebaseConfig && firebaseConfig.apiKey && firebaseConfig.apiKey !== "");

let app;
let firestoreDb: any = null;
let firebaseAuth: any = null;

if (isFirebaseEnabled) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    firestoreDb = firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
    firebaseAuth = getAuth(app);
    console.log("Firebase initialized successfully with config:", firebaseConfig.projectId);
  } catch (error) {
    console.error("Failed to initialize Firebase:", error);
  }
} else {
  console.log("Firebase is NOT configured. Running in high-fidelity Local Storage mode.");
}

async function testConnection() {
  if (!firestoreDb) return;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
if (isFirebaseEnabled && firestoreDb) {
  testConnection();
}

export { firestoreDb, firebaseAuth, isFirebaseEnabled };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth?.currentUser?.uid,
      email: firebaseAuth?.currentUser?.email,
      emailVerified: firebaseAuth?.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// TypeScript Interfaces
export interface Gift {
  id: string;
  title: string;
  value: number;
  coverUrl: string;
  link?: string;
  qrCode?: string;
  paymentMessage?: string;
  totalShares?: number;
  availableShares?: number;
  quantity?: number;
  pixLink?: string;
  order?: number;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  spotifyUri: string;
  coverUrl?: string;
}

export interface RSVP {
  id: string;
  nome: string;
  ira: 'SIM' | 'NÃO';
  adultos: number;
  criancas: number;
  telefone: string;
  observacoes: string;
  submittedAt: string;
}

export interface GuestbookMessage {
  id: string;
  name: string;
  content: string;
  adminReply?: string;
  createdAt: string;
  approved: boolean;
}

export interface VisualStyle {
  color?: string;
  fontSize?: string;
  fontFamily?: string;
  fontWeight?: string;
  textAlign?: 'left' | 'center' | 'right';
  fontStyle?: string;
}

export interface Settings {
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  eventAddress: string;
  eventMapsLink: string;
  infinitePayLink: string;
  pixKey: string;
  pixName: string;
  heroImage: string;
  heroTitle?: string;
  heroSubtitle?: string;
  countdownTitle?: string;
  countdownSubtitle?: string;
  countdownPhrase?: string;
  countdownImage?: string;
  coverLetterTitle: string;
  coverLetterContent: string;
  coverLetterMediaUrl?: string;
  openLetterSectionTitle?: string;
  openLetterSectionSubtitle?: string;
  invitationImageUrl?: string;
  useWhitelist: boolean;
  visualStyles?: Record<string, VisualStyle>;
  thankYouImage?: string;
  thankYouText?: string;
  dressCodeText?: string;
  dressCodeLooksImage?: string;
  dressCodeColorsImage?: string;
  restrictedColors?: { name: string; color: string }[];
  eventLocationTitle?: string;
  eventIllustrationUrl?: string;
  eventDescription?: string;
  playlistTitle?: string;
  playlistSubtitle?: string;
  giftListTitle?: string;
  giftListSubtitle?: string;
  giftListDescription?: string;
  playlistCover1?: string;
  playlistCover2?: string;
  playlistCover3?: string;
  playlistCover4?: string;
  playlistCover5?: string;
  rsvpSectionTitle?: string;
  rsvpSectionSubtitle?: string;
}

// Default/Fallback values to preserve the layout's original gorgeous state
export const DEFAULT_SETTINGS: Settings = {
  eventDate: "Sábado, 27 de Junho",
  eventTime: "16:40",
  eventLocation: "Parque das Águas",
  eventAddress: "Parque das Águas - Barreiras - BA",
  eventMapsLink: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3780.6483515082064!2d-44.512615467319965!3d-12.14652481745233!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x933bebd620f34eb3%3A0xe54e2fe7f07df520!2sParque%20das%20%C3%81guas%20-%20Barreiras%20-BA!5e0!3m2!1spt-BR!2sbr!4v1716742010103!5m2!1spt-BR!2sbr",
  infinitePayLink: "",
  pixKey: "laiannylealmelo@gmail.com",
  pixName: "Laianny Leal Melo",
  heroImage: "", 
  heroTitle: "Laianny & João",
  heroSubtitle: "27 de Junho de 2026",
  countdownTitle: "Contagem Regressiva",
  countdownSubtitle: "Contando os dias",
  countdownPhrase: "“Cada batida do relógio é um passo a mais para o momento em que nossos caminhos se tornarão um só.”",
  countdownImage: "",
  coverLetterTitle: "Uma carta para você",
  coverLetterContent: "",
  useWhitelist: false,
  visualStyles: {},
  thankYouImage: "",
  thankYouText: "Algumas pessoas passam por nossa vida. Outras ajudam a construir nossa história. Obrigado por fazer parte da nossa — por cada palavra, cada presença e cada lembrança que construímos juntos até aqui.",
  dressCodeText: "Queremos que você esteja confortável para curtir um fim de tarde leve ao ar livre. Sugerimos o traje Esporte Fino / Semi Social.",
  dressCodeLooksImage: "",
  dressCodeColorsImage: "",
  restrictedColors: [
    { name: 'Branco', color: '#FFFFFF' },
    { name: 'Off White', color: '#F3F4F6' },
    { name: 'Bege', color: '#E5DBC7' },
    { name: 'Rosa Apagado', color: '#E8D0D4' }
  ],
  eventLocationTitle: "Local e Informações",
  eventIllustrationUrl: "",
  eventDescription: "Escolhemos uma comemoração estilo piquenique, ao ar livre. Venha celebrar conosco um fim de tarde inesquecível de comemoração no Espaço Nuvem de Mel.",
  playlistTitle: "Nossa Música",
  playlistSubtitle: "Escolha a trilha sonora para se emocionar lendo a carta que fizemos para você! Abaixo escolha a música que mais gostar e clique no player no Spotify(onde está como preto)",
  openLetterSectionTitle: "Carta pra você",
  openLetterSectionSubtitle: "Um pequeno gesto de gratidão por estar aqui.",
  giftListTitle: "Lista de Presentes",
  giftListSubtitle: "",
  giftListDescription: "Caso queira nos presentear (sendo totalmente opcional) criamos essa lista para evitar trocas e facilitar nossa mudança de cidade. Você pode contribuir avista ou parcelar em mais vezes. Cada gesto, grande ou pequeno, será guardado com carinho. Sua presença, no fim, continuará sendo o maior presente.",
  rsvpSectionTitle: "Sua Presença",
  rsvpSectionSubtitle: "Por favor, confirme até 31 de maio de 2026."
};

// General settings (singular doc)
export async function getGeneralSettings(): Promise<Settings> {
  const path = "settings/general";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, "settings", "general");
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        return snap.data() as Settings;
      } else {
        // Only admin is permitted to write settings/general
        if (firebaseAuth?.currentUser?.email?.toLowerCase() === 'laiannylealmelo@gmail.com') {
          await setDoc(docRef, DEFAULT_SETTINGS);
        }
        return DEFAULT_SETTINGS;
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, path);
    }
  }
  
  const local = localStorage.getItem("wedding_settings_v1");
  if (local) {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(local) };
    } catch (e) {
      return DEFAULT_SETTINGS;
    }
  }
  return DEFAULT_SETTINGS;
}

export async function saveGeneralSettings(settings: Settings): Promise<void> {
  const path = "settings/general";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, "settings", "general");
      await setDoc(docRef, settings, { merge: true });
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }
  localStorage.setItem("wedding_settings_v1", JSON.stringify(settings));
}

// Whitelisted Whitelist Names for attendance RSVP
export async function getWhitelistNames(): Promise<string[]> {
  const path = "whitelist";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getDocs(collection(firestoreDb, "whitelist"));
      const names: string[] = [];
      snap.forEach(doc => {
        const d = doc.data();
        if (d.name) names.push(d.name);
      });
      return names;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  }
  
  return JSON.parse(localStorage.getItem("wedding_guest_whitelist") || "[]");
}

export async function saveWhitelistNames(names: string[]): Promise<void> {
  const path = "settings/whitelist_names";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, "settings", "whitelist_names");
      await setDoc(docRef, { names }, { merge: true });
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }
  localStorage.setItem("wedding_guest_whitelist", JSON.stringify(names));
}

// Alternate helper to support both document list or single settings array
export async function getUnifiedWhitelist(): Promise<string[]> {
  const path = "settings/whitelist_names";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, "settings", "whitelist_names");
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        if (data.names && Array.isArray(data.names)) {
          return data.names;
        }
      }
    } catch (e) {
      console.error("Error loading whitelist list document:", e);
    }
  }
  const local = localStorage.getItem("wedding_guest_whitelist");
  return JSON.parse(local || "[]");
}

// Gifts list
export async function getGifts(): Promise<Gift[]> {
  const path = "gifts";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getDocs(collection(firestoreDb, "gifts"));
      const list: Gift[] = [];
      snap.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as Gift);
      });
      if (list.length > 0) return list;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  }

  const local = localStorage.getItem("wedding_gifts_v1");
  if (local) return JSON.parse(local);
  
  return [];
}

export async function saveGift(gift: Gift): Promise<void> {
  const path = `gifts/${gift.id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      await setDoc(doc(firestoreDb, "gifts", gift.id), {
        title: gift.title,
        value: Number(gift.value),
        coverUrl: gift.coverUrl,
        link: gift.link || "",
        qrCode: gift.qrCode || "",
        paymentMessage: gift.paymentMessage || "",
        totalShares: gift.totalShares || 0,
        availableShares: gift.availableShares || 0,
        quantity: gift.quantity || 0,
        pixLink: gift.pixLink || "",
        order: gift.order || 0
      });
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const gifts = await getGifts();
  const idx = gifts.findIndex(g => g.id === gift.id);
  if (idx > -1) gifts[idx] = gift;
  else gifts.push(gift);
  localStorage.setItem("wedding_gifts_v1", JSON.stringify(gifts));
}

export async function deleteGift(id: string): Promise<void> {
  const path = `gifts/${id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      await deleteDoc(doc(firestoreDb, "gifts", id));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }

  const gifts = await getGifts();
  const filtered = gifts.filter(g => g.id !== id);
  localStorage.setItem("wedding_gifts_v1", JSON.stringify(filtered));
}

// Songs list
export async function getSongs(): Promise<Song[]> {
  const path = "songs";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getDocs(collection(firestoreDb, "songs"));
      const list: Song[] = [];
      snap.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as Song);
      });
      if (list.length > 0) return list;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  }

  const local = localStorage.getItem("wedding_songs_v1");
  if (local) return JSON.parse(local);
  
  return [];
}

export async function saveSong(song: Song): Promise<void> {
  const path = `songs/${song.id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      await setDoc(doc(firestoreDb, "songs", song.id), {
        title: song.title,
        artist: song.artist,
        spotifyUri: song.spotifyUri,
        coverUrl: song.coverUrl || ""
      });
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const songs = await getSongs();
  const idx = songs.findIndex(s => s.id === song.id);
  if (idx > -1) songs[idx] = song;
  else songs.push(song);
  localStorage.setItem("wedding_songs_v1", JSON.stringify(songs));
}

export async function deleteSong(id: string): Promise<void> {
  const path = `songs/${id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      await deleteDoc(doc(firestoreDb, "songs", id));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }

  const songs = await getSongs();
  const filtered = songs.filter(s => s.id !== id);
  localStorage.setItem("wedding_songs_v1", JSON.stringify(filtered));
}

// RSVP confirmations
export async function getRSVPs(): Promise<RSVP[]> {
  const path = "rsvps";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getDocs(collection(firestoreDb, "rsvps"));
      const list: RSVP[] = [];
      snap.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as RSVP);
      });
      return list;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  }

  const local = localStorage.getItem("wedding_rsvps_v1");
  return local ? JSON.parse(local) : [];
}

export async function saveRSVP(rsvp: Omit<RSVP, 'id' | 'submittedAt'>): Promise<RSVP> {
  const path = "rsvps";
  const newRsvp: RSVP = {
    ...rsvp,
    id: "rsvp_" + Date.now(),
    submittedAt: new Date().toISOString()
  };

  if (isFirebaseEnabled && firestoreDb) {
    try {
      await setDoc(doc(firestoreDb, "rsvps", newRsvp.id), newRsvp);
      return newRsvp;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const rsvps = await getRSVPs();
  rsvps.push(newRsvp);
  localStorage.setItem("wedding_rsvps_v1", JSON.stringify(rsvps));
  return newRsvp;
}

export async function deleteRSVP(id: string): Promise<void> {
  const path = `rsvps/${id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      await deleteDoc(doc(firestoreDb, "rsvps", id));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }

  const rsvps = await getRSVPs();
  const filtered = rsvps.filter(r => r.id !== id);
  localStorage.setItem("wedding_rsvps_v1", JSON.stringify(filtered));
}

// Messages Guestbook
export async function getGuestbookMessages(): Promise<GuestbookMessage[]> {
  const path = "messages";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const q = query(collection(firestoreDb, "messages"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      const list: GuestbookMessage[] = [];
      snap.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as GuestbookMessage);
      });
      if (list.length > 0) return list;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  }

  const local = localStorage.getItem("wedding_messages_v1");
  const list: GuestbookMessage[] = local ? JSON.parse(local) : [];
  return list.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
}

export async function submitGuestbookMessage(name: string, content: string): Promise<GuestbookMessage> {
  const path = "messages";
  const newMsg: GuestbookMessage = {
    id: "msg_" + Date.now(),
    name,
    content,
    adminReply: "",
    approved: false, // Wait for admin
    createdAt: new Date().toISOString()
  };

  if (isFirebaseEnabled && firestoreDb) {
    try {
      await setDoc(doc(firestoreDb, "messages", newMsg.id), newMsg);
      return newMsg;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const msgs = await getGuestbookMessages();
  msgs.push(newMsg);
  localStorage.setItem("wedding_messages_v1", JSON.stringify(msgs));
  return newMsg;
}

export async function deleteGuestbookMessage(id: string): Promise<void> {
  const path = `messages/${id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      await deleteDoc(doc(firestoreDb, "messages", id));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }

  const msgs = await getGuestbookMessages();
  const filtered = msgs.filter(m => m.id !== id);
  localStorage.setItem("wedding_messages_v1", JSON.stringify(filtered));
}

export async function updateGuestbookMessageStatus(id: string, approved: boolean, adminReply?: string): Promise<void> {
  const path = `messages/${id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, "messages", id);
      const updateData: any = { approved };
      if (adminReply !== undefined) updateData.adminReply = adminReply;
      await updateDoc(docRef, updateData);
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, path);
    }
  }

  const msgs = await getGuestbookMessages();
  const idx = msgs.findIndex(m => m.id === id);
  if (idx > -1) {
    msgs[idx].approved = approved;
    if (adminReply !== undefined) msgs[idx].adminReply = adminReply;
  }
  localStorage.setItem("wedding_messages_v1", JSON.stringify(msgs));
}


