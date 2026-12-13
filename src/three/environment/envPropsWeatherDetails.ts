import * as THREE from 'three';
import { ENV_STREET_BOUNDS } from '../types';
import {
  buildGeometryFromBuckets,
  POTHOLE_SPECS,
  Pt3,
  pushBeveledBlock,
  pushQuad,
  pushQuadUv,
  pushTri,
  pushTriUv,
  roadSurfaceY,
  streetHash2D,
} from './envStreetDetails';

export interface StreetlampSpec {
  id: string;
  x: number;
  z: number;
  isHero: boolean;
}

export interface TrashMoundSpec {
  id: string;
  cx: number;
  cz: number;
  bagCount: number;
  seed: number;
}

export interface RippleEmitterSpec {
  x: number;
  y: number;
  z: number;
  maxRadius: number;
  period: number;
  phaseOffset: number;
}

export interface MistPlaneSpec {
  baseX: number;
  baseY: number;
  baseZ: number;
  width: number;
  depth: number;
  rotY: number;
  tiltX: number;
  driftAmpX: number;
  driftAmpZ: number;
  speed: number;
  phase: number;
  baseOpacityNight: number;
  baseOpacityStudio: number;
  tint: string;
}

export interface RainStreakSpec {
  baseX: number;
  baseZ: number;
  yMin: number;
  yMax: number;
  phase: number;
  speed: number;
  scaleY: number;
  yaw: number;
}

/**
 * 1 Hero foreground amber streetlamp + 3 receding amber streetlamps down the East curb.
 * Seated 14cm inside the East curb top edge (x = +3.58) with luminaire arms reaching over the roadway.
 */
export const STREETLAMP_SPECS: readonly StreetlampSpec[] = [
  { id: 'HeroLamp_ForegroundEast', x: 3.72, z: -5.2, isHero: true },
  { id: 'Lamp_SouthEast', x: 3.72, z: -15.2, isHero: false },
  { id: 'Lamp_MidNorthEast', x: 3.72, z: 4.8, isHero: false },
  { id: 'Lamp_FarNorthEast', x: 3.72, z: 14.2, isHero: false },
];

/**
 * NYC cast-iron fire hydrant seated cleanly on the West curb apron,
 * clear of Evan's walk lane (x = -4.65), brownstone stoops, and the 2.4m subway cutout.
 */
export const HYDRANT_SPEC = {
  id: 'WestCurb_FireHydrant',
  x: -3.76,
  z: -1.9,
} as const;

/**
 * Glossy black garbage bag mounds tucked beside the hero lamp base, East mid lamp,
 * and brownstone/tenement facade pockets without obstructing pedestrian lanes.
 */
export const TRASH_MOUND_SPECS: readonly TrashMoundSpec[] = [
  { id: 'TrashMound_HeroLamp', cx: 4.12, cz: -4.64, bagCount: 4, seed: 11.3 },
  { id: 'TrashMound_EastMidLamp', cx: 4.1, cz: 5.36, bagCount: 3, seed: 23.7 },
  { id: 'TrashMound_WestBrownstone', cx: -6.22, cz: -10.4, bagCount: 3, seed: 37.1 },
  { id: 'TrashMound_WestNorthWall', cx: -6.28, cz: 11.8, bagCount: 3, seed: 51.9 },
];

export interface PropsWeatherDetailMaterials {
  matCastIron: THREE.MeshStandardMaterial;
  matLampGlassHero: THREE.MeshStandardMaterial;
  matLampGlassReceding: THREE.MeshStandardMaterial;
  matTrashBag: THREE.MeshPhysicalMaterial;
  matHydrantRed: THREE.MeshStandardMaterial;
  matBrassCap: THREE.MeshStandardMaterial;
}

