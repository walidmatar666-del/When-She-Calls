import * as THREE from 'three';
import { ENV_STREET_BOUNDS } from '../types';
import {
  buildGeometryFromBuckets,
  POTHOLE_SPECS,
  Pt2,
  Pt3,
  pushBeveledBlock,
  pushQuad,
  pushQuadUv,
  pushTri,
  pushTriUv,
  roadSurfaceY,
  streetHash2D,
} from './envStreetDetails';

export interface StreetEnhancedDetailMaterials {
  matIron: THREE.MeshStandardMaterial;
  matIronCollar: THREE.MeshStandardMaterial;
  matPatch: THREE.MeshStandardMaterial;
  matTar: THREE.MeshStandardMaterial;
  matPotholeRim: THREE.MeshStandardMaterial;
  matPotholeRubble: THREE.MeshStandardMaterial;
  matCurbMoss: THREE.MeshStandardMaterial;
  matLaneStripe: THREE.MeshStandardMaterial;
  matPuddleHalo: THREE.MeshStandardMaterial;
  matPuddleWater: THREE.MeshPhysicalMaterial;
  matLeaf: THREE.MeshStandardMaterial;
  matCanSilver: THREE.MeshStandardMaterial;
  matCanRed: THREE.MeshStandardMaterial;
  matCupPaper: THREE.MeshStandardMaterial;
  matCupLid: THREE.MeshStandardMaterial;
  matWetPaper: THREE.MeshStandardMaterial;
  matBottleCap: THREE.MeshStandardMaterial;
  matCigarette: THREE.MeshStandardMaterial;
  matDebrisChip: THREE.MeshStandardMaterial;
}

/**
 * Generates an organic multi-lobe silhouette point distance multiplier
 * so enhanced puddles and patches have natural irregular coastlines.
 */
function organicLobeRadius(theta: number, seed: number): number {
  const h1 = Math.sin(theta * 2 + seed * 1.9) * 0.12;
  const h2 = Math.cos(theta * 3 - seed * 2.7) * 0.09;
  const h3 = Math.sin(theta * 5 + seed * 4.1) * 0.05;
  return 0.86 + h1 + h2 + h3;
}

/**
 * Emits a 24-32 segment conformal organic puddle disc with centered radial [0..1] UVs
 * for feathered alpha edges and concentric ripple bump mapping.
 */
function emitOrganicPuddleDisc(
  posBucket: number[],
  uvBucket: number[],
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  sides: number,
  seed: number,
  getY: (px: number, pz: number) => number,
): void {
  const centerY = getY(cx, cz);
  const ringPts: Pt3[] = [];
  const ringUvs: Pt2[] = [];

  for (let i = 0; i < sides; i++) {
    const theta = -(i / sides) * Math.PI * 2;
    const lobe = organicLobeRadius(theta, seed);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const px = cx + cosT * rx * lobe;
    const pz = cz + sinT * rz * lobe;
    ringPts.push([px, getY(px, pz), pz]);
    // Normalized radial disc UV in [0..1] for radial alphaMap & ripple tiling
    const uvScale = 0.48 * Math.min(1.0, lobe / 1.05);
    ringUvs.push([0.5 + cosT * uvScale, 0.5 + sinT * uvScale]);
  }

  const centerPt: Pt3 = [cx, centerY, cz];
  const centerUv: Pt2 = [0.5, 0.5];
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushTri(posBucket, centerPt, ringPts[i], ringPts[next]);
    pushTriUv(uvBucket, centerUv, ringUvs[i], ringUvs[next]);
  }
}

