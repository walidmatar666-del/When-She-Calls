import * as THREE from 'three';

export interface EvanFlashlightBeamParams {
  beamIntensity: number;
  glareIntensity: number;
}

export interface EvanBackpackFlashlightRig {
  backpackGroup: THREE.Group;
  flashlightGroup: THREE.Group;
  sideHolsterAnchor: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
  setFlashlightBeam: (params: EvanFlashlightBeamParams) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

type Pt3 = [number, number, number];

const MAT_PACK_MAIN = 0;
const MAT_PACK_SHADE = 1;
const MAT_PACK_HIGHLIGHT = 2;
const MAT_PACK_WEBBING = 3;

const MAT_FLASH_BODY = 0;
const MAT_FLASH_GRIP = 1;
const MAT_FLASH_LENS = 2;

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

function finalizeMultiGroupGeometry(buckets: number[][]): THREE.BufferGeometry {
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
 * Builds an 8-point chamfered rectangular prism from stacked bottom-to-top rings.
 */
function buildChamferedStack(
  buckets: number[][],
  layers: Array<{
    y: number;
    halfX: number;
    chamferX: number;
    zFront: number;
    zFrontMid: number;
    zRearMid: number;
    zRear: number;
    matSide?: number;
    matRear?: number;
  }>,
  topCapMat: number | null,
  botCapMat: number | null,
  offsetX = 0,
): void {
  const ringPts: Pt3[][] = layers.map((l) => [
    [offsetX - l.chamferX, l.y, l.zRear],
    [offsetX + l.chamferX, l.y, l.zRear],
    [offsetX + l.halfX, l.y, l.zRearMid],
    [offsetX + l.halfX, l.y, l.zFrontMid],
    [offsetX + l.chamferX, l.y, l.zFront],
    [offsetX - l.chamferX, l.y, l.zFront],
    [offsetX - l.halfX, l.y, l.zFrontMid],
    [offsetX - l.halfX, l.y, l.zRearMid],
  ]);

  const segs = 8;
  for (let r = 0; r < layers.length - 1; r++) {
    const lo = ringPts[r];
    const hi = ringPts[r + 1];
    const sideMat = layers[r].matSide ?? MAT_PACK_MAIN;
    const rearMat = layers[r].matRear ?? MAT_PACK_HIGHLIGHT;
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      const mat =
        i === 0
          ? rearMat
          : i === 4 || i === 3 || i === 5
            ? MAT_PACK_SHADE
            : sideMat;
      pushQuad(buckets[mat], lo[i], hi[i], hi[next], lo[next]);
    }
  }

  if (botCapMat !== null) {
    const first = layers[0];
    const center: Pt3 = [offsetX, first.y, (first.zFront + first.zRear) * 0.5];
    const pts = ringPts[0];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      pushTri(buckets[botCapMat], pts[i], pts[next], center);
    }
  }

  if (topCapMat !== null) {
    const last = layers[layers.length - 1];
    const center: Pt3 = [offsetX, last.y, (last.zFront + last.zRear) * 0.5];
    const pts = ringPts[ringPts.length - 1];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      pushTri(buckets[topCapMat], pts[next], pts[i], center);
    }
  }
}

/**
 * Emits a beveled strap ribbon along a sequence of torso-wrapping stations (right/+X side
 * mirrored automatically to -X). Each ring has 4 points ordered [xIn-away, xOut-away,
 * xOut-toward, xIn-toward] so outward winding holds continuously around the shoulder arc.
 */
