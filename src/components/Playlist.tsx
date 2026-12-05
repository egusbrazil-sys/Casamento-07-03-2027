import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Pause, SkipForward, SkipBack, List, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import EditableElement from './EditableElement';

import cover1 from '../assets/images/couple-favorite.jpeg'; 
import cover2 from '../assets/images/hero-couple.jpeg'; 
import cover3 from '../assets/images/img_0507.jpeg';
import cover4 from '../assets/images/img_0189_1.png';
import cover5 from '../assets/images/couple-favorite2.jpeg';

const DEFAULT_SONGS = [
  {
    id: '1',
    title: 'Those Eyes',
    artist: 'New West',
    coverUrl: cover2,
    spotifyUri: 'https://open.spotify.com/embed/track/2psRActEWsTlYYd7EDoyVR',
    duration: '03:40'
  },
  {
    id: '2',
    title: 'golden hour',
    artist: 'JVKE',
    coverUrl: cover1,
    spotifyUri: 'https://open.spotify.com/embed/track/4yNk9iz9WVJikRFle3XEvn',
    duration: '03:29'
  },
  {
    id: '3',
    title: 'Je te laisserai des mots',
    artist: 'Patrick Watson',
    coverUrl: cover3,
    spotifyUri: 'https://open.spotify.com/embed/track/44A0o4jA8F2ZF03Zacwlwx',
    duration: '03:32'
  },
  {
    id: '4',
    title: "I GUESS I'M IN LOVE",
    artist: 'Clinton Kane',
    coverUrl: cover4,
    spotifyUri: 'https://open.spotify.com/embed/track/1is8gU4RVcN4J8xItxWoOY',
    duration: '03:24'
  },
  {
    id: '5',
    title: 'Quando Bate Aquela Saudade',
    artist: 'Rubel',
    coverUrl: cover5,
    spotifyUri: 'https://open.spotify.com/embed/track/5lvvqOEWpUvs2jaFkQTFWJ',
    duration: '03:38'
  }
];

