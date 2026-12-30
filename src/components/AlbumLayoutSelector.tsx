import React, { useEffect, useMemo, useState } from 'react';
import { Monitor, Smartphone, Check, Loader2, Eye } from 'lucide-react';
import { useApp, VisualPreviewViewport } from '../context/AppContext';
import { AlbumItem, AlbumLayoutPreset, compareNumericOrder, isVideoMediaUrl, resolveSafeAlbumMediaUrl } from '../lib/db';
import { ALBUM_LAYOUT_OPTIONS, DEFAULT_ALBUM_ITEMS } from '../data/album';

interface PreviewThumbProps {
  item: AlbumItem;
  className?: string;
}

function PreviewThumb({ item, className = '' }: PreviewThumbProps) {
  const [failed, setFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const isVid = item.mediaType === 'video' || isVideoMediaUrl(item.url);
  const safeUrl = useMemo(
    () => resolveSafeAlbumMediaUrl(item.url, item.id, isVid ? 'video' : 'image'),
    [item.url, item.id, isVid]
  );
  const safePoster = useMemo(
    () => (item.posterUrl ? resolveSafeAlbumMediaUrl(item.posterUrl, undefined, 'image') : ''),
    [item.posterUrl]
  );

  useEffect(() => {
    setFailed(false);
    setRetryCount(0);
  }, [safeUrl]);

  useEffect(() => {
    if (retryCount <= 0 || retryCount > 2) return;
    const timer = window.setTimeout(() => {
      setFailed(false);
    }, retryCount === 1 ? 500 : 1400);
    return () => window.clearTimeout(timer);
  }, [retryCount]);

  if (failed || !safeUrl) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#ede6d9] to-[#dcd2c0] flex items-center justify-center p-1 text-center ${className}`}
      >
        <span className="font-serif text-[8px] text-[#1b3022]/65 line-clamp-1">
          {item.caption || 'Álbum'}
        </span>
      </div>
    );
  }

  const objectPosition = `${item.focusX ?? 50}% ${item.focusY ?? (isVid ? 45 : 20)}%`;

  if (isVid) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#f4efe7] ${className}`}>
        <video
          src={safeUrl}
          poster={safePoster || undefined}
          muted
          autoPlay
          loop
          playsInline
          preload="metadata"
          className="w-full h-full object-cover object-center block"
        />
      </div>
    );
  }

  const displayUrl =
    retryCount >= 2 && !safeUrl.startsWith('blob:') && !safeUrl.startsWith('data:')
      ? `${safeUrl}${safeUrl.includes('?') ? '&' : '?'}_r=${retryCount}`
      : safeUrl;

  return (
    <img
      src={displayUrl}
      alt={item.caption || 'Prévia real do álbum'}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      style={{ objectPosition }}
      onError={() => {
        if (retryCount < 2 && !safeUrl.startsWith('blob:') && !safeUrl.startsWith('data:')) {
          setRetryCount((c) => c + 1);
        } else {
          setFailed(true);
        }
      }}
      className={`w-full h-full object-cover block ${className}`}
    />
  );
}