function emitMirroredStrapLoop(
  buckets: number[][],
  stations: Array<[Pt3, Pt3, Pt3, Pt3]>,
  frontFaceMat: number,
  sideMat: number,
): void {
  for (let s = 0; s < stations.length - 1; s++) {
    const lo = stations[s];
    const hi = stations[s + 1];
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      const mat = i === 0 ? frontFaceMat : sideMat;
      pushQuad(buckets[mat], lo[i], hi[i], hi[next], lo[next]);
      pushQuad(
        buckets[mat],
        mirrorX(hi[i]),
        mirrorX(lo[i]),
        mirrorX(lo[next]),
        mirrorX(hi[next]),
      );
    }
  }
  const first = stations[0];
  const last = stations[stations.length - 1];
  pushQuad(buckets[sideMat], first[0], first[1], first[2], first[3]);
  pushQuad(buckets[sideMat], mirrorX(first[1]), mirrorX(first[0]), mirrorX(first[3]), mirrorX(first[2]));
  pushQuad(buckets[sideMat], last[3], last[2], last[1], last[0]);
  pushQuad(buckets[sideMat], mirrorX(last[2]), mirrorX(last[3]), mirrorX(last[0]), mirrorX(last[1]));
}

/**
 * Emits a low-poly beveled box (used for grab handle, zipper flap, and hardware buckles).
 */
function emitBox(
  bucket: number[],
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  zMin: number,
  zMax: number,
  shadeBucket?: number[],
): void {
  const b: Pt3[] = [
    [xMin, yMin, zMin],
    [xMax, yMin, zMin],
    [xMax, yMin, zMax],
    [xMin, yMin, zMax],
  ];
  const t: Pt3[] = [
    [xMin, yMax, zMin],
    [xMax, yMax, zMin],
    [xMax, yMax, zMax],
    [xMin, yMax, zMax],
  ];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    const target = i === 2 && shadeBucket ? shadeBucket : bucket;
    pushQuad(target, b[i], t[i], t[next], b[next]);
  }
  pushQuad(bucket, t[0], t[3], t[2], t[1]);
  pushQuad(shadeBucket ?? bucket, b[0], b[1], b[2], b[3]);
}

