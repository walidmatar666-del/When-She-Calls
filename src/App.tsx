import { useState } from 'react';
import { ArrowDown, Box, Film, Maximize2, Volume2 } from 'lucide-react';
import {
  ASSET_PATHS,
  AUDIO_LAYERS,
  REFERENCE_SHEETS,
  ReferenceSheet,
  SHOTS,
  buildStandaloneShotListHtml,
  formatSecondsClock,
  getTotalRuntimeSec,
} from './data/shotList';
import { TopBar } from './components/TopBar';
import { ShotTimeline } from './components/ShotTimeline';
import { ReferenceLightbox } from './components/ReferenceLightbox';
import { CharacterWorkshop } from './components/CharacterWorkshop';
import { WorkspaceTab } from './three/evanRigTypes';

export default function App() {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('character');
  const [selectedShotId, setSelectedShotId] = useState<number>(1);
  const [lightboxSheet, setLightboxSheet] = useState<ReferenceSheet | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const totalSec = getTotalRuntimeSec(SHOTS);

  const handleNavigateSection = (sectionId: string) => {
    setWorkspaceTab('bible');
    window.requestAnimationFrame(() => {
      const el = document.getElementById(sectionId);
      el?.scrollIntoView({ behavior: 'smooth' });
    });
  };

  const handleDownloadHtml = () => {
    const html = buildStandaloneShotListHtml(SHOTS);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'subway-call-shot-list.html';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={
        workspaceTab === 'character'
          ? 'h-screen flex flex-col overflow-hidden bg-[#050505] text-zinc-100'
          : 'min-h-screen bg-[#050505] text-zinc-100'
      }
    >
      <TopBar onDownloadHtml={handleDownloadHtml} onNavigateSection={handleNavigateSection} />

      <div className="border-b border-zinc-800/80 bg-[#080a0d]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-2.5">
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-[#0d0f12] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'bible'}
              onClick={() => setWorkspaceTab('bible')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2dd4bf] ${
                workspaceTab === 'bible'
                  ? 'bg-[#2dd4bf] text-[#050505]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              Production Bible
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'character'}
              onClick={() => setWorkspaceTab('character')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2dd4bf] ${
                workspaceTab === 'character'
                  ? 'bg-[#2dd4bf] text-[#050505]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              3D Character
            </button>
          </div>

          <p className="text-xs text-zinc-400">
            Modular Character Build <span aria-hidden="true">·</span> All Modules Approved <span aria-hidden="true">·</span> Weighted SkinnedMesh Rig (Gate 2)
          </p>
        </div>
      </div>

      {workspaceTab === 'character' ? (
        <main className="flex-1 min-h-0 flex flex-col">
          <CharacterWorkshop />
        </main>
      ) : (
        <>
          <main>
        {/* Hero Split */}
        <section id="overview" className="mx-auto max-w-[1200px] px-6 pt-12 pb-10">
          <div className="grid gap-8 lg:grid-cols-[1.05fr_1.25fr] items-stretch">
            <div className="flex flex-col justify-between gap-8 rounded-2xl border border-zinc-800/90 bg-[#0b0d10] p-7 sm:p-9">
              <div>
                <p className="text-xs font-medium text-zinc-400">
                  Protagonist: Evan <span aria-hidden="true">·</span> Procedural Low-Poly{' '}
                  <span aria-hidden="true">·</span> Web Audio (No Subtitles)
                </p>
                <h1 className="mt-4 font-display text-4xl sm:text-5xl font-bold tracking-tight text-zinc-100 [text-wrap:balance]">
                  Subway Call
                </h1>
                <p className="mt-4 text-base text-zinc-300 leading-relaxed max-w-prose">
                  A {formatSecondsClock(totalSec)} slow-burn horror short. Evan trudges through a
                  rain-slicked street at night with his hands buried in his hoodie pockets—until an
                  echoing noise, and then his own name, draws him down into the subway stairwell.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-2">
                <a
                  href="#shot-list"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-5 py-2.5 text-sm font-semibold text-[#050505] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
                >
                  Inspect {SHOTS.length}-Shot Breakdown
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="/shot-list.html"
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-zinc-300 hover:text-white underline decoration-zinc-700 underline-offset-4 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2dd4bf]"
                >
                  Open Standalone HTML
                </a>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#0b0d10]">
              <button
                type="button"
                onClick={() => setLightboxSheet(REFERENCE_SHEETS[0])}
                aria-label="Open approved dark concept keyframe in lightbox"
                className="group relative block h-full w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
              >
                {failedImages['hero'] ? (
                  <div className="flex h-full min-h-[280px] items-center justify-center bg-zinc-900 p-8 text-sm text-zinc-400">
                    Approved Dark Concept Keyframe
                  </div>
                ) : (
                  <img
                    src={ASSET_PATHS.concept}
                    alt="Low-poly man in black hoodie pausing beside a dark wet street and glowing subway stairwell"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((prev) => ({ ...prev, hero: true }))}
                    className="h-full w-full object-cover min-h-[280px] transition-transform duration-300 group-hover:scale-[1.015]"
                  />
                )}
              </button>
            </div>
          </div>

          {/* Full-Width 4-Metric Row */}
          <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-800/70 sm:grid-cols-4">
            <div className="bg-[#0b0d10] px-6 py-5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-zinc-100">
                {formatSecondsClock(totalSec)}
              </div>
              <div className="mt-1 text-xs text-zinc-400">Total Film Runtime</div>
            </div>
            <div className="bg-[#0b0d10] px-6 py-5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-zinc-100">
                {SHOTS.length}
              </div>
              <div className="mt-1 text-xs text-zinc-400">Directed Camera Shots</div>
            </div>
            <div className="bg-[#0b0d10] px-6 py-5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-zinc-100">8</div>
              <div className="mt-1 text-xs text-zinc-400">Facial Expression Targets</div>
            </div>
            <div className="bg-[#0b0d10] px-6 py-5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-zinc-100">
                24 fps
              </div>
              <div className="mt-1 text-xs text-zinc-400">Target Cinematic Framerate</div>
            </div>
          </div>
        </section>

        {/* Interactive Shot List & Timeline */}
        <ShotTimeline
          selectedShotId={selectedShotId}
          onSelectShot={setSelectedShotId}
          onOpenSheet={setLightboxSheet}
        />

        {/* Reference Sheets Gallery */}
        <section
          id="reference-sheets"
          className="mx-auto max-w-[1200px] px-6 py-16 border-t border-zinc-800/80"
        >
          <div>
            <p className="text-xs font-medium text-[#2dd4bf]">02. Approved Art Direction</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-zinc-100">
              Upscaled Reference Sheets
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400 leading-relaxed">
              Click any sheet to inspect full-resolution proportions, flat-shaded facets, and
              stairwell sightlines before WebGL implementation.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {REFERENCE_SHEETS.map((sheet) => (
              <article
                key={sheet.id}
                className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#0b0d10]"
              >
                <button
                  type="button"
                  onClick={() => setLightboxSheet(sheet)}
                  aria-label={`Inspect ${sheet.title}`}
                  className="group block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
                >
                  <div className="overflow-hidden bg-[#050505]">
                    {failedImages[sheet.id] ? (
                      <div className="flex aspect-video w-full items-center justify-center bg-zinc-900 p-6 text-sm text-zinc-400">
                        {sheet.title}
                      </div>
                    ) : (
                      <img
                        src={sheet.src}
                        alt={sheet.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [sheet.id]: true }))
                        }
                        className="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    )}
                  </div>
                  <div className="p-6">
                    <div className="flex items-center justify-between gap-4">
                      <p className="text-xs text-zinc-400">
                        {sheet.category} <span aria-hidden="true">·</span> {sheet.resolutionNote}
                      </p>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2dd4bf] shrink-0">
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Inspect
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-xl font-semibold text-zinc-100">
                      {sheet.title}
                    </h3>
                    <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                      {sheet.description}
                    </p>
                  </div>
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Audio Design Plan */}
        <section
          id="audio-plan"
          className="mx-auto max-w-[1200px] px-6 py-16 border-t border-zinc-800/80"
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-medium text-[#2dd4bf]">03. Sound Architecture</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-zinc-100">
                Web Audio Cue Sheet
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-zinc-400 leading-relaxed">
                Zero external sound files or subtitles—every raindrop, footstep, fluorescent hum,
                and whispered call is synthesized in real time and locked to the timeline.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 text-xs text-zinc-400">
              <Volume2 className="h-4 w-4 text-[#2dd4bf]" aria-hidden="true" />
              <span>Subtitles Disabled</span>
            </div>
          </div>

          <div className="mt-8 divide-y divide-zinc-800/80 rounded-2xl border border-zinc-800/90 bg-[#0b0d10]">
            {AUDIO_LAYERS.map((layer) => (
              <div
                key={layer.id}
                className="grid gap-4 px-6 py-5 md:grid-cols-[1.2fr_0.7fr_1.1fr_1.5fr] md:items-center"
              >
                <div className="font-medium text-sm text-zinc-100">{layer.name}</div>
                <div className="font-mono tabular-nums text-xs text-[#5eead4]">
                  {layer.triggerWindow}
                </div>
                <div className="text-xs text-zinc-400">{layer.synthesisMethod}</div>
                <div className="text-xs text-zinc-300 leading-relaxed">{layer.role}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80 py-8">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 text-xs text-zinc-500">
          <span>Subway Call · Pre-Production Shot List</span>
          <span>
            {SHOTS.length} Shots · {formatSecondsClock(totalSec)} ({totalSec} Seconds) · Three.js +
            Web Audio
          </span>
        </div>
      </footer>
        </>
      )}

      <ReferenceLightbox sheet={lightboxSheet} onClose={() => setLightboxSheet(null)} />
    </div>
  );
}