function pushOctagonalFrustum(
  posBucket: number[],
  uvBucket: number[],
  cx: number,
  cz: number,
  y0: number,
  y1: number,
  r0: number,
  r1: number,
  sides = 8,
  capBottom = false,
  capTop = false,
): void {
  const ring0: Pt3[] = [];
  const ring1: Pt3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ring0.push([cx + c * r0, y0, cz + s * r0]);
    ring1.push([cx + c * r1, y1, cz + s * r1]);
  }
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    const u0 = i / sides;
    const u1 = (i + 1) / sides;
    pushQuad(posBucket, ring0[i], ring0[next], ring1[next], ring1[i]);
    pushQuadUv(uvBucket, [u0, y0 * 0.5], [u1, y0 * 0.5], [u1, y1 * 0.5], [u0, y1 * 0.5]);
  }
  if (capBottom) {
    const center: Pt3 = [cx, y0, cz];
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      pushTri(posBucket, center, ring0[next], ring0[i]);
      pushTriUv(uvBucket, [0.5, 0.5], [0.2, 0.5], [0.8, 0.5]);
    }
  }
  if (capTop) {
    const center: Pt3 = [cx, y1, cz];
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      pushTri(posBucket, center, ring1[i], ring1[next]);
      pushTriUv(uvBucket, [0.5, 0.5], [0.8, 0.5], [0.2, 0.5]);
    }
  }
}

function pushHorizontalCylinder(
  posBucket: number[],
  uvBucket: number[],
  x0: number,
  x1: number,
  cy: number,
  cz: number,
  r: number,
  sides = 6,
): void {
  const ringA: Pt3[] = [];
  const ringB: Pt3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const dy = Math.sin(a) * r;
    const dz = Math.cos(a) * r;
    ringA.push([x0, cy + dy, cz + dz]);
    ringB.push([x1, cy + dy, cz + dz]);
  }
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushQuad(posBucket, ringA[i], ringB[i], ringB[next], ringA[next]);
    pushQuadUv(uvBucket, [0, i / sides], [0.5, i / sides], [0.5, (i + 1) / sides], [0, (i + 1) / sides]);
  }
  const cA: Pt3 = [x0, cy, cz];
  const cB: Pt3 = [x1, cy, cz];
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushTri(posBucket, cA, ringA[next], ringA[i]);
    pushTriUv(uvBucket, [0.5, 0.5], [0.2, 0.5], [0.8, 0.5]);
    pushTri(posBucket, cB, ringB[i], ringB[next]);
    pushTriUv(uvBucket, [0.5, 0.5], [0.8, 0.5], [0.2, 0.5]);
  }
}

function pushZCylinder(
  posBucket: number[],
  uvBucket: number[],
  cx: number,
  cy: number,
  z0: number,
  z1: number,
  r: number,
  sides = 6,
): void {
  const ringA: Pt3[] = [];
  const ringB: Pt3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    ringA.push([cx + dx, cy + dy, z0]);
    ringB.push([cx + dx, cy + dy, z1]);
  }
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushQuad(posBucket, ringA[i], ringA[next], ringB[next], ringB[i]);
    pushQuadUv(uvBucket, [0, i / sides], [0, (i + 1) / sides], [0.5, (i + 1) / sides], [0.5, i / sides]);
  }
  const cA: Pt3 = [cx, cy, z0];
  const cB: Pt3 = [cx, cy, z1];
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushTri(posBucket, cA, ringA[i], ringA[next]);
    pushTriUv(uvBucket, [0.5, 0.5], [0.2, 0.5], [0.8, 0.5]);
    pushTri(posBucket, cB, ringB[next], ringB[i]);
    pushTriUv(uvBucket, [0.5, 0.5], [0.8, 0.5], [0.2, 0.5]);
  }
}

