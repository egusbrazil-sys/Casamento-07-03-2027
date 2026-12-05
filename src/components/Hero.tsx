import { motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

import heroCouple from '../assets/images/hero-couple.jpeg';
import nuvemLogo from '../assets/images/nuvem-logo.svg'; 
import iniciaisLogo from '../assets/images/logo-iniciais.svg';

interface HeroProps {
  onScrollToNext: () => void;
}

export default function Hero({ onScrollToNext }: HeroProps) {
  const { settings } = useApp();
  
  return (
    <section 
      id="inicio"
      className="relative h-screen min-h-screen bg-[#1b3022] flex flex-col items-center justify-center overflow-hidden"
    >
      {/* Full Screen Background Image */}
      <div className="absolute inset-0 w-full h-full z-0">
        <EditableElement 
          id="hero_bg"
          field="heroImage"
          isImage
          defaultContent={heroCouple}
          className="w-full h-full object-cover select-none"
        />
        {/* Soft elegant vignette gradient overlay to ensure contrast */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#1b3022]/40 via-transparent to-[#1b3022]/35" />
      </div>

      {/* Cloud Logo Top Center */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 z-20">
         <img 
           src={nuvemLogo} 
           alt="Nuvem" 
           className="w-24 md:w-32 h-auto opacity-95 drop-shadow-md" 
           style={{ filter: 'brightness(0) invert(1)' }} 
         />
      </div>

      {/* Raised initials logo to avoid overlapping/getting cut off at the bottom */}
      <div className="absolute inset-x-0 bottom-[18%] sm:bottom-[21%] md:bottom-[24%] lg:bottom-[26%] xl:bottom-[28%] z-20 flex flex-col items-center justify-center p-4 pointer-events-none">
        <motion.img 
          initial={{ opacity: 0, scale: 0.9, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 1.8, delay: 0.3, ease: "easeOut" }}
          src={iniciaisLogo} 
          alt="Laianny & João Iniciais" 
          className="w-40 md:w-52 h-auto drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
          style={{ filter: 'brightness(0) invert(1)' }}
        />
      </div>

      {/* Scroll Indicator Button */}
      <motion.button 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.8, duration: 1 }}
        onClick={onScrollToNext}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 text-white hover:text-gold-soft cursor-pointer z-30 transition-colors"
      >
        <span className="font-serif text-[10px] uppercase tracking-[0.2em] font-semibold drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">Deslize</span>
        <ChevronDown className="w-5 h-5 animate-bounce text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]" />
      </motion.button>
    </section>
  );
}

