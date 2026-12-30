import { initializeApp, getApps } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection, 
  doc, 
  getDoc, 
  getDocFromServer,
  getDocs, 
  setDoc, 
  deleteDoc, 
  onSnapshot,
  query,
  orderBy,
  updateDoc,
  writeBatch,
  Unsubscribe,
  type DocumentData,
  type Query,
  type QuerySnapshot
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { extractGuestNamesFromRsvp, isTestJaciariaName } from '../utils/whitelist';

const NAMED_FIRESTORE_DB_FALLBACK = 'ai-studio-casamento-057bb63d-6428-4d75-bfb4-43e78daa8624';
const rawConfiguredDatabaseId = String(firebaseConfig?.firestoreDatabaseId || '').trim();
export const FIRESTORE_DATABASE_ID =
  rawConfiguredDatabaseId && rawConfiguredDatabaseId !== '(default)'
    ? rawConfiguredDatabaseId
    : NAMED_FIRESTORE_DB_FALLBACK;
export const firestoreDatabaseId = FIRESTORE_DATABASE_ID;

// Initialize Firebase only if we have a valid configuration
const isFirebaseEnabled = Boolean(firebaseConfig && firebaseConfig.apiKey && firebaseConfig.apiKey !== "");

export const ADMIN_EMAILS = ['laiannylealmelo@gmail.com', 'leallaianny071@gmail.com'];
export const ADMIN_UIDS = ['OPy0EcqEcwgP49pDivshfptzNpt1', 'JXk2GPDbgOZzJjXhtkzvCjdQlxf2'];

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && ADMIN_EMAILS.includes(email.trim().toLowerCase()));
}

export function isAdminUid(uid?: string | null): boolean {
  return Boolean(uid && ADMIN_UIDS.includes(uid.trim()));
}

export function isAuthorizedAdminAccount(user?: {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
} | null): boolean {
  if (!user) return false;
  if (isAdminUid(user.uid)) return true;
  return Boolean(isAdminEmail(user.email) && user.emailVerified !== false);
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefined(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

function containsBase64DataUrl(value: unknown): boolean {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    return lower.startsWith('data:image/') || lower.startsWith('data:video/') || lower.startsWith('data:audio/') || lower.startsWith('data:application/');
  }
  if (Array.isArray(value)) {
    return value.some(containsBase64DataUrl);
  }
  if (value !== null && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some(containsBase64DataUrl);
  }
  return false;
}

function assertNoBase64Payload(payload: unknown): void {
  if (containsBase64DataUrl(payload)) {
    throw new Error(
      'Arquivos Base64 não são permitidos no Firestore para evitar erro de limite de 1 MB. Envie a foto ou vídeo pelo carregador de mídia (GitHub) para gerar o link público.'
    );
  }
}

let app: any = null;
let firestoreDb: any = null;
let firebaseAuth: any = null;
let firebaseAnalytics: Analytics | null = null;
let firestoreConnectionError: string | null = null;
let firestoreOfflineMode = false;

if (isFirebaseEnabled) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    const databaseId = FIRESTORE_DATABASE_ID;
    // Always bind explicitly to the named Firestore database (never fall back to '(default)')
    // Use auto-detected long polling + persistent IndexedDB cache so iframes/proxies & temporary offline states recover cleanly
    try {
      firestoreDb = initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        databaseId
      );
    } catch {
      try {
        firestoreDb = initializeFirestore(
          app,
          { experimentalAutoDetectLongPolling: true },
          databaseId
        );
      } catch {
        firestoreDb = getFirestore(app, databaseId);
      }
    }
    firebaseAuth = getAuth(app);
    if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
      void isAnalyticsSupported()
        .then((supported) => {
          if (supported && app) {
            firebaseAnalytics = getAnalytics(app);
          }
        })
        .catch(() => {});
    }
    console.log("Firebase initialized successfully:", {
      projectId: firebaseConfig.projectId,
      databaseId,
    });
  } catch (error) {
    firestoreConnectionError = formatFirestoreErrorForUser(error);
    console.error("Failed to initialize Firebase:", error);
  }
} else {
  console.log("Firebase is NOT configured. Running in high-fidelity Local Storage mode.");
}

export function isFirestoreCurrentlyOffline(): boolean {
  return firestoreOfflineMode || (typeof navigator !== 'undefined' && navigator.onLine === false);
}

export function clearFirestoreConnectionError(): void {
  firestoreConnectionError = null;
  firestoreOfflineMode = false;
}

function markFirestoreHealthy(): void {
  firestoreConnectionError = null;
  firestoreOfflineMode = false;
}

function markFirestoreTransientOffline(error: unknown): void {
  firestoreOfflineMode = true;
  const code = extractErrorCode(error);
  const msg = error instanceof Error ? error.message : String(error || '');
  firestoreConnectionError = code ? `[${code}] ${msg}` : msg || 'Sem conexão com o banco de dados no momento.';
}

async function waitForAuthReadyBounded(maxMs = 1500): Promise<void> {
  if (!firebaseAuth || typeof firebaseAuth.authStateReady !== 'function') return;
  try {
    await Promise.race([
      firebaseAuth.authStateReady(),
      new Promise<void>((resolve) => {
        if (typeof window !== 'undefined') {
          window.setTimeout(resolve, maxMs);
        } else {
          resolve();
        }
      }),
    ]);
  } catch {
    // ignore auth state wait failures
  }
}

export async function testConnection(): Promise<boolean> {
  if (!firestoreDb) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    firestoreOfflineMode = true;
    return false;
  }

  await waitForAuthReadyBounded(1500);

  const attemptProbe = async () => {
    await withFirestoreTimeout(
      getDocFromServer(doc(firestoreDb, 'test', 'connection')),
      6000,
      'Tempo limite ao testar conexão com o Firestore.'
    );
  };

  try {
    await attemptProbe();
    markFirestoreHealthy();
    return true;
  } catch (firstError: any) {
    const firstCode = extractErrorCode(firstError);
    if (firstCode === 'permission-denied') {
      // Reaching Firestore rules proves the backend connection & databaseId are healthy
      markFirestoreHealthy();
      return true;
    }

    if (isTransientOfflineFirestoreError(firstError)) {
      // Retry once after allowing long-polling fallback & token refresh to settle
      await new Promise<void>((resolve) => {
        if (typeof window !== 'undefined') {
          window.setTimeout(resolve, 1500);
        } else {
          resolve();
        }
      });
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        firestoreOfflineMode = true;
        return false;
      }
      try {
        await attemptProbe();
        markFirestoreHealthy();
        return true;
      } catch (retryError: any) {
        const retryCode = extractErrorCode(retryError);
        if (retryCode === 'permission-denied') {
          markFirestoreHealthy();
          return true;
        }
        if (isTransientOfflineFirestoreError(retryError)) {
          markFirestoreTransientOffline(retryError);
          console.warn('Firestore operando em modo cache/offline temporário:', firestoreConnectionError);
          return false;
        }
        const msg = retryError instanceof Error ? retryError.message : String(retryError || '');
        firestoreConnectionError = retryCode ? `[${retryCode}] ${msg}` : msg;
        console.error('Firestore connection probe error:', firestoreConnectionError);
        return false;
      }
    }

    const msg = firstError instanceof Error ? firstError.message : String(firstError || '');
    firestoreConnectionError = firstCode ? `[${firstCode}] ${msg}` : msg;
    console.error('Firestore connection probe error:', firestoreConnectionError);
    return false;
  }
}

if (isFirebaseEnabled && firestoreDb) {
  void testConnection();
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      void testConnection();
    });
  }
}

const firebaseProjectId = String(firebaseConfig?.projectId || '').trim();

export {
  firestoreDb,
  firebaseAuth,
  firebaseAnalytics,
  firebaseProjectId,
  isFirebaseEnabled,
  firestoreConnectionError,
};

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

export const FIRESTORE_UPGRADE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)')}/data?openUpgradeDialog=true`;

let firestoreQuotaCooldownUntil = 0;

export function isFirestoreQuotaError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error || '');
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as any).code || '') : '';
  const lower = `${code} ${raw}`.toLowerCase();
  const isDocSizeError =
    lower.includes('maximum size') ||
    lower.includes('1048576') ||
    lower.includes('too large') ||
    lower.includes('exceeds the maximum allowed size') ||
    lower.includes('document_too_large');
  if (isDocSizeError) return false;
  return (
    lower.includes('quota') ||
    lower.includes('daily write units') ||
    lower.includes('daily read units') ||
    lower.includes('free tier database') ||
    lower.includes('resource-exhausted') ||
    lower.includes('cota diária')
  );
}

export function isFirestoreQuotaCooldownActive(): boolean {
  return Date.now() < firestoreQuotaCooldownUntil;
}

export function markFirestoreQuotaCooldown(ms = 90_000): void {
  firestoreQuotaCooldownUntil = Math.max(firestoreQuotaCooldownUntil, Date.now() + ms);
}

function getFirestoreQuotaMessage(): string {
  return `Cota diária gratuita de gravações do Firebase Firestore atingida hoje. As gravações gratuitas são renovadas automaticamente amanhã à meia-noite (horário do Pacífico). Para liberar mais gravações agora, verifique ou faça upgrade em: ${FIRESTORE_UPGRADE_URL}`;
}

function assertFirestoreWriteAllowed(): void {
  if (isFirestoreQuotaCooldownActive()) {
    throw new Error(getFirestoreQuotaMessage());
  }
}

export function extractErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String((error as any).code || '').trim();
    if (code) return code;
  }
  return '';
}

export function isTransientOfflineFirestoreError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const code = extractErrorCode(error).toLowerCase();
  const raw = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  const combined = `${code} ${raw}`;
  return (
    code === 'unavailable' ||
    code === 'auth/network-request-failed' ||
    combined.includes('the client is offline') ||
    combined.includes('client is offline') ||
    combined.includes('could not reach cloud firestore') ||
    combined.includes('network-request-failed') ||
    combined.includes('failed to fetch') ||
    combined.includes('tempo limite') ||
    combined.includes('demorou para responder')
  );
}

