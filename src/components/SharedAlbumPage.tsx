import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import JSZip from 'jszip';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Crop,
  Download,
  EyeOff,
  Film,
  Image as ImageIcon,
  Images,
  Layers,
  Loader2,
  Pencil,
  Play,
  Settings as SettingsIcon,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_PLAYLIST_VIDEO_URL,
  SharedAlbumAspectRatio,
  SharedAlbumCategory,
  SharedAlbumItem,
  normalizeGitHubUploadsUrl,
  sortSharedAlbumItems,
} from '../lib/db';
import {
  ALL_MEDIA_ACCEPT,
  ALL_PHOTO_ACCEPT,
  isLikelyVideoFile,
  prepareImageFileForPreviewAndCrop,
  uploadOptimizedMedia,
  uploadSharedAlbumMedia,
} from '../lib/mediaUpload';
import coupleFavorite from '../assets/images/couple-favorite.webp';
import EditableElement from './EditableElement';
import PhotoCropModal, { CropOutputResult, CropQueueItem } from './PhotoCropModal';
import CoupleAlbumPickerModal from './CoupleAlbumPickerModal';

interface SharedAlbumPageProps {
  onNavigate: (path: string, anchorId?: string) => void;
}

interface StagedGuestMedia {
  id: string;
  file: File;
  previewUrl: string;
  mediaType: 'image' | 'video';
  aspectRatio: SharedAlbumAspectRatio;
  objectPosition: string;
  focusX: number;
  focusY: number;
  cropped?: boolean;
}

const ASPECT_PRESET_LABELS: Record<SharedAlbumAspectRatio, string> = {
  original: 'Original',
  '1/1': '1:1',
  '4/5': '4:5',
  '16/9': '16:9',
};

const FOCAL_PRESETS: Array<{ label: string; value: string; fx: number; fy: number }> = [
  { label: 'Topo', value: '50% 15%', fx: 50, fy: 15 },
  { label: 'Centro', value: '50% 50%', fx: 50, fy: 50 },
  { label: 'Base', value: '50% 85%', fx: 50, fy: 85 },
];

function getItemAspectClass(aspect?: SharedAlbumAspectRatio): string {
  if (aspect === '1/1') return 'aspect-square';
  if (aspect === '4/5') return 'aspect-[4/5]';
  if (aspect === '16/9') return 'aspect-video';
  return '';
}

function getItemObjectPosition(item: Pick<SharedAlbumItem, 'objectPosition' | 'focusX' | 'focusY'>): string | undefined {
  if (item.objectPosition && item.objectPosition.trim()) return item.objectPosition.trim();
  if (typeof item.focusX === 'number' || typeof item.focusY === 'number') {
    const fx = typeof item.focusX === 'number' ? Math.min(100, Math.max(0, item.focusX)) : 50;
    const fy = typeof item.focusY === 'number' ? Math.min(100, Math.max(0, item.focusY)) : 50;
    return `${fx}% ${fy}%`;
  }
  return undefined;
}

const CATEGORY_LABELS: Record<SharedAlbumCategory, string> = {
  casamento: 'Casamento',
  cha_panela: 'Chá de panela',
  lingerie: 'Lingerie',
};

function formatExactError(err: any, fallback: string): string {
  const code = typeof err?.code === 'string' && err.code.trim() ? err.code.trim() : '';
  const msg =
    typeof err?.message === 'string' && err.message.trim() ? err.message.trim() : fallback;
  return code && !msg.includes(code) ? `[${code}] ${msg}` : msg;
}