export function buildEnhancedMediumWear(
  mediumGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: StreetEnhancedDetailMaterials,
): void {
  // 1. Pothole Exposed Crushed Rubble & Fractured Rim Chunks (65 chunks)
  const rubbleBucket: number[] = [];
  for (let pi = 0; pi < POTHOLE_SPECS.length; pi++) {
    const p = POTHOLE_SPECS[pi];
    for (let k = 0; k < 13; k++) {
      const a = streetHash2D(k, pi * 17) * Math.PI * 2;
      const radial = 0.25 + streetHash2D(k + 5, pi * 23) * 0.72;
      const rx = p.cx + Math.cos(a) * p.rx * radial;
      const rz = p.cz + Math.sin(a) * p.rz * radial;
      const ry = roadSurfaceY(rx, rz);
      const sz = 0.024 + streetHash2D(k, pi * 31) * 0.042;
      pushBeveledBlock(
        rubbleBucket,
        rx - sz,
        rx + sz,
        ry - 0.004,
        ry + sz * 0.44,
        rz - sz * 0.85,
        rz + sz * 0.85,
        sz * 0.3,
        sz * 0.25,
      );
    }
  }
  const rubbleMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(rubbleBucket)),
    mats.matPotholeRubble,
  );
  rubbleMesh.name = 'Env_PotholeRubble';
  rubbleMesh.castShadow = true;
  rubbleMesh.receiveShadow = true;
  mediumGroup.add(rubbleMesh);

  // 2. Damp Moss & Soil Growth Wedged in Curb Crevices & Sidewalk Slab Joints
  const mossBucket: number[] = [];
  const roadHW = ENV_STREET_BOUNDS.roadHalfWidth;
  const curbBackOffset = 0.18;

  // Along curb-to-road & curb-to-sidewalk joints
  for (let i = 0; i < 42; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -20.5 + i * 0.98 + (streetHash2D(i, 211) - 0.5) * 0.35;
    const onSidewalkJoint = i % 3 === 0;
    const x = onSidewalkJoint
      ? side * (roadHW + curbBackOffset + 0.02)
      : side * (roadHW - 0.03);
    const baseY = onSidewalkJoint ? -0.001 : roadSurfaceY(x, z) - 0.001;
    const lenZ = 0.12 + streetHash2D(i, 223) * 0.26;
    const widX = 0.035 + streetHash2D(i, 227) * 0.05;
    const h = 0.012 + streetHash2D(i, 229) * 0.014;
    pushBeveledBlock(
      mossBucket,
      x - widX,
      x + widX,
      baseY,
      baseY + h,
      z - lenZ,
      z + lenZ,
      widX * 0.4,
      lenZ * 0.35,
    );
  }
  // Along transverse sidewalk expansion joints
  const cutout = ENV_STREET_BOUNDS.subwayCutout;
  for (let iz = -10; iz <= 10; iz++) {
    const jointZ = iz * 2.0;
    for (const sx of [-6.0, -4.15, 4.15, 5.95]) {
      if (streetHash2D(iz + 20, Math.round(sx * 10)) < 0.42) continue;
      const lenX = 0.22 + streetHash2D(iz, Math.round(sx)) * 0.34;
      const inCutoutZ = jointZ + 0.05 > cutout.minZ && jointZ - 0.05 < cutout.maxZ;
      const inCutoutX = sx + lenX > cutout.minX - 0.04 && sx - lenX < cutout.maxX + 0.04;
      if (inCutoutZ && inCutoutX) continue;
      pushBeveledBlock(
        mossBucket,
        sx - lenX,
        sx + lenX,
        -0.003,
        0.009,
        jointZ - 0.025,
        jointZ + 0.025,
        lenX * 0.2,
        0.008,
      );
    }
  }
  const mossMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(mossBucket)),
    mats.matCurbMoss,
  );
  mossMesh.name = 'Env_CurbJointMoss';
  mossMesh.receiveShadow = true;
  mediumGroup.add(mossMesh);
}

function isInsideCutoutPadding(x: number, z: number, pad = 0.08): boolean {
  const cutout = ENV_STREET_BOUNDS.subwayCutout;
  return (
    x >= cutout.minX - pad &&
    x <= cutout.maxX + pad &&
    z >= cutout.minZ - pad &&
    z <= cutout.maxZ + pad
  );
}