export function formatFirestoreErrorForUser(error: unknown): string {
  const code = extractErrorCode(error);
  const raw = error instanceof Error ? error.message : String(error);
  const lower = `${code} ${raw}`.toLowerCase();
  const user = firebaseAuth?.currentUser;
  const codeSuffix = code ? ` [${code}]` : '';

  if (lower.includes('permission') || lower.includes('insufficient permissions')) {
    if (!user) {
      return `Sessão expirada. Entre novamente com seu e-mail e senha ou com o Google para salvar no banco.${codeSuffix}`;
    }
    if (!isAdminUid(user.uid) && !isAdminEmail(user.email)) {
      return `A conta conectada (${user.email || user.uid}) não tem permissão de administrador. Entre com o administrador autorizado.${codeSuffix}`;
    }
    if (!isAdminUid(user.uid) && user.emailVerified === false) {
      return `Seu e-mail precisa estar verificado no Firebase (confirme pelo link enviado ao seu e-mail ou conecte-se com o Google) para salvar alterações no banco.${codeSuffix}`;
    }
    return `Permissão recusada pelo banco de dados${codeSuffix}: ${raw}`;
  }

  if (isFirestoreQuotaError(error)) {
    markFirestoreQuotaCooldown();
    return `${getFirestoreQuotaMessage()}${codeSuffix}`;
  }

  if (
    lower.includes('maximum size') ||
    lower.includes('1048576') ||
    lower.includes('too large') ||
    lower.includes('exceeds the maximum allowed size')
  ) {
    return `Os arquivos ou fotos ficaram muito pesados para salvar juntos (limite de 1 MB do banco)${codeSuffix}. Reduza o tamanho da imagem ou use um link de URL para vídeos.`;
  }

  if (lower.includes('tempo limite') || lower.includes('demorou para responder')) {
    return `${raw}${codeSuffix} Se o erro persistir, a cota diária gratuita de gravações do Firebase pode ter sido atingida (renova à meia-noite no horário do Pacífico): ${FIRESTORE_UPGRADE_URL}`;
  }

  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return `Sem conexão com o banco de dados no momento${codeSuffix}: ${raw}`;
  }

  return code && !raw.includes(code)
    ? `${raw} [${code}]`
    : raw || `Erro ao comunicar com o banco de dados${codeSuffix}.`;
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  if (isFirestoreQuotaError(error)) {
    markFirestoreQuotaCooldown();
  }
  const code = extractErrorCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo & { code?: string } = {
    error: rawMessage,
    ...(code ? { code } : {}),
    authInfo: {
      userId: firebaseAuth?.currentUser?.uid,
      email: firebaseAuth?.currentUser?.email,
      emailVerified: firebaseAuth?.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  const formatted = formatFirestoreErrorForUser(error);
  const wrapped = new Error(formatted) as Error & { code?: string; originalMessage?: string };
  if (code) wrapped.code = code;
  wrapped.originalMessage = rawMessage;
  throw wrapped;
}

async function withFirestoreTimeout<T>(
  promise: Promise<T>,
  timeoutMs = 15000,
  timeoutMessage = 'O servidor do Firebase demorou para responder. Verifique sua conexão e tente novamente.'
): Promise<T> {
  let timer: number | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

export type GiftEventTag = 'casamento' | 'panela' | 'cha_panela' | 'lingerie' | 'cha_lingerie';

// TypeScript Interfaces
export interface Gift {
  id: string;
  title: string;
  description?: string;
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
  event?: GiftEventTag;
  scope?: GiftEventTag;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  spotifyUri: string;
  coverUrl?: string;
  audioUrl?: string;
  chorusStart?: number;
}

export interface AlbumItem {
  id: string;
  url: string;
  mediaType: 'image' | 'video';
  caption?: string;
  posterUrl?: string;
  order: number;
  createdAt: string;
  focusX?: number;
  focusY?: number;
}

export type RsvpEventType = 'casamento' | 'cha_panela' | 'cha_lingerie';
export type SharedAlbumCategory = 'casamento' | 'cha_panela' | 'lingerie';

export type SharedAlbumAspectRatio = 'original' | '1/1' | '4/5' | '16/9';

export interface SharedAlbumItem {
  id: string;
  url: string;
  posterUrl?: string;
  mediaType: 'image' | 'video';
  category: SharedAlbumCategory;
  guestName: string;
  caption?: string;
  order?: number;
  aspectRatio?: SharedAlbumAspectRatio;
  objectPosition?: string;
  focusX?: number;
  focusY?: number;
  createdAt: string;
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

export type WhitelistGuestCategory = 'adult' | 'child';

export interface WhitelistGuestProfile {
  name: string;
  category: WhitelistGuestCategory;
  phone?: string;
}

export interface WhitelistProfilesDoc {
  profiles: WhitelistGuestProfile[];
  seededPresetGuestsV1?: boolean;
  updatedAt?: string;
}

export interface Supplier {
  id: string;
  nome: string;
  profissao: string;
  telefone?: string;
  createdAt: string;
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

export type AlbumLayoutPreset =
  | 'editorial-mosaic'
  | 'video-horizontal'
  | 'cinema-horizontal'
  | 'video-vertical'
  | 'classic-grid';

export function compareNumericOrder<T extends { id?: string; order?: unknown; createdAt?: string }>(
  a: T,
  b: T
): number {
  const rawA = Number(a?.order);
  const rawB = Number(b?.order);
  const ordA = Number.isFinite(rawA) ? rawA : Number.MAX_SAFE_INTEGER;
  const ordB = Number.isFinite(rawB) ? rawB : Number.MAX_SAFE_INTEGER;
  if (ordA !== ordB) return ordA - ordB;
  if (a?.createdAt && b?.createdAt && a.createdAt !== b.createdAt) {
    return String(a.createdAt).localeCompare(String(b.createdAt));
  }
  return String(a?.id || '').localeCompare(String(b?.id || ''));
}

export interface Settings {
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  eventAddress: string;
  eventMapsLink: string;
  infinitePayLink: string;
  infinitePayApiUrl?: string;
  infinitePayHandle?: string;
  maxInstallments?: number;
  interestFreeInstallments?: number;
  installmentMonthlyRate?: number;
  pixKey: string;
  pixName: string;
  heroImage: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroDesktopFocusY?: number;
  countdownTitle?: string;
  countdownSubtitle?: string;
  countdownPhrase?: string;
  countdownImage?: string;
  coverLetterTitle: string;
  coverLetterContent: string;
  coverLetterMediaUrl?: string;
  coverLetterMode?: 'image' | 'text' | 'video_text';
  openLetterSectionTitle?: string;
  openLetterSectionSubtitle?: string;
  albumTitle?: string;
  albumSubtitle?: string;
  albumLayout?: AlbumLayoutPreset;
  albumLayoutMobile?: AlbumLayoutPreset;
  invitationImageUrl?: string;
  invitationPhotoUrl?: string;
  invitationHeadline?: string;
  invitationDay?: string;
  invitationMonth?: string;
  invitationYear?: string;
  invitationLocationText?: string;
  invitationBottomText?: string;
  useWhitelist: boolean;
  whitelistEnabled?: boolean;
  visualStyles?: Record<string, VisualStyle>;
  thankYouImage?: string;
  thankYouText?: string;
  thankYouDesktopFocusY?: number;
  dressCodeText?: string;
  dressCodeLooksImage?: string;
  dressCodeColorsImage?: string;
  restrictedColors?: { name: string; color: string }[];
  eventLocationTitle?: string;
  eventIllustrationUrl?: string;
  eventDescription?: string;
  scheduleCouplePhotoUrl?: string;
  scheduleCouplePhotoFocusX?: number;
  scheduleCouplePhotoFocusY?: number;
  playlistTitle?: string;
  playlistSubtitle?: string;
  playlistVideoUrl?: string;
  giftListTitle?: string;
  giftListSubtitle?: string;
  giftListDescription?: string;
  hiddenDefaultGiftIds?: string[];
  giftOrderIds?: string[];
  playlistCover1?: string;
  playlistCover2?: string;
  playlistCover3?: string;
  playlistCover4?: string;
  playlistCover5?: string;
  rsvpSectionTitle?: string;
  rsvpSectionSubtitle?: string;
  rsvpDeadline?: string;
  chaPanelaRsvpDeadline?: string;
  chaLingerieRsvpDeadline?: string;
  chaPanelaArtworkUrl?: string;
  chaPanelaCouplePhotoUrl?: string;
  chaLingerieBridePhotoUrl?: string;
  whitelistChaPanelaEnabled?: boolean;
  whitelistChaLingerieEnabled?: boolean;
  chaPanelaTitle?: string;
  chaPanelaSubtitle?: string;
  chaPanelaDateText?: string;
  chaPanelaTimeText?: string;
  chaPanelaLocationText?: string;
  chaPanelaLocationUrl?: string;
  chaPanelaDescription?: string;
  sharedAlbumTitle?: string;
  sharedAlbumSubtitle?: string;
  sharedAlbumCoverMode?: 'photo' | 'video' | 'hybrid';
  sharedAlbumCoverPhotoUrl?: string;
  sharedAlbumCoverVideoUrl?: string;
  sharedAlbumCoverDurationSec?: number;
  sharedAlbumCoverFocusX?: number;
  sharedAlbumCoverFocusY?: number;
  chaLingerieTitle?: string;
  chaLingerieSubtitle?: string;
  chaLingeriePhrase?: string;
  chaLingerieDateText?: string;
  chaLingerieTimeText?: string;
  chaLingerieLocationText?: string;
  chaLingerieLocationUrl?: string;
  chaLingerieDressCodeTitle?: string;
  chaLingerieDressCodeDesc?: string;
  chaLingerieBraSize?: string;
  chaLingeriePantySize?: string;
  chaLingeriePajamaSize?: string;
  chaLingerieSug1Title?: string;
  chaLingerieSug1Desc?: string;
  chaLingerieSug2Title?: string;
  chaLingerieSug2Desc?: string;
  chaLingerieSug3Title?: string;
  chaLingerieSug3Desc?: string;
  chaLingerieSug4Title?: string;
  chaLingerieSug4Desc?: string;
}

export function isVideoMediaUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase().trim();
  const withoutHashOrQuery = lower.split('#')[0].split('?')[0];
  return (
    lower.startsWith('data:video/') ||
    /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(withoutHashOrQuery) ||
    /\.mp4|\.webm|\.mov|\.m4v|\.mkv/i.test(lower) ||
    lower.includes('alt=media') && /%2fvideo/i.test(lower) ||
    lower.includes('video/') ||
    (lower.includes('/assets/aistudio/') && lower.includes('.mp4'))
  );
}

export const DEFAULT_PLAYLIST_VIDEO_URL = '/assets/aistudio/lv_0_20241118145403_1b28b27f.mp4';
export const DEFAULT_HERO_SUN_URL = '/assets/aistudio/hero-sol-capa.jpeg';
export const DEFAULT_HERO_GOLDEN_HOUR_URL = DEFAULT_HERO_SUN_URL;
export const DEFAULT_CHA_PANELA_ARTWORK_URL = '';
export const DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL = '/assets/aistudio/In_cio_20261218_192434_0000_d4495b7c.webp';
export const DEFAULT_CHA_LINGERIE_BRIDE_PHOTO_URL = '/assets/aistudio/Screenshot_20261216_130224_Instagram_4c70a23a.jpg';

const ALBUM_DEFAULT_ASSET_MAP: Array<{ pattern: RegExp; permanentPath: string }> = [
  {
    pattern: /\/(?:src\/)?assets\/(?:images\/)?hero-couple(?:-[a-zA-Z0-9_-]+)?\.(?:jpe?g|png|webp)(?:[?#].*)?$/i,
    permanentPath: '/album-defaults/hero-couple.jpeg',
  },
  {
    pattern: /\/(?:src\/)?assets\/(?:images\/)?couple-favorite(?:-[a-zA-Z0-9_-]+)?\.(?:jpe?g|png|webp)(?:[?#].*)?$/i,
    permanentPath: '/album-defaults/couple-favorite.jpeg',
  },
  {
    pattern: /\/(?:src\/)?assets\/(?:images\/)?couple-favorite2(?:-[a-zA-Z0-9_-]+)?\.(?:jpe?g|png|webp)(?:[?#].*)?$/i,
    permanentPath: '/album-defaults/couple-favorite2.jpeg',
  },
  {
    pattern: /\/(?:src\/)?assets\/(?:images\/)?img_0507(?:-[a-zA-Z0-9_-]+)?\.(?:jpe?g|png|webp)(?:[?#].*)?$/i,
    permanentPath: '/album-defaults/img_0507.jpeg',
  },
];

const ALBUM_DEFAULT_BY_ID: Record<string, string> = {
  'default-album-video': DEFAULT_PLAYLIST_VIDEO_URL,
  'album-init-1': DEFAULT_PLAYLIST_VIDEO_URL,
  'default-album-photo-1': '/album-defaults/hero-couple.jpeg',
  'album-init-2': '/album-defaults/hero-couple.jpeg',
  'default-album-photo-2': '/album-defaults/couple-favorite.jpeg',
  'album-init-3': '/album-defaults/couple-favorite.jpeg',
  'default-album-photo-3': '/album-defaults/couple-favorite2.jpeg',
  'album-init-4': '/album-defaults/couple-favorite2.jpeg',
  'default-album-photo-4': '/album-defaults/img_0507.jpeg',
  'album-init-5': '/album-defaults/img_0507.jpeg',
};

export function normalizeGitHubUploadsUrl(rawUrl?: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;

  const ghMatch = trimmed.match(
    /^https?:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/(?:.*\/)?public\/uploads\/(images|videos|audio|shared_album)\/([^/?#]+)(?:[?#].*)?$/i
  );
  if (ghMatch?.[1] && ghMatch?.[2]) {
    return `/uploads/${ghMatch[1].toLowerCase()}/${ghMatch[2]}`;
  }

  const ghFlatMatch = trimmed.match(
    /^https?:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/(?:.*\/)?public\/uploads\/([^/?#]+)(?:[?#].*)?$/i
  );
  if (ghFlatMatch?.[1]) {
    return `/uploads/${ghFlatMatch[1]}`;
  }

  return trimmed;
}

export function resolveSafeAlbumMediaUrl(
  rawUrl?: string,
  itemId?: string,
  _mediaType?: 'image' | 'video'
): string {
  const trimmed = normalizeGitHubUploadsUrl(rawUrl);
  if (!trimmed) {
    return (itemId && ALBUM_DEFAULT_BY_ID[itemId]) || '';
  }

  for (const entry of ALBUM_DEFAULT_ASSET_MAP) {
    if (entry.pattern.test(trimmed)) {
      return entry.permanentPath;
    }
  }

  if (
    itemId &&
    ALBUM_DEFAULT_BY_ID[itemId] &&
    (trimmed.startsWith('/src/assets/') ||
      (trimmed.startsWith('/assets/') && !trimmed.startsWith('/assets/aistudio/')) ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('/api/media/'))
  ) {
    return ALBUM_DEFAULT_BY_ID[itemId];
  }

  return trimmed;
}

function normalizeFocusPercent(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  return Math.max(0, Math.min(100, Math.round(num * 10) / 10));
}

export function canonicalMediaKey(url?: string): string {
  const raw = normalizeGitHubUploadsUrl(url);
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('blob:')) return raw;
  const noHash = raw.split('#')[0];
  try {
    if (/^https?:\/\//i.test(noHash)) {
      const parsed = new URL(noHash);
      parsed.searchParams.delete('_r');
      parsed.searchParams.delete('t');
      parsed.searchParams.delete('_');
      const base = `${parsed.origin}${parsed.pathname}`.toLowerCase();
      const qs = parsed.searchParams.toString();
      return qs ? `${base}?${qs}` : base;
    }
  } catch {
    // fallback below
  }
  return noHash.split('?')[0].toLowerCase();
}

export function dedupeAlbumItems(items: AlbumItem[]): AlbumItem[] {
  const sorted = [...items].sort(compareNumericOrder);
  const byId = new Map<string, AlbumItem>();
  const byMediaKey = new Map<string, AlbumItem>();
  const ordered: AlbumItem[] = [];

  for (const raw of sorted) {
    if (!raw || !raw.id) continue;
    const safeUrl = resolveSafeAlbumMediaUrl(raw.url, raw.id, raw.mediaType);
    const item: AlbumItem = safeUrl !== raw.url ? { ...raw, url: safeUrl } : raw;

    if (byId.has(item.id)) continue;

    const mediaTypeKey = item.mediaType === 'video' || isVideoMediaUrl(item.url) ? 'video' : 'image';
    const cUrl = canonicalMediaKey(item.url);
    const mediaKey = cUrl ? `${mediaTypeKey}::${cUrl}` : '';

    if (mediaKey && byMediaKey.has(mediaKey)) {
      const existing = byMediaKey.get(mediaKey)!;
      // Prefer custom non-init IDs over auto-seeded default IDs if both point to the exact same asset
      const existingIsDefault = existing.id.startsWith('album-init-') || existing.id.startsWith('default-album-');
      const currentIsDefault = item.id.startsWith('album-init-') || item.id.startsWith('default-album-');
      if (existingIsDefault && !currentIsDefault) {
        const idx = ordered.findIndex((x) => x.id === existing.id);
        if (idx >= 0) ordered[idx] = item;
        byId.delete(existing.id);
        byId.set(item.id, item);
        byMediaKey.set(mediaKey, item);
      }
      continue;
    }

    byId.set(item.id, item);
    if (mediaKey) byMediaKey.set(mediaKey, item);
    ordered.push(item);
  }

  return ordered;
}

export function dedupeGifts(items: Gift[]): Gift[] {
  const sorted = [...items].sort(compareNumericOrder);
  const seenIds = new Set<string>();
  const result: Gift[] = [];
  for (const item of sorted) {
    if (!item || !item.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    result.push(item);
  }
  return result;
}

const CACHE_VERSION = 4;
const CACHE_VERSION_KEY = 'wedding_cache_version';
const SETTINGS_CACHE_KEY = 'wedding_settings_v4';
const GIFTS_CACHE_KEY = 'wedding_gifts_v4';
const SONGS_CACHE_KEY = 'wedding_songs_v4';
const ALBUM_CACHE_KEY = 'wedding_album_v4';

const MIGRATION_CACHE_KEY = 'wedding_migration_config_v1';

function ensureLatestCacheVersion(): void {
  if (typeof window === 'undefined') return;
  try {
    // Nunca apagar chaves antigas (v1..v3) para preservar recuperação histórica de presentes, ordem e fotos
    const storedVer = Number(localStorage.getItem(CACHE_VERSION_KEY) || '0');
    if (storedVer !== CACHE_VERSION) {
      localStorage.setItem(CACHE_VERSION_KEY, String(CACHE_VERSION));
    }
  } catch {
    // ignore storage errors
  }
}

export function readCachedSettings(): Settings | null {
  try {
    ensureLatestCacheVersion();
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

export function writeCachedSettings(settings: Settings): void {
  try {
    ensureLatestCacheVersion();
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore localStorage quota exceeded when large base64 assets are present
  }
}

export function readCachedGifts(): Gift[] {
  try {
    ensureLatestCacheVersion();
    const raw = localStorage.getItem(GIFTS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Gift[]) : [];
  } catch {
    return [];
  }
}

export function writeCachedGifts(gifts: Gift[]): void {
  try {
    ensureLatestCacheVersion();
    localStorage.setItem(GIFTS_CACHE_KEY, JSON.stringify(gifts));
  } catch {
    // Ignore quota errors
  }
}

export function readCachedSongs(): Song[] {
  try {
    ensureLatestCacheVersion();
    const raw = localStorage.getItem(SONGS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Song[]) : [];
  } catch {
    return [];
  }
}

export function writeCachedSongs(songs: Song[]): void {
  try {
    ensureLatestCacheVersion();
    localStorage.setItem(SONGS_CACHE_KEY, JSON.stringify(songs));
  } catch {
    // Ignore quota errors
  }
}

export function readCachedAlbumItems(): AlbumItem[] {
  try {
    ensureLatestCacheVersion();
    const raw = localStorage.getItem(ALBUM_CACHE_KEY);
    return raw ? (JSON.parse(raw) as AlbumItem[]) : [];
  } catch {
    return [];
  }
}

export function writeCachedAlbumItems(items: AlbumItem[]): void {
  try {
    ensureLatestCacheVersion();
    localStorage.setItem(ALBUM_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

// Default/Fallback values reflecting the couple's current wedding details
export const DEFAULT_SETTINGS: Settings = {
  eventDate: "Domingo, 07 de Março de 2027",
  eventTime: "09:30",
  eventLocation: "Cachoeira Acaba Vida",
  eventAddress: "Cachoeira Acaba Vida",
  eventMapsLink: "https://maps.google.com/maps?q=Cachoeira%20Acaba%20Vida&t=&z=14&ie=UTF8&iwloc=&output=embed",
  infinitePayLink: "",
  infinitePayApiUrl: "https://api.checkout.infinitepay.io/links",
  infinitePayHandle: "",
  maxInstallments: 12,
  interestFreeInstallments: 1,
  installmentMonthlyRate: 1.8,
  pixKey: "laiannylealmelo@gmail.com",
  pixName: "Laianny Leal Melo",
  heroImage: DEFAULT_HERO_GOLDEN_HOUR_URL, 
  heroTitle: "Laianny & João",
  heroSubtitle: "07 de Março de 2027",
  heroDesktopFocusY: 50,
  countdownTitle: "Contagem Regressiva",
  countdownSubtitle: "Contando os dias",
  countdownPhrase: "“Cada batida do relógio é um passo a mais para o momento em que nossos caminhos se tornarão um só.”",
  countdownImage: "",
  coverLetterTitle: "Uma carta para você",
  coverLetterContent: "",
  coverLetterMode: "image",
  useWhitelist: true,
  whitelistEnabled: true,
  visualStyles: {},
  thankYouImage: "",
  thankYouDesktopFocusY: 35,
  thankYouText: "Algumas pessoas passam por nossa vida. Outras ajudam a construir nossa história. Obrigado por fazer parte da nossa — por cada palavra, cada presença e cada lembrança que construímos juntos até aqui.",
  dressCodeText: "Queremos que você esteja confortável para curtir uma manhã leve ao ar livre. Sugerimos o traje Esporte Fino / Semi Social.",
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
  eventDescription: "Escolhemos uma comemoração estilo piquenique, ao ar livre. Venha celebrar conosco uma manhã inesquecível de comemoração na Cachoeira Acaba Vida.",
  scheduleCouplePhotoUrl: "",
  scheduleCouplePhotoFocusX: 50,
  scheduleCouplePhotoFocusY: 50,
  playlistTitle: "Nossa Música",
  playlistSubtitle: "Clique no play para ouvir a trilha sonora enquanto navega pelo nosso convite e pela carta que fizemos para você.",
  playlistVideoUrl: DEFAULT_PLAYLIST_VIDEO_URL,
  playlistCover1: DEFAULT_PLAYLIST_VIDEO_URL,
  playlistCover2: DEFAULT_HERO_SUN_URL,
  openLetterSectionTitle: "Carta pra você",
  openLetterSectionSubtitle: "Um pequeno gesto de gratidão por estar aqui.",
  albumTitle: "Álbum do Casal",
  albumSubtitle: "Nossos momentos favoritos em fotos e vídeos.",
  albumLayout: "editorial-mosaic",
  albumLayoutMobile: "editorial-mosaic",
  invitationImageUrl: "",
  invitationPhotoUrl: "",
  invitationHeadline: "",
  invitationDay: "07",
  invitationMonth: "MAR",
  invitationYear: "27",
  invitationLocationText: "Cachoeira Acaba Vida",
  invitationBottomText: "",
  giftListTitle: "Lista de Presentes",
  giftListSubtitle: "",
  giftListDescription: "Caso queira nos presentear (sendo totalmente opcional) criamos essa lista para evitar trocas e facilitar nossa mudança de cidade. Você pode contribuir avista ou parcelar em mais vezes. Cada gesto, grande ou pequeno, será guardado com carinho. Sua presença, no fim, continuará sendo o maior presente.",
  hiddenDefaultGiftIds: [],
  giftOrderIds: [],
  rsvpSectionTitle: "Sua Presença",
  rsvpSectionSubtitle: "Por favor, confirme até 07 de fevereiro de 2027.",
  rsvpDeadline: "07 de fevereiro de 2027",
  chaPanelaRsvpDeadline: "25 de janeiro de 2027",
  chaLingerieRsvpDeadline: "15 de fevereiro de 2027",
  chaPanelaArtworkUrl: DEFAULT_CHA_PANELA_ARTWORK_URL,
  chaPanelaCouplePhotoUrl: DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL,
  chaLingerieBridePhotoUrl: DEFAULT_CHA_LINGERIE_BRIDE_PHOTO_URL,
  whitelistChaPanelaEnabled: true,
  whitelistChaLingerieEnabled: true,
  chaPanelaTitle: "Chá de panela",
  chaPanelaSubtitle: "Laianny & João",
  chaPanelaDateText: "07 de Fevereiro de 2027",
  chaPanelaTimeText: "16:30h",
  chaPanelaLocationText: "Parque das Águas",
  chaPanelaLocationUrl: "https://maps.google.com/?q=Parque+das+%C3%81guas+Barreiras+BA",
  chaPanelaDescription: "Uma tarde leve de piquenique ao ar livre, cheia de sorrisos, carinho e boas histórias para inaugurarmos a contagem regressiva do nosso novo lar.",
  sharedAlbumTitle: "Álbum Compartilhado",
  sharedAlbumSubtitle: "Suba as fotos e vídeos que você registrou no Chá de panela, no Chá de lingerie e no Casamento. Tudo fica reunido para baixarmos juntos!",
  sharedAlbumCoverMode: "hybrid",
  sharedAlbumCoverPhotoUrl: "",
  sharedAlbumCoverVideoUrl: DEFAULT_PLAYLIST_VIDEO_URL,
  sharedAlbumCoverDurationSec: 5,
  sharedAlbumCoverFocusX: 50,
  sharedAlbumCoverFocusY: 50,
  chaLingerieTitle: "Chá de Lingerie",
  chaLingerieSubtitle: "Laianny",
  chaLingeriePhrase: "Celebrando a beleza de viver uma nova fase, com leveza, amor e sorrisos.",
  chaLingerieDateText: "27 de Fevereiro de 2027",
  chaLingerieTimeText: "17:30h",
  chaLingerieLocationText: "Rua José do Patrocínio, 515, Novo Horizonte, Barreiras - Bahia",
  chaLingerieLocationUrl: "https://maps.google.com/maps?q=Rua+Jos%C3%A9+do+Patroc%C3%ADnio,+515,+Novo+Horizonte,+Barreiras,+Bahia",
  chaLingerieDressCodeTitle: "Lilás & Roxo",
  chaLingerieDressCodeDesc: "Para deixarmos a tarde em perfeita sintonia, sugerimos vestir qualquer tom de lilás ou roxo — dos mais suaves e lavanda aos mais profundos e elegantes.",
  chaLingerieBraSize: "42 / M",
  chaLingeriePantySize: "P",
  chaLingeriePajamaSize: "P",
  chaLingerieSug1Title: "Renda & Tule",
  chaLingerieSug1Desc: "Conjuntos delicados em renda floral ou tule transparente em lavanda, uva ou vinho.",
  chaLingerieSug2Title: "Cetim & Seda",
  chaLingerieSug2Desc: "Camisolas curtas, robes leves e baby-dolls de toque macio para noites especiais.",
  chaLingerieSug3Title: "Pijamas Confortáveis",
  chaLingerieSug3Desc: "Conjuntinhos de short e blusa em algodão, modal ou malha leve (tamanho P).",
  chaLingerieSug4Title: "Toques Especiais",
  chaLingerieSug4Desc: "Body rendado, espartilho suave, óleos perfumados ou acessórios divertidos para o enxoval.",
};

const LEGACY_TEMPLATE_VALUES = {
  eventDate: ["Sábado, 27 de Junho", "27 de Junho", "27 de Junho de 2026"],
  eventTime: ["16:40"],
  eventLocation: ["Parque das Águas", "Espaço Nuvem de Mel"],
  eventAddress: ["Parque das Águas - Barreiras - BA"],
  heroSubtitle: ["27 de Junho de 2026"],
  rsvpSectionSubtitle: ["Por favor, confirme até 31 de maio de 2026."],
};

export interface CommittedSiteStateSnapshot {
  schemaVersion?: number;
  updatedAt?: string;
  settings?: Partial<Settings>;
  gifts?: Gift[];
  songs?: Song[];
  albumItems?: AlbumItem[];
  whitelist?: string[];
}

/**
 * Consulta coleções via getDocs padrão (usa servidor quando conectado e cache persistente
 * quando offline, evitando falhas de getDocsFromServer fora da sonda inicial).
 */
async function getCollectionServerFirst(
  queryOrRef: Query<DocumentData>
): Promise<QuerySnapshot<DocumentData>> {
  return await withFirestoreTimeout(
    getDocs(queryOrRef),
    8000,
    'Tempo limite ao consultar o banco de dados.'
  );
}

export async function fetchCommittedStateFallback(): Promise<CommittedSiteStateSnapshot | null> {
  if (typeof window === 'undefined') return null;
  try {
    const resp = await fetch(`/site-data/wedding-state.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return null;
    const data = (await resp.json()) as CommittedSiteStateSnapshot;
    if (!data || typeof data !== 'object') return null;
    return data;
  } catch {
    return null;
  }
}

export function normalizeLoadedSettings(raw: Partial<Settings>): Partial<Settings> {
  const normalized: Partial<Settings> = { ...raw };
  const settingsMediaKeys: Array<keyof Settings> = [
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
  for (const field of settingsMediaKeys) {
    const val = normalized[field];
    if (typeof val === 'string' && val.trim()) {
      const nextVal = normalizeGitHubUploadsUrl(val);
      if (nextVal !== val) {
        (normalized as Record<string, unknown>)[field] = nextVal;
      }
    }
  }
  const rawHero = (normalized.heroImage || '').trim();
  if (
    !rawHero ||
    rawHero === '/assets/aistudio/golden-hour-capa.jpeg' ||
    rawHero.includes('couple-favorite') ||
    rawHero.includes('hero-couple')
  ) {
    normalized.heroImage = DEFAULT_HERO_SUN_URL;
  }
  const rawCover2 = (normalized.playlistCover2 || '').trim();
  if (
    !rawCover2 ||
    rawCover2 === '/assets/aistudio/golden-hour-capa.jpeg' ||
    rawCover2.includes('couple-favorite')
  ) {
    normalized.playlistCover2 = DEFAULT_HERO_SUN_URL;
  }
  if (normalized.invitationImageUrl === "/assets/aistudio/Marrom_Moderno_Dia_da_Consci_ncia_Negra_Story_20261206_074216_0000_23eeea91.png") {
    normalized.invitationImageUrl = "/assets/aistudio/Marrom_Moderno_Dia_da_Consci_ncia_Negra_Story_20261206_074216_0000_23eeea91.webp";
  }
  if (normalized.eventIllustrationUrl === "/assets/aistudio/aquarela_horizontal_bordas_transparentes_7328c717.png") {
    normalized.eventIllustrationUrl = "/assets/aistudio/aquarela_horizontal_bordas_transparentes_7328c717.webp";
  }
  if (
    !normalized.chaPanelaArtworkUrl ||
    normalized.chaPanelaArtworkUrl === "/assets/aistudio/Roupas_de_dorama_20261216_124723_0000_e5e8e583.png" ||
    normalized.chaPanelaArtworkUrl === "/assets/aistudio/Roupas_de_dorama_20261216_124723_0000_e5e8e583.webp"
  ) {
    normalized.chaPanelaArtworkUrl = DEFAULT_CHA_PANELA_ARTWORK_URL;
  }
  if (
    !(normalized.chaPanelaCouplePhotoUrl || '').trim() ||
    normalized.chaPanelaCouplePhotoUrl === '/assets/aistudio/07.02_20261218_103126_0000_ddf71627.png'
  ) {
    normalized.chaPanelaCouplePhotoUrl = DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL;
  }
  const resolvedWhitelistEnabled =
    typeof normalized.whitelistEnabled === 'boolean'
      ? normalized.whitelistEnabled
      : typeof normalized.useWhitelist === 'boolean'
        ? normalized.useWhitelist
        : true;
  normalized.useWhitelist = resolvedWhitelistEnabled;
  normalized.whitelistEnabled = resolvedWhitelistEnabled;
  return normalized;
}

export function detectLegacySettingsPatch(raw: Partial<Settings>): Partial<Settings> {
  const patch: Partial<Settings> = {};

  // Ensure the sun photo (hero-sol-capa.jpeg) stays as Hero cover & Golden Hour playlist cover
  const rawHero = (raw.heroImage || '').trim();
  if (
    !rawHero ||
    rawHero === '/assets/aistudio/golden-hour-capa.jpeg' ||
    rawHero.includes('couple-favorite') ||
    rawHero.includes('hero-couple')
  ) {
    patch.heroImage = DEFAULT_HERO_SUN_URL;
  }

  if (typeof raw.useWhitelist !== 'boolean' && typeof raw.whitelistEnabled !== 'boolean') {
    patch.useWhitelist = true;
  }

  const rawCover2 = (raw.playlistCover2 || '').trim();
  if (
    !rawCover2 ||
    rawCover2 === '/assets/aistudio/golden-hour-capa.jpeg' ||
    rawCover2.includes('couple-favorite')
  ) {
    patch.playlistCover2 = DEFAULT_HERO_SUN_URL;
  }

  // Repair specific orphaned preview upload URLs and unoptimized legacy PNG defaults cleanly
  if (raw.invitationImageUrl === "/api/media/1796512947158-9b3251ad-db39-4767-95a2-c975961ff16d.png") {
    patch.invitationImageUrl = "";
  } else if (raw.invitationImageUrl === "/assets/aistudio/Marrom_Moderno_Dia_da_Consci_ncia_Negra_Story_20261206_074216_0000_23eeea91.png") {
    patch.invitationImageUrl = "/assets/aistudio/Marrom_Moderno_Dia_da_Consci_ncia_Negra_Story_20261206_074216_0000_23eeea91.webp";
  }

  if (raw.eventIllustrationUrl === "/api/media/1796511179250-69392109-ca1d-404c-8f32-67746a3107da.png") {
    patch.eventIllustrationUrl = "";
  } else if (raw.eventIllustrationUrl === "/assets/aistudio/aquarela_horizontal_bordas_transparentes_7328c717.png") {
    patch.eventIllustrationUrl = "/assets/aistudio/aquarela_horizontal_bordas_transparentes_7328c717.webp";
  }
  if (
    raw.chaPanelaArtworkUrl === "/assets/aistudio/Roupas_de_dorama_20261216_124723_0000_e5e8e583.png" ||
    raw.chaPanelaArtworkUrl === "/assets/aistudio/Roupas_de_dorama_20261216_124723_0000_e5e8e583.webp"
  ) {
    patch.chaPanelaArtworkUrl = DEFAULT_CHA_PANELA_ARTWORK_URL;
  }
  if (
    !(raw.chaPanelaCouplePhotoUrl || '').trim() ||
    raw.chaPanelaCouplePhotoUrl === '/assets/aistudio/07.02_20261218_103126_0000_ddf71627.png'
  ) {
    patch.chaPanelaCouplePhotoUrl = DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL;
  }

  // Only migrate exact known legacy 2026 template strings so intentional Admin customizations are never overwritten
  if (raw.eventDate && LEGACY_TEMPLATE_VALUES.eventDate.includes(raw.eventDate.trim())) {
    patch.eventDate = DEFAULT_SETTINGS.eventDate;
  }
  if (raw.eventTime && LEGACY_TEMPLATE_VALUES.eventTime.includes(raw.eventTime.trim())) {
    patch.eventTime = DEFAULT_SETTINGS.eventTime;
  }
  if (raw.eventLocation && LEGACY_TEMPLATE_VALUES.eventLocation.includes(raw.eventLocation.trim())) {
    patch.eventLocation = DEFAULT_SETTINGS.eventLocation;
  }
  if (raw.eventAddress && LEGACY_TEMPLATE_VALUES.eventAddress.includes(raw.eventAddress.trim())) {
    patch.eventAddress = DEFAULT_SETTINGS.eventAddress;
  }
  if (raw.eventMapsLink && raw.eventMapsLink.includes("Parque%20das%20%C3%81guas")) {
    patch.eventMapsLink = DEFAULT_SETTINGS.eventMapsLink;
  }
  if (raw.heroSubtitle && LEGACY_TEMPLATE_VALUES.heroSubtitle.includes(raw.heroSubtitle.trim())) {
    patch.heroSubtitle = DEFAULT_SETTINGS.heroSubtitle;
  }
  if (raw.rsvpSectionSubtitle && LEGACY_TEMPLATE_VALUES.rsvpSectionSubtitle.includes(raw.rsvpSectionSubtitle.trim())) {
    patch.rsvpSectionSubtitle = DEFAULT_SETTINGS.rsvpSectionSubtitle;
  }
  if (raw.eventDescription && (raw.eventDescription.includes("Espaço Nuvem de Mel") || raw.eventDescription.includes("Parque das Águas"))) {
    patch.eventDescription = DEFAULT_SETTINGS.eventDescription;
  }
  if (raw.invitationDay !== undefined && raw.invitationDay.trim() === "27") {
    patch.invitationDay = DEFAULT_SETTINGS.invitationDay;
  }
  if (raw.invitationMonth !== undefined && raw.invitationMonth.trim().toUpperCase() === "JUN") {
    patch.invitationMonth = DEFAULT_SETTINGS.invitationMonth;
  }
  if (raw.invitationYear !== undefined && raw.invitationYear.trim() === "26") {
    patch.invitationYear = DEFAULT_SETTINGS.invitationYear;
  }
  if (raw.invitationLocationText !== undefined && raw.invitationLocationText.toLowerCase().includes("barreiras -bahia")) {
    patch.invitationLocationText = DEFAULT_SETTINGS.invitationLocationText;
  }

  return patch;
}

// General settings (singular doc)
export async function getGeneralSettings(): Promise<{ settings: Settings; needsSeedOrUpgrade: boolean; legacyPatch: Partial<Settings> }> {
  const path = "settings/general";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, "settings", "general");
      const snap = await withFirestoreTimeout(
        getDoc(docRef),
        8000,
        'Tempo limite ao carregar configurações.'
      );
      if (!snap.metadata.fromCache) {
        markFirestoreHealthy();
      }
      if (snap.exists()) {
        const rawData = normalizeLoadedSettings(snap.data() as Partial<Settings>);
        const legacyPatch = detectLegacySettingsPatch(rawData);
        const merged = { ...DEFAULT_SETTINGS, ...rawData, ...legacyPatch };
        writeCachedSettings(merged);
        return {
          settings: merged,
          needsSeedOrUpgrade: Object.keys(legacyPatch).length > 0,
          legacyPatch,
        };
      } else {
        const committedFallback = await fetchCommittedStateFallback();
        const seededSettings = committedFallback?.settings
          ? ({ ...DEFAULT_SETTINGS, ...normalizeLoadedSettings(committedFallback.settings) } as Settings)
          : DEFAULT_SETTINGS;
        if (isAuthorizedAdminAccount(firebaseAuth?.currentUser)) {
          await setDoc(docRef, stripUndefined(seededSettings));
        }
        writeCachedSettings(seededSettings);
        return {
          settings: seededSettings,
          needsSeedOrUpgrade: true,
          legacyPatch: seededSettings,
        };
      }
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar configurações gerais; usando cache local.", e);
      } else {
        handleFirestoreError(e, OperationType.GET, path);
      }
    }
  }

  const cached = readCachedSettings();
  if (cached) {
    return {
      settings: cached,
      needsSeedOrUpgrade: false,
      legacyPatch: {},
    };
  }
  const committedFallback = await fetchCommittedStateFallback();
  const fallbackSettings = committedFallback?.settings
    ? ({ ...DEFAULT_SETTINGS, ...normalizeLoadedSettings(committedFallback.settings) } as Settings)
    : DEFAULT_SETTINGS;
  return {
    settings: fallbackSettings,
    needsSeedOrUpgrade: false,
    legacyPatch: {},
  };
}

const SETTINGS_ALLOWED_KEYS = new Set<string>([
  'eventDate', 'eventTime', 'eventLocation', 'eventAddress', 'eventMapsLink',
  'infinitePayLink', 'infinitePayApiUrl', 'infinitePayHandle',
  'maxInstallments', 'interestFreeInstallments', 'installmentMonthlyRate',
  'pixKey', 'pixName', 'heroImage', 'heroTitle', 'heroSubtitle', 'heroDesktopFocusY',
  'countdownTitle', 'countdownSubtitle', 'countdownPhrase', 'countdownImage',
  'coverLetterTitle', 'coverLetterContent', 'coverLetterMediaUrl', 'coverLetterMode',
  'openLetterSectionTitle', 'openLetterSectionSubtitle', 'albumTitle', 'albumSubtitle', 'albumLayout', 'albumLayoutMobile',
  'invitationImageUrl', 'invitationPhotoUrl', 'invitationHeadline',
  'invitationDay', 'invitationMonth', 'invitationYear',
  'invitationLocationText', 'invitationBottomText',
  'useWhitelist', 'whitelistEnabled', 'visualStyles', 'thankYouImage', 'thankYouText', 'thankYouDesktopFocusY',
  'dressCodeText', 'dressCodeLooksImage', 'dressCodeColorsImage', 'restrictedColors',
  'eventLocationTitle', 'eventIllustrationUrl', 'eventDescription', 'scheduleCouplePhotoUrl', 'scheduleCouplePhotoFocusX', 'scheduleCouplePhotoFocusY',
  'playlistTitle', 'playlistSubtitle', 'playlistVideoUrl',
  'giftListTitle', 'giftListSubtitle', 'giftListDescription', 'hiddenDefaultGiftIds', 'giftOrderIds',
  'playlistCover1', 'playlistCover2', 'playlistCover3', 'playlistCover4', 'playlistCover5',
  'rsvpSectionTitle', 'rsvpSectionSubtitle', 'rsvpDeadline',
  'chaPanelaRsvpDeadline', 'chaLingerieRsvpDeadline',
  'chaPanelaArtworkUrl', 'chaPanelaCouplePhotoUrl', 'chaLingerieBridePhotoUrl',
  'whitelistChaPanelaEnabled', 'whitelistChaLingerieEnabled',
  'chaPanelaTitle', 'chaPanelaSubtitle', 'chaPanelaDateText', 'chaPanelaTimeText',
  'chaPanelaLocationText', 'chaPanelaLocationUrl', 'chaPanelaDescription',
  'sharedAlbumTitle', 'sharedAlbumSubtitle', 'sharedAlbumCoverMode',
  'sharedAlbumCoverPhotoUrl', 'sharedAlbumCoverVideoUrl', 'sharedAlbumCoverDurationSec',
  'sharedAlbumCoverFocusX', 'sharedAlbumCoverFocusY',
  'chaLingerieTitle', 'chaLingerieSubtitle', 'chaLingeriePhrase',
  'chaLingerieDateText', 'chaLingerieTimeText', 'chaLingerieLocationText', 'chaLingerieLocationUrl',
  'chaLingerieDressCodeTitle', 'chaLingerieDressCodeDesc',
  'chaLingerieBraSize', 'chaLingeriePantySize', 'chaLingeriePajamaSize',
  'chaLingerieSug1Title', 'chaLingerieSug1Desc', 'chaLingerieSug2Title', 'chaLingerieSug2Desc',
  'chaLingerieSug3Title', 'chaLingerieSug3Desc', 'chaLingerieSug4Title', 'chaLingerieSug4Desc'
]);

function sanitizeSettingsPatchForFirestore(patch: Partial<Settings>): Partial<Settings> {
  const normalizedInput: Record<string, unknown> = { ...(patch as Record<string, unknown>) };
  if (typeof normalizedInput.whitelistEnabled === 'boolean' && typeof normalizedInput.useWhitelist !== 'boolean') {
    normalizedInput.useWhitelist = normalizedInput.whitelistEnabled;
  }
  if (typeof normalizedInput.useWhitelist === 'boolean' && typeof normalizedInput.whitelistEnabled !== 'boolean') {
    normalizedInput.whitelistEnabled = normalizedInput.useWhitelist;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(normalizedInput)) {
    if (!SETTINGS_ALLOWED_KEYS.has(key) || val === undefined) continue;
    if (key === 'eventDate') {
      result[key] = String(val ?? DEFAULT_SETTINGS.eventDate).slice(0, 200);
    } else if (key === 'eventTime') {
      result[key] = String(val ?? DEFAULT_SETTINGS.eventTime).slice(0, 64);
    } else if (key === 'eventLocation') {
      result[key] = String(val ?? DEFAULT_SETTINGS.eventLocation).slice(0, 240);
    } else if (key === 'rsvpDeadline') {
      result[key] = String(val ?? DEFAULT_SETTINGS.rsvpDeadline ?? '').slice(0, 160);
    } else if (key === 'chaPanelaRsvpDeadline') {
      result[key] = String(val ?? DEFAULT_SETTINGS.chaPanelaRsvpDeadline ?? '').slice(0, 160);
    } else if (key === 'chaLingerieRsvpDeadline') {
      result[key] = String(val ?? DEFAULT_SETTINGS.chaLingerieRsvpDeadline ?? '').slice(0, 160);
    } else if (
      key === 'scheduleCouplePhotoUrl' ||
      key === 'chaPanelaArtworkUrl' ||
      key === 'chaPanelaCouplePhotoUrl' ||
      key === 'chaPanelaLocationUrl' ||
      key === 'chaLingerieBridePhotoUrl' ||
      key === 'sharedAlbumCoverPhotoUrl' ||
      key === 'sharedAlbumCoverVideoUrl'
    ) {
      result[key] = String(val ?? '').slice(0, 2048);
    } else if (key === 'sharedAlbumTitle') {
      result[key] = String(val ?? '').slice(0, 200);
    } else if (key === 'sharedAlbumSubtitle') {
      result[key] = String(val ?? '').slice(0, 500);
    } else if (key === 'sharedAlbumCoverMode') {
      const m = String(val || 'hybrid');
      result[key] = m === 'photo' || m === 'video' || m === 'hybrid' ? m : 'hybrid';
    } else if (key === 'sharedAlbumCoverDurationSec') {
      const numeric = Number(val);
      result[key] = Number.isFinite(numeric) ? Math.min(60, Math.max(1, Math.round(numeric))) : 5;
    } else if (key === 'albumLayout' || key === 'albumLayoutMobile') {
      const validLayouts: AlbumLayoutPreset[] = [
        'editorial-mosaic',
        'video-horizontal',
        'cinema-horizontal',
        'video-vertical',
        'classic-grid',
      ];
      result[key] = validLayouts.includes(val as AlbumLayoutPreset) ? val : 'editorial-mosaic';
    } else if (key === 'hiddenDefaultGiftIds' || key === 'giftOrderIds') {
      const arr = Array.isArray(val) ? val.map((v) => String(v)).filter(Boolean) : [];
      result[key] = Array.from(new Set(arr)).slice(0, 500);
    } else if (
      key === 'heroDesktopFocusY' ||
      key === 'thankYouDesktopFocusY' ||
      key === 'scheduleCouplePhotoFocusX' ||
      key === 'scheduleCouplePhotoFocusY' ||
      key === 'sharedAlbumCoverFocusX' ||
      key === 'sharedAlbumCoverFocusY'
    ) {
      const fallback = key === 'thankYouDesktopFocusY' ? 35 : 50;
      const numeric = Number(val);
      result[key] = Number.isFinite(numeric) ? Math.min(100, Math.max(0, Math.round(numeric))) : fallback;
    } else if (key === 'useWhitelist' || key === 'whitelistEnabled') {
      result[key] = Boolean(val);
    } else {
      result[key] = val;
    }
  }
  return stripUndefined(result) as Partial<Settings>;
}

export async function saveGeneralSettings(
  settingsPatch: Partial<Settings>,
  options?: { replace?: boolean }
): Promise<void> {
  const path = "settings/general";
  const cleaned = sanitizeSettingsPatchForFirestore(settingsPatch);
  if (Object.keys(cleaned).length === 0) return;

  assertNoBase64Payload(cleaned);
  const payloadBytes = new Blob([JSON.stringify(cleaned)]).size;

  if (payloadBytes > 950_000) {
    throw new Error(
      "Os dados excederam o limite de segurança do banco (1 MB). Envie imagens e vídeos pelo carregador de mídia (GitHub)."
    );
  }

  const resolvedWhitelist =
    typeof cleaned.whitelistEnabled === 'boolean'
      ? cleaned.whitelistEnabled
      : typeof cleaned.useWhitelist === 'boolean'
        ? cleaned.useWhitelist
        : undefined;
  const cachedSyncPatch: Partial<Settings> = {
    ...cleaned,
    ...(typeof resolvedWhitelist === 'boolean'
      ? { useWhitelist: resolvedWhitelist, whitelistEnabled: resolvedWhitelist }
      : {}),
  };

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      const docRef = doc(firestoreDb, "settings", "general");
      if (options?.replace) {
        await withFirestoreTimeout(setDoc(docRef, cleaned));
        writeCachedSettings({ ...DEFAULT_SETTINGS, ...cachedSyncPatch } as Settings);
      } else {
        await withFirestoreTimeout(setDoc(docRef, cleaned, { merge: true }));
        const prev = readCachedSettings() || DEFAULT_SETTINGS;
        writeCachedSettings({ ...prev, ...cachedSyncPatch } as Settings);
      }
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const { settings: existing } = await getGeneralSettings();
  const next = options?.replace ? { ...DEFAULT_SETTINGS, ...cachedSyncPatch } : { ...existing, ...cachedSyncPatch };
  writeCachedSettings(next as Settings);
}

export function subscribeToGeneralSettings(
  onData: (settings: Settings) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  const docRef = doc(firestoreDb, "settings", "general");
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.exists()) {
        const rawData = normalizeLoadedSettings(snap.data() as Partial<Settings>);
        const legacyPatch = detectLegacySettingsPatch(rawData);
        const merged = { ...DEFAULT_SETTINGS, ...rawData, ...legacyPatch };
        writeCachedSettings(merged);
        onData(merged);
      }
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn("Realtime settings listener temporarily offline:", err);
        return;
      }
      console.error("Realtime settings listener error:", err);
      if (onError) onError(err);
    }
  );
}

export function subscribeToGifts(
  onData: (gifts: Gift[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  return onSnapshot(
    collection(firestoreDb, "gifts"),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      // Never ignore pending local writes or non-empty snapshots; only skip an unhydrated empty initial cache while server sync completes
      if (snap.metadata.fromCache && snap.empty && !snap.metadata.hasPendingWrites && (typeof navigator === 'undefined' || navigator.onLine)) return;
      const list: Gift[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Gift));
      const deduped = dedupeGifts(list);
      writeCachedGifts(deduped);
      onData(deduped);
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn("Realtime gifts listener temporarily offline:", err);
        return;
      }
      console.error("Realtime gifts listener error:", err);
      if (onError) onError(err);
    }
  );
}

export function subscribeToSongs(
  onData: (songs: Song[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  return onSnapshot(
    collection(firestoreDb, "songs"),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.metadata.fromCache && snap.empty && !snap.metadata.hasPendingWrites && (typeof navigator === 'undefined' || navigator.onLine)) return;
      const list: Song[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Song));
      writeCachedSongs(list);
      onData(list);
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn("Realtime songs listener temporarily offline:", err);
        return;
      }
      console.error("Realtime songs listener error:", err);
      if (onError) onError(err);
    }
  );
}

function normalizeGuestbookMessageDoc(id: string, rawData: Record<string, unknown>): GuestbookMessage {
  const createdAt =
    normalizeRsvpTimestamp(rawData?.createdAt ?? rawData?.submittedAt ?? rawData?.updatedAt) ||
    new Date().toISOString();
  return {
    id,
    name: String(rawData?.name ?? rawData?.nome ?? 'Convidado').trim().slice(0, 140) || 'Convidado',
    content: String(rawData?.content ?? rawData?.message ?? rawData?.recado ?? '').trim().slice(0, 2000),
    adminReply: String(rawData?.adminReply ?? '').trim().slice(0, 2000),
    createdAt,
    approved: Boolean(rawData?.approved),
  };
}

export function subscribeToMessages(
  onData: (messages: GuestbookMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  return onSnapshot(
    collection(firestoreDb, "messages"),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.metadata.fromCache && snap.empty && !snap.metadata.hasPendingWrites && (typeof navigator === 'undefined' || navigator.onLine)) return;
      const list: GuestbookMessage[] = [];
      snap.forEach((d) => {
        const msg = normalizeGuestbookMessageDoc(d.id, d.data() as Record<string, unknown>);
        if (msg.content) list.push(msg);
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(list);
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn("Realtime messages listener temporarily offline:", err);
        return;
      }
      console.error("Realtime messages listener error:", err);
      if (onError) onError(err);
    }
  );
}

export function subscribeToWhitelist(
  onData: (names: string[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  return onSnapshot(
    doc(firestoreDb, "settings", "whitelist_names"),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data?.names)) {
          try {
            localStorage.setItem("wedding_guest_whitelist", JSON.stringify(data.names));
          } catch {
            // ignore
          }
          onData(data.names);
        }
      }
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn("Realtime whitelist listener temporarily offline:", err);
        return;
      }
      console.error("Realtime whitelist listener error:", err);
      if (onError) onError(err);
    }
  );
}

// Whitelisted Whitelist Names for attendance RSVP
export async function getWhitelistNames(): Promise<string[]> {
  const path = "whitelist";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getCollectionServerFirst(collection(firestoreDb, "whitelist"));
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      const names: string[] = [];
      snap.forEach(doc => {
        const d = doc.data();
        if (d.name) names.push(d.name);
      });
      return names;
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar lista de nomes; usando cache local.", e);
      } else {
        handleFirestoreError(e, OperationType.LIST, path);
      }
    }
  }
  
  return JSON.parse(localStorage.getItem("wedding_guest_whitelist") || "[]");
}

export async function saveWhitelistNames(names: string[]): Promise<void> {
  const path = "settings/whitelist_names";
  const cleanedNames = Array.from(
    new Set(
      (Array.isArray(names) ? names : [])
        .map((n) => String(n || "").trim().slice(0, 160))
        .filter(Boolean)
    )
  ).slice(0, 1000);

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      const docRef = doc(firestoreDb, "settings", "whitelist_names");
      await withFirestoreTimeout(setDoc(docRef, { names: cleanedNames }, { merge: false }));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }
  localStorage.setItem("wedding_guest_whitelist", JSON.stringify(cleanedNames));
}

// Alternate helper to support both document list or single settings array
export async function getUnifiedWhitelist(): Promise<string[]> {
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, "settings", "whitelist_names");
      const snap = await withFirestoreTimeout(
        getDoc(docRef),
        8000,
        'Tempo limite ao carregar lista de convidados.'
      );
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.exists()) {
        const data = snap.data();
        if (data.names && Array.isArray(data.names)) {
          try {
            localStorage.setItem("wedding_guest_whitelist", JSON.stringify(data.names));
          } catch {
            // ignore
          }
          return data.names;
        }
      }
      return [];
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar lista de convidados; usando cache local.", e);
      } else {
        console.error("Error loading whitelist list document:", e);
      }
    }
  }
  const local = localStorage.getItem("wedding_guest_whitelist");
  return JSON.parse(local || "[]");
}

const WHITELIST_PROFILES_CACHE_KEY = 'wedding_whitelist_profiles_v1';
const SUPPLIERS_CACHE_KEY = 'wedding_suppliers_v1';

function sanitizeWhitelistProfilesDoc(raw: Partial<WhitelistProfilesDoc> | null | undefined): WhitelistProfilesDoc {
  const list = Array.isArray(raw?.profiles) ? raw!.profiles : [];
  const seen = new Set<string>();
  const cleanedProfiles: WhitelistGuestProfile[] = [];
  for (const item of list) {
    const name = String(item?.name || '').trim().slice(0, 160);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleanedProfiles.push({
      name,
      category: item?.category === 'child' ? 'child' : 'adult',
      phone: String(item?.phone || '').trim().slice(0, 40),
    });
    if (cleanedProfiles.length >= 1000) break;
  }
  return {
    profiles: cleanedProfiles,
    ...(raw?.seededPresetGuestsV1 !== undefined ? { seededPresetGuestsV1: Boolean(raw.seededPresetGuestsV1) } : {}),
    updatedAt: String(raw?.updatedAt || new Date().toISOString()).slice(0, 64),
  };
}

export async function getWhitelistProfiles(): Promise<WhitelistProfilesDoc> {
  const path = "settings/whitelist_profiles";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, "settings", "whitelist_profiles");
      const snap = await withFirestoreTimeout(
        getDoc(docRef),
        8000,
        'Tempo limite ao carregar perfis da lista de convidados.'
      );
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.exists()) {
        const sanitized = sanitizeWhitelistProfilesDoc(snap.data() as WhitelistProfilesDoc);
        try {
          localStorage.setItem(WHITELIST_PROFILES_CACHE_KEY, JSON.stringify(sanitized));
        } catch {
          // ignore
        }
        return sanitized;
      }
      return { profiles: [], seededPresetGuestsV1: false };
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar perfis da lista de convidados; usando cache local.", e);
      } else {
        handleFirestoreError(e, OperationType.GET, path);
      }
    }
  }
  try {
    const raw = localStorage.getItem(WHITELIST_PROFILES_CACHE_KEY);
    return raw ? sanitizeWhitelistProfilesDoc(JSON.parse(raw)) : { profiles: [], seededPresetGuestsV1: false };
  } catch {
    return { profiles: [], seededPresetGuestsV1: false };
  }
}

export async function saveWhitelistProfiles(docData: WhitelistProfilesDoc): Promise<WhitelistProfilesDoc> {
  const path = "settings/whitelist_profiles";
  const payload = sanitizeWhitelistProfilesDoc({
    ...docData,
    updatedAt: new Date().toISOString(),
  });

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(
        setDoc(doc(firestoreDb, "settings", "whitelist_profiles"), stripUndefined(payload))
      );
      try {
        localStorage.setItem(WHITELIST_PROFILES_CACHE_KEY, JSON.stringify(payload));
      } catch {
        // ignore
      }
      return payload;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  localStorage.setItem(WHITELIST_PROFILES_CACHE_KEY, JSON.stringify(payload));
  return payload;
}

export function subscribeToWhitelistProfiles(
  onData: (data: WhitelistProfilesDoc) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  return onSnapshot(
    doc(firestoreDb, "settings", "whitelist_profiles"),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.metadata.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) return;
      if (snap.exists()) {
        const sanitized = sanitizeWhitelistProfilesDoc(snap.data() as WhitelistProfilesDoc);
        try {
          localStorage.setItem(WHITELIST_PROFILES_CACHE_KEY, JSON.stringify(sanitized));
        } catch {
          // ignore
        }
        onData(sanitized);
      }
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn("Realtime whitelist_profiles listener temporarily offline:", err);
        return;
      }
      console.error("Realtime whitelist_profiles listener error:", err);
      if (onError) onError(err);
    }
  );
}

// Per-event Whitelist (Casamento, Cha de Panela, Cha de Lingerie)
function getEventWhitelistNamesDocId(eventType: RsvpEventType): string {
  if (eventType === 'cha_panela') return 'whitelist_cha_panela_names';
  if (eventType === 'cha_lingerie') return 'whitelist_lingerie_names';
  return 'whitelist_names';
}

function getEventWhitelistProfilesDocId(eventType: RsvpEventType): string {
  if (eventType === 'cha_panela') return 'whitelist_cha_panela_profiles';
  if (eventType === 'cha_lingerie') return 'whitelist_lingerie_profiles';
  return 'whitelist_profiles';
}

function getEventWhitelistLocalStorageKeys(eventType: RsvpEventType) {
  if (eventType === 'cha_panela') {
    return {
      namesKey: 'wedding_guest_whitelist_cha_panela',
      profilesKey: 'wedding_whitelist_profiles_cha_panela_v1',
    };
  }
  if (eventType === 'cha_lingerie') {
    return {
      namesKey: 'wedding_guest_whitelist_cha_lingerie',
      profilesKey: 'wedding_whitelist_profiles_cha_lingerie_v1',
    };
  }
  return {
    namesKey: 'wedding_guest_whitelist',
    profilesKey: WHITELIST_PROFILES_CACHE_KEY,
  };
}

export async function getEventWhitelistNames(eventType: RsvpEventType): Promise<string[]> {
  if (eventType === 'casamento') return getUnifiedWhitelist();
  const docId = getEventWhitelistNamesDocId(eventType);
  const { namesKey } = getEventWhitelistLocalStorageKeys(eventType);
  const path = `settings/${docId}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await withFirestoreTimeout(
        getDoc(doc(firestoreDb, "settings", docId)),
        8000,
        'Tempo limite ao carregar lista de convidados do evento.'
      );
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data?.names)) {
          try {
            localStorage.setItem(namesKey, JSON.stringify(data.names));
          } catch {
            // ignore
          }
          return data.names;
        }
      }
      return [];
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn(`Firestore offline ao carregar ${path}; usando cache local.`, e);
      } else {
        handleFirestoreError(e, OperationType.GET, path);
      }
    }
  }
  try {
    return JSON.parse(localStorage.getItem(namesKey) || "[]");
  } catch {
    return [];
  }
}

export async function saveEventWhitelistNames(eventType: RsvpEventType, names: string[]): Promise<void> {
  if (eventType === 'casamento') {
    await saveWhitelistNames(names);
    return;
  }
  const docId = getEventWhitelistNamesDocId(eventType);
  const { namesKey } = getEventWhitelistLocalStorageKeys(eventType);
  const path = `settings/${docId}`;
  const cleanedNames = Array.from(
    new Set(
      (Array.isArray(names) ? names : [])
        .map((n) => String(n || "").trim().slice(0, 160))
        .filter(Boolean)
    )
  ).slice(0, 1000);

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(setDoc(doc(firestoreDb, "settings", docId), { names: cleanedNames }, { merge: false }));
      try {
        localStorage.setItem(namesKey, JSON.stringify(cleanedNames));
      } catch {
        // ignore
      }
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }
  localStorage.setItem(namesKey, JSON.stringify(cleanedNames));
}

export function subscribeToEventWhitelist(
  eventType: RsvpEventType,
  onData: (names: string[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (eventType === 'casamento') return subscribeToWhitelist(onData, onError);
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  const docId = getEventWhitelistNamesDocId(eventType);
  const { namesKey } = getEventWhitelistLocalStorageKeys(eventType);
  return onSnapshot(
    doc(firestoreDb, "settings", docId),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data?.names)) {
          try {
            localStorage.setItem(namesKey, JSON.stringify(data.names));
          } catch {
            // ignore
          }
          onData(data.names);
        }
      }
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        return;
      }
      console.error(`Realtime ${docId} listener error:`, err);
      if (onError) onError(err);
    }
  );
}

export async function getEventWhitelistProfiles(eventType: RsvpEventType): Promise<WhitelistProfilesDoc> {
  if (eventType === 'casamento') return getWhitelistProfiles();
  const docId = getEventWhitelistProfilesDocId(eventType);
  const { profilesKey } = getEventWhitelistLocalStorageKeys(eventType);
  const path = `settings/${docId}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await withFirestoreTimeout(
        getDoc(doc(firestoreDb, "settings", docId)),
        8000,
        'Tempo limite ao carregar perfis do evento.'
      );
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.exists()) {
        const sanitized = sanitizeWhitelistProfilesDoc(snap.data() as WhitelistProfilesDoc);
        try {
          localStorage.setItem(profilesKey, JSON.stringify(sanitized));
        } catch {
          // ignore
        }
        return sanitized;
      }
      return { profiles: [] };
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
      } else {
        handleFirestoreError(e, OperationType.GET, path);
      }
    }
  }
  try {
    const raw = localStorage.getItem(profilesKey);
    return raw ? sanitizeWhitelistProfilesDoc(JSON.parse(raw)) : { profiles: [] };
  } catch {
    return { profiles: [] };
  }
}

export async function saveEventWhitelistProfiles(
  eventType: RsvpEventType,
  docData: WhitelistProfilesDoc
): Promise<WhitelistProfilesDoc> {
  if (eventType === 'casamento') return saveWhitelistProfiles(docData);
  const docId = getEventWhitelistProfilesDocId(eventType);
  const { profilesKey } = getEventWhitelistLocalStorageKeys(eventType);
  const path = `settings/${docId}`;
  const payload = sanitizeWhitelistProfilesDoc({
    ...docData,
    updatedAt: new Date().toISOString(),
  });

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(setDoc(doc(firestoreDb, "settings", docId), stripUndefined(payload)));
      try {
        localStorage.setItem(profilesKey, JSON.stringify(payload));
      } catch {
        // ignore
      }
      return payload;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }
  localStorage.setItem(profilesKey, JSON.stringify(payload));
  return payload;
}

export function subscribeToEventWhitelistProfiles(
  eventType: RsvpEventType,
  onData: (data: WhitelistProfilesDoc) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (eventType === 'casamento') return subscribeToWhitelistProfiles(onData, onError);
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  const docId = getEventWhitelistProfilesDocId(eventType);
  const { profilesKey } = getEventWhitelistLocalStorageKeys(eventType);
  return onSnapshot(
    doc(firestoreDb, "settings", docId),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.metadata.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) return;
      if (snap.exists()) {
        const sanitized = sanitizeWhitelistProfilesDoc(snap.data() as WhitelistProfilesDoc);
        try {
          localStorage.setItem(profilesKey, JSON.stringify(sanitized));
        } catch {
          // ignore
        }
        onData(sanitized);
      }
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        return;
      }
      console.error(`Realtime ${docId} listener error:`, err);
      if (onError) onError(err);
    }
  );
}

// Suppliers (Admin-only collection)
export async function getSuppliers(): Promise<Supplier[]> {
  const path = "suppliers";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getCollectionServerFirst(collection(firestoreDb, "suppliers"));
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      const list: Supplier[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as Supplier);
      });
      list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
      try {
        localStorage.setItem(SUPPLIERS_CACHE_KEY, JSON.stringify(list));
      } catch {
        // ignore
      }
      return list;
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar fornecedores; usando cache local.", e);
      } else {
        handleFirestoreError(e, OperationType.LIST, path);
      }
    }
  }
  try {
    const local = localStorage.getItem(SUPPLIERS_CACHE_KEY);
    const parsed: Supplier[] = local ? JSON.parse(local) : [];
    return parsed.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  } catch {
    return [];
  }
}

export async function saveSupplier(supplier: Supplier): Promise<Supplier> {
  const safeId = String(supplier.id || `sup_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `suppliers/${safeId}`;
  const cleaned: Supplier = {
    id: safeId,
    nome: String(supplier.nome || '').trim().slice(0, 160),
    profissao: String(supplier.profissao || '').trim().slice(0, 160),
    telefone: String(supplier.telefone || '').trim().slice(0, 40),
    createdAt: String(supplier.createdAt || new Date().toISOString()).slice(0, 64),
  };

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(setDoc(doc(firestoreDb, "suppliers", safeId), stripUndefined(cleaned)));
      return cleaned;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const list = await getSuppliers();
  const idx = list.findIndex((s) => s.id === safeId);
  if (idx >= 0) list[idx] = cleaned;
  else list.push(cleaned);
  localStorage.setItem(SUPPLIERS_CACHE_KEY, JSON.stringify(list));
  return cleaned;
}

export async function deleteSupplier(id: string): Promise<void> {
  const path = `suppliers/${id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(deleteDoc(doc(firestoreDb, "suppliers", id)));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }
  const list = await getSuppliers();
  const filtered = list.filter((s) => s.id !== id);
  localStorage.setItem(SUPPLIERS_CACHE_KEY, JSON.stringify(filtered));
}

export function subscribeToSuppliers(
  onData: (suppliers: Supplier[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  return onSnapshot(
    collection(firestoreDb, "suppliers"),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.metadata.fromCache && (typeof navigator === 'undefined' || navigator.onLine)) return;
      const list: Supplier[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as Supplier));
      list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
      try {
        localStorage.setItem(SUPPLIERS_CACHE_KEY, JSON.stringify(list));
      } catch {
        // ignore
      }
      onData(list);
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn("Realtime suppliers listener temporarily offline:", err);
        return;
      }
      console.error("Realtime suppliers listener error:", err);
      if (onError) onError(err);
    }
  );
}

// Gifts list
export async function getGifts(): Promise<Gift[]> {
  const path = "gifts";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getCollectionServerFirst(collection(firestoreDb, "gifts"));
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      const list: Gift[] = [];
      snap.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as Gift);
      });
      const deduped = dedupeGifts(list);
      writeCachedGifts(deduped);
      return deduped;
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar presentes; usando cache local.", e);
      } else {
        handleFirestoreError(e, OperationType.LIST, path);
      }
    }
  }

  const local = readCachedGifts();
  return dedupeGifts(local);
}

export async function saveGift(gift: Gift): Promise<void> {
  const path = `gifts/${gift.id}`;
  const rawValue = Number(gift.value);
  const safeValue = Number.isFinite(rawValue) ? Math.max(0, Math.min(1_000_000, rawValue)) : 0;
  const rawTotalShares = Number(gift.totalShares || 0);
  const rawAvailableShares = Number(gift.availableShares || 0);
  const rawQuantity = Number(gift.quantity || 0);
  const rawOrder = Number(gift.order);

  const rawEvent = String(gift.event || '').trim().toLowerCase();
  const validEventTags = new Set(['casamento', 'panela', 'cha_panela', 'lingerie', 'cha_lingerie']);
  const safeEvent = validEventTags.has(rawEvent) ? (rawEvent as GiftEventTag) : undefined;
  const rawScope = String(gift.scope || '').trim().toLowerCase();
  const safeScope = validEventTags.has(rawScope) ? (rawScope as GiftEventTag) : undefined;

  const payload = stripUndefined({
    title: String(gift.title || '').trim().slice(0, 240) || 'Presente',
    description: String(gift.description || "").slice(0, 1000),
    value: safeValue,
    coverUrl: normalizeGitHubUploadsUrl(gift.coverUrl).slice(0, 4096),
    link: String(gift.link || "").slice(0, 4096),
    qrCode: normalizeGitHubUploadsUrl(gift.qrCode || "").slice(0, 4096),
    paymentMessage: String(gift.paymentMessage || "").slice(0, 1000),
    totalShares: Number.isFinite(rawTotalShares) ? Math.max(0, Math.min(10000, Math.round(rawTotalShares))) : 0,
    availableShares: Number.isFinite(rawAvailableShares) ? Math.max(0, Math.min(10000, Math.round(rawAvailableShares))) : 0,
    quantity: Number.isFinite(rawQuantity) ? Math.max(0, Math.min(10000, Math.round(rawQuantity))) : 0,
    pixLink: String(gift.pixLink || "").slice(0, 4096),
    order: Number.isFinite(rawOrder) ? Math.max(-1000, Math.min(100000, Math.round(rawOrder))) : 0,
    ...(safeEvent ? { event: safeEvent } : {}),
    ...(safeScope ? { scope: safeScope } : {}),
  });

  assertNoBase64Payload(payload);

  if (new Blob([JSON.stringify(payload)]).size > 950_000) {
    throw new Error("Este item excedeu o limite do banco (1 MB). Use uma URL pública gerada pelo carregador de mídia.");
  }

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(setDoc(doc(firestoreDb, "gifts", gift.id), payload));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const gifts = await getGifts();
  const normalizedGift = { ...gift, ...payload };
  const idx = gifts.findIndex(g => g.id === gift.id);
  if (idx > -1) gifts[idx] = normalizedGift;
  else gifts.push(normalizedGift);
  writeCachedGifts(gifts);
}

export interface MigrationConfig {
  giftsInitialized: boolean;
  albumInitialized?: boolean;
  initializedAt?: string;
  migratedAt?: string;
  source?: string;
  giftCount?: number;
}

export async function getMigrationConfig(): Promise<MigrationConfig | null> {
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const docRef = doc(firestoreDb, 'config', 'migration');
      const snap = await withFirestoreTimeout(
        getDoc(docRef),
        6000,
        'Tempo limite ao verificar estado de migração.'
      );
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.exists()) {
        const data = snap.data() as MigrationConfig;
        const normalized: MigrationConfig = {
          giftsInitialized: Boolean(data?.giftsInitialized),
          ...(typeof data?.albumInitialized === 'boolean' ? { albumInitialized: data.albumInitialized } : {}),
          ...(data?.initializedAt ? { initializedAt: String(data.initializedAt) } : {}),
          ...(data?.migratedAt ? { migratedAt: String(data.migratedAt) } : {}),
          ...(data?.source ? { source: String(data.source) } : {}),
          ...(typeof data?.giftCount === 'number' ? { giftCount: data.giftCount } : {}),
        };
        try {
          localStorage.setItem(MIGRATION_CACHE_KEY, JSON.stringify(normalized));
        } catch {
          // ignore
        }
        return normalized;
      }
      return null;
    } catch (e) {
      console.warn('Could not read config/migration:', e);
    }
  }
  try {
    const raw = localStorage.getItem(MIGRATION_CACHE_KEY);
    return raw ? (JSON.parse(raw) as MigrationConfig) : null;
  } catch {
    return null;
  }
}

export async function markGiftsMigrationInitialized(params: {
  source: string;
  giftCount: number;
  albumInitialized?: boolean;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const payload: MigrationConfig = stripUndefined({
    giftsInitialized: true,
    ...(typeof params.albumInitialized === 'boolean' ? { albumInitialized: params.albumInitialized } : {}),
    initializedAt: nowIso,
    migratedAt: nowIso,
    source: String(params.source || 'firestore').slice(0, 120),
    giftCount: Math.max(0, Math.min(5000, Math.round(Number(params.giftCount) || 0))),
  });
  try {
    localStorage.setItem(MIGRATION_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(
        setDoc(doc(firestoreDb, 'config', 'migration'), payload, { merge: true }),
        12000,
        'Tempo limite ao gravar config/migration no Firestore.'
      );
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, 'config/migration');
    }
  }
}

function normalizeLegacyGiftRecord(raw: any, fallbackIndex: number): Gift | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title ?? raw.name ?? raw.titulo ?? '').trim();
  const id = String(raw.id || '').trim();
  if (!id && !title) return null;
  const rawCover = String(raw.coverUrl ?? raw.image ?? raw.imageUrl ?? raw.cover ?? '').trim();
  const normalizedCover = containsBase64DataUrl(rawCover) ? '' : normalizeGitHubUploadsUrl(rawCover);
  const rawQr = String(raw.qrCode ?? '').trim();
  const normalizedQr = containsBase64DataUrl(rawQr) ? '' : normalizeGitHubUploadsUrl(rawQr);
  const parsedValue = Number(raw.value ?? raw.price ?? raw.valor ?? 0);
  const parsedOrder = Number(raw.order);
  return {
    id: id || `gift-recovered-${fallbackIndex}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}`,
    title: title || 'Presente',
    description: String(raw.description ?? raw.descricao ?? '').trim(),
    value: Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 100,
    coverUrl: normalizedCover,
    link: String(raw.link ?? '').trim(),
    qrCode: normalizedQr,
    paymentMessage: String(raw.paymentMessage ?? '').trim(),
    totalShares: Number(raw.totalShares ?? 0) || 0,
    availableShares: Number(raw.availableShares ?? 0) || 0,
    quantity: Number(raw.quantity ?? 1) || 1,
    pixLink: String(raw.pixLink ?? '').trim(),
    order: Number.isFinite(parsedOrder) ? parsedOrder : fallbackIndex,
  };
}

export function recoverLegacyGiftsFromLocalStorage(): {
  gifts: Gift[];
  giftOrderIds: string[];
  hiddenDefaultGiftIds: string[];
  sourceKey: string;
} {
  if (typeof window === 'undefined') {
    return { gifts: [], giftOrderIds: [], hiddenDefaultGiftIds: [], sourceKey: '' };
  }

  let recoveredOrderIds: string[] = [];
  let recoveredHiddenIds: string[] = [];
  for (const sKey of [
    SETTINGS_CACHE_KEY,
    'wedding_settings_v3',
    'wedding_settings_v2',
    'wedding_settings_v1',
  ]) {
    try {
      const raw = localStorage.getItem(sKey);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<Settings>;
      if (recoveredOrderIds.length === 0 && Array.isArray(parsed?.giftOrderIds) && parsed.giftOrderIds.length > 0) {
        recoveredOrderIds = parsed.giftOrderIds.map((id) => String(id)).filter(Boolean);
      }
      if (recoveredHiddenIds.length === 0 && Array.isArray(parsed?.hiddenDefaultGiftIds) && parsed.hiddenDefaultGiftIds.length > 0) {
        recoveredHiddenIds = parsed.hiddenDefaultGiftIds.map((id) => String(id)).filter(Boolean);
      }
    } catch {
      // ignore malformed settings cache
    }
  }

  const staticCandidateKeys = [
    GIFTS_CACHE_KEY,
    'wedding_gifts_v3',
    'wedding_gifts_v2',
    'wedding_gifts_v1',
    'wedding_gifts',
    'gifts',
    'presentes',
    'wedding_presentes',
    'wedding_admin_gifts',
    'wedding_searched_gifts',
  ];

  // Also scan any dynamic legacy keys related to gifts/presentes/searched items
  const dynamicKeys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        /(gift|presente|searched)/i.test(k) &&
        !staticCandidateKeys.includes(k) &&
        !k.includes('migration') &&
        !k.includes('ratios')
      ) {
        dynamicKeys.push(k);
      }
    }
  } catch {
    // ignore storage iteration errors
  }

  const candidateKeys = [...staticCandidateKeys, ...dynamicKeys];
  const mergedById = new Map<string, Gift>();
  const sourceKeysUsed: string[] = [];

  for (const key of candidateKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const listRaw = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as any).gifts)
          ? (parsed as any).gifts
          : null;
      if (!Array.isArray(listRaw) || listRaw.length === 0) continue;
      const normalized = listRaw
        .map((item, idx) => normalizeLegacyGiftRecord(item, idx))
        .filter((item): item is Gift => Boolean(item));
      if (normalized.length > 0) {
        sourceKeysUsed.push(key);
        for (const item of normalized) {
          const existing = mergedById.get(item.id);
          if (!existing) {
            mergedById.set(item.id, item);
          } else {
            // Preserve non-empty coverUrl / description / title across versions
            mergedById.set(item.id, {
              ...item,
              ...existing,
              coverUrl: existing.coverUrl || item.coverUrl,
              description: existing.description || item.description,
              link: existing.link || item.link,
              pixLink: existing.pixLink || item.pixLink,
              qrCode: existing.qrCode || item.qrCode,
            });
          }
        }
      }
    } catch {
      // ignore malformed key
    }
  }

  let mergedGifts = Array.from(mergedById.values());
  if (mergedGifts.length > 0 && recoveredOrderIds.length > 0) {
    const rankMap = new Map<string, number>(recoveredOrderIds.map((id, idx) => [id, idx]));
    mergedGifts = [...mergedGifts]
      .sort((a, b) => {
        const ra = rankMap.has(a.id) ? rankMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
        const rb = rankMap.has(b.id) ? rankMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
        if (ra !== rb) return ra - rb;
        return compareNumericOrder(a, b);
      })
      .map((g, idx) => ({ ...g, order: idx }));
  } else {
    mergedGifts = dedupeGifts(mergedGifts).map((g, idx) => ({
      ...g,
      order: Number.isFinite(Number(g.order)) ? Number(g.order) : idx,
    }));
  }

  return {
    gifts: mergedGifts,
    giftOrderIds: recoveredOrderIds,
    hiddenDefaultGiftIds: recoveredHiddenIds,
    sourceKey: sourceKeysUsed.join(', '),
  };
}

export async function saveGiftsMigrationBatch(giftsToPersist: Gift[]): Promise<Gift[]> {
  if (!giftsToPersist || giftsToPersist.length === 0) return [];
  const normalized = dedupeGifts(giftsToPersist).map((gift, index) => ({
    ...gift,
    coverUrl: containsBase64DataUrl(gift.coverUrl) ? '' : normalizeGitHubUploadsUrl(gift.coverUrl).slice(0, 4096),
    qrCode: containsBase64DataUrl(gift.qrCode) ? '' : normalizeGitHubUploadsUrl(gift.qrCode || '').slice(0, 4096),
    order: Number.isFinite(Number(gift.order)) ? Number(gift.order) : index,
  }));

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      const CHUNK_SIZE = 400;
      for (let i = 0; i < normalized.length; i += CHUNK_SIZE) {
        const chunk = normalized.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestoreDb);
        chunk.forEach((gift) => {
          const docRef = doc(firestoreDb, 'gifts', gift.id);
          batch.set(
            docRef,
            stripUndefined({
              title: String(gift.title || '').trim().slice(0, 240),
              description: String(gift.description || '').slice(0, 1000),
              value: Number(gift.value) || 0,
              coverUrl: gift.coverUrl || '',
              link: String(gift.link || '').slice(0, 4096),
              qrCode: gift.qrCode || '',
              paymentMessage: String(gift.paymentMessage || '').slice(0, 1000),
              totalShares: Number(gift.totalShares || 0),
              availableShares: Number(gift.availableShares || 0),
              quantity: Number(gift.quantity || 1),
              pixLink: String(gift.pixLink || '').slice(0, 4096),
              order: gift.order,
            }),
            { merge: true }
          );
        });
        await withFirestoreTimeout(
          batch.commit(),
          25000,
          'Tempo limite ao migrar presentes para o Firestore.'
        );
      }
      writeCachedGifts(normalized);
      return normalized;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, 'gifts/migration-batch');
    }
  }

  writeCachedGifts(normalized);
  return normalized;
}

export async function saveGiftsOrder(
  orderedGifts: Gift[],
  existingGiftIds?: Set<string>,
  existingOrderMap?: Map<string, number>,
  forceWriteAllExisting = false
): Promise<void> {
  const path = "gifts/batch-order";
  const normalized = orderedGifts.map((gift, index) => ({
    ...gift,
    order: index,
  }));

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();

      // Verify which gift IDs actually exist in Firestore so missing catalog docs receive full validated fields
      let serverExistingIds = new Set<string>(existingGiftIds || []);
      try {
        const snap = await getCollectionServerFirst(collection(firestoreDb, "gifts"));
        const liveIds = new Set<string>();
        snap.forEach((d) => liveIds.add(d.id));
        serverExistingIds = liveIds;
      } catch {
        // Fallback to caller-provided existingGiftIds if server list check is unavailable
      }

      const itemsToWrite = normalized.filter((gift) => {
        if (!serverExistingIds.has(gift.id)) {
          return true;
        }
        if (forceWriteAllExisting || !existingOrderMap) {
          return true;
        }
        return existingOrderMap.get(gift.id) !== gift.order;
      });

      if (itemsToWrite.length === 0) {
        writeCachedGifts(normalized);
        return;
      }

      const CHUNK_SIZE = 400;
      for (let i = 0; i < itemsToWrite.length; i += CHUNK_SIZE) {
        const chunk = itemsToWrite.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestoreDb);
        chunk.forEach((gift) => {
          const docRef = doc(firestoreDb, "gifts", gift.id);
          if (serverExistingIds.has(gift.id)) {
            batch.set(docRef, { order: gift.order }, { merge: true });
          } else {
            const safeCoverUrl = containsBase64DataUrl(gift.coverUrl)
              ? ""
              : normalizeGitHubUploadsUrl(gift.coverUrl).slice(0, 4096);
            const safeQrCode = containsBase64DataUrl(gift.qrCode)
              ? ""
              : normalizeGitHubUploadsUrl(gift.qrCode || "").slice(0, 4096);
            const numericVal = Number(gift.value);
            const safeVal = Number.isFinite(numericVal) ? Math.max(0, Math.min(1_000_000, numericVal)) : 0;
            const validEventTags = new Set(['casamento', 'panela', 'cha_panela', 'lingerie', 'cha_lingerie']);
            const safeEv = validEventTags.has(String(gift.event || '').trim().toLowerCase())
              ? (String(gift.event).trim().toLowerCase() as GiftEventTag)
              : undefined;
            const safeSc = validEventTags.has(String(gift.scope || '').trim().toLowerCase())
              ? (String(gift.scope).trim().toLowerCase() as GiftEventTag)
              : undefined;
            const fullPayload = stripUndefined({
              title: String(gift.title || "Presente").trim().slice(0, 240) || "Presente",
              description: String(gift.description || "").slice(0, 1000),
              value: safeVal,
              coverUrl: safeCoverUrl,
              link: String(gift.link || "").slice(0, 4096),
              qrCode: safeQrCode,
              paymentMessage: String(gift.paymentMessage || "").slice(0, 1000),
              totalShares: Math.max(0, Math.min(10000, Math.round(Number(gift.totalShares || 0) || 0))),
              availableShares: Math.max(0, Math.min(10000, Math.round(Number(gift.availableShares || 0) || 0))),
              quantity: Math.max(0, Math.min(10000, Math.round(Number(gift.quantity || 0) || 0))),
              pixLink: String(gift.pixLink || "").slice(0, 4096),
              order: gift.order,
              ...(safeEv ? { event: safeEv } : {}),
              ...(safeSc ? { scope: safeSc } : {}),
            });
            assertNoBase64Payload(fullPayload);
            batch.set(docRef, fullPayload, { merge: true });
          }
        });
        await withFirestoreTimeout(
          batch.commit(),
          20000,
          "Tempo limite ao salvar a nova ordem dos presentes no Firebase. Tente novamente."
        );
      }
      writeCachedGifts(normalized);
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  writeCachedGifts(normalized);
}

export async function seedChaPanelaGiftsBatch(
  seedItems: Gift[]
): Promise<{ created: number; updated: number; skipped: number; total: number }> {
  const path = "gifts/seed-cha-panela";
  const existing = await getGifts();
  const existingById = new Map(existing.map((g) => [g.id, g]));

  const toWrite: Array<{ item: Gift; isUpdate: boolean }> = [];
  for (const item of seedItems) {
    const prev = existingById.get(item.id);
    if (!prev) {
      toWrite.push({ item, isUpdate: false });
      continue;
    }
    const prevUrl = String(prev.coverUrl || "").trim();
    const prevTitle = String(prev.title || "").trim();
    const OLD_UTENSIL_TITLES = new Set([
      "Espátula de Silicone", "Pincel Culinário", "Descascador de Legumes",
      "Peneira de Inox", "Funil Dobrável", "Colher de Bambu", "Escova de Pia",
      "Amassador de Alho", "Cortador de Pizza", "Concha de Silicone",
      "Saboneteira de Cerâmica", "Porta-Esponja", "Dispenser de Detergente",
      "Mini Bowls",
    ]);
    const isOldPlaceholder =
      !prevUrl ||
      prevUrl.includes("images.unsplash.com") ||
      prevUrl.includes("mlcdn.com.br") ||
      prevUrl.includes("676314-MLB82164010828") ||
      OLD_UTENSIL_TITLES.has(prevTitle);
    if (isOldPlaceholder) {
      toWrite.push({
        item: {
          ...prev,
          title: item.title,
          description: item.description,
          coverUrl: item.coverUrl,
          event: "panela" as GiftEventTag,
          scope: "panela" as GiftEventTag,
        },
        isUpdate: true,
      });
    }
  }

  const createdCount = toWrite.filter((w) => !w.isUpdate).length;
  const updatedCount = toWrite.filter((w) => w.isUpdate).length;

  if (toWrite.length === 0) {
    return { created: 0, updated: 0, skipped: seedItems.length, total: existing.length };
  }

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      const CHUNK_SIZE = 400;
      for (let i = 0; i < toWrite.length; i += CHUNK_SIZE) {
        const chunk = toWrite.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestoreDb);
        chunk.forEach(({ item: gift }, offsetIdx) => {
          const docRef = doc(firestoreDb, "gifts", gift.id);
          const payload = stripUndefined({
            title: String(gift.title || "Presente").trim().slice(0, 240) || "Presente",
            description: String(gift.description || "").slice(0, 1000),
            value: Math.max(0, Math.min(190, Number(gift.value) || 0)),
            coverUrl: normalizeGitHubUploadsUrl(gift.coverUrl).slice(0, 4096),
            link: String(gift.link || "").slice(0, 4096),
            qrCode: "",
            paymentMessage: String(gift.paymentMessage || "").slice(0, 1000),
            totalShares: 0,
            availableShares: 0,
            quantity: 1,
            pixLink: "",
            order: Number.isFinite(Number(gift.order)) ? Number(gift.order) : 1001 + i + offsetIdx,
            event: "panela" as GiftEventTag,
            scope: "panela" as GiftEventTag,
          });
          assertNoBase64Payload(payload);
          batch.set(docRef, payload);
        });
        await withFirestoreTimeout(
          batch.commit(),
          25000,
          "Tempo limite ao salvar os 50 presentes do Chá de Panela no Firestore."
        );
      }
      const nextCache = dedupeGifts([
        ...existing.filter((g) => !toWrite.some((w) => w.item.id === g.id)),
        ...toWrite.map((w) => w.item),
      ]);
      writeCachedGifts(nextCache);
      return {
        created: createdCount,
        updated: updatedCount,
        skipped: seedItems.length - toWrite.length,
        total: nextCache.length,
      };
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const nextCache = dedupeGifts([
    ...existing.filter((g) => !toWrite.some((w) => w.item.id === g.id)),
    ...toWrite.map((w) => w.item),
  ]);
  writeCachedGifts(nextCache);
  return {
    created: createdCount,
    updated: updatedCount,
    skipped: seedItems.length - toWrite.length,
    total: nextCache.length,
  };
}

export async function deleteGift(id: string): Promise<void> {
  const path = `gifts/${id}`;
  const cachedFiltered = readCachedGifts().filter(g => g.id !== id);
  writeCachedGifts(cachedFiltered);

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(
        deleteDoc(doc(firestoreDb, "gifts", id)),
        12000,
        "O Firebase demorou para confirmar a exclusão do presente. Tente novamente."
      );
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }

  localStorage.setItem("wedding_gifts_v1", JSON.stringify(cachedFiltered));
}

// Songs list
export async function getSongs(): Promise<Song[]> {
  const path = "songs";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getCollectionServerFirst(collection(firestoreDb, "songs"));
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      const list: Song[] = [];
      snap.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() } as Song);
      });
      writeCachedSongs(list);
      return list;
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar playlist; usando cache local.", e);
      } else {
        handleFirestoreError(e, OperationType.LIST, path);
      }
    }
  }

  const local = localStorage.getItem("wedding_songs_v1");
  if (local) return JSON.parse(local);
  
  return [];
}

export async function saveSong(song: Song): Promise<void> {
  const path = `songs/${song.id}`;
  const payload = {
    title: song.title,
    artist: song.artist,
    spotifyUri: song.spotifyUri,
    coverUrl: song.coverUrl || "",
    audioUrl: song.audioUrl || "",
    chorusStart: Number(song.chorusStart || 0)
  };
  assertNoBase64Payload(payload);

  if (isFirebaseEnabled && firestoreDb) {
    try {
      await setDoc(doc(firestoreDb, "songs", song.id), payload);
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const songs = await getSongs();
  const fullSong = { ...song, ...payload };
  const idx = songs.findIndex(s => s.id === song.id);
  if (idx > -1) songs[idx] = fullSong;
  else songs.push(fullSong);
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

// Couple Album items
export function subscribeToAlbumItems(
  onData: (items: AlbumItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  // Fetch the whole album collection rather than orderBy("order") so docs without order are never omitted
  return onSnapshot(
    collection(firestoreDb, "album"),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      // Allow local optimistic/cached snapshots when non-empty or pending; skip only empty unhydrated initial cache
      if (snap.metadata.fromCache && snap.empty && !snap.metadata.hasPendingWrites && (typeof navigator === 'undefined' || navigator.onLine)) return;
      const list: AlbumItem[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() } as AlbumItem));
      const deduped = dedupeAlbumItems(list);
      writeCachedAlbumItems(deduped);
      onData(deduped);
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn("Realtime album listener temporarily offline:", err);
        return;
      }
      console.error("Realtime album listener error:", err);
      if (onError) onError(err);
    }
  );
}

export async function getAlbumItems(): Promise<AlbumItem[]> {
  const path = "album";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getCollectionServerFirst(collection(firestoreDb, "album"));
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      const list: AlbumItem[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as AlbumItem);
      });
      const deduped = dedupeAlbumItems(list);
      writeCachedAlbumItems(deduped);
      return deduped;
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar álbum; usando cache local.", e);
      } else {
        handleFirestoreError(e, OperationType.LIST, path);
      }
    }
  }

  const cached = readCachedAlbumItems();
  return dedupeAlbumItems(cached);
}

export async function saveAlbumItem(item: AlbumItem): Promise<void> {
  const path = `album/${item.id}`;
  const numericOrder = Number(item.order);
  const safeUrl = resolveSafeAlbumMediaUrl(item.url, item.id, item.mediaType);
  const safePosterUrl = item.posterUrl
    ? resolveSafeAlbumMediaUrl(item.posterUrl, item.id === 'album-init-1' ? 'album-init-2' : undefined, 'image')
    : '';
  const payload = stripUndefined({
    url: safeUrl,
    mediaType: item.mediaType,
    caption: item.caption || "",
    posterUrl: safePosterUrl,
    order: Number.isFinite(numericOrder) ? numericOrder : 0,
    createdAt: item.createdAt || new Date().toISOString(),
    focusX: normalizeFocusPercent(item.focusX),
    focusY: normalizeFocusPercent(item.focusY),
  });

  assertNoBase64Payload(payload);

  if (new Blob([JSON.stringify(payload)]).size > 950_000) {
    throw new Error("O arquivo excedeu o limite do documento. Vídeos e imagens pesadas devem ser enviados pelo carregador de mídia.");
  }

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(setDoc(doc(firestoreDb, "album", item.id), payload));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const items = await getAlbumItems();
  const idx = items.findIndex((i) => i.id === item.id);
  const fullItem: AlbumItem = { id: item.id, ...payload };
  if (idx > -1) items[idx] = fullItem;
  else items.push(fullItem);
  writeCachedAlbumItems(items);
}

export async function saveAlbumItemsOrder(
  orderedItems: AlbumItem[],
  existingAlbumIds?: Set<string>,
  existingOrderMap?: Map<string, number>,
  forceWriteAllExisting = true
): Promise<void> {
  const path = "album/batch-order";
  const normalized = orderedItems.map((item, index) => ({
    ...item,
    order: index,
  }));

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      const buildFullPayload = (item: AlbumItem) => {
        const resolvedUrl = resolveSafeAlbumMediaUrl(item.url, item.id, item.mediaType);
        const resolvedPoster = item.posterUrl
          ? resolveSafeAlbumMediaUrl(
              item.posterUrl,
              item.id === 'album-init-1' ? 'album-init-2' : undefined,
              'image'
            )
          : "";
        const safeUrl = containsBase64DataUrl(resolvedUrl) ? "" : resolvedUrl.slice(0, 2048);
        const safePoster = containsBase64DataUrl(resolvedPoster) ? "" : resolvedPoster.slice(0, 2048);
        if (!safeUrl) return null;
        return stripUndefined({
          url: safeUrl,
          mediaType: item.mediaType === 'video' ? ('video' as const) : ('image' as const),
          caption: String(item.caption || "").slice(0, 600),
          posterUrl: safePoster,
          order: Number.isFinite(Number(item.order)) ? Number(item.order) : 0,
          createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64),
          focusX: normalizeFocusPercent(item.focusX),
          focusY: normalizeFocusPercent(item.focusY),
        });
      };

      const itemsToWrite = normalized.filter((item) => {
        if (!item?.id) return false;
        if (!existingAlbumIds || !existingAlbumIds.has(item.id)) {
          return true;
        }
        if (forceWriteAllExisting || !existingOrderMap) {
          return true;
        }
        return existingOrderMap.get(item.id) !== item.order;
      });

      if (itemsToWrite.length === 0) {
        writeCachedAlbumItems(normalized);
        return;
      }

      const CHUNK_SIZE = 400;
      for (let i = 0; i < itemsToWrite.length; i += CHUNK_SIZE) {
        const chunk = itemsToWrite.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestoreDb);
        let writeCount = 0;
        chunk.forEach((item) => {
          const safeId = String(item.id || "").trim();
          if (!/^[a-zA-Z0-9_-]{1,128}$/.test(safeId)) return;
          const docRef = doc(firestoreDb, "album", safeId);
          // Sempre grava o payload sanitizado completo (em vez de merge parcial apenas com { order })
          // para nunca falhar hasAll/hasOnly nas Firestore Rules caso um doc ainda não exista ou tenha campo legado.
          const fullPayload = buildFullPayload(item);
          if (!fullPayload) return;
          batch.set(docRef, fullPayload);
          writeCount++;
        });
        if (writeCount > 0) {
          await withFirestoreTimeout(batch.commit(), 20000);
        }
      }
      writeCachedAlbumItems(normalized);
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  writeCachedAlbumItems(normalized);
}

export async function deleteAlbumItem(id: string): Promise<void> {
  const path = `album/${id}`;
  const cachedFiltered = readCachedAlbumItems().filter((i) => i.id !== id);
  writeCachedAlbumItems(cachedFiltered);

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(
        deleteDoc(doc(firestoreDb, "album", id)),
        12000,
        "O Firebase demorou para confirmar a exclusão do item do álbum. Tente novamente."
      );
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }

  writeCachedAlbumItems(cachedFiltered);
}

export async function saveAlbumItemsBatch(items: AlbumItem[]): Promise<void> {
  if (!items || items.length === 0) return;
  const path = "album/batch-save";

  const prepared: AlbumItem[] = items.map((item) => {
    const numericOrder = Number(item.order);
    const safeUrl = resolveSafeAlbumMediaUrl(item.url, item.id, item.mediaType);
    const safePoster = item.posterUrl
      ? resolveSafeAlbumMediaUrl(item.posterUrl, item.id === 'album-init-1' ? 'album-init-2' : undefined, 'image')
      : "";
    const clean: AlbumItem = stripUndefined({
      id: item.id,
      url: safeUrl,
      mediaType: item.mediaType,
      caption: item.caption || "",
      posterUrl: safePoster,
      order: Number.isFinite(numericOrder) ? numericOrder : 0,
      createdAt: item.createdAt || new Date().toISOString(),
      focusX: normalizeFocusPercent(item.focusX),
      focusY: normalizeFocusPercent(item.focusY),
    });
    assertNoBase64Payload(clean);
    return clean;
  });

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      const CHUNK_SIZE = 400;
      for (let i = 0; i < prepared.length; i += CHUNK_SIZE) {
        const chunk = prepared.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestoreDb);
        chunk.forEach((item) => {
          const { id, ...fields } = item;
          batch.set(doc(firestoreDb!, "album", id), fields);
        });
        await withFirestoreTimeout(
          batch.commit(),
          20000,
          "Tempo limite ao salvar o lote de fotos/vídeos no Firebase. Tente novamente."
        );
      }
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  // Only merge with localStorage in pure local/non-Firebase mode
  const existingCached = readCachedAlbumItems();
  const byId = new Map<string, AlbumItem>(existingCached.map((i) => [i.id, i]));
  prepared.forEach((clean) => byId.set(clean.id, clean));
  writeCachedAlbumItems(dedupeAlbumItems(Array.from(byId.values())));
}

export async function deleteAlbumItemsBatch(ids: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  const path = "album/batch-delete";
  const idSet = new Set(ids);
  const cachedFiltered = readCachedAlbumItems().filter((i) => !idSet.has(i.id));
  writeCachedAlbumItems(cachedFiltered);

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      const CHUNK_SIZE = 400;
      for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
        const chunk = ids.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestoreDb);
        chunk.forEach((id) => {
          batch.delete(doc(firestoreDb!, "album", id));
        });
        await withFirestoreTimeout(
          batch.commit(),
          20000,
          "Tempo limite ao excluir os itens do álbum no Firebase. Tente novamente."
        );
      }
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }

  writeCachedAlbumItems(cachedFiltered);
}

export async function cleanupDuplicateAlbumDocsInFirestore(): Promise<number> {
  if (!isFirebaseEnabled || !firestoreDb) return 0;
  try {
    const snap = await getCollectionServerFirst(collection(firestoreDb, 'album'));
    const rawItems: AlbumItem[] = [];
    snap.forEach((d) => rawItems.push({ id: d.id, ...d.data() } as AlbumItem));
    if (rawItems.length <= 1) return 0;

    const kept = dedupeAlbumItems(rawItems);
    const keptIds = new Set(kept.map((i) => i.id));
    const duplicateIds = rawItems
      .map((i) => i.id)
      .filter((id) => Boolean(id) && !keptIds.has(id));

    if (duplicateIds.length === 0) return 0;
    await deleteAlbumItemsBatch(duplicateIds);
    return duplicateIds.length;
  } catch (e) {
    console.warn('Album duplicate cleanup skipped:', e);
    return 0;
  }
}

// RSVP confirmations
function normalizeRsvpTimestamp(rawVal: unknown): string {
  if (!rawVal) return '';
  if (typeof rawVal === 'string') return rawVal.slice(0, 64);
  if (typeof rawVal === 'object' && rawVal !== null) {
    const maybeTs = rawVal as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      try {
        return maybeTs.toDate().toISOString();
      } catch {
        return '';
      }
    }
    if (typeof maybeTs.seconds === 'number') {
      return new Date(maybeTs.seconds * 1000).toISOString();
    }
  }
  return '';
}

function normalizeRsvpDoc(id: string, rawData: Record<string, unknown>): RSVP {
  const rawNome = String(rawData?.nome ?? rawData?.name ?? rawData?.guestName ?? '').trim().slice(0, 160);
  const rawStatus = String(rawData?.ira ?? rawData?.attending ?? rawData?.status ?? 'SIM')
    .trim()
    .toUpperCase();
  const ira: 'SIM' | 'NÃO' =
    rawStatus === 'NÃO' ||
    rawStatus === 'NAO' ||
    rawStatus === 'NO' ||
    rawStatus === 'FALSE' ||
    rawStatus === 'RECUSADO' ||
    rawData?.attending === false
      ? 'NÃO'
      : 'SIM';
  const rawAdultos = Number(rawData?.adultos ?? rawData?.adults ?? (ira === 'SIM' ? 1 : 0));
  const rawCriancas = Number(rawData?.criancas ?? rawData?.children ?? 0);
  const adultos = Number.isFinite(rawAdultos) ? Math.min(30, Math.max(0, rawAdultos)) : ira === 'SIM' ? 1 : 0;
  const criancas = Number.isFinite(rawCriancas) ? Math.min(30, Math.max(0, rawCriancas)) : 0;
  const telefone = String(rawData?.telefone ?? rawData?.phone ?? rawData?.whatsapp ?? '').trim().slice(0, 40);
  const observacoes = String(rawData?.observacoes ?? rawData?.notes ?? rawData?.message ?? '').trim().slice(0, 1000);
  const submittedAt =
    normalizeRsvpTimestamp(rawData?.submittedAt ?? rawData?.createdAt ?? rawData?.updatedAt) ||
    '';

  return {
    id,
    nome: rawNome || 'Convidado',
    ira,
    adultos,
    criancas,
    telefone,
    observacoes,
    submittedAt,
  };
}

function sortRsvpsNewestFirst(list: RSVP[]): RSVP[] {
  return [...list].sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
}

function getRsvpCollectionMeta(eventType: RsvpEventType = 'casamento'): {
  collectionName: 'rsvps' | 'rsvps_cha_panela' | 'rsvps_cha_lingerie';
  cacheKey: string;
} {
  if (eventType === 'cha_panela') {
    return { collectionName: 'rsvps_cha_panela', cacheKey: 'wedding_rsvps_cha_panela_v1' };
  }
  if (eventType === 'cha_lingerie') {
    return { collectionName: 'rsvps_cha_lingerie', cacheKey: 'wedding_rsvps_cha_lingerie_v1' };
  }
  return { collectionName: 'rsvps', cacheKey: 'wedding_rsvps_v1' };
}

export async function getEventRSVPs(eventType: RsvpEventType = 'casamento'): Promise<RSVP[]> {
  const { collectionName, cacheKey } = getRsvpCollectionMeta(eventType);
  const path = collectionName;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getCollectionServerFirst(collection(firestoreDb, collectionName));
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      const list: RSVP[] = [];
      snap.forEach((docSnap) => {
        list.push(normalizeRsvpDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      const sorted = sortRsvpsNewestFirst(list);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(sorted));
      } catch {
        // ignore
      }
      return sorted;
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn(`Firestore offline ao carregar confirmações (${collectionName}); usando cache local.`, e);
      } else {
        handleFirestoreError(e, OperationType.LIST, path);
      }
    }
  }

  const local = localStorage.getItem(cacheKey);
  const parsed: RSVP[] = local
    ? (JSON.parse(local) as Array<Record<string, unknown>>).map((item, idx) =>
        normalizeRsvpDoc(String(item?.id || `local_${idx}`), item || {})
      )
    : [];
  const filtered = parsed.filter(
    (r) => !extractGuestNamesFromRsvp(r).some((name) => isTestJaciariaName(name))
  );
  if (filtered.length !== parsed.length) {
    localStorage.setItem(cacheKey, JSON.stringify(filtered));
  }
  return sortRsvpsNewestFirst(filtered);
}

export function subscribeToEventRSVPs(
  eventType: RsvpEventType,
  onData: (rsvps: RSVP[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  const { collectionName, cacheKey } = getRsvpCollectionMeta(eventType);
  return onSnapshot(
    collection(firestoreDb, collectionName),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (snap.metadata.fromCache && snap.empty && !snap.metadata.hasPendingWrites && (typeof navigator === 'undefined' || navigator.onLine)) {
        return;
      }
      const list: RSVP[] = [];
      snap.forEach((d) => {
        list.push(normalizeRsvpDoc(d.id, d.data() as Record<string, unknown>));
      });
      const sorted = sortRsvpsNewestFirst(list);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(sorted));
      } catch {
        // ignore
      }
      onData(sorted);
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn(`Realtime ${collectionName} listener temporarily offline:`, err);
        return;
      }
      console.error(`Realtime ${collectionName} listener error:`, err);
      if (onError) onError(err);
    }
  );
}

export async function saveEventRSVP(
  eventType: RsvpEventType,
  rsvp: Omit<RSVP, 'id' | 'submittedAt'> & { id?: string; submittedAt?: string }
): Promise<RSVP> {
  const { collectionName, cacheKey } = getRsvpCollectionMeta(eventType);
  const safeId = (
    rsvp.id ||
    `rsvp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  )
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  const path = `${collectionName}/${safeId}`;
  const cleanedName = String(rsvp.nome || '').trim().slice(0, 160);
  if (!cleanedName) {
    throw new Error('Informe o nome do convidado antes de salvar a confirmação.');
  }
  const newRsvp: RSVP = {
    id: safeId,
    nome: cleanedName,
    ira: rsvp.ira === 'NÃO' ? 'NÃO' : 'SIM',
    adultos: Math.min(30, Math.max(0, Number(rsvp.adultos ?? 0))),
    criancas: Math.min(30, Math.max(0, Number(rsvp.criancas ?? 0))),
    telefone: String(rsvp.telefone || '').trim().slice(0, 40),
    observacoes: String(rsvp.observacoes || '').trim().slice(0, 1000),
    submittedAt: String(rsvp.submittedAt || new Date().toISOString()).slice(0, 64),
  };

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(setDoc(doc(firestoreDb, collectionName, safeId), stripUndefined(newRsvp)));
      return newRsvp;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const rsvps = await getEventRSVPs(eventType);
  const idx = rsvps.findIndex((r) => r.id === safeId);
  if (idx >= 0) rsvps[idx] = newRsvp;
  else rsvps.push(newRsvp);
  localStorage.setItem(cacheKey, JSON.stringify(rsvps));
  return newRsvp;
}

export async function updateEventRSVP(eventType: RsvpEventType, rsvp: RSVP): Promise<RSVP> {
  return saveEventRSVP(eventType, rsvp);
}

export async function deleteEventRSVP(eventType: RsvpEventType, id: string): Promise<void> {
  const { collectionName, cacheKey } = getRsvpCollectionMeta(eventType);
  const path = `${collectionName}/${id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(deleteDoc(doc(firestoreDb, collectionName, id)));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }

  const rsvps = await getEventRSVPs(eventType);
  const filtered = rsvps.filter((r) => r.id !== id);
  localStorage.setItem(cacheKey, JSON.stringify(filtered));
}

export async function getRSVPs(): Promise<RSVP[]> {
  return getEventRSVPs('casamento');
}

export function subscribeToRSVPs(
  onData: (rsvps: RSVP[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return subscribeToEventRSVPs('casamento', onData, onError);
}

export async function saveRSVP(
  rsvp: Omit<RSVP, 'id' | 'submittedAt'> & { id?: string; submittedAt?: string }
): Promise<RSVP> {
  return saveEventRSVP('casamento', rsvp);
}

export async function updateRSVP(rsvp: RSVP): Promise<RSVP> {
  return updateEventRSVP('casamento', rsvp);
}

export async function deleteRSVP(id: string): Promise<void> {
  return deleteEventRSVP('casamento', id);
}

// Shared Album (Collaborative Public Gallery)
const SHARED_ALBUM_CACHE_KEY = 'wedding_shared_album_v1';

function normalizeSharedAlbumItem(id: string, rawData: Record<string, unknown>): SharedAlbumItem {
  const rawCat = String(rawData?.category || '').trim().toLowerCase();
  const category: SharedAlbumCategory =
    rawCat === 'cha_panela' || rawCat === 'lingerie' ? rawCat : 'casamento';
  const rawType = String(rawData?.mediaType || '').trim().toLowerCase();
  const url = normalizeGitHubUploadsUrl(String(rawData?.url || '')).slice(0, 2048);
  const mediaType: 'image' | 'video' =
    rawType === 'video' || isVideoMediaUrl(url) ? 'video' : 'image';
  const posterUrl = rawData?.posterUrl
    ? normalizeGitHubUploadsUrl(String(rawData.posterUrl)).slice(0, 2048)
    : undefined;
  const rawOrder = Number(rawData?.order);
  const order =
    rawData?.order !== undefined &&
    rawData?.order !== null &&
    rawData?.order !== '' &&
    Number.isFinite(rawOrder)
      ? rawOrder
      : undefined;
  const rawAspect = String(rawData?.aspectRatio || '').trim();
  const aspectRatio: SharedAlbumAspectRatio | undefined =
    rawAspect === 'original' || rawAspect === '1/1' || rawAspect === '4/5' || rawAspect === '16/9'
      ? rawAspect
      : undefined;
  const objectPosition =
    typeof rawData?.objectPosition === 'string' && rawData.objectPosition.trim()
      ? rawData.objectPosition.trim().slice(0, 40)
      : undefined;
  const rawFx = Number(rawData?.focusX);
  const focusX =
    rawData?.focusX !== undefined && rawData?.focusX !== null && Number.isFinite(rawFx)
      ? Math.min(100, Math.max(0, Math.round(rawFx)))
      : undefined;
  const rawFy = Number(rawData?.focusY);
  const focusY =
    rawData?.focusY !== undefined && rawData?.focusY !== null && Number.isFinite(rawFy)
      ? Math.min(100, Math.max(0, Math.round(rawFy)))
      : undefined;
  return {
    id,
    url,
    ...(posterUrl ? { posterUrl } : {}),
    mediaType,
    category,
    guestName: String(rawData?.guestName || '').trim().slice(0, 120),
    caption: String(rawData?.caption || '').trim().slice(0, 500),
    ...(order !== undefined ? { order } : {}),
    ...(aspectRatio ? { aspectRatio } : {}),
    ...(objectPosition ? { objectPosition } : {}),
    ...(focusX !== undefined ? { focusX } : {}),
    ...(focusY !== undefined ? { focusY } : {}),
    createdAt: normalizeRsvpTimestamp(rawData?.createdAt) || new Date().toISOString(),
  };
}

export function sortSharedAlbumItems(items: SharedAlbumItem[]): SharedAlbumItem[] {
  return [...items].sort((a, b) => {
    const hasA = typeof a.order === 'number' && Number.isFinite(a.order);
    const hasB = typeof b.order === 'number' && Number.isFinite(b.order);
    if (hasA && hasB && a.order !== b.order) {
      return (a.order as number) - (b.order as number);
    }
    if (hasA !== hasB) {
      return hasA ? -1 : 1;
    }
    const dateDiff = (b.createdAt || '').localeCompare(a.createdAt || '');
    if (dateDiff !== 0) return dateDiff;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function sortSharedAlbumNewestFirst(items: SharedAlbumItem[]): SharedAlbumItem[] {
  return sortSharedAlbumItems(items);
}

export async function getSharedAlbumItems(): Promise<SharedAlbumItem[]> {
  const path = 'shared_album';
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getCollectionServerFirst(collection(firestoreDb, 'shared_album'));
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      const list: SharedAlbumItem[] = [];
      snap.forEach((d) => {
        const item = normalizeSharedAlbumItem(d.id, d.data() as Record<string, unknown>);
        if (item.url) list.push(item);
      });
      const sorted = sortSharedAlbumNewestFirst(list);
      try {
        localStorage.setItem(SHARED_ALBUM_CACHE_KEY, JSON.stringify(sorted));
      } catch {
        // ignore
      }
      return sorted;
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn('Firestore offline ao carregar álbum compartilhado; usando cache local.', e);
      } else {
        handleFirestoreError(e, OperationType.LIST, path);
      }
    }
  }
  try {
    const local = localStorage.getItem(SHARED_ALBUM_CACHE_KEY);
    return local ? sortSharedAlbumNewestFirst(JSON.parse(local) as SharedAlbumItem[]) : [];
  } catch {
    return [];
  }
}

export function subscribeToSharedAlbumItems(
  onData: (items: SharedAlbumItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isFirebaseEnabled || !firestoreDb) return () => {};
  return onSnapshot(
    collection(firestoreDb, 'shared_album'),
    (snap) => {
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      if (
        snap.metadata.fromCache &&
        snap.empty &&
        !snap.metadata.hasPendingWrites &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        return;
      }
      const list: SharedAlbumItem[] = [];
      snap.forEach((d) => {
        const item = normalizeSharedAlbumItem(d.id, d.data() as Record<string, unknown>);
        if (item.url) list.push(item);
      });
      const sorted = sortSharedAlbumNewestFirst(list);
      try {
        localStorage.setItem(SHARED_ALBUM_CACHE_KEY, JSON.stringify(sorted));
      } catch {
        // ignore
      }
      onData(sorted);
    },
    (err) => {
      if (isTransientOfflineFirestoreError(err)) {
        markFirestoreTransientOffline(err);
        console.warn('Realtime shared_album listener temporarily offline:', err);
        return;
      }
      console.error('Realtime shared_album listener error:', err);
      if (onError) onError(err);
    }
  );
}

export async function saveSharedAlbumItem(
  item: Omit<SharedAlbumItem, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): Promise<SharedAlbumItem> {
  const safeId = (
    item.id || `shared_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  )
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  const path = `shared_album/${safeId}`;

  const cleanUrl = normalizeGitHubUploadsUrl(item.url).slice(0, 2048);
  if (!cleanUrl) {
    throw new Error('URL da mídia inválida para o álbum compartilhado.');
  }
  const cleanPoster = item.posterUrl
    ? normalizeGitHubUploadsUrl(item.posterUrl).slice(0, 2048)
    : undefined;
  const rawOrder = Number(item.order);
  const hasValidOrder =
    item.order !== undefined &&
    item.order !== null &&
    Number.isFinite(rawOrder);
  const safeAspect: SharedAlbumAspectRatio | undefined =
    item.aspectRatio === 'original' ||
    item.aspectRatio === '1/1' ||
    item.aspectRatio === '4/5' ||
    item.aspectRatio === '16/9'
      ? item.aspectRatio
      : undefined;
  const safeObjectPosition =
    typeof item.objectPosition === 'string' && item.objectPosition.trim()
      ? item.objectPosition.trim().slice(0, 40)
      : undefined;
  const rawFx = Number(item.focusX);
  const hasFx = item.focusX !== undefined && item.focusX !== null && Number.isFinite(rawFx);
  const rawFy = Number(item.focusY);
  const hasFy = item.focusY !== undefined && item.focusY !== null && Number.isFinite(rawFy);

  const payload = stripUndefined({
    id: safeId,
    url: cleanUrl,
    ...(cleanPoster ? { posterUrl: cleanPoster } : {}),
    mediaType: item.mediaType === 'video' ? ('video' as const) : ('image' as const),
    category:
      item.category === 'cha_panela' || item.category === 'lingerie'
        ? item.category
        : ('casamento' as SharedAlbumCategory),
    guestName: String(item.guestName || '').trim().slice(0, 120),
    caption: String(item.caption || '').trim().slice(0, 500),
    ...(hasValidOrder ? { order: rawOrder } : {}),
    ...(safeAspect ? { aspectRatio: safeAspect } : {}),
    ...(safeObjectPosition ? { objectPosition: safeObjectPosition } : {}),
    ...(hasFx ? { focusX: Math.min(100, Math.max(0, Math.round(rawFx))) } : {}),
    ...(hasFy ? { focusY: Math.min(100, Math.max(0, Math.round(rawFy))) } : {}),
    createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64),
  });

  assertNoBase64Payload(payload);

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(
        setDoc(doc(firestoreDb, 'shared_album', safeId), payload)
      );
      return payload as SharedAlbumItem;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  const current = await getSharedAlbumItems();
  const next = sortSharedAlbumItems([
    payload as SharedAlbumItem,
    ...current.filter((i) => i.id !== safeId),
  ]);
  localStorage.setItem(SHARED_ALBUM_CACHE_KEY, JSON.stringify(next));
  return payload as SharedAlbumItem;
}

export async function updateSharedAlbumItem(
  item: SharedAlbumItem
): Promise<SharedAlbumItem> {
  return saveSharedAlbumItem(item);
}

export async function saveSharedAlbumItemsOrder(
  orderedItems: SharedAlbumItem[]
): Promise<void> {
  const path = 'shared_album/batch-order';
  const normalized = orderedItems.map((item, idx) => ({
    ...item,
    order: idx,
  }));

  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      const CHUNK_SIZE = 400;
      for (let i = 0; i < normalized.length; i += CHUNK_SIZE) {
        const chunk = normalized.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestoreDb);
        let writeCount = 0;
        chunk.forEach((item) => {
          const safeId = String(item.id || '')
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 128);
          if (!safeId) return;
          const cleanUrl = normalizeGitHubUploadsUrl(item.url).slice(0, 2048);
          if (!cleanUrl || containsBase64DataUrl(cleanUrl)) return;
          const cleanPoster = item.posterUrl
            ? normalizeGitHubUploadsUrl(item.posterUrl).slice(0, 2048)
            : '';
          const safeAspect: SharedAlbumAspectRatio | undefined =
            item.aspectRatio === 'original' ||
            item.aspectRatio === '1/1' ||
            item.aspectRatio === '4/5' ||
            item.aspectRatio === '16/9'
              ? item.aspectRatio
              : undefined;
          const safeObjectPosition =
            typeof item.objectPosition === 'string' && item.objectPosition.trim()
              ? item.objectPosition.trim().slice(0, 40)
              : undefined;
          const payload = stripUndefined({
            id: safeId,
            url: cleanUrl,
            ...(cleanPoster && !containsBase64DataUrl(cleanPoster)
              ? { posterUrl: cleanPoster }
              : {}),
            mediaType: item.mediaType === 'video' ? ('video' as const) : ('image' as const),
            category:
              item.category === 'cha_panela' || item.category === 'lingerie'
                ? item.category
                : ('casamento' as SharedAlbumCategory),
            guestName: String(item.guestName || '').trim().slice(0, 120),
            caption: String(item.caption || '').trim().slice(0, 500),
            order: Number.isFinite(Number(item.order)) ? Number(item.order) : 0,
            ...(safeAspect ? { aspectRatio: safeAspect } : {}),
            ...(safeObjectPosition ? { objectPosition: safeObjectPosition } : {}),
            ...(typeof item.focusX === 'number' && Number.isFinite(item.focusX)
              ? { focusX: Math.min(100, Math.max(0, Math.round(item.focusX))) }
              : {}),
            ...(typeof item.focusY === 'number' && Number.isFinite(item.focusY)
              ? { focusY: Math.min(100, Math.max(0, Math.round(item.focusY))) }
              : {}),
            createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64),
          });
          batch.set(doc(firestoreDb, 'shared_album', safeId), payload);
          writeCount++;
        });
        if (writeCount > 0) {
          await withFirestoreTimeout(batch.commit(), 20000);
        }
      }
      try {
        localStorage.setItem(SHARED_ALBUM_CACHE_KEY, JSON.stringify(normalized));
      } catch {
        // ignore
      }
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  try {
    localStorage.setItem(SHARED_ALBUM_CACHE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
}

export async function deleteSharedAlbumItem(id: string): Promise<void> {
  const path = `shared_album/${id}`;
  if (isFirebaseEnabled && firestoreDb) {
    try {
      assertFirestoreWriteAllowed();
      await withFirestoreTimeout(deleteDoc(doc(firestoreDb, 'shared_album', id)));
      return;
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }
  const current = await getSharedAlbumItems();
  const filtered = current.filter((i) => i.id !== id);
  localStorage.setItem(SHARED_ALBUM_CACHE_KEY, JSON.stringify(filtered));
}

export function recoverLegacyAttendanceFromLocalStorage(): {
  rsvps: RSVP[];
  whitelistNames: string[];
  profiles: WhitelistGuestProfile[];
  sourceKeys: string[];
} {
  if (typeof window === 'undefined') {
    return { rsvps: [], whitelistNames: [], profiles: [], sourceKeys: [] };
  }

  const rsvpStaticKeys = ['wedding_rsvps_v1', 'wedding_rsvps', 'rsvps', 'presencas'];
  const whitelistStaticKeys = ['wedding_guest_whitelist', 'whitelist_names', 'wedding_whitelist_v1'];
  const profileStaticKeys = ['wedding_whitelist_profiles_v1', 'whitelist_profiles'];

  const dynamicRsvpKeys: string[] = [];
  const dynamicWhitelistKeys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (/(rsvp|presenca|confirmac)/i.test(k) && !rsvpStaticKeys.includes(k)) {
        dynamicRsvpKeys.push(k);
      } else if (/(whitelist|convidado|guest)/i.test(k) && !whitelistStaticKeys.includes(k) && !profileStaticKeys.includes(k)) {
        dynamicWhitelistKeys.push(k);
      }
    }
  } catch {
    // ignore
  }

  const rsvpMap = new Map<string, RSVP>();
  const nameSet = new Set<string>();
  const profileMap = new Map<string, WhitelistGuestProfile>();
  const usedKeys = new Set<string>();

  for (const key of [...rsvpStaticKeys, ...dynamicRsvpKeys]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as any).rsvps)
          ? (parsed as any).rsvps
          : null;
      if (!Array.isArray(list) || list.length === 0) continue;
      usedKeys.add(key);
      list.forEach((item: any, idx: number) => {
        if (!item || typeof item !== 'object') return;
        const normalized = normalizeRsvpDoc(
          String(item.id || `rsvp_rec_${idx}_${Date.now()}`),
          item as Record<string, unknown>
        );
        if (!normalized.nome || normalized.nome === 'Convidado' || isTestJaciariaName(normalized.nome)) return;
        const nameKey = normalized.nome.trim().toLowerCase();
        if (!rsvpMap.has(nameKey)) {
          rsvpMap.set(nameKey, normalized);
        }
        nameSet.add(normalized.nome.trim());
      });
    } catch {
      // ignore malformed key
    }
  }

  for (const key of [...whitelistStaticKeys, ...dynamicWhitelistKeys]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const namesArr = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as any).names)
          ? (parsed as any).names
          : null;
      if (!Array.isArray(namesArr) || namesArr.length === 0) continue;
      usedKeys.add(key);
      namesArr.forEach((entry: unknown) => {
        const clean = typeof entry === 'string'
          ? entry.trim()
          : entry && typeof entry === 'object' && 'name' in entry
            ? String((entry as any).name || '').trim()
            : '';
        if (clean && !isTestJaciariaName(clean)) {
          nameSet.add(clean);
        }
      });
    } catch {
      // ignore
    }
  }

  for (const key of profileStaticKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed?.profiles) ? parsed.profiles : Array.isArray(parsed) ? parsed : null;
      if (!Array.isArray(arr) || arr.length === 0) continue;
      usedKeys.add(key);
      arr.forEach((p: any) => {
        const clean = String(p?.name || '').trim();
        if (!clean || isTestJaciariaName(clean)) return;
        const lower = clean.toLowerCase();
        nameSet.add(clean);
        if (!profileMap.has(lower)) {
          profileMap.set(lower, {
            name: clean,
            category: p?.category === 'child' ? 'child' : 'adult',
            phone: String(p?.phone || '').trim(),
          });
        }
      });
    } catch {
      // ignore
    }
  }

  return {
    rsvps: sortRsvpsNewestFirst(Array.from(rsvpMap.values())),
    whitelistNames: Array.from(nameSet),
    profiles: Array.from(profileMap.values()),
    sourceKeys: Array.from(usedKeys),
  };
}

