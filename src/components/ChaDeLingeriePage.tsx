import { useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Calendar, ChevronDown, Clock, ExternalLink, MapPin, Pencil, Settings as SettingsIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_CHA_LINGERIE_BRIDE_PHOTO_URL, normalizeGitHubUploadsUrl } from '../lib/db';
import logoInitials from '../assets/images/logo-iniciais.svg';
import callaLilyEmeraldImg from '../assets/images/calla_lily_emerald_editorial_1797438778663.jpg';
import callaLilyLinenImg from '../assets/images/calla_lily_linen_corner_1797438778930.jpg';
import { CloudBackdrop, CloudCrest, CloudDivider } from './CloudDecor';
import EditableElement from './EditableElement';
import RSVPForm from './RSVPForm';

interface ChaDeLingeriePageProps {
  onNavigate: (path: string, anchorId?: string) => void;
}

const BRIDE_FLOWERS_HAND_PHOTO = '/assets/aistudio/8_20250413_214156_0002_4d91bac3.webp';
const FLORAL_PATTERN_LILAC = '/assets/aistudio/48e9ba6613f3e2ade24c17de314a67f7_1fe4eff9.jpg';
const FLORAL_LINEART_SAGE = '/assets/aistudio/ab5ba96f25d98d99bf392091836db1ae_ed7874d8.jpg';
const LILAC_STEM_WATERCOLOR = '/assets/aistudio/lilac_stem_transparent.png';

/* Efeito visual visível de pétalas lilás em aquarela para Mobile & Desktop */
function LilacPetalsScatter({ density = 'cover' }: { density?: 'cover' | 'section' }) {
  const petals =
    density === 'cover'
      ? [
          { top: '8%', left: '5%', rotate: '-22deg', size: 'w-8 h-12 sm:w-11 sm:h-16', color: '#D8C7EB' },
          { top: '18%', right: '6%', rotate: '28deg', size: 'w-9 h-14 sm:w-12 sm:h-16', color: '#B697D6' },
          { top: '44%', left: '3%', rotate: '16deg', size: 'w-7 h-10 sm:w-10 sm:h-14', color: '#8E63B8' },
          { top: '58%', right: '4%', rotate: '-35deg', size: 'w-8 h-12 sm:w-11 sm:h-16', color: '#D8C7EB' },
          { bottom: '12%', left: '12%', rotate: '42deg', size: 'w-7 h-11 sm:w-10 sm:h-14', color: '#B697D6' },
          { bottom: '10%', right: '14%', rotate: '-18deg', size: 'w-8 h-12 sm:w-11 sm:h-15', color: '#EFE8F5' },
        ]
      : [
          { top: '6%', left: '3%', rotate: '24deg', size: 'w-8 h-12 sm:w-10 sm:h-14', color: '#D8C7EB' },
          { top: '14%', right: '4%', rotate: '-28deg', size: 'w-9 h-13 sm:w-11 sm:h-15', color: '#B697D6' },
          { bottom: '10%', left: '8%', rotate: '-14deg', size: 'w-7 h-11 sm:w-10 sm:h-14', color: '#8E63B8' },
          { bottom: '6%', right: '9%', rotate: '32deg', size: 'w-8 h-12 sm:w-10 sm:h-14', color: '#D8C7EB' },
        ];

  return (
    <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 overflow-hidden z-10">
      {petals.map((p, idx) => (
        <svg
          key={`lilac-petal-${density}-${idx}`}
          viewBox="0 0 40 60"
          className={`absolute ${p.size} opacity-40 sm:opacity-50 drop-shadow-xs`}
          style={{
            top: p.top,
            left: p.left,
            right: p.right,
            bottom: p.bottom,
            transform: `rotate(${p.rotate})`,
          }}
        >
          <path
            d="M20 3 C31 12, 37 29, 31 44 C26 55, 14 55, 9 44 C3 29, 9 12, 20 3 Z"
            fill={p.color}
            fillOpacity="0.68"
            stroke="#8b5ca6"
            strokeOpacity="0.28"
            strokeWidth="0.9"
          />
          <path
            d="M20 12 C21 24, 21 38, 19 48"
            fill="none"
            stroke="#5E3686"
            strokeOpacity="0.22"
            strokeWidth="0.7"
          />
        </svg>
      ))}
    </div>
  );
}

