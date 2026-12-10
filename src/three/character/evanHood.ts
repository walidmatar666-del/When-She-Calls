import * as THREE from 'three';

export interface EvanHoodRig {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

type Pt3 = [number, number, number];

const MAT_HOOD_OUTER = 0;
const MAT_HOOD_RIM = 1;
const MAT_HOOD_INNER = 2;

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

/**
 * Builds Evan's matte-black faceted hoodie hood & V-collar shell.
 * Topology uses a 7x6 half-arch grid (mirrored across X=0):
 * - r = 0..6: Collar rim -> lower neck -> jaw/cheek -> ear/temple -> upper brow -> crown -> top spine (x=0)
 * - c = 0..5: Back centerline (x=0) -> rear side -> ear side -> cheek side -> front-side -> front opening rim
 * Includes a rolled front rim bevel, deep dark inner lining, and closed lower collar hem
 * so the hood is watertight and shadow-clean from all 360° camera angles.
 */
function createHoodGeometry(): THREE.BufferGeometry {
  // Outer hood shell (right/+X half; mirrored across X=0)
  const outer: Pt3[][] = [
    // r=0: Overlapping Lower Cowl Skirt (drapes cleanly over torso neckline across all poses)
    [
      [0.0, -0.010, -0.098],
      [0.036, -0.010, -0.088],
      [0.072, -0.009, -0.052],
      [0.084, -0.007, -0.004],
      [0.056, -0.005, 0.046],
      [0.0, -0.005, 0.072],
    ],
    // r=1: Nape Gather & Lower Jaw Collar Fold
    [
      [0.0, 0.076, -0.114],
      [0.042, 0.074, -0.100],
      [0.074, 0.068, -0.060],
      [0.084, 0.060, -0.008],
      [0.068, 0.052, 0.036],
      [0.048, 0.044, 0.056],
    ],
    // r=2: Lower Occiput & Cheekbone Frame
    [
      [0.0, 0.132, -0.132],
      [0.046, 0.130, -0.116],
      [0.080, 0.124, -0.070],
      [0.094, 0.116, -0.012],
      [0.088, 0.106, 0.026],
      [0.074, 0.098, 0.044],
    ],
    // r=3: Mid Occiput & Temple/Eye Arch
    [
      [0.0, 0.190, -0.134],
      [0.048, 0.188, -0.118],
      [0.084, 0.182, -0.072],
      [0.100, 0.174, -0.014],
      [0.096, 0.164, 0.024],
      [0.088, 0.156, 0.040],
    ],
    // r=4: Upper Occiput & Brow Corner Arch
    [
      [0.0, 0.244, -0.116],
      [0.045, 0.242, -0.100],
      [0.078, 0.236, -0.058],
      [0.096, 0.228, -0.008],
      [0.092, 0.220, 0.032],
      [0.084, 0.214, 0.056],
    ],
    // r=5: Parietal Crown Slope & Forehead Framing
    [
      [0.0, 0.284, -0.078],
      [0.034, 0.281, -0.068],
      [0.060, 0.278, -0.034],
      [0.074, 0.274, 0.010],
      [0.068, 0.270, 0.052],
      [0.054, 0.264, 0.084],
    ],
    // r=6: Top Center Ridge Spine (x=0, running from rear crown to front peak)
    [
      [0.0, 0.302, -0.032],
      [0.0, 0.306, 0.002],
      [0.0, 0.305, 0.034],
      [0.0, 0.299, 0.062],
      [0.0, 0.290, 0.082],
      [0.0, 0.280, 0.096],
    ],
  ];

  // Inner lining shell (nested cleanly outside Evan's head/ears/hair/jaw and torso inner collar)
  const inner: Pt3[][] = [
    // r=0: Inner lower cowl hem
    [
      [0.0, -0.006, -0.078],
      [0.030, -0.006, -0.070],
      [0.062, -0.005, -0.042],
      [0.074, -0.004, -0.002],
      [0.048, -0.003, 0.041],
      [0.0, -0.003, 0.064],
    ],
    // r=1: Inner nape & lower jaw lining
    [
      [0.0, 0.078, -0.100],
      [0.036, 0.076, -0.088],
      [0.064, 0.070, -0.052],
      [0.074, 0.062, -0.006],
      [0.060, 0.054, 0.032],
      [0.042, 0.046, 0.050],
    ],
    // r=2: Inner cheek/mouth level
    [
      [0.0, 0.132, -0.118],
      [0.040, 0.130, -0.104],
      [0.072, 0.124, -0.062],
      [0.084, 0.116, -0.010],
      [0.078, 0.106, 0.024],
      [0.066, 0.098, 0.038],
    ],
    // r=3: Inner ear/temple level (clears ear helix x=0.078 cleanly)
    [
      [0.0, 0.190, -0.120],
      [0.042, 0.188, -0.106],
      [0.076, 0.182, -0.064],
      [0.090, 0.174, -0.012],
      [0.086, 0.164, 0.022],
      [0.078, 0.156, 0.034],
    ],
    // r=4: Inner brow level
    [
      [0.0, 0.242, -0.104],
      [0.038, 0.240, -0.090],
      [0.070, 0.234, -0.052],
      [0.086, 0.226, -0.008],
      [0.082, 0.218, 0.030],
      [0.074, 0.212, 0.050],
    ],
    // r=5: Inner upper dome (clears hairline r=19/20)
    [
      [0.0, 0.274, -0.070],
      [0.028, 0.272, -0.060],
      [0.052, 0.269, -0.030],
      [0.064, 0.265, 0.008],
      [0.058, 0.261, 0.046],
      [0.046, 0.256, 0.076],
    ],
    // r=6: Inner top ridge spine (clears crownApex y=0.277)
    [
      [0.0, 0.289, -0.028],
      [0.0, 0.293, 0.002],
      [0.0, 0.292, 0.030],
      [0.0, 0.286, 0.056],
      [0.0, 0.277, 0.076],
      [0.0, 0.268, 0.088],
    ],
  ];

  // Mid-bevel lip along the front opening (c=5, r=0..6) for crisp folded-edge thickness
  const rimMid: Pt3[] = outer.map((row, r) => {
    const o = row[5];
    const inn = inner[r][5];
    return [
      (o[0] + inn[0]) * 0.5,
      (o[1] + inn[1]) * 0.5 - (r === 6 ? 0.001 : 0.0),
      Math.max(o[2], inn[2]) + 0.0018,
    ];
  });

  const buckets: [number[], number[], number[]] = [[], [], []];
  const outerBucket = buckets[MAT_HOOD_OUTER];
  const rimBucket = buckets[MAT_HOOD_RIM];
  const innerBucket = buckets[MAT_HOOD_INNER];

  const numRows = outer.length;
  const numCols = outer[0].length;

  // 1. Outer faceted hood shell
  for (let r = 0; r < numRows - 1; r++) {
    for (let c = 0; c < numCols - 1; c++) {
      // Outward-facing winding on +X half: (r,c) -> (r+1,c) -> (r+1,c+1) -> (r,c+1)
      pushMirroredQuad(
        outerBucket,
        outer[r][c],
        outer[r + 1][c],
        outer[r + 1][c + 1],
        outer[r][c + 1],
      );
    }
  }

  // 2. Inner dark hood lining (inward-facing winding toward head)
  for (let r = 0; r < numRows - 1; r++) {
    for (let c = 0; c < numCols - 1; c++) {
      pushMirroredQuad(
        innerBucket,
        inner[r][c],
        inner[r][c + 1],
        inner[r + 1][c + 1],
        inner[r + 1][c],
      );
    }
  }

  // 3. Rolled front opening hem connecting outer[r][5] -> rimMid[r] -> inner[r][5]
  for (let r = 0; r < numRows - 1; r++) {
    pushMirroredQuad(rimBucket, outer[r][5], outer[r + 1][5], rimMid[r + 1], rimMid[r]);
    pushMirroredQuad(rimBucket, rimMid[r], rimMid[r + 1], inner[r + 1][5], inner[r][5]);
  }

  // 4. Watertight lower collar hem connecting outer[0][c] -> inner[0][c]
  for (let c = 0; c < numCols - 1; c++) {
    pushMirroredQuad(rimBucket, outer[0][c], outer[0][c + 1], inner[0][c + 1], inner[0][c]);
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

export function createEvanHood(): EvanHoodRig {
  const group = new THREE.Group();
  group.name = 'Evan_Hood';

  const outerMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HoodOuter_Mat',
    color: new THREE.Color('#1a1d22'),
    roughness: 0.90,
    metalness: 0.03,
    flatShading: true,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HoodRim_Mat',
    color: new THREE.Color('#13161a'),
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const innerMat = new THREE.MeshStandardMaterial({
    name: 'Evan_HoodInner_Mat',
    color: new THREE.Color('#0c0e11'),
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });

  const hoodGeo = createHoodGeometry();
  const hoodMesh = new THREE.Mesh(hoodGeo, [outerMat, rimMat, innerMat]);
  hoodMesh.name = 'Evan_HoodMesh';
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  group.add(hoodMesh);

  const allMaterials = [outerMat, rimMat, innerMat];
  const allGeometries = [hoodGeo];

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
