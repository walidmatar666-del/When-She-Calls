import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  Columns2,
  Eye,
  Film,
  Layers,
  Maximize2,
  Minimize2,
  Music,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_CUT_VERSION,
  type FilmCutVersion,
  formatSecondsClock,
  getShotsForCutVersion,
  mapTimeBetweenCutVersions,
  ShotEntry,
} from '../data/shotList';
import { FilmAudioEngine } from '../audio/filmAudioEngine';
import { DEFAULT_SCORE_MODE, type FilmScoreMode } from '../audio/synthwaveScoreTimeline';
import { createFilmStageRuntime, type FilmStageRuntime } from '../three/film/filmStageRuntime';
import {
  collectEventCuesForStep,
  collectFootstepCuesForStep,
  DEFAULT_FILM_BRIGHTNESS_PCT,
  evaluateFilmAtTime,
  FILM_ASPECT_RATIO,
  getMaxBuiltEndSec,
  isShotBuilt,
} from '../three/film/shotDirector';
import { ExportMp4Modal } from './ExportMp4Modal';

export type SplitCompareMode = 'live' | 'side-by-side' | 'overlay';

export interface FilmPlayerProps {
  onRegisterExport?: (fn: (() => void) | null) => void;
  onExportStatusChange?: (label: string | null) => void;
}

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const rendererStr = String(gl.getParameter(param) ?? '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
}

