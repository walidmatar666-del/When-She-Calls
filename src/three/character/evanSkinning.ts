import * as THREE from 'three';

export type BoneWeightPair = [boneIndex: number, weight: number];

export interface SkinPieceSpec {
  geometry: THREE.BufferGeometry;
  bindLocalMatrix?: THREE.Matrix4;
  weightFn: (
    localPos: THREE.Vector3,
    worldRestPos: THREE.Vector3,
    outWeights: BoneWeightPair[],
  ) => void;
  /** Optional mapping from piece group.materialIndex -> output mesh material index */
  materialIndexMap?: number[];
}

export interface BoneIndexLookup {
  hips: number;
  spine: number;
  chest: number;
  neck: number;
  head: number;
  backpackAnchor: number;
  leftShoulder: number;
  leftUpperArm: number;
  leftForearm: number;
  leftHand: number;
  rightShoulder: number;
  rightUpperArm: number;
  rightForearm: number;
  rightHand: number;
  leftUpperLeg: number;
  leftLowerLeg: number;
  leftFoot: number;
  leftToe: number;
  rightUpperLeg: number;
  rightLowerLeg: number;
  rightFoot: number;
  rightToe: number;
  fingers: {
    left: {
      thumb1: number;
      thumb2: number;
      index1: number;
      index2: number;
      middle1: number;
      middle2: number;
      ring1: number;
      ring2: number;
      pinky1: number;
      pinky2: number;
    };
    right: {
      thumb1: number;
      thumb2: number;
      index1: number;
      index2: number;
      middle1: number;
      middle2: number;
      ring1: number;
      ring2: number;
      pinky1: number;
      pinky2: number;
    };
  };
}

export function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-8) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function getBoneIndexLookup(skeleton: THREE.Skeleton): BoneIndexLookup {
  const byName = new Map<string, number>();
  skeleton.bones.forEach((b, idx) => byName.set(b.name, idx));
  const req = (name: string): number => {
    const idx = byName.get(name);
    if (idx === undefined) {
      throw new Error(`Evan skeleton missing required bone: ${name}`);
    }
    return idx;
  };
  const fingerSet = (side: 'Left' | 'Right') => ({
    thumb1: req(`Evan_${side}Thumb1`),
    thumb2: req(`Evan_${side}Thumb2`),
    index1: req(`Evan_${side}Index1`),
    index2: req(`Evan_${side}Index2`),
    middle1: req(`Evan_${side}Middle1`),
    middle2: req(`Evan_${side}Middle2`),
    ring1: req(`Evan_${side}Ring1`),
    ring2: req(`Evan_${side}Ring2`),
    pinky1: req(`Evan_${side}Pinky1`),
    pinky2: req(`Evan_${side}Pinky2`),
  });

  return {
    hips: req('Evan_Hips'),
    spine: req('Evan_Spine'),
    chest: req('Evan_Chest'),
    neck: req('Evan_Neck'),
    head: req('Evan_Head'),
    backpackAnchor: req('Evan_BackpackAnchor'),
    leftShoulder: req('Evan_LeftShoulder'),
    leftUpperArm: req('Evan_LeftUpperArm'),
    leftForearm: req('Evan_LeftForearm'),
    leftHand: req('Evan_LeftHand'),
    rightShoulder: req('Evan_RightShoulder'),
    rightUpperArm: req('Evan_RightUpperArm'),
    rightForearm: req('Evan_RightForearm'),
    rightHand: req('Evan_RightHand'),
    leftUpperLeg: req('Evan_LeftUpperLeg'),
    leftLowerLeg: req('Evan_LeftLowerLeg'),
    leftFoot: req('Evan_LeftFoot'),
    leftToe: req('Evan_LeftToe'),
    rightUpperLeg: req('Evan_RightUpperLeg'),
    rightLowerLeg: req('Evan_RightLowerLeg'),
    rightFoot: req('Evan_RightFoot'),
    rightToe: req('Evan_RightToe'),
    fingers: {
      left: fingerSet('Left'),
      right: fingerSet('Right'),
    },
  };
}

function normalizeFourWeights(
  pairs: BoneWeightPair[],
  outIdx: [number, number, number, number],
  outW: [number, number, number, number],
): void {
  // Collapse duplicate bone indices first
  const collapsed: BoneWeightPair[] = [];
  for (let i = 0; i < pairs.length; i++) {
    const [bIdx, w] = pairs[i];
    if (w <= 1e-6) continue;
    const existing = collapsed.find((p) => p[0] === bIdx);
    if (existing) {
      existing[1] += w;
    } else {
      collapsed.push([bIdx, w]);
    }
  }

  collapsed.sort((a, b) => b[1] - a[1]);
  if (collapsed.length > 4) collapsed.length = 4;

  let sum = 0;
  for (let i = 0; i < collapsed.length; i++) {
    sum += collapsed[i][1];
  }

  if (sum <= 1e-6) {
    outIdx[0] = 0;
    outIdx[1] = 0;
    outIdx[2] = 0;
    outIdx[3] = 0;
    outW[0] = 1;
    outW[1] = 0;
    outW[2] = 0;
    outW[3] = 0;
    return;
  }

  const invSum = 1 / sum;
  for (let i = 0; i < 4; i++) {
    if (i < collapsed.length) {
      outIdx[i] = collapsed[i][0];
      outW[i] = collapsed[i][1] * invSum;
    } else {
      outIdx[i] = 0;
      outW[i] = 0;
    }
  }
}

