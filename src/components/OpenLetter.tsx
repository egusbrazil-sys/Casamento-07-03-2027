import { useState, useRef, useEffect, type TouchEvent, type TouchList } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ZoomIn, ZoomOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_PLAYLIST_VIDEO_URL, isVideoMediaUrl } from '../lib/db';
import EditableElement from './EditableElement';
import SmartVideoPlayer from './SmartVideoPlayer';

import cartaAberta from '../assets/images/carta_aberta.webp';
import nuvemLogo from '../assets/images/nuvem-logo.svg';

const MIN_LETTER_ZOOM = 1;
const MAX_LETTER_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

function clampZoom(value: number): number {
  return Math.min(MAX_LETTER_ZOOM, Math.max(MIN_LETTER_ZOOM, Math.round(value * 100) / 100));
}

function getTouchDistance(touches: TouchList): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

export default function OpenLetter() {
  const { settings, isVisualEditing } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [letterZoom, setLetterZoom] = useState(1);

  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);

  useEffect(() => {
    const onExternalOpen = () => {
      setLetterZoom(1);
      setIsOpen(true);
      setShowModal(true);
    };
    window.addEventListener('wedding:open-letter', onExternalOpen);
    return () => window.removeEventListener('wedding:open-letter', onExternalOpen);
  }, []);

  // Sequence: Envelope opens flap -> Letter slides up -> then opens Modal
  const openEnvelope = () => {
    setLetterZoom(1);
    setIsOpen(true);
    setTimeout(() => {
      setShowModal(true);
    }, 1500);
  };

  const closeModal = () => {
    setShowModal(false);
    setIsOpen(false);
    setLetterZoom(1);
  };

  const handleZoomIn = () => setLetterZoom((z) => clampZoom(z + ZOOM_STEP));
  const handleZoomOut = () => setLetterZoom((z) => clampZoom(z - ZOOM_STEP));
  const handleResetZoom = () => setLetterZoom(1);
  const handleDoubleClickZoom = () => {
    if (isVisualEditing) return;
    setLetterZoom((z) => (z > 1.05 ? 1 : 1.75));
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches);
      pinchStartZoomRef.current = letterZoom;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches);
      if (dist > 0) {
        const scaleRatio = dist / pinchStartDistRef.current;
        setLetterZoom(clampZoom(pinchStartZoomRef.current * scaleRatio));
      }
    }
  };

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null;
  };

  const mode = settings.coverLetterMode || 'image';
  const letterMediaUrl = (settings.coverLetterMediaUrl || '').trim();
  const effectiveMediaForImageMode = letterMediaUrl || cartaAberta;
  const effectiveVideoForMixedMode =
    letterMediaUrl && isVideoMediaUrl(letterMediaUrl)
      ? letterMediaUrl
      : letterMediaUrl || DEFAULT_PLAYLIST_VIDEO_URL;
  const isImageModeVideo = isVideoMediaUrl(effectiveMediaForImageMode);

  return (
    <section
      id="carta-aberta"
      className="relative bg-[#fdfaf6] flex flex-col items-center justify-center py-8 px-4 overflow-hidden"
    >
      <div className="w-full max-w-2xl z-10 flex flex-col items-center text-center">
        <EditableElement
          id="open_letter_section_title"
          field="openLetterSectionTitle"
          defaultContent="Carta pra você"
          className="font-display text-5xl md:text-6xl text-[#1b3022] mb-2 tracking-wider text-center"
        />
        <EditableElement
          id="open_letter_section_subtitle"
          field="openLetterSectionSubtitle"
          defaultContent="Um pequeno gesto de gratidão por estar aqui."
          className="font-serif text-sm italic text-[#1b3022]/60 mb-2 text-center"
        />
        <p className="font-sans text-[10px] uppercase tracking-widest text-gold-soft mb-10 text-center">
          Clique na carta para abrir
        </p>

        {/* Realistic Envelope Container */}
        <div
          onClick={!isOpen ? openEnvelope : undefined}
          className={`relative w-[310px] h-[210px] sm:w-[460px] sm:h-[310px] md:w-[560px] md:h-[380px] flex flex-col items-center justify-center ${
            !isOpen ? 'cursor-pointer' : ''
          }`}
        >
          {/* Back face of envelope */}
          <div className="absolute inset-0 bg-[#e8e0d5] rounded-md overflow-hidden shadow-2xl" />

          {/* Letter hidden inside */}
          <motion.div
            initial={{ y: 0 }}
            animate={isOpen ? { y: -120 } : { y: 0 }}
            transition={{ duration: 0.8, delay: 0.5, ease: 'easeOut' }}
            className="absolute bottom-2 w-[92%] left-[4%] h-[190px] sm:h-[280px] md:h-[340px] bg-white rounded-sm shadow-sm p-4 flex items-center justify-center"
          >
            {mode === 'text' ? (
              <div className="text-center px-3 space-y-2">
                <p className="font-display text-2xl text-[#1b3022]">
                  {settings.coverLetterTitle || 'Uma carta para você'}
                </p>
                <p className="font-serif text-xs italic text-[#1b3022]/70 line-clamp-4">
                  {settings.coverLetterContent || 'Com todo carinho para este dia especial...'}
                </p>
              </div>
            ) : (
              <img
                src={cartaAberta}
                alt="Letter preview"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover opacity-80 mix-blend-multiply"
              />
            )}
          </motion.div>

          {/* Front pockets of the envelope */}
          <div
            className="absolute bottom-0 w-0 h-0 z-20
              border-l-[155px] border-r-[155px] border-b-[105px] border-t-[105px]
              sm:border-l-[230px] sm:border-r-[230px] sm:border-b-[155px] sm:border-t-[155px]
              md:border-l-[280px] md:border-r-[280px] md:border-b-[190px] md:border-t-[190px]
              border-l-[#f2eadf] border-r-[#f2eadf] border-b-[#fcf6ee] border-t-transparent"
          />

          {/* Top Flap */}
          <div
            className="absolute top-0 w-0 h-0 
              border-l-[155px] border-r-[155px] border-t-[105px]
              sm:border-l-[230px] sm:border-r-[230px] sm:border-t-[155px]
              md:border-l-[280px] md:border-r-[280px] md:border-t-[190px]
              border-l-transparent border-r-transparent border-t-[#e3d8c8] z-30"
          >
            {/* Seal */}
            <motion.div
              whileHover={{ scale: 1.05 }}
              transition={{ duration: 0.2 }}
              className="absolute -top-[105px] sm:-top-[155px] md:-top-[190px] -left-6 sm:-left-8 md:-left-10 w-12 h-12 sm:w-16 sm:h-16 md:w-18 md:h-18 bg-[#1b3022] rounded-full shadow-md flex items-center justify-center translate-y-[85px] sm:translate-y-[135px] md:translate-y-[165px]"
            >
              <img
                src={nuvemLogo}
                alt="Logo"
                loading="lazy"
                decoding="async"
                className="w-7 md:w-9 h-auto object-contain"
                style={{ filter: 'brightness(0) invert(1)' }}
              />
            </motion.div>
          </div>
        </div>
      </div>

      {/* Full Screen Letter Modal rendered via portal above navigation — strictly ONE Voltar button */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showModal && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9990] bg-[#1b3022] overflow-auto flex flex-col items-stretch"
              >
                {/* Single Sticky Top-Left Back Button */}
                <div className="fixed top-4 left-4 sm:top-6 sm:left-6 z-[9995]">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex items-center gap-2 bg-[#1b3022]/95 hover:bg-[#112016] text-white transition-colors cursor-pointer group p-1.5 pr-4 rounded-full border border-gold-soft/45 shadow-xl"
                  >
                    <div className="w-8 h-8 rounded-full flex items-center justify-center transition-all bg-white/15 group-hover:bg-gold-soft group-hover:text-[#1b3022]">
                      <ArrowLeft className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] uppercase tracking-[0.18em] font-semibold">
                      Voltar
                    </span>
                  </button>
                </div>

                {/* Minimalist Discreet Top-Right Zoom Controls */}
                <div
                  className="fixed top-4 right-4 sm:top-6 sm:right-6 z-[9995] flex items-center gap-0.5 bg-[#1b3022]/90 backdrop-blur-md text-white/90 px-1.5 py-1 rounded-full border border-white/15 shadow-lg"
                  aria-label="Controle de zoom da carta"
                >
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    disabled={letterZoom <= MIN_LETTER_ZOOM}
                    aria-label="Diminuir zoom"
                    title="Diminuir zoom"
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetZoom}
                    title="Redefinir zoom para 100%"
                    className="px-2 h-7 text-[10px] font-mono tracking-wider text-white/85 hover:text-gold-soft transition-colors cursor-pointer tabular-nums"
                  >
                    {Math.round(letterZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={letterZoom >= MAX_LETTER_ZOOM}
                    aria-label="Aumentar zoom"
                    title="Aumentar zoom"
                    className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Content by Selected Admin Mode with smooth pinch / double-click / button zoom */}
                {mode === 'text' ? (
                  <div
                    className={`w-full min-h-full overflow-auto px-4 py-20 sm:py-24 touch-pan-x touch-pan-y ${
                      letterZoom === 1 ? 'flex items-center justify-center' : 'block'
                    }`}
                    onDoubleClick={handleDoubleClickZoom}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                  >
                    <motion.div
                      initial={{ scale: 0.96, opacity: 0, y: 12 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      transition={{ duration: 0.45 }}
                      style={{
                        width: letterZoom === 1 ? '100%' : `${Math.round(letterZoom * 100)}%`,
                        maxWidth: `${Math.round(letterZoom * 672)}px`,
                        fontSize: `${letterZoom}em`,
                      }}
                      className="mx-auto bg-[#fdfaf6] text-[#1b3022] rounded-3xl shadow-2xl border border-gold-soft/35 p-7 sm:p-12 text-center space-y-6 transition-[width,max-width] duration-200"
                    >
                      <img
                        src={nuvemLogo}
                        alt="Laianny & João"
                        loading="lazy"
                        decoding="async"
                        className="w-16 sm:w-20 h-auto mx-auto opacity-90"
                        style={{
                          filter:
                            'brightness(0) sepia(1) hue-rotate(95deg) saturate(300%) brightness(0.16)',
                        }}
                      />
                      <EditableElement
                        id="letter_written_title"
                        field="coverLetterTitle"
                        defaultContent="Uma carta para você"
                        className="font-display text-4xl sm:text-5xl text-[#1b3022] tracking-wide text-center"
                      />
                      <div className="w-16 h-[1px] bg-gold-soft mx-auto" />
                      <EditableElement
                        id="letter_written_content"
                        field="coverLetterContent"
                        type="textarea"
                        defaultContent="Querido(a) convidado(a), obrigado por caminhar conosco até este dia tão esperado. Sua presença torna o nosso casamento ainda mais inesquecível."
                        className="font-serif text-base sm:text-lg leading-relaxed text-[#1b3022]/90 italic whitespace-pre-line text-center"
                      />
                      <p className="font-serif text-xs uppercase tracking-[0.25em] text-gold-soft pt-3">
                        Com amor, Laianny &amp; João
                      </p>
                    </motion.div>
                  </div>
                ) : mode === 'video_text' ? (
                  <div
                    className="w-full min-h-full overflow-auto px-4 py-20 sm:py-24 touch-pan-x touch-pan-y"
                    onDoubleClick={handleDoubleClickZoom}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                  >
                    <motion.div
                      initial={{ scale: 0.97, opacity: 0, y: 12 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      transition={{ duration: 0.45 }}
                      style={{
                        width: letterZoom === 1 ? '100%' : `${Math.round(letterZoom * 100)}%`,
                        maxWidth: `${Math.round(letterZoom * 768)}px`,
                        fontSize: `${letterZoom}em`,
                      }}
                      className="mx-auto flex flex-col items-center gap-6 transition-[width,max-width] duration-200"
                    >
                      {/* Written Letter Stationery Above */}
                      <div className="w-full bg-[#fdfaf6] text-[#1b3022] rounded-3xl shadow-2xl border border-gold-soft/35 p-6 sm:p-10 text-center space-y-4">
                        <EditableElement
                          id="letter_written_title"
                          field="coverLetterTitle"
                          defaultContent="Uma carta para você"
                          className="font-display text-3xl sm:text-5xl text-[#1b3022] tracking-wide text-center"
                        />
                        <div className="w-14 h-[1px] bg-gold-soft mx-auto" />
                        <EditableElement
                          id="letter_written_content"
                          field="coverLetterContent"
                          type="textarea"
                          defaultContent="Querido(a) convidado(a), preparamos esta carta e este vídeo com muito carinho para agradecer por fazer parte da nossa história."
                          className="font-serif text-sm sm:text-base leading-relaxed text-[#1b3022]/90 italic whitespace-pre-line text-center"
                        />
                      </div>

                      {/* Video Passing Below with Full Controls */}
                      <div className="w-full rounded-3xl overflow-hidden shadow-2xl border border-gold-soft/30 bg-black flex items-center justify-center">
                        {isVideoMediaUrl(effectiveVideoForMixedMode) || !letterMediaUrl ? (
                          <SmartVideoPlayer
                            src={effectiveVideoForMixedMode}
                            autoPlay
                            loop
                            initialMuted={false}
                            controlsMode="full"
                            preserveNaturalRatio
                            className="w-full max-h-[68vh] flex items-center justify-center"
                            videoClassName="max-h-[68vh] w-auto h-auto mx-auto"
                          />
                        ) : (
                          <img
                            src={effectiveVideoForMixedMode}
                            alt="Mídia da carta"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-auto object-contain mx-auto"
                          />
                        )}
                      </div>
                    </motion.div>
                  </div>
                ) : (
                  <div
                    className={`w-full min-h-full overflow-auto p-4 pt-20 pb-10 touch-pan-x touch-pan-y ${
                      letterZoom === 1 ? 'flex flex-col items-center justify-center' : 'block'
                    }`}
                    onDoubleClick={handleDoubleClickZoom}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                  >
                    <motion.div
                      initial={{ scale: 0.95, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.45 }}
                      className={`flex flex-col items-center justify-center gap-4 mx-auto transition-[width,max-width] duration-200 ${
                        letterZoom === 1 ? 'w-full max-w-5xl' : ''
                      }`}
                      style={
                        letterZoom > 1
                          ? {
                              width: `${Math.round(letterZoom * 100)}%`,
                              maxWidth: `${Math.round(letterZoom * 860)}px`,
                            }
                          : undefined
                      }
                    >
                      {isImageModeVideo && !isVisualEditing ? (
                        <SmartVideoPlayer
                          src={effectiveMediaForImageMode}
                          autoPlay
                          loop
                          initialMuted={false}
                          controlsMode="full"
                          preserveNaturalRatio
                          className="w-full max-h-[82vh] flex items-center justify-center rounded-2xl overflow-hidden bg-black/40 shadow-2xl"
                          videoClassName="max-h-[82vh] w-auto h-auto mx-auto"
                        />
                      ) : (
                        <div
                          className={`w-full flex items-center justify-center ${
                            letterZoom > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'
                          }`}
                        >
                          <EditableElement
                            id="letter_media"
                            field="coverLetterMediaUrl"
                            isImage
                            toolbarInside
                            className={
                              letterZoom === 1
                                ? 'max-h-[82vh] w-auto max-w-full object-contain rounded-2xl shadow-2xl'
                                : 'w-full h-auto object-contain rounded-2xl shadow-2xl'
                            }
                            defaultContent={cartaAberta}
                          />
                        </div>
                      )}

                      {settings.coverLetterContent && (
                        <div
                          className="px-6 py-5 w-full max-w-2xl mx-auto bg-black/50 backdrop-blur-sm rounded-3xl border border-white/10"
                          style={letterZoom > 1 ? { fontSize: `${letterZoom}em` } : undefined}
                        >
                          <EditableElement
                            id="letter_content"
                            field="coverLetterContent"
                            type="textarea"
                            className="leading-relaxed text-sm text-white italic text-center"
                          />
                        </div>
                      )}
                    </motion.div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
}
