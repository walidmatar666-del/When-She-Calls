import * as THREE from 'three';
import {
  buildBuildingsBigLayer,
  buildBuildingsMediumLayer,
  buildBuildingsSmallLayer,
  BuildingMaterials,
} from './envBuildingDetails';
import { createEnvBuildingTextures } from './envBuildingTextures';

export interface EnvBuildingsRig {
  group: THREE.Group;
  bigGroup: THREE.Group;
  mediumGroup: THREE.Group;
  smallGroup: THREE.Group;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

/**
 * Step 2 (Divide & Conquer): Brick Row Buildings Module
 * Frames both sides of the nocturnal street corridor with weathered NYC brownstones
 * and red/charcoal brick tenements decomposed strictly into Big -> Medium -> Small.
 * Left front facades align strictly at X = +6.8m; Right front facades align at X = -6.8m.
 */
export function createEnvBuildings(): EnvBuildingsRig {
  const group = new THREE.Group();
  group.name = 'Env_BuildingsRoot';

  const bigGroup = new THREE.Group();
  bigGroup.name = 'Env_Buildings_Big';

  const mediumGroup = new THREE.Group();
  mediumGroup.name = 'Env_Buildings_Medium';

  const smallGroup = new THREE.Group();
  smallGroup.name = 'Env_Buildings_Small';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures = createEnvBuildingTextures();

  const registerMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };
  const registerGeo = (geo: THREE.BufferGeometry): THREE.BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  const mats: BuildingMaterials = {
    matBrick: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#e8dcd8',
        map: textures.brickMap,
        roughness: 1.0,
        roughnessMap: textures.brickRoughnessMap,
        bumpMap: textures.brickBumpMap,
        bumpScale: 0.024,
        metalness: 0.04,
        flatShading: true,
      }),
    ),
    matBrownstone: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#e6d8cc',
        map: textures.brownstoneMap,
        roughness: 1.0,
        roughnessMap: textures.brownstoneRoughnessMap,
        bumpMap: textures.brownstoneBumpMap,
        bumpScale: 0.022,
        metalness: 0.04,
        flatShading: true,
      }),
    ),
    matCharcoal: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#cdd4de',
        map: textures.charcoalMap,
        roughness: 0.88,
        bumpMap: textures.charcoalBumpMap,
        bumpScale: 0.02,
        metalness: 0.06,
        flatShading: true,
      }),
    ),
    matLimestone: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#c8cdd4',
        map: textures.limestoneMap,
        bumpMap: textures.limestoneBumpMap,
        bumpScale: 0.016,
        roughness: 0.88,
        metalness: 0.04,
        flatShading: true,
      }),
    ),
    matStoopStone: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#a89a90',
        map: textures.limestoneMap,
        bumpMap: textures.limestoneBumpMap,
        bumpScale: 0.018,
        roughness: 0.86,
        metalness: 0.05,
        flatShading: true,
      }),
    ),
    matInteriorVoid: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#06080b',
        roughness: 0.96,
        metalness: 0.0,
        flatShading: true,
      }),
    ),
    matWroughtIron: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#1b2027',
        roughness: 0.44,
        metalness: 0.72,
        flatShading: true,
      }),
    ),
    matWindowSash: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#20262e',
        roughness: 0.72,
        metalness: 0.14,
        flatShading: true,
      }),
    ),
    matEntryDoor: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#2d211c',
        roughness: 0.62,
        metalness: 0.08,
        flatShading: true,
      }),
    ),
    matGlassDark: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#0b121a',
        roughness: 0.12,
        metalness: 0.48,
        flatShading: true,
      }),
    ),
    matGlassWarm: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#3a2410',
        map: textures.amberRoomMap,
        emissive: new THREE.Color('#f59e0b'),
        emissiveMap: textures.amberRoomMap,
        emissiveIntensity: 0.72,
        roughness: 0.18,
        metalness: 0.2,
        flatShading: true,
      }),
    ),
    matGlassDimAmber: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#2c1c0e',
        map: textures.amberRoomMap,
        emissive: new THREE.Color('#d97706'),
        emissiveMap: textures.amberRoomMap,
        emissiveIntensity: 0.42,
        roughness: 0.2,
        metalness: 0.24,
        flatShading: true,
      }),
    ),
    matBrass: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#a38246',
        roughness: 0.34,
        metalness: 0.82,
        flatShading: true,
      }),
    ),
    matGrimeStreak: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#181c22',
        map: textures.grimeStreakMap,
        roughness: 0.92,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        flatShading: true,
      }),
    ),
    matPosterPaper: registerMat(
      new THREE.MeshStandardMaterial({
        color: '#7a7264',
        roughness: 0.9,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        flatShading: true,
      }),
    ),
  };

  buildBuildingsBigLayer(bigGroup, registerGeo, mats);
  buildBuildingsMediumLayer(mediumGroup, registerGeo, mats);
  buildBuildingsSmallLayer(smallGroup, registerGeo, mats);

  group.add(bigGroup, mediumGroup, smallGroup);

  return {
    group,
    bigGroup,
    mediumGroup,
    smallGroup,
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
