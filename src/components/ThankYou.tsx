import { type CSSProperties } from 'react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import bgPhoto from '../assets/images/couple-favorite.webp';
import logoInitials from '../assets/images/logo-iniciais.svg';
import EditableElement from './EditableElement';

export default function ThankYou() {
  const { settings } = useApp();
  const desktopFocusY = Math.min(100, Math.max(0, Number(settings.thankYouDesktopFocusY ?? 35)));

  return (
    <section 
      id="agradecimento"
      className="relative flex flex-col bg-[#fdfaf6] min-h-screen"
    >
      {/* Top Section: Photo */}
      <div
        className="desktop-focus-y relative w-full h-screen overflow-hidden flex flex-col items-center"
        style={{ '--desktop-focus-y': `${desktopFocusY}%` } as CSSProperties}
      >
        <EditableElement 
          id="thank_you_photo"
          field="thankYouImage"
          isImage
          preserveFrame
          toolbarInside
          defaultContent={bgPhoto}
          className="absolute inset-0 w-full h-full object-cover object-[center_65%] select-none"
        />
        
        {/* Simple White Wave Mask over the road part */}
        <div className="absolute bottom-[-2px] left-0 w-full overflow-hidden leading-none z-10 pointer-events-none">
          <svg className="relative block w-full h-[100px] md:h-[180px]" data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
            <path d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V120H0V0c4.1,2.83,8.23,5.63,12.37,8.44C99.27,66.45,212.72,76.62,321.39,56.44Z" fill="#fdfaf6"></path>
          </svg>
        </div>
      </div>

      {/* Bottom Content: White area with Thank You text and logo */}
      <div className="w-full px-6 py-6 pb-12 z-20 flex flex-col items-center flex-1 bg-[#fdfaf6] text-center">
        
        <motion.h2 
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 1 }}
          className="font-display text-6xl md:text-7xl tracking-wider text-[#1b3022] drop-shadow-sm"
        >
          Obrigado!
        </motion.h2>

        <div className="w-12 h-[1px] bg-gold-soft my-6 shadow-sm" />

        <EditableElement 
          id="thank_you_phrase"
          field="thankYouText"
          type="textarea"
          className="font-serif text-lg md:text-xl italic leading-relaxed text-[#1b3022] max-w-lg mx-auto mb-10 text-center"
        />

        {/* Only Couple Initials Logo at the footer */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1, delay: 0.3 }}
          className="flex flex-col items-center mt-auto w-full pt-2"
        >
          <img 
            src={logoInitials} 
            alt="Logo Laianny e João" 
            loading="lazy"
            decoding="async"
            className="w-24 h-auto object-contain drop-shadow-sm"
            style={{ filter: 'brightness(0) sepia(1) hue-rotate(100deg) saturate(300%) contrast(150%) brightness(0.25)' }}
          />
        </motion.div>

      </div>
    </section>
  );
}
