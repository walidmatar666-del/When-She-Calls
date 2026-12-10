import * as THREE from 'three';
import { ENV_STREET_BOUNDS } from '../types';
import {
  buildGeometryFromBuckets,
  Pt3,
  pushBeveledBlock,
  pushQuad,
  pushQuadUv,
} from './envStreetDetails';

export const SUBWAY_LAYOUT = {
  cutout: ENV_STREET_BOUNDS.subwayCutout,
  wallThickness: 0.1,
  innerMinX: ENV_STREET_BOUNDS.subwayCutout.minX + 0.1, // -5.92
  innerMaxX: ENV_STREET_BOUNDS.subwayCutout.maxX - 0.1, // -3.72
  centerX: (ENV_STREET_BOUNDS.subwayCutout.minX + ENV_STREET_BOUNDS.subwayCutout.maxX) * 0.5, // -4.82
  topApronStartZ: ENV_STREET_BOUNDS.subwayCutout.minZ, // 3.60
  topApronEndZ: ENV_STREET_BOUNDS.subwayCutout.minZ + 0.35, // 3.95
  stepCount: 14,
  stepRun: 0.3,
  stepRise: 0.19,
  stepsEndZ: ENV_STREET_BOUNDS.subwayCutout.minZ + 0.35 + 14 * 0.3, // 8.15
  bottomY: -14 * 0.19, // -2.66
  overhangStartZ: 7.45,
  overhangEndZ: ENV_STREET_BOUNDS.subwayCutout.maxZ, // 9.60
  overhangSoffitY: -0.24,
  tunnelEndZ: 12.8,
  parapetHeight: 1.04,
  postHeight: 2.7,
  signHalfWidth: 0.94,
  signFrameHalfWidth: 0.98,
  fluorescentWidth: 1.74,
  fluorescentHousingHalfWidth: 0.94,
} as const;

export interface SubwayDetailMaterials {
  matConcrete: THREE.MeshStandardMaterial;
  matConcreteDark: THREE.MeshStandardMaterial;
  matVoidBlack: THREE.Material;
  matIron: THREE.MeshStandardMaterial;
  matTile: THREE.MeshStandardMaterial;
  matSteelNosing: THREE.MeshStandardMaterial;
  matSignFrame: THREE.MeshStandardMaterial;
  matSignFace: THREE.MeshStandardMaterial;
  matGlobeGlass: THREE.MeshStandardMaterial;
  matFluorescentHousing: THREE.MeshStandardMaterial;
  matFluorescentTube: THREE.MeshStandardMaterial;
  matStepWater: THREE.MeshPhysicalMaterial;
}

function pushSlopedBeam(
  bucket: number[],
  x0: number,
  x1: number,
  yStart: number,
  yEnd: number,
  zStart: number,
  zEnd: number,
  halfHeight: number,
): void {
  const b00: Pt3 = [x0, yStart - halfHeight, zStart];
  const b10: Pt3 = [x1, yStart - halfHeight, zStart];
  const t00: Pt3 = [x0, yStart + halfHeight, zStart];
  const t10: Pt3 = [x1, yStart + halfHeight, zStart];

  const b01: Pt3 = [x0, yEnd - halfHeight, zEnd];
  const b11: Pt3 = [x1, yEnd - halfHeight, zEnd];
  const t01: Pt3 = [x0, yEnd + halfHeight, zEnd];
  const t11: Pt3 = [x1, yEnd + halfHeight, zEnd];

  // Top (+Y)
  pushQuad(bucket, t00, t01, t11, t10);
  // Bottom (-Y)
  pushQuad(bucket, b00, b10, b11, b01);
  // +X side
  pushQuad(bucket, b10, t10, t11, b11);
  // -X side
  pushQuad(bucket, b01, t01, t00, b00);
  // Front (-Z)
  pushQuad(bucket, b00, t00, t10, b10);
  // Back (+Z)
  pushQuad(bucket, b11, t11, t01, b01);
}

/**
 * BIG: Sunken 14-step concrete stairwell shaft, side walls, concrete overhang soffit,
 * coping rim, lower landing, and pitch-black subterranean tunnel void.
 */
