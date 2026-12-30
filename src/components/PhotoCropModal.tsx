import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Crop,
  Loader2,
  Move,
  RotateCcw,
  SkipForward,
  Sparkles,
  UserCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  fetchMediaBlobForCrop,
  generateStablePreviewDataUrl,
  isBrowserRenderableDataUrl,
  isHeicFile,
  normalizeInputImageForBrowser,
  normalizeUploadedMediaUrl,
  readFileAsDataUrl,
  resolvePhotoExtensionFromMimeOrUrl,
} from '../lib/mediaUpload';

export interface CropQueueItem {
  key: string;
  label: string;
  file?: File;
  imageUrl?: string;
  previewDataUrl?: string;
  initialFocusX?: number;
  initialFocusY?: number;
  initialAspect?: AspectOptionId;
}

export interface CropOutputResult {
  key: string;
  file: File;
  previewUrl: string;
  focusX: number;
  focusY: number;
  aspectRatio: 'original' | '1/1' | '4/5' | '16/9';
  objectPosition: string;
  width: number;
  height: number;
  cropped: boolean;
}

export type AspectOptionId = 'original' | '4/5' | '3/4' | '1/1' | '4/3' | '16/9';

function mapAspectToDisplayPreset(id: AspectOptionId): 'original' | '1/1' | '4/5' | '16/9' {
  if (id === '1/1') return '1/1';
  if (id === '4/5' || id === '3/4') return '4/5';
  if (id === '16/9' || id === '4/3') return '16/9';
  return 'original';
}

function buildObjectPosition(fx: number, fy: number): string {
  const cx = Math.min(100, Math.max(0, Math.round(fx)));
  const cy = Math.min(100, Math.max(0, Math.round(fy)));
  return `${cx}% ${cy}%`;
}

interface PhotoCropModalProps {
  items: CropQueueItem[];
  isOpen: boolean;
  defaultAspect?: AspectOptionId;
  forceJpeg?: boolean;
  onComplete: (results: CropOutputResult[]) => void;
  onCancel: () => void;
}

const ASPECT_OPTIONS: Array<{ id: AspectOptionId; label: string; ratio: number | null }> = [
  { id: 'original', label: 'Original', ratio: null },
  { id: '4/5', label: '4:5 Retrato', ratio: 4 / 5 },
  { id: '3/4', label: '3:4 Vertical', ratio: 3 / 4 },
  { id: '1/1', label: '1:1 Quadrado', ratio: 1 },
  { id: '4/3', label: '4:3 Paisagem', ratio: 4 / 3 },
  { id: '16/9', label: '16:9 Largo', ratio: 16 / 9 },
];

