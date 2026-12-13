import * as THREE from 'three';
import {
  buildSubwayBigStructure,
  buildSubwayMediumArchitecture,
  buildSubwaySmallDetails,
  SUBWAY_LAYOUT,
  SubwayDetailMaterials,
} from './envSubwayDetails';
import { createEnvSubwayTextures } from './envSubwayTextures';

export type SubwayLightingMode = 'studio-inspect' | 'night-ambient';

export interface EnvSubwayRig {
  group: THREE.Group;
  bigGroup: THREE.Group;
  mediumGroup: THREE.Group;
  smallGroup: THREE.Group;
  update: (elapsedSec: number, lightingMode: SubwayLightingMode, glowScale?: number) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

/**
 * Deterministic 60Hz-feel fluorescent flicker curve in [0.28..1.05]
 * combining steady ballast hum with occasional nervous sputter dips.
 */
export function evaluateFluorescentFlicker(elapsedSec: number): number {
  const hum = 0.96 + Math.sin(elapsedSec * 58.0) * 0.04;
  const cycle = elapsedSec % 4.2;
  let sputter = 1.0;
  if (cycle > 2.65 && cycle < 2.95) {
    const p = (cycle - 2.65) / 0.3;
    sputter = 0.32 + Math.abs(Math.sin(p * Math.PI * 3.5)) * 0.55;
  } else if (cycle > 3.55 && cycle < 3.68) {
    sputter = 0.42;
  }
  return THREE.MathUtils.clamp(hum * sputter, 0.25, 1.05);
}

/**
 * Step 3: Classic NYC Subway Entrance Rig
 * Seated inside ENV_STREET_BOUNDS.subwayCutout with:
 * - Big: 14-step concrete descent, cheek walls, ceiling overhang soffit & deep pitch-black void
 * - Medium: Rusted wrought-iron perimeter parapet, corner globe posts, portal crossbar,
 *           sloped wall handrails, and glazed ceramic subway tile band
 * - Small: Steel stair nosings, retro porcelain station sign blade, flickering pale-teal
 *          fluorescent overhang tube + real stairwell uplight, and step puddles
 */
export function createEnvSubway(): EnvSubwayRig {
  const group = new THREE.Group();
  group.name = 'Env_SubwayRoot';

  const bigGroup = new THREE.Group();
  bigGroup.name = 'Env_Subway_Big';

  const mediumGroup = new THREE.Group();
  mediumGroup.name = 'Env_Subway_Medium';

  const smallGroup = new THREE.Group();
  smallGroup.name = 'Env_Subway_Small';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures = createEnvSubwayTextures();

  const registerMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };
  const registerGeo = (geo: THREE.BufferGeometry): THREE.BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  const mats: SubwayDetailMaterials = {
    matConcrete: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#b4bec8',
        map: textures.concreteMap,
        bumpMap: textures.concreteBumpMap,
        bumpScale: 0.02,
        roughness: 0.86,
        metalness: 0.04,
        flatShading: true,
      }),
    ),
    matConcreteDark: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#8e98a4',
        map: textures.concreteMap,
        bumpMap: textures.concreteBumpMap,
        bumpScale: 0.022,
        roughness: 0.82,
        metalness: 0.05,
        flatShading: true,
      }),
    ),
    matVoidBlack: registerMat(
      new THREE.MeshBasicMaterial({
        color: '#020305',
      }),
    ),
    matIron: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#adb6c0',
        map: textures.ironMap,
        bumpMap: textures.ironBumpMap,
        bumpScale: 0.014,
        roughness: 0.62,
        metalness: 0.68,
        flatShading: true,
      }),
    ),
    matTile: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#d8e0de',
        map: textures.tileMap,
        bumpMap: textures.tileBumpMap,
        bumpScale: 0.016,
        roughness: 0.34,
        metalness: 0.08,
        flatShading: false,
      }),
    ),
    matSteelNosing: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#46505c',
        roughness: 0.44,
        metalness: 0.72,
        flatShading: true,
      }),
    ),
    matSignFrame: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#1b2026',
        roughness: 0.68,
        metalness: 0.55,
        flatShading: true,
      }),
    ),
    matSignFace: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: textures.signMap,
        roughness: 0.38,
        metalness: 0.1,
      }),
    ),
    matGlobeGlass: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#fff1d6',
        emissive: '#d97706',
        emissiveIntensity: 0.52,
        roughness: 0.25,
        metalness: 0.04,
      }),
    ),
    matFluorescentHousing: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#252c34',
        roughness: 0.58,
        metalness: 0.62,
        flatShading: true,
      }),
    ),
    matFluorescentTube: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#ccfbf1',
        emissive: '#5eead4',
        emissiveIntensity: 2.3,
        roughness: 0.16,
        metalness: 0.05,
      }),
    ),
    matStepWater: registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#121d28',
        roughness: 0.11,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.75,
        transparent: true,
        opacity: 0.86,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
  };

  buildSubwayBigStructure(bigGroup, registerGeo, mats);
  buildSubwayMediumArchitecture(mediumGroup, registerGeo, mats);
  buildSubwaySmallDetails(smallGroup, registerGeo, mats);

  // Real pale-teal fluorescent stairwell lights tucked into Small detail layer
  const { centerX, overhangStartZ, overhangSoffitY, topApronStartZ, postHeight } = SUBWAY_LAYOUT;

  const tubeLight = new THREE.PointLight('#5eead4', 3.8, 9.0, 2);
  tubeLight.name = 'Env_SubwayTealOverhangLight';
  tubeLight.position.set(centerX, overhangSoffitY - 0.14, overhangStartZ + 0.45);
  smallGroup.add(tubeLight);

  // Secondary pale-teal uplight bounce illuminating upper concrete treads & threshold under-hood
  const uplightBounce = new THREE.PointLight('#4fd1c5', 1.65, 6.8, 2);
  uplightBounce.name = 'Env_SubwayTealUplightBounce';
  uplightBounce.position.set(centerX, -1.05, 6.15);
  smallGroup.add(uplightBounce);

  // Subtle muted amber glow from twin corner entrance globes grazing the porcelain sign blade
  const signWarmFill = new THREE.PointLight('#f59e0b', 0.65, 4.4, 2);
  signWarmFill.name = 'Env_SubwayGlobePortalFill';
  signWarmFill.position.set(centerX, postHeight + 0.1, topApronStartZ - 0.35);
  mediumGroup.add(signWarmFill);

  group.add(bigGroup, mediumGroup, smallGroup);

  const update = (
    elapsedSec: number,
    lightingMode: SubwayLightingMode,
    glowScale = 1,
  ) => {
    const flicker = evaluateFluorescentFlicker(elapsedSec);
    const isNight = lightingMode === 'night-ambient';
    const clampedGlow = Math.max(0, Math.min(2, glowScale));

    mats.matFluorescentTube.emissiveIntensity = (isNight ? 2.85 : 2.1) * flicker * clampedGlow;
    tubeLight.intensity = (isNight ? 3.2 : 2.2) * 1.15 * flicker;
    uplightBounce.intensity = (isNight ? 1.45 : 0.9) * 1.15 * (0.65 + 0.35 * flicker);

    mats.matGlobeGlass.emissiveIntensity = isNight ? 0.68 : 0.42;
    signWarmFill.intensity = (isNight ? 0.52 : 0.32) * 1.15;
  };

  return {
    group,
    bigGroup,
    mediumGroup,
    smallGroup,
    update,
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
