import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  Columns2,
  Eye,
  Layers,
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
import { SHOTS, ShotEntry, formatSecondsClock } from '../data/shotList';
import { FilmAudioEngine } from '../audio/filmAudioEngine';
import { createEvanCharacterRig, EvanCharacterRig } from '../three/character';
import {
  createEnvBuildings,
  createEnvPropsWeather,
  createEnvStreetEnhanced,
  createEnvSubway,
  EnvBuildingsRig,
  EnvPropsWeatherRig,
  EnvStreetRig,
  EnvSubwayRig,
} from '../three/environment';
import {
  collectFootstepCuesForStep,
  DEFAULT_FILM_BRIGHTNESS_PCT,
  evaluateFilmAtTime,
  getMaxBuiltEndSec,
  isShotBuilt,
} from '../three/film/shotDirector';

export type SplitCompareMode = 'live' | 'side-by-side' | 'overlay';

export interface FilmPlayerProps {
  onRegisterExport?: (fn: (() => void) | null) => void;
  onExportStatusChange?: (label: string | null) => void;
}

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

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

function createNightReflectionProbeScene(): THREE.Scene {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#06090e');

  const skyCard = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 28),
    new THREE.MeshBasicMaterial({ color: '#273547', side: THREE.DoubleSide }),
  );
  skyCard.position.set(0, 8, 0);
  skyCard.rotation.x = Math.PI / 2;
  envScene.add(skyCard);

  const warmHorizon = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 3.2),
    new THREE.MeshBasicMaterial({ color: '#8f5824', side: THREE.DoubleSide }),
  );
  warmHorizon.position.set(8, 3.5, -5);
  warmHorizon.lookAt(0, 0, 0);
  envScene.add(warmHorizon);

  return envScene;
}

