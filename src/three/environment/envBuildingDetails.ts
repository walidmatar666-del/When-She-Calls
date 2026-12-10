import * as THREE from 'three';
import { ENV_STREET_BOUNDS } from '../types';
import {
  buildGeometryFromBuckets,
  Pt2,
  Pt3,
  pushQuad,
  pushQuadUv,
} from './envStreetDetails';

export type BuildingMaterialKind = 'brick' | 'brownstone' | 'charcoal';

export interface BuildingLotSpec {
  id: string;
  side: -1 | 1; // -1 = Right row (x <= -6.8, faces +X), +1 = Left row (x >= +6.8, faces -X)
  zMin: number;
  zMax: number;
  floors: number; // 3 or 4 stories
  wallHeight: number;
  parapetHeight: number;
  material: BuildingMaterialKind;
  bayCount: number; // 3 or 4 window bays across Z
  doorBayIndex: number; // which bay contains the ground-floor entry door
  stoopProjection: number; // how far stoop projects into sidewalk (0.22m near cutout, ~1.08m elsewhere)
  hasStoop: boolean; // raised stoop with stairs vs shallow street-level threshold
  hasFireEscape: boolean;
  fireEscapeBays: [number, number];
  litWindows: Array<{ floor: number; bay: number; tint: 'warm' | 'dim-amber' }>;
  downspoutZOffset: number;
}

export const BUILDING_LOTS: readonly BuildingLotSpec[] = [
  // RIGHT ROW (X <= -6.8m, facing +X toward the street)
  {
    id: 'R0_RedBrick',
    side: -1,
    zMin: -24.0,
    zMax: -14.6,
    floors: 4,
    wallHeight: 14.2,
    parapetHeight: 0.72,
    material: 'brick',
    bayCount: 4,
    doorBayIndex: 1,
    stoopProjection: 1.06,
    hasStoop: true,
    hasFireEscape: true,
    fireEscapeBays: [2, 3],
    litWindows: [{ floor: 2, bay: 3, tint: 'warm' }],
    downspoutZOffset: 0.36,
  },
  {
    id: 'R1_Brownstone',
    side: -1,
    zMin: -14.6,
    zMax: -5.2,
    floors: 3,
    wallHeight: 11.6,
    parapetHeight: 0.58,
    material: 'brownstone',
    bayCount: 3,
    doorBayIndex: 0,
    stoopProjection: 1.12,
    hasStoop: true,
    hasFireEscape: false,
    fireEscapeBays: [1, 2],
    litWindows: [{ floor: 1, bay: 2, tint: 'dim-amber' }],
    downspoutZOffset: 9.0,
  },
  {
    id: 'R2_CharcoalTenement',
    side: -1,
    zMin: -5.2,
    zMax: 3.4,
    floors: 4,
    wallHeight: 14.8,
    parapetHeight: 0.85,
    material: 'charcoal',
    bayCount: 3,
    doorBayIndex: 1,
    stoopProjection: 1.04,
    hasStoop: true,
    hasFireEscape: false,
    fireEscapeBays: [0, 1],
    litWindows: [],
    downspoutZOffset: 0.35,
  },
  {
    // Opposite reserved subwayCutout (Z in [3.6, 9.6]): keep shallow street threshold so the 1.15m walkway stays wide open
    id: 'R3_CutoutTenement',
    side: -1,
    zMin: 3.4,
    zMax: 13.4,
    floors: 4,
    wallHeight: 13.7,
    parapetHeight: 0.66,
    material: 'brick',
    bayCount: 4,
    doorBayIndex: 3,
    stoopProjection: 0.22,
    hasStoop: false,
    hasFireEscape: true,
    fireEscapeBays: [1, 2],
    litWindows: [{ floor: 2, bay: 1, tint: 'warm' }],
    downspoutZOffset: 9.65,
  },
  {
    id: 'R4_BrownstoneEnd',
    side: -1,
    zMin: 13.4,
    zMax: 24.0,
    floors: 3,
    wallHeight: 12.1,
    parapetHeight: 0.62,
    material: 'brownstone',
    bayCount: 4,
    doorBayIndex: 1,
    stoopProjection: 1.08,
    hasStoop: true,
    hasFireEscape: false,
    fireEscapeBays: [2, 3],
    litWindows: [],
    downspoutZOffset: 0.38,
  },

  // LEFT ROW (X >= +6.8m, facing -X toward the street)
  {
    id: 'L0_Brownstone',
    side: 1,
    zMin: -24.0,
    zMax: -14.2,
    floors: 3,
    wallHeight: 12.0,
    parapetHeight: 0.64,
    material: 'brownstone',
    bayCount: 4,
    doorBayIndex: 2,
    stoopProjection: 1.08,
    hasStoop: true,
    hasFireEscape: false,
    fireEscapeBays: [0, 1],
    litWindows: [],
    downspoutZOffset: 0.36,
  },
  {
    id: 'L1_RedBrick',
    side: 1,
    zMin: -14.2,
    zMax: -4.2,
    floors: 4,
    wallHeight: 15.1,
    parapetHeight: 0.82,
    material: 'brick',
    bayCount: 4,
    doorBayIndex: 1,
    stoopProjection: 1.06,
    hasStoop: true,
    hasFireEscape: true,
    fireEscapeBays: [2, 3],
    litWindows: [{ floor: 3, bay: 2, tint: 'dim-amber' }],
    downspoutZOffset: 9.65,
  },
  {
    id: 'L2_CharcoalBrownstone',
    side: 1,
    zMin: -4.2,
    zMax: 5.0,
    floors: 3,
    wallHeight: 11.4,
    parapetHeight: 0.56,
    material: 'charcoal',
    bayCount: 3,
    doorBayIndex: 1,
    stoopProjection: 1.04,
    hasStoop: true,
    hasFireEscape: false,
    fireEscapeBays: [0, 1],
    litWindows: [{ floor: 0, bay: 2, tint: 'warm' }],
    downspoutZOffset: 0.34,
  },
  {
    id: 'L3_RedBrickNorth',
    side: 1,
    zMin: 5.0,
    zMax: 14.6,
    floors: 4,
    wallHeight: 14.4,
    parapetHeight: 0.74,
    material: 'brick',
    bayCount: 4,
    doorBayIndex: 2,
    stoopProjection: 1.08,
    hasStoop: true,
    hasFireEscape: true,
    fireEscapeBays: [0, 1],
    litWindows: [],
    downspoutZOffset: 9.24,
  },
  {
    id: 'L4_BrownstoneNorth',
    side: 1,
    zMin: 14.6,
    zMax: 24.0,
    floors: 3,
    wallHeight: 12.6,
    parapetHeight: 0.68,
    material: 'brownstone',
    bayCount: 3,
    doorBayIndex: 1,
    stoopProjection: 1.1,
    hasStoop: true,
    hasFireEscape: false,
    fireEscapeBays: [0, 1],
    litWindows: [],
    downspoutZOffset: 0.35,
  },
];

export interface BuildingBayBounds {
  zMin: number;
  zMax: number;
  zCenter: number;
  width: number;
}

export interface BuildingFloorWindowRange {
  floor: number;
  yMin: number;
  yMax: number;
}

export function buildingLineX(side: -1 | 1): number {
  const outerX = ENV_STREET_BOUNDS.roadHalfWidth + ENV_STREET_BOUNDS.sidewalkWidth; // 6.8m
  return side * outerX;
}

export function computeLotBays(lot: BuildingLotSpec): BuildingBayBounds[] {
  const spanZ = lot.zMax - lot.zMin;
  const sideMargin = 0.74;
  const usableZ = spanZ - sideMargin * 2;
  const baySpacing = usableZ / lot.bayCount;
  const windowW = Math.min(1.26, baySpacing * 0.56);
  const bays: BuildingBayBounds[] = [];
  for (let i = 0; i < lot.bayCount; i++) {
    const zCenter = lot.zMin + sideMargin + (i + 0.5) * baySpacing;
    bays.push({
      zMin: zCenter - windowW * 0.5,
      zMax: zCenter + windowW * 0.5,
      zCenter,
      width: windowW,
    });
  }
  return bays;
}

