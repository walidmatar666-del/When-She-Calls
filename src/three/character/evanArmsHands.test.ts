import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEvanCharacterRig } from './evanAssembly';

function pocketFrontZ(x: number): number {
  const ax = Math.abs(x);
  if (ax < 0.075) return 0.132 - (ax / 0.075) * 0.007;
  return 0.125 - ((ax - 0.075) / 0.035) * 0.020;
}

function getSkinnedWorldVertex(
  mesh: THREE.SkinnedMesh,
  index: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  out.fromBufferAttribute(mesh.geometry.getAttribute('position'), index);
  mesh.applyBoneTransform(index, out);
  return out.applyMatrix4(mesh.matrixWorld);
}

test('Arms & Hands: pockets pose seats skinned wrists in kangaroo pocket slits without front/bottom poke-through', () => {
  const rig = createEvanCharacterRig();
  try {
    const leftMesh = rig.root.getObjectByName('Evan_LeftArmHand_Skinned') as THREE.SkinnedMesh;
    const rightMesh = rig.root.getObjectByName('Evan_RightArmHand_Skinned') as THREE.SkinnedMesh;
    assert.ok(leftMesh?.isSkinnedMesh && rightMesh?.isSkinnedMesh);

    const chestBone = rig.skeletonRig.bones.chest;
    const leftHandIdx = rig.skeleton.bones.indexOf(rig.skeletonRig.bones.leftHand);
    const rightHandIdx = rig.skeleton.bones.indexOf(rig.skeletonRig.bones.rightHand);
    const lIdxAttr = leftMesh.geometry.getAttribute('skinIndex');
    const lWAttr = leftMesh.geometry.getAttribute('skinWeight');
    const rIdxAttr = rightMesh.geometry.getAttribute('skinIndex');
    const rWAttr = rightMesh.geometry.getAttribute('skinWeight');

    const lw = new THREE.Vector3();
    const rw = new THREE.Vector3();
    const v = new THREE.Vector3();

    for (const t of [0, 0.6, 1.2, 2.4]) {
      rig.applyPose('pockets', t, t > 0);
      rig.root.updateMatrixWorld(true);
      rig.skeleton.update();

      // Measure hand bones relative to torso origin (chest sits at -0.135 in torso space)
      const invChest = chestBone.matrixWorld.clone().invert();
      rig.skeletonRig.bones.leftHand.getWorldPosition(lw).applyMatrix4(invChest);
      rig.skeletonRig.bones.rightHand.getWorldPosition(rw).applyMatrix4(invChest);
      lw.y -= 0.135;
      rw.y -= 0.135;

      assert.ok(Math.abs(lw.x + rw.x) < 0.002, `Expected symmetric wrist X, got ${lw.x} vs ${rw.x}`);
      assert.ok(lw.x >= 0.095 && lw.x <= 0.132, `Left wrist X (${lw.x}) should enter pocket slit`);
      assert.ok(lw.y >= -0.460 && lw.y <= -0.390, `Left wrist Y (${lw.y}) should align with pocket slit`);
      assert.ok(lw.z >= 0.082 && lw.z <= 0.118, `Left wrist Z (${lw.z}) should align with pocket slit`);

      for (const [side, mesh, handIdx, idxAttr, wAttr] of [
        ['Left', leftMesh, leftHandIdx, lIdxAttr, lWAttr],
        ['Right', rightMesh, rightHandIdx, rIdxAttr, rWAttr],
      ] as const) {
        let minY = Infinity;
        let maxY = -Infinity;
        let maxPoke = -Infinity;
        const count = mesh.geometry.getAttribute('position').count;
        for (let i = 0; i < count; i++) {
          // Inspect hand/finger vertices (skinIndex >= handBone, i.e., palm & fingers)
          let handOrFingerWeight = 0;
          for (let k = 0; k < 4; k++) {
            const bIdx = idxAttr.getComponent(i, k);
            if (bIdx >= handIdx && bIdx <= handIdx + 16) {
              handOrFingerWeight += wAttr.getComponent(i, k);
            }
          }
          if (handOrFingerWeight < 0.75) continue;

          getSkinnedWorldVertex(mesh, i, v).applyMatrix4(invChest);
          v.y -= 0.135;
          minY = Math.min(minY, v.y);
          maxY = Math.max(maxY, v.y);
          if (Math.abs(v.x) < 0.105) {
            maxPoke = Math.max(maxPoke, v.z - pocketFrontZ(v.x));
          }
        }
        assert.ok(minY > -0.490, `${side} skinned hand bottom (${minY}) must clear pocket hem -0.490`);
        assert.ok(maxY < -0.330, `${side} skinned hand top (${maxY}) must stay below pocket top -0.325`);
        assert.ok(maxPoke < 0.008, `${side} skinned hand must tuck behind pocket front wall (maxPoke=${maxPoke})`);
      }
    }
  } finally {
    rig.dispose();
  }
});

