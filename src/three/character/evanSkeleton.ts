import * as THREE from 'three';
import { computeBackpackFlashlightArmAngles } from './evanArmsHands';
import {
  computeEvanStairDescentKinematics,
  computeEvanWalkKinematics,
  EVAN_WALK_STRIDE_SPEED,
} from './evanLegsBoots';
import {
  EvanExpressionId,
  EvanFacialControls,
  EvanPartId,
  EvanPoseId,
  EvanPoseOverrides,
  getExpressionFacialControls,
} from '../types';

export interface EvanBoneMap {
  hips: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  headTop: THREE.Bone;
  jaw: THREE.Bone;
  jawEnd: THREE.Bone;
  leftEye: THREE.Bone;
  leftEyeGaze: THREE.Bone;
  rightEye: THREE.Bone;
  rightEyeGaze: THREE.Bone;
  leftBrow: THREE.Bone;
  rightBrow: THREE.Bone;
  backpackAnchor: THREE.Bone;
  holsterFlashlightAnchor: THREE.Bone;
  leftShoulder: THREE.Bone;
  leftUpperArm: THREE.Bone;
  leftForearm: THREE.Bone;
  leftHand: THREE.Bone;
  rightShoulder: THREE.Bone;
  rightUpperArm: THREE.Bone;
  rightForearm: THREE.Bone;
  rightHand: THREE.Bone;
  rightGripBone: THREE.Bone;
  leftUpperLeg: THREE.Bone;
  leftLowerLeg: THREE.Bone;
  leftFoot: THREE.Bone;
  leftToe: THREE.Bone;
  rightUpperLeg: THREE.Bone;
  rightLowerLeg: THREE.Bone;
  rightFoot: THREE.Bone;
  rightToe: THREE.Bone;
  fingers: {
    left: {
      thumb1: THREE.Bone;
      thumb2: THREE.Bone;
      thumbTip: THREE.Bone;
      index1: THREE.Bone;
      index2: THREE.Bone;
      indexTip: THREE.Bone;
      middle1: THREE.Bone;
      middle2: THREE.Bone;
      middleTip: THREE.Bone;
      ring1: THREE.Bone;
      ring2: THREE.Bone;
      ringTip: THREE.Bone;
      pinky1: THREE.Bone;
      pinky2: THREE.Bone;
      pinkyTip: THREE.Bone;
    };
    right: {
      thumb1: THREE.Bone;
      thumb2: THREE.Bone;
      thumbTip: THREE.Bone;
      index1: THREE.Bone;
      index2: THREE.Bone;
      indexTip: THREE.Bone;
      middle1: THREE.Bone;
      middle2: THREE.Bone;
      middleTip: THREE.Bone;
      ring1: THREE.Bone;
      ring2: THREE.Bone;
      ringTip: THREE.Bone;
      pinky1: THREE.Bone;
      pinky2: THREE.Bone;
      pinkyTip: THREE.Bone;
    };
  };
}

export interface EvanSkeletonRig {
  rootBone: THREE.Bone;
  skeleton: THREE.Skeleton;
  bones: EvanBoneMap;
  boneList: THREE.Bone[];
  syncFromPose: (params: {
    activePart: EvanPartId;
    pose: EvanPoseId;
    elapsedSec: number;
    animated: boolean;
    pelvisY: number;
    expression: EvanExpressionId;
    facialControls?: EvanFacialControls;
    gazeOverride: number | null;
    poseOverrides?: EvanPoseOverrides;
  }) => void;
  createOverlayHelper: () => THREE.SkeletonHelper;
  dispose: () => void;
}

const FINGER_PROX_SPECS = [
  { key: 'index', z: 0.025, y: -0.071, proxLen: 0.036, distLen: 0.030, splayZ: -0.05 },
  { key: 'middle', z: 0.0085, y: -0.072, proxLen: 0.040, distLen: 0.034, splayZ: -0.015 },
  { key: 'ring', z: -0.0085, y: -0.071, proxLen: 0.037, distLen: 0.031, splayZ: 0.025 },
  { key: 'pinky', z: -0.025, y: -0.068, proxLen: 0.030, distLen: 0.024, splayZ: 0.07 },
] as const;

function makeBone(name: string, x: number, y: number, z: number, parent?: THREE.Bone): THREE.Bone {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(x, y, z);
  if (parent) parent.add(b);
  return b;
}

