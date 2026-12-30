import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { motion } from 'motion/react';
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  List,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  usePlaylist,
  parseDurationSeconds,
  STATIC_PLAYLIST_COVERS,
  type PlaylistTrack,
} from '../context/PlaylistContext';
import EditableElement from './EditableElement';
import { DEFAULT_PLAYLIST_VIDEO_URL, isVideoMediaUrl } from '../lib/db';
import { videoCoordinator } from '../lib/videoCoordinator';

import cover1 from '../assets/images/couple-favorite.webp';
import cover2 from '../assets/images/hero-couple.webp';

function formatClockTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const VideoCoverMirrorCanvas = memo(function VideoCoverMirrorCanvas({
  videoRef,
  active,
  posterUrl,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  active: boolean;
  posterUrl: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hasFrame, setHasFrame] = useState(false);

  useEffect(() => {
    if (!active) {
      setHasFrame(false);
      return;
    }

    let rafId = 0;
    let lastDrawTs = 0;
    let lastVideoTime = -1;
    let tainted = false;
    let cancelled = false;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !ctx) return;

    const drawLoop = (ts: number) => {
      if (cancelled || tainted) return;
      rafId = window.requestAnimationFrame(drawLoop);

      if (document.hidden || ts - lastDrawTs < 42) return;
      const vid = videoRef.current;
      if (!vid || vid.readyState < 2 || vid.videoWidth === 0 || vid.videoHeight === 0) return;
      if (vid.currentTime === lastVideoTime && lastVideoTime >= 0) return;

      lastDrawTs = ts;
      lastVideoTime = vid.currentTime;

      const vw = vid.videoWidth;
      const vh = vid.videoHeight;
      const size = Math.min(vw, vh);
      const sx = (vw - size) / 2;
      const sy = (vh - size) / 2;

      try {
        ctx.drawImage(vid, sx, sy, size, size, 0, 0, canvas.width, canvas.height);
        setHasFrame((prev) => (prev ? prev : true));
      } catch {
        // Cross-origin video without CORS headers — fall back gracefully to crisp static poster
        tainted = true;
        setHasFrame(false);
      }
    };

    rafId = window.requestAnimationFrame(drawLoop);
    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, videoRef]);

  return (
    <div className="relative w-full h-full">
      <img
        src={posterUrl}
        alt=""
        loading="lazy"
        decoding="async"
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
          hasFrame ? 'opacity-0' : 'opacity-100'
        }`}
      />
      <canvas
        ref={canvasRef}
        width={360}
        height={360}
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
          hasFrame ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
});

const SpotifyEmbedDeck = memo(function SpotifyEmbedDeck({
  selectedEmbed,
  onSelectEmbed,
  activeEmbedUrl,
}: {
  selectedEmbed: 'playlist' | 'track';
  onSelectEmbed: (next: 'playlist' | 'track') => void;
  activeEmbedUrl: string;
}) {
  return (
    <div className="w-full flex flex-col gap-3 pt-2 border-t border-white/15">
      <div className="flex justify-between items-center py-1">
        <span className="font-serif text-[11px] text-white/75 uppercase tracking-[0.2em]">
          Ouvir no Spotify
        </span>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => onSelectEmbed('playlist')}
            className={`font-serif text-[11px] uppercase tracking-wider transition-colors cursor-pointer pb-0.5 ${
              selectedEmbed === 'playlist'
                ? 'text-gold-soft border-b border-gold-soft font-semibold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Playlist Completa
          </button>
          <button
            type="button"
            onClick={() => onSelectEmbed('track')}
            className={`font-serif text-[11px] uppercase tracking-wider transition-colors cursor-pointer pb-0.5 ${
              selectedEmbed === 'track'
                ? 'text-gold-soft border-b border-gold-soft font-semibold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Faixa Atual
          </button>
        </div>
      </div>

      <div className="w-full rounded-2xl overflow-hidden shadow-md">
        <iframe
          data-testid="embed-iframe"
          style={{ borderRadius: '14px' }}
          src={activeEmbedUrl}
          width="100%"
          height="152"
          frameBorder="0"
          allowFullScreen
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          className="w-full rounded-2xl"
        />
      </div>
    </div>
  );
});

const PlaylistTrackList = memo(function PlaylistTrackList({
  songsList,
  activeIndex,
  isPlaying,
  onSelectSong,
}: {
  songsList: PlaylistTrack[];
  activeIndex: number;
  isPlaying: boolean;
  onSelectSong: (idx: number) => void;
}) {
  return (
    <div className="p-1 w-full">
      <p className="font-sans text-[10px] uppercase tracking-widest text-[#fdfaf6]/60 font-semibold mb-3 flex items-center gap-2">
        <List className="w-3.5 h-3.5 text-gold-soft" />
        <span>Nossa Seleção Musical</span>
      </p>
      <div className="flex flex-col gap-2">
        {songsList.map((song, idx) => {
          const thumbImage =
            song.coverUrl && !isVideoMediaUrl(song.coverUrl)
              ? song.coverUrl
              : STATIC_PLAYLIST_COVERS[idx % STATIC_PLAYLIST_COVERS.length];
          return (
            <button
              key={song.id}
              type="button"
              onClick={() => onSelectSong(idx)}
              className={`flex items-center justify-between p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                idx === activeIndex ? 'bg-white/10 text-gold-soft' : 'hover:bg-white/5 text-white/80'
              }`}
            >
              <div className="flex items-center gap-3">
                <img
                  src={thumbImage}
                  loading="lazy"
                  decoding="async"
                  className="w-9 h-9 object-cover rounded-md shrink-0"
                  alt=""
                  referrerPolicy="no-referrer"
                />
                <div>
                  <h5 className="font-serif text-sm font-semibold">{song.title}</h5>
                  <p className="text-[10px] text-white/55 font-sans">{song.artist}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 font-serif text-xs">
                <span className="font-mono text-[10px] text-white/40 tabular-nums">
                  {song.duration || '03:30'}
                </span>
                {idx === activeIndex && isPlaying && (
                  <span className="flex gap-1 items-end h-3">
                    <span
                      className="w-0.5 bg-gold-soft animate-pulse h-1"
                      style={{ animationDuration: '0.6s' }}
                    />
                    <span
                      className="w-0.5 bg-gold-soft animate-pulse h-3"
                      style={{ animationDuration: '0.9s' }}
                    />
                    <span
                      className="w-0.5 bg-gold-soft animate-pulse h-2"
                      style={{ animationDuration: '0.7s' }}
                    />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});

export default function Playlist() {
  const { settings } = useApp();
  const {
    songsList,
    currentSongIndex,
    currentSong,
    isPlaying,
    isAudioLoading,
    audioNotice,
    volume,
    isMuted,
    setIsMuted,
    togglePlayPause,
    selectSong,
    nextSong,
    prevSong,
    seekTo,
    subscribeProgress,
    getProgressSnapshot,
  } = usePlaylist();

  const [selectedEmbed, setSelectedEmbed] = useState<'playlist' | 'track'>('playlist');
  const [isPlaylistInView, setIsPlaylistInView] = useState(false);
  const [hasEnteredPlaylist, setHasEnteredPlaylist] = useState(false);
  const [bgVideoReady, setBgVideoReady] = useState(false);
  const [coverFading, setCoverFading] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const seekInputRef = useRef<HTMLInputElement | null>(null);
  const currentTimeTextRef = useRef<HTMLSpanElement | null>(null);
  const durationTextRef = useRef<HTMLSpanElement | null>(null);

  const isCoverVideo = isVideoMediaUrl(currentSong.coverUrl);
  const activeBgMediaUrl = settings.playlistVideoUrl?.trim() || DEFAULT_PLAYLIST_VIDEO_URL;

  const paintProgressUi = useCallback(
    (curSec: number, durSec?: number) => {
      const safeCur = Number.isFinite(curSec) && curSec >= 0 ? curSec : 0;
      const fallbackDur = parseDurationSeconds(currentSong.duration);
      const activeDur =
        typeof durSec === 'number' && Number.isFinite(durSec) && durSec > 0
          ? durSec
          : getProgressSnapshot().duration || fallbackDur;
      const pct = Math.min(100, Math.max(0, (safeCur / Math.max(1, activeDur)) * 100));
      if (seekInputRef.current) {
        seekInputRef.current.max = String(activeDur);
        seekInputRef.current.value = String(Math.min(safeCur, activeDur));
        seekInputRef.current.style.background = `linear-gradient(to right, #1b3022 ${pct}%, rgba(27,48,34,0.14) ${pct}%)`;
      }
      if (currentTimeTextRef.current) {
        currentTimeTextRef.current.textContent = formatClockTime(safeCur);
      }
      if (durationTextRef.current) {
        durationTextRef.current.textContent =
          activeDur > 0 ? formatClockTime(activeDur) : currentSong.duration || '03:30';
      }
    },
    [currentSong.duration, getProgressSnapshot]
  );

  // Sync progress UI directly from root PlaylistContext without triggering React re-renders
  useEffect(() => {
    const snap = getProgressSnapshot();
    paintProgressUi(snap.current, snap.duration);
    return subscribeProgress(paintProgressUi);
  }, [getProgressSnapshot, paintProgressUi, subscribeProgress]);

  // Smooth fade when switching tracks without remounting the background video element
  useEffect(() => {
    setCoverFading(true);
    const t = window.setTimeout(() => setCoverFading(false), 160);
    return () => window.clearTimeout(t);
  }, [currentSongIndex, currentSong.coverUrl]);

  useEffect(() => {
    setBgVideoReady(false);
  }, [activeBgMediaUrl]);

  // Load background video lazily when approaching #playlist; pause offscreen to stay ultra-smooth
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const visible = Boolean(entry && entry.isIntersecting);
        setIsPlaylistInView(visible);
        if (visible) {
          setHasEnteredPlaylist(true);
        }
      },
      { rootMargin: '120px 0px', threshold: 0.02 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const id = 'playlist-bg-video';
    videoCoordinator.register(id, () => {
      try {
        bgVideoRef.current?.pause();
      } catch {
        // ignore
      }
    });
    return () => {
      videoCoordinator.unregister(id);
    };
  }, []);

  useEffect(() => {
    const syncPlayback = () => {
      const shouldRun = isPlaylistInView && (typeof document === 'undefined' || !document.hidden);
      const bgVid = bgVideoRef.current;
      if (bgVid && isVideoMediaUrl(activeBgMediaUrl)) {
        bgVid.defaultMuted = true;
        bgVid.muted = true;
        if (shouldRun) {
          if (bgVid.paused) {
            bgVid.play().catch(() => {});
          }
        } else if (!bgVid.paused) {
          bgVid.pause();
        }
      }
    };

    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [isPlaylistInView, activeBgMediaUrl]);

  const handleSelectSong = useCallback(
    (idx: number) => {
      setSelectedEmbed('track');
      selectSong(idx);
    },
    [selectSong]
  );

  const handleAudioSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextSec = Number(e.target.value);
    if (!Number.isFinite(nextSec)) return;
    seekTo(nextSec);
  };

  const getEmbedUri = (uri: string) => {
    if (uri.startsWith('https://open.spotify.com/embed/')) return uri;
    if (uri.startsWith('spotify:track:')) {
      const id = uri.split('spotify:track:')[1];
      return `https://open.spotify.com/embed/track/${id}`;
    }
    if (uri.includes('open.spotify.com/track/')) {
      const parts = uri.split('/track/');
      const id = parts[1].split('?')[0];
      return `https://open.spotify.com/embed/track/${id}`;
    }
    return uri;
  };

  const activeEmbedUrl = useMemo(
    () =>
      selectedEmbed === 'playlist'
        ? 'https://open.spotify.com/embed/playlist/5k0rpHbUHFSkICzkracfxm?utm_source=generator&theme=0'
        : `${getEmbedUri(currentSong.spotifyUri)}?utm_source=generator&theme=0`,
    [selectedEmbed, currentSong.spotifyUri]
  );

  const initialStaticDuration = parseDurationSeconds(currentSong.duration);

  return (
    <section
      ref={sectionRef}
      id="playlist"
      className="relative bg-[#1b3022] flex flex-col items-center justify-center py-8 px-4 overflow-hidden"
    >
      {/* Single persistent semi-transparent background video with static poster (never remounts on song switch) */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none bg-[#1b3022]">
        <img
          src={cover1}
          alt=""
          loading="lazy"
          decoding="async"
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
            bgVideoReady && isVideoMediaUrl(activeBgMediaUrl) ? 'opacity-0' : 'opacity-25'
          }`}
        />
        {isVideoMediaUrl(activeBgMediaUrl) ? (
          <video
            ref={bgVideoRef}
            key={activeBgMediaUrl}
            src={hasEnteredPlaylist ? activeBgMediaUrl : undefined}
            poster={cover1}
            autoPlay={isPlaylistInView}
            loop
            muted
            playsInline
            disablePictureInPicture
            disableRemotePlayback
            preload="metadata"
            onCanPlay={(e) => {
              setBgVideoReady(true);
              if (!isPlaylistInView || document.hidden) return;
              const v = e.currentTarget;
              v.muted = true;
              if (v.paused) v.play().catch(() => {});
            }}
            className={`w-full h-full object-cover transition-opacity duration-700 ${
              bgVideoReady ? 'opacity-35' : 'opacity-0'
            }`}
          />
        ) : (
          <img
            src={activeBgMediaUrl}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-30"
          />
        )}
        <div className="absolute inset-0 bg-[#1b3022]/50 pointer-events-none" />
      </div>

      <div className="w-full max-w-2xl md:max-w-5xl lg:max-w-6xl mx-auto flex flex-col gap-8 z-10 pointer-events-auto md:px-4">
        <div className="text-center">
          <EditableElement
            id="playlist_title"
            field="playlistTitle"
            defaultContent="Nossa Música"
            className="font-display text-4xl md:text-5xl mb-3 text-gold-soft tracking-wider drop-shadow-sm px-6"
          />
          <EditableElement
            id="playlist_subtitle"
            field="playlistSubtitle"
            type="textarea"
            defaultContent="Clique no play para ouvir a trilha sonora enquanto navega pelo nosso convite e por todas as páginas do site."
            className="font-serif text-sm italic text-[#fdfaf6]/90 px-4 max-w-md md:max-w-lg mx-auto leading-relaxed"
          />
        </div>

        <div className="w-full flex flex-col md:grid md:grid-cols-12 md:gap-8 lg:gap-10 md:items-start gap-8">
          <div className="md:col-span-6 relative flex items-center justify-between w-full max-w-md mx-auto gap-3">
            <button
              type="button"
              onClick={prevSong}
              className="flex items-center justify-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-[#fdfaf6] transition-all active:scale-90 shadow-md group border border-white/5 cursor-pointer shrink-0"
              title="Música anterior"
            >
              <ChevronLeft className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform" />
            </button>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7 }}
              className="w-full bg-[#fdfaf6] rounded-3xl shadow-xl p-5 sm:p-6 flex flex-col gap-4 text-[#1b3022]"
            >
              <div className="flex justify-between items-center border-b border-[#1b3022]/10 pb-2.5">
                <span className="font-serif text-[11px] uppercase tracking-[0.2em] text-[#1b3022]/70 font-semibold">
                  Trilha do Casal
                </span>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="p-1 text-[#1b3022]/80 hover:text-[#1b3022] transition-colors cursor-pointer"
                  title={isMuted ? 'Ativar som da música' : 'Silenciar música'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Cover container with smooth fade transition & single-decoder video mirror */}
              <div
                className={`relative aspect-square w-full rounded-2xl overflow-hidden flex items-center justify-center bg-[#1b3022]/10 shadow-sm transition-opacity duration-300 ${
                  coverFading ? 'opacity-65' : 'opacity-100'
                }`}
              >
                {isCoverVideo && currentSong.coverUrl?.trim() === activeBgMediaUrl ? (
                  <VideoCoverMirrorCanvas
                    videoRef={bgVideoRef}
                    active={isPlaylistInView && isCoverVideo}
                    posterUrl={cover1}
                  />
                ) : isCoverVideo ? (
                  <video
                    key={currentSong.coverUrl}
                    src={hasEnteredPlaylist ? currentSong.coverUrl! : undefined}
                    poster={cover1}
                    autoPlay={isPlaylistInView}
                    loop
                    muted
                    playsInline
                    disablePictureInPicture
                    disableRemotePlayback
                    preload="metadata"
                    className="w-full h-full object-cover transition-opacity duration-500"
                  />
                ) : (
                  <img
                    src={currentSong.coverUrl || cover2}
                    alt={currentSong.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-opacity duration-500"
                  />
                )}
              </div>

              <div className="text-center space-y-1">
                <h4 className="font-serif text-xl font-bold tracking-normal text-[#1b3022]">
                  {currentSong.title}
                </h4>
                <p className="font-sans text-xs text-[#1b3022]/70 uppercase tracking-widest font-semibold">
                  {currentSong.artist}
                </p>
              </div>

              <div className="space-y-1.5">
                <input
                  ref={seekInputRef}
                  type="range"
                  min={0}
                  max={initialStaticDuration}
                  step={0.5}
                  defaultValue={0}
                  onChange={handleAudioSeek}
                  aria-label="Progresso da música"
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-[#1b3022]"
                  style={{
                    background: 'linear-gradient(to right, #1b3022 0%, rgba(27,48,34,0.14) 0%)',
                  }}
                />
                <div className="flex justify-between text-[9px] font-mono text-[#1b3022]/60 tabular-nums">
                  <span ref={currentTimeTextRef}>00:00</span>
                  <span ref={durationTextRef}>{currentSong.duration || '03:30'}</span>
                </div>
                {audioNotice && (
                  <p className="text-[10px] font-sans text-amber-800 text-center">{audioNotice}</p>
                )}
              </div>

              <div className="flex items-center justify-center gap-6 py-1">
                <button
                  type="button"
                  onClick={prevSong}
                  className="w-10 h-10 rounded-full bg-[#1b3022]/5 flex items-center justify-center text-[#1b3022] hover:bg-[#1b3022]/10 active:scale-90 transition-all cursor-pointer"
                  title="Voltar"
                >
                  <SkipBack className="w-5 h-5 fill-current" />
                </button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => void togglePlayPause()}
                  className="w-14 h-14 rounded-full bg-[#1b3022] flex items-center justify-center text-[#fdfaf6] shadow-xl shadow-[#1b3022]/20 hover:bg-[#112016] active:scale-95 transition-all cursor-pointer"
                  title={isPlaying ? 'Pausar música' : 'Tocar música a partir do trecho especial'}
                >
                  {isAudioLoading ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-6 h-6 fill-current" />
                  ) : (
                    <Play className="w-6 h-6 fill-current pl-1" />
                  )}
                </motion.button>

                <button
                  type="button"
                  onClick={nextSong}
                  className="w-10 h-10 rounded-full bg-[#1b3022]/5 flex items-center justify-center text-[#1b3022] hover:bg-[#1b3022]/10 active:scale-90 transition-all cursor-pointer"
                  title="Avançar"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>
              </div>
            </motion.div>

            <button
              type="button"
              onClick={nextSong}
              className="flex items-center justify-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-[#fdfaf6] transition-all active:scale-90 shadow-md group border border-white/5 cursor-pointer shrink-0"
              title="Próxima música"
            >
              <ChevronRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>

          <div className="md:col-span-6 w-full max-w-md md:max-w-full mx-auto flex flex-col gap-6">
            <PlaylistTrackList
              songsList={songsList}
              activeIndex={currentSongIndex}
              isPlaying={isPlaying}
              onSelectSong={handleSelectSong}
            />

            <SpotifyEmbedDeck
              selectedEmbed={selectedEmbed}
              onSelectEmbed={setSelectedEmbed}
              activeEmbedUrl={activeEmbedUrl}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