test('Arms & Hands: walk and flashlight-draw poses maintain torso clearance and raise right grip bone', () => {
  const rig = createEvanCharacterRig();
  try {
    const leftMesh = rig.root.getObjectByName('Evan_LeftArmHand_Skinned') as THREE.SkinnedMesh;
    const rightMesh = rig.root.getObjectByName('Evan_RightArmHand_Skinned') as THREE.SkinnedMesh;
    const chestBone = rig.skeletonRig.bones.chest;

    rig.applyPose('walk', 0.8, true);
    rig.root.updateMatrixWorld(true);
    const invChest = chestBone.matrixWorld.clone().invert();
    const lwWalk = new THREE.Vector3();
    const rwWalk = new THREE.Vector3();
    rig.skeletonRig.bones.leftHand.getWorldPosition(lwWalk).applyMatrix4(invChest);
    rig.skeletonRig.bones.rightHand.getWorldPosition(rwWalk).applyMatrix4(invChest);
    assert.ok(lwWalk.x > 0.185 && rwWalk.x < -0.185, 'Walk wrists should clear hoodie hip width');

    rig.applyPose('flashlight-draw', 0.5, true);
    rig.root.updateMatrixWorld(true);
    const invChestDraw = chestBone.matrixWorld.clone().invert();
    const grip = new THREE.Vector3();
    rig.skeletonRig.bones.rightGripBone.getWorldPosition(grip).applyMatrix4(invChestDraw);
    grip.y -= 0.135;
    assert.ok(grip.z > 0.28 && grip.y > -0.38, `Right flashlight grip bone should be raised forward (${grip.y.toFixed(3)}, ${grip.z.toFixed(3)})`);
    assert.ok(
      rig.skeletonRig.bones.fingers.right.middle1.rotation.z >= 1.35 &&
        rig.skeletonRig.bones.fingers.right.middle2.rotation.z >= 1.30,
      'Right-hand fingers must curl deeply into a closed flashlight grip',
    );

    rig.setActivePart('assembled');
    const worldV = new THREE.Vector3();
    for (const pose of ['pockets', 'walk', 'flashlight-draw'] as const) {
      rig.applyPose(pose, 0.5, true);
      rig.root.updateMatrixWorld(true);
      rig.skeleton.update();
      let minWorldY = Infinity;
      for (const mesh of [leftMesh, rightMesh]) {
        const count = mesh.geometry.getAttribute('position').count;
        for (let i = 0; i < count; i++) {
          getSkinnedWorldVertex(mesh, i, worldV);
          minWorldY = Math.min(minWorldY, worldV.y);
        }
      }
      assert.ok(minWorldY > 0.01, `${pose} lowest skinned arm vertex (${minWorldY}) clears turntable plinth`);
    }
  } finally {
    rig.dispose();
  }
});

