import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEvanCharacterRig } from './evanAssembly';

function getSkinnedBox(mesh: THREE.SkinnedMesh): THREE.Box3 {
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const pos = mesh.geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    mesh.applyBoneTransform(i, v);
    v.applyMatrix4(mesh.matrixWorld);
    box.expandByPoint(v);
  }
  return box;
}

test('Backpack & Flashlight: skinned pack mounts flush behind torso and straps clear front chest without floating gaps', () => {
  const rig = createEvanCharacterRig();
  try {
    rig.setActivePart('assembled');
    rig.applyPose('pockets', 0, false);
    rig.root.updateMatrixWorld(true);
    rig.skeleton.update();

    const torsoMesh = rig.root.getObjectByName('Evan_TorsoHoodie_Skinned') as THREE.SkinnedMesh;
    const packMesh = rig.root.getObjectByName('Evan_Backpack_Skinned') as THREE.SkinnedMesh;
    assert.ok(torsoMesh?.isSkinnedMesh && packMesh?.isSkinnedMesh);

    const torsoBox = getSkinnedBox(torsoMesh);
    const packBox = getSkinnedBox(packMesh);

    assert.ok(packBox.min.z < torsoBox.min.z - 0.10, 'Backpack depth extends cleanly behind torso');
    assert.ok(packBox.max.y <= torsoBox.max.y, 'Backpack stays below hoodie collar apex');
    assert.ok(packBox.min.y >= torsoBox.min.y + 0.08, 'Backpack terminates above hoodie ribbed waistband');
    assert.ok(
      packBox.max.z >= 0.105,
      `Front backpack straps wrap front chest cleanly (pack maxZ=${packBox.max.z.toFixed(4)})`,
    );

    // Raycast skinned backpack & torso in A-Pose against chest world space
    rig.applyPose('a-pose', 0, false);
    rig.root.updateMatrixWorld(true);
    rig.skeleton.update();
    const rc = new THREE.Raycaster();
    const torsoOriginY = 1.375;

    for (const [x, minClearY] of [
      [0.095, -0.0157],
      [0.115, -0.0274],
    ] as const) {
      rc.set(new THREE.Vector3(x, torsoOriginY + 0.2, -0.005), new THREE.Vector3(0, -1, 0));
      const packHit = rc.intersectObject(packMesh, false)[0];
      assert.ok(packHit, `Shoulder strap should exist above torso at x=${x}`);
      const localY = packHit.point.y - torsoOriginY;
      assert.ok(
        localY > minClearY + 0.002,
        `Shoulder strap top (${localY.toFixed(4)}) must clear hoodie shoulder (${minClearY}) at x=${x}`,
      );
    }

    for (const [x, y, zMin] of [
      [0.095, -0.12, 0.095],
      [0.095, -0.215, 0.101],
      [0.105, -0.292, 0.095],
      [0.145, -0.34, 0.068],
    ] as const) {
      rc.set(new THREE.Vector3(x, torsoOriginY + y, 0.5), new THREE.Vector3(0, 0, -1));
      const packHit = rc.intersectObject(packMesh, false)[0];
      const torsoHit = rc.intersectObject(torsoMesh, false)[0];
      assert.ok(packHit && torsoHit, `Both strap and torso should exist at (${x}, ${y})`);
      assert.ok(
        packHit.point.z > Math.max(torsoHit.point.z, zMin),
        `Strap front (${packHit.point.z.toFixed(4)}) must clear torso surface (${torsoHit.point.z.toFixed(4)}) at (${x}, ${y})`,
      );
    }
  } finally {
    rig.dispose();
  }
});

test('Backpack & Flashlight: flashlight reparents cleanly between HolsterFlashlightAnchor and RightGripBone', () => {
  const rig = createEvanCharacterRig();
  try {
    rig.setActivePart('assembled');

    for (const pose of ['pockets', 'walk', 'a-pose'] as const) {
      rig.applyPose(pose, 0.3, true);
      assert.equal(
        rig.backpackFlashlight.flashlightGroup.parent,
        rig.skeletonRig.bones.holsterFlashlightAnchor,
        `Flashlight should rest on HolsterFlashlightAnchor during ${pose}`,
      );
    }

    rig.applyPose('flashlight-draw', 0, false);
    rig.root.updateMatrixWorld(true);
    assert.equal(
      rig.backpackFlashlight.flashlightGroup.parent,
      rig.skeletonRig.bones.rightGripBone,
      'Flashlight should mount to RightGripBone during Flashlight Draw',
    );

    const flashWorldPos = new THREE.Vector3();
    const gripWorldPos = new THREE.Vector3();
    rig.backpackFlashlight.flashlightGroup.getWorldPosition(flashWorldPos);
    rig.skeletonRig.bones.rightGripBone.getWorldPosition(gripWorldPos);
    assert.ok(
      flashWorldPos.distanceTo(gripWorldPos) < 0.02,
      `Flashlight grip origin aligns tightly with right hand palm cavity (${flashWorldPos.distanceTo(gripWorldPos).toFixed(4)}m)`,
    );

    // Verify tactical beam aims forward (+Z) and slightly downward (-Y)
    const flashQuat = new THREE.Quaternion();
    rig.backpackFlashlight.flashlightGroup.getWorldQuaternion(flashQuat);
    const beamDir = new THREE.Vector3(0, 0, 1).applyQuaternion(flashQuat).normalize();
    assert.ok(beamDir.z > 0.88, `Flashlight beam must point forward (+Z), got z=${beamDir.z.toFixed(3)}`);
    assert.ok(
      beamDir.y < -0.02 && beamDir.y > -0.35,
      `Flashlight beam should angle gently downward (~8deg), got y=${beamDir.y.toFixed(3)}`,
    );

    // Verify all 4 fingertips and thumb tip wrap snugly around the flashlight barrel axis
    const barrelStart = new THREE.Vector3(0, 0, -0.066).applyMatrix4(
      rig.backpackFlashlight.flashlightGroup.matrixWorld,
    );
    const barrelEnd = new THREE.Vector3(0, 0, 0.032).applyMatrix4(
      rig.backpackFlashlight.flashlightGroup.matrixWorld,
    );
    const barrelLine = new THREE.Line3(barrelStart, barrelEnd);
    const closest = new THREE.Vector3();
    const tipPos = new THREE.Vector3();
    const rightFingers = rig.skeletonRig.bones.fingers.right;
    for (const [name, tipBone] of [
      ['indexTip', rightFingers.indexTip],
      ['middleTip', rightFingers.middleTip],
      ['ringTip', rightFingers.ringTip],
      ['pinkyTip', rightFingers.pinkyTip],
      ['thumbTip', rightFingers.thumbTip],
    ] as const) {
      tipBone.getWorldPosition(tipPos);
      barrelLine.closestPointToPoint(tipPos, true, closest);
      const radialDist = tipPos.distanceTo(closest);
      assert.ok(
        radialDist >= 0.011 && radialDist <= 0.030,
        `${name} radial distance to barrel (${radialDist.toFixed(4)}m) should clasp 31mm barrel cleanly`,
      );
    }

    rig.setActivePart('backpack-flashlight');
    assert.equal(
      rig.backpackFlashlight.flashlightGroup.parent,
      rig.skeletonRig.bones.holsterFlashlightAnchor,
      'Isolated Backpack view keeps flashlight holstered on HolsterFlashlightAnchor',
    );
  } finally {
    rig.dispose();
  }
});
