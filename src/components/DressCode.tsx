import { motion } from 'motion/react';
import EditableElement from './EditableElement';
import { useApp } from '../context/AppContext';

import dressCodeColors from '../assets/images/cores_dress_code.svg';
import dressCodeLooks from '../assets/images/dress-code-looks.webp';
import dressCodeLooksDesktop from '../assets/images/dress-code-looks-desktop.webp';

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
      className="relative bg-white pt-6 md:pt-7 pb-0 flex flex-col items-center justify-start overflow-hidden"
    >
      {/* Mobile: vertical stack (Title -> Desc -> Colors -> Looks). Desktop (md+): 2-column showcase with larger trimmed Looks image on the left and copy + palette on the right */}
      <div className="w-full max-w-6xl mx-auto px-4 md:px-8 lg:px-12 flex flex-col md:grid md:grid-cols-12 md:gap-8 lg:gap-12 md:items-center z-10">
        {/* Column A on Mobile Top / Desktop Right: Title + Description + Allowed Colors */}
        <div className="md:col-span-5 md:col-start-8 md:row-start-1 flex flex-col items-center md:items-start text-center md:text-left gap-3">
          {/* Title */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="space-y-1 w-full flex flex-col items-center md:items-start"
          >
            <span className="font-serif text-xs uppercase tracking-[0.3em] text-[#1b3022]/60">
              Vestimenta
            </span>
            <h2 className="font-display text-4xl md:text-5xl text-[#1b3022] tracking-wider font-medium">
              Dress Code
            </h2>
            <div className="w-16 h-[1px] bg-gold-soft mx-auto md:mx-0 mt-2" />
          </motion.div>

          <EditableElement
            id="dress_code_text_desc"
            field="dressCodeText"
            type="textarea"
            className="font-serif text-base italic text-[#1b3022]/80 leading-relaxed max-w-sm md:max-w-md mt-1 text-center md:text-left"
          />

          {/* Dress Code Colors Inspiration */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.9 }}
            className={`w-full max-w-lg md:max-w-full flex justify-center md:justify-start m-0 p-0 md:pt-1 md:[&_img]:max-h-[275px] lg:[&_img]:max-h-[305px] md:[&_img]:object-contain md:[&_video]:max-h-[275px] ${
              settings.dressCodeColorsImage ? '' : 'mix-blend-multiply'
            }`}
          >
            <EditableElement
              id="dress_code_colors"
              field="dressCodeColorsImage"
              isImage
              defaultContent={dressCodeColors}
              className="w-full object-contain select-none m-0 p-0"
            />
          </motion.div>
        </div>

        {/* Column B on Mobile Bottom / Desktop Left: Large Looks Photo */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 1 }}
          className={`md:col-span-7 md:col-start-1 md:row-start-1 w-full flex justify-center px-1 sm:px-4 md:px-0 m-0 p-0 ${
            settings.dressCodeLooksImage
              ? 'mt-4 md:mt-0'
              : '-mt-36 sm:-mt-[13rem] md:mt-0 mix-blend-multiply md:mix-blend-normal'
          }`}
        >
          <div className="w-full max-w-[95%] sm:max-w-5xl md:max-w-full flex justify-center m-0 p-0 md:[&_img]:max-h-[600px] lg:[&_img]:max-h-[650px] md:[&_img]:w-full md:[&_img]:object-contain md:[&_video]:max-h-[600px]">
            <EditableElement
              id="dress_code_looks"
              field="dressCodeLooksImage"
              isImage
              defaultContent={dressCodeLooks}
              desktopDefaultContent={dressCodeLooksDesktop}
              className="w-full h-auto object-contain select-none mx-auto block m-0 p-0"
            />
          </div>
        </motion.div>
      </div>

      {/* CSS Restricted Colors in Full Green Section with Wave Top */}
      <div className="relative mt-2 md:mt-3 w-full bg-[#1b3022] flex flex-col items-center pt-24 sm:pt-32 md:pt-18 pb-10 md:pb-8 z-25">
        {/* Top Wave with pure white fill representing the white background */}
        <div className="absolute top-[-3px] left-0 w-full overflow-hidden leading-none rotate-180 z-20">
          <svg
            className="relative block w-full h-[60px] md:h-[96px]"
            data-name="Layer 1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
          >
            <path
              d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V120H0V0c4.1,2.83,8.23,5.63,12.37,8.44C99.27,66.45,212.72,76.62,321.39,56.44Z"
              fill="#ffffff"
            />
          </svg>
        </div>

        <h3 className="font-serif text-center text-xl md:text-2xl uppercase tracking-widest text-gold-soft mb-2 font-semibold z-10 mt-2 sm:mt-4">
          Cores Restritas
        </h3>
        <p className="font-sans text-[10px] md:text-xs text-[#fdfaf6]/85 text-center mb-8 md:mb-9 uppercase tracking-widest z-10 px-4">
          Por favor, evite estes tons
        </p>

        <div className="flex flex-wrap items-center justify-center gap-6 md:gap-10 opacity-95 z-10">
          {restrictedColors.map((item, index) => (
            <div key={`${item.name}-${index}`} className="flex flex-col items-center gap-3">
              <div
                className="w-14 h-14 md:w-18 md:h-18 rounded-full relative overflow-hidden flex items-center justify-center"
                style={{ backgroundColor: item.color }}
              >
                <div className="absolute inset-x-0 inset-y-1/2 h-[2px] bg-red-600/90 rotate-45 transform origin-center scale-110" />
              </div>
              <span className="font-mono text-[9px] md:text-[11px] font-bold uppercase tracking-widest text-[#fdfaf6]">
                {item.name}
              </span>
            </div>
          ))}
        </div>

        <p className="font-serif italic text-xs md:text-sm text-[#fdfaf6]/65 text-center mt-10 px-4 z-10">
          Agradecemos a sua colaboração para nos destacar neste dia especial!
        </p>
      </div>
    </section>
  );
}
