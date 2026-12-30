import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Plus,
  Maximize2,
  Volume2,
  VolumeX,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  AlertTriangle,
  Crop,
  Pause,
  Play,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AlbumItem,
  AlbumLayoutPreset,
  compareNumericOrder,
  dedupeAlbumItems,
  isVideoMediaUrl,
  resolveSafeAlbumMediaUrl,
} from '../lib/db';
import { videoCoordinator } from '../lib/videoCoordinator';
import {
  ALL_MEDIA_ACCEPT,
  uploadOptimizedMedia,
  compressImageFile,
  isCompressedMp4OrValidVideo,
  formatByteSavings,
  isUploadReauthError,
  formatFileSize,
  isLikelyVideoFile,
  prepareImageFileForPreviewAndCrop,
  readFileAsDataUrl,
} from '../lib/mediaUpload';
import { DEFAULT_ALBUM_ITEMS } from '../data/album';
import EditableElement from './EditableElement';
import SmartVideoPlayer from './SmartVideoPlayer';
import AlbumLayoutSelector from './AlbumLayoutSelector';
import PhotoCropModal, { CropOutputResult, CropQueueItem } from './PhotoCropModal';

interface AlbumEntry {
  item: AlbumItem;
  originalIndex: number;
}

function isItemVideo(item: AlbumItem): boolean {
  return item.mediaType === 'video' || isVideoMediaUrl(item.url);
}

function getSafeEntryRatio(entry: AlbumEntry, ratios: Record<string, number>): number {
  const detectedRatio = ratios[entry.item.id];
  const isVid = isItemVideo(entry.item);
  if (isVid) {
    const rawVid = detectedRatio && detectedRatio > 0 ? detectedRatio : 16 / 9;
    return Math.min(2.2, Math.max(0.45, rawVid));
  }
  const rawPhoto = detectedRatio && detectedRatio > 0 ? detectedRatio : 0.8;
  // Keep editorial photo tiles crisp and balanced without gigantic tall strips
  return Math.min(1.55, Math.max(0.66, rawPhoto));
}

/**
 * Distributes items sequentially into balanced columns.
 * On desktop single-screen mode, ensures any video prefers multi-item columns
 * when possible so it stays proportionally sized alongside photos.
 */
function distributeToMasonryColumns(
  entries: AlbumEntry[],
  columnCount: number,
  ratios: Record<string, number>,
  preferCompactVideos = false
): { columns: AlbumEntry[][]; heights: number[]; balanceRatio: number } {
  const safeCols = Math.max(1, columnCount);
  const columns: AlbumEntry[][] = Array.from({ length: safeCols }, () => []);
  const heights = new Array<number>(safeCols).fill(0);

  for (const entry of entries) {
    let shortestIdx = 0;
    for (let i = 1; i < safeCols; i++) {
      if (heights[i] < heights[shortestIdx]) {
        shortestIdx = i;
      }
    }
    columns[shortestIdx].push(entry);

    const clampedRatio = getSafeEntryRatio(entry, ratios);
    heights[shortestIdx] += 1 / clampedRatio + 0.04;
  }

  // On desktop single-screen mosaic, avoid leaving a video alone in a 1-item full-height column
  if (preferCompactVideos && safeCols > 1 && entries.length > safeCols) {
    for (let colIdx = 0; colIdx < safeCols; colIdx++) {
      if (columns[colIdx].length === 1 && isItemVideo(columns[colIdx][0].item)) {
        const donorColIdx = columns.findIndex(
          (col, idx) =>
            idx !== colIdx && col.length >= 2 && col.some((e) => !isItemVideo(e.item))
        );
        if (donorColIdx >= 0) {
          const photoIdx = columns[donorColIdx].findIndex((e) => !isItemVideo(e.item));
          if (photoIdx >= 0) {
            const [videoEntry] = columns[colIdx];
            const [photoEntry] = columns[donorColIdx].splice(photoIdx, 1, videoEntry);
            columns[colIdx][0] = photoEntry;
          }
        }
      }
    }
  }

  const nonZeroHeights = heights.filter((h) => h > 0);
  const maxH = nonZeroHeights.length > 0 ? Math.max(...nonZeroHeights) : 1;
  const minH = nonZeroHeights.length > 0 ? Math.min(...nonZeroHeights) : 1;
  const balanceRatio = minH > 0 ? maxH / minH : 1;

  return { columns, heights, balanceRatio };
}

interface AlbumTileProps {
  item: AlbumItem;
  index: number;
  isAlbumInView: boolean;
  isLightboxOpen: boolean;
  mode: 'masonry' | 'uniform' | 'hero-wide' | 'hero-vertical' | 'flush-fill';
  detectedRatio?: number;
  canCropInline?: boolean;
  onCropItem?: (item: AlbumItem) => void;
  onOpenFullscreen: (index: number) => void;
  onRatioDetected: (id: string, ratio: number) => void;
}

function AlbumMediaTile({
  item,
  index,
  isAlbumInView,
  isLightboxOpen,
  mode,
  detectedRatio,
  canCropInline = false,
  onCropItem,
  onOpenFullscreen,
  onRatioDetected,
}: AlbumTileProps) {
  const isVid = isItemVideo(item);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const [tileMuted, setTileMuted] = useState(true);
  const [videoActivated, setVideoActivated] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);

  const safeUrl = useMemo(
    () => resolveSafeAlbumMediaUrl(item.url, item.id, isVid ? 'video' : 'image'),
    [item.url, item.id, isVid]
  );
  const safePosterUrl = useMemo(
    () =>
      item.posterUrl
        ? resolveSafeAlbumMediaUrl(
            item.posterUrl,
            item.id === 'album-init-1' ? 'album-init-2' : undefined,
            'image'
          )
        : '',
    [item.posterUrl, item.id]
  );

  useEffect(() => {
    setImgFailed(false);
    setRetryCount(0);
    setReloadNonce(0);
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, [safeUrl]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  const resolvedImgUrl = useMemo(() => {
    if (!safeUrl) return '';
    if (
      reloadNonce === 0 ||
      safeUrl.startsWith('blob:') ||
      safeUrl.startsWith('data:')
    ) {
      return safeUrl;
    }
    const sep = safeUrl.includes('?') ? '&' : '?';
    return `${safeUrl}${sep}_r=${reloadNonce}`;
  }, [safeUrl, reloadNonce]);

  useEffect(() => {
    if (!isVid) return;
    const coordId = `album-tile-${item.id}-${index}`;

    const releaseDecoder = () => {
      const el = videoRef.current;
      if (!el) return;
      try {
        el.pause();
        if (el.getAttribute('src')) {
          el.removeAttribute('src');
          el.load();
        }
      } catch {
        // ignore
      }
    };

    videoCoordinator.register(coordId, releaseDecoder);

    if (isAlbumInView && !isLightboxOpen) {
      setVideoActivated(true);
      const raf = window.requestAnimationFrame(() => {
        const el = videoRef.current;
        if (!el || !el.getAttribute('src')) return;
        el.muted = tileMuted;
        el.play().catch(() => {});
      });
      return () => {
        window.cancelAnimationFrame(raf);
        videoCoordinator.unregister(coordId);
      };
    } else {
      setVideoActivated(false);
      releaseDecoder();
    }

    return () => {
      videoCoordinator.unregister(coordId);
    };
  }, [isVid, isAlbumInView, isLightboxOpen, item.id, index]);

  const isFillMode = mode !== 'masonry';
  const defaultFocusY = isVid ? 45 : 20;
  const objectPosition = `${item.focusX ?? 50}% ${item.focusY ?? defaultFocusY}%`;

  const masonryVideoAspectStyle =
    !isFillMode && isVid
      ? {
          aspectRatio:
            detectedRatio && detectedRatio > 0
              ? String(detectedRatio)
              : '16 / 9',
        }
      : undefined;

  const shouldAttachVideoSrc = isAlbumInView || videoActivated;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        if (isVid && !videoActivated) {
          setVideoActivated(true);
        }
        if (canCropInline && onCropItem && !isVid) {
          onCropItem(item);
          return;
        }
        onOpenFullscreen(index);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (isVid && !videoActivated) {
            setVideoActivated(true);
          }
          if (canCropInline && onCropItem && !isVid) {
            onCropItem(item);
            return;
          }
          onOpenFullscreen(index);
        }
      }}
      aria-label={
        item.caption
          ? `Abrir ${isVid ? 'vídeo' : 'foto'}: ${item.caption} em tela cheia`
          : `Abrir ${isVid ? 'vídeo' : 'foto'} ${index + 1} em tela cheia`
      }
      className={`group/tile relative w-full ${
        isFillMode ? 'h-full' : ''
      } overflow-hidden rounded-none shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3022] bg-[#f4efe7] border-0`}
    >
      {isVid ? (
        <div
          style={masonryVideoAspectStyle}
          className={`relative w-full ${isFillMode ? 'h-full' : ''} overflow-hidden bg-[#f4efe7]`}
        >
          {/* Continuous full-bleed video: lazy src + preload="metadata" so desktop never hangs */}
          <video
            ref={videoRef}
            src={shouldAttachVideoSrc ? safeUrl : undefined}
            poster={safePosterUrl || undefined}
            autoPlay={isAlbumInView && !isLightboxOpen}
            loop
            muted={tileMuted}
            playsInline
            disablePictureInPicture
            disableRemotePlayback
            preload={shouldAttachVideoSrc ? 'metadata' : 'none'}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth > 0 && v.videoHeight > 0) {
                onRatioDetected(item.id, v.videoWidth / v.videoHeight);
              }
            }}
            style={{ objectPosition }}
            className="w-full h-full object-cover block"
          />

          {/* Discrete Video Actions (Mute + Fullscreen) */}
          <div
            className="absolute bottom-2 right-2 z-20 flex items-center gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const next = !tileMuted;
                setTileMuted(next);
                if (videoRef.current) {
                  videoRef.current.muted = next;
                }
              }}
              aria-label={tileMuted ? 'Ativar áudio do vídeo' : 'Silenciar vídeo'}
              title={tileMuted ? 'Ativar áudio' : 'Silenciar'}
              className="w-8 h-8 rounded-lg bg-black/65 hover:bg-[#1b3022] text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
            >
              {tileMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFullscreen(index);
              }}
              aria-label="Ver vídeo em tela cheia"
              title="Tela cheia"
              className="w-8 h-8 rounded-lg bg-black/65 hover:bg-[#1b3022] text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : imgFailed || !resolvedImgUrl ? (
        <div
          className={`w-full ${
            isFillMode ? 'h-full' : 'aspect-[4/5]'
          } bg-gradient-to-br from-[#ede6d9] to-[#dcd1be] flex flex-col items-center justify-center gap-2 p-4 text-center`}
        >
          <span className="font-serif italic text-xs text-[#1b3022]/75">
            {item.caption || 'Memória do casal'}
          </span>
          {Boolean(safeUrl) && !safeUrl.startsWith('blob:') && !safeUrl.startsWith('data:') && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setImgFailed(false);
                setRetryCount(0);
                setReloadNonce((n) => n + 1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/85 hover:bg-white text-[#1b3022] text-[10px] font-serif font-bold uppercase tracking-wider border border-[#1b3022]/15 shadow-sm cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Recarregar</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <img
            src={resolvedImgUrl}
            alt={item.caption || 'Momento do casal'}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            style={{ objectPosition }}
            onError={() => {
              if (!safeUrl || safeUrl.startsWith('blob:') || safeUrl.startsWith('data:')) {
                setImgFailed(true);
                return;
              }
              if (retryCount < 2) {
                const nextTry = retryCount + 1;
                setRetryCount(nextTry);
                if (retryTimerRef.current !== null) {
                  window.clearTimeout(retryTimerRef.current);
                }
                retryTimerRef.current = window.setTimeout(() => {
                  retryTimerRef.current = null;
                  setReloadNonce((n) => n + 1);
                }, nextTry === 1 ? 650 : 1800);
              } else {
                setImgFailed(true);
              }
            }}
            onLoad={(e) => {
              setImgFailed(false);
              const img = e.currentTarget;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                onRatioDetected(item.id, img.naturalWidth / img.naturalHeight);
              }
            }}
            className={
              isFillMode
                ? 'w-full h-full object-cover transition-transform duration-500 ease-out group-hover/tile:scale-[1.015] block'
                : 'w-full h-auto object-cover transition-transform duration-500 ease-out group-hover/tile:scale-[1.015] block'
            }
          />

          {/* Discrete Crop Button in On-Page Editing Mode */}
          {canCropInline && onCropItem && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCropItem(item);
              }}
              aria-label="Recortar e enquadrar rosto"
              title="Recortar / Enquadrar Rosto"
              className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1b3022]/92 hover:bg-gold-soft text-white hover:text-[#1b3022] border border-white/20 text-[10px] font-serif font-bold uppercase tracking-wider shadow cursor-pointer transition-colors"
            >
              <Crop className="w-3 h-3" />
              <span>Recortar</span>
            </button>
          )}

          {/* Discrete Fullscreen Icon Button on Hover */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenFullscreen(index);
            }}
            aria-label="Ver foto em tela cheia"
            title="Tela cheia"
            className="absolute bottom-2 right-2 z-20 w-8 h-8 rounded-lg bg-[#1b3022]/85 hover:bg-[#1b3022] text-white border border-white/15 flex items-center justify-center opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </>
      )}

      {/* High-Contrast Scrim & Hover Caption */}
      {item.caption && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/75 via-black/35 to-transparent pt-10 pb-2.5 px-3 pr-16 opacity-0 group-hover/tile:opacity-100 transition-opacity duration-300">
          <p className="font-serif italic text-xs sm:text-sm text-white leading-snug line-clamp-2 drop-shadow">
            {item.caption}
          </p>
        </div>
      )}
    </div>
  );
}