export default function SharedAlbumPage({ onNavigate }: SharedAlbumPageProps) {
  const {
    settings,
    updateSettings,
    sharedAlbumItems,
    sharedAlbumLoading,
    sharedAlbumError,
    reloadSharedAlbum,
    addSharedAlbumItem,
    updateSharedAlbumItem,
    reorderSharedAlbumItems,
    removeSharedAlbumItem,
    isAdminUser,
    isVisualEditing,
    setIsVisualEditing,
    setActiveAdminTab,
    setIsAdminPanelOpen,
  } = useApp();

  const [activeFilter, setActiveFilter] = useState<'all' | SharedAlbumCategory>('all');
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<SharedAlbumCategory>('casamento');
  const [guestName, setGuestName] = useState('');
  const [caption, setCaption] = useState('');
  const [stagedFiles, setStagedFiles] = useState<StagedGuestMedia[]>([]);
  const [preparingFiles, setPreparingFiles] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    percent: number;
    stage: string;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState<string | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const galleryBarRef = useRef<HTMLDivElement | null>(null);
  const uploadPanelRef = useRef<HTMLFormElement | null>(null);

  // Fullscreen Hero cover states (Photo | Video | Hybrid photo->video crossfade)
  const coverMode = settings.sharedAlbumCoverMode || 'hybrid';
  const coverPhotoSrc =
    normalizeGitHubUploadsUrl(settings.sharedAlbumCoverPhotoUrl || '') || coupleFavorite;
  const coverVideoSrc =
    normalizeGitHubUploadsUrl(settings.sharedAlbumCoverVideoUrl || '') || DEFAULT_PLAYLIST_VIDEO_URL;
  const coverDurationSec = Math.min(
    60,
    Math.max(1, Number(settings.sharedAlbumCoverDurationSec || 5))
  );
  const storedCoverFocusX = Math.min(
    100,
    Math.max(0, Number.isFinite(Number(settings.sharedAlbumCoverFocusX)) ? Number(settings.sharedAlbumCoverFocusX) : 50)
  );
  const storedCoverFocusY = Math.min(
    100,
    Math.max(0, Number.isFinite(Number(settings.sharedAlbumCoverFocusY)) ? Number(settings.sharedAlbumCoverFocusY) : 50)
  );
  const [draftCoverFocusX, setDraftCoverFocusX] = useState(storedCoverFocusX);
  const [draftCoverFocusY, setDraftCoverFocusY] = useState(storedCoverFocusY);
  const [coverPosOpen, setCoverPosOpen] = useState(false);
  const [isCoverInView, setIsCoverInView] = useState(true);
  const coverSectionRef = useRef<HTMLElement | null>(null);
  const coverVideoRef = useRef<HTMLVideoElement | null>(null);
  const coverFocusSaveTimerRef = useRef<number | null>(null);
  const [showHybridVideo, setShowHybridVideo] = useState(false);
  const [coverVideoReady, setCoverVideoReady] = useState(false);
  const [coverMediaUploading, setCoverMediaUploading] = useState<'photo' | 'video' | null>(null);

  // Direct on-page Admin item editing states
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editGuestName, setEditGuestName] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editCategory, setEditCategory] = useState<SharedAlbumCategory>('casamento');
  const [editAspectRatio, setEditAspectRatio] = useState<SharedAlbumAspectRatio>('original');
  const [editObjectPosition, setEditObjectPosition] = useState<string>('50% 50%');
  const [editFocusX, setEditFocusX] = useState<number>(50);
  const [editFocusY, setEditFocusY] = useState<number>(50);
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);

  // Client-side Crop & Framing Modal state (for staged upload, existing item edit, or cover photo)
  const [cropContext, setCropContext] = useState<
    | { mode: 'staged'; items: CropQueueItem[] }
    | { mode: 'item'; item: SharedAlbumItem; items: CropQueueItem[] }
    | { mode: 'cover'; items: CropQueueItem[] }
    | null
  >(null);
  const [defaultUploadAspect, setDefaultUploadAspect] = useState<SharedAlbumAspectRatio>('original');
  const [defaultUploadFocus, setDefaultUploadFocus] = useState<string>('50% 50%');
  const [defaultUploadFocusCoords, setDefaultUploadFocusCoords] = useState<{ fx: number; fy: number }>({
    fx: 50,
    fy: 50,
  });
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);

  useEffect(() => {
    setDraftCoverFocusX(storedCoverFocusX);
    setDraftCoverFocusY(storedCoverFocusY);
  }, [storedCoverFocusX, storedCoverFocusY]);

  useEffect(() => {
    return () => {
      if (coverFocusSaveTimerRef.current !== null) {
        window.clearTimeout(coverFocusSaveTimerRef.current);
      }
    };
  }, []);

  const persistCoverFocus = (nextX: number, nextY: number, immediate = false) => {
    const cx = Math.min(100, Math.max(0, Math.round(nextX)));
    const cy = Math.min(100, Math.max(0, Math.round(nextY)));
    if (coverFocusSaveTimerRef.current !== null) {
      window.clearTimeout(coverFocusSaveTimerRef.current);
      coverFocusSaveTimerRef.current = null;
    }
    if (immediate) {
      void updateSettings({ sharedAlbumCoverFocusX: cx, sharedAlbumCoverFocusY: cy });
      return;
    }
    coverFocusSaveTimerRef.current = window.setTimeout(() => {
      coverFocusSaveTimerRef.current = null;
      void updateSettings({ sharedAlbumCoverFocusX: cx, sharedAlbumCoverFocusY: cy });
    }, 350);
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  useEffect(() => {
    const el = coverSectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsCoverInView(Boolean(entry && entry.isIntersecting)),
      { rootMargin: '40px 0px', threshold: 0.02 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const vid = coverVideoRef.current;
    if (!vid) return;
    if (isCoverInView && (typeof document === 'undefined' || !document.hidden)) {
      if (vid.paused) vid.play().catch(() => {});
    } else if (!vid.paused) {
      vid.pause();
    }
  }, [isCoverInView, coverVideoSrc, showHybridVideo, coverMode]);

  useEffect(() => {
    setCoverVideoReady(false);
  }, [coverVideoSrc]);

  useEffect(() => {
    if (coverMode !== 'hybrid') {
      setShowHybridVideo(coverMode === 'video');
      return;
    }
    setShowHybridVideo(false);
    const timer = window.setTimeout(() => {
      setShowHybridVideo(true);
    }, coverDurationSec * 1000);
    return () => window.clearTimeout(timer);
  }, [coverMode, coverDurationSec, coverPhotoSrc, coverVideoSrc]);

  const orderedItems = useMemo(
    () => sortSharedAlbumItems(sharedAlbumItems),
    [sharedAlbumItems]
  );

  const filteredItems = useMemo(() => {
    if (activeFilter === 'all') return orderedItems;
    return orderedItems.filter((item) => item.category === activeFilter);
  }, [orderedItems, activeFilter]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIdx(null);
      } else if (e.key === 'ArrowRight' && filteredItems.length > 1) {
        setLightboxIdx((prev) => (prev === null ? 0 : (prev + 1) % filteredItems.length));
      } else if (e.key === 'ArrowLeft' && filteredItems.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? 0 : (prev - 1 + filteredItems.length) % filteredItems.length
        );
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIdx, filteredItems.length]);

  const handleOpenUploadComposer = () => {
    setUploadPanelOpen(true);
    window.requestAnimationFrame(() => {
      uploadPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleCoverMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'photo' | 'video'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverMediaUploading(kind);
    setUploadError(null);
    try {
      const asset = await uploadOptimizedMedia(file, {
        folder: 'shared_album_cover',
        preset: kind === 'video' ? 'video' : 'photo',
      });
      if (asset?.url) {
        await updateSettings(
          kind === 'photo'
            ? { sharedAlbumCoverPhotoUrl: asset.url }
            : { sharedAlbumCoverVideoUrl: asset.url }
        );
        setUploadSuccess(
          kind === 'photo' ? 'Foto de capa atualizada!' : 'Vídeo de capa atualizado!'
        );
      }
    } catch (err: any) {
      setUploadError(
        formatExactError(
          err,
          kind === 'photo'
            ? 'Erro ao enviar foto de capa.'
            : 'Erro ao enviar vídeo de capa.'
        )
      );
    } finally {
      setCoverMediaUploading(null);
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawList: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (rawList.length === 0) return;

    setUploadError(null);
    setUploadSuccess(null);
    setPreparingFiles(true);

    try {
      const results = await Promise.allSettled<StagedGuestMedia>(
        rawList.map(async (rawFile, idx) => {
          const isVideo = isLikelyVideoFile(rawFile);
          const id = `guest-staged-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
          if (isVideo) {
            return {
              id,
              file: rawFile,
              previewUrl: URL.createObjectURL(rawFile),
              mediaType: 'video',
              aspectRatio: 'original',
              objectPosition: '50% 50%',
              focusX: 50,
              focusY: 50,
            };
          }
          const prepared = await prepareImageFileForPreviewAndCrop(rawFile);
          return {
            id,
            file: prepared.file,
            previewUrl: prepared.previewDataUrl,
            mediaType: 'image',
            aspectRatio: defaultUploadAspect,
            objectPosition: defaultUploadFocus,
            focusX: defaultUploadFocusCoords.fx,
            focusY: defaultUploadFocusCoords.fy,
          };
        })
      );

      const ready: StagedGuestMedia[] = [];
      const errors: string[] = [];
      for (const res of results) {
        if (res.status === 'fulfilled') {
          ready.push(res.value);
        } else {
          errors.push(formatExactError(res.reason, 'Não foi possível preparar este arquivo.'));
        }
      }

      if (ready.length > 0) {
        setStagedFiles((prev) => [...prev, ...ready]);
      }
      if (errors.length > 0) {
        setUploadError(errors[0]);
      }
    } finally {
      setPreparingFiles(false);
    }
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stagedFiles.length === 0 || uploadProgress) return;

    const cleanName = guestName.trim();
    const cleanCaption = caption.trim();
    const queue = [...stagedFiles];
    setUploadError(null);
    setUploadSuccess(null);

    let uploadedCount = 0;
    const failedQueue: StagedGuestMedia[] = [];

    for (let i = 0; i < queue.length; i++) {
      const entry = queue[i];
      setUploadProgress({
        current: i + 1,
        total: queue.length,
        percent: Math.round((i / queue.length) * 100),
        stage: `Enviando ${entry.file.name}...`,
      });

      try {
        const asset = await uploadSharedAlbumMedia(entry.file, {
          onProgress: (pct, stage) => {
            const overall = Math.min(99, Math.round(((i + pct / 100) / queue.length) * 100));
            setUploadProgress({
              current: i + 1,
              total: queue.length,
              percent: overall,
              stage: stage || `Enviando ${entry.file.name}...`,
            });
          },
        });

        await addSharedAlbumItem({
          url: asset.url,
          posterUrl: asset.posterUrl,
          mediaType: asset.mediaType === 'video' ? 'video' : 'image',
          category: uploadCategory,
          guestName: cleanName,
          caption: cleanCaption,
          aspectRatio: entry.mediaType === 'image' ? entry.aspectRatio : undefined,
          objectPosition: entry.mediaType === 'image' ? entry.objectPosition : undefined,
          focusX: entry.mediaType === 'image' ? entry.focusX : undefined,
          focusY: entry.mediaType === 'image' ? entry.focusY : undefined,
        });

        uploadedCount++;
        if (entry.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(entry.previewUrl);
        }
      } catch (err: any) {
        failedQueue.push(entry);
        setUploadError(formatExactError(err, `Erro ao enviar "${entry.file.name}".`));
      }
    }

    setUploadProgress(null);
    setStagedFiles(failedQueue);

    if (uploadedCount > 0) {
      setUploadSuccess(
        `${uploadedCount} ${uploadedCount === 1 ? 'registro compartilhado' : 'registros compartilhados'} no álbum!`
      );
      if (failedQueue.length === 0) {
        setCaption('');
      }
    }
  };

  const handleReorderToIndex = async (itemId: string, targetGlobalIndex: number) => {
    const currentIdx = orderedItems.findIndex((i) => i.id === itemId);
    if (currentIdx === -1) return;
    const clamped = Math.max(0, Math.min(orderedItems.length - 1, targetGlobalIndex));
    if (currentIdx === clamped) return;

    const next = [...orderedItems];
    const [moved] = next.splice(currentIdx, 1);
    next.splice(clamped, 0, moved);

    setIsReordering(true);
    setUploadError(null);
    try {
      await reorderSharedAlbumItems(next);
      setUploadSuccess('Ordem do álbum atualizada!');
    } catch (err: any) {
      setUploadError(formatExactError(err, 'Erro ao reordenar registro.'));
    } finally {
      setIsReordering(false);
    }
  };

  const handleStartInlineEdit = (item: SharedAlbumItem) => {
    setEditingItemId(item.id);
    setEditGuestName(item.guestName || '');
    setEditCaption(item.caption || '');
    setEditCategory(item.category || 'casamento');
    setEditAspectRatio(item.aspectRatio || 'original');
    const fx = typeof item.focusX === 'number' ? item.focusX : 50;
    const fy = typeof item.focusY === 'number' ? item.focusY : 50;
    setEditFocusX(fx);
    setEditFocusY(fy);
    setEditObjectPosition(item.objectPosition || `${fx}% ${fy}%`);
    setUploadError(null);
  };

  const handleSaveInlineEdit = async (item: SharedAlbumItem) => {
    setSavingEditId(item.id);
    setUploadError(null);
    try {
      await updateSharedAlbumItem({
        ...item,
        guestName: editGuestName.trim(),
        caption: editCaption.trim(),
        category: editCategory,
        aspectRatio: item.mediaType === 'image' ? editAspectRatio : item.aspectRatio,
        objectPosition: item.mediaType === 'image' ? editObjectPosition : item.objectPosition,
        focusX: item.mediaType === 'image' ? editFocusX : item.focusX,
        focusY: item.mediaType === 'image' ? editFocusY : item.focusY,
      });
      setEditingItemId(null);
      setUploadSuccess('Registro atualizado com sucesso!');
    } catch (err: any) {
      setUploadError(formatExactError(err, 'Erro ao atualizar registro do álbum.'));
    } finally {
      setSavingEditId(null);
    }
  };

  const openCropForStaged = (entry?: StagedGuestMedia) => {
    const targets = entry
      ? [entry]
      : stagedFiles.filter((st) => st.mediaType === 'image');
    if (targets.length === 0) return;
    setCropContext({
      mode: 'staged',
      items: targets.map((st) => ({
        key: st.id,
        label: st.file.name,
        file: st.file,
        previewDataUrl: st.previewUrl.startsWith('data:') ? st.previewUrl : undefined,
        initialFocusX: st.focusX,
        initialFocusY: st.focusY,
        initialAspect: st.aspectRatio === 'original' ? 'original' : st.aspectRatio,
      })),
    });
  };

  const openCropForExistingItem = (item: SharedAlbumItem) => {
    const safeUrl = normalizeGitHubUploadsUrl(item.url);
    if (!safeUrl || item.mediaType !== 'image') return;
    setCropContext({
      mode: 'item',
      item,
      items: [
        {
          key: item.id,
          label: item.caption?.trim() || CATEGORY_LABELS[item.category] || 'Foto do álbum',
          imageUrl: safeUrl,
          initialFocusX: item.focusX ?? 50,
          initialFocusY: item.focusY ?? 50,
          initialAspect: item.aspectRatio || 'original',
        },
      ],
    });
  };

  const openCropForCover = () => {
    if (!coverPhotoSrc) return;
    setCropContext({
      mode: 'cover',
      items: [
        {
          key: 'shared-album-cover',
          label: 'Capa do Álbum Compartilhado',
          imageUrl: coverPhotoSrc,
          initialFocusX: draftCoverFocusX,
          initialFocusY: draftCoverFocusY,
          initialAspect: '16/9',
        },
      ],
    });
  };

  const handleCropComplete = async (results: CropOutputResult[]) => {
    const activeCtx = cropContext;
    setCropContext(null);
    if (!activeCtx || results.length === 0) return;

    if (activeCtx.mode === 'staged') {
      const byKey = new Map(results.map((r) => [r.key, r]));
      setStagedFiles((prev) =>
        prev.map((entry) => {
          const res = byKey.get(entry.id);
          if (!res) return entry;
          return {
            ...entry,
            file: res.cropped ? res.file : entry.file,
            previewUrl: res.previewUrl || entry.previewUrl,
            aspectRatio: res.aspectRatio,
            objectPosition: res.objectPosition,
            focusX: res.focusX,
            focusY: res.focusY,
            cropped: res.cropped || entry.cropped,
          };
        })
      );
      setUploadSuccess('Recorte e enquadramento aplicados às fotos selecionadas.');
      return;
    }

    if (activeCtx.mode === 'item') {
      const res = results[0];
      const target = activeCtx.item;
      setSavingEditId(target.id);
      setUploadError(null);
      try {
        let nextUrl = target.url;
        if (res.cropped && res.file && res.file.size > 0) {
          const asset = await uploadSharedAlbumMedia(res.file);
          nextUrl = asset.url;
        }
        await updateSharedAlbumItem({
          ...target,
          url: nextUrl,
          aspectRatio: res.aspectRatio,
          objectPosition: res.objectPosition,
          focusX: res.focusX,
          focusY: res.focusY,
        });
        if (editingItemId === target.id) {
          setEditAspectRatio(res.aspectRatio);
          setEditObjectPosition(res.objectPosition);
          setEditFocusX(res.focusX);
          setEditFocusY(res.focusY);
        }
        setUploadSuccess(
          res.cropped ? 'Foto recortada e salva com sucesso!' : 'Enquadramento da foto salvo!'
        );
      } catch (err: any) {
        setUploadError(formatExactError(err, 'Erro ao salvar recorte da foto.'));
      } finally {
        setSavingEditId(null);
      }
      return;
    }

    if (activeCtx.mode === 'cover') {
      const res = results[0];
      setCoverMediaUploading('photo');
      setUploadError(null);
      try {
        if (res.cropped && res.file && res.file.size > 0) {
          const asset = await uploadOptimizedMedia(res.file, {
            folder: 'shared_album_cover',
            preset: 'photo',
          });
          if (asset?.url) {
            setDraftCoverFocusX(res.focusX);
            setDraftCoverFocusY(res.focusY);
            await updateSettings({
              sharedAlbumCoverPhotoUrl: asset.url,
              sharedAlbumCoverFocusX: res.focusX,
              sharedAlbumCoverFocusY: res.focusY,
            });
            setUploadSuccess('Capa recortada e atualizada com sucesso!');
          }
        } else {
          setDraftCoverFocusX(res.focusX);
          setDraftCoverFocusY(res.focusY);
          await updateSettings({
            sharedAlbumCoverFocusX: res.focusX,
            sharedAlbumCoverFocusY: res.focusY,
          });
          setUploadSuccess('Enquadramento da capa atualizado!');
        }
      } catch (err: any) {
        setUploadError(formatExactError(err, 'Erro ao atualizar recorte da capa.'));
      } finally {
        setCoverMediaUploading(null);
      }
    }
  };

  const handleDeleteItem = async (item: SharedAlbumItem) => {
    setDeletingItemId(item.id);
    setUploadError(null);
    try {
      await removeSharedAlbumItem(item.id);
      if (editingItemId === item.id) {
        setEditingItemId(null);
      }
      setUploadSuccess('Mídia removida do álbum.');
    } catch (err: any) {
      setUploadError(formatExactError(err, 'Erro ao remover mídia do álbum.'));
    } finally {
      setDeletingItemId(null);
    }
  };

  const handleShareLink = async () => {
    const shareUrl = `${window.location.origin}/album-compartilhado`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Álbum Compartilhado — Laianny & João',
          text: 'Compartilhe e baixe fotos e vídeos das celebrações de Laianny & João!',
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fallback to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 3000);
    } catch (err: any) {
      setUploadError(formatExactError(err, 'Não foi possível copiar o link.'));
    }
  };

  const handleDownloadSingle = async (item: SharedAlbumItem) => {
    const safeUrl = normalizeGitHubUploadsUrl(item.url);
    if (!safeUrl) return;
    try {
      const response = await fetch(safeUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      const ext = item.mediaType === 'video' ? 'mp4' : 'jpg';
      a.download = `laianny-joao-${item.category}-${item.id.slice(-6)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    } catch (err: any) {
      setUploadError(formatExactError(err, 'Erro ao baixar arquivo individual.'));
    }
  };

  const handleDownloadAllZip = async () => {
    if (filteredItems.length === 0 || downloadingZip) return;
    setDownloadingZip(true);
    setUploadError(null);
    setZipProgress(`Preparando 0 de ${filteredItems.length}...`);

    try {
      const zip = new JSZip();
      for (let i = 0; i < filteredItems.length; i++) {
        const item = filteredItems[i];
        setZipProgress(`Compactando ${i + 1} de ${filteredItems.length}...`);
        const safeUrl = normalizeGitHubUploadsUrl(item.url);
        if (!safeUrl) continue;
        try {
          const resp = await fetch(safeUrl);
          if (!resp.ok) continue;
          const blob = await resp.blob();
          const ext = item.mediaType === 'video' ? 'mp4' : 'jpg';
          const cleanCat = CATEGORY_LABELS[item.category] || item.category;
          const slug = item.guestName?.trim()
            ? item.guestName
                .trim()
                .replace(/[^a-zA-Z0-9_-]/g, '_')
                .slice(0, 24)
            : 'registro';
          zip.file(`${cleanCat}/${String(i + 1).padStart(3, '0')}-${slug}.${ext}`, blob);
        } catch {
          // Skip unreadable item
        }
      }

      setZipProgress('Gerando .zip...');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const dlUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `album-compartilhado-${activeFilter === 'all' ? 'completo' : activeFilter}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(dlUrl), 6000);
    } catch (err: any) {
      setUploadError(formatExactError(err, 'Erro ao gerar pacote .zip.'));
    } finally {
      setDownloadingZip(false);
      setZipProgress(null);
    }
  };

  const activeLightboxItem =
    lightboxIdx !== null ? filteredItems[lightboxIdx] || null : null;

  const shouldShowUploadForm =
    uploadPanelOpen || (!sharedAlbumLoading && orderedItems.length === 0);

  return (
    <div className="min-h-screen bg-[#faf8f4] text-[#1b3022]">
      {/* 1. CAPA EDITORIAL EM TELA CHEIA (CELULAR, TABLET E PC) — SEM BOTÕES, SEM EFEITO ESCURO */}
      <section
        ref={coverSectionRef}
        className="relative w-full h-[100svh] min-h-[560px] flex flex-col justify-end overflow-hidden bg-[#1b271e]"
      >
        {/* Camada de Mídia em tela cheia (Photo | Video | Híbrido) */}
        <div className="absolute inset-0 z-0 overflow-hidden bg-[#1b271e]">
          {coverMode !== 'photo' && (
            <video
              ref={coverVideoRef}
              key={coverVideoSrc}
              src={coverVideoSrc}
              poster={coverPhotoSrc}
              autoPlay
              loop
              muted
              playsInline
              disablePictureInPicture
              disableRemotePlayback
              preload="metadata"
              onCanPlay={() => setCoverVideoReady(true)}
              style={{ objectPosition: `${draftCoverFocusX}% ${draftCoverFocusY}%` }}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
                coverMode === 'video' || (showHybridVideo && coverVideoReady) ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
          {coverMode !== 'video' && (
            <img
              src={coverPhotoSrc}
              alt="Laianny & João — Álbum Compartilhado"
              referrerPolicy="no-referrer"
              style={{ objectPosition: `${draftCoverFocusX}% ${draftCoverFocusY}%` }}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 select-none ${
                coverMode === 'hybrid' && showHybridVideo && coverVideoReady ? 'opacity-0' : 'opacity-100'
              }`}
            />
          )}
        </div>

        {/* Assinatura Editorial minimalista no rodapé da capa + seta de rolagem */}
        <div className="relative z-10 w-full px-6 sm:px-10 pb-8 sm:pb-12 pt-28 flex flex-col items-center text-center gap-3 pointer-events-none">
          <p className="font-serif text-[11px] sm:text-xs uppercase tracking-[0.34em] text-white/95 drop-shadow-[0_1px_8px_rgba(0,0,0,0.45)]">
            Laianny &amp; João
          </p>
          <h1 className="font-display text-4xl sm:text-6xl md:text-7xl font-light tracking-[-0.01em] text-white leading-[0.98] drop-shadow-[0_2px_14px_rgba(0,0,0,0.42)] pointer-events-auto">
            <EditableElement
              id="shared_album_title"
              field="sharedAlbumTitle"
              defaultContent="Álbum Compartilhado"
              className="text-center text-white"
            />
          </h1>
          <button
            type="button"
            onClick={() =>
              galleryBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            aria-label="Ver galeria"
            className="mt-3 pointer-events-auto text-white/90 hover:text-white transition-transform hover:translate-y-0.5 cursor-pointer drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]"
          >
            <ChevronDown className="w-6 h-6 stroke-[1.5]" />
          </button>
        </div>
      </section>

      {/* 2. BARRA EDITORIAL DE AÇÕES E CATEGORIAS (Abaixo da capa, sem botões sobre a foto) */}
      <div
        ref={galleryBarRef}
        className="w-full bg-[#faf8f4] border-b border-[#1b3022]/10 scroll-mt-16"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-10">
          {/* Linha superior: Retorno · Título & Contagem · Ações limpas */}
          <div className="py-5 sm:py-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-[#1b3022]/8">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-1.5 text-[11px] font-serif uppercase tracking-[0.2em] text-[#1b3022]/65 hover:text-[#1b3022] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 stroke-[1.5]" />
                <span>Início</span>
              </button>
              <span aria-hidden="true" className="text-[#1b3022]/20 text-xs">
                /
              </span>
              <span className="font-serif text-sm sm:text-base text-[#1b3022] tracking-[0.02em]">
                Galeria dos Convidados
              </span>
              <span aria-hidden="true" className="text-[#1b3022]/25 text-xs">
                ·
              </span>
              <span className="font-serif text-xs text-[#1b3022]/55 tabular-nums tracking-[0.06em]">
                {filteredItems.length} {filteredItems.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <button
                type="button"
                onClick={handleOpenUploadComposer}
                className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-[#1b3022] hover:bg-[#132319] text-[#fdfaf6] text-xs font-serif font-semibold uppercase tracking-[0.16em] shadow-md hover:shadow-lg transition-all cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#dfccb7] stroke-[1.9]" />
                <span>Enviar fotos e vídeos</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareLink()}
                className="inline-flex items-center gap-1.5 pb-1 border-b border-transparent hover:border-[#1b3022]/40 text-[11px] font-serif uppercase tracking-[0.18em] text-[#1b3022]/75 hover:text-[#1b3022] transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 stroke-[1.5]" />
                )}
                <span>{copiedLink ? 'Copiado' : 'Compartilhar'}</span>
              </button>

              {filteredItems.length > 0 && (
                <button
                  type="button"
                  disabled={downloadingZip}
                  onClick={() => void handleDownloadAllZip()}
                  className="inline-flex items-center gap-1.5 pb-1 border-b border-transparent hover:border-[#1b3022]/40 text-[11px] font-serif uppercase tracking-[0.18em] text-[#1b3022]/75 hover:text-[#1b3022] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {downloadingZip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9b7a3c]" />
                  ) : (
                    <Download className="w-3.5 h-3.5 stroke-[1.5]" />
                  )}
                  <span>{zipProgress || 'Baixar tudo'}</span>
                </button>
              )}

              {isAdminUser && (
                <button
                  type="button"
                  onClick={() => setCoverPosOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 pb-1 border-b text-[11px] font-serif uppercase tracking-[0.18em] transition-colors cursor-pointer ${
                    coverPosOpen
                      ? 'border-[#9b7a3c] text-[#9b7a3c] font-semibold'
                      : 'border-transparent text-[#1b3022]/70 hover:text-[#1b3022] hover:border-[#1b3022]/40'
                  }`}
                >
                  <SettingsIcon className="w-3.5 h-3.5 stroke-[1.5]" />
                  <span>Posição da capa</span>
                </button>
              )}
            </div>
          </div>

          {/* Linha de categorias em abas sublinhadas (zero pílulas) */}
          <div className="flex items-center justify-between gap-4 overflow-x-auto no-scrollbar">
            <nav
              aria-label="Filtrar por celebração"
              className="flex items-center gap-6 sm:gap-8"
            >
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'casamento', label: 'Casamento' },
                  { id: 'cha_panela', label: 'Chá de panela' },
                  { id: 'lingerie', label: 'Lingerie' },
                ] as const
              ).map((tab) => {
                const isActive = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id)}
                    className={`relative py-3.5 font-serif text-[11px] uppercase tracking-[0.2em] whitespace-nowrap transition-colors cursor-pointer ${
                      isActive
                        ? 'text-[#1b3022] font-semibold'
                        : 'text-[#1b3022]/50 hover:text-[#1b3022]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {isActive && (
                      <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#1b3022]" />
                    )}
                  </button>
                );
              })}
            </nav>

            {isAdminUser && isVisualEditing && (
              <span className="hidden sm:inline font-serif text-[11px] uppercase tracking-[0.16em] text-[#9b7a3c] whitespace-nowrap">
                Modo edição ativo
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. PAINEL EDITORIAL DE EDIÇÃO / POSIÇÃO DA CAPA (Somente Admin) */}
      {isAdminUser && (isVisualEditing || coverPosOpen) && (
        <div className="w-full bg-[#f3efe7] border-b border-[#1b3022]/10">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-10 py-4 space-y-4 text-xs font-serif">
            {isVisualEditing && (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="uppercase tracking-[0.18em] text-[10px] font-semibold text-[#9b7a3c]">
                    Capa
                  </span>
                  {(
                    [
                      { id: 'photo', label: 'Foto', Icon: ImageIcon },
                      { id: 'video', label: 'Vídeo', Icon: Film },
                      { id: 'hybrid', label: 'Híbrido', Icon: Layers },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => void updateSettings({ sharedAlbumCoverMode: id })}
                      className={`inline-flex items-center gap-1.5 pb-0.5 border-b text-[11px] uppercase tracking-[0.14em] cursor-pointer transition-colors ${
                        coverMode === id
                          ? 'border-[#1b3022] text-[#1b3022] font-semibold'
                          : 'border-transparent text-[#1b3022]/60 hover:text-[#1b3022]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#1b3022] hover:text-[#9b7a3c] cursor-pointer transition-colors">
                    {coverMediaUploading === 'photo' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-[#9b7a3c]" />
                    )}
                    <span>Trocar foto capa</span>
                    <input
                      type="file"
                      accept={ALL_PHOTO_ACCEPT}
                      className="sr-only"
                      onChange={(e) => void handleCoverMediaUpload(e, 'photo')}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={coverMediaUploading === 'photo'}
                    onClick={openCropForCover}
                    className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#1b3022] hover:text-[#9b7a3c] cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <Crop className="w-3.5 h-3.5 text-[#9b7a3c]" />
                    <span>Recortar foto capa</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCoverPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#1b3022] hover:text-[#9b7a3c] cursor-pointer transition-colors"
                  >
                    <Images className="w-3.5 h-3.5 text-[#9b7a3c]" />
                    <span>Escolher do álbum do casal</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#1b3022] hover:text-[#9b7a3c] cursor-pointer transition-colors">
                    {coverMediaUploading === 'video' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Film className="w-3.5 h-3.5 text-[#9b7a3c]" />
                    )}
                    <span>Trocar vídeo capa</span>
                    <input
                      type="file"
                      accept="video/*,.mp4,.mov,.webm,.m4v,.mkv,.ogv"
                      className="sr-only"
                      onChange={(e) => void handleCoverMediaUpload(e, 'video')}
                    />
                  </label>

                  {coverMode === 'hybrid' && (
                    <label className="inline-flex items-center gap-2 text-[11px] text-[#1b3022]/80">
                      <span className="uppercase tracking-[0.14em]">Transição (s)</span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={coverDurationSec}
                        onChange={(e) =>
                          void updateSettings({
                            sharedAlbumCoverDurationSec: Math.min(
                              60,
                              Math.max(1, Number(e.target.value) || 5)
                            ),
                          })
                        }
                        className="w-14 bg-white/80 border-b border-[#1b3022]/30 px-2 py-0.5 text-center text-[#1b3022] tabular-nums focus:outline-none focus:border-[#9b7a3c]"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* Controle direto de posição (X / Y) da capa na própria página */}
            <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-8 pt-1 border-t border-[#1b3022]/10">
              <div className="flex items-center justify-between md:justify-start gap-3 shrink-0">
                <span className="uppercase tracking-[0.18em] text-[10px] font-semibold text-[#9b7a3c]">
                  Posição da capa
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftCoverFocusX(50);
                    setDraftCoverFocusY(50);
                    persistCoverFocus(50, 50, true);
                  }}
                  className="text-[11px] underline underline-offset-4 text-[#1b3022]/75 hover:text-[#1b3022] cursor-pointer"
                >
                  Centralizar (50% / 50%)
                </button>
              </div>

              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex items-center gap-3 text-[11px] text-[#1b3022]/85">
                  <span className="w-20 shrink-0 uppercase tracking-[0.12em]">Horizontal</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draftCoverFocusX}
                    onChange={(e) => {
                      const nextX = Number(e.target.value);
                      setDraftCoverFocusX(nextX);
                      persistCoverFocus(nextX, draftCoverFocusY);
                    }}
                    onPointerUp={() => persistCoverFocus(draftCoverFocusX, draftCoverFocusY, true)}
                    className="flex-1 accent-[#1b3022] cursor-pointer"
                  />
                  <span className="w-9 text-right tabular-nums">{draftCoverFocusX}%</span>
                </label>
                <label className="flex items-center gap-3 text-[11px] text-[#1b3022]/85">
                  <span className="w-20 shrink-0 uppercase tracking-[0.12em]">Vertical</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draftCoverFocusY}
                    onChange={(e) => {
                      const nextY = Number(e.target.value);
                      setDraftCoverFocusY(nextY);
                      persistCoverFocus(draftCoverFocusX, nextY);
                    }}
                    onPointerUp={() => persistCoverFocus(draftCoverFocusX, draftCoverFocusY, true)}
                    className="flex-1 accent-[#1b3022] cursor-pointer"
                  />
                  <span className="w-9 text-right tabular-nums">{draftCoverFocusY}%</span>
                </label>
              </div>

              {coverPosOpen && !isVisualEditing && (
                <button
                  type="button"
                  onClick={() => setCoverPosOpen(false)}
                  className="self-end md:self-auto text-[11px] uppercase tracking-[0.14em] text-[#1b3022]/60 hover:text-[#1b3022] cursor-pointer"
                >
                  Fechar
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. ÁREA PRINCIPAL EDITORIAL */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-8 lg:px-10 py-8 sm:py-12 space-y-8">
        {/* Alertas discretos fora do formulário quando fechado */}
        {!shouldShowUploadForm && (uploadError || uploadSuccess) && (
          <div className="space-y-2">
            {uploadError && (
              <div className="border-l-2 border-rose-600 bg-rose-50/70 px-4 py-2.5 flex items-start justify-between gap-3 text-xs font-serif text-rose-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{uploadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadError(null)}
                  className="text-rose-600 hover:text-rose-900 cursor-pointer"
                  aria-label="Fechar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {uploadSuccess && (
              <div className="border-l-2 border-emerald-700 bg-emerald-50/70 px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-serif text-emerald-900">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0 text-emerald-700" />
                  <span>{uploadSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadSuccess(null)}
                  className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
                  aria-label="Fechar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Compositor Editorial de Upload (Aberto ao clicar em "Enviar fotos" ou quando galeria está vazia) */}
        {shouldShowUploadForm && (
          <form
            ref={uploadPanelRef}
            id="enviar-midia-album"
            onSubmit={handleSaveBatch}
            className="bg-white border-y border-[#1b3022]/12 px-5 sm:px-8 py-7 sm:py-9 space-y-6 scroll-mt-20"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="font-serif text-[10px] uppercase tracking-[0.26em] text-[#9b7a3c]">
                  Contribuir
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-light text-[#1b3022]">
                  Enviar Fotos ou Vídeos
                </h2>
                <p className="text-xs font-serif text-[#1b3022]/60">
                  Aceita HEIC, JPG, PNG, GIF, WEBP e vídeos leves com otimização automática.
                </p>
              </div>
              {orderedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setUploadPanelOpen(false)}
                  aria-label="Fechar formulário de envio"
                  className="p-1.5 text-[#1b3022]/50 hover:text-[#1b3022] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5 stroke-[1.5]" />
                </button>
              )}
            </div>

            {uploadError && (
              <div className="border-l-2 border-rose-600 bg-rose-50/70 px-4 py-2.5 flex items-start gap-2.5 text-xs font-serif text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span className="leading-relaxed">{uploadError}</span>
              </div>
            )}

            {uploadSuccess && (
              <div className="border-l-2 border-emerald-700 bg-emerald-50/70 px-4 py-2.5 flex items-center gap-2.5 text-xs font-serif text-emerald-900">
                <Check className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>{uploadSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-1.5">
                <label className="font-serif text-[10px] uppercase tracking-[0.2em] text-[#1b3022]/70 block">
                  Seu nome (opcional)
                </label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Ex: Maria Clara"
                  className="w-full bg-transparent border-b border-[#1b3022]/25 py-2 text-sm font-serif text-[#1b3022] placeholder:text-[#1b3022]/35 focus:outline-none focus:border-[#1b3022]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-serif text-[10px] uppercase tracking-[0.2em] text-[#1b3022]/70 block">
                  Momento
                </label>
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value as SharedAlbumCategory)}
                  className="w-full bg-transparent border-b border-[#1b3022]/25 py-2 text-sm font-serif text-[#1b3022] focus:outline-none focus:border-[#1b3022] cursor-pointer"
                >
                  <option value="casamento">Casamento</option>
                  <option value="cha_panela">Chá de panela</option>
                  <option value="lingerie">Lingerie</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-serif text-[10px] uppercase tracking-[0.2em] text-[#1b3022]/70 block">
                  Legenda (opcional)
                </label>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Uma lembrança desse momento..."
                  className="w-full bg-transparent border-b border-[#1b3022]/25 py-2 text-sm font-serif text-[#1b3022] placeholder:text-[#1b3022]/35 focus:outline-none focus:border-[#1b3022]"
                />
              </div>
            </div>

            {/* Padrão de proporção e enquadramento das fotos enviadas */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1 border-t border-[#1b3022]/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-serif text-[10px] uppercase tracking-[0.18em] text-[#1b3022]/65 mr-1">
                  Formato:
                </span>
                {(['original', '1/1', '4/5', '16/9'] as SharedAlbumAspectRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => {
                      setDefaultUploadAspect(ratio);
                      setStagedFiles((prev) =>
                        prev.map((st) =>
                          st.mediaType === 'image' ? { ...st, aspectRatio: ratio } : st
                        )
                      );
                    }}
                    className={`px-2.5 py-1 text-[10px] font-serif uppercase tracking-[0.12em] border cursor-pointer transition-colors ${
                      defaultUploadAspect === ratio
                        ? 'bg-[#1b3022] text-white border-[#1b3022]'
                        : 'bg-transparent text-[#1b3022]/75 border-[#1b3022]/20 hover:border-[#1b3022]'
                    }`}
                  >
                    {ASPECT_PRESET_LABELS[ratio]}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-serif text-[10px] uppercase tracking-[0.18em] text-[#1b3022]/65 mr-1">
                  Foco:
                </span>
                {FOCAL_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDefaultUploadFocus(preset.value);
                      setDefaultUploadFocusCoords({ fx: preset.fx, fy: preset.fy });
                      setStagedFiles((prev) =>
                        prev.map((st) =>
                          st.mediaType === 'image'
                            ? {
                                ...st,
                                objectPosition: preset.value,
                                focusX: preset.fx,
                                focusY: preset.fy,
                              }
                            : st
                        )
                      );
                    }}
                    className={`px-2.5 py-1 text-[10px] font-serif uppercase tracking-[0.12em] border cursor-pointer transition-colors ${
                      defaultUploadFocus === preset.value
                        ? 'bg-[#dfccb7] text-[#1b3022] border-[#9b7a3c]/60 font-semibold'
                        : 'bg-transparent text-[#1b3022]/75 border-[#1b3022]/20 hover:border-[#1b3022]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <label className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#1b3022]/30 hover:border-[#1b3022] text-[11px] font-serif uppercase tracking-[0.2em] text-[#1b3022] cursor-pointer transition-colors">
                {preparingFiles ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 stroke-[1.5]" />
                )}
                <span>{preparingFiles ? 'Preparando prévias...' : 'Selecionar arquivos'}</span>
                <input
                  type="file"
                  multiple
                  accept={ALL_MEDIA_ACCEPT}
                  disabled={preparingFiles || Boolean(uploadProgress)}
                  onChange={handleFilesSelected}
                  className="sr-only"
                />
              </label>

              {stagedFiles.some((st) => st.mediaType === 'image') && !uploadProgress && (
                <button
                  type="button"
                  onClick={() => openCropForStaged()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#9b7a3c]/60 text-[#1b3022] hover:bg-[#dfccb7]/30 text-[11px] font-serif uppercase tracking-[0.16em] cursor-pointer transition-colors"
                >
                  <Crop className="w-3.5 h-3.5 text-[#9b7a3c]" />
                  <span>Recortar / Enquadrar</span>
                </button>
              )}

              {stagedFiles.length > 0 && (
                <button
                  type="submit"
                  disabled={Boolean(uploadProgress)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#1b3022] hover:bg-[#132319] text-white text-[11px] font-serif uppercase tracking-[0.2em] cursor-pointer transition-colors disabled:opacity-60"
                >
                  {uploadProgress ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />
                      <span className="tabular-nums">
                        Enviando {uploadProgress.current}/{uploadProgress.total} ({uploadProgress.percent}%)
                      </span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#C5A059]" />
                      <span className="tabular-nums">
                        Publicar ({stagedFiles.length})
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>

            {uploadProgress && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-serif text-[#1b3022]/75">
                  <span>{uploadProgress.stage}</span>
                  <span className="tabular-nums">{uploadProgress.percent}%</span>
                </div>
                <div className="w-full h-[2px] bg-[#eeede7] overflow-hidden">
                  <div
                    className="h-full bg-[#1b3022] transition-all duration-300"
                    style={{ width: `${uploadProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {stagedFiles.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-2 pt-2">
                {stagedFiles.map((st) => (
                  <div
                    key={st.id}
                    className="relative aspect-square rounded-none overflow-hidden bg-[#eeede7] group/staged"
                  >
                    {st.mediaType === 'video' ? (
                      <video src={st.previewUrl} className="w-full h-full object-cover" muted />
                    ) : (
                      <img
                        src={st.previewUrl}
                        alt={st.file.name}
                        style={{ objectPosition: st.objectPosition }}
                        className="w-full h-full object-cover"
                      />
                    )}
                    {st.mediaType === 'image' && !uploadProgress && (
                      <button
                        type="button"
                        onClick={() => openCropForStaged(st)}
                        title="Recortar e enquadrar esta foto"
                        className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-black/70 hover:bg-[#1b3022] text-white text-[9px] font-serif uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Crop className="w-2.5 h-2.5 text-[#dfccb7]" />
                        <span>{ASPECT_PRESET_LABELS[st.aspectRatio]}</span>
                      </button>
                    )}
                    {!uploadProgress && (
                      <button
                        type="button"
                        onClick={() =>
                          setStagedFiles((prev) => prev.filter((item) => item.id !== st.id))
                        }
                        aria-label="Remover prévia"
                        className="absolute top-1 right-1 w-5 h-5 bg-black/70 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </form>
        )}

        {/* Erros de Leitura Firestore */}
        {sharedAlbumError && (
          <div className="border-l-2 border-rose-600 bg-rose-50/70 px-4 py-3 flex items-center justify-between gap-3 text-xs font-serif text-rose-800">
            <span>{sharedAlbumError}</span>
            <button
              type="button"
              onClick={() => void reloadSharedAlbum()}
              className="px-4 py-1.5 bg-rose-700 text-white uppercase tracking-[0.14em] text-[10px] cursor-pointer"
            >
              Recarregar
            </button>
          </div>
        )}

        {/* 5. GALERIA EDITORIAL EM MASONRY (Sem bordas, cantos retos, proporção natural) */}
        {sharedAlbumLoading && filteredItems.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-xs font-serif text-[#1b3022]/65 tracking-[0.14em] uppercase">
            <Loader2 className="w-5 h-5 animate-spin stroke-[1.5]" />
            <span>Carregando galeria...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-20 px-6 text-center space-y-2 border-t border-[#1b3022]/10">
            <p className="font-display text-2xl font-light text-[#1b3022]">
              Nenhum registro nesta categoria ainda.
            </p>
            <p className="font-serif text-xs text-[#1b3022]/60">
              Use o formulário acima para compartilhar o primeiro momento.
            </p>
          </div>
        ) : (
          <div className="columns-2 md:columns-3 lg:columns-4 gap-2 sm:gap-3">
            {filteredItems.map((item, idx) => {
              const safeUrl = normalizeGitHubUploadsUrl(item.url);
              const trimmedAuthor = item.guestName?.trim() || '';
              const trimmedCaption = item.caption?.trim() || '';
              const isEditingThis = isAdminUser && isVisualEditing && editingItemId === item.id;
              const globalIdx = orderedItems.findIndex((o) => o.id === item.id);

              return (
                <figure
                  key={item.id}
                  className="break-inside-avoid mb-2 sm:mb-3 group flex flex-col"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setLightboxIdx(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setLightboxIdx(idx);
                      }
                    }}
                    className="relative bg-[#eeede7] overflow-hidden cursor-pointer rounded-none"
                  >
                    {item.mediaType === 'video' ? (
                      <div className="relative w-full aspect-[4/5] bg-[#1b271e] flex items-center justify-center overflow-hidden">
                        {item.posterUrl ? (
                          <img
                            src={normalizeGitHubUploadsUrl(item.posterUrl)}
                            alt={trimmedCaption || `Vídeo de ${CATEGORY_LABELS[item.category] || 'Casamento'}`}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-2 text-white/75">
                            <Film className="w-7 h-7 stroke-[1.4]" />
                            <span className="font-serif text-[11px] uppercase tracking-[0.18em]">
                              Vídeo
                            </span>
                          </div>
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 m-auto w-11 h-11 rounded-full bg-black/55 text-white flex items-center justify-center shadow-md"
                        >
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        </span>
                      </div>
                    ) : (
                      (() => {
                        const aspectClass = getItemAspectClass(item.aspectRatio);
                        const objPos = getItemObjectPosition(item);
                        return (
                          <div className={aspectClass ? `w-full overflow-hidden ${aspectClass}` : 'w-full'}>
                            <img
                              src={safeUrl}
                              alt={trimmedCaption || `Momento de ${CATEGORY_LABELS[item.category] || 'Casamento'}`}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              style={objPos ? { objectPosition: objPos } : undefined}
                              className={`w-full block group-hover:scale-[1.015] transition-transform duration-500 ease-out ${
                                aspectClass ? 'h-full object-cover' : 'h-auto'
                              }`}
                            />
                          </div>
                        );
                      })()
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDownloadSingle(item);
                      }}
                      title="Baixar arquivo"
                      aria-label="Baixar arquivo"
                      className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/55 hover:bg-[#1b3022] text-white flex items-center justify-center cursor-pointer transition-opacity opacity-85 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <Download className="w-3.5 h-3.5 stroke-[1.6]" />
                    </button>
                  </div>

                  {/* Legenda editorial discreta abaixo da foto (sem caixa) */}
                  {(trimmedAuthor || trimmedCaption || (isAdminUser && isVisualEditing)) && (
                    <figcaption className="pt-2 pb-1 space-y-1.5">
                      {!isEditingThis ? (
                        <>
                          {(trimmedCaption || trimmedAuthor) && (
                            <div className="flex items-baseline justify-between gap-2 text-[11px] font-serif leading-snug">
                              <span className="text-[#1b3022]/85">
                                {trimmedCaption || CATEGORY_LABELS[item.category] || 'Casamento'}
                              </span>
                              {trimmedAuthor && (
                                <span className="text-[#1b3022]/50 shrink-0 truncate max-w-[45%]">
                                  {trimmedAuthor}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Ações Diretas de Reordenação & Edição (Admin em modo edição) */}
                          {isAdminUser && isVisualEditing && (
                            <div className="pt-1.5 border-t border-[#1b3022]/10 space-y-1.5">
                              <div className="flex items-center justify-between gap-1 text-[10px] font-serif text-[#1b3022]/75">
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={isReordering || globalIdx <= 0}
                                    onClick={() => void handleReorderToIndex(item.id, 0)}
                                    title="Mover para o início (#1)"
                                    aria-label="Mover para o início"
                                    className="p-1 hover:text-[#9b7a3c] disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <ChevronsLeft className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isReordering || globalIdx <= 0}
                                    onClick={() => void handleReorderToIndex(item.id, globalIdx - 1)}
                                    title="Voltar 1 posição"
                                    aria-label="Voltar 1 posição"
                                    className="p-1 hover:text-[#9b7a3c] disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <select
                                  aria-label="Posição no álbum compartilhado"
                                  disabled={isReordering}
                                  value={globalIdx >= 0 ? globalIdx : 0}
                                  onChange={(e) =>
                                    void handleReorderToIndex(item.id, Number(e.target.value))
                                  }
                                  className="bg-transparent border-b border-[#1b3022]/25 px-1 py-0.5 text-[10px] font-mono text-[#1b3022] tabular-nums cursor-pointer focus:outline-none"
                                >
                                  {orderedItems.map((_, posIdx) => (
                                    <option key={posIdx} value={posIdx}>
                                      #{posIdx + 1}
                                    </option>
                                  ))}
                                </select>

                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={isReordering || globalIdx >= orderedItems.length - 1}
                                    onClick={() => void handleReorderToIndex(item.id, globalIdx + 1)}
                                    title="Avançar 1 posição"
                                    aria-label="Avançar 1 posição"
                                    className="p-1 hover:text-[#9b7a3c] disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isReordering || globalIdx >= orderedItems.length - 1}
                                    onClick={() =>
                                      void handleReorderToIndex(item.id, orderedItems.length - 1)
                                    }
                                    title="Mover para o final"
                                    aria-label="Mover para o final"
                                    className="p-1 hover:text-[#9b7a3c] disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <ChevronsRight className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 text-[10px] font-serif uppercase tracking-[0.14em]">
                                <button
                                  type="button"
                                  onClick={() => handleStartInlineEdit(item)}
                                  className="inline-flex items-center gap-1 text-[#1b3022]/75 hover:text-[#1b3022] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3 text-[#9b7a3c]" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingItemId === item.id}
                                  onClick={() => void handleDeleteItem(item)}
                                  className="inline-flex items-center gap-1 text-rose-700/80 hover:text-rose-800 cursor-pointer disabled:opacity-40"
                                >
                                  {deletingItemId === item.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3 h-3" />
                                  )}
                                  <span>Excluir</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="space-y-2 bg-white border border-[#1b3022]/15 p-2.5">
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as SharedAlbumCategory)}
                            className="w-full bg-transparent border-b border-[#1b3022]/20 py-1 text-[11px] font-serif text-[#1b3022]"
                          >
                            <option value="casamento">Casamento</option>
                            <option value="cha_panela">Chá de panela</option>
                            <option value="lingerie">Lingerie</option>
                          </select>
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={editGuestName}
                              onChange={(e) => setEditGuestName(e.target.value)}
                              placeholder="Autor (vazio p/ ocultar)"
                              className="w-full bg-transparent border-b border-[#1b3022]/20 py-1 text-[11px] font-serif text-[#1b3022]"
                            />
                            {editGuestName && (
                              <button
                                type="button"
                                title="Ocultar autor"
                                onClick={() => setEditGuestName('')}
                                className="p-1 text-[#1b3022]/60 hover:text-[#1b3022] cursor-pointer shrink-0"
                              >
                                <EyeOff className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={editCaption}
                            onChange={(e) => setEditCaption(e.target.value)}
                            placeholder="Legenda (opcional)"
                            className="w-full bg-transparent border-b border-[#1b3022]/20 py-1 text-[11px] font-serif text-[#1b3022]"
                          />
                          {item.mediaType === 'image' && (
                            <div className="space-y-1.5 pt-1 border-t border-[#1b3022]/10">
                              <div className="flex flex-wrap items-center gap-1">
                                {(['original', '1/1', '4/5', '16/9'] as SharedAlbumAspectRatio[]).map(
                                  (ratio) => (
                                    <button
                                      key={ratio}
                                      type="button"
                                      onClick={() => setEditAspectRatio(ratio)}
                                      className={`px-1.5 py-0.5 text-[9px] font-serif uppercase border cursor-pointer ${
                                        editAspectRatio === ratio
                                          ? 'bg-[#1b3022] text-white border-[#1b3022]'
                                          : 'bg-transparent text-[#1b3022]/75 border-[#1b3022]/20'
                                      }`}
                                    >
                                      {ASPECT_PRESET_LABELS[ratio]}
                                    </button>
                                  )
                                )}
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <div className="flex items-center gap-1">
                                  {FOCAL_PRESETS.map((preset) => (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      onClick={() => {
                                        setEditObjectPosition(preset.value);
                                        setEditFocusX(preset.fx);
                                        setEditFocusY(preset.fy);
                                      }}
                                      className={`px-1.5 py-0.5 text-[9px] font-serif uppercase border cursor-pointer ${
                                        editObjectPosition === preset.value
                                          ? 'bg-[#dfccb7] text-[#1b3022] border-[#9b7a3c]/60 font-semibold'
                                          : 'bg-transparent text-[#1b3022]/75 border-[#1b3022]/20'
                                      }`}
                                    >
                                      {preset.label}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openCropForExistingItem(item)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[9px] font-serif uppercase border border-[#9b7a3c]/60 text-[#1b3022] hover:bg-[#dfccb7]/40 cursor-pointer"
                                >
                                  <Crop className="w-2.5 h-2.5 text-[#9b7a3c]" />
                                  <span>Recortar</span>
                                </button>
                              </div>
                            </div>
                          )}
                          <div className="flex items-center justify-end gap-3 pt-1 text-[10px] font-serif uppercase tracking-[0.14em]">
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="text-[#1b3022]/60 hover:text-[#1b3022] cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={savingEditId === item.id}
                              onClick={() => void handleSaveInlineEdit(item)}
                              className="inline-flex items-center gap-1 text-[#1b3022] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {savingEditId === item.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>Salvar</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </figcaption>
                  )}
                </figure>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. LIGHTBOX EDITORIAL EM TELA CHEIA */}
      {activeLightboxItem &&
        lightboxIdx !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setLightboxIdx(null)}
            className="fixed inset-0 z-[9995] bg-[#0f100e]/95 flex flex-col items-center justify-center p-4"
          >
            <div className="fixed top-4 inset-x-6 flex items-center justify-between z-[9997] text-white/85">
              <span className="font-serif text-[11px] uppercase tracking-[0.2em] tabular-nums">
                {lightboxIdx + 1} / {filteredItems.length}
              </span>
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDownloadSingle(activeLightboxItem);
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-serif uppercase tracking-[0.18em] text-white/85 hover:text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 stroke-[1.5]" />
                  <span>Baixar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-serif uppercase tracking-[0.18em] text-white/85 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4 stroke-[1.5]" />
                  <span className="hidden sm:inline">Fechar</span>
                </button>
              </div>
            </div>

            {filteredItems.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIdx((prev) =>
                      prev === null ? 0 : (prev - 1 + filteredItems.length) % filteredItems.length
                    );
                  }}
                  aria-label="Anterior"
                  className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 w-10 h-10 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6 stroke-[1.3]" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxIdx((prev) =>
                      prev === null ? 0 : (prev + 1) % filteredItems.length
                    );
                  }}
                  aria-label="Próxima"
                  className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 w-10 h-10 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6 stroke-[1.3]" />
                </button>
              </>
            )}

            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-5xl max-h-[82vh] flex flex-col items-center gap-3"
            >
              {activeLightboxItem.mediaType === 'video' ? (
                <video
                  src={normalizeGitHubUploadsUrl(activeLightboxItem.url)}
                  controls
                  autoPlay
                  className="max-h-[75vh] max-w-[92vw] rounded-none"
                />
              ) : (
                <img
                  src={normalizeGitHubUploadsUrl(activeLightboxItem.url)}
                  alt={activeLightboxItem.caption || 'Foto compartilhada'}
                  referrerPolicy="no-referrer"
                  className="max-h-[75vh] max-w-[92vw] object-contain rounded-none"
                />
              )}
              <div className="text-center text-white/80 font-serif text-xs space-y-0.5 tracking-[0.04em]">
                <p>
                  {CATEGORY_LABELS[activeLightboxItem.category] || 'Casamento'}
                  {activeLightboxItem.guestName?.trim()
                    ? ` · ${activeLightboxItem.guestName.trim()}`
                    : ''}
                </p>
                {activeLightboxItem.caption?.trim() && (
                  <p className="italic text-white/65">{activeLightboxItem.caption.trim()}</p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Botão flutuante fixo no celular para facilitar envio de fotos/vídeos (não colide com play/pause na direita) */}
      {!shouldShowUploadForm && (
        <button
          type="button"
          onClick={handleOpenUploadComposer}
          aria-label="Enviar fotos e vídeos"
          className="md:hidden fixed bottom-5 left-4 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1b3022] hover:bg-[#132319] text-[#fdfaf6] text-[11px] font-serif font-semibold uppercase tracking-[0.14em] shadow-lg cursor-pointer"
        >
          <Camera className="w-4 h-4 text-[#dfccb7]" />
          <span>Enviar fotos</span>
        </button>
      )}

      {/* Modal client-side de Recorte e Enquadramento (.jpg <= 1600px) */}
      <PhotoCropModal
        isOpen={Boolean(cropContext)}
        items={cropContext?.items || []}
        forceJpeg={true}
        defaultAspect={cropContext?.mode === 'cover' ? '16/9' : 'original'}
        onCancel={() => setCropContext(null)}
        onComplete={(results) => void handleCropComplete(results)}
      />

      {/* Seletor direto de foto do Álbum do Casal para a capa */}
      <CoupleAlbumPickerModal
        isOpen={coverPickerOpen}
        title="Escolher capa do Álbum Compartilhado"
        currentUrl={settings.sharedAlbumCoverPhotoUrl}
        onSelect={(url) => {
          void updateSettings({ sharedAlbumCoverPhotoUrl: url });
          setUploadSuccess('Capa atualizada com foto do Álbum do Casal!');
        }}
        onClose={() => setCoverPickerOpen(false)}
      />

      {/* Botão flutuante discreto de Edição Direta para Admin autenticado */}
      {isAdminUser && (
        <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVisualEditing(!isVisualEditing)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-[10px] font-serif uppercase tracking-[0.18em] shadow-md transition-colors cursor-pointer ${
              isVisualEditing
                ? 'bg-[#9b7a3c] text-white'
                : 'bg-[#1b3022] text-white hover:bg-[#132319]'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{isVisualEditing ? 'Concluir edição' : 'Editar página'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveAdminTab('album_compartilhado');
              setIsAdminPanelOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#faf8f4] text-[#1b3022] border border-[#1b3022]/25 hover:border-[#9b7a3c] text-[10px] font-serif uppercase tracking-[0.18em] shadow-md transition-colors cursor-pointer"
          >
            <SettingsIcon className="w-3.5 h-3.5 text-[#9b7a3c]" />
            <span className="hidden sm:inline">Painel Álbum</span>
          </button>
        </div>
      )}
    </div>
  );
}
