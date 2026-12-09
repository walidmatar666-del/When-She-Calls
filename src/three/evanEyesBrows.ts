import * as THREE from 'three';
import { EvanExpressionId } from './evanRigTypes';

export interface EvanEyesBrowsRig {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
  setExpression: (expressionId: EvanExpressionId) => void;
  setGazeOverride: (gazeX: number | null) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

type Pt3 = [number, number, number];

interface UpperLidStationSpec {
  x: number;
  lashY: number;
  botY: number;
  creaseY: number;
  topY: number;
  frontBotZ: number;
  creaseZ: number;
  frontTopZ: number;
  backZ: number;
}

interface LowerLidStationSpec {
  x: number;
  topY: number;
  botY: number;
  frontTopZ: number;
  frontBotZ: number;
  backZ: number;
}

interface BrowStationSpec {
  x: number;
  yBot: number;
  yTop: number;
  zBack: number;
  zFront: number;
}

// Shared sclera ellipsoid dimensions matching canonical sockets
const SCLERA_BASE_R = 0.0136;
const SCLERA_RX = SCLERA_BASE_R * 1.03; // 0.014008
const SCLERA_RY = SCLERA_BASE_R * 0.76; // 0.010336
const SCLERA_RZ = SCLERA_BASE_R * 0.70; // 0.009520

// Shared closed inner/outer corner coordinates (in eye-local space) so upper
// and lower eyelids converge at exact shared almond canthi with zero side gaps.
const MEDIAL_FRONT: Pt3 = [-0.0150, -0.0014, 0.0018];
const MEDIAL_BACK: Pt3 = [-0.0150, -0.0014, -0.0025];
const LATERAL_FRONT: Pt3 = [0.0150, -0.0020, 0.0014];
const LATERAL_BACK: Pt3 = [0.0150, -0.0020, -0.0025];

const EYE_DISK_SEGMENTS = 10;
const _upVec = new THREE.Vector3(0, 1, 0);
const _tangentX = new THREE.Vector3();
const _tangentY = new THREE.Vector3();
const _surfaceNormal = new THREE.Vector3();

function pushTri(bucket: number[], a: Pt3, b: Pt3, c: Pt3): void {
  bucket.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

function pushQuad(bucket: number[], a: Pt3, b: Pt3, c: Pt3, d: Pt3): void {
  pushTri(bucket, a, b, c);
  pushTri(bucket, a, c, d);
}

function mapSign(p: Pt3, sign: 1 | -1): Pt3 {
  return [sign * p[0], p[1], p[2]];
}

function evalEllipsoidPointAndNormal(
  uRaw: number,
  vRaw: number,
  surfaceOffset: number,
  outPoint: Pt3,
  outNormal: THREE.Vector3,
): void {
  const uvSq = uRaw * uRaw + vRaw * vRaw;
  let u = uRaw;
  let v = vRaw;
  if (uvSq > 0.96) {
    const clampScale = Math.sqrt(0.96 / uvSq);
    u *= clampScale;
    v *= clampScale;
  }
  const w = Math.sqrt(Math.max(0.0001, 1 - u * u - v * v));
  const px = SCLERA_RX * u;
  const py = SCLERA_RY * v;
  const pz = SCLERA_RZ * w;

  const nxRaw = u / SCLERA_RX;
  const nyRaw = v / SCLERA_RY;
  const nzRaw = w / SCLERA_RZ;
  const nLen = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;
  const nx = nxRaw / nLen;
  const ny = nyRaw / nLen;
  const nz = nzRaw / nLen;

  outPoint[0] = px + nx * surfaceOffset;
  outPoint[1] = py + ny * surfaceOffset;
  outPoint[2] = pz + nz * surfaceOffset;
  outNormal.set(nx, ny, nz);
}

function createEmptyEyeDiskGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const arr = new Float32Array(EYE_DISK_SEGMENTS * 9);
  geom.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  return geom;
}

/**
 * Projects a flat-shaded 10-sided iris or pupil cap directly onto the sclera
 * ellipsoid surface along the outward surface normal so lateral left/right gaze
 * tracks smoothly without sinking inside or floating off the eyeball.
 */
function updateConformedEyeDiskGeometry(
  geom: THREE.BufferGeometry,
  uCenter: number,
  vCenter: number,
  radius: number,
  surfaceOffset: number,
): void {
  const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;

  const centerPt: Pt3 = [0, 0, 0];
  evalEllipsoidPointAndNormal(uCenter, vCenter, surfaceOffset, centerPt, _surfaceNormal);

  _tangentX.crossVectors(_upVec, _surfaceNormal).normalize();
  _tangentY.crossVectors(_surfaceNormal, _tangentX).normalize();

  const rim: Pt3[] = [];
  const rimNormal = _surfaceNormal; // reuse without extra allocs after center
  const baseX = SCLERA_RX * uCenter;
  const baseY = SCLERA_RY * vCenter;

  for (let i = 0; i < EYE_DISK_SEGMENTS; i++) {
    const angle = (i / EYE_DISK_SEGMENTS) * Math.PI * 2;
    const dx = Math.cos(angle) * radius;
    const dy = Math.sin(angle) * radius;
    const sampleX = baseX + _tangentX.x * dx + _tangentY.x * dy;
    const sampleY = baseY + _tangentX.y * dx + _tangentY.y * dy;
    const pt: Pt3 = [0, 0, 0];
    evalEllipsoidPointAndNormal(sampleX / SCLERA_RX, sampleY / SCLERA_RY, surfaceOffset, pt, rimNormal);
    rim.push(pt);
  }

  let cursor = 0;
  for (let i = 0; i < EYE_DISK_SEGMENTS; i++) {
    const next = (i + 1) % EYE_DISK_SEGMENTS;
    const r0 = rim[i];
    const r1 = rim[next];
    arr[cursor++] = centerPt[0];
    arr[cursor++] = centerPt[1];
    arr[cursor++] = centerPt[2];
    arr[cursor++] = r0[0];
    arr[cursor++] = r0[1];
    arr[cursor++] = r0[2];
    arr[cursor++] = r1[0];
    arr[cursor++] = r1[1];
    arr[cursor++] = r1[2];
  }

  posAttr.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
}

function createUpperEyelidGeometry(
  sign: 1 | -1,
  stationSpecs: UpperLidStationSpec[],
): THREE.BufferGeometry {
  // 0 = tarsal lid skin, 1 = dark lash-line rim, 2 = shadowed upper crease fold
  const buckets: [number[], number[], number[]] = [[], [], []];

  const emitTri = (bucket: number[], a: Pt3, b: Pt3, c: Pt3) => {
    if (sign === 1) {
      pushTri(bucket, a, b, c);
    } else {
      pushTri(bucket, b, a, c);
    }
  };

  const emitQuad = (bucket: number[], a: Pt3, b: Pt3, c: Pt3, d: Pt3) => {
    if (sign === 1) {
      pushQuad(bucket, a, b, c, d);
    } else {
      pushQuad(bucket, b, a, d, c);
    }
  };

  const midStations = stationSpecs.map((s) => ({
    lash: mapSign([s.x, s.lashY, s.frontBotZ + 0.0002], sign),
    fBot: mapSign([s.x, s.botY, s.frontBotZ], sign),
    fCrease: mapSign([s.x, s.creaseY, s.creaseZ], sign),
    fTop: mapSign([s.x, s.topY, s.frontTopZ], sign),
    bTop: mapSign([s.x, s.topY + 0.0004, s.backZ], sign),
    bBot: mapSign([s.x, s.lashY, s.backZ], sign),
  }));

  const mFront = mapSign(MEDIAL_FRONT, sign);
  const mBack = mapSign(MEDIAL_BACK, sign);
  const lFront = mapSign(LATERAL_FRONT, sign);
  const lBack = mapSign(LATERAL_BACK, sign);

  const s0 = midStations[0];
  emitTri(buckets[0], mFront, s0.fBot, s0.fCrease);
  emitTri(buckets[2], mFront, s0.fCrease, s0.fTop);
  emitTri(buckets[2], mFront, s0.fTop, mBack);
  emitTri(buckets[2], mBack, s0.fTop, s0.bTop);
  emitTri(buckets[1], mFront, s0.lash, s0.fBot);
  emitTri(buckets[1], mFront, s0.bBot, s0.lash);
  emitTri(buckets[1], mFront, mBack, s0.bBot);

  for (let i = 0; i < midStations.length - 1; i++) {
    const a = midStations[i];
    const b = midStations[i + 1];

    emitQuad(buckets[0], a.fBot, b.fBot, b.fCrease, a.fCrease);
    emitQuad(buckets[2], a.fCrease, b.fCrease, b.fTop, a.fTop);
    emitQuad(buckets[2], a.fTop, b.fTop, b.bTop, a.bTop);
    emitQuad(buckets[1], a.lash, b.lash, b.fBot, a.fBot);
    emitQuad(buckets[1], a.bBot, b.bBot, b.lash, a.lash);
  }

  const sLast = midStations[midStations.length - 1];
  emitTri(buckets[0], sLast.fBot, lFront, sLast.fCrease);
  emitTri(buckets[2], sLast.fCrease, lFront, sLast.fTop);
  emitTri(buckets[2], sLast.fTop, lFront, lBack);
  emitTri(buckets[2], sLast.fTop, lBack, sLast.bTop);
  emitTri(buckets[1], sLast.lash, lFront, sLast.fBot);
  emitTri(buckets[1], sLast.bBot, lFront, sLast.lash);
  emitTri(buckets[1], sLast.bBot, lBack, lFront);

  const totalFloats = buckets[0].length + buckets[1].length + buckets[2].length;
  const merged = new Float32Array(totalFloats);
  merged.set(buckets[0], 0);
  merged.set(buckets[1], buckets[0].length);
  merged.set(buckets[2], buckets[0].length + buckets[1].length);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  const c0 = buckets[0].length / 3;
  const c1 = buckets[1].length / 3;
  const c2 = buckets[2].length / 3;
  geom.addGroup(0, c0, 0);
  geom.addGroup(c0, c1, 1);
  geom.addGroup(c0 + c1, c2, 2);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

function createLowerEyelidGeometry(
  sign: 1 | -1,
  stationSpecs: LowerLidStationSpec[],
): THREE.BufferGeometry {
  const positions: number[] = [];

  const emitTri = (a: Pt3, b: Pt3, c: Pt3) => {
    if (sign === 1) {
      pushTri(positions, a, b, c);
    } else {
      pushTri(positions, b, a, c);
    }
  };

  const emitQuad = (a: Pt3, b: Pt3, c: Pt3, d: Pt3) => {
    if (sign === 1) {
      pushQuad(positions, a, b, c, d);
    } else {
      pushQuad(positions, b, a, d, c);
    }
  };

  const midStations = stationSpecs.map((s) => ({
    fTop: mapSign([s.x, s.topY, s.frontTopZ], sign),
    fBot: mapSign([s.x, s.botY, s.frontBotZ], sign),
    bTop: mapSign([s.x, s.topY + 0.0004, s.backZ], sign),
    bBot: mapSign([s.x, s.botY - 0.0004, s.backZ], sign),
  }));

  const mFront = mapSign(MEDIAL_FRONT, sign);
  const mBack = mapSign(MEDIAL_BACK, sign);
  const lFront = mapSign(LATERAL_FRONT, sign);
  const lBack = mapSign(LATERAL_BACK, sign);

  const s0 = midStations[0];
  emitTri(mFront, s0.fBot, s0.fTop);
  emitTri(mFront, s0.fTop, s0.bTop);
  emitTri(mFront, s0.bTop, mBack);
  emitTri(mFront, s0.bBot, s0.fBot);
  emitTri(mFront, mBack, s0.bBot);

  for (let i = 0; i < midStations.length - 1; i++) {
    const a = midStations[i];
    const b = midStations[i + 1];

    emitQuad(a.fBot, b.fBot, b.fTop, a.fTop);
    emitQuad(a.fTop, b.fTop, b.bTop, a.bTop);
    emitQuad(a.bBot, b.bBot, b.fBot, a.fBot);
  }

  const sLast = midStations[midStations.length - 1];
  emitTri(sLast.fBot, lFront, sLast.fTop);
  emitTri(sLast.fTop, lFront, lBack);
  emitTri(sLast.fTop, lBack, sLast.bTop);
  emitTri(sLast.bBot, lFront, sLast.fBot);
  emitTri(sLast.bBot, lBack, lFront);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

function createBrowGeometry(
  sign: 1 | -1,
  stations: BrowStationSpec[],
): THREE.BufferGeometry {
  const positions: number[] = [];

  const emitQuad = (a: Pt3, b: Pt3, c: Pt3, d: Pt3) => {
    if (sign === 1) {
      pushQuad(positions, a, b, c, d);
    } else {
      pushQuad(positions, b, a, d, c);
    }
  };

  for (let i = 0; i < stations.length - 1; i++) {
    const s0 = stations[i];
    const s1 = stations[i + 1];

    const fB0: Pt3 = [s0.x, s0.yBot, s0.zFront];
    const fB1: Pt3 = [s1.x, s1.yBot, s1.zFront];
    const fT1: Pt3 = [s1.x, s1.yTop, s1.zFront - 0.0007];
    const fT0: Pt3 = [s0.x, s0.yTop, s0.zFront - 0.0007];

    const bB0: Pt3 = [s0.x, s0.yBot, s0.zBack];
    const bB1: Pt3 = [s1.x, s1.yBot, s1.zBack];
    const bT1: Pt3 = [s1.x, s1.yTop, s1.zBack];
    const bT0: Pt3 = [s0.x, s0.yTop, s0.zBack];

    emitQuad(fB0, fB1, fT1, fT0);
    emitQuad(fT0, fT1, bT1, bT0);
    emitQuad(bB0, bB1, fB1, fB0);
    emitQuad(bT0, bT1, bB1, bB0);
  }

  const sFirst = stations[0];
  emitQuad(
    [sFirst.x, sFirst.yBot, sFirst.zBack],
    [sFirst.x, sFirst.yBot, sFirst.zFront],
    [sFirst.x, sFirst.yTop, sFirst.zFront - 0.0007],
    [sFirst.x, sFirst.yTop, sFirst.zBack],
  );

  const sLast = stations[stations.length - 1];
  emitQuad(
    [sLast.x, sLast.yBot, sLast.zFront],
    [sLast.x, sLast.yBot, sLast.zBack],
    [sLast.x, sLast.yTop, sLast.zBack],
    [sLast.x, sLast.yTop, sLast.zFront - 0.0007],
  );

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

// ============================================================================
// Expression 01: Weary Neutral (Approved Baseline)
// ============================================================================
const WEARY_UPPER_STATIONS: UpperLidStationSpec[] = [
  {
    x: -0.0088,
    lashY: 0.0014,
    botY: 0.0020,
    creaseY: 0.0068,
    topY: 0.0098,
    frontBotZ: 0.0096,
    creaseZ: 0.0080,
    frontTopZ: 0.0062,
    backZ: -0.0025,
  },
  {
    x: 0.0,
    lashY: 0.0018,
    botY: 0.0024,
    creaseY: 0.0076,
    topY: 0.0114,
    frontBotZ: 0.0104,
    creaseZ: 0.0090,
    frontTopZ: 0.0072,
    backZ: -0.0025,
  },
  {
    x: 0.0088,
    lashY: 0.0010,
    botY: 0.0016,
    creaseY: 0.0064,
    topY: 0.0092,
    frontBotZ: 0.0092,
    creaseZ: 0.0076,
    frontTopZ: 0.0058,
    backZ: -0.0025,
  },
];

const WEARY_LOWER_STATIONS: LowerLidStationSpec[] = [
  { x: -0.0088, topY: -0.0046, botY: -0.0096, frontTopZ: 0.0090, frontBotZ: 0.0062, backZ: -0.0025 },
  { x: 0.0, topY: -0.0054, botY: -0.0110, frontTopZ: 0.0097, frontBotZ: 0.0068, backZ: -0.0025 },
  { x: 0.0088, topY: -0.0048, botY: -0.0094, frontTopZ: 0.0086, frontBotZ: 0.0058, backZ: -0.0025 },
];

function getWearyBrowStations(sign: 1 | -1): BrowStationSpec[] {
  return [
    { x: sign * 0.014, yBot: 0.1778, yTop: 0.1835, zBack: 0.092, zFront: 0.0988 },
    { x: sign * 0.025, yBot: 0.1774, yTop: 0.1830, zBack: 0.089, zFront: 0.0965 },
    { x: sign * 0.037, yBot: 0.1760, yTop: 0.1812, zBack: 0.086, zFront: 0.0935 },
    { x: sign * 0.048, yBot: 0.1730, yTop: 0.1772, zBack: 0.081, zFront: 0.0875 },
  ];
}

// ============================================================================
// Expression 02: Guarded Side-Eye (Approved + Bidirectional Left/Right Support)
// ============================================================================
const GUARDED_UPPER_STATIONS: UpperLidStationSpec[] = [
  {
    x: -0.0088,
    lashY: 0.0038,
    botY: 0.0045,
    creaseY: 0.0080,
    topY: 0.0102,
    frontBotZ: 0.0087,
    creaseZ: 0.0076,
    frontTopZ: 0.0061,
    backZ: -0.0025,
  },
  {
    x: 0.0,
    lashY: 0.0047,
    botY: 0.0054,
    creaseY: 0.0091,
    topY: 0.0117,
    frontBotZ: 0.0094,
    creaseZ: 0.0086,
    frontTopZ: 0.0071,
    backZ: -0.0025,
  },
  {
    x: 0.0088,
    lashY: 0.0035,
    botY: 0.0042,
    creaseY: 0.0076,
    topY: 0.0096,
    frontBotZ: 0.0084,
    creaseZ: 0.0073,
    frontTopZ: 0.0057,
    backZ: -0.0025,
  },
];

const GUARDED_LOWER_STATIONS: LowerLidStationSpec[] = [
  { x: -0.0088, topY: -0.0043, botY: -0.0095, frontTopZ: 0.0090, frontBotZ: 0.0062, backZ: -0.0025 },
  { x: 0.0, topY: -0.0049, botY: -0.0109, frontTopZ: 0.0096, frontBotZ: 0.0068, backZ: -0.0025 },
  { x: 0.0088, topY: -0.0044, botY: -0.0093, frontTopZ: 0.0086, frontBotZ: 0.0058, backZ: -0.0025 },
];

function getGuardedBrowStations(sign: 1 | -1, leadSide: 1 | -1): BrowStationSpec[] {
  // Leading brow (same side as gaze direction) stays slightly arched; trailing brow presses lower.
  if (sign === leadSide) {
    return [
      { x: sign * 0.0112, yBot: 0.1755, yTop: 0.1810, zBack: 0.092, zFront: 0.0986 },
      { x: sign * 0.0235, yBot: 0.1778, yTop: 0.1835, zBack: 0.089, zFront: 0.0965 },
      { x: sign * 0.0365, yBot: 0.1772, yTop: 0.1825, zBack: 0.086, zFront: 0.0935 },
      { x: sign * 0.0480, yBot: 0.1738, yTop: 0.1780, zBack: 0.081, zFront: 0.0875 },
    ];
  }
  return [
    { x: sign * 0.0112, yBot: 0.1746, yTop: 0.1801, zBack: 0.092, zFront: 0.0986 },
    { x: sign * 0.0235, yBot: 0.1760, yTop: 0.1817, zBack: 0.089, zFront: 0.0965 },
    { x: sign * 0.0365, yBot: 0.1755, yTop: 0.1808, zBack: 0.086, zFront: 0.0935 },
    { x: sign * 0.0480, yBot: 0.1726, yTop: 0.1768, zBack: 0.081, zFront: 0.0875 },
  ];
}

// ============================================================================
// Expression 03: Dismissive Fatigue (In Review)
// Heavy low-drooping upper lids over the sclera bulge, narrow slit, flat tired brows
// ============================================================================
const DISMISSIVE_UPPER_STATIONS: UpperLidStationSpec[] = [
  {
    x: -0.0088,
    lashY: -0.0011,
    botY: -0.0004,
    creaseY: 0.0054,
    topY: 0.0094,
    frontBotZ: 0.0098,
    creaseZ: 0.0084,
    frontTopZ: 0.0063,
    backZ: -0.0025,
  },
  {
    x: 0.0,
    lashY: -0.0008,
    botY: -0.0001,
    creaseY: 0.0061,
    topY: 0.0109,
    frontBotZ: 0.0107,
    creaseZ: 0.0093,
    frontTopZ: 0.0073,
    backZ: -0.0025,
  },
  {
    x: 0.0088,
    lashY: -0.0014,
    botY: -0.0007,
    creaseY: 0.0051,
    topY: 0.0088,
    frontBotZ: 0.0095,
    creaseZ: 0.0080,
    frontTopZ: 0.0059,
    backZ: -0.0025,
  },
];

const DISMISSIVE_LOWER_STATIONS: LowerLidStationSpec[] = [
  { x: -0.0088, topY: -0.0044, botY: -0.0096, frontTopZ: 0.0091, frontBotZ: 0.0062, backZ: -0.0025 },
  { x: 0.0, topY: -0.0050, botY: -0.0110, frontTopZ: 0.0098, frontBotZ: 0.0068, backZ: -0.0025 },
  { x: 0.0088, topY: -0.0046, botY: -0.0094, frontTopZ: 0.0087, frontBotZ: 0.0058, backZ: -0.0025 },
];

function getDismissiveBrowStations(sign: 1 | -1): BrowStationSpec[] {
  return [
    { x: sign * 0.014, yBot: 0.1758, yTop: 0.1812, zBack: 0.092, zFront: 0.0987 },
    { x: sign * 0.025, yBot: 0.1756, yTop: 0.1810, zBack: 0.089, zFront: 0.0964 },
    { x: sign * 0.037, yBot: 0.1745, yTop: 0.1796, zBack: 0.086, zFront: 0.0934 },
    { x: sign * 0.048, yBot: 0.1718, yTop: 0.1760, zBack: 0.081, zFront: 0.0875 },
  ];
}

// ============================================================================
// Expression 04: Quiet Exhale (In Review)
// Softly half-shut heavy exhale eyelids, inner-lifted sighing brows, downcast gaze
// ============================================================================
const EXHALE_UPPER_STATIONS: UpperLidStationSpec[] = [
  {
    x: -0.0088,
    lashY: -0.0005,
    botY: 0.0002,
    creaseY: 0.0061,
    topY: 0.0097,
    frontBotZ: 0.0098,
    creaseZ: 0.0082,
    frontTopZ: 0.0062,
    backZ: -0.0025,
  },
  {
    x: 0.0,
    lashY: -0.0002,
    botY: 0.0005,
    creaseY: 0.0068,
    topY: 0.0112,
    frontBotZ: 0.0107,
    creaseZ: 0.0092,
    frontTopZ: 0.0072,
    backZ: -0.0025,
  },
  {
    x: 0.0088,
    lashY: -0.0008,
    botY: -0.0001,
    creaseY: 0.0058,
    topY: 0.0091,
    frontBotZ: 0.0094,
    creaseZ: 0.0078,
    frontTopZ: 0.0058,
    backZ: -0.0025,
  },
];

const EXHALE_LOWER_STATIONS: LowerLidStationSpec[] = [
  { x: -0.0088, topY: -0.0042, botY: -0.0095, frontTopZ: 0.0091, frontBotZ: 0.0062, backZ: -0.0025 },
  { x: 0.0, topY: -0.0047, botY: -0.0109, frontTopZ: 0.0098, frontBotZ: 0.0068, backZ: -0.0025 },
  { x: 0.0088, topY: -0.0044, botY: -0.0093, frontTopZ: 0.0087, frontBotZ: 0.0058, backZ: -0.0025 },
];

function getExhaleBrowStations(sign: 1 | -1): BrowStationSpec[] {
  return [
    { x: sign * 0.0135, yBot: 0.1790, yTop: 0.1846, zBack: 0.092, zFront: 0.0988 },
    { x: sign * 0.0250, yBot: 0.1778, yTop: 0.1833, zBack: 0.089, zFront: 0.0965 },
    { x: sign * 0.0370, yBot: 0.1755, yTop: 0.1806, zBack: 0.086, zFront: 0.0935 },
    { x: sign * 0.0480, yBot: 0.1722, yTop: 0.1764, zBack: 0.081, zFront: 0.0875 },
  ];
}

// ============================================================================
// Expression 05: Focused Squint (In Review)
// Tense upper & lower lids narrowed together, concentrated V-furrowed inner brows
// ============================================================================
const SQUINT_UPPER_STATIONS: UpperLidStationSpec[] = [
  {
    x: -0.0088,
    lashY: 0.0002,
    botY: 0.0009,
    creaseY: 0.0061,
    topY: 0.0095,
    frontBotZ: 0.0098,
    creaseZ: 0.0083,
    frontTopZ: 0.0062,
    backZ: -0.0025,
  },
  {
    x: 0.0,
    lashY: 0.0005,
    botY: 0.0012,
    creaseY: 0.0067,
    topY: 0.0109,
    frontBotZ: 0.0106,
    creaseZ: 0.0092,
    frontTopZ: 0.0072,
    backZ: -0.0025,
  },
  {
    x: 0.0088,
    lashY: 0.0000,
    botY: 0.0007,
    creaseY: 0.0058,
    topY: 0.0089,
    frontBotZ: 0.0094,
    creaseZ: 0.0079,
    frontTopZ: 0.0058,
    backZ: -0.0025,
  },
];

const SQUINT_LOWER_STATIONS: LowerLidStationSpec[] = [
  { x: -0.0088, topY: -0.0024, botY: -0.0093, frontTopZ: 0.0095, frontBotZ: 0.0062, backZ: -0.0025 },
  { x: 0.0, topY: -0.0027, botY: -0.0107, frontTopZ: 0.0103, frontBotZ: 0.0068, backZ: -0.0025 },
  { x: 0.0088, topY: -0.0026, botY: -0.0091, frontTopZ: 0.0091, frontBotZ: 0.0058, backZ: -0.0025 },
];

function getSquintBrowStations(sign: 1 | -1): BrowStationSpec[] {
  return [
    { x: sign * 0.0105, yBot: 0.1736, yTop: 0.1792, zBack: 0.092, zFront: 0.0987 },
    { x: sign * 0.0230, yBot: 0.1748, yTop: 0.1806, zBack: 0.089, zFront: 0.0965 },
    { x: sign * 0.0365, yBot: 0.1746, yTop: 0.1798, zBack: 0.086, zFront: 0.0935 },
    { x: sign * 0.0480, yBot: 0.1724, yTop: 0.1766, zBack: 0.081, zFront: 0.0875 },
  ];
}

// ============================================================================
// Expression 06: Tense Hesitation (In Review)
// Taut frozen lids, sharp leftward (-X) listening stare, braced flat-pinched brows
// ============================================================================
const HESITATION_UPPER_STATIONS: UpperLidStationSpec[] = [
  {
    x: -0.0088,
    lashY: 0.0019,
    botY: 0.0026,
    creaseY: 0.0072,
    topY: 0.0100,
    frontBotZ: 0.0094,
    creaseZ: 0.0079,
    frontTopZ: 0.0062,
    backZ: -0.0025,
  },
  {
    x: 0.0,
    lashY: 0.0024,
    botY: 0.0031,
    creaseY: 0.0079,
    topY: 0.0114,
    frontBotZ: 0.0102,
    creaseZ: 0.0089,
    frontTopZ: 0.0072,
    backZ: -0.0025,
  },
  {
    x: 0.0088,
    lashY: 0.0016,
    botY: 0.0023,
    creaseY: 0.0068,
    topY: 0.0094,
    frontBotZ: 0.0090,
    creaseZ: 0.0075,
    frontTopZ: 0.0058,
    backZ: -0.0025,
  },
];

const HESITATION_LOWER_STATIONS: LowerLidStationSpec[] = [
  { x: -0.0088, topY: -0.0040, botY: -0.0095, frontTopZ: 0.0091, frontBotZ: 0.0062, backZ: -0.0025 },
  { x: 0.0, topY: -0.0044, botY: -0.0109, frontTopZ: 0.0097, frontBotZ: 0.0068, backZ: -0.0025 },
  { x: 0.0088, topY: -0.0041, botY: -0.0093, frontTopZ: 0.0087, frontBotZ: 0.0058, backZ: -0.0025 },
];

function getHesitationBrowStations(sign: 1 | -1): BrowStationSpec[] {
  // Subtle hesitant tension: inner glabella braced flat, trailing brow slightly lowered
  if (sign === -1) {
    return [
      { x: -0.0118, yBot: 0.1756, yTop: 0.1812, zBack: 0.092, zFront: 0.0987 },
      { x: -0.0240, yBot: 0.1764, yTop: 0.1820, zBack: 0.089, zFront: 0.0965 },
      { x: -0.0365, yBot: 0.1754, yTop: 0.1806, zBack: 0.086, zFront: 0.0935 },
      { x: -0.0480, yBot: 0.1728, yTop: 0.1770, zBack: 0.081, zFront: 0.0875 },
    ];
  }
  return [
    { x: 0.0118, yBot: 0.1762, yTop: 0.1818, zBack: 0.092, zFront: 0.0987 },
    { x: 0.0240, yBot: 0.1766, yTop: 0.1822, zBack: 0.089, zFront: 0.0965 },
    { x: 0.0365, yBot: 0.1756, yTop: 0.1808, zBack: 0.086, zFront: 0.0935 },
    { x: 0.0480, yBot: 0.1730, yTop: 0.1772, zBack: 0.081, zFront: 0.0875 },
  ];
}

// ============================================================================
// Expression 07: Quiet Dread (In Review)
// Raised inner dread brows, open vulnerable eyelids, pale downward-left gaze
// ============================================================================
const DREAD_UPPER_STATIONS: UpperLidStationSpec[] = [
  {
    x: -0.0088,
    lashY: 0.0033,
    botY: 0.0040,
    creaseY: 0.0079,
    topY: 0.0103,
    frontBotZ: 0.0090,
    creaseZ: 0.0077,
    frontTopZ: 0.0061,
    backZ: -0.0025,
  },
  {
    x: 0.0,
    lashY: 0.0041,
    botY: 0.0048,
    creaseY: 0.0089,
    topY: 0.0117,
    frontBotZ: 0.0097,
    creaseZ: 0.0087,
    frontTopZ: 0.0071,
    backZ: -0.0025,
  },
  {
    x: 0.0088,
    lashY: 0.0030,
    botY: 0.0037,
    creaseY: 0.0074,
    topY: 0.0096,
    frontBotZ: 0.0086,
    creaseZ: 0.0074,
    frontTopZ: 0.0057,
    backZ: -0.0025,
  },
];

const DREAD_LOWER_STATIONS: LowerLidStationSpec[] = [
  { x: -0.0088, topY: -0.0046, botY: -0.0096, frontTopZ: 0.0090, frontBotZ: 0.0062, backZ: -0.0025 },
  { x: 0.0, topY: -0.0053, botY: -0.0110, frontTopZ: 0.0097, frontBotZ: 0.0068, backZ: -0.0025 },
  { x: 0.0088, topY: -0.0047, botY: -0.0094, frontTopZ: 0.0086, frontBotZ: 0.0058, backZ: -0.0025 },
];

function getDreadBrowStations(sign: 1 | -1): BrowStationSpec[] {
  return [
    { x: sign * 0.0122, yBot: 0.1806, yTop: 0.1862, zBack: 0.092, zFront: 0.0989 },
    { x: sign * 0.0242, yBot: 0.1782, yTop: 0.1837, zBack: 0.089, zFront: 0.0965 },
    { x: sign * 0.0365, yBot: 0.1748, yTop: 0.1800, zBack: 0.086, zFront: 0.0935 },
    { x: sign * 0.0480, yBot: 0.1714, yTop: 0.1756, zBack: 0.081, zFront: 0.0875 },
  ];
}

// ============================================================================
// Expression 08: Frozen Unease (In Review)
// Wide threshold eyelids, steeply raised inner brows, wary leftward-down stare
// ============================================================================
const UNEASE_UPPER_STATIONS: UpperLidStationSpec[] = [
  {
    x: -0.0088,
    lashY: 0.0038,
    botY: 0.0045,
    creaseY: 0.0083,
    topY: 0.0105,
    frontBotZ: 0.0088,
    creaseZ: 0.0076,
    frontTopZ: 0.0061,
    backZ: -0.0025,
  },
  {
    x: 0.0,
    lashY: 0.0048,
    botY: 0.0055,
    creaseY: 0.0093,
    topY: 0.0119,
    frontBotZ: 0.0094,
    creaseZ: 0.0085,
    frontTopZ: 0.0071,
    backZ: -0.0025,
  },
  {
    x: 0.0088,
    lashY: 0.0034,
    botY: 0.0041,
    creaseY: 0.0078,
    topY: 0.0098,
    frontBotZ: 0.0084,
    creaseZ: 0.0073,
    frontTopZ: 0.0057,
    backZ: -0.0025,
  },
];

const UNEASE_LOWER_STATIONS: LowerLidStationSpec[] = [
  { x: -0.0088, topY: -0.0049, botY: -0.0097, frontTopZ: 0.0089, frontBotZ: 0.0062, backZ: -0.0025 },
  { x: 0.0, topY: -0.0056, botY: -0.0111, frontTopZ: 0.0096, frontBotZ: 0.0068, backZ: -0.0025 },
  { x: 0.0088, topY: -0.0050, botY: -0.0095, frontTopZ: 0.0085, frontBotZ: 0.0058, backZ: -0.0025 },
];

function getUneaseBrowStations(sign: 1 | -1): BrowStationSpec[] {
  return [
    { x: sign * 0.0110, yBot: 0.1818, yTop: 0.1874, zBack: 0.092, zFront: 0.0990 },
    { x: sign * 0.0238, yBot: 0.1788, yTop: 0.1843, zBack: 0.089, zFront: 0.0965 },
    { x: sign * 0.0365, yBot: 0.1748, yTop: 0.1800, zBack: 0.086, zFront: 0.0935 },
    { x: sign * 0.0480, yBot: 0.1708, yTop: 0.1750, zBack: 0.081, zFront: 0.0875 },
  ];
}

export function createEvanEyesBrows(): EvanEyesBrowsRig {
  const group = new THREE.Group();
  group.name = 'Evan_EyesBrows';

  const scleraMat = new THREE.MeshStandardMaterial({
    name: 'Evan_Sclera_Mat',
    color: new THREE.Color('#ded7cb'),
    roughness: 0.42,
    metalness: 0.02,
    flatShading: true,
  });

  const irisMat = new THREE.MeshStandardMaterial({
    name: 'Evan_Iris_Mat',
    color: new THREE.Color('#2f211b'),
    roughness: 0.30,
    metalness: 0.05,
    flatShading: true,
  });

  const pupilMat = new THREE.MeshStandardMaterial({
    name: 'Evan_Pupil_Mat',
    color: new THREE.Color('#0f0c0b'),
    roughness: 0.18,
    metalness: 0.06,
    flatShading: true,
  });

  const tarsalLidMat = new THREE.MeshStandardMaterial({
    name: 'Evan_TarsalLid_Mat',
    color: new THREE.Color('#bc9e85'),
    roughness: 0.80,
    metalness: 0.01,
    flatShading: true,
  });

  const creaseFoldMat = new THREE.MeshStandardMaterial({
    name: 'Evan_LidCreaseFold_Mat',
    color: new THREE.Color('#977660'),
    roughness: 0.86,
    metalness: 0.0,
    flatShading: true,
  });

  const lashMat = new THREE.MeshStandardMaterial({
    name: 'Evan_LashCrease_Mat',
    color: new THREE.Color('#2c201a'),
    roughness: 0.86,
    metalness: 0.0,
    flatShading: true,
  });

  const browMat = new THREE.MeshStandardMaterial({
    name: 'Evan_Brow_Mat',
    color: new THREE.Color('#35251b'),
    roughness: 0.86,
    metalness: 0.03,
    flatShading: true,
  });

  const rawSphere = new THREE.SphereGeometry(SCLERA_BASE_R, 12, 8);
  rawSphere.scale(1.03, 0.76, 0.70);
  const scleraGeo = rawSphere.toNonIndexed();
  rawSphere.dispose();
  scleraGeo.computeVertexNormals();

  // Baseline 01. Weary Neutral straight-ahead iris & pupil
  const rawIris = new THREE.CylinderGeometry(0.0046, 0.0054, 0.0007, 10);
  rawIris.rotateX(Math.PI / 2);
  const wearyIrisGeo = rawIris.toNonIndexed();
  rawIris.dispose();
  wearyIrisGeo.computeVertexNormals();

  const rawPupil = new THREE.CylinderGeometry(0.0022, 0.0028, 0.0004, 10);
  rawPupil.rotateX(Math.PI / 2);
  const wearyPupilGeo = rawPupil.toNonIndexed();
  rawPupil.dispose();
  wearyPupilGeo.computeVertexNormals();

  // Dynamic conformed iris & pupil buffers (updated seamlessly for Left/Right/Down gaze)
  const leftConformedIrisGeo = createEmptyEyeDiskGeometry();
  const leftConformedPupilGeo = createEmptyEyeDiskGeometry();
  const rightConformedIrisGeo = createEmptyEyeDiskGeometry();
  const rightConformedPupilGeo = createEmptyEyeDiskGeometry();

  // Pre-built expression lid & brow geometry sets
  const expressionGeos = {
    weary: {
      leftUpper: createUpperEyelidGeometry(1, WEARY_UPPER_STATIONS),
      rightUpper: createUpperEyelidGeometry(-1, WEARY_UPPER_STATIONS),
      leftLower: createLowerEyelidGeometry(1, WEARY_LOWER_STATIONS),
      rightLower: createLowerEyelidGeometry(-1, WEARY_LOWER_STATIONS),
      leftBrow: createBrowGeometry(1, getWearyBrowStations(1)),
      rightBrow: createBrowGeometry(-1, getWearyBrowStations(-1)),
    },
    guarded: {
      leftUpper: createUpperEyelidGeometry(1, GUARDED_UPPER_STATIONS),
      rightUpper: createUpperEyelidGeometry(-1, GUARDED_UPPER_STATIONS),
      leftLower: createLowerEyelidGeometry(1, GUARDED_LOWER_STATIONS),
      rightLower: createLowerEyelidGeometry(-1, GUARDED_LOWER_STATIONS),
      leftBrowLookRight: createBrowGeometry(1, getGuardedBrowStations(1, 1)),
      rightBrowLookRight: createBrowGeometry(-1, getGuardedBrowStations(-1, 1)),
      leftBrowLookLeft: createBrowGeometry(1, getGuardedBrowStations(1, -1)),
      rightBrowLookLeft: createBrowGeometry(-1, getGuardedBrowStations(-1, -1)),
    },
    dismissive: {
      leftUpper: createUpperEyelidGeometry(1, DISMISSIVE_UPPER_STATIONS),
      rightUpper: createUpperEyelidGeometry(-1, DISMISSIVE_UPPER_STATIONS),
      leftLower: createLowerEyelidGeometry(1, DISMISSIVE_LOWER_STATIONS),
      rightLower: createLowerEyelidGeometry(-1, DISMISSIVE_LOWER_STATIONS),
      leftBrow: createBrowGeometry(1, getDismissiveBrowStations(1)),
      rightBrow: createBrowGeometry(-1, getDismissiveBrowStations(-1)),
    },
    exhale: {
      leftUpper: createUpperEyelidGeometry(1, EXHALE_UPPER_STATIONS),
      rightUpper: createUpperEyelidGeometry(-1, EXHALE_UPPER_STATIONS),
      leftLower: createLowerEyelidGeometry(1, EXHALE_LOWER_STATIONS),
      rightLower: createLowerEyelidGeometry(-1, EXHALE_LOWER_STATIONS),
      leftBrow: createBrowGeometry(1, getExhaleBrowStations(1)),
      rightBrow: createBrowGeometry(-1, getExhaleBrowStations(-1)),
    },
    squint: {
      leftUpper: createUpperEyelidGeometry(1, SQUINT_UPPER_STATIONS),
      rightUpper: createUpperEyelidGeometry(-1, SQUINT_UPPER_STATIONS),
      leftLower: createLowerEyelidGeometry(1, SQUINT_LOWER_STATIONS),
      rightLower: createLowerEyelidGeometry(-1, SQUINT_LOWER_STATIONS),
      leftBrow: createBrowGeometry(1, getSquintBrowStations(1)),
      rightBrow: createBrowGeometry(-1, getSquintBrowStations(-1)),
    },
    hesitation: {
      leftUpper: createUpperEyelidGeometry(1, HESITATION_UPPER_STATIONS),
      rightUpper: createUpperEyelidGeometry(-1, HESITATION_UPPER_STATIONS),
      leftLower: createLowerEyelidGeometry(1, HESITATION_LOWER_STATIONS),
      rightLower: createLowerEyelidGeometry(-1, HESITATION_LOWER_STATIONS),
      leftBrow: createBrowGeometry(1, getHesitationBrowStations(1)),
      rightBrow: createBrowGeometry(-1, getHesitationBrowStations(-1)),
    },
    dread: {
      leftUpper: createUpperEyelidGeometry(1, DREAD_UPPER_STATIONS),
      rightUpper: createUpperEyelidGeometry(-1, DREAD_UPPER_STATIONS),
      leftLower: createLowerEyelidGeometry(1, DREAD_LOWER_STATIONS),
      rightLower: createLowerEyelidGeometry(-1, DREAD_LOWER_STATIONS),
      leftBrow: createBrowGeometry(1, getDreadBrowStations(1)),
      rightBrow: createBrowGeometry(-1, getDreadBrowStations(-1)),
    },
    unease: {
      leftUpper: createUpperEyelidGeometry(1, UNEASE_UPPER_STATIONS),
      rightUpper: createUpperEyelidGeometry(-1, UNEASE_UPPER_STATIONS),
      leftLower: createLowerEyelidGeometry(1, UNEASE_LOWER_STATIONS),
      rightLower: createLowerEyelidGeometry(-1, UNEASE_LOWER_STATIONS),
      leftBrow: createBrowGeometry(1, getUneaseBrowStations(1)),
      rightBrow: createBrowGeometry(-1, getUneaseBrowStations(-1)),
    },
  };

  interface EyeUnitHandles {
    gazePivot: THREE.Group;
    irisMesh: THREE.Mesh;
    pupilMesh: THREE.Mesh;
    upperLidMesh: THREE.Mesh;
    lowerLidMesh: THREE.Mesh;
  }

  const buildEyeUnit = (
    side: 'Left' | 'Right',
    sign: 1 | -1,
  ): { unit: THREE.Group; handles: EyeUnitHandles } => {
    const unit = new THREE.Group();
    unit.name = `Evan_${side}EyeUnit`;
    unit.position.set(sign * 0.0325, 0.156, 0.0758);
    unit.rotation.y = sign * 0.09;

    const gazePivot = new THREE.Group();
    gazePivot.name = `Evan_${side}GazePivot`;
    gazePivot.rotation.x = 0.025;

    const scleraMesh = new THREE.Mesh(scleraGeo, scleraMat);
    scleraMesh.name = `Evan_${side}Sclera`;

    const irisMesh = new THREE.Mesh(wearyIrisGeo, irisMat);
    irisMesh.name = `Evan_${side}Iris`;
    irisMesh.position.set(0, 0, 0.00918);

    const pupilMesh = new THREE.Mesh(wearyPupilGeo, pupilMat);
    pupilMesh.name = `Evan_${side}Pupil`;
    pupilMesh.position.set(0, 0, 0.00958);

    gazePivot.add(scleraMesh, irisMesh, pupilMesh);

    const upperLidMesh = new THREE.Mesh(
      side === 'Left' ? expressionGeos.weary.leftUpper : expressionGeos.weary.rightUpper,
      [tarsalLidMat, lashMat, creaseFoldMat],
    );
    upperLidMesh.name = `Evan_${side}UpperLid`;

    const lowerLidMesh = new THREE.Mesh(
      side === 'Left' ? expressionGeos.weary.leftLower : expressionGeos.weary.rightLower,
      tarsalLidMat,
    );
    lowerLidMesh.name = `Evan_${side}LowerLid`;

    for (const m of [scleraMesh, irisMesh, pupilMesh, upperLidMesh, lowerLidMesh]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }

    unit.add(gazePivot, upperLidMesh, lowerLidMesh);
    return {
      unit,
      handles: { gazePivot, irisMesh, pupilMesh, upperLidMesh, lowerLidMesh },
    };
  };

  const leftBuilt = buildEyeUnit('Left', 1);
  const rightBuilt = buildEyeUnit('Right', -1);

  const leftBrowMesh = new THREE.Mesh(expressionGeos.weary.leftBrow, browMat);
  leftBrowMesh.name = 'Evan_LeftBrow';
  leftBrowMesh.castShadow = true;
  leftBrowMesh.receiveShadow = true;

  const rightBrowMesh = new THREE.Mesh(expressionGeos.weary.rightBrow, browMat);
  rightBrowMesh.name = 'Evan_RightBrow';
  rightBrowMesh.castShadow = true;
  rightBrowMesh.receiveShadow = true;

  group.add(leftBuilt.unit, rightBuilt.unit, leftBrowMesh, rightBrowMesh);

  let activeExpr: EvanExpressionId = 'weary-neutral';
  let activeGazeOverride: number | null = null;
  let lastAppliedStateKey = '';

  const syncVisuals = () => {
    const resolvedExpr: EvanExpressionId =
      activeExpr === 'guarded-side-eye'
        ? 'guarded-side-eye'
        : activeExpr === 'dismissive-fatigue'
          ? 'dismissive-fatigue'
          : activeExpr === 'quiet-exhale'
            ? 'quiet-exhale'
            : activeExpr === 'focused-squint'
              ? 'focused-squint'
              : activeExpr === 'tense-hesitation'
                ? 'tense-hesitation'
                : activeExpr === 'quiet-dread'
                  ? 'quiet-dread'
                  : activeExpr === 'frozen-unease'
                    ? 'frozen-unease'
                    : 'weary-neutral';

    // Default horizontal & vertical gaze per expression
    const defaultGazeX =
      resolvedExpr === 'guarded-side-eye'
        ? 1.0
        : resolvedExpr === 'tense-hesitation'
          ? -0.62
          : resolvedExpr === 'quiet-dread'
            ? -0.35
            : resolvedExpr === 'frozen-unease'
              ? -0.45
              : 0.0;
    const defaultGazeY =
      resolvedExpr === 'guarded-side-eye'
        ? -0.02
        : resolvedExpr === 'dismissive-fatigue'
          ? -0.18
          : resolvedExpr === 'quiet-exhale'
            ? -0.12
            : resolvedExpr === 'focused-squint'
              ? -0.09
              : resolvedExpr === 'tense-hesitation'
                ? -0.05
                : resolvedExpr === 'quiet-dread'
                  ? -0.14
                  : resolvedExpr === 'frozen-unease'
                    ? -0.08
                    : 0.0;

    const gazeXNorm =
      activeGazeOverride === null
        ? defaultGazeX
        : THREE.MathUtils.clamp(activeGazeOverride, -1, 1);

    const stateKey = `${resolvedExpr}:${gazeXNorm.toFixed(3)}:${activeGazeOverride === null ? 'auto' : 'manual'}`;
    if (stateKey === lastAppliedStateKey) return;
    lastAppliedStateKey = stateKey;

    // 1. Update lids and brows
    if (resolvedExpr === 'guarded-side-eye') {
      leftBuilt.handles.upperLidMesh.geometry = expressionGeos.guarded.leftUpper;
      leftBuilt.handles.lowerLidMesh.geometry = expressionGeos.guarded.leftLower;
      rightBuilt.handles.upperLidMesh.geometry = expressionGeos.guarded.rightUpper;
      rightBuilt.handles.lowerLidMesh.geometry = expressionGeos.guarded.rightLower;

      const lookingLeft = gazeXNorm < -0.05;
      leftBrowMesh.geometry = lookingLeft
        ? expressionGeos.guarded.leftBrowLookLeft
        : expressionGeos.guarded.leftBrowLookRight;
      rightBrowMesh.geometry = lookingLeft
        ? expressionGeos.guarded.rightBrowLookLeft
        : expressionGeos.guarded.rightBrowLookRight;
    } else if (resolvedExpr === 'dismissive-fatigue') {
      leftBuilt.handles.upperLidMesh.geometry = expressionGeos.dismissive.leftUpper;
      leftBuilt.handles.lowerLidMesh.geometry = expressionGeos.dismissive.leftLower;
      rightBuilt.handles.upperLidMesh.geometry = expressionGeos.dismissive.rightUpper;
      rightBuilt.handles.lowerLidMesh.geometry = expressionGeos.dismissive.rightLower;

      leftBrowMesh.geometry = expressionGeos.dismissive.leftBrow;
      rightBrowMesh.geometry = expressionGeos.dismissive.rightBrow;
    } else if (resolvedExpr === 'quiet-exhale') {
      leftBuilt.handles.upperLidMesh.geometry = expressionGeos.exhale.leftUpper;
      leftBuilt.handles.lowerLidMesh.geometry = expressionGeos.exhale.leftLower;
      rightBuilt.handles.upperLidMesh.geometry = expressionGeos.exhale.rightUpper;
      rightBuilt.handles.lowerLidMesh.geometry = expressionGeos.exhale.rightLower;

      leftBrowMesh.geometry = expressionGeos.exhale.leftBrow;
      rightBrowMesh.geometry = expressionGeos.exhale.rightBrow;
    } else if (resolvedExpr === 'focused-squint') {
      leftBuilt.handles.upperLidMesh.geometry = expressionGeos.squint.leftUpper;
      leftBuilt.handles.lowerLidMesh.geometry = expressionGeos.squint.leftLower;
      rightBuilt.handles.upperLidMesh.geometry = expressionGeos.squint.rightUpper;
      rightBuilt.handles.lowerLidMesh.geometry = expressionGeos.squint.rightLower;

      leftBrowMesh.geometry = expressionGeos.squint.leftBrow;
      rightBrowMesh.geometry = expressionGeos.squint.rightBrow;
    } else if (resolvedExpr === 'tense-hesitation') {
      leftBuilt.handles.upperLidMesh.geometry = expressionGeos.hesitation.leftUpper;
      leftBuilt.handles.lowerLidMesh.geometry = expressionGeos.hesitation.leftLower;
      rightBuilt.handles.upperLidMesh.geometry = expressionGeos.hesitation.rightUpper;
      rightBuilt.handles.lowerLidMesh.geometry = expressionGeos.hesitation.rightLower;

      leftBrowMesh.geometry = expressionGeos.hesitation.leftBrow;
      rightBrowMesh.geometry = expressionGeos.hesitation.rightBrow;
    } else if (resolvedExpr === 'quiet-dread') {
      leftBuilt.handles.upperLidMesh.geometry = expressionGeos.dread.leftUpper;
      leftBuilt.handles.lowerLidMesh.geometry = expressionGeos.dread.leftLower;
      rightBuilt.handles.upperLidMesh.geometry = expressionGeos.dread.rightUpper;
      rightBuilt.handles.lowerLidMesh.geometry = expressionGeos.dread.rightLower;

      leftBrowMesh.geometry = expressionGeos.dread.leftBrow;
      rightBrowMesh.geometry = expressionGeos.dread.rightBrow;
    } else if (resolvedExpr === 'frozen-unease') {
      leftBuilt.handles.upperLidMesh.geometry = expressionGeos.unease.leftUpper;
      leftBuilt.handles.lowerLidMesh.geometry = expressionGeos.unease.leftLower;
      rightBuilt.handles.upperLidMesh.geometry = expressionGeos.unease.rightUpper;
      rightBuilt.handles.lowerLidMesh.geometry = expressionGeos.unease.rightLower;

      leftBrowMesh.geometry = expressionGeos.unease.leftBrow;
      rightBrowMesh.geometry = expressionGeos.unease.rightBrow;
    } else {
      leftBuilt.handles.upperLidMesh.geometry = expressionGeos.weary.leftUpper;
      leftBuilt.handles.lowerLidMesh.geometry = expressionGeos.weary.leftLower;
      rightBuilt.handles.upperLidMesh.geometry = expressionGeos.weary.rightUpper;
      rightBuilt.handles.lowerLidMesh.geometry = expressionGeos.weary.rightLower;

      leftBrowMesh.geometry = expressionGeos.weary.leftBrow;
      rightBrowMesh.geometry = expressionGeos.weary.rightBrow;
    }

    // 2. Update iris & pupil gaze (supports both Left -X and Right +X on any expression)
    if (resolvedExpr === 'weary-neutral' && Math.abs(gazeXNorm) < 0.001 && activeGazeOverride === null) {
      leftBuilt.handles.gazePivot.rotation.set(0.025, 0, 0);
      rightBuilt.handles.gazePivot.rotation.set(0.025, 0, 0);

      leftBuilt.handles.irisMesh.position.set(0, 0, 0.00918);
      leftBuilt.handles.pupilMesh.position.set(0, 0, 0.00958);
      rightBuilt.handles.irisMesh.position.set(0, 0, 0.00918);
      rightBuilt.handles.pupilMesh.position.set(0, 0, 0.00958);

      leftBuilt.handles.irisMesh.geometry = wearyIrisGeo;
      leftBuilt.handles.pupilMesh.geometry = wearyPupilGeo;
      rightBuilt.handles.irisMesh.geometry = wearyIrisGeo;
      rightBuilt.handles.pupilMesh.geometry = wearyPupilGeo;
    } else {
      // Because unit.rotation.y = sign * 0.09 toes the eyes slightly outward,
      // adding subtle convergence/divergence compensation keeps both irises aligned cleanly
      const uCenter = gazeXNorm * 0.40;
      const toeOffset = Math.abs(gazeXNorm) > 0.05 ? 0.01 : 0;
      const uLeft = THREE.MathUtils.clamp(uCenter + toeOffset, -0.43, 0.43);
      const uRight = THREE.MathUtils.clamp(uCenter - toeOffset, -0.43, 0.43);

      updateConformedEyeDiskGeometry(leftConformedIrisGeo, uLeft, defaultGazeY, 0.0051, 0.00024);
      updateConformedEyeDiskGeometry(
        leftConformedPupilGeo,
        uLeft + gazeXNorm * 0.01,
        defaultGazeY,
        0.0025,
        0.00044,
      );
      updateConformedEyeDiskGeometry(rightConformedIrisGeo, uRight, defaultGazeY, 0.0051, 0.00024);
      updateConformedEyeDiskGeometry(
        rightConformedPupilGeo,
        uRight + gazeXNorm * 0.01,
        defaultGazeY,
        0.0025,
        0.00044,
      );

      leftBuilt.handles.gazePivot.rotation.set(0, 0, 0);
      rightBuilt.handles.gazePivot.rotation.set(0, 0, 0);

      leftBuilt.handles.irisMesh.position.set(0, 0, 0);
      leftBuilt.handles.pupilMesh.position.set(0, 0, 0);
      rightBuilt.handles.irisMesh.position.set(0, 0, 0);
      rightBuilt.handles.pupilMesh.position.set(0, 0, 0);

      leftBuilt.handles.irisMesh.geometry = leftConformedIrisGeo;
      leftBuilt.handles.pupilMesh.geometry = leftConformedPupilGeo;
      rightBuilt.handles.irisMesh.geometry = rightConformedIrisGeo;
      rightBuilt.handles.pupilMesh.geometry = rightConformedPupilGeo;
    }
  };

  syncVisuals();

  const allMaterials = [
    scleraMat,
    irisMat,
    pupilMat,
    tarsalLidMat,
    creaseFoldMat,
    lashMat,
    browMat,
  ];
  const allGeometries = [
    scleraGeo,
    wearyIrisGeo,
    wearyPupilGeo,
    leftConformedIrisGeo,
    leftConformedPupilGeo,
    rightConformedIrisGeo,
    rightConformedPupilGeo,
    expressionGeos.weary.leftUpper,
    expressionGeos.weary.rightUpper,
    expressionGeos.weary.leftLower,
    expressionGeos.weary.rightLower,
    expressionGeos.weary.leftBrow,
    expressionGeos.weary.rightBrow,
    expressionGeos.guarded.leftUpper,
    expressionGeos.guarded.rightUpper,
    expressionGeos.guarded.leftLower,
    expressionGeos.guarded.rightLower,
    expressionGeos.guarded.leftBrowLookRight,
    expressionGeos.guarded.rightBrowLookRight,
    expressionGeos.guarded.leftBrowLookLeft,
    expressionGeos.guarded.rightBrowLookLeft,
    expressionGeos.dismissive.leftUpper,
    expressionGeos.dismissive.rightUpper,
    expressionGeos.dismissive.leftLower,
    expressionGeos.dismissive.rightLower,
    expressionGeos.dismissive.leftBrow,
    expressionGeos.dismissive.rightBrow,
    expressionGeos.exhale.leftUpper,
    expressionGeos.exhale.rightUpper,
    expressionGeos.exhale.leftLower,
    expressionGeos.exhale.rightLower,
    expressionGeos.exhale.leftBrow,
    expressionGeos.exhale.rightBrow,
    expressionGeos.squint.leftUpper,
    expressionGeos.squint.rightUpper,
    expressionGeos.squint.leftLower,
    expressionGeos.squint.rightLower,
    expressionGeos.squint.leftBrow,
    expressionGeos.squint.rightBrow,
    expressionGeos.hesitation.leftUpper,
    expressionGeos.hesitation.rightUpper,
    expressionGeos.hesitation.leftLower,
    expressionGeos.hesitation.rightLower,
    expressionGeos.hesitation.leftBrow,
    expressionGeos.hesitation.rightBrow,
    expressionGeos.dread.leftUpper,
    expressionGeos.dread.rightUpper,
    expressionGeos.dread.leftLower,
    expressionGeos.dread.rightLower,
    expressionGeos.dread.leftBrow,
    expressionGeos.dread.rightBrow,
    expressionGeos.unease.leftUpper,
    expressionGeos.unease.rightUpper,
    expressionGeos.unease.leftLower,
    expressionGeos.unease.rightLower,
    expressionGeos.unease.leftBrow,
    expressionGeos.unease.rightBrow,
  ];

  return {
    group,
    materials: allMaterials,
    geometries: allGeometries,
    setExpression: (expressionId: EvanExpressionId) => {
      activeExpr = expressionId;
      syncVisuals();
    },
    setGazeOverride: (gazeX: number | null) => {
      activeGazeOverride = gazeX;
      syncVisuals();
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
}