export function computeLotFloorWindows(lot: BuildingLotSpec): BuildingFloorWindowRange[] {
  const ranges: BuildingFloorWindowRange[] = [];
  // Parlor floor (floor 0)
  const parlorMinY = lot.hasStoop ? 1.24 : 1.05;
  const parlorMaxY = lot.hasStoop ? 3.06 : 2.86;
  ranges.push({ floor: 0, yMin: parlorMinY, yMax: parlorMaxY });

  const floorPitch = 3.12;
  for (let f = 1; f < lot.floors; f++) {
    const base = 4.02 + (f - 1) * floorPitch;
    const h = f === lot.floors - 1 ? 1.56 : 1.72;
    if (base + h < lot.wallHeight - 0.65) {
      ranges.push({ floor: f, yMin: base, yMax: base + h });
    }
  }
  return ranges;
}

/**
 * Emits an axis-aligned masonry/architectural block with vertical wall UVs
 * so brick/ashlar courses run horizontally along Z and stack cleanly along Y.
 */
export function pushWallBlock(
  bucket: number[],
  uvBucket: number[] | null,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  uvScale = 0.42,
  uvOff: Pt2 = [0, 0],
): void {
  if (maxX <= minX + 1e-5 || maxY <= minY + 1e-5 || maxZ <= minZ + 1e-5) return;

  const b00: Pt3 = [minX, minY, minZ];
  const b10: Pt3 = [maxX, minY, minZ];
  const b11: Pt3 = [maxX, minY, maxZ];
  const b01: Pt3 = [minX, minY, maxZ];

  const t00: Pt3 = [minX, maxY, minZ];
  const t10: Pt3 = [maxX, maxY, minZ];
  const t11: Pt3 = [maxX, maxY, maxZ];
  const t01: Pt3 = [minX, maxY, maxZ];

  // +Y top
  pushQuad(bucket, t00, t01, t11, t10);
  // -Y bottom
  pushQuad(bucket, b00, b10, b11, b01);
  // +X face
  pushQuad(bucket, b10, t10, t11, b11);
  // -X face
  pushQuad(bucket, b01, t01, t00, b00);
  // +Z face
  pushQuad(bucket, b11, t11, t01, b01);
  // -Z face
  pushQuad(bucket, b00, t00, t10, b10);

  if (uvBucket) {
    const [ou, ov] = uvOff;
    // +Y top (XZ)
    pushQuadUv(
      uvBucket,
      [minX * uvScale + ou, minZ * uvScale + ov],
      [minX * uvScale + ou, maxZ * uvScale + ov],
      [maxX * uvScale + ou, maxZ * uvScale + ov],
      [maxX * uvScale + ou, minZ * uvScale + ov],
    );
    // -Y bottom (XZ)
    pushQuadUv(
      uvBucket,
      [minX * uvScale + ou, minZ * uvScale + ov],
      [maxX * uvScale + ou, minZ * uvScale + ov],
      [maxX * uvScale + ou, maxZ * uvScale + ov],
      [minX * uvScale + ou, maxZ * uvScale + ov],
    );
    // +X face (Z horizontal, Y vertical)
    pushQuadUv(
      uvBucket,
      [minZ * uvScale + ou, minY * uvScale + ov],
      [minZ * uvScale + ou, maxY * uvScale + ov],
      [maxZ * uvScale + ou, maxY * uvScale + ov],
      [maxZ * uvScale + ou, minY * uvScale + ov],
    );
    // -X face (Z horizontal, Y vertical)
    pushQuadUv(
      uvBucket,
      [maxZ * uvScale + ou, minY * uvScale + ov],
      [maxZ * uvScale + ou, maxY * uvScale + ov],
      [minZ * uvScale + ou, maxY * uvScale + ov],
      [minZ * uvScale + ou, minY * uvScale + ov],
    );
    // +Z face (X horizontal, Y vertical)
    pushQuadUv(
      uvBucket,
      [maxX * uvScale + ou, minY * uvScale + ov],
      [maxX * uvScale + ou, maxY * uvScale + ov],
      [minX * uvScale + ou, maxY * uvScale + ov],
      [minX * uvScale + ou, minY * uvScale + ov],
    );
    // -Z face (X horizontal, Y vertical)
    pushQuadUv(
      uvBucket,
      [minX * uvScale + ou, minY * uvScale + ov],
      [minX * uvScale + ou, maxY * uvScale + ov],
      [maxX * uvScale + ou, maxY * uvScale + ov],
      [maxX * uvScale + ou, minY * uvScale + ov],
    );
  }
}

/**
 * Helper to emit a diagonal beam/stringer/brace along the YZ plane (fixed X span).
 */
export function pushSlopedBarX(
  bucket: number[],
  uvBucket: number[] | null,
  minX: number,
  maxX: number,
  y0: number,
  z0: number,
  y1: number,
  z1: number,
  halfThickY: number,
): void {
  const p0b: Pt3 = [minX, y0 - halfThickY, z0];
  const p0t: Pt3 = [minX, y0 + halfThickY, z0];
  const p1b: Pt3 = [minX, y1 - halfThickY, z1];
  const p1t: Pt3 = [minX, y1 + halfThickY, z1];

  const q0b: Pt3 = [maxX, y0 - halfThickY, z0];
  const q0t: Pt3 = [maxX, y0 + halfThickY, z0];
  const q1b: Pt3 = [maxX, y1 - halfThickY, z1];
  const q1t: Pt3 = [maxX, y1 + halfThickY, z1];

  // Top face
  pushQuad(bucket, p0t, p1t, q1t, q0t);
  // Bottom face
  pushQuad(bucket, p0b, q0b, q1b, p1b);
  // -X side
  pushQuad(bucket, p1b, p1t, p0t, p0b);
  // +X side
  pushQuad(bucket, q0b, q0t, q1t, q1b);
  // Start cap
  pushQuad(bucket, p0b, p0t, q0t, q0b);
  // End cap
  pushQuad(bucket, q1b, q1t, p1t, p1b);

  if (uvBucket) {
    for (let i = 0; i < 6; i++) {
      pushQuadUv(uvBucket, [0, 0], [0, 1], [1, 1], [1, 0]);
    }
  }
}

/**
 * Helper to emit a diagonal wall bracket along XY plane (fixed Z span).
 */
export function pushSlopedBraceZ(
  bucket: number[],
  uvBucket: number[] | null,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  minZ: number,
  maxZ: number,
  halfThickY: number,
): void {
  const p0b: Pt3 = [x0, y0 - halfThickY, minZ];
  const p0t: Pt3 = [x0, y0 + halfThickY, minZ];
  const p1b: Pt3 = [x1, y1 - halfThickY, minZ];
  const p1t: Pt3 = [x1, y1 + halfThickY, minZ];

  const q0b: Pt3 = [x0, y0 - halfThickY, maxZ];
  const q0t: Pt3 = [x0, y0 + halfThickY, maxZ];
  const q1b: Pt3 = [x1, y1 - halfThickY, maxZ];
  const q1t: Pt3 = [x1, y1 + halfThickY, maxZ];

  const flip = x1 < x0;
  if (!flip) {
    pushQuad(bucket, p0t, q0t, q1t, p1t);
    pushQuad(bucket, p0b, p1b, q1b, q0b);
    pushQuad(bucket, p0b, p0t, p1t, p1b);
    pushQuad(bucket, q1b, q1t, q0t, q0b);
    pushQuad(bucket, q0b, q0t, p0t, p0b);
    pushQuad(bucket, p1b, p1t, q1t, q1b);
  } else {
    pushQuad(bucket, p1t, q1t, q0t, p0t);
    pushQuad(bucket, p1b, p0b, q0b, q1b);
    pushQuad(bucket, p1b, p1t, p0t, p0b);
    pushQuad(bucket, q0b, q0t, q1t, q1b);
    pushQuad(bucket, p0b, p0t, q0t, q0b);
    pushQuad(bucket, q1b, q1t, p1t, p1b);
  }

  if (uvBucket) {
    for (let i = 0; i < 6; i++) {
      pushQuadUv(uvBucket, [0, 0], [0, 1], [1, 1], [1, 0]);
    }
  }
}

