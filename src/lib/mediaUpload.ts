import { firebaseAuth, isFirebaseEnabled } from './db';
import {
  optimizeMediaFile,
  formatByteSavings,
  readFileAsDataUrl,
  isHeicFile,
  isSvgFile,
  normalizeInputImageForBrowser,
  type OptimizationPreset,
  type OptimizedMediaResult,
} from './mediaOptimizer';

export {
  optimizeMediaFile,
  formatByteSavings,
  readFileAsDataUrl,
  isHeicFile,
  isSvgFile,
  normalizeInputImageForBrowser,
  type OptimizationPreset,
  type OptimizedMediaResult,
};

export const ALL_PHOTO_ACCEPT =
  'image/*,.heic,.heif,.svg,.gif,.png,.jpg,.jpeg,.webp,.avif,.bmp,.tif,.tiff,.jfif,.ico';
export const ALL_MEDIA_ACCEPT = `${ALL_PHOTO_ACCEPT},video/*,.mp4,.mov,.webm,.m4v,.mkv,.ogv`;

export function resolvePhotoExtensionFromMimeOrUrl(mimeType: string, url: string): string {
  const cleanMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (cleanMime.includes('svg')) return 'svg';
  if (cleanMime.includes('heic')) return 'heic';
  if (cleanMime.includes('heif')) return 'heif';
  if (cleanMime.includes('png')) return 'png';
  if (cleanMime.includes('webp')) return 'webp';
  if (cleanMime.includes('gif')) return 'gif';
  if (cleanMime.includes('avif')) return 'avif';
  if (cleanMime.includes('bmp')) return 'bmp';
  if (cleanMime.includes('tiff')) return 'tiff';
  if (cleanMime.includes('icon')) return 'ico';
  if (cleanMime.includes('jpeg') || cleanMime.includes('jpg') || cleanMime.includes('pjpeg')) return 'jpg';
  const match = String(url || '').split('?')[0].split('#')[0].match(/\.([a-zA-Z0-9]{2,5})$/);
  if (match) return match[1].toLowerCase();
  return 'jpg';
}

export function stripDataUrlPrefix(dataUrl: string): string {
  return String(dataUrl || '').replace(/^data:[^;]*;base64,/i, '').replace(/\s+/g, '');
}

export interface MediaUploadOptions {
  folder?: string;
  preset?: OptimizationPreset;
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number, stage?: string) => void;
  signal?: AbortSignal;
  generatePosterForVideo?: boolean;
  maxImageWidth?: number;
  imageQuality?: number;
}

export interface UploadedMediaAsset {
  url: string;
  posterUrl?: string;
  mediaType: 'image' | 'video' | 'audio';
  width?: number;
  height?: number;
  originalBytes: number;
  optimizedBytes: number;
  wasOptimized: boolean;
  savingsText?: string | null;
  githubSynced?: boolean;
  githubRawUrl?: string;
  githubCommitSha?: string;
  githubError?: string;
  storageNotice?: string;
}

const ALLOWED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|mkv|ogv)(\?|$|#)/i;
const ALLOWED_IMAGE_EXTENSIONS = /\.(jpg|jpeg|jfif|png|webp|gif|avif|heic|heif|svg|bmp|tif|tiff|ico)(\?|$|#)/i;
const ALLOWED_AUDIO_EXTENSIONS = /\.(mp3|m4a|wav|ogg|aac)(\?|$|#)/i;
const GITHUB_SAFE_UPLOAD_BYTES = 25 * 1024 * 1024;
export const VIDEO_RECOMMENDED_MAX_BYTES = 20 * 1024 * 1024; // 20 MB cap warning for fast desktop playback
const SERVER_MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB stream cap

export function normalizeUploadedMediaUrl(rawUrl?: string): string {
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

export function normalizeExternalMediaUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const normalizedGitHub = normalizeUploadedMediaUrl(trimmed);
  if (normalizedGitHub !== trimmed) {
    return normalizedGitHub;
  }

  const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveFileMatch?.[1]) {
    return `https://drive.google.com/uc?export=download&id=${driveFileMatch[1]}`;
  }
  const driveOpenMatch = trimmed.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/i);
  if (driveOpenMatch?.[1]) {
    return `https://drive.google.com/uc?export=download&id=${driveOpenMatch[1]}`;
  }
  return trimmed;
}

export function isLikelyVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || ALLOWED_VIDEO_EXTENSIONS.test(file.name);
}

export function isLikelyAudioFile(file: File): boolean {
  return file.type.startsWith('audio/') || ALLOWED_AUDIO_EXTENSIONS.test(file.name);
}

