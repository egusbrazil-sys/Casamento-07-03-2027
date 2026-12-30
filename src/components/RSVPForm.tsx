import { useState, useEffect, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, AlertCircle, ArrowLeft, ArrowUpRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RsvpEventType } from '../lib/db';
import EditableElement from './EditableElement';

interface RSVPFormProps {
  eventType?: RsvpEventType;
  sectionId?: string;
  deadlineOverride?: string;
  onNavigate?: (path: string, anchorId?: string) => void;
}

export default function RSVPForm({
  eventType = 'casamento',
  sectionId = 'rsvp-section',
  deadlineOverride,
  onNavigate,
}: RSVPFormProps) {
  const { submitRSVP, settings } = useApp();
  const [nome, setNome] = useState('');
  const [ira, setIra] = useState<'SIM' | 'NÃO' | null>('SIM');
  const [adultos, setAdultos] = useState(1);
  const [criancas, setCriancas] = useState(0);
  const [additionalAdultNames, setAdditionalAdultNames] = useState<string[]>([]);
  const [childNames, setChildNames] = useState<string[]>([]);
  const [telefone, setTelefone] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isWedding = eventType === 'casamento';
  const eventLabel =
    eventType === 'cha_panela'
      ? 'Chá de panela'
      : eventType === 'cha_lingerie'
      ? 'Chá de lingerie'
      : 'Casamento';

  // Keep dynamic adult companion inputs synchronized with adultos - 1
  useEffect(() => {
    const needed = Math.max(0, adultos - 1);
    setAdditionalAdultNames((prev) => {
      if (prev.length === needed) return prev;
      return Array.from({ length: needed }, (_, i) => prev[i] || '');
    });
  }, [adultos]);

  // Keep dynamic child inputs synchronized with criancas
  useEffect(() => {
    const needed = Math.max(0, criancas);
    setChildNames((prev) => {
      if (prev.length === needed) return prev;
      return Array.from({ length: needed }, (_, i) => prev[i] || '');
    });
  }, [criancas]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !telefone.trim()) return;

    const chosenIra = ira || 'SIM';
    if (chosenIra === 'SIM') {
      const missingAdultIdx = additionalAdultNames.findIndex((n) => !n.trim());
      if (missingAdultIdx !== -1) {
        setErrorMsg(`Por favor, preencha o nome do Adulto ${missingAdultIdx + 2}.`);
        return;
      }
      const missingChildIdx = childNames.findIndex((n) => !n.trim());
      if (missingChildIdx !== -1) {
        setErrorMsg(`Por favor, preencha o nome da Criança ${missingChildIdx + 1}.`);
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const response = await submitRSVP(
        {
          nome: nome.trim(),
          ira: chosenIra,
          adultos,
          criancas,
          telefone: telefone.trim(),
          observacoes: observacoes.trim(),
          additionalAdultNames:
            chosenIra === 'SIM' ? additionalAdultNames.map((n) => n.trim()) : [],
          childNames: chosenIra === 'SIM' ? childNames.map((n) => n.trim()) : [],
        },
        false,
        eventType
      );

      if (response.success) {
        setIsSubmitted(true);
      } else {
        setErrorMsg(response.error || 'Ocorreu um erro ao submeter sua presença.');
      }
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : '';
      const msg = err?.message || 'Ocorreu um erro inesperado.';
      setErrorMsg(code && !msg.includes(code) ? `[${code}] ${msg}` : msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderEventRsvpShortcuts = () => {
    if (!isWedding || !onNavigate) return null;
    return (
      <div className="w-full pt-5 flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-5">
        <button
          type="button"
          onClick={() => onNavigate('/cha-de-panela')}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white border border-[#1b3022]/15 hover:border-[#9b7a3c] shadow-sm text-[#1b3022] hover:text-[#9b7a3c] font-serif text-xs font-semibold uppercase tracking-[0.14em] transition-all cursor-pointer"
        >
          <span>Confirmar presença — Chá de panela</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-[#9b7a3c]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/cha-de-lingerie')}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white border border-[#1b3022]/15 hover:border-[#9b7a3c] shadow-sm text-[#1b3022] hover:text-[#9b7a3c] font-serif text-xs font-semibold uppercase tracking-[0.14em] transition-all cursor-pointer"
        >
          <span>Confirmar presença — Chá de lingerie</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-[#9b7a3c]" />
        </button>
      </div>
    );
  };

  const activeDeadlineText =
    deadlineOverride ||
    (eventType === 'cha_panela'
      ? settings.chaPanelaRsvpDeadline || '25 de janeiro de 2027'
      : eventType === 'cha_lingerie'
      ? settings.chaLingerieRsvpDeadline || '15 de fevereiro de 2027'
      : settings.rsvpDeadline || '07 de fevereiro de 2027');

  return (
    <section
      id={sectionId}
      className="relative bg-[#fdfaf6] py-12 md:py-16 px-5 md:px-8 flex flex-col items-center justify-start overflow-hidden scroll-mt-20"
    >
      <div className="w-full max-w-lg md:max-w-2xl z-10 flex flex-col items-center gap-6 text-center">
        {/* Header */}
        <div className="space-y-1.5">
          <span className="font-serif text-xs uppercase tracking-[0.25em] text-gold-soft">
            {isWedding ? 'Confirme' : `Confirmação · ${eventLabel}`}
          </span>

          {isWedding ? (
            <EditableElement
              id="rsvp_section_title"
              field="rsvpSectionTitle"
              defaultContent="Sua Presença"
              className="font-display text-5xl md:text-6xl text-[#1b3022] tracking-wider"
            />
          ) : (
            <h2 className="font-display text-5xl md:text-6xl text-[#1b3022] tracking-wider">
              Sua Presença
            </h2>
          )}

          <div className="w-12 h-[1px] bg-gold-soft mx-auto mt-2" />

          {isWedding ? (
            <EditableElement
              id="rsvp_section_subtitle"
              field="rsvpSectionSubtitle"
              defaultContent={`Por favor, confirme até ${activeDeadlineText}.`}
              className="font-serif text-xs uppercase tracking-widest text-[#1b3022]/65 mt-1"
            />
          ) : (
            <p className="font-serif text-xs uppercase tracking-widest text-[#1b3022]/65 mt-1">
              Por favor, confirme até {activeDeadlineText}.
            </p>
          )}
        </div>

        {/* Rounded Soft Card Form */}
        <div className="w-full bg-white/85 rounded-3xl border border-[#1b3022]/10 p-6 sm:p-8 shadow-sm relative overflow-hidden">
          <AnimatePresence mode="wait">
            {!isSubmitted ? (
              <motion.form
                key={`rsvp-form-${eventType}`}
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
                    className="text-red-700 text-xs py-2.5 px-3.5 rounded-2xl bg-red-50/90 border border-red-200 flex gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-sans leading-relaxed">{errorMsg}</span>
                  </motion.div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Name */}
                  <div className="space-y-1.5">
                    <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep font-semibold block">
                      Nome
                    </label>
                    <input
                      type="text"
                      required
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      placeholder={
                        (eventType === 'cha_panela'
                          ? settings.whitelistChaPanelaEnabled !== false
                          : eventType === 'cha_lingerie'
                            ? settings.whitelistChaLingerieEnabled !== false
                            : settings.whitelistEnabled !== false && settings.useWhitelist !== false)
                          ? 'Como está no convite'
                          : 'Seu nome completo'
                      }
                      className="w-full bg-[#fdfaf6]/80 rounded-xl border border-[#1b3022]/15 py-2.5 px-3.5 text-[#1b3022] text-sm focus:outline-none focus:border-[#9b7a3c] transition-colors font-serif placeholder:text-[#1b3022]/40"
                    />
                  </div>

                  {/* Telephone */}
                  <div className="space-y-1.5">
                    <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep block font-semibold">
                      Telefone para Contato
                    </label>
                    <input
                      type="tel"
                      required
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      placeholder="(00) 00000-0000"
                      className="w-full bg-[#fdfaf6]/80 rounded-xl border border-[#1b3022]/15 py-2.5 px-3.5 text-[#1b3022] text-sm focus:outline-none focus:border-[#9b7a3c] transition-colors font-serif placeholder:text-[#1b3022]/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  {/* Will you attend? */}
                  <div className="space-y-2">
                    <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep font-semibold block">
                      {eventType === 'cha_panela'
                        ? 'Você irá ao chá de panela?'
                        : eventType === 'cha_lingerie'
                        ? 'Você irá ao chá de lingerie?'
                        : 'Você irá ao piquenique?'}
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setIra('SIM')}
                        className={`py-2.5 rounded-xl font-serif text-xs uppercase tracking-widest transition-colors cursor-pointer ${
                          ira === 'SIM'
                            ? 'bg-[#1b3022] text-white font-bold shadow-sm'
                            : 'bg-[#fdfaf6]/80 border border-[#1b3022]/15 text-[#1b3022]/75 hover:text-[#1b3022]'
                        }`}
                      >
                        Sim
                      </button>
                      <button
                        type="button"
                        onClick={() => setIra('NÃO')}
                        className={`py-2.5 rounded-xl font-serif text-xs uppercase tracking-widest transition-colors cursor-pointer ${
                          ira === 'NÃO'
                            ? 'bg-[#1b3022] text-white font-bold shadow-sm'
                            : 'bg-[#fdfaf6]/80 border border-[#1b3022]/15 text-[#1b3022]/75 hover:text-[#1b3022]'
                        }`}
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
                      className="grid grid-cols-2 gap-4 overflow-hidden"
                    >
                      <div className="space-y-1.5">
                        <label className="font-serif text-[10px] uppercase tracking-wider text-emerald-deep/75 font-semibold block truncate">
                          Adultos (Inc. você)
                        </label>
                        <div className="flex items-center justify-between rounded-xl border border-[#1b3022]/15 bg-[#fdfaf6]/80 py-1.5 px-2">
                          <button
                            type="button"
                            onClick={() => setAdultos(Math.max(1, adultos - 1))}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-base font-bold text-[#1b3022] hover:bg-[#1b3022]/10 hover:text-[#9b7a3c] cursor-pointer"
                            aria-label="Diminuir adultos"
                          >
                            -
                          </button>
                          <span className="font-mono text-sm font-semibold tabular-nums">{adultos}</span>
                          <button
                            type="button"
                            onClick={() => setAdultos(adultos + 1)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-base font-bold text-[#1b3022] hover:bg-[#1b3022]/10 hover:text-[#9b7a3c] cursor-pointer"
                            aria-label="Aumentar adultos"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="font-serif text-[10px] uppercase tracking-wider text-emerald-deep/75 font-semibold block">
                          Crianças
                        </label>
                        <div className="flex items-center justify-between rounded-xl border border-[#1b3022]/15 bg-[#fdfaf6]/80 py-1.5 px-2">
                          <button
                            type="button"
                            onClick={() => setCriancas(Math.max(0, criancas - 1))}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-base font-bold text-[#1b3022] hover:bg-[#1b3022]/10 hover:text-[#9b7a3c] cursor-pointer"
                            aria-label="Diminuir crianças"
                          >
                            -
                          </button>
                          <span className="font-mono text-sm font-semibold tabular-nums">{criancas}</span>
                          <button
                            type="button"
                            onClick={() => setCriancas(criancas + 1)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-base font-bold text-[#1b3022] hover:bg-[#1b3022]/10 hover:text-[#9b7a3c] cursor-pointer"
                            aria-label="Aumentar crianças"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </div>

                {/* Dynamic Name Fields for Additional Adults and Children */}
                {ira === 'SIM' && (additionalAdultNames.length > 0 || childNames.length > 0) && (
                  <div className="pt-2 space-y-5 border-t border-[#1b3022]/10">
                    {additionalAdultNames.length > 0 && (
                      <div className="space-y-3">
                        <p className="font-serif text-[11px] uppercase tracking-widest text-emerald-deep/75 font-semibold">
                          Adultos acompanhantes
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {additionalAdultNames.map((adultVal, idx) => (
                            <div key={`extra-adult-${idx}`} className="space-y-1">
                              <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep font-semibold flex items-center justify-between">
                                <span>Nome</span>
                                <span className="text-[10px] font-normal text-[#1b3022]/55">
                                  Adulto {idx + 2}
                                </span>
                              </label>
                              <input
                                type="text"
                                required
                                value={adultVal}
                                onChange={(e) => {
                                  const next = [...additionalAdultNames];
                                  next[idx] = e.target.value;
                                  setAdditionalAdultNames(next);
                                }}
                                placeholder={`Nome do adulto ${idx + 2}`}
                                className="w-full bg-[#fdfaf6]/80 rounded-xl border border-[#1b3022]/15 py-2 px-3 text-[#1b3022] text-sm focus:outline-none focus:border-[#9b7a3c] transition-colors font-serif"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {childNames.length > 0 && (
                      <div className="space-y-3">
                        <p className="font-serif text-[11px] uppercase tracking-widest text-emerald-deep/75 font-semibold">
                          Crianças
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {childNames.map((childVal, idx) => (
                            <div key={`child-name-${idx}`} className="space-y-1">
                              <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep font-semibold flex items-center justify-between">
                                <span>Nome</span>
                                <span className="text-[10px] font-normal text-[#1b3022]/55">
                                  Criança {idx + 1}
                                </span>
                              </label>
                              <input
                                type="text"
                                required
                                value={childVal}
                                onChange={(e) => {
                                  const next = [...childNames];
                                  next[idx] = e.target.value;
                                  setChildNames(next);
                                }}
                                placeholder={`Nome da criança ${idx + 1}`}
                                className="w-full bg-[#fdfaf6]/80 rounded-xl border border-[#1b3022]/15 py-2 px-3 text-[#1b3022] text-sm focus:outline-none focus:border-[#9b7a3c] transition-colors font-serif"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Observations */}
                <div className="space-y-1.5">
                  <label className="font-serif text-xs uppercase tracking-widest text-emerald-deep block font-semibold">
                    Observações
                  </label>
                  <textarea
                    rows={2}
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    placeholder="Restrições alimentares, recados, etc."
                    className="w-full bg-[#fdfaf6]/80 rounded-xl border border-[#1b3022]/15 py-2.5 px-3.5 text-[#1b3022] text-sm focus:outline-none focus:border-[#9b7a3c] transition-colors font-serif leading-relaxed placeholder:text-[#1b3022]/40"
                  />
                </div>

                {/* Confirm button */}
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  disabled={isSubmitting}
                  type="submit"
                  className="w-full rounded-full bg-[#1b3022] text-white font-serif font-bold text-xs uppercase tracking-[0.2em] py-4 hover:bg-[#9b7a3c] hover:text-white active:scale-95 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 mt-2 shadow-md"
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
                key={`rsvp-submitted-${eventType}`}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className={
                  eventType === 'cha_panela'
                    ? 'py-8 px-4 sm:px-6 text-center flex flex-col items-center gap-4 rounded-3xl bg-gradient-to-b from-[#fdfaf6] via-[#f7f2e7] to-[#f1eadc] border-2 border-[#9b7a3c]/40 shadow-md'
                    : eventType === 'cha_lingerie'
                    ? 'py-8 px-4 sm:px-6 text-center flex flex-col items-center gap-4 rounded-3xl bg-gradient-to-b from-[#fdfaf6] via-[#f6f1fa] to-[#ede5f5] border-2 border-[#8b5ca6]/35 shadow-md'
                    : 'py-8 text-center flex flex-col items-center gap-4'
                }
              >
                <div
                  className={
                    eventType === 'cha_panela'
                      ? 'w-16 h-16 rounded-full bg-[#1b3022] flex items-center justify-center text-[#C5A059] shadow-sm mb-1'
                      : eventType === 'cha_lingerie'
                      ? 'w-16 h-16 rounded-full bg-[#5E3686] flex items-center justify-center text-[#EFE8F5] shadow-sm mb-1'
                      : 'w-14 h-14 rounded-full bg-[#1b3022]/5 flex items-center justify-center text-gold-soft mb-1'
                  }
                >
                  <CheckCircle className="w-9 h-9" />
                </div>

                {eventType === 'cha_panela' && (
                  <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#9b7a3c]/15 text-[#9b7a3c] font-serif text-[10px] uppercase tracking-[0.22em] font-bold">
                    Chá de Panela · Presença Confirmada
                  </span>
                )}

                {eventType === 'cha_lingerie' && (
                  <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#8b5ca6]/15 text-[#5E3686] font-serif text-[10px] uppercase tracking-[0.22em] font-bold">
                    Chá de Lingerie · Presença Confirmada
                  </span>
                )}

                <h4 className="font-display text-4xl sm:text-5xl text-[#1b3022]">
                  {eventType === 'cha_panela' || eventType === 'cha_lingerie'
                    ? 'Obrigado por confirmar!'
                    : 'Presença Confirmada!'}
                </h4>

                <p className="font-serif text-sm sm:text-base italic text-[#1b3022]/85 max-w-md leading-relaxed mt-1">
                  {ira === 'SIM'
                    ? eventType === 'cha_panela'
                      ? `Que alegria contar com você${nome ? `, ${nome.trim()}` : ''}! Obrigado de coração por celebrar esse piquenique especial do nosso Chá de Panela. Mal podemos esperar para nos abraçarmos e inaugurarmos juntos a contagem regressiva do nosso novo lar!`
                      : eventType === 'cha_lingerie'
                      ? `Que alegria contar com você${nome ? `, ${nome.trim()}` : ''}! Agradecemos de coração por confirmar presença no Chá de Lingerie. Vai ser uma noite leve, divertida e inesquecível!`
                      : 'Agradecemos de coração a sua confirmação. Mal podemos esperar para celebrar este piquenique inesquecível ao seu lado!'
                    : eventType === 'cha_panela'
                    ? `Agradecemos muito por nos avisar${nome ? `, ${nome.trim()}` : ''}. Mesmo de longe, o seu carinho e suas boas energias estarão conosco nessa tarde especial!`
                    : eventType === 'cha_lingerie'
                    ? `Agradecemos muito por nos avisar${nome ? `, ${nome.trim()}` : ''}. Sentiremos sua falta, mas seu carinho estará presente nessa noite especial!`
                    : 'Agradecemos por nos avisar. Suas doces palavras estarão representadas e guardadas por nós!'}
                </p>

                {eventType === 'cha_panela' && (
                  <div className="w-full max-w-sm rounded-2xl bg-white/80 border border-[#9b7a3c]/25 px-4 py-3 text-xs font-serif text-[#1b3022]/85 space-y-1">
                    <p className="font-bold text-[#1b3022]">
                      {settings.chaPanelaDateText || '07 de Fevereiro de 2027'} · {settings.chaPanelaTimeText || '16:30h'}
                    </p>
                    <p className="italic text-[#9b7a3c]">
                      {settings.chaPanelaLocationText || 'Parque das Águas'} · Barreiras - BA
                    </p>
                  </div>
                )}

                {eventType === 'cha_lingerie' && (
                  <div className="w-full max-w-sm rounded-2xl bg-white/80 border border-[#8b5ca6]/25 px-4 py-3 text-xs font-serif text-[#1b3022]/85 space-y-1">
                    <p className="font-bold text-[#1b3022]">
                      {settings.chaLingerieDateText || '27 de Fevereiro de 2027'} · {settings.chaLingerieTimeText || '17:30h'}
                    </p>
                    <p className="italic text-[#8b5ca6]">
                      {settings.chaLingerieLocationText || 'Rua José do Patrocínio, 515, Novo Horizonte, Barreiras - Bahia'}
                    </p>
                  </div>
                )}

                {/* Botões Chá de Panela e Chá de Lingerie exibidos novamente na tela de confirmação concluída */}
                {isWedding && onNavigate && (
                  <div className="w-full pt-3 space-y-2">
                    <p className="font-serif text-[11px] uppercase tracking-[0.2em] text-[#9b7a3c] font-semibold">
                      Confirme também nos demais encontros
                    </p>
                    {renderEventRsvpShortcuts()}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  {eventType === 'cha_panela' && (
                    <button
                      type="button"
                      onClick={() =>
                        document
                          .getElementById('presentes-cha-panela')
                          ?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1b3022] hover:bg-[#9b7a3c] text-white text-xs font-serif uppercase tracking-widest font-semibold cursor-pointer transition-colors shadow-xs"
                    >
                      <span>Ver Lista do Chá</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsSubmitted(false)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#1b3022]/20 hover:border-[#9b7a3c] text-xs font-serif uppercase tracking-widest text-[#1b3022] hover:text-[#9b7a3c] font-semibold cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Voltar ao formulário</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Botões Chá de Panela e Chá de Lingerie abaixo do formulário inicial do Casamento */}
        {!isSubmitted && renderEventRsvpShortcuts()}
      </div>
    </section>
  );
}
