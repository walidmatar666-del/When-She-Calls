import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Layers,
  RotateCw,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import { createEvanCharacterRig, EvanCharacterRig } from '../three/evanAssembly';
import {
  CAMERA_PRESETS,
  CameraAngleId,
  EVAN_EXPRESSIONS,
  EVAN_PARTS,
  EVAN_POSES,
  EvanExpressionId,
  EvanPartId,
  EvanPoseId,
  LIGHTING_PRESETS,
  LightingPresetId,
} from '../three/evanRigTypes';

type DockTab = 'parts' | 'expressions' | 'poses' | 'look' | 'export';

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

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function CharacterWorkshop() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [activePart, setActivePart] = useState<EvanPartId>('assembled');
  const [activeExpression, setActiveExpression] = useState<EvanExpressionId>('weary-neutral');
  const [gazeDirection, setGazeDirection] = useState<number | null>(null);
  const [activePose, setActivePose] = useState<EvanPoseId>('pockets');
  const [poseAnimated, setPoseAnimated] = useState<boolean>(true);
  const [lightingId, setLightingId] = useState<LightingPresetId>('turnaround');
  const [cameraAngle, setCameraAngle] = useState<CameraAngleId>('three-quarter');
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [showBones, setShowBones] = useState<boolean>(false);
  const [turntable, setTurntable] = useState<boolean>(false);
  const [dockTab, setDockTab] = useState<DockTab>('parts');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const rigRef = useRef<EvanCharacterRig | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const elapsedSecRef = useRef<number>(0);
  const exportPoseLockRef = useRef<boolean>(false);
  const cameraTransitionRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(1.72, 1.02, 2.72),
    target: new THREE.Vector3(0, 0.74, 0.0),
  });

  const liveStateRef = useRef({
    activePart,
    activeExpression,
    gazeDirection,
    activePose,
    poseAnimated,
    lightingId,
    wireframe,
    showBones,
    turntable,
  });

  liveStateRef.current = {
    activePart,
    activeExpression,
    gazeDirection,
    activePose,
    poseAnimated,
    lightingId,
    wireframe,
    showBones,
    turntable,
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
        setDockCollapsed((prev) => !prev);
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
    const width = Math.max(mount.clientWidth, 320);
    const height = Math.max(mount.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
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
    const initialLight = LIGHTING_PRESETS[0];
    scene.background = new THREE.Color(initialLight.backgroundHex);
    scene.fog = new THREE.FogExp2(initialLight.fogHex, 0.16);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.05, 30);
    camera.position.set(1.72, 1.02, 2.72);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.74, 0.0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.22;
    controls.maxDistance = 6.0;
    controls.maxPolarAngle = Math.PI * 0.85;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 1.4;
    controls.update();

    const cancelTransition = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', cancelTransition);

    // Three-point studio lighting rig
    const keyLight = new THREE.DirectionalLight(initialLight.keyColor, initialLight.keyIntensity);
    keyLight.position.set(...initialLight.keyPosition);
    keyLight.target.position.set(0, 0.75, 0);
    scene.add(keyLight.target);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.2;
    keyLight.shadow.camera.far = 8;
    const d = 1.35;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(
      initialLight.hemiSky,
      initialLight.hemiGround,
      initialLight.hemiIntensity,
    );
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(initialLight.rimColor, initialLight.rimIntensity);
    rimLight.position.set(...initialLight.rimPosition);
    scene.add(rimLight);

    // Subtle grounded turntable base & contact shadow
    const shadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.PlaneGeometry(0.42, 0.42);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, -0.017, 0);
    scene.add(contactShadow);

    const plinthGeo = new THREE.CylinderGeometry(0.11, 0.125, 0.016, 16);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#11161c',
      roughness: 0.72,
      metalness: 0.18,
      flatShading: true,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(0, -0.025, 0);
    plinth.receiveShadow = true;
    scene.add(plinth);

    const ringGeo = new THREE.RingGeometry(0.106, 0.111, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#2dd4bf',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const plinthRing = new THREE.Mesh(ringGeo, ringMat);
    plinthRing.rotation.x = -Math.PI / 2;
    plinthRing.position.set(0, -0.0165, 0);
    scene.add(plinthRing);

    const rig = createEvanCharacterRig();
    rigRef.current = rig;
    scene.add(rig.root);

    const skeletonOverlay = rig.skeletonRig.createOverlayHelper();
    skeletonOverlay.visible = false;
    scene.add(skeletonOverlay);

    const applyLightingPreset = (id: LightingPresetId) => {
      const preset = LIGHTING_PRESETS.find((p) => p.id === id) ?? LIGHTING_PRESETS[0];
      if (scene.background instanceof THREE.Color) {
        scene.background.set(preset.backgroundHex);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(preset.fogHex);
      }
      keyLight.color.set(preset.keyColor);
      keyLight.intensity = preset.keyIntensity;
      keyLight.position.set(...preset.keyPosition);
      hemiLight.color.set(preset.hemiSky);
      hemiLight.groundColor.set(preset.hemiGround);
      hemiLight.intensity = preset.hemiIntensity;
      rimLight.color.set(preset.rimColor);
      rimLight.intensity = preset.rimIntensity;
      rimLight.position.set(...preset.rimPosition);
    };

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

    const stepScene = (delta: number) => {
      const live = liveStateRef.current;
      applyLightingPreset(live.lightingId);
      rig.setActivePart(live.activePart);
      rig.setExpression(live.activeExpression);
      rig.setGazeOverride(live.gazeDirection);
      rig.setWireframe(live.wireframe);

      const isStanding =
        live.activePart === 'assembled' || live.activePart === 'legs-boots';
      const pedestalScale = isStanding
        ? 2.65
        : live.activePart === 'torso-hoodie' ||
            live.activePart === 'arms-hands' ||
            live.activePart === 'backpack-flashlight'
          ? 1.85
          : 1.0;
      const plinthTopY = isStanding ? 0.0 : -0.017;
      plinth.position.y = plinthTopY - 0.008;
      plinthRing.position.y = plinthTopY + 0.0005;
      contactShadow.position.y = plinthTopY + 0.0002;
      plinth.scale.set(pedestalScale, 1, pedestalScale);
      plinthRing.scale.set(pedestalScale, pedestalScale, 1);
      contactShadow.scale.set(pedestalScale, pedestalScale, 1);

      if (!exportPoseLockRef.current) {
        if (live.poseAnimated) {
          elapsedSecRef.current += delta;
        }
        rig.applyPose(live.activePose, elapsedSecRef.current, live.poseAnimated);
      }

      skeletonOverlay.visible = live.showBones;
      controls.autoRotate = !isSoftwareGl && live.turntable;

      const trans = cameraTransitionRef.current;
      if (trans.active) {
        const lambda = 7;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, trans.position.x, lambda, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, trans.position.y, lambda, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, trans.position.z, lambda, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, trans.target.x, lambda, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, trans.target.y, lambda, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, trans.target.z, lambda, delta);
        if (
          camera.position.distanceTo(trans.position) < 0.002 &&
          controls.target.distanceTo(trans.target) < 0.002
        ) {
          camera.position.copy(trans.position);
          controls.target.copy(trans.target);
          trans.active = false;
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
            live.poseAnimated ||
            (!isSoftwareGl && live.turntable) ||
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

      scene.remove(skeletonOverlay);
      skeletonOverlay.dispose();
      rig.dispose();
      rigRef.current = null;
      requestRenderRef.current = null;

      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      shadowTex.dispose();
      plinthGeo.dispose();
      plinthMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  // Re-trigger render whenever UI state mutates
  useEffect(() => {
    requestRenderRef.current?.();
  }, [activePart, activeExpression, gazeDirection, activePose, poseAnimated, lightingId, wireframe, showBones, turntable]);

  const handleSelectCameraAngle = (angleId: CameraAngleId) => {
    setCameraAngle(angleId);
    const partMeta = EVAN_PARTS.find((p) => p.id === activePart) ?? EVAN_PARTS[0];
    const preset = CAMERA_PRESETS.find((c) => c.id === angleId) ?? CAMERA_PRESETS[0];
    const angleScale =
      activePart === 'assembled'
        ? 5.75
        : activePart === 'legs-boots'
          ? 2.75
          : activePart === 'arms-hands'
            ? 2.15
            : activePart === 'backpack-flashlight'
              ? 2.35
              : activePart === 'torso-hoodie'
                ? 1.95
                : 1.0;
    _targetCamLook.set(...partMeta.cameraTarget);
    _targetCamPos.set(
      partMeta.cameraTarget[0] + preset.offset[0] * angleScale,
      partMeta.cameraTarget[1] + preset.offset[1] * angleScale,
      partMeta.cameraTarget[2] + preset.offset[2] * angleScale,
    );
    cameraTransitionRef.current.target.copy(_targetCamLook);
    cameraTransitionRef.current.position.copy(_targetCamPos);
    cameraTransitionRef.current.active = true;
    requestRenderRef.current?.();
  };

  const handleSelectPart = (partId: EvanPartId) => {
    setActivePart(partId);
    const partMeta = EVAN_PARTS.find((p) => p.id === partId);
    if (
      partMeta &&
      (partMeta.id === 'head-shell' ||
        partMeta.id === 'eyes-brows' ||
        partMeta.id === 'hood' ||
        partMeta.id === 'torso-hoodie' ||
        partMeta.id === 'arms-hands' ||
        partMeta.id === 'legs-boots' ||
        partMeta.id === 'backpack-flashlight' ||
        partMeta.id === 'assembled')
    ) {
      _targetCamLook.set(...partMeta.cameraTarget);
      _targetCamPos.set(...partMeta.cameraPosition);
      cameraTransitionRef.current.target.copy(_targetCamLook);
      cameraTransitionRef.current.position.copy(_targetCamPos);
      cameraTransitionRef.current.active = true;
      requestRenderRef.current?.();
    }
  };

  const handleExportGlb = () => {
    const rig = rigRef.current;
    if (!rig) return;
    setExportStatus('Serializing A-Pose GLB...');
    const exporter = new GLTFExporter();
    const targetObj = rig.getExportTarget(activePart);
    const fileLabel =
      activePart === 'head-shell'
        ? 'evan-head-shell.glb'
        : activePart === 'eyes-brows'
          ? 'evan-eyes-brows.glb'
          : activePart === 'hood'
            ? 'evan-hood.glb'
            : activePart === 'torso-hoodie'
              ? 'evan-torso-hoodie.glb'
              : activePart === 'arms-hands'
                ? 'evan-arms-hands-apose.glb'
                : activePart === 'legs-boots'
                  ? 'evan-legs-boots-apose.glb'
                  : activePart === 'backpack-flashlight'
                    ? 'evan-backpack-flashlight-apose.glb'
                    : 'evan-assembled-apose.glb';

    const restoreLivePose = () => {
      exportPoseLockRef.current = false;
      const live = liveStateRef.current;
      rig.setActivePart(live.activePart);
      rig.applyPose(live.activePose, elapsedSecRef.current, live.poseAnimated);
      rig.root.updateMatrixWorld(true);
      requestRenderRef.current?.();
    };

    exportPoseLockRef.current = true;
    rig.applyPose('a-pose', 0, false);
    // Export skeleton cleanly in canonical standing A-Pose (hips y = 0.820)
    rig.skeletonRig.bones.hips.position.y = 0.820;
    rig.skeletonRig.skeleton.update();
    rig.root.updateMatrixWorld(true);

    exporter.parse(
      targetObj,
      (result) => {
        restoreLivePose();
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = fileLabel;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(url);
          setExportStatus(`Exported ${fileLabel}`);
        } else {
          const json = JSON.stringify(result, null, 2);
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = fileLabel.replace('.glb', '.gltf');
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          URL.revokeObjectURL(url);
          setExportStatus(`Exported ${fileLabel.replace('.glb', '.gltf')}`);
        }
      },
      (err) => {
        restoreLivePose();
        console.error('GLTFExporter error:', err);
        setExportStatus('GLB export failed — inspect console for details.');
      },
      { binary: true, onlyVisible: true },
    );
  };

  const activePartMeta = EVAN_PARTS.find((p) => p.id === activePart) ?? EVAN_PARTS[1];
  const activeExprMeta =
    EVAN_EXPRESSIONS.find((e) => e.id === activeExpression) ?? EVAN_EXPRESSIONS[0];

  return (
    <section
      aria-label="Evan 3D Character Workshop"
      className="relative flex-1 w-full h-full min-h-[420px] overflow-hidden bg-[#0b0d10]"
    >
      {/* Dedicated WebGL mount container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Fallback when WebGL is unavailable or lost */}
      {(webglUnavailable || contextLost) && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#07090c] p-8 text-center">
          <p className="font-display text-xl font-semibold text-zinc-100">
            {contextLost ? 'WebGL Context Interrupted' : 'WebGL Viewport Unavailable'}
          </p>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            {contextLost
              ? 'Waiting for graphics context recovery to resume rendering Evan’s Head Shell.'
              : 'Your browser could not initialize a WebGL context for the 3D character workshop.'}
          </p>
        </div>
      )}

      {/* Minimal Top-Left Spec Overlay (No sidebars, no pulsing dots, no backdrop-blur) */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="pointer-events-auto max-w-md rounded-xl border border-zinc-800/90 bg-[#0b0d10]/92 px-4 py-3">
          <p className="text-xs text-zinc-400">
            Evan Modular Rig <span aria-hidden="true">·</span>{' '}
            {activePart === 'head-shell'
              ? 'Module 1A'
              : activePart === 'eyes-brows'
                ? 'Module 1B'
                : activePart === 'hood'
                  ? 'Module 2A'
                  : activePart === 'torso-hoodie'
                    ? 'Module 2B'
                    : activePart === 'arms-hands'
                      ? 'Module 2C'
                      : activePart === 'legs-boots'
                        ? 'Module 3A'
                        : activePart === 'backpack-flashlight'
                          ? 'Module 3B'
                          : 'Assembled Modules'}{' '}
            <span aria-hidden="true">·</span> Flat-Shaded Low-Poly
          </p>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="font-display text-lg font-semibold text-zinc-100">
              {activePartMeta.label}
            </h1>
            <span className="font-mono text-xs text-[#5eead4]">
              {activePartMeta.status === 'approved'
                ? 'Approved'
                : activePartMeta.status === 'in-review'
                  ? 'In Review'
                  : 'Queued'}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-400 leading-relaxed">{activePartMeta.summary}</p>
        </div>

        <div className="pointer-events-auto hidden sm:flex items-center gap-2 rounded-xl border border-zinc-800/90 bg-[#0b0d10]/92 px-3.5 py-2 text-xs text-zinc-300">
          <span>Drag to orbit</span>
          <span aria-hidden="true">·</span>
          <span>Scroll to zoom</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-zinc-400">H toggles controls</span>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center px-4">
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          aria-expanded={!dockCollapsed}
          className="pointer-events-auto mb-2 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/90 bg-[#0b0d10]/95 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#2dd4bf] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-[#2dd4bf]" aria-hidden="true" />
              Show Controls
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-[#2dd4bf]" aria-hidden="true" />
              Hide Controls
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-[940px] rounded-2xl border border-zinc-800/95 bg-[#0b0d10]/95 p-3.5 shadow-2xl">
            {/* Dock Section Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-2.5">
              <div
                role="tablist"
                aria-label="Character workshop tool groups"
                className="flex flex-wrap items-center gap-1"
              >
                {(
                  [
                    { id: 'parts', label: 'Parts (7)', icon: Layers },
                    { id: 'expressions', label: 'Expression Queue', icon: Sparkles },
                    { id: 'poses', label: 'Poses', icon: Sliders },
                    { id: 'look', label: 'Camera & Look', icon: Sun },
                    { id: 'export', label: 'Export GLB', icon: Download },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = dockTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDockTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#2dd4bf] text-[#050505]'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBones((prev) => !prev)}
                  aria-pressed={showBones}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showBones
                      ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                      : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  Bones
                </button>
                <button
                  type="button"
                  onClick={() => setWireframe((prev) => !prev)}
                  aria-pressed={wireframe}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    wireframe
                      ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                      : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  Wireframe
                </button>
                <button
                  type="button"
                  onClick={() => setTurntable((prev) => !prev)}
                  aria-pressed={turntable}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    turntable
                      ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                      : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Turntable
                </button>
              </div>
            </div>

            {/* Active Tab Body */}
            <div className="pt-3">
              {dockTab === 'parts' && (
                <div>
                  <div className="flex flex-wrap gap-1.5">
                    {EVAN_PARTS.map((part) => {
                      const isSelected = activePart === part.id;
                      const isQueued = part.status === 'queued';
                      return (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => handleSelectPart(part.id)}
                          aria-pressed={isSelected}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isSelected
                              ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                              : isQueued
                                ? 'border-zinc-800/70 bg-[#080a0d] text-zinc-500 hover:text-zinc-300'
                                : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <span>{part.shortLabel}</span>
                          <span className="font-mono text-[10px]">
                            {part.status === 'approved'
                              ? 'APPROVED'
                              : part.status === 'in-review'
                                ? 'IN REVIEW'
                                : 'QUEUED'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2.5 text-xs text-zinc-400">
                    {activePartMeta.status === 'queued'
                      ? `${activePartMeta.label} is queued next — finish approving Eyes & Brows expressions before moving to this module.`
                      : activePartMeta.summary}
                  </p>
                </div>
              )}

              {dockTab === 'expressions' && (
                <div>
                  <div className="flex flex-wrap gap-1.5">
                    {EVAN_EXPRESSIONS.map((expr) => {
                      const isSelected = activeExpression === expr.id;
                      const isQueued = expr.status === 'queued';
                      return (
                        <button
                          key={expr.id}
                          type="button"
                          onClick={() => {
                            setActiveExpression(expr.id);
                            setGazeDirection(null);
                          }}
                          aria-pressed={isSelected}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isSelected
                              ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                              : isQueued
                                ? 'border-zinc-800/70 bg-[#080a0d] text-zinc-500 hover:text-zinc-300'
                                : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <span className="font-mono text-[11px] tabular-nums">
                            0{expr.index}
                          </span>
                          <span>{expr.label}</span>
                          {expr.status !== 'queued' && (
                            <span className="font-mono text-[10px] text-[#5eead4]">
                              {expr.status === 'approved' ? 'APPROVED' : 'IN REVIEW'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-zinc-400">
                      <span className="font-mono text-[#5eead4] mr-2">
                        {activeExprMeta.status === 'approved'
                          ? 'APPROVED'
                          : activeExprMeta.status === 'in-review'
                            ? 'IN REVIEW'
                            : 'QUEUED'}
                      </span>
                      {activeExprMeta.status === 'queued'
                        ? `${activeExprMeta.notes} (Previewing 01. Weary Neutral baseline until sculpted.)`
                        : activeExprMeta.notes}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-zinc-400 mr-1">Gaze (L/R)</span>
                      {(
                        [
                          { label: 'Auto', val: null },
                          { label: 'Left', val: -1 },
                          { label: 'Center', val: 0 },
                          { label: 'Right', val: 1 },
                        ] as const
                      ).map((preset) => {
                        const active =
                          preset.val === null
                            ? gazeDirection === null
                            : gazeDirection !== null && Math.abs(gazeDirection - preset.val) < 0.05;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setGazeDirection(preset.val)}
                            aria-pressed={active}
                            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                                : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                      <input
                        type="range"
                        aria-label="Eye horizontal gaze direction from left to right"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={
                          gazeDirection !== null
                            ? gazeDirection
                            : activeExpression === 'guarded-side-eye'
                              ? 1
                              : activeExpression === 'tense-hesitation'
                                ? -0.62
                                : activeExpression === 'quiet-dread'
                                  ? -0.35
                                  : activeExpression === 'frozen-unease'
                                    ? -0.45
                                    : 0
                        }
                        onChange={(e) => setGazeDirection(parseFloat(e.target.value))}
                        className="w-24 accent-[#2dd4bf] cursor-pointer ml-1"
                      />
                    </div>
                  </div>
                </div>
              )}

              {dockTab === 'poses' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {EVAN_POSES.map((pose) => {
                      const isSelected = activePose === pose.id;
                      return (
                        <button
                          key={pose.id}
                          type="button"
                          onClick={() => setActivePose(pose.id)}
                          aria-pressed={isSelected}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isSelected
                              ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                              : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          {pose.label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPoseAnimated((prev) => !prev)}
                    aria-pressed={poseAnimated}
                    className="rounded-lg border border-zinc-800 bg-[#12151a] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#2dd4bf] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {poseAnimated ? 'Pause Motion' : 'Resume Motion'}
                  </button>
                </div>
              )}

              {dockTab === 'look' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400 mr-1">
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      Angle:
                    </span>
                    {CAMERA_PRESETS.map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => handleSelectCameraAngle(cam.id)}
                        aria-pressed={cameraAngle === cam.id}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          cameraAngle === cam.id
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-zinc-400 mr-1">Lighting:</span>
                    {LIGHTING_PRESETS.map((light) => (
                      <button
                        key={light.id}
                        type="button"
                        onClick={() => setLightingId(light.id)}
                        aria-pressed={lightingId === light.id}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          lightingId === light.id
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {light.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {dockTab === 'export' && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-zinc-300">
                    Exports Evan automatically in a 45° <strong className="text-zinc-100">A-Pose (Bind)</strong>{' '}
                    as a standard binary <span className="font-mono">.glb</span> with weighted{' '}
                    <span className="font-mono">SkinnedMesh</span> skinning, 63-bone skeleton, and flat-shaded PBR materials.
                  </p>
                  <div className="flex items-center gap-3">
                    {exportStatus && (
                      <span className="font-mono text-xs text-[#5eead4]">{exportStatus}</span>
                    )}
                    <button
                      type="button"
                      onClick={handleExportGlb}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download GLB
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
