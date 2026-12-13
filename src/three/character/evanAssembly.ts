import * as THREE from 'three';
import { createEvanArmsHands, EvanArmsHandsRig } from './evanArmsHands';
import {
  createEvanBackpackFlashlight,
  EvanBackpackFlashlightRig,
  EvanFlashlightBeamParams,
} from './evanBackpackFlashlight';
import { createEvanEyesBrows, EvanEyesBrowsRig } from './evanEyesBrows';
import { createEvanHeadShell, EvanHeadShellRig } from './evanHeadShell';
import { createEvanHood, EvanHoodRig } from './evanHood';
import { createEvanLegsBoots, EvanLegsBootsRig, EVAN_WALK_STRIDE_SPEED } from './evanLegsBoots';
import {
  EvanExpressionId,
  EvanFacialControls,
  EvanPartId,
  EvanPoseId,
  EvanPoseOverrides,
  getExpressionFacialControls,
} from '../types';
import { createEvanSkeleton, EvanSkeletonRig } from './evanSkeleton';
import {
  createSkinnedArmsHandsMeshes,
  createSkinnedBackpackMesh,
  createSkinnedHeadShellMeshes,
  createSkinnedHoodMesh,
  createSkinnedLegsBootsMesh,
  createSkinnedTorsoMesh,
  EVAN_BIND_PELVIS_Y,
} from './evanSkinnedModules';
import { createEvanTorso, EvanTorsoRig } from './evanTorso';

export interface EvanCharacterRig {
  root: THREE.Group;
  pelvisPivot: THREE.Group;
  torsoPivot: THREE.Group;
  neckPivot: THREE.Group;
  headRoot: THREE.Group;
  headShell: EvanHeadShellRig;
  eyesBrows: EvanEyesBrowsRig;
  hood: EvanHoodRig;
  torso: EvanTorsoRig;
  armsHands: EvanArmsHandsRig;
  legsBoots: EvanLegsBootsRig;
  backpackFlashlight: EvanBackpackFlashlightRig;
  skeletonRig: EvanSkeletonRig;
  skeleton: THREE.Skeleton;
  skinnedMeshes: THREE.SkinnedMesh[];
  headShellSlot: THREE.Group;
  eyesBrowsSlot: THREE.Group;
  hoodSlot: THREE.Group;
  torsoSlot: THREE.Group;
  armsHandsSlot: THREE.Group;
  legsBootsSlot: THREE.Group;
  backpackSlot: THREE.Group;
  setActivePart: (partId: EvanPartId) => void;
  setExpression: (expressionId: EvanExpressionId) => void;
  setFacialControls: (controls: EvanFacialControls) => void;
  setGazeOverride: (gazeX: number | null) => void;
  setWireframe: (enabled: boolean) => void;
  setOpacity: (opacity: number) => void;
  setFlashlightBeam: (params: EvanFlashlightBeamParams) => void;
  applyPose: (
    pose: EvanPoseId,
    elapsedSec: number,
    animated: boolean,
    poseOverrides?: EvanPoseOverrides,
  ) => void;
  getExportTarget: (partId: EvanPartId) => THREE.Object3D;
  dispose: () => void;
}

