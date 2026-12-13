import * as THREE from 'three';
import { EvanPoseId, EvanPoseOverrides } from '../types';

export interface EvanLegsBootsRig {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
  applyPose: (
    pose: EvanPoseId,
    elapsedSec: number,
    animated: boolean,
    overrides?: EvanPoseOverrides,
  ) => number;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

type Pt3 = [number, number, number];

const MAT_DENIM_MAIN = 0;
const MAT_DENIM_SHADE = 1;
const MAT_DENIM_HIGHLIGHT = 2;

const MAT_BOOT_UPPER = 0;
const MAT_BOOT_SHADE = 1;
const MAT_BOOT_SOLE = 2;

function mirrorX(p: Pt3): Pt3 {
  return [-p[0], p[1], p[2]];
}

function pushTri(bucket: number[], a: Pt3, b: Pt3, c: Pt3): void {
  bucket.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

function pushQuad(bucket: number[], a: Pt3, b: Pt3, c: Pt3, d: Pt3): void {
  pushTri(bucket, a, b, c);
  pushTri(bucket, a, c, d);
}

function pushMirroredQuad(bucket: number[], a: Pt3, b: Pt3, c: Pt3, d: Pt3): void {
  pushQuad(bucket, a, b, c, d);
  pushQuad(bucket, mirrorX(b), mirrorX(a), mirrorX(d), mirrorX(c));
}

function pushMirroredTri(bucket: number[], a: Pt3, b: Pt3, c: Pt3): void {
  pushTri(bucket, a, b, c);
  pushTri(bucket, mirrorX(b), mirrorX(a), mirrorX(c));
}

/**
 * Builds an 8-sided tapered low-poly tube geometry from stacked profile rings
 * ordered bottom-to-top, with outward normals and optional top/bottom end caps.
 */
function createFacetedTubeGeometry(
  rings: Array<{
    y: number;
    rx: number;
    rz: number;
    offsetX?: number;
    offsetZ?: number;
    matIndex?: number;
  }>,
  capTopMat: number | null,
  capBottomMat: number | null,
): THREE.BufferGeometry {
  const segs = 8;
  const buckets: [number[], number[], number[]] = [[], [], []];

  const ringPts: Pt3[][] = rings.map((ring) => {
    const pts: Pt3[] = [];
    const ox = ring.offsetX ?? 0;
    const oz = ring.offsetZ ?? 0;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 + Math.PI / segs;
      pts.push([ox + Math.cos(a) * ring.rx, ring.y, oz + Math.sin(a) * ring.rz]);
    }
    return pts;
  });

  for (let r = 0; r < rings.length - 1; r++) {
    const matIdx = rings[r].matIndex ?? 0;
    const lo = ringPts[r];
    const hi = ringPts[r + 1];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      // Slight subtle facet variation on inner seam / front crease for low-poly denim planes
      const quadMat = matIdx === 0 && (i === 1 || i === 5) ? MAT_DENIM_HIGHLIGHT : matIdx;
      pushQuad(buckets[quadMat], lo[i], hi[i], hi[next], lo[next]);
    }
  }

  if (capBottomMat !== null) {
    const first = rings[0];
    const center: Pt3 = [first.offsetX ?? 0, first.y, first.offsetZ ?? 0];
    const pts = ringPts[0];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      pushTri(buckets[capBottomMat], pts[i], pts[next], center);
    }
  }

  if (capTopMat !== null) {
    const last = rings[rings.length - 1];
    const center: Pt3 = [last.offsetX ?? 0, last.y, last.offsetZ ?? 0];
    const pts = ringPts[ringPts.length - 1];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      pushTri(buckets[capTopMat], pts[next], pts[i], center);
    }
  }

  const totalFloats = buckets.reduce((sum, b) => sum + b.length, 0);
  const merged = new Float32Array(totalFloats);
  const geom = new THREE.BufferGeometry();

  let vertexCursor = 0;
  let floatCursor = 0;
  buckets.forEach((bucket, matIndex) => {
    if (bucket.length === 0) return;
    merged.set(bucket, floatCursor);
    const vertCount = bucket.length / 3;
    geom.addGroup(vertexCursor, vertCount, matIndex);
    vertexCursor += vertCount;
    floatCursor += bucket.length;
  });

  geom.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Builds the flat-shaded denim pelvis/hip block that tucks cleanly up inside
 * the hoodie hem (y = -0.485 down to -0.605) so torso lean never opens a gap.
 */
