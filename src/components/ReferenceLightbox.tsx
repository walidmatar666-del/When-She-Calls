import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ReferenceSheet } from '../data/shotList';

interface ReferenceLightboxProps {
  sheet: ReferenceSheet | null;
  onClose: () => void;
}

export function ReferenceLightbox({ sheet, onClose }: ReferenceLightboxProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [sheet?.id]);

  useEffect(() => {
    if (!sheet) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sheet, onClose]);

  if (!sheet) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 sm:p-8 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl rounded-2xl border border-zinc-800 bg-[#0b0d10] overflow-hidden shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-800/90 px-6 py-4">
          <div className="min-w-0">
            <h3
              id="lightbox-title"
              className="font-display text-lg font-semibold text-zinc-100 truncate"
            >
              {sheet.title}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              {sheet.category} <span aria-hidden="true">·</span> {sheet.resolutionNote}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${sheet.title}`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-[#050505] p-4 sm:p-6">
          {imageFailed ? (
            <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-[#050505] p-8 text-center">
              <p className="font-display text-base font-medium text-zinc-200">{sheet.title}</p>
              <p className="mt-2 max-w-md text-sm text-zinc-400">{sheet.description}</p>
            </div>
          ) : (
            <img
              src={sheet.src}
              alt={sheet.title}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="max-h-[70vh] w-full rounded-xl object-contain mx-auto"
            />
          )}
          <p className="mt-4 text-sm text-zinc-300 leading-relaxed">{sheet.description}</p>
        </div>
      </div>
    </div>
  );
}
