import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

import cartaAberta from '../assets/images/carta_aberta.png';
import nuvemLogo from '../assets/images/nuvem-logo.svg';

export default function OpenLetter() {
  const { settings } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // Sequence: Envelope opens flap -> Letter slides up -> then opens Modal
  const openEnvelope = () => {
    setIsOpen(true);
    setTimeout(() => {
      setShowModal(true);
    }, 1500); // Wait for flap and slide up
  };

  const closeModal = () => {
    setShowModal(false);
    setIsOpen(false);
  };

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
          className="font-display text-5xl md:text-6xl text-[#1b3022] mb-2 tracking-wider drop-shadow-sm text-center"
        />
        <EditableElement 
          id="open_letter_section_subtitle"
          field="openLetterSectionSubtitle"
          defaultContent="Um pequeno gesto de gratidão por estar aqui."
          className="font-serif text-sm italic text-[#1b3022]/60 mb-2 text-center"
        />
        <p className="font-sans text-[10px] uppercase tracking-widest text-gold-soft mb-10 text-center animate-pulse">
          Clique na carta para abrir
        </p>

        {/* Realistic Envelope Container */}
        <div 
          onClick={!isOpen ? openEnvelope : undefined}
          className={`relative w-[310px] h-[210px] sm:w-[460px] sm:h-[310px] md:w-[560px] md:h-[380px] flex flex-col items-center justify-center ${!isOpen ? 'cursor-pointer' : ''}`}
        >
          {/* Back face of envelope */}
          <div className="absolute inset-0 bg-[#e8e0d5] rounded-md overflow-hidden shadow-2xl" />

          {/* Letter hidden inside */}
          <motion.div 
            initial={{ y: 0 }}
            animate={isOpen ? { y: -120 } : { y: 0 }}
            transition={{ duration: 0.8, delay: 0.5, ease: "easeOut" }}
            className="absolute bottom-2 w-[92%] left-[4%] h-[190px] sm:h-[280px] md:h-[340px] bg-white rounded-sm shadow-sm p-4 flex items-center justify-center"
          >
            {/* Tiny thumbnail of the letter for realism */}
            <img src={cartaAberta} alt="Letter preview" className="w-full h-full object-cover opacity-80 mix-blend-multiply" />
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
                <img src={nuvemLogo} alt="Logo" className="w-6 h-6 md:w-8 md:h-8" style={{ filter: 'brightness(0) invert(1)' }} />
             </motion.div>
          </div>

        </div>
      </div>

      {/* Full Screen Letter Modal (No reload, just clear back UI) */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#1b3022] flex flex-col items-center justify-start overflow-hidden"
          >
            {/* Minimalist Transparent Back Button */}
            <button 
              onClick={closeModal}
              className="fixed top-6 left-6 sm:top-8 sm:left-8 flex items-center gap-2 bg-black/20 backdrop-blur-sm text-white/90 hover:text-white transition-all z-[60] cursor-pointer group p-1.5 rounded-full border border-white/20 shadow-xl"
            >
              <div className="w-8 h-8 rounded-full flex items-center justify-center transition-all bg-white/10 group-hover:bg-white/20">
                <ArrowLeft className="w-5 h-5 drop-shadow-md" />
              </div>
              <span className="text-[10px] uppercase tracking-[0.2em] font-medium pr-3">
                Voltar
              </span>
            </button>
            
            <div className="w-full h-full flex flex-col items-center justify-center p-0 m-0">
              <motion.div 
                 initial={{ scale: 0.95, opacity: 0 }}
                 animate={{ scale: 1, opacity: 1 }}
                 transition={{ duration: 0.5 }}
                 className="w-full h-full flex flex-col items-center justify-center"
              >
                <div className="w-full h-full flex flex-col items-center justify-center p-0 m-0">
                  
                  {/* Media Display inside the letter - Full Screen Focus */}
                  <div className="w-full h-full flex items-center justify-center p-0 m-0 bg-[#1b3022]">
                    <EditableElement 
                      id="letter_media"
                      field="coverLetterMediaUrl"
                      isImage={!settings.coverLetterMediaUrl?.includes('video') && !settings.coverLetterMediaUrl?.includes('mp4')}
                      className="w-full h-full object-contain md:object-cover"
                      defaultContent={cartaAberta}
                    />
                  </div>

                  {settings.coverLetterContent && (
                    <div className="absolute inset-x-0 bottom-10 px-6 py-10 w-full max-w-2xl mx-auto bg-black/40 backdrop-blur-sm rounded-t-3xl">
                      <EditableElement 
                        id="letter_content"
                        field="coverLetterContent"
                        type="textarea"
                        className="leading-relaxed text-sm text-white italic text-center"
                      />
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
