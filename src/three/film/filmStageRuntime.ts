import * as THREE from 'three';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { DEFAULT_CUT_VERSION, type FilmCutVersion } from '../../data/shotList';
import { createEvanCharacterRig, EvanCharacterRig } from '../character';
import {
  createEnvBuildings,
  createEnvPropsWeather,
  createEnvStreetEnhanced,
  createEnvSubway,
  EnvBuildingsRig,
  EnvPropsWeatherRig,
  EnvStreetRig,
  EnvSubwayRig,
} from '../environment';
import {
  evaluateFilmAtTime,
  FILM_ASPECT_RATIO,
  FilmDofEval,
  FilmEvaluation,
} from './shotDirector';
import {
  createVelocityMotionBlurController,
  type VelocityMotionBlurController,
} from './velocityMotionBlur';

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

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

export interface FilmStageRuntimeOptions {
  renderer: THREE.WebGLRenderer;
  width: number;
  height: number;
  enableShadows: boolean;
  enablePostProcessing: boolean;
  shadowMapSize?: number;
  motionBlurEnabled?: boolean;
}

export interface FilmStageRuntime {
  scene: THREE.Scene;
  stageRoot: THREE.Group;
  perspCamera: THREE.PerspectiveCamera;
  applyEvaluation: (
    timeSec: number,
    brightnessPct: number,
    cutVersion?: FilmCutVersion,
  ) => FilmEvaluation;
  renderCurrent: () => void;
  applyAndRender: (
    timeSec: number,
    brightnessPct: number,
    cutVersion?: FilmCutVersion,
  ) => FilmEvaluation;
  setMotionBlurEnabled: (enabled: boolean) => void;
  resetMotionHistory: () => void;
  resize: (width: number, height: number) => void;
  compileInitial: () => void;
  dispose: () => void;
}