function pushArmSegment(
  posBucket: number[],
  uvBucket: number[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cz: number,
  halfW: number,
  halfH: number,
): void {
  const b0: Pt3 = [x0, y0 - halfH, cz - halfW];
  const b1: Pt3 = [x0, y0 - halfH, cz + halfW];
  const t0: Pt3 = [x0, y0 + halfH, cz - halfW];
  const t1: Pt3 = [x0, y0 + halfH, cz + halfW];

  const eB0: Pt3 = [x1, y1 - halfH, cz - halfW];
  const eB1: Pt3 = [x1, y1 - halfH, cz + halfW];
  const eT0: Pt3 = [x1, y1 + halfH, cz - halfW];
  const eT1: Pt3 = [x1, y1 + halfH, cz + halfW];

  pushQuad(posBucket, t0, t1, eT1, eT0);
  pushQuad(posBucket, b0, eB0, eB1, b1);
  pushQuad(posBucket, b0, t0, eT0, eB0);
  pushQuad(posBucket, b1, eB1, eT1, t1);
  for (let k = 0; k < 4; k++) {
    pushQuadUv(uvBucket, [0, 0], [1, 0], [1, 1], [0, 1]);
  }
}

function pushFacetedTrashBag(
  posBucket: number[],
  uvBucket: number[],
  cx: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  yaw: number,
  seed: number,
): void {
  const segs = 9;
  const rows = 4; // 0 = base, 1 = lower bulge, 2 = upper shoulder, 3 = pinched neck, 4 = top flare
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const rings: Pt3[][] = [];
  const uvs: [number, number][][] = [];

  const rowProfiles = [
    { yFrac: 0.0, rFrac: 0.88 },
    { yFrac: 0.34, rFrac: 1.06 },
    { yFrac: 0.68, rFrac: 0.86 },
    { yFrac: 0.88, rFrac: 0.22 },
    { yFrac: 1.04, rFrac: 0.31 },
  ];

  for (let row = 0; row <= rows; row++) {
    const prof = rowProfiles[row];
    const ring: Pt3[] = [];
    const ringUv: [number, number][] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const crinkle =
        row === 3
          ? 0.85 + streetHash2D(s, Math.round(seed * 13)) * 0.3
          : 0.84 + Math.sin(a * 3 + seed) * 0.1 + streetHash2D(s + row * 7, Math.round(seed * 11)) * 0.14;
      const lx = Math.cos(a) * rx * prof.rFrac * crinkle;
      const lz = Math.sin(a) * rz * prof.rFrac * crinkle;
      const wx = cx + lx * cosY - lz * sinY;
      const wz = cz + lx * sinY + lz * cosY;
      const yJitter =
        row === 0
          ? 0.002
          : row === 4
            ? ry * (prof.yFrac + (streetHash2D(s, Math.round(seed * 19)) - 0.5) * 0.08)
            : ry * (prof.yFrac + (streetHash2D(s + 3, row + Math.round(seed)) - 0.5) * 0.05);
      ring.push([wx, yJitter, wz]);
      ringUv.push([s / segs, row / rows]);
    }
    rings.push(ring);
    uvs.push(ringUv);
  }

  for (let row = 0; row < rows; row++) {
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      pushQuad(posBucket, rings[row][s], rings[row][next], rings[row + 1][next], rings[row + 1][s]);
      pushQuadUv(
        uvBucket,
        uvs[row][s],
        uvs[row][next],
        uvs[row + 1][next],
        uvs[row + 1][s],
      );
    }
  }

  const baseCenter: Pt3 = [cx, 0.002, cz];
  const topCenter: Pt3 = [cx, ry * 0.96, cz];
  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    pushTri(posBucket, baseCenter, rings[0][next], rings[0][s]);
    pushTriUv(uvBucket, [0.5, 0], [0.2, 0.1], [0.8, 0.1]);
    pushTri(posBucket, topCenter, rings[rows][s], rings[rows][next]);
    pushTriUv(uvBucket, [0.5, 1], [0.2, 0.9], [0.8, 0.9]);
  }
}

/**
 * MEDIUM: Sculpted NYC cast-iron streetlamp posts & brackets,
 * weathered NYC cast-iron fire hydrant, and glossy black trash bag mounds.
 */
