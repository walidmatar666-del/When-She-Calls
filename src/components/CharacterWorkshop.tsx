import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  Camera,
  ChevronDown,
  ChevronRight,
  PanelRightClose,
  PanelRightOpen,
  RotateCw,
} from 'lucide-react';
import { createEvanCharacterRig, EvanCharacterRig } from '../three/character';
import {
  CAMERA_PRESETS,
  CameraAngleId,
  EVAN_EXPRESSIONS,
  EVAN_NEUTRAL_FACIAL_CONTROLS,
  EVAN_PARTS,
  EVAN_POSES,
  EvanExpressionId,
  EvanFacialControls,
  EvanPartId,
  EvanPoseId,
  getExpressionFacialControls,
  LIGHTING_PRESETS,
  LightingPresetId,
} from '../three/types';

type InspectorTab = 'parts' | 'expressions' | 'poses' | 'look';
type FacialGroupKey = 'eyes' | 'brows' | 'mouth';

export interface CharacterWorkshopProps {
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

export function CharacterWorkshop({
  onRegisterExport,
  onExportStatusChange,
}: CharacterWorkshopProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [activePart, setActivePart] = useState<EvanPartId>('assembled');
  const [activeExpression, setActiveExpression] = useState<EvanExpressionId>('weary-neutral');
  const [facialControls, setFacialControls] = useState<EvanFacialControls>(() =>
    getExpressionFacialControls('weary-neutral'),
  );
  const [isCustomFacialBlend, setIsCustomFacialBlend] = useState<boolean>(false);
  const [gazeDirection, setGazeDirection] = useState<number | null>(null);
  const [activePose, setActivePose] = useState<EvanPoseId>('pockets');
  const [poseAnimated, setPoseAnimated] = useState<boolean>(true);
  const [lightingId, setLightingId] = useState<LightingPresetId>('turnaround');
  const [cameraAngle, setCameraAngle] = useState<CameraAngleId>('three-quarter');
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [showBones, setShowBones] = useState<boolean>(false);
  const [turntable, setTurntable] = useState<boolean>(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('parts');
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);
  const [openFacialGroups, setOpenFacialGroups] = useState<Record<FacialGroupKey, boolean>>({
    eyes: true,
    brows: false,
    mouth: false,
  });
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const rigRef = useRef<EvanCharacterRig | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const elapsedSecRef = useRef<number>(0);
  const exportPoseLockRef = useRef<boolean>(false);
  const exportTimerRef = useRef<number | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);
  const morphTransitionRef = useRef<{
    active: boolean;
    current: EvanFacialControls;
    target: EvanFacialControls;
  }>({
    active: false,
    current: getExpressionFacialControls('weary-neutral'),
    target: getExpressionFacialControls('weary-neutral'),
  });
  const cameraTransitionRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(1.85, 1.05, 3.05),
    target: new THREE.Vector3(0, 0.84, 0.0),
  });

  const liveStateRef = useRef({
    activePart,
    activeExpression,
    facialControls,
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
    facialControls,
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
    camera.position.set(1.85, 1.05, 3.05);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.84, 0.0);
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

      const mTrans = morphTransitionRef.current;
      if (mTrans.active) {
        const lambda = 14;
        const keys = Object.keys(mTrans.target) as (keyof EvanFacialControls)[];
        let maxDiff = 0;
        for (const key of keys) {
          const nextVal = THREE.MathUtils.damp(
            mTrans.current[key],
            mTrans.target[key],
            lambda,
            delta,
          );
          mTrans.current[key] = nextVal;
          maxDiff = Math.max(maxDiff, Math.abs(nextVal - mTrans.target[key]));
        }
        if (maxDiff < 0.002) {
          Object.assign(mTrans.current, mTrans.target);
          mTrans.active = false;
        }
        rig.setFacialControls(mTrans.current);
      } else {
        Object.assign(mTrans.current, live.facialControls);
        rig.setFacialControls(live.facialControls);
      }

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
            camera.position.distanceTo(trans.position) < 0.002 &&
            controls.target.distanceTo(trans.target) < 0.002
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
            live.poseAnimated ||
            (!isSoftwareGl && live.turntable) ||
            cameraTransitionRef.current.active ||
            morphTransitionRef.current.active ||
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

  useEffect(() => {
    requestRenderRef.current?.();
  }, [
    activePart,
    activeExpression,
    facialControls,
    gazeDirection,
    activePose,
    poseAnimated,
    lightingId,
    wireframe,
    showBones,
    turntable,
  ]);

  const handleSelectExpressionPreset = (exprId: EvanExpressionId) => {
    const targetControls = getExpressionFacialControls(exprId);
    setActiveExpression(exprId);
    setFacialControls(targetControls);
    setIsCustomFacialBlend(false);
    setGazeDirection(null);

    if (isSoftwareGlRef.current) {
      morphTransitionRef.current.active = false;
      Object.assign(morphTransitionRef.current.current, targetControls);
      Object.assign(morphTransitionRef.current.target, targetControls);
    } else {
      Object.assign(morphTransitionRef.current.target, targetControls);
      morphTransitionRef.current.active = true;
    }
    requestRenderRef.current?.();
  };

  const handleFacialSliderChange = (key: keyof EvanFacialControls, value: number) => {
    morphTransitionRef.current.active = false;
    setIsCustomFacialBlend(true);
    setFacialControls((prev) => {
      const next = { ...prev, [key]: value };
      Object.assign(morphTransitionRef.current.current, next);
      Object.assign(morphTransitionRef.current.target, next);
      return next;
    });
    if (key === 'gazeX') {
      setGazeDirection(value);
    }
    requestRenderRef.current?.();
  };

  const handleSelectCameraAngle = (angleId: CameraAngleId) => {
    setCameraAngle(angleId);
    const partMeta = EVAN_PARTS.find((p) => p.id === activePart) ?? EVAN_PARTS[0];
    const preset = CAMERA_PRESETS.find((c) => c.id === angleId) ?? CAMERA_PRESETS[0];
    const angleScale =
      activePart === 'assembled'
        ? 5.25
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

  const handleFocusFace = () => {
    if (activePart === 'assembled') {
      _targetCamLook.set(0, 1.48, 0.04);
      _targetCamPos.set(0.24, 1.56, 0.56);
    } else {
      const partMeta = EVAN_PARTS.find((p) => p.id === 'eyes-brows') ?? EVAN_PARTS[2];
      _targetCamLook.set(...partMeta.cameraTarget);
      _targetCamPos.set(...partMeta.cameraPosition);
    }
    cameraTransitionRef.current.target.copy(_targetCamLook);
    cameraTransitionRef.current.position.copy(_targetCamPos);
    cameraTransitionRef.current.active = true;
    requestRenderRef.current?.();
  };

  const handleSelectInspectorTab = (tabId: InspectorTab) => {
    setInspectorTab(tabId);
    if (tabId === 'expressions' && activePart === 'assembled') {
      handleFocusFace();
    } else if (
      (tabId === 'parts' || tabId === 'poses') &&
      inspectorTab === 'expressions' &&
      activePart === 'assembled'
    ) {
      const assembledMeta = EVAN_PARTS[0];
      _targetCamLook.set(...assembledMeta.cameraTarget);
      _targetCamPos.set(...assembledMeta.cameraPosition);
      cameraTransitionRef.current.target.copy(_targetCamLook);
      cameraTransitionRef.current.position.copy(_targetCamPos);
      cameraTransitionRef.current.active = true;
      requestRenderRef.current?.();
    }
  };

  const handleSelectPart = (partId: EvanPartId) => {
    setActivePart(partId);
    const partMeta = EVAN_PARTS.find((p) => p.id === partId);
    if (partMeta) {
      _targetCamLook.set(...partMeta.cameraTarget);
      _targetCamPos.set(...partMeta.cameraPosition);
      cameraTransitionRef.current.target.copy(_targetCamLook);
      cameraTransitionRef.current.position.copy(_targetCamPos);
      cameraTransitionRef.current.active = true;
      requestRenderRef.current?.();
    }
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
    const rig = rigRef.current;
    if (!rig) return;
    setExportFeedback('Exporting GLB...');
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
    rig.setFacialControls(liveStateRef.current.facialControls);
    rig.setGazeOverride(liveStateRef.current.gazeDirection);
    rig.applyPose('a-pose', 0, false);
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
          setExportFeedback('Exported GLB');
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
          setExportFeedback('Exported GLTF');
        }
      },
      (err) => {
        restoreLivePose();
        console.error('GLTFExporter error:', err);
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

  const activePartMeta = EVAN_PARTS.find((p) => p.id === activePart) ?? EVAN_PARTS[0];
  const activeExprMeta =
    EVAN_EXPRESSIONS.find((e) => e.id === activeExpression) ?? EVAN_EXPRESSIONS[0];

  const toggleFacialGroup = (groupKey: FacialGroupKey) => {
    setOpenFacialGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  return (
    <section
      aria-label="Evan 3D Character Workshop"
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
                : 'Your browser could not initialize a WebGL context for the 3D character workshop.'}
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
          aria-label="Character controls"
          className="w-full md:w-[320px] shrink-0 border-t md:border-t-0 md:border-l border-zinc-800/80 bg-[#0b0d10] flex flex-col max-h-[46vh] md:max-h-none"
        >
          {/* Inspector Tool Tabs & Collapse */}
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 px-3 py-2.5">
            <div
              role="tablist"
              aria-label="Character workshop tool groups"
              className="flex items-center gap-1"
            >
              {(
                [
                  { id: 'parts', label: 'Parts' },
                  { id: 'expressions', label: 'Face' },
                  { id: 'poses', label: 'Poses' },
                  { id: 'look', label: 'View' },
                ] as const
              ).map((tab) => {
                const active = inspectorTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectInspectorTab(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

          {/* Quick Viewport Toggles */}
          <div className="flex items-center gap-1.5 border-b border-zinc-800/80 px-3 py-2">
            <button
              type="button"
              onClick={() => setShowBones((prev) => !prev)}
              aria-pressed={showBones}
              className={`flex-1 rounded-md border py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
              className={`flex-1 rounded-md border py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
              className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md border py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                turntable
                  ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                  : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              Orbit
            </button>
          </div>

          {/* Scrollable Tab Body */}
          <div className="flex-1 overflow-y-auto px-3 py-3">
            {inspectorTab === 'parts' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5">
                  {EVAN_PARTS.map((part) => {
                    const isSelected = activePart === part.id;
                    return (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => handleSelectPart(part.id)}
                        aria-pressed={isSelected}
                        className={`rounded-md border px-2.5 py-2 text-left text-xs font-medium transition-colors truncate cursor-pointer ${
                          isSelected
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {part.shortLabel}
                      </button>
                    );
                  })}
                </div>
                <p className="border-t border-zinc-800/80 pt-3 text-xs text-zinc-400 leading-relaxed">
                  {activePartMeta.summary}
                </p>
              </div>
            )}

            {inspectorTab === 'expressions' && (
              <div className="space-y-3">
                {/* 8 Expression Presets */}
                <div className="grid grid-cols-2 gap-1.5">
                  {EVAN_EXPRESSIONS.map((expr) => {
                    const isSelected = activeExpression === expr.id && !isCustomFacialBlend;
                    return (
                      <button
                        key={expr.id}
                        type="button"
                        onClick={() => handleSelectExpressionPreset(expr.id)}
                        aria-pressed={isSelected}
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs font-medium transition-colors min-w-0 cursor-pointer ${
                          isSelected
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <span className="font-mono text-[10px] tabular-nums text-zinc-400 shrink-0">
                          0{expr.index}
                        </span>
                        <span className="truncate">{expr.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Utility & Framing Actions */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-800/80 pt-2.5">
                  <button
                    type="button"
                    onClick={handleFocusFace}
                    className="rounded-md border border-zinc-800 bg-[#12151a] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#2dd4bf] whitespace-nowrap cursor-pointer"
                  >
                    Focus Face
                  </button>
                  {activePart === 'assembled' && (
                    <button
                      type="button"
                      onClick={() => handleSelectPart('assembled')}
                      className="rounded-md border border-zinc-800 bg-[#12151a] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#2dd4bf] whitespace-nowrap cursor-pointer"
                    >
                      Full Body
                    </button>
                  )}
                  {isCustomFacialBlend && (
                    <button
                      type="button"
                      onClick={() => handleSelectExpressionPreset(activeExpression)}
                      className="rounded-md border border-zinc-700 bg-[#12151a] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-[#2dd4bf] whitespace-nowrap cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      morphTransitionRef.current.active = false;
                      setIsCustomFacialBlend(activeExpression !== 'weary-neutral');
                      setGazeDirection(null);
                      setFacialControls({ ...EVAN_NEUTRAL_FACIAL_CONTROLS });
                      Object.assign(
                        morphTransitionRef.current.current,
                        EVAN_NEUTRAL_FACIAL_CONTROLS,
                      );
                      Object.assign(
                        morphTransitionRef.current.target,
                        EVAN_NEUTRAL_FACIAL_CONTROLS,
                      );
                      requestRenderRef.current?.();
                    }}
                    className="rounded-md border border-zinc-800 bg-[#12151a] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-700 whitespace-nowrap cursor-pointer"
                  >
                    Neutral 0
                  </button>
                </div>

                {/* Horizontal Gaze Control */}
                <div className="border-t border-zinc-800/80 pt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-zinc-300">Gaze (L/R)</span>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { label: 'Auto', val: null },
                          { label: 'L', val: -1 },
                          { label: 'C', val: 0 },
                          { label: 'R', val: 1 },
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
                            onClick={() => {
                              setGazeDirection(preset.val);
                              if (preset.val !== null) {
                                handleFacialSliderChange('gazeX', preset.val);
                              } else {
                                requestRenderRef.current?.();
                              }
                            }}
                            aria-pressed={active}
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#5eead4]'
                                : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Eye horizontal gaze direction from left to right"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={gazeDirection !== null ? gazeDirection : facialControls.gazeX}
                    onChange={(e) =>
                      handleFacialSliderChange('gazeX', parseFloat(e.target.value))
                    }
                    className="w-full accent-[#2dd4bf] cursor-pointer h-1.5"
                  />
                </div>

                {/* Collapsible Facial BlendShape Accordions */}
                <div className="space-y-1">
                  {(
                    [
                      {
                        groupKey: 'eyes' as const,
                        title: 'Eyes & Lids',
                        items: [
                          { key: 'eyeWide', label: 'Eye Open', min: 0, max: 1 },
                          { key: 'eyeSquint', label: 'Squint', min: 0, max: 1 },
                          { key: 'lidDroop', label: 'Lid Droop', min: 0, max: 1 },
                          { key: 'gazeY', label: 'Gaze (D/U)', min: -1, max: 1 },
                        ],
                      },
                      {
                        groupKey: 'brows' as const,
                        title: 'Brows',
                        items: [
                          { key: 'browInnerUp', label: 'Inner Dread', min: 0, max: 1 },
                          { key: 'browFurrow', label: 'Furrow', min: 0, max: 1 },
                          { key: 'browLower', label: 'Brow Lower', min: 0, max: 1 },
                          { key: 'browAsymmetry', label: 'Brow Skew', min: -1, max: 1 },
                        ],
                      },
                      {
                        groupKey: 'mouth' as const,
                        title: 'Mouth & Jaw',
                        items: [
                          { key: 'mouthOpen', label: 'Mouth Open', min: 0, max: 1 },
                          { key: 'mouthFrown', label: 'Mouth Frown', min: 0, max: 1 },
                          { key: 'mouthPress', label: 'Lip Press', min: 0, max: 1 },
                        ],
                      },
                    ] as const
                  ).map((section) => {
                    const isOpen = openFacialGroups[section.groupKey];
                    return (
                      <div
                        key={section.groupKey}
                        className="border-t border-zinc-800/80 pt-2"
                      >
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleFacialGroup(section.groupKey)}
                          className="flex w-full items-center justify-between py-1 text-xs font-medium text-zinc-200 hover:text-white transition-colors cursor-pointer"
                        >
                          <span>{section.title}</span>
                          {isOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="mt-1.5 space-y-1.5 pb-1">
                            {section.items.map((slider) => {
                              const val = facialControls[slider.key];
                              return (
                                <label
                                  key={slider.key}
                                  className="flex items-center justify-between gap-2 text-[11px] text-zinc-300"
                                >
                                  <span className="w-20 shrink-0 truncate">{slider.label}</span>
                                  <input
                                    type="range"
                                    aria-label={`Facial blendshape ${slider.label}`}
                                    min={slider.min}
                                    max={slider.max}
                                    step={0.02}
                                    value={val}
                                    onChange={(e) =>
                                      handleFacialSliderChange(
                                        slider.key,
                                        parseFloat(e.target.value),
                                      )
                                    }
                                    className="flex-1 min-w-0 accent-[#2dd4bf] cursor-pointer h-1.5"
                                  />
                                  <span className="w-9 text-right font-mono text-[10px] tabular-nums text-zinc-400 shrink-0">
                                    {val.toFixed(2)}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {!isCustomFacialBlend && (
                  <p className="border-t border-zinc-800/80 pt-2.5 text-[11px] text-zinc-400 leading-relaxed">
                    {activeExprMeta.notes.replace(/^Approved(?:\s+baseline)?:\s*/i, '')}
                  </p>
                )}
              </div>
            )}

            {inspectorTab === 'poses' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  {EVAN_POSES.map((pose) => {
                    const isSelected = activePose === pose.id;
                    return (
                      <button
                        key={pose.id}
                        type="button"
                        onClick={() => setActivePose(pose.id)}
                        aria-pressed={isSelected}
                        className={`w-full rounded-md border px-3 py-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-zinc-100'
                            : 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <p className="text-xs font-medium">{pose.label}</p>
                        <p className="mt-0.5 text-[11px] text-zinc-400 leading-snug">
                          {pose.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-zinc-800/80 pt-3">
                  <button
                    type="button"
                    onClick={() => setPoseAnimated((prev) => !prev)}
                    aria-pressed={poseAnimated}
                    className="w-full rounded-md border border-zinc-800 bg-[#12151a] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-[#2dd4bf] transition-colors cursor-pointer"
                  >
                    {poseAnimated ? 'Pause Motion' : 'Resume Motion'}
                  </button>
                </div>
              </div>
            )}

            {inspectorTab === 'look' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <Camera className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                    Camera Angle
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CAMERA_PRESETS.map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => handleSelectCameraAngle(cam.id)}
                        aria-pressed={cameraAngle === cam.id}
                        className={`rounded-md border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          cameraAngle === cam.id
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
                  <p className="text-xs font-medium text-zinc-300">Lighting</p>
                  <div className="space-y-1.5">
                    {LIGHTING_PRESETS.map((light) => (
                      <button
                        key={light.id}
                        type="button"
                        onClick={() => setLightingId(light.id)}
                        aria-pressed={lightingId === light.id}
                        className={`w-full rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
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
              </div>
            )}
          </div>
        </aside>
      )}
    </section>
  );
}