/* Ícones SVG de Alta-Costura em Linha Fina */
function EditorialLingerieSvg() {
  return (
    <svg
      viewBox="0 0 96 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-16 h-12 text-[#1b3022]"
      aria-hidden="true"
    >
      <path d="M18 10 C17 17, 17 22, 18 26" />
      <path d="M44 10 C45 17, 45 22, 44 26" />
      <path d="M12 28 C16 21, 27 21, 31 30 C35 21, 46 21, 50 28 C51 36, 44 41, 33 40 L31 33 L29 40 C18 41, 11 36, 12 28 Z" />
      <path d="M13 38 C22 44, 40 44, 49 38" strokeOpacity="0.65" />
      <path d="M59 25 C69 22, 81 22, 91 25" />
      <path d="M59 25 C64 36, 70 43, 75 45 C80 43, 86 36, 91 25" />
      <circle cx="75" cy="27" r="1.3" stroke="#8b5ca6" />
    </svg>
  );
}

function EditorialSilkSlipSvg() {
  return (
    <svg
      viewBox="0 0 96 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-16 h-12 text-[#1b3022]"
      aria-hidden="true"
    >
      <path d="M38 14 C37 10, 41 6, 43 5" />
      <path d="M58 14 C59 10, 55 6, 53 5" />
      <path d="M37 14 C43 19, 53 19, 59 14" />
      <path d="M37 14 C34 28, 28 43, 24 56" />
      <path d="M59 14 C62 28, 68 43, 72 56" />
      <path d="M24 56 C38 59, 58 59, 72 56" />
      <path d="M48 18 C46 31, 43 44, 41 55" strokeOpacity="0.45" strokeWidth="0.9" />
      <path d="M48 18 C50 31, 53 44, 55 55" strokeOpacity="0.45" strokeWidth="0.9" />
    </svg>
  );
}

function EditorialGamesCocktailSvg() {
  return (
    <svg
      viewBox="0 0 96 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-16 h-12 text-[#1b3022]"
      aria-hidden="true"
    >
      <rect x="20" y="13" width="24" height="35" rx="1.5" />
      <rect x="23" y="16" width="18" height="29" rx="0.8" strokeOpacity="0.4" strokeWidth="0.8" />
      <path d="M32 26 L36 31 L32 36 L28 31 Z" stroke="#8b5ca6" strokeWidth="1" />
      <path d="M51 14 C51 22, 57 29, 63 34 L63 51" />
      <path d="M75 14 C75 22, 69 29, 63 34" />
      <path d="M51 14 C57 16, 69 16, 75 14" />
      <path d="M55 51 C59 49.5, 67 49.5, 71 51" />
      <circle cx="58" cy="20" r="2.2" stroke="#8b5ca6" />
    </svg>
  );
}

function EditorialSelfCareVanitySvg() {
  return (
    <svg
      viewBox="0 0 96 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-16 h-12 text-[#1b3022]"
      aria-hidden="true"
    >
      <ellipse cx="44" cy="27" rx="13" ry="18" />
      <path d="M44 45 V52 M35 54 C39 51, 49 51, 53 54" />
      <path d="M38 19 C38 15, 42 13, 44 13" strokeOpacity="0.45" strokeWidth="0.9" />
      <path d="M22 28 C19.5 28, 19.5 23, 22 23 C24.5 23, 24.5 28, 22 28 Z" />
      <rect x="19" y="28" width="6" height="4" rx="0.8" />
      <path d="M16 32 H28 C29 32, 30 33, 30 35 V49 C30 52, 27 54, 22 54 C17 54, 14 52, 14 49 V35 C14 33, 15 32, 16 32 Z" />
      <rect x="65" y="25" width="7" height="5" rx="0.8" />
      <path d="M63 25 L74 25 L72 21 H65 Z" />
      <path d="M61 30 H76 C79 30, 80 32, 80 35 V49 C80 52, 77 54, 73 54 H64 C60 54, 57 52, 57 49 V35 C57 32, 58 30, 61 30 Z" />
      <circle cx="68.5" cy="42" r="4" stroke="#8b5ca6" strokeWidth="0.95" />
    </svg>
  );
}

const LILAC_PURPLE_PALETTE = [
  { hex: '#EFE8F5', name: 'Lilás Névoa' },
  { hex: '#D8C7EB', name: 'Lavanda Suave' },
  { hex: '#B697D6', name: 'Lilás Clássico' },
  { hex: '#8E63B8', name: 'Roxo Ametista' },
  { hex: '#5E3686', name: 'Roxo Profundo' },
];

