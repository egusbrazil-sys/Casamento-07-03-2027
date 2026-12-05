import { useState, useEffect, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mail, Send, Heart, User, MessageSquare } from 'lucide-react';
import { Message } from '../types';
import { useApp } from '../context/AppContext';

import muralDecor from '../assets/images/mural_de_mensagens.svg';

export default function Guestbook() {
  const { messages, submitMessage } = useApp();
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [showEnvelope, setShowEnvelope] = useState(false);
  const [openedMessage, setOpenedMessage] = useState<Message | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !content.trim()) return;

    setIsSending(true);

    try {
      const response = await submitMessage({
        name: name.trim(),
        content: content.trim()
      });

      if (response.success) {
        setName('');
        setContent('');
        setShowEnvelope(true);

        setTimeout(() => setShowEnvelope(false), 4500);
      } else {
        alert(response.error || "Ocorreu um erro ao depositar a mensagem.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section 
      id="mural"
      className="relative py-8 px-4 md:px-8 flex flex-col items-center justify-start overflow-hidden text-white"
      style={{
        background: '#1b3022'
      }}
    >
      {/* Decorative texture to make it premium */}
      <div className="absolute inset-0 opacity-[0.03] bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] pointer-events-none" />

      <div className="w-full max-w-2xl flex flex-col gap-6 z-10 items-center">
        
        {/* Title */}
        <div className="text-center space-y-1">
          <div className="flex items-center justify-center gap-1.5 text-white/50 mb-2">
            <span className="font-serif text-xs uppercase tracking-[0.25em] font-medium">Mural de Mensagens</span>
          </div>
          <h2 className="font-display text-5xl md:text-6xl tracking-wider text-white drop-shadow-sm">Deixe sua Mensagem</h2>
          <div className="w-16 h-[1px] bg-white/30 mx-auto mt-4" />
        </div>

        {/* Big Full-Screen Mail Envelope interactive box */}
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 1 }}
          className="w-full bg-[#fdfaf6] border border-white/60 rounded-3xl p-6 md:p-10 flex flex-col gap-8 shadow-2xl relative overflow-hidden text-[#1b3022]"
        >
          {/* Subtle line highlights */}
          <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-deep to-transparent opacity-20" />
          
          <form onSubmit={handleSubmit} className="space-y-6">
            
            {/* Input Name */}
            <div className="space-y-2 text-left">
              <label className="font-serif text-xs uppercase tracking-widest text-[#1b3022] flex items-center gap-2 font-semibold">
                <User className="w-3.5 h-3.5" />
                Seu Nome Completo
              </label>
              <input 
                type="text" 
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ex: Maria Alzira & Família"
                className="w-full bg-white border border-[#1b3022]/20 rounded-xl py-3 px-4 text-[#1b3022] text-sm focus:outline-none focus:border-[#1b3022]/60 focus:ring-1 focus:ring-[#1b3022]/40 transition-all font-serif shadow-sm placeholder:text-[#1b3022]/40"
              />
            </div>

            {/* Input Message Content */}
            <div className="space-y-2 text-left">
              <label className="font-serif text-xs uppercase tracking-widest text-[#1b3022] flex items-center gap-2 font-semibold">
                <MessageSquare className="w-3.5 h-3.5" />
                Suas Palavras de Voto / Carinho
              </label>
              <textarea 
                rows={4}
                required
                value={content}
                onChange={e => setContent(e.target.value)}
                placeholder="Escreva uma mensagem especial para confortar e parabenizar os noivos..."
                className="w-full bg-white border border-[#1b3022]/20 rounded-xl py-3 px-4 text-[#1b3022] text-sm focus:outline-none focus:border-[#1b3022]/60 focus:ring-1 focus:ring-[#1b3022]/40 transition-all font-serif leading-relaxed shadow-sm placeholder:text-[#1b3022]/40"
              />
            </div>

            {/* Interactive submit playbutton */}
            <motion.button
              whileTap={{ scale: 0.98 }}
              disabled={isSending}
              type="submit"
              className="w-full bg-[#1b3022] text-white font-serif font-bold text-xs uppercase tracking-widest py-3.5 rounded-xl hover:bg-[#112016] active:scale-95 transition-all shadow-md flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              {isSending ? (
                <>
                  <div className="w-4 h-4 rounded-full border-2 border-gold-soft border-t-transparent animate-spin" />
                  <span>Enviando envelope...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5 fill-current" />
                  <span>Depositar Mensagem</span>
                </>
              )}
            </motion.button>

          </form>

          {/* Success Letter Slide-in Notification */}
          <AnimatePresence>
            {showEnvelope && (
              <motion.div
                initial={{ transform: 'translateY(100px)', opacity: 0 }}
                animate={{ transform: 'translateY(0)', opacity: 1 }}
                exit={{ transform: 'translateY(-100px)', opacity: 0 }}
                className="absolute inset-0 bg-white/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-20 rounded-3xl"
              >
                <div className="w-16 h-16 rounded-full bg-emerald-deep/10 border-2 border-emerald-deep/20 flex items-center justify-center mb-4 shadow-inner">
                  <Mail className="w-8 h-8 text-emerald-deep animate-bounce" />
                </div>
                <h4 className="font-serif text-2xl font-bold tracking-tight text-emerald-deep">Mensagem Enviada!</h4>
                <p className="font-serif text-sm italic text-[#1b3022]/70 mt-1">Sua carta foi selada e depositada no mural.</p>
              </motion.div>
            )}
          </AnimatePresence>

        </motion.div>

      </div>

      {/* The Envelope Mural Decor Image directly below the form, outside of max-w-2xl for full screen wide centering */}
      <motion.div
         initial={{ opacity: 0, scale: 1 }}
         whileInView={{ opacity: 1, scale: 1.02 }}
         viewport={{ once: true }}
         transition={{ duration: 1.2 }}
         className="w-[calc(100%+2rem)] md:w-[calc(100%+4rem)] -mx-4 md:-mx-8 flex justify-center items-center mt-4 mb-4 z-10 overflow-hidden max-w-none"
      >
         <img 
            src={muralDecor} 
            alt="Mural Envelopes Decorativos" 
            className="w-full h-auto object-cover select-none"
         />
      </motion.div>

      {/* Another max-w-2xl container for the received messages list */}
      <div className="w-full max-w-2xl flex flex-col gap-6 z-10 items-center">
        {/* Posted messages shown as large cards */}
        <div className="w-full space-y-4">
          <div className="flex items-center justify-between text-xs font-mono uppercase tracking-[0.2em] text-white/70 font-semibold px-2 mb-4">
            <span>Mensagens Recebidas ({messages.length})</span>
          </div>

          <div className="flex flex-col gap-4 w-full">
            {messages.map((msg, i) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: (i % 3) * 0.1 }}
                className="bg-[#fdfaf6] border border-white/20 shadow-lg p-4 md:p-5 rounded-xl flex flex-col justify-between items-start text-left relative"
              >
                <MessageSquare className="w-4 h-4 text-[#1b3022]/40 absolute top-4 right-4" />
                <p className="font-serif text-sm md:text-base text-[#1b3022] leading-relaxed mb-4 italic">
                  "{msg.content}"
                </p>
                
                <div className="mt-auto w-full pt-3 border-t border-[#1b3022]/10 flex items-center justify-between">
                  <p className="font-serif text-xs md:text-sm font-bold text-[#1b3022]">{msg.name}</p>
                  <span className="font-mono text-[9px] uppercase text-[#1b3022]/50 tracking-wider font-semibold">
                    {new Date(msg.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
}