export function isLikelyImageFile(file: File): boolean {
  return file.type.startsWith('image/') || ALLOWED_IMAGE_EXTENSIONS.test(file.name);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export interface StructuredUploadError extends Error {
  code?: string;
  requiresReauth?: boolean;
  stage?: 'auth' | 'storage' | 'server' | 'github' | 'network' | 'validation';
}

export function createUploadError(
  message: string,
  meta?: {
    code?: string;
    requiresReauth?: boolean;
    stage?: 'auth' | 'storage' | 'server' | 'github' | 'network' | 'validation';
  }
): StructuredUploadError {
  const err = new Error(message) as StructuredUploadError;
  if (meta?.code) err.code = meta.code;
  if (meta?.requiresReauth !== undefined) err.requiresReauth = meta.requiresReauth;
  if (meta?.stage) err.stage = meta.stage;
  return err;
}

export function isUploadReauthError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { code?: string; requiresReauth?: boolean; message?: string };
  if (anyErr.requiresReauth === true) return true;
  if (
    anyErr.code === 'FIREBASE_SERVER_KEY_INVALID' ||
    anyErr.code === 'FIREBASE_AUTH_VERIFY_FAILED' ||
    anyErr.code === 'FIREBASE_ADMIN_FORBIDDEN' ||
    anyErr.code === 'FIREBASE_EMAIL_UNVERIFIED'
  ) {
    return false;
  }
  if (
    anyErr.code === 'FIREBASE_SESSION_EXPIRED' ||
    anyErr.code === 'FIREBASE_SESSION_MISSING'
  ) {
    return true;
  }
  const msg = String(anyErr.message || '').toLowerCase();
  return msg.includes('faça login novamente') || msg.includes('sessão de login expirou');
}

function validateMediaFile(file: File): 'image' | 'video' | 'audio' {
  if (!file || file.size <= 0) {
    throw createUploadError('O arquivo selecionado está vazio (0 bytes). Escolha outro arquivo válido.', {
      code: 'MEDIA_EMPTY_FILE',
      stage: 'validation',
    });
  }

  const isVideo = isLikelyVideoFile(file);
  const isAudio = isLikelyAudioFile(file);
  const isImage = isLikelyImageFile(file);

  if (!isVideo && !isAudio && !isImage) {
    throw createUploadError(
      `Formato "${file.type || file.name}" não suportado. Envie fotos (JPG, PNG, WebP, HEIC, GIF, SVG, AVIF, BMP, TIFF), vídeos (MP4, MOV, WebM) ou áudios (MP3, M4A).`,
      { code: 'MEDIA_UNSUPPORTED_TYPE', stage: 'validation' }
    );
  }

  if (file.size > SERVER_MAX_UPLOAD_BYTES) {
    throw createUploadError(
      `Arquivo muito grande (${formatFileSize(file.size)}). O limite máximo por envio é ${formatFileSize(SERVER_MAX_UPLOAD_BYTES)}.`,
      { code: 'MEDIA_FILE_TOO_LARGE', stage: 'validation' }
    );
  }

  return isVideo ? 'video' : isAudio ? 'audio' : 'image';
}

/**
 * Wrapper retrocompatível que delega para o pipeline centralizado `optimizeMediaFile`.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 1600,
  maxHeight = 1600,
  quality = 0.85,
  preset: OptimizationPreset = 'auto'
): Promise<{ file: File; width?: number; height?: number }> {
  const maxSide = Math.max(maxWidth, maxHeight);
  const res = await optimizeMediaFile(file, {
    preset,
    maxPhotoSide: maxSide,
    maxLogoSide: Math.min(maxSide, 1200),
    imageQuality: quality,
  });
  return { file: res.file, width: res.width, height: res.height };
}

export function isCompressedMp4OrValidVideo(file: File): {
  isVideo: boolean;
  isMp4: boolean;
  exceedsRecommended20Mb: boolean;
  warningMessage: string | null;
} {
  const isVideo = isLikelyVideoFile(file);
  if (!isVideo) {
    return { isVideo: false, isMp4: false, exceedsRecommended20Mb: false, warningMessage: null };
  }
  const isMp4 = file.type === 'video/mp4' || /\.mp4(\?|$|#)/i.test(file.name);
  const exceedsRecommended20Mb = file.size > VIDEO_RECOMMENDED_MAX_BYTES;
  if (!isMp4 && exceedsRecommended20Mb) {
    return {
      isVideo: true,
      isMp4: false,
      exceedsRecommended20Mb: true,
      warningMessage: `O vídeo "${file.name}" tem ${formatFileSize(file.size)} (acima de 20 MB) e não está em .mp4. Recomenda-se comprimir em .mp4 até 20 MB para não travar no desktop.`,
    };
  }
  if (exceedsRecommended20Mb) {
    return {
      isVideo: true,
      isMp4,
      exceedsRecommended20Mb: true,
      warningMessage: `Atenção: o vídeo "${file.name}" tem ${formatFileSize(file.size)} (acima de 20 MB). Para carregamento instantâneo no desktop, envie um .mp4 comprimido de até 20 MB.`,
    };
  }
  if (!isMp4) {
    return {
      isVideo: true,
      isMp4: false,
      exceedsRecommended20Mb: false,
      warningMessage: `Dica: converta "${file.name}" para .mp4 leve para melhor compatibilidade e carregamento rápido no desktop.`,
    };
  }
  return { isVideo: true, isMp4: true, exceedsRecommended20Mb: false, warningMessage: null };
}

/**
 * Captura o primeiro quadro de um vídeo grande em um canvas leve (<= 640px, JPEG) com fallback seguro sem seek travado.
 */