export function buildPropsMediumLayer(
  mediumGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: PropsWeatherDetailMaterials,
): void {
  // 1. NYC Cast-Iron Streetlamp Posts, Fluted Bases, Scroll Arms & Luminaire Hoods
  const ironPos: number[] = [];
  const ironUv: number[] = [];

  for (const lamp of STREETLAMP_SPECS) {
    const { x, z } = lamp;
    // Octagonal base plinth & stepped decorative pedestal
    pushOctagonalFrustum(ironPos, ironUv, x, z, 0, 0.36, 0.145, 0.125, 8, true, true);
    pushOctagonalFrustum(ironPos, ironUv, x, z, 0.36, 0.72, 0.115, 0.088, 8, false, true);
    pushOctagonalFrustum(ironPos, ironUv, x, z, 0.72, 0.84, 0.105, 0.078, 8, true, true);

    // Tapered cast-iron shaft + mid decorative collar + finial cap
    pushOctagonalFrustum(ironPos, ironUv, x, z, 0.84, 2.55, 0.072, 0.056, 8, false, false);
    pushOctagonalFrustum(ironPos, ironUv, x, z, 2.52, 2.62, 0.068, 0.068, 8, true, true);
    pushOctagonalFrustum(ironPos, ironUv, x, z, 2.62, 4.18, 0.056, 0.044, 8, false, true);
    pushOctagonalFrustum(ironPos, ironUv, x, z, 4.18, 4.5, 0.052, 0.014, 8, true, true);

    // Cantilevered NYC scroll bracket reaching -X over the wet roadway (x = 3.72 -> 2.86)
    const armPts: [number, number][] = [
      [x - 0.02, 4.14],
      [x - 0.28, 4.42],
      [x - 0.58, 4.52],
      [x - 0.86, 4.46],
    ];
    for (let i = 0; i < armPts.length - 1; i++) {
      pushArmSegment(
        ironPos,
        ironUv,
        armPts[i][0],
        armPts[i][1],
        armPts[i + 1][0],
        armPts[i + 1][1],
        z,
        0.024,
        0.028,
      );
    }

    // Lower diagonal scroll brace strut
    const bracePts: [number, number][] = [
      [x - 0.02, 3.74],
      [x - 0.32, 4.02],
      [x - 0.62, 4.28],
      [x - 0.84, 4.43],
    ];
    for (let i = 0; i < bracePts.length - 1; i++) {
      pushArmSegment(
        ironPos,
        ironUv,
        bracePts[i][0],
        bracePts[i][1],
        bracePts[i + 1][0],
        bracePts[i + 1][1],
        z,
        0.015,
        0.016,
      );
    }

    // Peaked hexagonal luminaire hood & lower fixture ring at (x - 0.86, z)
    const headX = x - 0.86;
    pushOctagonalFrustum(ironPos, ironUv, headX, z, 4.38, 4.52, 0.23, 0.095, 6, true, true);
    pushOctagonalFrustum(ironPos, ironUv, headX, z, 4.52, 4.6, 0.055, 0.018, 6, false, true);
    pushOctagonalFrustum(ironPos, ironUv, headX, z, 4.14, 4.2, 0.088, 0.11, 6, true, true);
  }

  // 2. Weathered NYC Cast-Iron Fire Hydrant at West Curb (-3.76, -1.90)
  const hydPos: number[] = [];
  const hydUv: number[] = [];
  const brassPos: number[] = [];
  const brassUv: number[] = [];
  {
    const { x, z } = HYDRANT_SPEC;
    // Bolted base flange (red iron) + dark iron mounting bolts
    pushOctagonalFrustum(hydPos, hydUv, x, z, 0.0, 0.065, 0.145, 0.132, 8, true, true);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bx = x + Math.cos(a) * 0.118;
      const bz = z + Math.sin(a) * 0.118;
      pushBeveledBlock(ironPos, bx - 0.012, bx + 0.012, 0.06, 0.082, bz - 0.012, bz + 0.012, 0.002, 0.002, undefined, ironUv);
    }

    // Fluted lower barrel & upper nozzle collar
    pushOctagonalFrustum(hydPos, hydUv, x, z, 0.065, 0.51, 0.104, 0.096, 8, false, true);
    pushOctagonalFrustum(hydPos, hydUv, x, z, 0.51, 0.57, 0.116, 0.116, 8, true, true);
    pushOctagonalFrustum(hydPos, hydUv, x, z, 0.57, 0.66, 0.094, 0.092, 8, false, true);

    // Domed bonnet & top pentagonal brass/iron nut
    pushOctagonalFrustum(hydPos, hydUv, x, z, 0.66, 0.77, 0.112, 0.068, 8, true, true);
    pushOctagonalFrustum(brassPos, brassUv, x, z, 0.77, 0.83, 0.032, 0.026, 5, true, true);

    // Front (+X) steamer nozzle + brass hex cap
    pushHorizontalCylinder(hydPos, hydUv, x + 0.08, x + 0.155, 0.4, z, 0.056, 6);
    pushHorizontalCylinder(brassPos, brassUv, x + 0.155, x + 0.188, 0.4, z, 0.062, 6);

    // Twin side 2.5" hose nozzles (+Z and -Z) + dark iron caps
    pushZCylinder(hydPos, hydUv, x, 0.44, z - 0.14, z - 0.08, 0.042, 6);
    pushZCylinder(ironPos, ironUv, x, 0.44, z - 0.168, z - 0.14, 0.048, 6);
    pushZCylinder(hydPos, hydUv, x, 0.44, z + 0.08, z + 0.14, 0.042, 6);
    pushZCylinder(ironPos, ironUv, x, 0.44, z + 0.14, z + 0.168, 0.048, 6);
  }

  const lampAndIronMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(ironPos, ironUv)),
    mats.matCastIron,
  );
  lampAndIronMesh.name = 'Env_CastIronStreetlamps';
  lampAndIronMesh.castShadow = true;
  lampAndIronMesh.receiveShadow = true;
  mediumGroup.add(lampAndIronMesh);

  const hydrantMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(hydPos, hydUv)),
    mats.matHydrantRed,
  );
  hydrantMesh.name = 'Env_FireHydrant';
  hydrantMesh.castShadow = true;
  hydrantMesh.receiveShadow = true;
  mediumGroup.add(hydrantMesh);

  const brassMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(brassPos, brassUv)),
    mats.matBrassCap,
  );
  brassMesh.name = 'Env_HydrantBrassFittings';
  brassMesh.castShadow = true;
  brassMesh.receiveShadow = true;
  mediumGroup.add(brassMesh);

  // 3. Clustered Glossy Black Trash Bag Mounds
  const bagPos: number[] = [];
  const bagUv: number[] = [];
  for (let m = 0; m < TRASH_MOUND_SPECS.length; m++) {
    const mound = TRASH_MOUND_SPECS[m];
    const offsets: [number, number, number, number, number][] = [
      [0.0, 0.0, 0.25, 0.42, 0.22],
      [0.24, -0.18, 0.22, 0.36, 0.2],
      [-0.19, 0.22, 0.23, 0.38, 0.21],
      [0.08, 0.32, 0.19, 0.31, 0.18],
    ];
    for (let b = 0; b < mound.bagCount; b++) {
      const off = offsets[b % offsets.length];
      const seed = mound.seed + b * 7.3;
      const yaw = streetHash2D(m * 11 + b, 61) * Math.PI * 2;
      pushFacetedTrashBag(
        bagPos,
        bagUv,
        mound.cx + off[0],
        mound.cz + off[1],
        off[2],
        off[3],
        off[4],
        yaw,
        seed,
      );
    }
  }
  const trashMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(bagPos, bagUv)),
    mats.matTrashBag,
  );
  trashMesh.name = 'Env_TrashBagMounds';
  trashMesh.castShadow = true;
  trashMesh.receiveShadow = true;
  mediumGroup.add(trashMesh);
}