function createBackpackGeometry(): THREE.BufferGeometry {
  const buckets: [number[], number[], number[], number[]] = [[], [], [], []];
  const mainBucket = buckets[MAT_PACK_MAIN];
  const shadeBucket = buckets[MAT_PACK_SHADE];
  const hiBucket = buckets[MAT_PACK_HIGHLIGHT];
  const webBucket = buckets[MAT_PACK_WEBBING];

  // 1. Main backpack body (-0.438 bottom base up to -0.042 rounded crown),
  // offset cleanly behind torso back contour with zero upper-back overlap
  buildChamferedStack(
    buckets,
    [
      { y: -0.438, halfX: 0.132, chamferX: 0.106, zFront: -0.108, zFrontMid: -0.100, zRearMid: -0.234, zRear: -0.244, matSide: MAT_PACK_SHADE, matRear: MAT_PACK_SHADE },
      { y: -0.395, halfX: 0.142, chamferX: 0.116, zFront: -0.108, zFrontMid: -0.098, zRearMid: -0.250, zRear: -0.260, matSide: MAT_PACK_MAIN, matRear: MAT_PACK_MAIN },
      { y: -0.265, halfX: 0.138, chamferX: 0.114, zFront: -0.114, zFrontMid: -0.104, zRearMid: -0.252, zRear: -0.262, matSide: MAT_PACK_MAIN, matRear: MAT_PACK_HIGHLIGHT },
      { y: -0.135, halfX: 0.122, chamferX: 0.100, zFront: -0.122, zFrontMid: -0.108, zRearMid: -0.228, zRear: -0.238, matSide: MAT_PACK_MAIN, matRear: MAT_PACK_HIGHLIGHT },
      { y: -0.064, halfX: 0.094, chamferX: 0.074, zFront: -0.116, zFrontMid: -0.102, zRearMid: -0.184, zRear: -0.194, matSide: MAT_PACK_MAIN, matRear: MAT_PACK_MAIN },
      { y: -0.042, halfX: 0.064, chamferX: 0.048, zFront: -0.110, zFrontMid: -0.100, zRearMid: -0.150, zRear: -0.158, matSide: MAT_PACK_SHADE, matRear: MAT_PACK_SHADE },
    ],
    MAT_PACK_MAIN,
    MAT_PACK_SHADE,
  );

  // 2. Rear lower utility pocket (-0.420 to -0.250) + overhanging storm zipper flap
  buildChamferedStack(
    buckets,
    [
      { y: -0.420, halfX: 0.098, chamferX: 0.086, zFront: -0.244, zFrontMid: -0.248, zRearMid: -0.292, zRear: -0.298, matSide: MAT_PACK_SHADE, matRear: MAT_PACK_MAIN },
      { y: -0.295, halfX: 0.096, chamferX: 0.084, zFront: -0.246, zFrontMid: -0.250, zRearMid: -0.294, zRear: -0.300, matSide: MAT_PACK_MAIN, matRear: MAT_PACK_HIGHLIGHT },
      { y: -0.252, halfX: 0.092, chamferX: 0.080, zFront: -0.244, zFrontMid: -0.248, zRearMid: -0.286, zRear: -0.292, matSide: MAT_PACK_SHADE, matRear: MAT_PACK_MAIN },
    ],
    MAT_PACK_MAIN,
    MAT_PACK_SHADE,
  );

  // Storm flap overhang + dark zipper trim strip
  emitBox(hiBucket, -0.094, 0.094, -0.280, -0.256, -0.306, -0.260, shadeBucket);
  emitBox(webBucket, -0.088, 0.088, -0.283, -0.275, -0.303, -0.290);

  // Main upper compartment zipper trim arch
  emitBox(webBucket, -0.092, 0.092, -0.145, -0.135, -0.244, -0.232);

  // 3. Left (+X) & Right (-X) side gusset pockets
  // Left (+X) closed pocket with storm flap
  buildChamferedStack(
    buckets,
    [
      { y: -0.422, halfX: 0.024, chamferX: 0.019, zFront: -0.154, zFrontMid: -0.160, zRearMid: -0.222, zRear: -0.228, matSide: MAT_PACK_SHADE, matRear: MAT_PACK_SHADE },
      { y: -0.295, halfX: 0.024, chamferX: 0.019, zFront: -0.156, zFrontMid: -0.162, zRearMid: -0.224, zRear: -0.230, matSide: MAT_PACK_MAIN, matRear: MAT_PACK_MAIN },
      { y: -0.268, halfX: 0.021, chamferX: 0.016, zFront: -0.158, zFrontMid: -0.163, zRearMid: -0.220, zRear: -0.225, matSide: MAT_PACK_SHADE, matRear: MAT_PACK_SHADE },
    ],
    MAT_PACK_MAIN,
    MAT_PACK_SHADE,
    0.151,
  );
  emitBox(hiBucket, 0.135, 0.178, -0.298, -0.266, -0.232, -0.156, shadeBucket);

  // Right (-X) side pocket sleeve with top opening collar for the tactical flashlight
  buildChamferedStack(
    buckets,
    [
      { y: -0.422, halfX: 0.026, chamferX: 0.021, zFront: -0.154, zFrontMid: -0.160, zRearMid: -0.222, zRear: -0.228, matSide: MAT_PACK_SHADE, matRear: MAT_PACK_SHADE },
      { y: -0.295, halfX: 0.026, chamferX: 0.021, zFront: -0.156, zFrontMid: -0.162, zRearMid: -0.224, zRear: -0.230, matSide: MAT_PACK_MAIN, matRear: MAT_PACK_MAIN },
      { y: -0.268, halfX: 0.024, chamferX: 0.019, zFront: -0.158, zFrontMid: -0.163, zRearMid: -0.220, zRear: -0.225, matSide: MAT_PACK_WEBBING, matRear: MAT_PACK_WEBBING },
    ],
    MAT_PACK_WEBBING,
    MAT_PACK_SHADE,
    -0.152,
  );

  // 4. Top webbing grab handle arch (-0.044 up to -0.014 behind collar)
  emitBox(webBucket, -0.048, -0.033, -0.048, -0.016, -0.156, -0.138);
  emitBox(webBucket, 0.033, 0.048, -0.048, -0.016, -0.156, -0.138);
  emitBox(webBucket, -0.048, 0.048, -0.024, -0.011, -0.158, -0.136);

  // 5. Contoured padded shoulder straps wrapping outside the hoodie shoulders, chest, and lower ribs
  // Station tuple: [xIn-away, xOut-away, xOut-towardTorso, xIn-towardTorso]
  const strapStations: Array<[Pt3, Pt3, Pt3, Pt3]> = [
    // 0: Anchored into upper back of pack (y = -0.068, z = -0.128..-0.114)
    [
      [0.082, -0.068, -0.130],
      [0.118, -0.068, -0.128],
      [0.118, -0.068, -0.112],
      [0.082, -0.068, -0.114],
    ],
    // 1: Rear shoulder rise cleanly above back shoulder bevel (z = -0.065)
    [
      [0.084, -0.010, -0.065],
      [0.120, -0.028, -0.065],
      [0.120, -0.042, -0.056],
      [0.084, -0.023, -0.056],
    ],
    // 2: Top shoulder crown clearing hood skirt (x > 0.084) and shoulder ridge (z = -0.005)
    [
      [0.085, 0.005, -0.005],
      [0.122, -0.014, -0.005],
      [0.122, -0.028, -0.005],
      [0.085, -0.008, -0.005],
    ],
    // 3: Front collarbone crest (z = +0.046)
    [
      [0.085, -0.008, 0.046],
      [0.122, -0.026, 0.046],
      [0.122, -0.040, 0.038],
      [0.085, -0.021, 0.038],
    ],
    // 4: Upper pectoral ridge (y = -0.052)
    [
      [0.084, -0.048, 0.098],
      [0.120, -0.054, 0.084],
      [0.120, -0.062, 0.068],
      [0.084, -0.056, 0.083],
    ],
    // 5: Upper chest (y = -0.120)
    [
      [0.082, -0.120, 0.118],
      [0.118, -0.120, 0.105],
      [0.118, -0.120, 0.090],
      [0.082, -0.120, 0.103],
    ],
    // 6: Mid chest (y = -0.215)
    [
      [0.082, -0.215, 0.123],
      [0.118, -0.215, 0.107],
      [0.118, -0.215, 0.092],
      [0.082, -0.215, 0.108],
    ],
    // 7: Lower chest above kangaroo pocket seam (y = -0.290)
    [
      [0.092, -0.290, 0.118],
      [0.126, -0.296, 0.102],
      [0.126, -0.296, 0.087],
      [0.092, -0.290, 0.104],
    ],
    // 8: Front-side ribcage corner wrap (clears pocket & hoodie bevel, y = -0.340)
    [
      [0.132, -0.332, 0.096],
      [0.156, -0.348, 0.072],
      [0.148, -0.348, 0.058],
      [0.126, -0.332, 0.082],
    ],
    // 9: Side ribcage webbing outside outer torso contour x ~ 0.169 (y = -0.365..-0.382)
    [
      [0.179, -0.360, 0.012],
      [0.179, -0.378, 0.002],
      [0.170, -0.378, 0.002],
      [0.170, -0.360, 0.012],
    ],
    // 10: Rear-side ribcage corner wrap outside ang=115 torso (0.137, -0.064)
    [
      [0.152, -0.384, -0.074],
      [0.152, -0.400, -0.078],
      [0.142, -0.400, -0.066],
      [0.142, -0.384, -0.062],
    ],
    // 11: Docked cleanly into lower pack flank (y = -0.398..-0.414)
    [
      [0.136, -0.398, -0.124],
      [0.136, -0.414, -0.124],
      [0.122, -0.414, -0.120],
      [0.122, -0.398, -0.120],
    ],
  ];

  emitMirroredStrapLoop(buckets, strapStations, MAT_PACK_HIGHLIGHT, MAT_PACK_SHADE);

  // Front strap plastic adjuster buckles (flush on front chest straps at y = -0.278..-0.256)
  emitBox(webBucket, 0.084, 0.120, -0.278, -0.256, 0.100, 0.124);
  emitBox(webBucket, -0.120, -0.084, -0.278, -0.256, 0.100, 0.124);

  return finalizeMultiGroupGeometry(buckets);
}

