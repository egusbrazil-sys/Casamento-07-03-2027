import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  RotateCcw,
  RotateCw,
  Loader2,
  ArrowLeft,
  Film,
} from 'lucide-react';
import { videoCoordinator } from '../lib/videoCoordinator';

interface SmartVideoPlayerProps {
  key?: string | number | null;
  src: string;
  poster?: string;
  className?: string;
  videoClassName?: string;
  style?: React.CSSProperties;
  autoPlay?: boolean;
  loop?: boolean;
  initialMuted?: boolean;
  controlsMode?: 'full' | 'compact';
  controlsPositionClass?: string;
  preserveNaturalRatio?: boolean;
  disableFullscreenButton?: boolean;
  requireClickToLoad?: boolean;
  onAspectRatioDetected?: (ratio: number) => void;
  onEnded?: () => void;
  onPlayStateChange?: (playing: boolean) => void;
  onMediaClick?: () => void;
}

function formatVideoTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function SmartVideoPlayer({
  src,
  poster,
  className = '',
  videoClassName = '',
  style,
  autoPlay = false,
  loop = true,
  initialMuted = true,
  controlsMode = 'full',
  controlsPositionClass = 'bottom-3 right-3',
  preserveNaturalRatio = false,
  disableFullscreenButton = false,
  requireClickToLoad = true,
  onAspectRatioDetected,
  onEnded,
  onPlayStateChange,
  onMediaClick,
}: SmartVideoPlayerProps) {
  const playerId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fullscreenVideoRef = useRef<HTMLVideoElement>(null);

  const [hasActivated, setHasActivated] = useState<boolean>(!requireClickToLoad && autoPlay);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(initialMuted);
  const [volume, setVolume] = useState<number>(initialMuted ? 0 : 0.85);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [isInView, setIsInView] = useState<boolean>(false);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState<boolean>(false);
  const [showVolumePopover, setShowVolumePopover] = useState<boolean>(false);

  const unloadInlineVideo = () => {
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore cleanup error
      }
    }
    setIsPlaying(false);
    setHasActivated(false);
    setIsBuffering(false);
    onPlayStateChange?.(false);
  };

  useEffect(() => {
    videoCoordinator.register(playerId, unloadInlineVideo);
    return () => {
      unloadInlineVideo();
      videoCoordinator.unregister(playerId);
    };
  }, [playerId]);

  useEffect(() => {
    unloadInlineVideo();
    setCurrentTime(0);
    setDuration(0);
  }, [src]);

  // IntersectionObserver: detect viewport visibility & free offscreen decoder RAM
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.isIntersecting;
        setIsInView(visible);
        if (!visible && !isFullscreenOpen) {
          unloadInlineVideo();
          videoCoordinator.release(playerId);
        }
      },
      { rootMargin: '120px 0px', threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isFullscreenOpen, playerId]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
    video.volume = volume;
  }, [isMuted, volume]);

  // Trigger inline muted autoplay automatically once visible when click-to-load is disabled
  useEffect(() => {
    if (autoPlay && !requireClickToLoad && isInView && !isFullscreenOpen && !hasActivated) {
      startPlayback();
    }
  }, [autoPlay, requireClickToLoad, isInView, isFullscreenOpen, hasActivated, src]);

  const startPlayback = () => {
    videoCoordinator.claim(playerId);
    setHasActivated(true);
    setIsBuffering(true);
    // Defer play until React mounts src onto the <video preload="none"> node
    requestAnimationFrame(() => {
      const video = videoRef.current;
      if (!video) return;
      if (!video.getAttribute('src')) {
        video.src = src;
      }
      video.muted = isMuted;
      video.volume = volume;
      const p = video.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          setIsPlaying(false);
          setIsBuffering(false);
        });
      }
    });
  };

  const togglePlay = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!hasActivated) {
      startPlayback();
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      videoCoordinator.claim(playerId);
      video.play().catch(() => {
        setIsPlaying(false);
      });
    } else {
      video.pause();
    }
  };

  const seekBy = (deltaSeconds: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const video = videoRef.current;
    if (!video || !hasActivated) return;
    const maxDur = Number.isFinite(video.duration) ? video.duration : duration;
    const nextTime = Math.max(0, Math.min(maxDur || 0, video.currentTime + deltaSeconds));
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleSeekInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const val = Number(e.target.value);
    const video = videoRef.current;
    if (!video || !Number.isFinite(val)) return;
    video.currentTime = val;
    setCurrentTime(val);
  };

  const toggleMute = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const video = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && volume === 0) {
      setVolume(0.85);
      if (video) video.volume = 0.85;
    }
    if (video) {
      video.muted = nextMuted;
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const nextVol = Number(e.target.value);
    setVolume(nextVol);
    const shouldMute = nextVol <= 0.01;
    setIsMuted(shouldMute);
    if (videoRef.current) {
      videoRef.current.volume = nextVol;
      videoRef.current.muted = shouldMute;
    }
  };

  const openFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    unloadInlineVideo();
    videoCoordinator.claim(`${playerId}-fs`);
    setIsFullscreenOpen(true);
  };

  const closeFullscreen = () => {
    const fsVideo = fullscreenVideoRef.current;
    if (fsVideo) {
      try {
        setCurrentTime(fsVideo.currentTime || currentTime);
        setIsMuted(fsVideo.muted);
        setVolume(fsVideo.volume);
        fsVideo.pause();
        fsVideo.removeAttribute('src');
        fsVideo.load();
      } catch {
        // ignore
      }
    }
    videoCoordinator.release(`${playerId}-fs`);
    setIsFullscreenOpen(false);
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    if (Number.isFinite(video.duration)) {
      setDuration(video.duration);
    }
    if (video.videoWidth > 0 && video.videoHeight > 0 && onAspectRatioDetected) {
      onAspectRatioDetected(video.videoWidth / video.videoHeight);
    }
    setIsBuffering(false);
  };

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const shouldAttachSrc = isInView && hasActivated && !isFullscreenOpen;

  return (
    <div
      ref={containerRef}
      className={`relative group/svp select-none bg-[#111c14] ${className}`}
      style={style}
      onClick={(e) => {
        if (onMediaClick) {
          e.stopPropagation();
          onMediaClick();
          return;
        }
        if (!hasActivated) {
          e.stopPropagation();
          startPlayback();
        }
      }}
    >
      {/* Lightweight poster cover rendered when video has not been activated */}
      {!shouldAttachSrc && (
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
          {poster ? (
            <img
              src={poster}
              alt="Capa do vídeo"
              loading="lazy"
              decoding="async"
              className={`w-full h-full object-center ${preserveNaturalRatio ? 'object-contain' : 'object-cover'} ${videoClassName}`}
            />
          ) : (
            <div className="w-full h-full min-h-[160px] flex flex-col items-center justify-center bg-gradient-to-br from-[#1b3022] to-[#112016] text-white/75 gap-2 p-4">
              <Film className="w-7 h-7 text-gold-soft/80" />
              <span className="font-serif text-xs uppercase tracking-widest text-white/80">Vídeo pronto</span>
            </div>
          )}

          {/* Subtle vignette + Centered Play Trigger */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              startPlayback();
            }}
            aria-label="Assistir vídeo"
            className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors cursor-pointer"
          >
            <span className="w-14 h-14 rounded-full bg-[#1b3022]/90 hover:bg-gold-soft text-white hover:text-[#1b3022] border border-gold-soft/50 shadow-xl flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95">
              <Play className="w-6 h-6 fill-current pl-0.5" />
            </span>
          </button>
        </div>
      )}

      {/* Video element uses preload="none" until activated, then loads metadata cleanly without heavy upfront buffering */}
      <video
        ref={videoRef}
        src={shouldAttachSrc ? src : undefined}
        poster={poster}
        loop={loop}
        muted={isMuted}
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        preload={shouldAttachSrc ? 'metadata' : 'none'}
        onLoadedMetadata={handleLoadedMetadata}
        onCanPlay={() => setIsBuffering(false)}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
          onPlayStateChange?.(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          onPlayStateChange?.(false);
        }}
        onTimeUpdate={() => {
          if (controlsMode === 'full' && videoRef.current) {
            setCurrentTime(videoRef.current.currentTime);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          onEnded?.();
        }}
        className={`w-full h-full object-center ${
          shouldAttachSrc ? 'block' : 'hidden'
        } ${preserveNaturalRatio ? 'object-contain' : 'object-cover'} ${videoClassName}`}
      />

      {/* Buffering indicator */}
      {shouldAttachSrc && isBuffering && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
          <div className="w-9 h-9 rounded-full bg-black/75 flex items-center justify-center text-white shadow-md">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        </div>
      )}

      {/* Controls Overlay */}
      {controlsMode === 'compact' ? (
        <div
          className={`absolute ${controlsPositionClass} z-30 flex items-center gap-1 rounded-full bg-[#1b3022]/90 hover:bg-[#1b3022] text-white px-2 py-1 shadow-lg border border-white/15 pointer-events-auto transition-opacity`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={togglePlay}
            className="p-1 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
            title={isPlaying ? 'Pausar vídeo' : 'Reproduzir vídeo'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          </button>
          {shouldAttachSrc && (
            <>
              <button
                type="button"
                onClick={(e) => seekBy(-10, e)}
                className="px-1.5 py-0.5 rounded-full hover:bg-white/15 text-[9px] font-mono font-bold transition-colors cursor-pointer"
                title="Voltar 10 segundos"
              >
                -10s
              </button>
              <button
                type="button"
                onClick={(e) => seekBy(10, e)}
                className="px-1.5 py-0.5 rounded-full hover:bg-white/15 text-[9px] font-mono font-bold transition-colors cursor-pointer"
                title="Adiantar 10 segundos"
              >
                +10s
              </button>
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={(e) => {
                    toggleMute(e);
                    setShowVolumePopover((v) => !v);
                  }}
                  className="p-1 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                  title={isMuted ? 'Ativar som' : 'Silenciar'}
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                {showVolumePopover && (
                  <div className="hidden sm:flex items-center px-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={handleVolumeChange}
                      className="w-14 accent-gold-soft cursor-pointer h-1"
                      aria-label="Volume do vídeo"
                    />
                  </div>
                )}
              </div>
            </>
          )}
          {!disableFullscreenButton && (
            <button
              type="button"
              onClick={openFullscreen}
              className="p-1 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
              title="Ver vídeo em tela cheia"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div
          className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-7 pb-2.5 flex flex-col gap-1.5 pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {shouldAttachSrc && (
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.1}
                value={Math.min(currentTime, duration || 100)}
                onChange={handleSeekInput}
                aria-label="Progresso do vídeo"
                className="w-full h-1.5 rounded-full appearance-none bg-white/30 accent-gold-soft cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #D4AF37 ${progressPercent}%, rgba(255,255,255,0.28) ${progressPercent}%)`,
                }}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={togglePlay}
                className="w-7 h-7 rounded-full bg-white/15 hover:bg-gold-soft hover:text-[#1b3022] flex items-center justify-center transition-colors cursor-pointer"
                title={isPlaying ? 'Pausar' : 'Reproduzir'}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current pl-0.5" />}
              </button>

              {shouldAttachSrc && (
                <>
                  <button
                    type="button"
                    onClick={(e) => seekBy(-10, e)}
                    className="px-1.5 py-1 rounded-lg hover:bg-white/15 flex items-center gap-0.5 text-[10px] font-mono font-bold transition-colors cursor-pointer"
                    title="Voltar 10s"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>10s</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => seekBy(10, e)}
                    className="px-1.5 py-1 rounded-lg hover:bg-white/15 flex items-center gap-0.5 text-[10px] font-mono font-bold transition-colors cursor-pointer"
                    title="Adiantar 10s"
                  >
                    <span>10s</span>
                    <RotateCw className="w-3 h-3" />
                  </button>

                  <span className="text-[10px] font-mono text-white/85 tabular-nums ml-1">
                    {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {shouldAttachSrc && (
                <>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                    title={isMuted ? 'Ativar áudio' : 'Silenciar'}
                  >
                    {isMuted || volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    aria-label="Volume"
                    className="w-12 sm:w-16 h-1 accent-gold-soft cursor-pointer"
                  />
                </>
              )}

              {!disableFullscreenButton && (
                <button
                  type="button"
                  onClick={openFullscreen}
                  className="p-1.5 rounded-full bg-white/15 hover:bg-gold-soft hover:text-[#1b3022] transition-colors cursor-pointer ml-0.5"
                  title="Tela Cheia"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Portal Lightbox for smooth iframe fullscreen */}
      {isFullscreenOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9996] bg-black/95 flex flex-col items-center justify-center p-4"
            onClick={closeFullscreen}
          >
            <div className="fixed top-4 left-4 z-[9997]">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeFullscreen();
                }}
                className="inline-flex items-center gap-2 bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] px-4 py-2 rounded-full border border-gold-soft/45 shadow-xl text-xs font-serif font-bold uppercase tracking-widest transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
            </div>

            <div
              className="w-full max-w-5xl max-h-[86vh] flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <video
                ref={fullscreenVideoRef}
                src={src}
                poster={poster}
                controls
                autoPlay
                playsInline
                preload="none"
                onLoadedMetadata={(e) => {
                  const fsEl = e.currentTarget;
                  if (currentTime > 0) fsEl.currentTime = currentTime;
                  fsEl.muted = false;
                  fsEl.volume = volume > 0 ? volume : 0.85;
                }}
                className="max-w-full max-h-[84vh] w-auto h-auto rounded-2xl shadow-2xl object-contain bg-black"
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