/**
 * Constructs Evan's canonical 63-bone humanoid armature aligned strictly to every
 * body, hand/finger, leg/boot, backpack, and facial joint in the A-Pose (Bind) pose.
 */
export function createEvanSkeleton(): EvanSkeletonRig {
  // Root Hips at world (0, 0.820, 0) in A-Pose (pelvisPivot 1.375 - 0.555)
  const hips = makeBone('Evan_Hips', 0, 0.820, 0);
  const spine = makeBone('Evan_Spine', 0, 0.175, 0, hips); // world y = 0.995
  const chest = makeBone('Evan_Chest', 0, 0.245, 0, spine); // world y = 1.240
  const neck = makeBone('Evan_Neck', 0, 0.135, 0, chest); // world y = 1.375 (torsoPivot origin)
  const head = makeBone('Evan_Head', 0, 0.085, 0, neck); // world y = 1.460
  const headTop = makeBone('Evan_HeadTop', 0, 0.200, -0.008, head); // world y = 1.660

  // Facial bones under Head (local coordinates offset by -0.085 from neckPivot)
  const jaw = makeBone('Evan_Jaw', 0, -0.015, 0.024, head);
  const jawEnd = makeBone('Evan_JawEnd', 0, -0.022, 0.062, jaw);
  const leftEye = makeBone('Evan_LeftEye', 0.0325, 0.071, 0.0758, head);
  const leftEyeGaze = makeBone('Evan_LeftEyeGaze', 0, 0, 0.018, leftEye);
  const rightEye = makeBone('Evan_RightEye', -0.0325, 0.071, 0.0758, head);
  const rightEyeGaze = makeBone('Evan_RightEyeGaze', 0, 0, 0.018, rightEye);
  const leftBrow = makeBone('Evan_LeftBrow', 0.030, 0.095, 0.092, head);
  const rightBrow = makeBone('Evan_RightBrow', -0.030, 0.095, 0.092, head);

  // Backpack & holster bones under Chest (torso y = -0.135)
  const backpackAnchor = makeBone('Evan_BackpackAnchor', 0, 0.0, -0.115, chest);
  const holsterFlashlightAnchor = makeBone(
    'Evan_HolsterFlashlightAnchor',
    -0.153,
    -0.133,
    -0.077,
    backpackAnchor,
  );

  // Arm + 5-finger hierarchies under Chest
  const buildArmBones = (side: 'Left' | 'Right', sign: 1 | -1) => {
    const shoulder = makeBone(`Evan_${side}Shoulder`, sign * 0.045, 0.030, -0.004, chest);
    const upperArm = makeBone(`Evan_${side}UpperArm`, sign * 0.127, 0.0, -0.002, shoulder);
    const forearm = makeBone(`Evan_${side}Forearm`, sign * 0.004, -0.255, 0.0, upperArm);
    const hand = makeBone(`Evan_${side}Hand`, 0, -0.225, 0, forearm);

    const thumb1 = makeBone(`Evan_${side}Thumb1`, -sign * 0.005, -0.028, 0.031, hand);
    const thumb2 = makeBone(`Evan_${side}Thumb2`, 0, -0.030, 0, thumb1);
    const thumbTip = makeBone(`Evan_${side}ThumbTip`, 0, -0.025, 0, thumb2);

    const index1 = makeBone(`Evan_${side}Index1`, 0, FINGER_PROX_SPECS[0].y, FINGER_PROX_SPECS[0].z, hand);
    const index2 = makeBone(`Evan_${side}Index2`, 0, -FINGER_PROX_SPECS[0].proxLen, 0, index1);
    const indexTip = makeBone(`Evan_${side}IndexTip`, 0, -FINGER_PROX_SPECS[0].distLen, 0, index2);

    const middle1 = makeBone(`Evan_${side}Middle1`, 0, FINGER_PROX_SPECS[1].y, FINGER_PROX_SPECS[1].z, hand);
    const middle2 = makeBone(`Evan_${side}Middle2`, 0, -FINGER_PROX_SPECS[1].proxLen, 0, middle1);
    const middleTip = makeBone(`Evan_${side}MiddleTip`, 0, -FINGER_PROX_SPECS[1].distLen, 0, middle2);

    const ring1 = makeBone(`Evan_${side}Ring1`, 0, FINGER_PROX_SPECS[2].y, FINGER_PROX_SPECS[2].z, hand);
    const ring2 = makeBone(`Evan_${side}Ring2`, 0, -FINGER_PROX_SPECS[2].proxLen, 0, ring1);
    const ringTip = makeBone(`Evan_${side}RingTip`, 0, -FINGER_PROX_SPECS[2].distLen, 0, ring2);

    const pinky1 = makeBone(`Evan_${side}Pinky1`, 0, FINGER_PROX_SPECS[3].y, FINGER_PROX_SPECS[3].z, hand);
    const pinky2 = makeBone(`Evan_${side}Pinky2`, 0, -FINGER_PROX_SPECS[3].proxLen, 0, pinky1);
    const pinkyTip = makeBone(`Evan_${side}PinkyTip`, 0, -FINGER_PROX_SPECS[3].distLen, 0, pinky2);

    const rightGripBone =
      side === 'Right' ? makeBone('Evan_RightGripBone', 0.022, -0.052, 0.005, hand) : undefined;

    return {
      shoulder,
      upperArm,
      forearm,
      hand,
      rightGripBone,
      fingers: {
        thumb1,
        thumb2,
        thumbTip,
        index1,
        index2,
        indexTip,
        middle1,
        middle2,
        middleTip,
        ring1,
        ring2,
        ringTip,
        pinky1,
        pinky2,
        pinkyTip,
      },
    };
  };

  const leftArm = buildArmBones('Left', 1);
  const rightArm = buildArmBones('Right', -1);

  // Leg & work boot chains under Hips
  const buildLegBones = (side: 'Left' | 'Right', sign: 1 | -1) => {
    const upperLeg = makeBone(`Evan_${side}UpperLeg`, sign * 0.088, 0, 0, hips);
    const lowerLeg = makeBone(`Evan_${side}LowerLeg`, 0, -0.380, 0, upperLeg);
    const foot = makeBone(`Evan_${side}Foot`, 0, -0.355, 0, lowerLeg);
    const toe = makeBone(`Evan_${side}Toe`, 0, -0.075, 0.140, foot);
    return { upperLeg, lowerLeg, foot, toe };
  };

  const leftLeg = buildLegBones('Left', 1);
  const rightLeg = buildLegBones('Right', -1);

  const boneList: THREE.Bone[] = [];
  hips.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      boneList.push(obj as THREE.Bone);
    }
  });

  const bones: EvanBoneMap = {
    hips,
    spine,
    chest,
    neck,
    head,
    headTop,
    jaw,
    jawEnd,
    leftEye,
    leftEyeGaze,
    rightEye,
    rightEyeGaze,
    leftBrow,
    rightBrow,
    backpackAnchor,
    holsterFlashlightAnchor,
    leftShoulder: leftArm.shoulder,
    leftUpperArm: leftArm.upperArm,
    leftForearm: leftArm.forearm,
    leftHand: leftArm.hand,
    rightShoulder: rightArm.shoulder,
    rightUpperArm: rightArm.upperArm,
    rightForearm: rightArm.forearm,
    rightHand: rightArm.hand,
    rightGripBone: rightArm.rightGripBone!,
    leftUpperLeg: leftLeg.upperLeg,
    leftLowerLeg: leftLeg.lowerLeg,
    leftFoot: leftLeg.foot,
    leftToe: leftLeg.toe,
    rightUpperLeg: rightLeg.upperLeg,
    rightLowerLeg: rightLeg.lowerLeg,
    rightFoot: rightLeg.foot,
    rightToe: rightLeg.toe,
    fingers: {
      left: leftArm.fingers,
      right: rightArm.fingers,
    },
  };

  const skeleton = new THREE.Skeleton(boneList);

  const syncFingerBones = (
    fingerBones: EvanBoneMap['fingers']['left'],
    sign: 1 | -1,
    curlAmt: number,
    thumbPinch: number,
    splayScale = 1.0,
  ) => {
    const ordered = [
      { prox: fingerBones.index1, dist: fingerBones.index2, splayZ: FINGER_PROX_SPECS[0].splayZ },
      { prox: fingerBones.middle1, dist: fingerBones.middle2, splayZ: FINGER_PROX_SPECS[1].splayZ },
      { prox: fingerBones.ring1, dist: fingerBones.ring2, splayZ: FINGER_PROX_SPECS[2].splayZ },
      { prox: fingerBones.pinky1, dist: fingerBones.pinky2, splayZ: FINGER_PROX_SPECS[3].splayZ },
    ];
    ordered.forEach((f, idx) => {
      const stagger = idx * 0.06;
      const proxCurl = (curlAmt + stagger * curlAmt) * 0.92;
      const distCurl = (curlAmt + stagger * curlAmt) * 1.05;
      f.prox.rotation.set(f.splayZ * splayScale, 0, -sign * proxCurl);
      f.dist.rotation.set(0, 0, -sign * distCurl);
    });
    fingerBones.thumb1.rotation.set(
      -0.30 + thumbPinch * 0.14,
      sign * (0.32 + thumbPinch * 0.24),
      -sign * (0.28 + thumbPinch * 0.42),
    );
    fingerBones.thumb2.rotation.set(-0.18 * thumbPinch, 0, -sign * (0.18 + thumbPinch * 0.46));
  };

  const syncFlashlightGripBones = (fingerBones: EvanBoneMap['fingers']['right']) => {
    // Tight cylindrical hammer-fist wrap conforming to the slightly slanted barrel across the right palm
    const gripSpecs = [
      { prox: fingerBones.index1, dist: fingerBones.index2, splayX: -0.015, proxCurl: 1.48, distCurl: 1.42 },
      { prox: fingerBones.middle1, dist: fingerBones.middle2, splayX: 0.0, proxCurl: 1.62, distCurl: 1.45 },
      { prox: fingerBones.ring1, dist: fingerBones.ring2, splayX: 0.015, proxCurl: 1.65, distCurl: 1.38 },
      { prox: fingerBones.pinky1, dist: fingerBones.pinky2, splayX: 0.03, proxCurl: 1.38, distCurl: 1.35 },
    ];
    for (const f of gripSpecs) {
      f.prox.rotation.set(f.splayX, 0, f.proxCurl);
      f.dist.rotation.set(0, 0, f.distCurl);
    }
    // Thumb opposes across the upper barrel and hooks down over the index knuckle
    fingerBones.thumb1.rotation.set(0.18, 0.25, 1.18);
    fingerBones.thumb2.rotation.set(0.08, 0, -0.78);
  };

  const syncFromPose: EvanSkeletonRig['syncFromPose'] = ({
    pose,
    elapsedSec,
    animated,
    pelvisY,
    expression,
    facialControls,
    gazeOverride,
    poseOverrides,
  }) => {
    const t = animated ? elapsedSec : 0;
    const legPose = poseOverrides?.lowerBodyPose ?? pose;
    hips.position.set(0, pelvisY - 0.555, 0);
    if (legPose === 'walk' || legPose === 'pockets-walk') {
      const stride = t * EVAN_WALK_STRIDE_SPEED;
      hips.rotation.set(0, -Math.sin(stride) * 0.035, Math.sin(stride) * 0.015);
    } else {
      hips.rotation.set(0, 0, 0);
    }

    // 1. Torso spine + chest + neck anatomical bend
    let torsoTy = 0;
    let torsoRx = 0;
    let torsoRy = 0;
    let torsoRz = 0;
    let neckTy = 0;
    let neckRx = 0;
    let neckRy = 0;
    let neckRz = 0;

    if (
      pose === 'pockets' ||
      pose === 'backpack-reach' ||
      pose === 'flashlight-pull'
    ) {
      const breath = Math.sin(t * 1.4);
      torsoTy = breath * 0.0015;
      torsoRx = 0.03 + breath * 0.008;
      neckTy = breath * 0.002;
      neckRx = 0.05 + breath * 0.015;
      neckRy = Math.sin(t * 0.55) * 0.03;
    } else if (pose === 'walk' || pose === 'pockets-walk') {
      const stride = t * EVAN_WALK_STRIDE_SPEED;
      // Pelvis already dips at double-support & rises at mid-stance; add subtle weary chest settle
      const settle = Math.cos(stride * 2) * 0.003;
      torsoTy = settle;
      torsoRx = 0.085;
      torsoRy = Math.sin(stride) * 0.045;
      torsoRz = -Math.sin(stride) * 0.018;
      neckTy = settle * 0.5;
      neckRx = 0.085 + Math.cos(stride * 2) * 0.016;
      neckRy = -Math.sin(stride) * 0.025;
      neckRz = Math.sin(stride) * 0.012;
    } else if (pose === 'flashlight-draw' && legPose === 'stair-descent') {
      const stair = computeEvanStairDescentKinematics(elapsedSec, animated);
      const pulse = Math.sin(t * 1.8);
      torsoTy = pulse * 0.001;
      torsoRx = 0.11 + stair.torsoLeanOffset;
      torsoRy = -0.04 + stair.hipsYaw * 1.4;
      torsoRz = stair.hipsRoll * 1.2;
      neckTy = pulse * 0.0015;
      neckRx = 0.14 + pulse * 0.01;
      neckRy = -0.06 + Math.sin(t * 0.8) * 0.035;
      neckRz = 0.01;
    } else if (pose === 'flashlight-draw') {
      const pulse = Math.sin(t * 1.8);
      torsoTy = pulse * 0.001;
      torsoRx = 0.06;
      torsoRy = -0.06;
      torsoRz = 0.015;
      neckTy = pulse * 0.0015;
      neckRx = 0.13 + pulse * 0.012;
      neckRy = -0.18 + Math.sin(t * 0.7) * 0.025;
      neckRz = 0.02;
    }

    spine.position.set(0, 0.175 + torsoTy * 0.45, 0);
    spine.rotation.set(torsoRx * 0.45, torsoRy * 0.45, torsoRz * 0.45);

    chest.position.set(0, 0.245 + torsoTy * 0.55, 0);
    chest.rotation.set(torsoRx * 0.55, torsoRy * 0.55, torsoRz * 0.55);

    neck.position.set(0, 0.135 + neckTy, 0);
    neck.rotation.set(neckRx + (poseOverrides?.neckPitchOffset ?? 0), neckRy, neckRz);

    // 2. Arms & Fingers
    leftArm.shoulder.rotation.set(0, 0, 0);
    rightArm.shoulder.rotation.set(0, 0, 0);
    if (pose === 'pockets' || pose === 'pockets-walk') {
      const breath = Math.sin(t * 1.4);
      leftArm.upperArm.rotation.set(0.24 + breath * 0.012, 0.08, 0.20);
      leftArm.forearm.rotation.set(-1.44 - breath * 0.01, 0, -0.72);
      leftArm.hand.rotation.set(-0.50, -0.10, -0.98);
      syncFingerBones(leftArm.fingers, 1, 0.85, 0.58);

      rightArm.upperArm.rotation.set(0.24 + breath * 0.012, -0.08, -0.20);
      rightArm.forearm.rotation.set(-1.44 - breath * 0.01, 0, 0.72);
      rightArm.hand.rotation.set(-0.50, 0.10, 0.98);
      syncFingerBones(rightArm.fingers, -1, 0.85, 0.58);
    } else if (pose === 'walk') {
      const stride = t * EVAN_WALK_STRIDE_SPEED;
      const swingL = Math.sin(stride) * 0.24;
      const swingR = -Math.sin(stride) * 0.24;

      // Left arm swings opposite to left leg (positive rot.x = backward when left leg swings forward)
      leftArm.upperArm.rotation.set(0.08 + swingL, 0.02, 0.11);
      leftArm.forearm.rotation.set(-0.22 - Math.max(0, -swingL) * 0.22, 0, -0.04);
      leftArm.hand.rotation.set(0.05, 0, -0.06);
      syncFingerBones(leftArm.fingers, 1, 0.36, 0.26);

      rightArm.upperArm.rotation.set(0.08 + swingR, -0.02, -0.11);
      rightArm.forearm.rotation.set(-0.22 - Math.max(0, -swingR) * 0.22, 0, 0.04);
      rightArm.hand.rotation.set(0.05, 0, 0.06);
      syncFingerBones(rightArm.fingers, -1, 0.36, 0.26);
    } else if (pose === 'a-pose') {
      leftArm.upperArm.rotation.set(0.02, 0, 0.76);
      leftArm.forearm.rotation.set(-0.08, 0, 0.02);
      leftArm.hand.rotation.set(0, 0, 0.06);
      syncFingerBones(leftArm.fingers, 1, 0.14, 0.08, 2.0);
      leftArm.fingers.thumb1.rotation.set(-0.34, 0.28, -0.22);
      leftArm.fingers.thumb2.rotation.set(-0.04, 0, -0.14);

      rightArm.upperArm.rotation.set(0.02, 0, -0.76);
      rightArm.forearm.rotation.set(-0.08, 0, -0.02);
      rightArm.hand.rotation.set(0, 0, -0.06);
      syncFingerBones(rightArm.fingers, -1, 0.14, 0.08, 2.0);
      rightArm.fingers.thumb1.rotation.set(-0.34, -0.28, 0.22);
      rightArm.fingers.thumb2.rotation.set(-0.04, 0, 0.14);
    } else if (pose === 'backpack-reach' || pose === 'flashlight-pull') {
      const reach = computeBackpackFlashlightArmAngles(pose, t);
      const breath = Math.sin(t * 1.4);
      leftArm.upperArm.rotation.set(0.24 + breath * 0.012, 0.08, 0.20);
      leftArm.forearm.rotation.set(-1.44 - breath * 0.01, 0, -0.72);
      leftArm.hand.rotation.set(-0.50, -0.10, -0.98);
      syncFingerBones(leftArm.fingers, 1, 0.85, 0.58);

      rightArm.upperArm.rotation.set(...reach.upperArm);
      rightArm.forearm.rotation.set(...reach.forearm);
      rightArm.hand.rotation.set(...reach.hand);
      syncFingerBones(rightArm.fingers, -1, reach.fingerCurl, reach.thumbPinch, 1.15);
    } else {
      const pulse = Math.sin(t * 1.8);
      const pitchOffset = poseOverrides?.rightArmPitchOffset ?? 0;
      const yawOffset = poseOverrides?.rightArmYawOffset ?? 0;
      leftArm.upperArm.rotation.set(0.12 + pulse * 0.015, 0.04, 0.15);
      leftArm.forearm.rotation.set(-0.46, 0, -0.10);
      leftArm.hand.rotation.set(0.06, 0, -0.08);
      syncFingerBones(leftArm.fingers, 1, 0.46, 0.30);

      rightArm.shoulder.rotation.set(-0.08, 0, 0);
      rightArm.upperArm.rotation.set(
        -0.88 + pulse * 0.016 + pitchOffset,
        -0.08 + yawOffset,
        -0.14,
      );
      rightArm.forearm.rotation.set(-0.32 + pulse * 0.018, -0.12, 0.14);
      rightArm.hand.rotation.set(0.90, -0.16, 0.06);
      syncFlashlightGripBones(rightArm.fingers);
    }

    // 3. Legs & Boots
    if (legPose === 'a-pose') {
      leftLeg.upperLeg.rotation.set(0, 0.04, 0.05);
      leftLeg.lowerLeg.rotation.set(0, 0, 0);
      leftLeg.foot.rotation.set(0, 0, -0.05);

      rightLeg.upperLeg.rotation.set(0, -0.04, -0.05);
      rightLeg.lowerLeg.rotation.set(0, 0, 0);
      rightLeg.foot.rotation.set(0, 0, 0.05);
    } else if (legPose === 'walk' || legPose === 'pockets-walk') {
      const walk = computeEvanWalkKinematics(elapsedSec, animated);

      leftLeg.upperLeg.rotation.set(walk.left.hipRx, 0.02, 0.02);
      leftLeg.lowerLeg.rotation.set(walk.left.kneeRx, 0, 0);
      leftLeg.foot.rotation.set(walk.left.footRx, 0, -0.02);

      rightLeg.upperLeg.rotation.set(walk.right.hipRx, -0.02, -0.02);
      rightLeg.lowerLeg.rotation.set(walk.right.kneeRx, 0, 0);
      rightLeg.foot.rotation.set(walk.right.footRx, 0, 0.02);
    } else if (legPose === 'stair-descent') {
      const stair = computeEvanStairDescentKinematics(elapsedSec, animated);
      leftLeg.upperLeg.rotation.set(stair.left.hipRx, 0, 0);
      leftLeg.lowerLeg.rotation.set(stair.left.kneeRx, 0, 0);
      leftLeg.foot.rotation.set(stair.left.footRx, 0, 0);

      rightLeg.upperLeg.rotation.set(stair.right.hipRx, 0, 0);
      rightLeg.lowerLeg.rotation.set(stair.right.kneeRx, 0, 0);
      rightLeg.foot.rotation.set(stair.right.footRx, 0, 0);
    } else if (legPose === 'flashlight-draw') {
      const pulse = Math.sin(t * 1.8);
      leftLeg.upperLeg.rotation.set(-0.14, 0.08, 0.06);
      leftLeg.lowerLeg.rotation.set(0.22 + pulse * 0.01, 0, 0);
      leftLeg.foot.rotation.set(-0.08, 0, -0.06);

      rightLeg.upperLeg.rotation.set(0.11, -0.10, -0.06);
      rightLeg.lowerLeg.rotation.set(0.08, 0, 0);
      rightLeg.foot.rotation.set(-0.19, 0, 0.06);
    } else {
      const breath = Math.sin(t * 1.4);
      leftLeg.upperLeg.rotation.set(-0.02 + breath * 0.004, 0.06, 0.04);
      leftLeg.lowerLeg.rotation.set(0.05, 0, 0);
      leftLeg.foot.rotation.set(-0.03, 0, -0.04);

      rightLeg.upperLeg.rotation.set(0.03 - breath * 0.004, -0.08, -0.04);
      rightLeg.lowerLeg.rotation.set(0.03, 0, 0);
      rightLeg.foot.rotation.set(-0.06, 0, 0.04);
    }

    // 4. Facial Bones (Continuous Eye gaze, Jaw parting, Brow lift)
    const fc = facialControls ?? getExpressionFacialControls(expression);
    const gazeX = THREE.MathUtils.clamp(
      gazeOverride === null ? fc.gazeX : gazeOverride,
      -1,
      1,
    );
    const gazeY = THREE.MathUtils.clamp(fc.gazeY, -1, 1);
    const yaw = gazeX * 0.38;
    const pitch = -gazeY * 0.085;
    leftEye.rotation.set(pitch, yaw + 0.09, 0);
    rightEye.rotation.set(pitch, yaw - 0.09, 0);

    const jawOpen = THREE.MathUtils.clamp(fc.mouthOpen, 0, 1) * 0.09;
    jaw.rotation.set(jawOpen, 0, 0);

    const baseBrowLift =
      THREE.MathUtils.clamp(fc.browInnerUp, 0, 1) * 0.004 -
      THREE.MathUtils.clamp(fc.browFurrow, 0, 1) * 0.003 -
      THREE.MathUtils.clamp(fc.browLower, 0, 1) * 0.0015;
    const asym = THREE.MathUtils.clamp(fc.browAsymmetry, -1, 1);
    leftBrow.position.y = 0.095 + baseBrowLift + asym * 0.0012;
    rightBrow.position.y = 0.095 + baseBrowLift - asym * 0.0012;

    skeleton.update();
  };

  // Start in A-Pose rest posture and calculate bind inverses once
  syncFromPose({
    activePart: 'assembled',
    pose: 'a-pose',
    elapsedSec: 0,
    animated: false,
    pelvisY: 1.375,
    expression: 'weary-neutral',
    gazeOverride: null,
  });
  hips.updateMatrixWorld(true);
  skeleton.calculateInverses();

  return {
    rootBone: hips,
    skeleton,
    bones,
    boneList,
    syncFromPose,
    createOverlayHelper: () => {
      const helper = new THREE.SkeletonHelper(hips);
      helper.name = 'Evan_SkeletonOverlayHelper';
      // Recolor default blue/green vertices to Subway Call studio teal -> amber gradients
      const colorAttr = helper.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (colorAttr) {
        const cRoot = new THREE.Color('#2dd4bf');
        const cTip = new THREE.Color('#fbbf24');
        for (let i = 0; i < colorAttr.count; i++) {
          const c = i % 2 === 0 ? cRoot : cTip;
          colorAttr.setXYZ(i, c.r, c.g, c.b);
        }
        colorAttr.needsUpdate = true;
      }
      const mat = helper.material as THREE.LineBasicMaterial;
      mat.depthTest = false;
      mat.depthWrite = false;
      mat.transparent = true;
      mat.opacity = 0.92;
      helper.renderOrder = 25;
      return helper;
    },
    dispose: () => {
      skeleton.dispose();
    },
  };
}
