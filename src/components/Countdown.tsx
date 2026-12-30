import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

import contandoOsDiasFoto from '../assets/images/contando_os_dias.webp';

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

const PORTUGUESE_MONTHS: Array<[RegExp, number]> = [
  [/\bjaneiro\b|\bjan\b/, 0],
  [/\bfevereiro\b|\bfev\b/, 1],
  [/\bmarco\b|\bmar\b/, 2],
  [/\babril\b|\babr\b/, 3],
  [/\bmaio\b|\bmai\b/, 4],
  [/\bjunho\b|\bjun\b/, 5],
  [/\bjulho\b|\bjul\b/, 6],
  [/\bagosto\b|\bago\b/, 7],
  [/\bsetembro\b|\bset\b/, 8],
  [/\boutubro\b|\bout\b/, 9],
  [/\bnovembro\b|\bnov\b/, 10],
  [/\bdezembro\b|\bdez\b/, 11],
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseWeddingTargetTimestamp(
  eventDate?: string,
  eventTime?: string,
  heroSubtitle?: string
): number {
  const fallback = new Date(2027, 2, 7, 9, 30, 0).getTime();

  try {
    const rawDate = (eventDate || '').trim();
    const rawTime = (eventTime || '09:30').trim();
    const normalizedDate = normalizeText(rawDate);

    let hour = 9;
    let min = 30;
    const timeMatch = rawTime.match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
    if (timeMatch) {
      hour = Math.min(23, Math.max(0, parseInt(timeMatch[1], 10)));
      min = Math.min(59, Math.max(0, parseInt(timeMatch[2], 10)));
    } else {
      const hourOnly = rawTime.match(/^\d{1,2}$/);
      if (hourOnly) {
        hour = Math.min(23, Math.max(0, parseInt(hourOnly[0], 10)));
        min = 0;
      }
    }

    // Check ISO YYYY-MM-DD
    const isoMatch = normalizedDate.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (isoMatch) {
      const year = parseInt(isoMatch[1], 10);
      const month = Math.min(11, Math.max(0, parseInt(isoMatch[2], 10) - 1));
      const day = Math.min(31, Math.max(1, parseInt(isoMatch[3], 10)));
      const parsed = new Date(year, month, day, hour, min, 0);
      if (!isNaN(parsed.getTime())) return parsed.getTime();
    }

    // Check DD/MM/YYYY or DD/MM/YY or DD/MM or DD-MM-YYYY
    const slashMatch = normalizedDate.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
    if (slashMatch) {
      const day = Math.min(31, Math.max(1, parseInt(slashMatch[1], 10)));
      const month = Math.min(11, Math.max(0, parseInt(slashMatch[2], 10) - 1));
      let year = 2027;
      if (slashMatch[3]) {
        const rawYear = parseInt(slashMatch[3], 10);
        year = rawYear < 100 ? 2000 + rawYear : rawYear;
      } else {
        const subtitleYearMatch = (heroSubtitle || '').match(/\b(20\d{2})\b/);
        if (subtitleYearMatch) {
          year = parseInt(subtitleYearMatch[1], 10);
        }
      }
      const parsed = new Date(year, month, day, hour, min, 0);
      if (!isNaN(parsed.getTime())) return parsed.getTime();
    }

    // Check Portuguese written format (e.g., "Domingo, 07 de Março de 2027")
    let day = 7;
    let month = 2;
    let year = 2027;

    const yearMatch = normalizedDate.match(/\b(20\d{2})\b/);
    if (yearMatch) {
      year = parseInt(yearMatch[1], 10);
    } else {
      const subtitleYearMatch = (heroSubtitle || '').match(/\b(20\d{2})\b/);
      if (subtitleYearMatch) {
        year = parseInt(subtitleYearMatch[1], 10);
      }
    }

    for (const [regex, mIdx] of PORTUGUESE_MONTHS) {
      if (regex.test(normalizedDate)) {
        month = mIdx;
        break;
      }
    }

    // Find day (1-31) ignoring the 4-digit year
    const withoutYear = normalizedDate.replace(/\b20\d{2}\b/g, ' ');
    const dayMatch = withoutYear.match(/\b(\d{1,2})\b/);
    if (dayMatch) {
      day = Math.min(31, Math.max(1, parseInt(dayMatch[1], 10)));
    }

    const parsed = new Date(year, month, day, hour, min, 0);
    if (!isNaN(parsed.getTime())) return parsed.getTime();
  } catch (err) {
    console.warn('Falling back for countdown calculations:', err);
  }

  return fallback;
}

export default function Countdown() {
  const { settings } = useApp();
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => {
    const target = parseWeddingTargetTimestamp(
      settings.eventDate,
      settings.eventTime,
      settings.heroSubtitle
    );
    const diff = Math.max(0, target - Date.now());
    return {
      days: Math.floor(diff / (1000 * 60 * 60 * 24)),
      hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
      minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
      seconds: Math.floor((diff % (1000 * 60)) / 1000),
    };
  });

  useEffect(() => {
    const targetDate = parseWeddingTargetTimestamp(
      settings.eventDate,
      settings.eventTime,
      settings.heroSubtitle
    );

    const updateTimer = () => {
      const now = Date.now();
      const difference = targetDate - now;

      if (difference <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
        return;
      }

      const days = Math.floor(difference / (1000 * 60 * 60 * 24));
      const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((difference % (1000 * 60)) / 1000);

      setTimeLeft({ days, hours, minutes, seconds });
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);

    return () => clearInterval(interval);
  }, [settings.eventDate, settings.eventTime, settings.heroSubtitle]);

  return (
    <section 
      id="cronograma"
      className="relative flex flex-col items-center bg-white pt-8 pb-0 overflow-hidden"
    >
      {/* Complete Borderless Canvas Frame with Floating Typography */}
      <div
        className={`relative w-full max-w-xl md:max-w-2xl mx-auto flex flex-col items-center overflow-hidden rounded-3xl shadow-sm bg-[#fdfaf6] ${
          (settings.countdownImage || '').trim() ? 'aspect-[9/16]' : ''
        }`}
      >
        
        {/* Background Photo/Video ALWAYS strictly below text overlays (z-10) */}
        <EditableElement 
          id="countdown_photo"
          field="countdownImage"
          isImage
          preserveFrame={Boolean((settings.countdownImage || '').trim())}
          defaultContent={contandoOsDiasFoto}
          className={
            (settings.countdownImage || '').trim()
              ? 'absolute inset-0 w-full h-full object-cover object-[50%_22%] select-none z-10 block'
              : 'w-full h-auto object-contain select-none z-10 block'
          }
          style={(settings.countdownImage || '').trim() ? { position: 'absolute', inset: 0, width: '100%', height: '100%' } : undefined}
          mediaStyle={
            (settings.countdownImage || '').trim()
              ? {
                  maskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.85) 28%, black 42%, black 94%, transparent 100%)',
                  WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.85) 28%, black 42%, black 94%, transparent 100%)',
                }
              : undefined
          }
        />

        {/* Preserve top parchment canvas blend behind Countdown texts when custom media is active */}
        {(settings.countdownImage || '').trim() && (
          <div
            className="absolute inset-x-0 top-0 h-[42%] z-[15] pointer-events-none"
            style={{
              background: 'linear-gradient(to bottom, #fdfaf6 0%, #eeede7 52%, rgba(238,237,231,0) 100%)',
            }}
          />
        )}

        {/* ABSOLUTE OVERLAY: TEXT & COUNTDOWN COHESIVELY ON TOP OF PHOTO */}
        <div className="absolute inset-x-0 top-0 bottom-0 z-20 flex flex-col items-center justify-between py-6 sm:py-10 md:py-12 px-6 md:px-8 text-center select-none pointer-events-none">
          
          {/* 1. Title and phrase overlapping the top canvas */}
          <motion.div 
            initial={{ opacity: 0, y: -15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 1 }}
            className="space-y-0.5 pointer-events-auto flex flex-col items-center"
          >
            <EditableElement 
              id="countdown_title"
              field="countdownTitle"
              className="font-display text-4xl md:text-5xl text-[#1b3022] tracking-wider font-medium leading-tight text-center"
            />
            <EditableElement 
              id="countdown_subtitle"
              field="countdownSubtitle"
              className="font-serif text-lg md:text-xl text-[#1b3022]/80 italic tracking-wide text-center"
            />
            <div className="w-16 h-[1px] bg-gold-soft mx-auto mt-3 mb-4" />
            <EditableElement 
              id="countdown_phrase"
              field="countdownPhrase"
              type="textarea"
              className="font-serif text-[10px] sm:text-xs italic text-[#1b3022]/75 max-w-[280px] sm:max-w-xs mx-auto leading-relaxed text-center"
            />

            {/* Minimalist Confirm Presence CTA */}
            <div className="pt-4 flex justify-center">
              <button 
                onClick={() => {
                  const element = document.getElementById('rsvp-section');
                  if (element) {
                    element.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="px-6 py-2.5 rounded-full bg-[#1b3022] hover:bg-gold-soft hover:text-[#1b3022] text-white font-serif uppercase tracking-[0.2em] text-[10px] font-semibold transition-colors cursor-pointer shadow-md"
              >
                Confirmar Presença
              </button>
            </div>
          </motion.div>

          {/* 2. Rounded Editorial Numerals */}
          <div className="flex items-center justify-center gap-3 sm:gap-5 mb-5 sm:mb-8 md:mb-10 max-w-full">
            {[
              { label: 'Dias', value: timeLeft.days },
              { label: 'Horas', value: timeLeft.hours },
              { label: 'Min', value: timeLeft.minutes },
              { label: 'Seg', value: timeLeft.seconds }
            ].map((item, idx) => (
              <motion.div 
                key={item.label}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.08, duration: 0.55 }}
                className="flex flex-col items-center shrink-0 min-w-[54px] sm:min-w-[68px] py-2.5 px-2.5 rounded-2xl border border-[#1b3022]/10 shadow-sm bg-[#fdfaf6]/82 backdrop-blur-[3px]"
              >
                <span className="font-serif text-3xl sm:text-4xl md:text-[42px] font-light text-[#1b3022] tabular-nums tracking-tight leading-none">
                  {String(item.value).padStart(2, '0')}
                </span>
                <span className="font-sans text-[8px] sm:text-[9px] tracking-[0.2em] uppercase font-medium text-[#1b3022]/80 mt-1.5">
                  {item.label}
                </span>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Pure White SVG Wave Mask to transition smoothly elements below */}
        <div className="absolute bottom-[-2px] left-0 w-full overflow-hidden leading-none z-15 pointer-events-none">
          <svg className="relative block w-full h-[30px] sm:h-[60px]" data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
             <path d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V120H0V0c4.1,2.83,8.23,5.63,12.37,8.44C99.27,66.45,212.72,76.62,321.39,56.44Z" fill="#ffffff"></path>
          </svg>
        </div>

      </div>
    </section>
  );
}
