import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { 
  getGeneralSettings, 
  saveGeneralSettings, 
  getGifts, 
  saveGift, 
  saveGiftsOrder,
  saveGiftsMigrationBatch,
  getMigrationConfig,
  markGiftsMigrationInitialized,
  recoverLegacyGiftsFromLocalStorage,
  recoverLegacyAttendanceFromLocalStorage,
  cleanupDuplicateAlbumDocsInFirestore,
  deleteGift, 
  getSongs, 
  saveSong, 
  deleteSong, 
  getRSVPs, 
  subscribeToRSVPs,
  saveRSVP, 
  updateRSVP,
  deleteRSVP, 
  getEventRSVPs,
  subscribeToEventRSVPs,
  saveEventRSVP,
  updateEventRSVP,
  deleteEventRSVP,
  getSharedAlbumItems,
  subscribeToSharedAlbumItems,
  saveSharedAlbumItem,
  saveSharedAlbumItemsOrder,
  sortSharedAlbumItems,
  updateSharedAlbumItem as updateSharedAlbumItemInDb,
  deleteSharedAlbumItem,
  getGuestbookMessages, 
  submitGuestbookMessage, 
  deleteGuestbookMessage, 
  updateGuestbookMessageStatus,
  getUnifiedWhitelist,
  saveWhitelistNames,
  getWhitelistProfiles,
  saveWhitelistProfiles,
  subscribeToWhitelistProfiles,
  getEventWhitelistNames,
  saveEventWhitelistNames,
  subscribeToEventWhitelist,
  getEventWhitelistProfiles,
  saveEventWhitelistProfiles,
  subscribeToEventWhitelistProfiles,
  getSuppliers,
  saveSupplier,
  deleteSupplier,
  subscribeToSuppliers,
  getAlbumItems,
  saveAlbumItem,
  saveAlbumItemsBatch,
  saveAlbumItemsOrder,
  deleteAlbumItem,
  deleteAlbumItemsBatch,
  subscribeToGeneralSettings,
  subscribeToGifts,
  subscribeToSongs,
  subscribeToMessages,
  subscribeToWhitelist,
  subscribeToAlbumItems,
  formatFirestoreErrorForUser,
  isFirestoreQuotaCooldownActive,
  readCachedSettings,
  writeCachedSettings,
  readCachedGifts,
  writeCachedGifts,
  readCachedSongs,
  writeCachedSongs,
  readCachedAlbumItems,
  writeCachedAlbumItems,
  fetchCommittedStateFallback,
  normalizeLoadedSettings,
  Settings,
  Gift,
  Song,
  AlbumItem,
  RSVP,
  RsvpEventType,
  SharedAlbumCategory,
  SharedAlbumItem,
  WhitelistGuestCategory,
  WhitelistGuestProfile,
  WhitelistProfilesDoc,
  Supplier,
  GuestbookMessage,
  DEFAULT_SETTINGS,
  DEFAULT_HERO_GOLDEN_HOUR_URL,
  DEFAULT_PLAYLIST_VIDEO_URL,
  compareNumericOrder,
  resolveSafeAlbumMediaUrl,
  normalizeGitHubUploadsUrl,
  dedupeAlbumItems,
  dedupeGifts,
  isAdminEmail,
  isAdminUid,
  isAuthorizedAdminAccount,
  firebaseAuth,
  firebaseProjectId,
  isFirebaseEnabled,
  firestoreConnectionError,
  testConnection,
  isFirestoreCurrentlyOffline,
  isTransientOfflineFirestoreError,
  clearFirestoreConnectionError
} from '../lib/db';
import { listUploadedMediaFromServer } from '../lib/mediaUpload';
import {
  EXTENDED_GIFTS,
  findRecoveredGiftImage,
  isKnownStaleGiftImageUrl,
  normalizeGiftKey,
} from '../data/gifts';
import {
  RESCUED_HISTORICAL_GIFTS,
  RESCUED_HISTORICAL_ORDER_IDS,
} from '../data/rescuedGiftsCatalog';
import {
  PRESET_WHITELIST_GUESTS,
  deriveAdultWomenWhitelist,
  extractGuestNamesFromRsvp,
  isAdultWomanGuest,
  isExactWhitelistMatch,
  isTestJaciariaName,
  normalizeNameString,
  validatePeopleAgainstWhitelist,
  RsvpWhitelistPerson,
} from '../utils/whitelist';
import { 
  onAuthStateChanged, 
  signOut, 
  GoogleAuthProvider, 
  FacebookAuthProvider, 
  OAuthProvider, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  sendEmailVerification
} from 'firebase/auth';

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'error';
export type GitHubSyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'unconfigured';
export type VisualPreviewViewport = 'auto' | 'desktop' | 'tablet' | 'mobile';

export interface GitHubServerStatus {
  configured: boolean;
  owner?: string;
  repo?: string;
  branch?: string;
  missing?: string[];
}

export interface GitHubSyncResult {
  ok: boolean;
  githubSynced?: boolean;
  commitSha?: string;
  error?: string;
}

interface AppContextType {
  settings: Settings;
  gifts: Gift[];
  giftsInitialized: boolean;
  giftsLoading: boolean;
  giftsError: string | null;
  reloadGifts: () => Promise<void>;
  songs: Song[];
  albumItems: AlbumItem[];
  albumLoading: boolean;
  albumError: string | null;
  reloadAlbum: () => Promise<void>;
  rsvps: RSVP[];
  rsvpsChaPanela: RSVP[];
  rsvpsChaLingerie: RSVP[];
  rsvpsLoading: boolean;
  rsvpsError: string | null;
  reloadRsvps: (eventType?: RsvpEventType) => Promise<void>;
  sharedAlbumItems: SharedAlbumItem[];
  sharedAlbumLoading: boolean;
  sharedAlbumError: string | null;
  reloadSharedAlbum: () => Promise<void>;
  addSharedAlbumItem: (item: Omit<SharedAlbumItem, 'id' | 'createdAt'> & { id?: string; createdAt?: string }) => Promise<SharedAlbumItem>;
  updateSharedAlbumItem: (item: SharedAlbumItem) => Promise<SharedAlbumItem>;
  reorderSharedAlbumItems: (orderedItems: SharedAlbumItem[]) => Promise<void>;
  removeSharedAlbumItem: (id: string) => Promise<void>;
  suppliers: Supplier[];
  messages: GuestbookMessage[];
  whitelist: string[];
  whitelistProfiles: WhitelistGuestProfile[];
  whitelistChaPanela: string[];
  whitelistChaPanelaProfiles: WhitelistGuestProfile[];
  whitelistChaLingerie: string[];
  whitelistChaLingerieProfiles: WhitelistGuestProfile[];
  currentUser: any;
  isAdminUser: boolean;
  isUnverifiedAdminEmail: boolean;
  loading: boolean;
  hasHydratedSettings: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSavedAt: number | null;
  clearSyncError: () => void;
  githubStatus: GitHubServerStatus;
  githubSyncStatus: GitHubSyncStatus;
  githubSyncMessage: string | null;
  lastGitHubCommit: string | null;
  syncSiteToGitHub: (
    reason?: string,
    overrides?: {
      settings?: Settings;
      gifts?: Gift[];
      songs?: Song[];
      albumItems?: AlbumItem[];
      whitelist?: string[];
    }
  ) => Promise<GitHubSyncResult>;
  isVisualEditing: boolean;
  setIsVisualEditing: (val: boolean) => void;
  visualPreviewViewport: VisualPreviewViewport;
  setVisualPreviewViewport: (val: VisualPreviewViewport) => void;
  isVisualPreviewFrame: boolean;
  isAdminPanelOpen: boolean;
  setIsAdminPanelOpen: (val: boolean) => void;
  activeAdminTab: 'geral' | 'album' | 'album_compartilhado' | 'presentes' | 'musicas' | 'rsvps' | 'convidados' | 'cha_panela' | 'cha_lingerie' | 'mensagens' | 'alteracao_manual';
  setActiveAdminTab: (tab: any) => void;
  editingGiftTrigger: string | null;
  startGiftEditing: (giftId: string) => void;
  reloadAllData: () => Promise<void>;
  updateSettings: (
    newSettingsOrPatch: Partial<Settings>,
    options?: { replace?: boolean; skipAutoGitHubSync?: boolean }
  ) => Promise<void>;
  addOrUpdateGift: (gift: Gift) => Promise<void>;
  reorderGifts: (orderedGifts: Gift[]) => Promise<void>;
  removeGift: (id: string) => Promise<void>;
  rescuePreviousGiftsNow: () => Promise<{
    rescuedCount: number;
    repairedPhotos: number;
    totalCount: number;
  }>;
  addOrUpdateSong: (song: Song) => Promise<void>;
  removeSong: (id: string) => Promise<void>;
  addOrUpdateAlbumItem: (item: AlbumItem) => Promise<void>;
  addAlbumItemsBatch: (items: AlbumItem[]) => Promise<void>;
  reorderAlbumItems: (orderedItems: AlbumItem[]) => Promise<void>;
  removeAlbumItem: (id: string) => Promise<void>;
  removeAlbumItemsBatch: (ids: string[]) => Promise<void>;
  submitRSVP: (
    rsvp: Omit<RSVP, 'id' | 'submittedAt'> & {
      id?: string;
      additionalAdultNames?: string[];
      childNames?: string[];
    },
    bypassWhitelist?: boolean,
    eventType?: RsvpEventType
  ) => Promise<{ success: boolean; error?: string }>;
  updateRSVPItem: (rsvp: RSVP, eventType?: RsvpEventType) => Promise<void>;
  removeRSVP: (id: string, eventType?: RsvpEventType) => Promise<void>;
  addOrUpdateSupplier: (supplier: Supplier) => Promise<void>;
  removeSupplier: (id: string) => Promise<void>;
  submitMessage: (payload: { name: string; content: string } | string, contentArg?: string) => Promise<{ success: boolean; error?: string }>;
  removeMessage: (id: string) => Promise<void>;
  toggleMessageApproval: (id: string, approved: boolean, adminReply?: string) => Promise<void>;
  updateWhitelist: (names: string[]) => Promise<void>;
  addWhitelistEntry: (name: string, category?: WhitelistGuestCategory, phone?: string) => Promise<void>;
  removeWhitelistEntry: (name: string) => Promise<void>;
  renameWhitelistEntry: (oldName: string, newName: string) => Promise<void>;
  updateWhitelistGuestProfile: (name: string, patch: Partial<WhitelistGuestProfile>) => Promise<void>;
  updateEventWhitelist: (eventType: RsvpEventType, names: string[]) => Promise<void>;
  addEventWhitelistEntry: (eventType: RsvpEventType, name: string, category?: WhitelistGuestCategory, phone?: string) => Promise<void>;
  removeEventWhitelistEntry: (eventType: RsvpEventType, name: string) => Promise<void>;
  renameEventWhitelistEntry: (eventType: RsvpEventType, oldName: string, newName: string) => Promise<void>;
  updateEventWhitelistGuestProfile: (eventType: RsvpEventType, name: string, patch: Partial<WhitelistGuestProfile>) => Promise<void>;
  copyWeddingWhitelistToChaPanela: () => Promise<number>;
  syncPresetGuestsNow: (resetStatuses?: boolean) => Promise<void>;
  rescueAttendanceAndWhitelist: () => Promise<{ recoveredRsvps: number; recoveredWhitelistNames: number; sources: string[] }>;
  loginWithGoogle: () => Promise<any>;
  loginWithFacebook: () => Promise<any>;
  loginWithApple: () => Promise<any>;
  logout: () => Promise<void>;
  loginManual: (email: string, pass: string) => Promise<any>;
  registerManual: (email: string, pass: string) => Promise<any>;
  sendAdminVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  reauthenticateAdmin: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const SETTINGS_MEDIA_FIELDS: Array<keyof Settings> = [
  'heroImage',
  'invitationImageUrl',
  'invitationPhotoUrl',
  'eventIllustrationUrl',
  'scheduleCouplePhotoUrl',
  'countdownImage',
  'dressCodeLooksImage',
  'dressCodeColorsImage',
  'thankYouImage',
  'coverLetterMediaUrl',
  'playlistVideoUrl',
  'playlistCover1',
  'playlistCover2',
  'playlistCover3',
  'playlistCover4',
  'playlistCover5',
  'chaPanelaArtworkUrl',
  'chaPanelaCouplePhotoUrl',
  'chaLingerieBridePhotoUrl',
  'sharedAlbumCoverPhotoUrl',
  'sharedAlbumCoverVideoUrl',
];

/**
 * Arquitetura de Sincronização Oficial (Preview <-> Site Publicado):
 * 1. Persistência em Tempo Real: Toda edição no Painel Admin grava direto no Firestore compartilhado
 *    (projeto casamento-lj-e92c0 / banco nomeado ai-studio-casamento-057bb63d-6428-4d75-bfb4-43e78daa8624).
 *    Tanto o preview (ais-dev-...) quanto o site oficial (ais-pre-...) assinam os mesmos documentos.
 * 2. Redundância e Versionamento no GitHub: Após cada salvamento, syncSiteToGitHub envia o snapshot completo
 *    para POST /api/github/sync-state (atualizando public/site-data/wedding-state.json e dist/site-data).
 */
export function AppProvider({ children }: { children: ReactNode }) {
  const initialCachedSettings = readCachedSettings();
  const initialSettings = initialCachedSettings
    ? { ...DEFAULT_SETTINGS, ...initialCachedSettings }
    : DEFAULT_SETTINGS;

  const [settings, setSettings] = useState<Settings>(initialSettings);
  const settingsRef = useRef<Settings>(initialSettings);
  const pendingLegacyPatchRef = useRef<Partial<Settings> | null>(null);

  const [gifts, setGifts] = useState<Gift[]>(() => (!isFirebaseEnabled ? readCachedGifts() : []));
  const [giftsInitialized, setGiftsInitialized] = useState<boolean>(() => !isFirebaseEnabled);
  const giftsInitializedRef = useRef<boolean>(!isFirebaseEnabled);
  const giftMigrationInFlightRef = useRef<boolean>(false);
  const albumDupCleanedRef = useRef<boolean>(false);
  const [giftsLoading, setGiftsLoading] = useState<boolean>(isFirebaseEnabled);
  const [giftsError, setGiftsError] = useState<string | null>(null);
  const giftsRef = useRef<Gift[]>(gifts);
  const checkedMediaRef = useRef<Set<string>>(new Set());
  const brokenMediaRef = useRef<Set<string>>(new Set());
  const mediaFallbackUrlRef = useRef<Map<string, string>>(new Map());
  const healedFirestoreGiftIdsRef = useRef<Set<string>>(new Set());
  const healedSettingsPatchSentRef = useRef<boolean>(false);
  const healedAlbumIdsRef = useRef<Set<string>>(new Set());

  const [songs, setSongs] = useState<Song[]>(() => (!isFirebaseEnabled ? readCachedSongs() : []));
  const songsRef = useRef<Song[]>(songs);

  const [albumItems, setAlbumItems] = useState<AlbumItem[]>(() => (!isFirebaseEnabled ? readCachedAlbumItems() : []));
  const [albumLoading, setAlbumLoading] = useState<boolean>(isFirebaseEnabled);
  const [albumError, setAlbumError] = useState<string | null>(null);
  const albumItemsRef = useRef<AlbumItem[]>(albumItems);

  const [rsvps, setRsvps] = useState<RSVP[]>([]);
  const rsvpsRef = useRef<RSVP[]>(rsvps);
  const [rsvpsChaPanela, setRsvpsChaPanela] = useState<RSVP[]>([]);
  const rsvpsChaPanelaRef = useRef<RSVP[]>(rsvpsChaPanela);
  const [rsvpsChaLingerie, setRsvpsChaLingerie] = useState<RSVP[]>([]);
  const rsvpsChaLingerieRef = useRef<RSVP[]>(rsvpsChaLingerie);
  const [rsvpsLoading, setRsvpsLoading] = useState<boolean>(false);
  const [rsvpsError, setRsvpsError] = useState<string | null>(null);
  const [sharedAlbumItems, setSharedAlbumItems] = useState<SharedAlbumItem[]>([]);
  const sharedAlbumRef = useRef<SharedAlbumItem[]>(sharedAlbumItems);
  const [sharedAlbumLoading, setSharedAlbumLoading] = useState<boolean>(isFirebaseEnabled);
  const [sharedAlbumError, setSharedAlbumError] = useState<string | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const suppliersRef = useRef<Supplier[]>(suppliers);
  const [messages, setMessages] = useState<GuestbookMessage[]>([]);
  const messagesRef = useRef<GuestbookMessage[]>(messages);
  const setMessagesSynced = (updater: GuestbookMessage[] | ((prev: GuestbookMessage[]) => GuestbookMessage[])) => {
    setMessages((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      messagesRef.current = next;
      return next;
    });
  };
  const [whitelist, setWhitelist] = useState<string[]>([]);
  const whitelistRef = useRef<string[]>(whitelist);
  const [whitelistProfilesDoc, setWhitelistProfilesDoc] = useState<WhitelistProfilesDoc>({
    profiles: [],
    seededPresetGuestsV1: false,
  });
  const whitelistProfilesDocRef = useRef<WhitelistProfilesDoc>(whitelistProfilesDoc);
  const [whitelistChaPanela, setWhitelistChaPanela] = useState<string[]>([]);
  const whitelistChaPanelaRef = useRef<string[]>(whitelistChaPanela);
  const [whitelistChaPanelaProfilesDoc, setWhitelistChaPanelaProfilesDoc] = useState<WhitelistProfilesDoc>({
    profiles: [],
  });
  const whitelistChaPanelaProfilesDocRef = useRef<WhitelistProfilesDoc>(whitelistChaPanelaProfilesDoc);
  const [whitelistChaLingerie, setWhitelistChaLingerie] = useState<string[]>([]);
  const whitelistChaLingerieRef = useRef<string[]>(whitelistChaLingerie);
  const [whitelistChaLingerieProfilesDoc, setWhitelistChaLingerieProfilesDoc] = useState<WhitelistProfilesDoc>({
    profiles: [],
  });
  const whitelistChaLingerieProfilesDocRef = useRef<WhitelistProfilesDoc>(whitelistChaLingerieProfilesDoc);
  const seedingPresetRef = useRef<boolean>(false);

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isAdminUser, setIsAdminUser] = useState<boolean>(false);
  const [isUnverifiedAdminEmail, setIsUnverifiedAdminEmail] = useState<boolean>(false);
  const [hasHydratedSettings, setHasHydratedSettings] = useState<boolean>(
    () => !isFirebaseEnabled || Boolean(initialCachedSettings)
  );
  const [loading, setLoading] = useState<boolean>(
    () => isFirebaseEnabled && !initialCachedSettings
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => (firestoreConnectionError ? 'error' : 'idle'));
  const [syncError, setSyncError] = useState<string | null>(() => firestoreConnectionError);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const activeSyncOpsRef = useRef<number>(0);
  const recentlyDeletedGiftIdsRef = useRef<Map<string, number>>(new Map());
  const recentlyDeletedAlbumIdsRef = useRef<Map<string, number>>(new Map());
  const recentlyReorderedGiftUntilRef = useRef<number>(0);
  const recentlyReorderedAlbumUntilRef = useRef<number>(0);
  const recentlyReorderedSharedAlbumUntilRef = useRef<number>(0);
  const persistedGiftIdsRef = useRef<Set<string>>(new Set());
  const persistedAlbumIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedGiftsFromServerRef = useRef<boolean>(!isFirebaseEnabled);
  const hasLoadedAlbumFromServerRef = useRef<boolean>(!isFirebaseEnabled);
  const giftMutationVersionRef = useRef<number>(0);
  const albumMutationVersionRef = useRef<number>(0);
  const giftOrderQueueRef = useRef<Promise<void>>(Promise.resolve());
  const albumOrderQueueRef = useRef<Promise<void>>(Promise.resolve());
  const sharedAlbumOrderQueueRef = useRef<Promise<void>>(Promise.resolve());

  const [githubStatus, setGithubStatus] = useState<GitHubServerStatus>({ configured: false });
  const [githubSyncStatus, setGithubSyncStatus] = useState<GitHubSyncStatus>('idle');
  const [githubSyncMessage, setGithubSyncMessage] = useState<string | null>(null);
  const [lastGitHubCommit, setLastGitHubCommit] = useState<string | null>(null);
  const githubSyncTimerRef = useRef<number | null>(null);
  const inFlightGitHubSyncRef = useRef<Promise<GitHubSyncResult> | null>(null);
  const queuedGitHubSyncRef = useRef<{
    reason: string;
    overrides?: {
      settings?: Settings;
      gifts?: Gift[];
      songs?: Song[];
      albumItems?: AlbumItem[];
      whitelist?: string[];
    };
  } | null>(null);

