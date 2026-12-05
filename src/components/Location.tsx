import { motion } from 'motion/react';
import { Navigation } from 'lucide-react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

import bgLocal from '../assets/images/local_fundo.png';
import desenhoLocal from '../assets/images/desenho_local.svg';

export default function Location() {
  const { settings } = useApp();
  
  return (
    <section 
      id="local"
      className="relative pt-8 pb-4 flex flex-col items-center overflow-x-hidden bg-beige-linen"
    >
      <div className="w-full max-w-3xl flex flex-col items-center gap-4 z-10 px-4 md:px-8">
        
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
            className="font-display text-5xl md:text-6xl text-[#1b3022] tracking-wider drop-shadow-sm"
          />
          <div className="w-16 h-[1px] bg-gold-soft mx-auto mt-2" />
        </motion.div>

        {/* Big Drawing perfectly centered */}
        <motion.div 
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.2 }}
          className="w-full flex items-center justify-center mix-blend-multiply"
        >
          <EditableElement 
            id="local_illustration"
            field="eventIllustrationUrl"
            isImage
            defaultContent={desenhoLocal}
            className="w-full max-w-lg h-auto object-contain select-none"
          />
        </motion.div>

        {/* Text Details & Big Time */}
        <motion.div
  initial={{ opacity: 0, y: 15 }}
  whileInView={{ opacity: 1, y: 0 }}
  viewport={{ once: true }}
  className="text-center space-y-4 px-4 flex flex-col items-center"
>
  <EditableElement 
    id="event_time"
    field="eventTime"
    className="font-serif text-6xl font-bold text-[#1b3022] tracking-tighter drop-shadow-sm border-b-2 border-gold-soft/50 pb-2"
  />
  <EditableElement 
    id="event_date"
    field="eventDate"
    className="font-serif text-lg font-medium text-[#1b3022]/90 uppercase tracking-[0.15em] pt-2"
  />

  <EditableElement 
    id="event_description"
    field="eventDescription"
    type="textarea"
    defaultContent={`Escolhemos uma comemoração estilo piquenique, ao ar livre. Venha celebrar conosco um fim de tarde inesquecível de comemoração no ${settings.eventLocation}.`}
    className="font-serif text-sm italic text-[#1b3022]/80 leading-relaxed max-w-sm mx-auto mt-6"
  />
</motion.div>
      </div>

      {/* Torn Paper Cloud Frame + Google Maps Square (Borda a Borda) */}
      <motion.div 
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 1.2 }}
        className="relative w-full overflow-hidden flex flex-col items-center mt-4 py-8"
      >
        {/* Cloud background spans across the full width, border to border */}
        <div className="absolute inset-x-0 inset-y-0 w-full min-h-full pointer-events-none drop-shadow-xl z-0">
           <img src={bgLocal} alt="Cloud Torn Decor" className="w-full h-full object-fill md:object-cover scale-x-[1.05]" />
        </div>

        <div className="relative z-10 w-[85%] max-w-[320px] h-[200px] mt-4 rounded-sm overflow-hidden shadow-md border-[4px] border-white/90">
          <iframe 
            src={settings.eventMapsLink || "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3780.6483515082064!2d-44.512615467319965!3d-12.14652481745233!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x933bebd620f34eb3%3A0xe54e2fe7f07df520!2sParque%20das%20%C3%81guas%20-%20Barreiras%20-BA!5e0!3m2!1spt-BR!2sbr!4v1716742010103!5m2!1spt-BR!2sbr"} 
            width="100%" 
            height="100%" 
            style={{ border: 0 }} 
            allowFullScreen={true} 
            loading="lazy" 
            referrerPolicy="no-referrer-when-downgrade"
            className="block"
          />
        </div>

        <a 
          href={settings.eventAddress ? `https://maps.google.com/?q=${encodeURIComponent(settings.eventAddress)}` : "https://maps.google.com/?q=Parque+das+Aguas,+Barreiras+BA"} 
          target="_blank" 
          rel="noopener noreferrer"
          className="mt-6 z-10 inline-flex md:w-[85%] max-w-[320px] bg-[#1b3022] text-beige-linen py-3 px-6 rounded-xl hover:bg-[#112016] active:scale-95 transition-all text-center items-center justify-center gap-2 font-serif text-[11px] uppercase tracking-widest shadow-xl cursor-pointer border border-[#1b3022]/10"
        >
          <Navigation className="w-4 h-4 fill-current text-gold-soft" />
          <span>Traçar Rota no Mapa</span>
        </a>
      </motion.div>
    </section>
  );
}
