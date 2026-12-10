import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Camera, PanelRightClose, PanelRightOpen, UserCheck } from 'lucide-react';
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
  ENV_CAMERA_PRESETS,
  ENV_STAGES,
  EnvCameraPresetId,
  EnvStageId,
  EvanPoseId,
} from '../three/types';

type EnvInspectorTab = 'modules' | 'scene';
type EnvLightingMode = 'studio-inspect' | 'night-ambient';

export interface EnvironmentWorkshopProps {
  onRegisterExport?: (fn: (() => void) | null) => void;
  onExportStatusChange?: (label: string | null) => void;
}

const _targetCamPos = new THREE.Vector3();
const _targetCamLook = new THREE.Vector3();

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

/**
 * Low-key urban night reflection probe so wet asphalt and puddles catch moody
 * slate, amber, and teal specular accents instead of blowing out to white.
 */
function createUrbanNightEnvScene(): THREE.Scene {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#090e15');

  const skyCard = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 28),
    new THREE.MeshBasicMaterial({ color: '#3b4e64', side: THREE.DoubleSide }),
  );
  skyCard.position.set(0, 8, 0);
  skyCard.rotation.x = Math.PI / 2;
  envScene.add(skyCard);

  const cloudGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 22),
    new THREE.MeshBasicMaterial({ color: '#566d87', side: THREE.DoubleSide }),
  );
  cloudGlow.position.set(-0.5, 7.6, 0);
  cloudGlow.rotation.x = Math.PI / 2;
  envScene.add(cloudGlow);

  const warmHorizon = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 3.2),
    new THREE.MeshBasicMaterial({ color: '#8f5824', side: THREE.DoubleSide }),
  );
  warmHorizon.position.set(8, 3.5, -5);
  warmHorizon.lookAt(0, 0, 0);
  envScene.add(warmHorizon);

  const coolHorizon = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 3.6),
    new THREE.MeshBasicMaterial({ color: '#24525c', side: THREE.DoubleSide }),
  );
  coolHorizon.position.set(-8, 3, 6);
  coolHorizon.lookAt(0, 0, 0);
  envScene.add(coolHorizon);

  return envScene;
}