function formatClockTenths(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export function FilmPlayer({ onRegisterExport, onExportStatusChange }: FilmPlayerProps) {
  const playerRootRef = useRef<HTMLElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<FilmAudioEngine | null>(null);

  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loopShot, setLoopShot] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [scoreMode, setScoreMode] = useState<FilmScoreMode>(DEFAULT_SCORE_MODE);
  const [cutVersion, setCutVersion] = useState<FilmCutVersion>(DEFAULT_CUT_VERSION);
  const [volume, setVolume] = useState<number>(0.72);
  const [splitMode, setSplitMode] = useState<SplitCompareMode>('side-by-side');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.45);
  const [useDofPlate, setUseDofPlate] = useState<boolean>(false);
  const [brightnessPct, setBrightnessPct] = useState<number>(DEFAULT_FILM_BRIGHTNESS_PCT);
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [storyboardFailed, setStoryboardFailed] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [mp4ModalOpen, setMp4ModalOpen] = useState<boolean>(false);

  const stageRootRef = useRef<THREE.Group | null>(null);
  const stageRuntimeRef = useRef<FilmStageRuntime | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const hideControlsTimerRef = useRef<number | null>(null);

  const cutShots = getShotsForCutVersion(cutVersion);
  const maxBuiltEndSec = getMaxBuiltEndSec(cutVersion);

  const playheadRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const loopShotRef = useRef<boolean>(false);
  const brightnessRef = useRef<number>(DEFAULT_FILM_BRIGHTNESS_PCT);
  const cutVersionRef = useRef<FilmCutVersion>(DEFAULT_CUT_VERSION);
  const maxBuiltEndRef = useRef<number>(maxBuiltEndSec);
  const isFullscreenRef = useRef<boolean>(false);
  const mp4ModalOpenRef = useRef<boolean>(false);
  const prevAudioShotCodeRef = useRef<string>('0a');
  const prevAudioLocalTRef = useRef<number>(0);
  const prevMusicGlobalSecRef = useRef<number>(-0.001);

  playheadRef.current = playheadSec;
  isPlayingRef.current = isPlaying;
  loopShotRef.current = loopShot;
  brightnessRef.current = brightnessPct;
  cutVersionRef.current = cutVersion;
  maxBuiltEndRef.current = maxBuiltEndSec;
  isFullscreenRef.current = isFullscreen;
  mp4ModalOpenRef.current = mp4ModalOpen;

  const currentEval = evaluateFilmAtTime(playheadSec, { brightnessPct, cutVersion });
  const activeShot: ShotEntry = currentEval.shot;

  const storyboardSrc =
    useDofPlate && activeShot.dofStoryboardImage
      ? activeShot.dofStoryboardImage
      : activeShot.storyboardImage ?? activeShot.referenceImage;

  useEffect(() => {
    setStoryboardFailed(false);
  }, [storyboardSrc]);

  // Lazily instantiate audio engine and dispose on unmount
  useEffect(() => {
    const engine = new FilmAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    audioRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    audioRef.current?.setScoreMode(scoreMode);
    audioRef.current?.stepMusicPlayback(playheadRef.current, playheadRef.current, true);
  }, [scoreMode]);

  useEffect(() => {
    audioRef.current?.setCutVersion(cutVersion);
  }, [cutVersion]);

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        const activeCut = cutVersionRef.current;
        const activeMaxEnd = maxBuiltEndRef.current;
        const current = playheadRef.current;
        if (!loopShotRef.current && current >= activeMaxEnd - 0.02) {
          playheadRef.current = 0;
          setPlayheadSec(0);
          stageRuntimeRef.current?.resetMotionHistory();
        }
        const startEval = evaluateFilmAtTime(playheadRef.current, { cutVersion: activeCut });
        prevAudioShotCodeRef.current = startEval.shot.code;
        prevAudioLocalTRef.current = startEval.localTimeSec;
        prevMusicGlobalSecRef.current =
          playheadRef.current <= 0 ? -0.001 : playheadRef.current;
        audioRef.current?.setPlaying(true);
      } else {
        audioRef.current?.setPlaying(false);
      }
      return next;
    });
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    setControlsVisible(true);
    if (document.fullscreenElement === playerRootRef.current) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreenRef.current) {
      exitFullscreen();
      return;
    }
    setIsFullscreen(true);
    setControlsVisible(true);
    const el = playerRootRef.current;
    if (el && typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen().catch(() => {
        // Theater-mode fixed overlay stays active if iframe permissions block native fullscreen
      });
    }
  }, [exitFullscreen]);

  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimerRef.current !== null) {
      window.clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }
    if (isFullscreenRef.current && isPlayingRef.current) {
      hideControlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2200);
    }
  }, []);

  useEffect(() => {
    let hadNativeFullscreen = false;
    const handleFsChange = () => {
      const active = document.fullscreenElement === playerRootRef.current;
      if (active) {
        hadNativeFullscreen = true;
        setIsFullscreen(true);
        setControlsVisible(true);
      } else if (hadNativeFullscreen) {
        hadNativeFullscreen = false;
        setIsFullscreen(false);
        setControlsVisible(true);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      if (document.fullscreenElement === playerRootRef.current) {
        void document.exitFullscreen?.().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (hideControlsTimerRef.current !== null) {
      window.clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }
    if (!isFullscreen || !isPlaying) {
      setControlsVisible(true);
      return;
    }
    hideControlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2200);
    return () => {
      if (hideControlsTimerRef.current !== null) {
        window.clearTimeout(hideControlsTimerRef.current);
        hideControlsTimerRef.current = null;
      }
    };
  }, [isFullscreen, isPlaying]);

  // Keyboard shortcuts: Space (Play/Pause), F (Fullscreen), Esc (Exit), H (Notes Drawer)
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (mp4ModalOpenRef.current) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        toggleFullscreen();
      } else if (event.key === 'Escape' && isFullscreenRef.current) {
        exitFullscreen();
      } else if ((event.key === 'h' || event.key === 'H') && !isFullscreenRef.current) {
        setPanelCollapsed((prev) => !prev);
      } else if (event.code === 'Space') {
        event.preventDefault();
        togglePlay();
        if (isFullscreenRef.current) {
          wakeControls();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [togglePlay, toggleFullscreen, exitFullscreen, wakeControls]);

  const handleOpenMp4Export = () => {
    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      audioRef.current?.setPlaying(false);
    }
    setMp4ModalOpen(true);
  };

  // Three.js cinema stage lifecycle
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const testCanvas = document.createElement('canvas');
    const hasWebGl = Boolean(
      testCanvas.getContext('webgl2') || testCanvas.getContext('webgl'),
    );
    if (!hasWebGl) {
      setWebglUnavailable(true);
      return;
    }

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(mount.clientWidth, 320);
    const height = Math.max(mount.clientHeight, 240);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    mount.replaceChildren(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      requestRenderRef.current?.();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const stageRuntime = createFilmStageRuntime({
      renderer,
      width,
      height,
      enableShadows: !isSoftwareGl,
      enablePostProcessing: !isSoftwareGl,
      shadowMapSize: 1024,
    });
    stageRootRef.current = stageRuntime.stageRoot;
    stageRuntimeRef.current = stageRuntime;

    const applyEvaluation = (t: number) => {
      const ev = stageRuntime.applyEvaluation(
        t,
        brightnessRef.current,
        cutVersionRef.current,
      );
      mount.style.transform = ev.camera.mirrorX ? 'scaleX(-1)' : '';
      audioRef.current?.setTunnelAmbience(ev.audio);
      audioRef.current?.stepMusicPlayback(t, t, true);
    };

    applyEvaluation(playheadRef.current);

    if (!isSoftwareGl) {
      stageRuntime.compileInitial();
    }

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastPerf = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const delta = Math.min((now - lastPerf) / 1000, 0.1);
        lastPerf = now;

        if (isPlayingRef.current) {
          const activeCut = cutVersionRef.current;
          const activeMaxEnd = maxBuiltEndRef.current;
          const prevT = playheadRef.current;
          const active = evaluateFilmAtTime(prevT, { cutVersion: activeCut }).shot;
          let nextT = prevT + delta;
          let wrapped = false;

          if (loopShotRef.current) {
            if (nextT >= active.endSec) {
              nextT = active.startSec + ((nextT - active.startSec) % active.durationSec);
              wrapped = true;
            }
          } else if (nextT >= activeMaxEnd) {
            nextT = activeMaxEnd;
            isPlayingRef.current = false;
            setIsPlaying(false);
            audioRef.current?.setPlaying(false);
          }

          const nextEval = evaluateFilmAtTime(nextT, { cutVersion: activeCut });
          const cues = collectFootstepCuesForStep(
            prevAudioShotCodeRef.current,
            prevAudioLocalTRef.current,
            nextEval.shot.code,
            nextEval.localTimeSec,
            activeCut,
          );
          for (const cue of cues) {
            if (cue.kind === 'splash') {
              audioRef.current?.triggerPuddleSplashStep(cue.gain, cue.pan);
            } else if (cue.kind === 'stair-echo') {
              audioRef.current?.triggerStairFootstep(cue.gain, cue.pan);
            } else {
              audioRef.current?.triggerWetFootstep(cue.gain, cue.pan);
            }
          }
          const eventCues = collectEventCuesForStep(
            prevAudioShotCodeRef.current,
            prevAudioLocalTRef.current,
            nextEval.shot.code,
            nextEval.localTimeSec,
            activeCut,
          );
          for (const evCue of eventCues) {
            if (evCue.kind === 'first-call') {
              audioRef.current?.triggerFirstCall(evCue.pan ?? -0.35);
            } else if (evCue.kind === 'second-call') {
              audioRef.current?.triggerSecondCall(evCue.pan ?? -0.3);
            } else if (evCue.kind === 'tense-breath') {
              audioRef.current?.triggerTenseBreath(evCue.pan ?? 0);
            } else if (evCue.kind === 'pocket-brush') {
              audioRef.current?.triggerPocketReachFoley(evCue.pan ?? 0.08, 'brush');
            } else if (evCue.kind === 'pocket-rustle') {
              audioRef.current?.triggerPocketReachFoley(evCue.pan ?? 0.08, 'zipper');
            } else if (evCue.kind === 'flashlight-rustle') {
              audioRef.current?.triggerFlashlightDrawRustle(evCue.pan ?? 0.08);
            } else if (evCue.kind === 'flashlight-click') {
              audioRef.current?.triggerFlashlightClick(evCue.pan ?? -0.15);
            }
          }
          audioRef.current?.stepMusicPlayback(
            prevMusicGlobalSecRef.current,
            nextT,
            wrapped,
          );
          prevAudioShotCodeRef.current = nextEval.shot.code;
          prevAudioLocalTRef.current = nextEval.localTimeSec;
          prevMusicGlobalSecRef.current = wrapped
            ? active.startSec <= 0
              ? -0.001
              : active.startSec - 0.001
            : nextT;

          playheadRef.current = nextT;
          setPlayheadSec(nextT);
        }

        applyEvaluation(playheadRef.current);
        stageRuntime.renderCurrent();

        const done = () => {
          renderBusy = false;
          if (disposed) return;
          if (isPlayingRef.current || renderDirty) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    requestRenderRef.current = requestRender;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const nextW = Math.max(Math.floor(entry.contentRect.width), 240);
      const nextH = Math.max(Math.floor(entry.contentRect.height), 102);
      stageRuntime.resize(nextW, nextH);
      requestRender();
    });
    resizeObserver.observe(mount);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      stageRuntime.dispose();
      stageRuntimeRef.current = null;
      stageRootRef.current = null;
      requestRenderRef.current = null;
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    requestRenderRef.current?.();
  }, [playheadSec, isPlaying, splitMode, brightnessPct, cutVersion]);

  const setExportFeedback = (label: string | null) => {
    if (exportTimerRef.current) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    onExportStatusChange?.(label);
    if (label && label !== 'Exporting GLB...') {
      exportTimerRef.current = window.setTimeout(() => {
        onExportStatusChange?.(null);
      }, 2400);
    }
  };

  const handleExportGlb = () => {
    const stage = stageRootRef.current;
    if (!stage) return;
    setExportFeedback('Exporting GLB...');
    const exporter = new GLTFExporter();
    stage.updateMatrixWorld(true);
    exporter.parse(
      stage,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `subway-call-shot-${activeShot.code}.glb`;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(url);
          setExportFeedback('Exported GLB');
        }
      },
      (err) => {
        console.error('Film GLTFExporter error:', err);
        setExportFeedback('Export Failed');
      },
      { binary: true, onlyVisible: true },
    );
  };

  const exportHandlerRef = useRef(handleExportGlb);
  exportHandlerRef.current = handleExportGlb;

  useEffect(() => {
    onRegisterExport?.(() => exportHandlerRef.current());
    return () => {
      onRegisterExport?.(null);
      if (exportTimerRef.current) {
        window.clearTimeout(exportTimerRef.current);
      }
    };
  }, [onRegisterExport]);

  const handleSwitchCutVersion = (nextCut: FilmCutVersion) => {
    const prevCut = cutVersionRef.current;
    if (nextCut === prevCut) return;
    const mappedT = mapTimeBetweenCutVersions(playheadRef.current, prevCut, nextCut);
    const mappedEval = evaluateFilmAtTime(mappedT, {
      brightnessPct: brightnessRef.current,
      cutVersion: nextCut,
    });
    cutVersionRef.current = nextCut;
    playheadRef.current = mappedT;
    prevAudioShotCodeRef.current = mappedEval.shot.code;
    prevAudioLocalTRef.current = mappedEval.localTimeSec;
    prevMusicGlobalSecRef.current = mappedT <= 0 ? -0.001 : mappedT;
    stageRuntimeRef.current?.resetMotionHistory();
    audioRef.current?.setCutVersion(nextCut);
    audioRef.current?.stepMusicPlayback(mappedT <= 0 ? -0.001 : mappedT, mappedT, true);
    setCutVersion(nextCut);
    setPlayheadSec(mappedT);
    requestRenderRef.current?.();
  };

  const handleSelectShot = (shot: ShotEntry) => {
    if (!isShotBuilt(shot.code)) return;
    stageRuntimeRef.current?.resetMotionHistory();
    playheadRef.current = shot.startSec;
    prevAudioShotCodeRef.current = shot.code;
    prevAudioLocalTRef.current = 0;
    prevMusicGlobalSecRef.current = shot.startSec <= 0 ? -0.001 : shot.startSec;
    setPlayheadSec(shot.startSec);
    requestRenderRef.current?.();
  };

  const handleScrub = (nextSec: number) => {
    const scrubEval = evaluateFilmAtTime(nextSec, { cutVersion: cutVersionRef.current });
    stageRuntimeRef.current?.resetMotionHistory();
    playheadRef.current = nextSec;
    prevAudioShotCodeRef.current = scrubEval.shot.code;
    prevAudioLocalTRef.current = scrubEval.localTimeSec;
    prevMusicGlobalSecRef.current = nextSec <= 0 ? -0.001 : nextSec;
    setPlayheadSec(nextSec);
    requestRenderRef.current?.();
  };

  const handleResetShot = () => {
    stageRuntimeRef.current?.resetMotionHistory();
    playheadRef.current = activeShot.startSec;
    prevAudioShotCodeRef.current = activeShot.code;
    prevAudioLocalTRef.current = 0;
    prevMusicGlobalSecRef.current = activeShot.startSec <= 0 ? -0.001 : activeShot.startSec;
    setPlayheadSec(activeShot.startSec);
    requestRenderRef.current?.();
  };

  return (
    <section
      ref={playerRootRef}
      aria-label="Subway Call Film Player"
      onPointerMove={isFullscreen ? wakeControls : undefined}
      onPointerDown={isFullscreen ? wakeControls : undefined}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#050505] select-none'
          : 'flex flex-1 flex-col min-h-0 w-full h-full overflow-hidden bg-[#050505]'
      }
    >
      {/* Main Cinema Area + Collapsible Director Notes */}
      <div className="flex flex-1 min-h-0 flex-col md:flex-row">
        {/* Cinema Viewport + Storyboard Split-Compare */}
        <div className="relative flex flex-1 min-w-0 min-h-0 bg-[#050505]">
          <div
            onClick={
              isFullscreen
                ? () => {
                    togglePlay();
                    wakeControls();
                  }
                : undefined
            }
            className={`relative flex flex-1 min-w-0 min-h-0 items-center justify-center overflow-hidden bg-[#050505] [container-type:size] ${
              isFullscreen && !controlsVisible ? 'cursor-none' : isFullscreen ? 'cursor-pointer' : ''
            }`}
          >
            <div
              ref={canvasMountRef}
              aria-label="21:9 Cinema Viewport"
              className="relative w-[min(100cqw,calc(100cqh*21/9))] h-[min(100cqh,calc(100cqw*9/21))] bg-black"
            />

            {currentEval.subtitle && currentEval.subtitle.opacity > 0.002 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-10 w-[min(100cqw,calc(100cqh*21/9))] h-[min(100cqh,calc(100cqw*9/21))] [container-type:size] flex items-end justify-center pb-[7.5%]"
              >
                <span
                  style={{
                    opacity: currentEval.subtitle.opacity,
                    textShadow:
                      '0 2px 12px rgba(0, 0, 0, 0.85), 0 0 4px rgba(0, 0, 0, 0.9)',
                  }}
                  className="font-sans text-[clamp(12px,3.15cqh,36px)] font-medium tracking-[0.04em] text-[#f4f4f8]/95 select-none"
                >
                  {currentEval.subtitle.text}
                </span>
              </div>
            )}

            {currentEval.masterFade < 0.999 && (
              <div
                aria-hidden="true"
                style={{ opacity: 1 - currentEval.masterFade }}
                className="pointer-events-none absolute inset-0 z-10 bg-black"
              />
            )}

            {!isFullscreen && splitMode === 'overlay' && !storyboardFailed && (
              <img
                src={storyboardSrc}
                alt={`Overlay storyboard reference for Shot ${activeShot.code}`}
                referrerPolicy="no-referrer"
                onError={() => setStoryboardFailed(true)}
                style={{ opacity: overlayOpacity }}
                className="pointer-events-none absolute inset-0 z-10 h-full w-full object-contain bg-black"
              />
            )}

            {(webglUnavailable || contextLost) && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#07090c] p-8 text-center">
                <p className="font-display text-xl font-semibold text-zinc-100">
                  {contextLost ? 'WebGL Context Interrupted' : 'WebGL Viewport Unavailable'}
                </p>
                <p className="mt-2 max-w-md text-sm text-zinc-400">
                  {contextLost
                    ? 'Waiting for graphics context recovery to resume rendering.'
                    : 'Your browser could not initialize a WebGL context for the film stage.'}
                </p>
              </div>
            )}
          </div>

          {!isFullscreen && splitMode === 'side-by-side' && (
            <div
              aria-label="Accepted storyboard comparison"
              className="flex flex-1 min-w-0 min-h-0 flex-col border-t md:border-t-0 md:border-l border-zinc-800/80 bg-[#07090c]"
            >
              <div className="flex flex-1 min-h-0 items-center justify-center p-3">
                {storyboardFailed ? (
                  <div className="flex h-full w-full items-center justify-center rounded-lg border border-zinc-800 bg-[#0b0d10] p-6 text-center text-xs text-zinc-400">
                    Shot {activeShot.code} Storyboard Reference ({activeShot.title})
                  </div>
                ) : (
                  <img
                    src={storyboardSrc}
                    alt={`Accepted storyboard for Shot ${activeShot.code}: ${activeShot.title}`}
                    referrerPolicy="no-referrer"
                    onError={() => setStoryboardFailed(true)}
                    className="max-h-full max-w-full object-contain rounded"
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-zinc-800/80 bg-[#0b0d10] px-4 py-2 text-xs text-zinc-400">
                <span className="truncate">
                  Accepted Storyboard <span aria-hidden="true">·</span> Shot {activeShot.code}{' '}
                  <span aria-hidden="true">·</span> {activeShot.title}
                </span>
                {activeShot.dofStoryboardImage && (
                  <button
                    type="button"
                    onClick={() => setUseDofPlate((v) => !v)}
                    aria-pressed={useDofPlate}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      useDofPlate
                        ? 'bg-[#2dd4bf] text-[#050505]'
                        : 'border border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    {useDofPlate ? 'DOF Plate' : 'Base Plate'}
                  </button>
                )}
              </div>
            </div>
          )}

          {!isFullscreen && panelCollapsed && (
            <button
              type="button"
              onClick={() => setPanelCollapsed(false)}
              aria-expanded={false}
              title="Show director notes (H)"
              className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800/90 bg-[#0b0d10] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#2dd4bf] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PanelRightOpen className="h-3.5 w-3.5 text-[#2dd4bf]" aria-hidden="true" />
              Notes
            </button>
          )}
        </div>

        {/* Collapsible Right Director Notes Drawer */}
        {!isFullscreen && !panelCollapsed && (
          <aside
            aria-label="Director shot notes"
            className="w-full md:w-[320px] shrink-0 border-t md:border-t-0 md:border-l border-zinc-800/80 bg-[#0b0d10] flex flex-col max-h-[38vh] md:max-h-none"
          >
            <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 px-4 py-2.5">
              <div className="min-w-0">
                <p className="font-mono tabular-nums text-xs text-[#2dd4bf]">
                  Shot {activeShot.code} <span aria-hidden="true">·</span> {activeShot.timecode}
                </p>
                <h2 className="truncate font-display text-sm font-semibold text-zinc-100">
                  {activeShot.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPanelCollapsed(true)}
                aria-expanded={true}
                aria-label="Hide director notes"
                title="Hide notes (H)"
                className="rounded-md p-1 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
              >
                <PanelRightClose className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5 text-xs">
              <div>
                <p className="font-medium text-zinc-400">Camera & Move</p>
                <p className="mt-1 font-medium text-zinc-100">{activeShot.cameraFraming}</p>
                <p className="mt-0.5 text-zinc-400 leading-relaxed">{activeShot.cameraMove}</p>
              </div>

              <div className="border-t border-zinc-800/80 pt-3">
                <p className="font-medium text-zinc-400">Action & Expression</p>
                <p className="mt-1 text-zinc-200 leading-relaxed">{activeShot.action}</p>
                <p className="mt-1 text-zinc-400">
                  Expression: <span className="text-zinc-200">{activeShot.expression}</span>
                </p>
              </div>

              <div className="border-t border-zinc-800/80 pt-3">
                <p className="font-medium text-zinc-400">Lighting & Mood</p>
                <p className="mt-1 text-zinc-300 leading-relaxed">{activeShot.lighting}</p>
              </div>

              <div className="border-t border-zinc-800/80 pt-3">
                <p className="font-medium text-zinc-400">Procedural Audio Cue</p>
                <p className="mt-1 text-zinc-300 leading-relaxed">{activeShot.audioCue}</p>
              </div>

              {splitMode === 'live' && (
                <div className="border-t border-zinc-800/80 pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-zinc-400">Accepted Keyframe</p>
                    <button
                      type="button"
                      onClick={() => setSplitMode('side-by-side')}
                      className="text-xs font-medium text-[#2dd4bf] hover:text-[#5eead4] cursor-pointer"
                    >
                      Open Split-Compare
                    </button>
                  </div>
                  <img
                    src={storyboardSrc}
                    alt={`Storyboard ${activeShot.code}`}
                    referrerPolicy="no-referrer"
                    className="w-full rounded-lg border border-zinc-800 object-cover"
                  />
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Docked Bottom Transport & 20-Shot Strip */}
      <div
        className={
          isFullscreen
            ? `absolute inset-x-0 bottom-0 z-30 border-t border-zinc-800/80 bg-[#0b0d10]/95 px-4 py-2.5 space-y-2 transition-all duration-200 ${
                controlsVisible
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 translate-y-2 pointer-events-none'
              }`
            : 'shrink-0 border-t border-zinc-800/80 bg-[#0b0d10] px-4 py-2.5 space-y-2'
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Playback Controls + Scrubber */}
          <div className="flex items-center gap-2.5 flex-1 min-w-[260px]">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause film' : 'Play film'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2dd4bf] px-3.5 py-1.5 text-xs font-semibold text-[#050505] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isPlaying ? 'Pause' : 'Play'}
            </button>

            <button
              type="button"
              onClick={handleResetShot}
              title="Jump to shot start"
              aria-label="Restart active shot"
              className="rounded-lg border border-zinc-800 bg-[#12151a] p-1.5 text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setLoopShot((v) => !v)}
              aria-pressed={loopShot}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                loopShot
                  ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                  : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              Loop Shot
            </button>

            <span className="font-mono tabular-nums text-xs text-zinc-200 whitespace-nowrap shrink-0 px-1">
              {formatClockTenths(playheadSec)} /{' '}
              {Number.isInteger(maxBuiltEndSec)
                ? formatSecondsClock(maxBuiltEndSec)
                : formatClockTenths(maxBuiltEndSec)}
            </span>

            <input
              type="range"
              aria-label="Film timeline scrubber"
              min={0}
              max={maxBuiltEndSec}
              step={0.02}
              value={Math.min(playheadSec, maxBuiltEndSec)}
              onChange={(e) => handleScrub(Number(e.target.value))}
              className="flex-1 min-w-[90px] accent-[#2dd4bf] cursor-pointer"
            />
          </div>

          {/* Audio Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-pressed={isMuted}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isMuted
                  ? 'border-zinc-800 bg-[#12151a] text-zinc-400'
                  : 'border-zinc-800 bg-[#12151a] text-zinc-200 hover:border-zinc-700'
              }`}
            >
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#2dd4bf]" aria-hidden="true" />
              )}
              {isMuted ? 'Muted' : 'Audio'}
            </button>

            <input
              type="range"
              aria-label="Master audio volume"
              min={0}
              max={1}
              step={0.02}
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (next > 0 && isMuted) setIsMuted(false);
                setVolume(next);
              }}
              className="w-20 accent-[#2dd4bf] cursor-pointer"
            />

            <div
              role="group"
              aria-label="Film cut version"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800/90 bg-[#050505] p-0.5 shrink-0"
            >
              {(
                [
                  {
                    id: 'original',
                    label: 'Original',
                    title: 'Original edit timing (2:17.0)',
                  },
                  {
                    id: 'beat-timed',
                    label: 'Beat-Timed',
                    title: 'Beat-aligned cuts locked to 80 / 120 BPM OST (2:16.5)',
                  },
                ] as const
              ).map((option) => {
                const active = cutVersion === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleSwitchCutVersion(option.id)}
                    aria-pressed={active}
                    title={option.title}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#2dd4bf] text-[#050505]'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Film score mode"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800/90 bg-[#050505] p-0.5 shrink-0"
            >
              <Music className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
              {(
                [
                  {
                    id: 'dynamic',
                    label: 'Dynamic',
                    title:
                      cutVersion === 'beat-timed'
                        ? 'Somber Dark until flashlight click (1:52.5), then Katana Synthwave (default)'
                        : 'Somber Dark until flashlight click (1:53.3), then Katana Synthwave (default)',
                  },
                  { id: 'somber-dark', label: 'Somber', title: 'Somber Dark 80 BPM score' },
                  { id: 'synthwave', label: 'Synthwave', title: 'Katana Synthwave 120 BPM score' },
                  { id: 'off', label: 'Off', title: 'Ambience and foley only' },
                ] as const
              ).map((option) => {
                const active = scoreMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setScoreMode(option.id)}
                    aria-pressed={active}
                    title={option.title}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#2dd4bf] text-[#050505]'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scene Brightness Calibration */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBrightnessPct(DEFAULT_FILM_BRIGHTNESS_PCT)}
              title={`Reset scene brightness to ${DEFAULT_FILM_BRIGHTNESS_PCT}%`}
              aria-label={`Reset scene brightness to ${DEFAULT_FILM_BRIGHTNESS_PCT}%`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#12151a] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sun className="h-3.5 w-3.5 text-[#f59e0b]" aria-hidden="true" />
              <span>Light</span>
              <span className="font-mono tabular-nums text-[11px] text-[#2dd4bf] w-8 text-right">
                {brightnessPct}%
              </span>
            </button>

            <input
              type="range"
              aria-label="Scene brightness"
              min={0}
              max={100}
              step={1}
              value={brightnessPct}
              onChange={(e) => setBrightnessPct(Number(e.target.value))}
              className="w-24 accent-[#2dd4bf] cursor-pointer"
            />
          </div>

          {/* Split-Compare Segmented Toggle & Fullscreen */}
          <div className="flex items-center gap-2 shrink-0">
            {!isFullscreen && (
              <div
                role="group"
                aria-label="Storyboard split-compare mode"
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800/90 bg-[#050505] p-0.5"
              >
                {(
                  [
                    { id: 'live', label: 'Live 3D', icon: Eye },
                    { id: 'side-by-side', label: 'Side-by-Side', icon: Columns2 },
                    { id: 'overlay', label: 'Overlay Blend', icon: Layers },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = splitMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setSplitMode(mode.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#2dd4bf] text-[#050505]'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            )}

            {!isFullscreen && splitMode === 'overlay' && (
              <div className="flex items-center gap-1.5">
                <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                  {Math.round(overlayOpacity * 100)}%
                </span>
                <input
                  type="range"
                  aria-label="Overlay blend opacity"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="w-16 accent-[#2dd4bf] cursor-pointer"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleOpenMp4Export}
              title="Export full 2:17 film as 2520×1080 24 fps MP4"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#12151a] px-2.5 py-1.5 text-xs font-medium text-zinc-100 hover:border-[#2dd4bf] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Film className="h-3.5 w-3.5 text-[#2dd4bf]" aria-hidden="true" />
              Export 1080p MP4
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-pressed={isFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen player'}
              title={isFullscreen ? 'Exit fullscreen (F / Esc)' : 'Fullscreen player (F)'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isFullscreen
                  ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                  : 'border-zinc-800 bg-[#12151a] text-zinc-200 hover:border-zinc-700'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isFullscreen ? 'Exit' : 'Fullscreen'}
            </button>
          </div>
        </div>

        {/* 20-Shot Film Strip */}
        <div
          role="list"
          aria-label="Film shot sequence"
          className="flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {cutShots.map((shot) => {
            const built = isShotBuilt(shot.code);
            const active = shot.code === activeShot.code;
            return (
              <button
                key={shot.id}
                type="button"
                role="listitem"
                disabled={!built}
                onClick={() => handleSelectShot(shot)}
                title={
                  built
                    ? `Shot ${shot.code}: ${shot.title} (${shot.timecode})`
                    : `Shot ${shot.code}: ${shot.title} — Queued`
                }
                aria-current={active ? 'step' : undefined}
                className={`rounded-md border px-2.5 py-1 font-mono tabular-nums text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  !built
                    ? 'border-zinc-800/50 bg-[#07090c] text-zinc-600 cursor-not-allowed'
                    : active
                      ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4] cursor-pointer'
                      : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700 cursor-pointer'
                }`}
              >
                {shot.code}
              </button>
            );
          })}
        </div>
      </div>

      <ExportMp4Modal
        open={mp4ModalOpen}
        brightnessPct={brightnessPct}
        audioVolume={volume}
        isMuted={isMuted}
        scoreMode={scoreMode}
        cutVersion={cutVersion}
        onClose={() => setMp4ModalOpen(false)}
      />
    </section>
  );
}
