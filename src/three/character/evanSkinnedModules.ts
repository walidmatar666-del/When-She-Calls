import * as THREE from 'three';
import { EvanArmsHandsRig } from './evanArmsHands';
import { EvanBackpackFlashlightRig } from './evanBackpackFlashlight';
import {
  EvanExpressionId,
  getExpressionFacialControls,
} from '../types';
import { EvanHeadShellRig, HeadShellFacialWeights } from './evanHeadShell';
import { EvanHoodRig } from './evanHood';
import { EvanLegsBootsRig } from './evanLegsBoots';
import {
  applySkinAttributesToGeometry,
  BoneIndexLookup,
  BoneWeightPair,
  buildWeightedSkinnedMesh,
  getBoneIndexLookup,
  SkinPieceSpec,
  smoothstep,
} from './evanSkinning';
import { EvanTorsoRig } from './evanTorso';

export const EVAN_BIND_PELVIS_Y = 1.375;

const _bindOffsetMat = new THREE.Matrix4().makeTranslation(0, EVAN_BIND_PELVIS_Y, 0);

export interface SkinnedHeadShellHandles {
  group: THREE.Group;
  headMesh: THREE.SkinnedMesh;
  earsMesh: THREE.SkinnedMesh;
  neckMesh: THREE.SkinnedMesh;
  setExpression: (expressionId: EvanExpressionId) => void;
  setFacialControls: (weights: HeadShellFacialWeights) => void;
  dispose: () => void;
}

export function createSkinnedHeadShellMeshes(
  source: EvanHeadShellRig,
  skeleton: THREE.Skeleton,
): SkinnedHeadShellHandles {
  const b = getBoneIndexLookup(skeleton);
  const srcHeadMesh = source.group.getObjectByName('Evan_WeldedCraniumFace') as THREE.Mesh;
  const srcEarsMesh = source.group.getObjectByName('Evan_Ears') as THREE.Mesh;
  const srcNeckMesh = source.group.getObjectByName('Evan_Neck') as THREE.Mesh;

  const skinnedHeadGeo = source.headGeometry.clone();
  skinnedHeadGeo.translate(0, EVAN_BIND_PELVIS_Y, 0);
  // Relative morph deltas are invariant to uniform base translation, preserve flag and names explicitly
  skinnedHeadGeo.morphTargetsRelative = true;
  applySkinAttributesToGeometry(skinnedHeadGeo, 0, (_wp, out) => {
    out.push([b.head, 1.0]);
  });
  skinnedHeadGeo.computeBoundingBox();
  skinnedHeadGeo.computeBoundingSphere();

  const headMesh = new THREE.SkinnedMesh(skinnedHeadGeo, srcHeadMesh.material);
  headMesh.name = 'Evan_WeldedCraniumFace_Skinned';
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headMesh.frustumCulled = false;
  headMesh.bind(skeleton, new THREE.Matrix4());
  headMesh.updateMorphTargets();

  const earsMesh = buildWeightedSkinnedMesh({
    name: 'Evan_Ears_Skinned',
    skeleton,
    materials: srcEarsMesh.material,
    pieces: [
      {
        geometry: source.earsGeometry,
        bindLocalMatrix: _bindOffsetMat,
        weightFn: (_lp, _wp, out) => {
          out.push([b.head, 1.0]);
        },
      },
    ],
  });

  const neckMesh = buildWeightedSkinnedMesh({
    name: 'Evan_Neck_Skinned',
    skeleton,
    materials: srcNeckMesh.material,
    pieces: [
      {
        geometry: source.neckGeometry,
        bindLocalMatrix: _bindOffsetMat,
        weightFn: (_lp, wp, out) => {
          const y = wp.y;
          if (y <= 1.375) {
            const wNeck = 0.25 + 0.75 * smoothstep(1.335, 1.375, y);
            out.push([b.neck, wNeck], [b.chest, 1 - wNeck]);
          } else {
            const wHead = smoothstep(1.375, 1.448, y);
            out.push([b.head, wHead], [b.neck, 1 - wHead]);
          }
        },
      },
    ],
  });

  const group = new THREE.Group();
  group.name = 'Evan_HeadShellSkinnedGroup';
  group.add(headMesh, earsMesh, neckMesh);

  const applyMouthWeights = (weights: HeadShellFacialWeights) => {
    const influences = headMesh.morphTargetInfluences;
    if (!influences) return;
    influences[0] = THREE.MathUtils.clamp(weights.mouthOpen, 0, 1);
    influences[1] = THREE.MathUtils.clamp(weights.mouthFrown, 0, 1);
    influences[2] = THREE.MathUtils.clamp(weights.mouthPress, 0, 1);
  };

  return {
    group,
    headMesh,
    earsMesh,
    neckMesh,
    setExpression: (expressionId: EvanExpressionId) => {
      applyMouthWeights(getExpressionFacialControls(expressionId));
    },
    setFacialControls: (weights: HeadShellFacialWeights) => {
      applyMouthWeights(weights);
    },
    dispose: () => {
      skinnedHeadGeo.dispose();
      earsMesh.geometry.dispose();
      neckMesh.geometry.dispose();
    },
  };
}