function createPelvisDenimGeometry(): THREE.BufferGeometry {
  // Half-grid rows r=0..3 (bottom-to-top) x cols c=0..6 (back center -> +X hip -> front center)
  const rows: Pt3[][] = [
    // r=0: Crotch & Upper Thigh Saddle (y = -0.605)
    [
      [0.0, -0.605, -0.072],
      [0.056, -0.602, -0.076],
      [0.114, -0.598, -0.058],
      [0.144, -0.595, -0.002],
      [0.116, -0.598, 0.062],
      [0.058, -0.602, 0.082],
      [0.0, -0.605, 0.080],
    ],
    // r=1: Mid Seat & Hip Joint Center (y = -0.560)
    [
      [0.0, -0.560, -0.092],
      [0.062, -0.560, -0.088],
      [0.122, -0.560, -0.064],
      [0.154, -0.560, -0.002],
      [0.124, -0.560, 0.070],
      [0.064, -0.560, 0.094],
      [0.0, -0.560, 0.096],
    ],
    // r=2: Upper Hips / Hoodie Hem Seam Level (y = -0.525)
    [
      [0.0, -0.525, -0.094],
      [0.062, -0.525, -0.090],
      [0.120, -0.525, -0.064],
      [0.152, -0.525, -0.002],
      [0.124, -0.525, 0.070],
      [0.064, -0.525, 0.095],
      [0.0, -0.525, 0.098],
    ],
    // r=3: Waistband Tuck tucked inside Hoodie Ribbed Waistband (y = -0.485)
    [
      [0.0, -0.485, -0.086],
      [0.056, -0.485, -0.082],
      [0.108, -0.485, -0.058],
      [0.138, -0.485, -0.002],
      [0.112, -0.485, 0.064],
      [0.058, -0.485, 0.086],
      [0.0, -0.485, 0.088],
    ],
  ];

  const buckets: [number[], number[], number[]] = [[], [], []];
  const mainBucket = buckets[MAT_DENIM_MAIN];
  const shadeBucket = buckets[MAT_DENIM_SHADE];
  const hiBucket = buckets[MAT_DENIM_HIGHLIGHT];

  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < rows[0].length - 1; c++) {
      const bucket = r === 2 ? shadeBucket : c === 4 ? hiBucket : mainBucket;
      pushMirroredQuad(bucket, rows[r][c], rows[r + 1][c], rows[r + 1][c + 1], rows[r][c + 1]);
    }
  }

  // Watertight top & bottom caps
  const topCenter: Pt3 = [0, -0.485, 0];
  const botCenter: Pt3 = [0, -0.605, 0];
  for (let c = 0; c < rows[0].length - 1; c++) {
    pushMirroredTri(shadeBucket, rows[3][c + 1], rows[3][c], topCenter);
    pushMirroredTri(shadeBucket, rows[0][c], rows[0][c + 1], botCenter);
  }

  const totalFloats = buckets.reduce((sum, b) => sum + b.length, 0);
  const merged = new Float32Array(totalFloats);
  const geom = new THREE.BufferGeometry();

  let vertexCursor = 0;
  let floatCursor = 0;
  buckets.forEach((bucket, matIndex) => {
    if (bucket.length === 0) return;
    merged.set(bucket, floatCursor);
    const vertCount = bucket.length / 3;
    geom.addGroup(vertexCursor, vertCount, matIndex);
    vertexCursor += vertCount;
    floatCursor += bucket.length;
  });

  geom.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Builds a worn low-poly dark work boot centered at AnklePivot (0, 0, 0),
 * with collar tucked cleanly inside the denim cuff (+0.030) and lugged tread
 * grounded strictly at y = -0.085.
 */