export function buildSubwayBigStructure(
  bigGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: SubwayDetailMaterials,
): void {
  const {
    cutout,
    innerMinX,
    innerMaxX,
    topApronStartZ,
    topApronEndZ,
    stepCount,
    stepRun,
    stepRise,
    stepsEndZ,
    bottomY,
    overhangStartZ,
    overhangEndZ,
    overhangSoffitY,
    tunnelEndZ,
  } = SUBWAY_LAYOUT;

  const concreteBucket: number[] = [];
  const concreteUvs: number[] = [];
  const darkConcreteBucket: number[] = [];
  const darkConcreteUvs: number[] = [];

  // 1. Concrete cheek walls lining the cutout & underground tunnel throat
  const floorBaseY = bottomY - 0.16; // -2.82
  // West wall (-X)
  pushBeveledBlock(
    concreteBucket,
    cutout.minX,
    innerMinX,
    floorBaseY,
    0.045,
    topApronStartZ,
    tunnelEndZ,
    0.008,
    0.008,
    undefined,
    concreteUvs,
    0.45,
  );
  // East wall (+X)
  pushBeveledBlock(
    concreteBucket,
    innerMaxX,
    cutout.maxX,
    floorBaseY,
    0.045,
    topApronStartZ,
    tunnelEndZ,
    0.008,
    0.008,
    undefined,
    concreteUvs,
    0.45,
  );
  // Rear coping curb behind the concrete overhang at z = 9.50..9.60
  pushBeveledBlock(
    concreteBucket,
    cutout.minX,
    cutout.maxX,
    -0.02,
    0.045,
    overhangEndZ - 0.14,
    overhangEndZ,
    0.006,
    0.006,
    undefined,
    concreteUvs,
    0.45,
  );

  // 2. Top entrance threshold apron (z = 3.60..3.95, y = 0)
  pushBeveledBlock(
    concreteBucket,
    innerMinX,
    innerMaxX,
    -0.28,
    0.0,
    topApronStartZ,
    topApronEndZ,
    0,
    0,
    undefined,
    concreteUvs,
    0.5,
  );

  // 3. 14 Wet Concrete Steps descending from y=0 to y=-2.66
  for (let i = 0; i < stepCount; i++) {
    const z0 = topApronEndZ + i * stepRun;
    const z1 = z0 + stepRun;
    const topY = -(i + 1) * stepRise;
    const subFloorY = topY - 0.24;
    pushBeveledBlock(
      i % 2 === 0 ? concreteBucket : darkConcreteBucket,
      innerMinX,
      innerMaxX,
      subFloorY,
      topY,
      z0,
      z1 + 0.02, // slight overlap behind next riser so no Z-crack appears
      0,
      0,
      undefined,
      i % 2 === 0 ? concreteUvs : darkConcreteUvs,
      0.6,
    );
  }

  // 4. Lower landing & tunnel floor (z = 8.15..12.80, y = -2.66)
  pushBeveledBlock(
    darkConcreteBucket,
    innerMinX,
    innerMaxX,
    floorBaseY,
    bottomY,
    stepsEndZ,
    tunnelEndZ,
    0,
    0,
    undefined,
    darkConcreteUvs,
    0.45,
  );

  // 5. Overhead concrete stairwell soffit slab (z = 7.45..9.60, y = -0.24..0)
  // Bridges rear of cutout at street grade while creating a dramatic ceiling overhang below
  pushBeveledBlock(
    darkConcreteBucket,
    innerMinX,
    innerMaxX,
    overhangSoffitY,
    -0.015,
    overhangStartZ,
    overhangEndZ,
    0.01,
    0.01,
    undefined,
    darkConcreteUvs,
    0.45,
  );
  // Concrete lintel beam lip across soffit entrance edge (z = 7.45..7.62)
  pushBeveledBlock(
    concreteBucket,
    innerMinX,
    innerMaxX,
    overhangSoffitY - 0.06,
    overhangSoffitY,
    overhangStartZ,
    overhangStartZ + 0.16,
    0.005,
    0.005,
    undefined,
    concreteUvs,
    0.6,
  );

  // Subterranean tunnel ceiling above void (z = 9.60..12.80, y = -0.44..-0.24)
  pushBeveledBlock(
    darkConcreteBucket,
    cutout.minX,
    cutout.maxX,
    -0.46,
    -0.24,
    overhangEndZ,
    tunnelEndZ,
    0,
    0,
    undefined,
    darkConcreteUvs,
    0.45,
  );

  const stairsMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(concreteBucket, concreteUvs)),
    mats.matConcrete,
  );
  stairsMesh.name = 'Env_SubwayConcreteSteps';
  stairsMesh.castShadow = true;
  stairsMesh.receiveShadow = true;

  const shadowConcreteMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(darkConcreteBucket, darkConcreteUvs)),
    mats.matConcreteDark,
  );
  shadowConcreteMesh.name = 'Env_SubwayOverhangAndLanding';
  shadowConcreteMesh.castShadow = true;
  shadowConcreteMesh.receiveShadow = true;

  // 6. Pitch-black subterranean void box swallowing the bottom of the 14 steps (z = 9.75..12.85)
  const voidBucket: number[] = [];
  // Inner tunnel back wall
  pushBeveledBlock(
    voidBucket,
    innerMinX + 0.01,
    innerMaxX - 0.01,
    bottomY - 0.05,
    -0.44,
    tunnelEndZ - 0.25,
    tunnelEndZ - 0.05,
  );
  // Dark side & ceiling void sleeves inside deep tunnel (z = 9.85..12.65)
  pushBeveledBlock(voidBucket, innerMinX, innerMinX + 0.03, bottomY, -0.45, 9.85, tunnelEndZ - 0.2);
  pushBeveledBlock(voidBucket, innerMaxX - 0.03, innerMaxX, bottomY, -0.45, 9.85, tunnelEndZ - 0.2);
  pushBeveledBlock(voidBucket, innerMinX, innerMaxX, -0.48, -0.44, 9.85, tunnelEndZ - 0.2);
  pushBeveledBlock(voidBucket, innerMinX, innerMaxX, bottomY - 0.02, bottomY + 0.01, 9.85, tunnelEndZ - 0.2);

  const voidMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(voidBucket)),
    mats.matVoidBlack,
  );
  voidMesh.name = 'Env_SubwayTunnelVoid';

  bigGroup.add(stairsMesh, shadowConcreteMesh, voidMesh);
}