export function createSkinnedHoodMesh(
  source: EvanHoodRig,
  skeleton: THREE.Skeleton,
): THREE.SkinnedMesh {
  const b = getBoneIndexLookup(skeleton);
  return buildWeightedSkinnedMesh({
    name: 'Evan_Hood_Skinned',
    skeleton,
    materials: source.materials,
    pieces: [
      {
        geometry: source.geometries[0],
        bindLocalMatrix: _bindOffsetMat,
        weightFn: (_lp, wp, out) => {
          const y = wp.y;
          if (y <= 1.398) {
            const tNeck = smoothstep(1.365, 1.398, y);
            const wChest = 0.45 * (1 - tNeck);
            const wNeck = 1 - wChest;
            out.push([b.neck, wNeck], [b.chest, wChest]);
          } else if (y < 1.455) {
            const tHead = smoothstep(1.398, 1.455, y);
            out.push([b.head, tHead], [b.neck, 1 - tHead]);
          } else {
            out.push([b.head, 1.0]);
          }
        },
      },
    ],
  });
}

export function createSkinnedTorsoMesh(
  source: EvanTorsoRig,
  skeleton: THREE.Skeleton,
): THREE.SkinnedMesh {
  const b = getBoneIndexLookup(skeleton);
  return buildWeightedSkinnedMesh({
    name: 'Evan_TorsoHoodie_Skinned',
    skeleton,
    materials: source.materials,
    pieces: [
      {
        geometry: source.geometries[0],
        bindLocalMatrix: _bindOffsetMat,
        weightFn: (_lp, wp, out) => {
          const y = wp.y;
          const ax = Math.abs(wp.x);

          // Waistband hem transition into pelvis/hips + smooth lumbar spine -> chest gradient
          const wHips = y < 0.915 ? 0.38 * (1 - smoothstep(0.835, 0.915, y)) : 0;
          const tChest = smoothstep(0.950, 1.195, y);
          const tNeck = y > 1.320 ? 0.56 * smoothstep(1.320, 1.401, y) : 0;

          // Subtle deltoid shoulder cap pull on outer upper armholes
          let wShoulder = 0;
          if (ax > 0.125 && y > 1.200 && y < 1.345) {
            wShoulder =
              0.30 *
              smoothstep(0.125, 0.194, ax) *
              smoothstep(1.200, 1.265, y) *
              (1 - smoothstep(1.315, 1.348, y));
          }

          const remTorso = Math.max(0, 1 - wHips - tNeck - wShoulder);
          const wChest = remTorso * tChest;
          const wSpine = remTorso * (1 - tChest);

          if (wHips > 0) out.push([b.hips, wHips]);
          if (wSpine > 0) out.push([b.spine, wSpine]);
          if (wChest > 0) out.push([b.chest, wChest]);
          if (tNeck > 0) out.push([b.neck, tNeck]);
          if (wShoulder > 0) {
            out.push([wp.x >= 0 ? b.leftShoulder : b.rightShoulder, wShoulder]);
          }
        },
      },
    ],
  });
}

