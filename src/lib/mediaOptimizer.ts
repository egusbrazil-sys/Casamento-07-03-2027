/**
 * Pipeline único e centralizado de otimização de mídia no navegador (imagens, logos/transparências e vídeos).
 * Converte fotos via FileReader + <canvas> em JPG leve (máx. 1600px, qualidade 0.85) e preserva logos/transparências
 * em PNG (máx. 1200px) para envio sequencial leve ao GitHub sem perda visível de qualidade.
 */

export type OptimizationPreset = 'photo' | 'logo' | 'transparent' | 'video' | 'audio' | 'auto';

export interface MediaOptimizationOptions {
  preset?: OptimizationPreset;
  folder?: string;
  maxPhotoSide?: number;
  maxLogoSide?: number;
  imageQuality?: number;
  videoMaxBytesThreshold?: number;
  videoMaxSide?: number;
  videoBitrateBps?: number;
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
}

export interface OptimizedMediaResult {
  file: File;
  originalBytes: number;
  optimizedBytes: number;
  wasOptimized: boolean;
  mediaType: 'image' | 'video' | 'audio';
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  presetApplied: OptimizationPreset;
  fallbackUsed?: boolean;
}

const DEFAULT_PHOTO_MAX_SIDE = 1600;
const DEFAULT_LOGO_MAX_SIDE = 1200;
const DEFAULT_IMAGE_QUALITY = 0.85;
const DEFAULT_VIDEO_THRESHOLD_BYTES = 20 * 1024 * 1024; // 20 MB (mantém original sem recomprimir)
const DEFAULT_VIDEO_MAX_SIDE = 1920; // Full HD 1080p nítido
const DEFAULT_VIDEO_BITRATE_BPS = 6_000_000; // 6.0 Mbps para alta nitidez sem artefatos
const MAX_CLIENT_VIDEO_TRANSCODE_DURATION_SEC = 95;
const MAX_CLIENT_VIDEO_TRANSCODE_BYTES = 160 * 1024 * 1024;

const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|mkv|ogv)(\?|$|#)/i;
const IMAGE_EXTENSIONS = /\.(jpg|jpeg|jfif|png|webp|gif|avif|heic|heif|svg|bmp|tif|tiff|ico)(\?|$|#)/i;
const AUDIO_EXTENSIONS = /\.(mp3|m4a|wav|ogg|aac)(\?|$|#)/i;
const HEIC_MIME_OR_EXT = /(\.heic|\.heif)(\?|$|#)|^image\/(x-)?hei(c|f)(-sequence)?$/i;
const HEIC_FTYP_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'mif1',
  'msf1',
  'heim',
  'heis',
  'hevm',
  'hevs',
]);

const SLOW_IMAGE_MIME_OR_EXT =
  /(\.avif|\.bmp|\.tiff?)(\?|$|#)|^image\/(avif|bmp|x-ms-bmp|tiff)$/i;

export function isHeicFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase().split(';')[0].trim();
  return HEIC_MIME_OR_EXT.test(mime) || HEIC_MIME_OR_EXT.test(file.name || '');
}

export function isSlowWebImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase().split(';')[0].trim();
  return SLOW_IMAGE_MIME_OR_EXT.test(mime) || SLOW_IMAGE_MIME_OR_EXT.test(file.name || '');
}

async function hasHeicMagicBytes(file: File): Promise<boolean> {
  if (!file || file.size < 12) return false;
  try {
    const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const ftyp = String.fromCharCode(header[4], header[5], header[6], header[7]);
    if (ftyp !== 'ftyp') return false;
    const brand = String.fromCharCode(header[8], header[9], header[10], header[11]).toLowerCase();
    return HEIC_FTYP_BRANDS.has(brand);
  } catch {
    return false;
  }
}

async function detectMisnamedBrowserImage(
  file: File
): Promise<{ mime: string; ext: string } | null> {
  if (!file || file.size < 12) return null;
  try {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return { mime: 'image/jpeg', ext: 'jpg' };
    }
    if (
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47
    ) {
      return { mime: 'image/png', ext: 'png' };
    }
    if (
      header[0] === 0x47 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x38
    ) {
      return { mime: 'image/gif', ext: 'gif' };
    }
    if (
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50
    ) {
      return { mime: 'image/webp', ext: 'webp' };
    }
    return null;
  } catch {
    return null;
  }
}

