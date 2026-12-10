import { Download } from 'lucide-react';
import { WorkspaceTab } from '../three/types';

interface TopBarProps {
  workspaceTab: WorkspaceTab;
  onSelectWorkspaceTab: (tab: WorkspaceTab) => void;
  onDownloadHtml: () => void;
  onExportGlb: () => void;
  exportLabel?: string | null;
  onNavigateSection?: (sectionId: string) => void;
}

export function TopBar({
  workspaceTab,
  onSelectWorkspaceTab,
  onDownloadHtml,
  onExportGlb,
  exportLabel,
  onNavigateSection,
}: TopBarProps) {
  const handleLinkClick = (sectionId: string) => {
    onNavigateSection?.(sectionId);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#050505]">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-6">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            onSelectWorkspaceTab('bible');
            handleLinkClick('overview');
          }}
          className="font-display text-lg font-semibold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2dd4bf]"
        >
          Subway Call
        </a>

        <div className="flex items-center gap-6 min-w-0">
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800/90 bg-[#0b0d10] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'film'}
              onClick={() => onSelectWorkspaceTab('film')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2dd4bf] ${
                workspaceTab === 'film'
                  ? 'bg-[#2dd4bf] text-[#050505]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Film Player
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'character'}
              onClick={() => onSelectWorkspaceTab('character')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2dd4bf] ${
                workspaceTab === 'character'
                  ? 'bg-[#2dd4bf] text-[#050505]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              3D Character
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'environment'}
              onClick={() => onSelectWorkspaceTab('environment')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2dd4bf] ${
                workspaceTab === 'environment'
                  ? 'bg-[#2dd4bf] text-[#050505]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              3D Environment
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'bible'}
              onClick={() => onSelectWorkspaceTab('bible')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2dd4bf] ${
                workspaceTab === 'bible'
                  ? 'bg-[#2dd4bf] text-[#050505]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Production Bible
            </button>
          </div>

          {workspaceTab === 'bible' && (
            <nav
              aria-label="Primary sections"
              className="hidden lg:flex items-center gap-5 text-sm font-medium text-zinc-400"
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
          )}
        </div>

        <div className="flex items-center shrink-0">
          {workspaceTab !== 'bible' ? (
            <button
              type="button"
              onClick={onExportGlb}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-1.5 text-xs font-semibold text-[#050505] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exportLabel || 'Export GLB'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onDownloadHtml}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-1.5 text-xs font-semibold text-[#050505] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download HTML
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
