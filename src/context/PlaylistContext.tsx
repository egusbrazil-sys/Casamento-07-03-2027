import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useApp } from './AppContext';
import { DEFAULT_PLAYLIST_VIDEO_URL } from '../lib/db';

import cover2 from '../assets/images/hero-couple.webp';
import cover3 from '../assets/images/img_0507.webp';
import cover4 from '../assets/images/img_0189_1.webp';
import cover5 from '../assets/images/couple-favorite.webp';

export interface PlaylistTrack {
  id: string;
  title: string;
  artist: string;
  coverUrl?: string;
  spotifyUri: string;
  audioUrl?: string;
  youtubeVideoId?: string;
  chorusStart: number;
  duration?: string;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (args: { videoId: string; startSeconds?: number; endSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

export const STATIC_PLAYLIST_COVERS = [cover2, cover2, cover3, cover4, cover5];

export const DEFAULT_PLAYLIST_SONGS: PlaylistTrack[] = [
  {
    id: '1',
    title: 'Those Eyes',
    artist: 'New West',
    coverUrl: DEFAULT_PLAYLIST_VIDEO_URL,
    spotifyUri: 'https://open.spotify.com/embed/track/2psRActEWsTlYYd7EDoyVR',
    youtubeVideoId: 'b_CpWmkhwq0',
    chorusStart: 48,
    duration: '03:41',
  },
  {
    id: '2',
    title: 'golden hour',
    artist: 'JVKE',
    coverUrl: cover2,
    spotifyUri: 'https://open.spotify.com/embed/track/4yNk9iz9WVJikRFle3XEvn',
    youtubeVideoId: '8XZ7dKan--4',
    chorusStart: 58,
    duration: '03:31',
  },
  {
    id: '3',
    title: 'Je te laisserai des mots',
    artist: 'Patrick Watson',
    coverUrl: cover3,
    spotifyUri: 'https://open.spotify.com/embed/track/44A0o4jA8F2ZF03Zacwlwx',
    youtubeVideoId: 'XZfyyk0_Yqs',
    chorusStart: 45,
    duration: '02:41',
  },
  {
    id: '4',
    title: "I GUESS I'M IN LOVE",
    artist: 'Clinton Kane',
    coverUrl: cover4,
    spotifyUri: 'https://open.spotify.com/embed/track/1is8gU4RVcN4J8xItxWoOY',
    youtubeVideoId: 'XaaofqtzhHQ',
    chorusStart: 44,
    duration: '03:24',
  },
  {
    id: '5',
    title: 'Quando Bate Aquela Saudade',
    artist: 'Rubel',
    coverUrl: cover5,
    spotifyUri: 'https://open.spotify.com/embed/track/5lvvqOEWpUvs2jaFkQTFWJ',
    youtubeVideoId: 'lFxXFq2zWOo',
    chorusStart: 242,
    duration: '06:35',
  },
];

const EXTENDED_PLAYBACK_WINDOW_SEC = 105;

export function parseDurationSeconds(durationStr?: string): number {
  const parts = (durationStr || '').split(':');
  if (parts.length === 2) {
    const secs = Number(parts[0]) * 60 + Number(parts[1]);
    if (Number.isFinite(secs) && secs > 0) return secs;
  }
  return 180;
}

function resolveTrackStartSeconds(title: string, storedChorus?: number, fallbackSec = 0): number {
  const normalized = title.trim().toLowerCase();
  if (normalized.includes('quando bate aquela saudade')) {
    if (typeof storedChorus !== 'number' || storedChorus <= 0 || storedChorus === 45) {
      return 242;
    }
    return storedChorus;
  }
  if (normalized.includes('je te laisserai des mots')) {
    if (typeof storedChorus !== 'number' || storedChorus <= 0 || storedChorus === 35) {
      return 45;
    }
    return storedChorus;
  }
  if (typeof storedChorus === 'number' && storedChorus > 0) {
    return storedChorus;
  }
  return fallbackSec;
}

type ProgressListener = (curSec: number, durSec?: number) => void;

interface PlaylistContextValue {
  songsList: PlaylistTrack[];
  currentSongIndex: number;
  currentSong: PlaylistTrack;
  isPlaying: boolean;
  isAudioLoading: boolean;
  hasStarted: boolean;
  audioNotice: string | null;
  volume: number;
  isMuted: boolean;
  setIsMuted: React.Dispatch<React.SetStateAction<boolean>>;
  setVolume: React.Dispatch<React.SetStateAction<number>>;
  togglePlayPause: () => Promise<void>;
  selectSong: (index: number) => void;
  nextSong: () => void;
  prevSong: () => void;
  seekTo: (nextSec: number) => void;
  subscribeProgress: (listener: ProgressListener) => () => void;
  getProgressSnapshot: () => { current: number; duration: number };
}

const PlaylistContext = createContext<PlaylistContextValue | null>(null);

export function PlaylistProvider({ children }: { children: React.ReactNode }) {
  const { songs: dbSongs, settings } = useApp();

  const songsList: PlaylistTrack[] = useMemo(() => {
    if (dbSongs && dbSongs.length > 0) {
      return dbSongs.map((s, idx) => {
        const defaultMatch = DEFAULT_PLAYLIST_SONGS.find(
          (d) => d.title.toLowerCase() === (s.title || '').trim().toLowerCase()
        );
        return {
          ...s,
          youtubeVideoId: defaultMatch?.youtubeVideoId,
          chorusStart: resolveTrackStartSeconds(
            s.title || defaultMatch?.title || '',
            s.chorusStart,
            defaultMatch?.chorusStart ?? 0
          ),
          duration: defaultMatch?.duration || '03:30',
          coverUrl: (() => {
            const settingsCover =
              idx === 0
                ? settings.playlistCover1
                : idx === 1
                ? settings.playlistCover2
                : idx === 2
                ? settings.playlistCover3
                : idx === 3
                ? settings.playlistCover4
                : idx === 4
                ? settings.playlistCover5
                : undefined;
            if (settingsCover) return settingsCover;
            const isGoldenHourTrack =
              idx === 1 || (s.title || '').trim().toLowerCase() === 'golden hour';
            if (
              isGoldenHourTrack &&
              (!s.coverUrl ||
                s.coverUrl.includes('couple-favorite') ||
                s.coverUrl.includes('golden-hour-capa'))
            ) {
              return cover2;
            }
            return (
              s.coverUrl ||
              (idx === 0
                ? DEFAULT_PLAYLIST_VIDEO_URL
                : STATIC_PLAYLIST_COVERS[idx % STATIC_PLAYLIST_COVERS.length])
            );
          })(),
        };
      });
    }
    return [
      { ...DEFAULT_PLAYLIST_SONGS[0], coverUrl: settings.playlistCover1 || DEFAULT_PLAYLIST_SONGS[0].coverUrl },
      { ...DEFAULT_PLAYLIST_SONGS[1], coverUrl: settings.playlistCover2 || DEFAULT_PLAYLIST_SONGS[1].coverUrl },
      { ...DEFAULT_PLAYLIST_SONGS[2], coverUrl: settings.playlistCover3 || DEFAULT_PLAYLIST_SONGS[2].coverUrl },
      { ...DEFAULT_PLAYLIST_SONGS[3], coverUrl: settings.playlistCover4 || DEFAULT_PLAYLIST_SONGS[3].coverUrl },
      { ...DEFAULT_PLAYLIST_SONGS[4], coverUrl: settings.playlistCover5 || DEFAULT_PLAYLIST_SONGS[4].coverUrl },
    ];
  }, [dbSongs, settings]);

  const [currentSongIndex, setCurrentSongIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [ytApiRequested, setYtApiRequested] = useState(false);
  const [resolvedTrackCache, setResolvedTrackCache] = useState<
    Record<string, { previewUrl?: string; youtubeVideoId?: string }>
  >({});

  // Single global persistent audio & hidden YouTube controller (never unmounts on route change)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const pendingYtLoadRef = useRef<{ videoId: string; startSeconds: number; trackIndex: number } | null>(null);

  const progressListenersRef = useRef<Set<ProgressListener>>(new Set());
  const currentSecondsRef = useRef(0);
  const durationSecondsRef = useRef(0);
  const activePlaybackModeRef = useRef<'yt' | 'audio'>('yt');
  const pendingChorusSeekRef = useRef<number | null>(null);
  const playSegmentStartRef = useRef<number | null>(null);
  const previewExtraLoopsRef = useRef(0);
  const advancingTrackRef = useRef(false);
  const playbackGenRef = useRef(0);
  const ytTrackActiveRef = useRef(false);
  const ytTargetTrackRef = useRef<{
    videoId: string;
    startSeconds: number;
    loadedAt: number;
    seekForced: boolean;
  } | null>(null);

  const songsListRef = useRef<PlaylistTrack[]>(songsList);
  const currentSongIndexRef = useRef(0);
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);
  const resolvedCacheRef = useRef(resolvedTrackCache);
  const activeTrackLoadedRef = useRef<number | null>(null);

  const currentSongIndexSafe = Math.min(currentSongIndex, Math.max(0, songsList.length - 1));
  const currentSong = songsList[currentSongIndexSafe] || DEFAULT_PLAYLIST_SONGS[0];

  useEffect(() => {
    songsListRef.current = songsList;
  }, [songsList]);

  useEffect(() => {
    currentSongIndexRef.current = currentSongIndexSafe;
  }, [currentSongIndexSafe]);

  useEffect(() => {
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
  }, [volume, isMuted]);

  useEffect(() => {
    resolvedCacheRef.current = resolvedTrackCache;
  }, [resolvedTrackCache]);

  const emitProgress = useCallback((curSec: number, durSec?: number) => {
    const safeCur = Number.isFinite(curSec) && curSec >= 0 ? curSec : 0;
    currentSecondsRef.current = safeCur;
    if (typeof durSec === 'number' && Number.isFinite(durSec) && durSec > 0) {
      durationSecondsRef.current = durSec;
    }
    progressListenersRef.current.forEach((listener) => {
      try {
        listener(safeCur, durSec);
      } catch {
        // ignore listener failure
      }
    });
  }, []);

  const subscribeProgress = useCallback((listener: ProgressListener) => {
    progressListenersRef.current.add(listener);
    return () => {
      progressListenersRef.current.delete(listener);
    };
  }, []);

  const getProgressSnapshot = useCallback(
    () => ({
      current: currentSecondsRef.current,
      duration:
        durationSecondsRef.current > 0
          ? durationSecondsRef.current
          : parseDurationSeconds(songsListRef.current[currentSongIndexRef.current]?.duration),
    }),
    []
  );

  // Sync volume & mute to both engines
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.muted = isMuted;
    }
    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        if (isMuted || volume === 0) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(Math.round(volume * 100));
        }
      } catch {
        // ignore busy player
      }
    }
  }, [volume, isMuted]);

  const stopAudioTag = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.pause();
    } catch {
      // ignore
    }
  }, []);

  const stopYtPlayer = useCallback(() => {
    const yt = ytPlayerRef.current;
    if (!yt || !ytReadyRef.current) return;
    try {
      yt.pauseVideo();
    } catch {
      // ignore
    }
  }, []);

  const trackCacheKey = (song: PlaylistTrack) =>
    `${song.title.trim().toLowerCase()}::${song.artist.trim().toLowerCase()}`;

  const resolveMediaMetadataForSong = useCallback(async (song: PlaylistTrack) => {
    const key = trackCacheKey(song);
    const cached = resolvedCacheRef.current[key];
    if (cached && (cached.youtubeVideoId || cached.previewUrl)) {
      return {
        youtubeVideoId: song.youtubeVideoId || cached.youtubeVideoId,
        previewUrl: cached.previewUrl,
      };
    }

    const resp = await fetch(
      `/api/music/preview?title=${encodeURIComponent(song.title)}&artist=${encodeURIComponent(song.artist)}`
    );
    if (!resp.ok) {
      return { youtubeVideoId: song.youtubeVideoId };
    }
    const data = (await resp.json()) as { previewUrl?: string; youtubeVideoId?: string };
    const result = {
      previewUrl: data?.previewUrl,
      youtubeVideoId: song.youtubeVideoId || data?.youtubeVideoId,
    };
    setResolvedTrackCache((prev) => ({ ...prev, [key]: result }));
    return result;
  }, []);

  const configureAudioStartPosition = useCallback(
    (audio: HTMLAudioElement, chorusSec: number) => {
      const dur = audio.duration;
      if (Number.isFinite(dur) && dur > 0) {
        if (chorusSec < dur - 0.5) {
          const target = Math.max(0, chorusSec);
          audio.currentTime = target;
          emitProgress(target, dur);
          playSegmentStartRef.current = target;
          previewExtraLoopsRef.current = 0;
        } else {
          audio.currentTime = 0;
          emitProgress(0, dur);
          playSegmentStartRef.current = 0;
          previewExtraLoopsRef.current = dur <= 40 ? 2 : 0;
        }
      } else {
        const target = Math.max(0, chorusSec);
        audio.currentTime = target;
        emitProgress(target);
        playSegmentStartRef.current = target;
        previewExtraLoopsRef.current = 0;
      }
      pendingChorusSeekRef.current = null;
    },
    [emitProgress]
  );

  const applyChorusTimeBeforePlay = useCallback(
    (audio: HTMLAudioElement, chorusSec: number): Promise<void> => {
      if (audio.readyState >= 1) {
        configureAudioStartPosition(audio, chorusSec);
        return Promise.resolve();
      }
      pendingChorusSeekRef.current = chorusSec;
      return new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          audio.removeEventListener('loadedmetadata', onMeta);
          audio.removeEventListener('error', onErr);
          window.clearTimeout(timer);
          configureAudioStartPosition(audio, chorusSec);
          resolve();
        };
        const onMeta = () => finish();
        const onErr = () => finish();
        const timer = window.setTimeout(finish, 4000);
        audio.addEventListener('loadedmetadata', onMeta, { once: true });
        audio.addEventListener('error', onErr, { once: true });
      });
    },
    [configureAudioStartPosition]
  );

  const playAudioFallback = useCallback(
    async (song: PlaylistTrack, chorusStartSec: number, explicitUrl?: string, gen?: number) => {
      const activeGen = gen ?? playbackGenRef.current;
      activePlaybackModeRef.current = 'audio';
      ytTrackActiveRef.current = false;
      ytTargetTrackRef.current = null;
      stopYtPlayer();

      const audio = audioRef.current;
      if (!audio) return;

      const meta = explicitUrl ? { previewUrl: explicitUrl } : await resolveMediaMetadataForSong(song);
      if (activeGen !== playbackGenRef.current) return;
      const audioSrc = explicitUrl || meta.previewUrl;

      if (!audioSrc) {
        setIsPlaying(false);
        setIsAudioLoading(false);
        advancingTrackRef.current = false;
        setAudioNotice('Use o player do Spotify abaixo ou envie o MP3 desta música no painel.');
        return;
      }

      if (audio.src !== audioSrc) {
        audio.pause();
        audio.src = audioSrc;
        audio.load();
      }

      audio.muted = isMutedRef.current;
      audio.volume = volumeRef.current;

      await applyChorusTimeBeforePlay(audio, chorusStartSec);
      if (activeGen !== playbackGenRef.current) return;
      await audio.play();
      if (activeGen !== playbackGenRef.current) return;
      advancingTrackRef.current = false;
      activeTrackLoadedRef.current = currentSongIndexRef.current;
      setHasStarted(true);
      setIsPlaying(true);
      setIsAudioLoading(false);
    },
    [applyChorusTimeBeforePlay, resolveMediaMetadataForSong, stopYtPlayer]
  );

  const triggerYtTrackLoad = useCallback(
    (videoId: string, startSeconds: number, trackIndex: number) => {
      setYtApiRequested(true);
      setHasStarted(true);
      const yt = ytPlayerRef.current;
      if (!yt || !ytReadyRef.current) {
        pendingYtLoadRef.current = { videoId, startSeconds, trackIndex };
        return;
      }
      pendingYtLoadRef.current = null;
      activePlaybackModeRef.current = 'yt';
      stopAudioTag();

      ytTrackActiveRef.current = false;
      ytTargetTrackRef.current = {
        videoId,
        startSeconds,
        loadedAt: Date.now(),
        seekForced: false,
      };
      playSegmentStartRef.current = startSeconds;
      previewExtraLoopsRef.current = 0;
      activeTrackLoadedRef.current = trackIndex;
      emitProgress(startSeconds, parseDurationSeconds(songsListRef.current[trackIndex]?.duration));

      try {
        if (isMutedRef.current || volumeRef.current === 0) {
          yt.mute();
        } else {
          yt.unMute();
          yt.setVolume(Math.round(volumeRef.current * 100));
        }
        yt.loadVideoById({ videoId, startSeconds });
        yt.playVideo();
      } catch {
        const song = songsListRef.current[trackIndex];
        if (song) {
          void playAudioFallback(song, startSeconds);
        }
      }
    },
    [emitProgress, playAudioFallback, stopAudioTag]
  );

  const playSongAtIndex = useCallback(
    async (index: number) => {
      setYtApiRequested(true);
      setHasStarted(true);
      const song = songsListRef.current[index];
      if (!song) return;

      const myGen = ++playbackGenRef.current;
      setAudioNotice(null);
      setIsAudioLoading(true);
      durationSecondsRef.current = 0;

      const chorusStartSec = Math.max(0, Number(song.chorusStart || 0));

      if (song.audioUrl && song.audioUrl.trim()) {
        try {
          await playAudioFallback(song, chorusStartSec, song.audioUrl.trim(), myGen);
        } catch {
          if (myGen !== playbackGenRef.current) return;
          advancingTrackRef.current = false;
          setIsPlaying(false);
          setIsAudioLoading(false);
          setAudioNotice('Toque novamente no Play para iniciar a música neste navegador.');
        }
        return;
      }

      const cached = resolvedCacheRef.current[trackCacheKey(song)];
      const syncVideoId = song.youtubeVideoId || cached?.youtubeVideoId;

      if (syncVideoId) {
        triggerYtTrackLoad(syncVideoId, chorusStartSec, index);
        return;
      }

      try {
        const resolved = await resolveMediaMetadataForSong(song);
        if (myGen !== playbackGenRef.current) return;
        if (resolved.youtubeVideoId) {
          triggerYtTrackLoad(resolved.youtubeVideoId, chorusStartSec, index);
        } else if (resolved.previewUrl) {
          await playAudioFallback(song, chorusStartSec, resolved.previewUrl, myGen);
        } else {
          advancingTrackRef.current = false;
          setIsPlaying(false);
          setIsAudioLoading(false);
          setAudioNotice('Use o player do Spotify abaixo ou envie o MP3 desta música no painel.');
        }
      } catch {
        if (myGen !== playbackGenRef.current) return;
        advancingTrackRef.current = false;
        setIsPlaying(false);
        setIsAudioLoading(false);
        setAudioNotice('Toque novamente no Play para iniciar a música neste navegador.');
      }
    },
    [playAudioFallback, resolveMediaMetadataForSong, triggerYtTrackLoad]
  );

  const advanceToNextTrack = useCallback(() => {
    if (advancingTrackRef.current) return;
    advancingTrackRef.current = true;
    ytTrackActiveRef.current = false;
    playSegmentStartRef.current = null;
    previewExtraLoopsRef.current = 0;

    const list = songsListRef.current;
    if (!list.length) {
      advancingTrackRef.current = false;
      return;
    }
    const nextIdx = (currentSongIndexRef.current + 1) % list.length;
    setCurrentSongIndex(nextIdx);
    currentSongIndexRef.current = nextIdx;
    emitProgress(0, parseDurationSeconds(list[nextIdx]?.duration));
    void playSongAtIndex(nextIdx);
  }, [emitProgress, playSongAtIndex]);

  // Lazy-load YouTube API only after user hits play
  useEffect(() => {
    if (typeof window === 'undefined' || !ytApiRequested) return;
    let isUnmounted = false;

    const initPlayer = () => {
      if (isUnmounted || ytPlayerRef.current || !ytContainerRef.current || !window.YT?.Player) return;
      ytPlayerRef.current = new window.YT.Player(ytContainerRef.current, {
        height: '40',
        width: '40',
        videoId: DEFAULT_PLAYLIST_SONGS[0].youtubeVideoId,
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: (event) => {
            if (isUnmounted) return;
            ytReadyRef.current = true;
            try {
              if (isMutedRef.current || volumeRef.current === 0) {
                event.target.mute();
              } else {
                event.target.unMute();
                event.target.setVolume(Math.round(volumeRef.current * 100));
              }
            } catch {
              // ignore
            }
            if (pendingYtLoadRef.current) {
              const { videoId, startSeconds, trackIndex } = pendingYtLoadRef.current;
              triggerYtTrackLoad(videoId, startSeconds, trackIndex);
            }
          },
          onStateChange: (event) => {
            if (isUnmounted || activePlaybackModeRef.current !== 'yt') return;
            const state = event.data;
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;

            if (state === YTState.PLAYING) {
              setIsAudioLoading(false);
              setIsPlaying(true);
              setHasStarted(true);

              const target = ytTargetTrackRef.current;
              let videoDataId: string | undefined;
              try {
                videoDataId = (event.target as unknown as { getVideoData?: () => { video_id?: string } })
                  .getVideoData?.()?.video_id;
              } catch {
                // ignore
              }

              if (target && (!videoDataId || videoDataId === target.videoId)) {
                try {
                  const cur = event.target.getCurrentTime();
                  if (target.startSeconds > 3 && cur < target.startSeconds - 3 && !target.seekForced) {
                    target.seekForced = true;
                    event.target.seekTo(target.startSeconds, true);
                  } else if (
                    cur <= target.startSeconds + 12 ||
                    Date.now() - target.loadedAt > 3500
                  ) {
                    ytTrackActiveRef.current = true;
                    advancingTrackRef.current = false;
                  }
                } catch {
                  ytTrackActiveRef.current = true;
                  advancingTrackRef.current = false;
                }
              }

              try {
                const dur = event.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) {
                  emitProgress(currentSecondsRef.current, dur);
                }
              } catch {
                // ignore
              }
            } else if (state === YTState.PAUSED) {
              setIsPlaying(false);
              setIsAudioLoading(false);
            } else if (state === YTState.BUFFERING) {
              setIsAudioLoading(true);
            } else if (state === YTState.ENDED) {
              if (!ytTrackActiveRef.current) return;
              setIsPlaying(false);
              setIsAudioLoading(false);
              advanceToNextTrack();
            }
          },
          onError: () => {
            if (isUnmounted || activePlaybackModeRef.current !== 'yt') return;
            const activeSong = songsListRef.current[currentSongIndexRef.current];
            if (activeSong) {
              const startSec = Math.max(0, Number(activeSong.chorusStart || 0));
              void playAudioFallback(activeSong, startSec).catch(() => {
                advancingTrackRef.current = false;
                setIsPlaying(false);
                setIsAudioLoading(false);
              });
            }
          },
        },
      });
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        initPlayer();
      };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.head.appendChild(tag);
      }
    }

    return () => {
      isUnmounted = true;
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
      ytReadyRef.current = false;
    };
  }, [advanceToNextTrack, emitProgress, playAudioFallback, triggerYtTrackLoad, ytApiRequested]);

  // Poll YouTube player progress quietly via callback subscription (no root re-renders!)
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      if (activePlaybackModeRef.current !== 'yt') return;
      const yt = ytPlayerRef.current;
      if (!yt || !ytReadyRef.current) return;
      try {
        const target = ytTargetTrackRef.current;
        let videoDataId: string | undefined;
        try {
          videoDataId = (yt as unknown as { getVideoData?: () => { video_id?: string } })
            .getVideoData?.()?.video_id;
        } catch {
          // ignore
        }

        const t = yt.getCurrentTime();
        const dur = yt.getDuration();

        if (!ytTrackActiveRef.current) {
          if (target && (!videoDataId || videoDataId === target.videoId)) {
            if (target.startSeconds > 3 && t < target.startSeconds - 3 && !target.seekForced) {
              target.seekForced = true;
              yt.seekTo(target.startSeconds, true);
              return;
            }
            if (
              (t >= Math.max(0, target.startSeconds - 2) && t <= target.startSeconds + 12) ||
              Date.now() - target.loadedAt > 3500
            ) {
              ytTrackActiveRef.current = true;
              advancingTrackRef.current = false;
            } else {
              return;
            }
          } else {
            return;
          }
        }

        if (Number.isFinite(t) && t >= 0) {
          emitProgress(t, Number.isFinite(dur) && dur > 0 ? dur : undefined);
          const segStart = playSegmentStartRef.current;
          if (
            segStart !== null &&
            t >= segStart - 1 &&
            t - segStart >= EXTENDED_PLAYBACK_WINDOW_SEC
          ) {
            advanceToNextTrack();
          }
        }
      } catch {
        // ignore
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [advanceToNextTrack, emitProgress, isPlaying]);

  const togglePlayPause = useCallback(async () => {
    if (isPlaying) {
      playbackGenRef.current += 1;
      advancingTrackRef.current = false;
      if (activePlaybackModeRef.current === 'yt') {
        stopYtPlayer();
      } else {
        stopAudioTag();
      }
      setIsPlaying(false);
      return;
    }

    // Resume seamlessly if the same track is already loaded (ideal for mini floating button across pages)
    if (hasStarted && activeTrackLoadedRef.current === currentSongIndexRef.current) {
      setIsAudioLoading(true);
      if (activePlaybackModeRef.current === 'yt' && ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.playVideo();
          setIsPlaying(true);
          setIsAudioLoading(false);
          return;
        } catch {
          // fallback below to fresh load
        }
      } else if (activePlaybackModeRef.current === 'audio' && audioRef.current?.src) {
        try {
          await audioRef.current.play();
          setIsPlaying(true);
          setIsAudioLoading(false);
          return;
        } catch {
          // fallback below to fresh load
        }
      }
    }

    await playSongAtIndex(currentSongIndexRef.current);
  }, [hasStarted, isPlaying, playSongAtIndex, stopAudioTag, stopYtPlayer]);

  const nextSong = useCallback(() => {
    advancingTrackRef.current = false;
    advanceToNextTrack();
  }, [advanceToNextTrack]);

  const prevSong = useCallback(() => {
    advancingTrackRef.current = false;
    playSegmentStartRef.current = null;
    previewExtraLoopsRef.current = 0;
    const list = songsListRef.current;
    if (!list.length) return;
    const prevIdx = (currentSongIndexRef.current - 1 + list.length) % list.length;
    setCurrentSongIndex(prevIdx);
    currentSongIndexRef.current = prevIdx;
    emitProgress(0, parseDurationSeconds(list[prevIdx]?.duration));
    void playSongAtIndex(prevIdx);
  }, [emitProgress, playSongAtIndex]);

  const selectSong = useCallback(
    (index: number) => {
      advancingTrackRef.current = false;
      playSegmentStartRef.current = null;
      previewExtraLoopsRef.current = 0;
      setCurrentSongIndex(index);
      currentSongIndexRef.current = index;
      emitProgress(0, parseDurationSeconds(songsListRef.current[index]?.duration));
      void playSongAtIndex(index);
    },
    [emitProgress, playSongAtIndex]
  );

  const seekTo = useCallback(
    (nextSec: number) => {
      if (!Number.isFinite(nextSec)) return;
      playSegmentStartRef.current = nextSec;
      emitProgress(nextSec);

      if (activePlaybackModeRef.current === 'yt' && ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.seekTo(nextSec, true);
        } catch {
          // ignore
        }
      } else if (audioRef.current) {
        audioRef.current.currentTime = nextSec;
      }
    },
    [emitProgress]
  );

  const value = useMemo<PlaylistContextValue>(
    () => ({
      songsList,
      currentSongIndex: currentSongIndexSafe,
      currentSong,
      isPlaying,
      isAudioLoading,
      hasStarted,
      audioNotice,
      volume,
      isMuted,
      setIsMuted,
      setVolume,
      togglePlayPause,
      selectSong,
      nextSong,
      prevSong,
      seekTo,
      subscribeProgress,
      getProgressSnapshot,
    }),
    [
      songsList,
      currentSongIndexSafe,
      currentSong,
      isPlaying,
      isAudioLoading,
      hasStarted,
      audioNotice,
      volume,
      isMuted,
      togglePlayPause,
      selectSong,
      nextSong,
      prevSong,
      seekTo,
      subscribeProgress,
      getProgressSnapshot,
    ]
  );

  return (
    <PlaylistContext.Provider value={value}>
      {children}

      {/* Hidden persistent 1x1 YouTube audio engine (mounted at root so music survives route changes) */}
      <div
        aria-hidden="true"
        className="fixed bottom-0 left-0 w-px h-px opacity-0 pointer-events-none overflow-hidden"
      >
        <div ref={ytContainerRef} />
      </div>

      {/* Single global persistent <audio> element */}
      <audio
        ref={audioRef}
        preload="none"
        onLoadedMetadata={() => {
          const audio = audioRef.current;
          if (!audio) return;
          if (Number.isFinite(audio.duration)) {
            emitProgress(currentSecondsRef.current, audio.duration);
          }
          if (pendingChorusSeekRef.current !== null) {
            configureAudioStartPosition(audio, pendingChorusSeekRef.current);
          }
        }}
        onTimeUpdate={() => {
          if (activePlaybackModeRef.current !== 'audio') return;
          const audio = audioRef.current;
          if (!audio) return;
          emitProgress(audio.currentTime, Number.isFinite(audio.duration) ? audio.duration : undefined);
          if (
            playSegmentStartRef.current !== null &&
            previewExtraLoopsRef.current === 0 &&
            audio.currentTime - playSegmentStartRef.current >= EXTENDED_PLAYBACK_WINDOW_SEC
          ) {
            advanceToNextTrack();
          }
        }}
        onPlay={() => {
          if (activePlaybackModeRef.current === 'audio') {
            setIsPlaying(true);
            setHasStarted(true);
          }
        }}
        onPause={() => {
          if (activePlaybackModeRef.current === 'audio') setIsPlaying(false);
        }}
        onEnded={() => {
          if (activePlaybackModeRef.current !== 'audio') return;
          const audio = audioRef.current;
          if (audio && previewExtraLoopsRef.current > 0) {
            previewExtraLoopsRef.current -= 1;
            audio.currentTime = 0;
            emitProgress(0);
            void audio.play().catch(() => advanceToNextTrack());
            return;
          }
          advanceToNextTrack();
        }}
      />
    </PlaylistContext.Provider>
  );
}

export function usePlaylist(): PlaylistContextValue {
  const ctx = useContext(PlaylistContext);
  if (!ctx) {
    throw new Error('usePlaylist must be used inside PlaylistProvider');
  }
  return ctx;
}
