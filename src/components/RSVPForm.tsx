import { useState, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Calendar, Users, Phone, FileText, CheckCircle, Heart, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

export default function RSVPForm() {
  const { submitRSVP } = useApp();
  const [nome, setNome] = useState('');
  const [ira, setIra] = useState<'SIM' | 'NÃO' | null>('SIM');
  const [adultos, setAdultos] = useState(2);
  const [criancas, setCriancas] = useState(0);
  const [telefone, setTelefone] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !telefone.trim()) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const response = await submitRSVP({
        nome: nome.trim(),
        ira: ira || 'SIM',
        adultos,
        criancas,
        telefone: telefone.trim(),
        observacoes: observacoes.trim()
      });

      if (response.success) {
        setIsSubmitted(true);
      } else {
        setErrorMsg(response.error || "Ocorreu um erro ao submeter sua presença.");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Ocorreu um erro inesperado.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section 
      id="rsvp-section"
      className="relative bg-[#fdfaf6] py-8 px-4 md:px-8 flex flex-col items-center justify-start overflow-hidden"
    >
      {/* Delicate line decorations */}
      <div className="absolute inset-0 opacity-5 bg-[radial-gradient(#1b3022_1.5px,transparent_1.5px)] [background-size:20px_20px] pointer-events-none" />

      <div className="w-full max-w-lg z-10 flex flex-col items-center gap-4 text-center">
        
        {/* Header */}
        <div className="space-y-1">
          <span className="font-serif text-xs uppercase tracking-[0.25em] text-gold-soft">Confirme</span>
          <EditableElement 
            id="rsvp_section_title"
            field="rsvpSectionTitle"
            defaultContent="Sua Presença"
            className="font-display text-5xl md:text-6xl text-[#1b3022] tracking-wider drop-shadow-sm"
          />
          <div className="w-12 h-[1px] bg-gold-soft mx-auto mt-2" />
          <EditableElement 
            id="rsvp_section_subtitle"
            field="rsvpSectionSubtitle"
            defaultContent="Por favor, confirme até 31 de maio de 2026."
            className="font-serif text-xs uppercase tracking-widest text-[#1b3022]/60 mt-1"
          />
        </div>

        {/* Paper form block */}
        <div className="w-full bg-white border border-gold-soft/15 rounded-3xl p-6 md:p-8 shadow-xl relative overflow-hidden">
          
          <AnimatePresence mode="wait">
            {!isSubmitted ? (
              <motion.form 
                key="rsvp-form"
                onSubmit={handleSubmit}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-6 text-left"
              >
                {errorMsg && (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-red-50 text-red-700 text-xs rounded-2xl p-4 flex gap-2 border border-red-100/50"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-sans leading-relaxed">{errorMsg}</span>
                  </motion.div>
                )}
                
                {/* Name */}
                <div className="space-y-2">
                  <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep font-semibold block">
                    Nome Completo
                  </label>
                  <input 
                    type="text" 
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Como está no convite"
                    className="w-full bg-[#fdfaf6] border border-[#1b3022]/15 rounded-xl py-3 px-4 text-[#1b3022] text-sm focus:outline-none focus:border-gold-soft transition-all font-serif"
                  />
                </div>

                {/* Will you attend? */}
                <div className="space-y-2">
                  <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep font-semibold block">
                    Você irá ao piquenique?
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setIra('SIM')}
                      className={`py-3 rounded-xl font-serif text-xs uppercase tracking-widest border transition-all cursor-pointer ${ira === 'SIM' ? 'bg-[#1b3022] border-[#1b3022] text-white font-bold shadow-md' : 'bg-white border-[#1b3022]/15 text-[#1b3022]/70 hover:bg-beige-linen'}`}
                    >
                      Sim
                    </button>
                    <button
                      type="button"
                      onClick={() => setIra('NÃO')}
                      className={`py-3 rounded-xl font-serif text-xs uppercase tracking-widest border transition-all cursor-pointer ${ira === 'NÃO' ? 'bg-[#1b3022] border-[#1b3022] text-white font-bold shadow-md' : 'bg-white border-[#1b3022]/15 text-[#1b3022]/70 hover:bg-beige-linen'}`}
                    >
                      Não
                    </button>
                  </div>
                </div>

                {/* Counters for adults/children */}
                {ira === 'SIM' && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="grid grid-cols-2 gap-4 pt-1 overflow-hidden"
                  >
                    <div className="space-y-2">
                      <label className="font-serif text-[10px] uppercase tracking-wider text-emerald-deep/70 font-semibold block">
                        Adultos (Incluindo você)
                      </label>
                      <div className="flex items-center justify-between bg-[#fdfaf6] border border-[#1b3022]/15 rounded-xl p-2.5">
                        <button 
                          type="button"
                          onClick={() => setAdultos(Math.max(1, adultos - 1))}
                          className="w-8 h-8 rounded-full bg-white border border-[#1b3022]/15 flex items-center justify-center text-sm font-bold text-[#1b3022] cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-mono text-sm font-semibold">{adultos}</span>
                        <button 
                          type="button"
                          onClick={() => setAdultos(adultos + 1)}
                          className="w-8 h-8 rounded-full bg-white border border-[#1b3022]/15 flex items-center justify-center text-sm font-bold text-[#1b3022] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="font-serif text-[10px] uppercase tracking-wider text-emerald-deep/70 font-semibold block">
                        Crianças
                      </label>
                      <div className="flex items-center justify-between bg-[#fdfaf6] border border-[#1b3022]/15 rounded-xl p-2.5">
                        <button 
                          type="button"
                          onClick={() => setCriancas(Math.max(0, criancas - 1))}
                          className="w-8 h-8 rounded-full bg-white border border-[#1b3022]/15 flex items-center justify-center text-sm font-bold text-[#1b3022] cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-mono text-sm font-semibold">{criancas}</span>
                        <button 
                          type="button"
                          onClick={() => setCriancas(criancas + 1)}
                          className="w-8 h-8 rounded-full bg-white border border-[#1b3022]/15 flex items-center justify-center text-sm font-bold text-[#1b3022] cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Telephone */}
                <div className="space-y-2">
                  <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep block font-semibold">
                    Telefone para Contato
                  </label>
                  <input 
                    type="tel" 
                    required
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    placeholder="(00) 00000-0000"
                    className="w-full bg-[#fdfaf6] border border-[#1b3022]/15 rounded-xl py-3 px-4 text-[#1b3022] text-sm focus:outline-none focus:border-gold-soft transition-all font-serif"
                  />
                </div>

                {/* Observations */}
                <div className="space-y-2">
                  <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep block font-semibold">
                    Observações
                  </label>
                  <textarea 
                    rows={3}
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    placeholder="Restrições alimentares, recados, etc."
                    className="w-full bg-[#fdfaf6] border border-[#1b3022]/15 rounded-xl py-3 px-4 text-[#1b3022] text-sm focus:outline-none focus:border-gold-soft transition-all font-serif leading-relaxed"
                  />
                </div>

                {/* Confirm button */}
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  disabled={isSubmitting}
                  type="submit"
                  className="w-full bg-[#1b3022] text-white font-serif font-bold text-xs uppercase tracking-widest py-4 rounded-xl hover:bg-gold-soft hover:text-[#1b3022] active:scale-95 transition-all shadow-md flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 mt-4"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      <span>Salvando confirmação...</span>
                    </>
                  ) : (
                    <span>Confirmar Presença</span>
                  )}
                </motion.button>

              </motion.form>
            ) : (
              <motion.div 
                key="rsvp-submitted"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-10 text-center flex flex-col items-center gap-4"
              >
                <div className="w-16 h-16 rounded-full bg-gold-soft/15 border border-gold-soft flex items-center justify-center text-gold-soft mb-2">
                  <CheckCircle className="w-8 h-8 fill-gold-soft/10 animate-pulse" />
                </div>
                <h4 className="font-display text-5xl text-[#1b3022]">Presença Confirmada!</h4>
                <p className="font-serif text-sm italic text-[#1b3022]/80 max-w-sm leading-relaxed mt-2">
                  {ira === 'SIM' 
                    ? 'Agradecemos de coração a sua confirmação. Mal podemos esperar para celebrar este piquenique inesquecível ao seu lado!' 
                    : 'Agradecemos por nos avisar. Suas doces palavras estarão representadas e guardadas por nós!'}
                </p>
                <button
                  onClick={() => setIsSubmitted(false)}
                  className="mt-6 text-xs font-serif uppercase tracking-widest text-gold-soft hover:underline cursor-pointer"
                >
                  Alterar ou Confirmar outro Convidado
                </button>
              </motion.div>
            )}
          </AnimatePresence>

        </div>

      </div>
    </section>
  );
}
