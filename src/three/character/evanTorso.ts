import * as THREE from 'three';

export interface EvanTorsoRig {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

type Pt3 = [number, number, number];

const MAT_HOODIE_MAIN = 0;
const MAT_HOODIE_HEM = 1;
const MAT_HOODIE_POCKET = 2;
const MAT_HOODIE_SHADOW = 3;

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
 * Builds Evan's flat-shaded matte-black pullover hoodie torso:
 * - Coordinates align directly to neckPivot origin (0, 0, 0) so the collar yoke
 *   meets the approved Hood V-collar seamlessly at y ≈ 0.002..0.014.
 * - Includes ribbed bottom waistband cuff, sculpted front kangaroo pocket with
 *   angled shadowed hand-entry slots, broad low-poly shoulders, and recessed armhole caps.
 */
function createTorsoGeometry(): THREE.BufferGeometry {
  // Half-grid rows r=0..7 (bottom-to-top) x cols c=0..6 (back center -> +X side -> front center)
  const rows: Pt3[][] = [
    // r=0: Bottom Ribbed Hem Edge (y = -0.540)
    [
      [0.0, -0.540, -0.098],
      [0.064, -0.540, -0.094],
      [0.124, -0.540, -0.068],
      [0.162, -0.540, -0.004],
      [0.132, -0.540, 0.072],
      [0.072, -0.540, 0.102],
      [0.0, -0.540, 0.106],
    ],
    // r=1: Top of Ribbed Waistband Cuff (y = -0.490)
    [
      [0.0, -0.490, -0.105],
      [0.068, -0.490, -0.100],
      [0.134, -0.490, -0.072],
      [0.174, -0.490, -0.004],
      [0.144, -0.490, 0.078],
      [0.078, -0.490, 0.110],
      [0.0, -0.490, 0.114],
    ],
    // r=2: Lower Hoodie Drape / Hip Bunch (y = -0.415)
    [
      [0.0, -0.415, -0.102],
      [0.068, -0.415, -0.098],
      [0.134, -0.415, -0.070],
      [0.174, -0.415, -0.004],
      [0.144, -0.415, 0.080],
      [0.078, -0.415, 0.112],
      [0.0, -0.415, 0.118],
    ],
    // r=3: Waist / Pocket Top Seam Level (y = -0.320)
    [
      [0.0, -0.320, -0.104],
      [0.068, -0.320, -0.098],
      [0.132, -0.320, -0.068],
      [0.168, -0.320, -0.004],
      [0.140, -0.320, 0.076],
      [0.078, -0.320, 0.106],
      [0.0, -0.320, 0.112],
    ],
    // r=4: Mid Chest & Underarm Base (y = -0.215)
    [
      [0.0, -0.215, -0.114],
      [0.072, -0.215, -0.106],
      [0.142, -0.215, -0.074],
      [0.180, -0.215, -0.004],
      [0.148, -0.215, 0.076],
      [0.082, -0.215, 0.108],
      [0.0, -0.215, 0.114],
    ],
    // r=5: Upper Chest & Deltoid Armhole Mid (y = -0.118)
    [
      [0.0, -0.118, -0.118],
      [0.078, -0.118, -0.108],
      [0.152, -0.118, -0.074],
      [0.194, -0.118, -0.006],
      [0.156, -0.118, 0.072],
      [0.086, -0.118, 0.102],
      [0.0, -0.118, 0.108],
    ],
    // r=6: Shoulder Slope & Upper Pectoral Ridge (y = -0.048)
    [
      [0.0, -0.044, -0.106],
      [0.072, -0.046, -0.096],
      [0.138, -0.052, -0.064],
      [0.184, -0.068, -0.006],
      [0.142, -0.052, 0.058],
      [0.078, -0.042, 0.080],
      [0.0, -0.042, 0.086],
    ],
    // r=7: Collar Seat tucked cleanly under the Hood lower cowl skirt
    [
      [0.0, 0.006, -0.084],
      [0.032, 0.004, -0.076],
      [0.062, 0.001, -0.046],
      [0.072, -0.002, -0.004],
      [0.050, -0.004, 0.040],
      [0.022, -0.006, 0.056],
      [0.0, -0.006, 0.062],
    ],
  ];

  // Raised dark inner hoodie collar wall (sits cleanly between neck and inner hood lining)
  const collarLip: Pt3[] = [
    [0.0, 0.026, -0.068],
    [0.028, 0.025, -0.060],
    [0.052, 0.024, -0.036],
    [0.060, 0.022, -0.004],
    [0.046, 0.012, 0.034],
    [0.020, 0.000, 0.052],
    [0.0, -0.006, 0.058],
  ];

  // Inner neck-well floor seated deep inside the collar
  const neckWell: Pt3[] = [
    [0.0, -0.024, -0.056],
    [0.022, -0.024, -0.050],
    [0.044, -0.024, -0.030],
    [0.050, -0.024, -0.004],
    [0.042, -0.024, 0.028],
    [0.020, -0.024, 0.044],
    [0.0, -0.024, 0.048],
  ];

  const buckets: [number[], number[], number[], number[]] = [[], [], [], []];
  const mainBucket = buckets[MAT_HOODIE_MAIN];
  const hemBucket = buckets[MAT_HOODIE_HEM];
  const pocketBucket = buckets[MAT_HOODIE_POCKET];
  const shadowBucket = buckets[MAT_HOODIE_SHADOW];

  const numRows = rows.length;
  const numCols = rows[0].length;

  for (let r = 0; r < numRows - 1; r++) {
    for (let c = 0; c < numCols - 1; c++) {
      // Recessed armhole socket faces at upper side c=2,3 between r=4 and r=6
      const isArmhole = (r === 4 || r === 5) && (c === 2 || c === 3);
      const targetBucket =
        r === 0
          ? hemBucket
          : isArmhole
            ? shadowBucket
            : r === 6 && c >= 4
              ? hemBucket
              : mainBucket;
      pushMirroredQuad(
        targetBucket,
        rows[r][c],
        rows[r + 1][c],
        rows[r + 1][c + 1],
        rows[r][c + 1],
      );
    }
  }

  // Watertight bottom cap at y = -0.540
  const bottomCenter: Pt3 = [0.0, -0.540, 0.0];
  for (let c = 0; c < numCols - 1; c++) {
    pushMirroredTri(hemBucket, rows[0][c], rows[0][c + 1], bottomCenter);
  }

  // Raised dark collar wall rising from r=7 up to collarLip, then dropping into neckWell
  for (let c = 0; c < numCols - 1; c++) {
    pushMirroredQuad(
      hemBucket,
      rows[7][c],
      collarLip[c],
      collarLip[c + 1],
      rows[7][c + 1],
    );
    pushMirroredQuad(
      shadowBucket,
      collarLip[c],
      neckWell[c],
      neckWell[c + 1],
      collarLip[c + 1],
    );
  }

  // Sculpted Front Kangaroo Pocket (centered across X=0, from y=-0.325 down to y=-0.490)
  // Base contacts along chest surface (inner) and raised front pouch face (outer)
  const pTopIn: [Pt3, Pt3] = [
    [0.0, -0.325, 0.112],
    [0.080, -0.325, 0.106],
  ];
  const pTopOut: [Pt3, Pt3] = [
    [0.0, -0.328, 0.124],
    [0.078, -0.328, 0.116],
  ];
  const pMidIn: [Pt3, Pt3, Pt3] = [
    [0.0, -0.415, 0.118],
    [0.078, -0.415, 0.112],
    [0.114, -0.415, 0.094],
  ];
  const pMidOut: [Pt3, Pt3, Pt3] = [
    [0.0, -0.415, 0.132],
    [0.074, -0.415, 0.125],
    [0.108, -0.415, 0.106],
  ];
  const pBotIn: [Pt3, Pt3, Pt3] = [
    [0.0, -0.488, 0.114],
    [0.078, -0.488, 0.110],
    [0.120, -0.488, 0.090],
  ];
  const pBotOut: [Pt3, Pt3, Pt3] = [
    [0.0, -0.488, 0.128],
    [0.076, -0.488, 0.123],
    [0.116, -0.488, 0.100],
  ];

  // Front pouch faces (right/+X half mirrored across X=0)
  // Upper section (trapezoid tapering from pTopOut[1] down to pMidOut[2])
  pushMirroredQuad(pocketBucket, pMidOut[1], pTopOut[1], pTopOut[0], pMidOut[0]);
  pushMirroredTri(pocketBucket, pMidOut[2], pTopOut[1], pMidOut[1]);

  // Lower section (pBotOut -> pMidOut)
  pushMirroredQuad(pocketBucket, pBotOut[1], pMidOut[1], pMidOut[0], pBotOut[0]);
  pushMirroredQuad(pocketBucket, pBotOut[2], pMidOut[2], pMidOut[1], pBotOut[1]);

  // Top stitch seam bevel (pTopOut -> pTopIn)
  pushMirroredQuad(pocketBucket, pTopOut[1], pTopIn[1], pTopIn[0], pTopOut[0]);

  // Bottom hem seam bevel (pBotIn -> pBotOut)
  pushMirroredQuad(pocketBucket, pBotIn[1], pBotOut[1], pBotOut[0], pBotIn[0]);
  pushMirroredQuad(pocketBucket, pBotIn[2], pBotOut[2], pBotOut[1], pBotIn[1]);

  // Angled hand-entry pocket slits (shadowed recessed bevels)
  pushMirroredQuad(shadowBucket, pMidOut[2], pMidIn[2], pTopIn[1], pTopOut[1]);
  pushMirroredQuad(shadowBucket, pBotOut[2], pBotIn[2], pMidIn[2], pMidOut[2]);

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

export function createEvanTorso(): EvanTorsoRig {
  const group = new THREE.Group();
  group.name = 'Evan_TorsoHoodie';

  const mainMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HoodieMain_Mat',
    color: new THREE.Color('#1a1d22'),
    roughness: 0.90,
    metalness: 0.03,
    flatShading: true,
  });

  const hemMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HoodieHem_Mat',
    color: new THREE.Color('#14171b'),
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const pocketMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HoodiePocket_Mat',
    color: new THREE.Color('#1e2228'),
    roughness: 0.89,
    metalness: 0.03,
    flatShading: true,
  });

  const shadowMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HoodieShadow_Mat',
    color: new THREE.Color('#0c0e11'),
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });

  const torsoGeo = createTorsoGeometry();
  const torsoMesh = new THREE.Mesh(torsoGeo, [mainMat, hemMat, pocketMat, shadowMat]);
  torsoMesh.name = 'Evan_TorsoHoodieMesh';
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  group.add(torsoMesh);

  const allMaterials = [mainMat, hemMat, pocketMat, shadowMat];
  const allGeometries = [torsoGeo];

  return {
    group,
    materials: allMaterials,
    geometries: allGeometries,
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