function createWorkBootGeometry(sign: 1 | -1): THREE.BufferGeometry {
  const buckets: [number[], number[], number[]] = [[], [], []];
  const upperBucket = buckets[MAT_BOOT_UPPER];
  const shadeBucket = buckets[MAT_BOOT_SHADE];
  const soleBucket = buckets[MAT_BOOT_SOLE];

  // 1. Octagonal ankle shaft & collar (+0.030 down to -0.036 tucked cleanly inside denim cuff & boot body)
  const collarSegs = 8;
  const collarTop: Pt3[] = [];
  const collarBase: Pt3[] = [];
  for (let i = 0; i < collarSegs; i++) {
    const a = (i / collarSegs) * Math.PI * 2 + Math.PI / collarSegs;
    const cx = Math.cos(a);
    const sz = Math.sin(a);
    collarTop.push([cx * 0.041, 0.030, sz * 0.044 - 0.002]);
    collarBase.push([cx * 0.044, -0.036, sz * 0.048 - 0.002]);
  }
  for (let i = 0; i < collarSegs; i++) {
    const next = (i + 1) % collarSegs;
    const isFront = i === 1 || i === 2;
    pushQuad(isFront ? shadeBucket : upperBucket, collarBase[i], collarTop[i], collarTop[next], collarBase[next]);
  }
  // Collar top cap facing +Y
  const collarCenter: Pt3 = [0, 0.030, -0.002];
  for (let i = 0; i < collarSegs; i++) {
    const next = (i + 1) % collarSegs;
    pushTri(shadeBucket, collarTop[next], collarTop[i], collarCenter);
  }

  // 2. Boot body & toe-box upper (-0.025 down to welt seam at -0.062)
  // Asymmetric slight inward/outward foot contour based on side sign
  const inX = -sign * 0.048;
  const outX = sign * 0.053;
  const minX = Math.min(inX, outX);
  const maxX = Math.max(inX, outX);
  const midInX = -sign * 0.042;
  const midOutX = sign * 0.046;
  const toeMinX = Math.min(midInX, midOutX);
  const toeMaxX = Math.max(midInX, midOutX);

  const upperDeck: Pt3[] = [
    [minX * 0.88, -0.025, -0.058], // 0: heel back-left
    [maxX * 0.88, -0.025, -0.058], // 1: heel back-right
    [maxX * 0.94, -0.028, 0.055], // 2: vamp mid-right
    [toeMaxX * 0.92, -0.038, 0.125], // 3: toe-box top-right
    [toeMaxX * 0.68, -0.046, 0.158], // 4: toe tip-right
    [toeMinX * 0.68, -0.046, 0.158], // 5: toe tip-left
    [toeMinX * 0.92, -0.038, 0.125], // 6: toe-box top-left
    [minX * 0.94, -0.028, 0.055], // 7: vamp mid-left
  ];

  const weltRing: Pt3[] = [
    [minX * 0.96, -0.062, -0.066],
    [maxX * 0.96, -0.062, -0.066],
    [maxX, -0.062, 0.058],
    [toeMaxX, -0.062, 0.132],
    [toeMaxX * 0.72, -0.062, 0.166],
    [toeMinX * 0.72, -0.062, 0.166],
    [toeMinX, -0.062, 0.132],
    [minX, -0.062, 0.058],
  ];

  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    const isVamp = i === 2 || i === 6 || i === 3 || i === 5;
    pushQuad(isVamp ? shadeBucket : upperBucket, weltRing[i], upperDeck[i], upperDeck[next], weltRing[next]);
  }
  // Top heel counter deck, sloped vamp/tongue, and rounded toe cap — all facing outward (+Y / +Z)
  pushQuad(upperBucket, upperDeck[0], upperDeck[7], upperDeck[2], upperDeck[1]);
  pushQuad(shadeBucket, upperDeck[7], upperDeck[6], upperDeck[3], upperDeck[2]);
  pushQuad(upperBucket, upperDeck[6], upperDeck[5], upperDeck[4], upperDeck[3]);

  // 3. Midsole & thick lugged outsole rim (-0.062 down to -0.077)
  const soleBotRing: Pt3[] = weltRing.map(([x, , z]) => [x * 1.03, -0.077, z + (z > 0.1 ? 0.004 : -0.002)]);
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    pushQuad(soleBucket, soleBotRing[i], weltRing[i], weltRing[next], soleBotRing[next]);
  }
  // Recessed sole underside at -0.077 facing -Y
  const soleCenter: Pt3 = [0, -0.077, 0.048];
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    pushTri(soleBucket, soleBotRing[i], soleBotRing[next], soleCenter);
  }

  // 4. Deep lugged sole tread cleats (-0.077 down to grounded floor y = -0.085)
  const addTreadLug = (zMin: number, zMax: number, halfW: number) => {
    const t: Pt3[] = [
      [-halfW, -0.076, zMin],
      [halfW, -0.076, zMin],
      [halfW, -0.076, zMax],
      [-halfW, -0.076, zMax],
    ];
    const b: Pt3[] = [
      [-halfW * 0.92, -0.085, zMin + 0.002],
      [halfW * 0.92, -0.085, zMin + 0.002],
      [halfW * 0.92, -0.085, zMax - 0.002],
      [-halfW * 0.92, -0.085, zMax - 0.002],
    ];
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      pushQuad(soleBucket, b[i], t[i], t[next], b[next]);
    }
    // Bottom tread face facing -Y
    pushQuad(soleBucket, b[0], b[1], b[2], b[3]);
  };

  // Heel lug block + 3 forefoot tread bars
  addTreadLug(-0.062, -0.005, 0.043);
  addTreadLug(0.038, 0.068, 0.045);
  addTreadLug(0.082, 0.114, 0.042);
  addTreadLug(0.126, 0.156, 0.032);

  const totalFloats = buckets.reduce((sum, b) => sum + b.length, 0);
  const merged = new Float32Array(totalFloats);
  const geom = new THREE.BufferGeometry();

  let vertexCursor = 0;
  let floatCursor = 0;
  buckets.forEach((bucket, matIndex) => {
    if (bucket.length === 0) return;
    merged.set(bucket, floatCursor);
    const vertCount = bucket.length / 3;
    geom.addGroup(vertexCursor, vertCount, matIndex);
    vertexCursor += vertCount;
    floatCursor += bucket.length;
  });

  geom.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

