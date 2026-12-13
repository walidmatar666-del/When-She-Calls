import * as THREE from 'three';
import { EVAN_WALK_STRIDE_SPEED } from './evanLegsBoots';
import { EvanPoseId, EvanPoseOverrides } from '../types';

export interface EvanArmsHandsRig {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
  rightGripAnchor: THREE.Group;
  applyPose: (
    pose: EvanPoseId,
    elapsedSec: number,
    animated: boolean,
    overrides?: EvanPoseOverrides,
  ) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

export interface BackpackFlashlightArmAngles {
  upperArm: [number, number, number];
  forearm: [number, number, number];
  hand: [number, number, number];
  fingerCurl: number;
  thumbPinch: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smootherstep(u: number): number {
  const c = clamp01(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function lerpTriplet(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  u: number,
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

function lerpArmAngles(
  a: BackpackFlashlightArmAngles,
  b: BackpackFlashlightArmAngles,
  u: number,
): BackpackFlashlightArmAngles {
  return {
    upperArm: lerpTriplet(a.upperArm, b.upperArm, u),
    forearm: lerpTriplet(a.forearm, b.forearm, u),
    hand: lerpTriplet(a.hand, b.hand, u),
    fingerCurl: a.fingerCurl + (b.fingerCurl - a.fingerCurl) * u,
    thumbPinch: a.thumbPinch + (b.thumbPinch - a.thumbPinch) * u,
  };
}

/**
 * Computes continuous articulated right-arm & finger keyframe angles across:
 * - 'backpack-reach' (Shot 9b, 0..3s): exits kangaroo pocket, sweeps outside hip,
 *   and slips fingertips downward into the -X backpack side pocket collar.
 * - 'flashlight-pull' (Shot 9c, 0..3s): closes grip around stowed flashlight inside pocket
 *   (0..0.85s) and draws it smoothly upward-forward clear of the pocket rim (0.85..2.85s).
 */
export function computeBackpackFlashlightArmAngles(
  pose: 'backpack-reach' | 'flashlight-pull',
  elapsedSec: number,
): BackpackFlashlightArmAngles {
  const t = Math.max(0, elapsedSec);

  const pocketsPose: BackpackFlashlightArmAngles = {
    upperArm: [0.24, -0.08, -0.20],
    forearm: [-1.44, 0.0, 0.72],
    hand: [-0.50, 0.10, 0.98],
    fingerCurl: 0.85,
    thumbPinch: 0.58,
  };

  // Clear kangaroo pocket slit outward-forward without clipping torso
  const clearHoodiePose: BackpackFlashlightArmAngles = {
    upperArm: [0.06, -0.16, -0.78],
    forearm: [-0.95, 0.25, 0.72],
    hand: [-0.45, 0.28, 0.36],
    fingerCurl: 0.42,
    thumbPinch: 0.34,
  };

  // Sweep elbow outward & poise open fingertips right above the -X side pocket collar
  const hoverPocketPose: BackpackFlashlightArmAngles = {
    upperArm: [-0.034, -0.42, -1.654],
    forearm: [0.0, 1.474, 2.296],
    hand: [-1.148, 0.67, -0.028],
    fingerCurl: 0.22,
    thumbPinch: 0.20,
  };

  // Slip fingers cleanly inside the -X backpack side pocket collar (-0.153, -0.133, -0.192)
  const insidePocketPose: BackpackFlashlightArmAngles = {
    upperArm: [0.084, -0.539, -1.408],
    forearm: [0.0, 1.157, 2.221],
    hand: [-0.956, 0.651, -0.37],
    fingerCurl: 0.26,
    thumbPinch: 0.26,
  };

  if (pose === 'backpack-reach') {
    if (t <= 0.85) {
      return lerpArmAngles(pocketsPose, clearHoodiePose, smootherstep(t / 0.85));
    }
    if (t <= 2.05) {
      return lerpArmAngles(clearHoodiePose, hoverPocketPose, smootherstep((t - 0.85) / 1.2));
    }
    return lerpArmAngles(hoverPocketPose, insidePocketPose, smootherstep((t - 2.05) / 0.95));
  }

  // 'flashlight-pull': close fingers onto flashlight barrel inside pocket, then draw cleanly clear
  const gripInsidePocketPose: BackpackFlashlightArmAngles = {
    upperArm: [0.084, -0.539, -1.408],
    forearm: [0.0, 1.157, 2.221],
    hand: [-0.956, 0.651, -0.37],
    fingerCurl: 1.32,
    thumbPinch: 1.0,
  };

  const drawnClearPose: BackpackFlashlightArmAngles = {
    upperArm: [0.0, -0.134, -1.571],
    forearm: [0.0, 1.444, 2.492],
    hand: [-0.994, 0.471, -0.266],
    fingerCurl: 1.42,
    thumbPinch: 1.05,
  };

  if (t <= 0.85) {
    return lerpArmAngles(insidePocketPose, gripInsidePocketPose, smootherstep(t / 0.85));
  }
  return lerpArmAngles(gripInsidePocketPose, drawnClearPose, smootherstep((t - 0.85) / 1.9));
}

type Pt3 = [number, number, number];

const MAT_SLEEVE_MAIN = 0;
const MAT_SLEEVE_CUFF = 1;
const MAT_SLEEVE_SHADOW = 2;

const MAT_HAND_SKIN = 0;
const MAT_HAND_SHADE = 1;

function pushTri(bucket: number[], a: Pt3, b: Pt3, c: Pt3): void {
  bucket.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

function pushQuad(bucket: number[], a: Pt3, b: Pt3, c: Pt3, d: Pt3): void {
  pushTri(bucket, a, b, c);
  pushTri(bucket, a, c, d);
}

/**
 * Builds an 8-sided tapered low-poly tube geometry from stacked profile rings
 * with optional top/bottom end caps and per-ring material assignment.
 */
function createFacetedLimbTubeGeometry(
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

  // Side walls (rings ordered bottom-to-top)
  for (let r = 0; r < rings.length - 1; r++) {
    const matIdx = rings[r].matIndex ?? 0;
    const bucket = buckets[matIdx];
    const lo = ringPts[r];
    const hi = ringPts[r + 1];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      // Outward winding around +Y axis when theta increases in XZ (cos, sin)
      pushQuad(bucket, lo[i], hi[i], hi[next], lo[next]);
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
 * Builds a low-poly faceted octagonal prism segment for palm or finger phalanges,
 * anchored at y=0 and extending downward to y=-length.
 */
function createBoxyFacetSegmentGeometry(
  topHalfX: number,
  topHalfZ: number,
  botHalfX: number,
  botHalfZ: number,
  length: number,
  bevelTopMat: number,
  sideMat: number,
  shadeMat: number,
): THREE.BufferGeometry {
  const buckets: [number[], number[]] = [[], []];
  const r = (hx: number, hz: number, y: number): Pt3[] => [
    [-hx, y, -hz],
    [hx, y, -hz],
    [hx, y, hz],
    [-hx, y, hz],
  ];

  const top = r(topHalfX, topHalfZ, 0.002);
  const bot = r(botHalfX, botHalfZ, -length);

  // Side walls (0=-Z back, 1=+X outer, 2=+Z front, 3=-X inner)
  const sideBuckets = [shadeMat, sideMat, sideMat, shadeMat];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    pushQuad(buckets[sideBuckets[i]], bot[i], top[i], top[next], bot[next]);
  }

  // Top & Bottom caps
  pushQuad(buckets[bevelTopMat], top[0], top[1], top[2], top[3]);
  pushQuad(buckets[shadeMat], bot[3], bot[2], bot[1], bot[0]);

  const totalFloats = buckets[0].length + buckets[1].length;
  const merged = new Float32Array(totalFloats);
  merged.set(buckets[0], 0);
  merged.set(buckets[1], buckets[0].length);

  const geom = new THREE.BufferGeometry();
  const c0 = buckets[0].length / 3;
  const c1 = buckets[1].length / 3;
  if (c0 > 0) geom.addGroup(0, c0, 0);
  if (c1 > 0) geom.addGroup(c0, c1, 1);

  geom.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Creates a faceted palm mesh (wrist at y=0 down to knuckles at y=-0.072).
 * Neutral orientation: palm faces inward (-sign * X), thumb side is forward (+Z).
 */
function createPalmGeometry(sign: 1 | -1): THREE.BufferGeometry {
  const buckets: [number[], number[]] = [[], []];
  const skin = buckets[MAT_HAND_SKIN];
  const shade = buckets[MAT_HAND_SHADE];

  // Wrist ring (y = +0.004, tucks cleanly inside hoodie cuff opening across sharp wrist bends)
  const w: Pt3[] = [
    [-0.009, 0.004, -0.018],
    [0.009, 0.004, -0.018],
    [0.009, 0.004, 0.018],
    [-0.009, 0.004, 0.018],
  ];
  // Mid-palm ring (y = -0.036, thumb-thenar flare on +Z)
  const m: Pt3[] = [
    [-0.012, -0.036, -0.031],
    [0.012, -0.036, -0.031],
    [0.013, -0.036, 0.035],
    [-0.013, -0.036, 0.035],
  ];
  // Knuckle ridge (y = -0.072)
  const k: Pt3[] = [
    [-0.010, -0.072, -0.034],
    [0.010, -0.072, -0.034],
    [0.010, -0.072, 0.034],
    [-0.010, -0.072, 0.034],
  ];

  const emitSection = (lo: Pt3[], hi: Pt3[]) => {
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      // Inner palm face (-sign * X) gets subtle crease shade; outer back gets main skin
      const isPalmFace = (sign === 1 && i === 3) || (sign === -1 && i === 1);
      pushQuad(isPalmFace ? shade : skin, lo[i], hi[i], hi[next], lo[next]);
    }
  };

  emitSection(m, w);
  emitSection(k, m);

  // Wrist top cap & knuckle bottom cap
  pushQuad(shade, w[0], w[1], w[2], w[3]);
  pushQuad(shade, k[3], k[2], k[1], k[0]);

  const totalFloats = skin.length + shade.length;
  const merged = new Float32Array(totalFloats);
  merged.set(skin, 0);
  merged.set(shade, skin.length);

  const geom = new THREE.BufferGeometry();
  const c0 = skin.length / 3;
  const c1 = shade.length / 3;
  geom.addGroup(0, c0, 0);
  geom.addGroup(c0, c1, 1);

  geom.setAttribute('position', new THREE.BufferAttribute(merged, 3));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

interface FingerRigHandles {
  proximalPivot: THREE.Group;
  distalPivot: THREE.Group;
  baseSplayX: number;
  baseSpreadX: number;
}

interface ArmSideHandles {
  shoulderPivot: THREE.Group;
  elbowPivot: THREE.Group;
  wristPivot: THREE.Group;
  thumbProximal: THREE.Group;
  thumbDistal: THREE.Group;
  fingers: FingerRigHandles[];
  rightGripAnchor?: THREE.Group;
}

export function createEvanArmsHands(): EvanArmsHandsRig {
  const group = new THREE.Group();
  group.name = 'Evan_ArmsHands';

  const sleeveMainMat = new THREE.MeshStandardMaterial({
    name: 'Evan_SleeveMain_Mat',
    color: new THREE.Color('#1a1d22'),
    roughness: 0.90,
    metalness: 0.03,
    flatShading: true,
  });

  const sleeveCuffMat = new THREE.MeshStandardMaterial({
    name: 'Evan_SleeveCuff_Mat',
    color: new THREE.Color('#14171b'),
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const sleeveShadowMat = new THREE.MeshStandardMaterial({
    name: 'Evan_SleeveShadow_Mat',
    color: new THREE.Color('#0c0e11'),
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });

  const handSkinMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HandSkin_Mat',
    color: new THREE.Color('#c7ab91'),
    roughness: 0.78,
    metalness: 0.02,
    flatShading: true,
  });

  const handShadeMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HandShade_Mat',
    color: new THREE.Color('#b29278'),
    roughness: 0.84,
    metalness: 0.01,
    flatShading: true,
  });

  const sleeveMaterials = [sleeveMainMat, sleeveCuffMat, sleeveShadowMat];
  const handMaterials = [handSkinMat, handShadeMat];

  const allGeometries: THREE.BufferGeometry[] = [];

  // Shared upper arm geometry per side (mirror X offset cleanly)
  const buildUpperArmGeo = (sign: 1 | -1) => {
    const geo = createFacetedLimbTubeGeometry(
      [
        { y: -0.268, rx: 0.049, rz: 0.048, offsetX: sign * 0.004, matIndex: MAT_SLEEVE_MAIN },
        { y: -0.215, rx: 0.054, rz: 0.052, offsetX: sign * 0.006, matIndex: MAT_SLEEVE_MAIN },
        { y: -0.125, rx: 0.060, rz: 0.058, offsetX: sign * 0.008, matIndex: MAT_SLEEVE_MAIN },
        { y: -0.025, rx: 0.066, rz: 0.063, offsetX: sign * 0.004, matIndex: MAT_SLEEVE_MAIN },
        { y: 0.024, rx: 0.062, rz: 0.058, offsetX: -sign * 0.006, matIndex: MAT_SLEEVE_MAIN },
        { y: 0.048, rx: 0.042, rz: 0.042, offsetX: -sign * 0.014, matIndex: MAT_SLEEVE_SHADOW },
      ],
      MAT_SLEEVE_SHADOW,
      MAT_SLEEVE_SHADOW,
    );
    allGeometries.push(geo);
    return geo;
  };

  const buildForearmGeo = (sign: 1 | -1) => {
    const geo = createFacetedLimbTubeGeometry(
      [
        { y: -0.234, rx: 0.032, rz: 0.036, offsetX: 0, matIndex: MAT_SLEEVE_CUFF },
        { y: -0.184, rx: 0.035, rz: 0.039, offsetX: 0, matIndex: MAT_SLEEVE_CUFF },
        { y: -0.172, rx: 0.044, rz: 0.045, offsetX: sign * 0.001, matIndex: MAT_SLEEVE_MAIN },
        { y: -0.082, rx: 0.050, rz: 0.050, offsetX: sign * 0.002, matIndex: MAT_SLEEVE_MAIN },
        { y: 0.004, rx: 0.049, rz: 0.048, offsetX: sign * 0.002, matIndex: MAT_SLEEVE_MAIN },
        { y: 0.028, rx: 0.038, rz: 0.038, offsetX: 0, matIndex: MAT_SLEEVE_SHADOW },
      ],
      MAT_SLEEVE_SHADOW,
      MAT_SLEEVE_SHADOW,
    );
    allGeometries.push(geo);
    return geo;
  };

  // Finger phalanx geometries (index, middle, ring, pinky, thumb)
  const fingerSpecs = [
    { name: 'Index', z: 0.025, y: -0.071, proxLen: 0.036, distLen: 0.030, halfW: 0.0072, splayZ: -0.05 },
    { name: 'Middle', z: 0.0085, y: -0.072, proxLen: 0.040, distLen: 0.034, halfW: 0.0074, splayZ: -0.015 },
    { name: 'Ring', z: -0.0085, y: -0.071, proxLen: 0.037, distLen: 0.031, halfW: 0.0070, splayZ: 0.025 },
    { name: 'Pinky', z: -0.025, y: -0.068, proxLen: 0.030, distLen: 0.024, halfW: 0.0062, splayZ: 0.07 },
  ];

  const fingerGeoPairs = fingerSpecs.map((spec) => {
    const proxGeo = createBoxyFacetSegmentGeometry(
      0.0072,
      spec.halfW,
      0.0064,
      spec.halfW * 0.92,
      spec.proxLen,
      MAT_HAND_SKIN,
      MAT_HAND_SKIN,
      MAT_HAND_SHADE,
    );
    const distGeo = createBoxyFacetSegmentGeometry(
      0.0062,
      spec.halfW * 0.90,
      0.0046,
      spec.halfW * 0.72,
      spec.distLen,
      MAT_HAND_SKIN,
      MAT_HAND_SKIN,
      MAT_HAND_SHADE,
    );
    allGeometries.push(proxGeo, distGeo);
    return { spec, proxGeo, distGeo };
  });

  const thumbProxGeo = createBoxyFacetSegmentGeometry(
    0.0080,
    0.0082,
    0.0070,
    0.0074,
    0.030,
    MAT_HAND_SKIN,
    MAT_HAND_SKIN,
    MAT_HAND_SHADE,
  );
  const thumbDistGeo = createBoxyFacetSegmentGeometry(
    0.0068,
    0.0072,
    0.0050,
    0.0056,
    0.025,
    MAT_HAND_SKIN,
    MAT_HAND_SKIN,
    MAT_HAND_SHADE,
  );
  allGeometries.push(thumbProxGeo, thumbDistGeo);

  const buildArmSide = (side: 'Left' | 'Right', sign: 1 | -1): ArmSideHandles => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.name = `Evan_${side}ShoulderPivot`;
    shoulderPivot.position.set(sign * 0.172, -0.105, -0.006);

    const upperArmMesh = new THREE.Mesh(buildUpperArmGeo(sign), sleeveMaterials);
    upperArmMesh.name = `Evan_${side}UpperArmSleeve`;
    upperArmMesh.castShadow = true;
    upperArmMesh.receiveShadow = true;
    shoulderPivot.add(upperArmMesh);

    const elbowPivot = new THREE.Group();
    elbowPivot.name = `Evan_${side}ElbowPivot`;
    elbowPivot.position.set(sign * 0.004, -0.255, 0.0);
    shoulderPivot.add(elbowPivot);

    const forearmMesh = new THREE.Mesh(buildForearmGeo(sign), sleeveMaterials);
    forearmMesh.name = `Evan_${side}ForearmSleeve`;
    forearmMesh.castShadow = true;
    forearmMesh.receiveShadow = true;
    elbowPivot.add(forearmMesh);

    const wristPivot = new THREE.Group();
    wristPivot.name = `Evan_${side}WristPivot`;
    wristPivot.position.set(0, -0.225, 0);
    elbowPivot.add(wristPivot);

    const palmGeo = createPalmGeometry(sign);
    allGeometries.push(palmGeo);
    const palmMesh = new THREE.Mesh(palmGeo, handMaterials);
    palmMesh.name = `Evan_${side}Palm`;
    palmMesh.castShadow = true;
    palmMesh.receiveShadow = true;
    wristPivot.add(palmMesh);

    // Individual 2-segment low-poly fingers
    const fingers: FingerRigHandles[] = fingerGeoPairs.map(({ spec, proxGeo, distGeo }) => {
      const proximalPivot = new THREE.Group();
      proximalPivot.name = `Evan_${side}${spec.name}Proximal`;
      proximalPivot.position.set(0, spec.y, spec.z);

      const proxMesh = new THREE.Mesh(proxGeo, handMaterials);
      proxMesh.name = `Evan_${side}${spec.name}ProxMesh`;
      proxMesh.castShadow = true;
      proxMesh.receiveShadow = true;
      proximalPivot.add(proxMesh);

      const distalPivot = new THREE.Group();
      distalPivot.name = `Evan_${side}${spec.name}Distal`;
      distalPivot.position.set(0, -spec.proxLen, 0);

      const distMesh = new THREE.Mesh(distGeo, handMaterials);
      distMesh.name = `Evan_${side}${spec.name}DistMesh`;
      distMesh.castShadow = true;
      distMesh.receiveShadow = true;
      distalPivot.add(distMesh);

      proximalPivot.add(distalPivot);
      wristPivot.add(proximalPivot);

      return {
        proximalPivot,
        distalPivot,
        baseSplayX: spec.splayZ,
        baseSpreadX: sign * 0.04,
      };
    });

    // Articulated 2-segment low-poly thumb
    const thumbProximal = new THREE.Group();
    thumbProximal.name = `Evan_${side}ThumbProximal`;
    thumbProximal.position.set(-sign * 0.005, -0.028, 0.031);

    const thumbProxMesh = new THREE.Mesh(thumbProxGeo, handMaterials);
    thumbProxMesh.castShadow = true;
    thumbProxMesh.receiveShadow = true;
    thumbProximal.add(thumbProxMesh);

    const thumbDistal = new THREE.Group();
    thumbDistal.name = `Evan_${side}ThumbDistal`;
    thumbDistal.position.set(0, -0.030, 0);

    const thumbDistMesh = new THREE.Mesh(thumbDistGeo, handMaterials);
    thumbDistMesh.castShadow = true;
    thumbDistMesh.receiveShadow = true;
    thumbDistal.add(thumbDistMesh);

    thumbProximal.add(thumbDistal);
    wristPivot.add(thumbProximal);

    let rightGripAnchor: THREE.Group | undefined;
    if (side === 'Right') {
      rightGripAnchor = new THREE.Group();
      rightGripAnchor.name = 'Evan_RightFlashlightGripAnchor';
      rightGripAnchor.position.set(0.022, -0.052, 0.005);
      wristPivot.add(rightGripAnchor);
    }

    group.add(shoulderPivot);
    return {
      shoulderPivot,
      elbowPivot,
      wristPivot,
      thumbProximal,
      thumbDistal,
      fingers,
      rightGripAnchor,
    };
  };

  const leftArm = buildArmSide('Left', 1);
  const rightArm = buildArmSide('Right', -1);

  const setHandCurl = (
    arm: ArmSideHandles,
    sign: 1 | -1,
    curlAmt: number,
    thumbPinch: number,
    splayScale = 1.0,
  ) => {
    arm.fingers.forEach((f, idx) => {
      const stagger = idx * 0.06;
      const proxCurl = (curlAmt + stagger * curlAmt) * 0.92;
      const distCurl = (curlAmt + stagger * curlAmt) * 1.05;
      // Curl inward toward the palm (-sign * X -> rot.z = -sign * curl)
      f.proximalPivot.rotation.set(f.baseSplayX * splayScale, 0, -sign * proxCurl);
      f.distalPivot.rotation.set(0, 0, -sign * distCurl);
    });
    arm.thumbProximal.rotation.set(
      -0.30 + thumbPinch * 0.14,
      sign * (0.32 + thumbPinch * 0.24),
      -sign * (0.28 + thumbPinch * 0.42),
    );
    arm.thumbDistal.rotation.set(-0.18 * thumbPinch, 0, -sign * (0.18 + thumbPinch * 0.46));
  };

  const rig: EvanArmsHandsRig = {
    group,
    materials: [...sleeveMaterials, ...handMaterials],
    geometries: allGeometries,
    rightGripAnchor: rightArm.rightGripAnchor!,
    applyPose: (
      pose: EvanPoseId,
      elapsedSec: number,
      animated: boolean,
      overrides?: EvanPoseOverrides,
    ) => {
      const t = animated ? elapsedSec : 0;

      if (pose === 'pockets' || pose === 'pockets-walk') {
        const breath = Math.sin(t * 1.4);
        // Elbows sweep subtly back & out; forearms bend forward & inward into kangaroo pocket slits
        leftArm.shoulderPivot.rotation.set(0.24 + breath * 0.012, 0.08, 0.20);
        leftArm.elbowPivot.rotation.set(-1.44 - breath * 0.01, 0, -0.72);
        leftArm.wristPivot.rotation.set(-0.50, -0.10, -0.98);
        setHandCurl(leftArm, 1, 0.85, 0.58);

        rightArm.shoulderPivot.rotation.set(0.24 + breath * 0.012, -0.08, -0.20);
        rightArm.elbowPivot.rotation.set(-1.44 - breath * 0.01, 0, 0.72);
        rightArm.wristPivot.rotation.set(-0.50, 0.10, 0.98);
        setHandCurl(rightArm, -1, 0.85, 0.58);
      } else if (pose === 'walk') {
        const stride = t * EVAN_WALK_STRIDE_SPEED;
        const swingL = Math.sin(stride) * 0.24;
        const swingR = -Math.sin(stride) * 0.24;

        // Left arm swings opposite to left leg stride
        leftArm.shoulderPivot.rotation.set(0.08 + swingL, 0.02, 0.11);
        leftArm.elbowPivot.rotation.set(-0.22 - Math.max(0, -swingL) * 0.22, 0, -0.04);
        leftArm.wristPivot.rotation.set(0.05, 0, -0.06);
        setHandCurl(leftArm, 1, 0.36, 0.26);

        rightArm.shoulderPivot.rotation.set(0.08 + swingR, -0.02, -0.11);
        rightArm.elbowPivot.rotation.set(-0.22 - Math.max(0, -swingR) * 0.22, 0, 0.04);
        rightArm.wristPivot.rotation.set(0.05, 0, 0.06);
        setHandCurl(rightArm, -1, 0.36, 0.26);
      } else if (pose === 'a-pose') {
        // 45-degree A-Pose (Bind): clean ribcage clearance, neutral wrist, and fanned relaxed fingers
        leftArm.shoulderPivot.rotation.set(0.02, 0, 0.76);
        leftArm.elbowPivot.rotation.set(-0.08, 0, 0.02);
        leftArm.wristPivot.rotation.set(0, 0, 0.06);
        setHandCurl(leftArm, 1, 0.14, 0.08, 2.0);
        leftArm.thumbProximal.rotation.set(-0.34, 0.28, -0.22);
        leftArm.thumbDistal.rotation.set(-0.04, 0, -0.14);

        rightArm.shoulderPivot.rotation.set(0.02, 0, -0.76);
        rightArm.elbowPivot.rotation.set(-0.08, 0, -0.02);
        rightArm.wristPivot.rotation.set(0, 0, -0.06);
        setHandCurl(rightArm, -1, 0.14, 0.08, 2.0);
        rightArm.thumbProximal.rotation.set(-0.34, -0.28, 0.22);
        rightArm.thumbDistal.rotation.set(-0.04, 0, 0.14);
      } else if (pose === 'backpack-reach' || pose === 'flashlight-pull') {
        const reach = computeBackpackFlashlightArmAngles(pose, t);
        const breath = Math.sin(t * 1.4);
        leftArm.shoulderPivot.rotation.set(0.24 + breath * 0.012, 0.08, 0.20);
        leftArm.elbowPivot.rotation.set(-1.44 - breath * 0.01, 0, -0.72);
        leftArm.wristPivot.rotation.set(-0.50, -0.10, -0.98);
        setHandCurl(leftArm, 1, 0.85, 0.58);

        rightArm.shoulderPivot.rotation.set(...reach.upperArm);
        rightArm.elbowPivot.rotation.set(...reach.forearm);
        rightArm.wristPivot.rotation.set(...reach.hand);
        setHandCurl(rightArm, -1, reach.fingerCurl, reach.thumbPinch, 1.15);
      } else {
        // Flashlight Draw: Right arm raised forward in a flashlight-grip posture; left arm braced cautiously
        const pulse = Math.sin(t * 1.8);
        const pitchOffset = overrides?.rightArmPitchOffset ?? 0;
        const yawOffset = overrides?.rightArmYawOffset ?? 0;
        leftArm.shoulderPivot.rotation.set(0.12 + pulse * 0.015, 0.04, 0.15);
        leftArm.elbowPivot.rotation.set(-0.46, 0, -0.10);
        leftArm.wristPivot.rotation.set(0.06, 0, -0.08);
        setHandCurl(leftArm, 1, 0.46, 0.30);

        rightArm.shoulderPivot.rotation.set(
          -0.88 + pulse * 0.016 + pitchOffset,
          -0.08 + yawOffset,
          -0.14,
        );
        rightArm.elbowPivot.rotation.set(-0.32 + pulse * 0.018, -0.12, 0.14);
        rightArm.wristPivot.rotation.set(0.90, -0.16, 0.06);
        const gripSpecs = [
          { f: rightArm.fingers[0], splayX: -0.015, proxCurl: 1.48, distCurl: 1.42 },
          { f: rightArm.fingers[1], splayX: 0.0, proxCurl: 1.62, distCurl: 1.45 },
          { f: rightArm.fingers[2], splayX: 0.015, proxCurl: 1.65, distCurl: 1.38 },
          { f: rightArm.fingers[3], splayX: 0.03, proxCurl: 1.38, distCurl: 1.35 },
        ];
        for (const spec of gripSpecs) {
          spec.f.proximalPivot.rotation.set(spec.splayX, 0, spec.proxCurl);
          spec.f.distalPivot.rotation.set(0, 0, spec.distCurl);
        }
        rightArm.thumbProximal.rotation.set(0.18, 0.25, 1.18);
        rightArm.thumbDistal.rotation.set(0.08, 0, -0.78);
      }
    },
    setWireframe: (enabled: boolean) => {
      for (const mat of [...sleeveMaterials, ...handMaterials]) {
        mat.wireframe = enabled;
      }
    },
    dispose: () => {
      for (const geo of allGeometries) geo.dispose();
      for (const mat of [...sleeveMaterials, ...handMaterials]) mat.dispose();
    },
  };

  rig.applyPose('pockets', 0, false);
  return rig;
}