function buildArmSideSkinnedMesh(
  side: 'Left' | 'Right',
  source: EvanArmsHandsRig,
  skeleton: THREE.Skeleton,
  b: BoneIndexLookup,
): THREE.SkinnedMesh {
  const boneSide = side === 'Left' ? b.fingers.left : b.fingers.right;
  const shoulderBone = side === 'Left' ? b.leftShoulder : b.rightShoulder;
  const upperArmBone = side === 'Left' ? b.leftUpperArm : b.rightUpperArm;
  const forearmBone = side === 'Left' ? b.leftForearm : b.rightForearm;
  const handBone = side === 'Left' ? b.leftHand : b.rightHand;

  const pieces: SkinPieceSpec[] = [];
  const pushMeshPiece = (
    objName: string,
    matMap: number[] | undefined,
    weightFn: (lp: THREE.Vector3, wp: THREE.Vector3, out: BoneWeightPair[]) => void,
  ) => {
    const mesh = source.group.getObjectByName(objName) as THREE.Mesh | undefined;
    if (!mesh) {
      throw new Error(`Missing source arm mesh ${objName}`);
    }
    pieces.push({
      geometry: mesh.geometry,
      bindLocalMatrix: mesh.matrixWorld.clone(),
      materialIndexMap: matMap,
      weightFn,
    });
  };

  // Upper arm sleeve (y: +0.048 shoulder cap .. -0.268 elbow overlap)
  pushMeshPiece(`Evan_${side}UpperArmSleeve`, undefined, (lp, _wp, out) => {
    const y = lp.y;
    if (y > -0.025) {
      const wChest = 0.22 * smoothstep(0.014, 0.048, y);
      const wShoulder = 0.36 * smoothstep(-0.025, 0.036, y) * (1 - wChest);
      const wUpper = Math.max(0, 1 - wChest - wShoulder);
      out.push([upperArmBone, wUpper], [shoulderBone, wShoulder], [b.chest, wChest]);
    } else if (y < -0.215) {
      const tElb = 0.72 * smoothstep(-0.215, -0.268, y);
      out.push([upperArmBone, 1 - tElb], [forearmBone, tElb]);
    } else {
      out.push([upperArmBone, 1.0]);
    }
  });

  // Forearm sleeve & ribbed cuff (y: +0.028 elbow .. -0.234 wrist)
  pushMeshPiece(`Evan_${side}ForearmSleeve`, undefined, (lp, _wp, out) => {
    const y = lp.y;
    if (y > -0.035) {
      const wUp = 0.65 * smoothstep(-0.035, 0.028, y);
      out.push([forearmBone, 1 - wUp], [upperArmBone, wUp]);
    } else if (y < -0.195) {
      const wHand = 0.72 * smoothstep(-0.195, -0.234, y);
      out.push([forearmBone, 1 - wHand], [handBone, wHand]);
    } else {
      out.push([forearmBone, 1.0]);
    }
  });

  // Palm (materials 0,1 -> 3,4; y: +0.004 wrist .. -0.072 knuckles)
  pushMeshPiece(`Evan_${side}Palm`, [3, 4], (lp, _wp, out) => {
    if (lp.y > -0.014) {
      const wFore = 0.45 * smoothstep(-0.014, 0.004, lp.y);
      out.push([handBone, 1 - wFore], [forearmBone, wFore]);
    } else {
      out.push([handBone, 1.0]);
    }
  });

  // 4 fingers (Index, Middle, Ring, Pinky)
  const fingerDefs = [
    { key: 'Index', len: 0.036, b1: boneSide.index1, b2: boneSide.index2 },
    { key: 'Middle', len: 0.040, b1: boneSide.middle1, b2: boneSide.middle2 },
    { key: 'Ring', len: 0.037, b1: boneSide.ring1, b2: boneSide.ring2 },
    { key: 'Pinky', len: 0.030, b1: boneSide.pinky1, b2: boneSide.pinky2 },
  ] as const;

  for (const f of fingerDefs) {
    pushMeshPiece(`Evan_${side}${f.key}ProxMesh`, [3, 4], (lp, _wp, out) => {
      if (lp.y > -0.006) {
        const wHand = 0.34 * smoothstep(-0.006, 0.002, lp.y);
        out.push([f.b1, 1 - wHand], [handBone, wHand]);
      } else if (lp.y < -(f.len - 0.006)) {
        const wDist = 0.50 * smoothstep(-(f.len - 0.006), -f.len, lp.y);
        out.push([f.b1, 1 - wDist], [f.b2, wDist]);
      } else {
        out.push([f.b1, 1.0]);
      }
    });

    pushMeshPiece(`Evan_${side}${f.key}DistMesh`, [3, 4], (lp, _wp, out) => {
      if (lp.y > -0.006) {
        const wProx = 0.48 * smoothstep(-0.006, 0.002, lp.y);
        out.push([f.b2, 1 - wProx], [f.b1, wProx]);
      } else {
        out.push([f.b2, 1.0]);
      }
    });
  }

  // Thumb (proximal & distal are unique children of Evan_${side}ThumbProximal / ThumbDistal)
  const thumbProxGroup = source.group.getObjectByName(`Evan_${side}ThumbProximal`)!;
  const thumbProxMesh = thumbProxGroup.children.find(
    (c): c is THREE.Mesh => (c as THREE.Mesh).isMesh,
  )!;
  const thumbDistGroup = source.group.getObjectByName(`Evan_${side}ThumbDistal`)!;
  const thumbDistMesh = thumbDistGroup.children.find(
    (c): c is THREE.Mesh => (c as THREE.Mesh).isMesh,
  )!;

  pieces.push({
    geometry: thumbProxMesh.geometry,
    bindLocalMatrix: thumbProxMesh.matrixWorld.clone(),
    materialIndexMap: [3, 4],
    weightFn: (lp, _wp, out) => {
      if (lp.y > -0.006) {
        const wHand = 0.34 * smoothstep(-0.006, 0.002, lp.y);
        out.push([boneSide.thumb1, 1 - wHand], [handBone, wHand]);
      } else if (lp.y < -0.024) {
        const wDist = 0.50 * smoothstep(-0.024, -0.030, lp.y);
        out.push([boneSide.thumb1, 1 - wDist], [boneSide.thumb2, wDist]);
      } else {
        out.push([boneSide.thumb1, 1.0]);
      }
    },
  });

  pieces.push({
    geometry: thumbDistMesh.geometry,
    bindLocalMatrix: thumbDistMesh.matrixWorld.clone(),
    materialIndexMap: [3, 4],
    weightFn: (lp, _wp, out) => {
      if (lp.y > -0.006) {
        const wProx = 0.48 * smoothstep(-0.006, 0.002, lp.y);
        out.push([boneSide.thumb2, 1 - wProx], [boneSide.thumb1, wProx]);
      } else {
        out.push([boneSide.thumb2, 1.0]);
      }
    },
  });

  return buildWeightedSkinnedMesh({
    name: `Evan_${side}ArmHand_Skinned`,
    skeleton,
    materials: source.materials,
    pieces,
  });
}