const ALBUM_RATIOS_CACHE_KEY = 'wedding_album_ratios_v2';

function readCachedAlbumRatios(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ALBUM_RATIOS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const safe: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'number' && Number.isFinite(val) && val > 0.2 && val < 5) {
        safe[key] = val;
      }
    }
    return safe;
  } catch {
    return {};
  }
}

export default function CoupleAlbum() {
  const {
    albumItems: dbAlbumItems,
    albumLoading,
    albumError,
    reloadAlbum,
    settings,
    isAdminUser,
    isVisualEditing,
    visualPreviewViewport,
    setActiveAdminTab,
    setIsAdminPanelOpen,
    addOrUpdateAlbumItem,
    reauthenticateAdmin,
  } = useApp();

  const [inlineCropSession, setInlineCropSession] = useState<{
    mode: 'upload' | 'existing';
    queue: CropQueueItem[];
    passthroughVideos: File[];
    targetItem?: AlbumItem;
  } | null>(null);

  const items = useMemo(() => {
    if (dbAlbumItems && dbAlbumItems.length > 0) {
      return dedupeAlbumItems([...dbAlbumItems].sort(compareNumericOrder));
    }
    return DEFAULT_ALBUM_ITEMS;
  }, [dbAlbumItems]);

  const [isMdViewport, setIsMdViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );
  const [isLgViewport, setIsLgViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  const [isWideDesktopViewport, setIsWideDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1200px)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mqMd = window.matchMedia('(min-width: 768px)');
    const mqLg = window.matchMedia('(min-width: 1024px)');
    const mqWide = window.matchMedia('(min-width: 1200px)');
    const syncBreakpoints = () => {
      setIsMdViewport(mqMd.matches);
      setIsLgViewport(mqLg.matches);
      setIsWideDesktopViewport(mqWide.matches);
    };
    syncBreakpoints();
    mqMd.addEventListener('change', syncBreakpoints);
    mqLg.addEventListener('change', syncBreakpoints);
    mqWide.addEventListener('change', syncBreakpoints);
    return () => {
      mqMd.removeEventListener('change', syncBreakpoints);
      mqLg.removeEventListener('change', syncBreakpoints);
      mqWide.removeEventListener('change', syncBreakpoints);
    };
  }, []);

  const effectiveDesktop =
    visualPreviewViewport === 'mobile'
      ? false
      : visualPreviewViewport === 'desktop' || visualPreviewViewport === 'tablet'
      ? true
      : isMdViewport;

  const masonryColumnCount = useMemo(() => {
    if (!effectiveDesktop) return 2;
    if (visualPreviewViewport === 'tablet') return 3;
    if (visualPreviewViewport === 'desktop') return 4;
    if (isWideDesktopViewport && items.length >= 10) return 5;
    return isLgViewport ? 4 : 3;
  }, [effectiveDesktop, visualPreviewViewport, isLgViewport, isWideDesktopViewport, items.length]);

  // Completely independent layout presets for Desktop vs Mobile
  const activeLayout: AlbumLayoutPreset = effectiveDesktop
    ? settings.albumLayout || 'editorial-mosaic'
    : settings.albumLayoutMobile || 'editorial-mosaic';

  const [isAlbumInView, setIsAlbumInView] = useState(false);
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);
  const [autoSpotlightIdx, setAutoSpotlightIdx] = useState(0);
  const [isAlbumHovered, setIsAlbumHovered] = useState(false);
  const [isAutoAdvancePaused, setIsAutoAdvancePaused] = useState(false);
  const [aspectRatios, setAspectRatios] = useState<Record<string, number>>(() =>
    readCachedAlbumRatios()
  );
  const pendingRatiosRef = useRef<Record<string, number>>({});
  const ratioFlushRafRef = useRef<number | null>(null);
  const [showInlineLayoutPanel, setShowInlineLayoutPanel] = useState(false);
  const [layoutToast, setLayoutToast] = useState<string | null>(null);
  const [inlineUploadBusy, setInlineUploadBusy] = useState(false);
  const [inlineUploadStatus, setInlineUploadStatus] = useState<string | null>(null);
  const [inlineUploadPercent, setInlineUploadPercent] = useState(0);
  const [inlineUploadError, setInlineUploadError] = useState<string | null>(null);
  const [inlineUploadReauth, setInlineUploadReauth] = useState(false);

  // Passagem automática suave (~5.5s) pausando ao passar o mouse, tocar, abrir tela cheia ou editar visualmente
  useEffect(() => {
    if (
      items.length <= 1 ||
      !isAlbumInView ||
      isAlbumHovered ||
      isAutoAdvancePaused ||
      fullscreenIndex !== null ||
      isVisualEditing
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setAutoSpotlightIdx((prev) => (prev + 1) % items.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [items.length, isAlbumInView, isAlbumHovered, isAutoAdvancePaused, fullscreenIndex, isVisualEditing]);

  useEffect(() => {
    if (autoSpotlightIdx >= items.length && items.length > 0) {
      setAutoSpotlightIdx(0);
    }
  }, [autoSpotlightIdx, items.length]);

  const executeDirectPageBatchUpload = async (
    entriesToUpload: Array<{ file: File; focusX?: number; focusY?: number }>
  ) => {
    if (entriesToUpload.length === 0) return;

    setInlineUploadBusy(true);
    setInlineUploadError(null);
    setInlineUploadReauth(false);
    setInlineUploadPercent(3);
    setInlineUploadStatus(
      `Enviando 1 de ${entriesToUpload.length} ${
        entriesToUpload.length === 1 ? 'arquivo' : 'arquivos'
      } em fila para o GitHub...`
    );

    const existingList =
      dbAlbumItems && dbAlbumItems.length > 0 ? dbAlbumItems : DEFAULT_ALBUM_ITEMS;
    const existingUrls = new Set(existingList.map((item) => item.url));
    const maxOrder = existingList.reduce(
      (maxVal, item, idx) =>
        Math.max(
          maxVal,
          typeof item.order === 'number' && Number.isFinite(item.order)
            ? item.order
            : idx
        ),
      -1
    );

    const savedItems: AlbumItem[] = [];
    const failedNames: string[] = [];
    let reauthNeeded = false;
    let firstErrorMsg: string | null = null;
    let totalOrigBytes = 0;
    let totalOptBytes = 0;

    try {
      for (let index = 0; index < entriesToUpload.length; index++) {
        const { file, focusX, focusY } = entriesToUpload[index];
        const isVideo = isLikelyVideoFile(file);
        const now = Date.now();

        try {
          setInlineUploadStatus(
            `Enviando ${index + 1} de ${entriesToUpload.length}: ${file.name}...`
          );
          const asset = await uploadOptimizedMedia(file, {
            folder: 'album',
            preset: isVideo ? 'video' : 'photo',
            maxImageWidth: 1600,
            imageQuality: 0.85,
            onProgress: (pct, _loaded, _total, stage) => {
              const overallPct = Math.max(
                3,
                Math.min(
                  99,
                  Math.round(((index + pct / 100) / entriesToUpload.length) * 100)
                )
              );
              setInlineUploadPercent(overallPct);
              setInlineUploadStatus(
                `Enviando ${index + 1} de ${entriesToUpload.length}: ${file.name} (${formatFileSize(
                  file.size
                )})${stage ? ` · ${stage}` : ''} (${overallPct}%)`
              );
            },
          });

          if (
            !asset.url ||
            asset.url.startsWith('blob:') ||
            asset.url.startsWith('data:')
          ) {
            throw new Error(
              `URL inválida retornada para ${file.name}. O envio permanente falhou.`
            );
          }

          totalOrigBytes += asset.originalBytes || file.size;
          totalOptBytes += asset.optimizedBytes || file.size;

          if (!existingUrls.has(asset.url)) {
            const newItem: AlbumItem = {
              id: `album-${now}-${index}-${Math.random().toString(36).slice(2, 7)}`,
              url: asset.url,
              posterUrl: asset.posterUrl || undefined,
              mediaType: asset.mediaType === 'video' ? 'video' : 'image',
              caption: '',
              order: maxOrder + 1 + savedItems.length,
              createdAt: new Date(now + index).toISOString(),
              ...(typeof focusX === 'number' ? { focusX } : {}),
              ...(typeof focusY === 'number' ? { focusY } : {}),
            };
            await addOrUpdateAlbumItem(newItem);
            existingUrls.add(asset.url);
            savedItems.push(newItem);
          }

          setInlineUploadPercent(
            Math.max(5, Math.round(((index + 1) / entriesToUpload.length) * 100))
          );
        } catch (err: any) {
          failedNames.push(file.name);
          if (isUploadReauthError(err)) {
            reauthNeeded = true;
          }
          if (!firstErrorMsg) {
            const codePrefix = err?.code ? `[${err.code}] ` : '';
            firstErrorMsg = `${codePrefix}${err?.message || `Falha ao enviar ${file.name}.`}`;
          }
        }
      }

      if (savedItems.length === 0 && failedNames.length > 0) {
        setInlineUploadReauth(reauthNeeded);
        setInlineUploadError(
          firstErrorMsg ||
            'Nenhuma mídia pôde ser enviada. Tente novamente ou verifique sua sessão.'
        );
        setInlineUploadStatus(null);
        return;
      }

      setInlineUploadPercent(100);
      const batchSavings = formatByteSavings(totalOrigBytes, totalOptBytes);
      const savingsBadge = batchSavings ? ` (${batchSavings})` : '';

      if (failedNames.length > 0) {
        setInlineUploadReauth(reauthNeeded);
        setInlineUploadError(
          `${savedItems.length} item(ns) salvo(s)${savingsBadge}, mas ${failedNames.length} falhou(aram): ${failedNames.join(', ')}. ${firstErrorMsg || ''}`
        );
      } else if (savedItems.length > 0) {
        setLayoutToast(
          `${savedItems.length} ${
            savedItems.length === 1
              ? 'mídia otimizada e salva'
              : 'mídias otimizadas e salvas'
          } no Firebase${savingsBadge}!`
        );
        window.setTimeout(() => setLayoutToast(null), 4500);
      }
      setInlineUploadStatus(null);
    } catch (err: any) {
      setInlineUploadReauth(isUploadReauthError(err));
      const codePrefix = err?.code ? `[${err.code}] ` : '';
      setInlineUploadError(`${codePrefix}${err?.message || 'Erro ao salvar itens no Firebase.'}`);
      setInlineUploadStatus(null);
    } finally {
      setInlineUploadBusy(false);
    }
  };

  const handleDirectPageAlbumUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || inlineUploadBusy) return;
    const files: File[] = Array.from(fileList);
    e.target.value = '';

    setInlineUploadError(null);
    setInlineUploadReauth(false);

    const videoFiles = files.filter((f) => isLikelyVideoFile(f));
    const imageFiles = files.filter((f) => !isLikelyVideoFile(f));

    if (videoFiles.length > 0) {
      const oversizedWarning = videoFiles
        .map((vf) => isCompressedMp4OrValidVideo(vf).warningMessage)
        .find(Boolean);
      if (oversizedWarning) {
        setLayoutToast(oversizedWarning);
        window.setTimeout(() => setLayoutToast(null), 7000);
      }
    }

    if (imageFiles.length > 0) {
      setInlineUploadBusy(true);
      setInlineUploadPercent(5);
      setInlineUploadStatus(`Convertendo e otimizando 0 de ${imageFiles.length} foto(s)...`);
      const queue: CropQueueItem[] = [];
      const failedErrors: string[] = [];
      let reauthNeeded = false;
      const batchTs = Date.now();

      try {
        for (let i = 0; i < imageFiles.length; i += 2) {
          const chunk = imageFiles.slice(i, i + 2);
          const settled = await Promise.allSettled(
            chunk.map(async (file, offset) => {
              const prepared = await prepareImageFileForPreviewAndCrop(file);
              return {
                key: `inline-crop-${batchTs}-${i + offset}`,
                label: file.name,
                file: prepared.file,
                previewDataUrl: prepared.previewDataUrl,
                initialFocusX: 50,
                initialFocusY: 25,
              } as CropQueueItem;
            })
          );
          settled.forEach((res) => {
            if (res.status === 'fulfilled') {
              queue.push(res.value);
            } else {
              if (isUploadReauthError(res.reason)) reauthNeeded = true;
              const codePrefix =
                typeof res.reason?.code === 'string' ? `[${res.reason.code}] ` : '';
              failedErrors.push(
                `${codePrefix}${String(res.reason?.message || res.reason || 'Falha ao converter foto.')}`
              );
            }
          });
          const doneCount = Math.min(imageFiles.length, i + chunk.length);
          setInlineUploadPercent(Math.max(10, Math.round((doneCount / imageFiles.length) * 100)));
          setInlineUploadStatus(`Convertendo e otimizando ${doneCount} de ${imageFiles.length} foto(s)...`);
        }
      } finally {
        setInlineUploadBusy(false);
        setInlineUploadStatus(null);
      }

      if (failedErrors.length > 0) {
        setInlineUploadReauth(reauthNeeded);
        setInlineUploadError(
          queue.length > 0
            ? `${queue.length} foto(s) preparada(s), mas ${failedErrors.length} falhou(aram): ${failedErrors[0]}`
            : failedErrors[0]
        );
      }

      if (queue.length > 0) {
        setInlineCropSession({
          mode: 'upload',
          queue,
          passthroughVideos: videoFiles,
        });
        return;
      }

      if (videoFiles.length === 0) return;
    }

    if (videoFiles.length > 0) {
      await executeDirectPageBatchUpload(videoFiles.map((file) => ({ file })));
    }
  };

  const handleRequestInlineCropExisting = (targetItem: AlbumItem) => {
    if (!isAdminUser || !isVisualEditing || isItemVideo(targetItem)) return;
    const safeUrl = resolveSafeAlbumMediaUrl(targetItem.url, targetItem.id, 'image');
    setInlineCropSession({
      mode: 'existing',
      queue: [
        {
          key: targetItem.id,
          label: targetItem.caption || 'Foto do álbum',
          imageUrl: safeUrl,
          initialFocusX: targetItem.focusX ?? 50,
          initialFocusY: targetItem.focusY ?? 25,
        },
      ],
      passthroughVideos: [],
      targetItem,
    });
  };

  const handleInlineCropComplete = async (results: CropOutputResult[]) => {
    const session = inlineCropSession;
    setInlineCropSession(null);
    if (!session) return;

    results.forEach((res) => {
      if (res.previewUrl && res.previewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(res.previewUrl);
        } catch {
          // ignore
        }
      }
    });

    if (session.mode === 'upload') {
      const combinedEntries: Array<{ file: File; focusX?: number; focusY?: number }> = [
        ...results.map((r) => ({
          file: r.file,
          focusX: r.focusX,
          focusY: r.focusY,
        })),
        ...session.passthroughVideos.map((file) => ({ file })),
      ];
      await executeDirectPageBatchUpload(combinedEntries);
      return;
    }

    const res = results[0];
    const targetItem = session.targetItem;
    if (!res || !targetItem) return;

    if (!res.cropped) {
      try {
        await addOrUpdateAlbumItem({
          ...targetItem,
          focusX: res.focusX,
          focusY: res.focusY,
        });
        setLayoutToast('Enquadramento do rosto atualizado e salvo no Firebase!');
        window.setTimeout(() => setLayoutToast(null), 3500);
      } catch (err: any) {
        setInlineUploadError(err?.message || 'Erro ao atualizar foco da foto.');
      }
      return;
    }

    setInlineUploadBusy(true);
    setInlineUploadError(null);
    setInlineUploadPercent(10);
    setInlineUploadStatus('Otimizando e enviando recorte...');
    try {
      const asset = await uploadOptimizedMedia(res.file, {
        folder: 'album',
        preset: 'photo',
        onProgress: (pct, _l, _t, stage) => {
          setInlineUploadPercent(Math.max(10, pct));
          if (stage) setInlineUploadStatus(stage);
        },
      });
      await addOrUpdateAlbumItem({
        ...targetItem,
        url: asset.url,
        focusX: res.focusX,
        focusY: res.focusY,
      });
      const savingsBadge = asset.savingsText ? ` (${asset.savingsText})` : '';
      setLayoutToast(`Foto recortada e salva no Firebase${savingsBadge}!`);
      window.setTimeout(() => setLayoutToast(null), 4000);
    } catch (err: any) {
      setInlineUploadReauth(isUploadReauthError(err));
      setInlineUploadError(err?.message || 'Erro ao salvar foto recortada.');
    } finally {
      setInlineUploadBusy(false);
      setInlineUploadStatus(null);
    }
  };

  const sectionRef = useRef<HTMLElement | null>(null);
  const lightboxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsAlbumInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsAlbumInView(Boolean(entry && entry.isIntersecting));
      },
      { rootMargin: '140px 0px', threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keyboard navigation in Fullscreen Lightbox
  useEffect(() => {
    if (fullscreenIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreenIndex(null);
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        setFullscreenIndex((prev) => (prev === null ? 0 : (prev + 1) % items.length));
      } else if (e.key === 'ArrowLeft' && items.length > 1) {
        setFullscreenIndex((prev) =>
          prev === null ? 0 : (prev - 1 + items.length) % items.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenIndex, items.length]);

  useEffect(() => {
    return () => {
      if (ratioFlushRafRef.current !== null) {
        window.cancelAnimationFrame(ratioFlushRafRef.current);
      }
    };
  }, []);

  const recordRatio = (id: string, ratio: number) => {
    if (!Number.isFinite(ratio) || ratio <= 0) return;
    const rounded = Math.round(ratio * 1000) / 1000;
    if (aspectRatios[id] === rounded) return;
    pendingRatiosRef.current[id] = rounded;
    if (ratioFlushRafRef.current !== null) return;
    ratioFlushRafRef.current = window.requestAnimationFrame(() => {
      ratioFlushRafRef.current = null;
      const queued = pendingRatiosRef.current;
      pendingRatiosRef.current = {};
      if (Object.keys(queued).length === 0) return;
      setAspectRatios((prev) => {
        const next = { ...prev, ...queued };
        try {
          localStorage.setItem(ALBUM_RATIOS_CACHE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
        return next;
      });
    });
  };

  const allEntries = useMemo<AlbumEntry[]>(
    () => items.map((item, originalIndex) => ({ item, originalIndex })),
    [items]
  );

  // Featured entry for spotlight presets + smooth auto-advance cycling
  const globalFeaturedEntry = useMemo<AlbumEntry | null>(() => {
    if (allEntries.length === 0) return null;
    if (allEntries.length > 1) {
      return allEntries[autoSpotlightIdx % allEntries.length];
    }
    if (activeLayout === 'cinema-horizontal') {
      const horizontalVideo = allEntries.find(
        (e) =>
          isItemVideo(e.item) &&
          (aspectRatios[e.item.id] === undefined || aspectRatios[e.item.id] >= 1)
      );
      return (
        horizontalVideo ||
        allEntries.find((e) => isItemVideo(e.item)) ||
        allEntries[0]
      );
    }
    return allEntries.find((e) => isItemVideo(e.item)) || allEntries[0];
  }, [allEntries, activeLayout, aspectRatios, autoSpotlightIdx]);

  // Render ALL added photos in every chosen layout without truncation or pagination hiding
  const visibleEntries = allEntries;

  const featuredEntry = useMemo<AlbumEntry | null>(() => {
    if (visibleEntries.length === 0) return null;
    if (globalFeaturedEntry && visibleEntries.some((e) => e.originalIndex === globalFeaturedEntry.originalIndex)) {
      return globalFeaturedEntry;
    }
    return visibleEntries.find((e) => isItemVideo(e.item)) || visibleEntries[0];
  }, [visibleEntries, globalFeaturedEntry]);

  const nonFeaturedEntries = useMemo<AlbumEntry[]>(() => {
    if (!featuredEntry) return visibleEntries;
    return visibleEntries.filter((e) => e.originalIndex !== featuredEntry.originalIndex);
  }, [visibleEntries, featuredEntry]);

  const verticalSpotlightCompanions = useMemo<AlbumEntry[]>(() => {
    if (activeLayout !== 'video-vertical' || !effectiveDesktop || !featuredEntry) return [];
    return nonFeaturedEntries.slice(0, 6);
  }, [activeLayout, effectiveDesktop, featuredEntry, nonFeaturedEntries]);

  const cinemaSpotlightCompanions = useMemo<AlbumEntry[]>(() => {
    if (activeLayout !== 'cinema-horizontal' || !effectiveDesktop || !featuredEntry) return [];
    return nonFeaturedEntries.slice(0, 2);
  }, [activeLayout, effectiveDesktop, featuredEntry, nonFeaturedEntries]);

  const videoHorizontalTopCompanions = useMemo<AlbumEntry[]>(() => {
    if (activeLayout !== 'video-horizontal' || !effectiveDesktop || !featuredEntry) return [];
    return nonFeaturedEntries.slice(0, 2);
  }, [activeLayout, effectiveDesktop, featuredEntry, nonFeaturedEntries]);

  const masonryEntries = useMemo<AlbumEntry[]>(() => {
    if (activeLayout === 'editorial-mosaic') {
      return visibleEntries;
    }
    if (effectiveDesktop) {
      if (!featuredEntry) return visibleEntries;
      if (activeLayout === 'video-horizontal') {
        return nonFeaturedEntries.slice(videoHorizontalTopCompanions.length);
      }
      if (activeLayout === 'cinema-horizontal') {
        return nonFeaturedEntries.slice(cinemaSpotlightCompanions.length);
      }
      if (activeLayout === 'video-vertical') {
        return nonFeaturedEntries.slice(verticalSpotlightCompanions.length);
      }
      return [];
    }
    if (activeLayout === 'video-horizontal' || activeLayout === 'cinema-horizontal' || activeLayout === 'video-vertical') {
      return nonFeaturedEntries;
    }
    return [];
  }, [
    activeLayout,
    visibleEntries,
    nonFeaturedEntries,
    effectiveDesktop,
    featuredEntry,
    videoHorizontalTopCompanions.length,
    cinemaSpotlightCompanions.length,
    verticalSpotlightCompanions.length,
  ]);

  const effectiveMasonryCols = useMemo(() => {
    if (!effectiveDesktop) return 2;
    const count = masonryEntries.length;
    if (count <= 1) return 1;
    if (count === 2) return 2;
    if (count >= 3 && count <= 5) return 3;
    if (count >= 6 && count <= 8) return 4;
    if (count >= 9 && (isWideDesktopViewport || visualPreviewViewport === 'desktop')) {
      return Math.max(4, masonryColumnCount);
    }
    return masonryColumnCount;
  }, [effectiveDesktop, masonryEntries.length, masonryColumnCount, isWideDesktopViewport, visualPreviewViewport]);

  const masonryDistribution = useMemo(
    () =>
      distributeToMasonryColumns(
        masonryEntries,
        effectiveMasonryCols,
        aspectRatios,
        effectiveDesktop
      ),
    [masonryEntries, effectiveMasonryCols, aspectRatios, effectiveDesktop]
  );

  const verticalRightDistribution = useMemo(
    () =>
      distributeToMasonryColumns(
        verticalSpotlightCompanions,
        verticalSpotlightCompanions.length <= 2
          ? Math.max(1, verticalSpotlightCompanions.length)
          : verticalSpotlightCompanions.length <= 4
          ? 2
          : 3,
        aspectRatios,
        true
      ),
    [verticalSpotlightCompanions, aspectRatios]
  );

  const featuredSpotlightRatio = useMemo(() => {
    if (!featuredEntry) return activeLayout === 'video-vertical' ? 9 / 16 : 16 / 9;
    const detected = aspectRatios[featuredEntry.item.id];
    if (detected && detected > 0) {
      return Math.min(2.2, Math.max(0.45, detected));
    }
    return activeLayout === 'video-vertical' ? 9 / 16 : 16 / 9;
  }, [featuredEntry, aspectRatios, activeLayout]);

  const fullscreenItem =
    fullscreenIndex !== null ? items[Math.min(fullscreenIndex, items.length - 1)] : null;
  const isFullscreenVideo = fullscreenItem ? isItemVideo(fullscreenItem) : false;

  const isSimulatedMobileFrame =
    visualPreviewViewport === 'mobile' && isMdViewport;

  return (
    <section
      ref={sectionRef}
      id="album"
      className="relative w-full bg-[#fdfaf6] py-12 md:pt-24 md:pb-12 px-4 sm:px-8 lg:px-12 scroll-mt-20 overflow-hidden flex flex-col items-center"
    >
      {/* Header */}
      <div className="w-full max-w-4xl text-center space-y-1 mx-auto px-2 mb-6 md:mb-5 z-10">
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <EditableElement
            id="album_title"
            field="albumTitle"
            defaultContent="Álbum do Casal"
            className="font-display text-4xl sm:text-5xl text-[#1b3022] tracking-wider text-center"
          />
        </div>
        <div className="w-12 h-[1px] bg-gold-soft mx-auto my-1" />
        <EditableElement
          id="album_subtitle"
          field="albumSubtitle"
          type="textarea"
          defaultContent="Nossos momentos favoritos em fotos e vídeos."
          className="font-serif text-sm italic text-[#1b3022]/70 leading-relaxed text-center"
        />

        {/* Admin Bar shown strictly during "Editar Direto na Página" mode */}
        {isAdminUser && isVisualEditing && (
          <div className="pt-3 flex flex-col items-center gap-2.5">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowInlineLayoutPanel((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-serif font-bold uppercase tracking-wider border transition-all cursor-pointer shadow-sm ${
                  showInlineLayoutPanel
                    ? 'bg-[#1b3022] text-white border-[#1b3022]'
                    : 'bg-white text-[#1b3022] border-[#1b3022]/20 hover:border-[#1b3022]/50'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-gold-soft" />
                <span>Layouts do Álbum (Desktop &amp; Celular)</span>
                {showInlineLayoutPanel ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              <label
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-serif font-bold uppercase tracking-wider border transition-colors shadow-sm ${
                  inlineUploadBusy
                    ? 'bg-[#1b3022]/85 text-white border-[#1b3022] cursor-wait'
                    : 'bg-[#1b3022] hover:bg-[#2a4a34] text-white border-[#1b3022] cursor-pointer'
                }`}
              >
                {inlineUploadBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-soft" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-gold-soft" />
                )}
                <span>
                  {inlineUploadBusy ? 'Enviando...' : 'Enviar Fotos / Vídeos Aqui'}
                </span>
                <input
                  type="file"
                  multiple
                  accept={ALL_MEDIA_ACCEPT}
                  disabled={inlineUploadBusy}
                  onChange={handleDirectPageAlbumUpload}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setActiveAdminTab('album');
                  setIsAdminPanelOpen(true);
                }}
                className="inline-flex items-center gap-1.5 bg-white hover:bg-[#1b3022] text-[#1b3022] hover:text-white border border-[#1b3022]/20 px-3.5 py-2 rounded-xl text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors shadow-sm"
              >
                <span>Organizar no ADM</span>
              </button>
            </div>

            {inlineUploadBusy && inlineUploadStatus && (
              <div className="w-full max-w-md bg-white border border-[#1b3022]/20 rounded-xl px-3.5 py-2 shadow-sm">
                <div className="flex items-center justify-between gap-2 text-[11px] font-serif text-[#1b3022] mb-1">
                  <span className="truncate">{inlineUploadStatus}</span>
                  <span className="font-bold tabular-nums shrink-0">
                    {inlineUploadPercent}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#1b3022]/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1b3022] transition-all duration-300"
                    style={{ width: `${inlineUploadPercent}%` }}
                  />
                </div>
              </div>
            )}

            {inlineUploadError && (
              <div className="w-full max-w-lg bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-left text-xs font-serif text-red-800 shadow-sm flex flex-col gap-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{inlineUploadError}</span>
                </div>
                {inlineUploadReauth && (
                  <button
                    type="button"
                    onClick={() => reauthenticateAdmin()}
                    className="self-start px-3 py-1 rounded-lg bg-[#1b3022] text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    Entrar novamente para renovar sessão
                  </button>
                )}
              </div>
            )}

            {layoutToast && !showInlineLayoutPanel && (
              <div className="bg-[#1b3022] text-white text-xs font-serif px-4 py-2 rounded-xl text-center shadow-md">
                {layoutToast}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Expandable On-Page Visual Layout Picker shown strictly during "Editar Direto na Página" */}
      {isAdminUser && isVisualEditing && showInlineLayoutPanel && (
        <div className="w-full max-w-6xl mx-auto mb-6 z-20 space-y-2 px-1.5 sm:px-0">
          {layoutToast && (
            <div className="bg-[#1b3022] text-white text-xs font-serif px-4 py-2 rounded-xl text-center shadow-md">
              {layoutToast}
            </div>
          )}
          <AlbumLayoutSelector
            showViewportPreviewControls
            onLayoutChanged={(target) => {
              setLayoutToast(
                target === 'mobile'
                  ? 'Layout do Celular aplicado e salvo no Firebase.'
                  : 'Layout do Computador aplicado e salvo no Firebase.'
              );
              window.setTimeout(() => setLayoutToast(null), 3500);
            }}
            onError={(msg) => setLayoutToast(msg)}
          />
        </div>
      )}

      {albumError && (
        <div className="w-full max-w-4xl mx-auto mb-4 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-rose-800 text-xs z-20">
          <span>{albumError}</span>
          <button
            type="button"
            onClick={() => void reloadAlbum()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer shrink-0"
          >
            <span>Tentar novamente</span>
          </button>
        </div>
      )}

      {albumLoading && (!dbAlbumItems || dbAlbumItems.length === 0) && (
        <div className="w-full max-w-4xl mx-auto mb-4 flex items-center justify-center gap-2 py-2 text-xs font-serif text-[#1b3022]/75 z-20">
          <Loader2 className="w-4 h-4 animate-spin text-[#1b3022]" />
          <span>Sincronizando fotos e vídeos do álbum...</span>
        </div>
      )}

      {/* Barra discreta de passagem automática e navegação do Álbum */}
      {items.length > 1 && (
        <div className="w-full max-w-[1140px] mx-auto mb-3 flex items-center justify-between gap-3 px-1 z-10 text-[11px] font-serif text-[#1b3022]/75">
          <div className="flex items-center gap-2 min-w-0">
            <span className="uppercase tracking-[0.18em] text-[#9b7a3c] font-semibold">
              Destaque
            </span>
            <span className="tabular-nums font-medium">
              {String((autoSpotlightIdx % items.length) + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
            </span>
            {items[autoSpotlightIdx % items.length]?.caption && (
              <span className="hidden sm:inline italic truncate max-w-md text-[#1b3022]/65">
                — {items[autoSpotlightIdx % items.length].caption}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setAutoSpotlightIdx((prev) => (prev - 1 + items.length) % items.length)}
              aria-label="Foto anterior"
              className="w-7 h-7 rounded-lg bg-white border border-[#1b3022]/15 hover:border-[#1b3022]/40 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsAutoAdvancePaused((p) => !p)}
              aria-label={isAutoAdvancePaused ? 'Retomar passagem automática' : 'Pausar passagem automática'}
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg bg-white border border-[#1b3022]/15 hover:border-[#1b3022]/40 text-[10px] uppercase tracking-wider font-semibold cursor-pointer transition-colors"
            >
              {isAutoAdvancePaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{isAutoAdvancePaused ? 'Retomar' : 'Pausar'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoSpotlightIdx((prev) => (prev + 1) % items.length)}
              aria-label="Próxima foto"
              className="w-7 h-7 rounded-lg bg-white border border-[#1b3022]/15 hover:border-[#1b3022]/40 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Gallery Canvas — on desktop spans wide horizontally and fits within one single viewport screen */}
      <div
        onMouseEnter={() => setIsAlbumHovered(true)}
        onMouseLeave={() => setIsAlbumHovered(false)}
        onTouchStart={() => setIsAlbumHovered(true)}
        onTouchEnd={() => setIsAlbumHovered(false)}
        className={
          isSimulatedMobileFrame
            ? 'w-full max-w-[395px] mx-auto bg-white rounded-[26px] border-[3px] border-[#1b3022]/20 p-2 shadow-[0_20px_50px_rgba(27,48,34,0.18)] z-10'
            : effectiveDesktop
            ? 'relative w-full max-w-[1140px] xl:max-w-[1200px] mx-auto z-10'
            : 'relative w-full z-10'
        }
      >
        {isSimulatedMobileFrame && (
          <div className="text-center pb-2 mb-2 border-b border-[#1b3022]/10">
            <span className="text-[10px] font-serif font-bold uppercase tracking-[0.18em] text-[#1b3022]/65">
              Prévia Celular · 2 Colunas Progressivas
            </span>
          </div>
        )}

        {/* A. DESKTOP FULL-COLLECTION LAYOUT RENDERER (Shows ALL added photos formatted in chosen preset) */}
        {effectiveDesktop && activeLayout !== 'classic-grid' ? (
          <div className="w-full flex flex-col gap-2.5">
            {/* Desktop Video-Horizontal & Cinema-Horizontal */}
            {(activeLayout === 'video-horizontal' || activeLayout === 'cinema-horizontal') && featuredEntry ? (
              visibleEntries.length === 1 ? (
                <div className="w-full max-w-3xl mx-auto h-[clamp(380px,56vh,540px)] min-h-0">
                  <AlbumMediaTile
                    item={featuredEntry.item}
                    index={featuredEntry.originalIndex}
                    isAlbumInView={isAlbumInView}
                    isLightboxOpen={fullscreenIndex !== null}
                    mode="flush-fill"
                    detectedRatio={aspectRatios[featuredEntry.item.id]}
                    canCropInline={Boolean(isAdminUser && isVisualEditing)}
                    onCropItem={handleRequestInlineCropExisting}
                    onOpenFullscreen={setFullscreenIndex}
                    onRatioDetected={recordRatio}
                  />
                </div>
              ) : visibleEntries.length <= 3 ? (
                <div className="w-full h-[clamp(420px,60vh,560px)] grid grid-cols-12 gap-2.5 min-h-0">
                  <div className="col-span-7 h-full min-h-0">
                    <AlbumMediaTile
                      item={featuredEntry.item}
                      index={featuredEntry.originalIndex}
                      isAlbumInView={isAlbumInView}
                      isLightboxOpen={fullscreenIndex !== null}
                      mode="flush-fill"
                      detectedRatio={aspectRatios[featuredEntry.item.id]}
                      canCropInline={Boolean(isAdminUser && isVisualEditing)}
                      onCropItem={handleRequestInlineCropExisting}
                      onOpenFullscreen={setFullscreenIndex}
                      onRatioDetected={recordRatio}
                    />
                  </div>
                  <div
                    className={`col-span-5 h-full min-h-0 grid gap-2.5 ${
                      nonFeaturedEntries.length === 1
                        ? 'grid-cols-1'
                        : nonFeaturedEntries.every((e) => (aspectRatios[e.item.id] ?? 0.85) < 1.05)
                        ? 'grid-cols-2'
                        : 'grid-rows-2'
                    }`}
                  >
                    {nonFeaturedEntries.map((entry) => (
                      <div key={entry.item.id} className="h-full min-h-0">
                        <AlbumMediaTile
                          item={entry.item}
                          index={entry.originalIndex}
                          isAlbumInView={isAlbumInView}
                          isLightboxOpen={fullscreenIndex !== null}
                          mode="flush-fill"
                          detectedRatio={aspectRatios[entry.item.id]}
                          canCropInline={Boolean(isAdminUser && isVisualEditing)}
                          onCropItem={handleRequestInlineCropExisting}
                          onOpenFullscreen={setFullscreenIndex}
                          onRatioDetected={recordRatio}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : visibleEntries.length <= 6 ? (() => {
                // Compact 4..6-item bento: avoids ultra-wide 3:1 bottom strips that slice faces/heads
                if (nonFeaturedEntries.length === 3) {
                  return (
                    <div className="w-full h-[clamp(440px,62vh,580px)] grid grid-cols-12 gap-2.5 min-h-0">
                      <div className="col-span-7 flex flex-col gap-2.5 h-full min-h-0">
                        <div className="w-full h-[57%] min-h-0">
                          <AlbumMediaTile
                            item={featuredEntry.item}
                            index={featuredEntry.originalIndex}
                            isAlbumInView={isAlbumInView}
                            isLightboxOpen={fullscreenIndex !== null}
                            mode="flush-fill"
                            detectedRatio={aspectRatios[featuredEntry.item.id]}
                            canCropInline={Boolean(isAdminUser && isVisualEditing)}
                            onCropItem={handleRequestInlineCropExisting}
                            onOpenFullscreen={setFullscreenIndex}
                            onRatioDetected={recordRatio}
                          />
                        </div>
                        <div className="w-full flex-1 min-h-0 grid grid-cols-2 gap-2.5">
                          {nonFeaturedEntries.slice(0, 2).map((entry) => (
                            <div key={entry.item.id} className="h-full min-h-0">
                              <AlbumMediaTile
                                item={entry.item}
                                index={entry.originalIndex}
                                isAlbumInView={isAlbumInView}
                                isLightboxOpen={fullscreenIndex !== null}
                                mode="flush-fill"
                                detectedRatio={aspectRatios[entry.item.id]}
                                canCropInline={Boolean(isAdminUser && isVisualEditing)}
                                onCropItem={handleRequestInlineCropExisting}
                                onOpenFullscreen={setFullscreenIndex}
                                onRatioDetected={recordRatio}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="col-span-5 h-full min-h-0">
                        <AlbumMediaTile
                          item={nonFeaturedEntries[2].item}
                          index={nonFeaturedEntries[2].originalIndex}
                          isAlbumInView={isAlbumInView}
                          isLightboxOpen={fullscreenIndex !== null}
                          mode="flush-fill"
                          detectedRatio={aspectRatios[nonFeaturedEntries[2].item.id]}
                          canCropInline={Boolean(isAdminUser && isVisualEditing)}
                          onCropItem={handleRequestInlineCropExisting}
                          onOpenFullscreen={setFullscreenIndex}
                          onRatioDetected={recordRatio}
                        />
                      </div>
                    </div>
                  );
                }

                // 5 or 6 items (4 or 5 companion photos):
                let rightIdx = nonFeaturedEntries.length - 1;
                let smallestRatio = aspectRatios[nonFeaturedEntries[rightIdx].item.id] ?? 0.85;
                nonFeaturedEntries.forEach((entry, idx) => {
                  const r = aspectRatios[entry.item.id] ?? 0.85;
                  if (r < smallestRatio) {
                    smallestRatio = r;
                    rightIdx = idx;
                  }
                });
                const rightEntry = nonFeaturedEntries[rightIdx];
                const leftPool = nonFeaturedEntries.filter((_, idx) => idx !== rightIdx);
                const topMidEntry = leftPool[0];
                const bottomLeftEntries = leftPool.slice(1);

                return (
                  <div className="w-full h-[clamp(440px,62vh,580px)] grid grid-cols-12 gap-2.5 min-h-0">
                    <div className="col-span-8 flex flex-col gap-2.5 h-full min-h-0">
                      <div className="w-full h-[56%] min-h-0 grid grid-cols-12 gap-2.5">
                        <div className="col-span-8 h-full min-h-0">
                          <AlbumMediaTile
                            item={featuredEntry.item}
                            index={featuredEntry.originalIndex}
                            isAlbumInView={isAlbumInView}
                            isLightboxOpen={fullscreenIndex !== null}
                            mode="flush-fill"
                            detectedRatio={aspectRatios[featuredEntry.item.id]}
                            canCropInline={Boolean(isAdminUser && isVisualEditing)}
                            onCropItem={handleRequestInlineCropExisting}
                            onOpenFullscreen={setFullscreenIndex}
                            onRatioDetected={recordRatio}
                          />
                        </div>
                        {topMidEntry && (
                          <div className="col-span-4 h-full min-h-0">
                            <AlbumMediaTile
                              item={topMidEntry.item}
                              index={topMidEntry.originalIndex}
                              isAlbumInView={isAlbumInView}
                              isLightboxOpen={fullscreenIndex !== null}
                              mode="flush-fill"
                              detectedRatio={aspectRatios[topMidEntry.item.id]}
                              canCropInline={Boolean(isAdminUser && isVisualEditing)}
                              onCropItem={handleRequestInlineCropExisting}
                              onOpenFullscreen={setFullscreenIndex}
                              onRatioDetected={recordRatio}
                            />
                          </div>
                        )}
                      </div>

                      {bottomLeftEntries.length > 0 && (
                        <div
                          className="w-full flex-1 min-h-0 grid gap-2.5"
                          style={{
                            gridTemplateColumns: `repeat(${bottomLeftEntries.length}, minmax(0, 1fr))`,
                          }}
                        >
                          {bottomLeftEntries.map((entry) => (
                            <div key={entry.item.id} className="h-full min-h-0">
                              <AlbumMediaTile
                                item={entry.item}
                                index={entry.originalIndex}
                                isAlbumInView={isAlbumInView}
                                isLightboxOpen={fullscreenIndex !== null}
                                mode="flush-fill"
                                detectedRatio={aspectRatios[entry.item.id]}
                                canCropInline={Boolean(isAdminUser && isVisualEditing)}
                                onCropItem={handleRequestInlineCropExisting}
                                onOpenFullscreen={setFullscreenIndex}
                                onRatioDetected={recordRatio}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="col-span-4 h-full min-h-0">
                      <AlbumMediaTile
                        item={rightEntry.item}
                        index={rightEntry.originalIndex}
                        isAlbumInView={isAlbumInView}
                        isLightboxOpen={fullscreenIndex !== null}
                        mode="flush-fill"
                        detectedRatio={aspectRatios[rightEntry.item.id]}
                        canCropInline={Boolean(isAdminUser && isVisualEditing)}
                        onCropItem={handleRequestInlineCropExisting}
                        onOpenFullscreen={setFullscreenIndex}
                        onRatioDetected={recordRatio}
                      />
                    </div>
                  </div>
                );
              })() : (
                /* 7+ items: top showcase row + FULL balanced masonry gallery below showing EVERY photo */
                <div className="w-full flex flex-col gap-2.5">
                  <div
                    className={`w-full ${
                      activeLayout === 'cinema-horizontal'
                        ? 'h-[clamp(290px,42vh,430px)]'
                        : 'h-[clamp(270px,38vh,390px)]'
                    } min-h-0 grid grid-cols-12 gap-2.5`}
                  >
                    <div
                      className={`${
                        (activeLayout === 'video-horizontal'
                          ? videoHorizontalTopCompanions
                          : cinemaSpotlightCompanions
                        ).length > 0
                          ? activeLayout === 'cinema-horizontal'
                            ? featuredSpotlightRatio < 0.9
                              ? 'col-span-4'
                              : 'col-span-6 lg:col-span-7'
                            : (activeLayout === 'video-horizontal' ? videoHorizontalTopCompanions : cinemaSpotlightCompanions).length === 1
                            ? 'col-span-7'
                            : 'col-span-6'
                          : 'col-span-8 col-start-3'
                      } h-full min-h-0`}
                    >
                      <AlbumMediaTile
                        item={featuredEntry.item}
                        index={featuredEntry.originalIndex}
                        isAlbumInView={isAlbumInView}
                        isLightboxOpen={fullscreenIndex !== null}
                        mode="flush-fill"
                        detectedRatio={aspectRatios[featuredEntry.item.id]}
                        canCropInline={Boolean(isAdminUser && isVisualEditing)}
                        onCropItem={handleRequestInlineCropExisting}
                        onOpenFullscreen={setFullscreenIndex}
                        onRatioDetected={recordRatio}
                      />
                    </div>
                    {(activeLayout === 'video-horizontal'
                      ? videoHorizontalTopCompanions
                      : cinemaSpotlightCompanions
                    ).length > 0 && (
                      <div
                        className={`${
                          activeLayout === 'cinema-horizontal'
                            ? featuredSpotlightRatio < 0.9
                              ? 'col-span-8 grid-cols-2'
                              : 'col-span-6 lg:col-span-5 grid-cols-2'
                            : videoHorizontalTopCompanions.length === 1
                            ? 'col-span-5 grid-cols-1'
                            : 'col-span-6 grid-cols-2'
                        } grid gap-2.5 h-full min-h-0`}
                      >
                        {(activeLayout === 'video-horizontal'
                          ? videoHorizontalTopCompanions
                          : cinemaSpotlightCompanions
                        ).map((entry) => (
                          <div key={entry.item.id} className="h-full min-h-0">
                            <AlbumMediaTile
                              item={entry.item}
                              index={entry.originalIndex}
                              isAlbumInView={isAlbumInView}
                              isLightboxOpen={fullscreenIndex !== null}
                              mode="flush-fill"
                              detectedRatio={aspectRatios[entry.item.id]}
                              canCropInline={Boolean(isAdminUser && isVisualEditing)}
                              onCropItem={handleRequestInlineCropExisting}
                              onOpenFullscreen={setFullscreenIndex}
                              onRatioDetected={recordRatio}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {masonryEntries.length > 0 && (
                    <div
                      className="w-full grid gap-2.5 items-start"
                      style={{
                        gridTemplateColumns: `repeat(${effectiveMasonryCols}, minmax(0, 1fr))`,
                      }}
                    >
                      {masonryDistribution.columns.map((columnEntries, colIdx) => (
                        <div
                          key={`desktop-horiz-masonry-col-${effectiveMasonryCols}-${colIdx}`}
                          className="flex flex-col gap-2.5 min-w-0"
                        >
                          {columnEntries.map((entry) => (
                            <div
                              key={entry.item.id}
                              className="w-full"
                              style={{
                                aspectRatio: String(getSafeEntryRatio(entry, aspectRatios)),
                              }}
                            >
                              <AlbumMediaTile
                                item={entry.item}
                                index={entry.originalIndex}
                                isAlbumInView={isAlbumInView}
                                isLightboxOpen={fullscreenIndex !== null}
                                mode="flush-fill"
                                detectedRatio={aspectRatios[entry.item.id]}
                                canCropInline={Boolean(isAdminUser && isVisualEditing)}
                                onCropItem={handleRequestInlineCropExisting}
                                onOpenFullscreen={setFullscreenIndex}
                                onRatioDetected={recordRatio}
                              />
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            ) : activeLayout === 'video-vertical' && featuredEntry ? (
              /* Desktop Vertical Spotlight + Multi-Column Companions + Full Overflow Mosaic */
              <div className="w-full flex flex-col gap-2.5">
                <div className="w-full h-[clamp(420px,60vh,560px)] grid grid-cols-12 gap-2.5 min-h-0">
                  <div
                    className={`${
                      verticalSpotlightCompanions.length > 0
                        ? 'col-span-3'
                        : 'col-span-4 col-start-5'
                    } h-full min-h-0`}
                  >
                    <AlbumMediaTile
                      item={featuredEntry.item}
                      index={featuredEntry.originalIndex}
                      isAlbumInView={isAlbumInView}
                      isLightboxOpen={fullscreenIndex !== null}
                      mode="flush-fill"
                      detectedRatio={aspectRatios[featuredEntry.item.id]}
                      canCropInline={Boolean(isAdminUser && isVisualEditing)}
                      onCropItem={handleRequestInlineCropExisting}
                      onOpenFullscreen={setFullscreenIndex}
                      onRatioDetected={recordRatio}
                    />
                  </div>

                  {verticalSpotlightCompanions.length > 0 && (
                    <div
                      className="col-span-9 h-full min-h-0 grid gap-2.5"
                      style={{
                        gridTemplateColumns: `repeat(${verticalRightDistribution.columns.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {verticalRightDistribution.columns.map((colEntries, cIdx) => (
                        <div
                          key={`vert-right-col-${cIdx}`}
                          className="flex flex-col gap-2.5 h-full min-h-0 min-w-0"
                        >
                          {colEntries.map((entry) => {
                            const ratio = getSafeEntryRatio(entry, aspectRatios);
                            const weight = Math.min(1.42, Math.max(0.68, 1 / ratio));
                            return (
                              <div
                                key={entry.item.id}
                                className="w-full min-h-0"
                                style={{ flex: `${weight} 1 0%` }}
                              >
                                <AlbumMediaTile
                                  item={entry.item}
                                  index={entry.originalIndex}
                                  isAlbumInView={isAlbumInView}
                                  isLightboxOpen={fullscreenIndex !== null}
                                  mode="flush-fill"
                                  detectedRatio={aspectRatios[entry.item.id]}
                                  canCropInline={Boolean(isAdminUser && isVisualEditing)}
                                  onCropItem={handleRequestInlineCropExisting}
                                  onOpenFullscreen={setFullscreenIndex}
                                  onRatioDetected={recordRatio}
                                />
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {masonryEntries.length > 0 && (
                  <div
                    className="w-full grid gap-2.5 items-start"
                    style={{
                      gridTemplateColumns: `repeat(${effectiveMasonryCols}, minmax(0, 1fr))`,
                    }}
                  >
                    {masonryDistribution.columns.map((columnEntries, colIdx) => (
                      <div
                        key={`desktop-vert-overflow-col-${effectiveMasonryCols}-${colIdx}`}
                        className="flex flex-col gap-2.5 min-w-0"
                      >
                        {columnEntries.map((entry) => (
                          <div
                            key={entry.item.id}
                            className="w-full"
                            style={{
                              aspectRatio: String(getSafeEntryRatio(entry, aspectRatios)),
                            }}
                          >
                            <AlbumMediaTile
                              item={entry.item}
                              index={entry.originalIndex}
                              isAlbumInView={isAlbumInView}
                              isLightboxOpen={fullscreenIndex !== null}
                              mode="flush-fill"
                              detectedRatio={aspectRatios[entry.item.id]}
                              canCropInline={Boolean(isAdminUser && isVisualEditing)}
                              onCropItem={handleRequestInlineCropExisting}
                              onOpenFullscreen={setFullscreenIndex}
                              onRatioDetected={recordRatio}
                            />
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Desktop Editorial Mosaic (shows ALL photos in balanced natural-aspect columns) */
              <div
                className={`w-full grid gap-2.5 mx-auto items-start ${
                  masonryEntries.length === 1
                    ? 'max-w-xl'
                    : masonryEntries.length === 2
                    ? 'max-w-3xl'
                    : ''
                }`}
                style={{
                  gridTemplateColumns: `repeat(${effectiveMasonryCols}, minmax(0, 1fr))`,
                }}
              >
                {masonryDistribution.columns.map((columnEntries, colIdx) => (
                  <div
                    key={`desktop-mosaic-col-${effectiveMasonryCols}-${colIdx}`}
                    className="flex flex-col gap-2.5 min-w-0"
                  >
                    {columnEntries.map((entry) => (
                      <div
                        key={entry.item.id}
                        className="w-full"
                        style={{
                          aspectRatio: String(getSafeEntryRatio(entry, aspectRatios)),
                        }}
                      >
                        <AlbumMediaTile
                          item={entry.item}
                          index={entry.originalIndex}
                          isAlbumInView={isAlbumInView}
                          isLightboxOpen={fullscreenIndex !== null}
                          mode="flush-fill"
                          detectedRatio={aspectRatios[entry.item.id]}
                          canCropInline={Boolean(isAdminUser && isVisualEditing)}
                          onCropItem={handleRequestInlineCropExisting}
                          onOpenFullscreen={setFullscreenIndex}
                          onRatioDetected={recordRatio}
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* B. MOBILE & SIMULATED MOBILE RENDERERS (Smooth 2-col progressive layout) */
          <>
            {activeLayout === 'video-horizontal' && featuredEntry && (
              <div className="w-full mb-2 flex justify-center">
                <div
                  style={{
                    aspectRatio: String(featuredSpotlightRatio),
                    maxWidth: `min(100%, calc(72vh * ${featuredSpotlightRatio}))`,
                  }}
                  className="w-full mx-auto overflow-hidden rounded-none"
                >
                  <AlbumMediaTile
                    item={featuredEntry.item}
                    index={featuredEntry.originalIndex}
                    isAlbumInView={isAlbumInView}
                    isLightboxOpen={fullscreenIndex !== null}
                    mode="hero-wide"
                    detectedRatio={aspectRatios[featuredEntry.item.id]}
                    canCropInline={Boolean(isAdminUser && isVisualEditing)}
                    onCropItem={handleRequestInlineCropExisting}
                    onOpenFullscreen={setFullscreenIndex}
                    onRatioDetected={recordRatio}
                  />
                </div>
              </div>
            )}

            {activeLayout === 'cinema-horizontal' && featuredEntry && (
              <div className="w-full mb-2">
                <div
                  style={{
                    aspectRatio: String(featuredSpotlightRatio),
                    maxWidth: `min(100%, calc(72vh * ${featuredSpotlightRatio}))`,
                  }}
                  className="w-full mx-auto overflow-hidden rounded-none"
                >
                  <AlbumMediaTile
                    item={featuredEntry.item}
                    index={featuredEntry.originalIndex}
                    isAlbumInView={isAlbumInView}
                    isLightboxOpen={fullscreenIndex !== null}
                    mode="hero-wide"
                    detectedRatio={aspectRatios[featuredEntry.item.id]}
                    canCropInline={Boolean(isAdminUser && isVisualEditing)}
                    onCropItem={handleRequestInlineCropExisting}
                    onOpenFullscreen={setFullscreenIndex}
                    onRatioDetected={recordRatio}
                  />
                </div>
              </div>
            )}

            {activeLayout === 'video-vertical' && featuredEntry && (
              <div className="w-full mb-2">
                <div
                  style={{
                    aspectRatio: String(featuredSpotlightRatio),
                    maxWidth: `min(100%, calc(74vh * ${featuredSpotlightRatio}))`,
                  }}
                  className="w-full mx-auto overflow-hidden rounded-none"
                >
                  <AlbumMediaTile
                    item={featuredEntry.item}
                    index={featuredEntry.originalIndex}
                    isAlbumInView={isAlbumInView}
                    isLightboxOpen={fullscreenIndex !== null}
                    mode="hero-vertical"
                    detectedRatio={aspectRatios[featuredEntry.item.id]}
                    canCropInline={Boolean(isAdminUser && isVisualEditing)}
                    onCropItem={handleRequestInlineCropExisting}
                    onOpenFullscreen={setFullscreenIndex}
                    onRatioDetected={recordRatio}
                  />
                </div>
              </div>
            )}

            {activeLayout !== 'classic-grid' && masonryEntries.length > 0 && (
              <div className="w-full">
                {masonryEntries.length === 1 ? (
                  <div className="w-full max-w-2xl mx-auto">
                    <div
                      style={{
                        aspectRatio: String(getSafeEntryRatio(masonryEntries[0], aspectRatios)),
                      }}
                      className="w-full"
                    >
                      <AlbumMediaTile
                        item={masonryEntries[0].item}
                        index={masonryEntries[0].originalIndex}
                        isAlbumInView={isAlbumInView}
                        isLightboxOpen={fullscreenIndex !== null}
                        mode="flush-fill"
                        detectedRatio={aspectRatios[masonryEntries[0].item.id]}
                        canCropInline={Boolean(isAdminUser && isVisualEditing)}
                        onCropItem={handleRequestInlineCropExisting}
                        onOpenFullscreen={setFullscreenIndex}
                        onRatioDetected={recordRatio}
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    className={`w-full grid gap-1.5 sm:gap-2 ${
                      masonryDistribution.balanceRatio <= 1.28 ? 'items-stretch' : 'items-start'
                    }`}
                    style={{
                      gridTemplateColumns: `repeat(${effectiveMasonryCols}, minmax(0, 1fr))`,
                    }}
                  >
                    {masonryDistribution.columns.map((columnEntries, colIdx) => {
                      const canBalanceColumn = masonryDistribution.balanceRatio <= 1.28;
                      return (
                        <div
                          key={`masonry-col-${effectiveMasonryCols}-${colIdx}`}
                          className={`flex flex-col gap-1.5 sm:gap-2 min-w-0 ${
                            canBalanceColumn ? 'h-full' : ''
                          }`}
                        >
                          {columnEntries.map((entry) => {
                            const isVid = isItemVideo(entry.item);
                            const resolvedRatio = getSafeEntryRatio(entry, aspectRatios);
                            const flexWeight = isVid
                              ? 0
                              : Math.max(0.55, Math.min(1.65, 1 / resolvedRatio));
                            return (
                              <div
                                key={entry.item.id}
                                className="w-full min-h-0"
                                style={{
                                  aspectRatio: String(resolvedRatio),
                                  flexGrow: canBalanceColumn ? flexWeight : 0,
                                  flexShrink: 0,
                                  flexBasis: 'auto',
                                }}
                              >
                                <AlbumMediaTile
                                  item={entry.item}
                                  index={entry.originalIndex}
                                  isAlbumInView={isAlbumInView}
                                  isLightboxOpen={fullscreenIndex !== null}
                                  mode="flush-fill"
                                  detectedRatio={aspectRatios[entry.item.id]}
                                  canCropInline={Boolean(isAdminUser && isVisualEditing)}
                                  onCropItem={handleRequestInlineCropExisting}
                                  onOpenFullscreen={setFullscreenIndex}
                                  onRatioDetected={recordRatio}
                                />
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* 4. CLASSIC UNIFORM GRID (Shows ALL added photos in uniform architectural grid) */}
        {activeLayout === 'classic-grid' && allEntries.length > 0 && (
          <div className="relative w-full">
            <div
              className={`w-full grid gap-2 sm:gap-2.5 ${
                effectiveDesktop
                  ? allEntries.length === 1
                    ? 'max-w-lg mx-auto grid-cols-1'
                    : allEntries.length === 2
                    ? 'max-w-3xl mx-auto grid-cols-2'
                    : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
                  : 'grid-cols-2'
              }`}
            >
              {allEntries.map((entry) => (
                <div
                  key={entry.item.id}
                  className="w-full aspect-[4/3]"
                >
                  <AlbumMediaTile
                    item={entry.item}
                    index={entry.originalIndex}
                    isAlbumInView={isAlbumInView}
                    isLightboxOpen={fullscreenIndex !== null}
                    mode="uniform"
                    detectedRatio={aspectRatios[entry.item.id]}
                    canCropInline={Boolean(isAdminUser && isVisualEditing)}
                    onCropItem={handleRequestInlineCropExisting}
                    onOpenFullscreen={setFullscreenIndex}
                    onRatioDetected={recordRatio}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Unobstructed Fullscreen Lightbox */}
      {fullscreenIndex !== null &&
        fullscreenItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={lightboxRef}
            className="fixed inset-0 z-[9995] bg-black/95 flex flex-col items-center justify-center p-3 sm:p-6"
            onClick={() => {
              if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
              }
              setFullscreenIndex(null);
            }}
          >
            <div className="fixed top-4 inset-x-4 sm:inset-x-6 z-[9997] flex items-center justify-between pointer-events-none">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                  }
                  setFullscreenIndex(null);
                }}
                className="pointer-events-auto inline-flex items-center gap-2 bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] px-4 py-2 rounded-lg border border-gold-soft/45 shadow-xl text-xs font-serif font-bold uppercase tracking-widest transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>

              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const el = lightboxRef.current;
                    if (!el) return;
                    if (document.fullscreenElement) {
                      document.exitFullscreen().catch(() => {});
                    } else if (typeof el.requestFullscreen === 'function') {
                      el.requestFullscreen().catch(() => {});
                    }
                  }}
                  title="Alternar tela cheia"
                  aria-label="Alternar tela cheia"
                  className="inline-flex items-center gap-1.5 bg-black/60 hover:bg-[#1b3022] text-white px-3 py-2 rounded-lg border border-white/20 text-[11px] font-serif font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-gold-soft" />
                  <span className="hidden sm:inline">Tela Cheia</span>
                </button>
                <span className="text-white/75 text-xs font-serif tracking-[0.2em] tabular-nums">
                  {String(fullscreenIndex + 1).padStart(2, '0')} /{' '}
                  {String(items.length).padStart(2, '0')}
                </span>
              </div>
            </div>

            {items.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenIndex((prev) =>
                      prev === null ? 0 : (prev - 1 + items.length) % items.length
                    );
                  }}
                  className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-[9997] w-10 h-10 rounded-full bg-black/65 hover:bg-gold-soft text-white hover:text-[#1b3022] border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
                  title="Anterior"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenIndex((prev) =>
                      prev === null ? 0 : (prev + 1) % items.length
                    );
                  }}
                  className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-[9997] w-10 h-10 rounded-full bg-black/65 hover:bg-gold-soft text-white hover:text-[#1b3022] border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
                  title="Próximo"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            <div
              className="w-full max-w-6xl max-h-[84vh] flex flex-col items-center justify-center gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              {isFullscreenVideo ? (
                <SmartVideoPlayer
                  key={`fs-${fullscreenItem.id}-${fullscreenItem.url}`}
                  src={resolveSafeAlbumMediaUrl(fullscreenItem.url, fullscreenItem.id, 'video')}
                  poster={
                    fullscreenItem.posterUrl
                      ? resolveSafeAlbumMediaUrl(fullscreenItem.posterUrl, undefined, 'image')
                      : undefined
                  }
                  autoPlay
                  requireClickToLoad={false}
                  loop={false}
                  initialMuted={false}
                  controlsMode="full"
                  preserveNaturalRatio
                  disableFullscreenButton
                  className="w-fit max-w-[96vw] max-h-[82vh] flex items-center justify-center rounded-none overflow-hidden !bg-transparent"
                  videoClassName="max-h-[80vh] max-w-[94vw] w-auto h-auto mx-auto rounded-none object-contain"
                />
              ) : (
                <img
                  src={resolveSafeAlbumMediaUrl(fullscreenItem.url, fullscreenItem.id, 'image')}
                  alt={fullscreenItem.caption || 'Foto em tela cheia'}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[80vh] w-auto h-auto object-contain rounded-none shadow-2xl mx-auto"
                />
              )}

              {fullscreenItem.caption && (
                <p className="font-serif italic text-sm sm:text-base text-white/85 text-center max-w-2xl px-4">
                  {fullscreenItem.caption}
                </p>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Manual Crop Modal for Direct On-Page Album Upload / Existing Photo Reframing */}
      {inlineCropSession && (
        <PhotoCropModal
          isOpen={true}
          items={inlineCropSession.queue}
          onComplete={(results) => void handleInlineCropComplete(results)}
          onCancel={() => setInlineCropSession(null)}
        />
      )}
    </section>
  );
}