function formatHeicErrorDetail(err: unknown): string {
  if (!err) return 'Erro desconhecido';
  if (typeof err === 'string') return err.trim() || 'Erro desconhecido';
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    const prefix = code !== undefined && code !== null && String(code) ? `[${String(code)}] ` : '';
    return `${prefix}${err.message || err.name || 'Erro desconhecido'}`;
  }
  if (typeof err === 'object') {
    const obj = err as { code?: unknown; message?: unknown; type?: unknown };
    if (obj.message && typeof obj.message === 'string') {
      const prefix = obj.code !== undefined && obj.code !== null ? `[${String(obj.code)}] ` : '';
      return `${prefix}${obj.message}`;
    }
    if (obj.type === 'error') {
      return 'Falha ao executar o Web Worker de conversão HEIC no navegador';
    }
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err);
}

export function isSvgFile(file: File): boolean {
  return (file.type || '').toLowerCase() === 'image/svg+xml' || /\.svg(\?|$|#)/i.test(file.name || '');
}

function createUniqueFileName(originalName: string, ext: string): string {
  const baseName = (originalName || 'foto').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_') || 'foto';
  return `${baseName}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
}

async function bitmapToOutputFile(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  originalName: string,
  lastModified: number,
  outputType: 'image/jpeg' | 'image/png' = 'image/jpeg',
  maxSide = DEFAULT_PHOTO_MAX_SIDE,
  quality = DEFAULT_IMAGE_QUALITY
): Promise<File | null> {
  const longest = Math.max(srcW, srcH, 1);
  const scale = longest > maxSide ? maxSide / longest : 1;
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  try {
    const isPng = outputType === 'image/png';
    const ctx = canvas.getContext('2d', { alpha: isPng });
    if (!ctx) return null;
    if (isPng) {
      ctx.clearRect(0, 0, targetW, targetH);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, targetW, targetH);

    const outBlob = isPng
      ? await canvasToBlobAsync(canvas, 'image/png')
      : await canvasToBlobAsync(canvas, 'image/jpeg', quality);
    if (!outBlob || outBlob.size <= 0) return null;
    const ext = isPng ? 'png' : 'jpg';
    return new File([outBlob], createUniqueFileName(originalName, ext), {
      type: isPng ? 'image/png' : 'image/jpeg',
      lastModified: lastModified || Date.now(),
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export interface NormalizeImageOptions {
  outputType?: 'image/jpeg' | 'image/png';
  maxSide?: number;
  quality?: number;
}

/**
 * Normaliza imagens HEIC/HEIF/AVIF/BMP/TIFF 100% no cliente.
 * - Reclassifica arquivos .heic que na prática já são JPG/PNG/GIF/WebP (comum após apps de mensagem).
 * - Tenta decodificação nativa (Safari/iOS) e usa `heic-to/csp` (libheif moderno) como fallback.
 * - Em caso de erro real, preserva o código/mensagem técnica em vez de engoli-lo.
 */
export async function normalizeInputImageForBrowser(
  file: File,
  options: NormalizeImageOptions = {}
): Promise<File> {
  if (!file || file.size <= 0) return file;
  const outputType: 'image/jpeg' | 'image/png' = options.outputType === 'image/png' ? 'image/png' : 'image/jpeg';
  const maxSide = options.maxSide ?? (outputType === 'image/png' ? DEFAULT_LOGO_MAX_SIDE : DEFAULT_PHOTO_MAX_SIDE);
  const quality = options.quality ?? DEFAULT_IMAGE_QUALITY;

  const isHeicNamedOrTyped = isHeicFile(file);
  const isHeicMagic = await hasHeicMagicBytes(file);
  const looksHeic = isHeicNamedOrTyped || isHeicMagic;
  const looksSlowFormat = looksHeic || isSlowWebImageFile(file);
  if (!looksSlowFormat) {
    return file;
  }

  // 0. Se o arquivo tem extensão/MIME .heic mas os bytes reais já são JPG/PNG/GIF/WebP, reclassifica sem chamar decoder HEIC
  if (isHeicNamedOrTyped && !isHeicMagic) {
    const actualImage = await detectMisnamedBrowserImage(file);
    if (actualImage) {
      const fixedFile = new File([file], createUniqueFileName(file.name, actualImage.ext), {
        type: actualImage.mime,
        lastModified: file.lastModified || Date.now(),
      });
      if (actualImage.mime === 'image/gif') {
        return fixedFile;
      }
      const decodedFixed = await decodeImageSource(fixedFile);
      if (decodedFixed) {
        try {
          const converted = await bitmapToOutputFile(
            decodedFixed.source,
            decodedFixed.width,
            decodedFixed.height,
            file.name,
            file.lastModified || Date.now(),
            outputType,
            maxSide,
            quality
          );
          if (converted) return converted;
        } finally {
          decodedFixed.cleanup();
        }
      }
      return fixedFile;
    }
  }

  // 1. Decodificação nativa (createImageBitmap ou FileReader.readAsDataURL + HTMLImageElement)
  const decoded = await decodeImageSource(file);
  if (decoded) {
    try {
      const converted = await bitmapToOutputFile(
        decoded.source,
        decoded.width,
        decoded.height,
        file.name,
        file.lastModified || Date.now(),
        outputType,
        maxSide,
        quality
      );
      if (converted) return converted;
    } finally {
      decoded.cleanup();
    }
  }

  // 2. Fallback 100% client-side via heic-to/csp (libheif moderno, suporte a JPG e PNG, limpeza de memória e Worker único)
  if (looksHeic) {
    let lastHeicError: unknown = null;
    try {
      const { heicTo } = await import('heic-to/csp');
      const convertPromise = heicTo({
        blob: file,
        type: outputType,
        ...(outputType === 'image/jpeg' ? { quality } : {}),
      });
      const timeoutPromise = new Promise<never>((_, reject) =>
        window.setTimeout(
          () => reject(new Error('Tempo limite excedido (45s) ao converter HEIC no navegador')),
          45_000
        )
      );
      const convertedBlob = await Promise.race([convertPromise, timeoutPromise]);
      if (convertedBlob && convertedBlob.size > 0) {
        const ext = outputType === 'image/png' ? 'png' : 'jpg';
        const intermediateFile = new File(
          [convertedBlob],
          createUniqueFileName(file.name, ext),
          {
            type: outputType,
            lastModified: file.lastModified || Date.now(),
          }
        );
        const decodedConverted = await decodeImageSource(intermediateFile);
        if (decodedConverted) {
          try {
            const resized = await bitmapToOutputFile(
              decodedConverted.source,
              decodedConverted.width,
              decodedConverted.height,
              file.name,
              file.lastModified || Date.now(),
              outputType,
              maxSide,
              quality
            );
            if (resized) return resized;
          } finally {
            decodedConverted.cleanup();
          }
        }
        return intermediateFile;
      }
      lastHeicError = new Error('O conversor retornou uma imagem vazia (0 bytes)');
    } catch (heicErr) {
      lastHeicError = heicErr;
      console.warn('Falha na conversão HEIC client-side via heic-to/csp:', heicErr);
    }

    const detail = formatHeicErrorDetail(lastHeicError);
    const err = new Error(
      `[UNSUPPORTED_HEIC_BROWSER] Não foi possível converter "${file.name}" (${outputType === 'image/png' ? 'PNG' : 'JPG'}). Motivo: ${detail}`
    ) as Error & { code?: string; cause?: unknown };
    err.code = 'UNSUPPORTED_HEIC_BROWSER';
    err.cause = lastHeicError;
    throw err;
  }

  const err = new Error(
    `[UNSUPPORTED_IMAGE_BROWSER] Não foi possível decodificar a imagem "${file.name}" neste navegador. Tente converter para JPG ou PNG.`
  ) as Error & { code?: string };
  err.code = 'UNSUPPORTED_IMAGE_BROWSER';
  throw err;
}

export function formatMediaBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatByteSavings(originalBytes: number, optimizedBytes: number): string | null {
  if (
    !Number.isFinite(originalBytes) ||
    !Number.isFinite(optimizedBytes) ||
    originalBytes <= 0 ||
    optimizedBytes <= 0 ||
    optimizedBytes >= originalBytes * 0.97
  ) {
    return null;
  }
  return `${formatMediaBytes(originalBytes)} → ${formatMediaBytes(optimizedBytes)}`;
}

function detectFileMediaType(file: File): 'image' | 'video' | 'audio' {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('video/') || VIDEO_EXTENSIONS.test(file.name)) return 'video';
  if (mime.startsWith('audio/') || AUDIO_EXTENSIONS.test(file.name)) return 'audio';
  return 'image';
}

function isLogoOrTransparentHint(folder?: string, fileName?: string): boolean {
  const haystack = `${folder || ''} ${fileName || ''}`.toLowerCase();
  return /(logo|monogram|monograma|watermark|marca|icon|icone|illustration|ilustracao|aquarela|qr|transparent|transparencia)/.test(
    haystack
  );
}

/**
 * Verifica com segurança se um Canvas / imagem possui algum pixel com transparência real (alpha < 252).
 */
function detectCanvasAlpha(
  source: CanvasImageSource,
  width: number,
  height: number
): boolean {
  try {
    const sampleMax = 128;
    const scale = Math.min(1, sampleMax / Math.max(width, height, 1));
    const sw = Math.max(1, Math.round(width * scale));
    const sh = Math.max(1, Math.round(height * scale));
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = sw;
    probeCanvas.height = sh;
    const pctx = probeCanvas.getContext('2d', { willReadFrequently: true });
    if (!pctx) return false;
    pctx.clearRect(0, 0, sw, sh);
    pctx.drawImage(source, 0, 0, sw, sh);
    const data = pctx.getImageData(0, 0, sw, sh).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 252) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

async function isAnimatedGif(file: File): Promise<boolean> {
  if (file.type !== 'image/gif' && !/\.gif$/i.test(file.name)) return false;
  try {
    const buf = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
    // Conta blocos Graphic Control Extension (0x21 0xF9 0x04) para detectar GIF animado
    let frames = 0;
    for (let i = 0; i < buf.length - 3; i++) {
      if (buf[i] === 0x21 && buf[i + 1] === 0xf9 && buf[i + 2] === 0x04) {
        frames++;
        if (frames > 1) return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

export function readFileAsDataUrl(blobOrFile: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    try {
      reader.readAsDataURL(blobOrFile);
    } catch {
      resolve('');
    }
  });
}

async function decodeImageSource(file: File): Promise<{
  width: number;
  height: number;
  source: CanvasImageSource;
  cleanup: () => void;
} | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmapPromise = createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() =>
        createImageBitmap(file)
      );
      const bitmap = await Promise.race<ImageBitmap | null>([
        bitmapPromise,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 9000)),
      ]);
      if (bitmap && bitmap.width > 0 && bitmap.height > 0) {
        return {
          width: bitmap.width,
          height: bitmap.height,
          source: bitmap,
          cleanup: () => {
            try {
              bitmap.close();
            } catch {
              // ignore
            }
          },
        };
      }
    } catch {
      // Fall back to DataURL HTMLImageElement below
    }
  }

  const dataUrl = await readFileAsDataUrl(file);
  if (!dataUrl) return null;

  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      let settled = false;
      const done = (res: HTMLImageElement | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(res);
      };
      const timer = window.setTimeout(() => done(null), 9000);
      const el = new Image();
      el.onload = () => done(el);
      el.onerror = () => done(null);
      el.src = dataUrl;
    });

    if (!img || !(img.naturalWidth || img.width) || !(img.naturalHeight || img.height)) {
      return null;
    }

    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      source: img,
      cleanup: () => {},
    };
  } catch {
    return null;
  }
}

async function optimizeImageAsset(
  rawFile: File,
  options: MediaOptimizationOptions
): Promise<OptimizedMediaResult> {
  const originalBytes = rawFile.size;
  const preset = options.preset || 'auto';

  // Preserva SVGs vetoriais e GIFs animados intactos
  if (
    isSvgFile(rawFile) ||
    (!rawFile.type.startsWith('image/') && !IMAGE_EXTENSIONS.test(rawFile.name))
  ) {
    return {
      file: rawFile,
      originalBytes,
      optimizedBytes: originalBytes,
      wasOptimized: false,
      mediaType: 'image',
      presetApplied: preset,
    };
  }

  if (await isAnimatedGif(rawFile)) {
    return {
      file: rawFile,
      originalBytes,
      optimizedBytes: originalBytes,
      wasOptimized: false,
      mediaType: 'image',
      hasAlpha: true,
      presetApplied: 'transparent',
    };
  }

  let file = rawFile;
  if (isHeicFile(rawFile) || (await hasHeicMagicBytes(rawFile)) || isSlowWebImageFile(rawFile)) {
    const wantsPng = preset === 'logo' || preset === 'transparent';
    options.onProgress?.(
      1,
      wantsPng
        ? 'Convertendo foto para PNG leve...'
        : 'Convertendo foto para formato web leve...'
    );
    file = await normalizeInputImageForBrowser(rawFile, {
      outputType: wantsPng ? 'image/png' : 'image/jpeg',
      maxSide: wantsPng
        ? options.maxLogoSide ?? DEFAULT_LOGO_MAX_SIDE
        : options.maxPhotoSide ?? DEFAULT_PHOTO_MAX_SIDE,
      quality: options.imageQuality ?? DEFAULT_IMAGE_QUALITY,
    });
  }

  options.onProgress?.(2, 'Analisando resolução e transparência da imagem...');
  const decoded = await decodeImageSource(file);
  if (!decoded) {
    return {
      file,
      originalBytes,
      optimizedBytes: file.size,
      wasOptimized: file !== rawFile && file.size < originalBytes,
      mediaType: 'image',
      presetApplied: preset,
      fallbackUsed: true,
    };
  }

  try {
    const { width: srcW, height: srcH, source } = decoded;
    const mayCarryAlpha =
      file.type === 'image/png' ||
      file.type === 'image/webp' ||
      file.type === 'image/gif' ||
      file.type === 'image/avif' ||
      file.type === 'image/x-icon' ||
      /\.(png|webp|gif|avif|ico)$/i.test(file.name);

    const detectedAlpha = mayCarryAlpha ? detectCanvasAlpha(source, srcW, srcH) : false;
    const explicitLogoOrTransparent =
      preset === 'logo' || preset === 'transparent';
    const inferredLogoWithAlpha =
      detectedAlpha && (preset === 'auto' || isLogoOrTransparentHint(options.folder, file.name));

    const treatAsTransparentLogo =
      explicitLogoOrTransparent || detectedAlpha || inferredLogoWithAlpha;

    const effectivePreset: OptimizationPreset = treatAsTransparentLogo
      ? preset === 'logo' || isLogoOrTransparentHint(options.folder, file.name)
        ? 'logo'
        : 'transparent'
      : 'photo';

    const maxSide = treatAsTransparentLogo
      ? options.maxLogoSide ?? DEFAULT_LOGO_MAX_SIDE
      : options.maxPhotoSide ?? DEFAULT_PHOTO_MAX_SIDE;
    const quality = options.imageQuality ?? DEFAULT_IMAGE_QUALITY;

    const longestSide = Math.max(srcW, srcH);
    const scale = longestSide > maxSide ? maxSide / longestSide : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));
    const needsResize = targetW !== srcW || targetH !== srcH;

    // Se a foto já é JPG leve dentro das dimensões (<= 200 KB), envia direto sem reprocessar
    const isAlreadyLightweightPhoto =
      !treatAsTransparentLogo &&
      !needsResize &&
      (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) &&
      file.size <= 200 * 1024;

    if (isAlreadyLightweightPhoto) {
      return {
        file,
        originalBytes,
        optimizedBytes: file.size,
        wasOptimized: file !== rawFile || file.size < originalBytes,
        width: srcW,
        height: srcH,
        mediaType: 'image',
        hasAlpha: false,
        presetApplied: effectivePreset,
      };
    }

    options.onProgress?.(
      4,
      treatAsTransparentLogo
        ? 'Otimizando logo/imagem em PNG com fundo transparente...'
        : 'Comprimindo foto em JPG leve e nítido...'
    );

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    let chosenBlob: Blob | null = null;
    try {
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) {
        return {
          file,
          originalBytes,
          optimizedBytes: file.size,
          wasOptimized: file !== rawFile,
          width: srcW,
          height: srcH,
          mediaType: 'image',
          hasAlpha: detectedAlpha,
          presetApplied: effectivePreset,
          fallbackUsed: true,
        };
      }

      if (treatAsTransparentLogo) {
        ctx.clearRect(0, 0, targetW, targetH);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, targetW, targetH);

      if (treatAsTransparentLogo) {
        // Logos e transparências: sempre PNG com canal alfa preservado
        chosenBlob = await canvasToBlobAsync(canvas, 'image/png');
      } else {
        // Fotos (álbum, capa, presentes): sempre .jpg leve (qualidade 0.85, máx. 1600px)
        chosenBlob = await canvasToBlobAsync(canvas, 'image/jpeg', quality);
        if (chosenBlob && chosenBlob.size > 2.2 * 1024 * 1024 && quality > 0.78) {
          const lighterBlob = await canvasToBlobAsync(canvas, 'image/jpeg', 0.78);
          if (lighterBlob && lighterBlob.size > 0 && lighterBlob.size < chosenBlob.size) {
            chosenBlob = lighterBlob;
          }
        }
      }
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }

    if (!chosenBlob) {
      return {
        file,
        originalBytes,
        optimizedBytes: file.size,
        wasOptimized: file !== rawFile,
        width: srcW,
        height: srcH,
        mediaType: 'image',
        hasAlpha: detectedAlpha,
        presetApplied: effectivePreset,
        fallbackUsed: true,
      };
    }

    const alreadyTargetFormat = treatAsTransparentLogo
      ? file.type === 'image/png' && /\.png$/i.test(file.name)
      : file.type === 'image/jpeg' && /\.jpe?g$/i.test(file.name);

    // Só preserva o arquivo sem recodificar se já estiver no formato final e menor/igual
    if (!needsResize && alreadyTargetFormat && chosenBlob.size >= file.size) {
      return {
        file,
        originalBytes,
        optimizedBytes: file.size,
        wasOptimized: file !== rawFile || file.size < originalBytes,
        width: srcW,
        height: srcH,
        mediaType: 'image',
        hasAlpha: detectedAlpha,
        presetApplied: effectivePreset,
      };
    }

    const ext = chosenBlob.type === 'image/png' ? 'png' : 'jpg';
    const mimeType = chosenBlob.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const optimizedFile = new File([chosenBlob], createUniqueFileName(file.name, ext), {
      type: mimeType,
      lastModified: Date.now(),
    });

    return {
      file: optimizedFile,
      originalBytes,
      optimizedBytes: optimizedFile.size,
      wasOptimized: optimizedFile.size < originalBytes || needsResize || file !== rawFile,
      width: targetW,
      height: targetH,
      mediaType: 'image',
      hasAlpha: detectedAlpha,
      presetApplied: effectivePreset,
    };
  } finally {
    decoded.cleanup();
  }
}

function selectSupportedVideoRecorderMime(): { mimeType: string; ext: string } | null {
  if (typeof window === 'undefined' || typeof window.MediaRecorder !== 'function') {
    return null;
  }
  const candidates: Array<{ mimeType: string; ext: string }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=h264', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    } catch {
      // continue
    }
  }
  return null;
}

async function optimizeVideoAsset(
  file: File,
  options: MediaOptimizationOptions
): Promise<OptimizedMediaResult> {
  const originalBytes = file.size;
  const thresholdBytes = options.videoMaxBytesThreshold ?? DEFAULT_VIDEO_THRESHOLD_BYTES;

  // Vídeos com até 5 MB seguem diretamente sem re-codificação
  if (originalBytes <= thresholdBytes) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      wasOptimized: false,
      mediaType: 'video',
      presetApplied: 'video',
    };
  }

  // Fallback automático caso o ambiente ou tamanho não comporte transcodificação rápida em cliente
  if (originalBytes > MAX_CLIENT_VIDEO_TRANSCODE_BYTES) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      wasOptimized: false,
      mediaType: 'video',
      presetApplied: 'video',
      fallbackUsed: true,
    };
  }

  const recorderChoice = selectSupportedVideoRecorderMime();
  const dummyCanvas =
    typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const canCaptureCanvas =
    Boolean(dummyCanvas) && typeof (dummyCanvas as any).captureStream === 'function';

  if (!recorderChoice || !canCaptureCanvas) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      wasOptimized: false,
      mediaType: 'video',
      presetApplied: 'video',
      fallbackUsed: true,
    };
  }

  if (options.signal?.aborted) {
    throw new DOMException('Envio cancelado pelo administrador.', 'AbortError');
  }

  options.onProgress?.(2, 'Preparando otimização leve do vídeo (>5 MB)...');

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.src = objectUrl;

  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let combinedStream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let rafId = 0;

  const cleanupResources = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    try {
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    } catch {
      // ignore
    }
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // ignore
    }
    try {
      canvasStream?.getTracks().forEach((t) => t.stop());
      combinedStream?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // ignore
    }
  };

  try {
    const metadataLoaded = await new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(ok);
      };
      const timer = window.setTimeout(() => finish(false), 8000);
      video.onloadedmetadata = () => finish(true);
      video.onerror = () => finish(false);
    });

    if (
      !metadataLoaded ||
      !video.videoWidth ||
      !video.videoHeight ||
      !Number.isFinite(video.duration) ||
      video.duration <= 0 ||
      video.duration > MAX_CLIENT_VIDEO_TRANSCODE_DURATION_SEC
    ) {
      cleanupResources();
      return {
        file,
        originalBytes,
        optimizedBytes: originalBytes,
        wasOptimized: false,
        mediaType: 'video',
        width: video.videoWidth || undefined,
        height: video.videoHeight || undefined,
        presetApplied: 'video',
        fallbackUsed: true,
      };
    }

    const maxSide = options.videoMaxSide ?? DEFAULT_VIDEO_MAX_SIDE;
    const longestSide = Math.max(video.videoWidth, video.videoHeight);
    const scale = longestSide > maxSide ? maxSide / longestSide : 1;
    // Garante dimensões pares (múltiplos de 2) exigidas por codecs H.264/VP9
    const targetW = Math.max(2, Math.round((video.videoWidth * scale) / 2) * 2);
    const targetH = Math.max(2, Math.round((video.videoHeight * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      cleanupResources();
      return {
        file,
        originalBytes,
        optimizedBytes: originalBytes,
        wasOptimized: false,
        mediaType: 'video',
        presetApplied: 'video',
        fallbackUsed: true,
      };
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Captura áudio original silenciosamente (sem reproduzir no alto-falante do usuário)
    try {
      const AudioCtxCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        audioCtx = new AudioCtxCtor();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const sourceNode = audioCtx.createMediaElementSource(video);
        const destNode = audioCtx.createMediaStreamDestination();
        sourceNode.connect(destNode);
        const audioTracks = destNode.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          tracks.push(...audioTracks);
        }
      } else {
        video.muted = true;
      }
    } catch {
      video.muted = true;
    }

    combinedStream = new MediaStream(tracks);
    const chunks: BlobPart[] = [];
    const targetBitrate = options.videoBitrateBps ?? DEFAULT_VIDEO_BITRATE_BPS;

    const optimizedBlob = await new Promise<Blob | null>((resolve, reject) => {
      let finished = false;
      let lastVideoTime = -1;
      let lastTimeUpdateAt = Date.now();

      const stopSafely = (resultBlob: Blob | null, err?: any) => {
        if (finished) return;
        finished = true;
        window.clearInterval(stallWatchdog);
        options.signal?.removeEventListener('abort', onAbort);
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (err) {
          reject(err);
        } else {
          resolve(resultBlob);
        }
      };

      const onAbort = () => {
        stopSafely(null, new DOMException('Envio cancelado pelo administrador.', 'AbortError'));
      };
      if (options.signal) {
        if (options.signal.aborted) {
          onAbort();
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      try {
        recorder = new MediaRecorder(combinedStream!, {
          mimeType: recorderChoice.mimeType,
          videoBitsPerSecond: targetBitrate,
          audioBitsPerSecond: 128_000,
        });
      } catch {
        stopSafely(null);
        return;
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };
      recorder.onerror = () => stopSafely(null);
      recorder.onstop = () => {
        if (chunks.length === 0) {
          stopSafely(null);
          return;
        }
        const blob = new Blob(chunks, { type: recorderChoice.mimeType.split(';')[0] });
        stopSafely(blob.size > 0 ? blob : null);
      };

      const stallWatchdog = window.setInterval(() => {
        if (finished) return;
        if (video.currentTime > lastVideoTime + 0.01) {
          lastVideoTime = video.currentTime;
          lastTimeUpdateAt = Date.now();
        } else if (Date.now() - lastTimeUpdateAt > 7000) {
          // Travamento na decodificação/gravação: interrompe e usa fallback original
          try {
            if (recorder && recorder.state !== 'inactive') recorder.stop();
          } catch {
            // ignore
          }
          stopSafely(null);
        }
      }, 1500);

      const renderFrame = () => {
        if (finished) return;
        if (video.ended) {
          try {
            if (recorder && recorder.state === 'recording') {
              recorder.stop();
            }
          } catch {
            stopSafely(null);
          }
          return;
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const pct = Math.min(99, Math.max(3, Math.round((video.currentTime / Math.max(0.1, video.duration)) * 100)));
        options.onProgress?.(pct, `Otimizando vídeo em Full HD (${pct}%)...`);
        rafId = window.requestAnimationFrame(renderFrame);
      };

      video.onended = () => {
        if (finished) return;
        ctx.drawImage(video, 0, 0, targetW, targetH);
        try {
          if (recorder && recorder.state === 'recording') {
            recorder.stop();
          }
        } catch {
          stopSafely(null);
        }
      };

      try {
        recorder.start(500);
        video.currentTime = 0;
        void video
          .play()
          .then(() => {
            renderFrame();
          })
          .catch(() => {
            stopSafely(null);
          });
      } catch {
        stopSafely(null);
      }
    });

    // Só adota o arquivo otimizado se ele for realmente menor e válido
    if (!optimizedBlob || optimizedBlob.size <= 0 || optimizedBlob.size >= originalBytes * 0.96) {
      return {
        file,
        originalBytes,
        optimizedBytes: originalBytes,
        wasOptimized: false,
        mediaType: 'video',
        width: video.videoWidth || targetW,
        height: video.videoHeight || targetH,
        presetApplied: 'video',
        fallbackUsed: true,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'video';
    const optimizedFile = new File([optimizedBlob], `${baseName}.${recorderChoice.ext}`, {
      type: optimizedBlob.type || `video/${recorderChoice.ext}`,
      lastModified: Date.now(),
    });

    return {
      file: optimizedFile,
      originalBytes,
      optimizedBytes: optimizedFile.size,
      wasOptimized: true,
      mediaType: 'video',
      width: targetW,
      height: targetH,
      presetApplied: 'video',
    };
  } finally {
    cleanupResources();
  }
}

/**
 * Ponto único de otimização antes de qualquer envio ao repositório GitHub.
 * Aplica regras dedicadas para fotos (<=1600px, JPG 0.86), logos/transparências (<=1000px, PNG com alfa)
 * e vídeos acima de 5 MB (1280px ~2.2 Mbps com fallback seguro para o arquivo original).
 */
export async function optimizeMediaFile(
  file: File,
  options: MediaOptimizationOptions = {}
): Promise<OptimizedMediaResult> {
  if (options.signal?.aborted) {
    throw new DOMException('Envio cancelado pelo administrador.', 'AbortError');
  }

  const mediaType = detectFileMediaType(file);
  if (mediaType === 'audio') {
    return {
      file,
      originalBytes: file.size,
      optimizedBytes: file.size,
      wasOptimized: false,
      mediaType: 'audio',
      presetApplied: 'audio',
    };
  }

  if (mediaType === 'video') {
    return optimizeVideoAsset(file, options);
  }

  return optimizeImageAsset(file, options);
}