/**
 * SMALL: Streetlamp amber lantern glass diffusers, rain streaks spec list,
 * creeping ground mist cards, and concentric puddle ripple emitter coordinates.
 */
export function buildStreetlampLanternGlass(
  smallGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: PropsWeatherDetailMaterials,
): void {
  const heroPos: number[] = [];
  const heroUv: number[] = [];
  const recedingPos: number[] = [];
  const recedingUv: number[] = [];

  for (const lamp of STREETLAMP_SPECS) {
    const headX = lamp.x - 0.86;
    const targetPos = lamp.isHero ? heroPos : recedingPos;
    const targetUv = lamp.isHero ? heroUv : recedingUv;
    pushOctagonalFrustum(
      targetPos,
      targetUv,
      headX,
      lamp.z,
      4.19,
      4.39,
      0.102,
      0.172,
      6,
      false,
      false,
    );
  }

  const heroGlassMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(heroPos, heroUv)),
    mats.matLampGlassHero,
  );
  heroGlassMesh.name = 'Env_HeroStreetlampGlass';
  smallGroup.add(heroGlassMesh);

  const recedingGlassMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(recedingPos, recedingUv)),
    mats.matLampGlassReceding,
  );
  recedingGlassMesh.name = 'Env_RecedingStreetlampGlass';
  smallGroup.add(recedingGlassMesh);
}

/**
 * Generates ripple emitters locked to the enhanced puddle coordinates from Step 1
 * so animated rings align seamlessly with standing pothole, road, and sidewalk puddles.
 */