export function createFilmStageRuntime({
  renderer,
  width,
  height,
  enableShadows,
  enablePostProcessing,
  shadowMapSize = 1024,
  motionBlurEnabled: initialMotionBlurEnabled = true,
}: FilmStageRuntimeOptions): FilmStageRuntime {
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

  const perspCamera = new THREE.PerspectiveCamera(36, FILM_ASPECT_RATIO, 0.15, 95);
  const orthoCamera = new THREE.OrthographicCamera(
    -FILM_ASPECT_RATIO,
    FILM_ASPECT_RATIO,
    1,
    -1,
    0.1,
    60,
  );
  let activeCamera: THREE.Camera = perspCamera;

  let composer: EffectComposer | null = null;
  let renderPass: RenderPass | null = null;
  let motionBlur: VelocityMotionBlurController | null = null;
  let bokehPass: BokehPass | null = null;
  let outputPass: OutputPass | null = null;
  let motionBlurEnabled = initialMotionBlurEnabled;

  if (enablePostProcessing) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    renderPass = new RenderPass(scene, perspCamera);
    composer.addPass(renderPass);
    motionBlur = createVelocityMotionBlurController(width, height, renderer.getPixelRatio());
    composer.addPass(motionBlur.pass);
    bokehPass = new BokehPass(scene, perspCamera, {
      focus: 10.0,
      aperture: 0.00055,
      maxblur: 0.006,
    });
    composer.addPass(bokehPass);
    outputPass = new OutputPass();
    composer.addPass(outputPass);
  }

  const keyLight = new THREE.DirectionalLight('#6f87a6', 0.55);
  keyLight.target.position.set(0, 0, -5);
  scene.add(keyLight.target);
  keyLight.castShadow = enableShadows;
  keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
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
  let activeDof: FilmDofEval | null = null;
  let lastEvaluatedShotCode = '0a';
  let lastEvaluatedCutVersion: FilmCutVersion = DEFAULT_CUT_VERSION;
  let lastEvaluatedTimeSec = 0;

  const applyEvaluation = (
    timeSec: number,
    brightnessPct: number,
    cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
  ): FilmEvaluation => {
    const ev = evaluateFilmAtTime(timeSec, { brightnessPct, cutVersion });
    lastEvaluatedShotCode = ev.shot.code;
    lastEvaluatedCutVersion = cutVersion;
    lastEvaluatedTimeSec = ev.globalTimeSec;
    activeDof = ev.camera.dof?.enabled ? ev.camera.dof : null;
    if (bokehPass && activeDof) {
      bokehPass.materialBokeh.uniforms.focus.value = activeDof.focus;
      bokehPass.materialBokeh.uniforms.aperture.value = activeDof.aperture;
      bokehPass.materialBokeh.uniforms.maxblur.value = activeDof.maxblur;
    }

    _camPos.set(...ev.camera.position);
    _camTarget.set(...ev.camera.target);
    if (ev.camera.projection === 'orthographic') {
      const halfH = ev.camera.orthoHalfHeight ?? 0.98;
      const halfW = halfH * FILM_ASPECT_RATIO;
      if (
        orthoCamera.left !== -halfW ||
        orthoCamera.right !== halfW ||
        orthoCamera.top !== halfH ||
        orthoCamera.bottom !== -halfH ||
        orthoCamera.near !== ev.camera.near ||
        orthoCamera.far !== ev.camera.far
      ) {
        orthoCamera.left = -halfW;
        orthoCamera.right = halfW;
        orthoCamera.top = halfH;
        orthoCamera.bottom = -halfH;
        orthoCamera.near = ev.camera.near;
        orthoCamera.far = ev.camera.far;
        orthoCamera.updateProjectionMatrix();
      }
      orthoCamera.position.copy(_camPos);
      orthoCamera.lookAt(_camTarget);
      activeCamera = orthoCamera;
    } else {
      perspCamera.position.copy(_camPos);
      perspCamera.lookAt(_camTarget);
      if (
        perspCamera.fov !== ev.camera.fov ||
        perspCamera.near !== ev.camera.near ||
        perspCamera.far !== ev.camera.far
      ) {
        perspCamera.fov = ev.camera.fov;
        perspCamera.near = ev.camera.near;
        perspCamera.far = ev.camera.far;
        perspCamera.updateProjectionMatrix();
      }
      activeCamera = perspCamera;
    }

    if (renderPass) {
      renderPass.camera = activeCamera;
    }
    if (bokehPass) {
      bokehPass.camera = activeCamera;
    }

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

    const weatherTime = ev.weather.elapsedSec;
    subwayRig.update(
      weatherTime,
      'night-ambient',
      Math.min(1.0, Math.max(0.05, ev.lighting.subwayGlowMultiplier)),
    );
    propsWeatherRig.update(weatherTime, 'night-ambient');
    propsWeatherRig.setMistVisible(ev.weather.mistVisible);

    if (heroLampLight) {
      heroLampLight.intensity *= ev.lighting.heroLampMultiplier;
    }
    for (const light of recedingLampLights) {
      light.intensity *= ev.lighting.recedingLampMultiplier;
    }
    for (const light of subwayLights) {
      light.intensity *= ev.lighting.subwayGlowMultiplier;
    }

    const renderEvanVisible = ev.evan.visible && ev.evan.opacity > 0.002;
    evanRig.root.visible = renderEvanVisible;
    if (!renderEvanVisible) {
      lastEvanOpacity = -1;
      evanRig.setFlashlightBeam({ beamIntensity: 0, glareIntensity: 0 });
    } else {
      evanRig.root.position.set(...ev.evan.position);
      evanRig.root.rotation.set(0, ev.evan.rotationY, 0);
      if (ev.evan.facialControls) {
        evanRig.setFacialControls(ev.evan.facialControls);
        lastEvanExpression = null;
      } else if (lastEvanExpression !== ev.evan.expression) {
        evanRig.setExpression(ev.evan.expression);
        lastEvanExpression = ev.evan.expression;
      }
      if (Math.abs(lastEvanOpacity - ev.evan.opacity) > 0.001) {
        evanRig.setOpacity(ev.evan.opacity);
        lastEvanOpacity = ev.evan.opacity;
      }
      evanRig.applyPose(
        ev.evan.pose,
        ev.evan.poseTimeSec,
        ev.evan.animated,
        ev.evan.poseOverrides,
      );
      evanRig.setFlashlightBeam(ev.flashlight);
    }

    return ev;
  };

  const renderCurrent = () => {
    const blurActive =
      composer && motionBlur
        ? motionBlur.prepareAndRenderVelocity({
            renderer,
            scene,
            camera: activeCamera,
            shotCode: lastEvaluatedShotCode,
            cutVersion: lastEvaluatedCutVersion,
            timeSec: lastEvaluatedTimeSec,
            enabled: motionBlurEnabled,
          })
        : false;
    const dofActive = Boolean(activeDof?.enabled);
    if (bokehPass) {
      bokehPass.enabled = dofActive;
    }

    if (composer && (blurActive || dofActive)) {
      composer.render();
    } else {
      renderer.render(scene, activeCamera);
    }

    if (motionBlur) {
      motionBlur.captureFrameHistory({
        scene,
        camera: activeCamera,
        shotCode: lastEvaluatedShotCode,
        cutVersion: lastEvaluatedCutVersion,
        timeSec: lastEvaluatedTimeSec,
      });
    }
  };

  const applyAndRender = (
    timeSec: number,
    brightnessPct: number,
    cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
  ): FilmEvaluation => {
    const ev = applyEvaluation(timeSec, brightnessPct, cutVersion);
    renderCurrent();
    return ev;
  };

  const setMotionBlurEnabled = (enabled: boolean) => {
    motionBlurEnabled = enabled;
    if (!enabled) {
      motionBlur?.resetHistory();
    }
  };

  const resetMotionHistory = () => {
    motionBlur?.resetHistory();
  };

  const resize = (nextW: number, nextH: number) => {
    perspCamera.aspect = FILM_ASPECT_RATIO;
    perspCamera.updateProjectionMatrix();
    orthoCamera.updateProjectionMatrix();
    renderer.setSize(nextW, nextH, false);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(nextW, nextH);
    }
    motionBlur?.resize(nextW, nextH, renderer.getPixelRatio());
  };

  const compileInitial = () => {
    renderer.compile(scene, perspCamera);
  };

  const dispose = () => {
    motionBlur?.dispose();
    bokehPass?.dispose();
    outputPass?.dispose();
    composer?.dispose();
    evanRig.dispose();
    streetRig.dispose();
    buildingsRig.dispose();
    subwayRig.dispose();
    propsWeatherRig.dispose();
    envTex.dispose();
  };

  return {
    scene,
    stageRoot,
    perspCamera,
    applyEvaluation,
    renderCurrent,
    applyAndRender,
    setMotionBlurEnabled,
    resetMotionHistory,
    resize,
    compileInitial,
    dispose,
  };
}
