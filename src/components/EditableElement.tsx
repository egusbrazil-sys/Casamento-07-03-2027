import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Settings, VisualStyle, isVideoMediaUrl } from '../lib/db';
import {
  ALL_MEDIA_ACCEPT,
  uploadOptimizedMedia,
  normalizeExternalMediaUrl,
  isUploadReauthError,
  type OptimizationPreset,
} from '../lib/mediaUpload';
import SmartVideoPlayer from './SmartVideoPlayer';
import { Type, Image as ImageIcon, Check, AlertCircle, Loader2, Edit2, Video, Link2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface EditableElementProps {
  id: string; // Unique ID key in visualStyles
  field: keyof Settings;
  type?: 'text' | 'textarea' | 'image';
  className?: string;
  style?: React.CSSProperties;
  isImage?: boolean;
  defaultContent?: string;
  desktopDefaultContent?: string;
  lockTypography?: boolean;
  preserveFrame?: boolean;
  hideMediaOverlayButton?: boolean;
  toolbarInside?: boolean;
  mediaStyle?: React.CSSProperties;
  fetchPriority?: 'high' | 'low' | 'auto';
  loadingMode?: 'eager' | 'lazy';
}

export default function EditableElement({
  id,
  field,
  type = 'text',
  className,
  style,
  isImage = false,
  defaultContent = '',
  desktopDefaultContent,
  lockTypography = false,
  preserveFrame = false,
  hideMediaOverlayButton = false,
  toolbarInside = false,
  mediaStyle,
  fetchPriority,
  loadingMode = 'lazy',
}: EditableElementProps) {
  const { isVisualEditing, settings, updateSettings, reauthenticateAdmin } = useApp();
  const [showToolbar, setShowToolbar] = useState(false);
  const [isEditingText, setIsEditingText] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftMediaUrl, setDraftMediaUrl] = useState('');
  const [localStatus, setLocalStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [localError, setLocalError] = useState<string | null>(null);
  const [localReauthRequired, setLocalReauthRequired] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [lastSavingsText, setLastSavingsText] = useState<string | null>(null);
  const [failedMediaSrc, setFailedMediaSrc] = useState<string | null>(null);
  const [mediaRetryCount, setMediaRetryCount] = useState(0);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const elementRef = useRef<HTMLDivElement>(null);

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)').matches
      : false
  );

  useEffect(() => {
    if (!desktopDefaultContent || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktopViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [desktopDefaultContent]);

  const currentStyles = (settings.visualStyles?.[id] || {}) as VisualStyle;
  const rawStoredValue = (settings[field] as string) || '';
  const effectiveDefault =
    desktopDefaultContent && isDesktopViewport ? desktopDefaultContent : defaultContent;
  const content = rawStoredValue || effectiveDefault;
  const baseResolvedMedia =
    isImage && failedMediaSrc && failedMediaSrc === content
      ? defaultContent && defaultContent !== content
        ? defaultContent
        : ''
      : content;
  const resolvedMediaContent =
    baseResolvedMedia && mediaRetryCount > 0 && failedMediaSrc !== baseResolvedMedia
      ? `${baseResolvedMedia}${baseResolvedMedia.includes('?') ? '&' : '?'}retry=${mediaRetryCount}`
      : baseResolvedMedia;
  const isVideo = isImage && isVideoMediaUrl(baseResolvedMedia);

  useEffect(() => {
    setMediaRetryCount(0);
    if (failedMediaSrc && failedMediaSrc !== rawStoredValue) {
      setFailedMediaSrc(null);
    }
  }, [rawStoredValue, failedMediaSrc]);

  useEffect(() => {
    if (!isEditingText) {
      setDraftText(content);
    }
  }, [content, isEditingText]);

  useEffect(() => {
    if (showToolbar && isImage) {
      setDraftMediaUrl(rawStoredValue);
    }
  }, [showToolbar, isImage, rawStoredValue]);

  const combinedStyles: React.CSSProperties = {
    ...style,
    ...(lockTypography
      ? {}
      : {
          ...(currentStyles.color ? { color: currentStyles.color } : {}),
          ...(currentStyles.fontSize ? { fontSize: currentStyles.fontSize } : {}),
          ...(currentStyles.fontFamily ? { fontFamily: currentStyles.fontFamily } : {}),
          ...(currentStyles.fontWeight ? { fontWeight: currentStyles.fontWeight } : {}),
          ...(currentStyles.textAlign ? { textAlign: currentStyles.textAlign } : {}),
          ...(currentStyles.fontStyle ? { fontStyle: currentStyles.fontStyle } : {}),
        }),
    cursor: isVisualEditing ? 'pointer' : 'inherit',
  };

  const persistPatch = async (patch: Partial<Settings>) => {
    setLocalStatus('saving');
    setLocalError(null);
    setLocalReauthRequired(false);
    try {
      await updateSettings(patch);
      setLocalStatus('saved');
      setTimeout(() => setLocalStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 2500);
    } catch (err: any) {
      setLocalStatus('error');
      setLocalError(err?.message || 'Erro ao salvar no banco de dados.');
      setLocalReauthRequired(isUploadReauthError(err));
    }
  };

  const handleUpdateStyle = async (patch: VisualStyle) => {
    if (lockTypography) return;
    const newVisualStyles = {
      ...(settings.visualStyles || {}),
      [id]: { ...currentStyles, ...patch },
    };
    await persistPatch({ visualStyles: newVisualStyles });
  };

  const handleUpdateContent = async (newVal: string) => {
    const normalized = isImage ? normalizeExternalMediaUrl(newVal) : newVal;
    if (normalized === rawStoredValue) return;
    await persistPatch({ [field]: normalized } as Partial<Settings>);
  };

  const resolvePresetForField = (targetField: keyof Settings): OptimizationPreset => {
    const key = String(targetField || '').toLowerCase();
    if (
      key.includes('illustration') ||
      key.includes('colors') ||
      key.includes('invitationimage') ||
      key.includes('letter')
    ) {
      return 'auto';
    }
    return 'photo';
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setLocalStatus('saving');
    setLocalError(null);
    setLocalReauthRequired(false);
    setLastSavingsText(null);
    setUploadPercent(0);
    setUploadStage('Otimizando...');
    setShowToolbar(true);

    try {
      const asset = await uploadOptimizedMedia(file, {
        folder: `inline_${String(field)}`,
        preset: resolvePresetForField(field),
        signal: controller.signal,
        onProgress: (pct, _loaded, _total, stage) => {
          setUploadPercent(pct);
          if (stage) setUploadStage(stage);
        },
      });
      await persistPatch({ [field]: asset.url } as Partial<Settings>);
      if (asset.savingsText) {
        setLastSavingsText(asset.savingsText);
        window.setTimeout(() => setLastSavingsText(null), 5000);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setLocalStatus('idle');
        setLocalError('Envio cancelado.');
        setLocalReauthRequired(false);
      } else {
        setLocalStatus('error');
        setLocalError(err?.message || 'Erro ao enviar arquivo de mídia.');
        setLocalReauthRequired(isUploadReauthError(err));
      }
    } finally {
      uploadAbortRef.current = null;
      setUploadPercent(null);
      setUploadStage(null);
    }
  };

  if (!isVisualEditing) {
    if (isImage) {
      if (!resolvedMediaContent) return null;
      return isVideo ? (
        <SmartVideoPlayer
          key={resolvedMediaContent}
          src={resolvedMediaContent}
          autoPlay
          loop
          initialMuted
          requireClickToLoad={id !== 'hero_bg'}
          controlsMode="compact"
          preserveNaturalRatio={!preserveFrame}
          className={preserveFrame ? className : `${className || ''} overflow-hidden`}
          style={{ ...combinedStyles, ...mediaStyle }}
        />
      ) : (
        <img
          src={resolvedMediaContent}
          className={className}
          style={{ ...combinedStyles, ...mediaStyle }}
          alt=""
          loading={loadingMode}
          decoding="async"
          fetchPriority={fetchPriority}
          referrerPolicy="no-referrer"
          onError={() => {
            if (!baseResolvedMedia) return;
            if (mediaRetryCount < 1) {
              window.setTimeout(() => setMediaRetryCount((c) => c + 1), 350);
            } else if (failedMediaSrc !== baseResolvedMedia) {
              setFailedMediaSrc(baseResolvedMedia);
            }
          }}
        />
      );
    }
    return (
      <div className={`${className || ''} whitespace-pre-line`} style={combinedStyles}>
        {content}
      </div>
    );
  }

  return (
    <div
      className={`${className || ''} group relative ${
        isVisualEditing ? 'ring-1 ring-emerald-deep/25 hover:ring-emerald-deep/60 rounded-sm' : ''
      }`}
      style={preserveFrame ? style : undefined}
      onClick={(e) => {
        if (isVisualEditing && !isEditingText) {
          e.stopPropagation();
          setShowToolbar(!showToolbar);
        }
      }}
    >
      {/* Inline sync badge when visual editing */}
      {localStatus !== 'idle' && (
        <div
          className={`absolute ${
            toolbarInside ? 'top-20 right-16' : '-top-6 right-0'
          } z-40 px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 shadow-md ${
            localStatus === 'saving'
              ? 'bg-amber-100 text-amber-900'
              : localStatus === 'saved'
              ? 'bg-emerald-100 text-emerald-900'
              : 'bg-red-600 text-white'
          }`}
        >
          {localStatus === 'saving' && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
          {localStatus === 'saved' && <Check className="w-2.5 h-2.5" />}
          {localStatus === 'error' && <AlertCircle className="w-2.5 h-2.5" />}
          <span>
            {uploadPercent !== null
              ? `${
                  String(uploadStage || '').toLowerCase().includes('otimiz')
                    ? 'Otimizando'
                    : 'Enviando'
                } ${uploadPercent}%`
              : localStatus === 'saving'
              ? 'Salvando...'
              : localStatus === 'saved'
              ? lastSavingsText
                ? `Salvo (${lastSavingsText})`
                : 'Salvo no banco'
              : 'Erro ao salvar'}
          </span>
        </div>
      )}

      {isImage ? (
        <div className="relative w-full h-full">
          {resolvedMediaContent ? (
            isVideo ? (
              <SmartVideoPlayer
                key={resolvedMediaContent}
                src={resolvedMediaContent}
                autoPlay
                loop
                initialMuted
                controlsMode="compact"
                preserveNaturalRatio={!preserveFrame}
                style={mediaStyle}
                className={preserveFrame ? 'w-full h-full' : className || 'w-full h-auto max-h-full mx-auto'}
              />
            ) : (
              <img
                src={resolvedMediaContent}
                style={mediaStyle}
                className={preserveFrame ? 'w-full h-full object-cover' : className || 'w-full h-auto max-h-full object-contain mx-auto'}
                alt=""
                loading={loadingMode}
                decoding="async"
                fetchPriority={fetchPriority}
                referrerPolicy="no-referrer"
                onError={() => {
                  if (!baseResolvedMedia) return;
                  if (mediaRetryCount < 1) {
                    window.setTimeout(() => setMediaRetryCount((c) => c + 1), 350);
                  } else if (failedMediaSrc !== baseResolvedMedia) {
                    setFailedMediaSrc(baseResolvedMedia);
                  }
                }}
              />
            )
          ) : null}
          {!hideMediaOverlayButton && (
            <div className={`absolute ${toolbarInside ? 'top-20 right-4' : 'top-2 right-2'} z-30 flex items-center gap-1.5`} onClick={(e) => e.stopPropagation()}>
              <label
                className="bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] p-2 rounded-full cursor-pointer shadow-lg flex items-center justify-center border border-white/20 transition-all scale-100 hover:scale-110 active:scale-95"
                title="Trocar foto ou vídeo (suporta 4K e arquivos grandes)"
              >
                {isVideo ? <Video className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
                <input type="file" className="hidden" accept={ALL_MEDIA_ACCEPT} onChange={handleFileUpload} />
              </label>
            </div>
          )}
        </div>
      ) : isEditingText ? (
        <div className="w-full" onClick={(e) => e.stopPropagation()}>
          {type === 'textarea' ? (
            <textarea
              autoFocus
              rows={4}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onBlur={() => {
                setIsEditingText(false);
                handleUpdateContent(draftText);
              }}
              className="w-full bg-white text-[#1b3022] border-2 border-[#1b3022] rounded-xl p-2 text-sm shadow-lg outline-none font-sans not-italic font-normal tracking-normal"
            />
          ) : (
            <input
              autoFocus
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onBlur={() => {
                setIsEditingText(false);
                handleUpdateContent(draftText);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              className="w-full bg-white text-[#1b3022] border-2 border-[#1b3022] rounded-xl px-2.5 py-1.5 text-sm shadow-lg outline-none font-sans not-italic font-normal tracking-normal"
            />
          )}
        </div>
      ) : (
        <div
          ref={elementRef}
          className="outline-none p-1 min-h-[1em] whitespace-pre-line relative"
          style={combinedStyles}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setIsEditingText(true);
            setShowToolbar(false);
          }}
        >
          {content}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsEditingText(true);
              setShowToolbar(false);
            }}
            className="ml-2 inline-flex items-center gap-1 bg-[#1b3022] text-white text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity align-middle shadow font-sans not-italic font-semibold"
            title="Editar este texto"
          >
            <Edit2 className="w-2.5 h-2.5" /> Editar
          </button>
        </div>
      )}

      {/* Toolbar popover */}
      <AnimatePresence>
        {showToolbar && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className={`absolute ${toolbarInside ? 'top-24 right-4 left-auto' : 'top-full mt-2 left-0'} z-[100] bg-white border border-gray-200 shadow-2xl rounded-2xl p-4 flex flex-col gap-3 min-w-[280px] max-w-[320px] text-left font-sans not-italic font-normal tracking-normal`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                {isImage ? 'Foto ou Vídeo' : lockTypography ? 'Editar Texto' : 'Estilo & Edição'}
              </span>
              <button onClick={() => setShowToolbar(false)} className="p-1 hover:bg-gray-100 rounded-lg cursor-pointer">
                <Check className="w-4 h-4 text-emerald-deep" />
              </button>
            </div>

            {localError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-[10px] rounded-xl p-2 space-y-1.5">
                <div className="flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{localError}</span>
                </div>
                {localReauthRequired && (
                  <button
                    type="button"
                    onClick={() => void reauthenticateAdmin()}
                    className="w-full bg-red-700 hover:bg-red-800 text-white py-1.5 px-2.5 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    Entrar novamente para renovar sessão
                  </button>
                )}
              </div>
            )}

            {!isImage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingText(true);
                    setShowToolbar(false);
                  }}
                  className="w-full bg-[#1b3022] text-white text-[10px] font-bold uppercase tracking-widest py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#112016]"
                >
                  <Edit2 className="w-3 h-3" /> Editar Texto Agora
                </button>

                {!lockTypography && (
                  <>
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-gray-500 uppercase">Tamanho da Fonte</label>
                      <div className="flex gap-1.5 flex-wrap">
                        {['12px', '16px', '24px', '32px', '48px', '64px'].map((size) => (
                          <button
                            key={size}
                            type="button"
                            onClick={() => handleUpdateStyle({ fontSize: size })}
                            className={`text-[9px] px-2 py-1 border rounded-md transition-colors cursor-pointer ${
                              currentStyles.fontSize === size
                                ? 'bg-emerald-deep text-white border-emerald-deep'
                                : 'border-gray-200 hover:border-emerald-deep text-[#1b3022]'
                            }`}
                          >
                            {size}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-gray-500 uppercase">Fonte (Tipografia)</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { label: 'Clássica (Cormorant)', value: '"Cormorant Garamond", Georgia, serif' },
                          { label: 'Editorial (Playfair)', value: '"Playfair Display", Georgia, serif' },
                          { label: 'Caligrafia (Great Vibes)', value: '"Great Vibes", Georgia, serif' },
                          { label: 'Moderna (Inter)', value: '"Inter", sans-serif' },
                        ].map((fontOpt) => (
                          <button
                            key={fontOpt.label}
                            type="button"
                            onClick={() => handleUpdateStyle({ fontFamily: fontOpt.value })}
                            style={{ fontFamily: fontOpt.value }}
                            className={`text-[10px] px-2.5 py-1.5 border rounded-md cursor-pointer transition-colors ${
                              currentStyles.fontFamily === fontOpt.value
                                ? 'bg-gold-soft text-[#1b3022] border-gold-soft font-bold'
                                : 'bg-white text-[#1b3022] border-gray-200 hover:border-emerald-deep'
                            }`}
                          >
                            {fontOpt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-gray-500 uppercase text-left block">Cor do Texto</label>
                      <div className="flex gap-2 flex-wrap">
                        {['#1b3022', '#0D3E26', '#8B735B', '#FFFFFF', '#000000', '#D4AF37'].map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => handleUpdateStyle({ color })}
                            style={{ backgroundColor: color }}
                            className={`w-6 h-6 rounded-full border border-gray-200 shadow-sm transition-transform hover:scale-110 cursor-pointer ${
                              currentStyles.color === color ? 'ring-2 ring-emerald-deep ring-offset-1' : ''
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          value={currentStyles.color || '#1b3022'}
                          onChange={(e) => handleUpdateStyle({ color: e.target.value })}
                          className="w-6 h-6 rounded-full overflow-hidden border-0 p-0 cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateStyle({ fontWeight: currentStyles.fontWeight === 'bold' ? 'normal' : 'bold' })
                        }
                        className={`flex-1 p-2 border rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer text-[#1b3022] ${
                          currentStyles.fontWeight === 'bold' ? 'bg-gray-100' : ''
                        }`}
                      >
                        <Type className="w-3 h-3" /> Negrito
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateStyle({ fontStyle: currentStyles.fontStyle === 'italic' ? 'normal' : 'italic' })
                        }
                        className={`flex-1 p-2 border rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer text-[#1b3022] ${
                          currentStyles.fontStyle === 'italic' ? 'bg-gray-100' : ''
                        }`}
                      >
                        <i className="font-serif">I</i> Itálico
                      </button>
                    </div>
                  </>
                )}

                {rawStoredValue && rawStoredValue !== defaultContent && (
                  <button
                    type="button"
                    onClick={() => handleUpdateContent('')}
                    className="bg-rose-50 hover:bg-rose-100 text-rose-700 px-4 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-colors border border-rose-200 cursor-pointer"
                  >
                    Restaurar Texto Padrão
                  </button>
                )}
              </>
            )}

            {isImage && (
              <div className="py-2 space-y-3">
                <p className="text-[10px] text-gray-500 font-serif italic text-center">
                  Envie foto ou vídeo em alta qualidade (4K, 5+ min) direto do dispositivo ou cole um link abaixo.
                </p>

                {uploadPercent !== null && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold text-[#1b3022] gap-2">
                      <span className="truncate">
                        {uploadStage || `Enviando (${uploadPercent}%)`} ({uploadPercent}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => uploadAbortRef.current?.abort()}
                        className="text-rose-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" /> Cancelar
                      </button>
                    </div>
                    <div className="w-full h-1.5 bg-emerald-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1b3022] transition-all duration-200"
                        style={{ width: `${uploadPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <label className="bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] px-5 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest cursor-pointer transition-all text-center flex items-center justify-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Escolher Foto ou Vídeo</span>
                    <input type="file" className="hidden" accept={ALL_MEDIA_ACCEPT} onChange={handleFileUpload} />
                  </label>

                  <div className="pt-2 border-t border-gray-100 space-y-1.5">
                    <label className="text-[9px] font-bold text-gray-500 uppercase flex items-center gap-1">
                      <Link2 className="w-3 h-3" /> Link de Foto ou Vídeo (MP4/URL)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={draftMediaUrl}
                        onChange={(e) => setDraftMediaUrl(e.target.value)}
                        placeholder="https://.../arquivo.mp4 ou .jpg"
                        className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 text-[11px] text-[#1b3022] outline-none focus:border-[#1b3022]"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateContent(draftMediaUrl.trim())}
                        className="bg-[#1b3022] text-white px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase cursor-pointer hover:bg-[#112016]"
                      >
                        Usar
                      </button>
                    </div>
                  </div>

                  {rawStoredValue && (
                    <button
                      type="button"
                      onClick={() => handleUpdateContent('')}
                      className="bg-rose-50 hover:bg-rose-100 text-rose-700 px-5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-colors border border-rose-200 cursor-pointer"
                    >
                      Restaurar Mídia Padrão
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
