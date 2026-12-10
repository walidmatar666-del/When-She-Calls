import * as THREE from 'three';
import { ENV_STREET_BOUNDS } from '../types';

export type Pt3 = [number, number, number];
export type Pt2 = [number, number];

export interface PotholeSpec {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  depth: number;
  seed: number;
}

export const POTHOLE_SPECS: readonly PotholeSpec[] = [
  { cx: -2.1, cz: -6.4, rx: 0.56, rz: 0.72, depth: 0.028, seed: 1.4 },
  { cx: 1.65, cz: -3.2, rx: 0.48, rz: 0.62, depth: 0.024, seed: 2.7 },
  { cx: -1.45, cz: 3.8, rx: 0.52, rz: 0.68, depth: 0.027, seed: 3.9 },
  { cx: 2.15, cz: 7.6, rx: 0.58, rz: 0.76, depth: 0.031, seed: 5.1 },
  { cx: -2.2, cz: 13.4, rx: 0.46, rz: 0.58, depth: 0.022, seed: 6.3 },
];

export function streetHash2D(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function roadSurfaceY(x: number, z: number): number {
  const halfW = ENV_STREET_BOUNDS.roadHalfWidth;
  const baseY = ENV_STREET_BOUNDS.curbDropY;
  const normX = THREE.MathUtils.clamp(x / halfW, -1, 1);

  // Center road crown (+2.6cm)
  const crown = (1 - normX * normX) * 0.026;

  // Dual-lane wheel ruts depressed cleanly into the asphalt
  const rutCenters = [-2.05, -0.95, 0.95, 2.05];
  let rutDrop = 0;
  for (const rc of rutCenters) {
    const dx = x - rc;
    rutDrop += Math.exp(-(dx * dx) / (2 * 0.28 * 0.28)) * 0.0075;
  }

  // Taper micro-undulation cleanly to 0 near curb edges to avoid gutter seam clipping
  const edgeFade = Math.max(0, 1 - Math.pow(Math.abs(normX), 2.5));
  const micro =
    (Math.sin(z * 0.65 + x * 1.1) * 0.5 + Math.cos(z * 1.4 - x * 0.8) * 0.5) * 0.004 * edgeFade;

  // Carve physical pothole depressions directly into the roadbed mesh
  let potholeDip = 0;
  for (const p of POTHOLE_SPECS) {
    const nx = (x - p.cx) / p.rx;
    const nz = (z - p.cz) / p.rz;
    const r2 = nx * nx + nz * nz;
    if (r2 < 1.15) {
      const falloff = Math.max(0, 1 - r2 / 1.15);
      potholeDip = Math.max(potholeDip, p.depth * falloff * falloff);
    }
  }

  return baseY + crown - rutDrop + micro - potholeDip;
}

export function pushTri(bucket: number[], a: Pt3, b: Pt3, c: Pt3): void {
  bucket.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

export function pushQuad(bucket: number[], a: Pt3, b: Pt3, c: Pt3, d: Pt3): void {
  pushTri(bucket, a, b, c);
  pushTri(bucket, a, c, d);
}

export function pushTriUv(uvBucket: number[], a: Pt2, b: Pt2, c: Pt2): void {
  uvBucket.push(a[0], a[1], b[0], b[1], c[0], c[1]);
}

export function pushQuadUv(uvBucket: number[], a: Pt2, b: Pt2, c: Pt2, d: Pt2): void {
  pushTriUv(uvBucket, a, b, c);
  pushTriUv(uvBucket, a, c, d);
}

export function roadUv(x: number, z: number): Pt2 {
  const halfW = ENV_STREET_BOUNDS.roadHalfWidth;
  return [(x + halfW) / (halfW * 2), z / (halfW * 2)];
}

export function worldConcreteUv(x: number, z: number, scale = 0.45, offU = 0, offV = 0): Pt2 {
  return [x * scale + offU, z * scale + offV];
}

export function pushBeveledBlock(
  bucket: number[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  topInsetX = 0,
  topInsetZ = 0,
  yOffsets?: [number, number, number, number],
  uvBucket?: number[],
  uvScale = 0.45,
  uvOff: Pt2 = [0, 0],
): void {
  const o0 = yOffsets ? yOffsets[0] : 0;
  const o1 = yOffsets ? yOffsets[1] : 0;
  const o2 = yOffsets ? yOffsets[2] : 0;
  const o3 = yOffsets ? yOffsets[3] : 0;

  const b00: Pt3 = [minX, minY, minZ];
  const b10: Pt3 = [maxX, minY, minZ];
  const b11: Pt3 = [maxX, minY, maxZ];
  const b01: Pt3 = [minX, minY, maxZ];

  const tx0 = minX + topInsetX;
  const tx1 = maxX - topInsetX;
  const tz0 = minZ + topInsetZ;
  const tz1 = maxZ - topInsetZ;

  const t00: Pt3 = [tx0, maxY + o0, tz0];
  const t01: Pt3 = [tx0, maxY + o1, tz1];
  const t11: Pt3 = [tx1, maxY + o2, tz1];
  const t10: Pt3 = [tx1, maxY + o3, tz0];

  // Top (+Y)
  pushQuad(bucket, t00, t01, t11, t10);
  // Bottom (-Y)
  pushQuad(bucket, b00, b10, b11, b01);
  // +X side
  pushQuad(bucket, b10, t10, t11, b11);
  // -X side
  pushQuad(bucket, b01, t01, t00, b00);
  // +Z side
  pushQuad(bucket, b11, t11, t01, b01);
  // -Z side
  pushQuad(bucket, b00, t00, t10, b10);

  if (uvBucket) {
    const [ou, ov] = uvOff;
    const uTop00: Pt2 = [tx0 * uvScale + ou, tz0 * uvScale + ov];
    const uTop01: Pt2 = [tx0 * uvScale + ou, tz1 * uvScale + ov];
    const uTop11: Pt2 = [tx1 * uvScale + ou, tz1 * uvScale + ov];
    const uTop10: Pt2 = [tx1 * uvScale + ou, tz0 * uvScale + ov];
    pushQuadUv(uvBucket, uTop00, uTop01, uTop11, uTop10);
    pushQuadUv(uvBucket, uTop00, uTop10, uTop11, uTop01);

    const h = (maxY - minY) * uvScale;
    pushQuadUv(
      uvBucket,
      [minZ * uvScale + ou, 0],
      [tz0 * uvScale + ou, h],
      [tz1 * uvScale + ou, h],
      [maxZ * uvScale + ou, 0],
    );
    pushQuadUv(
      uvBucket,
      [maxZ * uvScale + ou, 0],
      [tz1 * uvScale + ou, h],
      [tz0 * uvScale + ou, h],
      [minZ * uvScale + ou, 0],
    );
    pushQuadUv(
      uvBucket,
      [maxX * uvScale + ou, 0],
      [tx1 * uvScale + ou, h],
      [tx0 * uvScale + ou, h],
      [minX * uvScale + ou, 0],
    );
    pushQuadUv(
      uvBucket,
      [minX * uvScale + ou, 0],
      [tx0 * uvScale + ou, h],
      [tx1 * uvScale + ou, h],
      [maxX * uvScale + ou, 0],
    );
  }
}

export function buildGeometryFromBuckets(positions: number[], uvs?: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs && uvs.length === (positions.length / 3) * 2) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function pushPrism(
  bucket: number[],
  uvBucket: number[] | null,
  ring: Pt2[],
  minY: number,
  maxY: number,
  topInset = 0,
  uvScale = 1.4,
): void {
  const n = ring.length;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of ring) {
    cx += x;
    cz += z;
  }
  cx /= n;
  cz /= n;

  const bottomPts: Pt3[] = ring.map(([x, z]) => [x, minY, z]);
  const topPts: Pt3[] = ring.map(([x, z]) => {
    const dx = x - cx;
    const dz = z - cz;
    const len = Math.hypot(dx, dz) || 1;
    const scale = Math.max(0.15, (len - topInset) / len);
    return [cx + dx * scale, maxY, cz + dz * scale];
  });

  const topCenter: Pt3 = [cx, maxY, cz];
  const botCenter: Pt3 = [cx, minY, cz];
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    // Top cap (CCW looking from +Y)
    pushTri(bucket, topCenter, topPts[i], topPts[next]);
    // Bottom cap
    pushTri(bucket, botCenter, bottomPts[next], bottomPts[i]);
    // Side skirt
    pushQuad(bucket, bottomPts[i], topPts[i], topPts[next], bottomPts[next]);

    if (uvBucket) {
      pushTriUv(
        uvBucket,
        [topCenter[0] * uvScale, topCenter[2] * uvScale],
        [topPts[i][0] * uvScale, topPts[i][2] * uvScale],
        [topPts[next][0] * uvScale, topPts[next][2] * uvScale],
      );
      pushTriUv(
        uvBucket,
        [botCenter[0] * uvScale, botCenter[2] * uvScale],
        [bottomPts[next][0] * uvScale, bottomPts[next][2] * uvScale],
        [bottomPts[i][0] * uvScale, bottomPts[i][2] * uvScale],
      );
      pushQuadUv(
        uvBucket,
        [i / n, 0],
        [i / n, (maxY - minY) * uvScale],
        [(i + 1) / n, (maxY - minY) * uvScale],
        [(i + 1) / n, 0],
      );
    }
  }
}

export interface StreetDetailMaterials {
  matIron: THREE.MeshStandardMaterial;
  matIronCollar: THREE.MeshStandardMaterial;
  matPatch: THREE.MeshStandardMaterial;
  matTar: THREE.MeshStandardMaterial;
  matPotholeRim: THREE.MeshStandardMaterial;
  matLaneStripe: THREE.MeshStandardMaterial;
  matPuddle: THREE.MeshStandardMaterial;
  matLeaf: THREE.MeshStandardMaterial;
  matCanSilver: THREE.MeshStandardMaterial;
  matCanRed: THREE.MeshStandardMaterial;
  matCigarette: THREE.MeshStandardMaterial;
  matDebrisChip: THREE.MeshStandardMaterial;
}

export function buildMediumInfrastructureAndWear(
  mediumGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: StreetDetailMaterials,
): void {
  // 1. Circular ribbed cast-iron Manhole Covers (4)
  const manholeIronBucket: number[] = [];
  const manholeIronUvs: number[] = [];
  const manholeCollarBucket: number[] = [];
  const manholeCollarUvs: number[] = [];

  const manholes = [
    { cx: -0.78, cz: -9.6, r: 0.37 },
    { cx: 0.88, cz: -0.8, r: 0.37 },
    { cx: -0.92, cz: 6.8, r: 0.37 },
    { cx: 0.96, cz: 14.2, r: 0.37 },
  ];

  for (const m of manholes) {
    const baseY = roadSurfaceY(m.cx, m.cz);
    const sides = 12;
    const collarRing: Pt2[] = [];
    const outerIronRing: Pt2[] = [];
    const lidRing: Pt2[] = [];
    const innerRibRing: Pt2[] = [];

    for (let i = 0; i < sides; i++) {
      const a = -(i / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      collarRing.push([m.cx + ca * (m.r + 0.085), m.cz + sa * (m.r + 0.085)]);
      outerIronRing.push([m.cx + ca * m.r, m.cz + sa * m.r]);
      lidRing.push([m.cx + ca * (m.r - 0.055), m.cz + sa * (m.r - 0.055)]);
      innerRibRing.push([m.cx + ca * (m.r * 0.56), m.cz + sa * (m.r * 0.56)]);
    }

    pushPrism(manholeCollarBucket, manholeCollarUvs, collarRing, baseY - 0.015, baseY + 0.004, 0.012);
    pushPrism(manholeIronBucket, manholeIronUvs, outerIronRing, baseY - 0.005, baseY + 0.009, 0.014, 2.0);
    pushPrism(manholeIronBucket, manholeIronUvs, lidRing, baseY + 0.006, baseY + 0.014, 0.008, 2.2);
    pushPrism(manholeIronBucket, manholeIronUvs, innerRibRing, baseY + 0.012, baseY + 0.018, 0.008, 2.4);

    // Crossbar & lifting slot lugs on lid
    pushBeveledBlock(
      manholeIronBucket,
      m.cx - 0.14,
      m.cx + 0.14,
      baseY + 0.015,
      baseY + 0.021,
      m.cz - 0.022,
      m.cz + 0.022,
      0.004,
      0.004,
      undefined,
      manholeIronUvs,
      2.2,
    );
  }

  const manholeCollarMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(manholeCollarBucket, manholeCollarUvs)),
    mats.matIronCollar,
  );
  manholeCollarMesh.name = 'Env_ManholeCollars';
  manholeCollarMesh.receiveShadow = true;

  const manholeMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(manholeIronBucket, manholeIronUvs)),
    mats.matIron,
  );
  manholeMesh.name = 'Env_Manholes';
  manholeMesh.castShadow = true;
  manholeMesh.receiveShadow = true;
  mediumGroup.add(manholeCollarMesh, manholeMesh);

  // 2. Rectangular Sidewalk & Road Utility Vault Plates (4)
  const utilityBucket: number[] = [];
  const utilityUvs: number[] = [];
  const utilitySpecs = [
    { x: -5.98, z: -2.4, w: 0.72, l: 1.04, y: 0.002 },
    { x: -4.42, z: 11.4, w: 0.68, l: 0.88, y: 0.002 },
    { x: 4.55, z: 1.2, w: 0.82, l: 1.18, y: 0.002 },
    { x: 5.52, z: -7.8, w: 0.64, l: 0.82, y: 0.002 },
  ];
  for (const u of utilitySpecs) {
    const x0 = u.x - u.w * 0.5;
    const x1 = u.x + u.w * 0.5;
    const z0 = u.z - u.l * 0.5;
    const z1 = u.z + u.l * 0.5;
    // Outer bezel frame
    pushBeveledBlock(utilityBucket, x0, x1, u.y - 0.018, u.y + 0.007, z0, z1, 0.012, 0.012, undefined, utilityUvs, 1.8);
    // Split dual diamond-plate doors with center hinge gap
    const midZ = u.z;
    pushBeveledBlock(
      utilityBucket,
      x0 + 0.04,
      x1 - 0.04,
      u.y + 0.004,
      u.y + 0.014,
      z0 + 0.04,
      midZ - 0.008,
      0.005,
      0.005,
      undefined,
      utilityUvs,
      2.2,
    );
    pushBeveledBlock(
      utilityBucket,
      x0 + 0.04,
      x1 - 0.04,
      u.y + 0.004,
      u.y + 0.014,
      midZ + 0.008,
      z1 - 0.04,
      0.005,
      0.005,
      undefined,
      utilityUvs,
      2.2,
    );
  }
  const utilityMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(utilityBucket, utilityUvs)),
    mats.matIron,
  );
  utilityMesh.name = 'Env_UtilityPlates';
  utilityMesh.castShadow = true;
  utilityMesh.receiveShadow = true;
  mediumGroup.add(utilityMesh);

  // 3. Cold-Patch Asphalt Trench Repairs (6)
  const patchBucket: number[] = [];
  const patchUvs: number[] = [];
  const patchSpecs = [
    { cx: -1.45, cz: -12.6, rx: 1.05, rz: 1.85, sides: 7, seed: 1 },
    { cx: 0.45, cz: -5.4, rx: 1.45, rz: 0.72, sides: 8, seed: 2 },
    { cx: -1.85, cz: 0.2, rx: 0.85, rz: 1.35, sides: 7, seed: 3 },
    { cx: 1.55, cz: 2.9, rx: 0.92, rz: 1.55, sides: 8, seed: 4 },
    { cx: -0.35, cz: 9.8, rx: 1.38, rz: 0.68, sides: 7, seed: 5 },
    { cx: 1.82, cz: 15.6, rx: 0.95, rz: 1.42, sides: 8, seed: 6 },
  ];
  for (const ps of patchSpecs) {
    const ring: Pt2[] = [];
    for (let i = 0; i < ps.sides; i++) {
      const a = -(i / ps.sides) * Math.PI * 2;
      const wob = 0.76 + 0.34 * streetHash2D(i, ps.seed * 19);
      ring.push([ps.cx + Math.cos(a) * ps.rx * wob, ps.cz + Math.sin(a) * ps.rz * wob]);
    }
    const baseY = roadSurfaceY(ps.cx, ps.cz);
    pushPrism(patchBucket, patchUvs, ring, baseY - 0.004, baseY + 0.0085, 0.035, 0.32);
  }
  const patchMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(patchBucket, patchUvs)),
    mats.matPatch,
  );
  patchMesh.name = 'Env_AsphaltPatches';
  patchMesh.receiveShadow = true;
  mediumGroup.add(patchMesh);

  // 4. Zigzag Tar Crack-Seal Ribbons (14 branching seams)
  const tarBucket: number[] = [];
  const tarSpecs = [
    { x0: -2.9, z0: -14.2, dx: 2.2, dz: 3.1, segs: 8, seed: 10 },
    { x0: 0.2, z0: -11.4, dx: 2.6, dz: 1.4, segs: 7, seed: 11 },
    { x0: -2.4, z0: -8.1, dx: 1.7, dz: 2.6, segs: 7, seed: 12 },
    { x0: 1.1, z0: -6.8, dx: -1.8, dz: 2.2, segs: 6, seed: 13 },
    { x0: -0.6, z0: -2.8, dx: -2.1, dz: 1.8, segs: 7, seed: 14 },
    { x0: 0.4, z0: -1.9, dx: 2.3, dz: 2.9, segs: 8, seed: 15 },
    { x0: -2.7, z0: 1.2, dx: 1.9, dz: 2.4, segs: 7, seed: 16 },
    { x0: 0.8, z0: 4.5, dx: -2.2, dz: 2.1, segs: 7, seed: 17 },
    { x0: -1.2, z0: 5.4, dx: 1.5, dz: 3.4, segs: 8, seed: 18 },
    { x0: 1.9, z0: 9.2, dx: -1.6, dz: 2.7, segs: 7, seed: 19 },
    { x0: -2.6, z0: 10.6, dx: 2.4, dz: 1.8, segs: 7, seed: 20 },
    { x0: -0.4, z0: 13.8, dx: 2.1, dz: 2.9, segs: 8, seed: 21 },
    { x0: -2.5, z0: -17.5, dx: 1.9, dz: 2.4, segs: 6, seed: 22 },
    { x0: 0.6, z0: 17.1, dx: 1.8, dz: 2.5, segs: 6, seed: 23 },
  ];
  for (const ts of tarSpecs) {
    let prevX = ts.x0;
    let prevZ = ts.z0;
    const len = Math.hypot(ts.dx, ts.dz) || 1;
    const nx = -ts.dz / len;
    const nz = ts.dx / len;
    const halfW = 0.022;

    for (let s = 1; s <= ts.segs; s++) {
      const t = s / ts.segs;
      const jitter = (streetHash2D(s, ts.seed * 7) - 0.5) * 0.26;
      const nextX = ts.x0 + ts.dx * t + nx * jitter;
      const nextZ = ts.z0 + ts.dz * t + nz * jitter;
      const y0 = roadSurfaceY(prevX, prevZ) + 0.0028;
      const y1 = roadSurfaceY(nextX, nextZ) + 0.0028;

      const sdx = nextX - prevX;
      const sdz = nextZ - prevZ;
      const sl = Math.hypot(sdx, sdz) || 1;
      const px = (-sdz / sl) * halfW;
      const pz = (sdx / sl) * halfW;

      pushQuad(
        tarBucket,
        [prevX - px, y0, prevZ - pz],
        [nextX - px, y1, nextZ - pz],
        [nextX + px, y1, nextZ + pz],
        [prevX + px, y0, prevZ + pz],
      );
      prevX = nextX;
      prevZ = nextZ;
    }
  }
  const tarMesh = new THREE.Mesh(registerGeo(buildGeometryFromBuckets(tarBucket)), mats.matTar);
  tarMesh.name = 'Env_TarSeams';
  tarMesh.receiveShadow = true;
  mediumGroup.add(tarMesh);

  // 5. Jagged Broken Pothole Asphalt Rims around the 5 craters
  const rimBucket: number[] = [];
  for (const p of POTHOLE_SPECS) {
    const sides = 10;
    const outerPts: Pt3[] = [];
    const innerPts: Pt3[] = [];
    for (let i = 0; i < sides; i++) {
      const a = -(i / sides) * Math.PI * 2;
      const wob = 0.84 + 0.28 * streetHash2D(i, Math.round(p.seed * 17));
      const ox = p.cx + Math.cos(a) * p.rx * wob * 1.12;
      const oz = p.cz + Math.sin(a) * p.rz * wob * 1.12;
      const ix = p.cx + Math.cos(a) * p.rx * wob * 0.84;
      const iz = p.cz + Math.sin(a) * p.rz * wob * 0.84;
      outerPts.push([ox, roadSurfaceY(ox, oz) + 0.004, oz]);
      innerPts.push([ix, roadSurfaceY(ix, iz) - 0.003, iz]);
    }
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      pushQuad(rimBucket, outerPts[i], innerPts[i], innerPts[next], outerPts[next]);
    }
  }
  const rimMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(rimBucket)),
    mats.matPotholeRim,
  );
  rimMesh.name = 'Env_PotholeRims';
  rimMesh.receiveShadow = true;
  mediumGroup.add(rimMesh);
}

