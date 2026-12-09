import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEvanCharacterRig } from './evanAssembly';

function getSkinnedWorldYBounds(mesh: THREE.SkinnedMesh): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  const v = new THREE.Vector3();
  const pos = mesh.geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    mesh.applyBoneTransform(i, v);
    v.applyMatrix4(mesh.matrixWorld);
    minY = Math.min(minY, v.y);
    maxY = Math.max(maxY, v.y);
  }
  return { minY, maxY };
}

test('Legs & Boots: skinned boot soles sit flush on y=0 across standing poses and pelvis overlaps hoodie hem', () => {
  const rig = createEvanCharacterRig();
  try {
    const legsMesh = rig.root.getObjectByName('Evan_LegsBoots_Skinned') as THREE.SkinnedMesh;
    assert.ok(legsMesh?.isSkinnedMesh);

    rig.setActivePart('assembled');
    for (const pose of ['a-pose', 'pockets', 'flashlight-draw'] as const) {
      rig.applyPose(pose, 0, false);
      rig.root.updateMatrixWorld(true);
      rig.skeleton.update();

      const { minY } = getSkinnedWorldYBounds(legsMesh);
      assert.ok(
        Math.abs(minY) < 0.012,
        `Pose ${pose} skinned boot sole minY (${minY.toFixed(4)}) should rest near floor y=0`,
      );
    }

    // Verify denim pelvis waistband overlaps hoodie bottom hem (world y = 1.375 - 0.540 = 0.835)
    rig.applyPose('a-pose', 0, false);
    rig.root.updateMatrixWorld(true);
    rig.skeleton.update();
    const { maxY } = getSkinnedWorldYBounds(legsMesh);
    assert.ok(maxY >= 0.885, `Skinned denim waistband (${maxY}) must tuck above hoodie hem 0.835`);
  } finally {
    rig.dispose();
  }
});

test('Legs & Boots: a-pose symmetry and walk stride synchronization without knee hyperextension', () => {
  const rig = createEvanCharacterRig();
  try {
    const legsMesh = rig.root.getObjectByName('Evan_LegsBoots_Skinned') as THREE.SkinnedMesh;
    rig.setActivePart('assembled');
    rig.applyPose('a-pose', 0, false);
    rig.root.updateMatrixWorld(true);

    const la = new THREE.Vector3();
    const ra = new THREE.Vector3();
    rig.skeletonRig.bones.leftFoot.getWorldPosition(la);
    rig.skeletonRig.bones.rightFoot.getWorldPosition(ra);

    assert.ok(Math.abs(la.x + ra.x) < 0.002, 'A-Pose ankles must be symmetric across X=0');
    assert.ok(la.x >= 0.11, `A-Pose legs should maintain hip-width clearance (la.x=${la.x})`);

    for (const t of [0.2, 0.5, 0.9, 1.3]) {
      rig.applyPose('walk', t, true);
      rig.root.updateMatrixWorld(true);
      rig.skeleton.update();
      const lKnee = rig.skeletonRig.bones.leftLowerLeg;
      const rKnee = rig.skeletonRig.bones.rightLowerLeg;
      assert.ok(lKnee.rotation.x >= 0 && rKnee.rotation.x >= 0, 'Knees must never hyperextend forward');

      const lHip = rig.skeletonRig.bones.leftUpperLeg;
      const lShoulder = rig.skeletonRig.bones.leftUpperArm;
      const stride = t * 4.2;
      if (Math.abs(Math.sin(stride)) > 0.25) {
        assert.ok(
          lHip.rotation.x * (lShoulder.rotation.x - 0.05) < 0,
          'Left leg stride should oppose left arm swing',
        );
      }

      const { minY } = getSkinnedWorldYBounds(legsMesh);
      assert.ok(minY >= -0.025 && minY <= 0.025, `Walk skinned stance sole (${minY}) should track floor`);
    }
  } finally {
    rig.dispose();
  }
});
