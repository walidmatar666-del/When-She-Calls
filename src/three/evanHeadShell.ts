import * as THREE from 'three';
import { EvanExpressionId } from './evanRigTypes';

export interface EvanHeadShellRig {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  geometries: THREE.BufferGeometry[];
  setExpression: (expressionId: EvanExpressionId) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

type Pt3 = [number, number, number];

// Planar low-poly material slots on the unified welded head mesh
const MAT_SKIN = 0;
const MAT_ORBITAL_OUTER = 1;
const MAT_ORBITAL_DEEP = 2;
const MAT_LIP = 3;
const MAT_CREASE = 4;
const MAT_NOSTRIL = 5;
const MAT_HAIR = 6;
const MAT_LIP_INNER = 7;
const MAT_MOUTH_INTERIOR = 8;
const MAT_TEETH = 9;

interface MouthVariantSpec {
  id:
    | 'closed'
    | 'quiet-exhale'
    | 'focused-squint'
    | 'tense-hesitation'
    | 'quiet-dread'
    | 'frozen-unease';
  isParted: boolean;
  jawDrops: {
    r1: number[];
    r2: number[];
    r3: number[];
    r4: [number[], number[]];
    r5: [number[], number[]];
    r6: [number[], number[]];
    r7: [number[], number[]];
  };
  includeTeeth: boolean;
  teethDropBelowUpperLip?: number;
}

const MOUTH_QUIET_EXHALE_SPEC: MouthVariantSpec = {
  id: 'quiet-exhale',
  isParted: true,
  jawDrops: {
    r1: [-0.0009, -0.0009, -0.0006, -0.0002],
    r2: [-0.0014, -0.0013, -0.0008, -0.0003],
    r3: [-0.0018, -0.0016, -0.0009, -0.0003],
    r4: [
      [-0.0024, -0.0021, -0.0011, -0.0003],
      [-0.0004, -0.0003, -0.0001, 0],
    ],
    r5: [
      [-0.0022, -0.0016, 0.0001, 0],
      [0.0, 0.0, 0.0002, 0],
    ],
    r6: [
      [0.0012, 0.0008, -0.0003, 0],
      [0.0010, 0.0009, 0.0003, 0],
    ],
    r7: [
      [0.0004, 0.0003, 0, 0],
      [0.0003, 0.0002, 0, 0],
    ],
  },
  includeTeeth: true,
  teethDropBelowUpperLip: 0.0021,
};

const MOUTH_FOCUSED_SQUINT_SPEC: MouthVariantSpec = {
  id: 'focused-squint',
  isParted: false,
  jawDrops: {
    r1: [0.0003, 0.0003, 0.0002, 0],
    r2: [0.0004, 0.0004, 0.0002, 0],
    r3: [0.0005, 0.0005, 0.0003, 0],
    r4: [
      [0.0007, 0.0007, 0.0005, 0.0002],
      [-0.0005, -0.0004, -0.0002, 0],
    ],
    r5: [
      [0.0007, 0.0008, 0.0009, 0.0004],
      [-0.0007, -0.0006, -0.0003, 0],
    ],
    r6: [
      [0.0001, 0.0002, 0.0006, 0.0003],
      [-0.0006, -0.0005, -0.0003, 0],
    ],
    r7: [
      [-0.0002, -0.0001, 0.0002, 0],
      [-0.0002, -0.0002, 0, 0],
    ],
  },
  includeTeeth: false,
};

const MOUTH_TENSE_HESITATION_SPEC: MouthVariantSpec = {
  id: 'tense-hesitation',
  isParted: true,
  jawDrops: {
    r1: [-0.0004, -0.0004, -0.0002, 0],
    r2: [-0.0006, -0.0006, -0.0003, -0.0001],
    r3: [-0.0008, -0.0007, -0.0004, -0.0001],
    r4: [
      [-0.0011, -0.0009, -0.0003, 0],
      [-0.0003, -0.0002, 0, 0],
    ],
    r5: [
      [-0.0010, -0.0007, 0.0002, 0.0001],
      [-0.0002, -0.0001, 0.0001, 0],
    ],
    r6: [
      [0.0004, 0.0002, -0.0001, 0],
      [0.0005, 0.0004, 0.0001, 0],
    ],
    r7: [
      [0.0001, 0.0001, 0, 0],
      [0.0001, 0.0001, 0, 0],
    ],
  },
  includeTeeth: true,
  teethDropBelowUpperLip: 0.0010,
};

const MOUTH_QUIET_DREAD_SPEC: MouthVariantSpec = {
  id: 'quiet-dread',
  isParted: false,
  jawDrops: {
    r1: [-0.0001, -0.0001, 0, 0],
    r2: [-0.0001, -0.0001, 0, 0],
    r3: [0, 0, -0.0002, -0.0001],
    r4: [
      [0.0007, 0.0005, -0.0008, -0.0004],
      [0.0003, 0.0002, -0.0002, 0],
    ],
    r5: [
      [0.0009, 0.0006, -0.0014, -0.0007],
      [0.0002, 0.0001, -0.0005, -0.0002],
    ],
    r6: [
      [0.0007, 0.0005, -0.0013, -0.0007],
      [0.0001, 0.0001, -0.0005, -0.0002],
    ],
    r7: [
      [0.0003, 0.0002, -0.0003, -0.0001],
      [0, 0, 0, 0],
    ],
  },
  includeTeeth: false,
};

const MOUTH_FROZEN_UNEASE_SPEC: MouthVariantSpec = {
  id: 'frozen-unease',
  isParted: true,
  jawDrops: {
    r1: [-0.0006, -0.0006, -0.0004, -0.0001],
    r2: [-0.0010, -0.0009, -0.0006, -0.0002],
    r3: [-0.0013, -0.0012, -0.0007, -0.0002],
    r4: [
      [-0.0016, -0.0013, -0.0012, -0.0004],
      [-0.0003, -0.0002, -0.0002, 0],
    ],
    r5: [
      [-0.0016, -0.0012, -0.0013, -0.0006],
      [-0.0001, -0.0001, -0.0003, -0.0001],
    ],
    r6: [
      [0.0012, 0.0009, -0.0012, -0.0006],
      [0.0008, 0.0007, -0.0003, -0.0001],
    ],
    r7: [
      [0.0005, 0.0004, -0.0003, -0.0001],
      [0.0002, 0.0002, 0, 0],
    ],
  },
  includeTeeth: true,
  teethDropBelowUpperLip: 0.0015,
};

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
 * Builds Evan's canonical Head Shell (welded 21x12 topology + sculpted mouth variants):
 * - Preserves the approved closed-mouth topology identically for expressions 01–03
 * - Refines lips, inner vermilion bevels, recessed oral pocket, and muted upper-teeth ridge
 *   for 04. Quiet Exhale (and extensible to upcoming expressions 05–08)
 */
function createWeldedHeadGeometry(variant: 'closed' | MouthVariantSpec = 'closed'): THREE.BufferGeometry {
  const rows: Pt3[][] = [
    // r=0: Throat / Skull-base rim wrapping cleanly around neck top
    [
      [0.0, 0.064, 0.042],
      [0.009, 0.064, 0.041],
      [0.018, 0.064, 0.038],
      [0.026, 0.064, 0.033],
      [0.034, 0.065, 0.024],
      [0.040, 0.066, 0.013],
      [0.044, 0.067, 0.002],
      [0.044, 0.069, -0.014],
      [0.041, 0.070, -0.030],
      [0.032, 0.071, -0.043],
      [0.018, 0.071, -0.051],
      [0.0, 0.071, -0.054],
    ],
    // r=1: Chin Underside & Jawline Rim (tapered, squared chin)
    [
      [0.0, 0.051, 0.080],
      [0.009, 0.051, 0.079],
      [0.017, 0.053, 0.075],
      [0.024, 0.057, 0.068],
      [0.033, 0.062, 0.054],
      [0.042, 0.068, 0.036],
      [0.049, 0.074, 0.017],
      [0.052, 0.080, -0.002],
      [0.047, 0.082, -0.030],
      [0.037, 0.082, -0.050],
      [0.022, 0.082, -0.061],
      [0.0, 0.082, -0.065],
    ],
    // r=2: Squared Chin Front Plane
    [
      [0.0, 0.061, 0.088],
      [0.009, 0.061, 0.087],
      [0.017, 0.063, 0.082],
      [0.024, 0.066, 0.075],
      [0.034, 0.071, 0.062],
      [0.044, 0.077, 0.045],
      [0.051, 0.083, 0.024],
      [0.055, 0.088, 0.003],
      [0.051, 0.090, -0.034],
      [0.041, 0.090, -0.058],
      [0.025, 0.090, -0.070],
      [0.0, 0.090, -0.075],
    ],
    // r=3: Mentolabial Crease
    [
      [0.0, 0.072, 0.0865],
      [0.0085, 0.072, 0.086],
      [0.016, 0.073, 0.082],
      [0.024, 0.075, 0.076],
      [0.034, 0.080, 0.066],
      [0.045, 0.085, 0.051],
      [0.053, 0.091, 0.030],
      [0.057, 0.096, 0.006],
      [0.054, 0.097, -0.037],
      [0.044, 0.097, -0.064],
      [0.027, 0.097, -0.078],
      [0.0, 0.097, -0.083],
    ],
    // r=4: Lower Lip Base
    [
      [0.0, 0.080, 0.091],
      [0.008, 0.080, 0.090],
      [0.015, 0.0805, 0.086],
      [0.023, 0.081, 0.080],
      [0.034, 0.085, 0.070],
      [0.046, 0.090, 0.056],
      [0.054, 0.096, 0.036],
      [0.059, 0.101, 0.009],
      [0.056, 0.102, -0.039],
      [0.046, 0.102, -0.068],
      [0.029, 0.102, -0.082],
      [0.0, 0.102, -0.088],
    ],
    // r=5: Lower Lip Seam Edge
    [
      [0.0, 0.0882, 0.0928],
      [0.0075, 0.0880, 0.0918],
      [0.015, 0.0870, 0.0878],
      [0.022, 0.0850, 0.0815],
      [0.034, 0.090, 0.073],
      [0.046, 0.095, 0.059],
      [0.055, 0.100, 0.040],
      [0.060, 0.105, 0.011],
      [0.058, 0.106, -0.041],
      [0.048, 0.106, -0.072],
      [0.030, 0.106, -0.086],
      [0.0, 0.106, -0.092],
    ],
    // r=6: Upper Lip Seam Edge
    [
      [0.0, 0.0902, 0.0932],
      [0.0075, 0.0900, 0.0922],
      [0.015, 0.0886, 0.0880],
      [0.022, 0.0860, 0.0818],
      [0.035, 0.094, 0.074],
      [0.047, 0.099, 0.061],
      [0.056, 0.104, 0.042],
      [0.062, 0.110, 0.013],
      [0.060, 0.111, -0.042],
      [0.050, 0.111, -0.075],
      [0.031, 0.111, -0.090],
      [0.0, 0.111, -0.096],
    ],
    // r=7: Upper Lip Top / Philtrum Groove
    [
      [0.0, 0.099, 0.0935],
      [0.007, 0.099, 0.0945],
      [0.015, 0.098, 0.089],
      [0.024, 0.097, 0.082],
      [0.036, 0.102, 0.076],
      [0.048, 0.107, 0.064],
      [0.057, 0.112, 0.046],
      [0.063, 0.117, 0.015],
      [0.062, 0.118, -0.044],
      [0.052, 0.118, -0.078],
      [0.033, 0.118, -0.094],
      [0.0, 0.118, -0.100],
    ],
    // r=8: Sub-Nasale / Nostril Underside Shadow
    [
      [0.0, 0.113, 0.101],
      [0.007, 0.1135, 0.097],
      [0.0155, 0.113, 0.095],
      [0.024, 0.114, 0.085],
      [0.036, 0.116, 0.079],
      [0.048, 0.119, 0.069],
      [0.057, 0.123, 0.054],
      [0.065, 0.126, 0.017],
      [0.065, 0.127, -0.046],
      [0.055, 0.127, -0.081],
      [0.035, 0.126, -0.097],
      [0.0, 0.125, -0.103],
    ],
    // r=9: Nose Tip Plane & Flared Nostril Wings
    [
      [0.0, 0.121, 0.1175],
      [0.0055, 0.121, 0.116],
      [0.015, 0.120, 0.1005],
      [0.024, 0.123, 0.086],
      [0.036, 0.125, 0.083],
      [0.048, 0.127, 0.077],
      [0.058, 0.130, 0.065],
      [0.066, 0.134, 0.018],
      [0.067, 0.136, -0.048],
      [0.057, 0.136, -0.084],
      [0.036, 0.135, -0.100],
      [0.0, 0.135, -0.106],
    ],
    // r=10: Lower Cheekbone Highlight & Outer Under-Eye Bag Ring
    [
      [0.0, 0.131, 0.1135],
      [0.0055, 0.131, 0.112],
      [0.0135, 0.130, 0.097],
      [0.023, 0.132, 0.085],
      [0.035, 0.132, 0.085],
      [0.047, 0.134, 0.083],
      [0.057, 0.137, 0.074],
      [0.067, 0.141, 0.020],
      [0.069, 0.143, -0.049],
      [0.059, 0.143, -0.086],
      [0.038, 0.142, -0.103],
      [0.0, 0.142, -0.109],
    ],
    // r=11: Inner Under-Eye Bag & Tear Trough Hollow
    [
      [0.0, 0.141, 0.109],
      [0.0055, 0.141, 0.1075],
      [0.0125, 0.141, 0.093],
      [0.022, 0.141, 0.081],
      [0.034, 0.140, 0.0805],
      [0.046, 0.141, 0.080],
      [0.057, 0.143, 0.079],
      [0.068, 0.147, 0.021],
      [0.070, 0.149, -0.050],
      [0.060, 0.149, -0.088],
      [0.039, 0.148, -0.105],
      [0.0, 0.148, -0.111],
    ],
    // r=12: Orbital Socket Floor
    [
      [0.0, 0.148, 0.106],
      [0.0055, 0.148, 0.1045],
      [0.012, 0.147, 0.091],
      [0.021, 0.147, 0.075],
      [0.033, 0.146, 0.074],
      [0.045, 0.147, 0.0745],
      [0.056, 0.149, 0.0825],
      [0.068, 0.153, 0.022],
      [0.071, 0.155, -0.050],
      [0.061, 0.155, -0.089],
      [0.040, 0.155, -0.106],
      [0.0, 0.155, -0.112],
    ],
    // r=13: Orbital Socket Mid
    [
      [0.0, 0.156, 0.1025],
      [0.0055, 0.156, 0.101],
      [0.012, 0.156, 0.090],
      [0.021, 0.156, 0.0745],
      [0.033, 0.156, 0.074],
      [0.045, 0.156, 0.0745],
      [0.056, 0.157, 0.083],
      [0.068, 0.160, 0.022],
      [0.071, 0.162, -0.050],
      [0.061, 0.162, -0.089],
      [0.040, 0.162, -0.106],
      [0.0, 0.162, -0.112],
    ],
    // r=14: Orbital Socket Roof
    [
      [0.0, 0.165, 0.099],
      [0.006, 0.165, 0.098],
      [0.0125, 0.165, 0.0895],
      [0.021, 0.165, 0.0755],
      [0.033, 0.165, 0.075],
      [0.045, 0.165, 0.0755],
      [0.056, 0.165, 0.083],
      [0.068, 0.168, 0.023],
      [0.071, 0.170, -0.049],
      [0.061, 0.170, -0.089],
      [0.040, 0.170, -0.106],
      [0.0, 0.170, -0.112],
    ],
    // r=15: Supraorbital Shadow Fold
    [
      [0.0, 0.173, 0.097],
      [0.007, 0.173, 0.096],
      [0.014, 0.173, 0.092],
      [0.022, 0.173, 0.086],
      [0.034, 0.173, 0.085],
      [0.046, 0.172, 0.084],
      [0.056, 0.172, 0.0835],
      [0.068, 0.175, 0.024],
      [0.071, 0.178, -0.048],
      [0.061, 0.178, -0.088],
      [0.040, 0.178, -0.105],
      [0.0, 0.178, -0.111],
    ],
    // r=16: Planar Brow Boss / Glabella Shelf
    [
      [0.0, 0.182, 0.098],
      [0.008, 0.182, 0.0975],
      [0.016, 0.182, 0.0955],
      [0.025, 0.182, 0.0935],
      [0.036, 0.181, 0.091],
      [0.047, 0.180, 0.0875],
      [0.056, 0.179, 0.083],
      [0.067, 0.183, 0.024],
      [0.071, 0.187, -0.047],
      [0.061, 0.187, -0.086],
      [0.040, 0.187, -0.103],
      [0.0, 0.187, -0.109],
    ],
    // r=17: Mid Forehead Planar Facet
    [
      [0.0, 0.200, 0.094],
      [0.008, 0.200, 0.0935],
      [0.017, 0.200, 0.092],
      [0.026, 0.200, 0.0895],
      [0.036, 0.199, 0.0855],
      [0.046, 0.198, 0.0795],
      [0.055, 0.196, 0.070],
      [0.066, 0.194, 0.023],
      [0.070, 0.196, -0.045],
      [0.060, 0.196, -0.083],
      [0.039, 0.196, -0.099],
      [0.0, 0.196, -0.105],
    ],
    // r=18: Hairline Boundary
    [
      [0.0, 0.212, 0.089],
      [0.008, 0.2135, 0.0885],
      [0.017, 0.215, 0.087],
      [0.026, 0.2155, 0.084],
      [0.036, 0.215, 0.079],
      [0.046, 0.212, 0.071],
      [0.054, 0.208, 0.058],
      [0.065, 0.202, 0.021],
      [0.069, 0.204, -0.043],
      [0.059, 0.204, -0.080],
      [0.038, 0.204, -0.095],
      [0.0, 0.204, -0.101],
    ],
    // r=19: Hairline Volume Ridge
    [
      [0.0, 0.215, 0.0935],
      [0.008, 0.2165, 0.093],
      [0.017, 0.218, 0.0915],
      [0.027, 0.2185, 0.0885],
      [0.037, 0.218, 0.083],
      [0.048, 0.215, 0.075],
      [0.057, 0.211, 0.061],
      [0.069, 0.206, 0.022],
      [0.068, 0.215, -0.040],
      [0.057, 0.215, -0.076],
      [0.037, 0.215, -0.091],
      [0.0, 0.215, -0.096],
    ],
    // r=20: Upper Parietal Hair Dome
    [
      [0.0, 0.244, 0.072],
      [0.008, 0.244, 0.0715],
      [0.016, 0.244, 0.0695],
      [0.025, 0.2435, 0.066],
      [0.034, 0.243, 0.060],
      [0.043, 0.242, 0.051],
      [0.051, 0.240, 0.038],
      [0.058, 0.237, 0.010],
      [0.057, 0.236, -0.034],
      [0.047, 0.236, -0.064],
      [0.030, 0.235, -0.077],
      [0.0, 0.235, -0.082],
    ],
  ];

  // Top crown ring before apex
  const crownRing: Pt3[] = [
    [0.0, 0.264, 0.036],
    [0.006, 0.264, 0.0355],
    [0.012, 0.264, 0.034],
    [0.018, 0.2635, 0.031],
    [0.025, 0.263, 0.027],
    [0.031, 0.262, 0.020],
    [0.037, 0.261, 0.010],
    [0.041, 0.260, -0.005],
    [0.039, 0.259, -0.024],
    [0.032, 0.259, -0.041],
    [0.020, 0.259, -0.050],
    [0.0, 0.259, -0.053],
  ];
  rows.push(crownRing);

  const mouthSpec = variant === 'closed' ? null : variant;
  if (mouthSpec) {
    const offsetRow = (rIdx: number, yOffsets: number[], zOffsets?: number[]) => {
      for (let c = 0; c < yOffsets.length; c++) {
        rows[rIdx][c] = [
          rows[rIdx][c][0],
          rows[rIdx][c][1] + yOffsets[c],
          rows[rIdx][c][2] + (zOffsets ? zOffsets[c] : 0),
        ];
      }
    };
    offsetRow(1, mouthSpec.jawDrops.r1);
    offsetRow(2, mouthSpec.jawDrops.r2);
    offsetRow(3, mouthSpec.jawDrops.r3);
    offsetRow(4, mouthSpec.jawDrops.r4[0], mouthSpec.jawDrops.r4[1]);
    offsetRow(5, mouthSpec.jawDrops.r5[0], mouthSpec.jawDrops.r5[1]);
    offsetRow(6, mouthSpec.jawDrops.r6[0], mouthSpec.jawDrops.r6[1]);
    offsetRow(7, mouthSpec.jawDrops.r7[0], mouthSpec.jawDrops.r7[1]);
  }

  const buckets: [
    number[],
    number[],
    number[],
    number[],
    number[],
    number[],
    number[],
    number[],
    number[],
    number[],
  ] = [[], [], [], [], [], [], [], [], [], []];

  const getQuadMaterial = (r: number, c: number): number => {
    if (r >= 18) return MAT_HAIR;
    if (c >= 8 && r >= 8) return MAT_HAIR;
    if (r === 8 && c === 1) return MAT_NOSTRIL;
    if (r === 5 && c <= 2) return MAT_CREASE;
    if ((r === 4 || r === 6) && c <= 2) return MAT_LIP;
    if (r >= 11 && r <= 14 && c >= 2 && c <= 4) return MAT_ORBITAL_DEEP;
    if (r === 15 && c >= 2 && c <= 4) return MAT_ORBITAL_OUTER;
    if (r === 10 && c >= 2 && c <= 4) return MAT_ORBITAL_OUTER;
    if (r >= 11 && r <= 14 && c === 5) return MAT_ORBITAL_OUTER;
    return MAT_SKIN;
  };

  const numRows = rows.length;
  const numCols = rows[0].length;

  for (let r = 0; r < numRows - 1; r++) {
    for (let c = 0; c < numCols - 1; c++) {
      // For parted mouth expressions, replace the central c=0..1 mouth seam quads
      // with sculpted inner lip bevels, recessed dark oral pocket, and optional teeth ridge.
      if (mouthSpec?.isParted && r === 5 && (c === 0 || c === 1)) {
        continue;
      }

      const a = rows[r][c];
      const b = rows[r][c + 1];
      const d = rows[r + 1][c + 1];
      const e = rows[r + 1][c];
      const matIdx = getQuadMaterial(r, c);
      const bucket = buckets[matIdx];

      pushQuad(bucket, a, b, d, e);
      pushQuad(bucket, mirrorX(b), mirrorX(a), mirrorX(e), mirrorX(d));
    }
  }

  if (mouthSpec?.isParted) {
    // Outer parted lip boundary rings (c=0 center, c=1 mid, c=2 corner pinch)
    const L: [Pt3, Pt3, Pt3] = [rows[5][0], rows[5][1], rows[5][2]];
    const U: [Pt3, Pt3, Pt3] = [rows[6][0], rows[6][1], rows[6][2]];

    // Inner vermilion bevel rings giving upper overhang & lower shelf thickness
    const Li: [Pt3, Pt3, Pt3] = [
      [0.0, L[0][1] + 0.0005, L[0][2] - 0.0018],
      [0.0072, L[1][1] + 0.0004, L[1][2] - 0.0017],
      [0.0145, L[2][1] + 0.0002, L[2][2] - 0.0010],
    ];
    const Ui: [Pt3, Pt3, Pt3] = [
      [0.0, U[0][1] - 0.0006, U[0][2] - 0.0020],
      [0.0072, U[1][1] - 0.0005, U[1][2] - 0.0019],
      [0.0145, U[2][1] - 0.0002, U[2][2] - 0.0010],
    ];

    // Recessed oral pocket back wall (c=0, c=1)
    const Pbot: [Pt3, Pt3] = [
      [0.0, Li[0][1] + 0.0003, 0.0856],
      [0.0068, Li[1][1] + 0.0003, 0.0852],
    ];
    const Ptop: [Pt3, Pt3] = [
      [0.0, Ui[0][1] - 0.0003, 0.0856],
      [0.0068, Ui[1][1] - 0.0003, 0.0852],
    ];

    const lipInnerBucket = buckets[MAT_LIP_INNER];
    const pocketBucket = buckets[MAT_MOUTH_INTERIOR];

    // Inner vermilion bevels (c=0 and c=1)
    for (let i = 0; i < 2; i++) {
      pushMirroredQuad(lipInnerBucket, L[i], L[i + 1], Li[i + 1], Li[i]);
      pushMirroredQuad(lipInnerBucket, Ui[i], Ui[i + 1], U[i + 1], U[i]);
    }
    // Shaded inner lip corner cap (c=2)
    pushMirroredQuad(lipInnerBucket, L[2], U[2], Ui[2], Li[2]);

    // Recessed dark oral cavity walls (c=0)
    pushMirroredQuad(pocketBucket, Li[0], Li[1], Pbot[1], Pbot[0]);
    pushMirroredQuad(pocketBucket, Ptop[0], Ptop[1], Ui[1], Ui[0]);
    pushMirroredQuad(pocketBucket, Pbot[0], Pbot[1], Ptop[1], Ptop[0]);

    // Tapered oral pocket closure into corner pinch (c=1 -> c=2)
    pushMirroredTri(pocketBucket, Li[1], Li[2], Pbot[1]);
    pushMirroredTri(pocketBucket, Ptop[1], Ui[2], Ui[1]);
    pushMirroredQuad(pocketBucket, Pbot[1], Li[2], Ui[2], Ptop[1]);

    // Subtle muted upper-teeth ridge recessed behind the upper inner lip rim
    if (mouthSpec.includeTeeth) {
      const teethBucket = buckets[MAT_TEETH];
      const topY = Ui[0][1] + 0.0006;
      const dropBelow = mouthSpec.teethDropBelowUpperLip ?? 0.0020;
      const teethStations: Array<{
        x: number;
        botY: number;
        zFront: number;
        zBack: number;
      }> = [
        { x: 0.0, botY: Ui[0][1] - dropBelow, zFront: 0.0897, zBack: 0.0879 },
        { x: 0.0046, botY: Ui[0][1] - dropBelow + 0.0001, zFront: 0.0892, zBack: 0.0874 },
        { x: 0.0090, botY: Ui[1][1] - dropBelow + 0.0002, zFront: 0.0881, zBack: 0.0865 },
      ];

      for (let i = 0; i < teethStations.length - 1; i++) {
        const s0 = teethStations[i];
        const s1 = teethStations[i + 1];
        const bF0: Pt3 = [s0.x, s0.botY, s0.zFront];
        const bF1: Pt3 = [s1.x, s1.botY, s1.zFront];
        const tF1: Pt3 = [s1.x, topY, s1.zFront - 0.0003];
        const tF0: Pt3 = [s0.x, topY, s0.zFront - 0.0003];
        const bB0: Pt3 = [s0.x, s0.botY + 0.0002, s0.zBack];
        const bB1: Pt3 = [s1.x, s1.botY + 0.0002, s1.zBack];

        // Front teeth arch face + subtle lower incisor bevel
        pushMirroredQuad(teethBucket, bF0, bF1, tF1, tF0);
        pushMirroredQuad(teethBucket, bB0, bB1, bF1, bF0);
      }

      // Outer lateral tooth end cap
      const sLast = teethStations[teethStations.length - 1];
      pushMirroredQuad(
        teethBucket,
        [sLast.x, sLast.botY, sLast.zFront],
        [sLast.x, sLast.botY + 0.0002, sLast.zBack],
        [sLast.x, topY, sLast.zBack],
        [sLast.x, topY, sLast.zFront - 0.0003],
      );
    }
  }

  const crownApex: Pt3 = [0.0, 0.277, -0.008];
  const topRing = rows[numRows - 1];
  for (let c = 0; c < numCols - 1; c++) {
    const a = topRing[c];
    const b = topRing[c + 1];
    pushTri(buckets[MAT_HAIR], a, b, crownApex);
    pushTri(buckets[MAT_HAIR], mirrorX(b), mirrorX(a), crownApex);
  }

  const throatCenter: Pt3 = [0.0, 0.067, -0.004];
  const bottomRing = rows[0];
  for (let c = 0; c < numCols - 1; c++) {
    const a = bottomRing[c];
    const b = bottomRing[c + 1];
    pushTri(buckets[MAT_SKIN], b, a, throatCenter);
    pushTri(buckets[MAT_SKIN], mirrorX(a), mirrorX(b), throatCenter);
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

function createEarsGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];

  const attachTop: Pt3 = [0.059, 0.168, 0.004];
  const attachMid: Pt3 = [0.060, 0.143, 0.005];
  const attachBot: Pt3 = [0.056, 0.121, 0.007];

  const helixTop: Pt3 = [0.076, 0.171, -0.010];
  const helixMid: Pt3 = [0.078, 0.145, -0.015];
  const lobeBot: Pt3 = [0.069, 0.120, -0.007];

  const backTop: Pt3 = [0.068, 0.167, -0.018];
  const backMid: Pt3 = [0.069, 0.143, -0.022];
  const backBot: Pt3 = [0.062, 0.122, -0.014];

  const addEar = (flip: boolean) => {
    const t = (p: Pt3) => (flip ? mirrorX(p) : p);
    const q = (a: Pt3, b: Pt3, c: Pt3, d: Pt3) => {
      if (flip) {
        pushQuad(positions, t(b), t(a), t(d), t(c));
      } else {
        pushQuad(positions, t(a), t(b), t(c), t(d));
      }
    };
    const tri = (a: Pt3, b: Pt3, c: Pt3) => {
      if (flip) {
        pushTri(positions, t(b), t(a), t(c));
      } else {
        pushTri(positions, t(a), t(b), t(c));
      }
    };

    q(attachMid, helixMid, helixTop, attachTop);
    q(attachBot, lobeBot, helixMid, attachMid);
    q(helixMid, backMid, backTop, helixTop);
    q(lobeBot, backBot, backMid, helixMid);
    q(backMid, attachMid, attachTop, backTop);
    q(backBot, attachBot, attachMid, backMid);
    tri(attachTop, helixTop, backTop);
    tri(lobeBot, attachBot, backBot);
  };

  addEar(false);
  addEar(true);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

function createNeckGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(0.042, 0.050, 0.104, 10, 1);
  geom.translate(0, 0.036, -0.004);
  const nonIndexed = geom.toNonIndexed();
  geom.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

export function createEvanHeadShell(): EvanHeadShellRig {
  const group = new THREE.Group();
  group.name = 'Evan_HeadShell';

  const skinMat = new THREE.MeshStandardMaterial({
    name: 'Evan_Skin_Mat',
    color: new THREE.Color('#c7ab91'),
    roughness: 0.78,
    metalness: 0.02,
    flatShading: true,
  });

  const orbitalOuterMat = new THREE.MeshStandardMaterial({
    name: 'Evan_EyeBagOuter_Mat',
    color: new THREE.Color('#af8f77'),
    roughness: 0.84,
    metalness: 0.01,
    flatShading: true,
  });

  const orbitalDeepMat = new THREE.MeshStandardMaterial({
    name: 'Evan_EyeBagDeep_Mat',
    color: new THREE.Color('#95745e'),
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
  });

  const lipMat = new THREE.MeshStandardMaterial({
    name: 'Evan_Lip_Mat',
    color: new THREE.Color('#b49079'),
    roughness: 0.72,
    metalness: 0.02,
    flatShading: true,
  });

  const lipInnerMat = new THREE.MeshStandardMaterial({
    name: 'Evan_LipInnerBevel_Mat',
    color: new THREE.Color('#9c7763'),
    roughness: 0.78,
    metalness: 0.01,
    flatShading: true,
  });

  const creaseMat = new THREE.MeshStandardMaterial({
    name: 'Evan_MouthCrease_Mat',
    color: new THREE.Color('#583d33'),
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
  });

  const nostrilMat = new THREE.MeshStandardMaterial({
    name: 'Evan_NostrilShadow_Mat',
    color: new THREE.Color('#775948'),
    roughness: 0.90,
    metalness: 0.0,
    flatShading: true,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    name: 'Evan_Hair_Mat',
    color: new THREE.Color('#3a291f'),
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });

  const mouthInteriorMat = new THREE.MeshStandardMaterial({
    name: 'Evan_MouthInterior_Mat',
    color: new THREE.Color('#211311'),
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });

  const teethMat = new THREE.MeshStandardMaterial({
    name: 'Evan_UpperTeeth_Mat',
    color: new THREE.Color('#c5bcb0'),
    roughness: 0.54,
    metalness: 0.02,
    flatShading: true,
  });

  const neckMat = new THREE.MeshStandardMaterial({
    name: 'Evan_Neck_Mat',
    color: new THREE.Color('#bfa288'),
    roughness: 0.82,
    metalness: 0.02,
    flatShading: true,
  });

  const headGeoClosed = createWeldedHeadGeometry('closed');
  const headGeoQuietExhale = createWeldedHeadGeometry(MOUTH_QUIET_EXHALE_SPEC);
  const headGeoFocusedSquint = createWeldedHeadGeometry(MOUTH_FOCUSED_SQUINT_SPEC);
  const headGeoTenseHesitation = createWeldedHeadGeometry(MOUTH_TENSE_HESITATION_SPEC);
  const headGeoQuietDread = createWeldedHeadGeometry(MOUTH_QUIET_DREAD_SPEC);
  const headGeoFrozenUnease = createWeldedHeadGeometry(MOUTH_FROZEN_UNEASE_SPEC);
  const earsGeo = createEarsGeometry();
  const neckGeo = createNeckGeometry();

  const headMaterials = [
    skinMat,
    orbitalOuterMat,
    orbitalDeepMat,
    lipMat,
    creaseMat,
    nostrilMat,
    hairMat,
    lipInnerMat,
    mouthInteriorMat,
    teethMat,
  ];
  const headMesh = new THREE.Mesh(headGeoClosed, headMaterials);
  headMesh.name = 'Evan_WeldedCraniumFace';

  const earsMesh = new THREE.Mesh(earsGeo, skinMat);
  earsMesh.name = 'Evan_Ears';

  const neckMesh = new THREE.Mesh(neckGeo, neckMat);
  neckMesh.name = 'Evan_Neck';

  for (const mesh of [headMesh, earsMesh, neckMesh]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const allMaterials = [
    skinMat,
    orbitalOuterMat,
    orbitalDeepMat,
    lipMat,
    lipInnerMat,
    creaseMat,
    nostrilMat,
    hairMat,
    mouthInteriorMat,
    teethMat,
    neckMat,
  ];
  const allGeometries = [
    headGeoClosed,
    headGeoQuietExhale,
    headGeoFocusedSquint,
    headGeoTenseHesitation,
    headGeoQuietDread,
    headGeoFrozenUnease,
    earsGeo,
    neckGeo,
  ];

  let activeMouthVariant:
    | 'closed'
    | 'quiet-exhale'
    | 'focused-squint'
    | 'tense-hesitation'
    | 'quiet-dread'
    | 'frozen-unease' = 'closed';

  return {
    group,
    materials: allMaterials,
    geometries: allGeometries,
    setExpression: (expressionId: EvanExpressionId) => {
      const nextVariant:
        | 'closed'
        | 'quiet-exhale'
        | 'focused-squint'
        | 'tense-hesitation'
        | 'quiet-dread'
        | 'frozen-unease' =
        expressionId === 'quiet-exhale'
          ? 'quiet-exhale'
          : expressionId === 'focused-squint'
            ? 'focused-squint'
            : expressionId === 'tense-hesitation'
              ? 'tense-hesitation'
              : expressionId === 'quiet-dread'
                ? 'quiet-dread'
                : expressionId === 'frozen-unease'
                  ? 'frozen-unease'
                  : 'closed';
      if (nextVariant === activeMouthVariant) return;
      activeMouthVariant = nextVariant;
      headMesh.geometry =
        nextVariant === 'quiet-exhale'
          ? headGeoQuietExhale
          : nextVariant === 'focused-squint'
            ? headGeoFocusedSquint
            : nextVariant === 'tense-hesitation'
              ? headGeoTenseHesitation
              : nextVariant === 'quiet-dread'
                ? headGeoQuietDread
                : nextVariant === 'frozen-unease'
                  ? headGeoFrozenUnease
                  : headGeoClosed;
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