export function createPuddleRippleSpecs(): RippleEmitterSpec[] {
  const specs: RippleEmitterSpec[] = [];
  let idx = 0;

  const pushEmitter = (x: number, y: number, z: number, maxRadius: number) => {
    specs.push({
      x,
      y,
      z,
      maxRadius,
      period: 1.35 + streetHash2D(idx, 19) * 0.85,
      phaseOffset: streetHash2D(idx, 37),
    });
    idx++;
  };

  for (const p of POTHOLE_SPECS) {
    const waterY = roadSurfaceY(p.cx, p.cz) + p.depth * 0.44 + 0.003;
    pushEmitter(p.cx - p.rx * 0.16, waterY, p.cz + p.rz * 0.12, 0.24);
  }

  const roadPuddles = [
    { cx: -2.85, cz: -11.4, rx: 0.56, rz: 1.85 },
    { cx: 2.75, cz: -8.6, rx: 0.6, rz: 1.95 },
    { cx: -2.88, cz: -1.8, rx: 0.54, rz: 2.15 },
    { cx: 2.82, cz: 2.4, rx: 0.56, rz: 1.85 },
    { cx: -2.85, cz: 7.4, rx: 0.55, rz: 2.25 },
    { cx: 2.78, cz: 11.8, rx: 0.58, rz: 1.8 },
    { cx: -2.75, cz: 16.4, rx: 0.54, rz: 1.65 },
    { cx: -1.15, cz: -14.8, rx: 0.88, rz: 1.28 },
    { cx: 1.25, cz: 9.8, rx: 0.92, rz: 1.35 },
  ];

  for (const rp of roadPuddles) {
    const zA = rp.cz - rp.rz * 0.34;
    const zB = rp.cz + rp.rz * 0.32;
    pushEmitter(rp.cx, roadSurfaceY(rp.cx, zA) + 0.006, zA, 0.34);
    pushEmitter(rp.cx + (rp.cx < 0 ? 0.08 : -0.08), roadSurfaceY(rp.cx, zB) + 0.006, zB, 0.3);
  }

  const outerX = ENV_STREET_BOUNDS.roadHalfWidth + ENV_STREET_BOUNDS.sidewalkWidth;
  const cutout = ENV_STREET_BOUNDS.subwayCutout;
  const walkwayCenterX = (-outerX + cutout.minX) * 0.5;
  const sidewalkRipples = [
    { x: -4.65, z: 0.45, r: 0.32 },
    { x: -4.68, z: 0.85, r: 0.25 },
    { x: walkwayCenterX, z: 6.6, r: 0.22 },
    { x: 4.6, z: -3.2, r: 0.35 },
    { x: 4.52, z: -2.7, r: 0.27 },
  ];
  for (const sr of sidewalkRipples) {
    pushEmitter(sr.x, 0.0055, sr.z, sr.r);
  }

  return specs;
}