function formatClockTenths(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export function FilmPlayer({ onRegisterExport, onExportStatusChange }: FilmPlayerProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<FilmAudioEngine | null>(null);

  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loopShot, setLoopShot] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.72);
  const [splitMode, setSplitMode] = useState<SplitCompareMode>('side-by-side');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.45);
  const [useDofPlate, setUseDofPlate] = useState<boolean>(false);
  const [brightnessPct, setBrightnessPct] = useState<number>(DEFAULT_FILM_BRIGHTNESS_PCT);
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);
  const [storyboardFailed, setStoryboardFailed] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const stageRootRef = useRef<THREE.Group | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const exportTimerRef = useRef<number | null>(null);

  const playheadRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const loopShotRef = useRef<boolean>(false);
  const brightnessRef = useRef<number>(DEFAULT_FILM_BRIGHTNESS_PCT);
  const prevAudioShotCodeRef = useRef<string>('0a');
  const prevAudioLocalTRef = useRef<number>(0);

  playheadRef.current = playheadSec;
  isPlayingRef.current = isPlaying;
  loopShotRef.current = loopShot;
  brightnessRef.current = brightnessPct;

  const currentEval = evaluateFilmAtTime(playheadSec, { brightnessPct });
  const activeShot: ShotEntry = currentEval.shot;
  const maxBuiltEndSec = getMaxBuiltEndSec();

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

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        const current = playheadRef.current;
        if (!loopShotRef.current && current >= maxBuiltEndSec - 0.02) {
          playheadRef.current = 0;
          setPlayheadSec(0);
        }
        const startEval = evaluateFilmAtTime(playheadRef.current);
        prevAudioShotCodeRef.current = startEval.shot.code;
        prevAudioLocalTRef.current = startEval.localTimeSec;
        audioRef.current?.setPlaying(true);
      } else {
        audioRef.current?.setPlaying(false);
      }
      return next;
    });
  }, [maxBuiltEndSec]);

  // Keyboard shortcuts: Space (Play/Pause), H (Collapse/Expand Director Drawer)
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'h' || event.key === 'H') {
        setPanelCollapsed((prev) => !prev);
      } else if (event.code === 'Space') {
        event.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [togglePlay]);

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

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040609');
    scene.fog = new THREE.FogExp2('#040609', 0.038);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const probeScene = createNightReflectionProbeScene();
    const envTex = pmremGenerator.fromScene(probeScene, 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.34;
    probeScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.15, 95);

    const keyLight = new THREE.DirectionalLight('#6f87a6', 0.55);
    keyLight.target.position.set(0, 0, -5);
    scene.add(keyLight.target);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight('#1b2838', '#040608', 0.42);
    scene.add(hemiLight);

    const crossFillLight = new THREE.DirectionalLight('#364d68', 0.24);
    crossFillLight.position.set(-4, 18, -8);
    crossFillLight.target.position.set(2, 2, -4);
    scene.add(crossFillLight.target);
    scene.add(crossFillLight);

    const rimLight = new THREE.DirectionalLight('#416178', 0.2);
    rimLight.position.set(3, 16, 12);
    scene.add(rimLight);

    const stageRoot = new THREE.Group();
    stageRoot.name = 'SubwayCall_FilmStage';
    stageRootRef.current = stageRoot;
    scene.add(stageRoot);

    const streetRig: EnvStreetRig = createEnvStreetEnhanced();
    const buildingsRig: EnvBuildingsRig = createEnvBuildings();
    const subwayRig: EnvSubwayRig = createEnvSubway();
    const propsWeatherRig: EnvPropsWeatherRig = createEnvPropsWeather();
    const evanRig: EvanCharacterRig = createEvanCharacterRig();
    evanRig.setActivePart('assembled');
    evanRig.root.visible = false;

    stageRoot.add(
      streetRig.group,
      buildingsRig.group,
      subwayRig.group,
      propsWeatherRig.group,
      evanRig.root,
    );

    // Cache practical lights for per-shot exposure multipliers without altering environment modules
    let heroLampLight: THREE.PointLight | null = null;
    const recedingLampLights: THREE.PointLight[] = [];
    const subwayLights: THREE.PointLight[] = [];

    propsWeatherRig.group.traverse((obj) => {
      if (obj instanceof THREE.PointLight) {
        if (obj.name === 'Env_HeroStreetlampLight') {
          heroLampLight = obj;
        } else if (obj.name.startsWith('Env_RecedingStreetlampLight_')) {
          recedingLampLights.push(obj);
        }
      }
    });
    subwayRig.group.traverse((obj) => {
      if (obj instanceof THREE.PointLight) {
        subwayLights.push(obj);
      }
    });

    let lastEvanExpression: string | null = null;
    let lastEvanOpacity = -1;

    const applyEvaluation = (t: number) => {
      const ev = evaluateFilmAtTime(t, { brightnessPct: brightnessRef.current });

      // Camera
      _camPos.set(...ev.camera.position);
      _camTarget.set(...ev.camera.target);
      camera.position.copy(_camPos);
      camera.lookAt(_camTarget);
      if (
        camera.fov !== ev.camera.fov ||
        camera.near !== ev.camera.near ||
        camera.far !== ev.camera.far
      ) {
        camera.fov = ev.camera.fov;
        camera.near = ev.camera.near;
        camera.far = ev.camera.far;
        camera.updateProjectionMatrix();
      }

      // Scene Lighting & Fog
      if (scene.background instanceof THREE.Color) {
        scene.background.set(ev.lighting.backgroundHex);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(ev.lighting.fogHex);
        scene.fog.density = ev.lighting.fogDensity;
      }
      renderer.toneMappingExposure = ev.lighting.exposure;
      scene.environmentIntensity = ev.lighting.envIntensity;

      keyLight.color.set(ev.lighting.keyColor);
      keyLight.intensity = ev.lighting.keyIntensity;
      keyLight.position.set(...ev.lighting.keyPosition);
      hemiLight.color.set(ev.lighting.hemiSky);
      hemiLight.groundColor.set(ev.lighting.hemiGround);
      hemiLight.intensity = ev.lighting.hemiIntensity;
      crossFillLight.color.set(ev.lighting.crossFillColor);
      crossFillLight.intensity = ev.lighting.crossFillIntensity;
      rimLight.color.set(ev.lighting.rimColor);
      rimLight.intensity = ev.lighting.rimIntensity;

      // Environment Rigs & Weather
      const weatherTime = ev.weather.elapsedSec;
      subwayRig.update(weatherTime, 'night-ambient');
      propsWeatherRig.update(weatherTime, 'night-ambient');

      if (heroLampLight) {
        heroLampLight.intensity *= ev.lighting.heroLampMultiplier;
      }
      for (const light of recedingLampLights) {
        light.intensity *= ev.lighting.recedingLampMultiplier;
      }
      for (const light of subwayLights) {
        light.intensity *= ev.lighting.subwayGlowMultiplier;
      }

      // Evan visibility, mist emergence opacity & pose
      const renderEvanVisible = ev.evan.visible && ev.evan.opacity > 0.002;
      evanRig.root.visible = renderEvanVisible;
      if (!renderEvanVisible) {
        lastEvanOpacity = -1;
      } else {
        evanRig.root.position.set(...ev.evan.position);
        evanRig.root.rotation.set(0, ev.evan.rotationY, 0);
        if (lastEvanExpression !== ev.evan.expression) {
          evanRig.setExpression(ev.evan.expression);
          lastEvanExpression = ev.evan.expression;
        }
        if (Math.abs(lastEvanOpacity - ev.evan.opacity) > 0.001) {
          evanRig.setOpacity(ev.evan.opacity);
          lastEvanOpacity = ev.evan.opacity;
        }
        evanRig.applyPose(ev.evan.pose, ev.localTimeSec, ev.evan.animated);
      }
    };

    applyEvaluation(playheadRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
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
          const prevT = playheadRef.current;
          const active = evaluateFilmAtTime(prevT).shot;
          let nextT = prevT + delta;

          if (loopShotRef.current) {
            if (nextT >= active.endSec) {
              nextT = active.startSec + ((nextT - active.startSec) % active.durationSec);
            }
          } else if (nextT >= maxBuiltEndSec) {
            nextT = maxBuiltEndSec;
            isPlayingRef.current = false;
            setIsPlaying(false);
            audioRef.current?.setPlaying(false);
          }

          const nextEval = evaluateFilmAtTime(nextT);
          const cues = collectFootstepCuesForStep(
            prevAudioShotCodeRef.current,
            prevAudioLocalTRef.current,
            nextEval.shot.code,
            nextEval.localTimeSec,
          );
          for (const cue of cues) {
            audioRef.current?.triggerWetFootstep(cue.gain, cue.pan);
          }
          prevAudioShotCodeRef.current = nextEval.shot.code;
          prevAudioLocalTRef.current = nextEval.localTimeSec;

          playheadRef.current = nextT;
          setPlayheadSec(nextT);
        }

        applyEvaluation(playheadRef.current);
        renderer.render(scene, camera);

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
      const nextH = Math.max(Math.floor(entry.contentRect.height), 200);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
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

      evanRig.dispose();
      streetRig.dispose();
      buildingsRig.dispose();
      subwayRig.dispose();
      propsWeatherRig.dispose();
      stageRootRef.current = null;
      requestRenderRef.current = null;
      envTex.dispose();
      renderer.dispose();
    };
  }, [maxBuiltEndSec]);

  useEffect(() => {
    requestRenderRef.current?.();
  }, [playheadSec, isPlaying, splitMode, brightnessPct]);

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

  const handleSelectShot = (shot: ShotEntry) => {
    if (!isShotBuilt(shot.code)) return;
    playheadRef.current = shot.startSec;
    prevAudioShotCodeRef.current = shot.code;
    prevAudioLocalTRef.current = 0;
    setPlayheadSec(shot.startSec);
    requestRenderRef.current?.();
  };

  const handleScrub = (nextSec: number) => {
    const scrubEval = evaluateFilmAtTime(nextSec);
    playheadRef.current = nextSec;
    prevAudioShotCodeRef.current = scrubEval.shot.code;
    prevAudioLocalTRef.current = scrubEval.localTimeSec;
    setPlayheadSec(nextSec);
    requestRenderRef.current?.();
  };

  const handleResetShot = () => {
    playheadRef.current = activeShot.startSec;
    prevAudioShotCodeRef.current = activeShot.code;
    prevAudioLocalTRef.current = 0;
    setPlayheadSec(activeShot.startSec);
    requestRenderRef.current?.();
  };

  return (
    <section
      aria-label="Subway Call Film Player"
      className="flex flex-1 flex-col min-h-0 w-full h-full overflow-hidden bg-[#050505]"
    >
      {/* Main Cinema Area + Collapsible Director Notes */}
      <div className="flex flex-1 min-h-0 flex-col md:flex-row">
        {/* Cinema Viewport + Storyboard Split-Compare */}
        <div className="relative flex flex-1 min-w-0 min-h-0 bg-[#050505]">
          <div className="relative flex-1 min-w-0 min-h-0">
            <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

            {splitMode === 'overlay' && !storyboardFailed && (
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

          {splitMode === 'side-by-side' && (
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

          {panelCollapsed && (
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
        {!panelCollapsed && (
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
      <div className="shrink-0 border-t border-zinc-800/80 bg-[#0b0d10] px-4 py-2.5 space-y-2">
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
              {formatClockTenths(playheadSec)} / {formatSecondsClock(maxBuiltEndSec)}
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

          {/* Split-Compare Segmented Toggle */}
          <div className="flex items-center gap-2 shrink-0">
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

            {splitMode === 'overlay' && (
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
          </div>
        </div>

        {/* 20-Shot Film Strip */}
        <div
          role="list"
          aria-label="Film shot sequence"
          className="flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {SHOTS.map((shot) => {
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
    </section>
  );
}