export async function generateVideoPosterFile(
  videoFile: File,
  maxWidth = 640,
  quality = 0.82
): Promise<File | null> {
  if (!isLikelyVideoFile(videoFile)) return null;

  const objectUrl = URL.createObjectURL(videoFile);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';

  try {
    const posterBlob = await new Promise<Blob | null>((resolve) => {
      let settled = false;
      let fallbackDrawTimer: number | null = null;
      const finish = (b: Blob | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        if (fallbackDrawTimer !== null) {
          window.clearTimeout(fallbackDrawTimer);
          fallbackDrawTimer = null;
        }
        resolve(b);
      };

      const safetyTimer = window.setTimeout(() => finish(null), 3200);

      const drawFrame = () => {
        if (settled) return;
        try {
          const vw = video.videoWidth || 640;
          const vh = video.videoHeight || 360;
          if (!vw || !vh) {
            return;
          }
          const scale = Math.min(1, maxWidth / vw);
          const cw = Math.max(1, Math.round(vw * scale));
          const ch = Math.max(1, Math.round(vh * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(null);
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(video, 0, 0, cw, ch);
          canvas.toBlob((jpgBlob) => finish(jpgBlob), 'image/jpeg', quality);
        } catch {
          finish(null);
        }
      };

      const scheduleDrawOrSeek = () => {
        if (fallbackDrawTimer === null) {
          fallbackDrawTimer = window.setTimeout(drawFrame, 650);
        }
        try {
          if (video.currentTime < 0.05) {
            const targetSeek = Number.isFinite(video.duration) && video.duration > 0.6 ? 0.25 : 0.05;
            video.currentTime = targetSeek;
          } else {
            drawFrame();
          }
        } catch {
          drawFrame();
        }
      };

      video.onloadeddata = scheduleDrawOrSeek;
      video.oncanplay = () => {
        if (fallbackDrawTimer === null) {
          fallbackDrawTimer = window.setTimeout(drawFrame, 450);
        }
      };
      video.onseeked = drawFrame;
      video.onerror = () => finish(null);
      video.src = objectUrl;
      try {
        video.load();
      } catch {
        // ignore
      }
    });

    if (!posterBlob) return null;
    const baseName = videoFile.name.replace(/\.[^.]+$/, '') || 'video';
    return new File([posterBlob], `${baseName}_poster.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export function isBrowserRenderableDataUrl(dataUrl?: string | null): boolean {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return false;
  return !/^data:image\/((x-)?hei(c|f)|tiff|bmp)/i.test(dataUrl);
}

async function verifyDataUrlDecodableInBrowser(dataUrl: string): Promise<boolean> {
  if (!isBrowserRenderableDataUrl(dataUrl)) return false;
  if (typeof window === 'undefined' || typeof window.Image === 'undefined') return true;
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), 5000);
    const img = new window.Image();
    img.onload = () => finish((img.naturalWidth || 0) > 0 && (img.naturalHeight || 0) > 0);
    img.onerror = () => finish(false);
    img.src = dataUrl;
  });
}

/**
 * Generates a persistent, self-contained DataURL thumbnail for local image or video files.
 * Unlike URL.createObjectURL(file), DataURLs never break across React StrictMode cleanups
 * or mobile browser Blob garbage collection. For client preview <img> elements ONLY (never persisted to Firestore).
 */
export async function prepareImageFileForPreviewAndCrop(file: File): Promise<{
  file: File;
  previewDataUrl: string;
}> {
  if (!file || file.size <= 0) {
    throw new Error('O arquivo de imagem selecionado está vazio.');
  }
  const normalizedFile = await normalizeInputImageForBrowser(file);
  if (isHeicFile(normalizedFile)) {
    throw new Error(`Não foi possível converter a foto HEIC "${file.name}" para prévia.`);
  }
  if (isSvgFile(normalizedFile) || /\.gif(\?|$|#)/i.test(normalizedFile.name) || normalizedFile.type === 'image/gif') {
    const directPreview = await readFileAsDataUrl(normalizedFile);
    if (!isBrowserRenderableDataUrl(directPreview)) {
      throw new Error(`Não foi possível ler a imagem "${file.name}".`);
    }
    return { file: normalizedFile, previewDataUrl: directPreview };
  }
  const compressed = await compressImageFile(normalizedFile, 1600, 1600, 0.86, 'auto');
  let previewDataUrl = await generateStablePreviewDataUrl(compressed.file, 520, 0.85);
  if (!isBrowserRenderableDataUrl(previewDataUrl)) {
    previewDataUrl = await readFileAsDataUrl(compressed.file);
  }
  const canRender = await verifyDataUrlDecodableInBrowser(previewDataUrl);
  if (!canRender) {
    throw new Error(
      `Não foi possível exibir esta foto ("${file.name}"). Tente outra imagem ou entre novamente no painel.`
    );
  }
  return { file: compressed.file, previewDataUrl };
}

export async function generateStablePreviewDataUrl(
  rawFile: File,
  maxSide = 720,
  quality = 0.88
): Promise<string> {
  if (!rawFile || rawFile.size <= 0) return '';

  if (isLikelyVideoFile(rawFile)) {
    try {
      const posterFile = await generateVideoPosterFile(rawFile, Math.min(maxSide, 560), quality);
      if (posterFile) {
        return await readFileAsDataUrl(posterFile);
      }
    } catch {
      // ignore video poster failure and let UI render live video element
    }
    return '';
  }

  const file = isHeicFile(rawFile)
    ? await normalizeInputImageForBrowser(rawFile).catch(() => rawFile)
    : rawFile;
  if (isHeicFile(file)) {
    return '';
  }

  // SVGs, GIFs e imagens leves (<= 450 KB) são lidos instantaneamente via FileReader.readAsDataURL sem perder animação ou transparência
  if (
    isSvgFile(file) ||
    file.type === 'image/gif' ||
    /\.gif(\?|$|#)/i.test(file.name) ||
    file.size <= 450 * 1024
  ) {
    const directDataUrl = await readFileAsDataUrl(file);
    if (isBrowserRenderableDataUrl(directDataUrl)) return directDataUrl;
  }

  const hasAlphaType =
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    file.type === 'image/avif' ||
    /\.(png|webp|avif)$/i.test(file.name);

  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() =>
        createImageBitmap(file)
      );
      if (bitmap && bitmap.width > 0 && bitmap.height > 0) {
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const targetW = Math.max(1, Math.round(bitmap.width * scale));
        const targetH = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        try {
          const ctx = canvas.getContext('2d', { alpha: true });
          if (ctx) {
            ctx.clearRect(0, 0, targetW, targetH);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(bitmap, 0, 0, targetW, targetH);
            return hasAlphaType
              ? canvas.toDataURL('image/png')
              : canvas.toDataURL('image/jpeg', quality);
          }
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
    } catch {
      // Fall back to FileReader DataURL decode below
    } finally {
      try {
        bitmap?.close();
      } catch {
        // ignore
      }
    }
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  if (!rawDataUrl) return '';

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = rawDataUrl;
    });
    const natW = img.naturalWidth || 1;
    const natH = img.naturalHeight || 1;
    const scale = Math.min(1, maxSide / Math.max(natW, natH));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    try {
      const ctx = canvas.getContext('2d', { alpha: true });
      if (ctx) {
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);
        return hasAlphaType
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', quality);
      }
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } catch {
    // Return raw DataURL if canvas resample fails
  }

  return rawDataUrl;
}



interface ServerUploadResult {
  url: string;
  githubSynced?: boolean;
  githubRawUrl?: string;
  commitSha?: string;
  githubError?: string;
  storageNotice?: string;
}

export async function getAdminAuthBearerToken(forceRefresh = false): Promise<string> {
  if (firebaseAuth && typeof firebaseAuth.authStateReady === 'function') {
    await firebaseAuth.authStateReady().catch(() => {});
  }
  const user = firebaseAuth?.currentUser;
  if (!user) {
    throw createUploadError('Sessão de administrador não encontrada. Entre no painel novamente para enviar arquivos.', {
      code: 'FIREBASE_SESSION_MISSING',
      requiresReauth: true,
      stage: 'auth',
    });
  }

  try {
    if (forceRefresh && typeof user.reload === 'function') {
      await user.reload().catch(() => {});
    }
    const token = await user.getIdToken(forceRefresh);
    if (!token) {
      throw createUploadError('Não foi possível obter o token da sessão. Entre novamente no painel.', {
        code: 'FIREBASE_SESSION_EXPIRED',
        requiresReauth: true,
        stage: 'auth',
      });
    }
    return token;
  } catch (err: any) {
    if (err?.requiresReauth) throw err;
    const code = String(err?.code || '');
    if (
      code === 'auth/user-token-expired' ||
      code === 'auth/invalid-user-token' ||
      code === 'auth/user-not-found' ||
      code === 'auth/user-disabled' ||
      code === 'auth/requires-recent-login'
    ) {
      throw createUploadError('Sua sessão de login expirou no Firebase. Clique em "Entrar novamente" para renovar.', {
        code: 'FIREBASE_SESSION_EXPIRED',
        requiresReauth: true,
        stage: 'auth',
      });
    }
    throw createUploadError(err?.message || 'Falha ao validar sua sessão de administrador.', {
      code: code || 'FIREBASE_AUTH_ERROR',
      requiresReauth: true,
      stage: 'auth',
    });
  }
}

function readFileAsCleanBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Falha ao ler arquivo em Base64.'));
        return;
      }
      const clean = reader.result.replace(/^data:[^;]*;base64,/i, '').replace(/\s+/g, '');
      resolve(clean);
    };
    reader.onerror = () => reject(new Error('Erro ao ler arquivo para envio ao GitHub.'));
    try {
      reader.readAsDataURL(file);
    } catch (err) {
      reject(err);
    }
  });
}

async function executeServerUploadXhr(
  file: File,
  folder: string,
  idToken: string,
  options?: Pick<MediaUploadOptions, 'onProgress' | 'signal'> & { skipGitHub?: boolean }
): Promise<{ status: number; data: any }> {
  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'geral';
  const mediaType = isLikelyVideoFile(file) ? 'video' : isLikelyAudioFile(file) ? 'audio' : 'image';
  const useCleanBase64Json = !options?.skipGitHub && file.size <= GITHUB_SAFE_UPLOAD_BYTES;

  let jsonPayload: string | null = null;
  if (useCleanBase64Json) {
    options?.onProgress?.(16, 0, file.size, 'Preparando mídia otimizada para o GitHub...');
    const cleanBase64 = await readFileAsCleanBase64(file);
    jsonPayload = JSON.stringify({
      fileName: file.name,
      mimeType: file.type || (mediaType === 'video' ? 'video/mp4' : mediaType === 'audio' ? 'audio/mpeg' : 'image/jpeg'),
      mediaType,
      folder: safeFolder,
      base64: cleanBase64,
    });
  }

  return new Promise((resolve, reject) => {
    const endpoint = options?.skipGitHub ? '/api/media/upload' : '/api/github/upload-media';
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('X-File-Mime', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-Upload-Folder', safeFolder);
    if (options?.skipGitHub) {
      xhr.setRequestHeader('X-Skip-Github', '1');
    }
    xhr.setRequestHeader(
      'Content-Type',
      jsonPayload ? 'application/json; charset=utf-8' : 'application/octet-stream'
    );

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Envio cancelado pelo administrador.', 'AbortError'));
    };

    if (options?.signal) {
      if (options.signal.aborted) {
        reject(new DOMException('Envio cancelado pelo administrador.', 'AbortError'));
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (evt) => {
      const total = evt.lengthComputable && evt.total > 0 ? evt.total : file.size || 1;
      const pct = Math.min(96, Math.max(18, Math.round((evt.loaded / total) * 100)));
      const loadedApprox = Math.min(file.size, Math.round((pct / 100) * file.size));
      options?.onProgress?.(
        pct,
        loadedApprox,
        file.size,
        options?.skipGitHub ? 'Salvando arquivo grande no servidor...' : 'Enviando e salvando mídia no GitHub...'
      );
    };

    xhr.onload = () => {
      options?.signal?.removeEventListener('abort', onAbort);
      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      resolve({ status: xhr.status, data });
    };

    xhr.onerror = () => {
      options?.signal?.removeEventListener('abort', onAbort);
      reject(
        createUploadError('Falha de conexão durante o envio do arquivo para o servidor/GitHub.', {
          code: 'NETWORK_ERROR',
          stage: 'network',
        })
      );
    };

    xhr.send(jsonPayload ?? file);
  });
}

async function uploadToPermanentServerAndGitHub(
  file: File,
  folder: string,
  options?: Pick<MediaUploadOptions, 'onProgress' | 'signal'> & { skipGitHub?: boolean }
): Promise<ServerUploadResult> {
  let idToken = await getAdminAuthBearerToken(false);
  let { status, data } = await executeServerUploadXhr(file, folder, idToken, options);

  // Automatic 401 session recovery: force-refresh Firebase ID token and retry once cleanly
  if (status === 401) {
    options?.onProgress?.(10, 0, file.size, 'Renovando sessão de administrador...');
    idToken = await getAdminAuthBearerToken(true);
    const retryRes = await executeServerUploadXhr(file, folder, idToken, options);
    status = retryRes.status;
    data = retryRes.data;
  }

  if (status >= 200 && status < 300 && data?.url) {
    if (
      !options?.skipGitHub &&
      !data.githubSynced &&
      data.githubErrorCode &&
      data.githubErrorCode !== 'GITHUB_UNCONFIGURED' &&
      data.githubErrorCode !== 'GITHUB_FILE_TOO_LARGE'
    ) {
      throw createUploadError(data.githubError || 'Falha ao gravar mídia no repositório GitHub.', {
        code: data.githubErrorCode,
        requiresReauth: false,
        stage: 'github',
      });
    }

    options?.onProgress?.(
      100,
      file.size,
      file.size,
      data.githubSynced ? 'Salvo e commitado no GitHub' : 'Salvo no servidor'
    );
    // Usa sempre /uploads/{subdir}/{fileName} (servido na hora pelo servidor local com fallback autenticado no GitHub),
    // evitando URLs raw.githubusercontent.com com ?token= temporário que expiram em minutos ou demoram no CDN.
    const durableUrl = data.url;
    return {
      url: durableUrl,
      githubSynced: Boolean(data.githubSynced),
      githubRawUrl: data.githubRawUrl,
      commitSha: data.commitSha,
      githubError: data.githubError,
    };
  }

  const errorCode = String(data?.errorCode || `HTTP_${status}`);
  const isSessionProblem =
    status === 401 ||
    errorCode === 'FIREBASE_SESSION_EXPIRED' ||
    errorCode === 'FIREBASE_SESSION_MISSING';
  const isServerKeyProblem = errorCode === 'FIREBASE_SERVER_KEY_INVALID';
  const isGitHubProblem = errorCode.startsWith('GITHUB_');
  const rawMessage = data?.error || `Erro no envio para o GitHub/servidor (${status}).`;
  const msgWithCode = rawMessage.includes(errorCode) ? rawMessage : `${rawMessage} [${errorCode}]`;

  throw createUploadError(msgWithCode, {
    code: errorCode,
    requiresReauth: isSessionProblem && !isServerKeyProblem && !isGitHubProblem,
    stage: isSessionProblem
      ? 'auth'
      : isGitHubProblem
      ? 'github'
      : 'server',
  });
}

async function uploadSinglePreparedBlob(
  file: File,
  folder: string,
  options?: Pick<MediaUploadOptions, 'onProgress' | 'signal'>
): Promise<ServerUploadResult> {
  return uploadToPermanentServerAndGitHub(file, folder, {
    ...options,
    skipGitHub: file.size > GITHUB_SAFE_UPLOAD_BYTES,
  });
}

/**
 * Baixa qualquer imagem (local, GitHub ou remota) como Blob seguro para recorte em Canvas sem CORS taint.
 */
export async function fetchMediaBlobForCrop(rawUrl: string): Promise<Blob> {
  const url = normalizeUploadedMediaUrl(rawUrl);
  if (!url) {
    throw new Error('URL da imagem vazia para recorte.');
  }

  const isLocalOrInline =
    url.startsWith('/') ||
    url.startsWith('blob:') ||
    url.startsWith('data:') ||
    (typeof window !== 'undefined' && url.startsWith(window.location.origin));

  if (isLocalOrInline) {
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Não foi possível carregar a imagem (${resp.status}).`);
    }
    return await resp.blob();
  }

  try {
    const corsResp = await fetch(url, { mode: 'cors' });
    if (corsResp.ok) {
      return await corsResp.blob();
    }
  } catch {
    // Fallback to authenticated server-side admin proxy when remote host lacks CORS headers
  }

  let idToken = '';
  if (isFirebaseEnabled && firebaseAuth?.currentUser) {
    idToken = await firebaseAuth.currentUser.getIdToken(false).catch(() => '');
  }
  let proxyResp = await fetch(`/api/admin/fetch-media?url=${encodeURIComponent(url)}`, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  });
  if (proxyResp.status === 401 && isFirebaseEnabled && firebaseAuth?.currentUser) {
    const freshToken = await firebaseAuth.currentUser.getIdToken(true).catch(() => '');
    if (freshToken) {
      proxyResp = await fetch(`/api/admin/fetch-media?url=${encodeURIComponent(url)}`, {
        headers: { Authorization: `Bearer ${freshToken}` },
      });
    }
  }
  if (!proxyResp.ok) {
    const errData = await proxyResp.json().catch(() => ({}));
    throw new Error(errData?.error || `Falha ao abrir foto para recorte (${proxyResp.status}).`);
  }
  return await proxyResp.blob();
}

