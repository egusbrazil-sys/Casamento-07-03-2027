import { AlbumItem, AlbumLayoutPreset, DEFAULT_PLAYLIST_VIDEO_URL } from '../lib/db';

const DEFAULT_HERO_COUPLE_URL = '/album-defaults/hero-couple.jpeg';
const DEFAULT_COUPLE_FAV_1_URL = '/album-defaults/couple-favorite.jpeg';
const DEFAULT_COUPLE_FAV_2_URL = '/album-defaults/couple-favorite2.jpeg';
const DEFAULT_COUPLE_IMG_0507_URL = '/album-defaults/img_0507.jpeg';

export const DEFAULT_ALBUM_ITEMS: AlbumItem[] = [
  {
    id: 'default-album-video',
    url: DEFAULT_PLAYLIST_VIDEO_URL,
    mediaType: 'video',
    posterUrl: DEFAULT_HERO_COUPLE_URL,
    caption: 'Nossa corrida e alegria juntos',
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    focusX: 50,
    focusY: 45,
  },
  {
    id: 'default-album-photo-1',
    url: DEFAULT_HERO_COUPLE_URL,
    mediaType: 'image',
    caption: 'Nosso ensaio ao entardecer',
    order: 1,
    createdAt: '2026-01-01T00:00:01.000Z',
    focusX: 50,
    focusY: 25,
  },
  {
    id: 'default-album-photo-2',
    url: DEFAULT_COUPLE_FAV_1_URL,
    mediaType: 'image',
    caption: 'Momentos que guardamos no coração',
    order: 2,
    createdAt: '2026-01-01T00:00:02.000Z',
    focusX: 50,
    focusY: 25,
  },
  {
    id: 'default-album-photo-3',
    url: DEFAULT_COUPLE_FAV_2_URL,
    mediaType: 'image',
    caption: 'Caminhando lado a lado',
    order: 3,
    createdAt: '2026-01-01T00:00:03.000Z',
    focusX: 50,
    focusY: 25,
  },
  {
    id: 'default-album-photo-4',
    url: DEFAULT_COUPLE_IMG_0507_URL,
    mediaType: 'image',
    caption: 'Contando os dias para o sim',
    order: 4,
    createdAt: '2026-01-01T00:00:04.000Z',
    focusX: 50,
    focusY: 25,
  },
];

export interface AlbumLayoutOptionMeta {
  id: AlbumLayoutPreset;
  label: string;
  desktopLabel: string;
  mobileLabel: string;
  description: string;
  desktopDescription: string;
  mobileDescription: string;
}

export const ALBUM_LAYOUT_OPTIONS: AlbumLayoutOptionMeta[] = [
  {
    id: 'editorial-mosaic',
    label: 'Mosaico Editorial',
    desktopLabel: 'Mosaico Amplo (Página Única)',
    mobileLabel: 'Colagem Suave (2 Colunas)',
    description: 'Mosaico amplo em 4 a 5 colunas que cabe em uma única tela no computador.',
    desktopDescription:
      'Mosaico amplo em 4 a 5 colunas ocupando os lados em uma única página cheia no computador (sem rolagem longa e com vídeo proporcional).',
    mobileDescription:
      'Colagem em 2 colunas proporcionais para o celular, com ritmo leve e carregamento progressivo.',
  },
  {
    id: 'video-horizontal',
    label: 'Destaque Vídeo + Mosaico',
    desktopLabel: 'Vídeo Proporcional + Mosaico Amplo',
    mobileLabel: 'Vídeo Horizontal Inteiro + Colagem',
    description: 'Vídeo em destaque proporcional ao lado de fotos, mantendo o álbum em uma tela no computador.',
    desktopDescription:
      'Vídeo em destaque proporcional no topo junto com fotos laterais e tira horizontal em uma única tela cheia.',
    mobileDescription:
      'Vídeo horizontal 16:9 visível por inteiro no topo em reprodução automática, seguido por colagem em 2 colunas.',
  },
  {
    id: 'cinema-horizontal',
    label: 'Cinema Vídeo + Fotos',
    desktopLabel: 'Cinema Lateral + Tira Horizontal',
    mobileLabel: 'Vídeo 16:9 + Colagem Assimétrica',
    description: 'Vídeo integrado ao lado de fotos em página única ampla no computador.',
    desktopDescription:
      'Vídeo integrado ao lado de duas fotos verticais no topo e mosaico horizontal embaixo, cabendo em uma única tela.',
    mobileDescription:
      'Vídeo horizontal 16:9 visível por inteiro abrindo a tela, seguido por colagem assimétrica em 2 colunas sem espaços vazios.',
  },
  {
    id: 'video-vertical',
    label: 'Destaque Vídeo Vertical',
    desktopLabel: 'Vídeo Lateral 9:16 + Mosaico (1 Tela)',
    mobileLabel: 'Vídeo 9:16 Tela Cheia + Colagem',
    description: 'Vídeo vertical na lateral esquerda com mosaico amplo de fotos à direita.',
    desktopDescription:
      'Vídeo vertical compacto na coluna esquerda (25% da largura) com mosaico de fotos ao lado em uma única página cheia.',
    mobileDescription:
      'Vídeo vertical 9:16 sem bordas abrindo a tela do celular e colagem progressiva logo abaixo.',
  },
  {
    id: 'classic-grid',
    label: 'Grade Uniforme & Slide',
    desktopLabel: 'Grade Simétrica (Página Única)',
    mobileLabel: 'Slide em 2 Colunas',
    description: 'Blocos alinhados em uma página cheia com setas laterais e avanço automático.',
    desktopDescription:
      'Grade alinhada em 4 colunas por página cheia com navegação por setas e troca automática.',
    mobileDescription:
      'Cartões simétricos em 2 colunas fáceis de navegar por setas no celular.',
  },
];