// Messages Guestbook
export async function getGuestbookMessages(): Promise<GuestbookMessage[]> {
  const path = "messages";
  if (isFirebaseEnabled && firestoreDb) {
    try {
      const snap = await getCollectionServerFirst(collection(firestoreDb, "messages"));
      if (!snap.metadata.fromCache) markFirestoreHealthy();
      const list: GuestbookMessage[] = [];
      snap.forEach((d) => {
        const msg = normalizeGuestbookMessageDoc(d.id, d.data() as Record<string, unknown>);
        if (msg.content) list.push(msg);
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      try {
        localStorage.setItem("wedding_messages_v1", JSON.stringify(list));
      } catch {
        // ignore
      }
      return list;
    } catch (e) {
      if (isTransientOfflineFirestoreError(e)) {
        markFirestoreTransientOffline(e);
        console.warn("Firestore offline ao carregar recados; usando cache local.", e);
      } else {
        handleFirestoreError(e, OperationType.LIST, path);
      }
    }
  }

  const local = localStorage.getItem("wedding_messages_v1");
  const list: GuestbookMessage[] = local ? JSON.parse(local) : [];
  return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function submitGuestbookMessage(name: string, content: string): Promise<GuestbookMessage> {
  const path = "messages";
  const cleanedName = String(name || '').trim().slice(0, 140);
  const cleanedContent = String(content || '').trim().slice(0, 2000);
  if (!cleanedName || !cleanedContent) {
    throw new Error("Informe seu nome e a mensagem antes de enviar.");
  }
  const newMsg: GuestbookMessage = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanedName,
    content: cleanedContent,
    adminReply: "",
    approved: false, // Wait for admin
    createdAt: new Date().toISOString()
  };

  if (isFirebaseEnabled && firestoreDb) {
    try {
      await setDoc(doc(firestoreDb, "messages", newMsg.id), stripUndefined(newMsg));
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