export function createEvanCharacterRig(): EvanCharacterRig {
  const root = new THREE.Group();
  root.name = 'Evan_CharacterRoot';

  const pelvisPivot = new THREE.Group();
  pelvisPivot.name = 'Evan_PelvisPivot';

  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'Evan_TorsoPivot';

  const neckPivot = new THREE.Group();
  neckPivot.name = 'Evan_NeckPivot';

  const headRoot = new THREE.Group();
  headRoot.name = 'Evan_HeadRoot';

  // Source geometry & material factories
  const headShell = createEvanHeadShell();
  const eyesBrows = createEvanEyesBrows();
  const hood = createEvanHood();
  const torso = createEvanTorso();
  const armsHands = createEvanArmsHands();
  const legsBoots = createEvanLegsBoots();
  const backpackFlashlight = createEvanBackpackFlashlight();

  // Full 63-bone humanoid armature (A-Pose Bind rest skeleton)
  const skeletonRig = createEvanSkeleton();

  // Gate 2: Weighted SkinnedMeshes bound to shared Skeleton in A-Pose (Bind)
  const skinnedHeadShell = createSkinnedHeadShellMeshes(headShell, skeletonRig.skeleton);
  const headShellSlot = new THREE.Group();
  headShellSlot.name = 'Evan_HeadShellSlot';
  headShellSlot.add(skinnedHeadShell.group);

  // Eyes & Brows ride on Evan_Head bone (-0.085 Y offset from neck origin) until Gate 3 morphs
  const eyesBrowsSlot = new THREE.Group();
  eyesBrowsSlot.name = 'Evan_EyesBrowsSlot';
  eyesBrowsSlot.position.set(0, -0.085, 0);
  eyesBrowsSlot.add(eyesBrows.group);
  skeletonRig.bones.head.add(eyesBrowsSlot);

  const skinnedHoodMesh = createSkinnedHoodMesh(hood, skeletonRig.skeleton);
  const hoodSlot = new THREE.Group();
  hoodSlot.name = 'Evan_HoodSlot';
  hoodSlot.add(skinnedHoodMesh);

  const skinnedTorsoMesh = createSkinnedTorsoMesh(torso, skeletonRig.skeleton);
  const torsoSlot = new THREE.Group();
  torsoSlot.name = 'Evan_TorsoHoodieSlot';
  torsoSlot.add(skinnedTorsoMesh);

  const skinnedArms = createSkinnedArmsHandsMeshes(armsHands, skeletonRig.skeleton);
  const armsHandsSlot = new THREE.Group();
  armsHandsSlot.name = 'Evan_ArmsHandsSlot';
  armsHandsSlot.add(skinnedArms.group);

  const skinnedLegsBootsMesh = createSkinnedLegsBootsMesh(legsBoots, skeletonRig.skeleton);
  const legsBootsSlot = new THREE.Group();
  legsBootsSlot.name = 'Evan_LegsBootsSlot';
  legsBootsSlot.add(skinnedLegsBootsMesh);

  const skinnedBackpackMesh = createSkinnedBackpackMesh(
    backpackFlashlight,
    skeletonRig.skeleton,
  );
  const backpackSlot = new THREE.Group();
  backpackSlot.name = 'Evan_BackpackFlashlightSlot';
  backpackSlot.add(skinnedBackpackMesh);

  const skinnedMeshes: THREE.SkinnedMesh[] = [
    skinnedHeadShell.headMesh,
    skinnedHeadShell.earsMesh,
    skinnedHeadShell.neckMesh,
    skinnedHoodMesh,
    skinnedTorsoMesh,
    skinnedArms.leftMesh,
    skinnedArms.rightMesh,
    skinnedLegsBootsMesh,
    skinnedBackpackMesh,
  ];

  root.add(
    skeletonRig.rootBone,
    headShellSlot,
    hoodSlot,
    torsoSlot,
    armsHandsSlot,
    legsBootsSlot,
    backpackSlot,
  );

  let currentPart: EvanPartId = 'assembled';
  let currentPose: EvanPoseId = 'pockets';
  let currentExpression: EvanExpressionId = 'weary-neutral';
  let currentFacialControls: EvanFacialControls = getExpressionFacialControls('weary-neutral');
  let currentGazeOverride: number | null = null;
  let currentPoseOverrides: EvanPoseOverrides | undefined;
  let lastElapsedSec = 0;
  let lastAnimated = false;
  pelvisPivot.position.y = EVAN_BIND_PELVIS_Y;

  const syncFlashlightMount = (
    pose: EvanPoseId,
    elapsedSec: number,
    overrides?: EvanPoseOverrides,
  ) => {
    const showAll = currentPart === 'assembled';
    const pulledFromPocket = showAll && pose === 'flashlight-pull' && elapsedSec >= 0.85;
    const heldInHand = showAll && (pose === 'flashlight-draw' || pulledFromPocket);
    const targetParent = heldInHand
      ? skeletonRig.bones.rightGripBone
      : skeletonRig.bones.holsterFlashlightAnchor;
    if (backpackFlashlight.flashlightGroup.parent !== targetParent) {
      targetParent.add(backpackFlashlight.flashlightGroup);
    }
    if (pulledFromPocket) {
      const tiltU = Math.min(1, Math.max(0, (elapsedSec - 0.85) / 1.0));
      const smoothTilt = tiltU * tiltU * (3 - 2 * tiltU);
      backpackFlashlight.flashlightGroup.position.set(0.002, 0.0, 0.004);
      backpackFlashlight.flashlightGroup.rotation.set(
        -1.52 + smoothTilt * (0.062 + 1.52),
        0.15 * smoothTilt,
        0.0,
      );
    } else if (heldInHand) {
      const aimDown = overrides?.flashlightAimDown ?? 0;
      backpackFlashlight.flashlightGroup.position.set(0.002, 0, 0.003);
      backpackFlashlight.flashlightGroup.rotation.set(0.48 + aimDown, 0.04, 0);
    } else {
      backpackFlashlight.flashlightGroup.position.set(0, -0.015, 0);
      backpackFlashlight.flashlightGroup.rotation.set(-Math.PI / 2 - 0.12, 0, 0.04);
    }
    backpackFlashlight.flashlightGroup.visible = showAll || currentPart === 'backpack-flashlight';
  };

  const syncSkeletonNow = () => {
    skeletonRig.syncFromPose({
      activePart: currentPart,
      pose: currentPose,
      elapsedSec: lastElapsedSec,
      animated: lastAnimated,
      pelvisY: pelvisPivot.position.y,
      expression: currentExpression,
      facialControls: currentFacialControls,
      gazeOverride: currentGazeOverride,
      poseOverrides: currentPoseOverrides,
    });
  };

  syncFlashlightMount(currentPose, lastElapsedSec, currentPoseOverrides);
  syncSkeletonNow();

  interface MaterialOpacityState {
    material: THREE.Material;
    baseTransparent: boolean;
    baseOpacity: number;
    baseDepthWrite: boolean;
  }
  interface MeshShadowState {
    mesh: THREE.Mesh;
    baseCastShadow: boolean;
  }
  const seenMaterials = new Set<THREE.Material>();
  const materialStates: MaterialOpacityState[] = [];
  const meshShadowStates: MeshShadowState[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.ignoreOpacitySync) return;
    meshShadowStates.push({ mesh: obj, baseCastShadow: obj.castShadow });
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat || mat.userData?.ignoreOpacitySync || seenMaterials.has(mat)) continue;
      seenMaterials.add(mat);
      materialStates.push({
        material: mat,
        baseTransparent: mat.transparent,
        baseOpacity: mat.opacity,
        baseDepthWrite: mat.depthWrite,
      });
    }
  });

  return {
    root,
    pelvisPivot,
    torsoPivot,
    neckPivot,
    headRoot,
    headShell,
    eyesBrows,
    hood,
    torso,
    armsHands,
    legsBoots,
    backpackFlashlight,
    skeletonRig,
    skeleton: skeletonRig.skeleton,
    skinnedMeshes,
    headShellSlot,
    eyesBrowsSlot,
    hoodSlot,
    torsoSlot,
    armsHandsSlot,
    legsBootsSlot,
    backpackSlot,
    setActivePart: (partId: EvanPartId) => {
      currentPart = partId;
      const showAll = partId === 'assembled';
      const showStanding = showAll || partId === 'legs-boots';
      const showUpperBodyPedestal = partId === 'torso-hoodie' || partId === 'arms-hands';
      if (!showStanding) {
        pelvisPivot.position.y = showUpperBodyPedestal
          ? 0.74
          : partId === 'backpack-flashlight'
            ? 0.56
            : 0.0;
      }

      headShellSlot.visible = showAll || partId === 'head-shell' || partId === 'eyes-brows';
      eyesBrowsSlot.visible = showAll || partId === 'eyes-brows';
      hoodSlot.visible = showAll || partId === 'hood';
      torsoSlot.visible = showAll || partId === 'torso-hoodie';
      armsHandsSlot.visible = showAll || partId === 'arms-hands';
      legsBootsSlot.visible = showAll || partId === 'legs-boots';
      backpackSlot.visible = showAll || partId === 'backpack-flashlight';
      syncFlashlightMount(currentPose, lastElapsedSec, currentPoseOverrides);
      syncSkeletonNow();
    },
    setExpression: (expressionId: EvanExpressionId) => {
      currentExpression = expressionId;
      currentFacialControls = getExpressionFacialControls(expressionId);
      headShell.setFacialControls(currentFacialControls);
      skinnedHeadShell.setFacialControls(currentFacialControls);
      eyesBrows.setFacialControls(currentFacialControls);
      syncSkeletonNow();
    },
    setFacialControls: (controls: EvanFacialControls) => {
      currentFacialControls = { ...controls };
      headShell.setFacialControls(currentFacialControls);
      skinnedHeadShell.setFacialControls(currentFacialControls);
      eyesBrows.setFacialControls(currentFacialControls);
      syncSkeletonNow();
    },
    setGazeOverride: (gazeX: number | null) => {
      currentGazeOverride = gazeX;
      eyesBrows.setGazeOverride(gazeX);
      syncSkeletonNow();
    },
    setWireframe: (enabled: boolean) => {
      headShell.setWireframe(enabled);
      eyesBrows.setWireframe(enabled);
      hood.setWireframe(enabled);
      torso.setWireframe(enabled);
      armsHands.setWireframe(enabled);
      legsBoots.setWireframe(enabled);
      backpackFlashlight.setWireframe(enabled);
    },
    setOpacity: (opacity: number) => {
      const clamped = Math.max(0, Math.min(1, opacity));
      const allowShadow = clamped >= 0.85;
      for (const shadowEntry of meshShadowStates) {
        shadowEntry.mesh.castShadow = allowShadow ? shadowEntry.baseCastShadow : false;
      }
      if (clamped >= 0.999) {
        for (const entry of materialStates) {
          entry.material.transparent = entry.baseTransparent;
          entry.material.opacity = entry.baseOpacity;
          entry.material.depthWrite = entry.baseDepthWrite;
        }
        return;
      }
      for (const entry of materialStates) {
        entry.material.transparent = true;
        entry.material.opacity = entry.baseOpacity * clamped;
        entry.material.depthWrite = entry.baseDepthWrite;
      }
    },
    setFlashlightBeam: (params: EvanFlashlightBeamParams) => {
      backpackFlashlight.setFlashlightBeam(params);
    },
    applyPose: (
      pose: EvanPoseId,
      elapsedSec: number,
      animated: boolean,
      poseOverrides?: EvanPoseOverrides,
    ) => {
      currentPose = pose;
      currentPoseOverrides = poseOverrides;
      lastElapsedSec = elapsedSec;
      lastAnimated = animated;
      const t = animated ? elapsedSec : 0;

      // Mirror pose metadata onto reference pivot groups and drive leg floor compensation
      if (
        pose === 'pockets' ||
        pose === 'backpack-reach' ||
        pose === 'flashlight-pull'
      ) {
        const breath = Math.sin(t * 1.4);
        torsoPivot.position.set(0, breath * 0.0015, 0);
        torsoPivot.rotation.set(0.03 + breath * 0.008, 0, 0);
        neckPivot.position.set(0, breath * 0.002, 0);
        neckPivot.rotation.set(
          0.05 + breath * 0.015 + (poseOverrides?.neckPitchOffset ?? 0),
          Math.sin(t * 0.55) * 0.03,
          0,
        );
      } else if (pose === 'walk' || pose === 'pockets-walk') {
        const stride = t * EVAN_WALK_STRIDE_SPEED;
        const settle = Math.cos(stride * 2) * 0.003;
        torsoPivot.position.set(0, settle, 0);
        torsoPivot.rotation.set(0.085, Math.sin(stride) * 0.045, -Math.sin(stride) * 0.018);
        neckPivot.position.set(0, settle * 0.5, 0);
        neckPivot.rotation.set(
          0.085 + Math.cos(stride * 2) * 0.016 + (poseOverrides?.neckPitchOffset ?? 0),
          -Math.sin(stride) * 0.025,
          Math.sin(stride) * 0.012,
        );
      } else if (pose === 'a-pose') {
        torsoPivot.position.set(0, 0, 0);
        torsoPivot.rotation.set(0, 0, 0);
        neckPivot.position.set(0, 0, 0);
        neckPivot.rotation.set(0, 0, 0);
      } else if (poseOverrides?.lowerBodyPose === 'stair-descent') {
        const pulse = Math.sin(t * 1.8);
        torsoPivot.position.set(0, pulse * 0.001, 0);
        torsoPivot.rotation.set(0.15, -0.04, 0.015);
        neckPivot.position.set(0, pulse * 0.0015, 0);
        neckPivot.rotation.set(
          0.14 + pulse * 0.01 + (poseOverrides?.neckPitchOffset ?? 0),
          -0.06 + Math.sin(t * 0.8) * 0.035,
          0.01,
        );
      } else {
        const pulse = Math.sin(t * 1.8);
        torsoPivot.position.set(0, pulse * 0.001, 0);
        torsoPivot.rotation.set(0.06, -0.06, 0.015);
        neckPivot.position.set(0, pulse * 0.0015, 0);
        neckPivot.rotation.set(
          0.13 + pulse * 0.012 + (poseOverrides?.neckPitchOffset ?? 0),
          -0.18 + Math.sin(t * 0.7) * 0.025,
          0.02,
        );
      }

      const legYOffset = legsBoots.applyPose(pose, elapsedSec, animated, poseOverrides);
      if (currentPart === 'assembled' || currentPart === 'legs-boots') {
        pelvisPivot.position.y = EVAN_BIND_PELVIS_Y + legYOffset;
      }

      syncFlashlightMount(pose, animated ? elapsedSec : 0, poseOverrides);
      syncSkeletonNow();
    },
    getExportTarget: (_partId: EvanPartId) => {
      // Exporting root with GLTFExporter({ onlyVisible: true }) includes the active
      // SkinnedMesh module(s) alongside the full 63-bone Skeleton hierarchy.
      return root;
    },
    dispose: () => {
      skinnedHeadShell.dispose();
      skinnedHoodMesh.geometry.dispose();
      skinnedTorsoMesh.geometry.dispose();
      skinnedArms.leftMesh.geometry.dispose();
      skinnedArms.rightMesh.geometry.dispose();
      skinnedLegsBootsMesh.geometry.dispose();
      skinnedBackpackMesh.geometry.dispose();
      headShell.dispose();
      eyesBrows.dispose();
      hood.dispose();
      torso.dispose();
      armsHands.dispose();
      legsBoots.dispose();
      backpackFlashlight.dispose();
      skeletonRig.dispose();
    },
  };
}
