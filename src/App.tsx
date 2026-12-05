import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Menu, X, Heart, Sparkles, ChevronUp, User } from 'lucide-react';
import Hero from './components/Hero';
import Invitation from './components/Invitation';
import Playlist from './components/Playlist';
import OpenLetter from './components/OpenLetter';
import Countdown from './components/Countdown';
import Location from './components/Location';
import DressCode from './components/DressCode';
import Guestbook from './components/Guestbook';
import RSVPForm from './components/RSVPForm';
import GiftList from './components/GiftList';
import ThankYou from './components/ThankYou';
import nuvemLogo from './assets/images/nuvem-logo.svg';
import { useApp } from './context/AppContext';
import AdminPanel from './components/AdminPanel';

export default function App() {
  const { currentUser, isAdminUser, isAdminPanelOpen, setIsAdminPanelOpen } = useApp();
  const [activeSection, setActiveSection] = useState('inicio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Monitor scroll for nav spy and back to top button
  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY + 200;
      
      // Toggle scroll to top button
      if (window.scrollY > 600) {
        setShowScrollTop(true);
      } else {
        setShowScrollTop(false);
      }

      // Check section ranges
      const sections = ['inicio', 'convite', 'playlist', 'carta-aberta', 'cronograma', 'local', 'dress-code', 'mural', 'presentes', 'rsvp-section', 'agradecimento'];
      for (const section of sections) {
        const el = document.getElementById(section);
        if (el) {
          const offsetTop = el.offsetTop;
          const offsetHeight = el.offsetHeight;
          if (scrollPos >= offsetTop && scrollPos < offsetTop + offsetHeight) {
            setActiveSection(section);
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      setMobileMenuOpen(false);
    }
  };

  const navItems = [
    { label: 'Início', id: 'inicio' },
    { label: 'Convite', id: 'convite' },
    { label: 'Playlist', id: 'playlist' },
    { label: 'Carta Aberta', id: 'carta-aberta' },
    { label: 'Contagem', id: 'cronograma' },
    { label: 'Local', id: 'local' },
    { label: 'Dress Code', id: 'dress-code' },
    { label: 'Mural', id: 'mural' },
    { label: 'Presentes', id: 'presentes' },
    { label: 'Presença', id: 'rsvp-section' },
    { label: 'Obrigado', id: 'agradecimento' }
  ];

  return (
    <div className="relative min-h-screen bg-beige-linen selection:bg-gold-soft selection:text-emerald-deep font-sans">
      
      {/* 1. Universal Header & Navigation Ribbon - Floating Elegantly */}
      <nav className="fixed top-4 inset-x-4 z-40 bg-white/75 backdrop-blur-md rounded-full border border-gold-soft/20 px-6 py-3 shadow-md flex justify-between items-center max-w-5xl mx-auto">
        <button 
          onClick={() => scrollToSection('inicio')}
          className="flex items-center cursor-pointer group py-1"
        >
          <img 
            src={nuvemLogo} 
            alt="Laianny & João" 
            className="h-8 md:h-10 w-auto opacity-95 group-hover:opacity-100 transition-opacity" 
            style={{ filter: 'brightness(0) sepia(1) hue-rotate(95deg) saturate(300%) brightness(0.25)' }}
          />
        </button>

        {/* Desktop Menu */}
        <div className="hidden lg:flex items-center gap-6">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => scrollToSection(item.id)}
              className={`font-serif text-xs uppercase tracking-widest cursor-pointer hover:text-gold-soft transition-colors relative py-1 ${activeSection === item.id ? 'text-gold-soft font-semibold' : 'text-[#0D3E26]/70'}`}
            >
              {item.label}
              {activeSection === item.id && (
                <motion.div 
                  layoutId="activeIndicator"
                  className="absolute bottom-0 inset-x-0 h-[1.5px] bg-gold-soft" 
                />
              )}
            </button>
          ))}
          <button 
            onClick={() => setIsAdminPanelOpen(true)}
            className="font-serif text-[10px] uppercase tracking-wider font-bold border border-[#0D3E26]/20 px-3.5 py-1.5 bg-[#1b3022] text-white rounded-full hover:bg-gold-soft hover:text-[#1b3022] cursor-pointer transition-all flex items-center justify-center gap-1 shrink-0 font-bold"
          >
            <User className="w-3 h-3" />
            <span>{currentUser ? (isAdminUser ? 'Painel Admin' : 'Minha Página') : 'Entre ou faça sua conta'}</span>
          </button>
        </div>

        {/* Mobile menu trigger */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="lg:hidden p-1.5 rounded-full hover:bg-[#0D3E26]/5 text-emerald-deep transition-all cursor-pointer"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </nav>

      {/* Mobile Menu Overlay Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className="fixed top-20 inset-x-4 z-40 bg-white border border-gold-soft/25 rounded-3xl p-6 shadow-2xl lg:hidden flex flex-col gap-4 text-center max-w-sm mx-auto max-h-[80vh] overflow-y-auto"
          >
            <div className="flex flex-col gap-3">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => scrollToSection(item.id)}
                  className={`py-2.5 font-serif text-sm uppercase tracking-widest rounded-xl hover:bg-gold-soft/10 cursor-pointer ${activeSection === item.id ? 'bg-emerald-deep text-white font-bold' : 'text-emerald-deep/80'}`}
                >
                  {item.label}
                </button>
              ))}

              <button 
                onClick={() => {
                  setIsAdminPanelOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="py-2.5 font-serif text-xs uppercase tracking-widest rounded-xl bg-[#1b3022] hover:bg-gold-soft hover:text-[#1b3022] text-white font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5"
              >
                <User className="w-4 h-4" />
                <span>{currentUser ? (isAdminUser ? 'Painel Admin' : 'Sair da Conta') : 'Entre ou faça sua conta'}</span>
              </button>
            </div>
            <div className="pt-2 border-t border-[#0D3E26]/10 flex justify-center items-center gap-1.5 text-xs font-serif text-gold-soft">
              <Sparkles className="w-3.5 h-3.5 animate-spin-slow text-gold-soft fill-gold-soft/20" />
              <span>Laianny & João • 27.06.2026</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Structured Sections Alignment */}
      <main className="w-full relative z-10 flex flex-col">
        
        {/* Página Hero */}
        <Hero onScrollToNext={() => scrollToSection('convite')} />
        
        {/* Convite (Invitation) */}
        <Invitation />
        
        {/* Playlist do casal (Soundtrack) */}
        <Playlist />
        
        {/* Carta Aberta (Open Letter) */}
        <OpenLetter />
        
        {/* Contando os dias (Countdown) */}
        <Countdown />
        
        {/* Local e Informações (Venue & Maps) */}
        <Location />
        
        {/* Dress code */}
        <DressCode />
        
        {/* Mural de Mensagens (Guestbook) */}
        <Guestbook />
        
        {/* Lista de Presentes c/ Pix (Gift List) */}
        <GiftList />
        
        {/* Confirme sua presença (RSVP Form) */}
        <RSVPForm />
        
        {/* Agradecimento (Thank you) */}
        <ThankYou />
        
      </main>

      {/* Scroll to Top Back button */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-6 right-6 z-40 p-3 bg-emerald-deep hover:bg-gold-soft text-white rounded-full shadow-lg border border-white/20 active:scale-95 cursor-pointer hover:shadow-xl transition-all"
            title="Voltar ao início"
          >
            <ChevronUp className="w-4 h-4" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Admin Panel Modal Overlay */}
      <AnimatePresence>
        {isAdminPanelOpen && (
          <AdminPanel isOpen={isAdminPanelOpen} onClose={() => setIsAdminPanelOpen(false)} />
        )}
      </AnimatePresence>

    </div>
  );
}