export function buildGrittySmallDetails(
  smallGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: StreetDetailMaterials,
): void {
  const roadHW = ENV_STREET_BOUNDS.roadHalfWidth;

  // 1. Worn & Peeling Lane Markings + Scuffed Crosswalk Stop-Bars
  const stripeBucket: number[] = [];
  for (let z = -21.2; z <= 21.2; z += 4.0) {
    // Split each dash into 3 slightly chipped paint patches
    for (let sub = 0; sub < 3; sub++) {
      if (streetHash2D(Math.round(z), sub + 40) < 0.16) continue; // Missing peeled chip
      const z0 = z - 0.9 + sub * 0.62;
      const z1 = z0 + 0.54;
      const hw = 0.058 + (streetHash2D(sub, Math.round(z * 2)) - 0.5) * 0.014;
      const y0 = roadSurfaceY(0, z0) + 0.003;
      const y1 = roadSurfaceY(0, z1) + 0.003;
      pushQuad(stripeBucket, [-hw, y0, z0], [-hw, y1, z1], [hw, y1, z1], [hw, y0, z0]);
    }
  }
  // Scuffed weathered crosswalk bars near both ends of the block (z = -17.8 and z = +18.2)
  for (const cz of [-17.8, 18.2]) {
    for (let x = -2.7; x <= 2.7; x += 0.9) {
      if (streetHash2D(Math.round(x * 10), Math.round(cz)) < 0.22) continue;
      const x0 = x - 0.22;
      const x1 = x + 0.22;
      const z0 = cz - 0.65;
      const z1 = cz + 0.65;
      pushQuad(
        stripeBucket,
        [x0, roadSurfaceY(x0, z0) + 0.003, z0],
        [x0, roadSurfaceY(x0, z1) + 0.003, z1],
        [x1, roadSurfaceY(x1, z1) + 0.003, z1],
        [x1, roadSurfaceY(x1, z0) + 0.003, z0],
      );
    }
  }
  const stripeMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(stripeBucket)),
    mats.matLaneStripe,
  );
  stripeMesh.name = 'Env_LaneMarkings';
  stripeMesh.receiveShadow = true;
  smallGroup.add(stripeMesh);

  // 2. Rain-Slick Gutter Puddles, Pothole Water Pools & Sidewalk Low-Spot Pools
  const puddleBucket: number[] = [];
  const emitPuddlePoly = (
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    sides: number,
    seed: number,
    getY: (px: number, pz: number) => number,
  ) => {
    const centerY = getY(cx, cz);
    const ring: Pt3[] = [];
    for (let i = 0; i < sides; i++) {
      const theta = -(i / sides) * Math.PI * 2;
      const wobble = 0.78 + 0.32 * streetHash2D(i, Math.round(seed * 10));
      const px = cx + Math.cos(theta) * rx * wobble;
      const pz = cz + Math.sin(theta) * rz * wobble;
      ring.push([px, getY(px, pz), pz]);
    }
    const centerPt: Pt3 = [cx, centerY, cz];
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      pushTri(puddleBucket, centerPt, ring[i], ring[next]);
    }
  };

  // Pothole standing pools sitting cleanly inside craters
  for (const p of POTHOLE_SPECS) {
    const waterLevel = roadSurfaceY(p.cx, p.cz) + p.depth * 0.42;
    emitPuddlePoly(p.cx, p.cz, p.rx * 0.72, p.rz * 0.72, 9, p.seed + 2.1, () => waterLevel);
  }

  // Gutter & sidewalk puddles
  const gutterPuddles = [
    { cx: -2.85, cz: -11.4, rx: 0.46, rz: 1.65, sides: 8, seed: 11.1 },
    { cx: 2.75, cz: -8.6, rx: 0.52, rz: 1.8, sides: 8, seed: 12.2 },
    { cx: -2.88, cz: -1.8, rx: 0.44, rz: 1.95, sides: 9, seed: 13.3 },
    { cx: 2.82, cz: 2.4, rx: 0.48, rz: 1.7, sides: 8, seed: 14.4 },
    { cx: -2.85, cz: 7.4, rx: 0.46, rz: 2.1, sides: 9, seed: 15.5 },
    { cx: 2.78, cz: 11.8, rx: 0.5, rz: 1.65, sides: 8, seed: 16.6 },
    { cx: -2.75, cz: 16.4, rx: 0.48, rz: 1.5, sides: 8, seed: 17.7 },
    { cx: -1.15, cz: -14.8, rx: 0.78, rz: 1.15, sides: 7, seed: 18.8 },
    { cx: 1.25, cz: 9.8, rx: 0.82, rz: 1.22, sides: 7, seed: 19.9 },
  ];
  for (const gp of gutterPuddles) {
    emitPuddlePoly(gp.cx, gp.cz, gp.rx, gp.rz, gp.sides, gp.seed, (px, pz) => roadSurfaceY(px, pz) + 0.0028);
  }
  const sidewalkPuddles = [
    { cx: -4.65, cz: 0.45, rx: 0.48, rz: 0.76, sides: 7, seed: 21.3 },
    { cx: -6.18, cz: 6.6, rx: 0.34, rz: 0.88, sides: 7, seed: 22.4 },
    { cx: 4.6, cz: -3.2, rx: 0.55, rz: 0.85, sides: 8, seed: 23.5 },
  ];
  for (const sp of sidewalkPuddles) {
    emitPuddlePoly(sp.cx, sp.cz, sp.rx, sp.rz, sp.sides, sp.seed, () => 0.0024);
  }

  const puddleMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(puddleBucket)),
    mats.matPuddle,
  );
  puddleMesh.name = 'Env_RainPuddles';
  puddleMesh.receiveShadow = true;
  smallGroup.add(puddleMesh);

  // 3. Clustered Wet Fallen Leaves along Gutters & Curb Corners (48)
  const leafBucket: number[] = [];
  for (let i = 0; i < 48; i++) {
    const onSidewalk = i % 5 === 0;
    const side = i % 2 === 0 ? -1 : 1;
    const z = -15.5 + i * 0.68 + (streetHash2D(i, 71) - 0.5) * 0.55;
    const x = onSidewalk
      ? side * (roadHW + 0.25 + streetHash2D(i, 73) * 0.55)
      : side * (roadHW - 0.14 - streetHash2D(i, 79) * 0.42);
    const y = onSidewalk ? 0.0038 : roadSurfaceY(x, z) + 0.0042;
    const yaw = streetHash2D(i, 83) * Math.PI * 2;
    const len = 0.042 + streetHash2D(i, 89) * 0.028;
    const wid = len * 0.48;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);

    const tip: Pt3 = [x + c * len, y + 0.004, z + s * len];
    const stem: Pt3 = [x - c * len, y + 0.001, z - s * len];
    const left: Pt3 = [x - s * wid, y + 0.0025, z + c * wid];
    const right: Pt3 = [x + s * wid, y + 0.0025, z - c * wid];
    // 2 triangles with slight curl facing +Y
    pushTri(leafBucket, stem, left, tip);
    pushTri(leafBucket, stem, tip, right);
  }
  const leafMesh = new THREE.Mesh(registerGeo(buildGeometryFromBuckets(leafBucket)), mats.matLeaf);
  leafMesh.name = 'Env_WetLeaves';
  leafMesh.receiveShadow = true;
  smallGroup.add(leafMesh);

  // 4. Crushed Faceted Soda Cans in Gutters & Curb Edges (10)
  const canSilverBucket: number[] = [];
  const canRedBucket: number[] = [];
  for (let i = 0; i < 10; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -12.8 + i * 2.8 + (streetHash2D(i, 97) - 0.5) * 0.8;
    const x = side * (roadHW - 0.22 - streetHash2D(i, 101) * 0.24);
    const y = roadSurfaceY(x, z) + 0.015;
    const bucket = i % 3 === 0 ? canRedBucket : canSilverBucket;
    const r = 0.024;
    const h = 0.056;
    const yaw = streetHash2D(i, 103) * Math.PI;
    const cx = Math.cos(yaw);
    const cz = Math.sin(yaw);
    const px = -cz;
    const pz = cx;
    // Crushed flattened octagonal prism lying along yaw
    const sides = 6;
    const endA: Pt3[] = [];
    const endB: Pt3[] = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const flatW = Math.cos(a) * r * 1.18;
      const flatH = Math.sin(a) * r * 0.52;
      endA.push([x - cx * h + px * flatW, y + flatH, z - cz * h + pz * flatW]);
      endB.push([x + cx * h + px * flatW * 0.9, y + flatH * 0.85, z + cz * h + pz * flatW * 0.9]);
    }
    const cA: Pt3 = [x - cx * h, y, z - cz * h];
    const cB: Pt3 = [x + cx * h, y, z + cz * h];
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      pushTri(bucket, cA, endA[next], endA[k]);
      pushTri(bucket, cB, endB[k], endB[next]);
      pushQuad(bucket, endA[k], endB[k], endB[next], endA[next]);
    }
  }
  const canSilverMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(canSilverBucket)),
    mats.matCanSilver,
  );
  canSilverMesh.name = 'Env_CrushedCansSilver';
  canSilverMesh.castShadow = true;
  canSilverMesh.receiveShadow = true;

  const canRedMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(canRedBucket)),
    mats.matCanRed,
  );
  canRedMesh.name = 'Env_CrushedCansRed';
  canRedMesh.castShadow = true;
  canRedMesh.receiveShadow = true;
  smallGroup.add(canSilverMesh, canRedMesh);

  // 5. Discarded Cigarette Butts near Curb Seams, Grates & Stairwell Approach (24)
  const cigBucket: number[] = [];
  for (let i = 0; i < 24; i++) {
    const onSidewalk = i % 3 !== 0;
    const side = i < 16 ? -1 : 1;
    const z = -6.0 + (i % 12) * 1.45 + (streetHash2D(i, 113) - 0.5) * 0.45;
    const x = onSidewalk
      ? side * (roadHW + 0.24 + streetHash2D(i, 127) * 0.65)
      : side * (roadHW - 0.14 - streetHash2D(i, 131) * 0.16);
    const y = onSidewalk ? 0.0032 : roadSurfaceY(x, z) + 0.0032;
    const yaw = streetHash2D(i, 139) * Math.PI * 2;
    const len = 0.022;
    const hw = 0.0042;
    const dx = Math.cos(yaw) * len;
    const dz = Math.sin(yaw) * len;
    const px = -Math.sin(yaw) * hw;
    const pz = Math.cos(yaw) * hw;
    pushBeveledBlock(
      cigBucket,
      Math.min(x - dx - px, x + dx + px),
      Math.max(x - dx - px, x + dx + px),
      y - 0.001,
      y + 0.0055,
      Math.min(z - dz - pz, z + dz + pz),
      Math.max(z - dz - pz, z + dz + pz),
      0.001,
      0.001,
    );
  }
  const cigMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(cigBucket)),
    mats.matCigarette,
  );
  cigMesh.name = 'Env_CigaretteButts';
  cigMesh.receiveShadow = true;
  smallGroup.add(cigMesh);

  // 6. Broken Concrete Spall Chunks & Gutter Gravel Clusters (40)
  const chipBucket: number[] = [];
  for (let i = 0; i < 40; i++) {
    const sideSign = i % 2 === 0 ? -1 : 1;
    const cz = -18 + i * 0.92 + (streetHash2D(i, 151) - 0.5) * 0.4;
    const cx = sideSign * (roadHW - 0.12 - streetHash2D(i, 157) * 0.34);
    const cy = roadSurfaceY(cx, cz);
    const s = 0.022 + streetHash2D(i, 167) * 0.042;
    pushBeveledBlock(
      chipBucket,
      cx - s,
      cx + s,
      cy - 0.003,
      cy + s * 0.48,
      cz - s * 0.85,
      cz + s * 0.85,
      s * 0.28,
      s * 0.22,
    );
  }
  const chipMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(chipBucket)),
    mats.matDebrisChip,
  );
  chipMesh.name = 'Env_CurbChips';
  chipMesh.castShadow = true;
  chipMesh.receiveShadow = true;
  smallGroup.add(chipMesh);
}
