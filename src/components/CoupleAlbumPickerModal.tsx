import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Images, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { compareNumericOrder, dedupeAlbumItems, normalizeGitHubUploadsUrl } from '../lib/db';

interface CoupleAlbumPickerModalProps {
  isOpen: boolean;
  title?: string;
  currentUrl?: string;
  onSelect: (url: string) => void;
  onClose: () => void;
}

export default function CoupleAlbumPickerModal({
  isOpen,
  title = 'Escolher do Álbum do Casal',
  currentUrl = '',
  onSelect,
  onClose,
}: CoupleAlbumPickerModalProps) {
  const { albumItems } = useApp();
  const [search, setSearch] = useState('');

  const photoItems = useMemo(() => {
    const ordered = dedupeAlbumItems(albumItems || [])
      .filter((item) => {
        if (item.mediaType === 'video') return false;
        const url = normalizeGitHubUploadsUrl(item.url || '');
        return Boolean(url);
      })
      .sort(compareNumericOrder);
    const q = search.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter((item) => (item.caption || '').toLowerCase().includes(q));
  }, [albumItems, search]);

  if (!isOpen || typeof document === 'undefined') return null;

  const normalizedCurrent = normalizeGitHubUploadsUrl(currentUrl);

  return createPortal(
    <div
      className="fixed inset-0 z-[10060] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] bg-[#fdfaf6] rounded-2xl border border-[#1b3022]/20 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 bg-[#1b3022] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Images className="w-4 h-4 text-[#dfccb7] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-serif text-sm sm:text-base font-bold truncate">{title}</h3>
              <p className="text-[11px] text-white/75 truncate">
                Aplica a foto diretamente do Álbum do Casal sem baixar nem reenviar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-white border-b border-[#1b3022]/10 flex items-center justify-between gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#1b3022]/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por legenda..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#1b3022]/20 text-xs font-serif text-[#1b3022] focus:outline-none focus:border-[#1b3022]"
            />
          </div>
          <span className="text-[11px] font-serif text-[#1b3022]/60 tabular-nums">
            {photoItems.length} {photoItems.length === 1 ? 'foto disponível' : 'fotos disponíveis'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {photoItems.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Images className="w-8 h-8 text-[#1b3022]/30 mx-auto" />
              <p className="font-serif text-sm text-[#1b3022]/75">
                Nenhuma foto encontrada no Álbum do Casal.
              </p>
              <p className="font-serif text-xs text-[#1b3022]/50">
                Envie fotos na aba do Álbum do Casal para usá-las como capa em todo o site.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {photoItems.map((item) => {
                const safeUrl = normalizeGitHubUploadsUrl(item.url || '');
                const isSelected = Boolean(normalizedCurrent && safeUrl === normalizedCurrent);
                const focusX = typeof item.focusX === 'number' ? item.focusX : 50;
                const focusY = typeof item.focusY === 'number' ? item.focusY : 25;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.url);
                      onClose();
                    }}
                    className={`group relative rounded-xl overflow-hidden border-2 text-left bg-[#eeede7] cursor-pointer transition-all ${
                      isSelected
                        ? 'border-[#1b3022] ring-2 ring-[#9b7a3c]/60 shadow-md'
                        : 'border-transparent hover:border-[#9b7a3c]'
                    }`}
                  >
                    <div className="aspect-[4/5] w-full overflow-hidden">
                      <img
                        src={safeUrl}
                        alt={item.caption || 'Foto do álbum do casal'}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        style={{ objectPosition: `${focusX}% ${focusY}%` }}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    {isSelected && (
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#1b3022] text-white flex items-center justify-center shadow">
                        <Check className="w-3.5 h-3.5 text-[#dfccb7]" />
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-2.5 py-2">
                      <p className="font-serif text-[10px] text-white truncate">
                        {item.caption?.trim() || 'Usar esta foto'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