export interface BuildingMaterials {
  matBrick: THREE.MeshStandardMaterial;
  matBrownstone: THREE.MeshStandardMaterial;
  matCharcoal: THREE.MeshStandardMaterial;
  matLimestone: THREE.MeshStandardMaterial;
  matStoopStone: THREE.MeshStandardMaterial;
  matInteriorVoid: THREE.MeshStandardMaterial;
  matWroughtIron: THREE.MeshStandardMaterial;
  matWindowSash: THREE.MeshStandardMaterial;
  matEntryDoor: THREE.MeshStandardMaterial;
  matGlassDark: THREE.MeshStandardMaterial;
  matGlassWarm: THREE.MeshStandardMaterial;
  matGlassDimAmber: THREE.MeshStandardMaterial;
  matBrass: THREE.MeshStandardMaterial;
  matGrimeStreak: THREE.MeshStandardMaterial;
  matPosterPaper: THREE.MeshStandardMaterial;
}

/**
 * Step 2A (BIG):
 * Builds physical recessed masonry facades (vertical piers + horizontal spandrels +
 * recessed interior cavities), raised brownstone plinth bases, stepped parapets,
 * party-wall pilasters, and rooftop chimney/stair bulkheads.
 */
export function buildBuildingsBigLayer(
  bigGroup: THREE.Group,
  registerGeo: (geo: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: BuildingMaterials,
): void {
  const matBuckets: Record<BuildingMaterialKind, { pos: number[]; uv: number[] }> = {
    brick: { pos: [], uv: [] },
    brownstone: { pos: [], uv: [] },
    charcoal: { pos: [], uv: [] },
  };
  const plinthPos: number[] = [];
  const plinthUv: number[] = [];
  const voidPos: number[] = [];
  const copingPos: number[] = [];
  const copingUv: number[] = [];

  const facadeDepth = 0.42; // 42cm recessed masonry reveal depth
  const blockDepth = 6.8; // building depth behind facade line (to +/- 13.6m)

  for (let lotIdx = 0; lotIdx < BUILDING_LOTS.length; lotIdx++) {
    const lot = BUILDING_LOTS[lotIdx];
    const frontX = buildingLineX(lot.side); // -6.8 or +6.8
    const inwardSign = -lot.side; // Right (-1) extends inward toward -X (-1), wait: front is -6.8, building interior extends to -13.6!
    // Clarify X direction:
    // Right side: side = -1 -> frontX = -6.8, interior extends -X to -13.6 -> dirIntoBuilding = -1 (same as lot.side!)
    // Left side:  side = +1 -> frontX = +6.8, interior extends +X to +13.6 -> dirIntoBuilding = +1 (same as lot.side!)
    void inwardSign;
    const intoBuilding = lot.side;
    const wallInnerX = frontX + intoBuilding * facadeDepth; // -7.22 or +7.22
    const backX = frontX + intoBuilding * blockDepth; // -13.6 or +13.6
    const wallMinX = Math.min(frontX, wallInnerX);
    const wallMaxX = Math.max(frontX, wallInnerX);
    const massMinX = Math.min(wallInnerX, backX);
    const massMaxX = Math.max(wallInnerX, backX);

    const { pos, uv } = matBuckets[lot.material];
    const uvOff: Pt2 = [(lotIdx * 0.27) % 1, (lotIdx * 0.19) % 1];

    const bays = computeLotBays(lot);
    const floorWindows = computeLotFloorWindows(lot);

    // 1. Main interior structural massing core behind recessed facade wall
    pushWallBlock(
      pos,
      uv,
      massMinX,
      massMaxX,
      0,
      lot.wallHeight,
      lot.zMin + 0.01,
      lot.zMax - 0.01,
      0.42,
      uvOff,
    );

    // Dark recessed cavity liner inside the 42cm reveal so open bays sit in deep shadow
    const cavityX0 = intoBuilding < 0 ? wallInnerX : wallInnerX - 0.04;
    const cavityX1 = intoBuilding < 0 ? wallInnerX + 0.04 : wallInnerX;
    pushWallBlock(
      voidPos,
      null,
      cavityX0,
      cavityX1,
      0.04,
      lot.wallHeight - 0.25,
      lot.zMin + 0.2,
      lot.zMax - 0.2,
    );

    // 2. Ground-level raised stone foundation plinth (flanking entry bay cleanly)
    const plinthTopY = lot.hasStoop ? 0.88 : 0.72;
    const doorBay = bays[lot.doorBayIndex];
    const doorMinY = lot.hasStoop ? 0.84 : 0.02;
    const doorMaxY = lot.hasStoop ? 3.16 : 2.52;

    const plinthOutX = frontX - intoBuilding * 0.05; // projects 5cm proud onto street edge
    const plinthMinX = Math.min(plinthOutX, wallInnerX);
    const plinthMaxX = Math.max(plinthOutX, wallInnerX);

    // Plinth left & right of doorway
    if (lot.hasStoop) {
      pushWallBlock(plinthPos, plinthUv, plinthMinX, plinthMaxX, 0, plinthTopY, lot.zMin, lot.zMax, 0.45, uvOff);
    } else {
      pushWallBlock(
        plinthPos,
        plinthUv,
        plinthMinX,
        plinthMaxX,
        0,
        plinthTopY,
        lot.zMin,
        doorBay.zMin - 0.08,
        0.45,
        uvOff,
      );
      pushWallBlock(
        plinthPos,
        plinthUv,
        plinthMinX,
        plinthMaxX,
        0,
        plinthTopY,
        doorBay.zMax + 0.08,
        lot.zMax,
        0.45,
        uvOff,
      );
    }

    // 3. Recessed front facade wall built out of vertical piers + horizontal spandrels
    // Ground-floor (floor 0) opening spans vary between door bay and window bays:
    const f0Win = floorWindows[0];
    const groundTopY = Math.max(doorMaxY, f0Win.yMax);

    // Emit piers & horizontal bands floor-by-floor so every bay is genuinely open & recessed
    // Below parlor openings:
    if (lot.hasStoop) {
      // Solid masonry wall between plinthTopY (0.88) and window sill (1.24), excluding doorway (0.84..3.16)
      pushWallBlock(pos, uv, wallMinX, wallMaxX, plinthTopY, f0Win.yMin, lot.zMin, doorBay.zMin, 0.42, uvOff);
      pushWallBlock(pos, uv, wallMinX, wallMaxX, plinthTopY, f0Win.yMin, doorBay.zMax, lot.zMax, 0.42, uvOff);
    } else {
      // Street-level threshold building: solid below window sill outside door bay
      pushWallBlock(pos, uv, wallMinX, wallMaxX, plinthTopY, f0Win.yMin, lot.zMin, doorBay.zMin - 0.06, 0.42, uvOff);
      pushWallBlock(pos, uv, wallMinX, wallMaxX, plinthTopY, f0Win.yMin, doorBay.zMax + 0.06, lot.zMax, 0.42, uvOff);
    }

    // Floor 0 vertical piers between bays (from f0Win.yMin up to groundTopY)
    const f0SpanStart = lot.hasStoop ? doorMinY : doorMinY;
    let cursorZ = lot.zMin;
    for (let bi = 0; bi < bays.length; bi++) {
      const bay = bays[bi];
      const bayZ0 = bi === lot.doorBayIndex && !lot.hasStoop ? bay.zMin - 0.06 : bay.zMin;
      const bayZ1 = bi === lot.doorBayIndex && !lot.hasStoop ? bay.zMax + 0.06 : bay.zMax;
      pushWallBlock(pos, uv, wallMinX, wallMaxX, f0Win.yMin, groundTopY, cursorZ, bayZ0, 0.42, uvOff);
      if (bi === lot.doorBayIndex) {
        if (doorMaxY < groundTopY) {
          pushWallBlock(pos, uv, wallMinX, wallMaxX, doorMaxY, groundTopY, bayZ0, bayZ1, 0.42, uvOff);
        }
        // Threshold masonry under raised stoop door if needed
        if (f0Win.yMin < doorMinY) {
          pushWallBlock(pos, uv, wallMinX, wallMaxX, f0Win.yMin, doorMinY, bayZ0, bayZ1, 0.42, uvOff);
        }
      } else {
        if (f0Win.yMax < groundTopY) {
          pushWallBlock(pos, uv, wallMinX, wallMaxX, f0Win.yMax, groundTopY, bayZ0, bayZ1, 0.42, uvOff);
        }
        if (f0SpanStart < f0Win.yMin && !lot.hasStoop) {
          // covered by plinth/wall above
        }
      }
      cursorZ = bayZ1;
    }
    pushWallBlock(pos, uv, wallMinX, wallMaxX, f0Win.yMin, groundTopY, cursorZ, lot.zMax, 0.42, uvOff);

    // Upper stories (1 .. floors-1)
    let prevTopY = groundTopY;
    for (let fi = 1; fi < floorWindows.length; fi++) {
      const fw = floorWindows[fi];
      // Spandrel band across entire lot width between prevTopY and fw.yMin
      pushWallBlock(pos, uv, wallMinX, wallMaxX, prevTopY, fw.yMin, lot.zMin, lot.zMax, 0.42, uvOff);
      // Vertical piers flanking windows
      let cz = lot.zMin;
      for (const bay of bays) {
        pushWallBlock(pos, uv, wallMinX, wallMaxX, fw.yMin, fw.yMax, cz, bay.zMin, 0.42, uvOff);
        cz = bay.zMax;
      }
      pushWallBlock(pos, uv, wallMinX, wallMaxX, fw.yMin, fw.yMax, cz, lot.zMax, 0.42, uvOff);
      prevTopY = fw.yMax;
    }

    // Top frieze wall up to wallHeight
    pushWallBlock(pos, uv, wallMinX, wallMaxX, prevTopY, lot.wallHeight, lot.zMin, lot.zMax, 0.42, uvOff);

    // 4. Stepped party-wall pilasters separating neighboring row buildings
    const pilasterOutX = frontX - intoBuilding * 0.08;
    const pilasterMinX = Math.min(pilasterOutX, wallInnerX);
    const pilasterMaxX = Math.max(pilasterOutX, wallInnerX);
    pushWallBlock(
      pos,
      uv,
      pilasterMinX,
      pilasterMaxX,
      0,
      lot.wallHeight + lot.parapetHeight * 0.65,
      lot.zMin,
      lot.zMin + 0.34,
      0.42,
      uvOff,
    );
    pushWallBlock(
      pos,
      uv,
      pilasterMinX,
      pilasterMaxX,
      0,
      lot.wallHeight + lot.parapetHeight * 0.65,
      lot.zMax - 0.34,
      lot.zMax,
      0.42,
      uvOff,
    );

    // 5. Stepped Rooftop Parapet Wall & Stone Coping Cap + Chimneys/Bulkheads
    const paraTop = lot.wallHeight + lot.parapetHeight;
    pushWallBlock(pos, uv, wallMinX, wallMaxX, lot.wallHeight, paraTop, lot.zMin + 0.1, lot.zMax - 0.1, 0.42, uvOff);
    // Raised center stepped pediment on alternate brownstone/brick lots
    if (lotIdx % 2 === 0) {
      const zMid = (lot.zMin + lot.zMax) * 0.5;
      pushWallBlock(
        pos,
        uv,
        wallMinX,
        wallMaxX,
        paraTop,
        paraTop + 0.32,
        zMid - 1.65,
        zMid + 1.65,
        0.42,
        uvOff,
      );
      pushWallBlock(
        copingPos,
        copingUv,
        Math.min(frontX - intoBuilding * 0.06, wallInnerX + intoBuilding * 0.06),
        Math.max(frontX - intoBuilding * 0.06, wallInnerX + intoBuilding * 0.06),
        paraTop + 0.32,
        paraTop + 0.42,
        zMid - 1.72,
        zMid + 1.72,
        0.5,
      );
    }
    pushWallBlock(
      copingPos,
      copingUv,
      Math.min(frontX - intoBuilding * 0.05, wallInnerX + intoBuilding * 0.05),
      Math.max(frontX - intoBuilding * 0.05, wallInnerX + intoBuilding * 0.05),
      paraTop,
      paraTop + 0.1,
      lot.zMin + 0.05,
      lot.zMax - 0.05,
      0.5,
    );

    // Rooftop brick chimney stack & stair bulkhead silhouette peeking behind parapet
    const chimCenterX = frontX + intoBuilding * 2.1;
    const chimCenterZ = lot.zMin + 1.45;
    pushWallBlock(
      pos,
      uv,
      chimCenterX - 0.42,
      chimCenterX + 0.42,
      lot.wallHeight - 0.1,
      paraTop + 1.15,
      chimCenterZ - 0.38,
      chimCenterZ + 0.38,
      0.42,
      uvOff,
    );
    pushWallBlock(
      copingPos,
      copingUv,
      chimCenterX - 0.48,
      chimCenterX + 0.48,
      paraTop + 1.15,
      paraTop + 1.25,
      chimCenterZ - 0.44,
      chimCenterZ + 0.44,
      0.5,
    );

    if (lot.floors >= 4) {
      const bulkX = frontX + intoBuilding * 3.4;
      const bulkZ = lot.zMax - 2.6;
      pushWallBlock(
        pos,
        uv,
        bulkX - 1.1,
        bulkX + 1.1,
        lot.wallHeight - 0.1,
        lot.wallHeight + 1.95,
        bulkZ - 1.2,
        bulkZ + 1.2,
        0.42,
        uvOff,
      );
    }
  }

  const addBucketMesh = (
    name: string,
    pos: number[],
    uv: number[] | null,
    mat: THREE.Material,
    castShadow = true,
  ) => {
    if (pos.length === 0) return;
    const mesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(pos, uv ?? undefined)),
      mat,
    );
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    bigGroup.add(mesh);
  };

  addBucketMesh('Env_Buildings_RedBrickMassing', matBuckets.brick.pos, matBuckets.brick.uv, mats.matBrick);
  addBucketMesh('Env_Buildings_BrownstoneMassing', matBuckets.brownstone.pos, matBuckets.brownstone.uv, mats.matBrownstone);
  addBucketMesh('Env_Buildings_CharcoalMassing', matBuckets.charcoal.pos, matBuckets.charcoal.uv, mats.matCharcoal);
  addBucketMesh('Env_Buildings_StonePlinths', plinthPos, plinthUv, mats.matStoopStone);
  addBucketMesh('Env_Buildings_RoofCoping', copingPos, copingUv, mats.matLimestone);
  addBucketMesh('Env_Buildings_RecessedCavities', voidPos, null, mats.matInteriorVoid, false);
}

