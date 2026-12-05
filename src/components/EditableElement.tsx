import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Settings, VisualStyle } from '../lib/db';
import { Type, Palette, Maximize, X, Image as ImageIcon, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface EditableElementProps {
  id: string; // Unique ID key in visualStyles
  field: keyof Settings;
  type?: 'text' | 'textarea' | 'image';
  className?: string;
  isImage?: boolean;
  defaultContent?: string;
}

export default function EditableElement({ id, field, type = 'text', className, isImage = false, defaultContent = '' }: EditableElementProps) {
  const { isVisualEditing, settings, updateSettings } = useApp();
  const [showToolbar, setShowToolbar] = useState(false);
  const [isEditingText, setIsEditingText] = useState(false);
  const elementRef = useRef<any>(null);

  const currentStyles = (settings.visualStyles?.[id] || {}) as VisualStyle;
  const content = (settings[field] as string) || defaultContent;

  const combinedStyles: React.CSSProperties = {
    color: currentStyles.color,
    fontSize: currentStyles.fontSize,
    fontFamily: currentStyles.fontFamily,
    fontWeight: currentStyles.fontWeight,
    textAlign: currentStyles.textAlign,
    fontStyle: currentStyles.fontStyle,
    cursor: isVisualEditing ? 'pointer' : 'inherit',
    position: 'relative'
  };

  const handleUpdateStyle = (patch: VisualStyle) => {
    const newVisualStyles = { 
      ...(settings.visualStyles || {}), 
      [id]: { ...currentStyles, ...patch } 
    };
    updateSettings({ ...settings, visualStyles: newVisualStyles });
  };

  const compressImage = (base64Str: string, maxWidth = 1200, maxHeight = 1200, quality = 0.7): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } else {
          resolve(base64Str);
        }
      };
      img.onerror = () => {
        resolve(base64Str);
      };
    });
  };

  const handleUpdateContent = (newVal: string) => {
    updateSettings({ ...settings, [field]: newVal });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (event) => {
      if (event.target?.result) {
        try {
          const compressed = await compressImage(event.target.result as string);
          handleUpdateContent(compressed);
        } catch {
          handleUpdateContent(event.target.result as string);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  if (!isVisualEditing) {
    if (isImage) {
      return <img src={content} className={className} style={combinedStyles} />;
    }
    return <div className={className} style={combinedStyles} dangerouslySetInnerHTML={{ __html: content.replace(/\n/g, '<br/>') }} />;
  }

  return (
    <div 
      className={`${className} group relative ${isVisualEditing ? 'ring-1 ring-emerald-deep/20 hover:ring-emerald-deep/50 rounded-sm' : ''}`}
      onClick={(e) => {
        if (isVisualEditing && !isEditingText) {
          e.stopPropagation();
          setShowToolbar(!showToolbar);
        }
      }}
    >
      {isImage ? (
        <div className="relative w-full h-full">
          <img src={content} className="w-full h-auto max-h-full object-contain mx-auto" />
          <div className="absolute top-2 right-2 z-30" onClick={(e) => e.stopPropagation()}>
            <label className="bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] p-2 rounded-full cursor-pointer shadow-lg flex items-center justify-center border border-white/20 transition-all scale-100 hover:scale-110 active:scale-95">
              <ImageIcon className="w-4 h-4" />
              <input type="file" className="hidden" accept="image/*" onChange={handleFileUpload} />
            </label>
          </div>
        </div>
      ) : (
        <div 
          ref={elementRef}
          contentEditable={isEditingText}
          suppressContentEditableWarning
          className="outline-none focus:ring-2 focus:ring-gold-soft/50 p-1 min-h-[1em]"
          style={combinedStyles}
          onDoubleClick={() => setIsEditingText(true)}
          onBlur={(e) => {
            setIsEditingText(false);
            handleUpdateContent(e.currentTarget.innerText);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && type === 'text') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        >
          {content}
        </div>
      )}

      {/* Toolbar popover */}
      <AnimatePresence>
        {showToolbar && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute top-full mt-2 left-0 z-[100] bg-white border border-gray-200 shadow-2xl rounded-2xl p-4 flex flex-col gap-4 min-w-[280px]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Estilo do Elemento</span>
              <button onClick={() => setShowToolbar(false)} className="p-1 hover:bg-gray-100 rounded-lg">
                <Check className="w-4 h-4 text-emerald-deep" />
              </button>
            </div>

            {!isImage && (
              <>
                <div className="space-y-2">
                  <label className="text-[9px] font-bold text-gray-500 uppercase">Tamanho da Fonte</label>
                  <div className="flex gap-2">
                    {['12px', '16px', '24px', '32px', '48px', '64px'].map(size => (
                      <button 
                        key={size}
                        onClick={() => handleUpdateStyle({ fontSize: size })}
                        className={`text-[9px] px-2 py-1 border rounded-md transition-colors ${currentStyles.fontSize === size ? 'bg-emerald-deep text-white border-emerald-deep' : 'border-gray-200 hover:border-emerald-deep'}`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[9px] font-bold text-gray-500 uppercase">Fonte (Style)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button 
                      onClick={() => handleUpdateStyle({ fontFamily: 'serif' })}
                      className={`text-[9px] px-3 py-1.5 border rounded-md font-serif ${currentStyles.fontFamily === 'serif' ? 'bg-gold-soft text-white' : 'bg-white'}`}
                    >
                      Elegante (Serif)
                    </button>
                    <button 
                      onClick={() => handleUpdateStyle({ fontFamily: 'sans-serif' })}
                      className={`text-[9px] px-3 py-1.5 border rounded-md font-sans ${currentStyles.fontFamily === 'sans-serif' ? 'bg-gold-soft text-white' : 'bg-white'}`}
                    >
                      Moderno (Sans)
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[9px] font-bold text-gray-500 uppercase text-left block">Cor do Texto</label>
                  <div className="flex gap-2 flex-wrap">
                    {['#1b3022', '#0D3E26', '#8B735B', '#FFFFFF', '#000000', '#D4AF37'].map(color => (
                       <button 
                        key={color}
                        onClick={() => handleUpdateStyle({ color: color })}
                        style={{ backgroundColor: color }}
                        className={`w-6 h-6 rounded-full border border-gray-200 shadow-sm transition-transform hover:scale-110 ${currentStyles.color === color ? 'ring-2 ring-emerald-deep ring-offset-1' : ''}`}
                       />
                    ))}
                    <input 
                      type="color" 
                      value={currentStyles.color || '#1b3022'} 
                      onChange={e => handleUpdateStyle({ color: e.target.value })}
                      className="w-6 h-6 rounded-full overflow-hidden border-0 p-0 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  <button 
                    onClick={() => handleUpdateStyle({ fontWeight: currentStyles.fontWeight === 'bold' ? 'normal' : 'bold' })}
                    className={`flex-1 p-2 border rounded-xl text-xs flex items-center justify-center gap-1 ${currentStyles.fontWeight === 'bold' ? 'bg-gray-100' : ''}`}
                  >
                    <Type className="w-3 h-3" /> Negrito
                  </button>
                  <button 
                    onClick={() => handleUpdateStyle({ fontStyle: currentStyles.fontStyle === 'italic' ? 'normal' : 'italic' })}
                    className={`flex-1 p-2 border rounded-xl text-xs flex items-center justify-center gap-1 ${currentStyles.fontStyle === 'italic' ? 'bg-gray-100' : ''}`}
                  >
                    <i className="font-serif">I</i> Itálico
                  </button>
                </div>
              </>
            )}

            {isImage && (
              <div className="text-center py-4">
                <p className="text-[10px] text-gray-500 font-serif italic mb-3">Selecione uma nova imagem para substituir este background</p>
                <div className="flex flex-col gap-2 items-center justify-center">
                  <label className="bg-[#1b3022] hover:bg-gold-soft text-white hover:text-[#1b3022] px-6 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest cursor-pointer transition-all hover:scale-105 active:scale-95 block">
                    Escolher Arquivo
                    <input type="file" className="hidden" accept="image/*" onChange={handleFileUpload} />
                  </label>
                  {settings[field] && (
                    <button 
                      type="button"
                      onClick={() => handleUpdateContent('')}
                      className="bg-rose-50 hover:bg-rose-100 text-rose-650 hover:text-rose-700 px-5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-colors border border-rose-200 cursor-pointer"
                    >
                      Restaurar Foto Padrão
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
