import { type CSSProperties } from 'react';
import { motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

import heroSunCover from '../assets/images/hero-couple.webp';
import nuvemLogo from '../assets/images/nuvem-logo.svg';
import iniciaisLogo from '../assets/images/logo-iniciais.svg';

interface HeroProps {
  onScrollToNext: () => void;
}

export default function Hero({ onScrollToNext }: HeroProps) {
  const { settings } = useApp();
  const desktopFocusY = Math.min(100, Math.max(0, Number(settings.heroDesktopFocusY ?? 50)));

  return (
    <section
      id="inicio"
      className="relative w-full h-[100svh] min-h-[600px] bg-[#1b3022] flex flex-col items-center justify-center overflow-hidden"
    >
      {/* Full Screen Background Photo or Video */}
      <div
        className="desktop-focus-y absolute inset-0 w-full h-full z-0 flex items-center justify-center overflow-hidden"
        style={{ '--desktop-focus-y': `${desktopFocusY}%` } as CSSProperties}
      >
        <EditableElement
          id="hero_bg"
          field="heroImage"
          isImage
          preserveFrame
          toolbarInside
          fetchPriority="high"
          loadingMode="eager"
          defaultContent={heroSunCover}
          mediaStyle={{ objectPosition: `50% ${desktopFocusY}%` }}
          className="w-full h-full object-cover object-center mx-auto select-none"
        />
        {/* Leve proteção natural apenas para leitura dos ícones sem escurecer a foto */}
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/20 to-transparent pointer-events-none" />
      </div>

      {/* Cloud Logo Top Center */}
      <div className="absolute top-14 sm:top-16 inset-x-0 flex justify-center z-20 pointer-events-none">
        <img
          src={nuvemLogo}
          alt="Nuvem"
          decoding="async"
          fetchPriority="high"
          className="w-14 sm:w-16 md:w-20 h-auto opacity-95 drop-shadow-md"
          style={{ filter: 'brightness(0) invert(1)' }}
        />
      </div>

      {/* Initials "LJ" logo positioned precisely right above the #eeede7 rounded overlap band on mobile & desktop */}
      <div className="absolute inset-x-0 bottom-[68px] sm:bottom-[86px] md:bottom-[104px] lg:bottom-[120px] z-20 flex flex-col items-center justify-center px-4 pointer-events-none">
        <motion.img
          initial={{ opacity: 0, scale: 0.94, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.08, ease: 'easeOut' }}
          src={iniciaisLogo}
          alt="Laianny & João Iniciais"
          className="w-36 sm:w-44 md:w-52 h-auto drop-shadow-[0_6px_16px_rgba(0,0,0,0.6)]"
          style={{ filter: 'brightness(0) invert(1)' }}
        />
      </div>

      {/* Pronounced upward-rounded overlapping band in the exact background tone (#eeede7) of Convite Oficial */}
      <div className="absolute bottom-0 inset-x-0 z-20 w-full pointer-events-none leading-none">
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="w-full h-16 sm:h-20 md:h-24 lg:h-28 block -mb-[1px] select-none"
        >
          <path d="M 0,120 L 0,108 Q 720,-32 1440,108 L 1440,120 Z" fill="#eeede7" />
        </svg>
      </div>

      {/* Scroll Indicator Button centered cleanly inside the #eeede7 overlap arch */}
      <div className="absolute bottom-1.5 sm:bottom-2.5 inset-x-0 flex justify-center z-30 pointer-events-none">
        <motion.button
          type="button"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.55, duration: 0.55 }}
          onClick={onScrollToNext}
          className="pointer-events-auto flex flex-col items-center gap-0.5 text-[#1b3022] hover:text-gold-soft cursor-pointer transition-colors"
        >
          <span className="font-serif text-[10px] uppercase tracking-[0.22em] font-semibold">Deslize</span>
          <ChevronDown className="w-4 h-4 animate-bounce" />
        </motion.button>
      </div>
    </section>
  );
}