test('Arms & Hands: a-pose (Bind) keeps spine plumb, abducts arms ~45deg symmetrically, and separates fingers', () => {
  const rig = createEvanCharacterRig();
  try {
    rig.setActivePart('assembled');
    rig.applyPose('a-pose', 1.25, true);
    rig.root.updateMatrixWorld(true);

    const { spine, chest, neck, leftHand, rightHand, fingers } = rig.skeletonRig.bones;
    assert.equal(spine.rotation.x, 0);
    assert.equal(chest.rotation.x, 0);
    assert.equal(neck.rotation.x, 0);

    const lw = new THREE.Vector3();
    const rw = new THREE.Vector3();
    leftHand.getWorldPosition(lw);
    rightHand.getWorldPosition(rw);

    assert.ok(Math.abs(lw.x + rw.x) < 0.002, 'A-pose wrists must be symmetric across X=0');
    assert.ok(lw.x >= 0.45 && lw.x <= 0.56, `Expected 45deg abducted wrist X (~0.50), got ${lw.x}`);

    const tips = [
      fingers.left.indexTip,
      fingers.left.middleTip,
      fingers.left.ringTip,
      fingers.left.pinkyTip,
      fingers.left.thumbTip,
    ].map((b) => {
      const p = new THREE.Vector3();
      return b.getWorldPosition(p);
    });

    for (let i = 0; i < tips.length; i++) {
      for (let j = i + 1; j < tips.length; j++) {
        const dist = tips[i].distanceTo(tips[j]);
        assert.ok(dist > 0.015, `Fingertips ${i} & ${j} too close (${dist.toFixed(4)}m)`);
      }
    }
  } finally {
    rig.dispose();
  }
});

test('Arms & Hands: pockets-walk pose keeps wrists tucked inside pockets while legs stride', () => {
  const rig = createEvanCharacterRig();
  try {
    const leftMesh = rig.root.getObjectByName('Evan_LeftArmHand_Skinned') as THREE.SkinnedMesh;
    const rightMesh = rig.root.getObjectByName('Evan_RightArmHand_Skinned') as THREE.SkinnedMesh;
    const chestBone = rig.skeletonRig.bones.chest;
    const invChest = new THREE.Matrix4();
    const lw = new THREE.Vector3();
    const rw = new THREE.Vector3();

    for (const t of [0, 0.45, 0.9, 1.35]) {
      rig.applyPose('pockets-walk', t, true);
      rig.root.updateMatrixWorld(true);
      rig.skeleton.update();

      invChest.copy(chestBone.matrixWorld).invert();
      rig.skeletonRig.bones.leftHand.getWorldPosition(lw).applyMatrix4(invChest);
      rig.skeletonRig.bones.rightHand.getWorldPosition(rw).applyMatrix4(invChest);
      lw.y -= 0.135;
      rw.y -= 0.135;

      assert.ok(Math.abs(lw.x + rw.x) < 0.002, `Expected symmetric wrist X, got ${lw.x} vs ${rw.x}`);
      assert.ok(lw.x >= 0.095 && lw.x <= 0.132, `Left wrist X (${lw.x}) must remain in pocket slit`);
      assert.ok(lw.y >= -0.460 && lw.y <= -0.390, `Left wrist Y (${lw.y}) must remain in pocket slit`);
      assert.ok(lw.z >= 0.082 && lw.z <= 0.118, `Left wrist Z (${lw.z}) must remain in pocket slit`);
    }

    rig.applyPose('pockets-walk', Math.PI / (2 * 3.5), true);
    rig.root.updateMatrixWorld(true);
    assert.ok(
      Math.abs(rig.skeletonRig.bones.leftUpperLeg.rotation.x) > 0.2,
      'pockets-walk must articulate upper leg stride',
    );
    assert.ok(leftMesh.isSkinnedMesh && rightMesh.isSkinnedMesh);
  } finally {
    rig.dispose();
  }
});
