import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import coupleFavorite from '../assets/images/couple-favorite.webp';
import curvedWhiteFlowerStem from '../assets/images/curved_white_flower_stem_transparent.png';
import { CloudBackdrop, CloudCrest } from './CloudDecor';
import EditableElement from './EditableElement';

interface TimelineItineraryProps {
  onNavigate: (path: string, anchorId?: string) => void;
}

export default function TimelineItinerary({ onNavigate }: TimelineItineraryProps) {
  const { settings, updateSettings, isAdminUser, isVisualEditing } = useApp();
  const focusX = Math.min(100, Math.max(0, Number(settings.scheduleCouplePhotoFocusX ?? 50)));
  const focusY = Math.min(100, Math.max(0, Number(settings.scheduleCouplePhotoFocusY ?? 50)));

  const events = [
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
      title: settings.chaLingerieTitle || 'Chá de lingerie',
      dateTimeLine: `${settings.chaLingerieDateText || '27 de Fevereiro de 2027'} · ${
        settings.chaLingerieTimeText || '17:30h'
      }`,
      locationText:
        settings.chaLingerieLocationText ||
        'Rua José do Patrocínio, 515, Novo Horizonte, Barreiras - Bahia',
      mapsHref:
        settings.chaLingerieLocationUrl ||
        'https://maps.google.com/?q=' +
          encodeURIComponent('Rua José do Patrocínio, 515, Novo Horizonte, Barreiras - Bahia'),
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

  return (
    <section
      id="roteiro"
      className="relative bg-[#eeede7] pb-16 md:pb-24 overflow-hidden scroll-mt-20"
    >
      {/* Foto do casal acima da programação: 4:5 no celular, compacta no computador, centralizada por padrão (50%/50%), enquadramento editável e transição suave na base */}
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.7 }}
        className="relative w-full max-w-4xl mx-auto px-0 sm:px-6 pt-4"
      >
        <div className="relative w-full aspect-[4/5] md:aspect-auto md:h-[55vh] md:max-h-[480px] overflow-hidden">
          <EditableElement
            id="schedule_couple_photo"
            field="scheduleCouplePhotoUrl"
            isImage
            preserveFrame
            toolbarInside
            defaultContent={coupleFavorite}
            mediaStyle={{ objectPosition: `${focusX}% ${focusY}%` }}
            className="w-full h-full object-cover block border-0 rounded-none select-none"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 sm:h-32 md:h-36 bg-gradient-to-t from-[#eeede7] via-[#eeede7]/75 via-35% to-transparent"
          />
        </div>

        {/* Ajuste manual de enquadramento direto na página (visível apenas em Edição Direta do Admin) */}
        {isAdminUser && isVisualEditing && (
          <div className="mt-3 mx-4 sm:mx-0 rounded-2xl bg-white/95 border border-[#1b3022]/15 p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3 text-xs font-serif text-[#1b3022]">
            <span className="font-semibold uppercase tracking-[0.14em] text-[10px] text-[#9b7a3c] shrink-0">
              Enquadramento da foto
            </span>
            <label className="flex items-center gap-2 flex-1">
              <span className="text-[11px] w-16 shrink-0">Horizontal</span>
              <input
                type="range"
                min={0}
                max={100}
                value={focusX}
                onChange={(e) => void updateSettings({ scheduleCouplePhotoFocusX: Number(e.target.value) })}
                className="flex-1 accent-[#1b3022] cursor-pointer"
              />
              <span className="text-[11px] tabular-nums w-8 text-right">{focusX}%</span>
            </label>
            <label className="flex items-center gap-2 flex-1">
              <span className="text-[11px] w-14 shrink-0">Vertical</span>
              <input
                type="range"
                min={0}
                max={100}
                value={focusY}
                onChange={(e) => void updateSettings({ scheduleCouplePhotoFocusY: Number(e.target.value) })}
                className="flex-1 accent-[#1b3022] cursor-pointer"
              />
              <span className="text-[11px] tabular-nums w-8 text-right">{focusY}%</span>
            </label>
            <button
              type="button"
              onClick={() => void updateSettings({ scheduleCouplePhotoFocusX: 50, scheduleCouplePhotoFocusY: 50 })}
              className="px-3 py-1.5 rounded-full bg-[#eeede7] hover:bg-[#1b3022] hover:text-white text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0"
            >
              Centralizar
            </button>
          </div>
        )}
      </motion.div>

      <div className="relative pt-12 md:pt-16 px-4 md:px-8">
        <CloudBackdrop variant="light" />

        <div className="max-w-4xl mx-auto relative z-10">
          {/* Cabeçalho com destaques em preto */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-xl mx-auto space-y-2.5 mb-12 sm:mb-16"
          >
            <CloudCrest size="sm" caption="Programação Especial" />
            <h2 className="font-display text-5xl sm:text-6xl text-[#111111] tracking-wide pt-1">
              Programação dos Eventos
            </h2>
            <p className="font-serif italic text-xs sm:text-sm text-[#111111]/75 leading-relaxed">
              Reserve as datas e celebre cada capítulo conosco até o grande sim.
            </p>
          </motion.div>

          {/* Linha do Tempo em S Curvo Contínuo com Flor Branca de Caule Curvo e Delicado */}
          <div className="relative max-w-3xl mx-auto min-h-[680px] sm:min-h-[760px] py-4">
            {/* Flor Botânica Branca Central com caule curvo acompanhando o movimento da linha */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0"
            >
              <img
                src={curvedWhiteFlowerStem}
                alt=""
                className="w-[290px] sm:w-[370px] md:w-[440px] max-w-[90vw] h-auto object-contain opacity-90"
              />
            </div>

            {/* Caminho curvo orgânico descendo em S */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 780"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible"
            >
              <path
                d="M 190,14 C 340,72 365,188 188,274 C 24,354 45,495 210,564 C 350,624 345,720 198,772"
                fill="none"
                stroke="#111111"
                strokeOpacity="0.4"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              {events.map((ev) => (
                <g key={`node-${ev.id}`}>
                  <circle
                    cx={ev.dotPos.cx}
                    cy={ev.dotPos.cy}
                    r="5.5"
                    fill="#eeede7"
                    stroke="#111111"
                    strokeWidth="1.5"
                  />
                  <circle cx={ev.dotPos.cx} cy={ev.dotPos.cy} r="2.2" fill="#111111" />
                </g>
              ))}
            </svg>

            {/* Os 3 Grandes Eventos sem bordas, fundos ou caixas, apenas tipografia sobre a linha */}
            <div className="relative z-20 flex flex-col justify-between gap-16 sm:gap-22 py-6 sm:py-10">
              {events.map((ev, idx) => {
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
                      className={`max-w-[285px] sm:max-w-[345px] px-2 sm:px-4 py-2 ${
                        isRight ? 'text-right ml-auto' : 'text-left mr-auto'
                      }`}
                    >
                      <p className="font-serif italic text-xs sm:text-sm text-[#111111] font-semibold tracking-wide">
                        {ev.dateTimeLine}
                      </p>
                      <h3 className="font-serif text-xl sm:text-2xl font-bold uppercase tracking-[0.08em] text-[#111111] mt-1">
                        {ev.title}
                      </h3>
                      {'mapsHref' in ev && ev.mapsHref ? (
                        <a
                          href={ev.mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block font-serif text-xs sm:text-sm text-[#111111]/80 hover:text-[#9b7a3c] underline underline-offset-4 decoration-[#111111]/25 leading-relaxed mt-1.5 transition-colors"
                        >
                          {ev.locationText}
                        </a>
                      ) : (
                        <p className="font-serif text-xs sm:text-sm text-[#111111]/80 leading-relaxed mt-1.5">
                          {ev.locationText}
                        </p>
                      )}

                      <div className="pt-3">
                        <button
                          type="button"
                          onClick={() => onNavigate(ev.targetPath, ev.targetAnchor)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#111111] hover:bg-[#9b7a3c] text-white font-serif text-[10px] uppercase tracking-[0.16em] font-semibold transition-colors cursor-pointer shadow-xs"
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
        </div>
      </div>
    </section>
  );
}

