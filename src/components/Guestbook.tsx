import { useState, FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mail,
  Send,
  Heart,
  User,
  MessageSquare,
  Feather,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CloudDivider } from './CloudDecor';
import muralDecor from '../assets/images/mural_de_mensagens.svg';

const INITIAL_VISIBLE_MESSAGES = 3;

export default function Guestbook() {
  const { messages, submitMessage } = useApp();
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [showEnvelope, setShowEnvelope] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeLetterIndex, setActiveLetterIndex] = useState<number | null>(null);
  const [showAllMessages, setShowAllMessages] = useState(false);

  const visibleMessages = showAllMessages
    ? messages
    : messages.slice(0, INITIAL_VISIBLE_MESSAGES);

  const activeLetter =
    activeLetterIndex !== null && messages.length > 0
      ? messages[((activeLetterIndex % messages.length) + messages.length) % messages.length]
      : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !content.trim()) return;

    setIsSending(true);
    setSubmitError(null);

    try {
      const response = await submitMessage({
        name: name.trim(),
        content: content.trim(),
      });

      if (response.success) {
        setName('');
        setContent('');
        setShowEnvelope(true);
        setTimeout(() => setShowEnvelope(false), 4200);
      } else {
        setSubmitError(response.error || 'Ocorreu um erro ao depositar a mensagem.');
      }
    } catch (err: any) {
      console.error(err);
      setSubmitError(err?.message || 'Ocorreu um erro ao depositar a mensagem.');
    } finally {
      setIsSending(false);
    }
  };

  const openLetterById = (id: string) => {
    const idx = messages.findIndex((m) => m.id === id);
    if (idx !== -1) {
      setActiveLetterIndex(idx);
    }
  };

  const goToNextLetter = () => {
    if (messages.length <= 1 || activeLetterIndex === null) return;
    setActiveLetterIndex((activeLetterIndex + 1) % messages.length);
  };

  return (
    <section
      id="mural"
      className="relative bg-[#1b3022] text-[#fdfaf6] flex flex-col items-center justify-start overflow-hidden"
    >
      <div className="w-full pt-8 md:pt-12 pb-8 md:pb-10 px-4 md:px-8 lg:px-12 flex flex-col items-center">
      {/* Title */}
      <div className="w-full max-w-6xl mx-auto text-center space-y-1 z-10 mb-5 md:mb-7">
        <div className="flex items-center justify-center gap-1.5 text-gold-soft mb-1.5">
          <span className="font-serif text-xs uppercase tracking-[0.25em] font-semibold">
            Mural de Mensagens
          </span>
        </div>
        <h2 className="font-display text-5xl md:text-6xl tracking-wider text-[#fdfaf6]">
          Deixe sua Mensagem
        </h2>
        <div className="w-16 h-[1px] bg-gold-soft/50 mx-auto mt-3" />
      </div>

      {/* Top Grid: Rounded Light Form + Envelopes Artwork Side-by-Side */}
      <div className="w-full max-w-2xl md:max-w-6xl mx-auto flex flex-col md:grid md:grid-cols-12 md:gap-8 lg:gap-12 md:items-center z-10">
        {/* Rounded Message Form Card */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="md:col-span-6 w-full bg-white/95 rounded-3xl border border-[#1b3022]/12 p-6 sm:p-7 flex flex-col gap-5 relative text-[#1b3022] shadow-md overflow-hidden"
        >
          <form onSubmit={handleSubmit} className="space-y-6">
            {submitError && (
              <div className="text-rose-800 text-xs py-2 px-3 rounded-xl bg-rose-50 border border-rose-200 text-left">
                {submitError}
              </div>
            )}

            <div className="space-y-1.5 text-left">
              <label className="font-serif text-xs uppercase tracking-[0.2em] text-[#9b7a3c] flex items-center gap-2 font-semibold">
                <User className="w-3.5 h-3.5" />
                Seu Nome Completo
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Maria Alzira & Família"
                className="w-full bg-[#fdfaf6]/90 rounded-xl border border-[#1b3022]/18 py-2.5 px-3.5 text-[#1b3022] text-sm focus:outline-none focus:border-[#9b7a3c] transition-colors font-serif placeholder:text-[#1b3022]/40"
              />
            </div>

            <div className="space-y-1.5 text-left">
              <label className="font-serif text-xs uppercase tracking-[0.2em] text-[#9b7a3c] flex items-center gap-2 font-semibold">
                <MessageSquare className="w-3.5 h-3.5" />
                Suas Palavras de Carinho
              </label>
              <textarea
                rows={4}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Escreva uma mensagem especial para os noivos..."
                className="w-full bg-[#fdfaf6]/90 rounded-xl border border-[#1b3022]/18 py-2.5 px-3.5 text-[#1b3022] text-sm focus:outline-none focus:border-[#9b7a3c] transition-colors font-serif leading-relaxed placeholder:text-[#1b3022]/40"
              />
            </div>

            <motion.button
              whileTap={{ scale: 0.98 }}
              disabled={isSending}
              type="submit"
              className="w-full sm:w-auto px-8 rounded-full bg-[#1b3022] text-white font-serif font-semibold text-xs uppercase tracking-[0.2em] py-3.5 hover:bg-[#9b7a3c] active:scale-95 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 shadow-md"
            >
              {isSending ? (
                <>
                  <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  <span>Enviando...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5 fill-current" />
                  <span>Depositar Mensagem</span>
                </>
              )}
            </motion.button>
          </form>

          {/* GPU Success Slide-in Confirmation */}
          <AnimatePresence>
            {showEnvelope && (
              <motion.div
                initial={{ transform: 'translateY(40px)', opacity: 0 }}
                animate={{ transform: 'translateY(0)', opacity: 1 }}
                exit={{ transform: 'translateY(-30px)', opacity: 0 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className="absolute inset-0 rounded-3xl bg-[#fdfaf6]/97 flex flex-col items-center justify-center p-6 text-center z-20"
              >
                <div className="w-14 h-14 flex items-center justify-center mb-3 text-[#9b7a3c]">
                  <Mail className="w-8 h-8" />
                </div>
                <h4 className="font-display text-4xl text-[#1b3022]">
                  Mensagem Enviada!
                </h4>
                <p className="font-serif text-sm italic text-[#1b3022]/80 mt-1">
                  Sua carta foi selada e depositada abaixo em nosso mural.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Decorative Envelopes Artwork without Boxed Borders or Heavy Shadows */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="md:col-span-6 w-full flex flex-col items-center justify-center mt-5 mb-2 md:my-0 z-10 overflow-hidden"
        >
          <img
            src={muralDecor}
            alt="Mural Envelopes Decorativos"
            loading="lazy"
            decoding="async"
            className="w-full h-auto object-cover md:object-contain md:max-h-[400px] lg:max-h-[440px] select-none artwork-radial-blend"
          />
          <p className="hidden md:block font-serif italic text-xs lg:text-sm text-[#fdfaf6]/75 text-center mt-3 max-w-sm leading-relaxed">
            Clique em qualquer envelope abaixo para abrir a carta completa em papel antigo.
          </p>
        </motion.div>
      </div>

      {/* Closed Envelope Previews Grid */}
      <div className="w-full max-w-2xl md:max-w-6xl mx-auto flex flex-col gap-4 z-10 items-center mt-8 md:mt-10">
        <div className="w-full space-y-5">
          <div className="flex items-center justify-between text-xs font-serif uppercase tracking-[0.2em] text-[#fdfaf6]/80 font-semibold px-1 border-b border-[#fdfaf6]/20 pb-2.5">
            <span>Cartas Recebidas ({messages.length})</span>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveLetterIndex(0)}
                className="text-[11px] font-serif tracking-widest text-gold-soft hover:underline cursor-pointer"
              >
                Ler primeira carta
              </button>
            )}
          </div>

          {visibleMessages.length === 0 ? (
            <div className="w-full py-10 text-center">
              <p className="font-serif italic text-sm text-[#fdfaf6]/75">
                Ainda não há cartas depositadas. Escreva a primeira mensagem acima!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6 w-full items-stretch">
              {visibleMessages.map((msg, i) => {
              const dateLabel = new Date(msg.createdAt).toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: 'short',
              });

              return (
                <motion.button
                  key={msg.id}
                  type="button"
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, delay: Math.min(i, 3) * 0.05 }}
                  onClick={() => openLetterById(msg.id)}
                  className="group relative w-full h-full text-left rounded-2xl border border-[#9a7b4f]/25 shadow-md bg-[#efe4ce] hover:bg-[#f5ebd6] overflow-hidden cursor-pointer transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between p-5 text-[#2d2114]"
                  style={{
                    backgroundImage:
                      'linear-gradient(155deg, rgba(255,252,245,0.6) 0%, rgba(235,219,189,0.8) 100%)',
                  }}
                >
                  {/* Subtle Sealed Envelope V-Flap SVG Line */}
                  <svg
                    viewBox="0 0 320 44"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 inset-x-0 w-full h-9 opacity-45"
                  >
                    <path
                      d="M0 0 L160 36 L320 0"
                      fill="rgba(197,160,89,0.12)"
                      stroke="rgba(128,96,52,0.35)"
                      strokeWidth="1"
                    />
                  </svg>

                  <div className="relative z-10 pt-2 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif text-base font-bold text-[#1b3022] truncate">
                        {msg.name}
                      </span>
                      <span className="font-serif text-xs text-[#6c5234]/80 shrink-0 tabular-nums">
                        {dateLabel}
                      </span>
                    </div>

                    <p className="font-serif italic text-sm text-[#3c2d1d]/85 leading-relaxed line-clamp-2">
                      “{msg.content}”
                    </p>
                  </div>

                  <div className="relative z-10 mt-4 pt-2.5 border-t border-[#9a7b4f]/20 flex items-center justify-between text-xs font-serif text-[#1b3022]/75 group-hover:text-[#1b3022]">
                    <span className="inline-flex items-center gap-1.5 font-medium tracking-wide">
                      <Mail className="w-3.5 h-3.5 text-[#8a683a]" />
                      <span>Toque para abrir a carta</span>
                    </span>
                    <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </motion.button>
              );
            })}
            </div>
          )}

          {/* Toggle for Showing Remaining Messages */}
          {messages.length > INITIAL_VISIBLE_MESSAGES && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllMessages((prev) => !prev)}
                className="px-6 py-2.5 rounded-full border border-[#fdfaf6]/35 text-[#fdfaf6] hover:bg-[#fdfaf6] hover:text-[#1b3022] font-serif text-xs uppercase tracking-[0.2em] transition-colors cursor-pointer flex items-center gap-2"
              >
                <span>
                  {showAllMessages
                    ? 'Ver menos recados'
                    : `Ver mais recados (${messages.length - INITIAL_VISIBLE_MESSAGES})`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
      </div>

      <CloudDivider topColor="#1b3022" bottomColor="#eeede7" />

      {/* Antique Parchment Paper Modal Reader with "Voltar" and "Próximo recado" */}
      {activeLetter &&
        activeLetterIndex !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9992] bg-[#0e1a12]/80 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            onClick={() => setActiveLetterIndex(null)}
          >
            <motion.div
              key={activeLetter.id}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-xl rounded-xl border border-[#b48f5a]/55 shadow-[0_28px_65px_-12px_rgba(0,0,0,0.75)] overflow-hidden text-[#352414]"
              style={{
                background:
                  'radial-gradient(circle at 50% 35%, #f7edd6 0%, #efe0be 64%, #e2cca2 100%)',
                boxShadow:
                  'inset 0 0 42px rgba(120, 82, 36, 0.22), 0 28px 65px -12px rgba(0, 0, 0, 0.72)',
              }}
            >
              {/* Inner Antique Stationery Frame */}
              <div className="m-2.5 sm:m-3.5 rounded-lg border border-[#8e6a3a]/30 p-5 sm:p-8 flex flex-col gap-5">
                {/* Header */}
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#8e6a3a]/25">
                  <span className="font-serif text-xs uppercase tracking-[0.22em] text-[#6d4f28] font-semibold flex items-center gap-2">
                    <Feather className="w-3.5 h-3.5" />
                    <span>Queridos Laianny &amp; João,</span>
                  </span>
                  <span className="font-serif text-xs text-[#6d4f28]/80 tabular-nums">
                    {String(((activeLetterIndex % messages.length) + messages.length) % messages.length + 1).padStart(2, '0')} / {String(messages.length).padStart(2, '0')}
                  </span>
                </div>

                {/* Ruled Antique Letter Body */}
                <div
                  className="max-h-[50vh] overflow-y-auto pr-1"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(to bottom, transparent 0px, transparent 29px, rgba(132,96,48,0.14) 29px, rgba(132,96,48,0.14) 30px)',
                    backgroundPosition: '0 8px',
                  }}
                >
                  <p className="font-serif italic text-base sm:text-lg text-[#2c1d10] leading-[30px] whitespace-pre-line min-h-[90px]">
                    “{activeLetter.content}”
                  </p>
                </div>

                {/* Signature & Date */}
                <div className="pt-3 border-t border-[#8e6a3a]/25 flex items-end justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="font-serif text-xs italic text-[#6d4f28]/85">
                      Com carinho,
                    </span>
                    <span className="font-display text-3xl sm:text-[34px] text-[#1b3022] leading-tight">
                      {activeLetter.name}
                    </span>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Heart className="w-4 h-4 text-[#8c6432] fill-[#8c6432]/30" />
                    <span className="font-serif text-xs text-[#6d4f28]/80 tabular-nums">
                      {new Date(activeLetter.createdAt).toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                {activeLetter.adminReply && activeLetter.adminReply.trim() && (
                  <div className="bg-[#faf2e1]/75 border border-[#8e6a3a]/25 rounded-lg p-3.5 space-y-1">
                    <p className="font-serif text-xs uppercase tracking-wider font-bold text-[#6d4f28]">
                      Resposta dos Noivos
                    </p>
                    <p className="font-serif text-sm italic text-[#2c1d10]">
                      {activeLetter.adminReply}
                    </p>
                  </div>
                )}

                {/* Navigation Footer: Voltar + Próximo recado */}
                <div className="pt-2 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveLetterIndex(null)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#8e6a3a]/40 bg-[#faf2e1]/80 hover:bg-[#faf2e1] text-[#2c1d10] font-serif text-xs font-bold uppercase tracking-widest cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Voltar</span>
                  </button>

                  {messages.length > 1 && (
                    <button
                      type="button"
                      onClick={goToNextLetter}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1b3022] hover:bg-[#112016] text-[#fdfaf6] font-serif text-xs font-bold uppercase tracking-widest cursor-pointer shadow-md transition-colors"
                    >
                      <span>Próximo recado</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>,
          document.body
        )}
    </section>
  );
}