export function createCreepingMistSpecs(): MistPlaneSpec[] {
  return [
    // Bank 1: Tall Northern Mist Wall behind Hero Streetlamp (z = -4.0 .. +1.8, y up to 1.92m)
    {
      baseX: -0.4,
      baseY: 0.98,
      baseZ: -2.6,
      width: 8.2,
      depth: 7.2,
      rotY: 0.14,
      tiltX: 0.56,
      driftAmpX: 0.48,
      driftAmpZ: 0.34,
      speed: 0.15,
      phase: 0.4,
      baseOpacityNight: 0.3,
      baseOpacityStudio: 0.095,
      tint: '#9bb3c8',
    },
    {
      baseX: 0.7,
      baseY: 1.48,
      baseZ: -1.6,
      width: 8.8,
      depth: 7.0,
      rotY: -0.22,
      tiltX: 0.64,
      driftAmpX: 0.52,
      driftAmpZ: 0.36,
      speed: 0.13,
      phase: 1.7,
      baseOpacityNight: 0.31,
      baseOpacityStudio: 0.09,
      tint: '#94adc4',
    },
    {
      baseX: 1.8,
      baseY: 0.82,
      baseZ: -3.5,
      width: 6.8,
      depth: 6.2,
      rotY: 0.3,
      tiltX: 0.44,
      driftAmpX: 0.4,
      driftAmpZ: 0.3,
      speed: 0.16,
      phase: 2.5,
      baseOpacityNight: 0.27,
      baseOpacityStudio: 0.085,
      tint: '#cbb89f',
    },
    {
      baseX: -0.3,
      baseY: 1.92,
      baseZ: -0.6,
      width: 9.8,
      depth: 7.4,
      rotY: 0.08,
      tiltX: 0.68,
      driftAmpX: 0.56,
      driftAmpZ: 0.4,
      speed: 0.12,
      phase: 3.6,
      baseOpacityNight: 0.32,
      baseOpacityStudio: 0.09,
      tint: '#8ea7be',
    },
    {
      baseX: 3.0,
      baseY: 0.64,
      baseZ: -2.4,
      width: 6.0,
      depth: 5.6,
      rotY: -0.4,
      tiltX: 0.36,
      driftAmpX: 0.36,
      driftAmpZ: 0.28,
      speed: 0.17,
      phase: 4.1,
      baseOpacityNight: 0.23,
      baseOpacityStudio: 0.08,
      tint: '#c2b098',
    },
    {
      baseX: -0.9,
      baseY: 1.28,
      baseZ: 0.1,
      width: 7.4,
      depth: 5.8,
      rotY: 0.24,
      tiltX: 0.56,
      driftAmpX: 0.48,
      driftAmpZ: 0.32,
      speed: 0.14,
      phase: 5.0,
      baseOpacityNight: 0.29,
      baseOpacityStudio: 0.085,
      tint: '#91b0c4',
    },
    {
      baseX: 0.1,
      baseY: 0.46,
      baseZ: -3.8,
      width: 6.8,
      depth: 5.4,
      rotY: -0.14,
      tiltX: 0.32,
      driftAmpX: 0.42,
      driftAmpZ: 0.28,
      speed: 0.18,
      phase: 0.95,
      baseOpacityNight: 0.25,
      baseOpacityStudio: 0.08,
      tint: '#b0bac6',
    },

    // Bank 2: Right Curb & Subtle Subway Stairwell Wisps (keeps subway railings & steps crisp)
    {
      baseX: -4.4,
      baseY: 0.84,
      baseZ: -1.8,
      width: 6.2,
      depth: 5.8,
      rotY: 0.42,
      tiltX: 0.44,
      driftAmpX: 0.36,
      driftAmpZ: 0.32,
      speed: 0.16,
      phase: 1.2,
      baseOpacityNight: 0.24,
      baseOpacityStudio: 0.08,
      tint: '#8eaec2',
    },
    {
      baseX: -3.0,
      baseY: 0.62,
      baseZ: -3.7,
      width: 6.2,
      depth: 5.8,
      rotY: -0.34,
      tiltX: 0.36,
      driftAmpX: 0.38,
      driftAmpZ: 0.32,
      speed: 0.17,
      phase: 2.05,
      baseOpacityNight: 0.25,
      baseOpacityStudio: 0.085,
      tint: '#9cb7ca',
    },
    {
      baseX: -4.8,
      baseY: 1.08,
      baseZ: -0.6,
      width: 5.2,
      depth: 4.8,
      rotY: -0.22,
      tiltX: 0.44,
      driftAmpX: 0.3,
      driftAmpZ: 0.28,
      speed: 0.14,
      phase: 3.3,
      baseOpacityNight: 0.12,
      baseOpacityStudio: 0.04,
      tint: '#88b8be',
    },
    {
      baseX: -2.4,
      baseY: 0.34,
      baseZ: 3.8,
      width: 5.0,
      depth: 4.8,
      rotY: -0.35,
      tiltX: 0.14,
      driftAmpX: 0.38,
      driftAmpZ: 0.3,
      speed: 0.14,
      phase: 1.4,
      baseOpacityNight: 0.065,
      baseOpacityStudio: 0.025,
      tint: '#9dc4c8',
    },
    {
      baseX: -4.5,
      baseY: 0.38,
      baseZ: 4.1,
      width: 3.4,
      depth: 3.6,
      rotY: 0.5,
      tiltX: 0.16,
      driftAmpX: 0.24,
      driftAmpZ: 0.24,
      speed: 0.19,
      phase: 2.3,
      baseOpacityNight: 0.07,
      baseOpacityStudio: 0.025,
      tint: '#8fd5cf',
    },

    // Bank 3: Soft Lamp-Pool & Puddle Perimeter Wisps (keeps center amber puddle crisp)
    {
      baseX: 2.8,
      baseY: 0.3,
      baseZ: -5.4,
      width: 5.6,
      depth: 5.4,
      rotY: 0.22,
      tiltX: 0.16,
      driftAmpX: 0.36,
      driftAmpZ: 0.3,
      speed: 0.16,
      phase: 0.2,
      baseOpacityNight: 0.17,
      baseOpacityStudio: 0.07,
      tint: '#cbbba6',
    },
    {
      baseX: -3.0,
      baseY: 0.26,
      baseZ: -6.2,
      width: 5.2,
      depth: 5.2,
      rotY: -0.45,
      tiltX: 0.14,
      driftAmpX: 0.34,
      driftAmpZ: 0.28,
      speed: 0.18,
      phase: 4.8,
      baseOpacityNight: 0.16,
      baseOpacityStudio: 0.065,
      tint: '#a5b8ca',
    },
    {
      baseX: 2.6,
      baseY: 0.24,
      baseZ: -8.8,
      width: 4.8,
      depth: 4.8,
      rotY: 0.35,
      tiltX: 0.12,
      driftAmpX: 0.3,
      driftAmpZ: 0.26,
      speed: 0.15,
      phase: 2.9,
      baseOpacityNight: 0.13,
      baseOpacityStudio: 0.055,
      tint: '#baa994',
    },

    // Bank 4: Receding Down-Street & Foreground Corridor Continuity
    {
      baseX: 2.6,
      baseY: 0.32,
      baseZ: 4.8,
      width: 5.8,
      depth: 5.4,
      rotY: 0.42,
      tiltX: 0.16,
      driftAmpX: 0.36,
      driftAmpZ: 0.3,
      speed: 0.15,
      phase: 2.8,
      baseOpacityNight: 0.11,
      baseOpacityStudio: 0.045,
      tint: '#c4b49f',
    },
    {
      baseX: 0.8,
      baseY: 0.42,
      baseZ: 10.6,
      width: 7.2,
      depth: 7.0,
      rotY: 0.12,
      tiltX: 0.18,
      driftAmpX: 0.55,
      driftAmpZ: 0.4,
      speed: 0.12,
      phase: 3.1,
      baseOpacityNight: 0.11,
      baseOpacityStudio: 0.045,
      tint: '#9eb6cc',
    },
    {
      baseX: -0.8,
      baseY: 0.42,
      baseZ: -12.8,
      width: 8.6,
      depth: 8.0,
      rotY: -0.24,
      tiltX: 0.15,
      driftAmpX: 0.55,
      driftAmpZ: 0.38,
      speed: 0.13,
      phase: 4.5,
      baseOpacityNight: 0.17,
      baseOpacityStudio: 0.07,
      tint: '#9eb4c8',
    },
  ];
}

