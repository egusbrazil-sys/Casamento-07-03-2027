import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { Menu, X, Sparkles, User } from 'lucide-react';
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
import TimelineItinerary from './components/TimelineItinerary';
import CoupleAlbum from './components/CoupleAlbum';
import { CloudDivider } from './components/CloudDecor';
import FloatingAudioToggle from './components/FloatingAudioToggle';
import nuvemLogo from './assets/images/nuvem-logo.svg';
import { useApp } from './context/AppContext';

const ChaDePanelaPage = lazy(() => import('./components/ChaDePanelaPage'));
const ChaDeLingeriePage = lazy(() => import('./components/ChaDeLingeriePage'));
const SharedAlbumPage = lazy(() => import('./components/SharedAlbumPage'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));

type AppRoutePath = '/' | '/cha-de-panela' | '/cha-de-lingerie' | '/album-compartilhado';

function normalizePathname(raw: string): AppRoutePath {
  const clean = (raw || '/').split('?')[0].replace(/\/+$/, '') || '/';
  if (clean === '/cha-de-panela') return '/cha-de-panela';
  if (clean === '/cha-de-lingerie') return '/cha-de-lingerie';
  if (clean === '/album-compartilhado') return '/album-compartilhado';
  return '/';
}

export default function App() {
  const {
    settings,
    currentUser,
    isAdminUser,
    isAdminPanelOpen,
    setIsAdminPanelOpen,
    hasHydratedSettings,
    isVisualPreviewFrame,
  } = useApp();

  const [currentPath, setCurrentPath] = useState<AppRoutePath>(() =>
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/'
  );
  const [activeSection, setActiveSection] = useState('convite');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sync browser back/forward history
  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizePathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Track active navigation section via IntersectionObserver on Home
  useEffect(() => {
    if (currentPath !== '/' || !hasHydratedSettings || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const sections = ['convite', 'presentes', 'rsvp-section'];
    const ratios = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        let bestId = '';
        let bestRatio = 0;
        for (const id of sections) {
          const r = ratios.get(id) || 0;
          if (r > bestRatio) {
            bestRatio = r;
            bestId = id;
          }
        }
        if (bestId) {
          setActiveSection((prev) => (prev === bestId ? prev : bestId));
        }
      },
      {
        rootMargin: '-22% 0px -55% 0px',
        threshold: [0, 0.1, 0.25, 0.5],
      }
    );

    for (const id of sections) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [hasHydratedSettings, currentPath]);

  // Force instant top-scroll when entering subpages (Cha de Panela, Cha de Lingerie, Shared Album)
  const forceScrollTop = useCallback(() => {
    if (typeof window === 'undefined') return;
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    if (currentPath !== '/') {
      forceScrollTop();
      const raf = window.requestAnimationFrame(forceScrollTop);
      const t = window.setTimeout(forceScrollTop, 80);
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(t);
      };
    }
  }, [currentPath, forceScrollTop]);

  const navigateTo = useCallback(
    (path: string, anchorId?: string) => {
      const targetPath = normalizePathname(path);
      setMobileMenuOpen(false);

      if (targetPath !== currentPath) {
        if (typeof window !== 'undefined') {
          window.history.pushState({}, '', targetPath);
        }
        setCurrentPath(targetPath);

        if (anchorId) {
          window.setTimeout(() => {
            const el = document.getElementById(anchorId);
            if (el) {
              el.scrollIntoView({ behavior: 'smooth' });
            } else {
              forceScrollTop();
            }
          }, 120);
        } else {
          forceScrollTop();
          window.requestAnimationFrame(forceScrollTop);
          window.setTimeout(forceScrollTop, 80);
        }
        return;
      }

      if (anchorId) {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
          return;
        }
      }
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      }
    },
    [currentPath, forceScrollTop]
  );

  // Menu principal enxuto com exatamente 6 itens solicitados
  const navItems: Array<{
    key: string;
    label: string;
    path: AppRoutePath;
    anchorId?: string;
  }> = [
    { key: 'convite', label: 'Convite', path: '/', anchorId: 'convite' },
    { key: 'rsvp-section', label: 'Confirmação de presença', path: '/', anchorId: 'rsvp-section' },
    { key: 'cha-de-panela', label: 'Chá de panela', path: '/cha-de-panela' },
    { key: 'cha-de-lingerie', label: 'Chá de lingerie', path: '/cha-de-lingerie' },
    { key: 'presentes', label: 'Lista de presentes', path: '/', anchorId: 'presentes' },
    { key: 'album-compartilhado', label: 'Álbum compartilhado', path: '/album-compartilhado' },
  ];

  const isNavItemActive = (item: (typeof navItems)[number]) => {
    if (item.path !== '/') {
      return currentPath === item.path;
    }
    return currentPath === '/' && activeSection === item.anchorId;
  };

  if (!hasHydratedSettings) {
    return (
      <div className="min-h-screen bg-[#eeede7] overflow-hidden">
        <section className="relative w-full h-[100svh] min-h-[600px] bg-[#1b3022] flex flex-col items-center justify-center overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-[#1b3022]/60 via-[#1b3022] to-[#132218]" />
          <div className="relative z-20 flex flex-col items-center px-6 text-center">
            <img
              src={nuvemLogo}
              alt="Laianny & João"
              className="w-16 sm:w-20 h-auto opacity-95 mb-5"
              style={{ filter: 'brightness(0) invert(1)' }}
            />
            <div className="w-6 h-6 rounded-full border-2 border-gold-soft/30 border-t-gold-soft animate-spin mb-3" />
            <p className="font-serif text-[11px] uppercase tracking-[0.24em] text-[#fdfaf6]/75">
              Preparando convite...
            </p>
          </div>
          <div className="absolute bottom-0 inset-x-0 z-20 w-full pointer-events-none leading-none">
            <svg
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="w-full h-16 sm:h-20 md:h-24 lg:h-28 block -mb-[1px] select-none"
            >
              <path d="M 0,120 L 0,108 Q 720,-32 1440,108 L 1440,120 Z" fill="#eeede7" />
            </svg>
          </div>
        </section>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-beige-linen selection:bg-gold-soft selection:text-emerald-deep font-sans">
        {/* 1. Universal Header & 6-Item Navigation Bar */}
        <nav className="fixed top-4 inset-x-4 z-40 bg-[#fdfaf6]/97 rounded-full border border-gold-soft/35 px-5 lg:px-6 py-2 shadow-md flex justify-between items-center max-w-6xl mx-auto">
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="flex items-center gap-2 cursor-pointer group py-0.5 px-1.5 rounded-full hover:bg-[#1b3022]/[0.04] transition-colors shrink-0"
            aria-label="Início — Laianny & João"
          >
            <img
              src={nuvemLogo}
              alt="Laianny & João"
              className="h-5 sm:h-6 md:h-7 w-auto opacity-95 group-hover:scale-[1.03] transition-transform"
            />
          </button>

          {/* Desktop 6-Item Menu */}
          <div className="hidden lg:flex items-center gap-4 xl:gap-5 min-w-0">
            {navItems.map((item) => {
              const active = isNavItemActive(item);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigateTo(item.path, item.anchorId)}
                  className={`font-serif text-[11px] uppercase tracking-[0.14em] cursor-pointer hover:text-gold-soft transition-colors relative py-1 whitespace-nowrap shrink-0 ${
                    active ? 'text-[#9b7a3c] font-semibold' : 'text-[#0D3E26]/80'
                  }`}
                >
                  {item.label}
                  {active && (
                    <motion.div
                      layoutId="activeIndicator"
                      className="absolute bottom-0 inset-x-0 h-[1.5px] bg-gold-soft"
                    />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setIsAdminPanelOpen(true)}
              className="font-serif text-[10px] uppercase tracking-wider font-bold border border-[#0D3E26]/20 px-3.5 py-1.5 bg-[#1b3022] text-white rounded-full hover:bg-gold-soft hover:text-[#1b3022] cursor-pointer transition-all flex items-center justify-center gap-1 shrink-0 whitespace-nowrap"
            >
              <User className="w-3 h-3" />
              <span>{currentUser ? (isAdminUser ? 'Painel Admin' : 'Trocar Conta') : 'Painel Admin'}</span>
            </button>
          </div>

          {/* Mobile menu trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            className="lg:hidden p-1.5 rounded-full hover:bg-[#0D3E26]/5 text-emerald-deep transition-all cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </nav>

        {/* Mobile Menu Overlay Drawer (Strictly 6 Items + Admin) */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.25 }}
              className="fixed top-20 inset-x-4 z-40 bg-white border border-gold-soft/25 rounded-3xl p-6 shadow-2xl lg:hidden flex flex-col gap-4 text-center max-w-sm mx-auto max-h-[82vh] overflow-y-auto"
            >
              <div className="flex flex-col gap-2.5">
                {navItems.map((item) => {
                  const active = isNavItemActive(item);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => navigateTo(item.path, item.anchorId)}
                      className={`py-2.5 px-3 font-serif text-xs uppercase tracking-[0.16em] rounded-xl hover:bg-gold-soft/10 cursor-pointer ${
                        active ? 'bg-[#1b3022] text-white font-bold' : 'text-[#1b3022]/85'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setIsAdminPanelOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="mt-1 py-2.5 font-serif text-xs uppercase tracking-widest rounded-xl bg-[#1b3022] hover:bg-gold-soft hover:text-[#1b3022] text-white font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                >
                  <User className="w-4 h-4" />
                  <span>{currentUser ? (isAdminUser ? 'Painel Admin' : 'Trocar Conta') : 'Painel Admin'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2 font-serif text-xs uppercase tracking-widest rounded-xl border border-[#1b3022]/20 text-[#1b3022] hover:bg-[#1b3022]/5 font-semibold cursor-pointer transition-colors"
                >
                  ← Voltar
                </button>
              </div>
              <div className="pt-2 border-t border-[#0D3E26]/10 flex justify-center items-center gap-1.5 text-xs font-serif text-[#9b7a3c]">
                <Sparkles className="w-3.5 h-3.5 text-gold-soft" />
                <span>
                  {settings.heroTitle || 'Laianny & João'} · {settings.heroSubtitle || '07 de Março de 2027'}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2. Route Views */}
        {currentPath === '/cha-de-panela' ? (
          <main className="w-full flex flex-col">
            <Suspense
              fallback={
                <div className="min-h-screen bg-[#eeede7] flex items-center justify-center">
                  <div className="w-6 h-6 rounded-full border-2 border-[#1b3022]/20 border-t-[#1b3022] animate-spin" />
                </div>
              }
            >
              <ChaDePanelaPage onNavigate={navigateTo} />
            </Suspense>
          </main>
        ) : currentPath === '/cha-de-lingerie' ? (
          <main className="w-full flex flex-col">
            <Suspense
              fallback={
                <div className="min-h-screen bg-[#faf8f4] flex items-center justify-center">
                  <div className="w-6 h-6 rounded-full border-2 border-[#5c3d6e]/20 border-t-[#5c3d6e] animate-spin" />
                </div>
              }
            >
              <ChaDeLingeriePage onNavigate={navigateTo} />
            </Suspense>
          </main>
        ) : currentPath === '/album-compartilhado' ? (
          <main className="w-full flex flex-col">
            <Suspense
              fallback={
                <div className="min-h-screen bg-[#faf8f4] flex items-center justify-center">
                  <div className="w-6 h-6 rounded-full border-2 border-[#1b3022]/20 border-t-[#1b3022] animate-spin" />
                </div>
              }
            >
              <SharedAlbumPage onNavigate={navigateTo} />
            </Suspense>
          </main>
        ) : (
          <main className="w-full flex flex-col">
            <Hero onScrollToNext={() => navigateTo('/', 'convite')} />
            <Invitation />
            <CloudDivider topColor="#eeede7" bottomColor="#fdfaf6" />
            <Playlist />
            <div className="section-cv">
              <OpenLetter />
            </div>
            <div className="section-cv">
              <Countdown />
            </div>
            <div className="section-cv">
              <Location />
            </div>
            <CloudDivider topColor="#fdfaf6" bottomColor="#eeede7" />
            <div className="section-cv">
              <TimelineItinerary onNavigate={navigateTo} />
            </div>
            <CloudDivider topColor="#eeede7" bottomColor="#fdfaf6" />
            <CoupleAlbum />
            <div className="section-cv">
              <DressCode />
            </div>
            <div className="section-cv">
              <Guestbook />
            </div>
            <div className="section-cv">
              <GiftList />
            </div>
            <div className="section-cv">
              <RSVPForm eventType="casamento" sectionId="rsvp-section" onNavigate={navigateTo} />
            </div>
            <div className="section-cv">
              <ThankYou />
            </div>
          </main>
        )}

        {/* Admin Panel Modal Overlay (lazy-loaded only when opened) */}
        <AnimatePresence>
          {isAdminPanelOpen && !isVisualPreviewFrame && (
            <Suspense fallback={null}>
              <AdminPanel isOpen={isAdminPanelOpen} onClose={() => setIsAdminPanelOpen(false)} />
            </Suspense>
          )}
        </AnimatePresence>

        {/* Minimalist persistent floating Play/Pause mini-control across all pages */}
        <FloatingAudioToggle
          elevated={currentPath === '/album-compartilhado' && isAdminUser}
        />
      </div>
    </MotionConfig>
  );
}
