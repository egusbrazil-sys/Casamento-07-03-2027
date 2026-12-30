import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, Lock, LogOut, Settings as SettingsIcon, Music, Gift as GiftIcon,
  Users, Check, Trash2, Plus, Edit2, AlertCircle, Sparkles, MessageSquare, Save, ExternalLink, Copy, Image,
  Clock, MapPin, DollarSign, Heart, ChevronUp, ChevronDown, ChevronsUp, ChevronsDown, GripVertical, Loader2, Video,
  Monitor, Tablet, Smartphone, Search, Maximize2, Minimize2, ArrowLeft, Mail, RefreshCw, Camera, Volume2,
  Download, Shield, GitBranch, FileArchive, CheckSquare, Square, Phone, Briefcase, UserCheck, UserX, Calendar, MessageCircle, Crop, Eye, EyeOff, Images
} from 'lucide-react';
import JSZip from 'jszip';
import {
  Gift,
  Song,
  AlbumItem,
  AlbumLayoutPreset,
  RSVP,
  RsvpEventType,
  SharedAlbumCategory,
  SharedAlbumItem,
  Supplier,
  WhitelistGuestCategory,
  WhitelistGuestProfile,
  Settings,
  DEFAULT_SETTINGS,
  DEFAULT_HERO_GOLDEN_HOUR_URL,
  DEFAULT_PLAYLIST_VIDEO_URL,
  DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL,
  DEFAULT_CHA_LINGERIE_BRIDE_PHOTO_URL,
  compareNumericOrder,
  dedupeAlbumItems,
  dedupeGifts,
  isVideoMediaUrl,
  normalizeGitHubUploadsUrl,
  resolveSafeAlbumMediaUrl,
  sortSharedAlbumItems,
  seedChaPanelaGiftsBatch,
  firebaseAuth,
  isFirebaseEnabled,
} from '../lib/db';
import {
  OFFICIAL_WEDDING_SITE_URL,
  buildRsvpReminderWhatsAppMessage,
  extractGuestNamesFromRsvp,
  formatWhatsAppUrl,
  isTestJaciariaName,
  matchNameAgainstWhitelist,
  normalizeNameString,
} from '../utils/whitelist';
import {
  ALL_PHOTO_ACCEPT,
  ALL_MEDIA_ACCEPT,
  uploadOptimizedMedia,
  uploadSharedAlbumMedia,
  compressImageFile,
  fetchMediaBlobForCrop,
  isCompressedMp4OrValidVideo,
  isBrowserRenderableDataUrl,
  formatByteSavings,
  formatFileSize,
  normalizeExternalMediaUrl,
  isLikelyVideoFile,
  isUploadReauthError,
  generateStablePreviewDataUrl,
  prepareImageFileForPreviewAndCrop,
  resolvePhotoExtensionFromMimeOrUrl,
  isHeicFile,
  normalizeInputImageForBrowser,
  readFileAsDataUrl,
  type OptimizationPreset,
} from '../lib/mediaUpload';
import {
  EXTENDED_GIFTS,
  GIFT_SUGGESTIONS,
  GiftSuggestion,
  findRecoveredGiftImage,
  isKnownStaleGiftImageUrl,
  canonicalGiftImageUrl,
} from '../data/gifts';
import { CHA_PANELA_50_GIFTS } from '../data/chaPanelaGifts';
import { ALBUM_LAYOUT_OPTIONS, DEFAULT_ALBUM_ITEMS } from '../data/album';
import AlbumLayoutSelector from './AlbumLayoutSelector';
import PhotoCropModal, { CropOutputResult, CropQueueItem } from './PhotoCropModal';
import CoupleAlbumPickerModal from './CoupleAlbumPickerModal';
import heroSunFallback from '../assets/images/hero-couple.webp';
import coupleFavorite from '../assets/images/couple-favorite.webp';

function distributePreviewColumns<T>(items: T[], cols: number): T[][] {
  const safeCols = Math.max(1, cols);
  const columns: T[][] = Array.from({ length: safeCols }, () => []);
  items.forEach((item, idx) => {
    columns[idx % safeCols].push(item);
  });
  return columns;
}

function AdminAlbumThumb({
  item,
  alt,
  onRequestFix,
}: {
  item: AlbumItem;
  alt?: string;
  onRequestFix?: () => void;
}) {
  const isVid = item.mediaType === 'video' || isVideoMediaUrl(item.url);
  const safeUrl = React.useMemo(
    () => resolveSafeAlbumMediaUrl(item.url, item.id, isVid ? 'video' : 'image'),
    [item.url, item.id, isVid]
  );
  const safePoster = React.useMemo(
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

  const [retryCount, setRetryCount] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [failed, setFailed] = useState(false);
  const retryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setFailed(false);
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

  if (isVid) {
    return (
      <video
        src={safeUrl}
        poster={safePoster || undefined}
        muted
        playsInline
        controls
        preload="metadata"
        className="w-full h-full object-cover object-center block"
      />
    );
  }

  const displayUrl =
    reloadNonce > 0 && safeUrl && !safeUrl.startsWith('blob:') && !safeUrl.startsWith('data:')
      ? `${safeUrl}${safeUrl.includes('?') ? '&' : '?'}_r=${reloadNonce}`
      : safeUrl;

  if (failed || !displayUrl) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#ede6d9] to-[#dcd1be] flex flex-col items-center justify-center gap-1.5 p-3 text-center">
        <span className="font-serif text-[11px] font-bold text-[#1b3022]">
          Foto indisponível neste link
        </span>
        <span className="text-[10px] text-[#1b3022]/70 line-clamp-1">
          {item.caption || 'Troque o arquivo ou recarregue'}
        </span>
        <div className="flex items-center gap-1.5 mt-0.5">
          {Boolean(safeUrl) && !safeUrl.startsWith('blob:') && !safeUrl.startsWith('data:') && (
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setRetryCount(0);
                setReloadNonce((n) => n + 1);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white text-[#1b3022] text-[10px] font-bold border border-[#1b3022]/20 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Recarregar</span>
            </button>
          )}
          {onRequestFix && (
            <button
              type="button"
              onClick={onRequestFix}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1b3022] text-white text-[10px] font-bold cursor-pointer"
            >
              <Edit2 className="w-3 h-3" />
              <span>Substituir</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <img
      src={displayUrl}
      alt={alt ?? item.caption ?? ''}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      style={{ objectPosition: `${item.focusX ?? 50}% ${item.focusY ?? 25}%` }}
      onError={() => {
        if (!safeUrl || safeUrl.startsWith('blob:') || safeUrl.startsWith('data:')) {
          setFailed(true);
          return;
        }
        if (retryCount < 2) {
          const next = retryCount + 1;
          setRetryCount(next);
          if (retryTimerRef.current !== null) {
            window.clearTimeout(retryTimerRef.current);
          }
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            setReloadNonce((n) => n + 1);
          }, next === 1 ? 650 : 1800);
        } else {
          setFailed(true);
        }
      }}
      className="w-full h-full object-cover pointer-events-none"
    />
  );
}

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AdminPanel({ isOpen, onClose }: AdminPanelProps) {
  const { 
    settings, updateSettings,
    gifts, giftsInitialized, giftsLoading, giftsError, reloadGifts, addOrUpdateGift, removeGift, reorderGifts, rescuePreviousGiftsNow,
    songs, addOrUpdateSong, removeSong,
    albumItems, albumLoading, albumError, reloadAlbum, addOrUpdateAlbumItem, addAlbumItemsBatch, reorderAlbumItems, removeAlbumItem, removeAlbumItemsBatch,
    rsvps, rsvpsChaPanela, rsvpsChaLingerie, rsvpsLoading, rsvpsError, reloadRsvps, removeRSVP, submitRSVP, updateRSVPItem,
    sharedAlbumItems, addSharedAlbumItem, updateSharedAlbumItem, reorderSharedAlbumItems, removeSharedAlbumItem,
    suppliers, addOrUpdateSupplier, removeSupplier,
    messages, removeMessage, toggleMessageApproval,
    whitelist, whitelistProfiles, updateWhitelist,
    addWhitelistEntry, removeWhitelistEntry, renameWhitelistEntry, updateWhitelistGuestProfile, syncPresetGuestsNow, rescueAttendanceAndWhitelist,
    whitelistChaPanela, whitelistChaPanelaProfiles,
    whitelistChaLingerie, whitelistChaLingerieProfiles,
    updateEventWhitelist, addEventWhitelistEntry, removeEventWhitelistEntry, renameEventWhitelistEntry, updateEventWhitelistGuestProfile, copyWeddingWhitelistToChaPanela,
    currentUser, isAdminUser, isUnverifiedAdminEmail,
    syncStatus, syncError, clearSyncError,
    githubStatus, githubSyncStatus, githubSyncMessage, lastGitHubCommit, syncSiteToGitHub,
    logout, loginWithGoogle, loginManual,
    sendAdminVerificationEmail, refreshAuthUser, reauthenticateAdmin,
    isVisualEditing, setIsVisualEditing,
    visualPreviewViewport, setVisualPreviewViewport, isVisualPreviewFrame,
    activeAdminTab: activeTab, setActiveAdminTab: setActiveTab,
    editingGiftTrigger
  } = useApp();

  const [editingGiftId, setEditingGiftId] = useState<string | null>(null);
  const [showGiftForm, setShowGiftForm] = useState(false);
  const [isSavingGift, setIsSavingGift] = useState(false);
  const [isPreparingGiftMedia, setIsPreparingGiftMedia] = useState(false);
  const [isPreparingAlbumMedia, setIsPreparingAlbumMedia] = useState<{ done: number; total: number } | null>(null);
  const lastHandledGiftTriggerRef = useRef<string | null>(null);
  const [pendingGiftCover, setPendingGiftCover] = useState<{
    file: File;
    previewUrl: string;
    objectUrl?: string;
    mediaType: 'image' | 'video';
  } | null>(null);
  const [giftCropSession, setGiftCropSession] = useState<{
    mode: 'gift-form' | 'saved-gift';
    queue: CropQueueItem[];
    targetGift?: Gift;
  } | null>(null);
  const [showGiftSuggestions, setShowGiftSuggestions] = useState(false);
  const [giftSearch, setGiftSearch] = useState('');
  const [rsvpSearch, setRsvpSearch] = useState('');
  const [failedAdminGiftImgs, setFailedAdminGiftImgs] = useState<Record<string, boolean>>({});
  const [deletingGiftIds, setDeletingGiftIds] = useState<Record<string, boolean>>({});
  const [deletingAlbumIds, setDeletingAlbumIds] = useState<Record<string, boolean>>({});
  const [draftGiftOrderIds, setDraftGiftOrderIds] = useState<string[] | null>(null);
  const draftGiftOrderIdsRef = useRef<string[] | null>(null);
  const giftOrderDebounceRef = useRef<number | null>(null);
  const [isSavingGiftOrder, setIsSavingGiftOrder] = useState(false);
  const [giftPositionDrafts, setGiftPositionDrafts] = useState<Record<string, string>>({});
  const [draggedGiftId, setDraggedGiftId] = useState<string | null>(null);

  // Google Product Image Search states inside Gift Form
  const [photoSearchQuery, setPhotoSearchQuery] = useState('');
  const [photoSearchResults, setPhotoSearchResults] = useState<Array<{ url: string; thumbUrl: string; title: string }>>([]);
  const [photoSearchLoading, setPhotoSearchLoading] = useState(false);
  const [photoSearchError, setPhotoSearchError] = useState<string | null>(null);
  const [selectedSearchThumbUrl, setSelectedSearchThumbUrl] = useState<string>('');

  const [rescuingAttendance, setRescuingAttendance] = useState(false);
  const [migratingLegacyPhotos, setMigratingLegacyPhotos] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [seedingPanelaGifts, setSeedingPanelaGifts] = useState(false);
  const [coupleAlbumPickerTarget, setCoupleAlbumPickerTarget] = useState<{
    title: string;
    currentUrl?: string;
    onSelect: (url: string) => void;
  } | null>(null);

  const openCoupleAlbumPicker = (
    title: string,
    currentUrl: string | undefined,
    onSelect: (url: string) => void
  ) => {
    setCoupleAlbumPickerTarget({ title, currentUrl, onSelect });
  };

  const renderPickFromCoupleAlbumButton = (
    title: string,
    currentUrl: string | undefined,
    onSelect: (url: string) => void,
    compact = false
  ) => (
    <button
      type="button"
      onClick={() => openCoupleAlbumPicker(title, currentUrl, onSelect)}
      className={
        compact
          ? 'inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#dfccb7]/45 hover:bg-[#dfccb7] text-[#1b3022] text-[10px] font-semibold cursor-pointer transition-colors'
          : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#dfccb7]/45 hover:bg-[#dfccb7] border border-[#9b7a3c]/40 text-[#1b3022] text-[11px] font-semibold cursor-pointer transition-colors'
      }
      title="Escolher uma foto já salva no Álbum do Casal sem reenviar"
    >
      <Images className={compact ? 'w-3 h-3 text-[#1b3022]' : 'w-3.5 h-3.5 text-[#1b3022]'} />
      <span>Escolher do álbum do casal</span>
    </button>
  );

  const handleSeedChaPanela50Gifts = async () => {
    if (seedingPanelaGifts) return;
    setSeedingPanelaGifts(true);
    try {
      const result = await seedChaPanelaGiftsBatch(CHA_PANELA_50_GIFTS);
      await reloadGifts();
      if (result.created === 0 && result.updated === 0) {
        showFeedback(
          'info',
          `Todos os ${CHA_PANELA_50_GIFTS.length} presentes do Chá de Panela já estão cadastrados e atualizados (nenhum duplicado).`
        );
      } else {
        showFeedback(
          'success',
          `${result.created} novo(s) e ${result.updated} atualizado(s) com nomes curtos e fotos claras/minimalistas (${result.skipped} já atualizados).`
        );
      }
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao popular presentes do Chá de Panela.');
    } finally {
      setSeedingPanelaGifts(false);
    }
  };

  // Real viewport preview state during direct visual editing
  const [fitViewportPreview, setFitViewportPreview] = useState(true);
  const [windowWidth, setWindowWidth] = useState<number>(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  const [windowHeight, setWindowHeight] = useState<number>(() => (typeof window !== 'undefined' ? window.innerHeight : 800));

  useEffect(() => {
    const onResize = () => {
      setWindowWidth(window.innerWidth);
      setWindowHeight(window.innerHeight);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Inline UI feedback & confirmation (never uses window.alert / window.confirm)
  const [panelFeedback, setPanelFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
    requiresReauth?: boolean;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ key: string; message: string; onConfirm: () => Promise<void> } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Heavy 4K / Multi-GB Media Upload Progress
  const [mediaUploadState, setMediaUploadState] = useState<{
    label: string;
    percent: number;
    loadedBytes: number;
    totalBytes: number;
    stage?: string;
  } | null>(null);
  const mediaUploadAbortRef = useRef<AbortController | null>(null);

  // Couple Album Manager State
  const albumFormRef = useRef<HTMLFormElement | null>(null);
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [albumFormUrl, setAlbumFormUrl] = useState('');
  const [albumFormPosterUrl, setAlbumFormPosterUrl] = useState('');
  const [albumFormPendingFile, setAlbumFormPendingFile] = useState<File | null>(null);
  const [albumFormPendingObjectUrl, setAlbumFormPendingObjectUrl] = useState('');
  const [albumFormPreviewUrl, setAlbumFormPreviewUrl] = useState('');

  // Shared Album Admin Manager State
  const [editingSharedAlbumId, setEditingSharedAlbumId] = useState<string | null>(null);
  const [editSharedGuestName, setEditSharedGuestName] = useState('');
  const [editSharedCaption, setEditSharedCaption] = useState('');
  const [editSharedCategory, setEditSharedCategory] = useState<SharedAlbumCategory>('casamento');
  const [adminSharedUploadCategory, setAdminSharedUploadCategory] = useState<SharedAlbumCategory>('casamento');
  const [adminSharedUploadGuestName, setAdminSharedUploadGuestName] = useState('');
  const [adminSharedUploadCaption, setAdminSharedUploadCaption] = useState('');
  const [isUploadingAdminShared, setIsUploadingAdminShared] = useState(false);
  const [isSavingAlbumForm, setIsSavingAlbumForm] = useState(false);
  const [albumFormType, setAlbumFormType] = useState<'image' | 'video'>('image');
  const [albumFormCaption, setAlbumFormCaption] = useState('');
  const [albumFormFocusX, setAlbumFormFocusX] = useState<number | undefined>(undefined);
  const [albumFormFocusY, setAlbumFormFocusY] = useState<number | undefined>(undefined);
  const [stagedAlbumFiles, setStagedAlbumFiles] = useState<
    Array<{
      id: string;
      file: File;
      previewUrl: string;
      objectUrl?: string;
      mediaType: 'image' | 'video';
      caption: string;
      focusX?: number;
      focusY?: number;
      cropped?: boolean;
    }>
  >([]);
  const uploadStagedBatchRef = useRef<
    ((overrideBatch?: typeof stagedAlbumFiles) => Promise<void>) | null
  >(null);
  const [albumCropSession, setAlbumCropSession] = useState<{
    mode: 'batch-add' | 're-crop-staged' | 'edit-form-replace' | 'saved-item';
    queue: CropQueueItem[];
    passthroughVideos: File[];
    baseCaption?: string;
    stagedId?: string;
    savedItem?: AlbumItem;
  } | null>(null);
  const stagedPreviewUrlsRef = useRef<Set<string>>(new Set());
  const registerManagedObjectUrl = useCallback((file: File): string => {
    try {
      const objUrl = URL.createObjectURL(file);
      stagedPreviewUrlsRef.current.add(objUrl);
      return objUrl;
    } catch {
      return '';
    }
  }, []);
  const revokeManagedObjectUrl = useCallback((url?: string | null) => {
    if (!url || !url.startsWith('blob:')) return;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
    stagedPreviewUrlsRef.current.delete(url);
  }, []);
  const [stagedPreviewViewport, setStagedPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [batchAlbumUploadState, setBatchAlbumUploadState] = useState<{
    current: number;
    total: number;
    percent: number;
    loadedBytes: number;
    totalBytes: number;
    currentFileName: string;
    phase: 'optimizing' | 'uploading' | 'saving';
    stage?: string;
  } | null>(null);
  const batchUploadAbortRef = useRef<AbortController | null>(null);
  const [selectedAlbumIds, setSelectedAlbumIds] = useState<Record<string, boolean>>({});
  const [isDeletingAlbumBatch, setIsDeletingAlbumBatch] = useState(false);
  const [albumZipProgress, setAlbumZipProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [downloadingAlbumId, setDownloadingAlbumId] = useState<string | null>(null);
  const [rescuingGifts, setRescuingGifts] = useState(false);
  const [downloadingGiftId, setDownloadingGiftId] = useState<string | null>(null);
  const [giftZipProgress, setGiftZipProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [draftAlbumOrderIds, setDraftAlbumOrderIds] = useState<string[] | null>(null);
  const draftAlbumOrderIdsRef = useRef<string[] | null>(null);
  const albumOrderSeqRef = useRef<number>(0);
  const [draggedAlbumId, setDraggedAlbumId] = useState<string | null>(null);
  const [isSavingAlbumOrder, setIsSavingAlbumOrder] = useState(false);
  const [isImportingDefaultAlbum, setIsImportingDefaultAlbum] = useState(false);
  const albumOrderDebounceRef = useRef<number | null>(null);

  const [draftSharedAlbumOrderIds, setDraftSharedAlbumOrderIds] = useState<string[] | null>(null);
  const draftSharedAlbumOrderIdsRef = useRef<string[] | null>(null);
  const sharedAlbumOrderSeqRef = useRef<number>(0);
  const [draggedSharedAlbumId, setDraggedSharedAlbumId] = useState<string | null>(null);
  const [isSavingSharedAlbumOrder, setIsSavingSharedAlbumOrder] = useState(false);
  const albumItemsLiveRef = useRef<AlbumItem[]>(albumItems);
  const sharedAlbumItemsLiveRef = useRef<SharedAlbumItem[]>(sharedAlbumItems);

  useEffect(() => {
    albumItemsLiveRef.current = albumItems;
  }, [albumItems]);

  useEffect(() => {
    sharedAlbumItemsLiveRef.current = sharedAlbumItems;
  }, [sharedAlbumItems]);

  useEffect(() => {
    draftGiftOrderIdsRef.current = draftGiftOrderIds;
  }, [draftGiftOrderIds]);

  useEffect(() => {
    draftAlbumOrderIdsRef.current = draftAlbumOrderIds;
  }, [draftAlbumOrderIds]);

  useEffect(() => {
    draftSharedAlbumOrderIdsRef.current = draftSharedAlbumOrderIds;
  }, [draftSharedAlbumOrderIds]);

  useEffect(() => {
    return () => {
      stagedPreviewUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      stagedPreviewUrlsRef.current.clear();
      if (albumOrderDebounceRef.current) {
        window.clearTimeout(albumOrderDebounceRef.current);
      }
      if (giftOrderDebounceRef.current) {
        window.clearTimeout(giftOrderDebounceRef.current);
      }
    };
  }, []);

  const feedbackTimeoutRef = useRef<number | null>(null);

  const showFeedback = useCallback(
    (type: 'success' | 'error' | 'info', message: string, durationMs = 4500, requiresReauth = false) => {
      if (feedbackTimeoutRef.current) {
        window.clearTimeout(feedbackTimeoutRef.current);
        feedbackTimeoutRef.current = null;
      }
      setPanelFeedback({ type, message, requiresReauth });
      if (durationMs > 0) {
        feedbackTimeoutRef.current = window.setTimeout(() => {
          feedbackTimeoutRef.current = null;
          setPanelFeedback((prev) => (prev?.message === message ? null : prev));
        }, durationMs);
      }
    },
    []
  );

  // New gift form
  const [newGift, setNewGift] = useState<Partial<Gift>>({ 
    title: '', 
    description: '',
    value: 100, 
    coverUrl: '', 
    link: '', 
    qrCode: '', 
    paymentMessage: '',
    totalShares: 0,
    availableShares: 0,
    quantity: 1,
    pixLink: '',
  });

  const combinedGifts = React.useMemo(() => {
    const hiddenSet = new Set<string>(
      Array.isArray(settings.hiddenDefaultGiftIds) ? settings.hiddenDefaultGiftIds : []
    );
    const savedOrderIds = Array.isArray(settings.giftOrderIds) ? settings.giftOrderIds : [];
    const orderRankMap = new Map<string, number>(savedOrderIds.map((id, idx) => [id, idx]));

    if (gifts.length === 0 && !giftsInitialized) {
      return EXTENDED_GIFTS.filter((g) => !hiddenSet.has(g.id))
        .map((g, idx) => ({
          id: g.id,
          title: g.name || '',
          description: '',
          value: g.price || 0,
          coverUrl: g.image || '',
          link: '',
          qrCode: '',
          paymentMessage: '',
          totalShares: 0,
          availableShares: 0,
          quantity: 1,
          pixLink: '',
          order: orderRankMap.has(g.id) ? orderRankMap.get(g.id)! : idx,
        }))
        .sort(compareNumericOrder);
    }

    const usedUrls = new Set<string>(
      gifts
        .map((g) => canonicalGiftImageUrl(g.coverUrl))
        .filter((u) => Boolean(u) && !isKnownStaleGiftImageUrl(u))
    );

    const seenManualIds = new Set<string>();
    const resolvedGifts: Gift[] = [];

    gifts.forEach((g, idx) => {
      if (hiddenSet.has(g.id)) {
        return;
      }
      if (seenManualIds.has(g.id)) {
        return;
      }

      const rawUrl = (g.coverUrl || '').trim();
      let nextCover = rawUrl;
      if (isKnownStaleGiftImageUrl(rawUrl)) {
        const recovered = findRecoveredGiftImage(g.id, g.title, usedUrls);
        if (recovered) {
          usedUrls.add(canonicalGiftImageUrl(recovered));
          nextCover = recovered;
        } else {
          nextCover = '';
        }
      } else if (rawUrl) {
        usedUrls.add(canonicalGiftImageUrl(rawUrl));
      }

      seenManualIds.add(g.id);
      resolvedGifts.push({
        ...g,
        coverUrl: nextCover,
        order: Number.isFinite(Number(g.order)) ? Number(g.order) : idx,
      });
    });

    return dedupeGifts(resolvedGifts).sort((a, b) => {
      const ordDiff = compareNumericOrder(a, b);
      if (ordDiff !== 0) return ordDiff;
      const rankA = orderRankMap.has(a.id) ? orderRankMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const rankB = orderRankMap.has(b.id) ? orderRankMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
      return rankA - rankB;
    });
  }, [gifts, giftsInitialized, settings.hiddenDefaultGiftIds, settings.giftOrderIds]);

  const orderedAdminGifts = React.useMemo(() => {
    if (!draftGiftOrderIds || draftGiftOrderIds.length === 0) {
      return combinedGifts;
    }
    const byId = new Map<string, Gift>(combinedGifts.map((g): [string, Gift] => [g.id, g as Gift]));
    const ordered: Gift[] = [];
    const seen = new Set<string>();
    for (const id of draftGiftOrderIds) {
      const match = byId.get(id);
      if (match && !seen.has(id)) {
        ordered.push(match);
        seen.add(id);
      }
    }
    for (const g of combinedGifts) {
      if (!seen.has(g.id)) {
        ordered.push(g);
        seen.add(g.id);
      }
    }
    return ordered;
  }, [combinedGifts, draftGiftOrderIds]);

  const hasUnsavedGiftOrder = React.useMemo(() => {
    if (!draftGiftOrderIds) return false;
    if (orderedAdminGifts.length !== combinedGifts.length) return true;
    return orderedAdminGifts.some((g, idx) => combinedGifts[idx]?.id !== g.id);
  }, [draftGiftOrderIds, orderedAdminGifts, combinedGifts]);

  // Restore open Gift Form draft if mobile OS evicted tab during camera/gallery picker
  const giftDraftRestoredRef = useRef(false);
  useEffect(() => {
    if (giftDraftRestoredRef.current || typeof window === 'undefined') return;
    giftDraftRestoredRef.current = true;
    try {
      const rawDraft = window.sessionStorage.getItem('wedding_admin_gift_draft_v1');
      if (!rawDraft) return;
      const parsed = JSON.parse(rawDraft) as {
        showGiftForm?: boolean;
        editingGiftId?: string | null;
        newGift?: Partial<Gift>;
        photoSearchQuery?: string;
      } | null;
      if (parsed?.showGiftForm && parsed.newGift) {
        setEditingGiftId(parsed.editingGiftId ?? null);
        setNewGift(parsed.newGift);
        if (typeof parsed.photoSearchQuery === 'string') {
          setPhotoSearchQuery(parsed.photoSearchQuery);
        }
        setShowGiftForm(true);
      }
    } catch {
      // ignore malformed draft
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (showGiftForm) {
        window.sessionStorage.setItem(
          'wedding_admin_gift_draft_v1',
          JSON.stringify({
            showGiftForm: true,
            editingGiftId,
            newGift,
            photoSearchQuery,
          })
        );
      } else {
        window.sessionStorage.removeItem('wedding_admin_gift_draft_v1');
      }
    } catch {
      // ignore storage quota errors
    }
  }, [showGiftForm, editingGiftId, newGift, photoSearchQuery]);

  // Handle direct gift editing trigger from layout without clobbering active edits on Firestore snapshot updates
  useEffect(() => {
    if (!editingGiftTrigger) {
      lastHandledGiftTriggerRef.current = null;
      return;
    }
    if (lastHandledGiftTriggerRef.current === editingGiftTrigger) {
      return;
    }
    const giftToEdit = combinedGifts.find((g) => g.id === editingGiftTrigger);
    if (giftToEdit) {
      lastHandledGiftTriggerRef.current = editingGiftTrigger;
      setPendingGiftCover(null);
      setNewGift(giftToEdit);
      setPhotoSearchQuery(giftToEdit.title || '');
      setPhotoSearchResults([]);
      setPhotoSearchError(null);
      setSelectedSearchThumbUrl('');
      setEditingGiftId(giftToEdit.id);
      setShowGiftForm(true);
    }
  }, [editingGiftTrigger, combinedGifts]);

  const handleSearchProductPhotos = async (customQuery?: string) => {
    const q = (customQuery !== undefined ? customQuery : (photoSearchQuery || newGift.title || '')).trim();
    if (!q) {
      setPhotoSearchError('Digite o nome do produto para buscar a foto.');
      return;
    }
    setPhotoSearchQuery(q);
    setPhotoSearchLoading(true);
    setPhotoSearchError(null);
    try {
      const res = await fetch(`/api/search-images?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        setPhotoSearchError(data?.error || 'Não foi possível pesquisar fotos agora.');
        setPhotoSearchResults([]);
      } else {
        const list = Array.isArray(data?.images) ? data.images : [];
        setPhotoSearchResults(list);
        if (list.length === 0) {
          setPhotoSearchError('Nenhuma foto encontrada para esse termo. Tente outro nome.');
        }
      }
    } catch {
      setPhotoSearchError('Erro de conexão ao buscar fotos do produto.');
    } finally {
      setPhotoSearchLoading(false);
    }
  };

  const handleUseGiftSuggestion = (sug: GiftSuggestion) => {
    setEditingGiftId(null);
    setPendingGiftCover(null);
    setNewGift({
      title: sug.title,
      description: '',
      value: sug.value,
      coverUrl: sug.coverUrl,
      link: '',
      qrCode: '',
      paymentMessage: sug.paymentMessage || '',
      totalShares: sug.totalShares || 0,
      availableShares: sug.totalShares || 0,
      quantity: 1,
      pixLink: '',
    });
    setPhotoSearchQuery(sug.title);
    setPhotoSearchResults([]);
    setPhotoSearchError(null);
    setSelectedSearchThumbUrl('');
    setShowGiftForm(true);
  };

  // Auth Form states (Email + Password enabled directly)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [autoRemoveArtworkBg, setAutoRemoveArtworkBg] = useState(true);
  const [removingArtworkBg, setRemovingArtworkBg] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  // Form states for general settings + immediate auto-save tracking
  const [formSettings, setFormSettings] = useState<Settings>(settings);
  const dirtyPatchRef = useRef<Partial<Settings>>({});
  const autoSaveTimerRef = useRef<number | null>(null);
  const [savedSettingsSuccess, setSavedSettingsSuccess] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [infinitePayStatus, setInfinitePayStatus] = useState<{
    configured: boolean;
    hasApiKey: boolean;
    hasServerHandle: boolean;
    defaultApiUrl: string;
  }>({
    configured: false,
    hasApiKey: false,
    hasServerHandle: false,
    defaultApiUrl: 'https://api.checkout.infinitepay.io/links',
  });

  // Merge incoming real-time Firestore updates without clobbering unsaved keystrokes
  useEffect(() => {
    setFormSettings({ ...settings, ...dirtyPatchRef.current });
  }, [settings]);

  // Sync form settings and check payment API status when panel opens
  useEffect(() => {
    if (isOpen) {
      setFormSettings({ ...settings, ...dirtyPatchRef.current });
      fetch('/api/infinitepay/status')
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (data) setInfinitePayStatus(data);
        })
        .catch(() => {});
    }
  }, [isOpen]);

  const flushPendingSettings = useCallback(async () => {
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const patch = { ...dirtyPatchRef.current };
    const keys = Object.keys(patch) as Array<keyof Settings>;
    if (keys.length === 0) return;

    try {
      await updateSettings(patch);
      const nextDirty: Partial<Settings> = { ...dirtyPatchRef.current };
      keys.forEach((key) => {
        if (JSON.stringify(nextDirty[key]) === JSON.stringify(patch[key])) {
          delete nextDirty[key];
        }
      });
      dirtyPatchRef.current = nextDirty;
      setSavedSettingsSuccess(true);
      window.setTimeout(() => setSavedSettingsSuccess(false), 2500);
    } catch (err: any) {
      dirtyPatchRef.current = { ...patch, ...dirtyPatchRef.current };
      showFeedback('error', err?.message || 'Erro ao salvar alterações no banco de dados.', 8000);
    }
  }, [updateSettings, showFeedback]);

  // Helper for every settings input: updates UI immediately and auto-saves to Firestore
  const handleSettingChange = useCallback(
    (patch: Partial<Settings>, immediate = false) => {
      clearSyncError();
      const normalizedPatch: Partial<Settings> = { ...patch };
      const MEDIA_URL_FIELDS: Array<keyof Settings> = [
        'heroImage', 'invitationImageUrl', 'invitationPhotoUrl', 'eventIllustrationUrl',
        'scheduleCouplePhotoUrl', 'countdownImage', 'dressCodeLooksImage', 'dressCodeColorsImage',
        'thankYouImage', 'coverLetterMediaUrl', 'playlistVideoUrl',
        'playlistCover1', 'playlistCover2', 'playlistCover3', 'playlistCover4', 'playlistCover5',
        'chaPanelaArtworkUrl', 'chaPanelaCouplePhotoUrl', 'chaLingerieBridePhotoUrl',
      ];
      MEDIA_URL_FIELDS.forEach((field) => {
        if (typeof normalizedPatch[field] === 'string' && String(normalizedPatch[field]).includes('drive.google.com')) {
          (normalizedPatch as Record<string, unknown>)[field] = normalizeExternalMediaUrl(String(normalizedPatch[field]));
        }
      });

      setFormSettings((prev) => ({ ...prev, ...normalizedPatch }));
      dirtyPatchRef.current = { ...dirtyPatchRef.current, ...normalizedPatch };

      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }

      if (immediate) {
        void flushPendingSettings();
      } else {
        autoSaveTimerRef.current = window.setTimeout(() => {
          void flushPendingSettings();
        }, 1500);
      }
    },
    [clearSyncError, flushPendingSettings]
  );

  // Flush pending auto-saves on unmount if any keys remain dirty
  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      if (Object.keys(dirtyPatchRef.current).length > 0) {
        const pending = { ...dirtyPatchRef.current };
        dirtyPatchRef.current = {};
        void updateSettings(pending).catch(() => {});
      }
    };
  }, [updateSettings]);

  // New/Edit song form
  const [editingSongId, setEditingSongId] = useState<string | null>(null);
  const [newSong, setNewSong] = useState<Partial<Song>>({ title: '', artist: '', spotifyUri: '', coverUrl: '', audioUrl: '', chorusStart: 0 });

  // RSVP manual form & suppliers & whitelist editing state
  const [editingRSVPId, setEditingRSVPId] = useState<string | null>(null);
  const [manualGuestType, setManualGuestType] = useState<WhitelistGuestCategory>('adult');
  const [manualCompanionsText, setManualCompanionsText] = useState('');
  const [newRSVP, setNewRSVP] = useState<Partial<RSVP>>({
    nome: '',
    ira: 'SIM',
    adultos: 1,
    criancas: 0,
    telefone: '',
    observacoes: ''
  });
  const [activeRsvpEvent, setActiveRsvpEvent] = useState<RsvpEventType>('casamento');
  const [rsvpSubView, setRsvpSubView] = useState<'todos' | 'confirmados' | 'nao_confirmados' | 'fornecedores'>('todos');
  const [rsvpDeadlineDraft, setRsvpDeadlineDraft] = useState<string>(
    () => settings.rsvpDeadline || DEFAULT_SETTINGS.rsvpDeadline || '07 de fevereiro de 2027'
  );
  const [savingDeadline, setSavingDeadline] = useState(false);
  const [showMessagePreview, setShowMessagePreview] = useState(false);

  // Suppliers manual form state
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [newSupplierForm, setNewSupplierForm] = useState<{ nome: string; profissao: string; telefone: string }>({
    nome: '',
    profissao: '',
    telefone: '',
  });
  const [savingSupplier, setSavingSupplier] = useState(false);

  // Interactive Whitelist add/edit/phone drafts
  const [newWhitelistName, setNewWhitelistName] = useState('');
  const [newWhitelistCategory, setNewWhitelistCategory] = useState<WhitelistGuestCategory>('adult');
  const [newWhitelistPhone, setNewWhitelistPhone] = useState('');
  const [whitelistPhoneDrafts, setWhitelistPhoneDrafts] = useState<Record<string, string>>({});
  const [editingWhitelistNameKey, setEditingWhitelistNameKey] = useState<string | null>(null);
  const [editingWhitelistNameValue, setEditingWhitelistNameValue] = useState('');
  const [showBulkWhitelistTextarea, setShowBulkWhitelistTextarea] = useState(false);
  const [phoneInputHints, setPhoneInputHints] = useState<Record<string, string>>({});
  const whitelistPhoneInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Message reply states
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});

  // Whitelist raw input state (one name per line)
  const [whitelistInput, setWhitelistInput] = useState(whitelist.join('\n'));
  const [savedWhitelistSuccess, setSavedWhitelistSuccess] = useState(false);

  // Per-event Whitelist (Chá de Panela & Chá de Lingerie) local states
  const [eventWhitelistNameDraft, setEventWhitelistNameDraft] = useState('');
  const [eventWhitelistCategoryDraft, setEventWhitelistCategoryDraft] = useState<WhitelistGuestCategory>('adult');
  const [eventWhitelistPhoneDraft, setEventWhitelistPhoneDraft] = useState('');
  const [eventPanelaBulkInput, setEventPanelaBulkInput] = useState('');
  const [eventLingerieBulkInput, setEventLingerieBulkInput] = useState('');
  const [showEventBulkTextarea, setShowEventBulkTextarea] = useState(false);
  const [editingEventWlKey, setEditingEventWlKey] = useState<string | null>(null);
  const [editingEventWlVal, setEditingEventWlVal] = useState('');
  const [eventPhoneDrafts, setEventPhoneDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setWhitelistInput(whitelist.join('\n'));
  }, [whitelist]);

  useEffect(() => {
    setEventPanelaBulkInput(whitelistChaPanela.join('\n'));
  }, [whitelistChaPanela]);

  useEffect(() => {
    setEventLingerieBulkInput(whitelistChaLingerie.join('\n'));
  }, [whitelistChaLingerie]);

  useEffect(() => {
    const nextDrafts: Record<string, string> = {};
    whitelistChaPanelaProfiles.forEach((p) => {
      const k = normalizeNameString(p.name);
      if (k) nextDrafts[`cha_panela::${k}`] = p.phone || '';
    });
    whitelistChaLingerieProfiles.forEach((p) => {
      const k = normalizeNameString(p.name);
      if (k) nextDrafts[`cha_lingerie::${k}`] = p.phone || '';
    });
    setEventPhoneDrafts(nextDrafts);
  }, [whitelistChaPanelaProfiles, whitelistChaLingerieProfiles]);

  useEffect(() => {
    if (activeRsvpEvent === 'cha_panela') {
      setRsvpDeadlineDraft(settings.chaPanelaRsvpDeadline || '25 de janeiro de 2027');
    } else if (activeRsvpEvent === 'cha_lingerie') {
      setRsvpDeadlineDraft(settings.chaLingerieRsvpDeadline || '15 de fevereiro de 2027');
    } else {
      setRsvpDeadlineDraft(settings.rsvpDeadline || DEFAULT_SETTINGS.rsvpDeadline || '07 de fevereiro de 2027');
    }
  }, [activeRsvpEvent, settings.rsvpDeadline, settings.chaPanelaRsvpDeadline, settings.chaLingerieRsvpDeadline]);

  useEffect(() => {
    const nextDrafts: Record<string, string> = {};
    whitelistProfiles.forEach((p) => {
      const key = normalizeNameString(p.name);
      if (key) nextDrafts[key] = p.phone || '';
    });
    setWhitelistPhoneDrafts(nextDrafts);
  }, [whitelistProfiles]);

  if (!isOpen) return null;

  const handleClosePanel = async () => {
    await flushPendingSettings();
    onClose();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    setUnauthorizedDomain(null);
    setAuthLoading(true);
    try {
      await loginManual(email.trim(), password);
    } catch (err: any) {
      const errCode = typeof err?.code === 'string' ? err.code : '';
      const rawMsg = err?.message || 'Erro de autenticação';
      const formattedMsg =
        errCode && !rawMsg.includes(errCode) ? `[${errCode}] ${rawMsg}` : rawMsg;
      setAuthError(formattedMsg);
      if (err?.unauthorizedDomain) {
        setUnauthorizedDomain(err.unauthorizedDomain);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendVerificationEmail = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      await sendAdminVerificationEmail();
      setAuthInfo(`Link de confirmação enviado para ${currentUser?.email}. Abra o e-mail, clique no link e depois clique em "Já confirmei — Entrar no Painel".`);
    } catch (err: any) {
      setAuthError(err?.message || "Não foi possível enviar o e-mail de verificação agora.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRefreshVerifiedAdmin = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      const ok = await refreshAuthUser();
      if (!ok) {
        setAuthError('Ainda aguardando confirmação do link enviado para seu e-mail. Clique no link do e-mail e tente novamente.');
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Erro ao atualizar verificação da conta.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setUnauthorizedDomain(null);
    setAuthLoading(true);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setAuthError(err.message || "Erro no login com Google");
      if (err?.unauthorizedDomain) {
        setUnauthorizedDomain(err.unauthorizedDomain);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSwitchToGoogleAdmin = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setUnauthorizedDomain(null);
    setAuthLoading(true);
    try {
      await logout();
      await loginWithGoogle();
    } catch (err: any) {
      setAuthError(err.message || "Erro ao trocar conta Google");
      if (err?.unauthorizedDomain) {
        setUnauthorizedDomain(err.unauthorizedDomain);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const exportCsvFile = (filename: string, headers: string[], rows: Array<Array<string | number>>) => {
    const escapeCell = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvContent = '\uFEFF' + [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportBackupJson = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      settings,
      gifts: combinedGifts,
      songs,
      albumItems,
      rsvps,
      messages,
      whitelist,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-casamento-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showFeedback('success', 'Backup completo em JSON baixado com sucesso!');
  };

  const handleSaveSettings = async () => {
    if (isSavingSettings) return;
    setIsSavingSettings(true);
    setSavedSettingsSuccess(false);
    clearSyncError();
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const mergedForm = { ...formSettings, ...dirtyPatchRef.current };
    const diffPatch: Partial<Settings> = {};
    (Object.keys(mergedForm) as Array<keyof Settings>).forEach((key) => {
      if (JSON.stringify(mergedForm[key]) !== JSON.stringify(settings[key])) {
        (diffPatch as Record<string, unknown>)[key as string] = mergedForm[key];
      }
    });
    const patchToPersist: Partial<Settings> = {
      ...diffPatch,
      ...dirtyPatchRef.current,
    };
    const savedKeys = Object.keys(patchToPersist) as Array<keyof Settings>;

    try {
      if (savedKeys.length > 0) {
        await updateSettings(patchToPersist, { skipAutoGitHubSync: true });
      } else {
        await updateSettings(
          {
            eventDate: mergedForm.eventDate,
            eventTime: mergedForm.eventTime,
            eventLocation: mergedForm.eventLocation,
          },
          { skipAutoGitHubSync: true }
        );
      }

      const nextDirty: Partial<Settings> = { ...dirtyPatchRef.current };
      savedKeys.forEach((key) => {
        if (JSON.stringify(nextDirty[key]) === JSON.stringify(patchToPersist[key])) {
          delete nextDirty[key];
        }
      });
      dirtyPatchRef.current = nextDirty;

      setSavedSettingsSuccess(true);
      window.setTimeout(() => setSavedSettingsSuccess(false), 3000);

      if (githubStatus.configured) {
        const ghResult = await syncSiteToGitHub('manual_save', { settings: mergedForm });
        if (ghResult.ok && ghResult.githubSynced) {
          showFeedback(
            'success',
            `Salvo no Firebase e publicado automaticamente no GitHub${ghResult.commitSha ? ` (${ghResult.commitSha.slice(0, 7)})` : ''}!`
          );
        } else if (!ghResult.ok) {
          showFeedback(
            'error',
            `Salvo no Firebase, mas houve erro ao gravar no GitHub: ${ghResult.error || 'erro desconhecido'}`,
            9000
          );
        } else {
          showFeedback('success', 'Alterações salvas permanentemente no Firebase!');
        }
      } else {
        showFeedback('success', 'Todas as alterações foram salvas permanentemente no Firebase!');
      }
    } catch (err: any) {
      dirtyPatchRef.current = { ...patchToPersist, ...dirtyPatchRef.current };
      showFeedback('error', err?.message || 'Erro ao salvar configurações no banco de dados.', 8000);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAddGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingGift || isPreparingGiftMedia) return;

    const rawTypedUrl = (newGift.coverUrl || '').trim();
    const numericValue = Number(newGift.value);
    const hasValidValue =
      newGift.value !== undefined &&
      newGift.value !== null &&
      String(newGift.value).trim() !== '' &&
      Number.isFinite(numericValue) &&
      numericValue >= 0;

    if (!newGift.title?.trim() || !hasValidValue || (!pendingGiftCover && !rawTypedUrl)) {
      showFeedback('error', 'Preencha nome, valor válido e selecione ou envie uma foto do presente antes de salvar.');
      return;
    }

    setIsSavingGift(true);
    try {
      let resolvedCoverUrl = normalizeExternalMediaUrl(rawTypedUrl);
      if (pendingGiftCover) {
        const asset = await uploadSingleMediaAssetWithProgress(
          pendingGiftCover.file,
          'gifts',
          pendingGiftCover.mediaType === 'video' ? 'video' : 'photo'
        );
        if (!asset?.url || asset.url.startsWith('blob:') || asset.url.startsWith('data:')) {
          return;
        }
        resolvedCoverUrl = asset.url;
      }

      const defaultNextOrder =
        combinedGifts.length > 0
          ? Math.max(-1, ...combinedGifts.map((g) => (Number.isFinite(Number((g as any).order)) ? Number((g as any).order) : -1))) + 1
          : 0;
      const giftToSave: Gift = {
        id: editingGiftId || 'gift-' + Date.now(),
        title: newGift.title.trim(),
        description: newGift.description?.trim() || '',
        value: numericValue,
        coverUrl: resolvedCoverUrl,
        link: newGift.link || '',
        qrCode: newGift.qrCode || '',
        paymentMessage: newGift.paymentMessage || '',
        totalShares: Number(newGift.totalShares || 0),
        availableShares: Number(newGift.availableShares || 0),
        quantity: Number(newGift.quantity || 0),
        pixLink: newGift.pixLink || '',
        order: editingGiftId && Number.isFinite(Number(newGift.order)) ? Number(newGift.order) : defaultNextOrder,
      };

      await addOrUpdateGift(giftToSave);
      setFailedAdminGiftImgs((prev) => {
        if (!prev[giftToSave.id]) return prev;
        const copy = { ...prev };
        delete copy[giftToSave.id];
        return copy;
      });
      revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
      setPendingGiftCover(null);
      setNewGift({
        title: '',
        description: '',
        value: 100,
        coverUrl: '',
        link: '',
        qrCode: '',
        paymentMessage: '',
        totalShares: 0,
        availableShares: 0,
        quantity: 1,
        pixLink: '',
      });
      setEditingGiftId(null);
      setPhotoSearchQuery('');
      setPhotoSearchResults([]);
      setPhotoSearchError(null);
      setSelectedSearchThumbUrl('');
      setShowGiftForm(false);
      try {
        window.sessionStorage.removeItem('wedding_admin_gift_draft_v1');
      } catch {
        // ignore
      }
      showFeedback('success', `Presente "${giftToSave.title}" salvo e publicado no Firestore!`);
    } catch (err: any) {
      showFeedback('error', `${err?.code ? `[${err.code}] ` : ''}${err?.message || 'Erro ao salvar presente no banco de dados.'}`, 9000);
    } finally {
      setIsSavingGift(false);
    }
  };

  const handleGiftFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isPreparingGiftMedia) return;

    setPhotoSearchError(null);
    if (isLikelyVideoFile(file)) {
      const videoCheck = isCompressedMp4OrValidVideo(file);
      revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
      const objectUrl = registerManagedObjectUrl(file);
      setSelectedSearchThumbUrl('');
      setPendingGiftCover({ file, previewUrl: '', objectUrl, mediaType: 'video' });
      void generateStablePreviewDataUrl(file, 480, 0.82).then((posterUrl) => {
        if (!posterUrl) return;
        setPendingGiftCover((prev) =>
          prev && prev.file === file ? { ...prev, previewUrl: posterUrl } : prev
        );
      });
      showFeedback(
        'info',
        videoCheck.warningMessage ||
          'Vídeo preparado na prévia. Clique em "Publicar Presente / Salvar Alterações" para enviar ao GitHub.',
        videoCheck.warningMessage ? 8000 : 5000
      );
      return;
    }

    setIsPreparingGiftMedia(true);
    try {
      const prepared = await prepareImageFileForPreviewAndCrop(file);
      revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
      setSelectedSearchThumbUrl('');
      setPendingGiftCover({
        file: prepared.file,
        previewUrl: prepared.previewDataUrl,
        mediaType: 'image',
      });
      showFeedback(
        'success',
        'Foto otimizada e pronta na prévia! Clique em "Publicar Presente" (ou "Salvar Alterações") para gravar, ou toque em "Recortar" para ajustar.',
        6000
      );
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? `[${err.code}] ` : '';
      showFeedback(
        'error',
        `${code}${err?.message || 'Não foi possível preparar a prévia desta imagem.'}`,
        9000,
        isUploadReauthError(err)
      );
    } finally {
      setIsPreparingGiftMedia(false);
    }
  };

  const handleOpenCropForGiftForm = () => {
    if (pendingGiftCover && pendingGiftCover.mediaType === 'image') {
      setGiftCropSession({
        mode: 'gift-form',
        queue: [
          {
            key: `gift-form-recrop-${Date.now()}`,
            label: (newGift.title || '').trim() || pendingGiftCover.file.name || 'Foto do presente',
            file: pendingGiftCover.file,
            previewDataUrl: isBrowserRenderableDataUrl(pendingGiftCover.previewUrl)
              ? pendingGiftCover.previewUrl
              : undefined,
            initialFocusX: 50,
            initialFocusY: 25,
          },
        ],
      });
      return;
    }
    const existingUrl = (newGift.coverUrl || '').trim();
    if (!existingUrl || isVideoMediaUrl(existingUrl)) return;
    setGiftCropSession({
      mode: 'gift-form',
      queue: [
        {
          key: editingGiftId || `gift-form-url-${Date.now()}`,
          label: (newGift.title || '').trim() || 'Foto do presente',
          imageUrl: existingUrl,
          initialFocusX: 50,
          initialFocusY: 25,
        },
      ],
    });
  };

  const handleOpenCropForSavedGift = (giftItem: Gift) => {
    const rawUrl = (giftItem.coverUrl || '').trim();
    if (!rawUrl || isVideoMediaUrl(rawUrl)) return;
    setGiftCropSession({
      mode: 'saved-gift',
      targetGift: giftItem,
      queue: [
        {
          key: giftItem.id,
          label: giftItem.title || 'Foto do presente',
          imageUrl: rawUrl,
          initialFocusX: 50,
          initialFocusY: 25,
        },
      ],
    });
  };

  const handleGiftCropComplete = async (results: CropOutputResult[]) => {
    const session = giftCropSession;
    setGiftCropSession(null);
    if (!session || results.length === 0) return;

    const res = results[0];
    if (session.mode === 'gift-form') {
      if (res.file && res.file.size > 0) {
        revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
        const previewUrl =
          res.previewUrl && res.previewUrl.startsWith('data:image/')
            ? res.previewUrl
            : (await generateStablePreviewDataUrl(res.file, 720, 0.88)) ||
              (await readFileAsDataUrl(res.file));
        setPendingGiftCover({ file: res.file, previewUrl, mediaType: 'image' });
        showFeedback(
          'success',
          'Foto recortada na prévia! Clique em "Publicar Presente / Salvar Alterações" para enviar ao GitHub e salvar.',
          5000
        );
      } else {
        showFeedback('info', 'Prévia mantida sem alterações.');
      }
      return;
    }

    if (session.mode === 'saved-gift' && session.targetGift) {
      const targetGift = session.targetGift;
      if (!res.file || res.file.size <= 0) {
        showFeedback('error', 'Não foi possível exportar o recorte desta foto. Tente enviar o arquivo novamente.');
        return;
      }

      const asset = await uploadSingleMediaAssetWithProgress(res.file, 'gifts', 'photo');
      if (!asset?.url || asset.url.startsWith('blob:') || asset.url.startsWith('data:')) {
        showFeedback('error', 'Falha ao enviar a foto recortada para o GitHub.');
        return;
      }

      try {
        await addOrUpdateGift({
          ...targetGift,
          coverUrl: asset.url,
        });
        setFailedAdminGiftImgs((prev) => {
          if (!prev[targetGift.id]) return prev;
          const copy = { ...prev };
          delete copy[targetGift.id];
          return copy;
        });
        if (editingGiftId === targetGift.id) {
          setPendingGiftCover(null);
          setNewGift((prev) => ({ ...prev, coverUrl: asset.url }));
        }
        const savingsMsg = asset.savingsText ? ` (${asset.savingsText})` : '';
        showFeedback('success', `Foto do presente recortada e salva no Firebase${savingsMsg}!`, 4500);
      } catch (err: any) {
        showFeedback('error', err?.message || 'Erro ao atualizar foto recortada do presente no Firebase.');
      }
    }
  };

  const commitGiftOrderIds = useCallback(
    async (idsToSave: string[]) => {
      if (giftOrderDebounceRef.current) {
        window.clearTimeout(giftOrderDebounceRef.current);
        giftOrderDebounceRef.current = null;
      }
      const byId = new Map<string, Gift>(combinedGifts.map((g) => [g.id, g]));
      const ordered: Gift[] = [];
      const seen = new Set<string>();
      for (const id of idsToSave) {
        const match = byId.get(id);
        if (match && !seen.has(id)) {
          ordered.push(match);
          seen.add(id);
        }
      }
      for (const g of combinedGifts) {
        if (!seen.has(g.id)) {
          ordered.push(g);
          seen.add(g.id);
        }
      }
      if (ordered.length === 0) return;

      setIsSavingGiftOrder(true);
      try {
        const normalized = ordered.map((item, idx) => ({ ...item, order: idx }));
        await reorderGifts(normalized as Gift[]);
        draftGiftOrderIdsRef.current = null;
        setDraftGiftOrderIds(null);
        setGiftPositionDrafts({});
        showFeedback('success', 'Nova ordem dos presentes salva no Firebase!', 3200);
      } catch (err: any) {
        const code = typeof err?.code === 'string' ? err.code : '';
        const msg = err?.message || 'Erro ao salvar ordem dos presentes no Firebase.';
        showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
      } finally {
        setIsSavingGiftOrder(false);
      }
    },
    [combinedGifts, reorderGifts, showFeedback]
  );

  const scheduleGiftOrderSave = useCallback(
    (nextIds: string[], immediate = false) => {
      if (giftOrderDebounceRef.current) {
        window.clearTimeout(giftOrderDebounceRef.current);
        giftOrderDebounceRef.current = null;
      }
      if (immediate) {
        void commitGiftOrderIds(nextIds);
        return;
      }
      giftOrderDebounceRef.current = window.setTimeout(() => {
        giftOrderDebounceRef.current = null;
        void commitGiftOrderIds(draftGiftOrderIdsRef.current || nextIds);
      }, 500);
    },
    [commitGiftOrderIds]
  );

  const moveDraftGiftToIndex = useCallback(
    (giftId: string, targetIndex: number, immediate = false) => {
      const prevIds = draftGiftOrderIdsRef.current;
      const baseIds =
        prevIds && prevIds.length > 0
          ? prevIds.filter((id) => combinedGifts.some((g) => g.id === id))
          : combinedGifts.map((g) => g.id);
      combinedGifts.forEach((g) => {
        if (!baseIds.includes(g.id)) baseIds.push(g.id);
      });
      const currentIdx = baseIds.indexOf(giftId);
      if (currentIdx === -1) return;
      const clampedTarget = Math.max(0, Math.min(baseIds.length - 1, targetIndex));
      if (currentIdx === clampedTarget) return;

      const nextIds = [...baseIds];
      const [moved] = nextIds.splice(currentIdx, 1);
      nextIds.splice(clampedTarget, 0, moved);
      draftGiftOrderIdsRef.current = nextIds;
      setDraftGiftOrderIds(nextIds);
      scheduleGiftOrderSave(nextIds, immediate);
    },
    [combinedGifts, scheduleGiftOrderSave]
  );

  const moveGift = useCallback(
    (giftId: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
      const prevIds = draftGiftOrderIdsRef.current;
      const baseIds =
        prevIds && prevIds.length > 0
          ? prevIds.filter((id) => combinedGifts.some((g) => g.id === id))
          : combinedGifts.map((g) => g.id);
      combinedGifts.forEach((g) => {
        if (!baseIds.includes(g.id)) baseIds.push(g.id);
      });
      const index = baseIds.indexOf(giftId);
      if (index === -1) return;
      const newIndex =
        direction === 'top'
          ? 0
          : direction === 'bottom'
          ? baseIds.length - 1
          : direction === 'up'
          ? index - 1
          : index + 1;
      moveDraftGiftToIndex(giftId, newIndex, true);
    },
    [combinedGifts, moveDraftGiftToIndex]
  );

  const handleSaveDraftGiftOrder = async () => {
    if (isSavingGiftOrder) return;
    const idsToCommit = draftGiftOrderIdsRef.current || orderedAdminGifts.map((g) => g.id);
    await commitGiftOrderIds(idsToCommit);
  };

  const handleDiscardDraftGiftOrder = () => {
    if (giftOrderDebounceRef.current) {
      window.clearTimeout(giftOrderDebounceRef.current);
      giftOrderDebounceRef.current = null;
    }
    draftGiftOrderIdsRef.current = null;
    setDraftGiftOrderIds(null);
    showFeedback('info', 'Alterações de ordem descartadas.', 2200);
  };

  const uploadSingleMediaAssetWithProgress = useCallback(
    async (file: File, folder = 'admin', preset: OptimizationPreset = 'auto') => {
      const controller = new AbortController();
      mediaUploadAbortRef.current = controller;
      setMediaUploadState({
        label: file.name,
        percent: 0,
        loadedBytes: 0,
        totalBytes: file.size,
        stage: isLikelyVideoFile(file) && file.size > 5 * 1024 * 1024
          ? 'Otimizando vídeo (>5 MB)...'
          : 'Otimizando mídia...',
      });

      try {
        const asset = await uploadOptimizedMedia(file, {
          folder,
          preset,
          signal: controller.signal,
          onProgress: (percent, loadedBytes, totalBytes, stage) => {
            setMediaUploadState((prev) => ({
              label: file.name,
              percent,
              loadedBytes,
              totalBytes,
              stage: stage || prev?.stage || 'Enviando mídia para o GitHub...',
            }));
          },
        });
        return asset;
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          showFeedback('info', 'Envio de mídia cancelado.');
        } else {
          showFeedback(
            'error',
            err?.message || 'Erro ao enviar mídia para o GitHub.',
            12000,
            isUploadReauthError(err)
          );
        }
        return null;
      } finally {
        mediaUploadAbortRef.current = null;
        setMediaUploadState(null);
      }
    },
    [showFeedback]
  );
  const removeWhiteBackgroundToPngFile = useCallback(
    async (source: File | string, fallbackName = 'cha-panela-arte-transparente.png'): Promise<File> => {
      let objectUrlToRevoke: string | null = null;
      try {
        let imgSrc = '';
        let outputName = fallbackName;
        if (typeof source === 'string') {
          const normalizedUrl = normalizeGitHubUploadsUrl(source.trim());
          if (!normalizedUrl) throw new Error('Nenhuma arte selecionada.');
          const resp = await fetch(normalizedUrl);
          if (!resp.ok) throw new Error(`Falha ao carregar imagem (${resp.status}).`);
          const blob = await resp.blob();
          objectUrlToRevoke = URL.createObjectURL(blob);
          imgSrc = objectUrlToRevoke;
        } else {
          objectUrlToRevoke = URL.createObjectURL(source);
          imgSrc = objectUrlToRevoke;
          outputName = `${source.name.replace(/\.[^.]+$/, '') || 'arte'}-transparente.png`;
        }

        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new window.Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Não foi possível decodificar a imagem da arte.'));
          el.src = imgSrc;
        });

        const maxDim = 2200;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas indisponível para remoção de fundo.');
        ctx.drawImage(img, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a === 0) continue;
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          const sat = maxC - minC;
          if (minC >= 242 && sat <= 18) {
            data[i + 3] = 0;
          } else if (minC >= 218 && sat <= 24) {
            const t = (242 - minC) / 24;
            data[i + 3] = Math.min(a, Math.round(255 * Math.pow(t, 1.35)));
          }
        }
        ctx.putImageData(imageData, 0, 0);

        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Falha ao gerar PNG com fundo transparente.'));
          }, 'image/png');
        });

        return new File([pngBlob], outputName, { type: 'image/png' });
      } finally {
        if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
      }
    },
    []
  );

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    callback: (url: string) => void,
    uploadOpts?: { folder?: string; preset?: OptimizationPreset }
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (isLikelyVideoFile(file)) {
      const videoCheck = isCompressedMp4OrValidVideo(file);
      if (videoCheck.warningMessage) {
        showFeedback('info', videoCheck.warningMessage, 8000);
      }
    }

    const asset = await uploadSingleMediaAssetWithProgress(
      file,
      uploadOpts?.folder || 'admin_media',
      uploadOpts?.preset || 'auto'
    );
    if (asset?.url) {
      callback(asset.url);
      const savingsBadge = asset.savingsText ? ` (${asset.savingsText})` : '';
      if (asset.githubError && !asset.githubSynced) {
        showFeedback(
          'error',
          `Erro no envio para o GitHub${savingsBadge}: ${asset.githubError}`,
          10000
        );
      } else if (asset.storageNotice) {
        showFeedback(
          'success',
          asset.githubSynced
            ? `Mídia salva no servidor e GitHub${savingsBadge} (${asset.storageNotice}).`
            : `Mídia salva no servidor com URL válida${savingsBadge} (${asset.storageNotice}).`,
          7000
        );
      } else {
        showFeedback(
          'success',
          asset.githubSynced
            ? `Mídia otimizada${savingsBadge}, salva no Firebase e commitada no GitHub!`
            : `Mídia salva no Firebase${savingsBadge}!`,
          4500
        );
      }
    }
  };

  const handleAlbumFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;

    // When editing a single existing entry: normalize/prepare (supports HEIC, GIF, SVG, PNG, JPG, WEBP, BMP, TIFF) before opening Crop Modal
    if (editingAlbumId && files.length === 1) {
      const file = files[0];
      if (!isLikelyVideoFile(file)) {
        try {
          const prepared = await prepareImageFileForPreviewAndCrop(file);
          setAlbumCropSession({
            mode: 'edit-form-replace',
            queue: [
              {
                key: editingAlbumId,
                label: file.name,
                file: prepared.file,
                previewDataUrl: prepared.previewDataUrl,
                initialFocusX: albumFormFocusX ?? 50,
                initialFocusY: albumFormFocusY ?? 25,
              },
            ],
            passthroughVideos: [],
          });
        } catch (err: any) {
          showFeedback('error', err?.message || 'Não foi possível carregar esta foto para recorte.');
        }
        return;
      }

      const videoCheck = isCompressedMp4OrValidVideo(file);
      revokeManagedObjectUrl(albumFormPendingObjectUrl);
      const objectUrl = registerManagedObjectUrl(file);
      setAlbumFormPendingFile(file);
      setAlbumFormPendingObjectUrl(objectUrl);
      setAlbumFormPreviewUrl('');
      setAlbumFormType('video');
      void generateStablePreviewDataUrl(file, 480, 0.82).then((posterUrl) => {
        if (!posterUrl) return;
        setAlbumFormPreviewUrl((prev) => prev || posterUrl);
      });
      showFeedback(
        'info',
        videoCheck.warningMessage ||
          'Vídeo preparado na prévia! Clique em "Salvar Alteração" para enviar e gravar no Firebase.',
        videoCheck.warningMessage ? 8000 : 5000
      );
      return;
    }

    const baseCaption = albumFormCaption.trim();
    const videoFiles = files.filter((f) => isLikelyVideoFile(f));
    const imageFiles = files.filter((f) => !isLikelyVideoFile(f));

    let videoWarningMsg: string | null = null;
    const stagedVideos: typeof stagedAlbumFiles = [];
    if (videoFiles.length > 0) {
      videoWarningMsg =
        videoFiles.map((vf) => isCompressedMp4OrValidVideo(vf).warningMessage).find(Boolean) || null;
      videoFiles.forEach((file, idx) => {
        const objectUrl = registerManagedObjectUrl(file);
        const stagedId = `staged-${Date.now()}-vid-${idx}-${Math.random().toString(36).slice(2, 6)}`;
        void generateStablePreviewDataUrl(file, 480, 0.82).then((posterUrl) => {
          if (!posterUrl) return;
          setStagedAlbumFiles((prev) =>
            prev.map((item) => (item.id === stagedId ? { ...item, previewUrl: posterUrl } : item))
          );
        });
        stagedVideos.push({
          id: stagedId,
          file,
          previewUrl: '',
          objectUrl,
          mediaType: 'video',
          caption: baseCaption,
        });
      });
    }

    const newlyStagedImages: typeof stagedAlbumFiles = [];
    const failedErrors: string[] = [];
    let reauthNeeded = false;

    if (imageFiles.length > 0) {
      const batchTimestamp = Date.now();
      setIsPreparingAlbumMedia({ done: 0, total: imageFiles.length });

      try {
        // Processa até 2 imagens por vez para evitar estouro de memória em celulares com várias fotos HEIC/alta resolução
        for (let i = 0; i < imageFiles.length; i += 2) {
          const chunk = imageFiles.slice(i, i + 2);
          const settledChunk = await Promise.allSettled(
            chunk.map(async (rawFile, offset) => {
              const prepared = await prepareImageFileForPreviewAndCrop(rawFile);
              return {
                id: `staged-${batchTimestamp}-${i + offset}-${Math.random().toString(36).slice(2, 6)}`,
                file: prepared.file,
                previewUrl: prepared.previewDataUrl,
                mediaType: 'image' as const,
                caption: baseCaption,
                focusX: 50,
                focusY: 25,
              };
            })
          );
          settledChunk.forEach((res) => {
            if (res.status === 'fulfilled') {
              newlyStagedImages.push(res.value);
            } else {
              if (isUploadReauthError(res.reason)) reauthNeeded = true;
              const code = typeof res.reason?.code === 'string' ? `[${res.reason.code}] ` : '';
              failedErrors.push(
                `${code}${String(res.reason?.message || res.reason || 'Falha ao converter/processar foto.')}`
              );
            }
          });
          setIsPreparingAlbumMedia({
            done: Math.min(imageFiles.length, i + chunk.length),
            total: imageFiles.length,
          });
        }
      } finally {
        setIsPreparingAlbumMedia(null);
      }
    }

    const readyToUpload = [...stagedVideos, ...newlyStagedImages];

    if (readyToUpload.length === 0) {
      if (failedErrors.length > 0) {
        showFeedback('error', failedErrors[0], 10000, reauthNeeded);
      }
      return;
    }

    setStagedAlbumFiles((prev) => [...prev, ...readyToUpload]);

    if (videoWarningMsg) {
      showFeedback('info', videoWarningMsg, 6000);
    }

    if (failedErrors.length > 0) {
      showFeedback(
        'error',
        `${readyToUpload.length} arquivo(s) na prévia, mas ${failedErrors.length} falhou(aram) na conversão: ${failedErrors[0]}`,
        10000,
        reauthNeeded
      );
    } else {
      showFeedback(
        'success',
        `${readyToUpload.length} arquivo(s) carregado(s) na prévia! Clique em "Salvar e Enviar Lote para o GitHub" para gravar sequencialmente.`,
        5500
      );
    }
  };

  const handleOpenCropForStagedItem = (stagedId: string) => {
    const target = stagedAlbumFiles.find((item) => item.id === stagedId);
    if (!target || target.mediaType === 'video') return;
    setAlbumCropSession({
      mode: 're-crop-staged',
      stagedId,
      queue: [
        {
          key: stagedId,
          label: target.caption || target.file.name,
          file: target.file,
          previewDataUrl: isBrowserRenderableDataUrl(target.previewUrl) ? target.previewUrl : undefined,
          initialFocusX: target.focusX ?? 50,
          initialFocusY: target.focusY ?? 25,
        },
      ],
      passthroughVideos: [],
    });
  };

  const handleOpenCropForSavedItem = (item: AlbumItem) => {
    const isVid = item.mediaType === 'video' || isVideoMediaUrl(item.url);
    if (isVid) return;
    const safeUrl = resolveSafeAlbumMediaUrl(item.url, item.id, 'image');
    setAlbumCropSession({
      mode: 'saved-item',
      savedItem: item,
      queue: [
        {
          key: item.id,
          label: item.caption || 'Foto do álbum',
          imageUrl: safeUrl,
          initialFocusX: item.focusX ?? 50,
          initialFocusY: item.focusY ?? 25,
        },
      ],
      passthroughVideos: [],
    });
  };

  const handleAdminCropComplete = async (results: CropOutputResult[]) => {
    const session = albumCropSession;
    setAlbumCropSession(null);
    if (!session || results.length === 0) return;

    const ensureStablePreview = async (res: CropOutputResult): Promise<string> => {
      if (res.previewUrl && res.previewUrl.startsWith('data:image/')) {
        return res.previewUrl;
      }
      if (res.file && res.file.size > 0) {
        return (
          (await generateStablePreviewDataUrl(res.file, 720, 0.88)) ||
          (await readFileAsDataUrl(res.file))
        );
      }
      return '';
    };

    if (session.mode === 'batch-add') {
      const newlyStaged = await Promise.all(
        results.map(async (res, idx) => {
          const previewUrl = await ensureStablePreview(res);
          return {
            id: `staged-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            file: res.file,
            previewUrl,
            mediaType: 'image' as const,
            caption: session.baseCaption || '',
            focusX: res.focusX,
            focusY: res.focusY,
            cropped: res.cropped,
          };
        })
      );
      setStagedAlbumFiles((prev) => [...prev, ...newlyStaged]);
      showFeedback(
        'info',
        `${newlyStaged.length} ${newlyStaged.length === 1 ? 'foto enquadrada na prévia' : 'fotos enquadradas na prévia'}. Confira como ficou no layout abaixo e clique em "Enviar e Salvar Lote".`,
        6000
      );
      return;
    }

    if (session.mode === 're-crop-staged' && session.stagedId) {
      const res = results[0];
      const previewUrl = await ensureStablePreview(res);
      setStagedAlbumFiles((prev) =>
        prev.map((item) => {
          if (item.id !== session.stagedId) return item;
          revokeManagedObjectUrl(item.objectUrl);
          return {
            ...item,
            file: res.file,
            previewUrl,
            objectUrl: undefined,
            focusX: res.focusX,
            focusY: res.focusY,
            cropped: res.cropped,
          };
        })
      );
      showFeedback('success', 'Recorte aplicado na prévia!', 2500);
      return;
    }

    if (session.mode === 'edit-form-replace') {
      const res = results[0];
      const previewUrl = await ensureStablePreview(res);
      if (res.file && res.file.size > 0) {
        revokeManagedObjectUrl(albumFormPendingObjectUrl);
        setAlbumFormPendingFile(res.file);
        setAlbumFormPendingObjectUrl('');
        setAlbumFormPreviewUrl(previewUrl);
      }
      setAlbumFormType('image');
      setAlbumFormFocusX(res.focusX);
      setAlbumFormFocusY(res.focusY);
      showFeedback('success', 'Foto recortada na prévia! Clique em "Salvar Alteração" para enviar ao GitHub e gravar no Firebase.', 4500);
      return;
    }

    if (session.mode === 'saved-item' && session.savedItem) {
      const res = results[0];
      const savedItem = session.savedItem;
      if (res.previewUrl && res.previewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(res.previewUrl);
        } catch {
          // ignore
        }
      }

      if (!res.cropped) {
        try {
          await addOrUpdateAlbumItem({
            ...savedItem,
            focusX: res.focusX,
            focusY: res.focusY,
          });
          if (editingAlbumId === savedItem.id) {
            setAlbumFormFocusX(res.focusX);
            setAlbumFormFocusY(res.focusY);
          }
          showFeedback('success', 'Enquadramento do rosto salvo no Firebase!', 3200);
        } catch (err: any) {
          showFeedback('error', err?.message || 'Erro ao atualizar foco da foto.');
        }
        return;
      }

      const asset = await uploadSingleMediaAssetWithProgress(res.file, 'couple_album', 'photo');
      if (asset?.url) {
        try {
          await addOrUpdateAlbumItem({
            ...savedItem,
            url: asset.url,
            focusX: res.focusX,
            focusY: res.focusY,
          });
          if (editingAlbumId === savedItem.id) {
            setAlbumFormUrl(asset.url);
            setAlbumFormPendingFile(null);
            setAlbumFormPreviewUrl('');
            setAlbumFormFocusX(res.focusX);
            setAlbumFormFocusY(res.focusY);
          }
          const savingsMsg = asset.savingsText ? ` (${asset.savingsText})` : '';
          showFeedback('success', `Foto recortada e salva no Firebase${savingsMsg}!`, 3800);
        } catch (err: any) {
          showFeedback('error', err?.message || 'Erro ao salvar foto recortada.');
        }
      }
    }
  };

  const handleRemoveStagedAlbumFile = useCallback(
    (stagedId: string) => {
      setStagedAlbumFiles((prev) => {
        const target = prev.find((item) => item.id === stagedId);
        if (target) {
          revokeManagedObjectUrl(target.previewUrl);
          revokeManagedObjectUrl(target.objectUrl);
        }
        return prev.filter((item) => item.id !== stagedId);
      });
    },
    [revokeManagedObjectUrl]
  );

  const handleClearStagedAlbumFiles = useCallback(() => {
    setStagedAlbumFiles((prev) => {
      prev.forEach((item) => {
        revokeManagedObjectUrl(item.previewUrl);
        revokeManagedObjectUrl(item.objectUrl);
      });
      return [];
    });
  }, [revokeManagedObjectUrl]);

  const handleUploadStagedAlbumBatch = async (overrideBatch?: typeof stagedAlbumFiles) => {
    const sourceBatch =
      overrideBatch && overrideBatch.length > 0 ? overrideBatch : stagedAlbumFiles;
    if (sourceBatch.length === 0 || batchAlbumUploadState) return;

    const batchItems = [...sourceBatch];
    const total = batchItems.length;
    const totalBytes = Math.max(1, batchItems.reduce((sum, item) => sum + (item.file.size || 0), 0));
    const loadedById = new Map<string, number>();
    batchItems.forEach((item) => loadedById.set(item.id, 0));

    const controller = new AbortController();
    batchUploadAbortRef.current = controller;

    let completedCount = 0;
    let savedCount = 0;
    let batchOriginalBytes = 0;
    let batchOptimizedBytes = 0;
    const failedIds = new Set<string>();
    const succeededIds = new Set<string>();
    const existingUrls = new Set(albumItems.map((item) => item.url));
    const baseOrder =
      albumItems.length > 0
        ? Math.max(-1, ...albumItems.map((i) => (Number.isFinite(Number(i.order)) ? Number(i.order) : -1))) + 1
        : 0;
    let reauthNeeded = false;
    let lastErrorMessage = '';

    const updateUnifiedBanner = (
      currentFileName: string,
      phase: 'optimizing' | 'uploading' | 'saving' = 'uploading',
      stage?: string
    ) => {
      let loadedSum = 0;
      loadedById.forEach((v) => {
        loadedSum += v;
      });
      const percent =
        phase === 'saving'
          ? 100
          : Math.min(99, Math.max(1, Math.round((loadedSum / totalBytes) * 100)));
      setBatchAlbumUploadState({
        current: Math.min(total, completedCount + (phase !== 'saving' ? 1 : 0)),
        total,
        percent,
        loadedBytes: Math.min(totalBytes, loadedSum),
        totalBytes,
        currentFileName,
        phase,
        stage,
      });
    };

    updateUnifiedBanner(batchItems[0].file.name, 'optimizing', 'Preparando fila para o GitHub...');

    try {
      // Strictly sequential queue (one file at a time) so GitHub Commits API never hits SHA 409 conflicts
      for (let index = 0; index < batchItems.length; index++) {
        if (controller.signal.aborted) break;
        const staged = batchItems[index];
        const ts = Date.now();
        const isVideo = staged.mediaType === 'video' || isLikelyVideoFile(staged.file);

        try {
          updateUnifiedBanner(
            staged.file.name,
            'uploading',
            `Enviando ${index + 1} de ${total} para o GitHub...`
          );

          const asset = await uploadOptimizedMedia(staged.file, {
            folder: 'couple_album',
            preset: isVideo ? 'video' : 'photo',
            maxImageWidth: 1600,
            imageQuality: 0.85,
            signal: controller.signal,
            onProgress: (_pct, loadedBytes, _total, stage) => {
              loadedById.set(staged.id, loadedBytes);
              const isOptimizingStage = String(stage || '').toLowerCase().includes('otimiz');
              updateUnifiedBanner(
                staged.file.name,
                isOptimizingStage ? 'optimizing' : 'uploading',
                stage
              );
            },
          });

          if (!asset.url || asset.url.startsWith('blob:') || asset.url.startsWith('data:')) {
            throw new Error(`URL inválida retornada para "${staged.file.name}". Tente novamente.`);
          }

          batchOriginalBytes += asset.originalBytes || staged.file.size || 0;
          batchOptimizedBytes += asset.optimizedBytes || staged.file.size || 0;
          loadedById.set(staged.id, staged.file.size || 0);

          if (!existingUrls.has(asset.url)) {
            updateUnifiedBanner(staged.file.name, 'saving', `Gravando item ${index + 1} de ${total} no Firestore...`);
            const newItem: AlbumItem = {
              id: `album-${ts}-${index}-${Math.random().toString(36).slice(2, 6)}`,
              url: asset.url,
              posterUrl: asset.posterUrl || '',
              mediaType: asset.mediaType === 'video' ? 'video' : 'image',
              caption: staged.caption.trim(),
              order: baseOrder + savedCount,
              createdAt: new Date(ts + index).toISOString(),
              ...(typeof staged.focusX === 'number' ? { focusX: staged.focusX } : {}),
              ...(typeof staged.focusY === 'number' ? { focusY: staged.focusY } : {}),
            };
            await addOrUpdateAlbumItem(newItem);
            existingUrls.add(asset.url);
            savedCount++;
          }

          succeededIds.add(staged.id);
          completedCount++;
        } catch (err: any) {
          failedIds.add(staged.id);
          if (isUploadReauthError(err)) reauthNeeded = true;
          const errCode = typeof err?.code === 'string' ? err.code : '';
          const rawMsg = err?.message || `Falha ao enviar "${staged.file.name}".`;
          lastErrorMessage = errCode && !rawMsg.includes(errCode) ? `[${errCode}] ${rawMsg}` : rawMsg;
          if (err?.name === 'AbortError') break;
        }
      }

      if (controller.signal.aborted) {
        showFeedback('info', `Envio em lote cancelado (${savedCount} item(ns) já salvo(s)).`);
        return;
      }

      // Remove succeeded items from staging; keep failed items so the admin can retry
      setStagedAlbumFiles((prev) =>
        prev.filter((item) => {
          const remove = succeededIds.has(item.id);
          if (remove) {
            revokeManagedObjectUrl(item.previewUrl);
            revokeManagedObjectUrl(item.objectUrl);
          }
          return !remove;
        })
      );

      if (succeededIds.size > 0) {
        setAlbumFormCaption('');
        setAlbumFormPosterUrl('');
        setAlbumFormUrl('');
      }

      if (succeededIds.size === 0) {
        showFeedback(
          'error',
          lastErrorMessage || 'Não foi possível enviar os arquivos selecionados.',
          10000,
          reauthNeeded
        );
        return;
      }

      const batchSavings = formatByteSavings(batchOriginalBytes, batchOptimizedBytes);
      const batchSavingsLabel = batchSavings ? ` · Economia: ${batchSavings}` : '';

      if (failedIds.size > 0) {
        showFeedback(
          'error',
          `${savedCount} mídias salvas no álbum${batchSavingsLabel}! ${failedIds.size} falhou — ${lastErrorMessage}`,
          10000,
          reauthNeeded
        );
      } else {
        showFeedback(
          'success',
          `${savedCount} ${savedCount === 1 ? 'mídia otimizada e salva' : 'mídias otimizadas e salvas'} em fila no GitHub e Firestore${batchSavingsLabel}!`,
          6000
        );
      }
    } catch (err: any) {
      const errCode = typeof err?.code === 'string' ? err.code : '';
      const rawMsg = err?.message || 'Erro ao salvar lote do álbum no Firestore.';
      showFeedback('error', errCode && !rawMsg.includes(errCode) ? `[${errCode}] ${rawMsg}` : rawMsg);
    } finally {
      batchUploadAbortRef.current = null;
      setBatchAlbumUploadState(null);
    }
  };
  uploadStagedBatchRef.current = handleUploadStagedAlbumBatch;

  const isLegacyPhotoToMigrate = useCallback((rawUrl?: string): boolean => {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed || isVideoMediaUrl(trimmed)) return false;
    if (trimmed.startsWith('data:image/')) return true;
    if (trimmed.startsWith('blob:')) return false;
    const normalized = normalizeGitHubUploadsUrl(trimmed);
    if (normalized.startsWith('/uploads/')) {
      return isKnownStaleGiftImageUrl(normalized);
    }
    return (
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('/album-defaults/') ||
      trimmed.startsWith('/gifts/') ||
      trimmed.startsWith('/src/assets/') ||
      trimmed.startsWith('/assets/') ||
      /^\/IMG_[^/]+\.(jpe?g|jfif|png|webp|gif|svg|heic|heif|avif|bmp|tiff?)$/i.test(trimmed)
    );
  }, []);

  const handleMigrateLegacyPhotosToGitHub = async () => {
    if (migratingLegacyPhotos) return;

    type LegacyTask =
      | { kind: 'album'; item: AlbumItem; url: string; folder: string; label: string }
      | { kind: 'gift'; item: Gift; url: string; folder: string; label: string }
      | { kind: 'setting'; field: keyof Settings; url: string; folder: string; label: string };

    const tasks: LegacyTask[] = [];
    albumItems.forEach((item, idx) => {
      if (item.mediaType !== 'video' && isLegacyPhotoToMigrate(item.url)) {
        tasks.push({
          kind: 'album',
          item,
          url: item.url,
          folder: 'couple_album',
          label: item.caption || `Foto do álbum #${idx + 1}`,
        });
      }
    });
    combinedGifts.forEach((g) => {
      if (isLegacyPhotoToMigrate(g.coverUrl)) {
        tasks.push({
          kind: 'gift',
          item: g,
          url: g.coverUrl,
          folder: 'gifts',
          label: g.title || 'Presente',
        });
      }
    });

    const settingsPhotoFields: Array<keyof Settings> = [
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
      'playlistCover1',
      'playlistCover2',
      'playlistCover3',
      'playlistCover4',
      'playlistCover5',
      'chaPanelaArtworkUrl',
      'chaPanelaCouplePhotoUrl',
      'chaLingerieBridePhotoUrl',
    ];
    settingsPhotoFields.forEach((field) => {
      const val = formSettings[field];
      if (typeof val === 'string' && isLegacyPhotoToMigrate(val)) {
        tasks.push({
          kind: 'setting',
          field,
          url: val,
          folder: 'site_media',
          label: String(field),
        });
      }
    });

    if (tasks.length === 0) {
      showFeedback(
        'info',
        'Todas as fotos válidas do site, álbum e presentes já estão salvas de forma leve no GitHub.',
        5000
      );
      return;
    }

    let migratedCount = 0;
    let failedCount = 0;
    let lastErr = '';
    const settingsPatch: Partial<Settings> = {};
    const updatedGiftsMap = new Map<string, Gift>(gifts.map((g) => [g.id, g]));
    const updatedAlbumMap = new Map<string, AlbumItem>(albumItems.map((a) => [a.id, a]));

    setMigratingLegacyPhotos({
      current: 0,
      total: tasks.length,
      label: `Iniciando otimização de ${tasks.length} fotos para o GitHub...`,
    });

    try {
      for (let i = 0; i < tasks.length; i++) {
        const task = tasks[i];
        setMigratingLegacyPhotos({
          current: i + 1,
          total: tasks.length,
          label: `Otimizando & enviando (${i + 1}/${tasks.length}): ${task.label}`,
        });

        try {
          let effectiveUrl = task.url;
          let blob: Blob;
          try {
            if (isKnownStaleGiftImageUrl(effectiveUrl) && task.kind === 'gift') {
              throw new Error('Stale gift cover URL');
            }
            blob = await fetchMediaBlobForCrop(effectiveUrl);
          } catch (fetchErr) {
            if (task.kind === 'gift') {
              const fallback = findRecoveredGiftImage(task.item.id, task.item.title);
              if (!fallback) throw fetchErr;
              effectiveUrl = fallback;
              blob = await fetchMediaBlobForCrop(effectiveUrl);
            } else {
              throw fetchErr;
            }
          }

          const ext = resolvePhotoExtensionFromMimeOrUrl(blob.type || '', effectiveUrl);
          const rawSrcFile = new File([blob], `migrated-${Date.now()}-${i}.${ext}`, {
            type: blob.type || (ext === 'svg' ? 'image/svg+xml' : ext === 'gif' ? 'image/gif' : 'image/jpeg'),
            lastModified: Date.now(),
          });
          const normalizedFile = isHeicFile(rawSrcFile)
            ? await normalizeInputImageForBrowser(rawSrcFile)
            : rawSrcFile;

          const asset = await uploadOptimizedMedia(normalizedFile, {
            folder: task.folder,
            preset: 'auto',
            maxImageWidth: 1600,
            imageQuality: 0.85,
          });
          if (!asset?.url || asset.url.startsWith('blob:') || asset.url.startsWith('data:')) {
            throw new Error(`Falha ao subir "${task.label}" para o GitHub.`);
          }

          if (task.kind === 'album') {
            const nextItem = { ...task.item, url: asset.url };
            await addOrUpdateAlbumItem(nextItem);
            updatedAlbumMap.set(nextItem.id, nextItem);
          } else if (task.kind === 'gift') {
            const nextGift = { ...task.item, coverUrl: asset.url };
            await addOrUpdateGift(nextGift);
            updatedGiftsMap.set(nextGift.id, nextGift);
          } else if (task.kind === 'setting') {
            (settingsPatch as Record<string, unknown>)[String(task.field)] = asset.url;
          }
          migratedCount++;
        } catch (err: any) {
          failedCount++;
          const code = typeof err?.code === 'string' ? err.code : '';
          const msg = err?.message || `Erro ao migrar "${task.label}".`;
          lastErr = code && !msg.includes(code) ? `[${code}] ${msg}` : msg;
        }
      }

      if (Object.keys(settingsPatch).length > 0) {
        await updateSettings(settingsPatch);
        setFormSettings((prev) => ({ ...prev, ...settingsPatch }));
      }

      if (migratedCount > 0) {
        await syncSiteToGitHub('gifts_media_github_migration', {
          gifts: Array.from(updatedGiftsMap.values()),
          albumItems: Array.from(updatedAlbumMap.values()),
          ...(Object.keys(settingsPatch).length > 0 ? { settings: { ...settings, ...settingsPatch } } : {}),
        }).catch(() => undefined);
      }

      if (failedCount > 0) {
        showFeedback(
          'error',
          `Migração concluída parcialmente: ${migratedCount} fotos otimizadas e enviadas ao GitHub; ${failedCount} falhou (${lastErr}).`,
          9000
        );
      } else {
        showFeedback(
          'success',
          `${migratedCount} fotos otimizadas (leves e sem perda visual), salvas no GitHub e atualizadas no Firestore!`,
          7000
        );
      }
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : '';
      const msg = err?.message || 'Erro durante a migração das fotos para o GitHub.';
      showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg, 9000);
    } finally {
      setMigratingLegacyPhotos(null);
    }
  };

  const handleInstantDeleteAlbumItem = async (item: AlbumItem) => {
    if (deletingAlbumIds[item.id]) return;
    setDeletingAlbumIds((prev) => ({ ...prev, [item.id]: true }));
    setSelectedAlbumIds((prev) => {
      if (!prev[item.id]) return prev;
      const copy = { ...prev };
      delete copy[item.id];
      return copy;
    });
    try {
      await removeAlbumItem(item.id);
      if (editingAlbumId === item.id) {
        setEditingAlbumId(null);
        setAlbumFormUrl('');
        setAlbumFormPosterUrl('');
        setAlbumFormCaption('');
        setAlbumFormType('image');
      }
      showFeedback('success', 'Item excluído do álbum e removido do Firebase.', 3000);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao excluir item do álbum.');
    } finally {
      setDeletingAlbumIds((prev) => {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
    }
  };

  const handleDeleteSelectedAlbumItems = async () => {
    const idsToRemove = Object.keys(selectedAlbumIds).filter((id) => selectedAlbumIds[id]);
    if (idsToRemove.length === 0 || isDeletingAlbumBatch) return;
    setIsDeletingAlbumBatch(true);
    try {
      await removeAlbumItemsBatch(idsToRemove);
      setSelectedAlbumIds({});
      showFeedback(
        'success',
        `${idsToRemove.length} ${idsToRemove.length === 1 ? 'item removido' : 'itens removidos'} do álbum e do Firebase!`,
        3500
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao excluir os itens selecionados do álbum.');
    } finally {
      setIsDeletingAlbumBatch(false);
    }
  };

  const resolveFileExtensionFromMimeOrUrl = (mimeType: string, url: string) =>
    resolvePhotoExtensionFromMimeOrUrl(mimeType, url);

  const fetchAlbumMediaBlobForAdmin = async (url: string): Promise<Blob> => {
    const isRelativeOrLocal =
      url.startsWith('/') ||
      url.startsWith('blob:') ||
      url.startsWith('data:') ||
      (typeof window !== 'undefined' && url.startsWith(window.location.origin));

    if (isRelativeOrLocal) {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`Falha ao baixar mídia (${resp.status}).`);
      return await resp.blob();
    }

    // Try direct CORS fetch first
    try {
      const directResp = await fetch(url, { mode: 'cors' });
      if (directResp.ok) {
        return await directResp.blob();
      }
    } catch {
      // Fallback to authenticated server-side admin proxy when remote server lacks CORS headers
    }

    let idToken = '';
    if (isFirebaseEnabled && firebaseAuth?.currentUser) {
      idToken = await firebaseAuth.currentUser.getIdToken(false).catch(() => '');
    }
    const proxyResp = await fetch(`/api/admin/fetch-media?url=${encodeURIComponent(url)}`, {
      headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
    });
    if (!proxyResp.ok) {
      const errData = await proxyResp.json().catch(() => ({}));
      throw new Error(errData?.error || `Falha ao baixar imagem (${proxyResp.status}).`);
    }
    return await proxyResp.blob();
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
    }, 3000);
  };

  const buildSafePhotoFilename = (item: AlbumItem, index: number, ext: string) => {
    const baseSlug = (item.caption || `foto-${String(index + 1).padStart(2, '0')}`)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42);
    return `${String(index + 1).padStart(2, '0')}-${baseSlug || 'foto'}.${ext}`;
  };

  const handleDownloadSingleAlbumPhoto = async (item: AlbumItem, index: number) => {
    if (!isAdminUser || downloadingAlbumId) return;
    setDownloadingAlbumId(item.id);
    try {
      const blob = await fetchAlbumMediaBlobForAdmin(item.url);
      const ext = resolveFileExtensionFromMimeOrUrl(blob.type || '', item.url);
      triggerBlobDownload(blob, buildSafePhotoFilename(item, index, ext));
      showFeedback('success', 'Download da foto iniciado!', 2500);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Não foi possível baixar esta foto.');
    } finally {
      setDownloadingAlbumId(null);
    }
  };

  const handleDownloadAllAlbumPhotosZip = async () => {
    if (!isAdminUser || albumZipProgress) return;
    const sourceItems =
      albumItems.length > 0
        ? [...albumItems].sort(compareNumericOrder)
        : DEFAULT_ALBUM_ITEMS;

    const photoItems = sourceItems.filter(
      (item) => item.mediaType !== 'video' && !isVideoMediaUrl(item.url)
    );
    if (photoItems.length === 0) {
      showFeedback('info', 'Não há fotos disponíveis no álbum para gerar o arquivo .ZIP.');
      return;
    }

    const zip = new JSZip();
    const total = photoItems.length;
    let addedCount = 0;

    setAlbumZipProgress({
      current: 0,
      total,
      label: `Preparando ${total} fotos para o .ZIP...`,
    });

    try {
      for (let i = 0; i < photoItems.length; i++) {
        const photo = photoItems[i];
        setAlbumZipProgress({
          current: i + 1,
          total,
          label: `Baixando foto ${i + 1} de ${total}...`,
        });
        try {
          const blob = await fetchAlbumMediaBlobForAdmin(photo.url);
          const ext = resolveFileExtensionFromMimeOrUrl(blob.type || '', photo.url);
          const fileName = buildSafePhotoFilename(photo, i, ext);
          zip.file(fileName, blob);
          addedCount++;
        } catch {
          // Skip unreadable URL without aborting rest of ZIP
        }
      }

      if (addedCount === 0) {
        showFeedback('error', 'Não foi possível baixar nenhuma das fotos para o arquivo .ZIP.');
        return;
      }

      setAlbumZipProgress({
        current: total,
        total,
        label: `Compactando ${addedCount} fotos no .ZIP...`,
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(
        zipBlob,
        `album-casamento-laianny-joao-${new Date().toISOString().slice(0, 10)}.zip`
      );
      showFeedback(
        'success',
        addedCount === total
          ? `Arquivo .ZIP com todas as ${addedCount} fotos baixado com sucesso!`
          : `Arquivo .ZIP baixado com ${addedCount} de ${total} fotos.`,
        5000
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao gerar arquivo .ZIP das fotos.');
    } finally {
      setAlbumZipProgress(null);
    }
  };

  const handleRescuePreviousGifts = async () => {
    if (rescuingGifts) return;
    setRescuingGifts(true);
    try {
      const result = await rescuePreviousGiftsNow();
      draftGiftOrderIdsRef.current = null;
      setDraftGiftOrderIds(null);
      setFailedAdminGiftImgs({});
      showFeedback(
        'success',
        `Resgate concluído! ${result.rescuedCount} presentes recuperados, ${result.repairedPhotos} fotos restauradas (total atual: ${result.totalCount} presentes salvos no Firestore).`,
        7000
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao resgatar os presentes anteriores.', 8000);
    } finally {
      setRescuingGifts(false);
    }
  };

  const buildSafeGiftPhotoFilename = (gift: Gift, index: number, ext: string) => {
    const baseSlug = (gift.title || `presente-${String(index + 1).padStart(2, '0')}`)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42);
    return `${String(index + 1).padStart(2, '0')}-${baseSlug || 'presente'}.${ext}`;
  };

  const handleDownloadSingleGiftPhoto = async (gift: Gift, index: number) => {
    if (!isAdminUser || downloadingGiftId || !gift.coverUrl) return;
    setDownloadingGiftId(gift.id);
    try {
      const safeUrl = normalizeGitHubUploadsUrl(gift.coverUrl);
      const blob = await fetchAlbumMediaBlobForAdmin(safeUrl);
      const ext = resolveFileExtensionFromMimeOrUrl(blob.type || '', safeUrl);
      triggerBlobDownload(blob, buildSafeGiftPhotoFilename(gift, index, ext));
      showFeedback('success', 'Download da foto do presente iniciado!', 2500);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Não foi possível baixar a foto deste presente.');
    } finally {
      setDownloadingGiftId(null);
    }
  };

  const handleDownloadAllGiftPhotosZip = async () => {
    if (!isAdminUser || giftZipProgress) return;
    const photoGifts = orderedAdminGifts.filter(
      (g) => Boolean(g.coverUrl) && !isVideoMediaUrl(g.coverUrl)
    );
    if (photoGifts.length === 0) {
      showFeedback('info', 'Não há fotos de presentes disponíveis para baixar.');
      return;
    }

    const zip = new JSZip();
    const total = photoGifts.length;
    let addedCount = 0;

    setGiftZipProgress({
      current: 0,
      total,
      label: `Preparando ${total} fotos para o .ZIP...`,
    });

    try {
      for (let i = 0; i < photoGifts.length; i++) {
        const g = photoGifts[i];
        setGiftZipProgress({
          current: i + 1,
          total,
          label: `Baixando ${i + 1} de ${total}...`,
        });
        try {
          const safeUrl = normalizeGitHubUploadsUrl(g.coverUrl);
          const blob = await fetchAlbumMediaBlobForAdmin(safeUrl);
          const ext = resolveFileExtensionFromMimeOrUrl(blob.type || '', safeUrl);
          zip.file(buildSafeGiftPhotoFilename(g, i, ext), blob);
          addedCount++;
        } catch {
          // Skip unreadable image without aborting batch ZIP
        }
      }

      if (addedCount === 0) {
        showFeedback('error', 'Não foi possível baixar nenhuma foto dos presentes para o .ZIP.');
        return;
      }

      setGiftZipProgress({
        current: total,
        total,
        label: `Compactando ${addedCount} fotos no .ZIP...`,
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(
        zipBlob,
        `presentes-casamento-laianny-joao-${new Date().toISOString().slice(0, 10)}.zip`
      );
      showFeedback(
        'success',
        addedCount === total
          ? `Arquivo .ZIP com todas as ${addedCount} fotos de presentes baixado!`
          : `Arquivo .ZIP baixado com ${addedCount} de ${total} fotos.`,
        5000
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao gerar .ZIP das fotos dos presentes.');
    } finally {
      setGiftZipProgress(null);
    }
  };

  const handleSaveAlbumForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingAlbumForm) return;

    let cleanedUrl = normalizeExternalMediaUrl(albumFormUrl);
    if (!albumFormPendingFile && !cleanedUrl) {
      if (!editingAlbumId && stagedAlbumFiles.length > 0) {
        await handleUploadStagedAlbumBatch();
        return;
      }
      showFeedback('error', 'Envie fotos/vídeos pelo botão acima ou cole um link da mídia para adicionar ao álbum.');
      return;
    }

    setIsSavingAlbumForm(true);
    try {
      let resolvedPoster = albumFormPosterUrl;
      let resolvedType: 'image' | 'video' =
        albumFormType === 'video' || isVideoMediaUrl(cleanedUrl) ? 'video' : 'image';

      if (albumFormPendingFile) {
        const isVidFile = isLikelyVideoFile(albumFormPendingFile);
        const asset = await uploadSingleMediaAssetWithProgress(
          albumFormPendingFile,
          'couple_album',
          isVidFile ? 'video' : 'photo'
        );
        if (!asset?.url || asset.url.startsWith('blob:') || asset.url.startsWith('data:')) {
          showFeedback('error', 'Não foi possível concluir o envio da mídia para o GitHub.');
          return;
        }
        cleanedUrl = asset.url;
        resolvedPoster = asset.posterUrl || '';
        resolvedType = asset.mediaType === 'video' ? 'video' : 'image';
      }

      const existingItem = editingAlbumId ? albumItems.find((i) => i.id === editingAlbumId) : undefined;
      const nextOrder = existingItem
        ? Number.isFinite(Number(existingItem.order)) ? Number(existingItem.order) : 0
        : albumItems.length > 0
        ? Math.max(-1, ...albumItems.map((i) => (Number.isFinite(Number(i.order)) ? Number(i.order) : -1))) + 1
        : 0;

      await addOrUpdateAlbumItem({
        id: editingAlbumId || `album-${Date.now()}`,
        url: cleanedUrl,
        posterUrl: resolvedPoster || existingItem?.posterUrl || '',
        mediaType: resolvedType,
        caption: albumFormCaption.trim(),
        order: nextOrder,
        createdAt: existingItem?.createdAt || new Date().toISOString(),
        focusX: albumFormFocusX ?? existingItem?.focusX,
        focusY: albumFormFocusY ?? existingItem?.focusY,
      });

      const wasEditing = Boolean(editingAlbumId);
      revokeManagedObjectUrl(albumFormPendingObjectUrl);
      setEditingAlbumId(null);
      setAlbumFormUrl('');
      setAlbumFormPosterUrl('');
      setAlbumFormPendingFile(null);
      setAlbumFormPendingObjectUrl('');
      setAlbumFormPreviewUrl('');
      setAlbumFormCaption('');
      setAlbumFormType('image');
      setAlbumFormFocusX(undefined);
      setAlbumFormFocusY(undefined);
      showFeedback(
        'success',
        wasEditing ? 'Registro do álbum atualizado e salvo no Firebase!' : 'Mídia adicionada e salva no Álbum do Casal!'
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao salvar item no Álbum do Casal.');
    } finally {
      setIsSavingAlbumForm(false);
    }
  };

  const handleAlbumLayoutChanged = (target: 'desktop' | 'mobile', preset: AlbumLayoutPreset) => {
    setFormSettings((prev) =>
      target === 'mobile'
        ? { ...prev, albumLayoutMobile: preset }
        : { ...prev, albumLayout: preset }
    );
    const chosen = ALBUM_LAYOUT_OPTIONS.find((opt) => opt.id === preset);
    const label = target === 'mobile' ? chosen?.mobileLabel : chosen?.desktopLabel;
    showFeedback(
      'success',
      `Layout ${target === 'mobile' ? 'do Celular (Mobile)' : 'do Computador (Desktop)'} alterado para "${label || preset}" e salvo no Firebase!`
    );
  };

  const sortedBaseAlbum = React.useMemo(
    () => dedupeAlbumItems([...albumItems].sort(compareNumericOrder)),
    [albumItems]
  );

  const orderedAdminAlbum = React.useMemo(() => {
    if (!draftAlbumOrderIds || draftAlbumOrderIds.length === 0) {
      return sortedBaseAlbum;
    }
    const byId = new Map<string, AlbumItem>(sortedBaseAlbum.map((item) => [item.id, item]));
    const ordered: AlbumItem[] = [];
    const seen = new Set<string>();
    for (const id of draftAlbumOrderIds) {
      const match = byId.get(id);
      if (match && !seen.has(id)) {
        ordered.push(match);
        seen.add(id);
      }
    }
    for (const item of sortedBaseAlbum) {
      if (!seen.has(item.id)) {
        ordered.push(item);
        seen.add(item.id);
      }
    }
    return ordered;
  }, [sortedBaseAlbum, draftAlbumOrderIds]);

  const hasUnsavedAlbumOrder = React.useMemo(() => {
    if (!draftAlbumOrderIds) return false;
    if (orderedAdminAlbum.length !== sortedBaseAlbum.length) return true;
    return orderedAdminAlbum.some((item, idx) => sortedBaseAlbum[idx]?.id !== item.id);
  }, [draftAlbumOrderIds, orderedAdminAlbum, sortedBaseAlbum]);

  const commitAlbumOrderIds = useCallback(
    async (idsToSave: string[], seq?: number) => {
      if (albumOrderDebounceRef.current) {
        window.clearTimeout(albumOrderDebounceRef.current);
        albumOrderDebounceRef.current = null;
      }
      const currentSorted = dedupeAlbumItems([...albumItemsLiveRef.current].sort(compareNumericOrder));
      const byId = new Map<string, AlbumItem>(currentSorted.map((item) => [item.id, item]));
      const ordered: AlbumItem[] = [];
      const seen = new Set<string>();
      for (const id of idsToSave) {
        const match = byId.get(id);
        if (match && !seen.has(id)) {
          ordered.push(match);
          seen.add(id);
        }
      }
      for (const item of currentSorted) {
        if (!seen.has(item.id)) {
          ordered.push(item);
          seen.add(item.id);
        }
      }
      if (ordered.length === 0) return;

      setIsSavingAlbumOrder(true);
      try {
        await reorderAlbumItems(ordered);
        if (seq === undefined || seq === albumOrderSeqRef.current) {
          draftAlbumOrderIdsRef.current = null;
          setDraftAlbumOrderIds(null);
          showFeedback('success', 'Ordem do álbum atualizada e salva no Firebase!', 2400);
        }
      } catch (err: any) {
        if (seq === undefined || seq === albumOrderSeqRef.current) {
          draftAlbumOrderIdsRef.current = null;
          setDraftAlbumOrderIds(null);
        }
        showFeedback('error', err?.message || 'Erro ao reordenar álbum.');
      } finally {
        if (seq === undefined || seq === albumOrderSeqRef.current) {
          setIsSavingAlbumOrder(false);
        }
      }
    },
    [reorderAlbumItems, showFeedback]
  );

  const scheduleAlbumOrderSave = useCallback(
    (nextIds: string[], immediate = true) => {
      if (albumOrderDebounceRef.current) {
        window.clearTimeout(albumOrderDebounceRef.current);
        albumOrderDebounceRef.current = null;
      }
      const seq = ++albumOrderSeqRef.current;
      if (immediate) {
        void commitAlbumOrderIds(nextIds, seq);
        return;
      }
      albumOrderDebounceRef.current = window.setTimeout(() => {
        albumOrderDebounceRef.current = null;
        void commitAlbumOrderIds(draftAlbumOrderIdsRef.current || nextIds, seq);
      }, 150);
    },
    [commitAlbumOrderIds]
  );

  const moveAlbumItemToIndex = useCallback(
    (itemId: string, targetIndex: number, immediate = true) => {
      const currentSorted = dedupeAlbumItems([...albumItemsLiveRef.current].sort(compareNumericOrder));
      const prevIds = draftAlbumOrderIdsRef.current;
      const baseIds =
        prevIds && prevIds.length > 0
          ? prevIds.filter((id) => currentSorted.some((item) => item.id === id))
          : currentSorted.map((item) => item.id);
      currentSorted.forEach((item) => {
        if (!baseIds.includes(item.id)) baseIds.push(item.id);
      });
      const currentIdx = baseIds.indexOf(itemId);
      if (currentIdx === -1) return;
      const clampedTarget = Math.max(0, Math.min(baseIds.length - 1, targetIndex));
      if (currentIdx === clampedTarget) return;

      const nextIds = [...baseIds];
      const [moved] = nextIds.splice(currentIdx, 1);
      nextIds.splice(clampedTarget, 0, moved);
      draftAlbumOrderIdsRef.current = nextIds;
      setDraftAlbumOrderIds(nextIds);
      scheduleAlbumOrderSave(nextIds, immediate);
    },
    [scheduleAlbumOrderSave]
  );

  const moveAlbumItem = useCallback(
    (itemId: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
      const currentSorted = dedupeAlbumItems([...albumItemsLiveRef.current].sort(compareNumericOrder));
      const prevIds = draftAlbumOrderIdsRef.current;
      const baseIds =
        prevIds && prevIds.length > 0
          ? prevIds.filter((id) => currentSorted.some((item) => item.id === id))
          : currentSorted.map((item) => item.id);
      currentSorted.forEach((item) => {
        if (!baseIds.includes(item.id)) baseIds.push(item.id);
      });
      const idx = baseIds.indexOf(itemId);
      if (idx === -1) return;
      const targetIdx =
        direction === 'top'
          ? 0
          : direction === 'bottom'
          ? baseIds.length - 1
          : direction === 'up'
          ? idx - 1
          : idx + 1;
      moveAlbumItemToIndex(itemId, targetIdx, true);
    },
    [moveAlbumItemToIndex]
  );

  const sortedBaseSharedAlbum = React.useMemo(
    () => sortSharedAlbumItems(sharedAlbumItems),
    [sharedAlbumItems]
  );

  const orderedAdminSharedAlbum = React.useMemo(() => {
    if (!draftSharedAlbumOrderIds || draftSharedAlbumOrderIds.length === 0) {
      return sortedBaseSharedAlbum;
    }
    const byId = new Map<string, SharedAlbumItem>(sortedBaseSharedAlbum.map((item) => [item.id, item]));
    const ordered: SharedAlbumItem[] = [];
    const seen = new Set<string>();
    for (const id of draftSharedAlbumOrderIds) {
      const match = byId.get(id);
      if (match && !seen.has(id)) {
        ordered.push(match);
        seen.add(id);
      }
    }
    for (const item of sortedBaseSharedAlbum) {
      if (!seen.has(item.id)) {
        ordered.push(item);
        seen.add(item.id);
      }
    }
    return ordered;
  }, [sortedBaseSharedAlbum, draftSharedAlbumOrderIds]);

  const commitSharedAlbumOrderIds = useCallback(
    async (idsToSave: string[], seq: number) => {
      const currentSorted = sortSharedAlbumItems(sharedAlbumItemsLiveRef.current);
      const byId = new Map<string, SharedAlbumItem>(currentSorted.map((item) => [item.id, item]));
      const ordered: SharedAlbumItem[] = [];
      const seen = new Set<string>();
      for (const id of idsToSave) {
        const match = byId.get(id);
        if (match && !seen.has(id)) {
          ordered.push(match);
          seen.add(id);
        }
      }
      for (const item of currentSorted) {
        if (!seen.has(item.id)) {
          ordered.push(item);
          seen.add(item.id);
        }
      }
      if (ordered.length === 0) return;

      setIsSavingSharedAlbumOrder(true);
      try {
        await reorderSharedAlbumItems(ordered);
        if (seq === sharedAlbumOrderSeqRef.current) {
          draftSharedAlbumOrderIdsRef.current = null;
          setDraftSharedAlbumOrderIds(null);
          showFeedback('success', 'Ordem do Álbum Compartilhado salva!', 2400);
        }
      } catch (err: any) {
        if (seq === sharedAlbumOrderSeqRef.current) {
          draftSharedAlbumOrderIdsRef.current = null;
          setDraftSharedAlbumOrderIds(null);
        }
        showFeedback('error', err?.message || 'Erro ao reordenar Álbum Compartilhado.');
      } finally {
        if (seq === sharedAlbumOrderSeqRef.current) {
          setIsSavingSharedAlbumOrder(false);
        }
      }
    },
    [reorderSharedAlbumItems, showFeedback]
  );

  const moveSharedAlbumItemToIndex = useCallback(
    (itemId: string, targetIndex: number) => {
      const currentSorted = sortSharedAlbumItems(sharedAlbumItemsLiveRef.current);
      const prevIds = draftSharedAlbumOrderIdsRef.current;
      const baseIds =
        prevIds && prevIds.length > 0
          ? prevIds.filter((id) => currentSorted.some((item) => item.id === id))
          : currentSorted.map((item) => item.id);
      currentSorted.forEach((item) => {
        if (!baseIds.includes(item.id)) baseIds.push(item.id);
      });
      const currentIdx = baseIds.indexOf(itemId);
      if (currentIdx === -1) return;
      const clampedTarget = Math.max(0, Math.min(baseIds.length - 1, targetIndex));
      if (currentIdx === clampedTarget) return;

      const nextIds = [...baseIds];
      const [moved] = nextIds.splice(currentIdx, 1);
      nextIds.splice(clampedTarget, 0, moved);
      draftSharedAlbumOrderIdsRef.current = nextIds;
      setDraftSharedAlbumOrderIds(nextIds);
      const seq = ++sharedAlbumOrderSeqRef.current;
      void commitSharedAlbumOrderIds(nextIds, seq);
    },
    [commitSharedAlbumOrderIds]
  );

  const moveSharedAlbumItem = useCallback(
    (itemId: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
      const currentSorted = sortSharedAlbumItems(sharedAlbumItemsLiveRef.current);
      const prevIds = draftSharedAlbumOrderIdsRef.current;
      const baseIds =
        prevIds && prevIds.length > 0
          ? prevIds.filter((id) => currentSorted.some((item) => item.id === id))
          : currentSorted.map((item) => item.id);
      currentSorted.forEach((item) => {
        if (!baseIds.includes(item.id)) baseIds.push(item.id);
      });
      const idx = baseIds.indexOf(itemId);
      if (idx === -1) return;
      const targetIdx =
        direction === 'top'
          ? 0
          : direction === 'bottom'
          ? baseIds.length - 1
          : direction === 'up'
          ? idx - 1
          : idx + 1;
      moveSharedAlbumItemToIndex(itemId, targetIdx);
    },
    [moveSharedAlbumItemToIndex]
  );

  const handleActivateDefaultAlbumItems = async () => {
    if (isImportingDefaultAlbum || albumItems.length > 0) return;
    setIsImportingDefaultAlbum(true);
    try {
      const itemsToSeed: AlbumItem[] = DEFAULT_ALBUM_ITEMS.map((item, idx) => ({
        ...item,
        id: `album-init-${idx + 1}`,
        order: idx,
        createdAt: item.createdAt || new Date().toISOString(),
      }));
      await addAlbumItemsBatch(itemsToSeed);
      showFeedback('success', 'Registros iniciais ativados! Agora você pode reordenar ou editar como desejar.', 4000);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao ativar itens iniciais do álbum.');
    } finally {
      setIsImportingDefaultAlbum(false);
    }
  };

  const handleAddSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSong.title || !newSong.artist) {
      showFeedback('error', 'Preencha o título e o artista da música.');
      return;
    }
    let spotifyUri = newSong.spotifyUri || '';
    if (spotifyUri.includes('open.spotify.com/track/')) {
      const parts = spotifyUri.split('/track/');
      const trackId = parts[1].split('?')[0];
      spotifyUri = `spotify:track:${trackId}`;
    }
    const capId = editingSongId || ('song-' + Date.now());
    const parsedChorus = Math.max(0, Number(newSong.chorusStart || 0));
    const songToSave: Song = {
      id: capId,
      title: newSong.title,
      artist: newSong.artist,
      spotifyUri: spotifyUri || `spotify:track:default`,
      coverUrl: newSong.coverUrl || heroSunFallback,
      audioUrl: newSong.audioUrl?.trim() || '',
      chorusStart: Number.isFinite(parsedChorus) ? parsedChorus : 0,
    };
    try {
      await addOrUpdateSong(songToSave);
      setNewSong({ title: '', artist: '', spotifyUri: '', coverUrl: '', audioUrl: '', chorusStart: 0 });
      setEditingSongId(null);
      showFeedback(
        'success',
        editingSongId
          ? `Música "${songToSave.title}" atualizada na playlist!`
          : `Música "${songToSave.title}" adicionada à playlist!`
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao salvar música no banco de dados.');
    }
  };

  const handleSaveWhitelist = async () => {
    setSavedWhitelistSuccess(false);
    const names = whitelistInput.split('\n')
      .map(name => name.trim())
      .filter(name => name.length > 0);
    
    try {
      await updateWhitelist(names);
      setSavedWhitelistSuccess(true);
      showFeedback('success', 'Lista de convidados salva com sucesso no banco de dados!');
      window.setTimeout(() => setSavedWhitelistSuccess(false), 3000);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao salvar lista de convidados.');
    }
  };

  const activeEventRsvps =
    activeRsvpEvent === 'cha_panela'
      ? rsvpsChaPanela
      : activeRsvpEvent === 'cha_lingerie'
      ? rsvpsChaLingerie
      : rsvps;

  // Stats calculation (including couple on wedding: 2 noivos + confirmed adults + confirmed children; suppliers separated)
  const effectiveRsvps = activeEventRsvps.filter(
    (r) => !extractGuestNamesFromRsvp(r).some((name) => isTestJaciariaName(name))
  );
  const noivosCount = activeRsvpEvent === 'casamento' ? 2 : activeRsvpEvent === 'cha_lingerie' ? 1 : 2;
  const totalRsvps = effectiveRsvps.length;
  const confirmedRsvps = effectiveRsvps.filter(r => r.ira === 'SIM');
  const declinedRsvps = effectiveRsvps.filter(r => r.ira === 'NÃO');
  const confirmedCount = confirmedRsvps.length;
  const declindedCount = declinedRsvps.length;
  const confirmedAdultsCount = confirmedRsvps.reduce((acc, curr) => acc + Number(curr.adultos || 0), 0);
  const confirmedChildrenCount = confirmedRsvps.reduce((acc, curr) => acc + Number(curr.criancas || 0), 0);
  const totalGuestEstimate = confirmedAdultsCount + confirmedChildrenCount;
  const totalGeneralWithCouple = noivosCount + totalGuestEstimate;

  const whitelistProfileByNorm = new Map<string, WhitelistGuestProfile>(
    whitelistProfiles.map((p): [string, WhitelistGuestProfile] => [normalizeNameString(p.name), p])
  );

  // Build confirmed & unconfirmed whitelist classification (exact match first so Gabriel != Gabrielly)
  const confirmedWhitelistNormSet = new Set<string>();
  const rsvpPhoneByWhitelistNorm = new Map<string, string>();
  const rsvpByWhitelistNorm = new Map<string, RSVP>();

  confirmedRsvps.forEach((r) => {
    const namesInRsvp = extractGuestNamesFromRsvp(r);
    namesInRsvp.forEach((personName) => {
      const m = matchNameAgainstWhitelist(personName, whitelist);
      if (m.matched && m.matchedEntry) {
        const entryNorm = normalizeNameString(m.matchedEntry);
        confirmedWhitelistNormSet.add(entryNorm);
        rsvpByWhitelistNorm.set(entryNorm, r);
        if (r.telefone && !rsvpPhoneByWhitelistNorm.has(entryNorm)) {
          rsvpPhoneByWhitelistNorm.set(entryNorm, r.telefone);
        }
      }
    });
  });

  const declinedWhitelistNormSet = new Set<string>();
  declinedRsvps.forEach((r) => {
    const m = matchNameAgainstWhitelist(r.nome, whitelist);
    if (m.matched && m.matchedEntry) {
      const entryNorm = normalizeNameString(m.matchedEntry);
      declinedWhitelistNormSet.add(entryNorm);
      if (r.telefone && !rsvpPhoneByWhitelistNorm.has(entryNorm)) {
        rsvpPhoneByWhitelistNorm.set(entryNorm, r.telefone);
      }
    }
  });

  const unconfirmedWhitelistEntries =
    activeRsvpEvent === 'casamento'
      ? whitelist.filter((name) => {
          const norm = normalizeNameString(name);
          if (!norm) return false;
          return !confirmedWhitelistNormSet.has(norm);
        })
      : [];

  const isWhitelistToggleEnabled =
    formSettings.whitelistEnabled !== false && formSettings.useWhitelist !== false;

  const isEventWhitelistToggleEnabled = (targetEvent: RsvpEventType = 'casamento') => {
    if (targetEvent === 'cha_panela') return formSettings.whitelistChaPanelaEnabled !== false;
    if (targetEvent === 'cha_lingerie') return formSettings.whitelistChaLingerieEnabled !== false;
    return formSettings.whitelistEnabled !== false && formSettings.useWhitelist !== false;
  };

  const renderWhitelistToggleCard = (targetEvent: RsvpEventType = 'casamento') => {
    const enabled = isEventWhitelistToggleEnabled(targetEvent);
    const eventTitle =
      targetEvent === 'cha_panela'
        ? 'Chá de Panela'
        : targetEvent === 'cha_lingerie'
        ? 'Chá de Lingerie'
        : 'Casamento';
    const activeDesc =
      targetEvent === 'cha_panela'
        ? 'Ativada: apenas os nomes da lista do Chá de Panela conseguem confirmar presença neste evento.'
        : targetEvent === 'cha_lingerie'
        ? 'Ativada: apenas as convidadas da lista exclusiva do Chá de Lingerie conseguem confirmar presença.'
        : 'Ativada: convidado principal, acompanhantes e crianças no casamento precisam corresponder a um nome da Lista Oficial.';
    const inactiveDesc =
      'Desativada: qualquer pessoa pode confirmar presença livremente neste evento sem bloqueio pela lista.';

    return (
      <div
        className={`rounded-2xl border p-4 transition-colors ${
          enabled ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50/80 border-amber-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Shield className={`w-4 h-4 ${enabled ? 'text-emerald-700' : 'text-amber-700'}`} />
              <span className="font-serif text-sm font-bold text-[#1b3022]">
                Controle de Lista de Convidados (Whitelist — {eventTitle})
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                  enabled
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                }`}
              >
                {enabled ? 'Whitelist Ativada' : 'Whitelist Desativada'}
              </span>
            </div>
            <p className="text-[11px] text-gray-600 leading-relaxed">
              {enabled ? activeDesc : inactiveDesc}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => {
              const nextVal = !enabled;
              if (targetEvent === 'cha_panela') {
                handleSettingChange({ whitelistChaPanelaEnabled: nextVal }, true);
              } else if (targetEvent === 'cha_lingerie') {
                handleSettingChange({ whitelistChaLingerieEnabled: nextVal }, true);
              } else {
                handleSettingChange({ useWhitelist: nextVal, whitelistEnabled: nextVal }, true);
              }
              showFeedback(
                'success',
                nextVal
                  ? `Whitelist (${eventTitle}) ativada e salva no Firebase!`
                  : `Whitelist (${eventTitle}) desativada — confirmação livre liberada neste evento!`
              );
            }}
            className={`shrink-0 inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-bold uppercase tracking-wider cursor-pointer transition-all ${
              enabled
                ? 'bg-[#1b3022] border-[#1b3022] text-white hover:bg-[#112016]'
                : 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100/60'
            }`}
          >
            <span>{enabled ? 'Ativada' : 'Desativada'}</span>
            <span
              className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                enabled ? 'bg-emerald-400 justify-end' : 'bg-gray-300 justify-start'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
            </span>
          </button>
        </div>
      </div>
    );
  };

  const renderEventWhitelistManager = (eventType: 'cha_panela' | 'cha_lingerie') => {
    const namesList = eventType === 'cha_panela' ? whitelistChaPanela : whitelistChaLingerie;
    const profilesList =
      eventType === 'cha_panela' ? whitelistChaPanelaProfiles : whitelistChaLingerieProfiles;
    const profileMap = new Map<string, WhitelistGuestProfile>(
      profilesList.map((p): [string, WhitelistGuestProfile] => [normalizeNameString(p.name), p])
    );
    const bulkText = eventType === 'cha_panela' ? eventPanelaBulkInput : eventLingerieBulkInput;
    const setBulkText =
      eventType === 'cha_panela' ? setEventPanelaBulkInput : setEventLingerieBulkInput;
    const labelTitle =
      eventType === 'cha_panela'
        ? `Lista de Convidados — Chá de Panela (${namesList.length})`
        : `Lista Exclusiva de Convidadas — Chá de Lingerie (${namesList.length})`;

    return (
      <div className="space-y-4 border-t border-gray-100 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-serif text-lg font-bold text-[#1b3022]">{labelTitle}</h4>
            <p className="text-[11px] text-gray-500">
              {eventType === 'cha_lingerie'
                ? 'Sincronizada automaticamente com todas as mulheres adultas da lista do casamento (sem crianças), mantendo-se editável aqui.'
                : 'Sincronizada automaticamente com a lista completa de convidados do Casamento.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {eventType === 'cha_panela' && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const added = await copyWeddingWhitelistToChaPanela();
                    showFeedback(
                      'success',
                      added > 0
                        ? `${added} convidado(s) copiado(s) do Casamento para o Chá de Panela!`
                        : 'Todos os convidados do Casamento já estão na lista do Chá de Panela.'
                    );
                  } catch (err: any) {
                    const code = typeof err?.code === 'string' ? err.code : '';
                    const msg = err?.message || 'Erro ao importar lista do casamento.';
                    showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
                  }
                }}
                className="bg-amber-50 border border-amber-300 hover:bg-amber-100 text-[#1b3022] text-[10px] uppercase font-bold tracking-wider py-2 px-3 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Importar lista do Casamento</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowEventBulkTextarea((v) => !v)}
              className="bg-gray-100 hover:bg-gray-200 text-[#1b3022] text-[10px] uppercase font-bold tracking-wider py-2 px-3 rounded-xl cursor-pointer"
            >
              {showEventBulkTextarea ? 'Ocultar Lote' : 'Editar em Lote'}
            </button>
          </div>
        </div>

        {renderWhitelistToggleCard(eventType)}

        {/* Quick Add Guest */}
        <div className="bg-gray-50 p-4 rounded-2xl border border-[#1b3022]/10 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-[10px] font-bold text-gray-500 uppercase">
              Adicionar na Lista ({eventType === 'cha_lingerie' ? 'Chá de Lingerie' : 'Chá de Panela'})
            </label>
            <input
              type="text"
              value={eventWhitelistNameDraft}
              onChange={(e) => setEventWhitelistNameDraft(e.target.value)}
              placeholder="Nome completo"
              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-gray-500 uppercase">Tipo & WhatsApp</label>
            <div className="flex gap-1.5">
              <select
                value={eventWhitelistCategoryDraft}
                onChange={(e) =>
                  setEventWhitelistCategoryDraft(e.target.value === 'child' ? 'child' : 'adult')
                }
                className="bg-white border border-gray-200 rounded-xl px-2 py-2 text-xs focus:outline-none"
              >
                <option value="adult">Adulto</option>
                <option value="child">Criança</option>
              </select>
              <input
                type="tel"
                value={eventWhitelistPhoneDraft}
                onChange={(e) => setEventWhitelistPhoneDraft(e.target.value)}
                placeholder="(77) 9..."
                className="w-full bg-white border border-gray-200 rounded-xl px-2.5 py-2 text-xs focus:outline-none"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const trimmed = eventWhitelistNameDraft.trim();
              if (!trimmed) {
                showFeedback('error', 'Digite um nome antes de adicionar.');
                return;
              }
              try {
                await addEventWhitelistEntry(
                  eventType,
                  trimmed,
                  eventWhitelistCategoryDraft,
                  eventWhitelistPhoneDraft
                );
                setEventWhitelistNameDraft('');
                setEventWhitelistPhoneDraft('');
                showFeedback('success', `"${trimmed}" adicionado à lista do evento!`);
              } catch (err: any) {
                const code = typeof err?.code === 'string' ? err.code : '';
                const msg = err?.message || 'Erro ao adicionar convidado.';
                showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
              }
            }}
            className="bg-[#1b3022] hover:bg-[#112016] text-white text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar</span>
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto bg-white rounded-2xl border border-[#1b3022]/10">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-[#1b3022]/10 text-[10px] font-mono uppercase tracking-wider text-gray-500">
                <th className="p-3">Nome</th>
                <th className="p-3">Tipo</th>
                <th className="p-3">WhatsApp</th>
                <th className="p-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {namesList.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-gray-400">
                    Nenhuma pessoa na lista deste evento ainda.
                  </td>
                </tr>
              ) : (
                namesList.map((guestName) => {
                  const normKey = normalizeNameString(guestName);
                  const rowKey = `${eventType}::${normKey}`;
                  const profile = profileMap.get(normKey);
                  const category: WhitelistGuestCategory = profile?.category || 'adult';
                  const phoneVal =
                    eventPhoneDrafts[rowKey] !== undefined
                      ? eventPhoneDrafts[rowKey]
                      : profile?.phone || '';
                  const isEditingThis = editingEventWlKey === rowKey;

                  return (
                    <tr key={rowKey} className="hover:bg-gray-50/70">
                      <td className="p-3 font-medium text-[#1b3022]">
                        {isEditingThis ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingEventWlVal}
                              onChange={(e) => setEditingEventWlVal(e.target.value)}
                              className="bg-white border border-gray-300 rounded-lg px-2 py-1 text-xs w-44"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await renameEventWhitelistEntry(
                                  eventType,
                                  guestName,
                                  editingEventWlVal
                                );
                                setEditingEventWlKey(null);
                                showFeedback('success', 'Nome atualizado!');
                              }}
                              className="px-2 py-1 rounded bg-[#1b3022] text-white text-[10px] font-bold cursor-pointer"
                            >
                              Salvar
                            </button>
                          </div>
                        ) : (
                          <span>{guestName}</span>
                        )}
                      </td>
                      <td className="p-3">
                        <select
                          value={category}
                          onChange={async (e) => {
                            const nextCat = e.target.value === 'child' ? 'child' : 'adult';
                            await updateEventWhitelistGuestProfile(eventType, guestName, {
                              category: nextCat,
                            });
                            showFeedback('success', `Categoria de "${guestName}" salva!`);
                          }}
                          className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-[11px]"
                        >
                          <option value="adult">Adulto</option>
                          <option value="child">Criança</option>
                        </select>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="tel"
                            value={phoneVal}
                            onChange={(e) =>
                              setEventPhoneDrafts((prev) => ({
                                ...prev,
                                [rowKey]: e.target.value,
                              }))
                            }
                            placeholder="(77) 9..."
                            className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-[11px] w-32 font-mono"
                          />
                          {phoneVal !== (profile?.phone || '') && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateEventWhitelistGuestProfile(eventType, guestName, {
                                  phone: phoneVal,
                                });
                                showFeedback('success', `WhatsApp de "${guestName}" salvo!`);
                              }}
                              className="p-1.5 rounded-lg bg-[#1b3022] text-white cursor-pointer"
                              title="Salvar WhatsApp"
                            >
                              <Save className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEventWlKey(rowKey);
                              setEditingEventWlVal(guestName);
                            }}
                            className="p-1.5 rounded-lg text-[#1b3022] hover:bg-gray-100 cursor-pointer"
                            title="Editar nome"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await removeEventWhitelistEntry(eventType, guestName);
                              showFeedback('success', `"${guestName}" removido da lista.`);
                            }}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Remover"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {showEventBulkTextarea && (
          <div className="space-y-2 bg-gray-50 p-4 rounded-2xl border border-gray-200">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-gray-600 uppercase">
                Edição em lote (um nome por linha)
              </label>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const list = bulkText
                      .split(/\n|;/)
                      .map((n) => n.trim())
                      .filter(Boolean);
                    await updateEventWhitelist(eventType, list);
                    showFeedback('success', 'Lista salva no Firebase!');
                  } catch (err: any) {
                    const code = typeof err?.code === 'string' ? err.code : '';
                    const msg = err?.message || 'Erro ao salvar lista.';
                    showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
                  }
                }}
                className="bg-[#1b3022] hover:bg-[#112016] text-white text-[10px] uppercase font-bold tracking-widest py-1.5 px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar Lista</span>
              </button>
            </div>
            <textarea
              rows={7}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder="Um nome por linha..."
              className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
            />
          </div>
        )}
      </div>
    );
  };

  const activeDeadlineFallback =
    activeRsvpEvent === 'cha_panela'
      ? settings.chaPanelaRsvpDeadline || '25 de janeiro de 2027'
      : activeRsvpEvent === 'cha_lingerie'
      ? settings.chaLingerieRsvpDeadline || '15 de fevereiro de 2027'
      : settings.rsvpDeadline || DEFAULT_SETTINGS.rsvpDeadline || '07 de fevereiro de 2027';

  const activeDeadlineText = (rsvpDeadlineDraft || activeDeadlineFallback).trim();

  const handleSaveDeadlineSetting = async () => {
    const cleaned = rsvpDeadlineDraft.trim() || activeDeadlineFallback;
    setSavingDeadline(true);
    try {
      if (activeRsvpEvent === 'cha_panela') {
        setFormSettings((prev) => ({ ...prev, chaPanelaRsvpDeadline: cleaned }));
        await updateSettings({ chaPanelaRsvpDeadline: cleaned });
      } else if (activeRsvpEvent === 'cha_lingerie') {
        setFormSettings((prev) => ({ ...prev, chaLingerieRsvpDeadline: cleaned }));
        await updateSettings({ chaLingerieRsvpDeadline: cleaned });
      } else {
        const currentSub = (formSettings.rsvpSectionSubtitle || '').trim();
        const shouldSyncSub =
          !currentSub ||
          currentSub.toLowerCase().startsWith('por favor, confirme até');
        const nextSub = shouldSyncSub ? `Por favor, confirme até ${cleaned}.` : currentSub;
        setFormSettings((prev) => ({
          ...prev,
          rsvpDeadline: cleaned,
          ...(shouldSyncSub ? { rsvpSectionSubtitle: nextSub } : {}),
        }));
        await updateSettings({
          rsvpDeadline: cleaned,
          ...(shouldSyncSub ? { rsvpSectionSubtitle: nextSub } : {}),
        });
      }
      showFeedback('success', `Data limite salva: ${cleaned}`);
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : '';
      const msg = err?.message || 'Erro ao salvar data limite no Firebase.';
      showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
    } finally {
      setSavingDeadline(false);
    }
  };

  if (isVisualEditing && isAdminUser) {
    if (isVisualPreviewFrame) {
      return null;
    }

    const viewportConfig: Record<'desktop' | 'tablet' | 'mobile', { label: string; width: number; height: number }> = {
      desktop: { label: 'Computador (1280px)', width: 1280, height: 820 },
      tablet: { label: 'Tablet (768px)', width: 768, height: 1024 },
      mobile: { label: 'Celular (390px)', width: 390, height: 844 },
    };

    const activeSpec = visualPreviewViewport !== 'auto' ? viewportConfig[visualPreviewViewport] : null;
    const availW = Math.max(280, windowWidth - 28);
    const availH = Math.max(360, windowHeight - 135);
    const fitScale = activeSpec
      ? (fitViewportPreview ? Math.min(1, availW / activeSpec.width) : 1)
      : 1;
    const frameHeight = activeSpec
      ? Math.max(activeSpec.height, Math.round(availH / Math.max(0.25, fitScale)))
      : 820;

    return (
      <>
        <div className="fixed top-3 inset-x-0 z-[10000] px-2 sm:px-4 pointer-events-none flex justify-center">
          <motion.div 
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="w-full max-w-5xl bg-[#1b3022] text-white p-2.5 sm:p-3 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.45)] flex flex-col gap-2 border border-white/15 backdrop-blur-md pointer-events-auto"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 pl-1">
                <div className="w-8 h-8 rounded-full bg-gold-soft/20 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-gold-soft animate-pulse" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D4AF37] font-serif">Modo Edição Direta</p>
                  <p className="text-[10px] text-gray-300 font-sans">
                    {syncStatus === 'saving'
                      ? 'Salvando alteração no banco...'
                      : syncStatus === 'saved'
                      ? 'Salvo automaticamente no banco!'
                      : 'Clique em qualquer texto, foto ou vídeo para editar'}
                  </p>
                </div>
              </div>

              {/* Real Viewport Selector */}
              <div className="flex items-center gap-1 bg-black/25 p-1 rounded-xl border border-white/10 flex-wrap">
                <button
                  type="button"
                  onClick={() => setVisualPreviewViewport('auto')}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                    visualPreviewViewport === 'auto'
                      ? 'bg-gold-soft text-[#1b3022] shadow'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  Tela Atual
                </button>
                <button
                  type="button"
                  onClick={() => setVisualPreviewViewport('desktop')}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer ${
                    visualPreviewViewport === 'desktop'
                      ? 'bg-gold-soft text-[#1b3022] shadow'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Computador</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisualPreviewViewport('tablet')}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer ${
                    visualPreviewViewport === 'tablet'
                      ? 'bg-gold-soft text-[#1b3022] shadow'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Tablet className="w-3.5 h-3.5" />
                  <span>Tablet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisualPreviewViewport('mobile')}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer ${
                    visualPreviewViewport === 'mobile'
                      ? 'bg-gold-soft text-[#1b3022] shadow'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Celular</span>
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeSpec && (
                  <button
                    type="button"
                    onClick={() => setFitViewportPreview((v) => !v)}
                    className="bg-white/10 hover:bg-white/20 text-white text-[10px] uppercase font-bold px-3 py-2 rounded-xl transition-all flex items-center gap-1 cursor-pointer border border-white/10"
                    title={fitViewportPreview ? 'Ver em tamanho 100% real' : 'Ajustar à largura da tela'}
                  >
                    {fitViewportPreview ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{fitViewportPreview ? '100% Real' : 'Ajustar'}</span>
                  </button>
                )}
                <button 
                  type="button"
                  onClick={() => {
                    setVisualPreviewViewport('auto');
                    setIsVisualEditing(false);
                  }}
                  className="bg-gold-soft hover:bg-gold-soft/90 text-[#1b3022] text-[10px] uppercase font-bold px-4 py-2 rounded-xl transition-all flex items-center gap-1.5 shadow-lg active:scale-95 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> Voltar ao Painel
                </button>
              </div>
            </div>

            {syncError && (
              <div className="bg-red-500/20 border border-red-300/40 text-red-100 text-[11px] rounded-xl px-3 py-1.5 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{syncError}</span>
              </div>
            )}
          </motion.div>
        </div>

        {/* Real Browser Viewport Iframe — renders the exact live page at real desktop/tablet/mobile CSS breakpoints */}
        {activeSpec && (
          <div className="fixed inset-0 top-[76px] sm:top-[72px] z-[9998] bg-[#0f1c14] flex flex-col items-center overflow-auto p-3 sm:p-5">
            <div className="mb-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px] text-white/80 font-sans">
              <span className="font-bold text-gold-soft">{activeSpec.label}</span>
              <span>•</span>
              <span>
                Visualização real em {activeSpec.width}px ({Math.round(fitScale * 100)}% na tela) — role e clique para editar diretamente.
              </span>
            </div>
            <div
              className="relative bg-white shadow-[0_25px_70px_rgba(0,0,0,0.6)] border border-white/20 rounded-xl overflow-hidden shrink-0"
              style={{
                width: `${Math.round(activeSpec.width * fitScale)}px`,
                height: `${Math.round(frameHeight * fitScale)}px`,
              }}
            >
              <iframe
                key={visualPreviewViewport}
                title={`Visualização real ${activeSpec.label}`}
                src={`${window.location.origin}/?visual_preview_frame=1`}
                loading="lazy"
                style={{
                  width: `${activeSpec.width}px`,
                  height: `${frameHeight}px`,
                  transform: `scale(${fitScale})`,
                  transformOrigin: 'top left',
                  border: 0,
                }}
              />
            </div>
          </div>
        )}
      </>
    );
  }

  const modalContent = (
    <div className="fixed inset-0 z-[9990] overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-white rounded-3xl w-full max-w-6xl shadow-2xl overflow-hidden border border-[#1b3022]/10 flex flex-col max-h-[92vh]"
      >
        {/* Header bar with explicit Voltar ao site button */}
        <div className="bg-[#1b3022] text-white px-4 sm:px-6 py-4 flex justify-between items-center z-13 border-b border-white/10 gap-3">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <button
              type="button"
              onClick={handleClosePanel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-gold-soft text-white hover:text-[#1b3022] text-[11px] font-serif font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 border border-white/15"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao site</span>
            </button>
            <Lock className="w-5 h-5 text-gold-soft shrink-0 hidden sm:block" />
            <span className="font-serif text-base sm:text-lg tracking-wider font-semibold truncate">
              Painel de Administração {isAdminUser && "• Conectado"}
            </span>
            {isAdminUser && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-sans font-semibold ${
                    syncStatus === 'saving'
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                      : syncStatus === 'error'
                      ? 'bg-red-500/30 text-red-100 border border-red-300/40'
                      : 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30'
                  }`}
                >
                  {syncStatus === 'saving' && <Loader2 className="w-3 h-3 animate-spin" />}
                  {syncStatus === 'saved' && <Check className="w-3 h-3" />}
                  {syncStatus === 'error' && <AlertCircle className="w-3 h-3" />}
                  <span>
                    {syncStatus === 'saving'
                      ? 'Salvando Firebase...'
                      : syncStatus === 'saved'
                      ? 'Firebase salvo'
                      : syncStatus === 'error'
                      ? 'Erro Firebase'
                      : 'Firebase conectado'}
                  </span>
                </span>
                <span
                  title={githubSyncMessage || 'Status de sincronização com GitHub'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-sans font-semibold ${
                    githubSyncStatus === 'syncing'
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                      : githubSyncStatus === 'error'
                      ? 'bg-red-500/30 text-red-100 border border-red-300/40'
                      : githubSyncStatus === 'synced'
                      ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30'
                      : 'bg-white/10 text-white/80 border border-white/15'
                  }`}
                >
                  {githubSyncStatus === 'syncing' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : githubSyncStatus === 'error' ? (
                    <AlertCircle className="w-3 h-3" />
                  ) : (
                    <GitBranch className="w-3 h-3" />
                  )}
                  <span>
                    {githubSyncStatus === 'syncing'
                      ? 'Enviando GitHub...'
                      : githubSyncStatus === 'synced'
                      ? 'GitHub sincronizado'
                      : githubSyncStatus === 'error'
                      ? 'Erro no GitHub'
                      : githubStatus.configured
                      ? 'GitHub pronto'
                      : 'GitHub local'}
                  </span>
                </span>
              </div>
            )}
          </div>
          <button 
            type="button"
            onClick={handleClosePanel}
            className="p-1.5 hover:bg-white/10 rounded-full transition-colors cursor-pointer shrink-0"
            title="Fechar painel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto flex flex-col md:flex-row min-h-[50vh]">
          
          {/* Conditional authentication wall */}
          {!currentUser ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10">
              <div className="w-full max-w-md bg-white rounded-2xl shadow-[0_20px_50px_-20px_rgba(27,48,34,0.3)] border border-gray-100 p-7 sm:p-9 text-center">
                <div className="w-16 h-16 rounded-full bg-[#1b3022]/5 flex items-center justify-center mb-5 mx-auto relative">
                  <div className="absolute inset-0 bg-gold-soft/10 rounded-full animate-pulse" />
                  <Lock className="w-8 h-8 text-[#1b3022] relative z-10" />
                </div>
                
                <h3 className="font-serif text-3xl font-bold text-[#1b3022] mb-2 tracking-tight">Painel Exclusivo</h3>
                <p className="font-sans text-xs text-gray-500 mb-6 leading-relaxed px-2">
                  Entre com seu usuário (e-mail) e senha cadastrados no Firebase ou conecte-se com sua conta Google autorizada.
                </p>

                {authError && (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-red-50 text-red-800 text-xs rounded-xl p-3.5 mb-5 w-full flex flex-col gap-2 text-left border border-red-200"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                      <span className="font-medium leading-relaxed">{authError}</span>
                    </div>
                    {unauthorizedDomain && (
                      <div className="bg-white/80 border border-red-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                        <code className="font-mono text-[10px] text-red-900 break-all">{unauthorizedDomain}</code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(unauthorizedDomain);
                            setCopiedDomain(true);
                            setTimeout(() => setCopiedDomain(false), 2000);
                          }}
                          className="shrink-0 bg-red-700 text-white px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                        >
                          {copiedDomain ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedDomain ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Direct Email & Password Admin Form */}
                <form onSubmit={handleLogin} className="w-full space-y-3 mb-4">
                  <div className="space-y-1 text-left">
                    <label className="text-[10px] font-bold text-[#1b3022] uppercase tracking-widest pl-1">Usuário / E-mail</label>
                    <input
                      type="email"
                      placeholder="seu@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1b3022]/15 focus:bg-white transition-all"
                      required
                    />
                  </div>
                  <div className="space-y-1 text-left">
                    <label className="text-[10px] font-bold text-[#1b3022] uppercase tracking-widest pl-1">Senha</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-4 pr-11 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1b3022]/15 focus:bg-white transition-all"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                        title={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-gray-400 hover:text-[#1b3022] hover:bg-gray-100 transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full bg-[#1b3022] text-gold-soft py-3.5 rounded-xl font-serif text-xs tracking-[0.2em] uppercase hover:bg-[#112016] transition-all disabled:opacity-50 cursor-pointer shadow-md active:scale-[0.98] font-bold"
                  >
                    {authLoading ? "Autenticando..." : "Entrar com Usuário e Senha"}
                  </button>
                </form>

                <div className="relative flex py-3 items-center w-full">
                  <div className="flex-grow border-t border-gray-100"></div>
                  <span className="flex-shrink mx-3 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    ou
                  </span>
                  <div className="flex-grow border-t border-gray-100"></div>
                </div>

                {/* Direct Google Sign-In CTA */}
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={authLoading}
                  className="w-full bg-white hover:bg-gray-50 border-2 border-[#1b3022]/15 hover:border-[#1b3022] text-[#1b3022] py-3 px-5 rounded-xl font-serif text-xs sm:text-sm uppercase tracking-widest font-bold flex items-center justify-center gap-3 shadow-sm transition-all cursor-pointer disabled:opacity-60 active:scale-[0.98]"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                  <span>{authLoading ? 'Conectando com o Google...' : 'Conectar com o Google'}</span>
                </button>
              </div>
            </div>
          ) : !isAdminUser ? (
            /* Logged in but not verified/authorized admin */
            <div className="flex-1 flex flex-col items-center justify-center py-12 px-6 text-center max-w-md mx-auto">
              <div className="w-14 h-14 rounded-full bg-amber-50 flex items-center justify-center mb-4">
                {isUnverifiedAdminEmail ? <Mail className="w-7 h-7 text-amber-700" /> : <AlertCircle className="w-7 h-7 text-red-600" />}
              </div>
              <h4 className="font-serif text-xl font-bold text-gray-800">
                {isUnverifiedAdminEmail ? 'Confirme seu E-mail em 1 Clique' : 'Acesso Restrito'}
              </h4>
              <p className="font-sans text-xs text-gray-500 mt-2 mb-5 leading-relaxed">
                {isUnverifiedAdminEmail ? (
                  <>
                    Você entrou com <strong className="text-gray-700">{currentUser.email}</strong> usando e-mail e senha.
                    Como sua conta ainda não teve o e-mail confirmado no Firebase, envie o link de confirmação abaixo ou clique em <strong className="text-[#102416]">Conectar com Google</strong> para acesso imediato.
                  </>
                ) : (
                  <>
                    Você fez login com o e-mail <strong className="text-gray-700">{currentUser.email}</strong>. 
                    Somente o e-mail de administrador cadastrado possui acesso de edição completa.
                  </>
                )}
              </p>

              {authInfo && (
                <div className="bg-emerald-50 text-emerald-900 text-xs rounded-xl p-3 mb-4 w-full text-left border border-emerald-200 leading-relaxed">
                  {authInfo}
                </div>
              )}

              {authError && (
                <div className="bg-red-50 text-red-800 text-xs rounded-xl p-3 mb-4 w-full text-left border border-red-200 space-y-2">
                  <p>{authError}</p>
                  {unauthorizedDomain && (
                    <div className="bg-white/80 border border-red-200 rounded-lg p-2 flex items-center justify-between gap-2">
                      <code className="font-mono text-[10px] text-red-900 break-all">{unauthorizedDomain}</code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(unauthorizedDomain);
                          setCopiedDomain(true);
                          setTimeout(() => setCopiedDomain(false), 2000);
                        }}
                        className="shrink-0 bg-red-700 text-white px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                      >
                        {copiedDomain ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2.5 w-full">
                {isUnverifiedAdminEmail && (
                  <>
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={handleSendVerificationEmail}
                      className="w-full bg-[#1b3022] hover:bg-[#112016] text-gold-soft font-serif text-xs uppercase tracking-widest px-5 py-3 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer font-bold shadow-md disabled:opacity-60"
                    >
                      <Mail className="w-4 h-4" />
                      <span>Enviar Link de Verificação no E-mail</span>
                    </button>
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={handleRefreshVerifiedAdmin}
                      className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-serif text-xs uppercase tracking-widest px-5 py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer font-bold disabled:opacity-60"
                    >
                      <RefreshCw className={`w-4 h-4 ${authLoading ? 'animate-spin' : ''}`} />
                      <span>Já confirmei — Entrar no Painel</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleSwitchToGoogleAdmin}
                  className="w-full bg-white hover:bg-gray-50 border border-[#1b3022]/20 text-[#1b3022] font-serif text-xs uppercase tracking-widest px-5 py-3 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer font-bold shadow-xs disabled:opacity-60"
                >
                  <span>{authLoading ? 'Abrindo Google...' : 'Conectar com Google'}</span>
                </button>
                <button 
                  type="button"
                  onClick={logout}
                  className="w-full bg-red-50 text-red-700 hover:bg-red-100 font-serif text-xs uppercase tracking-widest px-5 py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer font-bold"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Voltar e Trocar Usuário</span>
                </button>
              </div>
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
                  { id: 'album', label: 'Álbum do Casal', icon: Camera },
                  { id: 'album_compartilhado', label: 'Álbum Compartilhado', icon: Image },
                  { id: 'presentes', label: 'Lista de Presentes', icon: GiftIcon },
                  { id: 'musicas', label: 'Músicas Sugeridas', icon: Music },
                  { id: 'rsvps', label: 'Confirmações (RSVPs)', icon: Users },
                  { id: 'convidados', label: 'Lista de Convidados', icon: Check },
                  { id: 'cha_panela', label: 'Chá de Panela', icon: Sparkles },
                  { id: 'cha_lingerie', label: 'Chá de Lingerie', icon: Heart },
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

                <div className="mt-4 border-t border-[#1b3022]/5 pt-4 space-y-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await flushPendingSettings();
                      setIsVisualEditing(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-gold-soft/15 hover:bg-gold-soft/25 text-[#1b3022] rounded-xl text-[10px] uppercase font-serif tracking-widest font-bold transition-all cursor-pointer border border-gold-soft/30"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-gold-soft" />
                    <span>Editar Direto na Página</span>
                  </button>
                  <div className="bg-emerald-deep/5 rounded-xl p-3 text-[10px] font-mono text-emerald-deep">
                    Conectado: {currentUser?.email}
                  </div>
                  <button 
                    type="button"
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

                {/* Centered Confirmation Modal rendered via Portal so it is always visible regardless of scroll */}
                {confirmAction && typeof document !== 'undefined' && createPortal(
                  <div
                    className="fixed inset-0 z-[10060] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
                    onClick={() => {
                      if (!confirmLoading) setConfirmAction(null);
                    }}
                  >
                    <div
                      className="w-full max-w-md bg-white border border-amber-200 rounded-2xl p-6 shadow-2xl space-y-5 text-left"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                          <AlertCircle className="w-5 h-5 text-amber-700" />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <h4 className="font-serif text-lg font-bold text-[#1b3022]">
                            Confirmar ação
                          </h4>
                          <p className="text-sm text-gray-700 leading-relaxed">
                            {confirmAction.message}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
                        <button
                          type="button"
                          disabled={confirmLoading}
                          onClick={() => setConfirmAction(null)}
                          className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-gray-50 transition-colors"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={confirmLoading}
                          onClick={() => {
                            const pending = confirmAction;
                            setConfirmAction(null);
                            setConfirmLoading(false);
                            void Promise.resolve(pending.onConfirm()).catch((err: any) => {
                              showFeedback('error', err?.message || 'Erro ao executar ação no banco de dados.');
                            });
                          }}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
                        >
                          Confirmar
                        </button>
                      </div>
                    </div>
                  </div>,
                  document.body
                )}

                {/* Live Single Batch Album Upload Progress Banner */}
                {batchAlbumUploadState && (
                  <div className="mb-5 rounded-2xl p-4 bg-[#1b3022] text-white border border-gold-soft/35 space-y-2 shadow-md">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Loader2 className="w-4 h-4 text-gold-soft animate-spin shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-white truncate block">
                            {batchAlbumUploadState.phase === 'saving'
                              ? `Salvando lote (${batchAlbumUploadState.total} mídias) no Firebase...`
                              : batchAlbumUploadState.phase === 'optimizing'
                              ? `Otimizando mídia (${batchAlbumUploadState.current} de ${batchAlbumUploadState.total})...`
                              : `Enviando lote do álbum (${batchAlbumUploadState.current} de ${batchAlbumUploadState.total})`}
                          </span>
                          <span className="text-[10px] text-white/75 block truncate">
                            {batchAlbumUploadState.stage
                              ? `${batchAlbumUploadState.currentFileName} · ${batchAlbumUploadState.stage}`
                              : batchAlbumUploadState.currentFileName}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs font-bold text-gold-soft tabular-nums">
                          {batchAlbumUploadState.percent}% ({formatFileSize(batchAlbumUploadState.loadedBytes)} /{' '}
                          {formatFileSize(batchAlbumUploadState.totalBytes)})
                        </span>
                        {batchAlbumUploadState.phase !== 'saving' && (
                          <button
                            type="button"
                            onClick={() => batchUploadAbortRef.current?.abort()}
                            className="text-[11px] font-bold text-rose-300 hover:underline cursor-pointer"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-2 bg-white/15 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gold-soft transition-all duration-200"
                        style={{ width: `${batchAlbumUploadState.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Live Heavy Video / Media Upload Progress Banner */}
                {mediaUploadState && (
                  <div className="mb-5 rounded-2xl p-4 bg-emerald-50 border border-emerald-200 space-y-2 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Loader2 className="w-4 h-4 text-[#1b3022] animate-spin shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#1b3022] truncate block">
                            {String(mediaUploadState.stage || '').toLowerCase().includes('otimiz')
                              ? `Otimizando ${mediaUploadState.label}`
                              : `Enviando ${mediaUploadState.label}`}
                          </span>
                          {mediaUploadState.stage && (
                            <span className="text-[10px] text-emerald-800 block truncate">
                              {mediaUploadState.stage}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs font-bold text-emerald-900">
                          {mediaUploadState.percent}% ({formatFileSize(mediaUploadState.loadedBytes)} / {formatFileSize(mediaUploadState.totalBytes)})
                        </span>
                        <button
                          type="button"
                          onClick={() => mediaUploadAbortRef.current?.abort()}
                          className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                    <div className="w-full h-2 bg-emerald-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1b3022] transition-all duration-200"
                        style={{ width: `${mediaUploadState.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Global Panel Feedback / Firestore & GitHub Error Banner */}
                {(() => {
                  const visibleErrorMsg =
                    syncError ||
                    (panelFeedback?.type === 'error' ? panelFeedback.message : null) ||
                    giftsError ||
                    albumError ||
                    rsvpsError ||
                    (githubSyncStatus === 'error' ? githubSyncMessage : null);

                  if (!visibleErrorMsg && !panelFeedback) return null;

                  const isErrorState = Boolean(visibleErrorMsg);
                  const bannerText = visibleErrorMsg || panelFeedback?.message || '';

                  return (
                    <div
                      role={isErrorState ? 'alert' : 'status'}
                      className={`mb-5 rounded-2xl p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
                        isErrorState
                          ? 'bg-red-50 border-red-300 text-red-800 shadow-sm'
                          : panelFeedback?.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {isErrorState ? (
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                        ) : (
                          <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                        )}
                        <span className="font-medium leading-relaxed break-words">{bannerText}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center flex-wrap">
                        {(() => {
                          const match = bannerText.match(/https:\/\/console\.firebase\.google\.com\/[^\s)]+/i);
                          if (!match) return null;
                          return (
                            <a
                              href={match[0]}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bg-[#1b3022] hover:bg-emerald-900 text-white px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-colors"
                            >
                              Abrir Console Firebase
                            </a>
                          );
                        })()}
                        {(panelFeedback?.requiresReauth ||
                          bannerText.toLowerCase().includes('sessão expirada') ||
                          bannerText.toLowerCase().includes('faça login')) && (
                          <button
                            type="button"
                            onClick={() => {
                              clearSyncError();
                              setPanelFeedback(null);
                              void reauthenticateAdmin();
                            }}
                            className="bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                          >
                            Entrar novamente
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            clearSyncError();
                            setPanelFeedback(null);
                          }}
                          className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })()}
                
                {activeTab === 'geral' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Configurações do Casamento</h3>
                        <p className="text-[11px] text-gray-500">
                          Qualquer alteração abaixo é salva automaticamente no Firebase e publicada no GitHub quando configurado.
                        </p>
                      </div>
                      <button 
                        type="button"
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
                        <span>Alterações salvas permanentemente no Firebase!</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Título da Seção de Localização</label>
                        <input 
                          type="text" 
                          value={formSettings.eventLocationTitle ?? 'Local e Informações'}
                          onChange={(e) => handleSettingChange({ eventLocationTitle: e.target.value })}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Descrição do Local (Texto Principal)</label>
                        <textarea 
                          rows={3}
                          value={formSettings.eventDescription ?? ''}
                          onChange={(e) => handleSettingChange({ eventDescription: e.target.value })}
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
                              onChange={(e) => handleSettingChange({ playlistTitle: e.target.value })}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Subtítulo da Playlist</label>
                            <textarea 
                              rows={2}
                              value={formSettings.playlistSubtitle || ''}
                              onChange={(e) => handleSettingChange({ playlistSubtitle: e.target.value })}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>

                          {/* Playlist Cover Overrides */}
                          <div className="space-y-2 pt-2">
                             <label className="text-[10px] font-semibold text-gray-500 uppercase">Capas das Músicas Padrão (Fotos ou Vídeos)</label>
                             <div className="grid grid-cols-5 gap-2">
                               {[1, 2, 3, 4, 5].map((num) => {
                                 const coverVal = formSettings[`playlistCover${num}` as keyof Settings] as string;
                                 return (
                                     <div key={num} className="space-y-1">
                                       <div className="relative aspect-square bg-gray-50 rounded-lg border border-dashed border-gray-300 flex items-center justify-center overflow-hidden group">
                                         {coverVal ? (
                                            <>
                                              {isVideoMediaUrl(normalizeGitHubUploadsUrl(coverVal)) ? (
                                                <video src={normalizeGitHubUploadsUrl(coverVal)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                              ) : (
                                                <img src={normalizeGitHubUploadsUrl(coverVal)} loading="lazy" decoding="async" className="w-full h-full object-cover" alt="" />
                                              )}
                                              <button 
                                                type="button"
                                                onClick={() => handleSettingChange({ [`playlistCover${num}`]: '' } as Partial<Settings>, true)}
                                                className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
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
                                                accept={ALL_MEDIA_ACCEPT}
                                                onChange={(e) => handleFileUpload(e, (url) => handleSettingChange({ [`playlistCover${num}`]: url } as Partial<Settings>, true), { folder: 'playlist_covers', preset: 'auto' })}
                                              />
                                            </label>
                                         )}
                                       </div>
                                       <button
                                         type="button"
                                         onClick={() =>
                                           openCoupleAlbumPicker(
                                             `Capa da Música ${num}`,
                                             coverVal,
                                             (url) => handleSettingChange({ [`playlistCover${num}`]: url } as Partial<Settings>, true)
                                           )
                                         }
                                         title="Escolher do álbum do casal"
                                         className="w-full py-0.5 rounded bg-[#dfccb7]/40 hover:bg-[#dfccb7] text-[#1b3022] text-[8px] font-bold uppercase tracking-wider flex items-center justify-center gap-0.5 cursor-pointer"
                                       >
                                         <Images className="w-2.5 h-2.5" />
                                         <span>Álbum</span>
                                       </button>
                                     </div>
                                   );
                                 })}
                               </div>
                               <p className="text-[9px] text-gray-400 italic">Altere as fotos ou vídeos das capas das 5 primeiras músicas padrão, ou escolha do Álbum do Casal.</p>
                            </div>

                          <div className="space-y-1.5 pt-2">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Vídeo de Fundo da Playlist (Opcional - MP4/URL)</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="url"
                                value={formSettings.playlistVideoUrl || ''}
                                onChange={(e) => handleSettingChange({ playlistVideoUrl: e.target.value })}
                                placeholder="Cole link MP4 ou deixe vazio para animação automática"
                                className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-[#1b3022]"
                              />
                              <label className="px-3 py-2 bg-[#1b3022] text-white rounded-xl text-[10px] uppercase tracking-wider font-semibold cursor-pointer hover:bg-[#112016] shrink-0">
                                Enviar Vídeo
                                <input
                                  type="file"
                                  className="hidden"
                                  accept="video/mp4,video/webm,video/*"
                                  onChange={(e) => handleFileUpload(e, (url) => handleSettingChange({ playlistVideoUrl: url }, true), { folder: 'playlist_video', preset: 'video' })}
                                />
                              </label>
                            </div>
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
                              onChange={(e) => handleSettingChange({ giftListTitle: e.target.value })}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Subtítulo da Lista</label>
                            <input 
                              type="text" 
                              value={formSettings.giftListSubtitle || ''}
                              onChange={(e) => handleSettingChange({ giftListSubtitle: e.target.value })}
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
                          onChange={(e) => handleSettingChange({ giftListDescription: e.target.value })}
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
                              onChange={(e) => handleSettingChange({ openLetterSectionTitle: e.target.value })}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Subtítulo da Seção</label>
                            <input 
                              type="text" 
                              value={formSettings.openLetterSectionSubtitle || ''}
                              onChange={(e) => handleSettingChange({ openLetterSectionSubtitle: e.target.value })}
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
                              onChange={(e) => handleSettingChange({ rsvpSectionTitle: e.target.value })}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Data Limite de Confirmação (Site e WhatsApp)</label>
                            <input 
                              type="text" 
                              value={formSettings.rsvpDeadline || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                const sub = (formSettings.rsvpSectionSubtitle || '').trim();
                                const syncSub = !sub || sub.toLowerCase().startsWith('por favor, confirme até');
                                handleSettingChange({
                                  rsvpDeadline: val,
                                  ...(syncSub ? { rsvpSectionSubtitle: val ? `Por favor, confirme até ${val}.` : '' } : {}),
                                });
                              }}
                              placeholder="Ex: 07 de fevereiro de 2027"
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1 md:col-span-2">
                            <label className="text-[10px] font-semibold text-gray-500 uppercase">Texto de Prazo Exibido na Seção RSVP</label>
                            <input 
                              type="text" 
                              value={formSettings.rsvpSectionSubtitle || ''}
                              onChange={(e) => handleSettingChange({ rsvpSectionSubtitle: e.target.value })}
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
                                  newColors[i] = { ...newColors[i], color: e.target.value };
                                  handleSettingChange({ restrictedColors: newColors });
                                }}
                                className="w-8 h-8 rounded-lg cursor-pointer border-none bg-transparent"
                              />
                              <input 
                                type="text" 
                                value={c.name}
                                onChange={(e) => {
                                  const newColors = [...(formSettings.restrictedColors || [])];
                                  newColors[i] = { ...newColors[i], name: e.target.value };
                                  handleSettingChange({ restrictedColors: newColors });
                                }}
                                className="flex-1 bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs"
                              />
                              <button 
                                type="button"
                                onClick={() => {
                                  const newColors = (formSettings.restrictedColors || []).filter((_, idx) => idx !== i);
                                  handleSettingChange({ restrictedColors: newColors }, true);
                                }}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          <button 
                            type="button"
                            onClick={() => {
                              const newColors = [...(formSettings.restrictedColors || []), { name: 'Nova Cor', color: '#000000' }];
                              handleSettingChange({ restrictedColors: newColors }, true);
                            }}
                            className="flex items-center justify-center gap-2 border-2 border-dashed border-gray-200 rounded-xl p-3 text-gray-400 hover:text-[#1b3022] hover:border-[#1b3022]/20 transition-all text-xs font-bold uppercase cursor-pointer"
                          >
                            <Plus className="w-4 h-4" /> Add Cor
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Data do Casamento (reinicia a contagem)</label>
                        <input 
                          type="text" 
                          value={formSettings.eventDate}
                          onChange={(e) => handleSettingChange({ eventDate: e.target.value })}
                          placeholder="Ex: Domingo, 07 de Março de 2027 ou 07/03/2027"
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>
                      
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Horário</label>
                        <input 
                          type="text" 
                          value={formSettings.eventTime}
                          onChange={(e) => handleSettingChange({ eventTime: e.target.value })}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Localização / Nome do Local</label>
                        <input 
                          type="text" 
                          value={formSettings.eventLocation}
                          onChange={(e) => handleSettingChange({ eventLocation: e.target.value })}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Endereço Completo</label>
                        <input 
                          type="text" 
                          value={formSettings.eventAddress}
                          onChange={(e) => handleSettingChange({ eventAddress: e.target.value })}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Google Maps Link (Código src do Iframe)</label>
                        <input 
                          type="text" 
                          value={formSettings.eventMapsLink}
                          onChange={(e) => handleSettingChange({ eventMapsLink: e.target.value })}
                          placeholder="https://www.google.com/maps/embed?..."
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Chave Pix</label>
                        <input 
                          type="text" 
                          value={formSettings.pixKey}
                          onChange={(e) => handleSettingChange({ pixKey: e.target.value })}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Nome do Beneficiário Pix</label>
                        <input 
                          type="text" 
                          value={formSettings.pixName}
                          onChange={(e) => handleSettingChange({ pixName: e.target.value })}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 bg-emerald-50/60 border border-emerald-900/10 rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="font-serif text-sm font-bold text-[#1b3022]">Integração de Pagamento (API InfinitePay)</h4>
                            <p className="text-[10px] text-gray-500">
                              Parcelamentos, taxas e formas de pagamento já são aplicados automaticamente pela API conectada ao servidor.
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                              infinitePayStatus.configured
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : 'bg-amber-100 text-amber-900 border-amber-300'
                            }`}
                          >
                            {infinitePayStatus.hasApiKey
                              ? 'API Ativa no Servidor'
                              : infinitePayStatus.configured
                              ? 'Ativa via Servidor'
                              : 'Aguardando Chave no Servidor'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-gray-600 uppercase">URL da API de Checkout (troque se mudar de API)</label>
                            <input 
                              type="url" 
                              value={formSettings.infinitePayApiUrl ?? infinitePayStatus.defaultApiUrl}
                              placeholder="https://api.checkout.infinitepay.io/links"
                              onChange={(e) => handleSettingChange({ infinitePayApiUrl: e.target.value })}
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-[#1b3022]"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-gray-600 uppercase">Link Fixo Alternativo (Opcional)</label>
                            <input 
                              type="text" 
                              value={formSettings.infinitePayLink || ''}
                              placeholder="https://checkout.infinitepay.io/..."
                              onChange={(e) => handleSettingChange({ infinitePayLink: e.target.value })}
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-[#1b3022]"
                            />
                          </div>
                        </div>

                        <p className="text-[10px] text-gray-500 italic">
                          A chave secreta da API (<code className="font-mono">INFINITEPAY_API_KEY</code>) fica protegida nas variáveis de ambiente do servidor e não precisa ser digitada aqui.
                        </p>
                      </div>

                      {/* Auto-Sync GitHub + Firebase Storage Rules & JSON Backup */}
                      <div className="col-span-1 md:col-span-2 bg-emerald-50/50 border border-[#1b3022]/15 rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <GitBranch className="w-4 h-4 text-[#1b3022] mt-0.5 shrink-0" />
                            <div>
                              <h4 className="font-serif text-sm font-bold text-[#1b3022]">
                                Publicação Automática no GitHub
                              </h4>
                              <p className="text-[11px] text-gray-600">
                                {githubStatus.configured
                                  ? `Conectado a ${githubStatus.owner}/${githubStatus.repo} (branch ${githubStatus.branch || 'main'}). Dados e mídias são gravados automaticamente no repositório.`
                                  : `Configure no servidor (${(githubStatus.missing || ['GITHUB_TOKEN', 'GITHUB_OWNER', 'GITHUB_REPO']).join(', ')}) para commitar dados e mídias direto no GitHub.`}
                              </p>
                              {(githubSyncMessage || lastGitHubCommit) && (
                                <p className="text-[10px] font-mono text-[#1b3022]/75 mt-1">
                                  {githubSyncMessage}
                                  {lastGitHubCommit ? ` • Commit ${lastGitHubCommit.slice(0, 7)}` : ''}
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={githubSyncStatus === 'syncing' || isSavingSettings}
                            onClick={async () => {
                              clearSyncError();
                              setPanelFeedback(null);
                              await flushPendingSettings();
                              const res = await syncSiteToGitHub('manual_publish');
                              if (res.ok && res.githubSynced) {
                                showFeedback(
                                  'success',
                                  `Site e mídias sincronizados no GitHub${res.commitSha ? ` (${res.commitSha.slice(0, 7)})` : ''}!`
                                );
                              } else if (res.ok) {
                                showFeedback('info', 'Snapshot local salvo em public/site-data/wedding-state.json.');
                              } else {
                                showFeedback('error', res.error || 'Falha ao sincronizar com o GitHub.', 8000);
                              }
                            }}
                            className="bg-[#1b3022] hover:bg-[#112016] disabled:opacity-60 text-white px-3.5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                          >
                            {githubSyncStatus === 'syncing' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5 text-gold-soft" />
                            )}
                            <span>{githubSyncStatus === 'syncing' ? 'Enviando...' : 'Publicar no GitHub Agora'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="col-span-1 md:col-span-2 bg-gray-50 border border-[#1b3022]/15 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Shield className="w-4 h-4 text-[#1b3022]" />
                          <div>
                            <h4 className="font-serif text-sm font-bold text-[#1b3022]">Backup em JSON</h4>
                            <p className="text-[10px] text-gray-500">
                              Exporte uma cópia de segurança completa das configurações, presentes, álbum e convidados.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleExportBackupJson}
                          className="bg-[#1b3022] hover:bg-[#112016] text-white px-3.5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-gold-soft" />
                          <span>Exportar Backup JSON</span>
                        </button>
                      </div>

                      <div className="col-span-1 md:col-span-2 bg-gray-50 border border-gray-100 rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-[#1b3022] uppercase tracking-wider">Modo de Exibição ao Abrir a Carta</label>
                          <div className="flex flex-wrap gap-1.5">
                            {([
                              { id: 'image', label: 'Imagem / Arte' },
                              { id: 'text', label: 'Carta Escrita' },
                              { id: 'video_text', label: 'Carta Escrita + Vídeo embaixo' },
                            ] as const).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleSettingChange({ coverLetterMode: opt.id }, true)}
                                className={`px-3 py-1.5 rounded-xl text-[10px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-all ${
                                  (formSettings.coverLetterMode || 'image') === opt.id
                                    ? 'bg-[#1b3022] text-gold-soft shadow'
                                    : 'bg-white border border-gray-200 text-[#1b3022] hover:bg-gray-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Título da Carta Aberta</label>
                        <input 
                          type="text" 
                          value={formSettings.coverLetterTitle}
                          onChange={(e) => handleSettingChange({ coverLetterTitle: e.target.value })}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase">Conteúdo da Carta Aberta</label>
                        <textarea 
                          rows={4}
                          value={formSettings.coverLetterContent}
                          onChange={(e) => handleSettingChange({ coverLetterContent: e.target.value })}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase font-bold">Mídia de Capa Principal (Foto ou Vídeo Hero)</label>
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            placeholder="Link da foto ou vídeo MP4 de fundo principal" 
                            value={formSettings.heroImage || ''}
                            onChange={(e) => handleSettingChange({ heroImage: e.target.value })}
                            className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                          />
                          <label className="bg-[#1b3022] text-white p-2 rounded-xl cursor-pointer hover:bg-[#112016] transition-all flex items-center justify-center">
                            <Plus className="w-4 h-4" />
                            <input 
                              type="file" 
                              accept={ALL_MEDIA_ACCEPT} 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, (url) => handleSettingChange({ heroImage: url }, true), { folder: 'hero_cover', preset: 'photo' })}
                            />
                          </label>
                        </div>
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          {renderPickFromCoupleAlbumButton(
                            'Capa Principal (Hero)',
                            formSettings.heroImage,
                            (url) => handleSettingChange({ heroImage: url }, true),
                            true
                          )}
                        </div>
                        <p className="text-[9px] text-gray-400">Aceita fotos e vídeos pesados em 4K (MP4/MOV/URL). Essa é a mídia que aparece logo no topo do site.</p>
                      </div>

                      <div className="col-span-1 md:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-gray-500 uppercase font-bold">Mídia da Carta (Vídeo 4K/5+min ou Foto)</label>
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            placeholder="Link do vídeo ou foto (ou faça upload ao lado)" 
                            value={formSettings.coverLetterMediaUrl || ''}
                            onChange={(e) => handleSettingChange({ coverLetterMediaUrl: e.target.value })}
                            className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-[#1b3022]"
                          />
                          <label className="bg-[#1b3022] text-white p-2 rounded-xl cursor-pointer hover:bg-[#112016] transition-all flex items-center justify-center">
                            <Plus className="w-4 h-4" />
                            <input 
                              type="file" 
                              accept={ALL_MEDIA_ACCEPT} 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, (url) => handleSettingChange({ coverLetterMediaUrl: url }, true), { folder: 'open_letter', preset: 'auto' })}
                            />
                          </label>
                        </div>
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          {renderPickFromCoupleAlbumButton(
                            'Mídia da Carta',
                            formSettings.coverLetterMediaUrl,
                            (url) => handleSettingChange({ coverLetterMediaUrl: url }, true),
                            true
                          )}
                        </div>
                        <p className="text-[9px] text-gray-400">Envie vídeos profissionais em 4K ou fotos pelo botão + (ou cole o link direto).</p>
                      </div>

                      <div className="col-span-1 md:col-span-2 border-t border-gray-100 pt-4 mt-2">
                        {renderWhitelistToggleCard()}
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
                              key={formSettings.eventDate || 'share-title-input'}
                              type="text" 
                              defaultValue={`${formSettings.heroTitle || 'Laianny & João'} — Piquenique de Casamento • ${formSettings.heroSubtitle || formSettings.eventDate || '07 de Março de 2027'}`}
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
                                const currentUrl = OFFICIAL_WEDDING_SITE_URL;
                                const finalMsg = `*${titleVal}*\n\n${textVal}\n\nAcesse nosso site oficial: ${currentUrl}`;
                                
                                navigator.clipboard.writeText(finalMsg);
                                showFeedback('success', 'Mensagem personalizada de compartilhamento copiada!');
                              }}
                              className="flex-1 bg-[#1b3022] hover:bg-[#112016] text-[#dfccb7] py-2.5 px-4 rounded-xl text-xs uppercase tracking-widest font-bold font-serif flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copiar Texto de Convite
                            </button>

                            <a
                              href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                                `*${formSettings.heroTitle || 'Laianny & João'}*\n\nQueridos amigos! Convidamos você a celebrar este dia especial conosco. Confirme presença no site!\n\nAcesse nosso site oficial: ${OFFICIAL_WEDDING_SITE_URL}`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bg-emerald-deep hover:bg-emerald-800 text-white py-2.5 px-4 rounded-xl text-xs uppercase tracking-widest font-bold font-serif flex items-center justify-center gap-2 transition-all cursor-pointer border border-[#1b3022]/15 active:scale-95"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Compartilhar no WhatsApp
                            </a>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>
                )}

                {activeTab === 'album' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Álbum do Casal (Fotos &amp; Vídeos)</h3>
                        <p className="text-[11px] text-gray-500">
                          Galeria em largura total com envio múltiplo em lote único, prévia imediata no layout, exclusão instantânea e download exclusivo para o administrador.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isAdminUser && (
                          <button
                            type="button"
                            disabled={Boolean(migratingLegacyPhotos)}
                            onClick={() => void handleMigrateLegacyPhotosToGitHub()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-[#1b3022] border border-amber-300 text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-60 shadow-sm"
                          >
                            {migratingLegacyPhotos ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1b3022]" />
                                <span>{migratingLegacyPhotos.label}</span>
                              </>
                            ) : (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
                                <span>Migrar / Otimizar Fotos Antigas para o GitHub</span>
                              </>
                            )}
                          </button>
                        )}
                        {isAdminUser && (
                          <button
                            type="button"
                            disabled={Boolean(albumZipProgress)}
                            onClick={() => void handleDownloadAllAlbumPhotosZip()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#dfccb7]/35 text-[#1b3022] border border-[#1b3022]/25 text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-60 shadow-sm"
                          >
                            {albumZipProgress ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1b3022]" />
                                <span>{albumZipProgress.label}</span>
                              </>
                            ) : (
                              <>
                                <FileArchive className="w-3.5 h-3.5 text-gold-soft" />
                                <span>Baixar Fotos (.ZIP)</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await flushPendingSettings();
                            setIsVisualEditing(true);
                            window.setTimeout(() => {
                              document.getElementById('album')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }, 120);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1b3022] hover:bg-[#112016] text-white text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors"
                        >
                          <Maximize2 className="w-3.5 h-3.5 text-gold-soft" />
                          <span>Editar Álbum Direto na Página</span>
                        </button>
                      </div>
                    </div>

                    {/* Admin-Only Download Notice Bar */}
                    {isAdminUser && (
                      <div className="bg-[#fdfaf6] border border-[#1b3022]/10 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#1b3022]/80">
                        <div className="flex items-center gap-2">
                          <Shield className="w-4 h-4 text-gold-soft shrink-0" />
                          <span>
                            <strong>Área exclusiva do ADM:</strong> baixe todas as fotos do álbum em um único arquivo <strong>.ZIP</strong> no botão acima ou clique em <strong>Baixar</strong> em qualquer foto individual abaixo.
                          </span>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-[#1b3022]/60 uppercase">
                          {(albumItems.length > 0 ? albumItems : DEFAULT_ALBUM_ITEMS).filter(
                            (i) => i.mediaType !== 'video' && !isVideoMediaUrl(i.url)
                          ).length}{' '}
                          fotos
                        </span>
                      </div>
                    )}

                    {/* Real-Photo Independent Desktop & Mobile Album Layout Selector */}
                    <AlbumLayoutSelector
                      showViewportPreviewControls={false}
                      onLayoutChanged={handleAlbumLayoutChanged}
                      onError={(msg) => showFeedback('error', msg)}
                    />

                    {/* Album Section Heading Editor */}
                    <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Título da Seção</label>
                        <input
                          type="text"
                          value={formSettings.albumTitle || ''}
                          onChange={(e) => handleSettingChange({ albumTitle: e.target.value })}
                          placeholder="Álbum do Casal"
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-[#1b3022]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Subtítulo do Álbum</label>
                        <input
                          type="text"
                          value={formSettings.albumSubtitle || ''}
                          onChange={(e) => handleSettingChange({ albumSubtitle: e.target.value })}
                          placeholder="Nossos momentos favoritos em fotos e vídeos..."
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-[#1b3022]"
                        />
                      </div>
                    </div>

                    {/* Add / Edit Album Media Form + Immediate Batch Layout Preview */}
                    <form ref={albumFormRef} onSubmit={handleSaveAlbumForm} className="bg-emerald-50/40 rounded-3xl p-5 border border-[#1b3022]/15 space-y-4">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <h4 className="font-serif text-base font-bold text-[#1b3022] flex items-center gap-2">
                          <Camera className="w-4 h-4 text-gold-soft" />
                          <span>{editingAlbumId ? 'Editar Foto ou Vídeo do Álbum' : 'Adicionar Fotos ou Vídeos ao Álbum'}</span>
                        </h4>
                        <label className={`bg-[#1b3022] hover:bg-[#112016] text-gold-soft px-4 py-2 rounded-xl text-[11px] font-serif font-bold uppercase tracking-wider transition-all flex items-center gap-2 shadow ${isPreparingAlbumMedia ? 'opacity-75 cursor-wait' : 'cursor-pointer'}`}>
                          {isPreparingAlbumMedia ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Plus className="w-4 h-4" />
                          )}
                          <span>
                            {isPreparingAlbumMedia
                              ? `Convertendo & otimizando (${isPreparingAlbumMedia.done}/${isPreparingAlbumMedia.total})...`
                              : editingAlbumId
                              ? 'Trocar Arquivo'
                              : 'Selecionar Várias Fotos ou Vídeos (Lote)'}
                          </span>
                          <input
                            type="file"
                            multiple={!editingAlbumId}
                            disabled={Boolean(isPreparingAlbumMedia)}
                            accept={ALL_MEDIA_ACCEPT}
                            className="hidden"
                            onChange={handleAlbumFileUpload}
                          />
                        </label>
                      </div>

                      {(editingAlbumId || albumFormPreviewUrl || albumFormPendingObjectUrl || albumFormUrl) && (albumFormPreviewUrl || albumFormPendingObjectUrl || albumFormUrl) && (
                        <div className="bg-white rounded-2xl p-3.5 border border-[#1b3022]/15 flex flex-wrap items-center gap-4">
                          <div
                            onClick={() => {
                              if (albumFormType !== 'video' && !isVideoMediaUrl(albumFormUrl)) {
                                if (albumFormPendingFile) {
                                  setAlbumCropSession({
                                    mode: 'edit-form-replace',
                                    queue: [
                                      {
                                        key: editingAlbumId || `album-edit-${Date.now()}`,
                                        label: albumFormCaption || albumFormPendingFile.name || 'Foto em edição',
                                        file: albumFormPendingFile,
                                        previewDataUrl: albumFormPreviewUrl.startsWith('data:image/')
                                          ? albumFormPreviewUrl
                                          : undefined,
                                        initialFocusX: albumFormFocusX ?? 50,
                                        initialFocusY: albumFormFocusY ?? 25,
                                      },
                                    ],
                                    passthroughVideos: [],
                                  });
                                  return;
                                }
                                const existingTarget = editingAlbumId
                                  ? albumItems.find((i) => i.id === editingAlbumId)
                                  : undefined;
                                if (existingTarget) {
                                  handleOpenCropForSavedItem(existingTarget);
                                } else if (albumFormUrl) {
                                  setAlbumCropSession({
                                    mode: 'edit-form-replace',
                                    queue: [
                                      {
                                        key: editingAlbumId || `album-url-${Date.now()}`,
                                        label: albumFormCaption || 'Foto em edição',
                                        imageUrl: resolveSafeAlbumMediaUrl(albumFormUrl, editingAlbumId || undefined, 'image'),
                                        initialFocusX: albumFormFocusX ?? 50,
                                        initialFocusY: albumFormFocusY ?? 25,
                                      },
                                    ],
                                    passthroughVideos: [],
                                  });
                                }
                              }
                            }}
                            title={
                              albumFormType !== 'video' && !isVideoMediaUrl(albumFormUrl)
                                ? 'Clique para recortar ou enquadrar rosto'
                                : undefined
                            }
                            className={`w-24 h-24 rounded-xl overflow-hidden bg-[#f4efe7] border border-black/10 shrink-0 ${
                              albumFormType !== 'video' && !isVideoMediaUrl(albumFormUrl) ? 'cursor-pointer hover:ring-2 hover:ring-gold-soft' : ''
                            }`}
                          >
                            {albumFormType === 'video' || isVideoMediaUrl(albumFormUrl) ? (
                              albumFormPendingObjectUrl ? (
                                <video
                                  src={albumFormPendingObjectUrl}
                                  poster={albumFormPreviewUrl && albumFormPreviewUrl.startsWith('data:image/') ? albumFormPreviewUrl : undefined}
                                  muted
                                  playsInline
                                  autoPlay
                                  loop
                                  preload="metadata"
                                  onLoadedMetadata={(e) => {
                                    try {
                                      if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05;
                                    } catch {
                                      // ignore
                                    }
                                  }}
                                  className="w-full h-full object-cover object-center block"
                                />
                              ) : albumFormPreviewUrl && albumFormPreviewUrl.startsWith('data:image/') ? (
                                <img
                                  src={albumFormPreviewUrl}
                                  alt={albumFormCaption || 'Prévia do vídeo'}
                                  className="w-full h-full object-cover block"
                                />
                              ) : albumFormUrl ? (
                                <video
                                  src={resolveSafeAlbumMediaUrl(albumFormUrl, editingAlbumId || undefined, 'video')}
                                  muted
                                  playsInline
                                  autoPlay
                                  loop
                                  preload="metadata"
                                  onLoadedMetadata={(e) => {
                                    try {
                                      if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05;
                                    } catch {
                                      // ignore
                                    }
                                  }}
                                  className="w-full h-full object-cover object-center block"
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center bg-[#1b3022] text-gold-soft p-2 text-center">
                                  <Video className="w-5 h-5 mb-1" />
                                  <span className="text-[9px] font-bold uppercase">Vídeo</span>
                                </div>
                              )
                            ) : (
                              <img
                                src={
                                  albumFormPreviewUrl ||
                                  albumFormPendingObjectUrl ||
                                  resolveSafeAlbumMediaUrl(albumFormUrl, editingAlbumId || undefined, 'image')
                                }
                                alt={albumFormCaption || 'Foto em edição'}
                                referrerPolicy="no-referrer"
                                style={{
                                  objectPosition: `${albumFormFocusX ?? 50}% ${albumFormFocusY ?? 25}%`,
                                }}
                                className="w-full h-full object-cover block"
                              />
                            )}
                          </div>
                          <div className="flex-1 min-w-[200px] space-y-2">
                            <p className="text-xs font-serif font-bold text-[#1b3022]">
                              {albumFormType === 'video' || isVideoMediaUrl(albumFormUrl)
                                ? 'Vídeo selecionado para edição'
                                : albumFormPendingFile
                                ? 'Nova foto recortada (pronta para salvar)'
                                : 'Enquadramento & Recorte da Foto'}
                            </p>
                            <p className="text-[11px] text-gray-500">
                              {albumFormType === 'video' || isVideoMediaUrl(albumFormUrl)
                                ? 'Clique em "Salvar Alteração" para gravar ou troque o arquivo acima.'
                                : 'Clique na foto ou no botão abaixo para recortar com zoom e ajustar rostos.'}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              {albumFormType !== 'video' && !isVideoMediaUrl(albumFormUrl) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (albumFormPendingFile) {
                                      setAlbumCropSession({
                                        mode: 'edit-form-replace',
                                        queue: [
                                          {
                                            key: editingAlbumId || `album-edit-${Date.now()}`,
                                            label: albumFormCaption || albumFormPendingFile.name || 'Foto em edição',
                                            file: albumFormPendingFile,
                                            previewDataUrl: albumFormPreviewUrl.startsWith('data:image/')
                                              ? albumFormPreviewUrl
                                              : undefined,
                                            initialFocusX: albumFormFocusX ?? 50,
                                            initialFocusY: albumFormFocusY ?? 25,
                                          },
                                        ],
                                        passthroughVideos: [],
                                      });
                                      return;
                                    }
                                    const existingTarget = editingAlbumId
                                      ? albumItems.find((i) => i.id === editingAlbumId)
                                      : undefined;
                                    if (existingTarget) {
                                      handleOpenCropForSavedItem(existingTarget);
                                    } else if (albumFormUrl) {
                                      setAlbumCropSession({
                                        mode: 'edit-form-replace',
                                        queue: [
                                          {
                                            key: editingAlbumId || `album-url-${Date.now()}`,
                                            label: albumFormCaption || 'Foto em edição',
                                            imageUrl: resolveSafeAlbumMediaUrl(albumFormUrl, editingAlbumId || undefined, 'image'),
                                            initialFocusX: albumFormFocusX ?? 50,
                                            initialFocusY: albumFormFocusY ?? 25,
                                          },
                                        ],
                                        passthroughVideos: [],
                                      });
                                    }
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors shadow-sm"
                                >
                                  <Crop className="w-3.5 h-3.5" />
                                  <span>Recortar &amp; Enquadrar Rosto</span>
                                </button>
                              )}
                              {albumFormPendingFile && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    revokeManagedObjectUrl(albumFormPendingObjectUrl);
                                    setAlbumFormPendingFile(null);
                                    setAlbumFormPendingObjectUrl('');
                                    setAlbumFormPreviewUrl('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>Descartar Troca</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Staged Batch Preview inside Active Album Layout */}
                      {!editingAlbumId && stagedAlbumFiles.length > 0 && (
                        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#1b3022]/15 shadow-sm space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-serif font-bold text-[#1b3022]">
                                {batchAlbumUploadState
                                  ? `Enviando para o Álbum (${stagedAlbumFiles.length} na fila)`
                                  : `Arquivos na Fila / Pendentes (${stagedAlbumFiles.length})`}
                              </p>
                              <p className="text-[10px] text-gray-500">
                                {batchAlbumUploadState
                                  ? 'Otimizando e salvando cada mídia automaticamente no GitHub e no álbum.'
                                  : 'As fotos são enviadas automaticamente ao selecionar. Se alguma falhou, toque para recortar ou clique em "Reenviar Pendentes".'}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl">
                              <button
                                type="button"
                                onClick={() => setStagedPreviewViewport('desktop')}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                                  stagedPreviewViewport === 'desktop'
                                    ? 'bg-[#1b3022] text-white shadow-sm'
                                    : 'text-[#1b3022]/70 hover:text-[#1b3022]'
                                }`}
                              >
                                <Monitor className="w-3.5 h-3.5" />
                                <span>Computador</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setStagedPreviewViewport('mobile')}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                                  stagedPreviewViewport === 'mobile'
                                    ? 'bg-[#1b3022] text-white shadow-sm'
                                    : 'text-[#1b3022]/70 hover:text-[#1b3022]'
                                }`}
                              >
                                <Smartphone className="w-3.5 h-3.5" />
                                <span>Celular</span>
                              </button>
                            </div>
                          </div>

                          {/* Live Mosaic Preview simulating exact Desktop (4-col) / Mobile (2-col) Album Layout without overlapping buttons */}
                          {(() => {
                            const existingSorted = dedupeAlbumItems([...albumItems].sort(compareNumericOrder));
                            const previewCombined = [
                              ...existingSorted.map((item) => ({
                                key: item.id,
                                url: resolveSafeAlbumMediaUrl(item.url, item.id, item.mediaType),
                                posterUrl: item.posterUrl
                                  ? resolveSafeAlbumMediaUrl(item.posterUrl, undefined, 'image')
                                  : '',
                                isVideo: item.mediaType === 'video' || isVideoMediaUrl(item.url),
                                caption: item.caption || '',
                                focusX: item.focusX ?? 50,
                                focusY: item.focusY ?? 25,
                                isNew: false,
                                stagedId: '',
                                objectUrl: '',
                                stagedFile: undefined as File | undefined,
                                rawItem: item as AlbumItem | undefined,
                              })),
                              ...stagedAlbumFiles.map((staged) => ({
                                key: staged.id,
                                url: staged.previewUrl,
                                posterUrl: '',
                                isVideo: staged.mediaType === 'video',
                                caption: staged.caption || staged.file.name,
                                focusX: staged.focusX ?? 50,
                                focusY: staged.focusY ?? 25,
                                isNew: true,
                                stagedId: staged.id,
                                objectUrl: staged.objectUrl || '',
                                stagedFile: staged.file as File | undefined,
                                rawItem: undefined as AlbumItem | undefined,
                              })),
                            ];

                            const activePreset =
                              stagedPreviewViewport === 'mobile'
                                ? formSettings.albumLayoutMobile || 'editorial-mosaic'
                                : formSettings.albumLayout || 'editorial-mosaic';
                            const isClassic = activePreset === 'classic-grid';
                            const colCount = stagedPreviewViewport === 'mobile' ? 2 : 4;
                            const masonryCols = isClassic
                              ? null
                              : distributePreviewColumns(previewCombined, colCount);

                            const renderPreviewCard = (tile: (typeof previewCombined)[number]) => (
                              <div
                                key={`preview-${tile.key}`}
                                className={`overflow-hidden rounded-lg border flex flex-col bg-[#f4efe7] ${
                                  tile.isNew
                                    ? 'border-gold-soft ring-2 ring-gold-soft/50 shadow-sm'
                                    : 'border-black/10 opacity-90'
                                }`}
                              >
                                <div
                                  onClick={() => {
                                    if (tile.isVideo || batchAlbumUploadState) return;
                                    if (tile.isNew && tile.stagedId) {
                                      handleOpenCropForStagedItem(tile.stagedId);
                                    } else if (!tile.isNew && tile.rawItem) {
                                      handleOpenCropForSavedItem(tile.rawItem);
                                    }
                                  }}
                                  title={!tile.isVideo ? 'Clique para recortar / enquadrar rosto' : undefined}
                                  className={`relative w-full overflow-hidden bg-[#f4efe7] ${
                                    isClassic ? 'aspect-[4/3]' : ''
                                  } ${!tile.isVideo ? 'cursor-pointer group' : ''}`}
                                >
                                  {tile.isVideo ? (
                                    tile.isNew ? (
                                      tile.objectUrl ? (
                                        <div className={`relative w-full ${isClassic ? 'h-full' : ''}`}>
                                          <video
                                            src={tile.objectUrl}
                                            poster={tile.url && tile.url.startsWith('data:image/') ? tile.url : undefined}
                                            muted
                                            autoPlay
                                            loop
                                            playsInline
                                            preload="metadata"
                                            onLoadedMetadata={(e) => {
                                              try {
                                                if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05;
                                              } catch {
                                                // ignore
                                              }
                                            }}
                                            className={`w-full block ${
                                              isClassic ? 'h-full object-cover object-center' : 'aspect-[4/5] object-cover object-center'
                                            }`}
                                          />
                                          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 text-gold-soft text-[9px] font-bold uppercase">
                                            <Video className="w-2.5 h-2.5" />
                                            Vídeo
                                          </span>
                                        </div>
                                      ) : tile.url && tile.url.startsWith('data:image/') ? (
                                        <div className="relative w-full h-full">
                                          <img
                                            src={tile.url}
                                            alt={tile.caption || 'Prévia de vídeo'}
                                            className={`w-full block ${isClassic ? 'h-full object-cover' : 'h-auto object-cover'}`}
                                          />
                                          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 text-gold-soft text-[9px] font-bold uppercase">
                                            <Video className="w-2.5 h-2.5" />
                                            Vídeo
                                          </span>
                                        </div>
                                      ) : (
                                        <div className="w-full aspect-video flex flex-col items-center justify-center bg-[#1b3022] text-gold-soft p-3 text-center gap-1">
                                          <Video className="w-6 h-6" />
                                          <span className="text-[10px] font-serif font-bold text-white line-clamp-1">
                                            {tile.caption || 'Vídeo selecionado'}
                                          </span>
                                        </div>
                                      )
                                    ) : (
                                      <video
                                        src={tile.url}
                                        poster={tile.posterUrl || undefined}
                                        muted
                                        autoPlay
                                        loop
                                        playsInline
                                        preload="metadata"
                                        onLoadedMetadata={(e) => {
                                          try {
                                            if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05;
                                          } catch {
                                            // ignore
                                          }
                                        }}
                                        className={`w-full block ${
                                          isClassic ? 'h-full object-cover object-center' : 'h-auto object-cover object-center'
                                        }`}
                                      />
                                    )
                                  ) : tile.url ? (
                                    <img
                                      src={tile.url}
                                      alt={tile.caption || 'Foto do álbum'}
                                      referrerPolicy={tile.url.startsWith('data:') || tile.url.startsWith('blob:') ? undefined : 'no-referrer'}
                                      style={{ objectPosition: `${tile.focusX}% ${tile.focusY}%` }}
                                      onError={() => {
                                        if (tile.isNew && tile.stagedId) {
                                          setStagedAlbumFiles((prev) =>
                                            prev.map((s) =>
                                              s.id === tile.stagedId ? { ...s, previewUrl: '' } : s
                                            )
                                          );
                                        }
                                      }}
                                      className={`w-full block object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
                                        isClassic ? 'h-full' : 'aspect-[4/5]'
                                      }`}
                                    />
                                  ) : (
                                    <div className="w-full aspect-[4/5] flex items-center justify-center bg-[#ede6d9] text-[#1b3022]/60">
                                      <Loader2 className="w-5 h-5 animate-spin" />
                                    </div>
                                  )}
                                </div>

                                {/* Dedicated non-overlapping footer bar for new items (clean & clickable on mobile) */}
                                {tile.isNew && (
                                  <div className="px-2 py-2 bg-white border-t border-black/10 flex items-center justify-between gap-1.5">
                                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                      {!tile.isVideo ? (
                                        <button
                                          type="button"
                                          disabled={Boolean(batchAlbumUploadState)}
                                          onClick={() => handleOpenCropForStagedItem(tile.stagedId)}
                                          className="flex-1 min-w-0 min-h-[34px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] text-[10px] font-bold uppercase tracking-wide cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap touch-manipulation"
                                          title="Recortar e ajustar rosto"
                                        >
                                          <Crop className="w-3 h-3 shrink-0" />
                                          <span>Recortar</span>
                                        </button>
                                      ) : (
                                        <span className="px-2 py-1 rounded bg-[#dfccb7]/60 text-[#1b3022] text-[9px] font-bold uppercase tracking-wider shrink-0">
                                          Novo Vídeo
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      disabled={Boolean(batchAlbumUploadState)}
                                      onClick={() => handleRemoveStagedAlbumFile(tile.stagedId)}
                                      aria-label="Excluir da prévia"
                                      title="Excluir da prévia"
                                      className="w-8 h-8 rounded-lg bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0 touch-manipulation"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );

                            return (
                              <div
                                className={
                                  stagedPreviewViewport === 'mobile'
                                    ? 'max-w-[360px] mx-auto bg-[#fdfaf6] border-2 border-[#1b3022]/15 rounded-2xl p-2.5 shadow-inner'
                                    : 'w-full bg-[#fdfaf6] border border-[#1b3022]/10 rounded-xl p-2.5'
                                }
                              >
                                {isClassic ? (
                                  <div
                                    className={
                                      stagedPreviewViewport === 'mobile'
                                        ? 'grid grid-cols-2 gap-2'
                                        : 'grid grid-cols-2 md:grid-cols-4 gap-2'
                                    }
                                  >
                                    {previewCombined.map(renderPreviewCard)}
                                  </div>
                                ) : (
                                  <div
                                    className={
                                      stagedPreviewViewport === 'mobile'
                                        ? 'grid grid-cols-2 gap-2 items-start'
                                        : 'grid grid-cols-2 md:grid-cols-4 gap-2 items-start'
                                    }
                                  >
                                    {masonryCols!.map((colItems, colIdx) => (
                                      <div key={`staged-col-${colIdx}`} className="flex flex-col gap-2">
                                        {colItems.map(renderPreviewCard)}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* Quick Caption Editors for Newly Staged Files */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
                            {stagedAlbumFiles.map((staged, sIdx) => (
                              <div
                                key={`caption-row-${staged.id}`}
                                className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl p-2"
                              >
                                <span className="text-[10px] font-mono font-bold text-[#1b3022]/60 shrink-0">
                                  #{sIdx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={staged.caption}
                                  disabled={Boolean(batchAlbumUploadState)}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setStagedAlbumFiles((prev) =>
                                      prev.map((item) =>
                                        item.id === staged.id ? { ...item, caption: val } : item
                                      )
                                    );
                                  }}
                                  placeholder={`Legenda (${staged.file.name.slice(0, 18)})`}
                                  className="flex-1 min-w-0 bg-white border border-gray-200 rounded-lg px-2 py-1 text-[11px] focus:outline-[#1b3022]"
                                />
                                <button
                                  type="button"
                                  disabled={Boolean(batchAlbumUploadState)}
                                  onClick={() => handleRemoveStagedAlbumFile(staged.id)}
                                  className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer disabled:opacity-40"
                                  title="Remover este arquivo do lote"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              disabled={Boolean(batchAlbumUploadState)}
                              onClick={handleClearStagedAlbumFiles}
                              className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-serif font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                            >
                              Limpar Prévia
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(batchAlbumUploadState)}
                              onClick={() => void handleUploadStagedAlbumBatch()}
                              className="inline-flex items-center gap-2 bg-[#1b3022] hover:bg-[#112016] text-white px-5 py-2.5 rounded-xl text-xs font-serif font-bold uppercase tracking-wider cursor-pointer shadow-md disabled:opacity-60"
                            >
                              {batchAlbumUploadState ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin text-gold-soft" />
                                  <span>
                                    Enviando lote ({batchAlbumUploadState.current}/{batchAlbumUploadState.total}) ·{' '}
                                    {batchAlbumUploadState.percent}%
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Save className="w-4 h-4 text-gold-soft" />
                                  <span>
                                    Salvar e Enviar Lote para o GitHub ({stagedAlbumFiles.length}{' '}
                                    {stagedAlbumFiles.length === 1 ? 'mídia' : 'mídias'})
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="md:col-span-2 space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Link da Foto ou Vídeo (ou selecione em lote acima)</label>
                          <input
                            type="text"
                            placeholder="https://... ou selecione os arquivos pelo botão acima"
                            value={albumFormUrl}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAlbumFormUrl(val);
                              if (isVideoMediaUrl(val)) setAlbumFormType('video');
                            }}
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-mono focus:outline-[#1b3022]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Tipo de Mídia</label>
                          <select
                            value={albumFormType}
                            onChange={(e) => setAlbumFormType(e.target.value as 'image' | 'video')}
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-xs focus:outline-[#1b3022]"
                          >
                            <option value="image">Foto</option>
                            <option value="video">Vídeo</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Legenda opcional (ex: Nosso ensaio no pôr do sol)"
                          value={albumFormCaption}
                          onChange={(e) => setAlbumFormCaption(e.target.value)}
                          className="flex-1 min-w-[220px] bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-[#1b3022]"
                        />
                        {(editingAlbumId || albumFormPendingFile) && (
                          <button
                            type="button"
                            disabled={isSavingAlbumForm}
                            onClick={() => {
                              revokeManagedObjectUrl(albumFormPendingObjectUrl);
                              setEditingAlbumId(null);
                              setAlbumFormUrl('');
                              setAlbumFormPosterUrl('');
                              setAlbumFormPendingFile(null);
                              setAlbumFormPendingObjectUrl('');
                              setAlbumFormPreviewUrl('');
                              setAlbumFormCaption('');
                              setAlbumFormType('image');
                              setAlbumFormFocusX(undefined);
                              setAlbumFormFocusY(undefined);
                            }}
                            className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-xl text-xs font-serif font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                          >
                            Cancelar
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={isSavingAlbumForm}
                          className="inline-flex items-center gap-2 bg-[#1b3022] hover:bg-[#112016] text-white px-5 py-2 rounded-xl text-xs font-serif font-bold uppercase tracking-wider cursor-pointer shadow disabled:opacity-60"
                        >
                          {isSavingAlbumForm && <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-soft" />}
                          <span>
                            {isSavingAlbumForm
                              ? 'Enviando e Salvando...'
                              : editingAlbumId
                              ? 'Salvar Alteração'
                              : 'Adicionar Link ao Álbum'}
                          </span>
                        </button>
                      </div>
                    </form>

                    {/* Existing Album Items Grid with Instant Drag & Drop Reorder, 1-Click Delete, Batch Selection & Admin Download */}
                    {albumError && (
                      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-rose-800">
                        <div className="flex items-start gap-2.5 text-xs">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                          <span>{albumError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void reloadAlbum()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer shrink-0"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Tentar novamente</span>
                        </button>
                      </div>
                    )}

                    {albumLoading && albumItems.length === 0 ? (
                      <div className="bg-gray-50 border border-gray-200 rounded-3xl p-10 text-center space-y-2">
                        <Loader2 className="w-8 h-8 text-[#1b3022] animate-spin mx-auto" />
                        <p className="font-serif text-sm text-[#1b3022]">
                          Carregando fotos e vídeos do álbum no Firestore...
                        </p>
                      </div>
                    ) : albumItems.length === 0 ? (
                      <div className="bg-gray-50 border-2 border-dashed border-gray-200 rounded-3xl p-8 text-center space-y-3">
                        <Camera className="w-10 h-10 text-gray-300 mx-auto" />
                        <p className="font-serif text-sm text-gray-600">
                          O álbum está exibindo os registros iniciais do casal automaticamente.
                        </p>
                        <p className="text-[11px] text-gray-400">
                          Selecione fotos ou vídeos acima para enviar em lote, ou ative os registros iniciais para já reordená-los e editá-los.
                        </p>
                        <button
                          type="button"
                          disabled={isImportingDefaultAlbum}
                          onClick={() => void handleActivateDefaultAlbumItems()}
                          className="inline-flex items-center gap-2 bg-[#1b3022] hover:bg-[#112016] text-white px-4 py-2 rounded-xl text-xs font-serif font-bold uppercase tracking-wider cursor-pointer shadow disabled:opacity-60"
                        >
                          {isImportingDefaultAlbum ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-soft" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5 text-gold-soft" />
                          )}
                          <span>Ativar Fotos e Vídeo Iniciais para Reordenar</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Practical Reorder Hint + Live Saving Status Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#fdfaf6] border border-[#1b3022]/15 rounded-2xl px-4 py-2.5 text-xs">
                          <span className="text-[11px] font-serif text-[#1b3022] flex items-center gap-1.5">
                            <GripVertical className="w-4 h-4 text-gold-soft shrink-0" />
                            <span>
                              <strong>Reordenar Álbum:</strong> arraste qualquer card, escolha o número da posição ou use <strong>Topo / Subir / Descer / Fim</strong> — salva automaticamente no Firebase e reflete na hora na galeria.
                            </span>
                          </span>
                          {(isSavingAlbumOrder || hasUnsavedAlbumOrder) && (
                            <div className="flex items-center gap-2 shrink-0">
                              {isSavingAlbumOrder ? (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#1b3022] text-white text-[10px] font-bold uppercase tracking-wider">
                                  <Loader2 className="w-3 h-3 animate-spin text-gold-soft" />
                                  Salvando ordem...
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (albumOrderDebounceRef.current) {
                                        window.clearTimeout(albumOrderDebounceRef.current);
                                        albumOrderDebounceRef.current = null;
                                      }
                                      setDraftAlbumOrderIds(null);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-700 text-[10px] font-bold uppercase cursor-pointer"
                                  >
                                    Desfazer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void commitAlbumOrderIds(orderedAdminAlbum.map((i) => i.id))
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] text-[10px] font-bold uppercase tracking-wider cursor-pointer shadow-sm"
                                  >
                                    <Save className="w-3 h-3" />
                                    Salvar Ordem Agora
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Fast Batch Delete / Select Toolbar */}
                        {(() => {
                          const selectedCount = orderedAdminAlbum.filter((item) => selectedAlbumIds[item.id]).length;
                          const allSelected = selectedCount > 0 && selectedCount === orderedAdminAlbum.length;
                          return (
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (allSelected) {
                                    setSelectedAlbumIds({});
                                  } else {
                                    const next: Record<string, boolean> = {};
                                    orderedAdminAlbum.forEach((item) => {
                                      next[item.id] = true;
                                    });
                                    setSelectedAlbumIds(next);
                                  }
                                }}
                                className="inline-flex items-center gap-2 text-xs font-serif font-bold text-[#1b3022] cursor-pointer"
                              >
                                {allSelected ? (
                                  <CheckSquare className="w-4 h-4 text-[#1b3022]" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#1b3022]/50" />
                                )}
                                <span>
                                  {allSelected
                                    ? `Desmarcar tudo (${orderedAdminAlbum.length})`
                                    : `Selecionar tudo (${orderedAdminAlbum.length} itens no álbum)`}
                                </span>
                              </button>

                              {selectedCount > 0 && (
                                <button
                                  type="button"
                                  disabled={isDeletingAlbumBatch}
                                  onClick={() => void handleDeleteSelectedAlbumItems()}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50 shadow-sm"
                                >
                                  {isDeletingAlbumBatch ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>Excluir Selecionados ({selectedCount})</span>
                                </button>
                              )}
                            </div>
                          );
                        })()}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {orderedAdminAlbum.map((item, idx) => {
                            const isVid = item.mediaType === 'video' || isVideoMediaUrl(item.url);
                            const isSelected = Boolean(selectedAlbumIds[item.id]);
                            const isDragging = draggedAlbumId === item.id;
                            return (
                              <div
                                key={item.id}
                                draggable={!isSavingAlbumOrder}
                                onDragStart={(e) => {
                                  setDraggedAlbumId(item.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', item.id);
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = 'move';
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const sourceId = draggedAlbumId || e.dataTransfer.getData('text/plain');
                                  setDraggedAlbumId(null);
                                  if (sourceId && sourceId !== item.id) {
                                    moveAlbumItemToIndex(sourceId, idx, true);
                                  }
                                }}
                                onDragEnd={() => setDraggedAlbumId(null)}
                                className={`bg-white rounded-2xl border shadow-sm overflow-hidden flex flex-col transition-all ${
                                  isDragging
                                    ? 'opacity-50 scale-[0.98] border-gold-soft ring-2 ring-gold-soft/40'
                                    : isSelected
                                    ? 'border-rose-400 ring-2 ring-rose-200'
                                    : 'border-gray-100 hover:border-[#1b3022]/25'
                                }`}
                              >
                                <div
                                  onClick={() => {
                                    if (!isVid && isAdminUser) {
                                      handleOpenCropForSavedItem(item);
                                    }
                                  }}
                                  title={!isVid && isAdminUser ? 'Clique para recortar ou enquadrar rosto' : undefined}
                                  className={`relative h-48 bg-[#f4efe7] flex items-center justify-center overflow-hidden ${
                                    !isVid && isAdminUser ? 'cursor-pointer' : ''
                                  }`}
                                >
                                  <AdminAlbumThumb
                                    item={item}
                                    alt={item.caption || ''}
                                    onRequestFix={() => {
                                      setEditingAlbumId(item.id);
                                      setAlbumFormUrl(resolveSafeAlbumMediaUrl(item.url, item.id, isVid ? 'video' : 'image'));
                                      setAlbumFormPosterUrl(item.posterUrl || '');
                                      setAlbumFormPendingFile(null);
                                      setAlbumFormPreviewUrl('');
                                      setAlbumFormType(isVid ? 'video' : 'image');
                                      setAlbumFormCaption(item.caption || '');
                                      setAlbumFormFocusX(item.focusX);
                                      setAlbumFormFocusY(item.focusY);
                                      window.requestAnimationFrame(() => {
                                        albumFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                      });
                                    }}
                                  />
                                  <span
                                    title="Arraste este card para mudar de posição"
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold uppercase tracking-wider cursor-grab active:cursor-grabbing"
                                  >
                                    <GripVertical className="w-3 h-3 text-gold-soft" />
                                    #{idx + 1} · {isVid ? 'Vídeo' : 'Foto'}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedAlbumIds((prev) => ({
                                        ...prev,
                                        [item.id]: !prev[item.id],
                                      }));
                                    }}
                                    aria-label={isSelected ? 'Desmarcar item' : 'Selecionar item'}
                                    title={isSelected ? 'Desmarcar' : 'Selecionar para exclusão em lote'}
                                    className={`absolute top-2 right-2 w-7 h-7 rounded-lg flex items-center justify-center shadow cursor-pointer transition-colors ${
                                      isSelected
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-white/90 hover:bg-white text-[#1b3022]'
                                    }`}
                                  >
                                    {isSelected ? (
                                      <CheckSquare className="w-4 h-4" />
                                    ) : (
                                      <Square className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>

                                <div className="p-3 space-y-2 border-t border-gray-50">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-serif text-[#1b3022] truncate flex-1">
                                      {item.caption || <span className="text-gray-400 italic">Sem legenda</span>}
                                    </p>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {isAdminUser && !isVid && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleOpenCropForSavedItem(item)}
                                            className="p-1.5 rounded-lg hover:bg-amber-50 text-[#1b3022] cursor-pointer"
                                            title="Recortar / Enquadrar Rosto"
                                            aria-label="Recortar / Enquadrar Rosto"
                                          >
                                            <Crop className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={downloadingAlbumId === item.id}
                                            onClick={() => void handleDownloadSingleAlbumPhoto(item, idx)}
                                            className="p-1.5 rounded-lg hover:bg-emerald-50 text-[#1b3022] cursor-pointer disabled:opacity-50"
                                            title="Baixar foto (ADM)"
                                            aria-label="Baixar foto (ADM)"
                                          >
                                            {downloadingAlbumId === item.id ? (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                              <Download className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingAlbumId(item.id);
                                          setAlbumFormUrl(resolveSafeAlbumMediaUrl(item.url, item.id, isVid ? 'video' : 'image'));
                                          setAlbumFormPosterUrl(item.posterUrl || '');
                                          setAlbumFormPendingFile(null);
                                          setAlbumFormPreviewUrl('');
                                          setAlbumFormType(isVid ? 'video' : 'image');
                                          setAlbumFormCaption(item.caption || '');
                                          setAlbumFormFocusX(item.focusX);
                                          setAlbumFormFocusY(item.focusY);
                                          window.requestAnimationFrame(() => {
                                            albumFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                          });
                                        }}
                                        className="p-1.5 rounded-lg hover:bg-gray-100 text-[#1b3022] cursor-pointer"
                                        title="Editar"
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={Boolean(deletingAlbumIds[item.id])}
                                        onClick={() => void handleInstantDeleteAlbumItem(item)}
                                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer disabled:opacity-50"
                                        title="Excluir agora"
                                        aria-label="Excluir agora"
                                      >
                                        {deletingAlbumIds[item.id] ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Trash2 className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </div>

                                  {/* Dedicated Practical Reorder Row */}
                                  <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-gray-100">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => moveAlbumItem(item.id, 'top')}
                                        className="p-1.5 rounded-lg bg-gray-50 hover:bg-[#1b3022] hover:text-white disabled:opacity-30 text-[#1b3022] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                        title="Mover para o início (#1)"
                                        aria-label="Mover para o início"
                                      >
                                        <ChevronsUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => moveAlbumItem(item.id, 'up')}
                                        className="p-1.5 rounded-lg bg-gray-50 hover:bg-[#1b3022] hover:text-white disabled:opacity-30 text-[#1b3022] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                        title="Subir 1 posição"
                                        aria-label="Subir 1 posição"
                                      >
                                        <ChevronUp className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <label className="inline-flex items-center gap-1 text-[10px] font-serif text-gray-500">
                                      <span>Posição</span>
                                      <select
                                        aria-label="Posição no álbum"
                                        title="Escolher posição direta no álbum"
                                        value={idx}
                                        onChange={(e) => moveAlbumItemToIndex(item.id, Number(e.target.value), true)}
                                        className="px-2 py-1 rounded-lg bg-[#fdfaf6] border border-[#1b3022]/20 text-[11px] font-mono font-bold text-[#1b3022] cursor-pointer tabular-nums"
                                      >
                                        {orderedAdminAlbum.map((_, posIdx) => (
                                          <option key={posIdx} value={posIdx}>
                                            #{posIdx + 1}
                                          </option>
                                        ))}
                                      </select>
                                    </label>

                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={idx === orderedAdminAlbum.length - 1}
                                        onClick={() => moveAlbumItem(item.id, 'down')}
                                        className="p-1.5 rounded-lg bg-gray-50 hover:bg-[#1b3022] hover:text-white disabled:opacity-30 text-[#1b3022] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                        title="Descer 1 posição"
                                        aria-label="Descer 1 posição"
                                      >
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === orderedAdminAlbum.length - 1}
                                        onClick={() => moveAlbumItem(item.id, 'bottom')}
                                        className="p-1.5 rounded-lg bg-gray-50 hover:bg-[#1b3022] hover:text-white disabled:opacity-30 text-[#1b3022] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                        title="Mover para o final"
                                        aria-label="Mover para o final"
                                      >
                                        <ChevronsDown className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Shared Guest Album Moderation Block */}
                    <div className="mt-8 pt-6 border-t border-gray-200 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-serif text-lg font-bold text-[#1b3022]">
                            Álbum Compartilhado dos Convidados ({sharedAlbumItems.length})
                          </h4>
                          <p className="text-xs text-gray-500">
                            Fotos e vídeos enviados pelos convidados em /album-compartilhado. Remova qualquer item inadequado em tempo real.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('album_compartilhado')}
                          className="bg-[#1b3022] hover:bg-[#112016] text-white text-[11px] font-bold uppercase tracking-wider px-4 py-2 rounded-full cursor-pointer transition-colors"
                        >
                          Gerenciar Capa &amp; Edição Completa
                        </button>
                      </div>
                      {sharedAlbumItems.length === 0 ? (
                        <div className="bg-gray-50 border border-dashed border-gray-200 rounded-2xl p-6 text-center text-xs text-gray-500">
                          Nenhuma mídia enviada pelos convidados até o momento.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                          {orderedAdminSharedAlbum.map((shared) => {
                            const catLabel: Record<SharedAlbumCategory, string> = {
                              casamento: 'Casamento',
                              cha_panela: 'Chá de panela',
                              lingerie: 'Lingerie',
                            };
                            const safeMediaUrl = normalizeGitHubUploadsUrl(shared.url);
                            return (
                              <div
                                key={shared.id}
                                className="bg-white border border-gray-200 rounded-2xl overflow-hidden flex flex-col justify-between"
                              >
                                <div className="aspect-square bg-gray-100 relative overflow-hidden">
                                  {shared.mediaType === 'video' ? (
                                    <video
                                      src={safeMediaUrl}
                                      className="w-full h-full object-cover"
                                      muted
                                      playsInline
                                    />
                                  ) : (
                                    <img
                                      src={safeMediaUrl}
                                      alt={shared.caption || 'Foto compartilhada'}
                                      className="w-full h-full object-cover"
                                      referrerPolicy="no-referrer"
                                    />
                                  )}
                                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#1b3022]/85 text-white text-[9px] font-bold uppercase tracking-wider">
                                    {catLabel[shared.category] || 'Casamento'}
                                  </span>
                                </div>
                                <div className="p-2.5 flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-semibold text-[#1b3022] truncate">
                                      {shared.guestName || 'Convidado'}
                                    </p>
                                    {shared.caption && (
                                      <p className="text-[10px] text-gray-500 truncate">{shared.caption}</p>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    title="Excluir mídia compartilhada"
                                    onClick={() => {
                                      setConfirmAction({
                                        key: `remove-shared-${shared.id}`,
                                        message: 'Remover esta mídia do Álbum Compartilhado?',
                                        onConfirm: async () => {
                                          await removeSharedAlbumItem(shared.id);
                                          showFeedback('success', 'Mídia removida do Álbum Compartilhado.');
                                        },
                                      });
                                    }}
                                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'album_compartilhado' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-4 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">
                          Álbum Compartilhado — Capa, Upload &amp; Edição
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Configure a capa em tela cheia (Foto, Vídeo ou Híbrido), suba mídias diretamente e edite ou oculte autores e legendas.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveSettings}
                        disabled={isSavingSettings}
                        className="bg-[#1b3022] hover:bg-[#112016] text-white text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-full inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSavingSettings ? 'Salvando...' : 'Salvar Configurações'}</span>
                      </button>
                    </div>

                    {/* Configurações da Capa em Tela Cheia */}
                    <div className="bg-gray-50 p-5 rounded-3xl border border-[#1b3022]/10 space-y-4">
                      <h4 className="font-serif text-sm font-bold uppercase tracking-wider text-[#1b3022]">
                        Capa em Tela Cheia
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Título do Álbum</label>
                          <input
                            type="text"
                            value={formSettings.sharedAlbumTitle || ''}
                            onChange={(e) => handleSettingChange({ sharedAlbumTitle: e.target.value })}
                            placeholder="Álbum Compartilhado"
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Subtítulo / Convite</label>
                          <input
                            type="text"
                            value={formSettings.sharedAlbumSubtitle || ''}
                            onChange={(e) => handleSettingChange({ sharedAlbumSubtitle: e.target.value })}
                            placeholder="Suba as fotos e vídeos..."
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Modo da Capa</label>
                          <select
                            value={formSettings.sharedAlbumCoverMode || 'hybrid'}
                            onChange={(e) =>
                              handleSettingChange({
                                sharedAlbumCoverMode: e.target.value as 'photo' | 'video' | 'hybrid',
                              })
                            }
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs cursor-pointer"
                          >
                            <option value="photo">Apenas Foto</option>
                            <option value="video">Apenas Vídeo em Loop</option>
                            <option value="hybrid">Híbrido (Foto → Transição para Vídeo)</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">
                            Segundos da Foto antes do Vídeo (Modo Híbrido)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={formSettings.sharedAlbumCoverDurationSec ?? 5}
                            onChange={(e) =>
                              handleSettingChange({
                                sharedAlbumCoverDurationSec: Math.min(60, Math.max(1, Number(e.target.value) || 5)),
                              })
                            }
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold text-gray-500 uppercase block">
                            Foto da Capa (Tela Cheia)
                          </label>
                          <input
                            type="url"
                            value={formSettings.sharedAlbumCoverPhotoUrl || ''}
                            onChange={(e) => handleSettingChange({ sharedAlbumCoverPhotoUrl: e.target.value })}
                            placeholder="URL da foto de capa (vazio = foto padrão)"
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-gray-200 hover:bg-gray-100 text-[11px] font-semibold cursor-pointer">
                              <Camera className="w-3.5 h-3.5" />
                              <span>Enviar Foto de Capa</span>
                              <input
                                type="file"
                                accept={ALL_PHOTO_ACCEPT}
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file) return;
                                  try {
                                    const asset = await uploadSingleMediaAssetWithProgress(file, 'shared_album_cover', 'photo');
                                    if (asset?.url) {
                                      handleSettingChange({ sharedAlbumCoverPhotoUrl: asset.url }, true);
                                      showFeedback('success', 'Foto de capa do Álbum Compartilhado atualizada!');
                                    }
                                  } catch (err: any) {
                                    showFeedback('error', err?.message || 'Erro ao enviar foto de capa.');
                                  }
                                }}
                              />
                            </label>
                            {renderPickFromCoupleAlbumButton(
                              'Capa do Álbum Compartilhado',
                              formSettings.sharedAlbumCoverPhotoUrl,
                              (url) => handleSettingChange({ sharedAlbumCoverPhotoUrl: url }, true)
                            )}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-bold text-gray-500 uppercase block">
                            Vídeo da Capa (Loop Mudo)
                          </label>
                          <input
                            type="url"
                            value={formSettings.sharedAlbumCoverVideoUrl || ''}
                            onChange={(e) => handleSettingChange({ sharedAlbumCoverVideoUrl: e.target.value })}
                            placeholder="URL do vídeo MP4/WebM (vazio = vídeo padrão)"
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                          />
                          <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-gray-200 hover:bg-gray-100 text-[11px] font-semibold cursor-pointer">
                            <Video className="w-3.5 h-3.5" />
                            <span>Enviar Vídeo de Capa</span>
                            <input
                              type="file"
                              accept="video/*,.mp4,.mov,.webm,.m4v,.mkv,.ogv"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                try {
                                  const asset = await uploadSingleMediaAssetWithProgress(file, 'shared_album_cover', 'video');
                                  if (asset?.url) {
                                    handleSettingChange({ sharedAlbumCoverVideoUrl: asset.url }, true);
                                    showFeedback('success', 'Vídeo de capa do Álbum Compartilhado atualizado!');
                                  }
                                } catch (err: any) {
                                  showFeedback('error', err?.message || 'Erro ao enviar vídeo de capa.');
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {/* Controle Manual de Posição da Capa (Desktop e Celular) */}
                      <div className="rounded-2xl bg-white border border-[#1b3022]/10 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                            Posição / Enquadramento da Capa
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleSettingChange(
                                { sharedAlbumCoverFocusX: 50, sharedAlbumCoverFocusY: 50 },
                                true
                              )
                            }
                            className="text-[10px] font-bold text-emerald-800 hover:underline cursor-pointer"
                          >
                            Centralizar (50% / 50%)
                          </button>
                        </div>

                        <div className="relative w-full max-w-md aspect-[16/9] rounded-xl overflow-hidden bg-[#1b271e] border border-gray-200 mx-auto">
                          <img
                            src={
                              normalizeGitHubUploadsUrl(formSettings.sharedAlbumCoverPhotoUrl || '') ||
                              coupleFavorite
                            }
                            alt="Prévia da posição da capa do Álbum Compartilhado"
                            className="w-full h-full object-cover"
                            style={{
                              objectPosition: `${formSettings.sharedAlbumCoverFocusX ?? 50}% ${formSettings.sharedAlbumCoverFocusY ?? 50}%`,
                            }}
                            referrerPolicy="no-referrer"
                          />
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/55 text-white text-[9px] font-mono tabular-nums">
                            {formSettings.sharedAlbumCoverFocusX ?? 50}% / {formSettings.sharedAlbumCoverFocusY ?? 50}%
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <label className="flex items-center gap-2 text-[11px] text-gray-700">
                            <span className="w-20 shrink-0 font-semibold">Horizontal</span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={formSettings.sharedAlbumCoverFocusX ?? 50}
                              onChange={(e) =>
                                handleSettingChange({ sharedAlbumCoverFocusX: Number(e.target.value) })
                              }
                              className="flex-1 accent-[#1b3022] cursor-pointer"
                            />
                            <span className="w-9 text-right tabular-nums">
                              {formSettings.sharedAlbumCoverFocusX ?? 50}%
                            </span>
                          </label>
                          <label className="flex items-center gap-2 text-[11px] text-gray-700">
                            <span className="w-20 shrink-0 font-semibold">Vertical</span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={formSettings.sharedAlbumCoverFocusY ?? 50}
                              onChange={(e) =>
                                handleSettingChange({ sharedAlbumCoverFocusY: Number(e.target.value) })
                              }
                              className="flex-1 accent-[#1b3022] cursor-pointer"
                            />
                            <span className="w-9 text-right tabular-nums">
                              {formSettings.sharedAlbumCoverFocusY ?? 50}%
                            </span>
                          </label>
                        </div>

                        <p className="text-[10px] text-gray-500 leading-relaxed">
                          A capa é exibida em tela cheia no celular, tablet e computador. Use os controles Horizontal e Vertical acima para ajustar o enquadramento. Para nitidez máxima no computador, prefira fotos ou vídeos horizontais em alta resolução (16:9).
                        </p>
                      </div>
                    </div>

                    {/* Enviar Novas Mídias Diretamente como Admin */}
                    <div className="bg-gray-50 p-5 rounded-3xl border border-[#1b3022]/10 space-y-4">
                      <h4 className="font-serif text-sm font-bold uppercase tracking-wider text-[#1b3022]">
                        Adicionar Fotos ou Vídeos Direto no Álbum
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Categoria</label>
                          <select
                            value={adminSharedUploadCategory}
                            onChange={(e) => setAdminSharedUploadCategory(e.target.value as SharedAlbumCategory)}
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs cursor-pointer"
                          >
                            <option value="casamento">Casamento</option>
                            <option value="cha_panela">Chá de panela</option>
                            <option value="lingerie">Lingerie</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Autor (opcional)</label>
                          <input
                            type="text"
                            value={adminSharedUploadGuestName}
                            onChange={(e) => setAdminSharedUploadGuestName(e.target.value)}
                            placeholder="Vazio para ocultar autor"
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Legenda (opcional)</label>
                          <input
                            type="text"
                            value={adminSharedUploadCaption}
                            onChange={(e) => setAdminSharedUploadCaption(e.target.value)}
                            placeholder="Legenda da lembrança..."
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1b3022] hover:bg-[#112016] text-white text-xs font-bold uppercase tracking-wider cursor-pointer">
                        {isUploadingAdminShared ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>{isUploadingAdminShared ? 'Enviando...' : 'Selecionar e Publicar Mídias'}</span>
                        <input
                          type="file"
                          multiple
                          accept={ALL_MEDIA_ACCEPT}
                          disabled={isUploadingAdminShared}
                          className="hidden"
                          onChange={async (e) => {
                            const files: File[] = e.target.files ? Array.from(e.target.files) : [];
                            e.target.value = '';
                            if (files.length === 0) return;
                            setIsUploadingAdminShared(true);
                            let count = 0;
                            try {
                              for (const file of files) {
                                const asset = await uploadSharedAlbumMedia(file);
                                await addSharedAlbumItem({
                                  url: asset.url,
                                  posterUrl: asset.posterUrl,
                                  mediaType: asset.mediaType === 'video' ? 'video' : 'image',
                                  category: adminSharedUploadCategory,
                                  guestName: adminSharedUploadGuestName.trim(),
                                  caption: adminSharedUploadCaption.trim(),
                                });
                                count++;
                              }
                              showFeedback('success', `${count} mídia(s) adicionada(s) ao Álbum Compartilhado!`);
                            } catch (err: any) {
                              const code = typeof err?.code === 'string' && err.code.trim() ? `[${err.code}] ` : '';
                              showFeedback('error', `${code}${err?.message || 'Erro ao publicar mídia.'}`);
                            } finally {
                              setIsUploadingAdminShared(false);
                            }
                          }}
                        />
                      </label>
                    </div>

                    {/* Grid Completo de Mídias com Reordenação (Setas, Número e Arrastar), Edição Inline e Exclusão */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-serif text-lg font-bold text-[#1b3022]">
                          Registros Publicados ({orderedAdminSharedAlbum.length})
                        </h4>
                        {isSavingSharedAlbumOrder && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-serif text-[#1b3022]/75">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9b7a3c]" />
                            Salvando ordem...
                          </span>
                        )}
                      </div>
                      {orderedAdminSharedAlbum.length === 0 ? (
                        <div className="bg-gray-50 border border-dashed border-gray-200 rounded-3xl p-8 text-center text-xs text-gray-500">
                          Nenhuma mídia publicada ainda no Álbum Compartilhado.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {orderedAdminSharedAlbum.map((shared, idx) => {
                            const catLabel: Record<SharedAlbumCategory, string> = {
                              casamento: 'Casamento',
                              cha_panela: 'Chá de panela',
                              lingerie: 'Lingerie',
                            };
                            const safeMediaUrl = normalizeGitHubUploadsUrl(shared.url);
                            const isEditingRow = editingSharedAlbumId === shared.id;
                            const isDraggingShared = draggedSharedAlbumId === shared.id;
                            return (
                              <div
                                key={shared.id}
                                draggable={!isEditingRow}
                                onDragStart={(e) => {
                                  setDraggedSharedAlbumId(shared.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', shared.id);
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = 'move';
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const sourceId = draggedSharedAlbumId || e.dataTransfer.getData('text/plain');
                                  setDraggedSharedAlbumId(null);
                                  if (sourceId && sourceId !== shared.id) {
                                    moveSharedAlbumItemToIndex(sourceId, idx);
                                  }
                                }}
                                onDragEnd={() => setDraggedSharedAlbumId(null)}
                                className={`bg-white border rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs transition-all ${
                                  isDraggingShared
                                    ? 'opacity-50 scale-[0.98] border-gold-soft ring-2 ring-gold-soft/40'
                                    : 'border-gray-200 hover:border-[#1b3022]/30'
                                }`}
                              >
                                <div className="aspect-[4/3] bg-gray-100 relative overflow-hidden">
                                  {shared.mediaType === 'video' ? (
                                    <video
                                      src={safeMediaUrl}
                                      className="w-full h-full object-cover"
                                      muted
                                      playsInline
                                      controls
                                    />
                                  ) : (
                                    <img
                                      src={safeMediaUrl}
                                      alt={shared.caption || 'Foto compartilhada'}
                                      className="w-full h-full object-cover"
                                      referrerPolicy="no-referrer"
                                    />
                                  )}
                                  <span
                                    title="Arraste para reordenar"
                                    className="absolute top-2 left-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1b3022]/85 text-white text-[9px] font-bold uppercase tracking-wider cursor-grab active:cursor-grabbing tabular-nums"
                                  >
                                    <GripVertical className="w-3 h-3 text-gold-soft" />
                                    #{idx + 1} · {catLabel[shared.category] || 'Casamento'}
                                  </span>
                                </div>

                                <div className="p-3.5 space-y-2.5">
                                  {!isEditingRow ? (
                                    <>
                                      <div className="space-y-0.5">
                                        <p className="text-xs font-semibold text-[#1b3022] truncate">
                                          {shared.guestName?.trim()
                                            ? `Autor: ${shared.guestName.trim()}`
                                            : 'Autor oculto (sem nome)'}
                                        </p>
                                        {shared.caption?.trim() ? (
                                          <p className="text-[11px] text-gray-500 line-clamp-2">
                                            {shared.caption.trim()}
                                          </p>
                                        ) : (
                                          <p className="text-[10px] text-gray-400 italic">Sem legenda</p>
                                        )}
                                      </div>

                                      {/* Controles de Reordenação (Setas + Posição #1..#N) */}
                                      <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-gray-100">
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() => moveSharedAlbumItem(shared.id, 'top')}
                                            className="p-1.5 rounded-lg bg-gray-50 hover:bg-[#1b3022] hover:text-white disabled:opacity-30 text-[#1b3022] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                            title="Mover para o início (#1)"
                                            aria-label="Mover para o início"
                                          >
                                            <ChevronsUp className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() => moveSharedAlbumItem(shared.id, 'up')}
                                            className="p-1.5 rounded-lg bg-gray-50 hover:bg-[#1b3022] hover:text-white disabled:opacity-30 text-[#1b3022] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                            title="Subir 1 posição"
                                            aria-label="Subir 1 posição"
                                          >
                                            <ChevronUp className="w-3.5 h-3.5" />
                                          </button>
                                        </div>

                                        <label className="inline-flex items-center gap-1 text-[10px] font-serif text-gray-500">
                                          <span>Posição</span>
                                          <select
                                            aria-label="Posição no álbum compartilhado"
                                            title="Escolher posição direta no álbum compartilhado"
                                            value={idx}
                                            onChange={(e) => moveSharedAlbumItemToIndex(shared.id, Number(e.target.value))}
                                            className="px-2 py-1 rounded-lg bg-[#fdfaf6] border border-[#1b3022]/20 text-[11px] font-mono font-bold text-[#1b3022] cursor-pointer tabular-nums"
                                          >
                                            {orderedAdminSharedAlbum.map((_, posIdx) => (
                                              <option key={posIdx} value={posIdx}>
                                                #{posIdx + 1}
                                              </option>
                                            ))}
                                          </select>
                                        </label>

                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={idx === orderedAdminSharedAlbum.length - 1}
                                            onClick={() => moveSharedAlbumItem(shared.id, 'down')}
                                            className="p-1.5 rounded-lg bg-gray-50 hover:bg-[#1b3022] hover:text-white disabled:opacity-30 text-[#1b3022] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                            title="Descer 1 posição"
                                            aria-label="Descer 1 posição"
                                          >
                                            <ChevronDown className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={idx === orderedAdminSharedAlbum.length - 1}
                                            onClick={() => moveSharedAlbumItem(shared.id, 'bottom')}
                                            className="p-1.5 rounded-lg bg-gray-50 hover:bg-[#1b3022] hover:text-white disabled:opacity-30 text-[#1b3022] cursor-pointer disabled:cursor-not-allowed transition-colors"
                                            title="Mover para o final"
                                            aria-label="Mover para o final"
                                          >
                                            <ChevronsDown className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-gray-100">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingSharedAlbumId(shared.id);
                                            setEditSharedGuestName(shared.guestName || '');
                                            setEditSharedCaption(shared.caption || '');
                                            setEditSharedCategory(shared.category || 'casamento');
                                          }}
                                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-[#1b3022] text-[10px] font-bold uppercase cursor-pointer"
                                        >
                                          <Edit2 className="w-3 h-3" />
                                          <span>Editar</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setConfirmAction({
                                              key: `remove-shared-${shared.id}`,
                                              message: 'Remover esta mídia do Álbum Compartilhado?',
                                              onConfirm: async () => {
                                                await removeSharedAlbumItem(shared.id);
                                                showFeedback('success', 'Mídia removida do Álbum Compartilhado.');
                                              },
                                            });
                                          }}
                                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold uppercase cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          <span>Excluir</span>
                                        </button>
                                      </div>
                                    </>
                                  ) : (
                                    <div className="space-y-2">
                                      <select
                                        value={editSharedCategory}
                                        onChange={(e) =>
                                          setEditSharedCategory(e.target.value as SharedAlbumCategory)
                                        }
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs"
                                      >
                                        <option value="casamento">Casamento</option>
                                        <option value="cha_panela">Chá de panela</option>
                                        <option value="lingerie">Lingerie</option>
                                      </select>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="text"
                                          value={editSharedGuestName}
                                          onChange={(e) => setEditSharedGuestName(e.target.value)}
                                          placeholder="Nome do autor (vazio = ocultar)"
                                          className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs"
                                        />
                                        <button
                                          type="button"
                                          title="Ocultar nome do autor"
                                          onClick={() => setEditSharedGuestName('')}
                                          className="p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer shrink-0"
                                        >
                                          <EyeOff className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                      <input
                                        type="text"
                                        value={editSharedCaption}
                                        onChange={(e) => setEditSharedCaption(e.target.value)}
                                        placeholder="Legenda (opcional)"
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs"
                                      />
                                      <div className="flex items-center justify-end gap-2 pt-1">
                                        <button
                                          type="button"
                                          onClick={() => setEditingSharedAlbumId(null)}
                                          className="px-3 py-1 rounded-full bg-gray-100 text-gray-700 text-[10px] font-bold uppercase cursor-pointer"
                                        >
                                          Cancelar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await updateSharedAlbumItem({
                                                ...shared,
                                                guestName: editSharedGuestName.trim(),
                                                caption: editSharedCaption.trim(),
                                                category: editSharedCategory,
                                              });
                                              setEditingSharedAlbumId(null);
                                              showFeedback('success', 'Item do Álbum Compartilhado atualizado!');
                                            } catch (err: any) {
                                              const code = typeof err?.code === 'string' && err.code.trim() ? `[${err.code}] ` : '';
                                              showFeedback('error', `${code}${err?.message || 'Erro ao atualizar item.'}`);
                                            }
                                          }}
                                          className="px-3.5 py-1 rounded-full bg-[#1b3022] text-white text-[10px] font-bold uppercase cursor-pointer"
                                        >
                                          Salvar
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'presentes' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex flex-wrap justify-between items-center gap-3">
                      <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Administrar Presentes</h3>
                      {!showGiftForm && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={rescuingGifts}
                            onClick={() => void handleRescuePreviousGifts()}
                            className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[#1b3022] text-xs uppercase font-serif tracking-wider font-bold py-2.5 px-3.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                            title="Recuperar todos os presentes e fotos anteriores sem sobrescrever edições existentes"
                          >
                            {rescuingGifts ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1b3022]" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5 text-emerald-700" />
                            )}
                            <span>{rescuingGifts ? 'Resgatando...' : 'Resgatar Presentes'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={seedingPanelaGifts}
                            onClick={() => void handleSeedChaPanela50Gifts()}
                            className="bg-[#dfccb7]/45 hover:bg-[#dfccb7] border border-[#9b7a3c]/40 text-[#1b3022] text-xs uppercase font-serif tracking-wider font-bold py-2.5 px-3.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                            title="Cadastrar 50 opções exclusivas de casa nova (R$ 24 a R$ 148) apenas no Chá de Panela, sem duplicar itens já existentes"
                          >
                            {seedingPanelaGifts ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1b3022]" />
                            ) : (
                              <GiftIcon className="w-3.5 h-3.5 text-[#9b7a3c]" />
                            )}
                            <span>{seedingPanelaGifts ? 'Populando...' : 'Popular Chá de Panela (64)'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(migratingLegacyPhotos)}
                            onClick={() => void handleMigrateLegacyPhotosToGitHub()}
                            className="bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#1b3022] text-xs uppercase font-serif tracking-wider font-bold py-2.5 px-3.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                            title="Converter e salvar todas as fotos dos presentes e do site em formato leve no GitHub"
                          >
                            {migratingLegacyPhotos ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1b3022]" />
                                <span className="max-w-[180px] truncate">{migratingLegacyPhotos.label}</span>
                              </>
                            ) : (
                              <>
                                <GitBranch className="w-3.5 h-3.5 text-amber-700" />
                                <span>Subir Fotos p/ GitHub</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(giftZipProgress)}
                            onClick={() => void handleDownloadAllGiftPhotosZip()}
                            className="bg-white hover:bg-[#dfccb7]/35 border border-[#1b3022]/20 text-[#1b3022] text-xs uppercase font-serif tracking-wider font-bold py-2.5 px-3.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                            title="Baixar todas as fotos dos presentes em arquivo .ZIP"
                          >
                            {giftZipProgress ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1b3022]" />
                                <span>{giftZipProgress.label}</span>
                              </>
                            ) : (
                              <>
                                <FileArchive className="w-3.5 h-3.5 text-gold-soft" />
                                <span>Fotos (.ZIP)</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              exportCsvFile(
                                `presentes-${new Date().toISOString().slice(0, 10)}.csv`,
                                ['Ordem', 'Título', 'Descrição', 'Valor (R$)', 'Cotas Totais', 'Cotas Disponíveis', 'Estoque'],
                                combinedGifts.map((g, i) => [
                                  i + 1,
                                  g.title,
                                  g.description || '',
                                  Number(g.value || 0).toFixed(2),
                                  g.totalShares || 0,
                                  g.availableShares || 0,
                                  g.quantity || 1,
                                ])
                              );
                              showFeedback('success', 'Lista de presentes exportada em CSV!');
                            }}
                            className="bg-white hover:bg-gray-100 border border-[#1b3022]/15 text-[#1b3022] text-xs uppercase font-serif tracking-widest font-bold py-2.5 px-3.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>CSV</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowGiftSuggestions((prev) => !prev)}
                            className="bg-gold-soft/20 hover:bg-gold-soft/35 text-[#1b3022] text-xs uppercase font-serif tracking-widest font-bold py-2.5 px-4 rounded-xl flex items-center gap-2 transition-all cursor-pointer border border-gold-soft/30"
                          >
                            <Sparkles className="w-4 h-4 text-gold-soft" />
                            <span>{showGiftSuggestions ? 'Ocultar Sugestões' : 'Sugestões de Presentes'}</span>
                          </button>
                          <button 
                            type="button"
                            onClick={() => {
                              setEditingGiftId(null);
                                setNewGift({
                                title: '', 
                                description: '',
                                value: 100, 
                                coverUrl: '', 
                                link: '', 
                                qrCode: '', 
                                paymentMessage: '',
                                totalShares: 0,
                                availableShares: 0,
                                quantity: 1,
                                pixLink: '',
                              });
                              setPhotoSearchQuery('');
                              setPhotoSearchResults([]);
                              setPhotoSearchError(null);
                              setSelectedSearchThumbUrl('');
                              setShowGiftForm(true);
                            }}
                            className="bg-emerald-deep hover:bg-[#112016] text-white text-xs uppercase font-serif tracking-widest font-bold py-2.5 px-6 rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-lg active:scale-95"
                          >
                            <Plus className="w-5 h-5" />
                            <span>Novo Presente</span>
                          </button>
                        </div>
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
                          <div className="flex items-center justify-between gap-3 mb-8 flex-wrap">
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
                               type="button"
                               onClick={() => {
                                 revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
                                 setPendingGiftCover(null);
                                 setSelectedSearchThumbUrl('');
                                 setShowGiftForm(false);
                                 setEditingGiftId(null);
                                 try {
                                   window.sessionStorage.removeItem('wedding_admin_gift_draft_v1');
                                 } catch {
                                   // ignore
                                 }
                               }}
                               className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#1b3022]/20 text-[#1b3022] hover:bg-[#1b3022] hover:text-white text-xs font-serif font-bold uppercase tracking-wider transition-colors cursor-pointer"
                             >
                               <ArrowLeft className="w-4 h-4" />
                               <span>Voltar para Presentes</span>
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
                                    value={newGift.value ?? ''}
                                    onChange={(e) => setNewGift({...newGift, value: e.target.value === '' ? ('' as any) : Number(e.target.value)})}
                                    className="w-full bg-white border border-gray-200 rounded-2xl pl-12 pr-5 py-3.5 text-sm focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm font-mono"
                                    required
                                  />
                                </div>
                              </div>

                              <div className="col-span-1 md:col-span-2 space-y-1.5">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                                  Descrição do Presente (exibida em até 4 linhas no card do site)
                                </label>
                                <textarea
                                  rows={3}
                                  placeholder="Detalhes opcionais sobre o presente ou cota (até 4 linhas visíveis no card)..."
                                  value={newGift.description || ''}
                                  onChange={(e) => setNewGift({ ...newGift, description: e.target.value })}
                                  className="w-full bg-white border border-gray-200 rounded-2xl px-5 py-3 text-sm focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm"
                                />
                              </div>

                              <div className="col-span-1 md:col-span-2 space-y-3">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                                  Foto ou Vídeo do Presente (URL, Upload com Recorte ou Busca no Google)
                                </label>
                                <div className="flex gap-3">
                                  <div className="relative flex-1">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2">
                                      <Image className="w-4 h-4 text-gray-400" />
                                    </div>
                                    <input 
                                      type="text" 
                                      placeholder={
                                        isPreparingGiftMedia
                                          ? 'Convertendo e otimizando imagem selecionada...'
                                          : pendingGiftCover
                                            ? `Arquivo selecionado (${pendingGiftCover.file.name}) — será enviado ao salvar`
                                            : 'https://link-da-foto.com/imagem.jpg ou clique no + ao lado'
                                      } 
                                      value={newGift.coverUrl}
                                      onChange={(e) => {
                                        revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
                                        setPendingGiftCover(null);
                                        setSelectedSearchThumbUrl('');
                                        setNewGift({...newGift, coverUrl: e.target.value});
                                      }}
                                      className="w-full bg-white border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-xs focus:ring-2 focus:ring-[#1b3022]/10 focus:border-[#1b3022] transition-all outline-none shadow-sm truncate"
                                    />
                                  </div>
                                  <label className={`bg-[#1b3022] text-white w-14 h-14 rounded-2xl hover:bg-[#112016] transition-all flex items-center justify-center shadow-lg group active:scale-95 shrink-0 ${isPreparingGiftMedia || isSavingGift ? 'opacity-70 cursor-wait' : 'cursor-pointer'}`} title="Selecionar foto ou vídeo">
                                    {isPreparingGiftMedia ? (
                                      <Loader2 className="w-6 h-6 animate-spin text-gold-soft" />
                                    ) : (
                                      <Plus className="w-6 h-6 group-hover:scale-110 transition-transform" />
                                    )}
                                    <input 
                                      type="file" 
                                      disabled={isPreparingGiftMedia || isSavingGift}
                                      accept={ALL_MEDIA_ACCEPT} 
                                      className="hidden" 
                                      onChange={(e) => void handleGiftFileSelected(e)}
                                    />
                                  </label>
                                </div>
                                {isPreparingGiftMedia && (
                                  <div className="flex items-center gap-2 text-xs text-[#1b3022] bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                                    <Loader2 className="w-4 h-4 animate-spin text-emerald-700 shrink-0" />
                                    <span>Convertendo e preparando a prévia leve da imagem...</span>
                                  </div>
                                )}

                                {/* Google Product Photo Search Bar */}
                                <div className="bg-white rounded-2xl border border-[#1b3022]/15 p-3.5 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#1b3022] flex items-center gap-1.5">
                                      <Search className="w-3.5 h-3.5 text-gold-soft" />
                                      Pesquisar Foto do Produto no Google
                                    </span>
                                    <a
                                      href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(photoSearchQuery || newGift.title || 'presente casamento')}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[10px] font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1"
                                    >
                                      <span>Abrir no Google Imagens</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  </div>

                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      value={photoSearchQuery}
                                      onChange={(e) => setPhotoSearchQuery(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleSearchProductPhotos();
                                        }
                                      }}
                                      placeholder={newGift.title ? `Buscar "${newGift.title}"...` : 'Digite o nome do produto para buscar a foto...'}
                                      className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-[#1b3022]"
                                    />
                                    <button
                                      type="button"
                                      disabled={photoSearchLoading}
                                      onClick={() => handleSearchProductPhotos()}
                                      className="bg-[#1b3022] hover:bg-[#112016] text-white px-4 py-2 rounded-xl text-[11px] font-serif font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                                    >
                                      {photoSearchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                                      <span>{photoSearchLoading ? 'Buscando...' : 'Buscar Foto'}</span>
                                    </button>
                                  </div>

                                  {photoSearchError && (
                                    <p className="text-[11px] text-rose-700 font-medium">{photoSearchError}</p>
                                  )}

                                  {photoSearchResults.length > 0 && (
                                    <div className="space-y-1.5">
                                      <p className="text-[10px] text-gray-500">Clique em uma foto abaixo para selecionar automaticamente:</p>
                                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-52 overflow-y-auto pr-1">
                                        {photoSearchResults.map((imgItem, idx) => {
                                          const isSelected = newGift.coverUrl === imgItem.url || newGift.coverUrl === imgItem.thumbUrl;
                                          return (
                                            <button
                                              key={`${imgItem.url}-${idx}`}
                                              type="button"
                                              onClick={() => {
                                                revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
                                                setPendingGiftCover(null);
                                                setSelectedSearchThumbUrl(imgItem.thumbUrl || '');
                                                setNewGift({ ...newGift, coverUrl: imgItem.url });
                                              }}
                                              className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer bg-gray-100 ${
                                                isSelected ? 'border-emerald-700 ring-2 ring-emerald-700/30' : 'border-gray-200 hover:border-[#1b3022]'
                                              }`}
                                              title={imgItem.title}
                                            >
                                              <img
                                                src={imgItem.thumbUrl || imgItem.url}
                                                alt={imgItem.title}
                                                loading="lazy"
                                                decoding="async"
                                                referrerPolicy="no-referrer"
                                                onError={(e) => {
                                                  const imgEl = e.currentTarget;
                                                  if (!imgEl.dataset.triedFull && imgItem.url && imgEl.src !== imgItem.url) {
                                                    imgEl.dataset.triedFull = '1';
                                                    imgEl.src = imgItem.url;
                                                    return;
                                                  }
                                                  imgEl.style.opacity = '0.15';
                                                }}
                                                className="w-full h-full object-cover"
                                              />
                                              {isSelected && (
                                                <span className="absolute top-1 right-1 bg-emerald-700 text-white rounded-full p-0.5 shadow">
                                                  <Check className="w-3 h-3" />
                                                </span>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {(() => {
                                  const trimmedCover = (newGift.coverUrl || '').trim();
                                  const duplicateOther = trimmedCover && !pendingGiftCover
                                    ? combinedGifts.find(
                                        (item) =>
                                          item.id !== editingGiftId &&
                                          (item.coverUrl || '').trim() === trimmedCover
                                      )
                                    : undefined;
                                  if (!duplicateOther) return null;
                                  return (
                                    <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3 py-2 text-[11px] flex items-start gap-2">
                                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                                      <span>
                                        Atenção: esta mesma imagem já está em uso no presente <strong>&quot;{duplicateOther.title}&quot;</strong>. Escolha ou pesquise outra foto para evitar itens repetidos.
                                      </span>
                                    </div>
                                  );
                                })()}

                                {(pendingGiftCover || newGift.coverUrl) && (() => {
                                  const normalizedGiftUrl = normalizeGitHubUploadsUrl(newGift.coverUrl || '');
                                  const activePreviewSrc = pendingGiftCover?.previewUrl || (!pendingGiftCover ? normalizedGiftUrl : '');
                                  const activeGiftVideoSrc = pendingGiftCover?.objectUrl || (!pendingGiftCover ? normalizedGiftUrl : '');
                                  const isGiftVideoPreview = pendingGiftCover
                                    ? pendingGiftCover.mediaType === 'video'
                                    : isVideoMediaUrl(activePreviewSrc);
                                  return (
                                    <div className="mt-2 w-full max-w-[260px] rounded-2xl overflow-hidden border border-[#1b3022]/20 bg-white shadow-sm flex flex-col">
                                      <div
                                        onClick={() => {
                                          if (!isGiftVideoPreview) {
                                            handleOpenCropForGiftForm();
                                          }
                                        }}
                                        title={!isGiftVideoPreview ? 'Clique para recortar / enquadrar rosto' : undefined}
                                        className={`relative aspect-square bg-[#f4efe7] overflow-hidden ${
                                          !isGiftVideoPreview ? 'cursor-pointer group' : ''
                                        }`}
                                      >
                                        {isGiftVideoPreview ? (
                                          activeGiftVideoSrc ? (
                                            <video
                                              src={activeGiftVideoSrc}
                                              poster={pendingGiftCover?.previewUrl?.startsWith('data:image/') ? pendingGiftCover.previewUrl : undefined}
                                              preload="metadata"
                                              muted
                                              playsInline
                                              autoPlay={Boolean(pendingGiftCover)}
                                              loop={Boolean(pendingGiftCover)}
                                              controls={!pendingGiftCover}
                                              onLoadedMetadata={(e) => {
                                                try {
                                                  if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05;
                                                } catch {
                                                  // ignore
                                                }
                                              }}
                                              className="w-full h-full object-cover"
                                            />
                                          ) : pendingGiftCover && activePreviewSrc.startsWith('data:image/') ? (
                                            <img src={activePreviewSrc} alt="Prévia do vídeo" className="w-full h-full object-cover" />
                                          ) : (
                                            <div className="w-full h-full flex flex-col items-center justify-center bg-[#1b3022] text-gold-soft p-3 text-center gap-1">
                                              <Video className="w-7 h-7" />
                                              <span className="text-[10px] font-serif text-white">Vídeo pronto para envio</span>
                                            </div>
                                          )
                                        ) : activePreviewSrc ? (
                                          <img
                                            src={activePreviewSrc}
                                            alt={newGift.title || 'Foto do presente'}
                                            loading="lazy"
                                            decoding="async"
                                            referrerPolicy={activePreviewSrc.startsWith('data:') || activePreviewSrc.startsWith('blob:') ? undefined : 'no-referrer'}
                                            onError={(e) => {
                                              const img = e.currentTarget;
                                              if (pendingGiftCover && !img.dataset.rebuilt) {
                                                img.dataset.rebuilt = '1';
                                                void prepareImageFileForPreviewAndCrop(pendingGiftCover.file)
                                                  .then((prepared) => {
                                                    if (prepared.previewDataUrl) {
                                                      setPendingGiftCover((prev) =>
                                                        prev ? { ...prev, file: prepared.file, previewUrl: prepared.previewDataUrl } : null
                                                      );
                                                    }
                                                  })
                                                  .catch(() => {});
                                                return;
                                              }
                                              if (!pendingGiftCover && selectedSearchThumbUrl && !img.dataset.thumbTried) {
                                                img.dataset.thumbTried = '1';
                                                setNewGift((prev) => ({ ...prev, coverUrl: selectedSearchThumbUrl }));
                                                return;
                                              }
                                              const rawUrl = (newGift.coverUrl || '').trim();
                                              if (!pendingGiftCover && /^https?:\/\//i.test(rawUrl) && !img.dataset.proxyTried) {
                                                img.dataset.proxyTried = '1';
                                                void fetchMediaBlobForCrop(rawUrl)
                                                  .then(async (blob) => {
                                                    const ext = resolvePhotoExtensionFromMimeOrUrl(blob.type || '', rawUrl);
                                                    const f = new File([blob], `presente-pesquisa.${ext}`, {
                                                      type: blob.type || 'image/jpeg',
                                                      lastModified: Date.now(),
                                                    });
                                                    const prepared = await prepareImageFileForPreviewAndCrop(f);
                                                    setPendingGiftCover({
                                                      file: prepared.file,
                                                      previewUrl: prepared.previewDataUrl,
                                                      mediaType: 'image',
                                                    });
                                                  })
                                                  .catch(() => {});
                                                return;
                                              }
                                              if (!pendingGiftCover && editingGiftId && !selectedSearchThumbUrl && !img.dataset.recoveredTried) {
                                                img.dataset.recoveredTried = '1';
                                                const recovered = findRecoveredGiftImage(editingGiftId, newGift.title);
                                                if (recovered && !img.src.endsWith(recovered)) {
                                                  img.src = recovered;
                                                  return;
                                                }
                                              }
                                            }}
                                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                          />
                                        ) : (
                                          <div className="w-full h-full flex items-center justify-center bg-[#ede6d9] text-[#1b3022]/60">
                                            <Loader2 className="w-6 h-6 animate-spin" />
                                          </div>
                                        )}
                                      </div>
                                      <div className="px-2.5 py-2 bg-white border-t border-black/10 flex flex-wrap items-center justify-between gap-2">
                                        {!isGiftVideoPreview ? (
                                          <button
                                            type="button"
                                            onClick={handleOpenCropForGiftForm}
                                            className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] text-[10px] font-serif font-bold uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap"
                                          >
                                            <Crop className="w-3.5 h-3.5 shrink-0" />
                                            <span>Recortar</span>
                                          </button>
                                        ) : (
                                          <span className="text-[10px] font-bold uppercase text-[#1b3022]/70">Vídeo</span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
                                            setPendingGiftCover(null);
                                            setNewGift({ ...newGift, coverUrl: '' });
                                          }}
                                          aria-label="Remover foto do presente"
                                          title="Remover foto"
                                          className="w-8 h-8 rounded-lg bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                                        >
                                          <X className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })()}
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
                                      accept={ALL_PHOTO_ACCEPT} 
                                      className="hidden" 
                                      onChange={(e) => handleFileUpload(e, (url) => setNewGift({...newGift, qrCode: url}), { folder: 'gifts_qr', preset: 'transparent' })}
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
                                disabled={isSavingGift}
                                onClick={() => {
                                  revokeManagedObjectUrl(pendingGiftCover?.objectUrl);
                                  setPendingGiftCover(null);
                                  setSelectedSearchThumbUrl('');
                                  setShowGiftForm(false);
                                  setEditingGiftId(null);
                                  try {
                                    window.sessionStorage.removeItem('wedding_admin_gift_draft_v1');
                                  } catch {
                                    // ignore
                                  }
                                }}
                                className="order-2 sm:order-1 px-10 py-4 rounded-2xl border border-gray-200 text-gray-500 font-serif text-xs uppercase tracking-widest font-bold hover:bg-gray-100 transition-all cursor-pointer disabled:opacity-50"
                              >
                                Cancelar
                              </button>
                              <button 
                                type="submit" 
                                disabled={isSavingGift || isPreparingGiftMedia}
                                className="order-1 sm:order-2 inline-flex items-center justify-center gap-2 bg-[#1b3022] text-white px-12 py-4 rounded-2xl font-serif text-sm uppercase tracking-[0.2em] font-bold hover:bg-[#112016] transition-all cursor-pointer shadow-xl active:scale-[0.98] disabled:opacity-60"
                              >
                                {(isSavingGift || isPreparingGiftMedia) && <Loader2 className="w-4 h-4 animate-spin text-gold-soft" />}
                                <span>
                                  {isPreparingGiftMedia
                                    ? 'Preparando Foto...'
                                    : isSavingGift
                                    ? 'Enviando e Salvando...'
                                    : editingGiftId
                                    ? 'Salvar Alterações'
                                    : 'Publicar Presente'}
                                </span>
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
                          {/* Editable Gift Suggestions Shelf */}
                          {showGiftSuggestions && (
                            <div className="bg-[#fdfaf6] rounded-3xl p-5 border border-gold-soft/30 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h4 className="font-serif text-lg font-bold text-[#1b3022] flex items-center gap-2">
                                    <Sparkles className="w-4 h-4 text-gold-soft" />
                                    Sugestões de Presentes (Altere o que quiser e salve)
                                  </h4>
                                  <p className="text-[11px] text-gray-500">
                                    Clique em "Usar e Editar" para personalizar o nome, valor, foto ou cotas e publicar na sua lista.
                                  </p>
                                </div>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1">
                                {GIFT_SUGGESTIONS.map((sug) => (
                                  <div
                                    key={sug.id}
                                    className="bg-white rounded-2xl border border-gray-100 p-3 flex items-center gap-3 shadow-sm hover:border-[#1b3022]/30 transition-all"
                                  >
                                      <img
                                      src={sug.coverUrl}
                                      alt={sug.title}
                                      loading="lazy"
                                      decoding="async"
                                      referrerPolicy="no-referrer"
                                      className="w-14 h-14 rounded-xl object-cover shrink-0 bg-gray-100"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <span className="text-[9px] uppercase tracking-wider font-bold text-gold-soft block">
                                        {sug.category}
                                      </span>
                                      <p className="font-serif text-xs font-bold text-[#1b3022] truncate">{sug.title}</p>
                                      <p className="font-mono text-[11px] font-bold text-emerald-800">
                                        R$ {sug.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleUseGiftSuggestion(sug)}
                                      className="bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] text-[10px] font-bold uppercase tracking-wider px-3 py-2 rounded-xl cursor-pointer transition-colors shrink-0"
                                    >
                                      Usar e Editar
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Search + Practical Fast Batch Reorder Notice */}
                          <div className="space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3">
                              <div className="relative flex-1">
                                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={giftSearch}
                                  onChange={(e) => setGiftSearch(e.target.value)}
                                  placeholder="Buscar presente por nome ou descrição..."
                                  className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-[#1b3022]"
                                />
                              </div>
                              <span className="text-[11px] text-gray-500 flex items-center gap-1.5 shrink-0">
                                <GripVertical className="w-3.5 h-3.5 text-[#1b3022]" />
                                {giftSearch.trim()
                                  ? 'Limpe a busca para reordenar a lista'
                                  : 'Arraste, digite o nº da posição ou use Topo/Fim — salva automaticamente no Firebase'}
                              </span>
                            </div>

                            {(hasUnsavedGiftOrder || isSavingGiftOrder) && (
                              <div className="sticky top-2 z-30 flex flex-wrap items-center justify-between gap-3 bg-[#1b3022] text-white rounded-2xl px-4 py-3 shadow-xl border border-gold-soft/40">
                                <div className="flex items-center gap-2 text-xs font-serif">
                                  <Sparkles className="w-4 h-4 text-gold-soft shrink-0" />
                                  <span>
                                    {isSavingGiftOrder
                                      ? `Salvando nova ordem dos presentes no Firebase...`
                                      : `Ordem dos presentes alterada (${orderedAdminGifts.length} itens). Salvamento automático ou em 1 clique:`}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {!isSavingGiftOrder && (
                                    <button
                                      type="button"
                                      onClick={handleDiscardDraftGiftOrder}
                                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer"
                                    >
                                      Descartar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isSavingGiftOrder}
                                    onClick={() => void handleSaveDraftGiftOrder()}
                                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gold-soft hover:bg-amber-300 text-[#1b3022] text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer shadow disabled:opacity-60"
                                  >
                                    {isSavingGiftOrder ? (
                                      <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Salvando...</span>
                                      </>
                                    ) : (
                                      <>
                                        <Save className="w-3.5 h-3.5" />
                                        <span>Salvar Agora</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          {giftsError && (
                            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-rose-800">
                              <div className="flex items-start gap-2.5 text-xs">
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                                <span>{giftsError}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => void reloadGifts()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer shrink-0"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Tentar novamente</span>
                              </button>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
                            {(() => {
                              if (giftsLoading && orderedAdminGifts.length === 0) {
                                return (
                                  <div className="col-span-full py-16 flex flex-col items-center justify-center text-[#1b3022] bg-gray-50 rounded-[40px] border border-gray-200 gap-2">
                                    <Loader2 className="w-8 h-8 animate-spin" />
                                    <p className="font-serif text-sm">Carregando lista de presentes do Firestore...</p>
                                  </div>
                                );
                              }
                              const q = giftSearch.trim().toLowerCase();
                              const filteredAdminGifts = q
                                ? orderedAdminGifts.filter(
                                    (item) =>
                                      item.title.toLowerCase().includes(q) ||
                                      (item.description || '').toLowerCase().includes(q)
                                  )
                                : orderedAdminGifts;

                              if (filteredAdminGifts.length === 0) {
                                return (
                                  <div className="col-span-full py-20 flex flex-col items-center justify-center text-gray-400 bg-gray-50 rounded-[40px] border-2 border-dashed border-gray-200">
                                    <GiftIcon className="w-16 h-16 opacity-20 mb-4" />
                                    <p className="font-serif text-lg italic">
                                      {q ? 'Nenhum presente encontrado para essa busca.' : 'Nenhum presente cadastrado ainda.'}
                                    </p>
                                    {!q && (
                                      <p className="text-xs uppercase tracking-widest mt-2">Clique em "+ Novo Presente" para começar</p>
                                    )}
                                  </div>
                                );
                              }

                              const adminUsedImgUrls = new Set<string>(
                                orderedAdminGifts.map((item) => normalizeGitHubUploadsUrl(item.coverUrl || '')).filter(Boolean)
                              );

                              return filteredAdminGifts.map((g, idx) => {
                                const safeGiftCoverUrl = normalizeGitHubUploadsUrl(g.coverUrl || '');
                                const hasImg = Boolean(safeGiftCoverUrl) && !failedAdminGiftImgs[g.id];
                                const isDeletingThis = Boolean(deletingGiftIds[g.id]);
                                const isDraggingThis = draggedGiftId === g.id;
                                return (
                                <div
                                  key={g.id}
                                  draggable={!q && !isDeletingThis}
                                  onDragStart={() => setDraggedGiftId(g.id)}
                                  onDragOver={(e) => {
                                    if (!q && draggedGiftId && draggedGiftId !== g.id) {
                                      e.preventDefault();
                                    }
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    if (!q && draggedGiftId && draggedGiftId !== g.id) {
                                      moveDraftGiftToIndex(draggedGiftId, idx, true);
                                    }
                                    setDraggedGiftId(null);
                                  }}
                                  onDragEnd={() => setDraggedGiftId(null)}
                                  className={`admin-gift-card-perf group bg-white rounded-3xl border overflow-hidden shadow-[0_10px_35px_-15px_rgba(27,48,34,0.15)] hover:shadow-xl transition-all flex flex-col ${
                                    isDraggingThis
                                      ? 'border-gold-soft opacity-60 scale-[0.98]'
                                      : 'border-gray-100 hover:border-[#1b3022]/20'
                                  }`}
                                >
                                  <div
                                    onClick={() => {
                                      if (hasImg && !isVideoMediaUrl(safeGiftCoverUrl)) {
                                        handleOpenCropForSavedGift(g);
                                      }
                                    }}
                                    title={hasImg && !isVideoMediaUrl(safeGiftCoverUrl) ? 'Clique para recortar ou enquadrar foto' : undefined}
                                    className={`relative aspect-[4/3] overflow-hidden bg-gray-100 ${
                                      hasImg && !isVideoMediaUrl(safeGiftCoverUrl) ? 'cursor-pointer' : ''
                                    }`}
                                  >
                                     {!q && (
                                       <span className="absolute top-2 left-2 z-10 inline-flex items-center px-2 py-0.5 rounded-full bg-[#1b3022]/85 text-white text-[10px] font-mono font-bold tabular-nums shadow">
                                         #{idx + 1}
                                       </span>
                                     )}
                                     {!hasImg ? (
                                       <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#fdfaf6] to-[#eee8dc]">
                                         <GiftIcon className="w-8 h-8 text-[#1b3022]/35 mb-1.5" />
                                         <span className="font-serif text-[11px] text-[#1b3022]/65 line-clamp-2">{g.title}</span>
                                       </div>
                                     ) : isVideoMediaUrl(safeGiftCoverUrl) ? (
                                       <video
                                         src={safeGiftCoverUrl}
                                         preload="metadata"
                                         muted
                                         playsInline
                                         onLoadedMetadata={(e) => {
                                           try {
                                             if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05;
                                           } catch {
                                             // ignore
                                           }
                                         }}
                                         className="w-full h-full object-cover"
                                       />
                                     ) : (
                                       <img 
                                        src={safeGiftCoverUrl} 
                                        alt={g.title} 
                                        loading="lazy"
                                        decoding="async"
                                        referrerPolicy="no-referrer"
                                        onError={(e) => {
                                          const img = e.currentTarget;
                                          if (!img.dataset.recoveredTried) {
                                            img.dataset.recoveredTried = '1';
                                            const recovered = findRecoveredGiftImage(g.id, g.title, adminUsedImgUrls);
                                            if (recovered && !img.src.endsWith(recovered)) {
                                              img.src = recovered;
                                              return;
                                            }
                                          }
                                          setFailedAdminGiftImgs((prev) =>
                                            prev[g.id] ? prev : { ...prev, [g.id]: true }
                                          );
                                        }}
                                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" 
                                      />
                                     )}
                                  </div>
                                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                                    <div>
                                      <h4 className="font-serif font-bold text-[#1b3022] line-clamp-2">{g.title}</h4>
                                      {g.description && (
                                        <p className="text-[11px] text-gray-500 mt-1 line-clamp-2">{g.description}</p>
                                      )}
                                      <div className="flex items-center justify-between mt-2">
                                        <span className="font-mono text-emerald-deep font-bold text-sm">
                                          R$ {Number(g.value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                          {g.totalShares ? (
                                            <span className="bg-gold-soft/10 text-gold-soft text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border border-gold-soft/20">
                                              {g.totalShares} Cotas
                                            </span>
                                          ) : (
                                            <span className="bg-gray-100 text-gray-500 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full">Item Único</span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="pt-3 border-t border-gray-100 space-y-2.5">
                                      <div className="grid grid-cols-2 gap-2">
                                         <div className="text-[9px] uppercase tracking-wider text-gray-400 font-bold">Estoque: <span className="text-gray-900">{g.quantity || 1}</span></div>
                                         <div className="text-[9px] uppercase tracking-wider text-gray-400 font-bold text-right">Cot. Disponíveis: <span className="text-gold-soft">{g.availableShares || 0}</span></div>
                                      </div>

                                      {/* Fast Instant Draft Ordering Row: Top / Up / Direct Position / Down / Bottom */}
                                      {!q && (
                                        <div className="flex items-center justify-between gap-1 bg-gray-50 border border-gray-200 rounded-xl p-1">
                                          <div className="flex items-center gap-0.5">
                                            <button
                                              type="button"
                                              disabled={idx === 0}
                                              onClick={() => moveGift(g.id, 'top')}
                                              className="p-1.5 rounded-lg hover:bg-white disabled:opacity-30 text-[#1b3022] transition-colors cursor-pointer disabled:cursor-not-allowed"
                                              title="Mover para o início (#1)"
                                              aria-label="Mover presente para o topo"
                                            >
                                              <ChevronsUp className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={idx === 0}
                                              onClick={() => moveGift(g.id, 'up')}
                                              className="p-1.5 rounded-lg hover:bg-white disabled:opacity-30 text-[#1b3022] transition-colors cursor-pointer disabled:cursor-not-allowed"
                                              title="Subir 1 posição"
                                              aria-label="Subir presente"
                                            >
                                              <ChevronUp className="w-3.5 h-3.5" />
                                            </button>
                                          </div>

                                          <div className="flex items-center gap-1">
                                            <select
                                              aria-label={`Posição de ${g.title}`}
                                              title="Escolher posição na lista"
                                              value={idx}
                                              onChange={(e) => moveDraftGiftToIndex(g.id, Number(e.target.value), true)}
                                              className="px-1.5 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-mono font-bold text-[#1b3022] tabular-nums cursor-pointer"
                                            >
                                              {orderedAdminGifts.map((_, posIdx) => (
                                                <option key={posIdx} value={posIdx}>
                                                  #{posIdx + 1}
                                                </option>
                                              ))}
                                            </select>
                                            <input
                                              key={`pos-input-${g.id}`}
                                              type="number"
                                              min={1}
                                              max={orderedAdminGifts.length}
                                              value={giftPositionDrafts[g.id] ?? String(idx + 1)}
                                              aria-label={`Editar número da posição de ${g.title}`}
                                              title="Digite a posição desejada e pressione Enter"
                                              onChange={(e) => {
                                                const val = e.target.value;
                                                setGiftPositionDrafts((prev) => ({ ...prev, [g.id]: val }));
                                              }}
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                  e.preventDefault();
                                                  const parsed = parseInt((giftPositionDrafts[g.id] ?? String(idx + 1)), 10);
                                                  setGiftPositionDrafts((prev) => {
                                                    const copy = { ...prev };
                                                    delete copy[g.id];
                                                    return copy;
                                                  });
                                                  if (Number.isFinite(parsed) && parsed - 1 !== idx) {
                                                    moveDraftGiftToIndex(g.id, parsed - 1, true);
                                                  }
                                                  (e.target as HTMLInputElement).blur();
                                                }
                                              }}
                                              onBlur={() => {
                                                const rawVal = giftPositionDrafts[g.id];
                                                setGiftPositionDrafts((prev) => {
                                                  const copy = { ...prev };
                                                  delete copy[g.id];
                                                  return copy;
                                                });
                                                if (rawVal !== undefined) {
                                                  const parsed = parseInt(rawVal, 10);
                                                  if (Number.isFinite(parsed) && parsed - 1 !== idx) {
                                                    moveDraftGiftToIndex(g.id, parsed - 1, true);
                                                  }
                                                }
                                              }}
                                              className="w-11 px-1 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-mono font-bold text-[#1b3022] text-center tabular-nums focus:outline-[#1b3022]"
                                            />
                                          </div>

                                          <div className="flex items-center gap-0.5">
                                            <button
                                              type="button"
                                              disabled={idx === orderedAdminGifts.length - 1}
                                              onClick={() => moveGift(g.id, 'down')}
                                              className="p-1.5 rounded-lg hover:bg-white disabled:opacity-30 text-[#1b3022] transition-colors cursor-pointer disabled:cursor-not-allowed"
                                              title="Descer 1 posição"
                                              aria-label="Descer presente"
                                            >
                                              <ChevronDown className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={idx === orderedAdminGifts.length - 1}
                                              onClick={() => moveGift(g.id, 'bottom')}
                                              className="p-1.5 rounded-lg hover:bg-white disabled:opacity-30 text-[#1b3022] transition-colors cursor-pointer disabled:cursor-not-allowed"
                                              title="Mover para o final"
                                              aria-label="Mover presente para o final"
                                            >
                                              <ChevronsDown className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        </div>
                                      )}

                                      <div className="flex items-center gap-1.5">
                                        {Boolean(g.coverUrl) && !isVideoMediaUrl(g.coverUrl) && (
                                          <>
                                            <button
                                              type="button"
                                              disabled={isDeletingThis}
                                              onClick={() => handleOpenCropForSavedGift(g)}
                                              className="bg-[#fdfaf6] hover:bg-gold-soft/40 text-[#1b3022] border border-[#1b3022]/20 rounded-xl p-2 transition-colors cursor-pointer disabled:opacity-50"
                                              title="Recortar / Enquadrar Foto"
                                              aria-label="Recortar / Enquadrar Foto"
                                            >
                                              <Crop className="w-4 h-4" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isDeletingThis || downloadingGiftId === g.id}
                                              onClick={() => void handleDownloadSingleGiftPhoto(g, idx)}
                                              className="bg-[#fdfaf6] hover:bg-emerald-50 text-[#1b3022] border border-[#1b3022]/20 rounded-xl p-2 transition-colors cursor-pointer disabled:opacity-50"
                                              title="Baixar foto deste presente"
                                              aria-label="Baixar foto deste presente"
                                            >
                                              {downloadingGiftId === g.id ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                              ) : (
                                                <Download className="w-4 h-4" />
                                              )}
                                            </button>
                                          </>
                                        )}
                                        <button
                                          type="button"
                                          disabled={isDeletingThis}
                                          onClick={() => {
                                            setPendingGiftCover(null);
                                            setNewGift(g);
                                            setPhotoSearchQuery(g.title || '');
                                            setPhotoSearchResults([]);
                                            setPhotoSearchError(null);
                                            setEditingGiftId(g.id);
                                            setShowGiftForm(true);
                                          }}
                                          className="flex-1 bg-[#1b3022] hover:bg-[#112016] text-white rounded-xl py-2 px-3 font-serif text-[10px] font-bold uppercase tracking-widest transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                          Editar
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isDeletingThis}
                                          onClick={() => {
                                            setConfirmAction({
                                              key: `remove-gift-${g.id}`,
                                              message: `Remover o presente "${g.title}"?`,
                                              onConfirm: async () => {
                                                setDeletingGiftIds((prev) => ({ ...prev, [g.id]: true }));
                                                setDraftGiftOrderIds((prevIds) =>
                                                  prevIds ? prevIds.filter((id) => id !== g.id) : null
                                                );
                                                try {
                                                  await removeGift(g.id);
                                                  showFeedback('success', `Presente "${g.title}" removido e salvo no Firebase!`);
                                                } finally {
                                                  setDeletingGiftIds((prev) => {
                                                    const copy = { ...prev };
                                                    delete copy[g.id];
                                                    return copy;
                                                  });
                                                }
                                              }
                                            });
                                          }}
                                          className="bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl p-2 transition-colors cursor-pointer border border-rose-200 disabled:opacity-50"
                                          title="Excluir presente"
                                          aria-label="Excluir presente"
                                        >
                                          {isDeletingThis ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                          ) : (
                                            <Trash2 className="w-4 h-4" />
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                );
                              });
                            })()}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {activeTab === 'musicas' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Playlist de Músicas</h3>
                        <p className="text-[11px] text-gray-500">Para editar o vídeo de fundo e as 5 capas/vídeos padrão do álbum, use também a aba "Alteração Manual (Design)".</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('alteracao_manual')}
                        className="text-xs font-serif font-bold text-[#1b3022] bg-gold-soft/20 hover:bg-gold-soft/35 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                      >
                        Editar Vídeo &amp; Capas do Álbum →
                      </button>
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
                            placeholder="Capa (URL de foto/vídeo ou Upload)" 
                            value={newSong.coverUrl || ''}
                            onChange={(e) => setNewSong({...newSong, coverUrl: e.target.value})}
                            className="flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                          />
                          <label className="bg-white border border-gray-200 text-[#1b3022] p-2 rounded-xl cursor-pointer hover:bg-gray-50 transition-all flex items-center justify-center aspect-square shrink-0" title="Enviar foto ou vídeo curto">
                            <Image className="w-4 h-4" />
                            <input 
                              type="file" 
                              accept={ALL_MEDIA_ACCEPT} 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, (url) => setNewSong({...newSong, coverUrl: url}), { folder: 'playlist_covers', preset: 'photo' })}
                            />
                          </label>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        <input 
                          type="text" 
                          placeholder="Spotify Track URL (ex: https://open.spotify.com/track/...)" 
                          value={newSong.spotifyUri || ''}
                          onChange={(e) => setNewSong({...newSong, spotifyUri: e.target.value})}
                          className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                        />
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            placeholder="Áudio MP3/M4A direto (opcional - já toca ao dar Play)" 
                            value={newSong.audioUrl || ''}
                            onChange={(e) => setNewSong({...newSong, audioUrl: e.target.value})}
                            className="flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#1b3022]"
                          />
                          <label className="bg-white border border-gray-200 text-[#1b3022] p-2 rounded-xl cursor-pointer hover:bg-gray-50 transition-all flex items-center justify-center aspect-square shrink-0" title="Enviar áudio MP3/M4A da música completa">
                            <Volume2 className="w-4 h-4" />
                            <input 
                              type="file" 
                              accept="audio/*" 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, (url) => setNewSong({...newSong, audioUrl: url}), { folder: 'playlist_audio', preset: 'audio' })}
                            />
                          </label>
                        </div>
                        <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-1.5">
                          <label className="text-[10px] font-bold text-gray-500 uppercase shrink-0" title="Segundo exato em que começa o refrão">
                            Refrão (seg):
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            placeholder="Ex: 48"
                            value={newSong.chorusStart ?? 0}
                            onChange={(e) => setNewSong({ ...newSong, chorusStart: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full text-xs font-mono focus:outline-none text-[#1b3022]"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-end gap-2">
                        {editingSongId && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSongId(null);
                              setNewSong({ title: '', artist: '', spotifyUri: '', coverUrl: '', audioUrl: '', chorusStart: 0 });
                            }}
                            className="bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-xl px-4 py-2 text-xs uppercase tracking-widest font-serif font-bold cursor-pointer transition-all inline-flex items-center gap-1.5"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Voltar</span>
                          </button>
                        )}
                        <button 
                          type="submit"
                          className="bg-[#1b3022] hover:bg-[#112016] text-white rounded-xl px-6 py-2 text-xs uppercase tracking-widest font-serif font-bold cursor-pointer transition-all"
                        >
                          {editingSongId ? 'Salvar Música' : 'Adicionar Música'}
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2">
                      <h4 className="font-serif font-bold text-[#1b3022] text-sm mb-3">Músicas Personalizadas ({songs.length})</h4>
                      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden divide-y divide-gray-50">
                        {songs.length === 0 ? (
                          <p className="p-4 text-xs text-gray-400 italic">
                            Usando as 5 músicas padrão do casal (com início automático no refrão e reprodução contínua até o fim). Adicione faixas aqui ou personalize as 5 capas na aba Alteração Manual.
                          </p>
                        ) : songs.map(s => (
                          <div key={s.id} className="px-4 py-3 flex items-center justify-between hover:bg-gray-50 transition-colors gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-lg bg-gray-100 overflow-hidden shrink-0">
                                {isVideoMediaUrl(normalizeGitHubUploadsUrl(s.coverUrl || '')) ? (
                                  <video src={normalizeGitHubUploadsUrl(s.coverUrl || '')} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                ) : (
                                  <img src={normalizeGitHubUploadsUrl(s.coverUrl || '') || heroSunFallback} alt={s.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <h5 className="font-serif text-sm font-semibold text-[#1b3022] truncate">{s.title}</h5>
                                <p className="text-[11px] text-gray-500 font-sans italic truncate">{s.artist}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[9px] font-mono text-emerald-900 bg-emerald-50 border border-emerald-200 py-0.5 px-2 rounded-full">
                                Refrão: {Math.max(0, Number(s.chorusStart || 0))}s
                              </span>
                              <span className="hidden sm:inline text-[9px] font-mono text-gray-400 bg-gray-100 py-0.5 px-2 rounded-full truncate max-w-[120px]">{s.spotifyUri}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSongId(s.id);
                                  setNewSong({
                                    title: s.title,
                                    artist: s.artist,
                                    spotifyUri: s.spotifyUri,
                                    coverUrl: s.coverUrl || '',
                                    audioUrl: s.audioUrl || '',
                                    chorusStart: s.chorusStart ?? 0,
                                  });
                                }}
                                className="p-1.5 text-[#1b3022] hover:bg-[#1b3022]/5 rounded-lg cursor-pointer"
                                title="Editar música"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button 
                                type="button"
                                onClick={() => {
                                  setConfirmAction({
                                    key: `remove-song-${s.id}`,
                                    message: `Apagar a música "${s.title}"?`,
                                    onConfirm: async () => {
                                      await removeSong(s.id);
                                      showFeedback('success', `Música "${s.title}" removida.`);
                                    }
                                  });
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
                    {/* Event Switcher: Casamento | Chá de Panela | Chá de Lingerie */}
                    <div className="flex flex-wrap items-center gap-2 bg-[#fdfaf6] p-2 rounded-2xl border border-[#1b3022]/10">
                      {(
                        [
                          { id: 'casamento', label: 'Casamento', count: rsvps.length },
                          { id: 'cha_panela', label: 'Chá de Panela', count: rsvpsChaPanela.length },
                          { id: 'cha_lingerie', label: 'Chá de Lingerie', count: rsvpsChaLingerie.length },
                        ] as const
                      ).map((evTab) => (
                        <button
                          key={evTab.id}
                          type="button"
                          onClick={() => {
                            setActiveRsvpEvent(evTab.id);
                            setEditingRSVPId(null);
                            if (evTab.id !== 'casamento' && (rsvpSubView === 'nao_confirmados' || rsvpSubView === 'fornecedores')) {
                              setRsvpSubView('todos');
                            }
                          }}
                          className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors inline-flex items-center gap-2 ${
                            activeRsvpEvent === evTab.id
                              ? 'bg-[#1b3022] text-white shadow-sm'
                              : 'bg-white text-[#1b3022] border border-[#1b3022]/15 hover:bg-gray-50'
                          }`}
                        >
                          <span>{evTab.label}</span>
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                              activeRsvpEvent === evTab.id ? 'bg-white/20 text-gold-soft' : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {evTab.count}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Header + CSV Export */}
                    <div className="border-b border-gray-100 pb-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">
                          {activeRsvpEvent === 'cha_panela'
                            ? 'Presenças — Chá de Panela'
                            : activeRsvpEvent === 'cha_lingerie'
                            ? 'Presenças — Chá de Lingerie'
                            : 'Gestão de Presenças, Não Confirmados & Fornecedores'}
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {activeRsvpEvent === 'casamento'
                            ? 'Contagem geral com os noivos inclusos, controle de confirmações manuais, fornecedores e lembretes por WhatsApp.'
                            : 'Lista de confirmações e recusas salvas no Firestore para este evento.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={rsvpsLoading}
                          onClick={async () => {
                            await reloadRsvps(activeRsvpEvent);
                          }}
                          className="bg-white border border-[#1b3022]/20 hover:bg-gray-50 text-[#1b3022] px-3 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${rsvpsLoading ? 'animate-spin' : ''}`} />
                          <span>{rsvpsLoading ? 'Carregando...' : 'Recarregar RSVPs'}</span>
                        </button>
                        {activeRsvpEvent === 'casamento' && (
                          <>
                            <button
                              type="button"
                              disabled={rescuingAttendance}
                              onClick={async () => {
                                setRescuingAttendance(true);
                                try {
                                  const res = await rescueAttendanceAndWhitelist();
                                  if (res.recoveredRsvps === 0 && res.recoveredWhitelistNames === 0) {
                                    showFeedback(
                                      'info',
                                      'Nenhum RSVP ou convidado adicional precisou ser resgatado (lista já atualizada com o Firestore).',
                                      5000
                                    );
                                  } else {
                                    showFeedback(
                                      'success',
                                      `Resgate concluído: ${res.recoveredRsvps} confirmação(ões) e ${res.recoveredWhitelistNames} convidado(s) restaurados no Firestore!`,
                                      7000
                                    );
                                  }
                                } catch (err: any) {
                                  const code = typeof err?.code === 'string' ? err.code : '';
                                  const msg = err?.message || 'Erro ao resgatar presenças.';
                                  showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg, 9000);
                                } finally {
                                  setRescuingAttendance(false);
                                }
                              }}
                              className="bg-amber-50 border border-amber-300 hover:bg-amber-100 text-[#1b3022] px-3 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${rescuingAttendance ? 'animate-spin' : ''}`} />
                              <span>{rescuingAttendance ? 'Resgatando...' : 'Resgatar Presenças'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await syncPresetGuestsNow(false);
                                  showFeedback('success', 'Lista de convidados sincronizada com o Firebase!');
                                } catch (err: any) {
                                  const code = typeof err?.code === 'string' ? err.code : '';
                                  const msg = err?.message || 'Erro ao sincronizar lista.';
                                  showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
                                }
                              }}
                              className="bg-white border border-[#1b3022]/20 hover:bg-gray-50 text-[#1b3022] px-3 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Sincronizar Lista</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const evPrefix =
                              activeRsvpEvent === 'cha_panela'
                                ? 'cha-de-panela'
                                : activeRsvpEvent === 'cha_lingerie'
                                ? 'cha-de-lingerie'
                                : 'casamento';
                            exportCsvFile(
                              `rsvps-${evPrefix}-${new Date().toISOString().slice(0, 10)}.csv`,
                              ['Categoria', 'Nome / Profissão', 'Presença', 'Adultos', 'Crianças', 'WhatsApp', 'Observações'],
                              [
                                ...(activeRsvpEvent === 'casamento'
                                  ? [['Noivos', 'Laianny & João', 'Confirmado', 2, 0, '-', 'Noivos']]
                                  : []),
                                ...activeEventRsvps.map((r) => [
                                  'Convidado',
                                  r.nome,
                                  r.ira === 'SIM' ? 'Confirmado' : 'Não vai',
                                  r.adultos || 0,
                                  r.criancas || 0,
                                  r.telefone,
                                  r.observacoes || '',
                                ]),
                                ...(activeRsvpEvent === 'casamento'
                                  ? suppliers.map((s) => [
                                      'Fornecedor',
                                      `${s.nome} (${s.profissao})`,
                                      'Fornecedor',
                                      0,
                                      0,
                                      s.telefone || '-',
                                      s.profissao,
                                    ])
                                  : []),
                              ]
                            );
                            showFeedback('success', 'Relatório completo exportado em CSV!');
                          }}
                          className="bg-[#1b3022] hover:bg-[#112016] text-white px-3.5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-gold-soft" />
                          <span>Exportar CSV</span>
                        </button>
                      </div>
                    </div>

                    {/* Prominent Whitelist On/Off Toggle for Selected Event */}
                    {renderWhitelistToggleCard(activeRsvpEvent)}

                    {/* Explicit RSVP Loading & Error States */}
                    {rsvpsLoading && (
                      <div className="bg-[#fdfaf6] border border-[#1b3022]/15 rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs text-[#1b3022] font-semibold">
                        <Loader2 className="w-4 h-4 animate-spin text-[#1b3022]" />
                        <span>Carregando confirmações...</span>
                      </div>
                    )}

                    {rsvpsError && (
                      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-900">
                        <div className="flex items-start gap-2.5 text-xs">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                          <div className="space-y-0.5">
                            <p className="font-bold">Erro ao carregar confirmações do Firestore:</p>
                            <p className="text-rose-800">{rsvpsError}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void reloadRsvps()}
                          className="shrink-0 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Tentar novamente</span>
                        </button>
                      </div>
                    )}

                    {/* Prominent KPI Counters including Bride & Groom + Separate Suppliers Counter */}
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                      <div className="col-span-2 lg:col-span-2 bg-[#1b3022] text-white rounded-2xl p-4 shadow-md flex flex-col justify-between">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-widest font-bold text-gold-soft">
                            Total Geral (c/ Noivos)
                          </span>
                          <Users className="w-4 h-4 text-gold-soft" />
                        </div>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="font-mono text-3xl font-bold text-white">
                            {totalGeneralWithCouple}
                          </span>
                          <span className="text-[11px] text-white/75">pessoas confirmadas</span>
                        </div>
                        <p className="text-[10px] text-white/80 mt-2 font-mono">
                          2 noivos + {confirmedAdultsCount} adultos + {confirmedChildrenCount} crianças
                        </p>
                      </div>

                      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-800">
                            Confirmados
                          </span>
                          <UserCheck className="w-4 h-4 text-emerald-700" />
                        </div>
                        <div className="mt-1 font-mono text-2xl font-bold text-emerald-950">
                          {confirmedCount}
                        </div>
                        <p className="text-[10px] text-emerald-800/80 mt-1">
                          {confirmedAdultsCount} ad. / {confirmedChildrenCount} cri.
                        </p>
                      </div>

                      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-wider font-bold text-amber-900">
                            Não Confirmados
                          </span>
                          <UserX className="w-4 h-4 text-amber-700" />
                        </div>
                        <div className="mt-1 font-mono text-2xl font-bold text-amber-950">
                          {unconfirmedWhitelistEntries.length}
                        </div>
                        <p className="text-[10px] text-amber-900/80 mt-1">
                          {declindedCount > 0 ? `Inclui ${declindedCount} recusa(s)` : 'Aguardando resposta'}
                        </p>
                      </div>

                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-wider font-bold text-slate-700">
                            Fornecedores
                          </span>
                          <Briefcase className="w-4 h-4 text-slate-600" />
                        </div>
                        <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                          {suppliers.length}
                        </div>
                        <p className="text-[10px] text-slate-600 mt-1">
                          Contabilizados à parte
                        </p>
                      </div>
                    </div>

                    {/* Configurable Confirmation Deadline (Saved in Firebase & Used in WhatsApp Reminder) */}
                    <div className="bg-[#fdfaf6] border border-gold-soft/30 rounded-2xl p-4 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-end gap-3 justify-between">
                        <div className="flex-1 space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-[#1b3022] flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-gold-soft" />
                            <span>Data limite de confirmação (aplicada na mensagem automática de WhatsApp)</span>
                          </label>
                          <input
                            type="text"
                            value={rsvpDeadlineDraft}
                            onChange={(e) => setRsvpDeadlineDraft(e.target.value)}
                            placeholder="Ex: 07 de fevereiro de 2027"
                            className="w-full bg-white border border-[#1b3022]/20 rounded-xl px-3.5 py-2 text-xs text-[#1b3022] focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                          />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowMessagePreview((v) => !v)}
                            className="px-3 py-2 rounded-xl border border-[#1b3022]/20 bg-white text-[10px] font-bold uppercase tracking-wider text-[#1b3022] hover:bg-gray-50 cursor-pointer"
                          >
                            {showMessagePreview ? 'Ocultar Prévia WhatsApp' : 'Ver Mensagem Automática'}
                          </button>
                          <button
                            type="button"
                            disabled={savingDeadline}
                            onClick={handleSaveDeadlineSetting}
                            className="px-4 py-2 rounded-xl bg-[#1b3022] hover:bg-[#112016] text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {savingDeadline ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-gold-soft" />}
                            <span>Salvar Prazo</span>
                          </button>
                        </div>
                      </div>
                      {showMessagePreview && (
                        <div className="bg-white border border-gray-200 rounded-xl p-3 text-[11px] text-gray-700 whitespace-pre-line font-sans leading-relaxed">
                          {buildRsvpReminderWhatsAppMessage({
                            guestName: 'Convidado(a)',
                            deadline: activeDeadlineText,
                            coupleNames: formSettings.heroTitle || 'Laianny & João',
                          })}
                        </div>
                      )}
                    </div>

                    {/* Manual Forms Row: Left = Add/Edit Guest Confirmation, Right = Add/Edit Supplier */}
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {/* Manual Guest Confirmation Form */}
                      <div className="bg-gray-50 p-5 rounded-2xl border border-[#1b3022]/10 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] uppercase tracking-widest font-bold text-[#1b3022] flex items-center gap-2">
                            {editingRSVPId ? <Edit2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            {editingRSVPId ? "Alterar Confirmação Manual" : "Adicionar Confirmação Manual"}
                          </p>
                          {editingRSVPId && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRSVPId(null);
                                setManualGuestType('adult');
                                setManualCompanionsText('');
                                setNewRSVP({ nome: '', ira: 'SIM', adultos: 1, criancas: 0, telefone: '', observacoes: '' });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#1b3022]/20 text-[10px] font-bold uppercase text-[#1b3022] hover:bg-[#1b3022]/5 cursor-pointer"
                            >
                              <ArrowLeft className="w-3 h-3" />
                              <span>Cancelar Edição</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">Nome *</label>
                            <input
                              type="text"
                              value={newRSVP.nome || ''}
                              onChange={(e) => setNewRSVP({ ...newRSVP, nome: e.target.value })}
                              placeholder="Nome da pessoa confirmada"
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">Tipo Principal</label>
                            <select
                              value={manualGuestType}
                              onChange={(e) => {
                                const cat = e.target.value === 'child' ? 'child' : 'adult';
                                setManualGuestType(cat);
                                setNewRSVP((prev) => ({
                                  ...prev,
                                  adultos: cat === 'adult' ? Math.max(1, Number(prev.adultos || 1)) : 0,
                                  criancas: cat === 'child' ? Math.max(1, Number(prev.criancas || 1)) : Number(prev.criancas || 0),
                                }));
                              }}
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                            >
                              <option value="adult">Adulto</option>
                              <option value="child">Criança</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">Status</label>
                            <select
                              value={newRSVP.ira || 'SIM'}
                              onChange={(e) => setNewRSVP({ ...newRSVP, ira: e.target.value as 'SIM' | 'NÃO' })}
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                            >
                              <option value="SIM">SIM (Confirmado)</option>
                              <option value="NÃO">NÃO (Recusado)</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">Telefone / WhatsApp (opcional)</label>
                            <input
                              type="tel"
                              value={newRSVP.telefone || ''}
                              onChange={(e) => setNewRSVP({ ...newRSVP, telefone: e.target.value })}
                              placeholder="(77) 99999-9999"
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-gray-500 uppercase">Adultos</label>
                              <input
                                type="number"
                                min={0}
                                max={30}
                                value={newRSVP.adultos ?? 1}
                                onChange={(e) => setNewRSVP({ ...newRSVP, adultos: Math.max(0, Number(e.target.value)) })}
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-gray-500 uppercase">Crianças</label>
                              <input
                                type="number"
                                min={0}
                                max={30}
                                value={newRSVP.criancas ?? 0}
                                onChange={(e) => setNewRSVP({ ...newRSVP, criancas: Math.max(0, Number(e.target.value)) })}
                                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                              />
                            </div>
                          </div>

                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">Acompanhantes / Observações (opcional)</label>
                            <input
                              type="text"
                              value={editingRSVPId ? (newRSVP.observacoes || '') : manualCompanionsText}
                              onChange={(e) => {
                                if (editingRSVPId) {
                                  setNewRSVP({ ...newRSVP, observacoes: e.target.value });
                                } else {
                                  setManualCompanionsText(e.target.value);
                                }
                              }}
                              placeholder="Ex: Nomes dos acompanhantes ou observação..."
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            if (!newRSVP.nome?.trim()) {
                              showFeedback('error', 'Digite o nome da pessoa antes de confirmar.');
                              return;
                            }
                            try {
                              if (editingRSVPId) {
                                const existing = activeEventRsvps.find((r) => r.id === editingRSVPId);
                                await updateRSVPItem(
                                  {
                                    id: editingRSVPId,
                                    nome: newRSVP.nome.trim(),
                                    ira: (newRSVP.ira || 'SIM') as 'SIM' | 'NÃO',
                                    adultos: Math.max(0, Number(newRSVP.adultos ?? 0)),
                                    criancas: Math.max(0, Number(newRSVP.criancas ?? 0)),
                                    telefone: String(newRSVP.telefone || '').trim(),
                                    observacoes: String(newRSVP.observacoes || '').trim(),
                                    submittedAt: existing?.submittedAt || new Date().toISOString(),
                                  },
                                  activeRsvpEvent
                                );
                                setEditingRSVPId(null);
                                showFeedback('success', 'Confirmação atualizada no Firebase!');
                              } else {
                                const res = await submitRSVP(
                                  {
                                    nome: newRSVP.nome.trim(),
                                    ira: (newRSVP.ira || 'SIM') as 'SIM' | 'NÃO',
                                    adultos: Math.max(0, Number(newRSVP.adultos ?? 0)),
                                    criancas: Math.max(0, Number(newRSVP.criancas ?? 0)),
                                    telefone: String(newRSVP.telefone || '').trim(),
                                    observacoes: manualCompanionsText.trim() || (manualGuestType === 'child' ? 'Criança (cadastro manual)' : 'Cadastro manual ADM'),
                                  },
                                  true,
                                  activeRsvpEvent
                                );
                                if (!res.success) {
                                  showFeedback('error', res.error || 'Erro ao salvar confirmação.');
                                  return;
                                }
                                showFeedback('success', `Confirmação de "${newRSVP.nome.trim()}" salva no Firebase!`);
                              }
                              setManualGuestType('adult');
                              setManualCompanionsText('');
                              setNewRSVP({ nome: '', ira: 'SIM', adultos: 1, criancas: 0, telefone: '', observacoes: '' });
                            } catch (err: any) {
                              const code = typeof err?.code === 'string' ? err.code : '';
                              const msg = err?.message || 'Erro ao salvar RSVP.';
                              showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
                            }
                          }}
                          className="w-full bg-[#1b3022] hover:bg-[#112016] text-white py-2.5 rounded-xl text-[10px] uppercase font-bold tracking-widest font-serif cursor-pointer flex items-center justify-center gap-2"
                        >
                          <Check className="w-3.5 h-3.5 text-gold-soft" />
                          <span>{editingRSVPId ? "Salvar Alteração" : "Confirmar / Adicionar Pessoa"}</span>
                        </button>
                      </div>

                      {/* Manual Supplier Registration Form */}
                      <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] uppercase tracking-widest font-bold text-slate-800 flex items-center gap-2">
                            <Briefcase className="w-3.5 h-3.5 text-slate-600" />
                            <span>{editingSupplierId ? 'Editar Fornecedor' : 'Cadastrar Fornecedor (Contagem Separada)'}</span>
                          </p>
                          {editingSupplierId && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSupplierId(null);
                                setNewSupplierForm({ nome: '', profissao: '', telefone: '' });
                              }}
                              className="text-[10px] font-bold uppercase text-slate-600 hover:underline cursor-pointer"
                            >
                              Cancelar
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">Nome *</label>
                            <input
                              type="text"
                              value={newSupplierForm.nome}
                              onChange={(e) => setNewSupplierForm({ ...newSupplierForm, nome: e.target.value })}
                              placeholder="Ex: Ana Paula"
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">Profissão *</label>
                            <input
                              type="text"
                              value={newSupplierForm.profissao}
                              onChange={(e) => setNewSupplierForm({ ...newSupplierForm, profissao: e.target.value })}
                              placeholder="Ex: Fotógrafa, Buffet, Cerimonial"
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                            />
                          </div>
                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-[10px] font-bold text-gray-500 uppercase">WhatsApp / Contato (opcional)</label>
                            <input
                              type="tel"
                              value={newSupplierForm.telefone}
                              onChange={(e) => setNewSupplierForm({ ...newSupplierForm, telefone: e.target.value })}
                              placeholder="(77) 99999-9999"
                              className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={savingSupplier}
                          onClick={async () => {
                            if (!newSupplierForm.nome.trim() || !newSupplierForm.profissao.trim()) {
                              showFeedback('error', 'Informe o Nome e a Profissão do fornecedor.');
                              return;
                            }
                            setSavingSupplier(true);
                            try {
                              const existing = editingSupplierId
                                ? suppliers.find((s) => s.id === editingSupplierId)
                                : undefined;
                              await addOrUpdateSupplier({
                                id: editingSupplierId || `sup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                nome: newSupplierForm.nome.trim(),
                                profissao: newSupplierForm.profissao.trim(),
                                telefone: newSupplierForm.telefone.trim(),
                                createdAt: existing?.createdAt || new Date().toISOString(),
                              });
                              setEditingSupplierId(null);
                              setNewSupplierForm({ nome: '', profissao: '', telefone: '' });
                              showFeedback('success', 'Fornecedor salvo no Firebase!');
                            } catch (err: any) {
                              showFeedback('error', err?.message || 'Erro ao salvar fornecedor.');
                            } finally {
                              setSavingSupplier(false);
                            }
                          }}
                          className="w-full bg-slate-800 hover:bg-slate-900 text-white py-2.5 rounded-xl text-[10px] uppercase font-bold tracking-widest font-serif cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {savingSupplier ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>{editingSupplierId ? 'Atualizar Fornecedor' : 'Adicionar Fornecedor'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Filter Subtabs + Search */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'todos', label: 'Visão Geral' },
                          { id: 'confirmados', label: `Confirmados (${confirmedCount})` },
                          ...(activeRsvpEvent === 'casamento'
                            ? [
                                { id: 'nao_confirmados', label: `Não Confirmados (${unconfirmedWhitelistEntries.length})` },
                                { id: 'fornecedores', label: `Fornecedores (${suppliers.length})` },
                              ]
                            : []),
                        ].map((tabItem) => (
                          <button
                            key={tabItem.id}
                            type="button"
                            onClick={() => setRsvpSubView(tabItem.id as any)}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                              rsvpSubView === tabItem.id
                                ? 'bg-[#1b3022] text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {tabItem.label}
                          </button>
                        ))}
                      </div>

                      <div className="relative sm:w-72">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={rsvpSearch}
                          onChange={(e) => setRsvpSearch(e.target.value)}
                          placeholder="Buscar nome, profissão ou WhatsApp..."
                          className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-[#1b3022]"
                        />
                      </div>
                    </div>

                    {/* SECTION 1: CONFIRMADOS */}
                    {(rsvpSubView === 'todos' || rsvpSubView === 'confirmados') && (
                      <div className="rounded-2xl border border-emerald-200 overflow-hidden shadow-sm">
                        <div className="bg-emerald-50/90 px-4 py-3 border-b border-emerald-200 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <UserCheck className="w-4 h-4 text-emerald-700" />
                            <h4 className="font-serif text-base font-bold text-emerald-950">
                              Lista de Confirmados ({confirmedCount})
                            </h4>
                          </div>
                          <span className="text-[11px] font-mono text-emerald-800">
                            {confirmedAdultsCount} adulto(s) + {confirmedChildrenCount} criança(s) = {totalGuestEstimate} convidado(s) (+ 2 noivos = {totalGeneralWithCouple})
                          </span>
                        </div>

                        <div className="overflow-x-auto bg-white">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-gray-50 border-b border-gray-100 font-serif text-[10px] uppercase tracking-wider text-gray-500">
                                <th className="p-3 font-semibold">Convidado</th>
                                <th className="p-3 font-semibold">Adultos</th>
                                <th className="p-3 font-semibold">Crianças</th>
                                <th className="p-3 font-semibold">WhatsApp</th>
                                <th className="p-3 font-semibold">Detalhes / Acompanhantes</th>
                                <th className="p-3 font-semibold text-right">Ações</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {(() => {
                                const rq = normalizeNameString(rsvpSearch);
                                const list = confirmedRsvps.filter((r) => {
                                  if (!rq) return true;
                                  return (
                                    normalizeNameString(r.nome).includes(rq) ||
                                    normalizeNameString(r.observacoes || '').includes(rq) ||
                                    (r.telefone || '').toLowerCase().includes(rq)
                                  );
                                });
                                if (list.length === 0) {
                                  return (
                                    <tr>
                                      <td colSpan={6} className="p-6 text-center text-gray-500">
                                        {rsvpsLoading ? (
                                          <span className="inline-flex items-center gap-2 font-semibold text-[#1b3022]">
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Carregando confirmações...
                                          </span>
                                        ) : rsvpsError ? (
                                          <span className="text-rose-700 font-semibold">
                                            Não foi possível carregar as confirmações: {rsvpsError}
                                          </span>
                                        ) : (
                                          <span className="italic text-gray-400">
                                            {rq ? 'Nenhum confirmado encontrado para essa busca.' : 'Nenhuma confirmação ativa no momento.'}
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                }
                                return list.map((r) => {
                                  const matchedEntry = matchNameAgainstWhitelist(r.nome, whitelist);
                                  const profile = matchedEntry.matchedEntry
                                    ? whitelistProfileByNorm.get(normalizeNameString(matchedEntry.matchedEntry))
                                    : undefined;
                                  const effectivePhone = r.telefone || profile?.phone || '';
                                  const waDirectUrl = formatWhatsAppUrl(effectivePhone);

                                  return (
                                    <tr key={r.id} className="hover:bg-emerald-50/30 transition-colors">
                                      <td className="p-3">
                                        <div className="font-serif font-bold text-[#1b3022]">{r.nome}</div>
                                        <span className="inline-block mt-0.5 text-[10px] text-emerald-700 font-semibold">
                                          {Number(r.adultos || 0) === 0 && Number(r.criancas || 0) > 0 ? 'Criança' : 'Adulto'}
                                        </span>
                                      </td>
                                      <td className="p-3 font-mono font-semibold">{r.adultos || 0}</td>
                                      <td className="p-3 font-mono font-semibold">{r.criancas || 0}</td>
                                      <td className="p-3">
                                        {waDirectUrl ? (
                                          <a
                                            href={waDirectUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-emerald-800 hover:underline font-mono inline-flex items-center gap-1 font-semibold"
                                          >
                                            <span>{effectivePhone}</span>
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        ) : (
                                          <span className="text-gray-400 italic">Sem telefone</span>
                                        )}
                                      </td>
                                      <td className="p-3 text-gray-600 max-w-xs" title={r.observacoes}>
                                        <div className="line-clamp-2">{r.observacoes || <span className="text-gray-300">-</span>}</div>
                                      </td>
                                      <td className="p-3">
                                        <div className="flex items-center justify-end gap-1">
                                          <button
                                            type="button"
                                            title="Editar confirmação"
                                            onClick={() => {
                                              setEditingRSVPId(r.id);
                                              setManualGuestType(Number(r.adultos || 0) === 0 && Number(r.criancas || 0) > 0 ? 'child' : 'adult');
                                              setNewRSVP(r);
                                            }}
                                            className="text-[#1b3022] hover:bg-[#1b3022]/10 p-1.5 rounded-lg cursor-pointer transition-colors"
                                          >
                                            <Edit2 className="w-4 h-4" />
                                          </button>
                                          <button
                                            type="button"
                                            title="Remover / cancelar confirmação"
                                            onClick={() => {
                                              setConfirmAction({
                                                key: `remove-rsvp-${r.id}`,
                                                message: r.observacoes
                                                  ? `Remover/cancelar a confirmação de "${r.nome}"? (O recado/observação será preservado automaticamente na aba Mensagens.)`
                                                  : `Remover/cancelar a confirmação de "${r.nome}"?`,
                                                onConfirm: async () => {
                                                  await removeRSVP(r.id, activeRsvpEvent);
                                                  showFeedback('success', `Confirmação de "${r.nome}" removida.`);
                                                }
                                              });
                                            }}
                                            className="text-rose-600 hover:bg-rose-50 px-2 py-1.5 rounded-lg cursor-pointer transition-colors inline-flex items-center gap-1 text-[10px] font-bold uppercase"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            <span>Cancelar</span>
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                });
                              })()}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* SECTION 2: NÃO CONFIRMADOS (PENDENTES DA WHITELIST + RECUSAS) */}
                    {activeRsvpEvent === 'casamento' && (rsvpSubView === 'todos' || rsvpSubView === 'nao_confirmados') && (
                      <div className="rounded-2xl border border-amber-200 overflow-hidden shadow-sm">
                        <div className="bg-amber-50/90 px-4 py-3 border-b border-amber-200 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <UserX className="w-4 h-4 text-amber-800" />
                            <h4 className="font-serif text-base font-bold text-amber-950">
                              Lista de Não Confirmados ({unconfirmedWhitelistEntries.length})
                            </h4>
                          </div>
                          <span className="text-[11px] text-amber-900">
                            Adicione o WhatsApp de cada pessoa para liberar o botão com mensagem automática + prazo ({activeDeadlineText}).
                          </span>
                        </div>

                        <div className="overflow-x-auto bg-white">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-gray-50 border-b border-gray-100 font-serif text-[10px] uppercase tracking-wider text-gray-500">
                                <th className="p-3 font-semibold">Convidado (Whitelist)</th>
                                <th className="p-3 font-semibold">Tipo</th>
                                <th className="p-3 font-semibold">Status</th>
                                <th className="p-3 font-semibold">Telefone / WhatsApp</th>
                                <th className="p-3 font-semibold text-right">WhatsApp & Ações</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {(() => {
                                const rq = normalizeNameString(rsvpSearch);
                                const list = unconfirmedWhitelistEntries.filter((name) => {
                                  if (!rq) return true;
                                  const norm = normalizeNameString(name);
                                  const draftPhone = whitelistPhoneDrafts[norm] || rsvpPhoneByWhitelistNorm.get(norm) || '';
                                  return norm.includes(rq) || draftPhone.toLowerCase().includes(rq);
                                });

                                if (list.length === 0) {
                                  return (
                                    <tr>
                                      <td colSpan={5} className="p-6 text-center text-gray-400 italic">
                                        {rq ? 'Nenhum convidado não confirmado encontrado.' : 'Todos os convidados da Whitelist já confirmaram presença!'}
                                      </td>
                                    </tr>
                                  );
                                }

                                return list.map((guestName) => {
                                  const normKey = normalizeNameString(guestName);
                                  const profile = whitelistProfileByNorm.get(normKey);
                                  const category: WhitelistGuestCategory = profile?.category || 'adult';
                                  const savedPhone = profile?.phone || rsvpPhoneByWhitelistNorm.get(normKey) || '';
                                  const draftPhone = whitelistPhoneDrafts[normKey] !== undefined ? whitelistPhoneDrafts[normKey] : savedPhone;
                                  const isDeclined = declinedWhitelistNormSet.has(normKey);
                                  const waMessage = buildRsvpReminderWhatsAppMessage({
                                    guestName,
                                    deadline: activeDeadlineText,
                                    coupleNames: formSettings.heroTitle || 'Laianny & João',
                                  });
                                  const waReminderUrl = formatWhatsAppUrl(draftPhone, waMessage);
                                  const phoneDirty = draftPhone.trim() !== savedPhone.trim();

                                  return (
                                    <tr key={`unconf-${guestName}`} className="hover:bg-amber-50/30 transition-colors">
                                      <td className="p-3 font-serif font-bold text-[#1b3022]">{guestName}</td>
                                      <td className="p-3">
                                        <select
                                          value={category}
                                          onChange={async (e) => {
                                            const nextCat = e.target.value === 'child' ? 'child' : 'adult';
                                            try {
                                              await updateWhitelistGuestProfile(guestName, { category: nextCat });
                                              showFeedback('success', `Categoria de "${guestName}" salva.`);
                                            } catch (err: any) {
                                              showFeedback('error', err?.message || 'Erro ao salvar categoria.');
                                            }
                                          }}
                                          className="bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#1b3022] cursor-pointer"
                                        >
                                          <option value="adult">Adulto</option>
                                          <option value="child">Criança</option>
                                        </select>
                                      </td>
                                      <td className="p-3">
                                        {isDeclined ? (
                                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold uppercase">
                                            Recusou
                                          </span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase">
                                            Pendente
                                          </span>
                                        )}
                                      </td>
                                      <td className="p-3">
                                        <div className="space-y-1">
                                          <div className="flex items-center gap-1.5">
                                            <div className="relative flex-1 min-w-[140px]">
                                              <Phone className="w-3 h-3 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                              <input
                                                ref={(el) => {
                                                  whitelistPhoneInputRefs.current[normKey] = el;
                                                }}
                                                type="tel"
                                                value={draftPhone}
                                                onChange={(e) => {
                                                  setWhitelistPhoneDrafts((prev) => ({
                                                    ...prev,
                                                    [normKey]: e.target.value,
                                                  }));
                                                  if (phoneInputHints[normKey]) {
                                                    setPhoneInputHints((prev) => {
                                                      const copy = { ...prev };
                                                      delete copy[normKey];
                                                      return copy;
                                                    });
                                                  }
                                                }}
                                                onBlur={async () => {
                                                  if (draftPhone.trim() !== savedPhone.trim()) {
                                                    try {
                                                      await updateWhitelistGuestProfile(guestName, { phone: draftPhone.trim() });
                                                    } catch (err: any) {
                                                      showFeedback('error', err?.message || 'Erro ao salvar telefone.');
                                                    }
                                                  }
                                                }}
                                                placeholder="(77) 99999-9999"
                                                className="w-full bg-white border border-gray-200 rounded-lg pl-7 pr-2 py-1.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                                              />
                                            </div>
                                            {phoneDirty && (
                                              <button
                                                type="button"
                                                title="Salvar telefone no Firebase"
                                                onClick={async () => {
                                                  try {
                                                    await updateWhitelistGuestProfile(guestName, { phone: draftPhone.trim() });
                                                    showFeedback('success', `WhatsApp de "${guestName}" salvo!`);
                                                  } catch (err: any) {
                                                    showFeedback('error', err?.message || 'Erro ao salvar WhatsApp.');
                                                  }
                                                }}
                                                className="p-1.5 rounded-lg bg-[#1b3022] text-white hover:bg-[#112016] cursor-pointer"
                                              >
                                                <Save className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                          </div>
                                          {phoneInputHints[normKey] && (
                                            <p className="text-[10px] text-amber-700 font-semibold">
                                              {phoneInputHints[normKey]}
                                            </p>
                                          )}
                                        </div>
                                      </td>
                                      <td className="p-3">
                                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                          {waReminderUrl ? (
                                            <a
                                              href={waReminderUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={async () => {
                                                if (phoneDirty) {
                                                  await updateWhitelistGuestProfile(guestName, { phone: draftPhone.trim() }).catch(() => {});
                                                }
                                              }}
                                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold uppercase tracking-wider transition-colors"
                                            >
                                              <MessageCircle className="w-3.5 h-3.5" />
                                              <span>WhatsApp</span>
                                            </a>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setPhoneInputHints((prev) => ({
                                                  ...prev,
                                                  [normKey]: 'Informe o número acima para enviar o WhatsApp.',
                                                }));
                                                whitelistPhoneInputRefs.current[normKey]?.focus();
                                              }}
                                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                                            >
                                              <MessageCircle className="w-3.5 h-3.5" />
                                              <span>WhatsApp</span>
                                            </button>
                                          )}

                                          <button
                                            type="button"
                                            title="Confirmar presença manualmente"
                                            onClick={async () => {
                                              try {
                                                const res = await submitRSVP(
                                                  {
                                                    nome: guestName,
                                                    ira: 'SIM',
                                                    adultos: category === 'adult' ? 1 : 0,
                                                    criancas: category === 'child' ? 1 : 0,
                                                    telefone: draftPhone.trim(),
                                                    observacoes: category === 'child' ? 'Criança (confirmado pelo ADM)' : 'Confirmado pelo ADM',
                                                  },
                                                  true
                                                );
                                                if (!res.success) {
                                                  showFeedback('error', res.error || 'Erro ao confirmar convidado.');
                                                  return;
                                                }
                                                showFeedback('success', `"${guestName}" movido para Confirmados!`);
                                              } catch (err: any) {
                                                showFeedback('error', err?.message || 'Erro ao confirmar.');
                                              }
                                            }}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b3022] hover:bg-[#112016] text-white text-[10px] font-bold uppercase cursor-pointer"
                                          >
                                            <Check className="w-3 h-3 text-gold-soft" />
                                            <span>Confirmar</span>
                                          </button>

                                          <button
                                            type="button"
                                            title="Remover da Whitelist"
                                            onClick={() => {
                                              setConfirmAction({
                                                key: `remove-wl-${guestName}`,
                                                message: `Remover "${guestName}" da Whitelist?`,
                                                onConfirm: async () => {
                                                  await removeWhitelistEntry(guestName);
                                                  showFeedback('success', `"${guestName}" removido da Whitelist.`);
                                                }
                                              });
                                            }}
                                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                });
                              })()}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* SECTION 3: FORNECEDORES (CONTAGEM SEPARADA) */}
                    {activeRsvpEvent === 'casamento' && (rsvpSubView === 'todos' || rsvpSubView === 'fornecedores') && (
                      <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                        <div className="bg-slate-100/80 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <Briefcase className="w-4 h-4 text-slate-700" />
                            <h4 className="font-serif text-base font-bold text-slate-900">
                              Fornecedores ({suppliers.length})
                            </h4>
                          </div>
                          <span className="text-[11px] text-slate-600">
                            Contabilizados separadamente dos convidados e noivos
                          </span>
                        </div>

                        <div className="overflow-x-auto bg-white">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-gray-50 border-b border-gray-100 font-serif text-[10px] uppercase tracking-wider text-gray-500">
                                <th className="p-3 font-semibold">Nome</th>
                                <th className="p-3 font-semibold">Profissão</th>
                                <th className="p-3 font-semibold">WhatsApp</th>
                                <th className="p-3 font-semibold text-right">Ações</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {(() => {
                                const rq = normalizeNameString(rsvpSearch);
                                const list = suppliers.filter((s) => {
                                  if (!rq) return true;
                                  return (
                                    normalizeNameString(s.nome).includes(rq) ||
                                    normalizeNameString(s.profissao).includes(rq) ||
                                    (s.telefone || '').toLowerCase().includes(rq)
                                  );
                                });
                                if (list.length === 0) {
                                  return (
                                    <tr>
                                      <td colSpan={4} className="p-6 text-center text-gray-400 italic">
                                        {rq ? 'Nenhum fornecedor encontrado.' : 'Nenhum fornecedor cadastrado manualmente ainda.'}
                                      </td>
                                    </tr>
                                  );
                                }
                                return list.map((s) => {
                                  const waUrl = formatWhatsAppUrl(s.telefone);
                                  return (
                                    <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                                      <td className="p-3 font-serif font-bold text-[#1b3022]">{s.nome}</td>
                                      <td className="p-3">
                                        <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-semibold">
                                          {s.profissao}
                                        </span>
                                      </td>
                                      <td className="p-3">
                                        {waUrl ? (
                                          <a
                                            href={waUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-[#1b3022] hover:underline font-mono inline-flex items-center gap-1 font-semibold"
                                          >
                                            <span>{s.telefone}</span>
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        ) : (
                                          <span className="text-gray-400 italic">-</span>
                                        )}
                                      </td>
                                      <td className="p-3">
                                        <div className="flex items-center justify-end gap-1">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingSupplierId(s.id);
                                              setNewSupplierForm({
                                                nome: s.nome,
                                                profissao: s.profissao,
                                                telefone: s.telefone || '',
                                              });
                                            }}
                                            className="text-[#1b3022] hover:bg-gray-100 p-1.5 rounded-lg cursor-pointer"
                                          >
                                            <Edit2 className="w-4 h-4" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setConfirmAction({
                                                key: `remove-supplier-${s.id}`,
                                                message: `Remover fornecedor "${s.nome}" (${s.profissao})?`,
                                                onConfirm: async () => {
                                                  await removeSupplier(s.id);
                                                  showFeedback('success', `Fornecedor "${s.nome}" removido.`);
                                                }
                                              });
                                            }}
                                            className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg cursor-pointer"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                });
                              })()}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Declined RSVPs note if any exist outside whitelist */}
                    {declindedCount > 0 && rsvpSubView !== 'fornecedores' && (
                      <div className="rounded-2xl border border-rose-100 bg-rose-50/40 p-4 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
                          Registros marcados como "Não vai" ({declindedCount})
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {declinedRsvps.map((r) => (
                            <div key={r.id} className="inline-flex items-center gap-2 bg-white border border-rose-200 rounded-xl px-3 py-1.5 text-xs">
                              <span className="font-serif font-bold text-[#1b3022]">{r.nome}</span>
                              {r.telefone && <span className="font-mono text-[10px] text-gray-500">{r.telefone}</span>}
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmAction({
                                    key: `remove-declined-${r.id}`,
                                    message: `Excluir registro de recusa de "${r.nome}"?`,
                                    onConfirm: async () => {
                                      await removeRSVP(r.id);
                                      showFeedback('success', `Registro de "${r.nome}" removido.`);
                                    }
                                  });
                                }}
                                className="text-rose-600 hover:text-rose-800 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'convidados' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-3 flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">
                          Lista de Convidados Autorizados — Whitelist ({whitelist.length})
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Adicione, edite, defina categoria (Adulto/Criança), salve WhatsApp e remova a qualquer momento com salvamento imediato no Firebase.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={rescuingAttendance}
                          onClick={async () => {
                            setRescuingAttendance(true);
                            try {
                              const res = await rescueAttendanceAndWhitelist();
                              if (res.recoveredRsvps === 0 && res.recoveredWhitelistNames === 0) {
                                showFeedback(
                                  'info',
                                  'Nenhum convidado ou confirmação faltante encontrado (Firestore já atualizado).',
                                  5000
                                );
                              } else {
                                showFeedback(
                                  'success',
                                  `Resgate concluído: ${res.recoveredRsvps} confirmação(ões) e ${res.recoveredWhitelistNames} convidado(s) restaurados no Firestore!`,
                                  7000
                                );
                              }
                            } catch (err: any) {
                              const code = typeof err?.code === 'string' ? err.code : '';
                              const msg = err?.message || 'Erro ao resgatar presenças e lista.';
                              showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg, 9000);
                            } finally {
                              setRescuingAttendance(false);
                            }
                          }}
                          className="bg-amber-50 border border-amber-300 hover:bg-amber-100 text-[#1b3022] text-[10px] uppercase font-bold tracking-wider py-2 px-3 rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${rescuingAttendance ? 'animate-spin' : ''}`} />
                          <span>{rescuingAttendance ? 'Resgatando...' : 'Resgatar Presenças'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await syncPresetGuestsNow(false);
                              showFeedback('success', 'Convidados iniciais sincronizados com o Firebase!');
                            } catch (err: any) {
                              const code = typeof err?.code === 'string' ? err.code : '';
                              const msg = err?.message || 'Erro ao sincronizar convidados.';
                              showFeedback('error', code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
                            }
                          }}
                          className="bg-white border border-[#1b3022]/20 hover:bg-gray-50 text-[#1b3022] text-[10px] uppercase font-bold tracking-wider py-2 px-3 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Sincronizar Lista Inicial</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowBulkWhitelistTextarea((v) => !v)}
                          className="bg-gray-100 hover:bg-gray-200 text-[#1b3022] text-[10px] uppercase font-bold tracking-wider py-2 px-3 rounded-xl cursor-pointer"
                        >
                          {showBulkWhitelistTextarea ? 'Ocultar Edição em Lote' : 'Editar Texto em Lote'}
                        </button>
                      </div>
                    </div>

                    {/* Prominent Whitelist On/Off Toggle */}
                    {renderWhitelistToggleCard()}

                    {savedWhitelistSuccess && (
                      <div className="bg-emerald-50 text-emerald-800 text-xs font-semibold rounded-xl p-3 flex items-center gap-2">
                        <Check className="w-4 h-4" />
                        <span>Lista de convidados atualizada no Firebase!</span>
                      </div>
                    )}

                    {/* Quick Add Whitelist Person */}
                    <div className="bg-gray-50 p-4 rounded-2xl border border-[#1b3022]/10 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Adicionar Convidado na Whitelist</label>
                        <input
                          type="text"
                          value={newWhitelistName}
                          onChange={(e) => setNewWhitelistName(e.target.value)}
                          placeholder="Nome completo ou como está no convite"
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Tipo & WhatsApp (opcional)</label>
                        <div className="flex gap-1.5">
                          <select
                            value={newWhitelistCategory}
                            onChange={(e) => setNewWhitelistCategory(e.target.value === 'child' ? 'child' : 'adult')}
                            className="bg-white border border-gray-200 rounded-xl px-2 py-2 text-xs focus:outline-none"
                          >
                            <option value="adult">Adulto</option>
                            <option value="child">Criança</option>
                          </select>
                          <input
                            type="tel"
                            value={newWhitelistPhone}
                            onChange={(e) => setNewWhitelistPhone(e.target.value)}
                            placeholder="(77) 9..."
                            className="w-full bg-white border border-gray-200 rounded-xl px-2.5 py-2 text-xs focus:outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newWhitelistName.trim()) {
                            showFeedback('error', 'Digite o nome do convidado.');
                            return;
                          }
                          try {
                            await addWhitelistEntry(newWhitelistName.trim(), newWhitelistCategory, newWhitelistPhone.trim());
                            showFeedback('success', `"${newWhitelistName.trim()}" adicionado à Whitelist!`);
                            setNewWhitelistName('');
                            setNewWhitelistPhone('');
                            setNewWhitelistCategory('adult');
                          } catch (err: any) {
                            showFeedback('error', err?.message || 'Erro ao adicionar na Whitelist.');
                          }
                        }}
                        className="bg-[#1b3022] hover:bg-[#112016] text-white text-[10px] uppercase font-bold tracking-widest py-2.5 px-4 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-gold-soft" />
                        <span>Adicionar</span>
                      </button>
                    </div>

                    {/* Interactive Editable Whitelist Table */}
                    <div className="overflow-x-auto rounded-2xl border border-gray-100 shadow-sm">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-100 font-serif text-[10px] uppercase tracking-wider text-gray-500">
                            <th className="p-3 font-semibold">Nome na Whitelist</th>
                            <th className="p-3 font-semibold">Categoria</th>
                            <th className="p-3 font-semibold">Status Atual</th>
                            <th className="p-3 font-semibold">WhatsApp</th>
                            <th className="p-3 font-semibold text-right">Editar / Remover</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {whitelist.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="p-6 text-center text-gray-400 italic">
                                Nenhum nome cadastrado na Whitelist ainda.
                              </td>
                            </tr>
                          ) : (
                            whitelist.map((guestName) => {
                              const normKey = normalizeNameString(guestName);
                              const profile = whitelistProfileByNorm.get(normKey);
                              const category: WhitelistGuestCategory = profile?.category || 'adult';
                              const isConfirmed = confirmedWhitelistNormSet.has(normKey);
                              const isDeclined = !isConfirmed && declinedWhitelistNormSet.has(normKey);
                              const savedPhone = profile?.phone || rsvpPhoneByWhitelistNorm.get(normKey) || '';
                              const draftPhone = whitelistPhoneDrafts[normKey] !== undefined ? whitelistPhoneDrafts[normKey] : savedPhone;
                              const phoneDirty = draftPhone.trim() !== savedPhone.trim();
                              const isEditingThisName = editingWhitelistNameKey === normKey;

                              return (
                                <tr key={`wl-row-${guestName}`} className="hover:bg-gray-50 transition-colors">
                                  <td className="p-3">
                                    {isEditingThisName ? (
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="text"
                                          value={editingWhitelistNameValue}
                                          onChange={(e) => setEditingWhitelistNameValue(e.target.value)}
                                          className="bg-white border border-[#1b3022] rounded-lg px-2.5 py-1 text-xs font-serif font-bold text-[#1b3022]"
                                        />
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            if (!editingWhitelistNameValue.trim()) return;
                                            try {
                                              await renameWhitelistEntry(guestName, editingWhitelistNameValue.trim());
                                              setEditingWhitelistNameKey(null);
                                              showFeedback('success', 'Nome atualizado na Whitelist!');
                                            } catch (err: any) {
                                              showFeedback('error', err?.message || 'Erro ao renomear convidado.');
                                            }
                                          }}
                                          className="px-2 py-1 rounded-lg bg-[#1b3022] text-white text-[10px] font-bold cursor-pointer"
                                        >
                                          Salvar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingWhitelistNameKey(null)}
                                          className="px-2 py-1 rounded-lg bg-gray-200 text-gray-700 text-[10px] font-bold cursor-pointer"
                                        >
                                          Cancelar
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="font-serif font-bold text-[#1b3022]">{guestName}</span>
                                    )}
                                  </td>
                                  <td className="p-3">
                                    <select
                                      value={category}
                                      onChange={async (e) => {
                                        const nextCat = e.target.value === 'child' ? 'child' : 'adult';
                                        try {
                                          await updateWhitelistGuestProfile(guestName, { category: nextCat });
                                          showFeedback('success', `Categoria de "${guestName}" atualizada.`);
                                        } catch (err: any) {
                                          showFeedback('error', err?.message || 'Erro ao atualizar categoria.');
                                        }
                                      }}
                                      className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#1b3022] cursor-pointer"
                                    >
                                      <option value="adult">Adulto</option>
                                      <option value="child">Criança</option>
                                    </select>
                                  </td>
                                  <td className="p-3">
                                    {isConfirmed ? (
                                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase">
                                        Confirmado
                                      </span>
                                    ) : isDeclined ? (
                                      <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold uppercase">
                                        Recusou
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase">
                                        Não confirmado
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-3">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="tel"
                                        value={draftPhone}
                                        onChange={(e) =>
                                          setWhitelistPhoneDrafts((prev) => ({
                                            ...prev,
                                            [normKey]: e.target.value,
                                          }))
                                        }
                                        onBlur={async () => {
                                          if (draftPhone.trim() !== savedPhone.trim()) {
                                            try {
                                              await updateWhitelistGuestProfile(guestName, { phone: draftPhone.trim() });
                                            } catch (err: any) {
                                              showFeedback('error', err?.message || 'Erro ao salvar telefone.');
                                            }
                                          }
                                        }}
                                        placeholder="(77) 99999-9999"
                                        className="w-36 bg-white border border-gray-200 rounded-lg px-2.5 py-1 text-xs font-mono"
                                      />
                                      {phoneDirty && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await updateWhitelistGuestProfile(guestName, { phone: draftPhone.trim() });
                                              showFeedback('success', `WhatsApp de "${guestName}" salvo!`);
                                            } catch (err: any) {
                                              showFeedback('error', err?.message || 'Erro ao salvar WhatsApp.');
                                            }
                                          }}
                                          className="p-1.5 rounded-lg bg-[#1b3022] text-white cursor-pointer"
                                        >
                                          <Save className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-3">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        title="Editar nome"
                                        onClick={() => {
                                          setEditingWhitelistNameKey(normKey);
                                          setEditingWhitelistNameValue(guestName);
                                        }}
                                        className="p-1.5 rounded-lg text-[#1b3022] hover:bg-gray-100 cursor-pointer"
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        title="Remover da Whitelist"
                                        onClick={() => {
                                          setConfirmAction({
                                            key: `remove-wl-tab-${guestName}`,
                                            message: `Remover "${guestName}" da Whitelist?`,
                                            onConfirm: async () => {
                                              await removeWhitelistEntry(guestName);
                                              showFeedback('success', `"${guestName}" removido da Whitelist.`);
                                            }
                                          });
                                        }}
                                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {showBulkWhitelistTextarea && (
                      <div className="space-y-2 bg-gray-50 p-4 rounded-2xl border border-gray-200">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-gray-600 uppercase">
                            Edição em lote (um nome por linha)
                          </label>
                          <button
                            type="button"
                            onClick={handleSaveWhitelist}
                            className="bg-[#1b3022] hover:bg-[#112016] text-white text-[10px] uppercase font-bold tracking-widest py-1.5 px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Salvar Texto em Lote</span>
                          </button>
                        </div>
                        <textarea
                          rows={8}
                          value={whitelistInput}
                          onChange={(e) => setWhitelistInput(e.target.value)}
                          placeholder="Ex:&#10;Sabryne&#10;Marlon&#10;Poliana"
                          className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-3 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-[#1b3022]"
                        />
                      </div>
                    )}

                    <div className="bg-amber-50 text-amber-900 rounded-2xl p-4 border border-amber-100 text-xs leading-relaxed space-y-1">
                      <div className="flex items-center gap-1.5 font-serif font-bold text-amber-950 mb-1">
                        <AlertCircle className="w-4 h-4 text-amber-700" />
                        <span>Dica importante</span>
                      </div>
                      <p>
                        Para restringir o formulário público aos nomes acima, verifique na aba <strong>Geral e Textos</strong> se a opção "Ativar Restrição de RSVP" está marcada. Todos os telefones e categorias salvos ficam protegidos apenas para o ADM no Firebase.
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === 'cha_panela' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-4 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">
                          Gestão Completa — Chá de Panela
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Edite capa, textos, data, local, fotos, lista de convidados (Whitelist) e acompanhe confirmações e presentes.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={seedingPanelaGifts}
                          onClick={() => void handleSeedChaPanela50Gifts()}
                          className="bg-[#dfccb7]/45 hover:bg-[#dfccb7] border border-[#9b7a3c]/40 text-[#1b3022] text-[10px] uppercase font-bold tracking-wider px-3 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          title="Adicionar 50 opções exclusivas de casa nova (até R$ 190) no Firestore sem duplicar"
                        >
                          {seedingPanelaGifts ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <GiftIcon className="w-3.5 h-3.5 text-[#9b7a3c]" />
                          )}
                          <span>{seedingPanelaGifts ? 'Populando...' : 'Popular Presentes (64)'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveRsvpEvent('cha_panela');
                            setActiveTab('rsvps');
                          }}
                          className="bg-white border border-[#1b3022]/20 hover:bg-gray-50 text-[#1b3022] text-[10px] uppercase font-bold tracking-wider px-3 py-2 rounded-xl cursor-pointer"
                        >
                          Ver RSVPs ({rsvpsChaPanela.length})
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveSettings}
                          disabled={isSavingSettings}
                          className="bg-[#1b3022] hover:bg-[#112016] text-white text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSavingSettings ? 'Salvando...' : 'Salvar Chá de Panela'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Textos & Informações */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-2xl border border-[#1b3022]/10">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Título da Capa</label>
                        <input
                          type="text"
                          value={formSettings.chaPanelaTitle || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaTitle: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Subtítulo (Noivos)</label>
                        <input
                          type="text"
                          value={formSettings.chaPanelaSubtitle || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaSubtitle: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Data de Exibição</label>
                        <input
                          type="text"
                          value={formSettings.chaPanelaDateText || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaDateText: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Horário</label>
                        <input
                          type="text"
                          value={formSettings.chaPanelaTimeText || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaTimeText: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Local do Evento</label>
                        <input
                          type="text"
                          value={formSettings.chaPanelaLocationText || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaLocationText: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Link do Google Maps (Opcional)</label>
                        <input
                          type="url"
                          value={formSettings.chaPanelaLocationUrl || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaLocationUrl: e.target.value })}
                          placeholder="https://maps.google.com/?q=..."
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Prazo para Confirmação (RSVP)</label>
                        <input
                          type="text"
                          value={formSettings.chaPanelaRsvpDeadline || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaRsvpDeadline: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Texto de Boas-vindas / Convite</label>
                        <textarea
                          rows={3}
                          value={formSettings.chaPanelaDescription || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaDescription: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    {/* Foto de Capa do Chá de Panela */}
                    <div className="grid grid-cols-1 gap-4 bg-gray-50 p-4 rounded-2xl border border-[#1b3022]/10">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block">
                          Foto de Capa do Chá de Panela (4:5 completa)
                        </label>
                        <div className="w-full max-w-[220px] aspect-[4/5] rounded-xl overflow-hidden border border-gray-200 bg-[#eeede7]">
                          <img
                            src={normalizeGitHubUploadsUrl(formSettings.chaPanelaCouplePhotoUrl || DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL)}
                            alt="Capa Chá de Panela"
                            className="w-full h-full object-contain object-top"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <input
                          type="url"
                          value={formSettings.chaPanelaCouplePhotoUrl || ''}
                          onChange={(e) => handleSettingChange({ chaPanelaCouplePhotoUrl: e.target.value })}
                          placeholder={DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                        <p className="text-[10px] font-mono text-gray-500 break-all">
                          Chave: <span className="font-semibold text-[#1b3022]">settings/general.chaPanelaCouplePhotoUrl</span> →{' '}
                          {normalizeGitHubUploadsUrl(formSettings.chaPanelaCouplePhotoUrl || DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL)}
                          {(!formSettings.chaPanelaCouplePhotoUrl || formSettings.chaPanelaCouplePhotoUrl === DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL) ? ' (padrão local)' : ' (salva)'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-[11px] font-semibold cursor-pointer">
                            <Camera className="w-3.5 h-3.5" />
                            <span>Trocar foto de fundo</span>
                            <input
                              type="file"
                              accept={ALL_PHOTO_ACCEPT}
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                try {
                                  const asset = await uploadSingleMediaAssetWithProgress(file, 'cha-panela', 'photo');
                                  if (asset?.url) {
                                    handleSettingChange({ chaPanelaCouplePhotoUrl: asset.url }, true);
                                    showFeedback('success', 'Foto de fundo do Chá de Panela atualizada mantendo o desenho sobreposto!');
                                  }
                                } catch (err: any) {
                                  showFeedback('error', err?.message || 'Erro ao enviar foto.');
                                }
                              }}
                            />
                          </label>
                          {renderPickFromCoupleAlbumButton(
                            'Capa do Chá de Panela',
                            formSettings.chaPanelaCouplePhotoUrl,
                            (url) => handleSettingChange({ chaPanelaCouplePhotoUrl: url }, true)
                          )}
                          <button
                            type="button"
                            onClick={() => handleSettingChange({ chaPanelaCouplePhotoUrl: DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL }, true)}
                            className="text-[11px] text-emerald-800 hover:underline font-semibold cursor-pointer"
                          >
                            Restaurar foto padrão
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Lista de Convidados & Whitelist do Chá de Panela */}
                    {renderEventWhitelistManager('cha_panela')}
                  </div>
                )}

                {activeTab === 'cha_lingerie' && (
                  <div className="space-y-6">
                    <div className="border-b border-gray-100 pb-4 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">
                          Gestão Completa — Chá de Lingerie
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Edite capa em tela cheia, textos, endereço, medidas da noiva, dress code lilás/roxo, sugestões e a lista de convidadas.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveRsvpEvent('cha_lingerie');
                            setActiveTab('rsvps');
                          }}
                          className="bg-white border border-[#1b3022]/20 hover:bg-gray-50 text-[#1b3022] text-[10px] uppercase font-bold tracking-wider px-3 py-2 rounded-xl cursor-pointer"
                        >
                          Ver RSVPs ({rsvpsChaLingerie.length})
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveSettings}
                          disabled={isSavingSettings}
                          className="bg-[#1b3022] hover:bg-[#112016] text-white text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSavingSettings ? 'Salvando...' : 'Salvar Chá de Lingerie'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Textos, Datas & Foto da Noiva */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-2xl border border-[#1b3022]/10">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Título do Convite</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieTitle || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieTitle: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Nome / Subtítulo Superior</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieSubtitle || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieSubtitle: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Data de Exibição</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieDateText || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieDateText: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Horário</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieTimeText || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieTimeText: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Endereço Completo</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieLocationText || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieLocationText: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Link do Google Maps (Opcional)</label>
                        <input
                          type="url"
                          value={formSettings.chaLingerieLocationUrl || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieLocationUrl: e.target.value })}
                          placeholder="https://maps.google.com/?q=..."
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Prazo para Confirmação (RSVP)</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieRsvpDeadline || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieRsvpDeadline: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Frase da Capa</label>
                        <textarea
                          rows={2}
                          value={formSettings.chaLingeriePhrase || ''}
                          onChange={(e) => handleSettingChange({ chaLingeriePhrase: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-2 md:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block">
                          Foto Oval da Capa (Noiva com Flores no Cabelo)
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="url"
                            value={formSettings.chaLingerieBridePhotoUrl || ''}
                            onChange={(e) => handleSettingChange({ chaLingerieBridePhotoUrl: e.target.value })}
                            placeholder={DEFAULT_CHA_LINGERIE_BRIDE_PHOTO_URL}
                            className="flex-1 min-w-[220px] bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                          />
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-[11px] font-semibold cursor-pointer">
                            <Camera className="w-3.5 h-3.5" />
                            <span>Enviar Foto</span>
                            <input
                              type="file"
                              accept={ALL_PHOTO_ACCEPT}
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const asset = await uploadSingleMediaAssetWithProgress(file, 'cha-lingerie', 'photo');
                                  if (asset?.url) {
                                    handleSettingChange({ chaLingerieBridePhotoUrl: asset.url }, true);
                                    showFeedback('success', 'Foto do Chá de Lingerie atualizada!');
                                  }
                                } catch (err: any) {
                                  showFeedback('error', err?.message || 'Erro ao enviar foto.');
                                }
                              }}
                            />
                          </label>
                          {renderPickFromCoupleAlbumButton(
                            'Capa do Chá de Lingerie',
                            formSettings.chaLingerieBridePhotoUrl,
                            (url) => handleSettingChange({ chaLingerieBridePhotoUrl: url }, true)
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Medidas & Dress Code */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-4 rounded-2xl border border-[#1b3022]/10">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Medida Sutiã</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieBraSize || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieBraSize: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Medida Calcinha</label>
                        <input
                          type="text"
                          value={formSettings.chaLingeriePantySize || ''}
                          onChange={(e) => handleSettingChange({ chaLingeriePantySize: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Medida Pijama</label>
                        <input
                          type="text"
                          value={formSettings.chaLingeriePajamaSize || ''}
                          onChange={(e) => handleSettingChange({ chaLingeriePajamaSize: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Título Dress Code</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieDressCodeTitle || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieDressCodeTitle: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Descrição Dress Code (Tons de Lilás & Roxo)</label>
                        <input
                          type="text"
                          value={formSettings.chaLingerieDressCodeDesc || ''}
                          onChange={(e) => handleSettingChange({ chaLingerieDressCodeDesc: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    {/* 4 Sugestões de Presentes */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-2xl border border-[#1b3022]/10">
                      {[1, 2, 3, 4].map((num) => {
                        const titleKey = `chaLingerieSug${num}Title` as keyof Settings;
                        const descKey = `chaLingerieSug${num}Desc` as keyof Settings;
                        return (
                          <div key={num} className="space-y-2 bg-white p-3 rounded-xl border border-gray-200">
                            <label className="text-[10px] font-bold text-purple-800 uppercase">
                              Sugestão {num}
                            </label>
                            <input
                              type="text"
                              value={String(formSettings[titleKey] || '')}
                              onChange={(e) => handleSettingChange({ [titleKey]: e.target.value })}
                              placeholder="Título da sugestão"
                              className="w-full bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            />
                            <textarea
                              rows={2}
                              value={String(formSettings[descKey] || '')}
                              onChange={(e) => handleSettingChange({ [descKey]: e.target.value })}
                              placeholder="Descrição"
                              className="w-full bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        );
                      })}
                    </div>

                    {/* Lista Isolada de Convidadas & Whitelist do Chá de Lingerie */}
                    {renderEventWhitelistManager('cha_lingerie')}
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
                                     type="button"
                                     onClick={() => {
                                       setConfirmAction({
                                         key: `remove-msg-${m.id}`,
                                         message: `Tem certeza que quer apagar a mensagem de "${m.name}"?`,
                                         onConfirm: async () => {
                                           await removeMessage(m.id);
                                           showFeedback('success', `Mensagem de "${m.name}" excluída.`);
                                         }
                                       });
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
                                type="button"
                                onClick={async () => {
                                   try {
                                      await toggleMessageApproval(m.id, m.approved, replyTexts[m.id] ?? m.adminReply ?? "");
                                      showFeedback('success', 'Resposta salva no banco de dados!');
                                   } catch (err: any) {
                                      showFeedback('error', err?.message || 'Erro ao salvar resposta.');
                                   }
                                }}
                                className="bg-[#1b3022] text-white py-1.5 px-4 rounded-xl text-[10px] font-bold uppercase tracking-widest font-serif flex items-center gap-2 hover:bg-[#112016] transition-colors cursor-pointer"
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
                      <div>
                        <h3 className="font-serif text-2xl font-bold text-[#1b3022]">Alteração Manual (Todas as Imagens, Vídeos e Textos)</h3>
                        <p className="text-[11px] text-gray-500">Cada alteração feita aqui é salva automaticamente no banco de dados em tempo real.</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await flushPendingSettings();
                            setIsVisualEditing(true);
                          }}
                          className="bg-[#dfccb7]/50 hover:bg-[#dfccb7] text-[#1b3022] text-xs uppercase font-serif tracking-widest font-bold py-2 px-4 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer border border-[#1b3022]/15"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>Editar Direto na Página</span>
                        </button>
                        <button 
                          type="button"
                          onClick={() => {
                            setConfirmAction({
                              key: 'restore-default-settings',
                              message: 'Deseja redefinir todo o layout, textos, fotos e vídeos de volta aos originais?',
                              onConfirm: async () => {
                                dirtyPatchRef.current = {};
                                await updateSettings(DEFAULT_SETTINGS, { replace: true });
                                setFormSettings(DEFAULT_SETTINGS);
                                showFeedback('success', 'Design original restaurado no banco de dados!');
                              }
                            });
                          }}
                          className="bg-red-50 hover:bg-red-100 text-red-700 text-xs uppercase font-serif tracking-widest font-bold py-2 px-4 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer border border-red-200"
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
                          <span>Salvar Agora</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl border border-teal-200 bg-teal-50 text-teal-900 text-xs text-left">
                      <p className="flex items-center gap-2 font-bold mb-1 text-teal-950">
                         <Sparkles className="w-4 h-4 text-emerald-deep" />
                         Controle Total de Imagens, Vídeos e Textos
                      </p>
                      <p className="text-teal-900/95 leading-relaxed">
                        Altere qualquer foto, vídeo (por link MP4 ou envio direto em alta qualidade / 4K) ou texto de todas as seções do site abaixo. Tudo salva automaticamente no banco de dados assim que você digita ou envia um arquivo.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                       <div className="space-y-6">
                          {/* 1. TOP SECTION / HERO */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-gold-soft/10 text-gold-soft px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-gold-soft/20">Seção Capa</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Edit2 className="w-5 h-5 text-emerald-deep" />
                                1. Topo do Site e Capa (Hero)
                             </h4>
                             <div className="space-y-4">
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Foto ou Vídeo de Fundo da Capa</label>
                                   <div className="relative group w-full h-44 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.heroImage ? (
                                         isVideoMediaUrl(formSettings.heroImage) ? (
                                            <video
                                              key={formSettings.heroImage}
                                              src={normalizeGitHubUploadsUrl(formSettings.heroImage)}
                                              preload="metadata"
                                              muted
                                              playsInline
                                              onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }}
                                              className="w-full h-full object-cover"
                                              style={{ objectPosition: `center ${formSettings.heroDesktopFocusY ?? 50}%` }}
                                            />
                                         ) : (
                                            <img
                                              src={normalizeGitHubUploadsUrl(formSettings.heroImage)}
                                              loading="lazy"
                                              decoding="async"
                                              className="w-full h-full object-cover"
                                              style={{ objectPosition: `center ${formSettings.heroDesktopFocusY ?? 50}%` }}
                                            />
                                         )
                                      ) : (
                                         <div className="relative w-full h-full">
                                            <img
                                              src={heroSunFallback}
                                              loading="lazy"
                                              decoding="async"
                                              alt="Foto no Sol (Capa Principal)"
                                              className="w-full h-full object-cover"
                                              style={{ objectPosition: `center ${formSettings.heroDesktopFocusY ?? 50}%` }}
                                            />
                                            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[9px] font-bold uppercase tracking-widest">
                                              Foto no Sol (Capa Padrão)
                                            </span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Foto ou Vídeo</span>
                                         <input 
                                            type="file" 
                                            accept={ALL_MEDIA_ACCEPT} 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => handleSettingChange({ heroImage: url }, true), { folder: 'hero_cover', preset: 'photo' })} 
                                          />
                                      </label>
                                   </div>
                                   <input
                                      type="text"
                                      placeholder="Ou cole a URL da foto ou vídeo MP4 da capa..."
                                      value={formSettings.heroImage || ''}
                                      onChange={e => handleSettingChange({ heroImage: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                    <div className="flex flex-wrap items-center gap-2">
                                      {renderPickFromCoupleAlbumButton(
                                        "Capa Inicial (Hero)",
                                        formSettings.heroImage,
                                        (url) => handleSettingChange({ heroImage: url }, true)
                                      )}
                                    </div>
                                   {/* Desktop-only focal point selector for Hero */}
                                   <div className="bg-white rounded-xl p-3 border border-gray-200 space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                         <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                                            Enquadramento no Computador
                                         </span>
                                         <span className="text-[10px] font-mono font-bold text-[#1b3022]">
                                            {formSettings.heroDesktopFocusY ?? 50}%
                                         </span>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                         {[
                                            { label: 'Topo', value: 15 },
                                            { label: 'Centro', value: 50 },
                                            { label: 'Base', value: 85 },
                                         ].map((preset) => {
                                            const currentFocus = formSettings.heroDesktopFocusY ?? 50;
                                            const isSelected = Math.abs(currentFocus - preset.value) <= 6;
                                            return (
                                               <button
                                                  key={preset.label}
                                                  type="button"
                                                  onClick={() => handleSettingChange({ heroDesktopFocusY: preset.value }, true)}
                                                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                                                     isSelected
                                                        ? 'bg-[#1b3022] text-white border-[#1b3022]'
                                                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                                                  }`}
                                               >
                                                  {preset.label}
                                               </button>
                                            );
                                         })}
                                      </div>
                                      <input
                                         type="range"
                                         min={0}
                                         max={100}
                                         step={1}
                                         value={formSettings.heroDesktopFocusY ?? 50}
                                         onChange={(e) => handleSettingChange({ heroDesktopFocusY: Number(e.target.value) })}
                                         className="w-full accent-[#1b3022] cursor-pointer"
                                      />
                                   </div>
                                    {formSettings.heroImage && formSettings.heroImage !== DEFAULT_HERO_GOLDEN_HOUR_URL && (
                                       <button 
                                          type="button"
                                          onClick={() => handleSettingChange({ heroImage: DEFAULT_HERO_GOLDEN_HOUR_URL }, true)}
                                          className="text-[10px] text-emerald-800 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer"
                                       >
                                          <RefreshCw className="w-3.5 h-3.5" /> Restaurar Capa Padrão (Foto no Sol)
                                       </button>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Nome do Casal (Hero)</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.heroTitle || ''} 
                                        onChange={e => handleSettingChange({ heroTitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-serif shadow-sm focus:ring-2 focus:ring-emerald-deep/10 focus:border-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Data que atualiza a Contagem Regressiva</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.eventDate} 
                                        onChange={e => handleSettingChange({ eventDate: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-serif shadow-sm focus:ring-2 focus:ring-emerald-deep/10 focus:border-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                             </div>
                          </div>

                          {/* 2. FORMAL INVITATION */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-gold-soft/10 text-gold-soft px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-gold-soft/20">Convite Principal</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-2 flex items-center gap-2 text-lg">
                                <Image className="w-5 h-5 text-emerald-deep" />
                                2. Convite Formal (Foto e Textos na Moldura)
                             </h4>
                             <p className="text-[11px] text-gray-500 mb-4 leading-relaxed">
                                Altere a foto/vídeo do casal no centro e os textos do convite mantendo exatamente a moldura e as fontes originais.
                             </p>
                             <div className="space-y-4">
                                {/* Center Photo/Video inside Original Frame */}
                                <div className="space-y-2 bg-white p-3.5 rounded-2xl border border-gray-200">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Foto ou Vídeo Central (Dentro da Moldura)</label>
                                   <div className="relative group w-full h-36 rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shadow-inner">
                                      {formSettings.invitationPhotoUrl ? (
                                         isVideoMediaUrl(formSettings.invitationPhotoUrl) ? (
                                            <video key={formSettings.invitationPhotoUrl} src={normalizeGitHubUploadsUrl(formSettings.invitationPhotoUrl)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                         ) : (
                                            <img src={normalizeGitHubUploadsUrl(formSettings.invitationPhotoUrl)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                         )
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 px-3 text-center">
                                            <Image className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Usando foto central original do convite</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Foto ou Vídeo</span>
                                         <input 
                                            type="file" 
                                            accept={ALL_MEDIA_ACCEPT} 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => handleSettingChange({ invitationPhotoUrl: url }, true), { folder: 'invitation_photo', preset: 'photo' })} 
                                          />
                                      </label>
                                   </div>
                                   <input
                                      type="text"
                                      placeholder="Cole a URL da foto ou vídeo MP4 central..."
                                      value={formSettings.invitationPhotoUrl || ''}
                                      onChange={e => handleSettingChange({ invitationPhotoUrl: e.target.value })}
                                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                    <div className="flex flex-wrap items-center gap-2">
                                      {renderPickFromCoupleAlbumButton(
                                        "Foto do Convite Formal",
                                        formSettings.invitationPhotoUrl,
                                        (url) => handleSettingChange({ invitationPhotoUrl: url }, true),
                                        true
                                      )}
                                    </div>
                                   {formSettings.invitationPhotoUrl && (
                                      <button 
                                         type="button"
                                         onClick={() => handleSettingChange({ invitationPhotoUrl: '' }, true)}
                                         className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer"
                                      >
                                         <Trash2 className="w-3.5 h-3.5" /> Restaurar Foto Central Original
                                      </button>
                                   )}
                                </div>

                                {/* Editable Invitation Texts (Fonts Preserved) */}
                                <div className="space-y-3 bg-white p-3.5 rounded-2xl border border-gray-200">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block">Textos do Convite (Fontes Originais Preservadas)</label>
                                   <div className="space-y-1">
                                      <span className="text-[9px] font-bold text-gray-400 uppercase">Frase de Abertura</span>
                                      <textarea
                                         rows={2}
                                         value={formSettings.invitationHeadline || ''}
                                         onChange={e => handleSettingChange({ invitationHeadline: e.target.value })}
                                         placeholder={DEFAULT_SETTINGS.invitationHeadline}
                                         className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                      />
                                   </div>
                                   <div className="grid grid-cols-3 gap-2">
                                      <div className="space-y-1">
                                         <span className="text-[9px] font-bold text-gray-400 uppercase">Dia</span>
                                         <input
                                            type="text"
                                            value={formSettings.invitationDay || ''}
                                            onChange={e => handleSettingChange({ invitationDay: e.target.value })}
                                            placeholder="07"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-center font-bold focus:ring-1 focus:ring-emerald-deep outline-none"
                                         />
                                      </div>
                                      <div className="space-y-1">
                                         <span className="text-[9px] font-bold text-gray-400 uppercase">Mês</span>
                                         <input
                                            type="text"
                                            value={formSettings.invitationMonth || ''}
                                            onChange={e => handleSettingChange({ invitationMonth: e.target.value })}
                                            placeholder="MAR"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-center focus:ring-1 focus:ring-emerald-deep outline-none"
                                         />
                                      </div>
                                      <div className="space-y-1">
                                         <span className="text-[9px] font-bold text-gray-400 uppercase">Ano</span>
                                         <input
                                            type="text"
                                            value={formSettings.invitationYear || ''}
                                            onChange={e => handleSettingChange({ invitationYear: e.target.value })}
                                            placeholder="27"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-center font-bold focus:ring-1 focus:ring-emerald-deep outline-none"
                                         />
                                      </div>
                                   </div>
                                   <div className="space-y-1">
                                      <span className="text-[9px] font-bold text-gray-400 uppercase">Local / Horário no Convite</span>
                                      <input
                                         type="text"
                                         value={formSettings.invitationLocationText || ''}
                                         onChange={e => handleSettingChange({ invitationLocationText: e.target.value })}
                                         placeholder={DEFAULT_SETTINGS.invitationLocationText}
                                         className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <span className="text-[9px] font-bold text-gray-400 uppercase">Texto Final Abaixo do Envelope</span>
                                      <textarea
                                         rows={2}
                                         value={formSettings.invitationBottomText || ''}
                                         onChange={e => handleSettingChange({ invitationBottomText: e.target.value })}
                                         placeholder={DEFAULT_SETTINGS.invitationBottomText}
                                         className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                      />
                                   </div>
                                </div>

                                {/* Optional full art replacement */}
                                <div className="space-y-2 pt-2 border-t border-gray-200">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Substituir Arte Completa (Opcional · Foto ou Vídeo)</label>
                                   <div className="relative group w-full h-32 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.invitationImageUrl ? (
                                         isVideoMediaUrl(formSettings.invitationImageUrl) ? (
                                            <video key={formSettings.invitationImageUrl} src={normalizeGitHubUploadsUrl(formSettings.invitationImageUrl)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-contain" />
                                         ) : (
                                            <img src={normalizeGitHubUploadsUrl(formSettings.invitationImageUrl)} loading="lazy" decoding="async" className="w-full h-full object-contain" />
                                         )
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                            <Image className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Usando moldura original do convite</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Arte</span>
                                         <input 
                                            type="file" 
                                            accept={ALL_MEDIA_ACCEPT} 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => handleSettingChange({ invitationImageUrl: url }, true), { folder: 'invitation_art', preset: 'auto' })} 
                                          />
                                      </label>
                                   </div>
                                   <input
                                      type="text"
                                      placeholder="Ou cole a URL da arte/vídeo completo do convite..."
                                      value={formSettings.invitationImageUrl || ''}
                                      onChange={e => handleSettingChange({ invitationImageUrl: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                   {formSettings.invitationImageUrl && (
                                      <button 
                                         type="button"
                                         onClick={() => handleSettingChange({ invitationImageUrl: '' }, true)}
                                         className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer"
                                      >
                                         <Trash2 className="w-3.5 h-3.5" /> Restaurar Moldura do Convite Original
                                      </button>
                                   )}
                                </div>
                             </div>
                          </div>

                          {/* 3. PLAYLIST VIDEO & ALBUM COVERS */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Playlist &amp; Vídeos</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Video className="w-5 h-5 text-emerald-deep" />
                                3. Playlist, Vídeo de Fundo e Fotos do Álbum
                             </h4>
                             <div className="space-y-4">
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título da Playlist</label>
                                   <input 
                                      type="text" 
                                      value={formSettings.playlistTitle || ''} 
                                      onChange={e => handleSettingChange({ playlistTitle: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Subtítulo / Instrução da Playlist</label>
                                   <textarea 
                                      rows={2}
                                      value={formSettings.playlistSubtitle || ''} 
                                      onChange={e => handleSettingChange({ playlistSubtitle: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                </div>

                                {/* Background transparent video */}
                                <div className="space-y-2 pt-2 border-t border-gray-200">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1 block">
                                     Vídeo de Fundo em Transparência (Playlist)
                                   </label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-[#1b3022] shadow-inner">
                                      {isVideoMediaUrl(formSettings.playlistVideoUrl || DEFAULT_PLAYLIST_VIDEO_URL) ? (
                                         <video
                                           key={formSettings.playlistVideoUrl || DEFAULT_PLAYLIST_VIDEO_URL}
                                           src={normalizeGitHubUploadsUrl(formSettings.playlistVideoUrl || DEFAULT_PLAYLIST_VIDEO_URL)}
                                           preload="metadata"
                                           muted
                                           playsInline
                                           onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }}
                                           className="w-full h-full object-cover opacity-70"
                                         />
                                      ) : (
                                         <img
                                           src={normalizeGitHubUploadsUrl(formSettings.playlistVideoUrl || DEFAULT_PLAYLIST_VIDEO_URL)}
                                           loading="lazy"
                                           decoding="async"
                                           className="w-full h-full object-cover opacity-80"
                                         />
                                      )}
                                      <label className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Enviar Vídeo ou Foto</span>
                                         <input 
                                            type="file" 
                                            accept={ALL_MEDIA_ACCEPT} 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => handleSettingChange({ playlistVideoUrl: url }, true), { folder: 'playlist_video', preset: 'video' })} 
                                         />
                                      </label>
                                   </div>
                                   <input
                                      type="text"
                                      placeholder="Cole a URL do vídeo MP4 desejado..."
                                      value={formSettings.playlistVideoUrl || ''}
                                      onChange={e => handleSettingChange({ playlistVideoUrl: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                   <button
                                      type="button"
                                      onClick={() => handleSettingChange({ playlistVideoUrl: DEFAULT_PLAYLIST_VIDEO_URL }, true)}
                                      className="text-[10px] text-emerald-800 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer"
                                   >
                                      Restaurar Vídeo Padrão do Casal Correndo
                                   </button>
                                </div>

                                {/* 5 Album Covers (supporting video or photo) */}
                                <div className="space-y-3 pt-2 border-t border-gray-200">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1 block">
                                     Capas do Álbum (Foto ou Vídeo)
                                   </label>
                                   {([
                                     { key: 'playlistCover1' as const, label: '1ª Capa do Álbum (Those Eyes · padrão: vídeo correndo)' },
                                     { key: 'playlistCover2' as const, label: '2ª Foto do Álbum (golden hour · padrão: foto da capa no sol)' },
                                     { key: 'playlistCover3' as const, label: '3ª Foto do Álbum (Je te laisserai des mots)' },
                                     { key: 'playlistCover4' as const, label: '4ª Foto do Álbum (I GUESS I\'M IN LOVE)' },
                                     { key: 'playlistCover5' as const, label: '5ª Foto do Álbum (Quando Bate Aquela Saudade)' },
                                   ]).map((slot, idx) => {
                                     const val = formSettings[slot.key] || '';
                                     const defaultSlotUrl =
                                       idx === 0
                                         ? DEFAULT_PLAYLIST_VIDEO_URL
                                         : idx === 1
                                         ? DEFAULT_HERO_GOLDEN_HOUR_URL
                                         : '';
                                     const previewUrl = val || defaultSlotUrl;
                                     return (
                                       <div key={slot.key} className="bg-white rounded-xl border border-gray-200 p-3 space-y-2">
                                         <div className="flex items-center justify-between gap-2">
                                           <span className="text-[10px] font-bold text-[#1b3022]">{slot.label}</span>
                                           {val && val !== defaultSlotUrl && (
                                             <button
                                               type="button"
                                               onClick={() => handleSettingChange({ [slot.key]: defaultSlotUrl } as Partial<Settings>, true)}
                                               className="text-[10px] text-rose-700 hover:underline font-semibold cursor-pointer shrink-0"
                                             >
                                               Restaurar
                                             </button>
                                           )}
                                         </div>
                                         <div className="flex items-center gap-2">
                                           <div className="w-12 h-12 rounded-lg overflow-hidden bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center">
                                             {previewUrl ? (
                                               isVideoMediaUrl(previewUrl) ? (
                                                 <video src={normalizeGitHubUploadsUrl(previewUrl)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                               ) : (
                                                 <img src={normalizeGitHubUploadsUrl(previewUrl)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                               )
                                             ) : (
                                               <Image className="w-4 h-4 text-gray-300" />
                                             )}
                                           </div>
                                           <input
                                             type="text"
                                             placeholder="Cole a URL da foto ou vídeo MP4..."
                                             value={val}
                                             onChange={e => handleSettingChange({ [slot.key]: e.target.value } as Partial<Settings>)}
                                             className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-2 text-[11px] font-mono focus:outline-none focus:border-[#1b3022]"
                                           />
                                           <label className="bg-[#1b3022] text-white px-2.5 py-2 rounded-lg cursor-pointer hover:bg-[#112016] text-[10px] font-bold uppercase shrink-0">
                                             Upload
                                             <input
                                               type="file"
                                               accept={ALL_MEDIA_ACCEPT}
                                               className="hidden"
                                               onChange={e => handleFileUpload(e, url => handleSettingChange({ [slot.key]: url } as Partial<Settings>, true), { folder: 'playlist_covers', preset: 'auto' })}
                                             />
                                           </label>
                                         </div>
                                       </div>
                                     );
                                   })}
                                </div>
                             </div>
                          </div>

                          {/* 4. OPEN LETTER / ENVELOPE */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Carta Aberta</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Users className="w-5 h-5 text-emerald-deep" />
                                4. Carta Aberta &amp; Envelope
                             </h4>
                             <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título da Seção</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.openLetterSectionTitle || ''} 
                                        onChange={e => handleSettingChange({ openLetterSectionTitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Subtítulo da Seção</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.openLetterSectionSubtitle || ''} 
                                        onChange={e => handleSettingChange({ openLetterSectionSubtitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Estilo de Exibição ao Abrir a Carta</label>
                                   <div className="grid grid-cols-3 gap-2">
                                      {[
                                        { id: 'image', label: 'Imagem / Arte' },
                                        { id: 'text', label: 'Carta Escrita' },
                                        { id: 'video_text', label: 'Escrita + Vídeo' },
                                      ].map(opt => {
                                        const active = (formSettings.coverLetterMode || 'image') === opt.id;
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => handleSettingChange({ coverLetterMode: opt.id as 'image' | 'text' | 'video_text' }, true)}
                                            className={`py-2 px-2 rounded-xl border text-[10px] font-bold transition-all cursor-pointer ${
                                              active
                                                ? 'bg-[#1b3022] text-white border-[#1b3022] shadow-sm'
                                                : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                                            }`}
                                          >
                                            {opt.label}
                                          </button>
                                        );
                                      })}
                                   </div>
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título Interno da Carta</label>
                                   <input 
                                     type="text" 
                                     value={formSettings.coverLetterTitle || ''} 
                                     onChange={e => handleSettingChange({ coverLetterTitle: e.target.value })}
                                     placeholder="Ex: Nossos Votos & Gratidão"
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                   />
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Bloco de Texto da Carta</label>
                                   <textarea 
                                      rows={4}
                                      value={formSettings.coverLetterContent} 
                                      onChange={e => handleSettingChange({ coverLetterContent: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-xs leading-relaxed font-serif shadow-sm focus:ring-2 focus:ring-emerald-deep/10 focus:border-emerald-deep outline-none transition-all"
                                      placeholder="Escreva as palavras carinhosas que todos os convidados lerão ao abrir..."
                                   />
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Mídia da Carta (Foto ou Vídeo MP4/4K)</label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.coverLetterMediaUrl ? (
                                         isVideoMediaUrl(formSettings.coverLetterMediaUrl) ? (
                                            <video key={formSettings.coverLetterMediaUrl} src={normalizeGitHubUploadsUrl(formSettings.coverLetterMediaUrl)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                         ) : (
                                            <img src={normalizeGitHubUploadsUrl(formSettings.coverLetterMediaUrl)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                         )
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                            <Image className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Usando arte original da carta</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Mídia</span>
                                         <input 
                                            type="file" 
                                            accept={ALL_MEDIA_ACCEPT} 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => handleSettingChange({ coverLetterMediaUrl: url }, true), { folder: 'open_letter', preset: 'auto' })} 
                                          />
                                      </label>
                                   </div>
                                   <input
                                      type="text"
                                      placeholder="Ou cole a URL da foto ou vídeo da carta..."
                                      value={formSettings.coverLetterMediaUrl || ''}
                                      onChange={e => handleSettingChange({ coverLetterMediaUrl: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                    {formSettings.coverLetterMediaUrl && (
                                       <button 
                                          type="button"
                                          onClick={() => handleSettingChange({ coverLetterMediaUrl: '' }, true)}
                                          className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer"
                                       >
                                          <Trash2 className="w-3.5 h-3.5" /> Restaurar Mídia Original da Carta
                                       </button>
                                    )}
                                </div>
                             </div>
                          </div>
                       </div>

                       <div className="space-y-6">
                          {/* 5. COUNTDOWN SECTION */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Contagem</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Clock className="w-5 h-5 text-emerald-deep" />
                                5. Contagem Regressiva
                             </h4>
                             <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título Superior</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.countdownTitle || ''} 
                                        onChange={e => handleSettingChange({ countdownTitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Subtítulo</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.countdownSubtitle || ''} 
                                        onChange={e => handleSettingChange({ countdownSubtitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Frase Inspiradora</label>
                                   <textarea 
                                     rows={2}
                                     value={formSettings.countdownPhrase || ''} 
                                     onChange={e => handleSettingChange({ countdownPhrase: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all font-serif"
                                   />
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Foto ou Vídeo de Fundo do Cronômetro</label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.countdownImage ? (
                                         isVideoMediaUrl(formSettings.countdownImage) ? (
                                            <video key={formSettings.countdownImage} src={normalizeGitHubUploadsUrl(formSettings.countdownImage)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                         ) : (
                                            <img src={normalizeGitHubUploadsUrl(formSettings.countdownImage)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                         )
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                            <Image className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Usando foto original da contagem</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Mídia</span>
                                         <input 
                                            type="file" 
                                            accept={ALL_MEDIA_ACCEPT} 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => handleSettingChange({ countdownImage: url }, true), { folder: 'countdown', preset: 'photo' })} 
                                          />
                                      </label>
                                   </div>
                                   <input
                                      type="text"
                                      placeholder="Ou cole a URL da foto ou vídeo MP4 da contagem..."
                                      value={formSettings.countdownImage || ''}
                                      onChange={e => handleSettingChange({ countdownImage: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                    <div className="flex flex-wrap items-center gap-2">
                                      {renderPickFromCoupleAlbumButton(
                                        "Fundo da Contagem Regressiva",
                                        formSettings.countdownImage,
                                        (url) => handleSettingChange({ countdownImage: url }, true),
                                        true
                                      )}
                                    </div>
                                    {formSettings.countdownImage && (
                                       <button 
                                          type="button"
                                          onClick={() => handleSettingChange({ countdownImage: '' }, true)}
                                          className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer"
                                       >
                                          <Trash2 className="w-3.5 h-3.5" /> Restaurar Mídia Original da Contagem
                                       </button>
                                    )}
                                </div>
                             </div>
                          </div>

                          {/* 6. VENUE, ILLUSTRATION & DETAILS */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Local &amp; Hora</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <MapPin className="w-5 h-5 text-emerald-deep" />
                                6. Local, Ilustração e Horário
                             </h4>
                             <div className="space-y-4">
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título da Seção</label>
                                   <input 
                                     type="text" 
                                     value={formSettings.eventLocationTitle || ''} 
                                     onChange={e => handleSettingChange({ eventLocationTitle: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                   />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Nome do Local</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.eventLocation} 
                                        onChange={e => handleSettingChange({ eventLocation: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Horário de Início</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.eventTime} 
                                        onChange={e => handleSettingChange({ eventTime: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Descrição do Local</label>
                                   <textarea
                                     rows={2}
                                     value={formSettings.eventDescription || ''}
                                     onChange={e => handleSettingChange({ eventDescription: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                   />
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Endereço Completo</label>
                                   <input 
                                     type="text" 
                                     value={formSettings.eventAddress} 
                                     onChange={e => handleSettingChange({ eventAddress: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                   />
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Link de incorporação (Iframe Src do Maps)</label>
                                   <input 
                                     type="text" 
                                     value={formSettings.eventMapsLink} 
                                     onChange={e => handleSettingChange({ eventMapsLink: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-[10px] font-mono focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                     placeholder="https://www.google.com/maps/embed?..."
                                   />
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Ilustração / Foto ou Vídeo do Local</label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.eventIllustrationUrl ? (
                                        isVideoMediaUrl(formSettings.eventIllustrationUrl) ? (
                                          <video key={formSettings.eventIllustrationUrl} src={normalizeGitHubUploadsUrl(formSettings.eventIllustrationUrl)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                        ) : (
                                          <img src={normalizeGitHubUploadsUrl(formSettings.eventIllustrationUrl)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                        )
                                      ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                          <Image className="w-5 h-5 mb-1" />
                                          <span className="text-[9px] uppercase font-bold tracking-widest">Usando aquarela original do local</span>
                                        </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                        <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Foto ou Vídeo</span>
                                        <input
                                          type="file"
                                          accept={ALL_MEDIA_ACCEPT}
                                          className="hidden"
                                          onChange={e => handleFileUpload(e, url => handleSettingChange({ eventIllustrationUrl: url }, true), { folder: 'event_illustration', preset: 'auto' })}
                                        />
                                      </label>
                                   </div>
                                   <input
                                     type="text"
                                     placeholder="Ou cole a URL da foto ou vídeo MP4 do local..."
                                     value={formSettings.eventIllustrationUrl || ''}
                                     onChange={e => handleSettingChange({ eventIllustrationUrl: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                    <div className="flex flex-wrap items-center gap-2">
                                      {renderPickFromCoupleAlbumButton(
                                        "Foto/Ilustração do Local",
                                        formSettings.eventIllustrationUrl,
                                        (url) => handleSettingChange({ eventIllustrationUrl: url }, true),
                                        true
                                      )}
                                    </div>
                                   {formSettings.eventIllustrationUrl && (
                                     <button
                                       type="button"
                                       onClick={() => handleSettingChange({ eventIllustrationUrl: '' }, true)}
                                       className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer"
                                     >
                                       <Trash2 className="w-3.5 h-3.5" /> Restaurar Aquarela Original
                                     </button>
                                   )}
                                </div>
                                <div className="space-y-2 pt-3 border-t border-gray-200">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">
                                     Foto Acima da Programação dos Eventos (Sem bordas, formato proporcional)
                                   </label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.scheduleCouplePhotoUrl ? (
                                        <img
                                          src={normalizeGitHubUploadsUrl(formSettings.scheduleCouplePhotoUrl)}
                                          loading="lazy"
                                          decoding="async"
                                          alt="Foto acima da Programação"
                                          className="w-full h-full object-cover"
                                          style={{
                                            objectPosition: `${formSettings.scheduleCouplePhotoFocusX ?? 50}% ${formSettings.scheduleCouplePhotoFocusY ?? 50}%`,
                                          }}
                                          referrerPolicy="no-referrer"
                                        />
                                      ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                          <Image className="w-5 h-5 mb-1" />
                                          <span className="text-[9px] uppercase font-bold tracking-widest">Usando foto padrão do casal</span>
                                        </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                        <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Foto da Programação</span>
                                        <input
                                          type="file"
                                          accept={ALL_PHOTO_ACCEPT}
                                          className="hidden"
                                          onChange={e => handleFileUpload(e, url => handleSettingChange({ scheduleCouplePhotoUrl: url }, true), { folder: 'schedule_couple_photo', preset: 'photo' })}
                                        />
                                      </label>
                                   </div>
                                   <input
                                     type="text"
                                     placeholder="Ou cole a URL da foto exibida acima da Programação..."
                                     value={formSettings.scheduleCouplePhotoUrl || ''}
                                     onChange={e => handleSettingChange({ scheduleCouplePhotoUrl: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                    <div className="flex flex-wrap items-center gap-2">
                                      {renderPickFromCoupleAlbumButton(
                                        "Foto Acima da Programação",
                                        formSettings.scheduleCouplePhotoUrl,
                                        (url) => handleSettingChange({ scheduleCouplePhotoUrl: url }, true)
                                      )}
                                    </div>
                                   {/* Controle Manual de Enquadramento (Centro 50%/50% por padrão) */}
                                   <div className="rounded-xl bg-white border border-gray-200 p-3 space-y-2">
                                     <div className="flex items-center justify-between gap-2">
                                       <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                                         Enquadramento Manual
                                       </span>
                                       <button
                                         type="button"
                                         onClick={() => handleSettingChange({ scheduleCouplePhotoFocusX: 50, scheduleCouplePhotoFocusY: 50 }, true)}
                                         className="text-[10px] font-bold text-emerald-800 hover:underline cursor-pointer"
                                       >
                                         Centralizar (50% / 50%)
                                       </button>
                                     </div>
                                     <label className="flex items-center gap-2 text-[11px] text-gray-700">
                                       <span className="w-20 shrink-0 font-semibold">Horizontal</span>
                                       <input
                                         type="range"
                                         min={0}
                                         max={100}
                                         value={formSettings.scheduleCouplePhotoFocusX ?? 50}
                                         onChange={(e) => handleSettingChange({ scheduleCouplePhotoFocusX: Number(e.target.value) })}
                                         className="flex-1 accent-[#1b3022] cursor-pointer"
                                       />
                                       <span className="w-9 text-right tabular-nums">{formSettings.scheduleCouplePhotoFocusX ?? 50}%</span>
                                     </label>
                                     <label className="flex items-center gap-2 text-[11px] text-gray-700">
                                       <span className="w-20 shrink-0 font-semibold">Vertical</span>
                                       <input
                                         type="range"
                                         min={0}
                                         max={100}
                                         value={formSettings.scheduleCouplePhotoFocusY ?? 50}
                                         onChange={(e) => handleSettingChange({ scheduleCouplePhotoFocusY: Number(e.target.value) })}
                                         className="flex-1 accent-[#1b3022] cursor-pointer"
                                       />
                                       <span className="w-9 text-right tabular-nums">{formSettings.scheduleCouplePhotoFocusY ?? 50}%</span>
                                     </label>
                                   </div>
                                   {formSettings.scheduleCouplePhotoUrl && (
                                     <button
                                       type="button"
                                       onClick={() => handleSettingChange({ scheduleCouplePhotoUrl: '' }, true)}
                                       className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer"
                                     >
                                       <Trash2 className="w-3.5 h-3.5" /> Restaurar Foto Padrão da Programação
                                     </button>
                                   )}
                                </div>
                             </div>
                          </div>

                          {/* COUPLE ALBUM SECTION */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Álbum do Casal</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Camera className="w-5 h-5 text-emerald-deep" />
                                7. Álbum do Casal ({albumItems.length} mídias)
                             </h4>
                             <div className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título do Álbum</label>
                                      <input
                                        type="text"
                                        value={formSettings.albumTitle || ''}
                                        onChange={e => handleSettingChange({ albumTitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Subtítulo do Álbum</label>
                                      <input
                                        type="text"
                                        value={formSettings.albumSubtitle || ''}
                                        onChange={e => handleSettingChange({ albumSubtitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                      />
                                   </div>
                                </div>
                                <AlbumLayoutSelector
                                  compact
                                  showViewportPreviewControls={false}
                                  onLayoutChanged={handleAlbumLayoutChanged}
                                  onError={(msg) => showFeedback('error', msg)}
                                />
                                <div className="flex flex-wrap items-center gap-2.5">
                                   <label className="bg-[#1b3022] hover:bg-[#112016] text-white px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider cursor-pointer inline-flex items-center gap-1.5">
                                     <Plus className="w-3.5 h-3.5 text-gold-soft" />
                                     <span>Adicionar Fotos ou Vídeos ao Álbum</span>
                                     <input
                                       type="file"
                                       multiple
                                       accept={ALL_MEDIA_ACCEPT}
                                       className="hidden"
                                       onChange={handleAlbumFileUpload}
                                     />
                                   </label>
                                   <button
                                     type="button"
                                     onClick={() => setActiveTab('album')}
                                     className="bg-white hover:bg-gray-100 text-[#1b3022] border border-[#1b3022]/20 px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                   >
                                     Gerenciar / Reordenar Álbum
                                   </button>
                                </div>
                             </div>
                          </div>

                          {/* 8. DRESS CODE IMAGES & TEXT */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Dress Code</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Sparkles className="w-5 h-5 text-emerald-deep" />
                                8. Dress Code (Fotos, Vídeos e Texto)
                             </h4>
                             <div className="space-y-4">
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Texto de Orientação</label>
                                   <textarea
                                     rows={2}
                                     value={formSettings.dressCodeText || ''}
                                     onChange={e => handleSettingChange({ dressCodeText: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Mídia Paleta de Cores (Foto ou Vídeo)</label>
                                   <div className="relative group w-full h-32 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.dressCodeColorsImage ? (
                                        isVideoMediaUrl(formSettings.dressCodeColorsImage) ? (
                                          <video key={formSettings.dressCodeColorsImage} src={normalizeGitHubUploadsUrl(formSettings.dressCodeColorsImage)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                        ) : (
                                          <img src={normalizeGitHubUploadsUrl(formSettings.dressCodeColorsImage)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                        )
                                      ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                          <Image className="w-5 h-5 mb-1" />
                                          <span className="text-[9px] uppercase font-bold tracking-widest">Usando paleta original do Dress Code</span>
                                        </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                        <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Foto ou Vídeo</span>
                                        <input
                                          type="file"
                                          accept={ALL_MEDIA_ACCEPT}
                                          className="hidden"
                                          onChange={e => handleFileUpload(e, url => handleSettingChange({ dressCodeColorsImage: url }, true), { folder: 'dress_code_palette', preset: 'auto' })}
                                        />
                                      </label>
                                   </div>
                                   <input
                                     type="text"
                                     placeholder="URL da foto ou vídeo MP4 da paleta de cores..."
                                     value={formSettings.dressCodeColorsImage || ''}
                                     onChange={e => handleSettingChange({ dressCodeColorsImage: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono"
                                   />
                                    <div className="flex flex-wrap items-center gap-2">
                                      {renderPickFromCoupleAlbumButton(
                                        "Paleta de Cores (Dress Code)",
                                        formSettings.dressCodeColorsImage,
                                        (url) => handleSettingChange({ dressCodeColorsImage: url }, true),
                                        true
                                      )}
                                    </div>
                                   {formSettings.dressCodeColorsImage && (
                                     <button type="button" onClick={() => handleSettingChange({ dressCodeColorsImage: '' }, true)} className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer">
                                       <Trash2 className="w-3.5 h-3.5" /> Restaurar Paleta Original
                                     </button>
                                   )}
                                </div>
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Mídia de Inspirações de Looks (Foto ou Vídeo)</label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.dressCodeLooksImage ? (
                                        isVideoMediaUrl(formSettings.dressCodeLooksImage) ? (
                                          <video key={formSettings.dressCodeLooksImage} src={normalizeGitHubUploadsUrl(formSettings.dressCodeLooksImage)} preload="metadata" muted playsInline onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }} className="w-full h-full object-cover" />
                                        ) : (
                                          <img src={normalizeGitHubUploadsUrl(formSettings.dressCodeLooksImage)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                                        )
                                      ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                          <Image className="w-5 h-5 mb-1" />
                                          <span className="text-[9px] uppercase font-bold tracking-widest">Usando galeria de looks original</span>
                                        </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                        <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Foto ou Vídeo</span>
                                        <input
                                          type="file"
                                          accept={ALL_MEDIA_ACCEPT}
                                          className="hidden"
                                          onChange={e => handleFileUpload(e, url => handleSettingChange({ dressCodeLooksImage: url }, true), { folder: 'dress_code_looks', preset: 'photo' })}
                                        />
                                      </label>
                                   </div>
                                   <input
                                     type="text"
                                     placeholder="URL da foto ou vídeo MP4 de looks..."
                                     value={formSettings.dressCodeLooksImage || ''}
                                     onChange={e => handleSettingChange({ dressCodeLooksImage: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono"
                                   />
                                    <div className="flex flex-wrap items-center gap-2">
                                      {renderPickFromCoupleAlbumButton(
                                        "Inspirações de Looks (Dress Code)",
                                        formSettings.dressCodeLooksImage,
                                        (url) => handleSettingChange({ dressCodeLooksImage: url }, true),
                                        true
                                      )}
                                    </div>
                                   {formSettings.dressCodeLooksImage && (
                                     <button type="button" onClick={() => handleSettingChange({ dressCodeLooksImage: '' }, true)} className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 pl-1 cursor-pointer">
                                       <Trash2 className="w-3.5 h-3.5" /> Restaurar Looks Original
                                     </button>
                                   )}
                                </div>
                             </div>
                          </div>

                          {/* 9. THANK YOU & GIFT LIST TEXTS */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-emerald-deep/10 text-emerald-deep px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-emerald-deep/20">Final &amp; Textos</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Heart className="w-5 h-5 text-emerald-deep" />
                                9. Agradecimento, Presença e Lista de Presentes
                             </h4>
                             <div className="space-y-4">
                                <div className="space-y-2">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Mídia Final (Foto ou Vídeo de Agradecimento)</label>
                                   <div className="relative group w-full h-36 rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-inner">
                                      {formSettings.thankYouImage ? (
                                         isVideoMediaUrl(formSettings.thankYouImage) ? (
                                            <video
                                              key={formSettings.thankYouImage}
                                              src={normalizeGitHubUploadsUrl(formSettings.thankYouImage)}
                                              preload="metadata"
                                              muted
                                              playsInline
                                              onLoadedMetadata={(e) => { try { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.05; } catch {} }}
                                              className="w-full h-full object-cover"
                                              style={{ objectPosition: `center ${formSettings.thankYouDesktopFocusY ?? 35}%` }}
                                            />
                                         ) : (
                                            <img
                                              src={normalizeGitHubUploadsUrl(formSettings.thankYouImage)}
                                              loading="lazy"
                                              decoding="async"
                                              className="w-full h-full object-cover"
                                              style={{ objectPosition: `center ${formSettings.thankYouDesktopFocusY ?? 35}%` }}
                                            />
                                         )
                                      ) : (
                                         <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                                            <Image className="w-5 h-5 mb-1" />
                                            <span className="text-[9px] uppercase font-bold tracking-widest">Usando foto original de agradecimento</span>
                                         </div>
                                      )}
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Mídia</span>
                                         <input 
                                            type="file" 
                                            accept={ALL_MEDIA_ACCEPT} 
                                            className="hidden" 
                                            onChange={e => handleFileUpload(e, url => handleSettingChange({ thankYouImage: url }, true), { folder: 'thank_you', preset: 'photo' })} 
                                          />
                                      </label>
                                   </div>
                                   <input
                                      type="text"
                                      placeholder="Ou cole a URL da foto ou vídeo MP4 de agradecimento..."
                                      value={formSettings.thankYouImage || ''}
                                      onChange={e => handleSettingChange({ thankYouImage: e.target.value })}
                                      className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono"
                                   />
                                    <div className="flex flex-wrap items-center gap-2">
                                      {renderPickFromCoupleAlbumButton(
                                        "Mídia de Agradecimento",
                                        formSettings.thankYouImage,
                                        (url) => handleSettingChange({ thankYouImage: url }, true),
                                        true
                                      )}
                                    </div>
                                   {/* Desktop-only focal point selector for Thank You photo */}
                                   <div className="bg-white rounded-xl p-3 border border-gray-200 space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                         <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                                            Enquadramento no Computador
                                         </span>
                                         <span className="text-[10px] font-mono font-bold text-[#1b3022]">
                                            {formSettings.thankYouDesktopFocusY ?? 35}%
                                         </span>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                         {[
                                            { label: 'Topo', value: 15 },
                                            { label: 'Centro', value: 35 },
                                            { label: 'Base', value: 75 },
                                         ].map((preset) => {
                                            const currentFocus = formSettings.thankYouDesktopFocusY ?? 35;
                                            const isSelected = Math.abs(currentFocus - preset.value) <= 6;
                                            return (
                                               <button
                                                  key={preset.label}
                                                  type="button"
                                                  onClick={() => handleSettingChange({ thankYouDesktopFocusY: preset.value }, true)}
                                                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                                                     isSelected
                                                        ? 'bg-[#1b3022] text-white border-[#1b3022]'
                                                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                                                  }`}
                                               >
                                                  {preset.label}
                                               </button>
                                            );
                                         })}
                                      </div>
                                      <input
                                         type="range"
                                         min={0}
                                         max={100}
                                         step={1}
                                         value={formSettings.thankYouDesktopFocusY ?? 35}
                                         onChange={(e) => handleSettingChange({ thankYouDesktopFocusY: Number(e.target.value) })}
                                         className="w-full accent-[#1b3022] cursor-pointer"
                                      />
                                   </div>
                                   {formSettings.thankYouImage && (
                                     <button type="button" onClick={() => handleSettingChange({ thankYouImage: '' }, true)} className="text-[10px] text-rose-700 hover:underline font-bold cursor-pointer">
                                       Restaurar Mídia Original de Agradecimento
                                     </button>
                                   )}
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Texto de Agradecimento</label>
                                   <textarea
                                     rows={2}
                                     value={formSettings.thankYouText || ''}
                                     onChange={e => handleSettingChange({ thankYouText: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                                   />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Título Presentes</label>
                                      <input
                                        type="text"
                                        value={formSettings.giftListTitle || ''}
                                        onChange={e => handleSettingChange({ giftListTitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Prazo RSVP</label>
                                      <input
                                        type="text"
                                        value={formSettings.rsvpSectionSubtitle || ''}
                                        onChange={e => handleSettingChange({ rsvpSectionSubtitle: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                                      />
                                   </div>
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Texto da Lista de Presentes</label>
                                   <textarea
                                     rows={2}
                                     value={formSettings.giftListDescription || ''}
                                     onChange={e => handleSettingChange({ giftListDescription: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs"
                                   />
                                </div>
                             </div>
                          </div>

                          {/* 10. PIX QR CODE & INFINITEPAY */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-gold-soft/10 text-gold-soft px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-gold-soft/20">Financeiro</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <DollarSign className="w-5 h-5 text-emerald-deep" />
                                10. Configurações de QR Code Pix &amp; InfinitePay
                             </h4>
                             <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Chave para gerar QR Code Pix</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.pixKey} 
                                        onChange={e => handleSettingChange({ pixKey: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all font-mono"
                                      />
                                   </div>
                                   <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Beneficiário no QR Code</label>
                                      <input 
                                        type="text" 
                                        value={formSettings.pixName} 
                                        onChange={e => handleSettingChange({ pixName: e.target.value })}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all"
                                      />
                                   </div>
                                </div>
                                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-2">
                                   <div className="flex items-center justify-between gap-2">
                                      <span className="text-[10px] font-bold text-[#1b3022] uppercase tracking-widest">API InfinitePay</span>
                                      <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${infinitePayStatus.configured ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                                        {infinitePayStatus.configured ? 'Ativa no Servidor' : 'Pendente'}
                                      </span>
                                   </div>
                                   <p className="text-[10px] text-gray-600 leading-relaxed">
                                     Parcelamento, taxas e formas de pagamento funcionam automaticamente via API do servidor.
                                   </p>
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">URL da API de Checkout (altere se trocar de API)</label>
                                   <input 
                                     type="url" 
                                     value={formSettings.infinitePayApiUrl ?? infinitePayStatus.defaultApiUrl} 
                                     onChange={e => handleSettingChange({ infinitePayApiUrl: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all font-mono"
                                     placeholder="https://api.checkout.infinitepay.io/links"
                                   />
                                </div>
                                <div className="space-y-1">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">Link Fixo Alternativo (Opcional)</label>
                                   <input 
                                     type="text" 
                                     value={formSettings.infinitePayLink || ''} 
                                     onChange={e => handleSettingChange({ infinitePayLink: e.target.value })}
                                     className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-emerald-deep outline-none transition-all font-mono"
                                     placeholder="https://checkout.infinitepay.io/..."
                                   />
                                </div>
                             </div>
                          </div>

                          {/* 11. CHÁ DE PANELA & CHÁ DE LINGERIE INVITE ARTWORK / PHOTOS */}
                          <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 shadow-sm relative">
                             <div className="absolute top-4 right-4 bg-purple-100 text-purple-900 px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border border-purple-200">Convites dos Chás</div>
                             <h4 className="font-serif font-bold text-[#1b3022] mb-5 flex items-center gap-2 text-lg">
                                <Sparkles className="w-5 h-5 text-emerald-deep" />
                                11. Fotos &amp; Artes do Chá de Panela e Chá de Lingerie
                             </h4>
                             <div className="space-y-5">
                                {/* Chá de Panela Single Complete 4:5 Cover Photo */}
                                <div className="space-y-3 bg-white p-3.5 rounded-2xl border border-gray-200">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1 block">
                                     Foto de Capa — Chá de Panela (4:5 completa)
                                   </label>
                                   <div className="relative group w-full max-w-[220px] aspect-[4/5] rounded-xl overflow-hidden border border-gray-200 bg-[#eeede7] shadow-inner">
                                      <img
                                        src={normalizeGitHubUploadsUrl(formSettings.chaPanelaCouplePhotoUrl || DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL)}
                                        loading="lazy"
                                        decoding="async"
                                        alt="Foto de Capa — Chá de Panela"
                                        className="w-full h-full object-contain object-top"
                                        referrerPolicy="no-referrer"
                                      />
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Capa</span>
                                         <input
                                           type="file"
                                           accept={ALL_PHOTO_ACCEPT}
                                           className="hidden"
                                           onChange={e => handleFileUpload(e, url => handleSettingChange({ chaPanelaCouplePhotoUrl: url }, true), { folder: 'cha_panela', preset: 'photo' })}
                                         />
                                      </label>
                                   </div>
                                   <input
                                     type="text"
                                     placeholder="Ou cole a URL da foto de capa do Chá de Panela..."
                                     value={formSettings.chaPanelaCouplePhotoUrl || ''}
                                     onChange={e => handleSettingChange({ chaPanelaCouplePhotoUrl: e.target.value })}
                                     className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                   <div className="flex flex-wrap items-center gap-2">
                                     {renderPickFromCoupleAlbumButton(
                                       'Capa do Chá de Panela',
                                       formSettings.chaPanelaCouplePhotoUrl,
                                       (url) => handleSettingChange({ chaPanelaCouplePhotoUrl: url }, true),
                                       true
                                     )}
                                   </div>
                                   <p className="text-[10px] font-mono text-gray-500 break-all pl-1">
                                     Chave: <span className="font-semibold text-[#1b3022]">settings/general.chaPanelaCouplePhotoUrl</span> →{' '}
                                     {normalizeGitHubUploadsUrl(formSettings.chaPanelaCouplePhotoUrl || DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL)}
                                     {(!formSettings.chaPanelaCouplePhotoUrl || formSettings.chaPanelaCouplePhotoUrl === DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL) ? ' (padrão local 4:5)' : ' (salva)'}
                                   </p>
                                   <button
                                     type="button"
                                     onClick={() => handleSettingChange({ chaPanelaCouplePhotoUrl: DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL }, true)}
                                     className="text-[10px] text-emerald-800 hover:underline font-bold cursor-pointer pl-1 block"
                                   >
                                     Restaurar foto de capa padrão (4:5)
                                   </button>
                                </div>

                                {/* Chá de Lingerie Bride Photo */}
                                <div className="space-y-2 bg-white p-3.5 rounded-2xl border border-gray-200">
                                   <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1 block">
                                     Foto da Noiva — Convite Chá de Lingerie
                                   </label>
                                   <div className="relative group w-full h-44 rounded-xl overflow-hidden border border-gray-200 bg-[#fdfaf6] shadow-inner">
                                      <img
                                        src={normalizeGitHubUploadsUrl(formSettings.chaLingerieBridePhotoUrl || DEFAULT_CHA_LINGERIE_BRIDE_PHOTO_URL)}
                                        loading="lazy"
                                        decoding="async"
                                        alt="Foto da Noiva — Chá de Lingerie"
                                        className="w-full h-full object-cover object-top"
                                      />
                                      <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                                         <span className="bg-white text-[#1b3022] px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-xl">Trocar Foto da Noiva</span>
                                         <input
                                           type="file"
                                           accept={ALL_PHOTO_ACCEPT}
                                           className="hidden"
                                           onChange={e => handleFileUpload(e, url => handleSettingChange({ chaLingerieBridePhotoUrl: url }, true), { folder: 'cha_lingerie', preset: 'photo' })}
                                         />
                                      </label>
                                   </div>
                                   <input
                                     type="text"
                                     placeholder="Ou cole a URL da foto da noiva..."
                                     value={formSettings.chaLingerieBridePhotoUrl || ''}
                                     onChange={e => handleSettingChange({ chaLingerieBridePhotoUrl: e.target.value })}
                                     className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:ring-1 focus:ring-emerald-deep outline-none"
                                   />
                                   <div className="flex flex-wrap items-center gap-2">
                                     {renderPickFromCoupleAlbumButton(
                                       'Capa do Chá de Lingerie',
                                       formSettings.chaLingerieBridePhotoUrl,
                                       (url) => handleSettingChange({ chaLingerieBridePhotoUrl: url }, true),
                                       true
                                     )}
                                   </div>
                                   <button
                                     type="button"
                                     onClick={() => handleSettingChange({ chaLingerieBridePhotoUrl: DEFAULT_CHA_LINGERIE_BRIDE_PHOTO_URL }, true)}
                                     className="text-[10px] text-emerald-800 hover:underline font-bold cursor-pointer pl-1"
                                   >
                                     Restaurar foto padrão da noiva
                                   </button>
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

      {albumCropSession && (
        <PhotoCropModal
          isOpen={true}
          items={albumCropSession.queue}
          onComplete={(results) => void handleAdminCropComplete(results)}
          onCancel={() => setAlbumCropSession(null)}
        />
      )}

      {giftCropSession && (
        <PhotoCropModal
          isOpen={true}
          defaultAspect="1/1"
          items={giftCropSession.queue}
          onComplete={(results) => void handleGiftCropComplete(results)}
          onCancel={() => setGiftCropSession(null)}
        />
      )}

      <CoupleAlbumPickerModal
        isOpen={Boolean(coupleAlbumPickerTarget)}
        title={coupleAlbumPickerTarget?.title}
        currentUrl={coupleAlbumPickerTarget?.currentUrl}
        onSelect={(url) => {
          if (coupleAlbumPickerTarget) {
            coupleAlbumPickerTarget.onSelect(url);
            showFeedback('success', 'Foto do Álbum do Casal aplicada diretamente como capa!');
          }
        }}
        onClose={() => setCoupleAlbumPickerTarget(null)}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
