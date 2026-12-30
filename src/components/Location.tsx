import { motion } from 'motion/react';
import { Navigation } from 'lucide-react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

import bgLocal from '../assets/images/local_fundo.webp';

const DEFAULT_LOCAL_ILLUSTRATION =
  '/assets/aistudio/aquarela_horizontal_bordas_transparentes_7328c717.webp';

export default function Location() {
  const { settings } = useApp();
  
  return (
    <section
      id="local"
      className="relative pt-8 md:pt-12 pb-4 flex flex-col items-center overflow-x-hidden bg-beige-linen"
    >
      <div className="w-full max-w-3xl md:max-w-6xl mx-auto flex flex-col items-center gap-4 md:gap-8 z-10 px-4 md:px-8 lg:px-12">
        {/* Title */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="text-center space-y-3"
        >
          <EditableElement
            id="local_title"
            field="eventLocationTitle"
            defaultContent="Local e Informações"
            className="font-display text-5xl md:text-6xl text-[#1b3022] tracking-wider"
          />
          <div className="w-16 h-[1px] bg-gold-soft mx-auto mt-2" />
        </motion.div>

        {/* Responsive Main Showcase: stacked on mobile, balanced 2-col on desktop */}
        <div className="w-full flex flex-col md:grid md:grid-cols-12 md:gap-10 lg:gap-12 md:items-center">
          {/* Venue Watercolor Illustration blending seamlessly with paper */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.1 }}
            className="md:col-span-7 w-full flex items-center justify-center py-2 md:py-0"
          >
            <EditableElement
              id="local_illustration"
              field="eventIllustrationUrl"
              isImage
              defaultContent={DEFAULT_LOCAL_ILLUSTRATION}
              className="w-full max-w-2xl md:max-w-full md:max-h-[420px] h-auto object-contain select-none mix-blend-multiply artwork-radial-blend"
            />
          </motion.div>

          {/* Text Details & Big Time */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="md:col-span-5 text-center md:text-left space-y-4 px-4 md:px-0 flex flex-col items-center md:items-start"
          >
            <EditableElement
              id="event_time"
              field="eventTime"
              className="font-serif text-6xl lg:text-7xl font-bold text-[#1b3022] tracking-tighter border-b border-gold-soft/45 pb-2 text-center md:text-left"
            />
            <EditableElement
              id="event_date"
              field="eventDate"
              className="font-serif text-lg lg:text-xl font-medium text-[#1b3022]/90 uppercase tracking-[0.15em] pt-2 text-center md:text-left"
            />

            <EditableElement
              id="event_description"
              field="eventDescription"
              type="textarea"
              defaultContent={`Escolhemos uma comemoração estilo piquenique, ao ar livre. Venha celebrar conosco uma manhã inesquecível de comemoração na ${settings.eventLocation || 'Cachoeira Acaba Vida'}.`}
              className="font-serif text-sm md:text-base italic text-[#1b3022]/80 leading-relaxed max-w-sm md:max-w-md mx-auto md:mx-0 mt-4 text-center md:text-left"
            />
          </motion.div>
        </div>
      </div>

      {/* Torn Paper Cloud Frame + Unframed Google Maps */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 1.1 }}
        className="relative w-full overflow-hidden flex flex-col items-center mt-4 md:mt-6 py-8 md:py-12"
      >
        {/* Cloud background spans across the full width, border to border */}
        <div className="absolute inset-x-0 inset-y-0 w-full min-h-full pointer-events-none z-0">
          <img
            src={bgLocal}
            alt="Cloud Torn Decor"
            loading="lazy"
            decoding="async"
            className="w-full h-full object-fill md:object-cover scale-x-[1.05]"
          />
        </div>

        <div className="relative z-10 w-full max-w-4xl mx-auto px-4 flex flex-col md:flex-row items-center justify-center gap-6 md:gap-10 mt-4 md:mt-0">
          <div className="w-[88%] max-w-[340px] md:w-[440px] md:max-w-[440px] h-[200px] md:h-[240px] rounded-3xl border border-white/75 shadow-xl overflow-hidden shrink-0">
            <iframe
              src={
                settings.eventMapsLink ||
                'https://maps.google.com/maps?q=Cachoeira%20Acaba%20Vida&t=&z=14&ie=UTF8&iwloc=&output=embed'
              }
              width="100%"
              height="100%"
              style={{ border: 0 }}
              allowFullScreen={true}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="block rounded-3xl"
            />
          </div>

          <div className="flex flex-col items-center md:items-start text-center md:text-left gap-3 max-w-xs">
            <p className="hidden md:block font-serif text-lg font-semibold text-[#1b3022]">
              {settings.eventLocation || 'Cachoeira Acaba Vida'}
            </p>
            <p className="hidden md:block font-serif text-sm italic text-[#1b3022]/75 leading-relaxed">
              {settings.eventAddress || 'Barreiras - Bahia'} — Confira o trajeto no mapa antes de sair e aproveite a viagem com tranquilidade.
            </p>
            <a
              href={
                settings.eventAddress
                  ? `https://maps.google.com/?q=${encodeURIComponent(settings.eventAddress)}`
                  : 'https://maps.google.com/?q=Cachoeira+Acaba+Vida'
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-auto md:w-full rounded-full bg-[#1b3022] text-beige-linen py-3 px-6 hover:bg-[#112016] active:scale-95 transition-all text-center items-center justify-center gap-2 font-serif text-[11px] uppercase tracking-[0.2em] cursor-pointer shadow-lg"
            >
              <Navigation className="w-4 h-4 fill-current text-gold-soft" />
              <span>Traçar Rota no Mapa</span>
            </a>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
