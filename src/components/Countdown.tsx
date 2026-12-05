import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

import contandoOsDiasFoto from '../assets/images/contando_os_dias.png';

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export default function Countdown() {
  const { settings } = useApp();
  const [timeLeft, setTimeLeft] = useState<TimeLeft>({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    let targetDate = new Date('2026-06-27T16:40:00-03:00').getTime();
    try {
      const dateText = settings.eventDate.toLowerCase();
      const timeText = settings.eventTime;
      
      let day = 27;
      let month = 5; // June defaults
      
      const dayMatch = dateText.match(/\d+/);
      if (dayMatch) {
         day = parseInt(dayMatch[0]);
      }
      
      if (dateText.includes('jan')) month = 0;
      else if (dateText.includes('fev')) month = 1;
      else if (dateText.includes('mar')) month = 2;
      else if (dateText.includes('abr')) month = 3;
      else if (dateText.includes('mai')) month = 4;
      else if (dateText.includes('jun')) month = 5;
      else if (dateText.includes('jul')) month = 6;
      else if (dateText.includes('ago')) month = 7;
      else if (dateText.includes('set')) month = 8;
      else if (dateText.includes('out')) month = 9;
      else if (dateText.includes('nov')) month = 10;
      else if (dateText.includes('dez')) month = 11;
      
      let hour = 16;
      let min = 40;
      const timeParts = timeText.split(':');
      if (timeParts.length >= 2) {
        hour = parseInt(timeParts[0]);
        min = parseInt(timeParts[1]);
      }
      
      const parsedDate = new Date(2026, month, day, hour, min, 0);
      if (!isNaN(parsedDate.getTime())) {
         targetDate = parsedDate.getTime();
      }
    } catch (err) {
      console.warn("Falling back for countdown calculations:", err);
    }

    const updateTimer = () => {
      const now = new Date().getTime();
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
  }, []);

  return (
    <section 
      id="cronograma"
      className="relative flex flex-col items-center bg-white pt-8 pb-0 overflow-hidden"
    >
      {/* Complete Image Wrapper Frame with Embedded Overlays */}
      <div className="relative w-full max-w-lg mx-auto flex flex-col items-center">
        
        {/* Background Photo containing empty top space */}
        <EditableElement 
          id="countdown_photo"
          field="countdownImage"
          isImage
          defaultContent={contandoOsDiasFoto}
          className="w-full h-auto object-contain select-none z-10 block"
        />

        {/* ABSOLUTE OVERLAY: TEXT & COUNTDOWN COHESIVELY ON TOP OF PHOTO */}
        <div className="absolute inset-x-0 top-0 bottom-0 z-20 flex flex-col items-center justify-between py-6 sm:py-10 md:py-12 px-6 text-center select-none">
          
          {/* 1. Title and phrase overlapping the top gray/empty canvas */}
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
              className="font-display text-4xl md:text-5xl text-[#1b3022] tracking-wider font-medium drop-shadow-sm leading-tight text-center"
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
              className="font-serif text-[10px] sm:text-xs italic text-[#1b3022]/70 max-w-[280px] sm:max-w-xs mx-auto leading-relaxed text-center"
            />

            {/* Confirm Presença Trigger Button */}
            <div className="pt-4 flex justify-center">
              <button 
                onClick={() => {
                  const element = document.getElementById('rsvp-section');
                  if (element) {
                    element.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="px-6 py-2.5 bg-[#1b3022] hover:bg-gold-soft hover:text-[#1b3022] text-white font-serif uppercase tracking-widest text-[10px] font-bold rounded-full shadow-lg transition-all active:scale-95 cursor-pointer border border-[#1b3022]/10"
              >
                Confirmar Presença
              </button>
            </div>
          </motion.div>

          {/* 2. Vintage Desk Calendar Style Countdown */}
          <div className="flex gap-4 sm:gap-6 md:gap-8 mb-4 sm:mb-8 scale-110 md:scale-125">
            {[
              { label: 'Dias', value: timeLeft.days },
              { label: 'Horas', value: timeLeft.hours },
              { label: 'Min', value: timeLeft.minutes },
              { label: 'Seg', value: timeLeft.seconds }
            ].map((item, idx) => (
              <motion.div 
                key={item.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.1, duration: 0.6 }}
                className="flex flex-col items-center"
              >
                {/* Desk Calendar Page Style */}
                <div className="relative w-16 h-20 sm:w-20 sm:h-24 md:w-24 md:h-28 rounded-xl bg-white shadow-[0_15px_30px_-5px_rgba(27,48,34,0.35)] border border-[#1b3022]/10 flex flex-col overflow-hidden">
                  {/* Binding Rings Area */}
                  <div className="h-1.5 w-full bg-[#1b3022]/5 border-b border-[#1b3022]/10 flex justify-center gap-1.5 py-0.5">
                    <div className="w-1 h-1 rounded-full bg-[#1b3022]/20" />
                    <div className="w-1 h-1 rounded-full bg-[#1b3022]/20" />
                    <div className="w-1 h-1 rounded-full bg-[#1b3022]/20" />
                  </div>
                  
                  {/* Number Section */}
                  <div className="flex-1 flex items-center justify-center bg-gradient-to-b from-white to-[#fdfaf6]">
                    <span className="font-serif text-3xl sm:text-4xl md:text-5xl font-black text-[#1b3022] tabular-nums tracking-tighter">
                      {String(item.value).padStart(2, '0')}
                    </span>
                  </div>

                  {/* Label Section */}
                  <div className="bg-white/5 backdrop-blur-[2px] py-2 w-full text-center border-t border-[#1b3022]/10">
                    <span className="font-sans text-[8px] sm:text-[9px] md:text-[10px] tracking-widest uppercase font-bold text-[#1b3022]/90">
                      {item.label}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Pure White SVG Wave Mask to transition smoothly elements below */}
        <div className="absolute bottom-[-2px] left-0 w-full overflow-hidden leading-none z-15">
          <svg className="relative block w-full h-[30px] sm:h-[60px]" data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
             <path d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V120H0V0c4.1,2.83,8.23,5.63,12.37,8.44C99.27,66.45,212.72,76.62,321.39,56.44Z" fill="#ffffff"></path>
          </svg>
        </div>

      </div>
    </section>
  );
}