interface LegSideHandles {
  hipPivot: THREE.Group;
  kneePivot: THREE.Group;
  anklePivot: THREE.Group;
}

export const EVAN_WALK_STRIDE_SPEED = 3.5;

export interface EvanWalkLegSample {
  hipRx: number;
  kneeRx: number;
  footRx: number;
  heelYFromHips: number;
  toeYFromHips: number;
}

export interface EvanWalkKinematics {
  stride: number;
  left: EvanWalkLegSample;
  right: EvanWalkLegSample;
  pelvisYOffset: number;
}

function solveWalkLeg(phase: number): EvanWalkLegSample {
  // Negative hipRx swings leg forward (+Z); positive hipRx propels stance leg backward (-Z)
  const hipRx = -Math.sin(phase) * 0.29;
  // Swing phase occurs when cos(phase) > 0 (leg traveling backward -> forward)
  const swingLift = Math.max(0, Math.cos(phase + 0.25));
  const stanceLoad = Math.max(0, Math.sin(phase - 0.9)) * Math.max(0, -Math.cos(phase)) * 0.11;
  const kneeRx = 0.06 + swingLift * 0.42 + stanceLoad;

  // World-space boot pitch: negative = dorsiflexion (heel strike), positive = plantarflexion (toe push-off)
  const heelStrike = Math.pow(Math.max(0, Math.sin(phase - 0.15)), 3) * -0.22;
  const pushOff = Math.pow(Math.max(0, -Math.sin(phase - 0.20)), 2) * 0.34;
  const swingClear = Math.max(0, Math.cos(phase)) * -0.10;
  const targetWorldFootRx = heelStrike + pushOff + swingClear;
  const footRx = targetWorldFootRx - (hipRx + kneeRx);

  const ankleY = -0.380 * Math.cos(hipRx) - 0.355 * Math.cos(hipRx + kneeRx);
  const heelYFromHips =
    ankleY - 0.085 * Math.cos(targetWorldFootRx) - -0.066 * Math.sin(targetWorldFootRx);
  const toeYFromHips =
    ankleY - 0.085 * Math.cos(targetWorldFootRx) - 0.160 * Math.sin(targetWorldFootRx);

  return { hipRx, kneeRx, footRx, heelYFromHips, toeYFromHips };
}

export function computeEvanWalkKinematics(elapsedSec: number, animated: boolean): EvanWalkKinematics {
  const t = animated ? elapsedSec : 0;
  const stride = t * EVAN_WALK_STRIDE_SPEED;
  const left = solveWalkLeg(stride);
  const right = solveWalkLeg(stride + Math.PI);
  const lowestFromHips = Math.min(
    left.heelYFromHips,
    left.toeYFromHips,
    right.heelYFromHips,
    right.toeYFromHips,
  );
  // Lock lowest stance contact strictly to y = 0 (hips rest at 0.820m in A-Pose)
  const pelvisYOffset = -0.820 - lowestFromHips;
  return { stride, left, right, pelvisYOffset };
}

const LEG_THIGH_LEN = 0.380;
const LEG_SHIN_LEN = 0.355;
const BOOT_SOLE_OFFSET = 0.085;
const HIPS_REST_Y = 0.820;

const STAIR_HOLD_SEC = 0.30;
const STAIR_STEP_DUR_SEC = 0.74;
const STAIR_STEP_COUNT = 10;
const STAIR_SWING_FRAC = 0.62;
const STAIR_CROUCH_HIP_H = 0.72;
const STAIR_REACH_HIP_H = 0.56;

export const SHOT_10_STAIR_FOOTSTEP_TIMES_SEC: readonly number[] = Array.from(
  { length: STAIR_STEP_COUNT },
  (_, k) => Number((STAIR_HOLD_SEC + (k + STAIR_SWING_FRAC) * STAIR_STEP_DUR_SEC).toFixed(2)),
);

export interface EvanStairLegSample {
  hipRx: number;
  kneeRx: number;
  footRx: number;
}

