import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import callaLilyStemVerticalImg from '../assets/images/calla_lily_linen_corner_1797438778930.jpg';

export type ScheduleEventId = 'cha_panela' | 'cha_lingerie' | 'casamento';

interface CurvedEventsScheduleProps {
  activeEventId?: ScheduleEventId;
  onNavigate: (path: string, anchorId?: string) => void;
}

const LINGERIE_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Rua+Jos%C3%A9+do+Patroc%C3%ADnio,+515,+Novo+Horizonte,+Barreiras+-+Bahia';

function FineLineChaPanelaIcon() {
  return (
    <svg
      viewBox="0 0 88 88"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-12 h-12 sm:w-16 sm:h-16 text-[#1b3022]/80"
      aria-hidden="true"
    >
      <path d="M18 44 L44 21 L70 44" />
      <path d="M25 38 V68 H63 V38" />
      <ellipse cx="44" cy="54" rx="11" ry="8.5" />
      <path d="M35 48 C35 44, 53 44, 53 48" />
      <circle cx="44" cy="43" r="1.8" />
      <path d="M33 53 C28 52, 27 47, 30 45" />
      <path d="M55 51 C60 50, 61 57, 55 58" />
      <path d="M41 37 C40 34, 42 32, 41 30" strokeOpacity="0.55" />
      <path d="M47 36 C48 33, 46 31, 47 29" strokeOpacity="0.55" />
    </svg>
  );
}

function FineLineChaLingerieIcon() {
  return (
    <svg
      viewBox="0 0 88 88"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-12 h-12 sm:w-16 sm:h-16 text-[#1b3022]/80"
      aria-hidden="true"
    >
      <path d="M44 20 C44 17, 48 16, 48 20 C48 23, 44 24, 44 26 L22 38 H66 L44 26" />
      <path d="M31 38 L29 52 C35 55, 53 55, 59 52 L57 38" />
      <path d="M37 38 L37 45 C40 48, 48 48, 51 45 L51 38" />
      <path d="M44 55 V70" strokeOpacity="0.65" />
      <path d="M44 63 C38 61, 36 57, 40 55" stroke="#7c668f" />
      <path d="M44 63 C50 61, 52 57, 48 55" stroke="#7c668f" />
      <path d="M65 26 V32 M62 29 H68" stroke="#9b7a3c" strokeOpacity="0.75" />
    </svg>
  );
}

function FineLineCasamentoIcon() {
  return (
    <svg
      viewBox="0 0 88 88"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-12 h-12 sm:w-16 sm:h-16 text-[#1b3022]/80"
      aria-hidden="true"
    >
      <path d="M22 68 V41 C22 25, 66 25, 66 41 V68" strokeOpacity="0.45" />
      <path d="M16 68 H72" strokeOpacity="0.45" />
      <circle cx="38" cy="49" r="11" />
      <circle cx="50" cy="49" r="11" />
      <path d="M44 24 L48 28 L44 33 L40 28 Z" stroke="#9b7a3c" />
      <path d="M35 21 L36 24 M53 21 L52 24 M44 17 V20" stroke="#9b7a3c" strokeOpacity="0.8" />
    </svg>
  );
}

function HairlineArrowIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-3 h-3 shrink-0"
      aria-hidden="true"
    >
      <path d="M4 12 L12 4" />
      <path d="M5.5 4 H12 V10.5" />
    </svg>
  );
}

export default function CurvedEventsSchedule({
  activeEventId,
  onNavigate,
}: CurvedEventsScheduleProps) {
  const { settings } = useApp();

  const events = [
    {
      id: 'cha_panela' as const,
      day: '07',
      month: 'FEV',
      weekday: 'Dom',
      time: '16:30h',
      dateTimeLine: '07 de fevereiro · 16:30h',
      title: 'Chá de panela',
      locationText: 'Parque das Águas',
      mapsHref: undefined as string | undefined,
      targetPath: '/cha-de-panela',
      targetAnchor: undefined as string | undefined,
      Icon: FineLineChaPanelaIcon,
    },
    {
      id: 'cha_lingerie' as const,
      day: '27',
      month: 'FEV',
      weekday: 'Sáb',
      time: '17:30h',
      dateTimeLine: '27 de fevereiro · 17:30h',
      title: 'Chá de lingerie',
      locationText: 'Rua José do Patrocínio, 515, Novo Horizonte, Barreiras - Bahia',
      mapsHref: LINGERIE_MAPS_URL,
      targetPath: '/cha-de-lingerie',
      targetAnchor: undefined as string | undefined,
      Icon: FineLineChaLingerieIcon,
    },
    {
      id: 'casamento' as const,
      day: '07',
      month: 'MAR',
      weekday: 'Dom',
      time: settings.eventTime || '09:30h',
      dateTimeLine: `${settings.eventDate || '07 de março de 2027'} · ${settings.eventTime || '09:30'}`,
      title: 'Casamento',
      locationText: settings.eventLocation || 'Cachoeira Acaba Vida',
      mapsHref: undefined as string | undefined,
      targetPath: '/',
      targetAnchor: 'rsvp-section',
      Icon: FineLineCasamentoIcon,
    },
  ];

  return (
    <div className="w-full max-w-3xl mx-auto space-y-12">
      {/* Calendário Minimalista Flutuante — Sem caixa externa, apenas filetes horizontais/verticais */}
      <div className="grid grid-cols-3 border-y border-[#1b3022]/15 divide-x divide-[#1b3022]/12 text-center py-4 sm:py-5">
        {events.map((ev) => {
          const isHighlighted = activeEventId === ev.id;
          return (
            <button
              key={`cal-${ev.id}`}
              type="button"
              onClick={() => onNavigate(ev.targetPath, ev.targetAnchor)}
              className="px-2 py-1 flex flex-col items-center justify-center group cursor-pointer focus-visible:outline-none"
            >
              <span className="font-serif text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#1b3022]/60 group-hover:text-[#1b3022] transition-colors">
                {ev.month} · {ev.weekday}
              </span>
              <div className="relative inline-flex items-center justify-center mt-1.5">
                <span
                  className={`font-serif text-3xl sm:text-4xl tabular-nums relative z-10 transition-colors ${
                    isHighlighted
                      ? 'font-semibold text-[#1b3022]'
                      : 'font-light text-[#1b3022]/75 group-hover:text-[#1b3022]'
                  }`}
                >
                  {ev.day}
                </span>
                {isHighlighted && (
                  <svg
                    viewBox="0 0 72 56"
                    fill="none"
                    className="pointer-events-none absolute -inset-x-3.5 -inset-y-1.5 w-[64px] sm:w-[70px] h-[50px] sm:h-[54px] text-[#1b3022]"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 24 C10 10, 48 6, 58 20 C67 34, 48 49, 25 46 C7 43, 6 24, 19 15"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </div>
              <span className="font-serif text-[11px] text-[#9b7a3c] mt-1 tabular-nums">
                {ev.time}
              </span>
            </button>
          );
        })}
      </div>

      {/* Linha Sinuosa Unificada (Idêntica no Celular e no Computador) + Caule Botânico de Copo-de-Leite */}
      <div className="relative max-w-2xl mx-auto py-3">
        {/* Haste botânica sutil no centro */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-2 left-1/2 -translate-x-1/2 w-24 sm:w-32 flex justify-center overflow-hidden opacity-45"
        >
          <img
            src={callaLilyStemVerticalImg}
            alt=""
            className="h-full w-full object-contain mix-blend-multiply artwork-radial-blend select-none"
          />
        </div>

        {/* Linha curva sinuosa contínua no centro (visível no mobile e no desktop) */}
        <svg
          viewBox="0 0 120 420"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none block absolute inset-y-0 left-1/2 -translate-x-1/2 w-24 sm:w-36 h-full text-[#1b3022]/30 z-0"
          aria-hidden="true"
        >
          <path
            d="M60 0 C98 48, 96 104, 60 144 C22 186, 22 238, 60 280 C98 322, 94 374, 60 420"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>

        <div className="space-y-12 sm:space-y-14 relative z-10">
          {events.map((ev, idx) => {
            const IconComp = ev.Icon;
            const isLeftText = idx % 2 === 0;
            const isActive = activeEventId === ev.id;

            const detailsBlock = (
              <div className={`space-y-1.5 ${isLeftText ? 'text-right pr-1 sm:pr-4' : 'text-left pl-1 sm:pl-4'}`}>
                <p className="font-serif italic text-[11px] sm:text-sm text-[#9b7a3c] font-medium tabular-nums">
                  {ev.dateTimeLine}
                </p>
                <h3
                  className={`font-serif text-base sm:text-xl font-bold uppercase tracking-[0.06em] sm:tracking-[0.08em] ${
                    isActive ? 'text-[#9b7a3c]' : 'text-[#1b3022]'
                  }`}
                >
                  {ev.title}
                </h3>
                {ev.mapsHref ? (
                  <p className="font-serif text-[11px] sm:text-sm text-[#1b3022]/75 leading-relaxed">
                    <a
                      href={ev.mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-[#1b3022]/30 underline-offset-4 hover:text-[#9b7a3c] hover:decoration-[#9b7a3c] transition-colors"
                    >
                      {ev.locationText}
                    </a>
                  </p>
                ) : (
                  <p className="font-serif text-[11px] sm:text-sm text-[#1b3022]/75 leading-relaxed">
                    {ev.locationText}
                  </p>
                )}

                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => onNavigate(ev.targetPath, ev.targetAnchor)}
                    className="inline-flex items-center gap-1 font-serif text-[10px] sm:text-[11px] uppercase tracking-[0.14em] sm:tracking-[0.18em] text-[#1b3022] hover:text-[#9b7a3c] border-b border-[#1b3022]/35 hover:border-[#9b7a3c] pb-0.5 transition-colors cursor-pointer"
                  >
                    <span>Confirmar presença</span>
                    <HairlineArrowIcon />
                  </button>
                </div>
              </div>
            );

            const iconBlock = (
              <div className={`flex ${isLeftText ? 'justify-start pl-1 sm:pl-4' : 'justify-end pr-1 sm:pr-4'}`}>
                <IconComp />
              </div>
            );

            return (
              <motion.div
                key={ev.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
                className="relative grid grid-cols-[1fr_24px_1fr] sm:grid-cols-[1fr_44px_1fr] items-center gap-2 sm:gap-4"
              >
                <div>{isLeftText ? detailsBlock : iconBlock}</div>

                {/* Marcador orgânico sobre a curva sinuosa central */}
                <div aria-hidden="true" className="flex items-center justify-center relative z-10">
                  <div
                    className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full flex items-center justify-center ${
                      isActive ? 'bg-[#9b7a3c]/20' : 'bg-[#eeede7]/90'
                    }`}
                  >
                    <svg
                      viewBox="0 0 16 16"
                      className={`w-2.5 h-2.5 ${isActive ? 'text-[#9b7a3c]' : 'text-[#1b3022]'}`}
                      fill="currentColor"
                    >
                      <path d="M8 14s-5.5-3.4-5.5-7.4A3.1 3.1 0 0 1 8 4.4a3.1 3.1 0 0 1 5.5 2.2C13.5 10.6 8 14 8 14z" />
                    </svg>
                  </div>
                </div>

                <div>{isLeftText ? iconBlock : detailsBlock}</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