interface MaterialBucket {
  positions: number[];
  normals: number[];
  skinIndices: number[];
  skinWeights: number[];
}

const _identityMat = new THREE.Matrix4();
const _localPos = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _normalMat = new THREE.Matrix3();
const _bindIdentity = new THREE.Matrix4();

/**
 * Merges one or more procedural geometry pieces into a single contiguous multi-material
 * `THREE.SkinnedMesh` baked in A-Pose root coordinates and bound to `skeleton`.
 */
export function buildWeightedSkinnedMesh(params: {
  name: string;
  skeleton: THREE.Skeleton;
  materials: THREE.Material | THREE.Material[];
  pieces: SkinPieceSpec[];
}): THREE.SkinnedMesh {
  const { name, skeleton, materials, pieces } = params;
  const buckets = new Map<number, MaterialBucket>();
  const getBucket = (matIdx: number): MaterialBucket => {
    let b = buckets.get(matIdx);
    if (!b) {
      b = { positions: [], normals: [], skinIndices: [], skinWeights: [] };
      buckets.set(matIdx, b);
    }
    return b;
  };

  const scratchPairs: BoneWeightPair[] = [];
  const outIdx: [number, number, number, number] = [0, 0, 0, 0];
  const outW: [number, number, number, number] = [1, 0, 0, 0];

  for (const piece of pieces) {
    const src = piece.geometry;
    const posAttr = src.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = src.getAttribute('normal') as THREE.BufferAttribute | undefined;
    const indexAttr = src.getIndex();
    const bindMat = piece.bindLocalMatrix ?? _identityMat;
    _normalMat.getNormalMatrix(bindMat);

    const groups =
      src.groups.length > 0
        ? src.groups
        : [
            {
              start: 0,
              count: indexAttr ? indexAttr.count : posAttr.count,
              materialIndex: 0,
            },
          ];

    for (const grp of groups) {
      const rawMatIdx = grp.materialIndex ?? 0;
      const outMatIdx = piece.materialIndexMap ? (piece.materialIndexMap[rawMatIdx] ?? rawMatIdx) : rawMatIdx;
      const bucket = getBucket(outMatIdx);
      const end = grp.start + grp.count;

      for (let cursor = grp.start; cursor < end; cursor++) {
        const vIdx = indexAttr ? indexAttr.getX(cursor) : cursor;
        _localPos.fromBufferAttribute(posAttr, vIdx);
        _worldPos.copy(_localPos).applyMatrix4(bindMat);

        if (normAttr) {
          _normal.fromBufferAttribute(normAttr, vIdx).applyMatrix3(_normalMat).normalize();
        } else {
          _normal.set(0, 1, 0);
        }

        scratchPairs.length = 0;
        piece.weightFn(_localPos, _worldPos, scratchPairs);
        normalizeFourWeights(scratchPairs, outIdx, outW);

        bucket.positions.push(_worldPos.x, _worldPos.y, _worldPos.z);
        bucket.normals.push(_normal.x, _normal.y, _normal.z);
        bucket.skinIndices.push(outIdx[0], outIdx[1], outIdx[2], outIdx[3]);
        bucket.skinWeights.push(outW[0], outW[1], outW[2], outW[3]);
      }
    }
  }

  const sortedMatIndices = Array.from(buckets.keys()).sort((a, b) => a - b);
  let totalVerts = 0;
  for (const mIdx of sortedMatIndices) {
    totalVerts += buckets.get(mIdx)!.positions.length / 3;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);

  const geom = new THREE.BufferGeometry();
  let vCursor = 0;
  for (const mIdx of sortedMatIndices) {
    const b = buckets.get(mIdx)!;
    const count = b.positions.length / 3;
    if (count === 0) continue;
    positions.set(b.positions, vCursor * 3);
    normals.set(b.normals, vCursor * 3);
    skinIndices.set(b.skinIndices, vCursor * 4);
    skinWeights.set(b.skinWeights, vCursor * 4);
    geom.addGroup(vCursor, count, mIdx);
    vCursor += count;
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  const mesh = new THREE.SkinnedMesh(geom, materials);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.bind(skeleton, _bindIdentity);
  return mesh;
}

/**
 * Applies uniform or graded bone skin weights directly onto an existing BufferGeometry
 * (useful for morph-ready head variants or single-bone cranial meshes).
 */
export function applySkinAttributesToGeometry(
  geometry: THREE.BufferGeometry,
  bindOffsetY: number,
  weightFn: (worldPos: THREE.Vector3, outWeights: BoneWeightPair[]) => void,
): void {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const count = posAttr.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const scratchPairs: BoneWeightPair[] = [];
  const outIdx: [number, number, number, number] = [0, 0, 0, 0];
  const outW: [number, number, number, number] = [1, 0, 0, 0];
  const wp = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    wp.fromBufferAttribute(posAttr, i);
    wp.y += bindOffsetY;
    scratchPairs.length = 0;
    weightFn(wp, scratchPairs);
    normalizeFourWeights(scratchPairs, outIdx, outW);
    skinIndices[i * 4] = outIdx[0];
    skinIndices[i * 4 + 1] = outIdx[1];
    skinIndices[i * 4 + 2] = outIdx[2];
    skinIndices[i * 4 + 3] = outIdx[3];
    skinWeights[i * 4] = outW[0];
    skinWeights[i * 4 + 1] = outW[1];
    skinWeights[i * 4 + 2] = outW[2];
    skinWeights[i * 4 + 3] = outW[3];
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}
