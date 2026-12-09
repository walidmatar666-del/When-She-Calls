import { Download } from 'lucide-react';

interface TopBarProps {
  onDownloadHtml: () => void;
  onNavigateSection?: (sectionId: string) => void;
}

export function TopBar({ onDownloadHtml, onNavigateSection }: TopBarProps) {
  const handleLinkClick = (sectionId: string) => {
    onNavigateSection?.(sectionId);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#050505]/95">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
        <a
          href="#overview"
          onClick={() => handleLinkClick('overview')}
          className="font-display text-lg font-semibold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2dd4bf]"
        >
          Subway Call
        </a>

        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400"
        >
          <a
            href="#overview"
            onClick={() => handleLinkClick('overview')}
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2dd4bf]"
          >
            Overview
          </a>
          <a
            href="#shot-list"
            onClick={() => handleLinkClick('shot-list')}
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2dd4bf]"
          >
            Shot List
          </a>
          <a
            href="#reference-sheets"
            onClick={() => handleLinkClick('reference-sheets')}
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2dd4bf]"
          >
            Reference Sheets
          </a>
          <a
            href="#audio-plan"
            onClick={() => handleLinkClick('audio-plan')}
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2dd4bf]"
          >
            Audio Plan
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onDownloadHtml}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download HTML
          </button>
        </div>
      </div>
    </header>
  );
}
