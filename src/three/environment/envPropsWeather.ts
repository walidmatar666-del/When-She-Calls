import * as THREE from 'three';
import {
  buildCrossedRainGeometry,
  buildPropsMediumLayer,
  buildStreetlampLanternGlass,
  createCreepingMistSpecs,
  createPuddleRippleSpecs,
  createRainStreakSpecs,
  PropsWeatherDetailMaterials,
  STREETLAMP_SPECS,
} from './envPropsWeatherDetails';
import { createEnvPropsWeatherTextures } from './envPropsWeatherTextures';

export type PropsWeatherLightingMode = 'studio-inspect' | 'night-ambient';

export interface EnvPropsWeatherRig {
  group: THREE.Group;
  bigGroup: THREE.Group;
  mediumGroup: THREE.Group;
  smallGroup: THREE.Group;
  update: (elapsedSec: number, lightingMode: PropsWeatherLightingMode) => void;
  setMistVisible: (visible: boolean) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _rippleColor = new THREE.Color();

/**
 * Step 4: Props & Night Weather Module
 * - Medium: 4 NYC cast-iron streetlamps along East curb (1 hero + 3 receding),
 *           weathered NYC cast-iron fire hydrant on West curb, and 4 glossy trash bag mounds
 * - Small: Hero & receding amber streetlamp lantern glass + real decay=2 PointLight pools,
 *          960 instanced diagonal rain streaks with subway soffit shelter guard,
 *          18 creeping ground mist layers, and 27 animated concentric puddle ripple rings
 */
export function createEnvPropsWeather(): EnvPropsWeatherRig {
  const group = new THREE.Group();
  group.name = 'Env_PropsWeatherRoot';

  const bigGroup = new THREE.Group();
  bigGroup.name = 'Env_PropsWeather_Big';

  const mediumGroup = new THREE.Group();
  mediumGroup.name = 'Env_PropsWeather_Medium';

  const smallGroup = new THREE.Group();
  smallGroup.name = 'Env_PropsWeather_Small';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures = createEnvPropsWeatherTextures();

  const registerMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };
  const registerGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };

  const mats: PropsWeatherDetailMaterials = {
    matCastIron: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#b4bcc6',
        map: textures.castIronMap,
        bumpMap: textures.castIronBumpMap,
        bumpScale: 0.015,
        roughness: 0.56,
        metalness: 0.72,
        flatShading: true,
      }),
    ),
    matLampGlassHero: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe4b8',
        emissive: '#ff9d2e',
        emissiveIntensity: 2.2,
        roughness: 0.22,
        metalness: 0.05,
        transparent: true,
        opacity: 0.92,
      }),
    ),
    matLampGlassReceding: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#ffdfad',
        emissive: '#f59326',
        emissiveIntensity: 1.55,
        roughness: 0.26,
        metalness: 0.05,
        transparent: true,
        opacity: 0.9,
      }),
    ),
    matTrashBag: registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#11151b',
        roughness: 0.28,
        roughnessMap: textures.trashBagRoughnessMap,
        bumpMap: textures.trashBagBumpMap,
        bumpScale: 0.022,
        metalness: 0.06,
        clearcoat: 0.65,
        clearcoatRoughness: 0.22,
        flatShading: true,
      }),
    ),
    matHydrantRed: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#dcd2cf',
        map: textures.hydrantMap,
        bumpMap: textures.hydrantBumpMap,
        bumpScale: 0.018,
        roughness: 0.54,
        metalness: 0.24,
        flatShading: true,
      }),
    ),
    matBrassCap: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#8f7b52',
        roughness: 0.48,
        metalness: 0.68,
        flatShading: true,
      }),
    ),
  };

  // Medium: Streetlamp iron posts & brackets, fire hydrant, glossy trash bag mounds
  buildPropsMediumLayer(mediumGroup, registerGeo, mats);

  // Small: Amber glass diffusers
  buildStreetlampLanternGlass(smallGroup, registerGeo, mats);

  // Small: Hero & Receding Warm Amber Streetlamp PointLights (decay = 2 for GLTFExporter)
  let heroLampLight: THREE.PointLight | null = null;
  const recedingLampLights: THREE.PointLight[] = [];

  for (const lamp of STREETLAMP_SPECS) {
    const headX = lamp.x - 0.86;
    const light = new THREE.PointLight(
      lamp.isHero ? '#ff9624' : '#f58e20',
      lamp.isHero ? 42.0 : 19.5,
      lamp.isHero ? 15.5 : 12.0,
      2,
    );
    light.name = lamp.isHero ? 'Env_HeroStreetlampLight' : `Env_RecedingStreetlampLight_${lamp.id}`;
    light.position.set(headX, 3.92, lamp.z);
    smallGroup.add(light);
    if (lamp.isHero) {
      heroLampLight = light;
    } else {
      recedingLampLights.push(light);
    }
  }

  // Small: Diagonal Rain Streaks (InstancedMesh with soffit shelter guard)
  const rainSpecs = createRainStreakSpecs(960);
  const rainGeo = registerGeo(buildCrossedRainGeometry());
  const rainMat = registerMat(
    new THREE.MeshBasicMaterial({
      color: '#cfe2f2',
      map: textures.rainStreakMap,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const rainInstanced = new THREE.InstancedMesh(rainGeo, rainMat, rainSpecs.length);
  rainInstanced.name = 'Env_RainStreaks';
  rainInstanced.frustumCulled = false;
  smallGroup.add(rainInstanced);

  // Small: Creeping Ground Mist Cards (soft radial feathered alpha)
  const mistSpecs = createCreepingMistSpecs();
  const mistGeo = registerGeo(new THREE.PlaneGeometry(1, 1));
  mistGeo.rotateX(-Math.PI / 2);
  const mistGroup = new THREE.Group();
  mistGroup.name = 'Env_GroundMist';
  const mistEntries: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    spec: (typeof mistSpecs)[number];
  }> = [];

  for (let i = 0; i < mistSpecs.length; i++) {
    const spec = mistSpecs[i];
    const mat = registerMat(
      new THREE.MeshBasicMaterial({
        color: spec.tint,
        map: textures.mistMap,
        transparent: true,
        opacity: spec.baseOpacityNight,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(mistGeo, mat);
    mesh.name = `Env_GroundMistCard_${i}`;
    mesh.scale.set(spec.width, 1, spec.depth);
    mesh.position.set(spec.baseX, spec.baseY, spec.baseZ);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(-spec.tiltX, spec.rotY, 0);
    mesh.renderOrder = 4;
    mistGroup.add(mesh);
    mistEntries.push({ mesh, mat, spec });
  }
  smallGroup.add(mistGroup);

  // Small: Animated Concentric Puddle Ripple Rings (InstancedMesh)
  const rippleSpecs = createPuddleRippleSpecs();
  const rippleGeo = registerGeo(new THREE.PlaneGeometry(2, 2));
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = registerMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      map: textures.rippleRingMap,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const rippleInstanced = new THREE.InstancedMesh(rippleGeo, rippleMat, rippleSpecs.length);
  rippleInstanced.name = 'Env_PuddleRipples';
  rippleInstanced.frustumCulled = false;
  rippleInstanced.renderOrder = 3;
  smallGroup.add(rippleInstanced);

  const rainTiltX = -0.19; // ~11° diagonal slant forward along +Z as rain falls
  const rainTiltZ = 0.04;

  const update = (elapsedSec: number, lightingMode: PropsWeatherLightingMode) => {
    const isNight = lightingMode === 'night-ambient';

    // 1. Amber Streetlamp Pools
    mats.matLampGlassHero.emissiveIntensity = isNight ? 2.7 : 1.05;
    mats.matLampGlassReceding.emissiveIntensity = isNight ? 1.9 : 0.78;
    if (heroLampLight) {
      heroLampLight.intensity = isNight ? 42.0 : 10.5;
    }
    for (const light of recedingLampLights) {
      light.intensity = isNight ? 19.5 : 5.2;
    }

    // 2. Diagonal Falling Rain Streaks
    rainMat.opacity = isNight ? 0.44 : 0.24;
    for (let i = 0; i < rainSpecs.length; i++) {
      const s = rainSpecs[i];
      const span = s.yMax - s.yMin;
      const fallDist = (s.phase * span + elapsedSec * s.speed) % span;
      const y = s.yMax - fallDist;
      const z = s.baseZ - y * 0.19;

      _dummy.position.set(s.baseX, y, z);
      _dummy.rotation.set(rainTiltX, s.yaw, rainTiltZ);
      _dummy.scale.set(1, s.scaleY, 1);
      _dummy.updateMatrix();
      rainInstanced.setMatrixAt(i, _dummy.matrix);
    }
    rainInstanced.instanceMatrix.needsUpdate = true;
    if (!rainInstanced.boundingSphere) {
      rainInstanced.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 32);
    }

    // 3. Creeping Ground Mist Drift
    for (const entry of mistEntries) {
      const { mesh, mat, spec } = entry;
      const t = elapsedSec * spec.speed + spec.phase;
      mesh.position.set(
        spec.baseX + Math.sin(t) * spec.driftAmpX,
        spec.baseY + Math.sin(t * 0.7 + 1.1) * 0.04,
        spec.baseZ + Math.cos(t * 0.85) * spec.driftAmpZ,
      );
      const baseOp = isNight ? spec.baseOpacityNight : spec.baseOpacityStudio;
      mat.opacity = baseOp * (0.85 + 0.15 * Math.sin(t * 1.3));
    }

    // 4. Concentric Puddle Ripples
    const rippleStrength = isNight ? 0.56 : 0.38;
    for (let i = 0; i < rippleSpecs.length; i++) {
      const r = rippleSpecs[i];
      const cycle = ((elapsedSec / r.period) + r.phaseOffset) % 1;
      const radius = r.maxRadius * (0.16 + 0.84 * cycle);
      const fade = Math.sin(cycle * Math.PI);

      _dummy.position.set(r.x, r.y, r.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(radius, 1, radius);
      _dummy.updateMatrix();
      rippleInstanced.setMatrixAt(i, _dummy.matrix);

      const brightness = fade * rippleStrength;
      _rippleColor.setRGB(brightness * 0.78, brightness * 0.92, brightness);
      rippleInstanced.setColorAt(i, _rippleColor);
    }
    rippleInstanced.instanceMatrix.needsUpdate = true;
    if (rippleInstanced.instanceColor) {
      rippleInstanced.instanceColor.needsUpdate = true;
    }
    if (!rippleInstanced.boundingSphere) {
      rippleInstanced.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 28);
    }
  };

  // Initialize deterministic poses immediately for tests, GLTFExporter, and software WebGL
  update(0.35, 'studio-inspect');

  group.add(bigGroup, mediumGroup, smallGroup);

  return {
    group,
    bigGroup,
    mediumGroup,
    smallGroup,
    update,
    setMistVisible: (visible: boolean) => {
      mistGroup.visible = visible;
    },
    setWireframe: (enabled: boolean) => {
      for (const mat of materials) {
        if ('wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = enabled;
        }
      }
    },
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      textures.dispose();
    },
  };
}