/**
 * Step 2B (MEDIUM):
 * Builds projecting brownstone/tenement stoops with stone steps & iron railings,
 * protruding window sills & lintels, inner window sash frames, bracketed roof
 * cornices with dentil blocks, and multi-story wrought-iron fire escapes.
 */
export function buildBuildingsMediumLayer(
  mediumGroup: THREE.Group,
  registerGeo: (geo: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: BuildingMaterials,
): void {
  const stoneTrimPos: number[] = [];
  const stoneTrimUv: number[] = [];
  const stoopPos: number[] = [];
  const stoopUv: number[] = [];
  const sashPos: number[] = [];
  const ironPos: number[] = [];

  for (const lot of BUILDING_LOTS) {
    const frontX = buildingLineX(lot.side); // -6.8 or +6.8
    const intoBuilding = lot.side; // -1 on Right, +1 on Left
    const intoStreet = -lot.side; // +1 on Right, -1 on Left

    const bays = computeLotBays(lot);
    const floorWindows = computeLotFloorWindows(lot);
    const doorBay = bays[lot.doorBayIndex];

    // -----------------------------------------------------------------------
    // 1. Projecting Bracketed Roof Cornice + Dentil Blocks along Z
    // -----------------------------------------------------------------------
    const corniceY = lot.wallHeight - 0.12;
    // Lower fascia band
    const lowerProjX = frontX + intoStreet * 0.24;
    pushWallBlock(
      stoneTrimPos,
      stoneTrimUv,
      Math.min(frontX, lowerProjX),
      Math.max(frontX, lowerProjX),
      corniceY - 0.22,
      corniceY,
      lot.zMin + 0.04,
      lot.zMax - 0.04,
      0.55,
    );
    // Upper projecting crown lip
    const upperProjX = frontX + intoStreet * 0.44;
    pushWallBlock(
      stoneTrimPos,
      stoneTrimUv,
      Math.min(frontX, upperProjX),
      Math.max(frontX, upperProjX),
      corniceY + 0.06,
      corniceY + 0.24,
      lot.zMin + 0.02,
      lot.zMax - 0.02,
      0.55,
    );
    // Dentil brackets spaced along cornice
    const bracketCount = Math.max(8, Math.floor((lot.zMax - lot.zMin) * 1.45));
    const bracketOutX = frontX + intoStreet * 0.34;
    for (let bi = 0; bi < bracketCount; bi++) {
      const bz = lot.zMin + 0.28 + ((bi + 0.5) / bracketCount) * (lot.zMax - lot.zMin - 0.56);
      pushWallBlock(
        stoneTrimPos,
        stoneTrimUv,
        Math.min(frontX, bracketOutX),
        Math.max(frontX, bracketOutX),
        corniceY - 0.36,
        corniceY + 0.06,
        bz - 0.08,
        bz + 0.08,
        0.55,
      );
    }

    // -----------------------------------------------------------------------
    // 2. Window Sills, Lintels, Sash Frames & Meeting Rails
    // -----------------------------------------------------------------------
    const sashX0 = frontX + intoBuilding * 0.24;
    const sashX1 = frontX + intoBuilding * 0.31;
    const sashMinX = Math.min(sashX0, sashX1);
    const sashMaxX = Math.max(sashX0, sashX1);

    const sillInnerX = frontX + intoBuilding * 0.22;
    const sillOuterX = frontX + intoStreet * 0.11;
    const sillMinX = Math.min(sillInnerX, sillOuterX);
    const sillMaxX = Math.max(sillInnerX, sillOuterX);

    const lintelInnerX = frontX + intoBuilding * 0.14;
    const lintelOuterX = frontX + intoStreet * 0.14;
    const lintelMinX = Math.min(lintelInnerX, lintelOuterX);
    const lintelMaxX = Math.max(lintelInnerX, lintelOuterX);

    for (let fi = 0; fi < floorWindows.length; fi++) {
      const fw = floorWindows[fi];
      for (let bi = 0; bi < bays.length; bi++) {
        const bay = bays[bi];
        if (fi === 0 && bi === lot.doorBayIndex) continue;

        // Sloped stone sill
        pushWallBlock(
          stoneTrimPos,
          stoneTrimUv,
          sillMinX,
          sillMaxX,
          fw.yMin - 0.1,
          fw.yMin + 0.015,
          bay.zMin - 0.08,
          bay.zMax + 0.08,
          0.55,
        );

        // Projecting lintel hood + keystone block
        pushWallBlock(
          stoneTrimPos,
          stoneTrimUv,
          lintelMinX,
          lintelMaxX,
          fw.yMax - 0.01,
          fw.yMax + 0.18,
          bay.zMin - 0.09,
          bay.zMax + 0.09,
          0.55,
        );
        const keyOutX = frontX + intoStreet * 0.17;
        pushWallBlock(
          stoneTrimPos,
          stoneTrimUv,
          Math.min(frontX, keyOutX),
          Math.max(frontX, keyOutX),
          fw.yMax - 0.02,
          fw.yMax + 0.22,
          bay.zCenter - 0.11,
          bay.zCenter + 0.11,
          0.55,
        );

        // Outer window frame jambs + horizontal double-hung sash meeting rail
        const frameT = 0.055;
        pushWallBlock(sashPos, null, sashMinX, sashMaxX, fw.yMin + 0.01, fw.yMax - 0.01, bay.zMin, bay.zMin + frameT);
        pushWallBlock(sashPos, null, sashMinX, sashMaxX, fw.yMin + 0.01, fw.yMax - 0.01, bay.zMax - frameT, bay.zMax);
        pushWallBlock(sashPos, null, sashMinX, sashMaxX, fw.yMin + 0.01, fw.yMin + 0.01 + frameT, bay.zMin, bay.zMax);
        pushWallBlock(sashPos, null, sashMinX, sashMaxX, fw.yMax - 0.01 - frameT, fw.yMax - 0.01, bay.zMin, bay.zMax);
        const midY = (fw.yMin + fw.yMax) * 0.5;
        pushWallBlock(sashPos, null, sashMinX, sashMaxX, midY - 0.028, midY + 0.028, bay.zMin, bay.zMax);
        // Subtle vertical muntin mullion
        pushWallBlock(sashPos, null, sashMinX, sashMaxX, fw.yMin + 0.04, fw.yMax - 0.04, bay.zCenter - 0.018, bay.zCenter + 0.018);
      }
    }

    // -----------------------------------------------------------------------
    // 3. Doorway Architrave + Brownstone Stoops (or Cutout-Safe Threshold)
    // -----------------------------------------------------------------------
    const doorMinY = lot.hasStoop ? 0.84 : 0.02;
    const doorMaxY = lot.hasStoop ? 3.16 : 2.52;
    const doorZ0 = doorBay.zMin - (lot.hasStoop ? 0 : 0.06);
    const doorZ1 = doorBay.zMax + (lot.hasStoop ? 0 : 0.06);

    // Door surround pilasters + header cornice
    const trimOutX = frontX + intoStreet * 0.14;
    const trimMinX = Math.min(frontX + intoBuilding * 0.08, trimOutX);
    const trimMaxX = Math.max(frontX + intoBuilding * 0.08, trimOutX);
    pushWallBlock(stoneTrimPos, stoneTrimUv, trimMinX, trimMaxX, doorMinY, doorMaxY + 0.24, doorZ0 - 0.16, doorZ0, 0.55);
    pushWallBlock(stoneTrimPos, stoneTrimUv, trimMinX, trimMaxX, doorMinY, doorMaxY + 0.24, doorZ1, doorZ1 + 0.16, 0.55);
    pushWallBlock(
      stoneTrimPos,
      stoneTrimUv,
      Math.min(frontX + intoBuilding * 0.08, frontX + intoStreet * 0.24),
      Math.max(frontX + intoBuilding * 0.08, frontX + intoStreet * 0.24),
      doorMaxY,
      doorMaxY + 0.26,
      doorZ0 - 0.22,
      doorZ1 + 0.22,
      0.55,
    );

    if (lot.hasStoop) {
      const steps = 5;
      const landingDepth = 0.36;
      const totalProj = lot.stoopProjection; // ~1.06m
      const stepRun = (totalProj - landingDepth) / (steps - 1);
      const topY = 0.84;
      const riserH = topY / steps;
      const cheekW = 0.16;

      // Top stoop landing flush against doorway
      const landOutX = frontX + intoStreet * landingDepth;
      pushWallBlock(
        stoopPos,
        stoopUv,
        Math.min(frontX + intoBuilding * 0.2, landOutX),
        Math.max(frontX + intoBuilding * 0.2, landOutX),
        0,
        topY,
        doorZ0 - cheekW,
        doorZ1 + cheekW,
        0.5,
      );

      // 4 descending stair treads
      for (let s = 1; s < steps; s++) {
        const xInner = frontX + intoStreet * (landingDepth + (s - 1) * stepRun);
        const xOuter = frontX + intoStreet * (landingDepth + s * stepRun);
        const stepTop = topY - s * riserH;
        pushWallBlock(
          stoopPos,
          stoopUv,
          Math.min(xInner, xOuter),
          Math.max(xInner, xOuter),
          0,
          stepTop,
          doorZ0,
          doorZ1,
          0.5,
        );
      }

      // Flanking masonry cheek walls stepped cleanly along stair profile
      for (const cz of [
        [doorZ0 - cheekW, doorZ0],
        [doorZ1, doorZ1 + cheekW],
      ] as const) {
        const cheekEndX = frontX + intoStreet * totalProj;
        pushWallBlock(
          stoopPos,
          stoopUv,
          Math.min(landOutX, cheekEndX),
          Math.max(landOutX, cheekEndX),
          0,
          0.52,
          cz[0],
          cz[1],
          0.5,
        );
        // Slightly taller mid-cheek shoulder
        const midX = frontX + intoStreet * (landingDepth + stepRun * 1.8);
        pushWallBlock(
          stoopPos,
          stoopUv,
          Math.min(landOutX, midX),
          Math.max(landOutX, midX),
          0.52,
          0.92,
          cz[0],
          cz[1],
          0.5,
        );
        // Top landing cheek cap
        pushWallBlock(
          stoopPos,
          stoopUv,
          Math.min(frontX, landOutX),
          Math.max(frontX, landOutX),
          topY,
          topY + 0.34,
          cz[0],
          cz[1],
          0.5,
        );
      }

      // Dark wrought-iron stoop handrails (newel posts + sloped top bar)
      const railBottomX = frontX + intoStreet * (totalProj - 0.04);
      const railTopX = frontX + intoStreet * 0.14;
      for (const rz of [doorZ0 - cheekW * 0.5, doorZ1 + cheekW * 0.5]) {
        // Bottom newel post
        pushWallBlock(ironPos, null, railBottomX - 0.025, railBottomX + 0.025, 0.52, 1.18, rz - 0.025, rz + 0.025);
        // Mid baluster post
        const midX = (railBottomX + railTopX) * 0.5;
        pushWallBlock(ironPos, null, midX - 0.015, midX + 0.015, 0.72, 1.44, rz - 0.015, rz + 0.015);
        // Top newel post
        pushWallBlock(ironPos, null, railTopX - 0.025, railTopX + 0.025, topY + 0.3, 1.72, rz - 0.025, rz + 0.025);
        // Sloped top handrail bar
        pushSlopedBraceZ(ironPos, null, railBottomX, 1.18, railTopX, 1.72, rz - 0.02, rz + 0.02, 0.022);
        // Lower mid rail
        pushSlopedBraceZ(ironPos, null, railBottomX, 0.85, railTopX, 1.38, rz - 0.012, rz + 0.012, 0.012);
      }
    } else {
      // Cutout-safe shallow stone threshold (max projection <= 0.22m so 1.15m walkway stays open)
      const threshOutX = frontX + intoStreet * Math.min(0.22, lot.stoopProjection);
      pushWallBlock(
        stoopPos,
        stoopUv,
        Math.min(frontX + intoBuilding * 0.28, threshOutX),
        Math.max(frontX + intoBuilding * 0.28, threshOutX),
        0,
        0.14,
        doorZ0 - 0.14,
        doorZ1 + 0.14,
        0.5,
      );
    }

    // -----------------------------------------------------------------------
    // 4. Exterior Black Metal Fire Escapes (Floors 2..N + Drop Ladder)
    // -----------------------------------------------------------------------
    if (lot.hasFireEscape && floorWindows.length >= 2) {
      const b0 = bays[lot.fireEscapeBays[0]];
      const b1 = bays[lot.fireEscapeBays[1]];
      const feZMin = Math.min(b0.zMin, b1.zMin) - 0.2;
      const feZMax = Math.max(b0.zMax, b1.zMax) + 0.2;
      const feProj = 0.86;
      const feOutX = frontX + intoStreet * feProj;
      const feMinX = Math.min(frontX, feOutX);
      const feMaxX = Math.max(frontX, feOutX);

      for (let fi = 1; fi < floorWindows.length; fi++) {
        const fw = floorWindows[fi];
        const deckY = fw.yMin - 0.12;
        const railTopY = deckY + 0.94;
        const railMidY = deckY + 0.48;

        // Balcony outer edge & end steel angle beams
        const barT = 0.036;
        const outerBarX0 = intoStreet > 0 ? feOutX - barT : feOutX;
        const outerBarX1 = intoStreet > 0 ? feOutX : feOutX + barT;
        pushWallBlock(ironPos, null, outerBarX0, outerBarX1, deckY - 0.04, deckY + 0.02, feZMin, feZMax);
        pushWallBlock(ironPos, null, feMinX, feMaxX, deckY - 0.04, deckY + 0.02, feZMin, feZMin + barT);
        pushWallBlock(ironPos, null, feMinX, feMaxX, deckY - 0.04, deckY + 0.02, feZMax - barT, feZMax);

        // Slatted deck grate bars running across Z
        const slats = Math.max(6, Math.floor((feZMax - feZMin) / 0.32));
        for (let si = 1; si < slats; si++) {
          const sz = feZMin + (si / slats) * (feZMax - feZMin);
          pushWallBlock(ironPos, null, feMinX, feMaxX, deckY - 0.02, deckY + 0.015, sz - 0.016, sz + 0.016);
        }

        // Diagonal wall support brackets underneath balcony
        for (const bz of [feZMin + 0.18, (feZMin + feZMax) * 0.5, feZMax - 0.18]) {
          pushSlopedBraceZ(
            ironPos,
            null,
            frontX,
            deckY - 0.55,
            feOutX - intoStreet * 0.08,
            deckY - 0.03,
            bz - 0.02,
            bz + 0.02,
            0.02,
          );
        }

        // Guardrail top + mid rails + vertical picket balusters
        pushWallBlock(ironPos, null, outerBarX0, outerBarX1, railTopY - 0.022, railTopY + 0.022, feZMin, feZMax);
        pushWallBlock(ironPos, null, outerBarX0, outerBarX1, railMidY - 0.014, railMidY + 0.014, feZMin, feZMax);
        pushWallBlock(ironPos, null, feMinX, feMaxX, railTopY - 0.022, railTopY + 0.022, feZMin, feZMin + barT);
        pushWallBlock(ironPos, null, feMinX, feMaxX, railTopY - 0.022, railTopY + 0.022, feZMax - barT, feZMax);

        const pickets = Math.max(8, Math.floor((feZMax - feZMin) / 0.28));
        for (let pi = 0; pi <= pickets; pi++) {
          const pz = feZMin + (pi / pickets) * (feZMax - feZMin);
          pushWallBlock(ironPos, null, outerBarX0 + 0.008, outerBarX1 - 0.008, deckY, railTopY, pz - 0.01, pz + 0.01);
        }

        // Diagonal exterior stair flight connecting floor fi -> fi+1
        if (fi + 1 < floorWindows.length) {
          const nextDeckY = floorWindows[fi + 1].yMin - 0.12;
          const flipDir = fi % 2 === 0;
          const sz0 = flipDir ? feZMin + 0.45 : feZMax - 0.45;
          const sz1 = flipDir ? feZMax - 0.45 : feZMin + 0.45;
          const stInnerX = feOutX - intoStreet * 0.44;
          const stOuterX = feOutX - intoStreet * 0.06;
          const stMinX = Math.min(stInnerX, stOuterX);
          const stMaxX = Math.max(stInnerX, stOuterX);
          const stringerW = 0.024;

          pushSlopedBarX(ironPos, null, stMinX, stMinX + stringerW, deckY + 0.02, sz0, nextDeckY, sz1, 0.032);
          pushSlopedBarX(ironPos, null, stMaxX - stringerW, stMaxX, deckY + 0.02, sz0, nextDeckY, sz1, 0.032);
          // Handrail parallel to stair stringer
          pushSlopedBarX(
            ironPos,
            null,
            stMaxX - stringerW,
            stMaxX,
            deckY + 0.78,
            sz0,
            nextDeckY + 0.76,
            sz1,
            0.016,
          );
          // Open-riser stair treads
          const treads = 8;
          for (let ti = 1; ti < treads; ti++) {
            const t = ti / treads;
            const ty = deckY + (nextDeckY - deckY) * t;
            const tz = sz0 + (sz1 - sz0) * t;
            pushWallBlock(ironPos, null, stMinX + 0.02, stMaxX - 0.02, ty - 0.012, ty + 0.012, tz - 0.075, tz + 0.075);
          }
        }
      }

      // Retracted drop ladder hanging from 2nd-floor balcony down to y = 2.65m (safely overhead!)
      const lowestDeckY = floorWindows[1].yMin - 0.12;
      const dropBottomY = 2.65;
      const ladZ = feZMin + 0.55;
      const ladOutX = feOutX + intoStreet * 0.05;
      const ladInX = feOutX - intoStreet * 0.05;
      const ladMinX = Math.min(ladInX, ladOutX);
      const ladMaxX = Math.max(ladInX, ladOutX);

      pushWallBlock(ironPos, null, ladMinX, ladMaxX, dropBottomY, lowestDeckY + 0.75, ladZ - 0.22, ladZ - 0.18);
      pushWallBlock(ironPos, null, ladMinX, ladMaxX, dropBottomY, lowestDeckY + 0.75, ladZ + 0.18, ladZ + 0.22);
      const rungs = Math.floor((lowestDeckY + 0.5 - dropBottomY) / 0.28);
      for (let ri = 0; ri < rungs; ri++) {
        const ry = dropBottomY + 0.15 + ri * 0.28;
        pushWallBlock(ironPos, null, ladMinX + 0.01, ladMaxX - 0.01, ry - 0.01, ry + 0.01, ladZ - 0.19, ladZ + 0.19);
      }
    }
  }

  const addMediumMesh = (
    name: string,
    pos: number[],
    uv: number[] | null,
    mat: THREE.Material,
  ) => {
    if (pos.length === 0) return;
    const mesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(pos, uv ?? undefined)),
      mat,
    );
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mediumGroup.add(mesh);
  };

  addMediumMesh('Env_Buildings_CornicesSillsLintels', stoneTrimPos, stoneTrimUv, mats.matLimestone);
  addMediumMesh('Env_Buildings_Stoops', stoopPos, stoopUv, mats.matStoopStone);
  addMediumMesh('Env_Buildings_WindowSashes', sashPos, null, mats.matWindowSash);
  addMediumMesh('Env_Buildings_FireEscapesAndRailings', ironPos, null, mats.matWroughtIron);
}

