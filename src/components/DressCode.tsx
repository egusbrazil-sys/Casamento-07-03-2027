import { motion } from 'motion/react';
import EditableElement from './EditableElement';
import { useApp } from '../context/AppContext';

import dressCodeColors from '../assets/images/cores_dress_code.svg';
import coresProibidas from '../assets/images/borda_verde_cores_proibidas.png';
import dressCodeLooks from '../assets/images/dress-code-looks.jpeg';

export default function DressCode() {
  const { settings } = useApp();
  const restrictedColors = settings.restrictedColors || [
    { name: 'Branco', color: '#FFFFFF' },
    { name: 'Off White', color: '#F3F4F6' },
    { name: 'Bege', color: '#E5DBC7' },
    { name: 'Rosa Apagado', color: '#E8D0D4' }
  ];

  return (
    <section 
      id="dress-code"
      className="relative bg-white pt-6 pb-0 flex flex-col items-center justify-start overflow-hidden"
    >
      <div className="w-full px-4 flex flex-col items-center gap-3 z-10 text-center">
        
        {/* Title */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="space-y-1"
        >
          <span className="font-serif text-xs uppercase tracking-[0.3em] text-[#1b3022]/60">Vestimenta</span>
          <h2 className="font-display text-4xl md:text-5xl text-[#1b3022] tracking-wider drop-shadow-sm font-medium">Dress Code</h2>
          <div className="w-16 h-[1px] bg-gold-soft mx-auto mt-2" />
        </motion.div>

        <EditableElement 
          id="dress_code_text_desc"
          field="dressCodeText"
          type="textarea"
          className="font-serif text-base italic text-[#1b3022]/80 leading-relaxed max-w-sm mt-1 text-center"
        />

        {/* Dress Code Colors Inspiration - Frameless */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.98 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1 }}
          className="w-full max-w-lg flex justify-center mix-blend-multiply m-0 p-0"
        >
          <EditableElement 
            id="dress_code_colors"
            field="dressCodeColorsImage"
            isImage
            defaultContent={dressCodeColors}
            className="w-full object-contain select-none m-0 p-0"
          />
        </motion.div>

        {/* Dress Code Looks Inspiration - Large, Centered and Frameless - pulled closer to remove gap */}
        <motion.div
           initial={{ opacity: 0, y: 20 }}
           whileInView={{ opacity: 1, y: 0 }}
           viewport={{ once: true }}
           transition={{ duration: 1.2 }}
           className="w-full flex justify-center -mt-36 sm:-mt-[13rem] md:-mt-[18rem] lg:-mt-[22rem] xl:-mt-[26rem] px-1 sm:px-4 md:px-8 mix-blend-multiply m-0 p-0"
        >
           <div className="w-full max-w-[95%] sm:max-w-5xl flex justify-center m-0 p-0">
             <EditableElement 
                id="dress_code_looks"
                field="dressCodeLooksImage"
                isImage
                defaultContent={dressCodeLooks}
                className="w-full h-auto object-contain select-none mx-auto block rounded-3xl m-0 p-0" 
             />
           </div>
        </motion.div>

      </div>

      {/* CSS Restricted Colors in Full Green Section with Wave Top */}
      <div className="relative mt-2 w-full bg-[#1b3022] flex flex-col items-center pt-24 sm:pt-32 md:pt-40 pb-10 z-25">
        
        {/* Top Wave with pure white fill representing the white background */}
        <div className="absolute top-[-3px] left-0 w-full overflow-hidden leading-none rotate-180 z-20">
          <svg className="relative block w-full h-[60px] md:h-[120px]" data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
            <path d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V120H0V0c4.1,2.83,8.23,5.63,12.37,8.44C99.27,66.45,212.72,76.62,321.39,56.44Z" fill="#ffffff"></path>
          </svg>
        </div>

        <h3 className="font-serif text-center text-xl md:text-2xl uppercase tracking-widest text-gold-soft mb-2 font-semibold z-10 mt-2 sm:mt-4">Cores Restritas</h3>
        <p className="font-sans text-[10px] md:text-xs text-[#fdfaf6]/85 text-center mb-10 uppercase tracking-widest z-10 px-4">
          Por favor, evite estes tons
        </p>

        <div className="flex flex-wrap items-center justify-center gap-6 md:gap-10 opacity-95 z-10">
            {restrictedColors.map((item, index) => (
                <div key={`${item.name}-${index}`} className="flex flex-col items-center gap-3">
                    <div 
                        className="w-14 h-14 md:w-20 md:h-20 rounded-full shadow-[0_4px_15px_rgba(0,0,0,0.35)] border border-white/10 relative overflow-hidden flex items-center justify-center"
                        style={{ backgroundColor: item.color }}
                    >
                        <div className="absolute inset-x-0 inset-y-1/2 h-[2px] bg-red-600/90 rotate-45 transform origin-center shadow-md scale-110" />
                    </div>
                    <span className="font-mono text-[9px] md:text-[11px] font-bold uppercase tracking-widest text-[#fdfaf6]">{item.name}</span>
                </div>
            ))}
        </div>
        
        <p className="font-serif italic text-xs md:text-sm text-[#fdfaf6]/65 text-center mt-12 px-4 z-10">
          Agradecemos a sua colaboração para nos destacar neste dia especial!
        </p>
      </div>
    </section>
  );
}
