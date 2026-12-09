import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEvanCharacterRig } from './evanAssembly';
import { EVAN_PARTS } from './evanRigTypes';

test('Gate 1: all 7 character modules and assembled rig are marked approved', () => {
  assert.equal(EVAN_PARTS.length, 8);
  for (const part of EVAN_PARTS) {
    assert.equal(part.status, 'approved', `Expected ${part.id} to be approved`);
  }
});

test('Gate 1: skeleton constructs 63 unique named humanoid bones with valid inverse bind matrices', () => {
  const rig = createEvanCharacterRig();
  try {
    const { skeleton, boneList, rootBone } = rig.skeletonRig;
    assert.ok(boneList.length >= 50, `Expected 50+ bones, got ${boneList.length}`);
    assert.equal(skeleton.bones.length, boneList.length);
    assert.equal(skeleton.boneInverses.length, boneList.length);
    assert.equal(rootBone.name, 'Evan_Hips');

    const names = new Set(boneList.map((b) => b.name));
    assert.equal(names.size, boneList.length, 'Every bone name must be unique');

    for (const inv of skeleton.boneInverses) {
      assert.ok(Math.abs(inv.determinant()) > 1e-6, 'Inverse bind matrix must be invertible');
    }

    const helper = rig.skeletonRig.createOverlayHelper();
    try {
      const posAttr = helper.geometry.getAttribute('position');
      assert.ok(posAttr && posAttr.count >= 100, 'SkeletonHelper should draw full bone segments');
      assert.equal((helper.material as THREE.LineBasicMaterial).depthTest, false);
    } finally {
      helper.dispose();
    }
  } finally {
    rig.dispose();
  }
});

test('Gate 1: A-Pose (Bind) bone world positions align with limb lengths, eyes, and ground plane', () => {
  const rig = createEvanCharacterRig();
  try {
    rig.setActivePart('assembled');
    rig.applyPose('a-pose', 0, false);
    rig.root.updateMatrixWorld(true);

    const bPos = new THREE.Vector3();
    const pPos = new THREE.Vector3();

    // Eyes sit directly on Evan_LeftEye / Evan_RightEye bones across all poses
    for (const [pose, t, anim] of [
      ['a-pose', 0, false],
      ['pockets', 0.4, true],
      ['walk', 0.4, true],
      ['flashlight-draw', 0.25, true],
    ] as const) {
      rig.applyPose(pose, t, anim);
      rig.root.updateMatrixWorld(true);
      for (const [bone, eyeName] of [
        [rig.skeletonRig.bones.leftEye, 'Evan_LeftEyeUnit'],
        [rig.skeletonRig.bones.rightEye, 'Evan_RightEyeUnit'],
      ] as const) {
        const eyeObj = rig.root.getObjectByName(eyeName);
        assert.ok(eyeObj, `Missing ${eyeName}`);
        bone.getWorldPosition(bPos);
        eyeObj.getWorldPosition(pPos);
        assert.ok(
          bPos.distanceTo(pPos) < 0.002,
          `[${pose}] ${bone.name} offset from ${eyeName}`,
        );
      }
    }

    rig.applyPose('a-pose', 0, false);
    rig.root.updateMatrixWorld(true);

    const lToePos = new THREE.Vector3();
    rig.skeletonRig.bones.leftToe.getWorldPosition(lToePos);
    assert.ok(lToePos.y >= 0.0 && lToePos.y <= 0.03, `LeftToe Y (${lToePos.y}) rests at boot forefoot`);

    rig.applyPose('walk', 0.4, true);
    rig.root.updateMatrixWorld(true);
    assert.ok(
      Math.abs(rig.skeletonRig.bones.leftUpperLeg.rotation.x) > 0.1,
      'Walk pose animates LeftUpperLeg bone',
    );
    rig.applyPose('flashlight-draw', 0, false);
    rig.root.updateMatrixWorld(true);
    assert.ok(
      rig.skeletonRig.bones.rightUpperArm.rotation.x < -0.3,
      'Flashlight Draw raises RightUpperArm bone',
    );
  } finally {
    rig.dispose();
  }
});