export function createSkinnedArmsHandsMeshes(
  source: EvanArmsHandsRig,
  skeleton: THREE.Skeleton,
): { group: THREE.Group; leftMesh: THREE.SkinnedMesh; rightMesh: THREE.SkinnedMesh } {
  const b = getBoneIndexLookup(skeleton);

  // Sample exact A-Pose (Bind) world matrices in standing root coordinates
  const tempRoot = new THREE.Group();
  tempRoot.position.y = EVAN_BIND_PELVIS_Y;
  const prevParent = source.group.parent;
  tempRoot.add(source.group);
  source.applyPose('a-pose', 0, false);
  tempRoot.updateMatrixWorld(true);

  const leftMesh = buildArmSideSkinnedMesh('Left', source, skeleton, b);
  const rightMesh = buildArmSideSkinnedMesh('Right', source, skeleton, b);

  if (prevParent) {
    prevParent.add(source.group);
  } else {
    tempRoot.remove(source.group);
  }

  const group = new THREE.Group();
  group.name = 'Evan_ArmsHandsSkinnedGroup';
  group.add(leftMesh, rightMesh);
  return { group, leftMesh, rightMesh };
}

export function createSkinnedLegsBootsMesh(
  source: EvanLegsBootsRig,
  skeleton: THREE.Skeleton,
): THREE.SkinnedMesh {
  const b = getBoneIndexLookup(skeleton);
  const tempRoot = new THREE.Group();
  tempRoot.position.y = EVAN_BIND_PELVIS_Y;
  const prevParent = source.group.parent;
  tempRoot.add(source.group);
  source.applyPose('a-pose', 0, false);
  tempRoot.updateMatrixWorld(true);

  const pieces: SkinPieceSpec[] = [];

  const pelvisMesh = source.group.getObjectByName('Evan_DenimPelvisMesh') as THREE.Mesh;
  pieces.push({
    geometry: pelvisMesh.geometry,
    bindLocalMatrix: pelvisMesh.matrixWorld.clone(),
    weightFn: (_lp, wp, out) => {
      const wSpine = 0.16 * smoothstep(0.845, 0.915, wp.y);
      const ax = Math.abs(wp.x);
      let wLeg = 0;
      if (ax > 0.045 && wp.y < 0.855) {
        wLeg = 0.34 * smoothstep(0.045, 0.115, ax) * (1 - smoothstep(0.790, 0.855, wp.y));
      }
      const wHips = Math.max(0.05, 1 - wSpine - wLeg);
      out.push([b.hips, wHips]);
      if (wSpine > 0) out.push([b.spine, wSpine]);
      if (wLeg > 0) out.push([wp.x >= 0 ? b.leftUpperLeg : b.rightUpperLeg, wLeg]);
    },
  });

  for (const side of ['Left', 'Right'] as const) {
    const upperLegBone = side === 'Left' ? b.leftUpperLeg : b.rightUpperLeg;
    const lowerLegBone = side === 'Left' ? b.leftLowerLeg : b.rightLowerLeg;
    const footBone = side === 'Left' ? b.leftFoot : b.rightFoot;
    const toeBone = side === 'Left' ? b.leftToe : b.rightToe;

    const thighMesh = source.group.getObjectByName(`Evan_${side}ThighMesh`) as THREE.Mesh;
    pieces.push({
      geometry: thighMesh.geometry,
      bindLocalMatrix: thighMesh.matrixWorld.clone(),
      weightFn: (lp, _wp, out) => {
        if (lp.y > -0.050) {
          const wHips = 0.48 * smoothstep(-0.050, 0.032, lp.y);
          out.push([upperLegBone, 1 - wHips], [b.hips, wHips]);
        } else if (lp.y < -0.335) {
          const wKnee = 0.65 * smoothstep(-0.335, -0.392, lp.y);
          out.push([upperLegBone, 1 - wKnee], [lowerLegBone, wKnee]);
        } else {
          out.push([upperLegBone, 1.0]);
        }
      },
    });

    const shinMesh = source.group.getObjectByName(`Evan_${side}ShinMesh`) as THREE.Mesh;
    pieces.push({
      geometry: shinMesh.geometry,
      bindLocalMatrix: shinMesh.matrixWorld.clone(),
      weightFn: (lp, _wp, out) => {
        if (lp.y > -0.045) {
          const wUp = 0.60 * smoothstep(-0.045, 0.016, lp.y);
          out.push([lowerLegBone, 1 - wUp], [upperLegBone, wUp]);
        } else if (lp.y < -0.320) {
          const wFoot = 0.68 * smoothstep(-0.320, -0.384, lp.y);
          out.push([lowerLegBone, 1 - wFoot], [footBone, wFoot]);
        } else {
          out.push([lowerLegBone, 1.0]);
        }
      },
    });

    const bootMesh = source.group.getObjectByName(`Evan_${side}WorkBootMesh`) as THREE.Mesh;
    pieces.push({
      geometry: bootMesh.geometry,
      bindLocalMatrix: bootMesh.matrixWorld.clone(),
      materialIndexMap: [3, 4, 5],
      weightFn: (lp, _wp, out) => {
        if (lp.y > 0.005) {
          const wShin = 0.42 * smoothstep(0.005, 0.065, lp.y);
          out.push([footBone, 1 - wShin], [lowerLegBone, wShin]);
        } else if (lp.z > 0.095) {
          const wToe = 0.65 * smoothstep(0.095, 0.160, lp.z);
          out.push([footBone, 1 - wToe], [toeBone, wToe]);
        } else {
          out.push([footBone, 1.0]);
        }
      },
    });
  }

  if (prevParent) {
    prevParent.add(source.group);
  } else {
    tempRoot.remove(source.group);
  }

  return buildWeightedSkinnedMesh({
    name: 'Evan_LegsBoots_Skinned',
    skeleton,
    materials: source.materials,
    pieces,
  });
}

export function createSkinnedBackpackMesh(
  source: EvanBackpackFlashlightRig,
  skeleton: THREE.Skeleton,
): THREE.SkinnedMesh {
  const b = getBoneIndexLookup(skeleton);
  const srcMesh = source.backpackGroup.getObjectByName('Evan_BackpackMesh') as THREE.Mesh;
  return buildWeightedSkinnedMesh({
    name: 'Evan_Backpack_Skinned',
    skeleton,
    materials: srcMesh.material,
    pieces: [
      {
        geometry: source.geometries[0],
        bindLocalMatrix: _bindOffsetMat,
        weightFn: (_lp, wp, out) => {
          // Bind upper straps and back panel strictly to Chest, fading smoothly into Spine below y=1.15
          if (wp.y < 1.15) {
            const wSpine = 0.28 * (1 - smoothstep(0.925, 1.15, wp.y));
            out.push([b.chest, 1 - wSpine], [b.spine, wSpine]);
          } else {
            out.push([b.chest, 1.0]);
          }
        },
      },
    ],
  });
}