export function buildEnhancedSmallDetails(
  smallGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: StreetEnhancedDetailMaterials,
): void {
  const roadHW = ENV_STREET_BOUNDS.roadHalfWidth;
  const outerX = roadHW + ENV_STREET_BOUNDS.sidewalkWidth;
  const cutout = ENV_STREET_BOUNDS.subwayCutout;

  // 1. Textured Chipped & Weathered Lane Markings + Crosswalk Bars
  const stripeBucket: number[] = [];
  const stripeUvs: number[] = [];
  for (let z = -21.2; z <= 21.2; z += 4.0) {
    for (let sub = 0; sub < 3; sub++) {
      if (streetHash2D(Math.round(z), sub + 40) < 0.14) continue;
      const z0 = z - 0.9 + sub * 0.62;
      const z1 = z0 + 0.55;
      const hw = 0.062;
      const y0 = roadSurfaceY(0, z0) + 0.0032;
      const y1 = roadSurfaceY(0, z1) + 0.0032;
      pushQuad(stripeBucket, [-hw, y0, z0], [-hw, y1, z1], [hw, y1, z1], [hw, y0, z0]);
      pushQuadUv(stripeUvs, [0, z0 * 0.6], [0, z1 * 0.6], [0.4, z1 * 0.6], [0.4, z0 * 0.6]);
    }
  }
  for (const cz of [-17.8, 18.2]) {
    for (let x = -2.7; x <= 2.7; x += 0.9) {
      if (streetHash2D(Math.round(x * 10), Math.round(cz)) < 0.18) continue;
      const x0 = x - 0.22;
      const x1 = x + 0.22;
      const z0 = cz - 0.65;
      const z1 = cz + 0.65;
      pushQuad(
        stripeBucket,
        [x0, roadSurfaceY(x0, z0) + 0.0032, z0],
        [x0, roadSurfaceY(x0, z1) + 0.0032, z1],
        [x1, roadSurfaceY(x1, z1) + 0.0032, z1],
        [x1, roadSurfaceY(x1, z0) + 0.0032, z0],
      );
      pushQuadUv(stripeUvs, [x0 * 0.6, 0], [x0 * 0.6, 0.8], [x1 * 0.6, 0.8], [x1 * 0.6, 0]);
    }
  }
  const stripeMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(stripeBucket, stripeUvs)),
    mats.matLaneStripe,
  );
  stripeMesh.name = 'Env_LaneMarkings';
  stripeMesh.receiveShadow = true;
  smallGroup.add(stripeMesh);

  // 2. High-Detail Organic Rain Puddles (Feathered Damp-Asphalt Halo + Mirror Iridescent Ripple Water)
  const haloBucket: number[] = [];
  const haloUvs: number[] = [];
  const waterBucket: number[] = [];
  const waterUvs: number[] = [];

  // Pothole standing pools
  for (const p of POTHOLE_SPECS) {
    const waterLevel = roadSurfaceY(p.cx, p.cz) + p.depth * 0.44;
    emitOrganicPuddleDisc(
      haloBucket,
      haloUvs,
      p.cx,
      p.cz,
      p.rx * 1.06,
      p.rz * 1.06,
      24,
      p.seed + 1.2,
      (px, pz) => roadSurfaceY(px, pz) + 0.0022,
    );
    emitOrganicPuddleDisc(
      waterBucket,
      waterUvs,
      p.cx,
      p.cz,
      p.rx * 0.78,
      p.rz * 0.78,
      24,
      p.seed + 2.1,
      () => waterLevel,
    );
  }

  // Gutter & roadbed organic puddles (28-segment multi-lobe silhouettes)
  const roadPuddles = [
    { cx: -2.85, cz: -11.4, rx: 0.56, rz: 1.85, seed: 11.1 },
    { cx: 2.75, cz: -8.6, rx: 0.6, rz: 1.95, seed: 12.2 },
    { cx: -2.88, cz: -1.8, rx: 0.54, rz: 2.15, seed: 13.3 },
    { cx: 2.82, cz: 2.4, rx: 0.56, rz: 1.85, seed: 14.4 },
    { cx: -2.85, cz: 7.4, rx: 0.55, rz: 2.25, seed: 15.5 },
    { cx: 2.78, cz: 11.8, rx: 0.58, rz: 1.8, seed: 16.6 },
    { cx: -2.75, cz: 16.4, rx: 0.54, rz: 1.65, seed: 17.7 },
    { cx: -1.15, cz: -14.8, rx: 0.88, rz: 1.28, seed: 18.8 },
    { cx: 1.25, cz: 9.8, rx: 0.92, rz: 1.35, seed: 19.9 },
  ];
  for (const gp of roadPuddles) {
    emitOrganicPuddleDisc(
      haloBucket,
      haloUvs,
      gp.cx,
      gp.cz,
      gp.rx * 1.28,
      gp.rz * 1.22,
      28,
      gp.seed,
      (px, pz) => roadSurfaceY(px, pz) + 0.0022,
    );
    emitOrganicPuddleDisc(
      waterBucket,
      waterUvs,
      gp.cx,
      gp.cz,
      gp.rx,
      gp.rz,
      28,
      gp.seed,
      (px, pz) => roadSurfaceY(px, pz) + 0.0038,
    );
  }

  // Sidewalk low-spot rain pools (fit cleanly beside active subway cutout)
  const walkwayWidth = cutout.minX - -outerX;
  const westWalkwayPuddle =
    walkwayWidth < 1.0
      ? {
          cx: (-outerX + cutout.minX) * 0.5,
          cz: 6.6,
          rx: Math.max(0.2, walkwayWidth * 0.28),
          rz: 0.85,
          seed: 22.4,
        }
      : { cx: -6.18, cz: 6.6, rx: 0.38, rz: 0.95, seed: 22.4 };
  const sidewalkPuddles = [
    { cx: -4.65, cz: 0.45, rx: 0.56, rz: 0.86, seed: 21.3 },
    westWalkwayPuddle,
    { cx: 4.6, cz: -3.2, rx: 0.64, rz: 0.96, seed: 23.5 },
  ];
  for (const sp of sidewalkPuddles) {
    emitOrganicPuddleDisc(
      haloBucket,
      haloUvs,
      sp.cx,
      sp.cz,
      sp.rx * 1.26,
      sp.rz * 1.24,
      24,
      sp.seed,
      () => 0.0018,
    );
    emitOrganicPuddleDisc(
      waterBucket,
      waterUvs,
      sp.cx,
      sp.cz,
      sp.rx,
      sp.rz,
      24,
      sp.seed,
      () => 0.0032,
    );
  }

  const haloMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(haloBucket, haloUvs)),
    mats.matPuddleHalo,
  );
  haloMesh.name = 'Env_PuddleDampHalos';
  haloMesh.receiveShadow = true;
  haloMesh.renderOrder = 1;

  const puddleMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(waterBucket, waterUvs)),
    mats.matPuddleWater,
  );
  puddleMesh.name = 'Env_RainPuddles';
  puddleMesh.receiveShadow = true;
  puddleMesh.renderOrder = 2;
  smallGroup.add(haloMesh, puddleMesh);

  // 3. Clustered Wet Leaves (64)
  const leafBucket: number[] = [];
  for (let i = 0; i < 64; i++) {
    const onSidewalk = i % 4 === 0;
    const side = i % 2 === 0 ? -1 : 1;
    const z = -17.5 + i * 0.56 + (streetHash2D(i, 71) - 0.5) * 0.48;
    const x = onSidewalk
      ? side * (roadHW + 0.22 + streetHash2D(i, 73) * 0.65)
      : side * (roadHW - 0.12 - streetHash2D(i, 79) * 0.45);
    if (onSidewalk && isInsideCutoutPadding(x, z)) continue;
    const y = onSidewalk ? 0.004 : roadSurfaceY(x, z) + 0.0045;
    const yaw = streetHash2D(i, 83) * Math.PI * 2;
    const len = 0.044 + streetHash2D(i, 89) * 0.032;
    const wid = len * 0.48;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);

    const tip: Pt3 = [x + c * len, y + 0.0045, z + s * len];
    const stem: Pt3 = [x - c * len, y + 0.001, z - s * len];
    const left: Pt3 = [x - s * wid, y + 0.0028, z + c * wid];
    const right: Pt3 = [x + s * wid, y + 0.0028, z - c * wid];
    pushTri(leafBucket, stem, left, tip);
    pushTri(leafBucket, stem, tip, right);
  }
  const leafMesh = new THREE.Mesh(registerGeo(buildGeometryFromBuckets(leafBucket)), mats.matLeaf);
  leafMesh.name = 'Env_WetLeaves';
  leafMesh.receiveShadow = true;
  smallGroup.add(leafMesh);

  // 4. Crushed Soda Cans (12)
  const canSilverBucket: number[] = [];
  const canRedBucket: number[] = [];
  for (let i = 0; i < 12; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -14.2 + i * 2.55 + (streetHash2D(i, 97) - 0.5) * 0.7;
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

  // 5. Crumpled Paper Coffee Cups & Detached Lids (8)
  const cupBodyBucket: number[] = [];
  const cupLidBucket: number[] = [];
  const cupSpecs = [
    { x: -3.14, z: -7.2 },
    { x: -5.42, z: -0.9 },
    { x: -3.22, z: 3.1 },
    { x: -5.85, z: 10.8 },
    { x: 3.16, z: -4.4 },
    { x: 4.18, z: 1.9 },
    { x: 3.18, z: 8.6 },
    { x: 5.15, z: -11.2 },
  ];
  for (let i = 0; i < cupSpecs.length; i++) {
    const cs = cupSpecs[i];
    const onSidewalk = Math.abs(cs.x) > roadHW;
    const baseY = onSidewalk ? 0.016 : roadSurfaceY(cs.x, cs.z) + 0.016;
    const yaw = streetHash2D(i, 301) * Math.PI;
    const dx = Math.cos(yaw) * 0.052;
    const dz = Math.sin(yaw) * 0.052;
    const px = -Math.sin(yaw) * 0.036;
    const pz = Math.cos(yaw) * 0.036;

    // Squashed tapered paper cup lying on its side
    const sides = 6;
    const endBase: Pt3[] = [];
    const endRim: Pt3[] = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const rBase = 0.026;
      const rRim = 0.036;
      endBase.push([
        cs.x - dx + px * Math.cos(a) * 1.15,
        baseY + Math.sin(a) * rBase * 0.62,
        cs.z - dz + pz * Math.cos(a) * 1.15,
      ]);
      endRim.push([
        cs.x + dx + px * Math.cos(a) * 1.45,
        baseY + Math.sin(a) * rRim * 0.58,
        cs.z + dz + pz * Math.cos(a) * 1.45,
      ]);
    }
    const cB: Pt3 = [cs.x - dx, baseY, cs.z - dz];
    const cR: Pt3 = [cs.x + dx, baseY, cs.z + dz];
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      pushTri(cupBodyBucket, cB, endBase[next], endBase[k]);
      pushTri(cupBodyBucket, cR, endRim[k], endRim[next]);
      pushQuad(cupBodyBucket, endBase[k], endRim[k], endRim[next], endBase[next]);
    }
    // Detached plastic cup lid nearby
    const lx = cs.x + dx * 1.85;
    const lz = cs.z + dz * 1.85;
    const ly = onSidewalk ? 0.002 : roadSurfaceY(lx, lz) + 0.002;
    pushBeveledBlock(cupLidBucket, lx - 0.038, lx + 0.038, ly, ly + 0.008, lz - 0.038, lz + 0.038, 0.008, 0.008);
  }
  const cupBodyMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(cupBodyBucket)),
    mats.matCupPaper,
  );
  cupBodyMesh.name = 'Env_CrumpledCups';
  cupBodyMesh.castShadow = true;
  cupBodyMesh.receiveShadow = true;

  const cupLidMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(cupLidBucket)),
    mats.matCupLid,
  );
  cupLidMesh.name = 'Env_CupLids';
  cupLidMesh.receiveShadow = true;
  smallGroup.add(cupBodyMesh, cupLidMesh);

  // 6. Wet Folded Newspaper & Flyer Scraps along Gutters & Stoops (14)
  const paperBucket: number[] = [];
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const onSidewalk = i % 3 === 0;
    const z = -15.5 + i * 2.35 + (streetHash2D(i, 331) - 0.5) * 0.6;
    const x = onSidewalk
      ? side * (roadHW + 0.45 + streetHash2D(i, 337) * 1.8)
      : side * (roadHW - 0.25 - streetHash2D(i, 347) * 0.35);
    if (onSidewalk && isInsideCutoutPadding(x, z, 0.16)) continue;
    const y = onSidewalk ? 0.0035 : roadSurfaceY(x, z) + 0.0038;
    const w = 0.08 + streetHash2D(i, 353) * 0.065;
    const l = 0.1 + streetHash2D(i, 359) * 0.08;
    const yaw = streetHash2D(i, 367) * Math.PI;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    // Creased two-quad folded paper sheet clinging damply to ground
    const p00: Pt3 = [x - c * w - s * l, y + 0.001, z - s * w + c * l];
    const p10: Pt3 = [x + c * w - s * l, y + 0.005, z + s * w + c * l];
    const p11: Pt3 = [x + c * w + s * l, y + 0.002, z + s * w - c * l];
    const p01: Pt3 = [x - c * w + s * l, y + 0.001, z - s * w - c * l];
    const midA: Pt3 = [x - s * l, y + 0.011, z + c * l];
    const midB: Pt3 = [x + s * l, y + 0.009, z - c * l];
    pushQuad(paperBucket, p00, p01, midB, midA);
    pushQuad(paperBucket, midA, midB, p11, p10);
  }
  const paperMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(paperBucket)),
    mats.matWetPaper,
  );
  paperMesh.name = 'Env_WetPaperScraps';
  paperMesh.receiveShadow = true;
  smallGroup.add(paperMesh);

  // 7. Discarded Metallic Bottle Caps (18)
  const capBucket: number[] = [];
  for (let i = 0; i < 18; i++) {
    const side = i < 11 ? -1 : 1;
    const onSidewalk = i % 2 === 0;
    const z = -8.5 + i * 1.12 + (streetHash2D(i, 383) - 0.5) * 0.4;
    const x = onSidewalk
      ? side * (roadHW + 0.25 + streetHash2D(i, 389) * 1.2)
      : side * (roadHW - 0.16 - streetHash2D(i, 397) * 0.18);
    if (onSidewalk && isInsideCutoutPadding(x, z)) continue;
    const y = onSidewalk ? 0.002 : roadSurfaceY(x, z) + 0.0025;
    pushBeveledBlock(capBucket, x - 0.014, x + 0.014, y, y + 0.0055, z - 0.014, z + 0.014, 0.003, 0.003);
  }
  const capMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(capBucket)),
    mats.matBottleCap,
  );
  capMesh.name = 'Env_BottleCaps';
  capMesh.receiveShadow = true;
  smallGroup.add(capMesh);

  // 8. Discarded Cigarette Butts (30) & Concrete Spall Chips (48)
  const cigBucket: number[] = [];
  for (let i = 0; i < 30; i++) {
    const onSidewalk = i % 3 !== 0;
    const side = i < 19 ? -1 : 1;
    const z = -7.2 + (i % 15) * 1.25 + (streetHash2D(i, 113) - 0.5) * 0.45;
    const x = onSidewalk
      ? side * (roadHW + 0.24 + streetHash2D(i, 127) * 0.72)
      : side * (roadHW - 0.14 - streetHash2D(i, 131) * 0.16);
    if (onSidewalk && isInsideCutoutPadding(x, z)) continue;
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

  const chipBucket: number[] = [];
  for (let i = 0; i < 48; i++) {
    const sideSign = i % 2 === 0 ? -1 : 1;
    const cz = -19 + i * 0.8 + (streetHash2D(i, 151) - 0.5) * 0.4;
    const cx = sideSign * (roadHW - 0.12 - streetHash2D(i, 157) * 0.34);
    const cy = roadSurfaceY(cx, cz);
    const s = 0.022 + streetHash2D(i, 167) * 0.044;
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