export default function ChaDeLingeriePage({ onNavigate }: ChaDeLingeriePageProps) {
  const {
    settings,
    isAdminUser,
    isVisualEditing,
    setIsVisualEditing,
    setActiveAdminTab,
    setIsAdminPanelOpen,
  } = useApp();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  const coverHairFlowersPhoto = normalizeGitHubUploadsUrl(
    settings.chaLingerieBridePhotoUrl || DEFAULT_CHA_LINGERIE_BRIDE_PHOTO_URL
  );
  const deadlineText = settings.chaLingerieRsvpDeadline || '15 de fevereiro de 2027';
  const venueAddress =
    settings.chaLingerieLocationText ||
    'Rua José do Patrocínio, 515, Novo Horizonte, Barreiras - Bahia';
  const venueMapsUrl =
    settings.chaLingerieLocationUrl?.trim() ||
    `https://maps.google.com/?q=${encodeURIComponent(venueAddress)}`;

  const braSize = settings.chaLingerieBraSize || '42 / M';
  const pantySize = settings.chaLingeriePantySize || 'P';
  const pajamaSize = settings.chaLingeriePajamaSize || 'P';

  const eventsCurve = [
    {
      id: 'cha-panela',
      title: settings.chaPanelaTitle || 'Chá de panela',
      dateTimeLine: `${settings.chaPanelaDateText || '07 de Fevereiro de 2027'} · ${
        settings.chaPanelaTimeText || '16:30h'
      }`,
      locationText: settings.chaPanelaLocationText || 'Parque das Águas',
      targetPath: '/cha-de-panela',
      targetAnchor: undefined as string | undefined,
      align: 'left' as const,
      dotPos: { cx: 295, cy: 138 },
    },
    {
      id: 'cha-lingerie',
      title: settings.chaLingerieTitle || 'Chá de Lingerie',
      dateTimeLine: `${settings.chaLingerieDateText || '27 de Fevereiro de 2027'} · ${
        settings.chaLingerieTimeText || '17:30h'
      }`,
      locationText: venueAddress,
      mapsHref: venueMapsUrl,
      targetPath: '/cha-de-lingerie',
      targetAnchor: undefined as string | undefined,
      align: 'right' as const,
      dotPos: { cx: 112, cy: 405 },
    },
    {
      id: 'casamento',
      title: 'Casamento',
      dateTimeLine: `${settings.eventDate || 'Domingo, 07 de Março de 2027'} · ${
        settings.eventTime || '09:30'
      }`,
      locationText: settings.eventLocation || 'Cachoeira Acaba Vida',
      targetPath: '/',
      targetAnchor: 'rsvp-section',
      align: 'left' as const,
      dotPos: { cx: 288, cy: 655 },
    },
  ];

  const suggestions = [
    {
      id: 'sug_1',
      titleField: 'chaLingerieSug1Title' as const,
      descField: 'chaLingerieSug1Desc' as const,
      defaultTitle: settings.chaLingerieSug1Title || 'Renda & Tule',
      defaultDesc:
        settings.chaLingerieSug1Desc ||
        'Conjuntos delicados em renda floral ou tule transparente em lavanda, uva ou vinho.',
      sizeHint: `Sutiã: ${braSize} · Calcinha: ${pantySize}`,
      Illustration: EditorialLingerieSvg,
    },
    {
      id: 'sug_2',
      titleField: 'chaLingerieSug2Title' as const,
      descField: 'chaLingerieSug2Desc' as const,
      defaultTitle: settings.chaLingerieSug2Title || 'Cetim & Seda',
      defaultDesc:
        settings.chaLingerieSug2Desc ||
        'Camisolas curtas, robes leves e baby-dolls de toque macio para noites especiais.',
      sizeHint: `Pijamas: ${pajamaSize}`,
      Illustration: EditorialSilkSlipSvg,
    },
    {
      id: 'sug_3',
      titleField: 'chaLingerieSug3Title' as const,
      descField: 'chaLingerieSug3Desc' as const,
      defaultTitle: settings.chaLingerieSug3Title || 'Pijamas Confortáveis',
      defaultDesc:
        settings.chaLingerieSug3Desc ||
        'Conjuntinhos de short e blusa em algodão, modal ou malha leve.',
      sizeHint: `Tamanho ${pajamaSize}`,
      Illustration: EditorialGamesCocktailSvg,
    },
    {
      id: 'sug_4',
      titleField: 'chaLingerieSug4Title' as const,
      descField: 'chaLingerieSug4Desc' as const,
      defaultTitle: settings.chaLingerieSug4Title || 'Toques Especiais',
      defaultDesc:
        settings.chaLingerieSug4Desc ||
        'Body rendado, espartilho suave, óleos perfumados ou acessórios divertidos para o enxoval.',
      sizeHint: 'Beleza & bem-estar',
      Illustration: EditorialSelfCareVanitySvg,
    },
  ];

  return (
    <div className="min-h-screen bg-[#eeede7] text-[#1b3022]">
      {/* 1. ABERTURA RESTAURADA — Moldura oval com costura delicada sobre fundo floral suave */}
      <section className="relative w-full min-h-[100svh] flex flex-col items-center justify-between overflow-hidden bg-[#f6f4ef] pt-24 sm:pt-28 pb-12 sm:pb-16 px-5 sm:px-8 text-center">
        {/* Fundo floral em aquarela ultra suave com mais transparência */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.14]"
          style={{ backgroundImage: `url('${FLORAL_PATTERN_LILAC}')` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.09] mix-blend-multiply bg-cover bg-center"
          style={{ backgroundImage: `url('${FLORAL_LINEART_SAGE}')` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#f6f4ef]/65 via-[#f6f4ef]/35 to-[#eeede7]/70"
        />
        <LilacPetalsScatter density="cover" />

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65 }}
          className="relative z-20 w-full max-w-xl mx-auto flex flex-col items-center gap-4 sm:gap-5"
        >
          <div className="space-y-1">
            <p className="font-serif text-[10px] sm:text-xs uppercase tracking-[0.26em] text-[#7c5699]">
              Convite Especial · Chá de Lingerie
            </p>
            <div className="font-display text-5xl sm:text-6xl text-[#1b3022] leading-[1.05]">
              <EditableElement
                id="cha_lingerie_subtitle"
                field="chaLingerieSubtitle"
                defaultContent="Laianny"
                className="text-center text-[#1b3022]"
              />
            </div>
          </div>

          {/* Moldura oval branca com borda costurada/tracejada interna e foto nítida sem névoa */}
          <div className="w-[275px] sm:w-[325px] md:w-[355px] aspect-[3/4] rounded-[50%] bg-[#fdfbf7] border-2 border-white shadow-[0_14px_40px_rgba(27,48,34,0.08)] p-[5px] sm:p-[6px] my-1 sm:my-2">
            <div className="w-full h-full rounded-[50%] border border-dashed border-[#c9c0b1] p-[5px] sm:p-[6px]">
              <div className="relative w-full h-full rounded-[50%] overflow-hidden bg-[#f4f2f7]">
                <EditableElement
                  id="cha_lingerie_bride_cover"
                  field="chaLingerieBridePhotoUrl"
                  isImage
                  preserveFrame
                  toolbarInside
                  loadingMode="eager"
                  defaultContent={coverHairFlowersPhoto}
                  className="w-full h-full object-cover object-top select-none block"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 sm:space-y-3.5 pt-1 flex flex-col items-center">
            <h1 className="font-serif font-light uppercase tracking-[0.14em] text-[42px] sm:text-[54px] md:text-[60px] text-[#1b3022] leading-[1.08] max-w-[300px] sm:max-w-[460px] mx-auto text-center">
              <EditableElement
                id="cha_lingerie_title"
                field="chaLingerieTitle"
                defaultContent="Chá de Lingerie"
                className="text-center text-[#1b3022]"
              />
            </h1>

            <p className="font-serif italic text-xs sm:text-sm text-[#8b5ca6] tracking-wide">
              Dress code · Lilás &amp; Roxo
            </p>

            <div className="font-serif text-sm sm:text-[15px] text-[#1b3022]/85 leading-relaxed max-w-[340px] sm:max-w-md mx-auto pt-1">
              <EditableElement
                id="cha_lingerie_phrase"
                field="chaLingeriePhrase"
                type="textarea"
                defaultContent="Celebrando a beleza de viver uma nova fase, com leveza, amor e sorrisos."
                className="text-center"
              />
            </div>

            <div className="w-10 h-px bg-[#b697d6]/80 mx-auto my-1" aria-hidden="true" />

            <div className="space-y-1.5">
              <div className="font-serif text-[12px] sm:text-sm uppercase tracking-[0.22em] text-[#1b3022]">
                <EditableElement
                  id="cha_lingerie_date"
                  field="chaLingerieDateText"
                  defaultContent="27 de Fevereiro de 2027"
                  className="text-center"
                />
              </div>
              <div className="font-serif text-xs sm:text-sm uppercase tracking-[0.24em] text-[#8b5ca6] tabular-nums">
                <EditableElement
                  id="cha_lingerie_time"
                  field="chaLingerieTimeText"
                  defaultContent="17:30h"
                  className="text-center tabular-nums"
                />
              </div>
            </div>
          </div>
        </motion.div>

        <div className="relative z-20 pt-8 flex justify-center">
          <button
            type="button"
            onClick={() =>
              document.getElementById('lingerie-floral-story')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="inline-flex flex-col items-center gap-0.5 px-6 py-2.5 rounded-full bg-white/95 hover:bg-white border border-[#8b5ca6]/20 text-[#1b3022] hover:text-[#8b5ca6] cursor-pointer transition-colors shadow-xs"
          >
            <span className="font-serif text-[10px] uppercase tracking-[0.22em] font-semibold">
              Descobrir
            </span>
            <ChevronDown className="w-4 h-4 animate-bounce" />
          </button>
        </div>
      </section>

      <CloudDivider topColor="#eeede7" bottomColor="#fdfaf6" />

      {/* 2. HISTÓRIA EDITORIAL (Foto arredondada elegante + Card Escuro Arredondado) */}
      <section
        id="lingerie-floral-story"
        className="relative bg-[#fdfaf6] pt-10 md:pt-14 pb-16 md:pb-24 overflow-hidden scroll-mt-16"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.1] mix-blend-multiply bg-cover bg-center"
          style={{ backgroundImage: `url('${FLORAL_PATTERN_LILAC}')` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#fdfaf6] via-transparent to-[#fdfaf6]"
        />

        {/* 2 colunas arredondadas */}
        <div className="max-w-6xl mx-auto px-4 md:px-8 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
            className="lg:col-span-6 relative"
          >
            <div className="relative overflow-hidden aspect-[4/5] rounded-3xl shadow-md border border-[#1b3022]/10">
              <img
                src={BRIDE_FLOWERS_HAND_PHOTO}
                alt="Laianny segurando flores brancas"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top select-none block"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#fdfaf6]/70 to-transparent"
              />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, delay: 0.08 }}
            className="lg:col-span-6 relative rounded-3xl bg-[#1b3022] text-[#fdfaf6] overflow-hidden shadow-lg"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 relative min-h-[240px] sm:min-h-full overflow-hidden">
                <img
                  src={callaLilyEmeraldImg}
                  alt="Copo-de-leite branco em fundo verde musgo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center select-none"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-transparent via-[#1b3022]/15 to-[#1b3022]"
                />
              </div>

              <div className="sm:col-span-7 p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <p className="font-serif text-[10px] uppercase tracking-[0.28em] text-[#C5A059]">
                    Para Mulheres Especiais
                  </p>
                  <h2 className="font-display text-4xl sm:text-5xl text-[#fdfaf6] leading-tight">
                    Queridas amigas,
                  </h2>
                  <p className="font-serif text-sm sm:text-base text-[#fdfaf6]/85 leading-relaxed">
                    Antes de subirmos ao altar, preparamos um encontro leve, íntimo e elegante para celebrarmos juntas esta nova fase.
                  </p>
                  <p className="font-serif italic text-xs sm:text-sm text-[#e3dce9]/90 leading-relaxed">
                    Vista um toque sutil de lilás ou roxo e traga seu carinho para uma tarde de conversas, jogos e boas memórias.
                  </p>
                </div>

                <div className="pt-4 border-t border-white/15 space-y-3">
                  <p className="font-serif text-xs text-[#fdfaf6]/75">
                    Confirmação até{' '}
                    <EditableElement
                      id="cha_lingerie_deadline_card"
                      field="chaLingerieRsvpDeadline"
                      defaultContent={deadlineText}
                      className="inline text-[#fdfaf6] font-semibold"
                    />
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById('rsvp-cha-lingerie')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#fdfaf6] hover:bg-[#e3dce9] text-[#1b3022] font-serif text-xs font-bold uppercase tracking-[0.16em] transition-colors cursor-pointer"
                  >
                    <span>Confirmar presença</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <CloudDivider topColor="#fdfaf6" bottomColor="#eeede7" />

      {/* 3. PROGRAMAÇÃO EM "S" + LOCALIZAÇÃO CLICÁVEL COM PÉTALAS LILÁS (Mobile + Desktop) + PALETA LILÁS/ROXO */}
      <section className="relative bg-[#eeede7] py-16 md:py-24 px-4 md:px-8 overflow-hidden">
        <CloudBackdrop variant="lilac" />
        <LilacPetalsScatter density="section" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.05] mix-blend-multiply bg-cover bg-center"
          style={{ backgroundImage: `url('${FLORAL_LINEART_SAGE}')` }}
        />

        <div className="max-w-4xl mx-auto relative z-10 space-y-12">
          <div className="text-center space-y-2.5">
            <CloudCrest size="sm" caption="Programação dos Eventos" />
            <h2 className="font-display text-5xl sm:text-6xl text-[#1b3022] pt-1">
              Dias &amp; Horários
            </h2>
            <p className="font-serif italic text-xs sm:text-sm text-[#1b3022]/75 max-w-lg mx-auto">
              Os três grandes momentos da nossa celebração até o altar.
            </p>
          </div>

          {/* Linha do Tempo em S Curvo Contínuo com Flor Lilás Central */}
          <div className="relative max-w-3xl mx-auto min-h-[680px] sm:min-h-[760px] py-4">
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0"
            >
              <img
                src={LILAC_STEM_WATERCOLOR}
                alt=""
                referrerPolicy="no-referrer"
                className="w-[290px] sm:w-[370px] md:w-[440px] max-w-[90vw] h-auto object-contain opacity-90"
              />
            </div>

            <svg
              aria-hidden="true"
              viewBox="0 0 400 780"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible"
            >
              <path
                d="M 190,14 C 340,72 365,188 188,274 C 24,354 45,495 210,564 C 350,624 345,720 198,772"
                fill="none"
                stroke="#1b3022"
                strokeOpacity="0.45"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              {eventsCurve.map((ev) => (
                <g key={`curve-node-${ev.id}`}>
                  <circle
                    cx={ev.dotPos.cx}
                    cy={ev.dotPos.cy}
                    r="5.5"
                    fill="#eeede7"
                    stroke="#8b5ca6"
                    strokeWidth="1.6"
                  />
                  <circle cx={ev.dotPos.cx} cy={ev.dotPos.cy} r="2.2" fill="#1b3022" />
                </g>
              ))}
            </svg>

            <div className="relative z-20 flex flex-col justify-between gap-20 sm:gap-24 py-6 sm:py-10">
              {eventsCurve.map((ev, idx) => {
                const isRight = ev.align === 'right';
                return (
                  <motion.div
                    key={ev.id}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.55, delay: idx * 0.1 }}
                    className={`w-full flex ${isRight ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[280px] sm:max-w-[340px] px-2 sm:px-4 py-2 ${
                        isRight ? 'text-right ml-auto' : 'text-left mr-auto'
                      }`}
                    >
                      <p className="font-serif italic text-xs sm:text-sm text-[#8b5ca6] font-semibold tracking-wide">
                        {ev.dateTimeLine}
                      </p>
                      <h3 className="font-serif text-xl sm:text-2xl font-bold uppercase tracking-[0.08em] text-[#1b3022] mt-1">
                        {ev.title}
                      </h3>
                      {'mapsHref' in ev && ev.mapsHref ? (
                        <a
                          href={ev.mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block font-serif text-xs sm:text-sm text-[#1b3022]/80 hover:text-[#8b5ca6] underline underline-offset-4 decoration-[#1b3022]/25 leading-relaxed mt-1 transition-colors"
                        >
                          {ev.locationText}
                        </a>
                      ) : (
                        <p className="font-serif text-xs sm:text-sm text-[#1b3022]/80 leading-relaxed mt-1">
                          {ev.locationText}
                        </p>
                      )}
                      <div className="pt-3">
                        <button
                          type="button"
                          onClick={() => onNavigate(ev.targetPath, ev.targetAnchor)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1b3022] hover:bg-[#8b5ca6] text-white font-serif text-[11px] uppercase tracking-[0.14em] transition-colors cursor-pointer"
                        >
                          <span>Confirmar presença</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* Local Oficial Clicável + Paleta (APENAS TONS DE LILÁS E ROXO) em Cards Arredondados */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 items-stretch">
            <div className="relative rounded-3xl bg-white/85 border border-[#8b5ca6]/18 p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-5">
              <div className="space-y-3.5">
                <p className="font-serif text-[11px] uppercase tracking-[0.24em] text-[#8b5ca6] font-semibold inline-flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5" />
                  Local do Chá de Lingerie
                </p>
                <h3 className="font-display text-4xl text-[#1b3022]">Onde nos encontramos</h3>
                <a
                  href={venueMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block font-serif text-base font-semibold text-[#1b3022] hover:text-[#8b5ca6] underline underline-offset-4 decoration-[#8b5ca6]/40 leading-relaxed transition-colors"
                >
                  <EditableElement
                    id="cha_lingerie_location"
                    field="chaLingerieLocationText"
                    defaultContent={venueAddress}
                    className="inline"
                  />
                </a>
                <div className="flex flex-wrap items-center gap-4 text-xs font-serif text-[#1b3022]/85 pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#8b5ca6]" />
                    <span>{settings.chaLingerieDateText || '27 de Fevereiro de 2027'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums font-semibold">
                    <Clock className="w-3.5 h-3.5 text-[#8b5ca6]" />
                    <span>{settings.chaLingerieTimeText || '17:30h'}</span>
                  </span>
                </div>
                <p className="font-serif italic text-xs text-[#9b7a3c]">
                  Confirme sua presença até {deadlineText}
                </p>
              </div>

              <div>
                <a
                  href={venueMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#1b3022] hover:bg-[#8b5ca6] text-white font-serif text-xs font-bold uppercase tracking-[0.16em] transition-colors shadow-xs"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Traçar Rota no Mapa</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              </div>
            </div>

            <div className="relative rounded-3xl bg-white/85 border border-[#8b5ca6]/18 p-6 sm:p-8 shadow-sm space-y-4">
              <p className="font-serif text-[11px] uppercase tracking-[0.24em] text-[#8b5ca6] font-semibold">
                Paleta do Encontro
              </p>
              <h3 className="font-display text-4xl text-[#1b3022]">
                <EditableElement
                  id="cha_lingerie_dresscode_title"
                  field="chaLingerieDressCodeTitle"
                  defaultContent="Lilás & Roxo"
                  className="inline"
                />
              </h3>
              <EditableElement
                id="cha_lingerie_dresscode_desc"
                field="chaLingerieDressCodeDesc"
                type="textarea"
                defaultContent="Para deixarmos a tarde em perfeita sintonia, sugerimos vestir qualquer tom de lilás ou roxo — dos mais suaves e lavanda aos mais profundos e elegantes."
                className="font-serif text-xs sm:text-sm text-[#1b3022]/85 leading-relaxed max-w-md"
              />

              {/* Paleta EXCLUSIVAMENTE em tons de Lilás & Roxo */}
              <div
                className="flex flex-wrap items-center gap-3.5 pt-2"
                aria-label="Paleta Dress code Lilás e Roxo"
              >
                {LILAC_PURPLE_PALETTE.map((swatch) => (
                  <div key={swatch.hex} className="flex flex-col items-center gap-1.5">
                    <span
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-full shadow-sm border border-[#1b3022]/10"
                      style={{ backgroundColor: swatch.hex }}
                      title={swatch.name}
                    />
                    <span className="font-serif text-[9px] uppercase tracking-wider text-[#1b3022]/65">
                      {swatch.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <CloudDivider topColor="#eeede7" bottomColor="#fdfaf6" />

      {/* 4. GUIA DE PRESENTES E MEDIDAS EDITÁVEIS (Cards arredondados) */}
      <section
        id="sugestoes-cha-lingerie"
        className="relative bg-[#fdfaf6] py-16 md:py-22 px-4 md:px-8 max-w-5xl mx-auto space-y-12 scroll-mt-24 overflow-hidden"
      >
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <CloudCrest size="sm" caption="Guia de Presentes & Medidas" />
          <h2 className="font-display text-5xl sm:text-6xl text-[#1b3022] leading-none pt-1">
            Sugestões para o Chá
          </h2>
          <p className="font-serif text-xs sm:text-sm text-[#1b3022]/75 leading-relaxed">
            Reunimos referências delicadas e todas as medidas da noiva para facilitar a sua escolha.
          </p>
        </div>

        {/* Faixa arredondada de medidas */}
        <div className="rounded-3xl bg-white/85 border border-[#8b5ca6]/15 py-6 px-6 text-center space-y-2 shadow-xs">
          <p className="font-serif text-[10px] uppercase tracking-[0.26em] text-[#8b5ca6] font-semibold">
            Medidas da Noiva
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 font-serif text-base sm:text-lg font-semibold text-[#1b3022] tracking-wide">
            <span className="inline-flex items-center gap-1.5">
              <span>Sutiã:</span>
              <EditableElement
                id="cha_lingerie_bra_size"
                field="chaLingerieBraSize"
                defaultContent={braSize}
                className="inline font-semibold text-[#8b5ca6]"
              />
            </span>
            <span className="text-[#9b7a3c] font-normal">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span>Calcinha:</span>
              <EditableElement
                id="cha_lingerie_panty_size"
                field="chaLingeriePantySize"
                defaultContent={pantySize}
                className="inline font-semibold text-[#8b5ca6]"
              />
            </span>
            <span className="text-[#9b7a3c] font-normal">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span>Pijamas:</span>
              <EditableElement
                id="cha_lingerie_pajama_size"
                field="chaLingeriePajamaSize"
                defaultContent={pajamaSize}
                className="inline font-semibold text-[#8b5ca6]"
              />
            </span>
          </div>
        </div>

        {/* 4 Sugestões em Cards Arredondados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {suggestions.map((card, idx) => {
            const IllustrationComp = card.Illustration;
            return (
              <motion.article
                key={card.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: idx * 0.06 }}
                className="flex flex-col justify-between gap-3 rounded-3xl bg-white/90 border border-[#8b5ca6]/15 p-6 sm:p-7 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#1b3022]">
                      <EditableElement
                        id={`cha_lingerie_${card.id}_title`}
                        field={card.titleField}
                        defaultContent={card.defaultTitle}
                      />
                    </h3>
                    <p className="font-serif text-xs uppercase tracking-[0.16em] text-[#8b5ca6] font-semibold">
                      {card.sizeHint}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <IllustrationComp />
                  </div>
                </div>

                <EditableElement
                  id={`cha_lingerie_${card.id}_desc`}
                  field={card.descField}
                  type="textarea"
                  defaultContent={card.defaultDesc}
                  className="font-serif text-sm text-[#1b3022]/80 leading-relaxed"
                />
              </motion.article>
            );
          })}
        </div>

        {/* Fechamento Botânico com Copo-de-Leite Realista integrado ao papel */}
        <div className="pt-4">
          <div className="relative w-full h-36 sm:h-44 rounded-3xl overflow-hidden">
            <img
              src={callaLilyLinenImg}
              alt="Copos-de-leite brancos com folhagem verde"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center mix-blend-multiply opacity-90 select-none"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#fdfaf6] via-transparent to-[#fdfaf6]"
            />
          </div>
        </div>
      </section>

      <CloudDivider topColor="#fdfaf6" bottomColor="#fdfaf6" />

      {/* 5. CONFIRMAÇÃO DE PRESENÇA (RSVP exclusivo do Chá de Lingerie com whitelist própria isolada) */}
      <RSVPForm
        eventType="cha_lingerie"
        sectionId="rsvp-cha-lingerie"
        deadlineOverride={deadlineText}
        onNavigate={onNavigate}
      />

      {/* 6. AGRADECIMENTO FINAL COM LOGO DAS INICIAIS (L&J), assim como no Chá de Panela */}
      <section className="bg-[#fdfaf6] py-14 px-4 text-center border-t border-[#8b5ca6]/15">
        <div className="max-w-lg mx-auto space-y-5 flex flex-col items-center">
          <h2 className="font-display text-5xl sm:text-6xl text-[#1b3022]">Obrigado!</h2>
          <div className="w-12 h-[1px] bg-[#8b5ca6]/50" />
          <p className="font-serif italic text-sm sm:text-base text-[#1b3022]/80 leading-relaxed">
            Sua presença e carinho tornam este encontro ainda mais leve, especial e inesquecível.
            Mal posso esperar para celebrarmos juntas!
          </p>
          <img
            src={logoInitials}
            alt="Logo Laianny e João"
            loading="lazy"
            decoding="async"
            className="w-20 h-auto object-contain pt-2"
            style={{ filter: 'brightness(0) sepia(1) hue-rotate(100deg) saturate(300%) contrast(150%) brightness(0.25)' }}
          />
        </div>
      </section>

      {/* Botão flutuante discreto de Edição Direta para Admin autenticado */}
      {isAdminUser && (
        <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVisualEditing(!isVisualEditing)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[11px] font-serif font-bold uppercase tracking-[0.14em] shadow-lg transition-colors cursor-pointer ${
              isVisualEditing
                ? 'bg-[#8b5ca6] text-white'
                : 'bg-[#1b3022] text-white hover:bg-[#132319]'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{isVisualEditing ? 'Concluir edição' : 'Editar página'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveAdminTab('cha_lingerie');
              setIsAdminPanelOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#fdfaf6] text-[#1b3022] border border-[#1b3022]/25 hover:border-[#8b5ca6] text-[11px] font-serif font-bold uppercase tracking-[0.14em] shadow-lg transition-colors cursor-pointer"
          >
            <SettingsIcon className="w-3.5 h-3.5 text-[#8b5ca6]" />
            <span className="hidden sm:inline">Painel Chá</span>
          </button>
        </div>
      )}
    </div>
  );
}