export function createRainStreakSpecs(count = 960): RainStreakSpec[] {
  const cutout = ENV_STREET_BOUNDS.subwayCutout;
  const specs: RainStreakSpec[] = [];

  for (let i = 0; i < count; i++) {
    const rx = streetHash2D(i, 7);
    const rz = streetHash2D(i, 13);
    const baseX = -6.5 + rx * 13.0;
    const baseZ = -22.2 + rz * 44.4;

    const overCutoutX = baseX >= cutout.minX - 0.12 && baseX <= cutout.maxX + 0.12;
    const underOverhangSoffit = overCutoutX && baseZ >= 7.36 && baseZ <= cutout.maxZ + 0.14;
    const overOpenThreshold = overCutoutX && baseZ >= cutout.minZ + 0.1 && baseZ < 7.36;

    // Keep rain cleanly above covered concrete overhang soffit; allow upper threshold misting
    const yMin = underOverhangSoffit ? 0.28 : overOpenThreshold ? -0.45 : 0.14;
    const yMax = 11.4;

    specs.push({
      baseX,
      baseZ,
      yMin,
      yMax,
      phase: streetHash2D(i, 29),
      speed: 11.2 + streetHash2D(i, 41) * 3.4,
      scaleY: 0.82 + streetHash2D(i, 53) * 0.48,
      yaw: streetHash2D(i, 67) * Math.PI,
    });
  }

  return specs;
}

export function buildCrossedRainGeometry(): THREE.BufferGeometry {
  const w = 0.014;
  const h = 0.46;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pos: number[] = [];
  const uv: number[] = [];

  // Quad 1 (XY plane)
  pushQuad(pos, [-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]);
  pushQuadUv(uv, [0, 0], [1, 0], [1, 1], [0, 1]);

  // Quad 2 (ZY plane)
  pushQuad(pos, [0, -hh, -hw], [0, -hh, hw], [0, hh, hw], [0, hh, -hw]);
  pushQuadUv(uv, [0, 0], [1, 0], [1, 1], [0, 1]);

  return buildGeometryFromBuckets(pos, uv);
}