export async function listUploadedMediaFromServer(): Promise<{
  images: Array<{ name: string; url: string; path: string; source: string }>;
  videos: Array<{ name: string; url: string; path: string; source: string }>;
}> {
  if (typeof window === 'undefined') {
    return { images: [], videos: [] };
  }
  try {
    const resp = await fetch(`/api/github/list-uploads?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return { images: [], videos: [] };
    const data = (await resp.json()) as {
      images?: Array<{ name: string; url: string; path: string; source: string }>;
      videos?: Array<{ name: string; url: string; path: string; source: string }>;
    };
    return {
      images: Array.isArray(data?.images) ? data.images : [],
      videos: Array.isArray(data?.videos) ? data.videos : [],
    };
  } catch {
    return { images: [], videos: [] };
  }
}

/**
 * Pipeline único de upload com otimização centralizada (`mediaOptimizer.ts`),
 * cache público longo (`cacheControl: 'public, max-age=31536000'`) e URL limpa sem `?t=`.
 */
export async function uploadOptimizedMedia(
  file: File,
  options?: MediaUploadOptions
): Promise<UploadedMediaAsset> {
  if (options?.signal?.aborted) {
    throw new DOMException('Envio cancelado pelo administrador.', 'AbortError');
  }

  const originalBytes = file.size;
  options?.onProgress?.(1, 0, originalBytes, 'Otimizando mídia...');
  const mediaType = validateMediaFile(file);
  const folder = options?.folder || 'general';

  if (mediaType === 'image') {
    const optResult = await optimizeMediaFile(file, {
      preset: options?.preset || 'auto',
      folder,
      maxPhotoSide: options?.maxImageWidth ?? 1600,
      maxLogoSide: Math.min(options?.maxImageWidth ?? 1200, 1200),
      imageQuality: options?.imageQuality ?? 0.85,
      signal: options?.signal,
      onProgress: (pct, stage) => {
        options?.onProgress?.(Math.min(12, Math.max(2, pct)), 0, originalBytes, stage);
      },
    });

    const preparedFile = optResult.file;
    const savingsText = formatByteSavings(optResult.originalBytes, optResult.optimizedBytes);
    options?.onProgress?.(
      14,
      0,
      preparedFile.size,
      savingsText ? `Enviando (${savingsText})...` : 'Enviando imagem otimizada...'
    );

    const res = await uploadSinglePreparedBlob(preparedFile, folder, {
      signal: options?.signal,
      onProgress: (pct, loaded, total, stage) => {
        const mappedPct = Math.max(15, pct);
        options?.onProgress?.(
          mappedPct,
          loaded,
          total,
          stage || 'Enviando mídia para o GitHub...'
        );
      },
    });

    return {
      url: res.url,
      mediaType: 'image',
      width: optResult.width,
      height: optResult.height,
      originalBytes: optResult.originalBytes,
      optimizedBytes: optResult.optimizedBytes,
      wasOptimized: optResult.wasOptimized,
      savingsText,
      githubSynced: res.githubSynced,
      githubRawUrl: res.githubRawUrl,
      githubCommitSha: res.commitSha,
      githubError: res.githubError,
      storageNotice: res.storageNotice,
    };
  }

  if (mediaType === 'video') {
    const optVideo = await optimizeMediaFile(file, {
      preset: 'video',
      folder,
      signal: options?.signal,
      onProgress: (pct, stage) => {
        const mappedPct = Math.min(35, Math.max(2, Math.round(pct * 0.35)));
        options?.onProgress?.(mappedPct, 0, originalBytes, stage);
      },
    });

    const preparedVideoFile = optVideo.file;
    const savingsText = formatByteSavings(optVideo.originalBytes, optVideo.optimizedBytes);

    let posterFile: File | null = null;
    if (options?.generatePosterForVideo !== false) {
      options?.onProgress?.(
        optVideo.wasOptimized ? 36 : 3,
        0,
        preparedVideoFile.size,
        'Gerando capa leve do vídeo...'
      );
      try {
        posterFile = await generateVideoPosterFile(preparedVideoFile, 640, 0.84);
      } catch {
        posterFile = null;
      }
    }

    const res = await uploadSinglePreparedBlob(preparedVideoFile, folder, {
      signal: options?.signal,
      onProgress: (pct, loaded, total, stage) => {
        const floor = optVideo.wasOptimized ? 38 : 4;
        const mappedPct = Math.max(floor, pct);
        options?.onProgress?.(
          mappedPct,
          loaded,
          total,
          stage || (savingsText ? `Enviando vídeo (${savingsText})...` : 'Enviando vídeo...')
        );
      },
    });

    let posterUrl: string | undefined;
    if (posterFile && !options?.signal?.aborted) {
      try {
        const posterRes = await uploadSinglePreparedBlob(posterFile, `${folder}_posters`, {
          signal: options?.signal,
        });
        posterUrl = posterRes.url;
      } catch {
        // Non-fatal: video itself already succeeded
      }
    }

    return {
      url: res.url,
      posterUrl,
      mediaType: 'video',
      width: optVideo.width,
      height: optVideo.height,
      originalBytes: optVideo.originalBytes,
      optimizedBytes: optVideo.optimizedBytes,
      wasOptimized: optVideo.wasOptimized,
      savingsText,
      githubSynced: res.githubSynced,
      githubRawUrl: res.githubRawUrl,
      githubCommitSha: res.commitSha,
      githubError: res.githubError,
      storageNotice: res.storageNotice,
    };
  }

  options?.onProgress?.(5, 0, originalBytes, 'Enviando áudio...');
  const res = await uploadSinglePreparedBlob(file, folder, options);
  return {
    url: res.url,
    mediaType: 'audio',
    originalBytes,
    optimizedBytes: file.size,
    wasOptimized: false,
    savingsText: null,
    githubSynced: res.githubSynced,
    githubRawUrl: res.githubRawUrl,
    githubCommitSha: res.commitSha,
    githubError: res.githubError,
    storageNotice: res.storageNotice,
  };
}

export const uploadMediaAsset = uploadOptimizedMedia;

/**
 * Wrapper simples que retorna apenas a URL pública para compatibilidade.
 */
export async function uploadMediaFile(
  file: File,
  options?: MediaUploadOptions
): Promise<string> {
  const asset = await uploadOptimizedMedia(file, options);
  return asset.url;
}

/**
 * Envio público (sem necessidade de login Admin) para o Álbum Compartilhado.
 * Otimiza fotos via navegador (.jpg leve <= 1600px) ou prepara vídeo e grava no GitHub em public/uploads/shared_album.
 */
export async function uploadSharedAlbumMedia(
  file: File,
  options?: {
    onProgress?: (percent: number, stage?: string) => void;
    signal?: AbortSignal;
  }
): Promise<UploadedMediaAsset> {
  if (options?.signal?.aborted) {
    throw new DOMException('Envio cancelado.', 'AbortError');
  }

  const mediaType = validateMediaFile(file);
  if (mediaType === 'audio') {
    throw createUploadError('Envie apenas fotos ou vídeos para o Álbum Compartilhado.', {
      code: 'SHARED_MEDIA_UNSUPPORTED',
      stage: 'validation',
    });
  }

  options?.onProgress?.(5, 'Preparando mídia no navegador...');
  const optResult = await optimizeMediaFile(file, {
    preset: mediaType === 'video' ? 'video' : 'photo',
    folder: 'shared_album',
    maxPhotoSide: 1600,
    imageQuality: 0.85,
    signal: options?.signal,
    onProgress: (pct, stage) => {
      options?.onProgress?.(Math.min(40, Math.max(8, pct)), stage);
    },
  });

  const preparedFile = optResult.file;
  if (preparedFile.size > GITHUB_SAFE_UPLOAD_BYTES) {
    throw createUploadError(
      `O arquivo (${formatFileSize(preparedFile.size)}) ultrapassa o limite de 25 MB para o Álbum Compartilhado.`,
      { code: 'GITHUB_FILE_TOO_LARGE', stage: 'validation' }
    );
  }

  let posterUrl: string | undefined;
  if (mediaType === 'video') {
    try {
      const posterFile = await generateVideoPosterFile(preparedFile, 640, 0.82);
      if (posterFile && posterFile.size <= GITHUB_SAFE_UPLOAD_BYTES) {
        const posterDataUrl = await readFileAsDataUrl(posterFile);
        const posterBase64 = stripDataUrlPrefix(posterDataUrl);
        if (posterBase64) {
          const posterResp = await fetch('/api/github/upload-shared-media', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: options?.signal,
            body: JSON.stringify({
              fileName: posterFile.name,
              mimeType: posterFile.type || 'image/jpeg',
              mediaType: 'image',
              base64: posterBase64,
            }),
          });
          const posterData = (await posterResp.json().catch(() => null)) as { url?: string } | null;
          if (posterResp.ok && posterData?.url) {
            posterUrl = posterData.url;
          }
        }
      }
    } catch {
      // Poster is optional for videos
    }
  }

  options?.onProgress?.(55, 'Enviando para o GitHub...');
  const dataUrl = await readFileAsDataUrl(preparedFile);
  const cleanBase64 = stripDataUrlPrefix(dataUrl);
  if (!cleanBase64) {
    throw createUploadError('Não foi possível ler os dados do arquivo para envio.', {
      code: 'SHARED_MEDIA_READ_ERROR',
      stage: 'validation',
    });
  }

  const resp = await fetch('/api/github/upload-shared-media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: options?.signal,
    body: JSON.stringify({
      fileName: preparedFile.name,
      mimeType: preparedFile.type || (mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
      mediaType,
      base64: cleanBase64,
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    url?: string;
    mediaType?: 'image' | 'video';
    githubSynced?: boolean;
    githubRawUrl?: string;
    commitSha?: string;
    githubError?: string;
    githubErrorCode?: string;
    error?: string;
    errorCode?: string;
  };

  if (!resp.ok || !data?.url) {
    const code = data?.errorCode || `HTTP_${resp.status}`;
    const msg = data?.error || `Falha no envio da mídia (${resp.status}).`;
    throw createUploadError(msg.includes(code) ? msg : `[${code}] ${msg}`, {
      code,
      stage: 'server',
    });
  }

  if (
    !data.githubSynced &&
    data.githubErrorCode &&
    data.githubErrorCode !== 'GITHUB_UNCONFIGURED' &&
    data.githubErrorCode !== 'GITHUB_FILE_TOO_LARGE'
  ) {
    const gMsg = data.githubError || 'Falha ao gravar arquivo no GitHub.';
    throw createUploadError(gMsg.includes(data.githubErrorCode) ? gMsg : `[${data.githubErrorCode}] ${gMsg}`, {
      code: data.githubErrorCode,
      stage: 'github',
    });
  }

  options?.onProgress?.(100, 'Enviado com sucesso!');
  return {
    url: data.url,
    posterUrl,
    mediaType: data.mediaType === 'video' ? 'video' : 'image',
    width: optResult.width,
    height: optResult.height,
    originalBytes: optResult.originalBytes,
    optimizedBytes: optResult.optimizedBytes,
    wasOptimized: optResult.wasOptimized,
    savingsText: formatByteSavings(optResult.originalBytes, optResult.optimizedBytes),
    githubSynced: Boolean(data.githubSynced),
    githubRawUrl: data.githubRawUrl,
    githubCommitSha: data.commitSha,
    githubError: data.githubError,
  };
}
