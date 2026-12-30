import React from 'react';
import nuvemLogo from '../assets/images/nuvem-logo.svg';

interface CloudDividerProps {
  topColor?: string;
  bottomColor?: string;
  flip?: boolean;
  className?: string;
}

/**
 * Transição orgânica em camadas suaves imitando nuvens pintadas em aquarela,
 * com contorno fino vintage quase imperceptível para unir as seções do convite.
 */
export function CloudDivider({
  topColor = '#fdfaf6',
  bottomColor = '#eeede7',
  flip = false,
  className = '',
}: CloudDividerProps) {
  return (
    <div
      aria-hidden="true"
      className={`w-full overflow-hidden leading-none pointer-events-none select-none ${
        flip ? 'rotate-180' : ''
      } ${className}`}
      style={{ backgroundColor: topColor }}
    >
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="w-full h-14 sm:h-18 md:h-24 block -mb-[1px]"
      >
        {/* Camada traseira difusa (véu de nuvem) */}
        <path
          d="M0,74 C145,28 285,34 425,64 C565,94 690,14 855,48 C1015,82 1175,20 1320,52 C1375,64 1412,56 1440,48 L1440,120 L0,120 Z"
          fill={bottomColor}
          fillOpacity="0.45"
        />
        {/* Camada intermediária orgânica */}
        <path
          d="M0,90 C180,44 350,86 520,58 C690,30 845,94 1030,62 C1210,32 1340,76 1440,68 L1440,120 L0,120 Z"
          fill={bottomColor}
          fillOpacity="0.72"
        />
        {/* Contorno fino decorativo vintage */}
        <path
          d="M0,96 C195,52 365,86 548,64 C725,42 872,95 1072,69 C1252,45 1358,78 1440,88"
          fill="none"
          stroke="rgba(197, 160, 89, 0.24)"
          strokeWidth="1.2"
        />
        {/* Camada principal sólida */}
        <path
          d="M0,98 C195,54 365,88 548,66 C725,44 872,97 1072,71 C1252,47 1358,80 1440,90 L1440,120 L0,120 Z"
          fill={bottomColor}
        />
      </svg>
    </div>
  );
}

interface CloudBackdropProps {
  variant?: 'light' | 'emerald' | 'lilac';
  className?: string;
}

/**
 * Fundos orgânicos com curvas suaves imitando nuvens pintadas e texturas leves
 * para cabeçalhos e áreas editoriais sem exageros visuais.
 */
export function CloudBackdrop({ variant = 'light', className = '' }: CloudBackdropProps) {
  const fillPrimary =
    variant === 'emerald'
      ? 'rgba(253, 250, 246, 0.07)'
      : variant === 'lilac'
      ? 'rgba(139, 92, 166, 0.07)'
      : 'rgba(27, 48, 34, 0.04)';
  const fillAccent =
    variant === 'lilac'
      ? 'rgba(107, 142, 114, 0.065)'
      : 'rgba(197, 160, 89, 0.065)';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 overflow-hidden ${className}`}
    >
      {/* Curva superior esquerda estilo aquarela/nuvem suave */}
      <svg
        viewBox="0 0 600 320"
        preserveAspectRatio="none"
        className="absolute -top-6 -left-8 w-72 sm:w-96 h-44 opacity-80"
      >
        <path
          d="M0,0 L460,0 C395,78 320,95 245,135 C170,175 110,235 0,255 Z"
          fill={fillPrimary}
        />
        <path
          d="M0,0 L340,0 C285,68 210,82 145,120 C95,150 45,180 0,195 Z"
          fill={fillAccent}
        />
      </svg>

      {/* Curva inferior panorâmica em nuvens suaves (dissipando à direita no desktop) */}
      <svg
        viewBox="0 0 1200 420"
        preserveAspectRatio="none"
        className="w-full h-full opacity-95"
      >
        <path
          d="M-60,318 C135,232 325,282 515,252 C700,224 895,332 1140,404 C1175,414 1195,419 1220,420 L-60,420 Z"
          fill={fillPrimary}
        />
        <path
          d="M-40,364 C160,308 355,356 560,328 C755,302 945,380 1160,418 L1200,420 L-40,420 Z"
          fill={fillAccent}
        />
      </svg>
    </div>
  );
}

interface CloudCrestProps {
  tone?: 'emerald' | 'light';
  size?: 'sm' | 'md' | 'lg';
  caption?: string;
  className?: string;
}

/**
 * Selo editorial delicado com a logo oficial da nuvem e filigrana clássica.
 */
export function CloudCrest({
  tone = 'emerald',
  size = 'md',
  caption,
  className = '',
}: CloudCrestProps) {
  const imgSize =
    size === 'lg' ? 'h-8 sm:h-9' : size === 'sm' ? 'h-5 sm:h-6' : 'h-6 sm:h-7';
  const lineColor = tone === 'light' ? 'bg-white/35' : 'bg-[#C5A059]/55';
  const filterStyle = tone === 'light' ? 'brightness(0) invert(1)' : undefined;

  return (
    <div className={`flex flex-col items-center justify-center gap-1.5 select-none ${className}`}>
      <div className="flex items-center justify-center gap-3 w-full max-w-[240px]">
        <span className={`h-[1px] flex-1 ${lineColor}`} />
        <img
          src={nuvemLogo}
          alt="Laianny & João"
          className={`${imgSize} w-auto object-contain drop-shadow-xs`}
          style={filterStyle ? { filter: filterStyle } : undefined}
        />
        <span className={`h-[1px] flex-1 ${lineColor}`} />
      </div>
      {caption && (
        <span
          className={`font-serif text-[10px] uppercase tracking-[0.28em] font-semibold ${
            tone === 'light' ? 'text-white/85' : 'text-[#9b7a3c]'
          }`}
        >
          {caption}
        </span>
      )}
    </div>
  );
}
