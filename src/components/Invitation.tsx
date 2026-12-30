import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { isVideoMediaUrl } from '../lib/db';
import EditableElement from './EditableElement';
import SmartVideoPlayer from './SmartVideoPlayer';
import { CloudCrest } from './CloudDecor';
import logoInitials from '../assets/images/logo-iniciais.svg';

const DEFAULT_INVITATION_IMAGE =
  '/assets/aistudio/Marrom_Moderno_Dia_da_Consci_ncia_Negra_Story_20261206_074216_0000_23eeea91.webp';

const DEFAULT_DESKTOP_WATERCOLOR =
  '/assets/aistudio/Para_so_Tropical_em_Aquarela_56dca3d2.webp';

export default function Invitation() {
  const { settings, isVisualEditing } = useApp();

  const customCardMedia = (settings.invitationImageUrl || '').trim();
  const [failedCustomCoverSrc, setFailedCustomCoverSrc] = useState<string | null>(null);
  const [coverRetryCount, setCoverRetryCount] = useState(0);

  useEffect(() => {
    setCoverRetryCount(0);
    if (failedCustomCoverSrc && failedCustomCoverSrc !== customCardMedia) {
      setFailedCustomCoverSrc(null);
    }
  }, [customCardMedia, failedCustomCoverSrc]);

  const customMiddlePhoto = (settings.invitationPhotoUrl || '').trim();
  const hasCustomCover = Boolean(customCardMedia && failedCustomCoverSrc !== customCardMedia);
  const coverImgSrc = hasCustomCover
    ? coverRetryCount > 0
      ? `${customCardMedia}${customCardMedia.includes('?') ? '&' : '?'}retry=${coverRetryCount}`
      : customCardMedia
    : DEFAULT_INVITATION_IMAGE;

  const customHeadline = (settings.invitationHeadline || '').trim();
  const displayDay = (settings.invitationDay || '07').trim();
  const displayMonth = (settings.invitationMonth || 'MAR').trim();
  const displayYear = (settings.invitationYear || '27').trim();
  const customBottom = (settings.invitationBottomText || '').trim();

  const stylesMap = settings.visualStyles || {};

  // Cleanly mask any pre-baked typography in the mobile base artwork whenever text OR font/style is customized
  const coverBakedHeadline = !hasCustomCover && Boolean(customHeadline || stylesMap.invitation_headline);
  const coverBakedDay = !hasCustomCover && (displayDay !== '27' || Boolean(stylesMap.invitation_day));
  const coverBakedMonth = !hasCustomCover && (displayMonth.toUpperCase() !== 'MAR' || Boolean(stylesMap.invitation_month));
  const coverBakedYear = !hasCustomCover && (displayYear !== '27' || Boolean(stylesMap.invitation_year));

  const desktopIllustrationSrc = hasCustomCover
    ? coverImgSrc
    : customMiddlePhoto || DEFAULT_DESKTOP_WATERCOLOR;

  const triggerOpenLetterModal = () => {
    if (isVisualEditing) return;
    window.dispatchEvent(new CustomEvent('wedding:open-letter'));
  };

  return (
    <section
      id="convite"
      className="relative w-full z-20 flex flex-col items-center justify-start bg-[#eeede7] pb-0 pt-0 -mt-[1px] md:mt-0 md:pt-0 md:pb-6 lg:pb-8 overflow-visible p-0 m-0"
    >
      {/* MOBILE LAYOUT (< 768px): Preserved untouched */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.75, ease: 'easeOut' }}
        className="md:hidden w-[100vw] mx-auto flex flex-col items-center relative p-0 m-0 border-0 outline-none pointer-events-auto"
      >
        <div
          className="w-full relative p-0 m-0 bg-[#eeede7]"
          style={{ containerType: 'inline-size' }}
        >
          {/* Base Frame ("Moldura") */}
          {hasCustomCover && isVideoMediaUrl(customCardMedia) ? (
            <SmartVideoPlayer
              key={customCardMedia}
              src={customCardMedia}
              loop
              initialMuted
              controlsMode="compact"
              controlsPositionClass="top-6 right-5"
              preserveNaturalRatio={false}
              className="w-full aspect-[3415/6875]"
              videoClassName="w-full h-full object-cover select-none block p-0 m-0 border-none outline-none"
            />
          ) : (
            <img
              src={coverImgSrc}
              alt="Convite Oficial — Laianny & João"
              decoding="async"
              loading="eager"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              onError={() => {
                if (!hasCustomCover) return;
                if (coverRetryCount < 1) {
                  window.setTimeout(() => setCoverRetryCount((c) => c + 1), 350);
                } else if (failedCustomCoverSrc !== customCardMedia) {
                  setFailedCustomCoverSrc(customCardMedia);
                }
              }}
              className={`w-full select-none block p-0 m-0 border-none outline-none bg-[#eeede7] ${
                hasCustomCover ? 'aspect-[3415/6875] object-cover' : 'h-auto'
              }`}
            />
          )}

          {/* Soft parchment readability veil when custom photo/video replaces the parchment stationery */}
          {hasCustomCover && (
            <div
              className="pointer-events-none absolute inset-0 z-[5]"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(238,237,231,0.58) 0%, rgba(238,237,231,0.28) 48%, rgba(238,237,231,0.45) 100%)',
              }}
            />
          )}

          {/* Middle panoramic photo/video inside the frame */}
          {!hasCustomCover && (
            <div
              className="absolute inset-x-0 z-10 overflow-hidden"
              style={{
                top: '43.5%',
                height: '25.2%',
                clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 61.5% 100%, 50% 79%, 38.5% 100%, 0% 100%)',
              }}
            >
              {customMiddlePhoto && (
                <div className="absolute inset-0 bg-[#eeede7]" aria-hidden="true" />
              )}

              <EditableElement
                id="invitation_center_photo"
                field="invitationPhotoUrl"
                isImage
                preserveFrame
                toolbarInside
                loadingMode="lazy"
                className="relative z-10 w-full h-full object-cover"
              />

              {!customMiddlePhoto && isVisualEditing && (
                <div className="pointer-events-none absolute inset-x-0 top-6 z-20 flex justify-center">
                  <span className="bg-[#1b3022]/90 text-white text-[9px] uppercase tracking-widest px-3 py-1 rounded-full shadow">
                    Foto / Vídeo do Convite (Clique para trocar)
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 1. Headline sentence */}
          <div
            className={`absolute inset-x-[10%] flex items-center justify-center text-center z-20 overflow-visible ${
              coverBakedHeadline ? 'bg-[#eeede7]' : 'bg-transparent'
            }`}
            style={{ top: '2.9%', minHeight: '4.2%' }}
          >
            <EditableElement
              id="invitation_headline"
              field="invitationHeadline"
              type="textarea"
              defaultContent="Convidamos você para uma celebração intimista do dia mais esperado das nossas vidas!"
              className={`font-serif font-normal text-[#1b3022] text-center leading-tight w-full ${
                !hasCustomCover && !coverBakedHeadline && !isVisualEditing ? 'opacity-0 pointer-events-none' : ''
              }`}
              style={{
                fontSize: '2.7cqw',
                textShadow: hasCustomCover ? '0 1px 10px rgba(253,250,246,0.92)' : undefined,
              }}
            />
          </div>

          {/* 2. Day number */}
          <div
            className={`absolute inset-x-[20%] flex items-center justify-center text-center z-20 overflow-visible ${
              coverBakedDay ? 'bg-[#eeede7]' : 'bg-transparent'
            }`}
            style={{ top: '7.9%', height: '8.0%' }}
          >
            <EditableElement
              id="invitation_day"
              field="invitationDay"
              defaultContent="07"
              className="font-serif font-light text-[#233829] text-center leading-[0.95] tracking-[0.04em] w-full"
              style={{
                fontSize: '12.2cqw',
                textShadow: hasCustomCover ? '0 2px 12px rgba(253,250,246,0.92)' : undefined,
              }}
            />
          </div>

          {/* 3. Month */}
          <div
            className={`absolute inset-x-[18%] flex items-center justify-center text-center z-20 overflow-visible ${
              coverBakedMonth ? 'bg-[#eeede7]' : 'bg-transparent'
            }`}
            style={{ top: '18.3%', height: '8.0%' }}
          >
            <EditableElement
              id="invitation_month"
              field="invitationMonth"
              defaultContent="MAR"
              className={`font-serif font-light text-[#233829] text-center leading-[0.95] tracking-[0.06em] uppercase w-full ${
                !hasCustomCover && !coverBakedMonth && !isVisualEditing ? 'opacity-0 pointer-events-none' : ''
              }`}
              style={{
                fontSize: '12.2cqw',
                textShadow: hasCustomCover ? '0 2px 12px rgba(253,250,246,0.92)' : undefined,
              }}
            />
          </div>

          {/* 4. Year */}
          <div
            className={`absolute inset-x-[20%] flex items-center justify-center text-center z-20 overflow-visible ${
              coverBakedYear ? 'bg-[#eeede7]' : 'bg-transparent'
            }`}
            style={{ top: '28.6%', height: '8.0%' }}
          >
            <EditableElement
              id="invitation_year"
              field="invitationYear"
              defaultContent="27"
              className={`font-serif font-light text-[#233829] text-center leading-[0.95] tracking-[0.04em] w-full ${
                !hasCustomCover && !coverBakedYear && !isVisualEditing ? 'opacity-0 pointer-events-none' : ''
              }`}
              style={{
                fontSize: '12.2cqw',
                textShadow: hasCustomCover ? '0 2px 12px rgba(253,250,246,0.92)' : undefined,
              }}
            />
          </div>

          {/* 5. Location & Event Time Block */}
          <div
            className={`absolute inset-x-[14%] flex flex-col items-center justify-center text-center z-20 gap-[0.4cqw] px-2 ${
              !hasCustomCover ? 'bg-[#eeede7]' : 'bg-transparent'
            }`}
            style={{ top: '37.9%', height: '5.7%' }}
          >
            <EditableElement
              id="invitation_location_text"
              field="invitationLocationText"
              defaultContent="Cachoeira Acaba Vida"
              className="font-serif font-medium text-[#1b3022] text-center leading-tight w-full"
              style={{
                fontSize: '2.9cqw',
                textShadow: hasCustomCover ? '0 1px 10px rgba(253,250,246,0.95)' : undefined,
              }}
            />
            <EditableElement
              id="invitation_time_text"
              field="eventTime"
              defaultContent="09:30"
              className="font-serif font-normal text-[#1b3022]/90 text-center leading-tight w-full"
              style={{
                fontSize: '2.5cqw',
                textShadow: hasCustomCover ? '0 1px 10px rgba(253,250,246,0.95)' : undefined,
              }}
            />
          </div>

          {/* 6. Bottom crest phrase */}
          <div
            className={`absolute inset-x-[24%] flex items-center justify-center text-center z-20 rounded-md ${
              !hasCustomCover && (customBottom || stylesMap.invitation_bottom_text) ? 'bg-[#eeede7]' : 'bg-transparent'
            }`}
            style={{ top: '87.5%', height: '3.6%' }}
          >
            <EditableElement
              id="invitation_bottom_text"
              field="invitationBottomText"
              defaultContent="Você está convidado!"
              className={`font-display text-[#2a3f30] text-center leading-none w-full ${
                !hasCustomCover && !customBottom && !stylesMap.invitation_bottom_text && !isVisualEditing
                  ? 'opacity-0 pointer-events-none'
                  : ''
              }`}
              style={{
                fontSize: '4.1cqw',
                textShadow: hasCustomCover ? '0 1px 10px rgba(253,250,246,0.95)' : undefined,
              }}
            />
          </div>
        </div>
      </motion.div>

      {/* DESKTOP LAYOUT (>= 768px): Full-width left watercolor aligned bottom-to-bottom with right envelope column */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.75, ease: 'easeOut' }}
        className="hidden md:grid md:grid-cols-12 md:gap-6 lg:gap-8 md:items-stretch w-full max-w-[1140px] mx-auto px-5 lg:px-8 -mt-2 lg:-mt-4"
      >
        {/* Left Column: Edge-to-Edge Alpha-Transparent Watercolor Illustration */}
        <div className="md:col-span-6 flex items-stretch justify-center">
          <div className="relative w-full h-full flex items-end justify-center">
            {isVideoMediaUrl(desktopIllustrationSrc) ? (
              <SmartVideoPlayer
                key={`desktop-invite-${desktopIllustrationSrc}`}
                src={desktopIllustrationSrc}
                loop
                initialMuted
                controlsMode="compact"
                controlsPositionClass="top-4 right-4"
                preserveNaturalRatio
                className="w-full h-auto md:min-h-full rounded-2xl overflow-hidden shadow-lg"
                videoClassName="w-full h-full object-contain object-bottom"
              />
            ) : (
              <EditableElement
                id="invitation_desktop_art"
                field="invitationPhotoUrl"
                isImage
                toolbarInside
                loadingMode="eager"
                defaultContent={DEFAULT_DESKTOP_WATERCOLOR}
                className={`w-full h-auto md:min-h-full object-contain object-bottom select-none ${
                  desktopIllustrationSrc === DEFAULT_DESKTOP_WATERCOLOR
                    ? 'drop-shadow-[0_10px_22px_rgba(27,48,34,0.08)]'
                    : 'mix-blend-multiply'
                }`}
              />
            )}
          </div>
        </div>

        {/* Right Column: Editorial Typography + Stacked Date + Interactive Moss-Green Envelope aligned at bottom */}
        <div className="md:col-span-6 flex flex-col items-center justify-between text-center pt-1 lg:pt-2">
          <div className="flex flex-col items-center w-full">
            <CloudCrest size="sm" className="mb-3" />
            {/* Headline */}
            <EditableElement
              id="invitation_headline"
              field="invitationHeadline"
              type="textarea"
              defaultContent="Convidamos você para uma celebração intimista do dia mais esperado das nossas vidas!"
              className="font-serif text-base lg:text-[18px] text-[#2a3f30]/90 leading-relaxed max-w-md mx-auto text-center"
            />

            {/* Stacked Large Serif Date */}
            <div className="flex flex-col items-center justify-center my-4 lg:my-5 select-none">
              <EditableElement
                id="invitation_day"
                field="invitationDay"
                defaultContent="07"
                className="font-serif font-light text-7xl lg:text-[98px] xl:text-[108px] text-[#233829] leading-[0.9] tracking-[0.04em] text-center tabular-nums"
              />
              <EditableElement
                id="invitation_month"
                field="invitationMonth"
                defaultContent="MAR"
                className="font-serif font-light text-7xl lg:text-[98px] xl:text-[108px] text-[#233829] leading-[0.92] tracking-[0.06em] uppercase text-center"
              />
              <EditableElement
                id="invitation_year"
                field="invitationYear"
                defaultContent="27"
                className="font-serif font-light text-7xl lg:text-[98px] xl:text-[108px] text-[#233829] leading-[0.9] tracking-[0.04em] text-center tabular-nums"
              />
            </div>

            {/* City + Venue + Time */}
            <div className="flex flex-col items-center gap-1 mb-4 lg:mb-5">
              <span className="font-serif text-base lg:text-[18px] text-[#2a3f30]/85 tracking-wide">
                Barreiras - Bahia
              </span>
              <EditableElement
                id="invitation_location_text"
                field="invitationLocationText"
                defaultContent="Cachoeira Acaba Vida"
                className="font-serif text-lg lg:text-[23px] font-medium text-[#1b3022] text-center leading-snug"
              />
              <EditableElement
                id="invitation_time_text"
                field="eventTime"
                defaultContent="09:30"
                className="font-serif text-base lg:text-[21px] text-[#1b3022]/90 text-center leading-snug tabular-nums"
              />
            </div>
          </div>

          {/* Interactive Moss-Green Textured Envelope with Scalloped Card & LJ Monogram */}
          <button
            type="button"
            onClick={triggerOpenLetterModal}
            aria-label="Abrir carta do convite"
            className="group relative mt-auto w-[300px] lg:w-[348px] pt-3 focus:outline-none cursor-pointer transition-transform duration-300 hover:-translate-y-1 active:scale-[0.98]"
          >
            {/* Peeking Scalloped Cream Card inside Envelope */}
            <div className="relative z-10 mx-auto w-[78%] -mb-14 transition-transform duration-300 group-hover:-translate-y-2">
              <div
                className="relative bg-[#fbf7ef] border border-[#6a7254]/35 rounded-t-[28px] rounded-b-md px-5 pt-6 pb-16 shadow-[0_6px_18px_-6px_rgba(27,48,34,0.2)] flex flex-col items-center justify-start"
                style={{
                  boxShadow: 'inset 0 0 0 4px #fbf7ef, inset 0 0 0 5.5px rgba(106,114,84,0.35), 0 8px 20px -8px rgba(27,48,34,0.25)',
                }}
              >
                <img
                  src={logoInitials}
                  alt="Monograma LJ"
                  loading="lazy"
                  decoding="async"
                  className="w-16 lg:w-20 h-auto object-contain opacity-90"
                  style={{
                    filter:
                      'brightness(0) sepia(1) hue-rotate(90deg) saturate(210%) brightness(0.28)',
                  }}
                />
              </div>
            </div>

            {/* Moss-Green Envelope Body */}
            <div
              className="relative z-20 w-full h-[150px] lg:h-[168px] rounded-sm overflow-hidden shadow-[0_18px_32px_-12px_rgba(27,48,34,0.45)] flex items-end justify-center pb-5 px-4"
              style={{
                background:
                  'linear-gradient(155deg, #747d5f 0%, #667052 52%, #596246 100%)',
              }}
            >
              {/* Subtle Paper Envelope V-Seam Lines */}
              <svg
                viewBox="0 0 320 156"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none opacity-40"
              >
                <path
                  d="M0 0 L160 98 L320 0"
                  fill="rgba(255,255,255,0.08)"
                  stroke="rgba(253,250,246,0.35)"
                  strokeWidth="1.2"
                />
                <path
                  d="M0 156 L112 72 M320 156 L208 72"
                  fill="none"
                  stroke="rgba(27,48,34,0.28)"
                  strokeWidth="1"
                />
              </svg>

              {/* Cursive Invitation Crest Phrase */}
              <div className="relative z-10 flex flex-col items-center gap-0.5 pointer-events-none">
                <span className="font-display text-2xl lg:text-[28px] text-[#fdfaf6] leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.28)]">
                  {customBottom || 'Você está convidado!'}
                </span>
                <span className="font-sans text-[9px] uppercase tracking-[0.22em] text-[#fdfaf6]/75 mt-1 opacity-85 group-hover:opacity-100 transition-opacity">
                  Toque para abrir a carta
                </span>
              </div>
            </div>
          </button>
        </div>
      </motion.div>
    </section>
  );
}
