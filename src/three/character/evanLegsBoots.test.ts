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

    // Verify full forward walk cycle across swing, heel strike, mid-stance, and push-off phases
    const strideSpeed = 3.5;
    for (let step = 0; step < 12; step++) {
      const t = 0.05 + (step * (Math.PI * 2)) / (12 * strideSpeed);
      rig.applyPose('walk', t, true);
      rig.root.updateMatrixWorld(true);
      rig.skeleton.update();
      const lKnee = rig.skeletonRig.bones.leftLowerLeg;
      const rKnee = rig.skeletonRig.bones.rightLowerLeg;
      assert.ok(lKnee.rotation.x >= 0 && rKnee.rotation.x >= 0, 'Knees must never hyperextend forward');

      const lHip = rig.skeletonRig.bones.leftUpperLeg;
      const lShoulder = rig.skeletonRig.bones.leftUpperArm;
      const stride = t * strideSpeed;
      if (Math.abs(Math.sin(stride)) > 0.25) {
        assert.ok(
          lHip.rotation.x * (lShoulder.rotation.x - 0.08) < 0,
          'Left leg stride should oppose left arm swing',
        );
      }

      // When cos(stride) > 0.5, left leg is in forward swing phase -> knee must bend to lift boot
      if (Math.cos(stride) > 0.5) {
        assert.ok(
          lKnee.rotation.x > 0.25,
          `Left knee (${lKnee.rotation.x.toFixed(3)}) must lift during forward swing (stride=${stride.toFixed(2)})`,
        );
      }
      // When cos(stride) < -0.5, left leg is in mid-stance propulsion -> knee stays near extended
      if (Math.cos(stride) < -0.5) {
        assert.ok(
          lKnee.rotation.x < 0.22,
          `Left knee (${lKnee.rotation.x.toFixed(3)}) must stay grounded in stance (stride=${stride.toFixed(2)})`,
        );
      }

      const { minY } = getSkinnedWorldYBounds(legsMesh);
      assert.ok(
        minY >= -0.020 && minY <= 0.020,
        `Walk skinned stance sole (${minY.toFixed(4)}) should track floor y=0`,
      );
    }

    // Verify forward ankle heel-strike at peak forward swing (stride = pi/2) vs push-off (stride = 3pi/2)
    rig.applyPose('walk', Math.PI / (2 * strideSpeed), true);
    rig.root.updateMatrixWorld(true);
    const lToeStrike = new THREE.Vector3();
    const lAnkleStrike = new THREE.Vector3();
    rig.skeletonRig.bones.leftToe.getWorldPosition(lToeStrike);
    rig.skeletonRig.bones.leftFoot.getWorldPosition(lAnkleStrike);
    assert.ok(lToeStrike.z > 0.15, `Left foot must reach forward (+Z) at heel strike, got z=${lToeStrike.z.toFixed(3)}`);
    assert.ok(lToeStrike.y > lAnkleStrike.y - 0.065, 'Lead toe pitches upward at heel strike');
  } finally {
    rig.dispose();
  }
});