export default function Playlist() {
  const { songs: dbSongs, settings } = useApp();
  
  const SONGS_WITH_COVERS = [
    { ...DEFAULT_SONGS[0], coverUrl: settings.playlistCover1 || DEFAULT_SONGS[0].coverUrl },
    { ...DEFAULT_SONGS[1], coverUrl: settings.playlistCover2 || DEFAULT_SONGS[1].coverUrl },
    { ...DEFAULT_SONGS[2], coverUrl: settings.playlistCover3 || DEFAULT_SONGS[2].coverUrl },
    { ...DEFAULT_SONGS[3], coverUrl: settings.playlistCover4 || DEFAULT_SONGS[3].coverUrl },
    { ...DEFAULT_SONGS[4], coverUrl: settings.playlistCover5 || DEFAULT_SONGS[4].coverUrl },
  ];

  const songsList = dbSongs && dbSongs.length > 0 ? dbSongs : SONGS_WITH_COVERS;

  const [currentSongIndex, setCurrentSongIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState('00:00');
  const [dragDirection, setDragDirection] = useState(0);
  const [selectedEmbed, setSelectedEmbed] = useState<string>('playlist'); // 'playlist' or 'track'

  const currentSongIndexSafe = Math.min(currentSongIndex, songsList.length - 1);
  const currentSong = songsList[currentSongIndexSafe] || DEFAULT_SONGS[0];
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Helper to convert URI formats dynamically
  const getEmbedUri = (uri: string) => {
    if (uri.startsWith('https://open.spotify.com/embed/')) {
       return uri;
    }
    if (uri.startsWith('spotify:track:')) {
       const id = uri.split('spotify:track:')[1];
       return `https://open.spotify.com/embed/track/${id}`;
    }
    if (uri.includes('open.spotify.com/track/')) {
       const parts = uri.split('/track/');
       const id = parts[1].split('?')[0];
       return `https://open.spotify.com/embed/track/${id}`;
    }
    return uri; // original fallback
  };

  // Simulated progress timer to provide visual realism for playing songs
  useEffect(() => {
    if (isPlaying) {
      timerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 100) {
            handleNext();
            return 0;
          }
          const nextVal = prev + 0.44;
          const durationStr = currentSong.duration || '03:30';
          const [totalM, totalS] = durationStr.split(':').map(Number);
          const totalSecs = Math.min(
            totalM * 60 + totalS,
            Math.round((nextVal / 100) * (totalM * 60 + totalS))
          );
          const mins = Math.floor(totalSecs / 60);
          const secs = totalSecs % 60;
          setCurrentTime(`0${mins}:${secs < 10 ? '0' + secs : secs}`);
          return nextVal;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, currentSongIndex, songsList]);

  const handlePlayPause = () => {
    setSelectedEmbed('track');
    setIsPlaying(!isPlaying);
    // If we're starting to play, also provide a hidden activation or just the autoplay signal
    if (!isPlaying) {
      // Some browsers block auto-play if not directly from a user click on the iframe.
      // We can try to "activate" by showing the track embed which has autoplay=1
      console.log("Activating Spotify Track...");
    }
  };

  const handleNext = () => {
    setDragDirection(1);
    const nextIdx = (currentSongIndex + 1) % songsList.length;
    setCurrentSongIndex(nextIdx);
    setProgress(0);
    setCurrentTime('00:00');
    setIsPlaying(true);
    // Change dynamic play to loaded track style
    setSelectedEmbed('track');
  };

  const handlePrev = () => {
    setDragDirection(-1);
    const prevIdx = (currentSongIndex - 1 + songsList.length) % songsList.length;
    setCurrentSongIndex(prevIdx);
    setProgress(0);
    setCurrentTime('00:00');
    setIsPlaying(true);
    setSelectedEmbed('track');
  };

  const selectSong = (index: number) => {
    setDragDirection(index > currentSongIndex ? 1 : -1);
    setCurrentSongIndex(index);
    setProgress(0);
    setCurrentTime('00:00');
    setIsPlaying(true);
    setSelectedEmbed('track');
  };

  const activeEmbedUrl = selectedEmbed === 'playlist' 
    ? "https://open.spotify.com/embed/playlist/5k0rpHbUHFSkICzkracfxm?utm_source=generator&theme=0"
    : `${getEmbedUri(currentSong.spotifyUri)}?utm_source=generator&theme=0&autoplay=1`;

  return (
    <section 
      id="playlist"
      className="relative bg-[#1b3022] flex flex-col items-center justify-center py-8 px-4 overflow-hidden"
    >
      <div className="absolute inset-0 z-0 opacity-10">
        <img 
          src={cover2}
          alt=""
          className="w-full h-full object-cover mix-blend-screen"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1b3022]/80 via-transparent to-transparent pointer-events-none" />
      </div>

      <div className="w-full max-w-2xl flex flex-col gap-8 z-10">
        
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
            defaultContent="Escolha a trilha sonora para se emocionar lendo a carta que fizemos para você! Abaixo escolha a música que mais gostar e clique no player no Spotify(onde está como preto)"
            className="font-serif text-sm italic text-[#fdfaf6]/90 px-4 max-w-md mx-auto leading-relaxed"
          />
        </div>

        {/* Dynamic Card Slider with Lateral Chevron Handlers */}
        <div className="relative flex items-center justify-between w-full max-w-md mx-auto gap-3">
          
          {/* Previous Button */}
          <button 
            onClick={handlePrev}
            className="flex items-center justify-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-[#fdfaf6] transition-all active:scale-90 shadow-md group border border-white/5 cursor-pointer"
            title="Música anterior"
          >
            <ChevronLeft className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform" />
          </button>

          {/* Central Music Player Card */}
          <motion.div
             initial={{ opacity: 0, y: 30 }}
             whileInView={{ opacity: 1, y: 0 }}
             viewport={{ once: true }}
             transition={{ duration: 1 }}
             className="w-full bg-[#fdfaf6]/95 rounded-3xl p-6 shadow-2xl border border-white/20 backdrop-blur-md flex flex-col gap-5 text-[#1b3022]"
          >
            <div className="flex justify-between items-center">
              <span className="font-sans text-[10px] uppercase tracking-widest text-[#1b3022]/60 font-semibold">Toca-Músicas Digital</span>
              <div className="flex items-center gap-1 bg-[#1b3022]/10 px-2 py-0.5 rounded-full text-[9px] font-mono font-semibold text-[#1b3022]">
                <Sparkles className="w-2.5 h-2.5 text-gold-soft fill-gold-soft animate-spin-slow" />
                <span>STEREO HQ</span>
              </div>
            </div>

            {/* Cover Couple Photo Carousel depending on active song */}
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden shadow-lg border border-gold-soft/20 flex items-center justify-center bg-[#1b3022]/10">
              <AnimatePresence mode="wait" initial={false}>
                <motion.img
                  key={currentSongIndex}
                  initial={{ opacity: 0, x: dragDirection * 100 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -dragDirection * 100 }}
                  transition={{ duration: 0.4, ease: "easeInOut" }}
                  src={currentSong.coverUrl}
                  alt={currentSong.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              </AnimatePresence>
              <div className="absolute inset-0 bg-gradient-to-t from-[#1b3022]/40 via-transparent to-transparent pointer-events-none" />
            </div>

            {/* Song Meta Information */}
            <div className="text-center space-y-1">
              <AnimatePresence mode="wait">
                <motion.h4
                  key={currentSongIndex + '_title'}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.3 }}
                  className="font-serif text-xl font-bold tracking-normal text-[#1b3022]"
                >
                  {currentSong.title}
                </motion.h4>
              </AnimatePresence>
              <AnimatePresence mode="wait">
                <motion.p
                  key={currentSongIndex + '_artist'}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, delay: 0.1 }}
                  className="font-sans text-xs text-[#1b3022]/70 uppercase tracking-widest font-semibold"
                >
                  {currentSong.artist}
                </motion.p>
              </AnimatePresence>
            </div>

            {/* Simulated Live Playback State Progression */}
            <div className="space-y-1">
              <div className="relative w-full h-1 bg-[#1b3022]/10 rounded-full overflow-hidden cursor-pointer">
                <div 
                  className="bg-[#1b3022] h-full rounded-full transition-all duration-300 relative" 
                  style={{ width: `${progress}%` }}
                >
                  <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-gold-soft shadow-md" />
                </div>
              </div>
              <div className="flex justify-between text-[9px] font-mono text-[#1b3022]/60">
                <span>{currentTime}</span>
                <span>{currentSong.duration}</span>
              </div>
            </div>

            {/* Simulated Core Player Button Trigger Suite */}
            <div className="flex items-center justify-center gap-6 py-1">
              <button 
                onClick={handlePrev}
                className="w-10 h-10 rounded-full bg-[#1b3022]/5 flex items-center justify-center text-[#1b3022] hover:bg-[#1b3022]/10 active:scale-90 transition-all cursor-pointer"
                title="Voltar"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>

              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={handlePlayPause}
                className="w-14 h-14 rounded-full bg-[#1b3022] flex items-center justify-center text-[#fdfaf6] shadow-xl shadow-[#1b3022]/20 hover:bg-[#112016] active:scale-95 transition-all cursor-pointer"
              >
                {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current pl-1" />}
              </motion.button>

              <button 
                onClick={handleNext}
                className="w-10 h-10 rounded-full bg-[#1b3022]/5 flex items-center justify-center text-[#1b3022] hover:bg-[#1b3022]/10 active:scale-90 transition-all cursor-pointer"
                title="Avançar"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>
            </div>

          </motion.div>

          {/* Next Button */}
          <button 
            onClick={handleNext}
            className="flex items-center justify-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-[#fdfaf6] transition-all active:scale-90 shadow-md group border border-white/5 cursor-pointer"
            title="Próxima música"
          >
            <ChevronRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
          </button>

        </div>

        {/* Interactive Selection Deck */}
        <div className="bg-white/5 rounded-2xl p-4 border border-white/10 max-w-md w-full mx-auto">
          <p className="font-sans text-[10px] uppercase tracking-widest text-[#fdfaf6]/60 font-semibold mb-3 flex items-center gap-2">
            <List className="w-3.5 h-3.5 text-gold-soft" />
            <span>Nossa Seleção Musical</span>
          </p>
          <div className="flex flex-col gap-2">
            {songsList.map((song, idx) => (
              <button
                key={song.id}
                onClick={() => selectSong(idx)}
                className={`flex items-center justify-between p-2.5 rounded-xl text-left transition-colors cursor-pointer ${idx === currentSongIndex ? 'bg-white/10 text-gold-soft' : 'hover:bg-white/5 text-white/80'}`}
              >
                <div className="flex items-center gap-3">
                  <img src={song.coverUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&q=80&w=200'} className="w-9 h-9 object-cover rounded-md" alt="" />
                  <div>
                    <h5 className="font-serif text-sm font-semibold">{song.title}</h5>
                    <p className="text-[10px] text-white/55 font-sans">{song.artist}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 font-serif text-xs">
                  <span className="font-mono text-[10px] text-white/40">{song.duration || '03:30'}</span>
                  {idx === currentSongIndex && isPlaying && (
                    <span className="flex gap-1 items-end h-3">
                      <span className="w-0.5 bg-gold-soft animate-pulse h-1" style={{ animationDuration: '0.6s' }}></span>
                      <span className="w-0.5 bg-gold-soft animate-pulse h-3" style={{ animationDuration: '0.9s' }}></span>
                      <span className="w-0.5 bg-gold-soft animate-pulse h-2" style={{ animationDuration: '0.7s' }}></span>
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Official Spotify Inline Integration Deck */}
        <div className="w-full max-w-md mx-auto flex flex-col gap-3">
          
          <div className="flex justify-between items-center bg-black/25 px-4 py-2.5 rounded-xl border border-white/5">
            <span className="font-sans text-[11px] text-white/70 uppercase tracking-widest font-semibold flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1DB954] animate-ping" />
              Ouvindo no Spotify
            </span>
            <div className="flex gap-1.5">
              <button
                onClick={() => setSelectedEmbed('playlist')}
                className={`px-2.5 py-1 rounded text-[10px] uppercase tracking-wider font-semibold transition-all cursor-pointer ${selectedEmbed === 'playlist' ? 'bg-[#1DB954] text-white' : 'bg-white/5 text-white/60 hover:text-white'}`}
              >
                Playlist Completa
              </button>
              <button
                onClick={() => setSelectedEmbed('track')}
                className={`px-2.5 py-1 rounded text-[10px] uppercase tracking-wider font-semibold transition-all cursor-pointer ${selectedEmbed === 'track' ? 'bg-[#1DB954] text-white' : 'bg-white/5 text-white/60 hover:text-white'}`}
              >
                Faixa Atual
              </button>
            </div>
          </div>

          <div className="w-full bg-[#142318] rounded-2xl p-2 border border-[#274431] shadow-2xl">
            <iframe 
              data-testid="embed-iframe" 
              style={{ borderRadius: '12px' }} 
              src={activeEmbedUrl} 
              width="100%" 
              height="152" 
              frameBorder="0" 
              allowFullScreen 
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" 
              loading="lazy"
              className="w-full"
            />
          </div>
        </div>

      </div>
    </section>
  );
}