  const [isVisualPreviewFrame] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('visual_preview_frame') === '1';
  });
  const [isVisualEditing, setIsVisualEditing] = useState<boolean>(false);
  const [visualPreviewViewport, setVisualPreviewViewport] = useState<VisualPreviewViewport>('auto');
  const [isAdminPanelOpen, setIsAdminPanelOpenState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('wedding_admin_panel_open_v1') === '1';
    } catch {
      return false;
    }
  });
  const [activeAdminTab, setActiveAdminTabState] = useState<'geral' | 'album' | 'album_compartilhado' | 'presentes' | 'musicas' | 'rsvps' | 'convidados' | 'cha_panela' | 'cha_lingerie' | 'mensagens' | 'alteracao_manual'>(() => {
    if (typeof window === 'undefined') return 'geral';
    try {
      const saved = window.sessionStorage.getItem('wedding_admin_active_tab_v1');
      if (
        saved === 'geral' ||
        saved === 'album' ||
        saved === 'album_compartilhado' ||
        saved === 'presentes' ||
        saved === 'musicas' ||
        saved === 'rsvps' ||
        saved === 'convidados' ||
        saved === 'cha_panela' ||
        saved === 'cha_lingerie' ||
        saved === 'mensagens' ||
        saved === 'alteracao_manual'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'geral';
  });
  const setIsAdminPanelOpen = (open: boolean) => {
    setIsAdminPanelOpenState(open);
    try {
      if (open) {
        window.sessionStorage.setItem('wedding_admin_panel_open_v1', '1');
      } else {
        window.sessionStorage.removeItem('wedding_admin_panel_open_v1');
      }
    } catch {
      // ignore
    }
  };
  const setActiveAdminTab = (tab: 'geral' | 'album' | 'album_compartilhado' | 'presentes' | 'musicas' | 'rsvps' | 'convidados' | 'cha_panela' | 'cha_lingerie' | 'mensagens' | 'alteracao_manual') => {
    setActiveAdminTabState(tab);
    try {
      window.sessionStorage.setItem('wedding_admin_active_tab_v1', tab);
    } catch {
      // ignore
    }
  };
  const [editingGiftTrigger, setEditingGiftTrigger] = useState<string | null>(null);

  const updateSettingsState = (
    next: Settings,
    persistCache = true,
    options?: { fromSubscription?: boolean }
  ) => {
    let resolved = next;
    if (
      options?.fromSubscription &&
      Date.now() < recentlyReorderedGiftUntilRef.current &&
      Array.isArray(settingsRef.current.giftOrderIds) &&
      settingsRef.current.giftOrderIds.length > 0
    ) {
      resolved = {
        ...next,
        giftOrderIds: settingsRef.current.giftOrderIds,
      };
    }
    settingsRef.current = resolved;
    setSettings(resolved);
    if (persistCache) {
      writeCachedSettings(resolved);
    }
  };

  const filterRecentlyDeleted = <T extends { id: string }>(
    list: T[],
    deletedMap: Map<string, number>
  ): T[] => {
    const now = Date.now();
    for (const [key, exp] of deletedMap.entries()) {
      if (exp <= now) deletedMap.delete(key);
    }
    if (deletedMap.size === 0) return list;
    return list.filter((item) => !deletedMap.has(item.id));
  };

  const setGiftsInitializedSynced = (val: boolean) => {
    giftsInitializedRef.current = val;
    setGiftsInitialized(val);
  };

  const setGiftsSynced = (
    next: Gift[],
    options?: { fromSubscription?: boolean; fromServerLoad?: boolean }
  ) => {
    const normalizedInput = next.map((g) => {
      const normCover = normalizeGitHubUploadsUrl(g.coverUrl);
      const normQr = g.qrCode ? normalizeGitHubUploadsUrl(g.qrCode) : g.qrCode;
      if (normCover !== (g.coverUrl || '').trim() || normQr !== g.qrCode) {
        return { ...g, coverUrl: normCover, ...(normQr !== undefined ? { qrCode: normQr } : {}) };
      }
      return g;
    });
    const dedupedInput = dedupeGifts(normalizedInput);
    if (options?.fromSubscription || options?.fromServerLoad) {
      hasLoadedGiftsFromServerRef.current = true;
      persistedGiftIdsRef.current = new Set(dedupedInput.map((g) => g.id));
    }
    let filtered = filterRecentlyDeleted(dedupedInput, recentlyDeletedGiftIdsRef.current);
    if (
      options?.fromSubscription &&
      Date.now() < recentlyReorderedGiftUntilRef.current &&
      giftsRef.current.length > 0
    ) {
      const orderRank = new Map<string, number>();
      giftsRef.current.forEach((g, idx) => {
        const ord = Number(g.order);
        orderRank.set(g.id, Number.isFinite(ord) ? ord : idx);
      });
      filtered = [...filtered]
        .map((g) => (orderRank.has(g.id) ? { ...g, order: orderRank.get(g.id)! } : g))
        .sort(compareNumericOrder);
    } else {
      filtered = [...filtered].sort(compareNumericOrder);
    }
    filtered = dedupeGifts(filtered);
    giftsRef.current = filtered;
    setGifts(filtered);
    writeCachedGifts(filtered);
  };

  const setSongsSynced = (next: Song[]) => {
    songsRef.current = next;
    setSongs(next);
  };

  const setAlbumItemsSynced = (
    next: AlbumItem[],
    options?: { fromSubscription?: boolean; fromServerLoad?: boolean }
  ) => {
    const normalizedUrls = next.map((item) => {
      const safeUrl = resolveSafeAlbumMediaUrl(item.url, item.id, item.mediaType);
      const safePoster = item.posterUrl
        ? resolveSafeAlbumMediaUrl(
            item.posterUrl,
            item.id === 'album-init-1' ? 'album-init-2' : undefined,
            'image'
          )
        : item.posterUrl;
      if (safeUrl !== item.url || safePoster !== item.posterUrl) {
        return {
          ...item,
          url: safeUrl,
          ...(safePoster !== undefined ? { posterUrl: safePoster } : {}),
        };
      }
      return item;
    });

    const dedupedInput = dedupeAlbumItems(normalizedUrls);
    if (options?.fromSubscription || options?.fromServerLoad) {
      hasLoadedAlbumFromServerRef.current = true;
      persistedAlbumIdsRef.current = new Set(dedupedInput.map((i) => i.id));
    }
    let filtered = filterRecentlyDeleted(dedupedInput, recentlyDeletedAlbumIdsRef.current);
    if (
      options?.fromSubscription &&
      Date.now() < recentlyReorderedAlbumUntilRef.current &&
      albumItemsRef.current.length > 0
    ) {
      const orderRank = new Map<string, number>(
        albumItemsRef.current.map((item, idx) => [item.id, idx])
      );
      filtered = [...filtered]
        .map((item) =>
          orderRank.has(item.id) ? { ...item, order: orderRank.get(item.id)! } : item
        )
        .sort(compareNumericOrder);
    } else {
      filtered = [...filtered].sort(compareNumericOrder);
    }
    filtered = dedupeAlbumItems(filtered);
    albumItemsRef.current = filtered;
    setAlbumItems(filtered);
    writeCachedAlbumItems(filtered);
  };

  const setWhitelistSynced = (next: string[]) => {
    whitelistRef.current = next;
    setWhitelist(next);
  };

  const setRsvpsSynced = (next: RSVP[]) => {
    rsvpsRef.current = next;
    setRsvps(next);
  };

  const setRsvpsChaPanelaSynced = (next: RSVP[]) => {
    rsvpsChaPanelaRef.current = next;
    setRsvpsChaPanela(next);
  };

  const setRsvpsChaLingerieSynced = (next: RSVP[]) => {
    rsvpsChaLingerieRef.current = next;
    setRsvpsChaLingerie(next);
  };

  const setSharedAlbumSynced = (
    next: SharedAlbumItem[],
    options?: { fromSubscription?: boolean }
  ) => {
    let sorted = sortSharedAlbumItems(next);
    if (
      options?.fromSubscription &&
      Date.now() < recentlyReorderedSharedAlbumUntilRef.current &&
      sharedAlbumRef.current.length > 0
    ) {
      const orderRank = new Map<string, number>(
        sharedAlbumRef.current.map((item, idx) => [item.id, idx])
      );
      sorted = sortSharedAlbumItems(
        sorted.map((item) =>
          orderRank.has(item.id) ? { ...item, order: orderRank.get(item.id)! } : item
        )
      );
    }
    sharedAlbumRef.current = sorted;
    setSharedAlbumItems(sorted);
  };

  const setSuppliersSynced = (next: Supplier[]) => {
    suppliersRef.current = next;
    setSuppliers(next);
  };

  const setWhitelistProfilesDocSynced = (next: WhitelistProfilesDoc) => {
    whitelistProfilesDocRef.current = next;
    setWhitelistProfilesDoc(next);
  };

  const setWhitelistChaPanelaSynced = (next: string[]) => {
    whitelistChaPanelaRef.current = next;
    setWhitelistChaPanela(next);
  };

  const setWhitelistChaPanelaProfilesDocSynced = (next: WhitelistProfilesDoc) => {
    whitelistChaPanelaProfilesDocRef.current = next;
    setWhitelistChaPanelaProfilesDoc(next);
  };

  const setWhitelistChaLingerieSynced = (next: string[]) => {
    whitelistChaLingerieRef.current = next;
    setWhitelistChaLingerie(next);
  };

  const setWhitelistChaLingerieProfilesDocSynced = (next: WhitelistProfilesDoc) => {
    whitelistChaLingerieProfilesDocRef.current = next;
    setWhitelistChaLingerieProfilesDoc(next);
  };

  const beginSyncOp = () => {
    activeSyncOpsRef.current += 1;
    setSyncStatus('saving');
    setSyncError(null);
  };

  const endSyncOp = (succeeded: boolean, errMessage?: string) => {
    activeSyncOpsRef.current = Math.max(0, activeSyncOpsRef.current - 1);
    if (!succeeded) {
      setSyncStatus('error');
      if (errMessage) setSyncError(errMessage);
      return;
    }
    if (activeSyncOpsRef.current === 0) {
      setSyncStatus('saved');
      setLastSavedAt(Date.now());
    }
  };

  const clearSyncError = () => {
    activeSyncOpsRef.current = 0;
    setSyncError(null);
    if (syncStatus === 'error' || syncStatus === 'saving') setSyncStatus('idle');
  };

  // Load GitHub integration capability on mount
  useEffect(() => {
    fetch('/api/github/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') {
          setGithubStatus(data);
          if (!data.configured) {
            setGithubSyncStatus('unconfigured');
          }
        }
      })
      .catch(() => {
        // Ignore if status endpoint is unreachable
      });
  }, []);

  const executeSingleGitHubSync = async (
    reason = 'admin_update',
    overrides?: {
      settings?: Settings;
      gifts?: Gift[];
      songs?: Song[];
      albumItems?: AlbumItem[];
      whitelist?: string[];
    }
  ): Promise<GitHubSyncResult> => {
    if (isFirebaseEnabled && !firebaseAuth?.currentUser) {
      return { ok: false, error: 'Sessão de administrador necessária para sincronizar com o GitHub.' };
    }

    let idToken = '';
    if (isFirebaseEnabled && firebaseAuth?.currentUser) {
      try {
        idToken = await firebaseAuth.currentUser.getIdToken(false);
      } catch {
        return { ok: false, error: 'Sessão de login expirada. Clique em "Entrar novamente" para sincronizar com o GitHub.' };
      }
    }

    setGithubSyncStatus('syncing');
    setGithubSyncMessage('Sincronizando snapshot no GitHub...');

    const sendSyncRequest = async (bearerToken: string) => {
      return fetch('/api/github/sync-state', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        },
        body: JSON.stringify({
          reason,
          settings: overrides?.settings || settingsRef.current,
          gifts: overrides?.gifts || giftsRef.current,
          songs: overrides?.songs || songsRef.current,
          albumItems: overrides?.albumItems || albumItemsRef.current,
          whitelist: overrides?.whitelist || whitelistRef.current,
        }),
      });
    };

    try {
      let resp = await sendSyncRequest(idToken);
      if (resp.status === 401 && isFirebaseEnabled && firebaseAuth?.currentUser) {
        try {
          await firebaseAuth.currentUser.reload().catch(() => {});
          idToken = await firebaseAuth.currentUser.getIdToken(true);
          resp = await sendSyncRequest(idToken);
        } catch {
          // fall through to response handling
        }
      }

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const errMsg = data?.error || `Erro ao gravar atualização no GitHub (${resp.status}).`;
        setGithubSyncStatus('error');
        setGithubSyncMessage(errMsg);
        return { ok: false, error: errMsg };
      }

      if (data?.githubSynced) {
        setGithubSyncStatus('synced');
        setLastGitHubCommit(data.commitSha || null);
        setGithubSyncMessage('Salvo no Firebase e commitado no GitHub!');
        return { ok: true, githubSynced: true, commitSha: data.commitSha };
      }

      setGithubSyncStatus('unconfigured');
      setGithubSyncMessage(
        data?.reason || 'Salvo no Firebase e snapshot local. Defina GITHUB_TOKEN, GITHUB_OWNER e GITHUB_REPO para commit automático.'
      );
      return { ok: true, githubSynced: false };
    } catch (err: any) {
      const errMsg = err?.message || 'Falha de conexão ao sincronizar alterações com o GitHub.';
      setGithubSyncStatus('error');
      setGithubSyncMessage(errMsg);
      return { ok: false, error: errMsg };
    }
  };

  // Single-flight queue: repeated saves/publishes execute sequentially with latest state instead of racing SHAs
  const syncSiteToGitHub = async (
    reason = 'admin_update',
    overrides?: {
      settings?: Settings;
      gifts?: Gift[];
      songs?: Song[];
      albumItems?: AlbumItem[];
      whitelist?: string[];
    }
  ): Promise<GitHubSyncResult> => {
    if (githubSyncTimerRef.current) {
      window.clearTimeout(githubSyncTimerRef.current);
      githubSyncTimerRef.current = null;
    }

    if (inFlightGitHubSyncRef.current) {
      queuedGitHubSyncRef.current = { reason, overrides };
      await inFlightGitHubSyncRef.current.catch(() => undefined);
      if (queuedGitHubSyncRef.current) {
        const pending = queuedGitHubSyncRef.current;
        queuedGitHubSyncRef.current = null;
        return syncSiteToGitHub(pending.reason, pending.overrides);
      }
    }

    const promise = executeSingleGitHubSync(reason, overrides);
    inFlightGitHubSyncRef.current = promise;
    try {
      return await promise;
    } finally {
      if (inFlightGitHubSyncRef.current === promise) {
        inFlightGitHubSyncRef.current = null;
      }
      if (queuedGitHubSyncRef.current) {
        const pending = queuedGitHubSyncRef.current;
        queuedGitHubSyncRef.current = null;
        void syncSiteToGitHub(pending.reason, pending.overrides);
      }
    }
  };

  const scheduleGitHubAutoSync = (
    reason: string,
    overrides?: {
      settings?: Settings;
      gifts?: Gift[];
      songs?: Song[];
      albumItems?: AlbumItem[];
      whitelist?: string[];
    }
  ) => {
    if (isFirebaseEnabled && !firebaseAuth?.currentUser) return;
    if (githubSyncTimerRef.current) {
      window.clearTimeout(githubSyncTimerRef.current);
    }
    githubSyncTimerRef.current = window.setTimeout(() => {
      githubSyncTimerRef.current = null;
      void syncSiteToGitHub(reason, overrides);
    }, 900);
  };

  useEffect(() => {
    return () => {
      if (githubSyncTimerRef.current) {
        window.clearTimeout(githubSyncTimerRef.current);
      }
    };
  }, []);

  // Check authorized Admin UID OR predefined email with verified status
  const evaluateAdminStatus = (user: any) => {
    if (!user) {
      setIsAdminUser(false);
      setIsUnverifiedAdminEmail(false);
      return;
    }
    const uidMatches = isAdminUid(user.uid);
    const emailMatches = isAdminEmail(user.email);
    const verified = !isFirebaseEnabled || uidMatches || user.emailVerified !== false;
    setIsAdminUser((uidMatches || emailMatches) && verified);
    setIsUnverifiedAdminEmail(!uidMatches && emailMatches && !verified);
  };

  // Setup auth state & handle any pending redirect result
  useEffect(() => {
    if (isFirebaseEnabled && firebaseAuth) {
      try {
        localStorage.removeItem('mock_user_v1');
      } catch {
        // ignore storage errors
      }
      getRedirectResult(firebaseAuth)
        .then((result) => {
          if (result?.user) {
            setCurrentUser(result.user);
            evaluateAdminStatus(result.user);
          }
        })
        .catch((err) => {
          console.error('Erro ao processar retorno de login:', err);
        });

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
    const committedPromise = fetchCommittedStateFallback();

    try {
      const settingsTask = getGeneralSettings()
        .then(({ settings: fetchedSettings, needsSeedOrUpgrade, legacyPatch }) => {
          updateSettingsState({ ...DEFAULT_SETTINGS, ...fetchedSettings });
          if (needsSeedOrUpgrade && Object.keys(legacyPatch).length > 0) {
            pendingLegacyPatchRef.current = legacyPatch;
          } else {
            pendingLegacyPatchRef.current = null;
          }
          if (!isFirestoreCurrentlyOffline()) {
            clearFirestoreConnectionError();
            setSyncError(null);
            setSyncStatus((prev) => (prev === 'error' ? 'saved' : prev));
          }
        })
        .catch(async (e) => {
          if (isTransientOfflineFirestoreError(e)) {
            console.warn("Firestore offline ao carregar configurações gerais; usando cache local:", e);
          } else {
            console.error("Failed to load general settings:", e);
          }
          const cachedFallback = readCachedSettings();
          if (cachedFallback) {
            updateSettingsState(cachedFallback, false);
            return;
          }
          const committed = await committedPromise;
          if (committed?.settings) {
            updateSettingsState({ ...DEFAULT_SETTINGS, ...normalizeLoadedSettings(committed.settings) }, false);
          }
        });

      const giftVerAtStart = giftMutationVersionRef.current;
      const albumVerAtStart = albumMutationVersionRef.current;

      if (isFirebaseEnabled) {
        if (firestoreConnectionError && !isFirestoreCurrentlyOffline()) {
          setSyncError(firestoreConnectionError);
          setSyncStatus('error');
        }
        setGiftsLoading(true);
        setGiftsError(null);
        setAlbumLoading(true);
        setAlbumError(null);
      }

      const enrichRecoveredGiftPhotos = async (inputGifts: Gift[]): Promise<Gift[]> => {
        const deduped = dedupeGifts(inputGifts);
        const hasMissingCovers = deduped.some((g) =>
          isKnownStaleGiftImageUrl(normalizeGitHubUploadsUrl(g.coverUrl))
        );
        let uploadedImages: Array<{ name: string; url: string }> = [];
        if (hasMissingCovers) {
          const serverMedia = await listUploadedMediaFromServer().catch(() => ({
            images: [],
            videos: [],
          }));
          uploadedImages = serverMedia.images || [];
        }

        const usedUrls = new Set<string>(
          deduped
            .map((g) => normalizeGitHubUploadsUrl(g.coverUrl))
            .filter((u) => Boolean(u) && !isKnownStaleGiftImageUrl(u))
        );

        const matchUploadedImage = (gift: Gift): string | null => {
          if (uploadedImages.length === 0) return null;
          const titleTokens = normalizeGiftKey(gift.title)
            .split(' ')
            .filter((t) => t.length >= 3);
          const idTokens = normalizeGiftKey(gift.id.replace(/^gift-\d+-?/i, ''))
            .split(' ')
            .filter((t) => t.length >= 3);
          const searchTokens = Array.from(new Set([...titleTokens, ...idTokens]));
          if (searchTokens.length === 0) return null;

          let bestUrl: string | null = null;
          let bestScore = 0;
          for (const img of uploadedImages) {
            if (usedUrls.has(img.url)) continue;
            const normImgName = normalizeGiftKey(img.name.replace(/\.[^.]+$/, ''));
            if (!normImgName) continue;
            let score = 0;
            for (const token of searchTokens) {
              if (normImgName.includes(token)) score += token.length;
            }
            if (score > bestScore) {
              bestScore = score;
              bestUrl = img.url;
            }
          }
          return bestScore >= 4 ? bestUrl : null;
        };

        return deduped.map((gift, idx) => {
          const normUrl = normalizeGitHubUploadsUrl(gift.coverUrl);
          let resolvedCover = normUrl;
          if (isKnownStaleGiftImageUrl(normUrl)) {
            const fromUploads = matchUploadedImage(gift);
            const recovered = fromUploads || findRecoveredGiftImage(gift.id, gift.title, usedUrls);
            resolvedCover = recovered ? normalizeGitHubUploadsUrl(recovered) : '';
          }
          if (resolvedCover) usedUrls.add(resolvedCover);
          return {
            ...gift,
            coverUrl: resolvedCover,
            order: Number.isFinite(Number(gift.order)) ? Number(gift.order) : idx,
          };
        });
      };

      const buildRecoveredGiftsPayload = async (
        committed: Awaited<ReturnType<typeof fetchCommittedStateFallback>>
      ): Promise<{
        gifts: Gift[];
        giftOrderIds: string[];
        hiddenDefaultGiftIds: string[];
        source: string;
      }> => {
        const localRecovered = recoverLegacyGiftsFromLocalStorage();
        const committedGifts = Array.isArray(committed?.gifts) ? committed.gifts : [];
        const committedOrderIds = Array.isArray(committed?.settings?.giftOrderIds)
          ? committed.settings.giftOrderIds
          : [];
        const committedHiddenIds = Array.isArray(committed?.settings?.hiddenDefaultGiftIds)
          ? committed.settings.hiddenDefaultGiftIds
          : [];

        const hiddenIds = Array.from(
          new Set<string>([
            ...(Array.isArray(settingsRef.current.hiddenDefaultGiftIds)
              ? settingsRef.current.hiddenDefaultGiftIds
              : []),
            ...localRecovered.hiddenDefaultGiftIds,
            ...committedHiddenIds,
          ])
        );
        const hiddenSet = new Set(hiddenIds);

        const localHasCustomGifts = localRecovered.gifts.some((g) => g.id.startsWith('gift-'));
        const committedHasCustomGifts = committedGifts.some((g) => g.id.startsWith('gift-'));

        let rawList: Gift[] = [];
        let orderIds: string[] = [];
        let source = 'EXTENDED_GIFTS';

        if (
          localRecovered.gifts.length > 3 &&
          !(committedHasCustomGifts && !localHasCustomGifts && committedGifts.length > localRecovered.gifts.length)
        ) {
          rawList = localRecovered.gifts;
          orderIds =
            localRecovered.giftOrderIds.length > 0
              ? localRecovered.giftOrderIds
              : committedOrderIds.length > 3
                ? committedOrderIds
                : RESCUED_HISTORICAL_ORDER_IDS;
          source = `localStorage:${localRecovered.sourceKey || 'legacy'}`;
        } else if (committedGifts.length > 3) {
          rawList = committedGifts;
          orderIds =
            committedOrderIds.length > 3
              ? committedOrderIds
              : RESCUED_HISTORICAL_ORDER_IDS;
          source = 'site-data:wedding-state.json';
        } else {
          rawList = RESCUED_HISTORICAL_GIFTS.filter((g) => !hiddenSet.has(g.id));
          orderIds = RESCUED_HISTORICAL_ORDER_IDS;
          source = 'rescued-historical-catalog-79';
        }

        const filtered = rawList.filter((g) => !hiddenSet.has(g.id));
        const orderRank = new Map<string, number>(orderIds.map((id, idx) => [id, idx]));
        const sorted = [...filtered].sort((a, b) => {
          const ra = orderRank.has(a.id) ? orderRank.get(a.id)! : Number.MAX_SAFE_INTEGER;
          const rb = orderRank.has(b.id) ? orderRank.get(b.id)! : Number.MAX_SAFE_INTEGER;
          if (ra !== rb) return ra - rb;
          return compareNumericOrder(a, b);
        });

        const enriched = await enrichRecoveredGiftPhotos(sorted);
        const orderedFinal = enriched.map((g, idx) => ({ ...g, order: idx }));
        return {
          gifts: orderedFinal,
          giftOrderIds: orderedFinal.map((g) => g.id),
          hiddenDefaultGiftIds: hiddenIds,
          source,
        };
      };

      const coreVisualCollectionsTask = Promise.all([
        Promise.all([getGifts(), getMigrationConfig().catch(() => null)])
          .then(async ([list, migrationCfg]) => {
            setGiftsError(null);
            // Never overwrite newer local mutations that happened while initial load was in flight
            if (giftMutationVersionRef.current !== giftVerAtStart) return;

            if (list.length > 0) {
              setGiftsInitializedSynced(true);
              setGiftsSynced(list, { fromServerLoad: true });
              return;
            }

            if (migrationCfg?.giftsInitialized) {
              setGiftsInitializedSynced(true);
              setGiftsSynced([], { fromServerLoad: true });
              return;
            }

            const committed = await committedPromise;
            const recovered = await buildRecoveredGiftsPayload(committed);
            if (giftMutationVersionRef.current !== giftVerAtStart) return;

            const currentSettings = settingsRef.current;
            const nextSettings: Settings = {
              ...currentSettings,
              ...(recovered.giftOrderIds.length > 0 ? { giftOrderIds: recovered.giftOrderIds } : {}),
              ...(recovered.hiddenDefaultGiftIds.length > 0
                ? { hiddenDefaultGiftIds: recovered.hiddenDefaultGiftIds }
                : {}),
            };
            updateSettingsState(nextSettings, true);
            setGiftsSynced(recovered.gifts);

            if (
              isFirebaseEnabled &&
              !isFirestoreCurrentlyOffline() &&
              isAuthorizedAdminAccount(firebaseAuth?.currentUser) &&
              !giftMigrationInFlightRef.current &&
              !isFirestoreQuotaCooldownActive()
            ) {
              giftMigrationInFlightRef.current = true;
              try {
                const persisted = await saveGiftsMigrationBatch(recovered.gifts);
                await saveGeneralSettings({
                  eventDate: nextSettings.eventDate || DEFAULT_SETTINGS.eventDate,
                  eventTime: nextSettings.eventTime || DEFAULT_SETTINGS.eventTime,
                  eventLocation: nextSettings.eventLocation || DEFAULT_SETTINGS.eventLocation,
                  giftOrderIds: recovered.giftOrderIds,
                  hiddenDefaultGiftIds: recovered.hiddenDefaultGiftIds,
                });
                await markGiftsMigrationInitialized({
                  source: recovered.source,
                  giftCount: persisted.length,
                });
                setGiftsInitializedSynced(true);
                setGiftsSynced(persisted, { fromServerLoad: true });
              } catch (migErr) {
                console.warn('Initial admin gifts migration failed:', migErr);
              } finally {
                giftMigrationInFlightRef.current = false;
              }
            }
          })
          .catch(async (e) => {
            if (isTransientOfflineFirestoreError(e)) {
              console.warn("Firestore offline ao carregar presentes; usando cache local:", e);
            } else {
              console.error("Failed to load gifts:", e);
            }
            if (isFirebaseEnabled) {
              if (!isTransientOfflineFirestoreError(e)) {
                setGiftsError(formatFirestoreErrorForUser(e));
              }
              if (!hasLoadedGiftsFromServerRef.current && giftsRef.current.length === 0) {
                const committed = await committedPromise;
                const localRecovered = recoverLegacyGiftsFromLocalStorage();
                if (localRecovered.gifts.length > 0) {
                  setGiftsSynced(localRecovered.gifts);
                } else if (committed?.gifts && committed.gifts.length > 0) {
                  setGiftsSynced(committed.gifts);
                }
              }
              return;
            }
            if (!hasLoadedGiftsFromServerRef.current && giftsRef.current.length === 0) {
              const cached = readCachedGifts();
              if (cached.length > 0) setGiftsSynced(cached);
            }
          })
          .finally(() => {
            setGiftsLoading(false);
          }),
        getSongs()
          .then(async (list) => {
            if (list.length > 0 || isFirebaseEnabled) {
              setSongsSynced(list);
              return;
            }
            const cached = readCachedSongs();
            if (cached.length > 0) {
              setSongsSynced(cached);
              return;
            }
            const committed = await committedPromise;
            if (committed?.songs && committed.songs.length > 0) {
              setSongsSynced(committed.songs);
            }
          })
          .catch((e) => {
            if (isTransientOfflineFirestoreError(e)) {
              console.warn("Firestore offline ao carregar músicas:", e);
            } else {
              console.error("Failed to load songs:", e);
            }
          }),
        getAlbumItems()
          .then(async (list) => {
            setAlbumError(null);
            // Never overwrite newer local mutations that happened while initial load was in flight
            if (albumMutationVersionRef.current !== albumVerAtStart) return;
            if (isFirebaseEnabled) {
              setAlbumItemsSynced(list, { fromServerLoad: true });
              return;
            }
            if (list.length > 0) {
              setAlbumItemsSynced(list, { fromServerLoad: true });
              return;
            }
            const cached = readCachedAlbumItems();
            if (cached.length > 0) {
              setAlbumItemsSynced(cached);
              return;
            }
            const committed = await committedPromise;
            if (committed?.albumItems && committed.albumItems.length > 0) {
              setAlbumItemsSynced(committed.albumItems);
            }
          })
          .catch((e) => {
            if (isTransientOfflineFirestoreError(e)) {
              console.warn("Firestore offline ao carregar álbum; usando cache local:", e);
            } else {
              console.error("Failed to load album:", e);
            }
            if (isFirebaseEnabled) {
              if (!isTransientOfflineFirestoreError(e)) {
                setAlbumError(formatFirestoreErrorForUser(e));
              }
              return;
            }
            if (!hasLoadedAlbumFromServerRef.current && albumItemsRef.current.length === 0) {
              const cached = readCachedAlbumItems();
              if (cached.length > 0) setAlbumItemsSynced(cached);
            }
          })
          .finally(() => {
            setAlbumLoading(false);
          }),
      ]);

      // Secondary non-visual/below-fold collections run in background without blocking initial reveal
      void Promise.all([
        getGuestbookMessages()
          .then(setMessagesSynced)
          .catch((e) => {
            if (isTransientOfflineFirestoreError(e)) {
              console.warn("Firestore offline ao carregar recados:", e);
            } else {
              console.error("Failed to load messages:", e);
            }
          }),
        getUnifiedWhitelist()
          .then(async (list) => {
            if (list.length > 0) {
              setWhitelistSynced(list);
              return;
            }
            const committed = await committedPromise;
            if (committed?.whitelist && committed.whitelist.length > 0) {
              setWhitelistSynced(committed.whitelist);
            }
          })
          .catch((e) => {
            if (isTransientOfflineFirestoreError(e)) {
              console.warn("Firestore offline ao carregar lista de convidados:", e);
            } else {
              console.error("Failed to load whitelist:", e);
            }
          }),
        getEventWhitelistNames('cha_panela')
          .then(async (list) => {
            if (list.length > 0) {
              setWhitelistChaPanelaSynced(list);
              return;
            }
            const weddingFallback =
              whitelistRef.current.length > 0
                ? whitelistRef.current
                : PRESET_WHITELIST_GUESTS.map((g) => g.name);
            setWhitelistChaPanelaSynced(weddingFallback);
          })
          .catch((e) => {
            if (!isTransientOfflineFirestoreError(e)) {
              console.warn("Failed to load Cha de Panela whitelist:", e);
            }
          }),
        getEventWhitelistNames('cha_lingerie')
          .then(async (list) => {
            if (list.length > 0) {
              setWhitelistChaLingerieSynced(list);
              return;
            }
            const weddingBase =
              whitelistRef.current.length > 0
                ? whitelistRef.current
                : PRESET_WHITELIST_GUESTS.map((g) => g.name);
            setWhitelistChaLingerieSynced(deriveAdultWomenWhitelist(weddingBase, PRESET_WHITELIST_GUESTS));
          })
          .catch((e) => {
            if (!isTransientOfflineFirestoreError(e)) {
              console.warn("Failed to load Cha de Lingerie whitelist:", e);
            }
          }),
      ]);

      // Unblock the Hero and page immediately once settings arrive; gifts/album/whitelists continue hydrating in parallel
      await settingsTask;
      setHasHydratedSettings(true);
      setLoading(false);
      void coreVisualCollectionsTask;
    } finally {
      setHasHydratedSettings(true);
      setLoading(false);
    }
  };

  useEffect(() => {
    // Tight safety cap so slow/cold Firestore connections never block desktop or mobile guests behind a spinner
    const hydrationTimeout = window.setTimeout(async () => {
      if (settingsRef.current === DEFAULT_SETTINGS) {
        const cached = readCachedSettings();
        if (cached) {
          updateSettingsState(cached, false);
        } else {
          const committed = await fetchCommittedStateFallback();
          if (committed?.settings) {
            updateSettingsState({ ...DEFAULT_SETTINGS, ...normalizeLoadedSettings(committed.settings) }, false);
          }
        }
      }
      setHasHydratedSettings(true);
      setLoading(false);
    }, 1000);

    void reloadAllData();

    // Real-time Firestore listeners so any change immediately reflects across the site
    const unsubSettings = subscribeToGeneralSettings((nextSettings) => {
      updateSettingsState(nextSettings, true, { fromSubscription: true });
      setSyncError(null);
      setHasHydratedSettings(true);
      setLoading(false);
    });
    const unsubGifts = subscribeToGifts(
      (nextGifts) => {
        setGiftsError(null);
        setGiftsLoading(false);
        setSyncError(null);
        if (nextGifts.length > 0) {
          setGiftsInitializedSynced(true);
          setGiftsSynced(nextGifts, { fromSubscription: true });
          return;
        }
        if (giftsInitializedRef.current || giftsRef.current.length === 0) {
          setGiftsSynced(nextGifts, { fromSubscription: true });
        }
      },
      (err) => {
        if (!isTransientOfflineFirestoreError(err)) {
          setGiftsError(formatFirestoreErrorForUser(err));
        }
        setGiftsLoading(false);
      }
    );
    const unsubSongs = subscribeToSongs((nextSongs) => {
      setSongsSynced(nextSongs);
    });
    const unsubAlbum = subscribeToAlbumItems(
      (nextAlbum) => {
        setAlbumError(null);
        setAlbumLoading(false);
        setSyncError(null);
        setAlbumItemsSynced(nextAlbum, { fromSubscription: true });
      },
      (err) => {
        if (!isTransientOfflineFirestoreError(err)) {
          setAlbumError(formatFirestoreErrorForUser(err));
        }
        setAlbumLoading(false);
      }
    );
    const unsubMessages = subscribeToMessages((nextMessages) => {
      setMessagesSynced(nextMessages);
    });
    const unsubWhitelist = subscribeToWhitelist((nextWhitelist) => {
      setWhitelistSynced(nextWhitelist);
    });
    const unsubWhitelistPanela = subscribeToEventWhitelist('cha_panela', (nextWhitelist) => {
      setWhitelistChaPanelaSynced(nextWhitelist);
    });
    const unsubWhitelistLingerie = subscribeToEventWhitelist('cha_lingerie', (nextWhitelist) => {
      setWhitelistChaLingerieSynced(nextWhitelist);
    });
    const unsubSharedAlbum = subscribeToSharedAlbumItems(
      (nextShared) => {
        setSharedAlbumError(null);
        setSharedAlbumLoading(false);
        setSharedAlbumSynced(nextShared, { fromSubscription: true });
      },
      (err) => {
        if (!isTransientOfflineFirestoreError(err)) {
          const code = (err as any)?.code;
          const raw = (err as any)?.message || formatFirestoreErrorForUser(err);
          setSharedAlbumError(code && !String(raw).includes(code) ? `[${code}] ${raw}` : raw);
        }
        setSharedAlbumLoading(false);
      }
    );

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'wedding_settings_v4' && e.newValue) {
        try {
          const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(e.newValue) };
          settingsRef.current = parsed;
          setSettings(parsed);
        } catch {
          // ignore malformed storage sync
        }
      }
    };
    const handleOnlineReconnect = () => {
      void testConnection().then((ok) => {
        if (ok) {
          clearFirestoreConnectionError();
          setSyncError(null);
          void reloadAllData();
        }
      });
    };
    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('online', handleOnlineReconnect);

    return () => {
      window.clearTimeout(hydrationTimeout);
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('online', handleOnlineReconnect);
      unsubSettings();
      unsubGifts();
      unsubSongs();
      unsubAlbum();
      unsubMessages();
      unsubWhitelist();
      unsubWhitelistPanela();
      unsubWhitelistLingerie();
      unsubSharedAlbum();
    };
  }, []);

  // Automatically enable direct visual editing inside the live device preview iframe when admin is signed in
  useEffect(() => {
    if (isVisualPreviewFrame && isAdminUser) {
      setIsVisualEditing(true);
    }
  }, [isVisualPreviewFrame, isAdminUser]);

  // Helper: inspect ephemeral /api/media/... URLs, migrate to /uploads/... if present on permanent storage, or mark broken
  const checkLegacyApiMediaUrl = async (rawUrl: string): Promise<{ broken: boolean; replacement?: string }> => {
    if (!rawUrl.startsWith('/api/media/')) return { broken: false };
    if (mediaFallbackUrlRef.current.has(rawUrl)) {
      return { broken: true, replacement: mediaFallbackUrlRef.current.get(rawUrl) };
    }
    if (brokenMediaRef.current.has(rawUrl)) {
      return { broken: true };
    }
    if (checkedMediaRef.current.has(rawUrl)) {
      return { broken: false };
    }
    checkedMediaRef.current.add(rawUrl);

    const fileName = rawUrl.slice('/api/media/'.length);
    const permanentUploadsPath = `/uploads/${fileName}`;
    try {
      const permRes = await fetch(permanentUploadsPath, { method: 'HEAD' });
      if (permRes.ok) {
        mediaFallbackUrlRef.current.set(rawUrl, permanentUploadsPath);
        return { broken: true, replacement: permanentUploadsPath };
      }
    } catch {
      // ignore
    }

    try {
      const res = await fetch(rawUrl, { method: 'HEAD' });
      if (!res.ok) {
        brokenMediaRef.current.add(rawUrl);
        return { broken: true };
      }
      return { broken: false };
    } catch {
      brokenMediaRef.current.add(rawUrl);
      return { broken: true };
    }
  };

  // Automatically recover any broken /api/media/ or stale gift image URLs (never repeating another gift's URL)
  useEffect(() => {
    if (!gifts || gifts.length === 0) return;
    let cancelled = false;

    const inspectAndHeal = async () => {
      let localChanged = false;
      const repairedGifts: Gift[] = [];
      const toPersistToFirestore: Gift[] = [];
      const usedGiftUrls = new Set<string>(
        gifts
          .map((item) => (item.coverUrl || '').trim())
          .filter((u) => Boolean(u) && !isKnownStaleGiftImageUrl(u) && !u.startsWith('/api/media/'))
      );

      for (const g of gifts) {
        const rawUrl = (g.coverUrl || '').trim();
        const normalizedGitHubUrl = normalizeGitHubUploadsUrl(rawUrl);
        let needsRecovery = isKnownStaleGiftImageUrl(normalizedGitHubUrl);
        let replacementFromUploads: string | undefined =
          normalizedGitHubUrl !== rawUrl ? normalizedGitHubUrl : undefined;

        if (!needsRecovery && normalizedGitHubUrl.startsWith('/api/media/')) {
          const check = await checkLegacyApiMediaUrl(normalizedGitHubUrl);
          if (check.broken) {
            needsRecovery = true;
            replacementFromUploads = check.replacement;
          }
        }

        if (needsRecovery || replacementFromUploads) {
          const recovered =
            replacementFromUploads || findRecoveredGiftImage(g.id, g.title, usedGiftUrls);
          if (recovered && recovered !== rawUrl) {
            usedGiftUrls.add(recovered);
            const nextGift = { ...g, coverUrl: recovered };
            repairedGifts.push(nextGift);
            localChanged = true;
            if (!healedFirestoreGiftIdsRef.current.has(g.id)) {
              toPersistToFirestore.push(nextGift);
            }
            continue;
          }
        }
        if (normalizedGitHubUrl) usedGiftUrls.add(normalizedGitHubUrl);
        repairedGifts.push(g);
      }

      if (cancelled) return;

      if (localChanged) {
        writeCachedGifts(repairedGifts);
        setGiftsSynced(repairedGifts);
      }

      if (isFirebaseEnabled && isAdminUser && !isFirestoreQuotaCooldownActive() && toPersistToFirestore.length > 0) {
        for (const item of toPersistToFirestore) {
          if (isFirestoreQuotaCooldownActive()) break;
          healedFirestoreGiftIdsRef.current.add(item.id);
          saveGift(item).catch((err) => {
            console.warn('Could not persist healed gift coverUrl:', item.id, err);
          });
        }
      }
    };

    void inspectAndHeal();
    return () => {
      cancelled = true;
    };
  }, [gifts, isAdminUser]);

  // Also heal broken /api/media/ and legacy raw.githubusercontent.com URLs on settings & albumItems
  useEffect(() => {
    if (!hasHydratedSettings) return;
    let cancelled = false;

    const healSettingsAndAlbum = async () => {
      const settingsPatch: Partial<Settings> = {};
      const currentSettings = settingsRef.current;

      for (const field of SETTINGS_MEDIA_FIELDS) {
        const val = String((currentSettings[field] as string) || '').trim();
        if (!val) continue;
        const normalizedGh = normalizeGitHubUploadsUrl(val);
        if (normalizedGh !== val) {
          (settingsPatch as any)[field] = normalizedGh;
          continue;
        }
        if (!val.startsWith('/api/media/')) continue;
        const check = await checkLegacyApiMediaUrl(val);
        if (check.broken) {
          if (check.replacement) {
            (settingsPatch as any)[field] = check.replacement;
          } else if (field === 'heroImage') {
            (settingsPatch as any)[field] = DEFAULT_HERO_GOLDEN_HOUR_URL;
          } else if (field === 'playlistVideoUrl' || field === 'playlistCover1') {
            (settingsPatch as any)[field] = DEFAULT_PLAYLIST_VIDEO_URL;
          } else {
            (settingsPatch as any)[field] = '';
          }
        }
      }

      if (!cancelled && Object.keys(settingsPatch).length > 0) {
        const nextSettings = { ...settingsRef.current, ...settingsPatch };
        updateSettingsState(nextSettings);
        if (
          isFirebaseEnabled &&
          isAdminUser &&
          !isFirestoreQuotaCooldownActive() &&
          !healedSettingsPatchSentRef.current
        ) {
          healedSettingsPatchSentRef.current = true;
          saveGeneralSettings(settingsPatch).catch((err) => {
            console.warn('Could not persist healed settings media URLs:', err);
          });
        }
      }

      const currentAlbum = albumItemsRef.current;
      if (currentAlbum && currentAlbum.length > 0) {
        let albumChanged = false;
        const nextAlbum: AlbumItem[] = [];
        const toSaveAlbum: AlbumItem[] = [];

        for (const item of currentAlbum) {
          let updatedItem = item;
          const healedStaticUrl = resolveSafeAlbumMediaUrl(updatedItem.url, updatedItem.id, updatedItem.mediaType);
          if (healedStaticUrl && healedStaticUrl !== updatedItem.url) {
            updatedItem = { ...updatedItem, url: healedStaticUrl };
            albumChanged = true;
          }
          if (updatedItem.posterUrl) {
            const healedStaticPoster = resolveSafeAlbumMediaUrl(
              updatedItem.posterUrl,
              updatedItem.id === 'album-init-1' ? 'album-init-2' : undefined,
              'image'
            );
            if (healedStaticPoster !== updatedItem.posterUrl) {
              updatedItem = { ...updatedItem, posterUrl: healedStaticPoster };
              albumChanged = true;
            }
          }
          if (updatedItem.url?.startsWith('/api/media/')) {
            const check = await checkLegacyApiMediaUrl(updatedItem.url);
            if (check.broken && check.replacement) {
              updatedItem = { ...updatedItem, url: check.replacement };
              albumChanged = true;
            }
          }
          if (updatedItem.posterUrl?.startsWith('/api/media/')) {
            const checkPoster = await checkLegacyApiMediaUrl(updatedItem.posterUrl);
            if (checkPoster.broken) {
              updatedItem = { ...updatedItem, posterUrl: checkPoster.replacement || '' };
              albumChanged = true;
            }
          }
          if (
            (updatedItem !== item ||
              (isAdminUser &&
                !healedAlbumIdsRef.current.has(item.id) &&
                (updatedItem.url?.startsWith('/src/assets/') ||
                  (updatedItem.url?.startsWith('/assets/') && !updatedItem.url?.startsWith('/assets/aistudio/'))))) &&
            !healedAlbumIdsRef.current.has(item.id)
          ) {
            toSaveAlbum.push(updatedItem);
          }
          nextAlbum.push(updatedItem);
        }

        if (!cancelled && (albumChanged || toSaveAlbum.length > 0)) {
          if (albumChanged) {
            setAlbumItemsSynced(nextAlbum);
          }
          if (isFirebaseEnabled && isAdminUser && !isFirestoreQuotaCooldownActive() && toSaveAlbum.length > 0) {
            for (const item of toSaveAlbum) {
              if (isFirestoreQuotaCooldownActive()) break;
              healedAlbumIdsRef.current.add(item.id);
              saveAlbumItem(item).catch(() => {});
            }
          }
        }
      }
    };

    void healSettingsAndAlbum();
    return () => {
      cancelled = true;
    };
  }, [hasHydratedSettings, settings, albumItems, isAdminUser]);

  const runPresetWhitelistSeed = async (params: {
    baseWhitelist: string[];
    baseProfilesDoc: WhitelistProfilesDoc;
    baseRsvps: RSVP[];
    resetStatuses?: boolean;
  }) => {
    if (seedingPresetRef.current) return;
    seedingPresetRef.current = true;
    try {
      const { baseWhitelist, baseProfilesDoc, baseRsvps, resetStatuses = false } = params;
      const existingNameNormSet = new Set(baseWhitelist.map((n) => normalizeNameString(n)).filter(Boolean));
      const mergedNames = [...baseWhitelist];

      for (const preset of PRESET_WHITELIST_GUESTS) {
        const norm = normalizeNameString(preset.name);
        if (!existingNameNormSet.has(norm)) {
          existingNameNormSet.add(norm);
          mergedNames.push(preset.name);
        }
      }

      const existingProfileMap = new Map<string, WhitelistGuestProfile>();
      baseProfilesDoc.profiles.forEach((p) => {
        const norm = normalizeNameString(p.name);
        if (norm) existingProfileMap.set(norm, p);
      });

      const presetMap = new Map(
        PRESET_WHITELIST_GUESTS.map((p) => [normalizeNameString(p.name), p])
      );

      const mergedProfiles: WhitelistGuestProfile[] = mergedNames.map((name) => {
        const norm = normalizeNameString(name);
        const existing = existingProfileMap.get(norm);
        const preset = presetMap.get(norm);
        return {
          name,
          category: existing?.category || preset?.category || 'adult',
          phone: existing?.phone || '',
        };
      });

      let updatedRsvps = [...baseRsvps];

      // Pre-confirm Verailsa, Vanessa, Rosana if they have no active confirmation
      for (const preset of PRESET_WHITELIST_GUESTS.filter((p) => p.initialStatus === 'confirmed')) {
        const alreadyConfirmed = updatedRsvps.some((r) => {
          if (r.ira !== 'SIM') return false;
          const allNames = extractGuestNamesFromRsvp(r);
          return allNames.some((n) => isExactWhitelistMatch(n, preset.name));
        });
        if (!alreadyConfirmed) {
          const slug = normalizeNameString(preset.name).replace(/\s+/g, '_');
          const created = await saveRSVP({
            id: `rsvp_seed_${slug}`,
            nome: preset.name,
            ira: 'SIM',
            adultos: 1,
            criancas: 0,
            telefone: '',
            observacoes: 'Confirmado (lista inicial)',
          });
          const idx = updatedRsvps.findIndex((r) => r.id === created.id);
          if (idx >= 0) updatedRsvps[idx] = created;
          else updatedRsvps.push(created);
        }
      }

      // Ensure Lívia Vitória starts WITHOUT an active confirmation during initial seed (or explicit reset),
      // while preserving any personal note/recado she left into the Guestbook messages collection.
      if (resetStatuses) {
        const liviaNorm = normalizeNameString('Lívia Vitória');
        const liviaRsvps = updatedRsvps.filter((r) => {
          const n = normalizeNameString(r.nome);
          return n === liviaNorm || isExactWhitelistMatch(r.nome, 'Lívia Vitória');
        });
        for (const r of liviaRsvps) {
          await preserveRsvpNoteInGuestbook(r);
          await deleteRSVP(r.id);
          updatedRsvps = updatedRsvps.filter((item) => item.id !== r.id);
        }
      }

      await saveWhitelistNames(mergedNames);
      const savedProfiles = await saveWhitelistProfiles({
        profiles: mergedProfiles,
        seededPresetGuestsV1: true,
      });

      setWhitelistSynced(mergedNames);
      setWhitelistProfilesDocSynced(savedProfiles);
      setRsvpsSynced(updatedRsvps);
      await syncSecondaryWhitelistsFromWedding(mergedNames, mergedProfiles, {
        forceLingerieSeed: true,
      });
      scheduleGitHubAutoSync('whitelist_preset_seed', { whitelist: mergedNames });
    } finally {
      seedingPresetRef.current = false;
    }
  };

  const cleanupJaciariaFromRsvps = (list: RSVP[]): RSVP[] => {
    const jaciariaRsvps = list.filter((r) =>
      extractGuestNamesFromRsvp(r).some((name) => isTestJaciariaName(name))
    );
    const cleaned = list.filter(
      (r) => !extractGuestNamesFromRsvp(r).some((name) => isTestJaciariaName(name))
    );
    if (jaciariaRsvps.length > 0) {
      void Promise.allSettled(jaciariaRsvps.map((r) => deleteRSVP(r.id)));
    }
    try {
      const rawLocal = localStorage.getItem('wedding_rsvps_v1');
      if (rawLocal) {
        const parsedLocal: RSVP[] = JSON.parse(rawLocal);
        const filteredLocal = parsedLocal.filter(
          (r) => !extractGuestNamesFromRsvp(r).some((name) => isTestJaciariaName(name))
        );
        if (filteredLocal.length !== parsedLocal.length) {
          localStorage.setItem('wedding_rsvps_v1', JSON.stringify(filteredLocal));
        }
      }
    } catch {
      // ignore localStorage cleanup error
    }
    return cleaned;
  };

  const reloadRsvps = async (eventType?: RsvpEventType) => {
    setRsvpsLoading(true);
    setRsvpsError(null);
    try {
      if (!eventType || eventType === 'casamento') {
        const fetched = await getEventRSVPs('casamento');
        const cleaned = cleanupJaciariaFromRsvps(fetched);
        setRsvpsSynced(cleaned);
      }
      if (!eventType || eventType === 'cha_panela') {
        const fetchedPanela = await getEventRSVPs('cha_panela');
        setRsvpsChaPanelaSynced(fetchedPanela);
      }
      if (!eventType || eventType === 'cha_lingerie') {
        const fetchedLingerie = await getEventRSVPs('cha_lingerie');
        setRsvpsChaLingerieSynced(fetchedLingerie);
      }
    } catch (err: any) {
      const code = err?.code;
      const baseMsg = err?.message || formatFirestoreErrorForUser(err);
      const msg = code && !String(baseMsg).includes(code) ? `[${code}] ${baseMsg}` : baseMsg;
      console.error("Failed to reload RSVPs:", err);
      setRsvpsError(msg);
    } finally {
      setRsvpsLoading(false);
    }
  };

  const reloadSharedAlbum = async () => {
    setSharedAlbumLoading(true);
    setSharedAlbumError(null);
    try {
      const items = await getSharedAlbumItems();
      setSharedAlbumSynced(items);
    } catch (err: any) {
      const code = err?.code;
      const baseMsg = err?.message || formatFirestoreErrorForUser(err);
      const msg = code && !String(baseMsg).includes(code) ? `[${code}] ${baseMsg}` : baseMsg;
      setSharedAlbumError(msg);
    } finally {
      setSharedAlbumLoading(false);
    }
  };

  const addSharedAlbumItem = async (
    item: Omit<SharedAlbumItem, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
  ): Promise<SharedAlbumItem> => {
    try {
      const hasOrderedItems = sharedAlbumRef.current.some(
        (i) => typeof i.order === 'number' && Number.isFinite(i.order)
      );
      const minOrder = hasOrderedItems
        ? sharedAlbumRef.current.reduce(
            (min, i) =>
              typeof i.order === 'number' && Number.isFinite(i.order)
                ? Math.min(min, i.order)
                : min,
            0
          )
        : undefined;
      const itemWithOrder =
        item.order === undefined && minOrder !== undefined
          ? { ...item, order: minOrder - 1 }
          : item;
      const saved = await saveSharedAlbumItem(itemWithOrder);
      setSharedAlbumSynced([saved, ...sharedAlbumRef.current.filter((i) => i.id !== saved.id)]);
      return saved;
    } catch (err: any) {
      const code = err?.code;
      const baseMsg = err?.message || formatFirestoreErrorForUser(err);
      const msg = code && !String(baseMsg).includes(code) ? `[${code}] ${baseMsg}` : baseMsg;
      const wrapped: any = new Error(msg);
      if (code) wrapped.code = code;
      throw wrapped;
    }
  };

  const updateSharedAlbumItem = async (item: SharedAlbumItem): Promise<SharedAlbumItem> => {
    const prev = sharedAlbumRef.current;
    setSharedAlbumSynced(prev.map((i) => (i.id === item.id ? item : i)));
    beginSyncOp();
    try {
      const saved = await updateSharedAlbumItemInDb(item);
      setSharedAlbumSynced(prev.map((i) => (i.id === saved.id ? saved : i)));
      endSyncOp(true);
      return saved;
    } catch (err: any) {
      setSharedAlbumSynced(prev);
      const code = err?.code;
      const baseMsg = err?.message || formatFirestoreErrorForUser(err);
      const msg = code && !String(baseMsg).includes(code) ? `[${code}] ${baseMsg}` : baseMsg;
      endSyncOp(false, msg);
      const wrapped: any = new Error(msg);
      if (code) wrapped.code = code;
      throw wrapped;
    }
  };

  const reorderSharedAlbumItems = async (orderedItems: SharedAlbumItem[]): Promise<void> => {
    const previous = sharedAlbumRef.current;
    const normalized = orderedItems.map((item, idx) => ({ ...item, order: idx }));
    recentlyReorderedSharedAlbumUntilRef.current = Date.now() + 12000;
    setSharedAlbumSynced(normalized);
    beginSyncOp();

    const task = sharedAlbumOrderQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        await saveSharedAlbumItemsOrder(normalized);
      });
    sharedAlbumOrderQueueRef.current = task;

    try {
      await task;
      recentlyReorderedSharedAlbumUntilRef.current = Date.now() + 3500;
      endSyncOp(true);
    } catch (err: any) {
      recentlyReorderedSharedAlbumUntilRef.current = 0;
      setSharedAlbumSynced(previous);
      const code = err?.code;
      const baseMsg = err?.message || formatFirestoreErrorForUser(err);
      const msg = code && !String(baseMsg).includes(code) ? `[${code}] ${baseMsg}` : baseMsg;
      endSyncOp(false, msg);
      const wrapped: any = new Error(msg);
      if (code) wrapped.code = code;
      throw wrapped;
    }
  };

  const removeSharedAlbumItem = async (id: string): Promise<void> => {
    const prev = sharedAlbumRef.current;
    setSharedAlbumSynced(prev.filter((i) => i.id !== id));
    beginSyncOp();
    try {
      await deleteSharedAlbumItem(id);
      endSyncOp(true);
    } catch (err: any) {
      setSharedAlbumSynced(prev);
      const code = err?.code;
      const baseMsg = err?.message || formatFirestoreErrorForUser(err);
      const msg = code && !String(baseMsg).includes(code) ? `[${code}] ${baseMsg}` : baseMsg;
      endSyncOp(false, msg);
      const wrapped: any = new Error(msg);
      if (code) wrapped.code = code;
      throw wrapped;
    }
  };

  const reloadGifts = async () => {
    setGiftsLoading(true);
    setGiftsError(null);
    try {
      const list = await getGifts();
      setGiftsSynced(list, { fromServerLoad: true });
    } catch (err: any) {
      const msg = err?.message || formatFirestoreErrorForUser(err);
      console.error("Failed to reload gifts:", err);
      setGiftsError(msg);
    } finally {
      setGiftsLoading(false);
    }
  };

  const reloadAlbum = async () => {
    setAlbumLoading(true);
    setAlbumError(null);
    try {
      const list = await getAlbumItems();
      setAlbumItemsSynced(list, { fromServerLoad: true });
    } catch (err: any) {
      const msg = err?.message || formatFirestoreErrorForUser(err);
      console.error("Failed to reload album:", err);
      setAlbumError(msg);
    } finally {
      setAlbumLoading(false);
    }
  };

  // Load RSVPs, Whitelist Profiles, Suppliers & persist one-time migrations once authenticated as verified Admin
  useEffect(() => {
    if (!isFirebaseEnabled || isAdminUser) {
      let cancelled = false;
      let unsubRsvps: () => void = () => {};
      let unsubRsvpsPanela: () => void = () => {};
      let unsubRsvpsLingerie: () => void = () => {};
      let unsubProfiles: () => void = () => {};
      let unsubPanelaProfiles: () => void = () => {};
      let unsubLingerieProfiles: () => void = () => {};
      let unsubSuppliers: () => void = () => {};

      const loadAdminData = async () => {
        setRsvpsLoading(true);
        setRsvpsError(null);
        try {
          let rsvpLoadError: string | null = null;
          let profilesLoadSucceeded = true;
          const [
            fetchedRsvps,
            fetchedPanelaRsvps,
            fetchedLingerieRsvps,
            fetchedProfiles,
            fetchedSuppliers,
            fetchedWhitelist,
            fetchedPanelaNames,
            fetchedPanelaProfiles,
            fetchedLingerieNames,
            fetchedLingerieProfiles,
          ] = await Promise.all([
            getEventRSVPs('casamento').catch((e) => {
              if (isTransientOfflineFirestoreError(e)) {
                console.warn("Firestore offline ao carregar RSVPs:", e);
                return null as RSVP[] | null;
              }
              console.error("Failed to load RSVPs:", e);
              rsvpLoadError = e?.message || formatFirestoreErrorForUser(e);
              return null as RSVP[] | null;
            }),
            getEventRSVPs('cha_panela').catch(() => [] as RSVP[]),
            getEventRSVPs('cha_lingerie').catch(() => [] as RSVP[]),
            getWhitelistProfiles().catch((e) => {
              profilesLoadSucceeded = false;
              if (isTransientOfflineFirestoreError(e)) {
                console.warn("Firestore offline ao carregar perfis da whitelist:", e);
                return whitelistProfilesDocRef.current;
              }
              console.error("Failed to load whitelist profiles:", e);
              return { profiles: [], seededPresetGuestsV1: false } as WhitelistProfilesDoc;
            }),
            getSuppliers().catch((e) => {
              if (isTransientOfflineFirestoreError(e)) {
                console.warn("Firestore offline ao carregar fornecedores:", e);
                return [] as Supplier[];
              }
              console.error("Failed to load suppliers:", e);
              return [] as Supplier[];
            }),
            getUnifiedWhitelist().catch(() => whitelistRef.current),
            getEventWhitelistNames('cha_panela').catch(() => whitelistChaPanelaRef.current),
            getEventWhitelistProfiles('cha_panela').catch(() => whitelistChaPanelaProfilesDocRef.current),
            getEventWhitelistNames('cha_lingerie').catch(() => whitelistChaLingerieRef.current),
            getEventWhitelistProfiles('cha_lingerie').catch(() => whitelistChaLingerieProfilesDocRef.current),
          ]);

          if (cancelled) return;

          if (rsvpLoadError) {
            setRsvpsError(rsvpLoadError);
          }

          const cleanedRsvps = fetchedRsvps ? cleanupJaciariaFromRsvps(fetchedRsvps) : rsvpsRef.current;
          if (fetchedRsvps !== null) {
            setRsvpsSynced(cleanedRsvps);
          }
          setRsvpsChaPanelaSynced(fetchedPanelaRsvps);
          setRsvpsChaLingerieSynced(fetchedLingerieRsvps);

          // Rescue any personal note/recado (e.g. Lívia Vitória's) from live RSVPs or local backup caches without overwriting existing messages
          if (!isFirestoreCurrentlyOffline()) {
            try {
              const allRsvpCandidates: RSVP[] = [
                ...cleanedRsvps,
                ...fetchedPanelaRsvps,
                ...fetchedLingerieRsvps,
              ];
              const localRsvpBackupKeys = [
                'wedding_rsvps_v1',
                'wedding_rsvps',
                'wedding_rsvps_cha_panela_v1',
                'wedding_rsvps_cha_lingerie_v1',
              ];
              for (const key of localRsvpBackupKeys) {
                const rawLocal = localStorage.getItem(key);
                if (!rawLocal) continue;
                try {
                  const parsed = JSON.parse(rawLocal);
                  if (Array.isArray(parsed)) {
                    for (const item of parsed) {
                      if (item && typeof item === 'object') {
                        allRsvpCandidates.push(item as RSVP);
                      }
                    }
                  }
                } catch {
                  // ignore malformed local cache key
                }
              }
              for (const candidate of allRsvpCandidates) {
                if (candidate && !isTestJaciariaName(candidate.nome) && candidate.observacoes) {
                  await preserveRsvpNoteInGuestbook(candidate);
                }
              }

              // Also rescue any un-synced guestbook messages (e.g. Lívia Vitória) stored locally in wedding_messages_v1
              const rawLocalMessages = localStorage.getItem('wedding_messages_v1');
              if (rawLocalMessages) {
                try {
                  const parsedMsgs = JSON.parse(rawLocalMessages);
                  if (Array.isArray(parsedMsgs)) {
                    for (const localMsg of parsedMsgs) {
                      const msgName = String(localMsg?.name ?? localMsg?.nome ?? '').trim();
                      const msgContent = String(
                        localMsg?.content ?? localMsg?.message ?? localMsg?.recado ?? ''
                      ).trim();
                      if (!msgName || !msgContent || isTestJaciariaName(msgName)) continue;
                      const normName = normalizeNameString(msgName);
                      const normContent = msgContent.toLowerCase();
                      const exists = messagesRef.current.some(
                        (m) =>
                          normalizeNameString(m.name) === normName &&
                          m.content.trim().toLowerCase() === normContent
                      );
                      if (!exists) {
                        const savedMsg = await submitGuestbookMessage(msgName, msgContent);
                        setMessagesSynced((prev) => [
                          savedMsg,
                          ...prev.filter((m) => m.id !== savedMsg.id),
                        ]);
                      }
                    }
                  }
                } catch {
                  // ignore malformed local messages backup
                }
              }
            } catch {
              // ignore backup rescue errors
            }
          }

          setWhitelistProfilesDocSynced(fetchedProfiles);
          setSuppliersSynced(fetchedSuppliers);
          if (fetchedWhitelist.length > 0) {
            setWhitelistSynced(fetchedWhitelist);
          }
          setWhitelistChaPanelaSynced(fetchedPanelaNames);
          setWhitelistChaPanelaProfilesDocSynced(fetchedPanelaProfiles);
          setWhitelistChaLingerieSynced(fetchedLingerieNames);
          setWhitelistChaLingerieProfilesDocSynced(fetchedLingerieProfiles);

          if (
            !isFirestoreCurrentlyOffline() &&
            !fetchedProfiles.seededPresetGuestsV1 &&
            profilesLoadSucceeded &&
            !rsvpLoadError &&
            !isFirestoreQuotaCooldownActive()
          ) {
            const effectiveWhitelist =
              fetchedWhitelist.length > 0 ? fetchedWhitelist : whitelistRef.current;
            try {
              await runPresetWhitelistSeed({
                baseWhitelist: effectiveWhitelist,
                baseProfilesDoc: fetchedProfiles,
                baseRsvps: cleanedRsvps,
                resetStatuses: true,
              });
            } catch (seedErr: any) {
              console.warn("Preset whitelist seed error:", seedErr);
              if (!cancelled && !isTransientOfflineFirestoreError(seedErr)) {
                setRsvpsError(seedErr?.message || formatFirestoreErrorForUser(seedErr));
              }
            }
          } else if (
            !isFirestoreCurrentlyOffline() &&
            !isFirestoreQuotaCooldownActive() &&
            isAuthorizedAdminAccount(firebaseAuth?.currentUser)
          ) {
            const activeWeddingNames =
              fetchedWhitelist.length > 0 ? fetchedWhitelist : whitelistRef.current;
            const activeWeddingProfiles =
              fetchedProfiles.profiles.length > 0
                ? fetchedProfiles.profiles
                : whitelistProfilesDocRef.current.profiles;
            if (activeWeddingNames.length > 0) {
              await syncSecondaryWhitelistsFromWedding(activeWeddingNames, activeWeddingProfiles, {
                forceLingerieSeed: !fetchedLingerieProfiles.seededPresetGuestsV1 || fetchedLingerieNames.length === 0,
                currentPanelaNames: fetchedPanelaNames,
                currentPanelaProfiles: fetchedPanelaProfiles,
                currentLingerieNames: fetchedLingerieNames,
                currentLingerieProfiles: fetchedLingerieProfiles,
              }).catch((syncSecondaryErr) => {
                console.warn('Secondary whitelists sync warning:', syncSecondaryErr);
              });
            }
          }

          // Incremental Gift Migration & localStorage Recovery on Admin authentication (never overwrites existing Firestore docs)
          if (
            isFirebaseEnabled &&
            !isFirestoreCurrentlyOffline() &&
            !giftMigrationInFlightRef.current &&
            !isFirestoreQuotaCooldownActive()
          ) {
            try {
              const [serverGifts, migrationCfg] = await Promise.all([
                getGifts(),
                getMigrationConfig().catch(() => null),
              ]);
              if (cancelled) return;

              const existingIds = new Set(serverGifts.map((g) => g.id));
              const hiddenSet = new Set<string>(
                Array.isArray(settingsRef.current.hiddenDefaultGiftIds)
                  ? settingsRef.current.hiddenDefaultGiftIds
                  : []
              );

              if (migrationCfg?.giftsInitialized || serverGifts.length > 0) {
                giftMigrationInFlightRef.current = true;
                try {
                  const localRecovered = recoverLegacyGiftsFromLocalStorage();
                  const alreadyRescuedV2 =
                    Boolean(migrationCfg?.source?.includes('rescued-v2')) ||
                    (() => {
                      try {
                        return localStorage.getItem('gifts_rescued_v2_done') === '1';
                      } catch {
                        return false;
                      }
                    })();

                  const [committed, serverMedia] = !alreadyRescuedV2
                    ? await Promise.all([
                        fetchCommittedStateFallback(),
                        listUploadedMediaFromServer().catch(() => ({ images: [], videos: [] })),
                      ])
                    : [null, { images: [], videos: [] }];

                  const maxExistingOrder = serverGifts.reduce((maxVal, g, idx) => {
                    const ord = Number(g.order);
                    return Math.max(maxVal, Number.isFinite(ord) ? ord : idx);
                  }, -1);

                  const missingLocalGifts = localRecovered.gifts
                    .filter((g) => !existingIds.has(g.id) && !hiddenSet.has(g.id))
                    .map((g, offset) => ({
                      ...g,
                      order: Number.isFinite(Number(g.order))
                        ? Number(g.order)
                        : maxExistingOrder + 1 + offset,
                    }));

                  let workingServerGifts = [...serverGifts];
                  if (missingLocalGifts.length > 0) {
                    const persistedMissing = await saveGiftsMigrationBatch(missingLocalGifts);
                    workingServerGifts = dedupeGifts([...workingServerGifts, ...persistedMissing]);
                  }

                  let autoRescuedCount = 0;
                  if (!alreadyRescuedV2 && committed?.gifts && committed.gifts.length > 0) {
                    const byIdMap = new Map<string, Gift>(
                      workingServerGifts.map((g) => [g.id, g])
                    );
                    const titleToId = new Map<string, string>();
                    workingServerGifts.forEach((g) => {
                      const tk = normalizeGiftKey(g.title);
                      if (tk && !titleToId.has(tk)) titleToId.set(tk, g.id);
                    });

                    const committedById = new Map<string, Gift>(
                      committed.gifts.map((c) => [c.id, c])
                    );
                    const committedByTitle = new Map<string, Gift>();
                    committed.gifts.forEach((c) => {
                      const tk = normalizeGiftKey(c.title);
                      if (tk && !committedByTitle.has(tk)) committedByTitle.set(tk, c);
                    });

                    const usedUrls = new Set<string>(
                      workingServerGifts
                        .map((g) => normalizeGitHubUploadsUrl(g.coverUrl))
                        .filter((u) => Boolean(u) && !isKnownStaleGiftImageUrl(u))
                    );

                    const toUpsert: Gift[] = [];

                    // Repair any broken/dead coverUrl on existing Firestore gifts
                    for (const existing of workingServerGifts) {
                      const normCover = normalizeGitHubUploadsUrl(existing.coverUrl);
                      if (isKnownStaleGiftImageUrl(normCover)) {
                        const commMatch =
                          committedById.get(existing.id) ||
                          committedByTitle.get(normalizeGiftKey(existing.title));
                        const commCover = normalizeGitHubUploadsUrl(commMatch?.coverUrl);
                        const recovered =
                          (!isKnownStaleGiftImageUrl(commCover) ? commCover : null) ||
                          findRecoveredGiftImage(existing.id, existing.title, usedUrls);
                        if (recovered) {
                          const normalized = normalizeGitHubUploadsUrl(recovered);
                          usedUrls.add(normalized);
                          const updated = { ...existing, coverUrl: normalized };
                          byIdMap.set(existing.id, updated);
                          toUpsert.push(updated);
                        }
                      }
                    }

                    // Restore missing gifts from committed historical catalog
                    const committedOrderIds = Array.isArray(committed.settings?.giftOrderIds)
                      ? committed.settings.giftOrderIds
                      : [];
                    const committedRank = new Map<string, number>(
                      committedOrderIds.map((id, idx) => [id, idx])
                    );

                    for (const cand of committed.gifts) {
                      const tk = normalizeGiftKey(cand.title);
                      if (byIdMap.has(cand.id) || (tk && titleToId.has(tk))) continue;
                      let cover = normalizeGitHubUploadsUrl(cand.coverUrl);
                      if (isKnownStaleGiftImageUrl(cover)) {
                        const uploadedImgs = serverMedia?.images || [];
                        const candTokens = normalizeGiftKey(cand.title)
                          .split(' ')
                          .filter((t) => t.length >= 3);
                        let matchedImg: string | null = null;
                        for (const img of uploadedImgs) {
                          if (usedUrls.has(img.url)) continue;
                          const normName = normalizeGiftKey(img.name.replace(/\.[^.]+$/, ''));
                          if (candTokens.some((t) => normName.includes(t))) {
                            matchedImg = img.url;
                            break;
                          }
                        }
                        cover =
                          matchedImg ||
                          findRecoveredGiftImage(cand.id, cand.title, usedUrls) ||
                          '';
                        cover = cover ? normalizeGitHubUploadsUrl(cover) : '';
                      }
                      if (cover) usedUrls.add(cover);
                      const rescuedItem: Gift = {
                        ...cand,
                        coverUrl: cover,
                        order: committedRank.has(cand.id)
                          ? committedRank.get(cand.id)!
                          : maxExistingOrder + 1 + toUpsert.length,
                      };
                      byIdMap.set(rescuedItem.id, rescuedItem);
                      if (tk) titleToId.set(tk, rescuedItem.id);
                      toUpsert.push(rescuedItem);
                      autoRescuedCount++;
                    }

                    if (toUpsert.length > 0) {
                      const allMerged = dedupeGifts(Array.from(byIdMap.values()));
                      const orderedMerged = [...allMerged].sort((a, b) => {
                        const ca = committedRank.has(a.id) ? committedRank.get(a.id)! : 100000 + Number(a.order ?? 0);
                        const cb = committedRank.has(b.id) ? committedRank.get(b.id)! : 100000 + Number(b.order ?? 0);
                        if (ca !== cb) return ca - cb;
                        return compareNumericOrder(a, b);
                      }).map((g, idx) => ({ ...g, order: idx }));

                      workingServerGifts = await saveGiftsMigrationBatch(orderedMerged);
                      const rescuedIdsSet = new Set(workingServerGifts.map((g) => g.id));
                      const nextHidden = (settingsRef.current.hiddenDefaultGiftIds || []).filter(
                        (hid) => !rescuedIdsSet.has(hid)
                      );
                      const nextOrderIds = workingServerGifts.map((g) => g.id);
                      const nextSettings: Settings = {
                        ...settingsRef.current,
                        giftOrderIds: nextOrderIds,
                        hiddenDefaultGiftIds: nextHidden,
                      };
                      updateSettingsState(nextSettings, true);
                      await saveGeneralSettings({
                        eventDate: nextSettings.eventDate || DEFAULT_SETTINGS.eventDate,
                        eventTime: nextSettings.eventTime || DEFAULT_SETTINGS.eventTime,
                        eventLocation: nextSettings.eventLocation || DEFAULT_SETTINGS.eventLocation,
                        giftOrderIds: nextOrderIds,
                        hiddenDefaultGiftIds: nextHidden,
                      });
                    }

                    try {
                      localStorage.setItem('gifts_rescued_v2_done', '1');
                    } catch {
                      // ignore
                    }
                  }

                  const hasInvalidOrders = workingServerGifts.some((g) => !Number.isFinite(Number(g.order)));
                  if (hasInvalidOrders && workingServerGifts.length > 0) {
                    const orderIds = Array.isArray(settingsRef.current.giftOrderIds)
                      ? settingsRef.current.giftOrderIds
                      : [];
                    const rankMap = new Map<string, number>(orderIds.map((id, idx) => [id, idx]));
                    const sortedForOrder = [...workingServerGifts].sort((a, b) => {
                      const ra = rankMap.has(a.id) ? rankMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
                      const rb = rankMap.has(b.id) ? rankMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
                      if (ra !== rb) return ra - rb;
                      return compareNumericOrder(a, b);
                    });
                    workingServerGifts = await saveGiftsMigrationBatch(sortedForOrder);
                  }

                  if (!migrationCfg?.giftsInitialized || !alreadyRescuedV2) {
                    const baseSource =
                      missingLocalGifts.length > 0
                        ? 'firestore+localStorage'
                        : migrationCfg?.source || 'firestore-existing';
                    const cleanBase = baseSource.replace(/::rescued-v2/g, '').slice(0, 100);
                    await markGiftsMigrationInitialized({
                      source: `${cleanBase}::rescued-v2`,
                      giftCount: workingServerGifts.length,
                    });
                  }

                  if (!cancelled) {
                    setGiftsInitializedSynced(true);
                    setGiftsSynced(workingServerGifts, { fromServerLoad: true });
                    if (missingLocalGifts.length > 0 || autoRescuedCount > 0) {
                      scheduleGitHubAutoSync('gifts_incremental_rescue', {
                        gifts: workingServerGifts,
                        settings: settingsRef.current,
                      });
                    }
                  }
                } finally {
                  giftMigrationInFlightRef.current = false;
                }
              } else {
                giftMigrationInFlightRef.current = true;
                try {
                  const [committed, serverMedia] = await Promise.all([
                    fetchCommittedStateFallback(),
                    listUploadedMediaFromServer().catch(() => ({ images: [], videos: [] })),
                  ]);
                  if (cancelled) return;

                  const localRecovered = recoverLegacyGiftsFromLocalStorage();
                  const committedGifts = Array.isArray(committed?.gifts) ? committed.gifts : [];
                  const committedOrderIds = Array.isArray(committed?.settings?.giftOrderIds)
                    ? committed.settings.giftOrderIds
                    : [];
                  const committedHiddenIds = Array.isArray(committed?.settings?.hiddenDefaultGiftIds)
                    ? committed.settings.hiddenDefaultGiftIds
                    : [];
                  const hiddenIds = Array.from(
                    new Set<string>([
                      ...(Array.isArray(settingsRef.current.hiddenDefaultGiftIds)
                        ? settingsRef.current.hiddenDefaultGiftIds
                        : []),
                      ...localRecovered.hiddenDefaultGiftIds,
                      ...committedHiddenIds,
                    ])
                  );
                  const initHiddenSet = new Set(hiddenIds);

                  const localHasCustom = localRecovered.gifts.some((g) => g.id.startsWith('gift-'));
                  const committedHasCustom = committedGifts.some((g) => g.id.startsWith('gift-'));
                  let baseList: Gift[] = [];
                  let orderIds: string[] = [];
                  let source = 'EXTENDED_GIFTS';

                  if (
                    localRecovered.gifts.length > 0 &&
                    !(committedHasCustom && !localHasCustom && committedGifts.length > localRecovered.gifts.length)
                  ) {
                    baseList = localRecovered.gifts;
                    orderIds =
                      localRecovered.giftOrderIds.length > 0
                        ? localRecovered.giftOrderIds
                        : committedOrderIds;
                    source = `localStorage:${localRecovered.sourceKey || 'legacy'}`;
                  } else if (committedGifts.length > 0) {
                    baseList = committedGifts;
                    orderIds = committedOrderIds;
                    source = 'site-data:wedding-state.json';
                  } else {
                    baseList = EXTENDED_GIFTS.filter((g) => !initHiddenSet.has(g.id)).map((g, idx) => ({
                      id: g.id,
                      title: g.name,
                      description: '',
                      value: g.price,
                      coverUrl: g.image,
                      link: '',
                      qrCode: '',
                      paymentMessage: '',
                      totalShares: 0,
                      availableShares: 0,
                      quantity: 1,
                      pixLink: '',
                      order: idx,
                    }));
                    orderIds = baseList.map((g) => g.id);
                    source = 'EXTENDED_GIFTS';
                  }

                  const orderRank = new Map<string, number>(orderIds.map((id, idx) => [id, idx]));
                  const sorted = dedupeGifts(baseList.filter((g) => !initHiddenSet.has(g.id))).sort((a, b) => {
                    const ra = orderRank.has(a.id) ? orderRank.get(a.id)! : Number.MAX_SAFE_INTEGER;
                    const rb = orderRank.has(b.id) ? orderRank.get(b.id)! : Number.MAX_SAFE_INTEGER;
                    if (ra !== rb) return ra - rb;
                    return compareNumericOrder(a, b);
                  });

                  const uploadedImgs = serverMedia.images || [];
                  const usedUrls = new Set<string>(
                    sorted
                      .map((g) => normalizeGitHubUploadsUrl(g.coverUrl))
                      .filter((u) => Boolean(u) && !isKnownStaleGiftImageUrl(u))
                  );
                  const enriched = sorted.map((g, idx) => {
                    let cover = normalizeGitHubUploadsUrl(g.coverUrl);
                    if (isKnownStaleGiftImageUrl(cover)) {
                      const tokens = normalizeGiftKey(g.title).split(' ').filter((t) => t.length >= 3);
                      let matchedUrl: string | null = null;
                      let matchedScore = 0;
                      for (const img of uploadedImgs) {
                        if (usedUrls.has(img.url)) continue;
                        const normName = normalizeGiftKey(img.name.replace(/\.[^.]+$/, ''));
                        let sc = 0;
                        for (const tk of tokens) {
                          if (normName.includes(tk)) sc += tk.length;
                        }
                        if (sc > matchedScore) {
                          matchedScore = sc;
                          matchedUrl = img.url;
                        }
                      }
                      const recoveredCover =
                        (matchedScore >= 4 ? matchedUrl : null) ||
                        findRecoveredGiftImage(g.id, g.title, usedUrls);
                      cover = recoveredCover ? normalizeGitHubUploadsUrl(recoveredCover) : '';
                    }
                    if (cover) usedUrls.add(cover);
                    return { ...g, coverUrl: cover, order: idx };
                  });

                  const persisted = await saveGiftsMigrationBatch(enriched);
                  const persistedOrderIds = persisted.map((g) => g.id);
                  const nextSettings: Settings = {
                    ...settingsRef.current,
                    giftOrderIds: persistedOrderIds,
                    ...(hiddenIds.length > 0 ? { hiddenDefaultGiftIds: hiddenIds } : {}),
                  };
                  updateSettingsState(nextSettings, true);
                  await saveGeneralSettings({
                    eventDate: nextSettings.eventDate || DEFAULT_SETTINGS.eventDate,
                    eventTime: nextSettings.eventTime || DEFAULT_SETTINGS.eventTime,
                    eventLocation: nextSettings.eventLocation || DEFAULT_SETTINGS.eventLocation,
                    giftOrderIds: persistedOrderIds,
                    ...(hiddenIds.length > 0 ? { hiddenDefaultGiftIds: hiddenIds } : {}),
                  });
                  await markGiftsMigrationInitialized({
                    source,
                    giftCount: persisted.length,
                  });
                  if (!cancelled) {
                    setGiftsInitializedSynced(true);
                    setGiftsSynced(persisted, { fromServerLoad: true });
                    scheduleGitHubAutoSync('gifts_firestore_migration', {
                      gifts: persisted,
                      settings: nextSettings,
                    });
                  }
                } finally {
                  giftMigrationInFlightRef.current = false;
                }
              }
            } catch (migErr: any) {
              const formattedErr = formatFirestoreErrorForUser(migErr);
              console.error('Admin gifts migration bootstrap error:', formattedErr);
              if (!cancelled) {
                setGiftsError(formattedErr);
                setSyncError(formattedErr);
              }
            }
          }

          // Clean up any duplicate album documents on Firestore once per admin session
          if (
            isFirebaseEnabled &&
            !isFirestoreCurrentlyOffline() &&
            !albumDupCleanedRef.current &&
            !isFirestoreQuotaCooldownActive()
          ) {
            albumDupCleanedRef.current = true;
            cleanupDuplicateAlbumDocsInFirestore()
              .then(async (removedCount) => {
                if (!cancelled && removedCount > 0) {
                  const freshAlbum = await getAlbumItems();
                  setAlbumItemsSynced(freshAlbum, { fromServerLoad: true });
                }
              })
              .catch((err) => {
                console.warn('Album duplicate cleanup warning:', err);
              });
          }
        } catch (err: any) {
          if (isTransientOfflineFirestoreError(err)) {
            console.warn("Firestore offline ao carregar dados administrativos:", err);
          } else {
            console.error("Admin data bootstrap error:", err);
            if (!cancelled) {
              const msg = err?.message || formatFirestoreErrorForUser(err);
              setRsvpsError(msg);
              setSyncError(msg);
            }
          }
        } finally {
          if (!cancelled) {
            setRsvpsLoading(false);
          }
        }
      };

      void loadAdminData();

      if (isFirebaseEnabled && isAdminUser) {
        unsubRsvps = subscribeToEventRSVPs(
          'casamento',
          (list) => {
            if (cancelled) return;
            setRsvpsError(null);
            setRsvpsLoading(false);
            setSyncError(null);
            setRsvpsSynced(cleanupJaciariaFromRsvps(list));
          },
          (err) => {
            if (cancelled) return;
            if (!isTransientOfflineFirestoreError(err)) {
              setRsvpsError(formatFirestoreErrorForUser(err));
            }
            setRsvpsLoading(false);
          }
        );
        unsubRsvpsPanela = subscribeToEventRSVPs('cha_panela', (list) => {
          if (!cancelled) setRsvpsChaPanelaSynced(list);
        });
        unsubRsvpsLingerie = subscribeToEventRSVPs('cha_lingerie', (list) => {
          if (!cancelled) setRsvpsChaLingerieSynced(list);
        });
        unsubProfiles = subscribeToWhitelistProfiles((docData) => {
          setWhitelistProfilesDocSynced(docData);
        });
        unsubPanelaProfiles = subscribeToEventWhitelistProfiles('cha_panela', (docData) => {
          setWhitelistChaPanelaProfilesDocSynced(docData);
        });
        unsubLingerieProfiles = subscribeToEventWhitelistProfiles('cha_lingerie', (docData) => {
          setWhitelistChaLingerieProfilesDocSynced(docData);
        });
        unsubSuppliers = subscribeToSuppliers((list) => {
          setSuppliersSynced(list);
        });
      }

      if (isFirebaseEnabled && isAdminUser && !isFirestoreCurrentlyOffline() && pendingLegacyPatchRef.current) {
        const patch = pendingLegacyPatchRef.current;
        pendingLegacyPatchRef.current = null;
        saveGeneralSettings(patch).catch((err) => {
          console.warn("Pending legacy date/location sync skipped:", err);
        });
      }

      return () => {
        cancelled = true;
        unsubRsvps();
        unsubRsvpsPanela();
        unsubRsvpsLingerie();
        unsubProfiles();
        unsubPanelaProfiles();
        unsubLingerieProfiles();
        unsubSuppliers();
      };
    } else {
      setRsvpsSynced([]);
      setRsvpsChaPanelaSynced([]);
      setRsvpsChaLingerieSynced([]);
      setRsvpsError(null);
      setRsvpsLoading(false);
      setSuppliersSynced([]);
      setWhitelistProfilesDocSynced({ profiles: [], seededPresetGuestsV1: false });
      setWhitelistChaPanelaProfilesDocSynced({ profiles: [] });
      setWhitelistChaLingerieProfilesDocSynced({ profiles: [] });
    }
  }, [isAdminUser]);

  const updateSettings = async (
    newSettingsOrPatch: Partial<Settings>,
    options?: { replace?: boolean; skipAutoGitHubSync?: boolean }
  ) => {
    const previous = settingsRef.current;
    const normalizedPatch: Partial<Settings> = { ...newSettingsOrPatch };
    if (typeof normalizedPatch.whitelistEnabled === 'boolean') {
      normalizedPatch.useWhitelist = normalizedPatch.whitelistEnabled;
    } else if (typeof normalizedPatch.useWhitelist === 'boolean') {
      normalizedPatch.whitelistEnabled = normalizedPatch.useWhitelist;
    }
    const mergedNext: Settings = options?.replace
      ? { ...DEFAULT_SETTINGS, ...normalizedPatch }
      : { ...previous, ...normalizedPatch };

    // Compute minimal diff unless explicitly doing a full replace so large untouched fields never bloat writes
    const payloadToPersist: Partial<Settings> = options?.replace
      ? mergedNext
      : Object.entries(normalizedPatch).reduce<Partial<Settings>>((acc, [key, value]) => {
          if (JSON.stringify((previous as any)[key]) !== JSON.stringify(value)) {
            (acc as any)[key] = value;
          }
          return acc;
        }, {});

    beginSyncOp();
    updateSettingsState(mergedNext);

    if (!options?.replace && Object.keys(payloadToPersist).length === 0) {
      endSyncOp(true);
      return;
    }

    // Ensure required core fields are always present so Firestore security rules pass even on initial create
    if (!options?.replace) {
      payloadToPersist.eventDate = payloadToPersist.eventDate ?? mergedNext.eventDate ?? DEFAULT_SETTINGS.eventDate;
      payloadToPersist.eventTime = payloadToPersist.eventTime ?? mergedNext.eventTime ?? DEFAULT_SETTINGS.eventTime;
      payloadToPersist.eventLocation = payloadToPersist.eventLocation ?? mergedNext.eventLocation ?? DEFAULT_SETTINGS.eventLocation;
    }

    try {
      await saveGeneralSettings(payloadToPersist, options);
      endSyncOp(true);
      if (!options?.skipAutoGitHubSync) {
        scheduleGitHubAutoSync('settings_update', { settings: mergedNext });
      }
    } catch (err: any) {
      updateSettingsState(previous);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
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
    giftMutationVersionRef.current += 1;
    recentlyDeletedGiftIdsRef.current.delete(gift.id);
    const previousGifts = giftsRef.current;
    const existsIdx = previousGifts.findIndex((g) => g.id === gift.id);
    const optimisticNext =
      existsIdx >= 0
        ? previousGifts.map((g, i) => (i === existsIdx ? gift : g))
        : [...previousGifts, gift];
    optimisticNext.sort(compareNumericOrder);

    const prevSettings = settingsRef.current;
    const prevOrderIds = Array.isArray(prevSettings.giftOrderIds) ? prevSettings.giftOrderIds : [];
    const shouldAppendGiftOrderId = prevOrderIds.length > 0 && !prevOrderIds.includes(gift.id);
    const nextOrderIds = shouldAppendGiftOrderId ? [...prevOrderIds, gift.id] : prevOrderIds;
    const nextSettings = shouldAppendGiftOrderId
      ? { ...prevSettings, giftOrderIds: nextOrderIds }
      : prevSettings;

    setGiftsSynced(optimisticNext);
    if (shouldAppendGiftOrderId) {
      updateSettingsState(nextSettings);
    }
    beginSyncOp();
    try {
      await saveGift(gift);
      persistedGiftIdsRef.current.add(gift.id);
      if (shouldAppendGiftOrderId) {
        await saveGeneralSettings({
          eventDate: nextSettings.eventDate || DEFAULT_SETTINGS.eventDate,
          eventTime: nextSettings.eventTime || DEFAULT_SETTINGS.eventTime,
          eventLocation: nextSettings.eventLocation || DEFAULT_SETTINGS.eventLocation,
          giftOrderIds: nextOrderIds,
        });
      }
      endSyncOp(true);
      scheduleGitHubAutoSync('gift_save', { gifts: optimisticNext, settings: nextSettings });
    } catch (err: any) {
      setGiftsSynced(previousGifts);
      if (shouldAppendGiftOrderId) {
        updateSettingsState(prevSettings);
      }
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const reorderGifts = async (orderedGifts: Gift[]) => {
    giftMutationVersionRef.current += 1;
    const previousSettings = settingsRef.current;
    const previousGifts = giftsRef.current;

    const orderedIdsSet = new Set(orderedGifts.map((g) => g.id));
    const trailingGifts = previousGifts.filter((g) => !orderedIdsSet.has(g.id));
    const combinedOrdered = [...orderedGifts, ...trailingGifts];
    const giftOrderIds = combinedOrdered.map((g) => g.id);

    const updatedDbGifts = combinedOrdered.map((g, idx) => ({
      ...g,
      order: idx,
    }));

    giftOrderIds.forEach((id) => recentlyDeletedGiftIdsRef.current.delete(id));

    const mergedSettings: Settings = {
      ...previousSettings,
      giftOrderIds,
    };

    recentlyReorderedGiftUntilRef.current = Date.now() + 12000;
    setGiftsSynced(updatedDbGifts);
    updateSettingsState(mergedSettings);
    beginSyncOp();

    const persistedExistingIds = new Set<string>(
      persistedGiftIdsRef.current.size > 0
        ? persistedGiftIdsRef.current
        : previousGifts.map((g) => g.id)
    );

    const task = giftOrderQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        await Promise.all([
          saveGeneralSettings({
            eventDate: mergedSettings.eventDate || DEFAULT_SETTINGS.eventDate,
            eventTime: mergedSettings.eventTime || DEFAULT_SETTINGS.eventTime,
            eventLocation: mergedSettings.eventLocation || DEFAULT_SETTINGS.eventLocation,
            giftOrderIds,
          }),
          updatedDbGifts.length > 0
            ? saveGiftsOrder(updatedDbGifts, persistedExistingIds, undefined, true)
            : Promise.resolve(),
        ]);
        updatedDbGifts.forEach((g) => persistedGiftIdsRef.current.add(g.id));
      });
    giftOrderQueueRef.current = task;

    try {
      await task;
      recentlyReorderedGiftUntilRef.current = Date.now() + 3500;
      endSyncOp(true);
      scheduleGitHubAutoSync('gifts_reorder', {
        settings: mergedSettings,
        gifts: updatedDbGifts,
      });
    } catch (err: any) {
      recentlyReorderedGiftUntilRef.current = 0;
      updateSettingsState(previousSettings);
      setGiftsSynced(previousGifts);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const removeGift = async (id: string) => {
    giftMutationVersionRef.current += 1;
    const previousGifts = giftsRef.current;
    const previousSettings = settingsRef.current;
    const targetGift = previousGifts.find((g) => g.id === id);
    const defaultMatch = EXTENDED_GIFTS.find(
      (d) =>
        d.id === id ||
        (targetGift && normalizeGiftKey(d.name) === normalizeGiftKey(targetGift.title))
    );

    recentlyDeletedGiftIdsRef.current.set(id, Date.now() + 15000);
    const optimisticNext = previousGifts.filter((g) => g.id !== id);
    setGiftsSynced(optimisticNext);

    // If this gift corresponds to a built-in default item, persist it in hiddenDefaultGiftIds so it never comes back
    const currentHidden = Array.isArray(previousSettings.hiddenDefaultGiftIds)
      ? previousSettings.hiddenDefaultGiftIds
      : [];
    const idsToHide = [id, ...(defaultMatch ? [defaultMatch.id] : [])];
    const nextHidden = Array.from(new Set<string>([...currentHidden, ...idsToHide]));
    const needsHideUpdate =
      Boolean(defaultMatch) && nextHidden.length !== currentHidden.length;

    const currentOrderIds = Array.isArray(previousSettings.giftOrderIds)
      ? previousSettings.giftOrderIds
      : [];
    const nextOrderIds = currentOrderIds.filter((orderId) => orderId !== id);
    const needsOrderCleanup = nextOrderIds.length !== currentOrderIds.length;

    beginSyncOp();
    try {
      const deleteExistsInFirestore = previousGifts.some((g) => g.id === id);
      const tasks: Promise<unknown>[] = [];
      if (deleteExistsInFirestore) {
        tasks.push(deleteGift(id));
      } else {
        // Still clean local cache even if gift wasn't materialized as a Firestore doc yet
        writeCachedGifts(optimisticNext);
      }
      if (needsHideUpdate || needsOrderCleanup) {
        const mergedSettings: Settings = {
          ...previousSettings,
          ...(needsHideUpdate ? { hiddenDefaultGiftIds: nextHidden } : {}),
          ...(needsOrderCleanup ? { giftOrderIds: nextOrderIds } : {}),
        };
        updateSettingsState(mergedSettings);
        tasks.push(
          saveGeneralSettings({
            eventDate: mergedSettings.eventDate || DEFAULT_SETTINGS.eventDate,
            eventTime: mergedSettings.eventTime || DEFAULT_SETTINGS.eventTime,
            eventLocation: mergedSettings.eventLocation || DEFAULT_SETTINGS.eventLocation,
            ...(needsHideUpdate ? { hiddenDefaultGiftIds: nextHidden } : {}),
            ...(needsOrderCleanup ? { giftOrderIds: nextOrderIds } : {}),
          })
        );
      }
      await Promise.all(tasks);
      endSyncOp(true);
      scheduleGitHubAutoSync('gift_delete', {
        gifts: optimisticNext,
        settings: settingsRef.current,
      });
    } catch (err: any) {
      recentlyDeletedGiftIdsRef.current.delete(id);
      setGiftsSynced(previousGifts);
      updateSettingsState(previousSettings);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const rescuePreviousGiftsNow = async (): Promise<{
    rescuedCount: number;
    repairedPhotos: number;
    totalCount: number;
  }> => {
    giftMutationVersionRef.current += 1;
    beginSyncOp();
    try {
      const [serverGifts, committed, serverMedia] = await Promise.all([
        getGifts().catch(() => giftsRef.current),
        fetchCommittedStateFallback(),
        listUploadedMediaFromServer().catch(() => ({ images: [], videos: [] })),
      ]);
      const localRecovered = recoverLegacyGiftsFromLocalStorage();

      const byIdMap = new Map<string, Gift>(serverGifts.map((g) => [g.id, g]));
      const titleToId = new Map<string, string>();
      serverGifts.forEach((g) => {
        const tk = normalizeGiftKey(g.title);
        if (tk && !titleToId.has(tk)) titleToId.set(tk, g.id);
      });

      const committedGifts = Array.isArray(committed?.gifts) ? committed.gifts : [];
      const committedById = new Map<string, Gift>(committedGifts.map((c) => [c.id, c]));
      const committedByTitle = new Map<string, Gift>();
      committedGifts.forEach((c) => {
        const tk = normalizeGiftKey(c.title);
        if (tk && !committedByTitle.has(tk)) committedByTitle.set(tk, c);
      });

      const usedUrls = new Set<string>(
        serverGifts
          .map((g) => normalizeGitHubUploadsUrl(g.coverUrl))
          .filter((u) => Boolean(u) && !isKnownStaleGiftImageUrl(u))
      );

      let rescuedCount = 0;
      let repairedPhotos = 0;

      const matchUploadedImage = (title?: string, id?: string): string | null => {
        const imgs = serverMedia?.images || [];
        if (imgs.length === 0) return null;
        const tokens = Array.from(
          new Set([
            ...normalizeGiftKey(title).split(' ').filter((t) => t.length >= 3),
            ...normalizeGiftKey((id || '').replace(/^gift-\d+-?/i, '')).split(' ').filter((t) => t.length >= 3),
          ])
        );
        if (tokens.length === 0) return null;
        let bestUrl: string | null = null;
        let bestScore = 0;
        for (const img of imgs) {
          if (usedUrls.has(img.url)) continue;
          const normImgName = normalizeGiftKey(img.name.replace(/\.[^.]+$/, ''));
          let score = 0;
          for (const tk of tokens) {
            if (normImgName.includes(tk)) score += tk.length;
          }
          if (score > bestScore) {
            bestScore = score;
            bestUrl = img.url;
          }
        }
        return bestScore >= 4 ? bestUrl : null;
      };

      // Step 1: Repair any broken/dead coverUrl on existing Firestore gifts
      for (const existing of serverGifts) {
        const normCover = normalizeGitHubUploadsUrl(existing.coverUrl);
        if (isKnownStaleGiftImageUrl(normCover)) {
          const commMatch =
            committedById.get(existing.id) ||
            committedByTitle.get(normalizeGiftKey(existing.title));
          const commCover = normalizeGitHubUploadsUrl(commMatch?.coverUrl);
          const candidateUrl =
            (!isKnownStaleGiftImageUrl(commCover) ? commCover : null) ||
            matchUploadedImage(existing.title, existing.id) ||
            findRecoveredGiftImage(existing.id, existing.title, usedUrls);
          if (candidateUrl) {
            const finalCover = normalizeGitHubUploadsUrl(candidateUrl);
            usedUrls.add(finalCover);
            byIdMap.set(existing.id, { ...existing, coverUrl: finalCover });
            repairedPhotos++;
          }
        }
      }

      // Step 2: Merge all missing historical gifts (wedding-state.json + localStorage + bundled 79-gift catalog) without duplicates
      const historicalPool: Gift[] = [
        ...committedGifts,
        ...localRecovered.gifts,
        ...RESCUED_HISTORICAL_GIFTS,
      ];
      for (const cand of historicalPool) {
        const tk = normalizeGiftKey(cand.title);
        const existingId = byIdMap.has(cand.id)
          ? cand.id
          : tk && titleToId.has(tk)
            ? titleToId.get(tk)!
            : null;

        if (!existingId) {
          let resolvedCover = normalizeGitHubUploadsUrl(cand.coverUrl);
          if (isKnownStaleGiftImageUrl(resolvedCover)) {
            const fallback =
              matchUploadedImage(cand.title, cand.id) ||
              findRecoveredGiftImage(cand.id, cand.title, usedUrls);
            resolvedCover = fallback ? normalizeGitHubUploadsUrl(fallback) : '';
          }
          if (resolvedCover) usedUrls.add(resolvedCover);
          byIdMap.set(cand.id, {
            ...cand,
            coverUrl: resolvedCover,
          });
          if (tk) titleToId.set(tk, cand.id);
          rescuedCount++;
        } else {
          const currentItem = byIdMap.get(existingId)!;
          if (isKnownStaleGiftImageUrl(normalizeGitHubUploadsUrl(currentItem.coverUrl))) {
            let candCover = normalizeGitHubUploadsUrl(cand.coverUrl);
            if (isKnownStaleGiftImageUrl(candCover)) {
              candCover =
                matchUploadedImage(currentItem.title || cand.title, currentItem.id) ||
                findRecoveredGiftImage(currentItem.id, currentItem.title || cand.title, usedUrls) ||
                '';
            }
            if (candCover) {
              usedUrls.add(candCover);
              byIdMap.set(existingId, { ...currentItem, coverUrl: candCover });
              repairedPhotos++;
            }
          }
        }
      }

      const committedOrderIds = Array.isArray(committed?.settings?.giftOrderIds)
        ? committed.settings.giftOrderIds
        : [];
      const effectiveOrderIds =
        committedOrderIds.length >= RESCUED_HISTORICAL_ORDER_IDS.length
          ? committedOrderIds
          : Array.from(new Set([...committedOrderIds, ...RESCUED_HISTORICAL_ORDER_IDS]));
      const committedRank = new Map<string, number>(
        effectiveOrderIds.map((id, idx) => [id, idx])
      );

      const mergedList = dedupeGifts(Array.from(byIdMap.values()));
      const sortedFinal = [...mergedList]
        .sort((a, b) => {
          const ra = committedRank.has(a.id)
            ? committedRank.get(a.id)!
            : 100000 + (Number.isFinite(Number(a.order)) ? Number(a.order) : 9999);
          const rb = committedRank.has(b.id)
            ? committedRank.get(b.id)!
            : 100000 + (Number.isFinite(Number(b.order)) ? Number(b.order) : 9999);
          if (ra !== rb) return ra - rb;
          return compareNumericOrder(a, b);
        })
        .map((g, idx) => ({ ...g, order: idx }));

      const persisted = await saveGiftsMigrationBatch(sortedFinal);
      const allIdsSet = new Set(persisted.map((g) => g.id));
      const nextHidden = (settingsRef.current.hiddenDefaultGiftIds || []).filter(
        (hid) => !allIdsSet.has(hid)
      );
      const nextOrderIds = persisted.map((g) => g.id);
      const nextSettings: Settings = {
        ...settingsRef.current,
        giftOrderIds: nextOrderIds,
        hiddenDefaultGiftIds: nextHidden,
      };
      updateSettingsState(nextSettings, true);
      await saveGeneralSettings({
        eventDate: nextSettings.eventDate || DEFAULT_SETTINGS.eventDate,
        eventTime: nextSettings.eventTime || DEFAULT_SETTINGS.eventTime,
        eventLocation: nextSettings.eventLocation || DEFAULT_SETTINGS.eventLocation,
        giftOrderIds: nextOrderIds,
        hiddenDefaultGiftIds: nextHidden,
      });
      await markGiftsMigrationInitialized({
        source: 'wedding-state::rescued-v2',
        giftCount: persisted.length,
      });
      try {
        localStorage.setItem('gifts_rescued_v2_done', '1');
      } catch {
        // ignore
      }

      setGiftsInitializedSynced(true);
      setGiftsSynced(persisted, { fromServerLoad: true });
      endSyncOp(true);
      scheduleGitHubAutoSync('gifts_manual_rescue', {
        gifts: persisted,
        settings: nextSettings,
      });

      return {
        rescuedCount,
        repairedPhotos,
        totalCount: persisted.length,
      };
    } catch (err: any) {
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const addOrUpdateSong = async (song: Song) => {
    const previousSongs = songsRef.current;
    const existsIdx = previousSongs.findIndex((s) => s.id === song.id);
    const optimisticNext =
      existsIdx >= 0
        ? previousSongs.map((s, i) => (i === existsIdx ? song : s))
        : [...previousSongs, song];
    setSongsSynced(optimisticNext);
    beginSyncOp();
    try {
      await saveSong(song);
      endSyncOp(true);
      scheduleGitHubAutoSync('song_save', { songs: optimisticNext });
    } catch (err: any) {
      setSongsSynced(previousSongs);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const removeSong = async (id: string) => {
    const previousSongs = songsRef.current;
    const optimisticNext = previousSongs.filter((s) => s.id !== id);
    setSongsSynced(optimisticNext);
    beginSyncOp();
    try {
      await deleteSong(id);
      endSyncOp(true);
      scheduleGitHubAutoSync('song_delete', { songs: optimisticNext });
    } catch (err: any) {
      setSongsSynced(previousSongs);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const DEFAULT_TO_INIT_ID: Record<string, string> = {
    'default-album-video': 'album-init-1',
    'default-album-photo-1': 'album-init-2',
    'default-album-photo-2': 'album-init-3',
    'default-album-photo-3': 'album-init-4',
    'default-album-photo-4': 'album-init-5',
  };

  const canonicalUrlForAlbumCheck = (url: string): string => {
    const norm = normalizeGitHubUploadsUrl(url).split('?')[0].split('#')[0].trim().toLowerCase();
    return norm;
  };

  const addOrUpdateAlbumItem = async (item: AlbumItem) => {
    albumMutationVersionRef.current += 1;
    // Always read Firestore first if not yet loaded so we never re-seed defaults over existing docs
    if (isFirebaseEnabled && !hasLoadedAlbumFromServerRef.current) {
      try {
        const serverAlbum = await getAlbumItems();
        setAlbumItemsSynced(serverAlbum, { fromServerLoad: true });
      } catch {
        // continue with current ref if fetch fails
      }
    }

    const mappedItem: AlbumItem = DEFAULT_TO_INIT_ID[item.id]
      ? { ...item, id: DEFAULT_TO_INIT_ID[item.id] }
      : item;
    recentlyDeletedAlbumIdsRef.current.delete(mappedItem.id);
    const previousAlbum = albumItemsRef.current;
    const existsIdx = previousAlbum.findIndex((a) => a.id === mappedItem.id);

    const optimisticNext = dedupeAlbumItems(
      existsIdx >= 0
        ? previousAlbum.map((a, i) => (i === existsIdx ? mappedItem : a))
        : [...previousAlbum, mappedItem]
    );
    setAlbumItemsSynced(optimisticNext);
    beginSyncOp();
    try {
      await saveAlbumItem(mappedItem);
      persistedAlbumIdsRef.current.add(mappedItem.id);
      endSyncOp(true);
      scheduleGitHubAutoSync('album_save', { albumItems: optimisticNext });
    } catch (err: any) {
      setAlbumItemsSynced(previousAlbum);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const addAlbumItemsBatch = async (items: AlbumItem[]) => {
    if (!items || items.length === 0) return;
    albumMutationVersionRef.current += 1;
    if (isFirebaseEnabled && !hasLoadedAlbumFromServerRef.current) {
      try {
        const serverAlbum = await getAlbumItems();
        setAlbumItemsSynced(serverAlbum, { fromServerLoad: true });
      } catch {
        // continue with current ref
      }
    }

    items.forEach((item) => recentlyDeletedAlbumIdsRef.current.delete(item.id));
    const previousAlbum = albumItemsRef.current;
    const existingUrls = new Set(previousAlbum.map((i) => canonicalUrlForAlbumCheck(i.url)).filter(Boolean));

    const itemsToWrite = items.filter((item) => {
      const key = canonicalUrlForAlbumCheck(item.url);
      if (!key) return true;
      if (previousAlbum.some((p) => p.id === item.id)) return true;
      if (existingUrls.has(key)) return false;
      existingUrls.add(key);
      return true;
    });
    if (itemsToWrite.length === 0) return;

    const byId = new Map<string, AlbumItem>(previousAlbum.map((i) => [i.id, i]));
    itemsToWrite.forEach((item) => byId.set(item.id, item));
    const optimisticNext = dedupeAlbumItems(Array.from(byId.values()));
    setAlbumItemsSynced(optimisticNext);
    beginSyncOp();
    try {
      await saveAlbumItemsBatch(itemsToWrite);
      itemsToWrite.forEach((i) => persistedAlbumIdsRef.current.add(i.id));
      endSyncOp(true);
      scheduleGitHubAutoSync('album_batch_save', { albumItems: optimisticNext });
    } catch (err: any) {
      setAlbumItemsSynced(previousAlbum);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const reorderAlbumItems = async (orderedItems: AlbumItem[]) => {
    albumMutationVersionRef.current += 1;
    const previousAlbum = albumItemsRef.current;
    const normalized = dedupeAlbumItems(orderedItems).map((item, idx) => ({ ...item, order: idx }));
    const existingIds = new Set<string>(
      persistedAlbumIdsRef.current.size > 0
        ? persistedAlbumIdsRef.current
        : previousAlbum.map((i) => i.id)
    );
    recentlyReorderedAlbumUntilRef.current = Date.now() + 12000;
    setAlbumItemsSynced(normalized);
    beginSyncOp();

    const task = albumOrderQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        // Force atomic single-batch order write so rapid sequential moves never skip unconfirmed Firestore docs
        await saveAlbumItemsOrder(normalized, existingIds, undefined, true);
        normalized.forEach((i) => persistedAlbumIdsRef.current.add(i.id));
      });
    albumOrderQueueRef.current = task;

    try {
      await task;
      recentlyReorderedAlbumUntilRef.current = Date.now() + 3500;
      endSyncOp(true);
      scheduleGitHubAutoSync('album_reorder', { albumItems: normalized });
    } catch (err: any) {
      recentlyReorderedAlbumUntilRef.current = 0;
      setAlbumItemsSynced(previousAlbum);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const removeAlbumItem = async (id: string) => {
    albumMutationVersionRef.current += 1;
    const previousAlbum = albumItemsRef.current;
    recentlyDeletedAlbumIdsRef.current.set(id, Date.now() + 30000);
    const optimisticNext = previousAlbum.filter((a) => a.id !== id);
    setAlbumItemsSynced(optimisticNext);
    beginSyncOp();
    try {
      await deleteAlbumItem(id);
      endSyncOp(true);
      scheduleGitHubAutoSync('album_delete', { albumItems: optimisticNext });
    } catch (err: any) {
      recentlyDeletedAlbumIdsRef.current.delete(id);
      setAlbumItemsSynced(previousAlbum);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const removeAlbumItemsBatch = async (ids: string[]) => {
    if (!ids || ids.length === 0) return;
    albumMutationVersionRef.current += 1;
    const previousAlbum = albumItemsRef.current;
    const idSet = new Set(ids);
    const expiry = Date.now() + 30000;
    ids.forEach((id) => recentlyDeletedAlbumIdsRef.current.set(id, expiry));
    const optimisticNext = previousAlbum.filter((a) => !idSet.has(a.id));
    setAlbumItemsSynced(optimisticNext);
    beginSyncOp();
    try {
      await deleteAlbumItemsBatch(ids);
      endSyncOp(true);
      scheduleGitHubAutoSync('album_batch_delete', { albumItems: optimisticNext });
    } catch (err: any) {
      ids.forEach((id) => recentlyDeletedAlbumIdsRef.current.delete(id));
      setAlbumItemsSynced(previousAlbum);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const submitRSVP = async (
    rsvpInput: Omit<RSVP, 'id' | 'submittedAt'> & {
      id?: string;
      additionalAdultNames?: string[];
      childNames?: string[];
    },
    bypassWhitelist = false,
    eventType: RsvpEventType = 'casamento'
  ): Promise<{ success: boolean; error?: string }> => {
    const additionalAdultNames = Array.isArray(rsvpInput.additionalAdultNames)
      ? rsvpInput.additionalAdultNames.map((n) => String(n || '').trim()).filter(Boolean)
      : [];
    const childNames = Array.isArray(rsvpInput.childNames)
      ? rsvpInput.childNames.map((n) => String(n || '').trim()).filter(Boolean)
      : [];

    const effectiveBypassWhitelist = bypassWhitelist;

    if (!effectiveBypassWhitelist && rsvpInput.ira === 'SIM') {
      const expectedExtraAdults = Math.max(0, Number(rsvpInput.adultos || 1) - 1);
      const expectedChildren = Math.max(0, Number(rsvpInput.criancas || 0));
      if (additionalAdultNames.length < expectedExtraAdults) {
        return {
          success: false,
          error: 'Por favor, informe o nome de cada adulto acompanhante antes de confirmar.',
        };
      }
      if (childNames.length < expectedChildren) {
        return {
          success: false,
          error: 'Por favor, informe o nome de cada criança antes de confirmar.',
        };
      }
    }

    // Enforce flexible guest whitelist validation whenever Whitelist is enabled for the specific event
    const isWhitelistActive =
      eventType === 'cha_panela'
        ? settingsRef.current.whitelistChaPanelaEnabled !== false
        : eventType === 'cha_lingerie'
          ? settingsRef.current.whitelistChaLingerieEnabled !== false
          : settingsRef.current.whitelistEnabled !== false && settingsRef.current.useWhitelist !== false;

    if (!effectiveBypassWhitelist && isWhitelistActive) {
      let activeWhitelist: string[] = [];
      if (eventType === 'cha_panela') {
        activeWhitelist = whitelistChaPanelaRef.current.filter((n) => String(n || '').trim().length > 0);
        if (activeWhitelist.length === 0) {
          try {
            const remoteList = await getEventWhitelistNames('cha_panela');
            if (remoteList.length > 0) {
              activeWhitelist = remoteList;
              setWhitelistChaPanelaSynced(remoteList);
            }
          } catch {
            // fallback handled below
          }
        }
        if (activeWhitelist.length === 0) {
          activeWhitelist = whitelistRef.current.filter((n) => String(n || '').trim().length > 0);
        }
        if (activeWhitelist.length === 0) {
          activeWhitelist = PRESET_WHITELIST_GUESTS.map((g) => g.name);
        }
      } else if (eventType === 'cha_lingerie') {
        activeWhitelist = whitelistChaLingerieRef.current.filter((n) => String(n || '').trim().length > 0);
        if (activeWhitelist.length === 0) {
          try {
            const remoteList = await getEventWhitelistNames('cha_lingerie');
            if (remoteList.length > 0) {
              activeWhitelist = remoteList;
              setWhitelistChaLingerieSynced(remoteList);
            }
          } catch {
            // fallback handled below
          }
        }
        if (activeWhitelist.length === 0) {
          const baseWedding =
            whitelistRef.current.length > 0
              ? whitelistRef.current
              : PRESET_WHITELIST_GUESTS.map((g) => g.name);
          const baseProfiles =
            whitelistProfilesDocRef.current.profiles.length > 0
              ? whitelistProfilesDocRef.current.profiles
              : PRESET_WHITELIST_GUESTS;
          activeWhitelist = deriveAdultWomenWhitelist(baseWedding, baseProfiles);
        }
      } else {
        activeWhitelist = whitelistRef.current.filter((n) => String(n || '').trim().length > 0);
        if (activeWhitelist.length === 0) {
          try {
            const remoteWhitelist = await getUnifiedWhitelist();
            if (remoteWhitelist.length > 0) {
              activeWhitelist = remoteWhitelist;
              setWhitelistSynced(remoteWhitelist);
            }
          } catch {
            // fallback handled below
          }
        }
        if (activeWhitelist.length === 0) {
          activeWhitelist = PRESET_WHITELIST_GUESTS.map((g) => g.name);
        }
      }

      const peopleToVerify: RsvpWhitelistPerson[] = [
        { roleLabel: 'Convidado principal', name: rsvpInput.nome },
      ];
      if (rsvpInput.ira === 'SIM') {
        additionalAdultNames.forEach((name, idx) => {
          peopleToVerify.push({ roleLabel: `Adulto ${idx + 2}`, name });
        });
        childNames.forEach((name, idx) => {
          peopleToVerify.push({ roleLabel: `Criança ${idx + 1}`, name });
        });
      }

      const eventListLabel =
        eventType === 'cha_panela'
          ? 'do Chá de Panela'
          : eventType === 'cha_lingerie'
            ? 'do Chá de Lingerie'
            : 'do Casamento';

      const validation = validatePeopleAgainstWhitelist(peopleToVerify, activeWhitelist);
      if (!validation.valid) {
        const missingList = validation.unmatched
          .map((p) => `"${p.name}" (${p.roleLabel})`)
          .join(', ');
        return {
          success: false,
          error:
            validation.unmatched.length === 1
              ? `Não foi possível concluir a confirmação de presença porque o nome "${validation.unmatched[0].name}" (${validation.unmatched[0].roleLabel}) não consta na lista de convidados ${eventListLabel}. Confira a grafia ou entre em contato com os noivos.`
              : `Não foi possível concluir a confirmação de presença porque os seguintes nomes não constam na lista de convidados ${eventListLabel}: ${missingList}. Confira a grafia ou entre em contato com os noivos.`,
        };
      }
    }

    const companionNotes: string[] = [];
    if (rsvpInput.ira === 'SIM') {
      if (additionalAdultNames.length > 0) {
        companionNotes.push(`Adultos adicionais: ${additionalAdultNames.join(', ')}`);
      }
      if (childNames.length > 0) {
        companionNotes.push(`Crianças: ${childNames.join(', ')}`);
      }
    }
    const baseObservacoes = String(rsvpInput.observacoes || '').trim();
    const combinedObservacoes = [companionNotes.join(' | '), baseObservacoes]
      .filter(Boolean)
      .join(' — ')
      .slice(0, 1000);

    const rsvpPayload: Omit<RSVP, 'id' | 'submittedAt'> & { id?: string } = {
      ...(rsvpInput.id ? { id: rsvpInput.id } : {}),
      nome: rsvpInput.nome.trim(),
      ira: rsvpInput.ira,
      adultos: Math.max(0, Number(rsvpInput.adultos ?? 0)),
      criancas: Math.max(0, Number(rsvpInput.criancas ?? 0)),
      telefone: String(rsvpInput.telefone || '').trim(),
      observacoes: combinedObservacoes,
    };

    try {
      const saved = await saveEventRSVP(eventType, rsvpPayload);
      if (eventType === 'cha_panela') {
        setRsvpsChaPanelaSynced([saved, ...rsvpsChaPanelaRef.current.filter((r) => r.id !== saved.id)]);
      } else if (eventType === 'cha_lingerie') {
        setRsvpsChaLingerieSynced([saved, ...rsvpsChaLingerieRef.current.filter((r) => r.id !== saved.id)]);
      } else {
        setRsvpsSynced([saved, ...rsvpsRef.current.filter((r) => r.id !== saved.id)]);
      }
      return { success: true };
    } catch (e: any) {
      const code = e?.code ? `[${e.code}] ` : '';
      return {
        success: false,
        error: `${code}${e?.message || 'Erro ao salvar confirmação no banco de dados.'}`,
      };
    }
  };

  const updateRSVPItem = async (rsvp: RSVP, eventType: RsvpEventType = 'casamento') => {
    const getRef = () =>
      eventType === 'cha_panela'
        ? rsvpsChaPanelaRef.current
        : eventType === 'cha_lingerie'
          ? rsvpsChaLingerieRef.current
          : rsvpsRef.current;
    const setSynced = (next: RSVP[]) => {
      if (eventType === 'cha_panela') setRsvpsChaPanelaSynced(next);
      else if (eventType === 'cha_lingerie') setRsvpsChaLingerieSynced(next);
      else setRsvpsSynced(next);
    };
    const previous = getRef();
    const optimistic = previous.some((r) => r.id === rsvp.id)
      ? previous.map((r) => (r.id === rsvp.id ? rsvp : r))
      : [...previous, rsvp];
    setSynced(optimistic);
    beginSyncOp();
    try {
      const saved = await updateEventRSVP(eventType, rsvp);
      setSynced(optimistic.map((r) => (r.id === saved.id ? saved : r)));
      endSyncOp(true);
    } catch (err: any) {
      setSynced(previous);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      const wrapped: any = new Error(message);
      if (err?.code) wrapped.code = err.code;
      throw wrapped;
    }
  };

  const extractPersonalNoteFromRsvpObservacoes = (observacoes?: string): string => {
    const raw = String(observacoes || '').trim();
    if (!raw) return '';
    const parts = raw.split('—').map((p) => p.trim()).filter(Boolean);
    const nonMetaParts = parts.filter((part) => {
      const lower = part.toLowerCase();
      if (lower.startsWith('adultos adicionais:') || lower.startsWith('crianças:')) return false;
      if (
        lower === 'confirmado (lista inicial)' ||
        lower === 'cadastro manual adm' ||
        lower === 'criança (cadastro manual)'
      ) {
        return false;
      }
      return true;
    });
    return nonMetaParts.join(' — ').trim();
  };

  const preserveRsvpNoteInGuestbook = async (rsvp: Pick<RSVP, 'nome' | 'observacoes'>) => {
    const personalNote = extractPersonalNoteFromRsvpObservacoes(rsvp.observacoes);
    const guestName = String(rsvp.nome || '').trim();
    if (!guestName || !personalNote || isTestJaciariaName(guestName)) return;

    const normName = normalizeNameString(guestName);
    const normNote = personalNote.toLowerCase();
    const alreadyExists = messagesRef.current.some(
      (m) =>
        normalizeNameString(m.name) === normName &&
        m.content.trim().toLowerCase() === normNote
    );
    if (alreadyExists) return;

    try {
      const savedMsg = await submitGuestbookMessage(guestName, personalNote);
      setMessagesSynced((prev) => [savedMsg, ...prev.filter((m) => m.id !== savedMsg.id)]);
    } catch {
      // Never block RSVP flow if guestbook mirror write fails
    }
  };

  const removeRSVP = async (id: string, eventType: RsvpEventType = 'casamento') => {
    const getRef = () =>
      eventType === 'cha_panela'
        ? rsvpsChaPanelaRef.current
        : eventType === 'cha_lingerie'
          ? rsvpsChaLingerieRef.current
          : rsvpsRef.current;
    const setSynced = (next: RSVP[]) => {
      if (eventType === 'cha_panela') setRsvpsChaPanelaSynced(next);
      else if (eventType === 'cha_lingerie') setRsvpsChaLingerieSynced(next);
      else setRsvpsSynced(next);
    };
    const previous = getRef();
    const target = previous.find((r) => r.id === id);
    if (target && eventType === 'casamento') {
      await preserveRsvpNoteInGuestbook(target);
    }
    setSynced(previous.filter((r) => r.id !== id));
    beginSyncOp();
    try {
      await deleteEventRSVP(eventType, id);
      endSyncOp(true);
    } catch (err: any) {
      setSynced(previous);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      const wrapped: any = new Error(message);
      if (err?.code) wrapped.code = err.code;
      throw wrapped;
    }
  };

  const addOrUpdateSupplier = async (supplier: Supplier) => {
    const previous = suppliersRef.current;
    const exists = previous.some((s) => s.id === supplier.id);
    const optimistic = exists
      ? previous.map((s) => (s.id === supplier.id ? supplier : s))
      : [...previous, supplier];
    setSuppliersSynced(optimistic);
    beginSyncOp();
    try {
      const saved = await saveSupplier(supplier);
      setSuppliersSynced(
        optimistic.map((s) => (s.id === saved.id ? saved : s))
      );
      endSyncOp(true);
    } catch (err: any) {
      setSuppliersSynced(previous);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const removeSupplier = async (id: string) => {
    const previous = suppliersRef.current;
    setSuppliersSynced(previous.filter((s) => s.id !== id));
    beginSyncOp();
    try {
      await deleteSupplier(id);
      endSyncOp(true);
    } catch (err: any) {
      setSuppliersSynced(previous);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const submitMessage = async (payload: { name: string; content: string } | string, contentArg?: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const name = typeof payload === 'string' ? payload : payload.name;
      const content = typeof payload === 'string' ? (contentArg || '') : payload.content;
      const saved = await submitGuestbookMessage(name, content);
      setMessagesSynced(prev => [saved, ...prev]);
      return { success: true };
    } catch (e: any) {
      return {
        success: false,
        error: e?.message || "Erro ao salvar mensagem no banco de dados."
      };
    }
  };

  const removeMessage = async (id: string) => {
    const previous = messagesRef.current;
    setMessagesSynced((prev) => prev.filter((m) => m.id !== id));
    beginSyncOp();
    try {
      await deleteGuestbookMessage(id);
      endSyncOp(true);
    } catch (err: any) {
      setMessagesSynced(previous);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const toggleMessageApproval = async (id: string, approved: boolean, adminReply?: string) => {
    const previous = messagesRef.current;
    setMessagesSynced((prev) =>
      prev.map((m) =>
        m.id === id
          ? { ...m, approved, ...(adminReply !== undefined ? { adminReply } : {}) }
          : m
      )
    );
    beginSyncOp();
    try {
      await updateGuestbookMessageStatus(id, approved, adminReply);
      endSyncOp(true);
    } catch (err: any) {
      setMessages(previous);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const syncProfilesWithNames = async (
    nextNames: string[],
    customProfilesOverride?: WhitelistGuestProfile[]
  ) => {
    const currentDoc = whitelistProfilesDocRef.current;
    const baseList = customProfilesOverride || currentDoc.profiles;
    const byNorm = new Map<string, WhitelistGuestProfile>();
    baseList.forEach((p) => {
      const norm = normalizeNameString(p.name);
      if (norm) byNorm.set(norm, p);
    });
    const presetMap = new Map(
      PRESET_WHITELIST_GUESTS.map((p) => [normalizeNameString(p.name), p])
    );

    const nextProfiles: WhitelistGuestProfile[] = nextNames.map((name) => {
      const norm = normalizeNameString(name);
      const prev = byNorm.get(norm);
      const preset = presetMap.get(norm);
      return {
        name,
        category: prev?.category || preset?.category || 'adult',
        phone: prev?.phone || '',
      };
    });

    const savedDoc = await saveWhitelistProfiles({
      profiles: nextProfiles,
      seededPresetGuestsV1: currentDoc.seededPresetGuestsV1 ?? true,
    });
    setWhitelistProfilesDocSynced(savedDoc);
    return savedDoc;
  };

  const syncSecondaryWhitelistsFromWedding = async (
    weddingNames: string[],
    weddingProfiles: WhitelistGuestProfile[],
    options?: {
      forceLingerieSeed?: boolean;
      currentPanelaNames?: string[];
      currentPanelaProfiles?: WhitelistProfilesDoc;
      currentLingerieNames?: string[];
      currentLingerieProfiles?: WhitelistProfilesDoc;
    }
  ) => {
    const cleanWeddingNames = Array.from(
      new Set(weddingNames.map((n) => String(n || '').trim()).filter(Boolean))
    );
    const weddingProfMap = new Map<string, WhitelistGuestProfile>();
    weddingProfiles.forEach((p) => {
      const norm = normalizeNameString(p.name);
      if (norm) weddingProfMap.set(norm, p);
    });

    // 1. Chá de Panela: manter exatamente a mesma lista de convidados/whitelist do casamento
    const existingPanelaNames = options?.currentPanelaNames ?? whitelistChaPanelaRef.current;
    const existingPanelaProfiles = options?.currentPanelaProfiles ?? whitelistChaPanelaProfilesDocRef.current;
    const panelaProfMap = new Map<string, WhitelistGuestProfile>();
    existingPanelaProfiles.profiles.forEach((p) => {
      const norm = normalizeNameString(p.name);
      if (norm) panelaProfMap.set(norm, p);
    });

    const nextPanelaProfiles: WhitelistGuestProfile[] = cleanWeddingNames.map((name) => {
      const norm = normalizeNameString(name);
      const wProf = weddingProfMap.get(norm);
      const pProf = panelaProfMap.get(norm);
      return {
        name,
        category: wProf?.category || pProf?.category || 'adult',
        phone: (wProf?.phone || pProf?.phone || '').trim(),
      };
    });

    const panelaDiffers =
      existingPanelaNames.length !== cleanWeddingNames.length ||
      existingPanelaNames.some((n, idx) => normalizeNameString(n) !== normalizeNameString(cleanWeddingNames[idx] || ''));

    if (panelaDiffers || existingPanelaNames.length === 0) {
      setWhitelistChaPanelaSynced(cleanWeddingNames);
      setWhitelistChaPanelaProfilesDocSynced({ profiles: nextPanelaProfiles, seededPresetGuestsV1: true });
      await saveEventWhitelistNames('cha_panela', cleanWeddingNames);
      const savedPanela = await saveEventWhitelistProfiles('cha_panela', {
        profiles: nextPanelaProfiles,
        seededPresetGuestsV1: true,
      });
      setWhitelistChaPanelaProfilesDocSynced(savedPanela);
    }

    // 2. Chá de Lingerie: preencher automaticamente com todas as mulheres adultas (sem crianças/homens)
    const existingLingerieNames = options?.currentLingerieNames ?? whitelistChaLingerieRef.current;
    const existingLingerieProfiles = options?.currentLingerieProfiles ?? whitelistChaLingerieProfilesDocRef.current;
    const adultWomenFromWedding = deriveAdultWomenWhitelist(cleanWeddingNames, weddingProfiles);

    if (options?.forceLingerieSeed || !existingLingerieProfiles.seededPresetGuestsV1 || existingLingerieNames.length === 0) {
      const lingerieProfMap = new Map<string, WhitelistGuestProfile>();
      existingLingerieProfiles.profiles.forEach((p) => {
        const norm = normalizeNameString(p.name);
        if (norm) lingerieProfMap.set(norm, p);
      });
      const nextLingerieProfiles: WhitelistGuestProfile[] = adultWomenFromWedding.map((name) => {
        const norm = normalizeNameString(name);
        const wProf = weddingProfMap.get(norm);
        const lProf = lingerieProfMap.get(norm);
        return {
          name,
          category: 'adult',
          phone: (lProf?.phone || wProf?.phone || '').trim(),
        };
      });
      setWhitelistChaLingerieSynced(adultWomenFromWedding);
      setWhitelistChaLingerieProfilesDocSynced({ profiles: nextLingerieProfiles, seededPresetGuestsV1: true });
      await saveEventWhitelistNames('cha_lingerie', adultWomenFromWedding);
      const savedLingerie = await saveEventWhitelistProfiles('cha_lingerie', {
        profiles: nextLingerieProfiles,
        seededPresetGuestsV1: true,
      });
      setWhitelistChaLingerieProfilesDocSynced(savedLingerie);
    }
  };

  const updateWhitelist = async (names: string[]) => {
    const cleanedNames = Array.from(
      new Set(names.map((n) => String(n || '').trim()).filter(Boolean))
    );
    const previous = whitelistRef.current;
    setWhitelistSynced(cleanedNames);
    beginSyncOp();
    try {
      await saveWhitelistNames(cleanedNames);
      const savedDoc = await syncProfilesWithNames(cleanedNames);
      await syncSecondaryWhitelistsFromWedding(cleanedNames, savedDoc.profiles);
      endSyncOp(true);
      scheduleGitHubAutoSync('whitelist_update', { whitelist: cleanedNames });
    } catch (err: any) {
      setWhitelistSynced(previous);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const addWhitelistEntry = async (
    rawName: string,
    category: WhitelistGuestCategory = 'adult',
    phone = ''
  ) => {
    const trimmed = String(rawName || '').trim();
    if (!trimmed) return;
    const norm = normalizeNameString(trimmed);
    const currentNames = whitelistRef.current;
    const existsIdx = currentNames.findIndex((n) => normalizeNameString(n) === norm);
    const nextNames =
      existsIdx >= 0
        ? currentNames.map((n, i) => (i === existsIdx ? trimmed : n))
        : [...currentNames, trimmed];

    const currentDoc = whitelistProfilesDocRef.current;
    const nextProfilesBase = currentDoc.profiles.filter(
      (p) => normalizeNameString(p.name) !== norm
    );
    nextProfilesBase.push({
      name: trimmed,
      category,
      phone: phone.trim(),
    });

    const previousNames = currentNames;
    const previousProfiles = currentDoc;
    setWhitelistSynced(nextNames);
    beginSyncOp();
    try {
      await saveWhitelistNames(nextNames);
      const savedDoc = await syncProfilesWithNames(nextNames, nextProfilesBase);
      await syncSecondaryWhitelistsFromWedding(nextNames, savedDoc.profiles);
      if (isAdultWomanGuest(trimmed, category)) {
        const curLing = whitelistChaLingerieRef.current;
        if (!curLing.some((n) => normalizeNameString(n) === norm)) {
          const nextLingNames = [...curLing, trimmed];
          const nextLingProfs = [
            ...whitelistChaLingerieProfilesDocRef.current.profiles.filter(
              (p) => normalizeNameString(p.name) !== norm
            ),
            { name: trimmed, category: 'adult' as WhitelistGuestCategory, phone: phone.trim() },
          ];
          setWhitelistChaLingerieSynced(nextLingNames);
          setWhitelistChaLingerieProfilesDocSynced({ profiles: nextLingProfs, seededPresetGuestsV1: true });
          await saveEventWhitelistNames('cha_lingerie', nextLingNames);
          await saveEventWhitelistProfiles('cha_lingerie', { profiles: nextLingProfs, seededPresetGuestsV1: true });
        }
      }
      endSyncOp(true);
      scheduleGitHubAutoSync('whitelist_add', { whitelist: nextNames });
    } catch (err: any) {
      setWhitelistSynced(previousNames);
      setWhitelistProfilesDocSynced(previousProfiles);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const removeWhitelistEntry = async (rawName: string) => {
    const norm = normalizeNameString(rawName);
    const previousNames = whitelistRef.current;
    const previousProfiles = whitelistProfilesDocRef.current;
    const nextNames = previousNames.filter((n) => normalizeNameString(n) !== norm);
    const nextProfiles = previousProfiles.profiles.filter(
      (p) => normalizeNameString(p.name) !== norm
    );
    setWhitelistSynced(nextNames);
    beginSyncOp();
    try {
      await saveWhitelistNames(nextNames);
      const savedDoc = await syncProfilesWithNames(nextNames, nextProfiles);
      await syncSecondaryWhitelistsFromWedding(nextNames, savedDoc.profiles);
      if (whitelistChaLingerieRef.current.some((n) => normalizeNameString(n) === norm)) {
        const nextLingNames = whitelistChaLingerieRef.current.filter((n) => normalizeNameString(n) !== norm);
        const nextLingProfs = whitelistChaLingerieProfilesDocRef.current.profiles.filter(
          (p) => normalizeNameString(p.name) !== norm
        );
        setWhitelistChaLingerieSynced(nextLingNames);
        setWhitelistChaLingerieProfilesDocSynced({ profiles: nextLingProfs, seededPresetGuestsV1: true });
        await saveEventWhitelistNames('cha_lingerie', nextLingNames);
        await saveEventWhitelistProfiles('cha_lingerie', { profiles: nextLingProfs, seededPresetGuestsV1: true });
      }
      endSyncOp(true);
      scheduleGitHubAutoSync('whitelist_remove', { whitelist: nextNames });
    } catch (err: any) {
      setWhitelistSynced(previousNames);
      setWhitelistProfilesDocSynced(previousProfiles);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const renameWhitelistEntry = async (oldName: string, newName: string) => {
    const trimmedNew = String(newName || '').trim();
    if (!trimmedNew) return;
    const oldNorm = normalizeNameString(oldName);
    const previousNames = whitelistRef.current;
    const previousProfiles = whitelistProfilesDocRef.current;

    const nextNames: string[] = Array.from(
      new Set<string>(
        previousNames.map((n: string) => (normalizeNameString(n) === oldNorm ? trimmedNew : n))
      )
    );
    const oldProfile = previousProfiles.profiles.find(
      (p) => normalizeNameString(p.name) === oldNorm
    );
    const filteredProfiles = previousProfiles.profiles.filter(
      (p) =>
        normalizeNameString(p.name) !== oldNorm &&
        normalizeNameString(p.name) !== normalizeNameString(trimmedNew)
    );
    filteredProfiles.push({
      name: trimmedNew,
      category: oldProfile?.category || 'adult',
      phone: oldProfile?.phone || '',
    });

    setWhitelistSynced(nextNames);
    beginSyncOp();
    try {
      await saveWhitelistNames(nextNames);
      const savedDoc = await syncProfilesWithNames(nextNames, filteredProfiles);
      await syncSecondaryWhitelistsFromWedding(nextNames, savedDoc.profiles);
      if (whitelistChaLingerieRef.current.some((n) => normalizeNameString(n) === oldNorm)) {
        const shouldKeep = isAdultWomanGuest(trimmedNew, oldProfile?.category || 'adult');
        const nextLingNames = shouldKeep
          ? Array.from(
              new Set(
                whitelistChaLingerieRef.current.map((n) =>
                  normalizeNameString(n) === oldNorm ? trimmedNew : n
                )
              )
            )
          : whitelistChaLingerieRef.current.filter((n) => normalizeNameString(n) !== oldNorm);
        const nextLingProfs = whitelistChaLingerieProfilesDocRef.current.profiles.filter(
          (p) =>
            normalizeNameString(p.name) !== oldNorm &&
            normalizeNameString(p.name) !== normalizeNameString(trimmedNew)
        );
        if (shouldKeep) {
          nextLingProfs.push({
            name: trimmedNew,
            category: 'adult',
            phone: oldProfile?.phone || '',
          });
        }
        setWhitelistChaLingerieSynced(nextLingNames);
        setWhitelistChaLingerieProfilesDocSynced({ profiles: nextLingProfs, seededPresetGuestsV1: true });
        await saveEventWhitelistNames('cha_lingerie', nextLingNames);
        await saveEventWhitelistProfiles('cha_lingerie', { profiles: nextLingProfs, seededPresetGuestsV1: true });
      }
      endSyncOp(true);
      scheduleGitHubAutoSync('whitelist_rename', { whitelist: nextNames });
    } catch (err: any) {
      setWhitelistSynced(previousNames);
      setWhitelistProfilesDocSynced(previousProfiles);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const updateWhitelistGuestProfile = async (
    name: string,
    patch: Partial<WhitelistGuestProfile>
  ) => {
    const norm = normalizeNameString(name);
    if (!norm) return;
    const currentDoc = whitelistProfilesDocRef.current;
    const existing = currentDoc.profiles.find(
      (p) => normalizeNameString(p.name) === norm
    );
    const presetMatch = PRESET_WHITELIST_GUESTS.find(
      (p) => normalizeNameString(p.name) === norm
    );
    const updatedProfile: WhitelistGuestProfile = {
      name: (patch.name ?? existing?.name ?? name).trim(),
      category: patch.category ?? existing?.category ?? presetMatch?.category ?? 'adult',
      phone: (patch.phone !== undefined ? patch.phone : existing?.phone || '').trim(),
    };

    const nextProfiles = existing
      ? currentDoc.profiles.map((p) =>
          normalizeNameString(p.name) === norm ? updatedProfile : p
        )
      : [...currentDoc.profiles, updatedProfile];

    const nextDoc: WhitelistProfilesDoc = {
      profiles: nextProfiles,
      seededPresetGuestsV1: currentDoc.seededPresetGuestsV1 ?? true,
    };

    setWhitelistProfilesDocSynced(nextDoc);
    beginSyncOp();
    try {
      const saved = await saveWhitelistProfiles(nextDoc);
      setWhitelistProfilesDocSynced(saved);
      await syncSecondaryWhitelistsFromWedding(whitelistRef.current, saved.profiles);
      if (updatedProfile.category === 'child') {
        if (whitelistChaLingerieRef.current.some((n) => normalizeNameString(n) === norm)) {
          const nextLingNames = whitelistChaLingerieRef.current.filter((n) => normalizeNameString(n) !== norm);
          const nextLingProfs = whitelistChaLingerieProfilesDocRef.current.profiles.filter(
            (p) => normalizeNameString(p.name) !== norm
          );
          setWhitelistChaLingerieSynced(nextLingNames);
          setWhitelistChaLingerieProfilesDocSynced({ profiles: nextLingProfs, seededPresetGuestsV1: true });
          await saveEventWhitelistNames('cha_lingerie', nextLingNames);
          await saveEventWhitelistProfiles('cha_lingerie', { profiles: nextLingProfs, seededPresetGuestsV1: true });
        }
      }
      endSyncOp(true);
    } catch (err: any) {
      setWhitelistProfilesDocSynced(currentDoc);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const getEventWhitelistState = (eventType: RsvpEventType) => {
    if (eventType === 'cha_panela') {
      return {
        namesRef: whitelistChaPanelaRef,
        profilesDocRef: whitelistChaPanelaProfilesDocRef,
        setNames: setWhitelistChaPanelaSynced,
        setProfilesDoc: setWhitelistChaPanelaProfilesDocSynced,
      };
    }
    if (eventType === 'cha_lingerie') {
      return {
        namesRef: whitelistChaLingerieRef,
        profilesDocRef: whitelistChaLingerieProfilesDocRef,
        setNames: setWhitelistChaLingerieSynced,
        setProfilesDoc: setWhitelistChaLingerieProfilesDocSynced,
      };
    }
    return {
      namesRef: whitelistRef,
      profilesDocRef: whitelistProfilesDocRef,
      setNames: setWhitelistSynced,
      setProfilesDoc: setWhitelistProfilesDocSynced,
    };
  };

  const updateEventWhitelist = async (eventType: RsvpEventType, names: string[]) => {
    if (eventType === 'casamento') {
      await updateWhitelist(names);
      return;
    }
    const { namesRef, profilesDocRef, setNames, setProfilesDoc } = getEventWhitelistState(eventType);
    const cleanedNames = Array.from(
      new Set(names.map((n) => String(n || '').trim()).filter(Boolean))
    );
    const previousNames = namesRef.current;
    const previousProfiles = profilesDocRef.current;
    const byNorm = new Map<string, WhitelistGuestProfile>();
    previousProfiles.profiles.forEach((p) => {
      const norm = normalizeNameString(p.name);
      if (norm) byNorm.set(norm, p);
    });
    const nextProfiles: WhitelistGuestProfile[] = cleanedNames.map((name) => {
      const prev = byNorm.get(normalizeNameString(name));
      return {
        name,
        category: prev?.category || 'adult',
        phone: prev?.phone || '',
      };
    });

    setNames(cleanedNames);
    setProfilesDoc({ profiles: nextProfiles });
    beginSyncOp();
    try {
      await saveEventWhitelistNames(eventType, cleanedNames);
      const savedDoc = await saveEventWhitelistProfiles(eventType, { profiles: nextProfiles });
      setProfilesDoc(savedDoc);
      endSyncOp(true);
    } catch (err: any) {
      setNames(previousNames);
      setProfilesDoc(previousProfiles);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const addEventWhitelistEntry = async (
    eventType: RsvpEventType,
    rawName: string,
    category: WhitelistGuestCategory = 'adult',
    phone = ''
  ) => {
    if (eventType === 'casamento') {
      await addWhitelistEntry(rawName, category, phone);
      return;
    }
    const trimmed = String(rawName || '').trim();
    if (!trimmed) return;
    const { namesRef, profilesDocRef, setNames, setProfilesDoc } = getEventWhitelistState(eventType);
    const norm = normalizeNameString(trimmed);
    const previousNames = namesRef.current;
    const previousProfiles = profilesDocRef.current;

    const existsIdx = previousNames.findIndex((n) => normalizeNameString(n) === norm);
    const nextNames =
      existsIdx >= 0
        ? previousNames.map((n, i) => (i === existsIdx ? trimmed : n))
        : [...previousNames, trimmed];

    const filteredProfiles = previousProfiles.profiles.filter(
      (p) => normalizeNameString(p.name) !== norm
    );
    filteredProfiles.push({ name: trimmed, category, phone: phone.trim() });

    setNames(nextNames);
    setProfilesDoc({ profiles: filteredProfiles });
    beginSyncOp();
    try {
      await saveEventWhitelistNames(eventType, nextNames);
      const savedDoc = await saveEventWhitelistProfiles(eventType, { profiles: filteredProfiles });
      setProfilesDoc(savedDoc);
      endSyncOp(true);
    } catch (err: any) {
      setNames(previousNames);
      setProfilesDoc(previousProfiles);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const removeEventWhitelistEntry = async (eventType: RsvpEventType, rawName: string) => {
    if (eventType === 'casamento') {
      await removeWhitelistEntry(rawName);
      return;
    }
    const norm = normalizeNameString(rawName);
    const { namesRef, profilesDocRef, setNames, setProfilesDoc } = getEventWhitelistState(eventType);
    const previousNames = namesRef.current;
    const previousProfiles = profilesDocRef.current;
    const nextNames = previousNames.filter((n) => normalizeNameString(n) !== norm);
    const nextProfiles = previousProfiles.profiles.filter(
      (p) => normalizeNameString(p.name) !== norm
    );

    setNames(nextNames);
    setProfilesDoc({ profiles: nextProfiles });
    beginSyncOp();
    try {
      await saveEventWhitelistNames(eventType, nextNames);
      const savedDoc = await saveEventWhitelistProfiles(eventType, { profiles: nextProfiles });
      setProfilesDoc(savedDoc);
      endSyncOp(true);
    } catch (err: any) {
      setNames(previousNames);
      setProfilesDoc(previousProfiles);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const renameEventWhitelistEntry = async (
    eventType: RsvpEventType,
    oldName: string,
    newName: string
  ) => {
    if (eventType === 'casamento') {
      await renameWhitelistEntry(oldName, newName);
      return;
    }
    const trimmedNew = String(newName || '').trim();
    if (!trimmedNew) return;
    const oldNorm = normalizeNameString(oldName);
    const { namesRef, profilesDocRef, setNames, setProfilesDoc } = getEventWhitelistState(eventType);
    const previousNames = namesRef.current;
    const previousProfiles = profilesDocRef.current;

    const nextNames = Array.from(
      new Set<string>(
        previousNames.map((n) => (normalizeNameString(n) === oldNorm ? trimmedNew : n))
      )
    );
    const oldProfile = previousProfiles.profiles.find(
      (p) => normalizeNameString(p.name) === oldNorm
    );
    const filteredProfiles = previousProfiles.profiles.filter(
      (p) =>
        normalizeNameString(p.name) !== oldNorm &&
        normalizeNameString(p.name) !== normalizeNameString(trimmedNew)
    );
    filteredProfiles.push({
      name: trimmedNew,
      category: oldProfile?.category || 'adult',
      phone: oldProfile?.phone || '',
    });

    setNames(nextNames);
    setProfilesDoc({ profiles: filteredProfiles });
    beginSyncOp();
    try {
      await saveEventWhitelistNames(eventType, nextNames);
      const savedDoc = await saveEventWhitelistProfiles(eventType, { profiles: filteredProfiles });
      setProfilesDoc(savedDoc);
      endSyncOp(true);
    } catch (err: any) {
      setNames(previousNames);
      setProfilesDoc(previousProfiles);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const updateEventWhitelistGuestProfile = async (
    eventType: RsvpEventType,
    name: string,
    patch: Partial<WhitelistGuestProfile>
  ) => {
    if (eventType === 'casamento') {
      await updateWhitelistGuestProfile(name, patch);
      return;
    }
    const norm = normalizeNameString(name);
    if (!norm) return;
    const { profilesDocRef, setProfilesDoc } = getEventWhitelistState(eventType);
    const currentDoc = profilesDocRef.current;
    const existing = currentDoc.profiles.find(
      (p) => normalizeNameString(p.name) === norm
    );
    const updatedProfile: WhitelistGuestProfile = {
      name: (patch.name ?? existing?.name ?? name).trim(),
      category: patch.category ?? existing?.category ?? 'adult',
      phone: (patch.phone !== undefined ? patch.phone : existing?.phone || '').trim(),
    };
    const nextProfiles = existing
      ? currentDoc.profiles.map((p) =>
          normalizeNameString(p.name) === norm ? updatedProfile : p
        )
      : [...currentDoc.profiles, updatedProfile];

    const nextDoc: WhitelistProfilesDoc = { profiles: nextProfiles };
    setProfilesDoc(nextDoc);
    beginSyncOp();
    try {
      const saved = await saveEventWhitelistProfiles(eventType, nextDoc);
      setProfilesDoc(saved);
      endSyncOp(true);
    } catch (err: any) {
      setProfilesDoc(currentDoc);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const copyWeddingWhitelistToChaPanela = async (): Promise<number> => {
    const weddingNames = whitelistRef.current.filter((n) => String(n || '').trim().length > 0);
    if (weddingNames.length === 0) return 0;

    const weddingProfilesMap = new Map<string, WhitelistGuestProfile>();
    whitelistProfilesDocRef.current.profiles.forEach((p) => {
      const norm = normalizeNameString(p.name);
      if (norm) weddingProfilesMap.set(norm, p);
    });

    const existingPanelaNames = whitelistChaPanelaRef.current;
    const existingNormSet = new Set(existingPanelaNames.map((n) => normalizeNameString(n)));
    const mergedNames = [...existingPanelaNames];
    let addedCount = 0;

    const profileMap = new Map<string, WhitelistGuestProfile>();
    whitelistChaPanelaProfilesDocRef.current.profiles.forEach((p) => {
      const norm = normalizeNameString(p.name);
      if (norm) profileMap.set(norm, p);
    });

    for (const name of weddingNames) {
      const norm = normalizeNameString(name);
      if (!existingNormSet.has(norm)) {
        existingNormSet.add(norm);
        mergedNames.push(name);
        addedCount++;
      }
      if (!profileMap.has(norm)) {
        const wProf = weddingProfilesMap.get(norm);
        profileMap.set(norm, {
          name,
          category: wProf?.category || 'adult',
          phone: wProf?.phone || '',
        });
      }
    }

    const nextProfiles = mergedNames.map((name) => {
      const prof = profileMap.get(normalizeNameString(name));
      return prof || { name, category: 'adult' as WhitelistGuestCategory, phone: '' };
    });

    const prevNames = whitelistChaPanelaRef.current;
    const prevProfiles = whitelistChaPanelaProfilesDocRef.current;
    setWhitelistChaPanelaSynced(mergedNames);
    setWhitelistChaPanelaProfilesDocSynced({ profiles: nextProfiles });
    beginSyncOp();
    try {
      await saveEventWhitelistNames('cha_panela', mergedNames);
      const saved = await saveEventWhitelistProfiles('cha_panela', { profiles: nextProfiles });
      setWhitelistChaPanelaProfilesDocSynced(saved);
      endSyncOp(true);
      return addedCount;
    } catch (err: any) {
      setWhitelistChaPanelaSynced(prevNames);
      setWhitelistChaPanelaProfilesDocSynced(prevProfiles);
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const syncPresetGuestsNow = async (resetStatuses = false) => {
    beginSyncOp();
    try {
      await runPresetWhitelistSeed({
        baseWhitelist: whitelistRef.current,
        baseProfilesDoc: whitelistProfilesDocRef.current,
        baseRsvps: rsvpsRef.current,
        resetStatuses,
      });
      endSyncOp(true);
    } catch (err: any) {
      const message = formatFirestoreErrorForUser(err);
      endSyncOp(false, message);
      throw new Error(message);
    }
  };

  const rescueAttendanceAndWhitelist = async (): Promise<{
    recoveredRsvps: number;
    recoveredWhitelistNames: number;
    sources: string[];
  }> => {
    beginSyncOp();
    try {
      const localRecovered = recoverLegacyAttendanceFromLocalStorage();
      const committedSnapshot = await fetchCommittedStateFallback();

      const [serverRsvps, serverWhitelist, serverProfilesDoc] = await Promise.all([
        getRSVPs().catch(() => rsvpsRef.current),
        getUnifiedWhitelist().catch(() => whitelistRef.current),
        getWhitelistProfiles().catch(() => whitelistProfilesDocRef.current),
      ]);

      const sources = [...localRecovered.sourceKeys];
      if (committedSnapshot?.whitelist && committedSnapshot.whitelist.length > 0) {
        sources.push('public/site-data/wedding-state.json');
      }
      sources.push('Firestore (ai-studio-casamento)');

      const existingRsvpKeys = new Set<string>();
      serverRsvps.forEach((r) => {
        existingRsvpKeys.add(normalizeNameString(r.nome));
        extractGuestNamesFromRsvp(r).forEach((n) => existingRsvpKeys.add(normalizeNameString(n)));
      });

      const mergedRsvps: RSVP[] = [...serverRsvps];
      let recoveredRsvps = 0;

      for (const candidate of localRecovered.rsvps) {
        const key = normalizeNameString(candidate.nome);
        if (!key || existingRsvpKeys.has(key) || isTestJaciariaName(candidate.nome)) continue;
        const saved = await saveRSVP(candidate);
        existingRsvpKeys.add(key);
        mergedRsvps.push(saved);
        recoveredRsvps++;
      }

      // Restore any preset confirmed guests missing from server RSVPs without touching existing records
      const presetMap = new Map(
        PRESET_WHITELIST_GUESTS.map((p) => [normalizeNameString(p.name), p])
      );
      for (const preset of PRESET_WHITELIST_GUESTS.filter((p) => p.initialStatus === 'confirmed')) {
        const key = normalizeNameString(preset.name);
        if (!key || existingRsvpKeys.has(key)) continue;
        const saved = await saveRSVP({
          id: `rsvp_preset_${key.replace(/[^a-z0-9]+/g, '_').slice(0, 60)}`,
          nome: preset.name,
          ira: 'SIM',
          adultos: preset.category === 'adult' ? 1 : 0,
          criancas: preset.category === 'child' ? 1 : 0,
          telefone: '',
          observacoes: 'Resgatado da lista inicial confirmada',
        });
        existingRsvpKeys.add(key);
        mergedRsvps.push(saved);
        recoveredRsvps++;
      }

      const existingNameMap = new Map<string, string>();
      serverWhitelist.forEach((n) => {
        const clean = String(n || '').trim();
        const key = normalizeNameString(clean);
        if (key && !isTestJaciariaName(clean) && !existingNameMap.has(key)) {
          existingNameMap.set(key, clean);
        }
      });
      const initialWhitelistCount = existingNameMap.size;

      const candidateNames = [
        ...localRecovered.whitelistNames,
        ...(Array.isArray(committedSnapshot?.whitelist) ? committedSnapshot.whitelist : []),
        ...PRESET_WHITELIST_GUESTS.map((p) => p.name),
        ...mergedRsvps.map((r) => r.nome),
      ];
      for (const rawName of candidateNames) {
        const clean = String(rawName || '').trim();
        const key = normalizeNameString(clean);
        if (key && !isTestJaciariaName(clean) && !existingNameMap.has(key)) {
          existingNameMap.set(key, clean);
        }
      }

      const mergedNames = Array.from(existingNameMap.values());
      const recoveredWhitelistNames = Math.max(0, mergedNames.length - initialWhitelistCount);

      if (recoveredWhitelistNames > 0 || serverWhitelist.length === 0) {
        await saveWhitelistNames(mergedNames);
        setWhitelistSynced(mergedNames);
      }

      const existingProfileMap = new Map<string, WhitelistGuestProfile>();
      serverProfilesDoc.profiles.forEach((p) => {
        const key = normalizeNameString(p.name);
        if (key && !isTestJaciariaName(p.name)) {
          existingProfileMap.set(key, p);
        }
      });
      let profilesChanged = false;
      for (const localProf of localRecovered.profiles) {
        const key = normalizeNameString(localProf.name);
        if (key && !existingProfileMap.has(key)) {
          existingProfileMap.set(key, localProf);
          profilesChanged = true;
        }
      }
      for (const name of mergedNames) {
        const key = normalizeNameString(name);
        if (key && !existingProfileMap.has(key)) {
          const preset = presetMap.get(key);
          existingProfileMap.set(key, {
            name,
            category: preset?.category || 'adult',
            phone: '',
          });
          profilesChanged = true;
        }
      }

      if (profilesChanged) {
        const savedProfiles = await saveWhitelistProfiles({
          profiles: Array.from(existingProfileMap.values()),
          seededPresetGuestsV1: true,
        });
        setWhitelistProfilesDocSynced(savedProfiles);
      }

      setRsvpsSynced(mergedRsvps);
      scheduleGitHubAutoSync('attendance_whitelist_rescue', { whitelist: mergedNames });
      endSyncOp(true);
      return {
        recoveredRsvps,
        recoveredWhitelistNames,
        sources: Array.from(new Set(sources)),
      };
    } catch (err: any) {
      const code = resolveFirebaseAuthErrorCode(err) || err?.code || '';
      const rawMsg = err?.message || formatFirestoreErrorForUser(err);
      const formatted = code && !rawMsg.includes(code) ? `[${code}] ${rawMsg}` : rawMsg;
      setRsvpsError(formatted);
      endSyncOp(false, formatted);
      const wrapped: any = new Error(formatted);
      if (code) wrapped.code = code;
      throw wrapped;
    }
  };

  // Auth Operations
  const resolveFirebaseAuthErrorCode = (err: any): string => {
    const directCode = String(err?.code || '').trim();
    if (directCode) return directCode;

    const rawText = [
      err?.message,
      err?.customData?._serverResponse,
      err?.customData?.message,
    ]
      .filter(Boolean)
      .join(' ');

    if (/PASSWORD_LOGIN_DISABLED|OPERATION_NOT_ALLOWED|auth\/operation-not-allowed/i.test(rawText)) {
      return 'auth/operation-not-allowed';
    }
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_CREDENTIAL|auth\/invalid-credential/i.test(rawText)) {
      return 'auth/invalid-credential';
    }
    if (/INVALID_PASSWORD|WRONG_PASSWORD|auth\/wrong-password/i.test(rawText)) {
      return 'auth/wrong-password';
    }
    if (/EMAIL_NOT_FOUND|USER_NOT_FOUND|auth\/user-not-found/i.test(rawText)) {
      return 'auth/user-not-found';
    }
    if (/TOO_MANY_ATTEMPTS_TRY_LATER|TOO_MANY_REQUESTS|auth\/too-many-requests/i.test(rawText)) {
      return 'auth/too-many-requests';
    }
    if (/INVALID_EMAIL|auth\/invalid-email/i.test(rawText)) {
      return 'auth/invalid-email';
    }
    if (/USER_DISABLED|auth\/user-disabled/i.test(rawText)) {
      return 'auth/user-disabled';
    }
    if (/UNAUTHORIZED_DOMAIN|auth\/unauthorized-domain/i.test(rawText)) {
      return 'auth/unauthorized-domain';
    }
    return '';
  };

  const makeAuthError = (message: string, code: string, extra?: Record<string, unknown>) => {
    const errObj: any = new Error(message);
    if (code) errObj.code = code;
    if (extra) Object.assign(errObj, extra);
    return errObj;
  };

  const formatFirebaseAuthError = (err: any) => {
    const code = resolveFirebaseAuthErrorCode(err);
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const projectLabel = firebaseProjectId ? `"${firebaseProjectId}"` : 'do aplicativo';

    if (code === 'auth/unauthorized-domain') {
      return makeAuthError(
        `Este domínio (${hostname}) ainda não está autorizado no Firebase Authentication do projeto ${projectLabel}. Adicione "${hostname}" em Authentication → Settings → Authorized domains.`,
        code,
        { unauthorizedDomain: hostname }
      );
    }
    if (code === 'auth/invalid-credential') {
      return makeAuthError(
        `Credenciais inválidas (auth/invalid-credential). Confira se o e-mail e a senha digitados estão corretos e se o usuário está criado em Authentication → Users no projeto ${projectLabel}.`,
        code
      );
    }
    if (code === 'auth/wrong-password') {
      return makeAuthError(
        'Senha incorreta (auth/wrong-password). Confira a senha cadastrada para este e-mail no Firebase Authentication ou entre com o Google.',
        code
      );
    }
    if (code === 'auth/user-not-found') {
      return makeAuthError(
        `Usuário não encontrado (auth/user-not-found). Este e-mail não está cadastrado em Authentication → Users do projeto ${projectLabel} (ou entre com o Google).`,
        code
      );
    }
    if (code === 'auth/too-many-requests') {
      return makeAuthError(
        'Muitas tentativas de login seguidas (auth/too-many-requests). Aguarde alguns minutos antes de tentar novamente ou conecte-se com o Google.',
        code
      );
    }
    if (code === 'auth/operation-not-allowed') {
      return makeAuthError(
        `O Firebase retornou auth/operation-not-allowed para o projeto ${projectLabel}. Confirme no seletor do topo do Firebase Console se você está editando exatamente o projeto ${projectLabel}, ative "E-mail/senha" em Authentication → Sign-in method e clique em Salvar — ou entre direto com o Google.`,
        code
      );
    }
    if (code === 'auth/invalid-email') {
      return makeAuthError('O formato do e-mail digitado não é válido (auth/invalid-email).', code);
    }
    if (code === 'auth/user-disabled') {
      return makeAuthError('Esta conta está desativada no Firebase Console (auth/user-disabled).', code);
    }
    if (code === 'auth/popup-blocked') {
      return makeAuthError(
        `[${code}] O navegador bloqueou a janela de login do Google. Permita pop-ups para este site e tente novamente.`,
        code
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return makeAuthError(
        `[${code}] A janela de login com Google foi fechada antes de concluir a autenticação.`,
        code
      );
    }
    if (code === 'auth/network-request-failed') {
      return makeAuthError('Falha de conexão com o Firebase (auth/network-request-failed). Verifique sua internet e tente novamente.', code);
    }
    const baseMsg = err?.message || 'Erro ao realizar autenticação.';
    const formattedMsg = code && !String(baseMsg).includes(code) ? `[${code}] ${baseMsg}` : baseMsg;
    return makeAuthError(formattedMsg, code);
  };

  const loginWithGoogle = async () => {
    if (isFirebaseEnabled && firebaseAuth) {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        const result = await signInWithPopup(firebaseAuth, provider);
        evaluateAdminStatus(result.user);
        return result.user;
      } catch (err: any) {
        if (err?.code === 'auth/popup-blocked' && typeof window !== 'undefined' && window.self === window.top) {
          await signInWithRedirect(firebaseAuth, provider);
          return null;
        }
        throw formatFirebaseAuthError(err);
      }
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
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !pass) {
      throw new Error('Preencha seu e-mail e sua senha para entrar.');
    }
    if (isFirebaseEnabled && firebaseAuth) {
      try {
        const result = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, pass);
        evaluateAdminStatus(result.user);
        return result.user;
      } catch (err: any) {
        throw formatFirebaseAuthError(err);
      }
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
      try {
        const result = await createUserWithEmailAndPassword(firebaseAuth, email, pass);
        evaluateAdminStatus(result.user);
        return result.user;
      } catch (err: any) {
        throw formatFirebaseAuthError(err);
      }
    } else {
      return loginManual(email, pass);
    }
  };

  const sendAdminVerificationEmail = async () => {
    if (isFirebaseEnabled && firebaseAuth?.currentUser) {
      try {
        await sendEmailVerification(firebaseAuth.currentUser);
      } catch (err: any) {
        throw formatFirebaseAuthError(err);
      }
    }
  };

  const refreshAuthUser = async (): Promise<boolean> => {
    if (isFirebaseEnabled && firebaseAuth?.currentUser) {
      await firebaseAuth.currentUser.reload();
      await firebaseAuth.currentUser.getIdToken(true);
      const refreshedUser = firebaseAuth.currentUser;
      setCurrentUser(refreshedUser);
      evaluateAdminStatus(refreshedUser);
      return isAuthorizedAdminAccount(refreshedUser);
    }
    return isAdminUser;
  };

  const logout = async () => {
    if (isFirebaseEnabled && firebaseAuth) {
      await signOut(firebaseAuth);
    }
    localStorage.removeItem('mock_user_v1');
    setCurrentUser(null);
    setIsAdminUser(false);
    setIsUnverifiedAdminEmail(false);
  };

  const reauthenticateAdmin = async () => {
    try {
      await logout();
    } catch {
      setCurrentUser(null);
      setIsAdminUser(false);
      setIsUnverifiedAdminEmail(false);
    }
    setIsVisualEditing(false);
    setIsAdminPanelOpen(true);
  };

  return (
    <AppContext.Provider value={{
      settings,
      gifts,
      giftsInitialized,
      giftsLoading,
      giftsError,
      reloadGifts,
      songs,
      albumItems,
      albumLoading,
      albumError,
      reloadAlbum,
      rsvps,
      rsvpsChaPanela,
      rsvpsChaLingerie,
      rsvpsLoading,
      rsvpsError,
      reloadRsvps,
      sharedAlbumItems,
      sharedAlbumLoading,
      sharedAlbumError,
      reloadSharedAlbum,
      addSharedAlbumItem,
      updateSharedAlbumItem,
      reorderSharedAlbumItems,
      removeSharedAlbumItem,
      suppliers,
      messages,
      whitelist,
      whitelistProfiles: whitelistProfilesDoc.profiles,
      whitelistChaPanela,
      whitelistChaPanelaProfiles: whitelistChaPanelaProfilesDoc.profiles,
      whitelistChaLingerie,
      whitelistChaLingerieProfiles: whitelistChaLingerieProfilesDoc.profiles,
      currentUser,
      isAdminUser,
      isUnverifiedAdminEmail,
      loading,
      hasHydratedSettings,
      syncStatus,
      syncError,
      lastSavedAt,
      clearSyncError,
      githubStatus,
      githubSyncStatus,
      githubSyncMessage,
      lastGitHubCommit,
      syncSiteToGitHub,
      isVisualEditing,
      setIsVisualEditing,
      visualPreviewViewport,
      setVisualPreviewViewport,
      isVisualPreviewFrame,
      isAdminPanelOpen,
      setIsAdminPanelOpen,
      activeAdminTab,
      setActiveAdminTab,
      editingGiftTrigger,
      startGiftEditing,
      reloadAllData,
      updateSettings,
      addOrUpdateGift,
      reorderGifts,
      removeGift,
      rescuePreviousGiftsNow,
      addOrUpdateSong,
      removeSong,
      addOrUpdateAlbumItem,
      addAlbumItemsBatch,
      reorderAlbumItems,
      removeAlbumItem,
      removeAlbumItemsBatch,
      submitRSVP,
      updateRSVPItem,
      removeRSVP,
      addOrUpdateSupplier,
      removeSupplier,
      submitMessage,
      removeMessage,
      toggleMessageApproval,
      updateWhitelist,
      addWhitelistEntry,
      removeWhitelistEntry,
      renameWhitelistEntry,
      updateWhitelistGuestProfile,
      updateEventWhitelist,
      addEventWhitelistEntry,
      removeEventWhitelistEntry,
      renameEventWhitelistEntry,
      updateEventWhitelistGuestProfile,
      copyWeddingWhitelistToChaPanela,
      syncPresetGuestsNow,
      rescueAttendanceAndWhitelist,
      loginWithGoogle,
      loginWithFacebook,
      loginWithApple,
      logout,
      loginManual,
      registerManual,
      sendAdminVerificationEmail,
      refreshAuthUser,
      reauthenticateAdmin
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