/**
 * Builds an 8-sided low-poly gunmetal tactical flashlight oriented along +Z:
 * tail-cap at z = -0.075, grip barrel -0.068..+0.032, flared bezel crown +0.044..+0.078.
 */
function createFlashlightGeometry(): THREE.BufferGeometry {
  const buckets: [number[], number[], number[]] = [[], [], []];
  const bodyBucket = buckets[MAT_FLASH_BODY];
  const gripBucket = buckets[MAT_FLASH_GRIP];
  const lensBucket = buckets[MAT_FLASH_LENS];

  const segs = 8;
  const rings: Array<{ z: number; r: number; mat: number }> = [
    { z: -0.075, r: 0.013, mat: MAT_FLASH_GRIP },
    { z: -0.066, r: 0.016, mat: MAT_FLASH_GRIP },
    { z: -0.056, r: 0.0155, mat: MAT_FLASH_GRIP },
    { z: 0.024, r: 0.0155, mat: MAT_FLASH_BODY },
    { z: 0.036, r: 0.0185, mat: MAT_FLASH_BODY },
    { z: 0.046, r: 0.0235, mat: MAT_FLASH_BODY },
    { z: 0.074, r: 0.0245, mat: MAT_FLASH_BODY },
    { z: 0.078, r: 0.0225, mat: MAT_FLASH_BODY },
  ];

  const ringPts: Pt3[][] = rings.map((ring) => {
    const pts: Pt3[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 + Math.PI / segs;
      pts.push([Math.cos(a) * ring.r, Math.sin(a) * ring.r, ring.z]);
    }
    return pts;
  });

  // Side walls along +Z (x = cos, y = sin -> +Z x (+theta) = outward!)
  for (let r = 0; r < rings.length - 1; r++) {
    const lo = ringPts[r];
    const hi = ringPts[r + 1];
    const b = buckets[rings[r].mat];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      // lo -> hi is +Z, lo[i] -> lo[next] is +theta (counter-clockwise looking down -Z)
      // Outward radial: (lo[next] - lo[i]) x (hi[i] - lo[i]) -> (+theta) x (+Z) = +R!
      pushQuad(b, lo[i], lo[next], hi[next], hi[i]);
    }
  }

  // Tail-cap back face (-Z) & raised click switch nub
  const tailCenter: Pt3 = [0, 0, -0.075];
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    pushTri(gripBucket, ringPts[0][next], ringPts[0][i], tailCenter);
  }

  // Front recessed bezel lip & glass lens disk (+Z)
  const frontPts = ringPts[ringPts.length - 1];
  const lensRim: Pt3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2 + Math.PI / segs;
    lensRim.push([Math.cos(a) * 0.019, Math.sin(a) * 0.019, 0.073]);
  }
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    pushQuad(bodyBucket, frontPts[i], frontPts[next], lensRim[next], lensRim[i]);
  }
  const lensCenter: Pt3 = [0, 0, 0.073];
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    pushTri(lensBucket, lensRim[i], lensRim[next], lensCenter);
  }

  return finalizeMultiGroupGeometry(buckets);
}

function createBeamGradientTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Open cylinder UV v=1 at apex (+Y before rotation, lens end) and v=0 at wide end
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255, 249, 232, 0.98)');
  grad.addColorStop(0.18, 'rgba(255, 243, 212, 0.65)');
  grad.addColorStop(0.55, 'rgba(255, 234, 192, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 226, 175, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createGlareHaloTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const cx = 64;
  const cy = 64;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.14, 'rgba(255, 250, 230, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 238, 198, 0.36)');
  grad.addColorStop(0.58, 'rgba(255, 230, 180, 0.10)');
  grad.addColorStop(0.7, 'rgba(255, 244, 214, 0.24)');
  grad.addColorStop(0.8, 'rgba(255, 232, 188, 0.07)');
  grad.addColorStop(1.0, 'rgba(255, 232, 188, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createGlareStreakTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(255, 238, 200, 0.0)');
  grad.addColorStop(0.28, 'rgba(255, 242, 210, 0.22)');
  grad.addColorStop(0.5, 'rgba(255, 253, 242, 0.95)');
  grad.addColorStop(0.72, 'rgba(255, 242, 210, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 238, 200, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 32);

  // Soft vertical falloff so the horizontal flare tapers cleanly
  ctx.globalCompositeOperation = 'destination-in';
  const vGrad = ctx.createLinearGradient(0, 0, 0, 32);
  vGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
  vGrad.addColorStop(0.5, 'rgba(0, 0, 0, 1.0)');
  vGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 256, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createEvanBackpackFlashlight(): EvanBackpackFlashlightRig {
  const backpackGroup = new THREE.Group();
  backpackGroup.name = 'Evan_Backpack';

  const packMainMat = new THREE.MeshStandardMaterial({
    name: 'Evan_BackpackMain_Mat',
    color: new THREE.Color('#272e3b'),
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });

  const packShadeMat = new THREE.MeshStandardMaterial({
    name: 'Evan_BackpackShade_Mat',
    color: new THREE.Color('#1c212b'),
    roughness: 0.91,
    metalness: 0.03,
    flatShading: true,
  });

  const packHighlightMat = new THREE.MeshStandardMaterial({
    name: 'Evan_BackpackHighlight_Mat',
    color: new THREE.Color('#323b4c'),
    roughness: 0.85,
    metalness: 0.05,
    flatShading: true,
  });

  const packWebbingMat = new THREE.MeshStandardMaterial({
    name: 'Evan_BackpackWebbing_Mat',
    color: new THREE.Color('#13171e'),
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  const flashBodyMat = new THREE.MeshStandardMaterial({
    name: 'Evan_FlashlightGunmetal_Mat',
    color: new THREE.Color('#3b424d'),
    roughness: 0.42,
    metalness: 0.68,
    flatShading: true,
  });

  const flashGripMat = new THREE.MeshStandardMaterial({
    name: 'Evan_FlashlightGrip_Mat',
    color: new THREE.Color('#1f2329'),
    roughness: 0.72,
    metalness: 0.28,
    flatShading: true,
  });

  const flashLensMat = new THREE.MeshStandardMaterial({
    name: 'Evan_FlashlightLens_Mat',
    color: new THREE.Color('#cbd5e1'),
    roughness: 0.22,
    metalness: 0.15,
    flatShading: true,
  });

  const packMaterials = [packMainMat, packShadeMat, packHighlightMat, packWebbingMat];
  const flashMaterials = [flashBodyMat, flashGripMat, flashLensMat];
  const allMaterials = [...packMaterials, ...flashMaterials];

  const backpackGeo = createBackpackGeometry();
  const backpackMesh = new THREE.Mesh(backpackGeo, packMaterials);
  backpackMesh.name = 'Evan_BackpackMesh';
  backpackMesh.castShadow = true;
  backpackMesh.receiveShadow = true;
  backpackGroup.add(backpackMesh);

  // Right (-X) side-pocket holster anchor for stowed flashlight
  const sideHolsterAnchor = new THREE.Group();
  sideHolsterAnchor.name = 'Evan_BackpackRightPocketHolster';
  sideHolsterAnchor.position.set(-0.153, -0.268, -0.192);
  backpackGroup.add(sideHolsterAnchor);

  const flashlightGeo = createFlashlightGeometry();
  const flashlightMesh = new THREE.Mesh(flashlightGeo, flashMaterials);
  flashlightMesh.name = 'Evan_FlashlightMesh';
  flashlightMesh.castShadow = true;
  flashlightMesh.receiveShadow = true;

  const flashlightGroup = new THREE.Group();
  flashlightGroup.name = 'Evan_Flashlight';
  flashlightGroup.add(flashlightMesh);
  sideHolsterAnchor.add(flashlightGroup);

  // Volumetric cone, SpotLight, and glare halo/streak (castShadow = false for smooth SwiftShader playback)
  const beamGroup = new THREE.Group();
  beamGroup.name = 'Evan_FlashlightBeamRig';
  beamGroup.userData.ignoreOpacitySync = true;
  beamGroup.visible = false;
  flashlightGroup.add(beamGroup);

  const beamSpotTarget = new THREE.Object3D();
  beamSpotTarget.name = 'Evan_FlashlightSpotTarget';
  beamSpotTarget.position.set(0, 0, 3.0);
  flashlightGroup.add(beamSpotTarget);

  const beamSpotLight = new THREE.SpotLight('#fff1d4', 0, 15.0, Math.PI * 0.22, 0.56, 1.35);
  beamSpotLight.name = 'Evan_FlashlightSpotLight';
  beamSpotLight.castShadow = false;
  beamSpotLight.position.set(0, 0, 0.08);
  beamSpotLight.target = beamSpotTarget;
  beamGroup.add(beamSpotLight);

  const beamTex = createBeamGradientTexture();
  const haloTex = createGlareHaloTexture();
  const streakTex = createGlareStreakTexture();
  const beamTextures: THREE.Texture[] = [beamTex, haloTex, streakTex].filter(
    (t): t is THREE.CanvasTexture => t !== null,
  );

  // CylinderGeometry(rTop=0.022, rBot=0.92) rotated -PI/2 around X puts +Y (rTop) at -Z and -Y (rBot) at +Z
  // Wait: around +X, +Y rotates toward +Z for +PI/2 and toward -Z for -PI/2.
  // So rotateX(-PI/2) puts +Y -> -Z (narrow apex near lens) and -Y -> +Z (wide cone away from lens)!
  const outerConeLen = 4.4;
  const outerConeGeo = new THREE.CylinderGeometry(0.022, 0.94, outerConeLen, 16, 1, true);
  outerConeGeo.rotateX(-Math.PI / 2);
  outerConeGeo.translate(0, 0, 0.076 + outerConeLen * 0.5);

  const innerConeLen = 3.5;
  const innerConeGeo = new THREE.CylinderGeometry(0.016, 0.44, innerConeLen, 14, 1, true);
  innerConeGeo.rotateX(-Math.PI / 2);
  innerConeGeo.translate(0, 0, 0.076 + innerConeLen * 0.5);

  const outerConeMat = new THREE.MeshBasicMaterial({
    name: 'Evan_FlashlightBeamOuter_Mat',
    color: '#fff4dc',
    ...(beamTex ? { map: beamTex } : {}),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  outerConeMat.userData.ignoreOpacitySync = true;

  const innerConeMat = new THREE.MeshBasicMaterial({
    name: 'Evan_FlashlightBeamInner_Mat',
    color: '#fffbeb',
    ...(beamTex ? { map: beamTex } : {}),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  innerConeMat.userData.ignoreOpacitySync = true;

  const outerConeMesh = new THREE.Mesh(outerConeGeo, outerConeMat);
  outerConeMesh.name = 'Evan_FlashlightVolumetricOuterCone';
  outerConeMesh.userData.ignoreOpacitySync = true;
  outerConeMesh.castShadow = false;
  outerConeMesh.receiveShadow = false;
  outerConeMesh.renderOrder = 8;

  const innerConeMesh = new THREE.Mesh(innerConeGeo, innerConeMat);
  innerConeMesh.name = 'Evan_FlashlightVolumetricInnerCone';
  innerConeMesh.userData.ignoreOpacitySync = true;
  innerConeMesh.castShadow = false;
  innerConeMesh.receiveShadow = false;
  innerConeMesh.renderOrder = 9;

  beamGroup.add(outerConeMesh, innerConeMesh);

  const glareHaloMat = new THREE.SpriteMaterial({
    name: 'Evan_FlashlightGlareHalo_Mat',
    color: '#fff8e6',
    ...(haloTex ? { map: haloTex } : {}),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  glareHaloMat.userData.ignoreOpacitySync = true;
  const glareHaloSprite = new THREE.Sprite(glareHaloMat);
  glareHaloSprite.name = 'Evan_FlashlightGlareHalo';
  glareHaloSprite.userData.ignoreOpacitySync = true;
  glareHaloSprite.position.set(0, 0, 0.088);
  glareHaloSprite.scale.set(0.52, 0.52, 1);
  glareHaloSprite.renderOrder = 10;

  const glareStreakMat = new THREE.SpriteMaterial({
    name: 'Evan_FlashlightGlareStreak_Mat',
    color: '#fffbef',
    ...(streakTex ? { map: streakTex } : {}),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  glareStreakMat.userData.ignoreOpacitySync = true;
  const glareStreakSprite = new THREE.Sprite(glareStreakMat);
  glareStreakSprite.name = 'Evan_FlashlightGlareStreak';
  glareStreakSprite.userData.ignoreOpacitySync = true;
  glareStreakSprite.position.set(0, 0, 0.09);
  glareStreakSprite.scale.set(1.38, 0.18, 1);
  glareStreakSprite.renderOrder = 11;

  beamGroup.add(glareHaloSprite, glareStreakSprite);

  const allGeometries = [backpackGeo, flashlightGeo, outerConeGeo, innerConeGeo];
  const beamMaterials: THREE.Material[] = [
    outerConeMat,
    innerConeMat,
    glareHaloMat,
    glareStreakMat,
  ];

  const setFlashlightBeam = ({ beamIntensity, glareIntensity }: EvanFlashlightBeamParams) => {
    const beam = Math.max(0, Math.min(2, beamIntensity));
    const glare = Math.max(0, Math.min(2, glareIntensity));
    const active = beam > 0.002 || glare > 0.002;

    beamGroup.visible = active;
    if (!active) {
      flashLensMat.emissive.set('#000000');
      flashLensMat.emissiveIntensity = 0;
      beamSpotLight.intensity = 0;
      outerConeMat.opacity = 0;
      innerConeMat.opacity = 0;
      glareHaloMat.opacity = 0;
      glareStreakMat.opacity = 0;
      glareHaloSprite.visible = false;
      glareStreakSprite.visible = false;
      return;
    }

    flashLensMat.emissive.set('#fff6d6');
    flashLensMat.emissiveIntensity = Math.max(beam, glare) * 3.8;
    beamSpotLight.intensity = beam * 14.5;
    outerConeMat.opacity = Math.min(0.42, beam * 0.18);
    innerConeMat.opacity = Math.min(0.55, beam * 0.25);

    const glareActive = glare > 0.002;
    glareHaloSprite.visible = glareActive;
    glareStreakSprite.visible = glareActive;
    glareHaloMat.opacity = Math.min(1, glare * 0.94);
    glareStreakMat.opacity = Math.min(1, glare * 0.8);
  };

  return {
    backpackGroup,
    flashlightGroup,
    sideHolsterAnchor,
    materials: allMaterials,
    geometries: allGeometries,
    setFlashlightBeam,
    setWireframe: (enabled: boolean) => {
      for (const mat of allMaterials) {
        mat.wireframe = enabled;
      }
    },
    dispose: () => {
      for (const geo of allGeometries) geo.dispose();
      for (const mat of allMaterials) mat.dispose();
      for (const mat of beamMaterials) mat.dispose();
      for (const tex of beamTextures) tex.dispose();
    },
  };
}