function DesktopVisualMockup({
  preset,
  media,
  videoItem,
}: {
  preset: AlbumLayoutPreset;
  media: AlbumItem[];
  videoItem: AlbumItem;
}) {
  const photos = media.filter((m) => m.id !== videoItem.id);
  const p = (idx: number) => photos[idx % Math.max(1, photos.length)] || media[idx % media.length];

  if (preset === 'editorial-mosaic') {
    return (
      <div className="w-full aspect-[16/10] bg-white p-1.5 rounded-lg border border-[#1b3022]/12 grid grid-cols-4 gap-1 overflow-hidden">
        <div className="flex flex-col gap-1 h-full overflow-hidden">
          <div className="h-[31%] rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(0)} />
          </div>
          <div className="h-[40%] rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(1)} />
          </div>
          <div className="flex-1 rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(2)} />
          </div>
        </div>
        <div className="flex flex-col gap-1 h-full overflow-hidden">
          <div className="h-[46%] rounded-[2px] overflow-hidden">
            <PreviewThumb item={videoItem} />
          </div>
          <div className="h-[29%] rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(3)} />
          </div>
          <div className="flex-1 rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(4)} />
          </div>
        </div>
        <div className="flex flex-col gap-1 h-full overflow-hidden">
          <div className="h-[28%] rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(5)} />
          </div>
          <div className="h-[43%] rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(0)} />
          </div>
          <div className="flex-1 rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(1)} />
          </div>
        </div>
        <div className="flex flex-col gap-1 h-full overflow-hidden">
          <div className="h-[42%] rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(2)} />
          </div>
          <div className="h-[26%] rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(3)} />
          </div>
          <div className="flex-1 rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(4)} />
          </div>
        </div>
      </div>
    );
  }

  if (preset === 'video-horizontal') {
    return (
      <div className="w-full aspect-[16/10] bg-white p-1.5 rounded-lg border border-[#1b3022]/12 flex flex-col gap-1 overflow-hidden">
        <div className="w-full h-[54%] grid grid-cols-12 gap-1 overflow-hidden">
          <div className="col-span-6 h-full rounded-[2px] overflow-hidden">
            <PreviewThumb item={videoItem} />
          </div>
          <div className="col-span-3 h-full rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(0)} />
          </div>
          <div className="col-span-3 h-full rounded-[2px] overflow-hidden">
            <PreviewThumb item={p(1)} />
          </div>
        </div>
        <div className="w-full flex-1 grid grid-cols-5 gap-1 overflow-hidden">
          {[2, 3, 4, 0, 1].map((idx, slot) => (
            <div key={slot} className="rounded-[2px] overflow-hidden h-full">
              <PreviewThumb item={p(idx)} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (preset === 'cinema-horizontal') {
    return (
      <div className="w-full aspect-[16/10] bg-white p-1.5 rounded-lg border border-[#1b3022]/15 flex flex-col gap-1 overflow-hidden">
        <div className="w-full h-[58%] grid grid-cols-12 gap-1 overflow-hidden">
          <div className="col-span-7 h-full rounded-[2px] overflow-hidden bg-[#f4efe7]">
            <PreviewThumb item={videoItem} />
          </div>
          <div className="col-span-5 h-full grid grid-cols-2 gap-1 overflow-hidden">
            <div className="rounded-[2px] overflow-hidden h-full">
              <PreviewThumb item={p(0)} />
            </div>
            <div className="rounded-[2px] overflow-hidden h-full">
              <PreviewThumb item={p(1)} />
            </div>
          </div>
        </div>
        <div className="w-full flex-1 grid grid-cols-5 gap-1 overflow-hidden">
          {[2, 3, 4, 5, 0].map((idx, slot) => (
            <div key={slot} className="rounded-[2px] overflow-hidden h-full">
              <PreviewThumb item={p(idx)} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (preset === 'video-vertical') {
    return (
      <div className="w-full aspect-[16/10] bg-white p-1.5 rounded-lg border border-[#1b3022]/12 grid grid-cols-12 gap-1 overflow-hidden">
        <div className="col-span-3 h-full rounded-[2px] overflow-hidden">
          <PreviewThumb item={videoItem} />
        </div>
        <div className="col-span-9 h-full grid grid-cols-3 gap-1 overflow-hidden">
          <div className="flex flex-col gap-1 h-full overflow-hidden">
            <div className="h-[56%] rounded-[2px] overflow-hidden">
              <PreviewThumb item={p(0)} />
            </div>
            <div className="flex-1 rounded-[2px] overflow-hidden">
              <PreviewThumb item={p(1)} />
            </div>
          </div>
          <div className="flex flex-col gap-1 h-full overflow-hidden">
            <div className="h-[40%] rounded-[2px] overflow-hidden">
              <PreviewThumb item={p(2)} />
            </div>
            <div className="flex-1 rounded-[2px] overflow-hidden">
              <PreviewThumb item={p(3)} />
            </div>
          </div>
          <div className="flex flex-col gap-1 h-full overflow-hidden">
            <div className="h-[52%] rounded-[2px] overflow-hidden">
              <PreviewThumb item={p(4)} />
            </div>
            <div className="flex-1 rounded-[2px] overflow-hidden">
              <PreviewThumb item={p(5)} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // classic-grid
  return (
    <div className="w-full aspect-[16/10] bg-white p-1.5 rounded-lg border border-[#1b3022]/12 grid grid-cols-4 grid-rows-2 gap-1 overflow-hidden">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
        <div key={idx} className="rounded-[2px] overflow-hidden h-full">
          <PreviewThumb item={idx === 0 ? videoItem : p(idx)} />
        </div>
      ))}
    </div>
  );
}

function MobileVisualMockup({
  preset,
  media,
  videoItem,
}: {
  preset: AlbumLayoutPreset;
  media: AlbumItem[];
  videoItem: AlbumItem;
}) {
  const photos = media.filter((m) => m.id !== videoItem.id);
  const p = (idx: number) => photos[idx % Math.max(1, photos.length)] || media[idx % media.length];

  return (
    <div className="w-full aspect-[16/10] bg-[#f4efe7]/75 rounded-lg border border-[#1b3022]/10 flex items-center justify-center p-1.5">
      <div className="h-full aspect-[9/15] bg-white rounded-md border border-[#1b3022]/25 p-1 shadow-sm flex flex-col gap-1 overflow-hidden">
        {preset === 'editorial-mosaic' && (
          <div className="w-full h-full grid grid-cols-2 gap-1 overflow-hidden">
            <div className="flex flex-col gap-1 h-full overflow-hidden">
              <div className="h-[38%] rounded-[2px] overflow-hidden">
                <PreviewThumb item={p(0)} />
              </div>
              <div className="h-[24%] rounded-[2px] overflow-hidden">
                <PreviewThumb item={p(1)} />
              </div>
              <div className="flex-1 rounded-[2px] overflow-hidden">
                <PreviewThumb item={p(2)} />
              </div>
            </div>
            <div className="flex flex-col gap-1 h-full overflow-hidden">
              <div className="h-[26%] rounded-[2px] overflow-hidden">
                <PreviewThumb item={p(3)} />
              </div>
              <div className="h-[44%] rounded-[2px] overflow-hidden">
                <PreviewThumb item={videoItem} />
              </div>
              <div className="flex-1 rounded-[2px] overflow-hidden">
                <PreviewThumb item={p(4)} />
              </div>
            </div>
          </div>
        )}

        {preset === 'video-horizontal' && (
          <div className="w-full h-full flex flex-col gap-1 overflow-hidden">
            <div className="w-full h-[36%] rounded-[2px] overflow-hidden">
              <PreviewThumb item={videoItem} />
            </div>
            <div className="flex-1 grid grid-cols-2 grid-rows-2 gap-1 overflow-hidden">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="rounded-[2px] overflow-hidden h-full">
                  <PreviewThumb item={p(idx)} />
                </div>
              ))}
            </div>
          </div>
        )}

        {preset === 'cinema-horizontal' && (
          <div className="w-full h-full flex flex-col gap-1 overflow-hidden">
            <div className="w-full aspect-video rounded-[2px] overflow-hidden shrink-0 bg-[#f4efe7]">
              <PreviewThumb item={videoItem} />
            </div>
            <div className="flex-1 grid grid-cols-2 gap-1 overflow-hidden">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="rounded-[2px] overflow-hidden h-full">
                  <PreviewThumb item={p(idx)} />
                </div>
              ))}
            </div>
          </div>
        )}

        {preset === 'video-vertical' && (
          <div className="w-full h-full flex flex-col gap-1 overflow-hidden">
            <div className="w-full h-[64%] rounded-[2px] overflow-hidden">
              <PreviewThumb item={videoItem} />
            </div>
            <div className="flex-1 grid grid-cols-2 gap-1 overflow-hidden">
              <div className="rounded-[2px] overflow-hidden h-full">
                <PreviewThumb item={p(0)} />
              </div>
              <div className="rounded-[2px] overflow-hidden h-full">
                <PreviewThumb item={p(1)} />
              </div>
            </div>
          </div>
        )}

        {preset === 'classic-grid' && (
          <div className="w-full h-full flex flex-col gap-1 overflow-hidden">
            <div className="flex-1 grid grid-cols-2 grid-rows-2 gap-1 overflow-hidden">
              <div className="rounded-[2px] overflow-hidden h-full">
                <PreviewThumb item={videoItem} />
              </div>
              <div className="rounded-[2px] overflow-hidden h-full">
                <PreviewThumb item={p(0)} />
              </div>
              <div className="rounded-[2px] overflow-hidden h-full">
                <PreviewThumb item={p(1)} />
              </div>
              <div className="rounded-[2px] overflow-hidden h-full">
                <PreviewThumb item={p(2)} />
              </div>
            </div>
            <div className="h-1.5 flex items-center justify-center gap-0.5">
              <span className="w-2.5 h-1 rounded-full bg-[#1b3022]" />
              <span className="w-1 h-1 rounded-full bg-[#1b3022]/30" />
              <span className="w-1 h-1 rounded-full bg-[#1b3022]/30" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface AlbumLayoutSelectorProps {
  compact?: boolean;
  showViewportPreviewControls?: boolean;
  onLayoutChanged?: (target: 'desktop' | 'mobile', preset: AlbumLayoutPreset) => void;
  onError?: (message: string) => void;
}

export default function AlbumLayoutSelector({
  compact = false,
  showViewportPreviewControls = true,
  onLayoutChanged,
  onError,
}: AlbumLayoutSelectorProps) {
  const {
    albumItems,
    settings,
    updateSettings,
    visualPreviewViewport,
    setVisualPreviewViewport,
    syncStatus,
  } = useApp();

  const [editingTarget, setEditingTarget] = useState<'desktop' | 'mobile'>(() =>
    visualPreviewViewport === 'mobile' ? 'mobile' : 'desktop'
  );
  const [savingTarget, setSavingTarget] = useState<'desktop' | 'mobile' | null>(null);

  const previewMedia = useMemo<AlbumItem[]>(() => {
    const saved = [...(albumItems || [])].sort(compareNumericOrder);
    if (saved.length >= 6) return saved;
    const seen = new Set(saved.map((i) => i.id));
    const merged = [...saved];
    for (const def of DEFAULT_ALBUM_ITEMS) {
      if (!seen.has(def.id)) {
        merged.push(def);
      }
    }
    return merged;
  }, [albumItems]);

  const primaryVideoItem = useMemo<AlbumItem>(() => {
    const vid = previewMedia.find((item) => item.mediaType === 'video' || isVideoMediaUrl(item.url));
    return vid || previewMedia[0] || DEFAULT_ALBUM_ITEMS[0];
  }, [previewMedia]);

  const desktopValue: AlbumLayoutPreset = settings.albumLayout || 'editorial-mosaic';
  const mobileValue: AlbumLayoutPreset = settings.albumLayoutMobile || 'editorial-mosaic';
  const activeValue = editingTarget === 'desktop' ? desktopValue : mobileValue;

  const desktopLabel =
    ALBUM_LAYOUT_OPTIONS.find((o) => o.id === desktopValue)?.desktopLabel || desktopValue;
  const mobileLabel =
    ALBUM_LAYOUT_OPTIONS.find((o) => o.id === mobileValue)?.mobileLabel || mobileValue;

  const handleChoosePreset = async (target: 'desktop' | 'mobile', preset: AlbumLayoutPreset) => {
    setSavingTarget(target);
    try {
      if (target === 'mobile') {
        await updateSettings({ albumLayoutMobile: preset });
      } else {
        await updateSettings({ albumLayout: preset });
      }
      onLayoutChanged?.(target, preset);
    } catch (err: any) {
      onError?.(err?.message || 'Erro ao salvar o layout do álbum no Firebase.');
    } finally {
      setSavingTarget(null);
    }
  };

  const handleViewportSwitch = (mode: VisualPreviewViewport) => {
    setVisualPreviewViewport(mode);
    if (mode === 'mobile') {
      setEditingTarget('mobile');
    } else if (mode === 'desktop') {
      setEditingTarget('desktop');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#1b3022]/15 shadow-sm space-y-4 text-left font-sans">
      {/* Header + Device Tabs + Live Preview Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-gray-100">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-serif text-base sm:text-lg font-bold text-[#1b3022]">
              Layouts Independentes do Álbum
            </h4>
            {savingTarget !== null || syncStatus === 'saving' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                <Loader2 className="w-3 h-3 animate-spin" />
                Salvando no Firebase...
              </span>
            ) : null}
          </div>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Computador: <span className="font-semibold text-[#1b3022]">{desktopLabel}</span>
            <span className="mx-1.5 text-gray-300" aria-hidden="true">·</span>
            Celular: <span className="font-semibold text-[#1b3022]">{mobileLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Edit Target Segmented Control */}
          <div className="inline-flex items-center p-1 bg-gray-100 rounded-xl border border-gray-200/80">
            <button
              type="button"
              onClick={() => setEditingTarget('desktop')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-serif font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                editingTarget === 'desktop'
                  ? 'bg-[#1b3022] text-white shadow-sm'
                  : 'text-[#1b3022]/70 hover:text-[#1b3022]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Computador</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingTarget('mobile')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-serif font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                editingTarget === 'mobile'
                  ? 'bg-[#1b3022] text-white shadow-sm'
                  : 'text-[#1b3022]/70 hover:text-[#1b3022]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Celular</span>
            </button>
          </div>

          {showViewportPreviewControls && (
            <div className="inline-flex items-center p-1 bg-[#fdfaf6] rounded-xl border border-[#1b3022]/15">
              <span className="px-2 text-[10px] font-semibold text-[#1b3022]/60 flex items-center gap-1 whitespace-nowrap">
                <Eye className="w-3 h-3" />
                Prévia:
              </span>
              {([
                { id: 'auto' as const, label: 'Auto' },
                { id: 'desktop' as const, label: 'Desktop' },
                { id: 'mobile' as const, label: 'Celular' },
              ]).map((vp) => (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => handleViewportSwitch(vp.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    visualPreviewViewport === vp.id
                      ? 'bg-gold-soft text-[#1b3022] shadow-sm'
                      : 'text-[#1b3022]/70 hover:text-[#1b3022]'
                  }`}
                >
                  {vp.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Real-Photo Visual Layout Grid */}
      <div
        className={`grid gap-3 ${
          compact ? 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-5' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'
        }`}
      >
        {ALBUM_LAYOUT_OPTIONS.map((option) => {
          const isSelected = activeValue === option.id;
          const title = editingTarget === 'desktop' ? option.desktopLabel : option.mobileLabel;
          const desc =
            editingTarget === 'desktop' ? option.desktopDescription : option.mobileDescription;

          return (
            <button
              key={`${editingTarget}-${option.id}`}
              type="button"
              onClick={() => void handleChoosePreset(editingTarget, option.id)}
              className={`group text-left rounded-xl p-2.5 border transition-all cursor-pointer flex flex-col gap-2.5 ${
                isSelected
                  ? 'bg-[#1b3022]/5 border-[#1b3022] ring-1 ring-[#1b3022] shadow-sm'
                  : 'bg-[#fdfaf6]/70 border-gray-200 hover:border-[#1b3022]/45 hover:bg-white'
              }`}
            >
              {editingTarget === 'desktop' ? (
                <DesktopVisualMockup
                  preset={option.id}
                  media={previewMedia}
                  videoItem={primaryVideoItem}
                />
              ) : (
                <MobileVisualMockup
                  preset={option.id}
                  media={previewMedia}
                  videoItem={primaryVideoItem}
                />
              )}

              <div className="flex items-start justify-between gap-2 px-0.5">
                <div className="min-w-0">
                  <p className="font-serif text-xs font-bold text-[#1b3022] leading-snug">
                    {title}
                  </p>
                  {!compact && (
                    <p className="text-[10px] text-gray-500 leading-snug mt-0.5 line-clamp-2">
                      {desc}
                    </p>
                  )}
                </div>
                {isSelected && (
                  <span className="shrink-0 w-5 h-5 rounded-full bg-[#1b3022] text-white flex items-center justify-center mt-0.5">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