export interface EvanStairDescentKinematics {
  hipsWorldZ: number;
  hipsWorldY: number;
  hipsOffsetY: number;
  hipsYaw: number;
  hipsRoll: number;
  torsoLeanOffset: number;
  leftWorldZ: number;
  leftWorldY: number;
  rightWorldZ: number;
  rightWorldY: number;
  left: EvanStairLegSample;
  right: EvanStairLegSample;
  activeStepIndex: number;
  stepPhaseU: number;
  swingSide: 'left' | 'right' | 'none';
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smootherstep01(u: number): number {
  const c = clampVal(u, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function lerpScalar(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Analytic 2-bone sagittal leg IK from hip joint to ankle pivot.
 * Negative hipRx swings thigh forward (+Z); positive kneeRx bends shin backward (-Z).
 */
export function solveSagittalLegIK(
  dz: number,
  dy: number,
  worldFootRx = 0,
): EvanStairLegSample {
  const maxReach = LEG_THIGH_LEN + LEG_SHIN_LEN - 0.012;
  const minReach = 0.25;
  const d = clampVal(Math.hypot(dz, dy), minReach, maxReach);
  const alpha = Math.atan2(dz, -dy);
  const cosKnee = clampVal(
    (LEG_THIGH_LEN * LEG_THIGH_LEN + LEG_SHIN_LEN * LEG_SHIN_LEN - d * d) /
      (2 * LEG_THIGH_LEN * LEG_SHIN_LEN),
    -1,
    1,
  );
  const kneeRx = Math.PI - Math.acos(cosKnee);
  const cosHip = clampVal(
    (LEG_THIGH_LEN * LEG_THIGH_LEN + d * d - LEG_SHIN_LEN * LEG_SHIN_LEN) /
      (2 * LEG_THIGH_LEN * d),
    -1,
    1,
  );
  const hipRx = -(alpha + Math.acos(cosHip));
  const footRx = worldFootRx - (hipRx + kneeRx);
  return { hipRx, kneeRx, footRx };
}

function getStairFoothold(stepIdx: number, side: 'left' | 'right'): { z: number; y: number } {
  if (stepIdx <= 0) {
    return side === 'left' ? { z: 3.77, y: 0.0 } : { z: 3.71, y: 0.0 };
  }
  return {
    z: 3.95 + (stepIdx - 1) * 0.30 + 0.115,
    y: -stepIdx * 0.19,
  };
}

/**
 * Slow, cautious step-by-step stair descent kinematics matching SUBWAY_LAYOUT's
 * 0.30m run x 0.19m rise treads with zero stance-foot sliding.
 */
export function computeEvanStairDescentKinematics(
  elapsedSec: number,
  animated: boolean,
): EvanStairDescentKinematics {
  const t = animated ? Math.max(0, elapsedSec) : 0;

  let leftWorldZ = 3.77;
  let leftWorldY = 0.0;
  let leftFootRx = 0.0;

  let rightWorldZ = 3.71;
  let rightWorldY = 0.0;
  let rightFootRx = 0.0;

  let hipsWorldZ = 3.74;
  let hipsWorldY = 0.735;
  let hipsYaw = 0;
  let hipsRoll = 0;
  let torsoLeanOffset = 0.02;
  let activeStepIndex = -1;
  let stepPhaseU = 0;
  let swingSide: 'left' | 'right' | 'none' = 'none';

  if (t <= STAIR_HOLD_SEC) {
    const holdU = smootherstep01(t / STAIR_HOLD_SEC);
    hipsWorldZ = lerpScalar(3.74, 3.73, holdU);
    hipsWorldY = lerpScalar(0.735, STAIR_CROUCH_HIP_H, holdU);
    hipsYaw = lerpScalar(0, 0.015, holdU);
    hipsRoll = lerpScalar(0, 0.018, holdU);
    torsoLeanOffset = lerpScalar(0.01, 0.04, holdU);
  } else {
    const rawIdx = Math.floor((t - STAIR_HOLD_SEC) / STAIR_STEP_DUR_SEC);
    if (rawIdx >= STAIR_STEP_COUNT) {
      // Settled on final step (Step 10 left, Step 9 right) inside pitch-black void
      const finalRight = getStairFoothold(STAIR_STEP_COUNT - 1, 'right');
      const finalLeft = getStairFoothold(STAIR_STEP_COUNT, 'left');
      rightWorldZ = finalRight.z;
      rightWorldY = finalRight.y;
      leftWorldZ = finalLeft.z;
      leftWorldY = finalLeft.y;
      hipsWorldZ = finalLeft.z - 0.04;
      hipsWorldY = finalLeft.y + STAIR_CROUCH_HIP_H;
      activeStepIndex = STAIR_STEP_COUNT - 1;
      stepPhaseU = 1;
    } else {
      activeStepIndex = rawIdx;
      stepPhaseU = clampVal(
        (t - STAIR_HOLD_SEC - rawIdx * STAIR_STEP_DUR_SEC) / STAIR_STEP_DUR_SEC,
        0,
        1,
      );

      // Even step k (0,2,4..): Left holds step k, Right swings from step k-1 (or 0) to step k+1
      // Odd  step k (1,3,5..): Right holds step k, Left swings from step k-1 (or 0) to step k+1
      const isRightSwing = rawIdx % 2 === 0;
      swingSide = isRightSwing ? 'right' : 'left';
      const stanceSide = isRightSwing ? 'left' : 'right';

      const stanceStepIdx = rawIdx;
      const swingFromIdx = Math.max(0, rawIdx - 1);
      const swingToIdx = rawIdx + 1;

      const stanceHold = getStairFoothold(stanceStepIdx, stanceSide);
      const swingFrom = getStairFoothold(swingFromIdx, swingSide);
      const swingTo = getStairFoothold(swingToIdx, swingSide);

      let swingZ = swingTo.z;
      let swingY = swingTo.y;
      let swingPitch = 0;

      if (stepPhaseU < STAIR_SWING_FRAC) {
        const s = smootherstep01(stepPhaseU / STAIR_SWING_FRAC);
        swingZ = lerpScalar(swingFrom.z, swingTo.z, s);
        // Asymmetric arc clears intermediate step nosing cleanly before probing down onto tread
        swingY =
          lerpScalar(swingFrom.y, swingTo.y, Math.pow(s, 1.45)) +
          Math.sin(s * Math.PI) * 0.125;
        // Subtle cautious downward toe probe mid-swing, flattening to 0 on contact
        swingPitch = Math.sin(s * Math.PI) * 0.16;
      }

      if (isRightSwing) {
        leftWorldZ = stanceHold.z;
        leftWorldY = stanceHold.y;
        leftFootRx = 0;
        rightWorldZ = swingZ;
        rightWorldY = swingY;
        rightFootRx = swingPitch;
      } else {
        rightWorldZ = stanceHold.z;
        rightWorldY = stanceHold.y;
        rightFootRx = 0;
        leftWorldZ = swingZ;
        leftWorldY = swingY;
        leftFootRx = swingPitch;
      }

      // Pelvis lowers cautiously during swing so front ankle stays well within reach,
      // then transfers forward onto the newly planted lead foot after contact (u >= 0.62)
      const stanceSign = stanceSide === 'left' ? 1 : -1;
      if (stepPhaseU < STAIR_SWING_FRAC) {
        const p = smootherstep01(stepPhaseU / STAIR_SWING_FRAC);
        hipsWorldZ = lerpScalar(stanceHold.z - 0.04, stanceHold.z + 0.11, p);
        hipsWorldY = lerpScalar(
          stanceHold.y + STAIR_CROUCH_HIP_H,
          stanceHold.y + STAIR_REACH_HIP_H,
          p,
        );
        hipsYaw = stanceSign * lerpScalar(0.015, 0.02, p);
        hipsRoll = stanceSign * lerpScalar(0.018, 0.022, p);
        torsoLeanOffset = lerpScalar(0.04, 0.065, p);
      } else {
        const q = smootherstep01((stepPhaseU - STAIR_SWING_FRAC) / (1 - STAIR_SWING_FRAC));
        hipsWorldZ = lerpScalar(stanceHold.z + 0.11, swingTo.z - 0.04, q);
        hipsWorldY = lerpScalar(
          stanceHold.y + STAIR_REACH_HIP_H,
          swingTo.y + STAIR_CROUCH_HIP_H,
          q,
        );
        hipsYaw = stanceSign * lerpScalar(0.02, -0.015, q);
        hipsRoll = stanceSign * lerpScalar(0.022, -0.018, q);
        torsoLeanOffset = lerpScalar(0.065, 0.04, q);
      }
    }
  }

  const left = solveSagittalLegIK(
    leftWorldZ - hipsWorldZ,
    leftWorldY + BOOT_SOLE_OFFSET - hipsWorldY,
    leftFootRx,
  );
  const right = solveSagittalLegIK(
    rightWorldZ - hipsWorldZ,
    rightWorldY + BOOT_SOLE_OFFSET - hipsWorldY,
    rightFootRx,
  );

  return {
    hipsWorldZ,
    hipsWorldY,
    hipsOffsetY: hipsWorldY - HIPS_REST_Y,
    hipsYaw,
    hipsRoll,
    torsoLeanOffset,
    leftWorldZ,
    leftWorldY,
    rightWorldZ,
    rightWorldY,
    left,
    right,
    activeStepIndex,
    stepPhaseU,
    swingSide,
  };
}

export function createEvanLegsBoots(): EvanLegsBootsRig {
  const group = new THREE.Group();
  group.name = 'Evan_LegsBoots';

  const denimMainMat = new THREE.MeshStandardMaterial({
    name: 'Evan_DenimMain_Mat',
    color: new THREE.Color('#2b496d'),
    roughness: 0.87,
    metalness: 0.02,
    flatShading: true,
  });

  const denimShadeMat = new THREE.MeshStandardMaterial({
    name: 'Evan_DenimShade_Mat',
    color: new THREE.Color('#203854'),
    roughness: 0.90,
    metalness: 0.02,
    flatShading: true,
  });

  const denimHighlightMat = new THREE.MeshStandardMaterial({
    name: 'Evan_DenimHighlight_Mat',
    color: new THREE.Color('#345780'),
    roughness: 0.84,
    metalness: 0.03,
    flatShading: true,
  });

  const bootUpperMat = new THREE.MeshStandardMaterial({
    name: 'Evan_BootUpper_Mat',
    color: new THREE.Color('#362f2b'),
    roughness: 0.78,
    metalness: 0.04,
    flatShading: true,
  });

  const bootShadeMat = new THREE.MeshStandardMaterial({
    name: 'Evan_BootShade_Mat',
    color: new THREE.Color('#27221f'),
    roughness: 0.84,
    metalness: 0.03,
    flatShading: true,
  });

  const bootSoleMat = new THREE.MeshStandardMaterial({
    name: 'Evan_BootSole_Mat',
    color: new THREE.Color('#121212'),
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const denimMaterials = [denimMainMat, denimShadeMat, denimHighlightMat];
  const bootMaterials = [bootUpperMat, bootShadeMat, bootSoleMat];
  const allMaterials = [...denimMaterials, ...bootMaterials];
  const allGeometries: THREE.BufferGeometry[] = [];

  const pelvisGeo = createPelvisDenimGeometry();
  allGeometries.push(pelvisGeo);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, denimMaterials);
  pelvisMesh.name = 'Evan_DenimPelvisMesh';
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  group.add(pelvisMesh);

  const buildLegSide = (side: 'Left' | 'Right', sign: 1 | -1): LegSideHandles => {
    const hipPivot = new THREE.Group();
    hipPivot.name = `Evan_${side}HipPivot`;
    hipPivot.position.set(sign * 0.088, -0.555, 0.0);

    const thighGeo = createFacetedTubeGeometry(
      [
        { y: -0.392, rx: 0.058, rz: 0.059, offsetX: 0, offsetZ: 0.002, matIndex: MAT_DENIM_MAIN },
        { y: -0.270, rx: 0.064, rz: 0.066, offsetX: sign * 0.001, offsetZ: 0.004, matIndex: MAT_DENIM_MAIN },
        { y: -0.140, rx: 0.070, rz: 0.074, offsetX: sign * 0.002, offsetZ: 0.003, matIndex: MAT_DENIM_MAIN },
        { y: -0.020, rx: 0.070, rz: 0.074, offsetX: -sign * 0.003, offsetZ: 0.001, matIndex: MAT_DENIM_MAIN },
        { y: 0.032, rx: 0.062, rz: 0.065, offsetX: -sign * 0.008, offsetZ: 0.0, matIndex: MAT_DENIM_SHADE },
      ],
      MAT_DENIM_SHADE,
      MAT_DENIM_SHADE,
    );
    allGeometries.push(thighGeo);

    const thighMesh = new THREE.Mesh(thighGeo, denimMaterials);
    thighMesh.name = `Evan_${side}ThighMesh`;
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    hipPivot.add(thighMesh);

    const kneePivot = new THREE.Group();
    kneePivot.name = `Evan_${side}KneePivot`;
    kneePivot.position.set(0, -0.380, 0);
    hipPivot.add(kneePivot);

    const shinGeo = createFacetedTubeGeometry(
      [
        { y: -0.384, rx: 0.055, rz: 0.059, offsetX: 0, offsetZ: 0.001, matIndex: MAT_DENIM_SHADE },
        { y: -0.352, rx: 0.055, rz: 0.058, offsetX: 0, offsetZ: 0.002, matIndex: MAT_DENIM_MAIN },
        { y: -0.220, rx: 0.056, rz: 0.058, offsetX: 0, offsetZ: -0.002, matIndex: MAT_DENIM_MAIN },
        { y: -0.095, rx: 0.060, rz: 0.062, offsetX: 0, offsetZ: -0.003, matIndex: MAT_DENIM_MAIN },
        { y: 0.016, rx: 0.056, rz: 0.057, offsetX: 0, offsetZ: 0.002, matIndex: MAT_DENIM_SHADE },
      ],
      MAT_DENIM_SHADE,
      MAT_DENIM_SHADE,
    );
    allGeometries.push(shinGeo);

    const shinMesh = new THREE.Mesh(shinGeo, denimMaterials);
    shinMesh.name = `Evan_${side}ShinMesh`;
    shinMesh.castShadow = true;
    shinMesh.receiveShadow = true;
    kneePivot.add(shinMesh);

    const anklePivot = new THREE.Group();
    anklePivot.name = `Evan_${side}AnklePivot`;
    anklePivot.position.set(0, -0.355, 0);
    kneePivot.add(anklePivot);

    const bootGeo = createWorkBootGeometry(sign);
    allGeometries.push(bootGeo);
    const bootMesh = new THREE.Mesh(bootGeo, bootMaterials);
    bootMesh.name = `Evan_${side}WorkBootMesh`;
    bootMesh.castShadow = true;
    bootMesh.receiveShadow = true;
    anklePivot.add(bootMesh);

    group.add(hipPivot);
    return { hipPivot, kneePivot, anklePivot };
  };

  const leftLeg = buildLegSide('Left', 1);
  const rightLeg = buildLegSide('Right', -1);

  const rig: EvanLegsBootsRig = {
    group,
    materials: allMaterials,
    geometries: allGeometries,
    applyPose: (
      pose: EvanPoseId,
      elapsedSec: number,
      animated: boolean,
      overrides?: EvanPoseOverrides,
    ): number => {
      const t = animated ? elapsedSec : 0;
      const legPose = overrides?.lowerBodyPose ?? pose;

      if (legPose === 'a-pose') {
        // Symmetrical hip-width A-Pose stance; boots level on ground
        leftLeg.hipPivot.rotation.set(0, 0.04, 0.05);
        leftLeg.kneePivot.rotation.set(0, 0, 0);
        leftLeg.anklePivot.rotation.set(0, 0, -0.05);

        rightLeg.hipPivot.rotation.set(0, -0.04, -0.05);
        rightLeg.kneePivot.rotation.set(0, 0, 0);
        rightLeg.anklePivot.rotation.set(0, 0, 0.05);
        return 0;
      }

      if (legPose === 'walk' || legPose === 'pockets-walk') {
        const walk = computeEvanWalkKinematics(elapsedSec, animated);

        leftLeg.hipPivot.rotation.set(walk.left.hipRx, 0.02, 0.02);
        leftLeg.kneePivot.rotation.set(walk.left.kneeRx, 0, 0);
        leftLeg.anklePivot.rotation.set(walk.left.footRx, 0, -0.02);

        rightLeg.hipPivot.rotation.set(walk.right.hipRx, -0.02, -0.02);
        rightLeg.kneePivot.rotation.set(walk.right.kneeRx, 0, 0);
        rightLeg.anklePivot.rotation.set(walk.right.footRx, 0, 0.02);

        return walk.pelvisYOffset;
      }

      if (legPose === 'stair-descent') {
        const stair = computeEvanStairDescentKinematics(elapsedSec, animated);

        leftLeg.hipPivot.rotation.set(stair.left.hipRx, 0, 0);
        leftLeg.kneePivot.rotation.set(stair.left.kneeRx, 0, 0);
        leftLeg.anklePivot.rotation.set(stair.left.footRx, 0, 0);

        rightLeg.hipPivot.rotation.set(stair.right.hipRx, 0, 0);
        rightLeg.kneePivot.rotation.set(stair.right.kneeRx, 0, 0);
        rightLeg.anklePivot.rotation.set(stair.right.footRx, 0, 0);

        return 0;
      }

      if (legPose === 'flashlight-draw') {
        // Alert braced stance: left foot forward, right foot planted back
        const pulse = Math.sin(t * 1.8);
        leftLeg.hipPivot.rotation.set(-0.14, 0.08, 0.06);
        leftLeg.kneePivot.rotation.set(0.22 + pulse * 0.01, 0, 0);
        leftLeg.anklePivot.rotation.set(-0.08, 0, -0.06);

        rightLeg.hipPivot.rotation.set(0.11, -0.10, -0.06);
        rightLeg.kneePivot.rotation.set(0.08, 0, 0);
        rightLeg.anklePivot.rotation.set(-0.19, 0, 0.06);
        return -0.005;
      }

      // Hands in Pockets: grounded tired idle stance
      const breath = Math.sin(t * 1.4);
      leftLeg.hipPivot.rotation.set(-0.02 + breath * 0.004, 0.06, 0.04);
      leftLeg.kneePivot.rotation.set(0.05, 0, 0);
      leftLeg.anklePivot.rotation.set(-0.03, 0, -0.04);

      rightLeg.hipPivot.rotation.set(0.03 - breath * 0.004, -0.08, -0.04);
      rightLeg.kneePivot.rotation.set(0.03, 0, 0);
      rightLeg.anklePivot.rotation.set(-0.06, 0, 0.04);
      return -0.004;
    },
    setWireframe: (enabled: boolean) => {
      for (const mat of allMaterials) {
        mat.wireframe = enabled;
      }
    },
    dispose: () => {
      for (const geo of allGeometries) geo.dispose();
      for (const mat of allMaterials) mat.dispose();
    },
  };

  rig.applyPose('pockets', 0, false);
  return rig;
}
