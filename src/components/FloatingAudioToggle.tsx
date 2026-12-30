import { useEffect, useState } from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import { usePlaylist } from '../context/PlaylistContext';

interface FloatingAudioToggleProps {
  /** Raises the button slightly above bottom action bars (e.g. admin bar on SharedAlbumPage) */
  elevated?: boolean;
}

export default function FloatingAudioToggle({ elevated = false }: FloatingAudioToggleProps) {
  const { hasStarted, isPlaying, isAudioLoading, currentSong, togglePlayPause } = usePlaylist();
  const [isCartBarVisible, setIsCartBarVisible] = useState(
    () => typeof document !== 'undefined' && document.body.dataset.giftCartVisible === 'true'
  );

  useEffect(() => {
    const syncFromDom = () => {
      setIsCartBarVisible(document.body.dataset.giftCartVisible === 'true');
    };
    const handleCartBarEvent = (event: Event) => {
      const custom = event as CustomEvent<{ visible?: boolean }>;
      if (typeof custom.detail?.visible === 'boolean') {
        setIsCartBarVisible(custom.detail.visible);
      } else {
        syncFromDom();
      }
    };
    syncFromDom();
    window.addEventListener('wedding:gift-cart-bar', handleCartBarEvent);
    return () => {
      window.removeEventListener('wedding:gift-cart-bar', handleCartBarEvent);
    };
  }, []);

  if (!hasStarted) return null;

  const bottomClass = isCartBarVisible
    ? 'bottom-[6.25rem]'
    : elevated
      ? 'bottom-16'
      : 'bottom-5';

  return (
    <button
      type="button"
      onClick={() => void togglePlayPause()}
      aria-label={isPlaying ? `Pausar ${currentSong.title}` : `Tocar ${currentSong.title}`}
      title={`${isPlaying ? 'Pausar' : 'Retomar'}: ${currentSong.title} — ${currentSong.artist}`}
      className={`fixed right-4 ${bottomClass} z-50 h-11 px-3.5 rounded-full bg-[#1b3022] hover:bg-[#112016] text-[#fdfaf6] border border-gold-soft/45 shadow-lg shadow-black/25 flex items-center gap-2 transition-[bottom,transform] duration-200 active:scale-95 cursor-pointer`}
    >
      <span className="w-6 h-6 rounded-full bg-gold-soft/20 flex items-center justify-center shrink-0">
        {isAudioLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-soft" />
        ) : isPlaying ? (
          <Pause className="w-3.5 h-3.5 fill-current text-gold-soft" />
        ) : (
          <Play className="w-3.5 h-3.5 fill-current text-gold-soft pl-0.5" />
        )}
      </span>
      <span className="hidden sm:inline max-w-[130px] truncate font-serif text-[11px] tracking-wide text-[#fdfaf6]/95">
        {currentSong.title}
      </span>
      {isPlaying && (
        <span aria-hidden="true" className="flex items-end gap-0.5 h-3 pr-0.5">
          <span className="w-0.5 bg-gold-soft h-1.5 animate-pulse" style={{ animationDuration: '0.6s' }} />
          <span className="w-0.5 bg-gold-soft h-3 animate-pulse" style={{ animationDuration: '0.9s' }} />
          <span className="w-0.5 bg-gold-soft h-2 animate-pulse" style={{ animationDuration: '0.7s' }} />
        </span>
      )}
    </button>
  );
}