/**
 * MEDIUM: Rusted wrought-iron perimeter parapet, twin corner entrance globe posts,
 * overhead sign portal crossbar, sloped inner wall handrails, and glazed tile wall bands.
 */
export function buildSubwayMediumArchitecture(
  mediumGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: SubwayDetailMaterials,
): void {
  const {
    cutout,
    innerMinX,
    innerMaxX,
    centerX,
    topApronStartZ,
    topApronEndZ,
    stepsEndZ,
    bottomY,
    overhangEndZ,
    parapetHeight,
    postHeight,
    signFrameHalfWidth,
  } = SUBWAY_LAYOUT;

  const ironBucket: number[] = [];
  const ironUvs: number[] = [];

  const westRailX = cutout.minX + 0.062; // -5.588
  const eastRailX = cutout.maxX - 0.062; // -3.912
  const backRailZ = cutout.maxZ - 0.055; // 9.545

  // 1. Rusted Wrought-Iron Parapet Perimeter (West, East, and Back runs; South open at z=3.60)
  for (const rx of [westRailX, eastRailX]) {
    // Top bullnose rail (y = 0.99..1.04)
    pushBeveledBlock(ironBucket, rx - 0.028, rx + 0.028, parapetHeight - 0.055, parapetHeight, topApronStartZ, backRailZ, 0.005, 0.005, undefined, ironUvs, 0.9);
    // Mid collar rail (y = 0.85..0.885)
    pushBeveledBlock(ironBucket, rx - 0.02, rx + 0.02, parapetHeight - 0.19, parapetHeight - 0.155, topApronStartZ, backRailZ, 0.002, 0.002, undefined, ironUvs, 0.9);
    // Bottom shoe rail (y = 0.11..0.15)
    pushBeveledBlock(ironBucket, rx - 0.022, rx + 0.022, 0.11, 0.15, topApronStartZ, backRailZ, 0.002, 0.002, undefined, ironUvs, 0.9);

    // Intermediate stanchion posts every ~1.48m
    for (let p = 1; p <= 4; p++) {
      const pz = topApronStartZ + p * ((backRailZ - topApronStartZ) / 4);
      pushBeveledBlock(ironBucket, rx - 0.03, rx + 0.03, 0.04, parapetHeight + 0.02, pz - 0.03, pz + 0.03, 0.004, 0.004, undefined, ironUvs, 1.0);
    }

    // Vertical wrought-iron pickets (36 per side)
    const picketCount = 36;
    for (let k = 1; k < picketCount; k++) {
      const kz = topApronStartZ + (k / picketCount) * (backRailZ - topApronStartZ);
      pushBeveledBlock(ironBucket, rx - 0.011, rx + 0.011, 0.14, parapetHeight - 0.05, kz - 0.011, kz + 0.011, 0.001, 0.001, undefined, ironUvs, 1.2);
    }
  }

  // Rear North parapet run (z = 9.55, spanning x = -5.59..-3.91)
  pushBeveledBlock(ironBucket, westRailX, eastRailX, parapetHeight - 0.055, parapetHeight, backRailZ - 0.028, backRailZ + 0.028, 0.005, 0.005, undefined, ironUvs, 0.9);
  pushBeveledBlock(ironBucket, westRailX, eastRailX, parapetHeight - 0.19, parapetHeight - 0.155, backRailZ - 0.02, backRailZ + 0.02, 0.002, 0.002, undefined, ironUvs, 0.9);
  pushBeveledBlock(ironBucket, westRailX, eastRailX, 0.11, 0.15, backRailZ - 0.022, backRailZ + 0.022, 0.002, 0.002, undefined, ironUvs, 0.9);
  const backPickets = 15;
  for (let k = 1; k < backPickets; k++) {
    const kx = westRailX + (k / backPickets) * (eastRailX - westRailX);
    pushBeveledBlock(ironBucket, kx - 0.011, kx + 0.011, 0.14, parapetHeight - 0.05, backRailZ - 0.011, backRailZ + 0.011, 0.001, 0.001, undefined, ironUvs, 1.2);
  }

  // 2. Twin Classic NYC Corner Entrance Lamp Posts + Overhead Sign Portal Crossbar
  const globePositions: Array<[number, number]> = [
    [westRailX, topApronStartZ],
    [eastRailX, topApronStartZ],
  ];
  for (const [gx, gz] of globePositions) {
    // Base flange plinth centered cleanly on cutout concrete collar
    pushBeveledBlock(ironBucket, gx - 0.06, gx + 0.06, 0.03, 0.16, gz - 0.06, gz + 0.06, 0.01, 0.01, undefined, ironUvs, 1.0);
    // Lower pedestal sleeve
    pushBeveledBlock(ironBucket, gx - 0.05, gx + 0.05, 0.16, 0.56, gz - 0.05, gz + 0.05, 0.008, 0.008, undefined, ironUvs, 1.0);
    // Main column shaft
    pushBeveledBlock(ironBucket, gx - 0.04, gx + 0.04, 0.56, postHeight, gz - 0.04, gz + 0.04, 0.006, 0.006, undefined, ironUvs, 1.0);
    // Decorative ring collar & lantern neck cup
    pushBeveledBlock(ironBucket, gx - 0.055, gx + 0.055, 2.38, 2.45, gz - 0.055, gz + 0.055, 0.005, 0.005, undefined, ironUvs, 1.2);
    pushBeveledBlock(ironBucket, gx - 0.06, gx + 0.06, postHeight - 0.06, postHeight + 0.04, gz - 0.06, gz + 0.06, 0.012, 0.012, undefined, ironUvs, 1.2);
  }

  // Overhead portal crossbar bridging the entrance between the two lamp posts
  pushBeveledBlock(
    ironBucket,
    westRailX + 0.03,
    eastRailX - 0.03,
    2.42,
    2.5,
    topApronStartZ - 0.035,
    topApronStartZ + 0.035,
    0.004,
    0.004,
    undefined,
    ironUvs,
    0.9,
  );
  // Corner scroll knee braces & vertical sign hanger rods
  for (const sx of [westRailX + 0.16, eastRailX - 0.16]) {
    pushBeveledBlock(ironBucket, sx - 0.018, sx + 0.018, 2.18, 2.42, topApronStartZ - 0.018, topApronStartZ + 0.018, 0, 0, undefined, ironUvs, 1.2);
  }
  pushBeveledBlock(ironBucket, westRailX + 0.04, westRailX + 0.22, 2.26, 2.34, topApronStartZ - 0.016, topApronStartZ + 0.016, 0.01, 0, undefined, ironUvs, 1.2);
  pushBeveledBlock(ironBucket, eastRailX - 0.22, eastRailX - 0.04, 2.26, 2.34, topApronStartZ - 0.016, topApronStartZ + 0.016, 0.01, 0, undefined, ironUvs, 1.2);

  // 3. Sloped Inner Wall Handrails alongside the 14 steps
  for (const side of [-1, 1] as const) {
    const hx0 = side === -1 ? innerMinX + 0.05 : innerMaxX - 0.095;
    const hx1 = side === -1 ? innerMinX + 0.095 : innerMaxX - 0.05;
    const wallX0 = side === -1 ? innerMinX : innerMaxX - 0.05;
    const wallX1 = side === -1 ? innerMinX + 0.05 : innerMaxX;

    // Sloped top handrail bar parallel to stairs (+0.86m above treads)
    pushSlopedBeam(ironBucket, hx0, hx1, 0.86, bottomY + 0.86, topApronEndZ - 0.05, stepsEndZ + 0.08, 0.022);
    // Horizontal top entry flare
    pushBeveledBlock(ironBucket, hx0, hx1, 0.838, 0.882, topApronStartZ + 0.06, topApronEndZ - 0.04, 0.002, 0.002, undefined, ironUvs, 1.0);
    // Horizontal lower landing rail extension
    pushBeveledBlock(ironBucket, hx0, hx1, bottomY + 0.838, bottomY + 0.882, stepsEndZ + 0.06, stepsEndZ + 0.55, 0.002, 0.002, undefined, ironUvs, 1.0);

    // Cast wall-mount anchor brackets along the descent
    for (let b = 0; b <= 4; b++) {
      const t = b / 4;
      const bz = THREE.MathUtils.lerp(topApronEndZ + 0.1, stepsEndZ, t);
      const by = THREE.MathUtils.lerp(0.84, bottomY + 0.84, t);
      pushBeveledBlock(ironBucket, wallX0, wallX1, by - 0.08, by - 0.01, bz - 0.02, bz + 0.02, 0, 0, undefined, ironUvs, 1.2);
    }
  }

  const ironMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(ironBucket, ironUvs)),
    mats.matIron,
  );
  ironMesh.name = 'Env_SubwayIronParapet';
  ironMesh.castShadow = true;
  ironMesh.receiveShadow = true;
  mediumGroup.add(ironMesh);

  // 4. Corner Milk-Glass Entrance Globes atop the twin threshold posts
  const globeGroup = new THREE.Group();
  globeGroup.name = 'Env_SubwayCornerGlobes';
  const globeGeo = registerGeo(new THREE.IcosahedronGeometry(0.142, 1));
  for (const [gx, gz] of globePositions) {
    const globe = new THREE.Mesh(globeGeo, mats.matGlobeGlass);
    globe.position.set(gx, postHeight + 0.16, gz);
    globeGroup.add(globe);
  }
  mediumGroup.add(globeGroup);

  // 5. Glazed Ceramic Subway Tile Wainscot Band along West & East Interior Stairwell Walls
  const tileBucket: number[] = [];
  const tileUvs: number[] = [];
  const tileSteps = 10;
  for (let s = 0; s < tileSteps; s++) {
    const t0 = s / tileSteps;
    const t1 = (s + 1) / tileSteps;
    const z0 = THREE.MathUtils.lerp(topApronStartZ + 0.2, overhangEndZ, t0);
    const z1 = THREE.MathUtils.lerp(topApronStartZ + 0.2, overhangEndZ, t1);
    const yBot0 = THREE.MathUtils.lerp(-0.92, bottomY + 0.25, t0);
    const yBot1 = THREE.MathUtils.lerp(-0.92, bottomY + 0.25, t1);
    const yTop0 = THREE.MathUtils.lerp(-0.1, -1.08, t0);
    const yTop1 = THREE.MathUtils.lerp(-0.1, -1.08, t1);

    // West wall tile quad facing +X
    const wx = innerMinX + 0.008;
    pushQuad(tileBucket, [wx, yBot0, z0], [wx, yBot1, z1], [wx, yTop1, z1], [wx, yTop0, z0]);
    pushQuadUv(tileUvs, [z0 * 1.15, 0], [z1 * 1.15, 0], [z1 * 1.15, 1], [z0 * 1.15, 1]);

    // East wall tile quad facing -X
    const ex = innerMaxX - 0.008;
    pushQuad(tileBucket, [ex, yBot1, z1], [ex, yBot0, z0], [ex, yTop0, z0], [ex, yTop1, z1]);
    pushQuadUv(tileUvs, [z1 * 1.15, 0], [z0 * 1.15, 0], [z0 * 1.15, 1], [z1 * 1.15, 1]);
  }
  const tileMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(tileBucket, tileUvs)),
    mats.matTile,
  );
  tileMesh.name = 'Env_SubwayTileBand';
  tileMesh.receiveShadow = true;
  mediumGroup.add(tileMesh);

  // 6. Retro Sign Blade Backing Frame
  const signFrameBucket: number[] = [];
  pushBeveledBlock(
    signFrameBucket,
    centerX - signFrameHalfWidth,
    centerX + signFrameHalfWidth,
    2.08,
    2.39,
    topApronStartZ - 0.024,
    topApronStartZ + 0.024,
    0.005,
    0.004,
  );
  const signFrameMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(signFrameBucket)),
    mats.matSignFrame,
  );
  signFrameMesh.name = 'Env_SubwaySignFrame';
  signFrameMesh.castShadow = true;
  mediumGroup.add(signFrameMesh);
}