export function EnvironmentWorkshop({
  onRegisterExport,
  onExportStatusChange,
}: EnvironmentWorkshopProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [inspectorTab, setInspectorTab] = useState<EnvInspectorTab>('modules');
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);
  const [activeStage, setActiveStage] = useState<EnvStageId>('props');
  const [showBig, setShowBig] = useState<boolean>(true);
  const [showMedium, setShowMedium] = useState<boolean>(true);
  const [showSmall, setShowSmall] = useState<boolean>(true);
  const [placeEvan, setPlaceEvan] = useState<boolean>(false);
  const [evanPose, setEvanPose] = useState<Extract<EvanPoseId, 'pockets' | 'walk'>>('pockets');
  const [evanAnimated, setEvanAnimated] = useState<boolean>(true);
  const [cameraPreset, setCameraPreset] = useState<EnvCameraPresetId>('birds-eye');
  const [lightingMode, setLightingMode] = useState<EnvLightingMode>('studio-inspect');
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const envRootRef = useRef<THREE.Group | null>(null);
  const streetEnhancedRigRef = useRef<EnvStreetRig | null>(null);
  const buildingsRigRef = useRef<EnvBuildingsRig | null>(null);
  const subwayRigRef = useRef<EnvSubwayRig | null>(null);
  const propsWeatherRigRef = useRef<EnvPropsWeatherRig | null>(null);
  const evanRigRef = useRef<EvanCharacterRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const elapsedSecRef = useRef<number>(0);
  const exportTimerRef = useRef<number | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);

  const cameraTransitionRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(...ENV_CAMERA_PRESETS[0].position),
    target: new THREE.Vector3(...ENV_CAMERA_PRESETS[0].target),
  });

  const liveStateRef = useRef({
    showBig,
    showMedium,
    showSmall,
    placeEvan,
    evanPose,
    evanAnimated,
    lightingMode,
    wireframe,
  });

  liveStateRef.current = {
    showBig,
    showMedium,
    showSmall,
    placeEvan,
    evanPose,
    evanAnimated,
    lightingMode,
    wireframe,
  };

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
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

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
    isSoftwareGlRef.current = isSoftwareGl;
    const width = Math.max(mount.clientWidth, 320);
    const height = Math.max(mount.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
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
    sceneRef.current = scene;
    scene.background = new THREE.Color('#141b22');
    scene.fog = new THREE.FogExp2('#141b22', 0.028);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const nightEnvScene = createUrbanNightEnvScene();
    const envTex = pmremGenerator.fromScene(nightEnvScene, 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.7;
    nightEnvScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    pmremGenerator.dispose();

    const initialCam = ENV_CAMERA_PRESETS[0];
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.08, 120);
    camera.position.set(...initialCam.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.6;
    controls.maxDistance = 42.0;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.update();

    const cancelTransition = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', cancelTransition);

    // Three-point inspection lighting positioned above the street canyon so roofs don't occlude shadows
    const keyLight = new THREE.DirectionalLight('#f8e4c8', 2.2);
    keyLight.position.set(3.8, 22, -10);
    keyLight.target.position.set(-2.0, 2.5, 2);
    scene.add(keyLight.target);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 65;
    const d = 24;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight('#94acc4', '#1d2630', 1.35);
    scene.add(hemiLight);

    // Subtle opposing bounce so the Left (-X facing) row reveals brick relief and fire escapes
    const crossFillLight = new THREE.DirectionalLight('#8da4be', 0.85);
    crossFillLight.position.set(-3.4, 18, -8);
    crossFillLight.target.position.set(2.5, 3.0, 3);
    scene.add(crossFillLight.target);
    scene.add(crossFillLight);

    const rimLight = new THREE.DirectionalLight('#5eead4', 0.85);
    rimLight.position.set(-3.2, 18, 16);
    scene.add(rimLight);

    // Environment root
    const envRoot = new THREE.Group();
    envRoot.name = 'SubwayCall_EnvironmentRoot';
    envRootRef.current = envRoot;
    scene.add(envRoot);

    const streetEnhancedRig = createEnvStreetEnhanced();
    streetEnhancedRigRef.current = streetEnhancedRig;
    envRoot.add(streetEnhancedRig.group);

    const buildingsRig = createEnvBuildings();
    buildingsRigRef.current = buildingsRig;
    envRoot.add(buildingsRig.group);

    const subwayRig = createEnvSubway();
    subwayRigRef.current = subwayRig;
    envRoot.add(subwayRig.group);

    const propsWeatherRig = createEnvPropsWeather();
    propsWeatherRigRef.current = propsWeatherRig;
    envRoot.add(propsWeatherRig.group);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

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

    const applyLighting = (mode: EnvLightingMode) => {
      if (mode === 'night-ambient') {
        if (scene.background instanceof THREE.Color) scene.background.set('#080d14');
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set('#080d14');
          scene.fog.density = 0.028;
        }
        scene.environmentIntensity = 0.56;
        keyLight.color.set('#f59e0b');
        keyLight.intensity = 1.45;
        crossFillLight.color.set('#4c6a88');
        crossFillLight.intensity = 0.42;
        hemiLight.color.set('#374b63');
        hemiLight.groundColor.set('#080c12');
        hemiLight.intensity = 0.68;
        rimLight.color.set('#2dd4bf');
        rimLight.intensity = 0.38;
      } else {
        if (scene.background instanceof THREE.Color) scene.background.set('#141b22');
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set('#141b22');
          scene.fog.density = 0.017;
        }
        scene.environmentIntensity = 0.82;
        keyLight.color.set('#f6eadb');
        keyLight.intensity = 2.1;
        crossFillLight.color.set('#96adc4');
        crossFillLight.intensity = 0.92;
        hemiLight.color.set('#9ab0c8');
        hemiLight.groundColor.set('#1f2833');
        hemiLight.intensity = 1.38;
        rimLight.color.set('#94a3b8');
        rimLight.intensity = 0.65;
      }
    };

    const stepScene = (delta: number) => {
      const live = liveStateRef.current;
      applyLighting(live.lightingMode);

      if (streetEnhancedRigRef.current) {
        streetEnhancedRigRef.current.bigGroup.visible = live.showBig;
        streetEnhancedRigRef.current.mediumGroup.visible = live.showMedium;
        streetEnhancedRigRef.current.smallGroup.visible = live.showSmall;
        streetEnhancedRigRef.current.setWireframe(live.wireframe);
      }

      if (buildingsRigRef.current) {
        buildingsRigRef.current.bigGroup.visible = live.showBig;
        buildingsRigRef.current.mediumGroup.visible = live.showMedium;
        buildingsRigRef.current.smallGroup.visible = live.showSmall;
        buildingsRigRef.current.setWireframe(live.wireframe);
      }

      const advanceClock = (live.placeEvan && live.evanAnimated) || (!isSoftwareGl && live.showSmall);
      if (advanceClock) {
        elapsedSecRef.current += delta;
      }

      if (subwayRigRef.current) {
        subwayRigRef.current.bigGroup.visible = live.showBig;
        subwayRigRef.current.mediumGroup.visible = live.showMedium;
        subwayRigRef.current.smallGroup.visible = live.showSmall;
        subwayRigRef.current.setWireframe(live.wireframe);
        subwayRigRef.current.update(
          isSoftwareGl ? 0.35 : elapsedSecRef.current,
          live.lightingMode,
        );
      }

      if (propsWeatherRigRef.current) {
        propsWeatherRigRef.current.bigGroup.visible = live.showBig;
        propsWeatherRigRef.current.mediumGroup.visible = live.showMedium;
        propsWeatherRigRef.current.smallGroup.visible = live.showSmall;
        propsWeatherRigRef.current.setWireframe(live.wireframe);
        propsWeatherRigRef.current.update(
          isSoftwareGl ? 0.35 : elapsedSecRef.current,
          live.lightingMode,
        );
      }

      if (live.placeEvan) {
        if (!evanRigRef.current) {
          const evan = createEvanCharacterRig();
          evan.setActivePart('assembled');
          evan.setExpression('weary-neutral');
          evan.root.position.set(-4.65, 0, 2.1);
          evan.root.rotation.set(0, 0, 0);
          evanRigRef.current = evan;
          scene.add(evan.root);
        }
        const evan = evanRigRef.current;
        evan.root.visible = true;
        evan.setWireframe(live.wireframe);
        evan.applyPose(live.evanPose, elapsedSecRef.current, live.evanAnimated);
      } else if (evanRigRef.current) {
        evanRigRef.current.root.visible = false;
      }

      const trans = cameraTransitionRef.current;
      if (trans.active) {
        if (isSoftwareGl) {
          camera.position.copy(trans.position);
          controls.target.copy(trans.target);
          trans.active = false;
        } else {
          const lambda = 7;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, trans.position.x, lambda, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, trans.position.y, lambda, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, trans.position.z, lambda, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, trans.target.x, lambda, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, trans.target.y, lambda, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, trans.target.z, lambda, delta);
          if (
            camera.position.distanceTo(trans.position) < 0.01 &&
            controls.target.distanceTo(trans.target) < 0.01
          ) {
            camera.position.copy(trans.position);
            controls.target.copy(trans.target);
            trans.active = false;
          }
        }
      }

      controls.update();
    };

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
        const delta = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        stepScene(delta);
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (disposed) return;
          const live = liveStateRef.current;
          const needsContinuous =
            (live.placeEvan && live.evanAnimated) ||
            (!isSoftwareGl && live.showSmall) ||
            cameraTransitionRef.current.active ||
            renderDirty;
          if (needsContinuous) {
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
    controls.addEventListener('change', requestRender);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const nextW = Math.max(Math.floor(entry.contentRect.width), 280);
      const nextH = Math.max(Math.floor(entry.contentRect.height), 280);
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
      controls.removeEventListener('start', cancelTransition);
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      if (evanRigRef.current) {
        scene.remove(evanRigRef.current.root);
        evanRigRef.current.dispose();
        evanRigRef.current = null;
      }
      if (streetEnhancedRigRef.current) {
        streetEnhancedRigRef.current.dispose();
        streetEnhancedRigRef.current = null;
      }
      if (buildingsRigRef.current) {
        buildingsRigRef.current.dispose();
        buildingsRigRef.current = null;
      }
      if (subwayRigRef.current) {
        subwayRigRef.current.dispose();
        subwayRigRef.current = null;
      }
      if (propsWeatherRigRef.current) {
        propsWeatherRigRef.current.dispose();
        propsWeatherRigRef.current = null;
      }
      envRootRef.current = null;
      sceneRef.current = null;
      requestRenderRef.current = null;
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    requestRenderRef.current?.();
  }, [
    showBig,
    showMedium,
    showSmall,
    placeEvan,
    evanPose,
    evanAnimated,
    lightingMode,
    wireframe,
  ]);

  const handleSelectCameraPreset = (presetId: EnvCameraPresetId) => {
    setCameraPreset(presetId);
    const preset = ENV_CAMERA_PRESETS.find((c) => c.id === presetId) ?? ENV_CAMERA_PRESETS[0];
    _targetCamPos.set(...preset.position);
    _targetCamLook.set(...preset.target);
    cameraTransitionRef.current.position.copy(_targetCamPos);
    cameraTransitionRef.current.target.copy(_targetCamLook);
    cameraTransitionRef.current.active = true;
    requestRenderRef.current?.();
  };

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
    const envRoot = envRootRef.current;
    if (!envRoot) return;
    setExportFeedback('Exporting GLB...');
    const exporter = new GLTFExporter();
    envRoot.updateMatrixWorld(true);
    exporter.parse(
      envRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = 'subway-call-street.glb';
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(url);
          setExportFeedback('Exported GLB');
        } else {
          const json = JSON.stringify(result, null, 2);
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = 'subway-call-street.gltf';
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(url);
          setExportFeedback('Exported GLTF');
        }
      },
      (err) => {
        console.error('Environment GLTFExporter error:', err);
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

  const activeStageMeta = ENV_STAGES.find((s) => s.id === activeStage) ?? ENV_STAGES[0];

  return (
    <section
      aria-label="Subway Call 3D Environment Workshop"
      className="flex flex-col md:flex-row flex-1 w-full h-full min-h-[420px] overflow-hidden bg-[#0b0d10]"
    >
      {/* Full-Height Unobstructed 3D Viewport */}
      <div className="relative flex-1 min-w-0 min-h-0 h-full">
        <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

        {(webglUnavailable || contextLost) && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#07090c] p-8 text-center">
            <p className="font-display text-xl font-semibold text-zinc-100">
              {contextLost ? 'WebGL Context Interrupted' : 'WebGL Viewport Unavailable'}
            </p>
            <p className="mt-2 max-w-md text-sm text-zinc-400">
              {contextLost
                ? 'Waiting for graphics context recovery to resume rendering.'
                : 'Your browser could not initialize a WebGL context for the 3D environment.'}
            </p>
          </div>
        )}

        {panelCollapsed && (
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            aria-expanded={false}
            title="Show controls (H)"
            className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800/90 bg-[#0b0d10]/90 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#2dd4bf] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PanelRightOpen className="h-3.5 w-3.5 text-[#2dd4bf]" aria-hidden="true" />
            Controls
          </button>
        )}
      </div>

      {/* Slim Collapsible Right Inspector */}
      {!panelCollapsed && (
        <aside
          aria-label="Environment controls"
          className="w-full md:w-[320px] shrink-0 border-t md:border-t-0 md:border-l border-zinc-800/80 bg-[#0b0d10] flex flex-col max-h-[46vh] md:max-h-none"
        >
          {/* Inspector Tool Tabs & Collapse */}
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 px-3 py-2.5">
            <div
              role="tablist"
              aria-label="Environment tool groups"
              className="flex items-center gap-1"
            >
              {(
                [
                  { id: 'modules', label: 'Modules' },
                  { id: 'scene', label: 'Scene' },
                ] as const
              ).map((tab) => {
                const active = inspectorTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setInspectorTab(tab.id)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#2dd4bf] text-[#050505]'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setPanelCollapsed(true)}
              aria-expanded={true}
              aria-label="Hide controls"
              title="Hide controls (H)"
              className="rounded-md p-1 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
            >
              <PanelRightClose className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Quick Display & Scale Toggles */}
          <div className="flex items-center gap-1.5 border-b border-zinc-800/80 px-3 py-2">
            <button
              type="button"
              onClick={() => setPlaceEvan((prev) => !prev)}
              aria-pressed={placeEvan}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                placeEvan
                  ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                  : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Place Evan
            </button>
            <button
              type="button"
              onClick={() => setWireframe((prev) => !prev)}
              aria-pressed={wireframe}
              className={`flex-1 rounded-md border py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                wireframe
                  ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                  : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              Wireframe
            </button>
          </div>

          {/* Scrollable Tab Body */}
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
            {inspectorTab === 'modules' && (
              <>
                <div className="space-y-1.5">
                  {ENV_STAGES.map((stage) => {
                    const isSelected = activeStage === stage.id;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        disabled={!stage.built}
                        onClick={() => setActiveStage(stage.id)}
                        aria-pressed={isSelected}
                        className={`w-full flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors ${
                          !stage.built
                            ? 'border-zinc-800/60 bg-[#080a0d] text-zinc-500 cursor-not-allowed'
                            : isSelected
                              ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100 cursor-pointer'
                              : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700 cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                            0{stage.step}
                          </span>
                          <span className="truncate">{stage.label}</span>
                        </span>
                        {!stage.built && (
                          <span className="text-[10px] text-zinc-500 shrink-0">Queued</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Big / Medium / Small Layer Breakdown */}
                <div className="border-t border-zinc-800/80 pt-3 space-y-2">
                  <p className="text-xs font-medium text-zinc-300">Geometry Layers</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { label: 'Big', active: showBig, toggle: () => setShowBig((v) => !v) },
                        {
                          label: 'Medium',
                          active: showMedium,
                          toggle: () => setShowMedium((v) => !v),
                        },
                        {
                          label: 'Small',
                          active: showSmall,
                          toggle: () => setShowSmall((v) => !v),
                        },
                      ] as const
                    ).map((layer) => (
                      <button
                        key={layer.label}
                        type="button"
                        onClick={layer.toggle}
                        aria-pressed={layer.active}
                        className={`rounded-md border py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          layer.active
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-400 hover:border-zinc-700'
                        }`}
                      >
                        {layer.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="border-t border-zinc-800/80 pt-3 text-xs text-zinc-400 leading-relaxed">
                  {activeStageMeta.summary}
                </p>
              </>
            )}

            {inspectorTab === 'scene' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <Camera className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                    Camera Presets
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ENV_CAMERA_PRESETS.map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => handleSelectCameraPreset(cam.id)}
                        aria-pressed={cameraPreset === cam.id}
                        className={`rounded-md border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                          cameraPreset === cam.id
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-zinc-800/80 pt-3 space-y-2">
                  <p className="text-xs font-medium text-zinc-300">Inspection Lighting</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'studio-inspect', label: 'Studio Detail' },
                        { id: 'night-ambient', label: 'Night Pass' },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setLightingMode(mode.id)}
                        aria-pressed={lightingMode === mode.id}
                        className={`rounded-md border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          lightingMode === mode.id
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {placeEvan && (
                  <div className="border-t border-zinc-800/80 pt-3 space-y-2">
                    <p className="text-xs font-medium text-zinc-300">Evan Scale Pose</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEvanPose('pockets')}
                        aria-pressed={evanPose === 'pockets'}
                        className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          evanPose === 'pockets'
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        Stand
                      </button>
                      <button
                        type="button"
                        onClick={() => setEvanPose('walk')}
                        aria-pressed={evanPose === 'walk'}
                        className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          evanPose === 'walk'
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        Street Walk
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEvanAnimated((v) => !v)}
                      aria-pressed={evanAnimated}
                      className="w-full rounded-md border border-zinc-800 bg-[#12151a] py-1.5 text-xs font-medium text-zinc-300 hover:border-[#2dd4bf] cursor-pointer"
                    >
                      {evanAnimated ? 'Pause Motion' : 'Resume Motion'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </section>
  );
}