/**
 * Emits a vertical planar quad on a facade facing +/- X with exact UV [0..1] bounds
 * for glowing rooms, grime streaks, or street posters.
 */
function pushFacadeQuad(
  bucket: number[],
  uvBucket: number[],
  x: number,
  facingSign: -1 | 1, // +1 faces +X (Right row), -1 faces -X (Left row)
  y0: number,
  y1: number,
  z0: number,
  z1: number,
): void {
  if (facingSign > 0) {
    // Facing +X: CCW looking from +X toward -X
    pushQuad(bucket, [x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]);
    pushQuadUv(uvBucket, [0, 0], [1, 0], [1, 1], [0, 1]);
  } else {
    // Facing -X: CCW looking from -X toward +X
    pushQuad(bucket, [x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]);
    pushQuadUv(uvBucket, [0, 0], [1, 0], [1, 1], [0, 1]);
  }
}

/**
 * Step 2C (SMALL):
 * Builds dark reflective nocturnal window glazing, 4 dim warm amber lit rooms,
 * paneled entry doors & transoms + brass buzzer plates, rainwater downspouts,
 * electrical conduits + meter boxes, basement security grates, runoff grime
 * streaks under sills, and torn ground-level street posters.
 */
export function buildBuildingsSmallLayer(
  smallGroup: THREE.Group,
  registerGeo: (geo: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: BuildingMaterials,
): void {
  const glassDarkPos: number[] = [];
  const glassDarkUv: number[] = [];
  const glassWarmPos: number[] = [];
  const glassWarmUv: number[] = [];
  const glassDimAmberPos: number[] = [];
  const glassDimAmberUv: number[] = [];
  const doorPos: number[] = [];
  const brassPos: number[] = [];
  const pipePos: number[] = [];
  const grimePos: number[] = [];
  const grimeUv: number[] = [];
  const posterPos: number[] = [];
  const posterUv: number[] = [];

  for (let lotIdx = 0; lotIdx < BUILDING_LOTS.length; lotIdx++) {
    const lot = BUILDING_LOTS[lotIdx];
    const frontX = buildingLineX(lot.side); // -6.8 or +6.8
    const intoBuilding = lot.side; // -1 Right, +1 Left
    const intoStreet = -lot.side; // +1 Right, -1 Left (also normal direction!)

    const bays = computeLotBays(lot);
    const floorWindows = computeLotFloorWindows(lot);
    const doorBay = bays[lot.doorBayIndex];

    // -----------------------------------------------------------------------
    // 1. Recessed Window Glazing (Dark Glass + 4 Dim Warm Amber Lit Rooms)
    // -----------------------------------------------------------------------
    const glassX = frontX + intoBuilding * 0.305;
    for (let fi = 0; fi < floorWindows.length; fi++) {
      const fw = floorWindows[fi];
      for (let bi = 0; bi < bays.length; bi++) {
        const bay = bays[bi];
        if (fi === 0 && bi === lot.doorBayIndex) continue;

        const litSpec = lot.litWindows.find((lw) => lw.floor === fi && lw.bay === bi);
        if (litSpec) {
          if (litSpec.tint === 'warm') {
            pushFacadeQuad(
              glassWarmPos,
              glassWarmUv,
              glassX,
              intoStreet as -1 | 1,
              fw.yMin + 0.03,
              fw.yMax - 0.03,
              bay.zMin + 0.03,
              bay.zMax - 0.03,
            );
          } else {
            pushFacadeQuad(
              glassDimAmberPos,
              glassDimAmberUv,
              glassX,
              intoStreet as -1 | 1,
              fw.yMin + 0.03,
              fw.yMax - 0.03,
              bay.zMin + 0.03,
              bay.zMax - 0.03,
            );
          }
        } else {
          pushFacadeQuad(
            glassDarkPos,
            glassDarkUv,
            glassX,
            intoStreet as -1 | 1,
            fw.yMin + 0.03,
            fw.yMax - 0.03,
            bay.zMin + 0.03,
            bay.zMax - 0.03,
          );
        }

        // Subtle dark water-runoff grime streak underneath every window sill
        const grimeX = frontX + intoStreet * 0.008;
        const streakLen = 0.65 + ((lotIdx + fi + bi) % 3) * 0.22;
        pushFacadeQuad(
          grimePos,
          grimeUv,
          grimeX,
          intoStreet as -1 | 1,
          Math.max(0.08, fw.yMin - 0.1 - streakLen),
          fw.yMin - 0.09,
          bay.zMin + 0.04,
          bay.zMax - 0.04,
        );
      }
    }

    // -----------------------------------------------------------------------
    // 2. Paneled Entry Door, Transom Glass & Brass Buzzer Intercom
    // -----------------------------------------------------------------------
    const doorMinY = lot.hasStoop ? 0.84 : 0.02;
    const doorMaxY = lot.hasStoop ? 3.16 : 2.52;
    const transomSplitY = doorMaxY - 0.42;
    const doorInX = frontX + intoBuilding * 0.36;
    const doorOutX = frontX + intoBuilding * 0.27;
    const doorMinX = Math.min(doorInX, doorOutX);
    const doorMaxX = Math.max(doorInX, doorOutX);
    const dz0 = doorBay.zMin + 0.04;
    const dz1 = doorBay.zMax - 0.04;

    // Wood door slab + recessed stiles & cross rails
    pushWallBlock(doorPos, null, doorMinX, doorMaxX, doorMinY, transomSplitY, dz0, dz1);
    // Raised door frame stiles
    const stileOutX = frontX + intoBuilding * 0.23;
    const stileMinX = Math.min(doorOutX, stileOutX);
    const stileMaxX = Math.max(doorOutX, stileOutX);
    pushWallBlock(doorPos, null, stileMinX, stileMaxX, doorMinY, doorMaxY, dz0 - 0.04, dz0 + 0.07);
    pushWallBlock(doorPos, null, stileMinX, stileMaxX, doorMinY, doorMaxY, dz1 - 0.07, dz1 + 0.04);
    pushWallBlock(doorPos, null, stileMinX, stileMaxX, transomSplitY - 0.04, transomSplitY + 0.04, dz0, dz1);
    // Transom dark glass pane above doorway
    pushFacadeQuad(
      glassDarkPos,
      glassDarkUv,
      doorOutX - intoStreet * 0.01,
      intoStreet as -1 | 1,
      transomSplitY + 0.05,
      doorMaxY - 0.05,
      dz0 + 0.06,
      dz1 - 0.06,
    );

    // Brass doorknob + vestibule intercom buzzer plate
    const knobX = frontX + intoBuilding * 0.22;
    pushWallBlock(
      brassPos,
      null,
      knobX - 0.022,
      knobX + 0.022,
      doorMinY + 0.96,
      doorMinY + 1.06,
      dz1 - 0.18,
      dz1 - 0.11,
    );
    const buzzX = frontX + intoStreet * 0.02;
    pushWallBlock(
      brassPos,
      null,
      Math.min(frontX, buzzX),
      Math.max(frontX, buzzX),
      doorMinY + 1.18,
      doorMinY + 1.38,
      doorBay.zMax + 0.18,
      doorBay.zMax + 0.3,
    );

    // -----------------------------------------------------------------------
    // 3. Rainwater Downspouts, Conduits, Utility Meter Boxes & Grates
    // -----------------------------------------------------------------------
    const downZ = lot.zMin + lot.downspoutZOffset;
    const pipeOutX = frontX + intoStreet * 0.09;
    const pipeInX = frontX + intoStreet * 0.015;
    const pipeMinX = Math.min(pipeInX, pipeOutX);
    const pipeMaxX = Math.max(pipeInX, pipeOutX);

    // Full-height rainwater downspout
    pushWallBlock(pipePos, null, pipeMinX, pipeMaxX, 0.04, lot.wallHeight - 0.22, downZ - 0.04, downZ + 0.04);
    // Downspout wall mounting brackets every 2.8m
    for (let my = 1.4; my < lot.wallHeight - 0.5; my += 2.8) {
      pushWallBlock(
        pipePos,
        null,
        Math.min(frontX, pipeOutX + intoStreet * 0.015),
        Math.max(frontX, pipeOutX + intoStreet * 0.015),
        my - 0.025,
        my + 0.025,
        downZ - 0.075,
        downZ + 0.075,
      );
    }

    // Electrical meter box + vertical conduit riser near ground floor (kept clear of Lot R3's cutout zone)
    const meterZ = lot.id === 'R3_CutoutTenement' ? lot.zMax - 0.72 : lot.zMin + 0.88;
    const meterOutX = frontX + intoStreet * 0.11;
    pushWallBlock(
      pipePos,
      null,
      Math.min(frontX, meterOutX),
      Math.max(frontX, meterOutX),
      1.12,
      1.54,
      meterZ - 0.16,
      meterZ + 0.16,
    );
    pushWallBlock(
      pipePos,
      null,
      Math.min(frontX, frontX + intoStreet * 0.04),
      Math.max(frontX, frontX + intoStreet * 0.04),
      0.04,
      3.8,
      meterZ - 0.018,
      meterZ + 0.018,
    );

    // Basement window security bars along sidewalk plinth on stoop buildings
    if (lot.hasStoop) {
      for (let bi = 0; bi < bays.length; bi++) {
        if (bi === lot.doorBayIndex) continue;
        const bay = bays[bi];
        const grateOutX = frontX + intoBuilding * 0.04;
        const grateInX = frontX + intoBuilding * 0.09;
        const gMinX = Math.min(grateInX, grateOutX);
        const gMaxX = Math.max(grateInX, grateOutX);
        for (let b = -2; b <= 2; b++) {
          const bz = bay.zCenter + b * 0.2;
          pushWallBlock(pipePos, null, gMinX, gMaxX, 0.16, 0.68, bz - 0.012, bz + 0.012);
        }
      }
    }

    // Torn street wheatpaste posters on selected brick piers
    if (lotIdx % 2 === 0 && lot.id !== 'R3_CutoutTenement') {
      const pBay = bays[0];
      const pz = Math.max(lot.zMin + 0.55, pBay.zMin - 0.45);
      const px = frontX + intoStreet * 0.012;
      pushFacadeQuad(posterPos, posterUv, px, intoStreet as -1 | 1, 1.32, 1.88, pz - 0.18, pz + 0.18);
    }
  }

  const addSmallMesh = (
    name: string,
    pos: number[],
    uv: number[] | null,
    mat: THREE.Material,
    castShadow = false,
  ) => {
    if (pos.length === 0) return;
    const mesh = new THREE.Mesh(
      registerGeo(buildGeometryFromBuckets(pos, uv ?? undefined)),
      mat,
    );
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    smallGroup.add(mesh);
  };

  addSmallMesh('Env_Buildings_DarkGlass', glassDarkPos, glassDarkUv, mats.matGlassDark);
  addSmallMesh('Env_Buildings_AmberLitWindows', glassWarmPos, glassWarmUv, mats.matGlassWarm);
  addSmallMesh('Env_Buildings_DimAmberWindows', glassDimAmberPos, glassDimAmberUv, mats.matGlassDimAmber);
  addSmallMesh('Env_Buildings_EntryDoors', doorPos, null, mats.matEntryDoor, true);
  addSmallMesh('Env_Buildings_BrassBuzzers', brassPos, null, mats.matBrass);
  addSmallMesh('Env_Buildings_DownspoutsAndConduit', pipePos, null, mats.matWroughtIron, true);
  addSmallMesh('Env_Buildings_RunoffGrime', grimePos, grimeUv, mats.matGrimeStreak);
  addSmallMesh('Env_Buildings_WheatpastePosters', posterPos, posterUv, mats.matPosterPaper);
}