/**
 * SMALL: Steel stair nosings, double-sided porcelain station sign blade face,
 * pale-teal fluorescent overhang fixture & glowing tube, and standing wet step puddles.
 */
export function buildSubwaySmallDetails(
  smallGroup: THREE.Group,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
  mats: SubwayDetailMaterials,
): void {
  const {
    innerMinX,
    innerMaxX,
    centerX,
    topApronStartZ,
    topApronEndZ,
    stepCount,
    stepRun,
    stepRise,
    stepsEndZ,
    bottomY,
    overhangStartZ,
    overhangSoffitY,
    signHalfWidth,
    fluorescentWidth,
    fluorescentHousingHalfWidth,
  } = SUBWAY_LAYOUT;

  // 1. Steel Anti-Slip Stair Nosing Plates on all 14 steps
  const nosingBucket: number[] = [];
  for (let i = 0; i < stepCount; i++) {
    const z0 = topApronEndZ + i * stepRun;
    const topY = -(i + 1) * stepRise;
    pushBeveledBlock(
      nosingBucket,
      innerMinX + 0.015,
      innerMaxX - 0.015,
      topY - 0.006,
      topY + 0.007,
      z0,
      z0 + 0.048,
      0.002,
      0.002,
    );
  }
  const nosingMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(nosingBucket)),
    mats.matSteelNosing,
  );
  nosingMesh.name = 'Env_SubwayStairNosings';
  nosingMesh.receiveShadow = true;
  smallGroup.add(nosingMesh);

  // 2. Retro Porcelain Station Sign Blade (Front & Rear Enamel Plates)
  const signBucket: number[] = [];
  const signUvs: number[] = [];
  const sx0 = centerX - signHalfWidth;
  const sx1 = centerX + signHalfWidth;
  const sy0 = 2.11;
  const sy1 = 2.36;
  const fz = topApronStartZ - 0.027;
  const bz = topApronStartZ + 0.027;

  // Front face (-Z facing Evan on the street: sx1 is viewer's LEFT, sx0 is viewer's RIGHT)
  pushQuad(signBucket, [sx1, sy0, fz], [sx0, sy0, fz], [sx0, sy1, fz], [sx1, sy1, fz]);
  pushQuadUv(signUvs, [0, 0], [1, 0], [1, 1], [0, 1]);
  // Rear face (+Z visible looking back up the stairwell)
  pushQuad(signBucket, [sx0, sy0, bz], [sx1, sy0, bz], [sx1, sy1, bz], [sx0, sy1, bz]);
  pushQuadUv(signUvs, [0, 0], [1, 0], [1, 1], [0, 1]);

  const signFaceMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(signBucket, signUvs)),
    mats.matSignFace,
  );
  signFaceMesh.name = 'Env_SubwayStationSign';
  smallGroup.add(signFaceMesh);

  // 3. Overhead Fluorescent Fixture Housing & Dual Glowing Pale-Teal Tubes
  const lampZ = overhangStartZ + 0.48; // 7.93
  const lampY = overhangSoffitY - 0.036; // -0.276
  const tubeOffsetsZ = [lampZ - 0.055, lampZ + 0.055];
  const housingHalfDepth = 0.145;
  const tombstoneX = fluorescentWidth * 0.5 + 0.02;

  const housingBucket: number[] = [];
  // Upper steel reflector hood
  pushBeveledBlock(
    housingBucket,
    centerX - fluorescentHousingHalfWidth,
    centerX + fluorescentHousingHalfWidth,
    overhangSoffitY - 0.032,
    overhangSoffitY + 0.005,
    lampZ - housingHalfDepth,
    lampZ + housingHalfDepth,
    0.015,
    0.012,
  );
  // Tombstone end-caps for each tube
  for (const tz of tubeOffsetsZ) {
    for (const ex of [centerX - tombstoneX, centerX + tombstoneX]) {
      pushBeveledBlock(
        housingBucket,
        ex - 0.024,
        ex + 0.024,
        lampY - 0.024,
        overhangSoffitY - 0.025,
        tz - 0.026,
        tz + 0.026,
        0.003,
        0.003,
      );
    }
  }
  const housingMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(housingBucket)),
    mats.matFluorescentHousing,
  );
  housingMesh.name = 'Env_SubwayFluorescentHousing';
  smallGroup.add(housingMesh);

  const tubeGeo = registerGeo(new THREE.CylinderGeometry(0.018, 0.018, fluorescentWidth, 10));
  tubeGeo.rotateZ(Math.PI * 0.5);
  tubeOffsetsZ.forEach((tz, idx) => {
    const tubeMesh = new THREE.Mesh(tubeGeo, mats.matFluorescentTube);
    tubeMesh.name =
      idx === 0 ? 'Env_SubwayFluorescentTube' : 'Env_SubwayFluorescentTubeSecondary';
    tubeMesh.position.set(centerX, lampY, tz);
    smallGroup.add(tubeMesh);
  });

  // 4. Wet Concrete Step & Threshold Puddles catching the pale-teal light
  const waterBucket: number[] = [];
  const puddleScale = 1.42;
  // Top threshold sheen
  pushQuad(
    waterBucket,
    [centerX - 0.52 * puddleScale, 0.003, topApronStartZ + 0.06],
    [centerX - 0.52 * puddleScale, 0.003, topApronEndZ - 0.04],
    [centerX + 0.42 * puddleScale, 0.003, topApronEndZ - 0.04],
    [centerX + 0.42 * puddleScale, 0.003, topApronStartZ + 0.06],
  );
  // Select wet step pools descending the stairwell
  for (const stepIdx of [1, 4, 7, 10, 12]) {
    const z0 = topApronEndZ + stepIdx * stepRun + 0.055;
    const z1 = z0 + stepRun - 0.08;
    const y = -(stepIdx + 1) * stepRise + 0.003;
    const pxOff = (stepIdx % 2 === 0 ? -0.14 : 0.16) * puddleScale;
    const halfSpan = 0.42 * puddleScale;
    pushQuad(
      waterBucket,
      [centerX + pxOff - halfSpan, y, z0],
      [centerX + pxOff - halfSpan, y, z1],
      [centerX + pxOff + halfSpan, y, z1],
      [centerX + pxOff + halfSpan, y, z0],
    );
  }
  // Lower landing standing puddle catching overhead teal reflection
  pushQuad(
    waterBucket,
    [innerMinX + 0.2, bottomY + 0.003, stepsEndZ + 0.14],
    [innerMinX + 0.2, bottomY + 0.003, stepsEndZ + 1.15],
    [innerMaxX - 0.22, bottomY + 0.003, stepsEndZ + 1.15],
    [innerMaxX - 0.22, bottomY + 0.003, stepsEndZ + 0.14],
  );

  const waterMesh = new THREE.Mesh(
    registerGeo(buildGeometryFromBuckets(waterBucket)),
    mats.matStepWater,
  );
  waterMesh.name = 'Env_SubwayStepPuddles';
  waterMesh.receiveShadow = true;
  smallGroup.add(waterMesh);
}
