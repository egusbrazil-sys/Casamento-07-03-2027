import { useEffect } from 'react';
import { Calendar, Clock, ExternalLink, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL,
  normalizeGitHubUploadsUrl,
} from '../lib/db';
import logoInitials from '../assets/images/logo-iniciais.svg';
import { CloudBackdrop, CloudCrest, CloudDivider } from './CloudDecor';
import EditableElement from './EditableElement';
import GiftList from './GiftList';
import RSVPForm from './RSVPForm';

interface ChaDePanelaPageProps {
  onNavigate: (path: string, anchorId?: string) => void;
}

function EditorialKettleSvg() {
  return (
    <svg viewBox="0 0 72 64" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" className="w-12 h-11 text-[#1b3022]" aria-hidden="true">
      <path d="M22 28 C20 14, 52 14, 50 28" />
      <path d="M18 32 C16 44, 21 52, 36 52 C51 52, 56 44, 54 32 Z" />
      <path d="M24 32 H48 C48 27, 43 24, 36 24 C29 24, 24 27, 24 32 Z" />
      <circle cx="36" cy="21" r="2" stroke="#9b7a3c" />
      <path d="M54 35 L64 27 L62 39 L53 43" />
    </svg>
  );
}

function EditorialSaucepanSvg() {
  return (
    <svg viewBox="0 0 72 64" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" className="w-12 h-11 text-[#1b3022]" aria-hidden="true">
      <path d="M14 29 H48 V45 C48 49, 44 52, 31 52 C18 52, 14 49, 14 45 Z" />
      <path d="M13 29 C16 23, 46 23, 49 29" />
      <path d="M28 24 C28 20, 34 20, 34 24" stroke="#9b7a3c" />
      <path d="M48 33 H64 C65.5 33, 66 36, 64 36 H48" />
      <path d="M10 33 H14" />
    </svg>
  );
}

function EditorialWhiskSvg() {
  return (
    <svg viewBox="0 0 72 64" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" className="w-12 h-11 text-[#1b3022]" aria-hidden="true">
      <path d="M36 12 V32" strokeWidth="1.4" />
      <rect x="33.5" y="10" width="5" height="16" rx="2.5" />
      <path d="M36 28 C25 36, 23 48, 36 53 C49 48, 47 36, 36 28 Z" />
      <path d="M36 28 C30 37, 30 47, 36 53" strokeOpacity="0.65" />
      <path d="M36 28 C42 37, 42 47, 36 53" strokeOpacity="0.65" />
      <circle cx="36" cy="14" r="1" fill="#9b7a3c" stroke="none" />
    </svg>
  );
}

function EditorialTablewareSvg() {
  return (
    <svg viewBox="0 0 72 64" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" className="w-12 h-11 text-[#1b3022]" aria-hidden="true">
      <circle cx="36" cy="34" r="17" />
      <circle cx="36" cy="34" r="11" strokeOpacity="0.45" stroke="#9b7a3c" />
      <path d="M11 18 V34 M9 18 V24 M13 18 V24 M11 34 V50" />
      <path d="M61 18 C64 23, 64 31, 61 36 V50 M61 18 V36" />
    </svg>
  );
}

export default function ChaDePanelaPage({ onNavigate }: ChaDePanelaPageProps) {
  const { settings } = useApp();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  const rawCouplePhotoUrl = (settings.chaPanelaCouplePhotoUrl || '').trim();
  const couplePhotoSrc = normalizeGitHubUploadsUrl(
    rawCouplePhotoUrl || DEFAULT_CHA_PANELA_COUPLE_PHOTO_URL
  );
  const deadlineText = (settings.chaPanelaRsvpDeadline || '').trim() || '25 de janeiro de 2027';
  const dateDisplay = (settings.chaPanelaDateText || '').trim() || '07/fevereiro · domingo · 2027';
  const timeDisplay = (settings.chaPanelaTimeText || '').trim() || '16:30h';
  const locationDisplay = (settings.chaPanelaLocationText || '').trim() || 'Parque das Águas';
  const chaPanelaMapsUrl =
    settings.chaPanelaLocationUrl?.trim() ||
    `https://maps.google.com/?q=${encodeURIComponent(`${locationDisplay}, Barreiras - BA`)}`;

  return (
    <div className="min-h-screen bg-[#eeede7] text-[#1b3022]">
      {/* 1. CAPA DO CHÁ DE PANELA — Foto completa com folga no topo para não ficar atrás do menu, sem moldura/bordas e transição suave apenas na base */}
      <section className="relative w-full bg-[#f4f5f4] flex justify-center">
        <div className="relative w-full max-w-xl mx-auto">
          <EditableElement
            id="cha_panela_couple_photo"
            field="chaPanelaCouplePhotoUrl"
            isImage
            preserveFrame
            hideMediaOverlayButton
            loadingMode="eager"
            defaultContent={couplePhotoSrc}
            className="w-full h-auto block border-0 rounded-none select-none"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 sm:h-20 bg-gradient-to-t from-[#eeede7] via-[#eeede7]/50 to-transparent"
          />
        </div>
      </section>

      {/* 2. CONVITE EDITORIAL, UTENSÍLIOS DE CASA EM SVG E LOCALIZAÇÃO CLICÁVEL */}
      <section className="relative bg-[#eeede7] py-12 md:py-16 px-4 md:px-8 overflow-hidden">
        <CloudBackdrop variant="light" />

        <div className="max-w-5xl mx-auto relative z-10 space-y-12">
          <div className="flex flex-col items-center text-center space-y-5 max-w-2xl mx-auto">
            <CloudCrest size="sm" caption="Chá de Panela" />

            <h1 className="font-display text-5xl sm:text-6xl text-[#1b3022] leading-none">
              <EditableElement
                id="cha_panela_title"
                field="chaPanelaTitle"
                defaultContent="Chá de panela"
                className="text-center"
              />
            </h1>

            <EditableElement
              id="cha_panela_subtitle"
              field="chaPanelaSubtitle"
              defaultContent="Laianny & João"
              className="font-serif text-sm uppercase tracking-[0.24em] text-[#9b7a3c] font-semibold"
            />

            <EditableElement
              id="cha_panela_description"
              field="chaPanelaDescription"
              type="textarea"
              defaultContent="Uma tarde leve de piquenique ao ar livre, cheia de sorrisos, carinho e boas histórias para inaugurarmos a contagem regressiva do nosso novo lar."
              className="font-serif text-sm sm:text-base text-[#2a3f30]/90 max-w-xl leading-relaxed text-center"
            />

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() =>
                  document.getElementById('rsvp-cha-panela')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="px-6 py-3 rounded-full bg-[#1b3022] hover:bg-[#132319] text-white font-serif text-xs font-bold uppercase tracking-[0.18em] transition-colors cursor-pointer shadow-sm"
              >
                Confirmar Presença
              </button>
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('presentes-cha-panela')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="px-6 py-3 rounded-full bg-white/80 hover:bg-white border border-[#1b3022]/20 hover:border-[#9b7a3c] text-[#1b3022] hover:text-[#9b7a3c] font-serif text-xs font-bold uppercase tracking-[0.18em] transition-colors cursor-pointer shadow-xs"
              >
                Ver Lista do Chá
              </button>
            </div>
          </div>

          {/* Faixa de ícones minimalistas em linha fina (Utensílios de Cozinha & Casa) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { title: 'Cafés & Chás', sub: 'Momentos na mesa', Icon: EditorialKettleSvg },
              { title: 'Nossa Cozinha', sub: 'Receitas a dois', Icon: EditorialSaucepanSvg },
              { title: 'Doces Tardes', sub: 'Comida com afeto', Icon: EditorialWhiskSvg },
              { title: 'Mesa Posta', sub: 'Para receber vocês', Icon: EditorialTablewareSvg },
            ].map((item) => {
              const IconComp = item.Icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-[#fdfaf6]/85 border border-[#1b3022]/10 p-4 flex flex-col items-center text-center gap-2 shadow-xs"
                >
                  <IconComp />
                  <p className="font-serif text-xs font-bold text-[#1b3022]">{item.title}</p>
                  <p className="font-serif italic text-[11px] text-[#1b3022]/65">{item.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Card de Localização Clicável com Botão para Google Maps */}
          <div className="rounded-3xl bg-[#fdfaf6]/90 border border-[#1b3022]/10 p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
            <div className="space-y-2.5 max-w-xl">
              <p className="font-serif text-[11px] uppercase tracking-[0.22em] text-[#9b7a3c] font-semibold inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>Onde será o nosso piquenique</span>
              </p>
              <a
                href={chaPanelaMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block font-serif text-xl sm:text-2xl font-bold text-[#1b3022] hover:text-[#9b7a3c] underline underline-offset-4 decoration-[#1b3022]/25 transition-colors"
              >
                {locationDisplay}
              </a>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs sm:text-sm font-serif text-[#1b3022]/85">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#9b7a3c]" />
                  <span>{dateDisplay}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums font-semibold">
                  <Clock className="w-4 h-4 text-[#9b7a3c]" />
                  <span>{timeDisplay}</span>
                </span>
              </div>
              <p className="font-serif italic text-xs text-[#9b7a3c]">
                Confirme sua presença até{' '}
                <EditableElement
                  id="cha_panela_deadline"
                  field="chaPanelaRsvpDeadline"
                  defaultContent={deadlineText}
                  className="inline font-semibold underline decoration-[#9b7a3c]/40"
                />
              </p>
            </div>

            <a
              href={chaPanelaMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#1b3022] hover:bg-[#132319] text-white font-serif text-xs font-bold uppercase tracking-[0.16em] transition-all cursor-pointer shadow-sm shrink-0"
            >
              <MapPin className="w-4 h-4 text-[#C5A059]" />
              <span>Traçar Rota no Mapa</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
          </div>
        </div>
      </section>

      <CloudDivider topColor="#eeede7" bottomColor="#fdfaf6" />

      {/* 3. LISTA DE PRESENTES FILTRADA PARA O CHÁ DE PANELA */}
      <GiftList
        lockedCategory="cha_panela"
        sectionId="presentes-cha-panela"
        titleOverride="Presentes do Chá de Panela"
        subtitleOverride="Utensílios e itens práticos para a nossa casa (R$ 20 a R$ 200), com opção de Pix ou cartão."
        showSubFilters={false}
      />

      <CloudDivider topColor="#fdfaf6" bottomColor="#fdfaf6" />

      {/* 4. FORMULÁRIO DE RSVP EXCLUSIVO PARA O CHÁ DE PANELA */}
      <RSVPForm
        eventType="cha_panela"
        sectionId="rsvp-cha-panela"
        deadlineOverride={deadlineText}
        onNavigate={onNavigate}
      />

      {/* 5. AGRADECIMENTO FINAL COM LOGO DAS INICIAIS (L&J) */}
      <section className="bg-[#fdfaf6] py-14 px-4 text-center border-t border-[#1b3022]/10">
        <div className="max-w-lg mx-auto space-y-5 flex flex-col items-center">
          <h2 className="font-display text-5xl sm:text-6xl text-[#1b3022]">Obrigado!</h2>
          <div className="w-12 h-[1px] bg-[#9b7a3c]/50" />
          <p className="font-serif italic text-sm sm:text-base text-[#1b3022]/80 leading-relaxed">
            Sua presença e carinho tornam os primeiros passos da nossa nova casa ainda mais especiais.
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
    </div>
  );
}