function dataUrlToBlob(dataUrl: string, fallbackMime = 'image/jpeg'): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
    const mime = mimeMatch?.[1] || fallbackMime;
    const binStr = atob(parts[1]);
    const len = binStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export default function PhotoCropModal({
  items,
  isOpen,
  defaultAspect = 'original',
  forceJpeg = false,
  onComplete,
  onCancel,
}: PhotoCropModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(null);
  const [loadedOriginalFile, setLoadedOriginalFile] = useState<File | null>(null);
  const [fallbackImageUrl, setFallbackImageUrl] = useState<string | null>(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const [aspectId, setAspectId] = useState<AspectOptionId>(defaultAspect);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [focusX, setFocusX] = useState(50);
  const [focusY, setFocusY] = useState(25);
  const [isExporting, setIsExporting] = useState(false);

  const [stageBoxSize, setStageBoxSize] = useState<{ w: number; h: number }>({ w: 320, h: 320 });
  const cropBoxRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);
  const resultsRef = useRef<CropOutputResult[]>([]);

  const itemsSignature = useMemo(() => items.map((item) => item.key).join('|'), [items]);
  const currentItem = items[currentIndex] || null;
  const activeImgSrc = sourceDataUrl || fallbackImageUrl || null;

  // Reset queue only when modal opens or the item queue signature actually changes
  useEffect(() => {
    if (!isOpen) return;
    setCurrentIndex(0);
    resultsRef.current = [];
  }, [isOpen, itemsSignature]);

  // Carrega sempre via FileReader.readAsDataURL (nunca URL.createObjectURL) para prévia instantânea e estável
  useEffect(() => {
    if (!isOpen || !currentItem) return;
    let cancelled = false;

    const initialData = isBrowserRenderableDataUrl(currentItem.previewDataUrl)
      ? currentItem.previewDataUrl!
      : null;

    setLoadingImage(!initialData);
    setLoadError(null);
    setSourceDataUrl(initialData);
    setLoadedOriginalFile(currentItem.file || null);
    setFallbackImageUrl(null);
    setNaturalSize({ w: 0, h: 0 });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setAspectId(currentItem.initialAspect || defaultAspect);
    setFocusX(
      typeof currentItem.initialFocusX === 'number' && Number.isFinite(currentItem.initialFocusX)
        ? currentItem.initialFocusX
        : 50
    );
    setFocusY(
      typeof currentItem.initialFocusY === 'number' && Number.isFinite(currentItem.initialFocusY)
        ? currentItem.initialFocusY
        : 25
    );

    if (currentItem.file) {
      void (async () => {
        try {
          const usableFile = isHeicFile(currentItem.file!)
            ? await normalizeInputImageForBrowser(currentItem.file!)
            : currentItem.file!;
          if (cancelled) return;
          setLoadedOriginalFile(usableFile);
          if (!initialData) {
            const dataSrc = await readFileAsDataUrl(usableFile);
            if (cancelled) return;
            if (isBrowserRenderableDataUrl(dataSrc) && !isHeicFile(usableFile)) {
              setLoadError(null);
              setSourceDataUrl(dataSrc);
              setLoadingImage(false);
              return;
            }
            const fallbackData = await generateStablePreviewDataUrl(usableFile, 1400, 0.92);
            if (cancelled) return;
            if (isBrowserRenderableDataUrl(fallbackData)) {
              setLoadError(null);
              setSourceDataUrl(fallbackData);
              setLoadingImage(false);
            } else if (isBrowserRenderableDataUrl(dataSrc)) {
              setLoadError(null);
              setSourceDataUrl(dataSrc);
              setLoadingImage(false);
            } else {
              setLoadError('Não foi possível abrir esta foto para recorte.');
              setLoadingImage(false);
            }
          }
        } catch (err: any) {
          if (cancelled) return;
          setLoadError(err?.message || 'Não foi possível converter esta foto HEIC para recorte.');
          setLoadingImage(false);
        }
      })();
    } else if (currentItem.imageUrl) {
      const displayUrl = normalizeUploadedMediaUrl(currentItem.imageUrl);
      if (!displayUrl) {
        setLoadError('Nenhuma foto fornecida para recorte.');
        setLoadingImage(false);
      } else {
        // Exibe imediatamente enquanto converte o Blob para DataURL estável via FileReader
        setFallbackImageUrl(displayUrl);
        setLoadingImage(false);
        void fetchMediaBlobForCrop(displayUrl)
          .then(async (blob) => {
            if (cancelled) return;
            const ext = resolvePhotoExtensionFromMimeOrUrl(blob.type || '', displayUrl);
            const cleanLabel =
              currentItem.label.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 32) || 'foto';
            const rawFetchedFile = new File([blob], `${cleanLabel}.${ext}`, {
              type: blob.type || 'image/jpeg',
              lastModified: Date.now(),
            });
            const resolvedFile = isHeicFile(rawFetchedFile)
              ? await normalizeInputImageForBrowser(rawFetchedFile)
              : rawFetchedFile;
            const dataUrl = await readFileAsDataUrl(resolvedFile);
            if (cancelled) return;
            setLoadedOriginalFile(resolvedFile);
            if (isBrowserRenderableDataUrl(dataUrl)) {
              setLoadError(null);
              setSourceDataUrl(dataUrl);
            }
          })
          .catch(() => {
            // Mantém fallbackImageUrl para enquadramento de ponto focal mesmo se CORS bloquear download
          });
      }
    } else {
      setLoadError('Nenhuma foto fornecida para recorte.');
      setLoadingImage(false);
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, currentIndex, itemsSignature, defaultAspect]);

  // Handle cached <img> elements that finish decoding before React attaches onLoad
  useEffect(() => {
    if (!isOpen || !activeImgSrc) return;
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoadError(null);
      setNaturalSize((prev) =>
        prev.w === el.naturalWidth && prev.h === el.naturalHeight
          ? prev
          : { w: el.naturalWidth, h: el.naturalHeight }
      );
      setLoadingImage(false);
    }
  }, [isOpen, activeImgSrc]);

  const targetAspectRatio = useMemo(() => {
    const chosen = ASPECT_OPTIONS.find((opt) => opt.id === aspectId);
    if (chosen?.ratio) return chosen.ratio;
    if (naturalSize.w > 0 && naturalSize.h > 0) {
      return naturalSize.w / naturalSize.h;
    }
    return 4 / 5;
  }, [aspectId, naturalSize]);

  // Measure rendered crop stage dimensions reliably whenever box mounts or aspect changes
  useEffect(() => {
    if (!isOpen || !activeImgSrc) return;
    const el = cropBoxRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        setStageBoxSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    const rafId = window.requestAnimationFrame(measure);

    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => {
        window.cancelAnimationFrame(rafId);
        obs.disconnect();
      };
    }
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measure);
    };
  }, [isOpen, activeImgSrc, targetAspectRatio, naturalSize.w, naturalSize.h, currentIndex]);

  // Compute clamped display geometry & max pan bounds
  const layoutMetrics = useMemo(() => {
    const boxW = Math.max(10, stageBoxSize.w);
    const boxH = Math.max(10, stageBoxSize.h);
    const natW = Math.max(1, naturalSize.w || 100);
    const natH = Math.max(1, naturalSize.h || 100);

    const baseScale = Math.max(boxW / natW, boxH / natH);
    const scale = baseScale * zoom;
    const dispW = natW * scale;
    const dispH = natH * scale;
    const maxOffsetX = Math.max(0, (dispW - boxW) / 2);
    const maxOffsetY = Math.max(0, (dispH - boxH) / 2);

    return { boxW, boxH, natW, natH, baseScale, scale, dispW, dispH, maxOffsetX, maxOffsetY };
  }, [stageBoxSize, naturalSize, zoom]);

  const clampOffsets = useCallback(
    (x: number, y: number) => ({
      x: Math.max(-layoutMetrics.maxOffsetX, Math.min(layoutMetrics.maxOffsetX, x)),
      y: Math.max(-layoutMetrics.maxOffsetY, Math.min(layoutMetrics.maxOffsetY, y)),
    }),
    [layoutMetrics.maxOffsetX, layoutMetrics.maxOffsetY]
  );

  // Re-clamp offset when zoom or aspect ratio changes
  useEffect(() => {
    setOffset((prev) => clampOffsets(prev.x, prev.y));
  }, [clampOffsets]);

  const handleAspectSelect = (nextAspectId: AspectOptionId) => {
    setAspectId(nextAspectId);
    window.requestAnimationFrame(() => {
      setOffset((prev) => ({ x: prev.x, y: Math.max(prev.y, 0) }));
    });
  };

  const handleFrameTopForFaces = () => {
    setZoom((z) => Math.max(z, 1.15));
    setFocusX(50);
    setFocusY(18);
    window.requestAnimationFrame(() => {
      setOffset({ x: 0, y: Math.max(0, layoutMetrics.maxOffsetY * 0.85) });
    });
  };

  const handleResetFrame = () => {
    setAspectId('original');
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setFocusX(50);
    setFocusY(25);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize.w) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: offset.x,
      origOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const clamped = clampOffsets(drag.origOffsetX + dx, drag.origOffsetY + dy);
    setOffset(clamped);

    // Sync card focal point naturally from user pan
    if (layoutMetrics.maxOffsetX > 2) {
      const fx = 50 - (clamped.x / layoutMetrics.maxOffsetX) * 40;
      setFocusX(Math.round(Math.max(5, Math.min(95, fx))));
    }
    if (layoutMetrics.maxOffsetY > 2) {
      const fy = 50 - (clamped.y / layoutMetrics.maxOffsetY) * 40;
      setFocusY(Math.round(Math.max(5, Math.min(95, fy))));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
    }
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((prev) => Math.max(1, Math.min(3, Math.round((prev + delta) * 100) / 100)));
  };

  const advanceOrFinish = useCallback(
    (entry: CropOutputResult) => {
      const updated = [...resultsRef.current, entry];
      resultsRef.current = updated;
      if (currentIndex + 1 < items.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        onComplete(updated);
      }
    },
    [currentIndex, items.length, onComplete]
  );

  const handleApplyCrop = async () => {
    if (!currentItem || isExporting) return;

    // Fallback focal-only save when image loaded cross-origin without Blob export access
    if (!loadedOriginalFile) {
      const dummyFile = new File([], `${currentItem.label || 'foto'}.jpg`, { type: 'image/jpeg' });
      advanceOrFinish({
        key: currentItem.key,
        file: dummyFile,
        previewUrl: fallbackImageUrl || '',
        focusX,
        focusY,
        aspectRatio: mapAspectToDisplayPreset(aspectId),
        objectPosition: buildObjectPosition(focusX, focusY),
        width: naturalSize.w || 1200,
        height: naturalSize.h || 1500,
        cropped: false,
      });
      return;
    }

    const imgEl = imgRef.current;
    if (!imgEl || !naturalSize.w || !naturalSize.h) {
      setIsExporting(true);
      try {
        const stablePreview = await generateStablePreviewDataUrl(loadedOriginalFile, 480, 0.82);
        advanceOrFinish({
          key: currentItem.key,
          file: loadedOriginalFile,
          previewUrl: stablePreview,
          focusX,
          focusY,
          aspectRatio: mapAspectToDisplayPreset(aspectId),
          objectPosition: buildObjectPosition(focusX, focusY),
          width: naturalSize.w || 1200,
          height: naturalSize.h || 1500,
          cropped: false,
        });
      } finally {
        setIsExporting(false);
      }
      return;
    }

    const isUncroppedOriginal =
      aspectId === 'original' &&
      zoom <= 1.01 &&
      Math.abs(offset.x) < 2 &&
      Math.abs(offset.y) < 2;

    if (isUncroppedOriginal) {
      setIsExporting(true);
      try {
        const stablePreview = await generateStablePreviewDataUrl(loadedOriginalFile, 480, 0.82);
        advanceOrFinish({
          key: currentItem.key,
          file: loadedOriginalFile,
          previewUrl: stablePreview,
          focusX,
          focusY,
          aspectRatio: mapAspectToDisplayPreset(aspectId),
          objectPosition: buildObjectPosition(focusX, focusY),
          width: naturalSize.w,
          height: naturalSize.h,
          cropped: false,
        });
      } finally {
        setIsExporting(false);
      }
      return;
    }

    setIsExporting(true);
    try {
      const { boxW, boxH, natW, natH, scale, dispW, dispH } = layoutMetrics;
      const clampedOffset = clampOffsets(offset.x, offset.y);

      const cropScreenLeft = (dispW - boxW) / 2 - clampedOffset.x;
      const cropScreenTop = (dispH - boxH) / 2 - clampedOffset.y;

      const sx = Math.max(0, Math.min(natW - 1, cropScreenLeft / scale));
      const sy = Math.max(0, Math.min(natH - 1, cropScreenTop / scale));
      const sw = Math.max(1, Math.min(natW - sx, boxW / scale));
      const sh = Math.max(1, Math.min(natH - sy, boxH / scale));

      const maxSide = 1600;
      const outScale = Math.min(1, maxSide / Math.max(sw, sh));
      const outW = Math.max(1, Math.round(sw * outScale));
      const outH = Math.max(1, Math.round(sh * outScale));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      try {
        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) {
          throw new Error('Contexto gráfico indisponível para recorte.');
        }

        ctx.clearRect(0, 0, outW, outH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (forceJpeg) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, outW, outH);
        }
        ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, outW, outH);

        const maybeAlphaSource =
          !forceJpeg &&
          (loadedOriginalFile.type === 'image/png' ||
            loadedOriginalFile.type === 'image/webp' ||
            /\.(png|webp)$/i.test(loadedOriginalFile.name));

        let hasTransparentPixels = false;
        if (maybeAlphaSource) {
          try {
            const probe = document.createElement('canvas');
            probe.width = 64;
            probe.height = 64;
            try {
              const pCtx = probe.getContext('2d');
              if (pCtx) {
                pCtx.drawImage(canvas, 0, 0, 64, 64);
                const data = pCtx.getImageData(0, 0, 64, 64).data;
                for (let i = 3; i < data.length; i += 4) {
                  if (data[i] < 252) {
                    hasTransparentPixels = true;
                    break;
                  }
                }
              }
            } finally {
              probe.width = 0;
              probe.height = 0;
            }
          } catch {
            hasTransparentPixels = loadedOriginalFile.type === 'image/png';
          }
        }

        let blob: Blob | null = null;
        let exportedDataUrl = '';

        if (forceJpeg) {
          exportedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          blob = await new Promise<Blob | null>((resolve) => {
            canvas.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.85);
          });
          if (!blob && exportedDataUrl) {
            blob = dataUrlToBlob(exportedDataUrl, 'image/jpeg');
          }
        } else if (hasTransparentPixels) {
          exportedDataUrl = canvas.toDataURL('image/png');
          blob = await new Promise<Blob | null>((resolve) => {
            canvas.toBlob((pngBlob) => resolve(pngBlob), 'image/png');
          });
          if (!blob && exportedDataUrl) {
            blob = dataUrlToBlob(exportedDataUrl, 'image/png');
          }
        } else {
          blob = await new Promise<Blob | null>((resolve) => {
            try {
              canvas.toBlob((webpBlob) => resolve(webpBlob), 'image/webp', 0.87);
            } catch {
              resolve(null);
            }
          });
          if (blob && blob.type === 'image/webp' && blob.size > 0) {
            exportedDataUrl = canvas.toDataURL('image/webp', 0.87);
          } else {
            exportedDataUrl = canvas.toDataURL('image/jpeg', 0.87);
            blob = await new Promise<Blob | null>((resolve) => {
              canvas.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.87);
            });
            if (!blob && exportedDataUrl) {
              blob = dataUrlToBlob(exportedDataUrl, 'image/jpeg');
            }
          }
        }
        if (!blob) {
          throw new Error('Falha ao gerar imagem recortada.');
        }

        const ext = forceJpeg
          ? 'jpg'
          : blob.type === 'image/png'
          ? 'png'
          : blob.type === 'image/webp'
          ? 'webp'
          : 'jpg';
        const mimeType = forceJpeg
          ? 'image/jpeg'
          : blob.type === 'image/png'
          ? 'image/png'
          : blob.type === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';
        const baseName = loadedOriginalFile.name.replace(/\.[^.]+$/, '') || 'foto-album';
        const croppedFile = new File([blob], `${baseName}-recorte.${ext}`, {
          type: mimeType,
          lastModified: Date.now(),
        });
        const previewUrl =
          exportedDataUrl && exportedDataUrl.startsWith('data:image/')
            ? exportedDataUrl
            : await generateStablePreviewDataUrl(croppedFile, 480, 0.85);

        const nextFocusX = 50;
        const nextFocusY = outW > outH ? 25 : 22;
        advanceOrFinish({
          key: currentItem.key,
          file: croppedFile,
          previewUrl,
          focusX: nextFocusX,
          focusY: nextFocusY,
          aspectRatio: mapAspectToDisplayPreset(aspectId),
          objectPosition: buildObjectPosition(nextFocusX, nextFocusY),
          width: outW,
          height: outH,
          cropped: true,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Erro ao aplicar recorte nesta foto.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleUseOriginalCurrent = async () => {
    if (!currentItem || isExporting) return;
    if (loadedOriginalFile) {
      setIsExporting(true);
      try {
        const previewUrl =
          currentItem.previewDataUrl && currentItem.previewDataUrl.startsWith('data:image/')
            ? currentItem.previewDataUrl
            : await generateStablePreviewDataUrl(loadedOriginalFile, 480, 0.82);
        advanceOrFinish({
          key: currentItem.key,
          file: loadedOriginalFile,
          previewUrl,
          focusX,
          focusY,
          aspectRatio: mapAspectToDisplayPreset(aspectId),
          objectPosition: buildObjectPosition(focusX, focusY),
          width: naturalSize.w || 1200,
          height: naturalSize.h || 1500,
          cropped: false,
        });
      } finally {
        setIsExporting(false);
      }
    } else if (fallbackImageUrl) {
      advanceOrFinish({
        key: currentItem.key,
        file: new File([], `${currentItem.label || 'foto'}.jpg`, { type: 'image/jpeg' }),
        previewUrl: fallbackImageUrl,
        focusX,
        focusY,
        aspectRatio: mapAspectToDisplayPreset(aspectId),
        objectPosition: buildObjectPosition(focusX, focusY),
        width: naturalSize.w || 1200,
        height: naturalSize.h || 1500,
        cropped: false,
      });
    }
  };

  const handleSkipRemainingOriginals = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const remaining = items.slice(currentIndex);
      const generated = await Promise.all(
        remaining.map(async (item): Promise<CropOutputResult | null> => {
          if (!item.file) return null;
          const stablePreview =
            item.previewDataUrl && item.previewDataUrl.startsWith('data:image/')
              ? item.previewDataUrl
              : await generateStablePreviewDataUrl(item.file, 480, 0.82);
          const fx = item.initialFocusX ?? 50;
          const fy = item.initialFocusY ?? 25;
          return {
            key: item.key,
            file: item.file,
            previewUrl: stablePreview,
            focusX: fx,
            focusY: fy,
            aspectRatio: mapAspectToDisplayPreset(item.initialAspect || defaultAspect),
            objectPosition: buildObjectPosition(fx, fy),
            width: 1200,
            height: 1500,
            cropped: false,
          };
        })
      );
      const nextResults = [
        ...resultsRef.current,
        ...generated.filter((entry): entry is CropOutputResult => entry !== null),
      ];
      onComplete(nextResults);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen || !currentItem || typeof document === 'undefined') return null;

  const clampedOffset = clampOffsets(offset.x, offset.y);
  const safeBoxRatio = Math.max(0.4, Math.min(2.4, targetAspectRatio || 0.8));

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-2xl bg-[#fdfaf6] rounded-2xl border border-[#1b3022]/20 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#1b3022] text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Crop className="w-4 h-4 text-gold-soft shrink-0" />
              <h3 className="font-serif text-sm sm:text-base font-bold truncate">
                Recortar &amp; Enquadrar Rosto ({currentIndex + 1} de {items.length})
              </h3>
            </div>
            <p className="text-[11px] text-white/75 truncate mt-0.5">{currentItem.label}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar recorte"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Aspect Ratio + Face Framing Quick Actions */}
        <div className="px-4 py-2.5 bg-white border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {ASPECT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleAspectSelect(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  aspectId === opt.id
                    ? 'bg-[#1b3022] text-white shadow-sm'
                    : 'bg-gray-100 hover:bg-gray-200 text-[#1b3022]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleFrameTopForFaces}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#dfccb7]/45 hover:bg-[#dfccb7] text-[#1b3022] text-[10px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors"
              title="Posicionar foco na parte superior para não cortar cabeças e rostos"
            >
              <UserCheck className="w-3 h-3" />
              <span>Focar Rosto (Topo)</span>
            </button>
            <button
              type="button"
              onClick={handleResetFrame}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors"
              title="Restaurar enquadramento original"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Interactive Drag & Zoom Canvas Stage — always mounts <img> once activeImgSrc is ready so onLoad fires cleanly */}
        <div className="relative flex-1 min-h-[270px] bg-[#162119] p-3 sm:p-5 flex items-center justify-center overflow-hidden select-none">
          {loadError ? (
            <div className="bg-red-950/60 border border-red-400/40 rounded-xl p-4 text-center max-w-sm space-y-2 z-20">
              <p className="font-serif text-xs text-red-100">{loadError}</p>
            </div>
          ) : (
            <>
              {activeImgSrc && (
                <div
                  ref={cropBoxRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onWheel={handleWheelZoom}
                  style={{
                    aspectRatio: String(safeBoxRatio),
                    width: `min(100%, 480px, calc(44vh * ${safeBoxRatio}))`,
                    minWidth: '200px',
                    minHeight: '160px',
                    touchAction: 'none',
                  }}
                  className="relative overflow-hidden rounded-lg border-2 border-gold-soft shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] cursor-grab active:cursor-grabbing bg-[#111c14] opacity-100"
                >
                  <img
                    ref={imgRef}
                    src={activeImgSrc}
                    alt={currentItem.label}
                    draggable={false}
                    referrerPolicy={activeImgSrc.startsWith('data:') ? undefined : 'no-referrer'}
                    onLoad={(e) => {
                      const el = e.currentTarget;
                      setLoadError(null);
                      setNaturalSize({ w: el.naturalWidth || 1, h: el.naturalHeight || 1 });
                      setLoadingImage(false);
                      window.requestAnimationFrame(() => {
                        const rect = cropBoxRef.current?.getBoundingClientRect();
                        if (rect && rect.width > 10 && rect.height > 10) {
                          setStageBoxSize({ w: rect.width, h: rect.height });
                        }
                      });
                    }}
                    onError={(e) => {
                      const imgEl = e.currentTarget;
                      if (currentItem.file && !imgEl.dataset.bitmapTried) {
                        imgEl.dataset.bitmapTried = '1';
                        void generateStablePreviewDataUrl(currentItem.file, 1400, 0.92).then((rebuilt) => {
                          if (rebuilt) {
                            setLoadError(null);
                            setSourceDataUrl(rebuilt);
                            setLoadingImage(false);
                          } else {
                            setLoadError('Não foi possível exibir esta foto no editor de recorte.');
                            setLoadingImage(false);
                          }
                        });
                        return;
                      }
                      if (sourceDataUrl && fallbackImageUrl && activeImgSrc !== fallbackImageUrl) {
                        setSourceDataUrl(null);
                        setLoadedOriginalFile(null);
                        return;
                      }
                      setLoadError('Não foi possível exibir esta foto no editor de recorte.');
                      setLoadingImage(false);
                    }}
                    style={
                      naturalSize.w > 0
                        ? {
                            display: 'block',
                            width: `${layoutMetrics.dispW}px`,
                            height: `${layoutMetrics.dispH}px`,
                            maxWidth: 'none',
                            maxHeight: 'none',
                            left: `${(layoutMetrics.boxW - layoutMetrics.dispW) / 2 + clampedOffset.x}px`,
                            top: `${(layoutMetrics.boxH - layoutMetrics.dispH) / 2 + clampedOffset.y}px`,
                          }
                        : {
                            display: 'block',
                            width: '100%',
                            height: '100%',
                            maxWidth: '100%',
                            maxHeight: '60vh',
                            objectFit: 'contain',
                            left: '0px',
                            top: '0px',
                          }
                    }
                    className="absolute pointer-events-none select-none opacity-100"
                  />

                  {/* Rule-of-thirds & safe head-room guide */}
                  <div className="pointer-events-none absolute inset-0 border border-white/25">
                    <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                    <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                    <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                    <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                    <div className="absolute top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/55 text-white/90 text-[9px] font-serif flex items-center gap-1 whitespace-nowrap">
                      <Move className="w-2.5 h-2.5 text-gold-soft" />
                      <span>Arraste para posicionar · Zona segura de rosto</span>
                    </div>
                  </div>
                </div>
              )}

              {!activeImgSrc && loadingImage && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 text-white/85 bg-[#162119]/90 pointer-events-none">
                  <Loader2 className="w-7 h-7 animate-spin text-gold-soft" />
                  <span className="font-serif text-xs">Preparando foto para recorte...</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Zoom + Card Safe Focus Controls */}
        <div className="px-4 sm:px-5 py-3 bg-white border-t border-gray-100 space-y-2.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.15) * 100) / 100))}
              className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-[#1b3022] cursor-pointer"
              aria-label="Diminuir zoom"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom do recorte"
              className="flex-1 accent-[#1b3022] cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.15) * 100) / 100))}
              className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-[#1b3022] cursor-pointer"
              aria-label="Aumentar zoom"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-mono font-bold text-[#1b3022] w-12 text-right tabular-nums">
              {zoom.toFixed(1)}x
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-gray-600 font-serif flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-gold-soft shrink-0" />
              <span>Foco extra nos cards:</span>
            </span>
            <div className="flex items-center gap-1.5">
              {[
                { label: 'Topo', val: 15 },
                { label: 'Centro', val: 50 },
                { label: 'Base', val: 85 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setFocusY(preset.val)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                    Math.abs(focusY - preset.val) <= 10
                      ? 'bg-[#dfccb7] text-[#1b3022]'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-600'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3 bg-[#fdfaf6] border-t border-gray-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-800 text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer"
            >
              Cancelar
            </button>
            {items.length > 1 && items.every((it) => Boolean(it.file)) && (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleSkipRemainingOriginals()}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white hover:bg-gray-100 text-[#1b3022] border border-[#1b3022]/20 text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Usar Originais ({items.length - currentIndex})</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {(loadedOriginalFile || fallbackImageUrl) && (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleUseOriginalCurrent()}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-gray-100 text-[#1b3022] border border-[#1b3022]/25 text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                Manter Original
              </button>
            )}
            <button
              type="button"
              disabled={loadingImage || isExporting || (!loadedOriginalFile && !fallbackImageUrl)}
              onClick={() => void handleApplyCrop()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1b3022] hover:bg-[#112016] text-white text-[11px] font-serif font-bold uppercase tracking-wider shadow cursor-pointer disabled:opacity-50"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-soft" />
              ) : (
                <Check className="w-3.5 h-3.5 text-gold-soft" />
              )}
              <span>
                {currentIndex + 1 < items.length
                  ? 'Aplicar e Próxima'
                  : 'Aplicar Recorte e Salvar'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
