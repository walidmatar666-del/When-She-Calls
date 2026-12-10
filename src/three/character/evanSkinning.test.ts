import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createEvanCharacterRig } from './evanAssembly';

test('Gate 2: all body, hood, head, limb, and backpack meshes are weighted SkinnedMeshes with normalized weights', () => {
  const rig = createEvanCharacterRig();
  try {
    assert.equal(rig.skinnedMeshes.length, 9);
    const maxBoneIdx = rig.skeleton.bones.length - 1;

    rig.setActivePart('assembled');
    rig.applyPose('a-pose', 0, false);
    rig.root.updateMatrixWorld(true);
    rig.skeleton.update();

    const restPos = new THREE.Vector3();
    const skinnedPos = new THREE.Vector3();

    for (const mesh of rig.skinnedMeshes) {
      assert.equal(mesh.isSkinnedMesh, true, `${mesh.name} must be a THREE.SkinnedMesh`);
      assert.equal(mesh.skeleton, rig.skeleton, `${mesh.name} must share Evan Skeleton`);

      const posAttr = mesh.geometry.getAttribute('position');
      const idxAttr = mesh.geometry.getAttribute('skinIndex');
      const wAttr = mesh.geometry.getAttribute('skinWeight');
      assert.ok(posAttr && idxAttr && wAttr, `${mesh.name} missing skinning attributes`);

      for (let i = 0; i < posAttr.count; i++) {
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          const bIdx = idxAttr.getComponent(i, k);
          const w = wAttr.getComponent(i, k);
          assert.ok(bIdx >= 0 && bIdx <= maxBoneIdx, `${mesh.name} invalid bone index ${bIdx}`);
          assert.ok(w >= 0 && w <= 1.0001, `${mesh.name} invalid weight ${w}`);
          sum += w;
        }
        assert.ok(Math.abs(sum - 1.0) < 1e-4, `${mesh.name} vertex ${i} weight sum=${sum}`);

        // In A-Pose (Bind), bone deformation equals bind position cleanly
        if (i % 13 === 0) {
          restPos.fromBufferAttribute(posAttr, i);
          skinnedPos.copy(restPos);
          mesh.applyBoneTransform(i, skinnedPos);
          assert.ok(
            restPos.distanceTo(skinnedPos) < 1e-4,
            `${mesh.name} A-Pose deformation mismatch at vertex ${i}`,
          );
        }
      }
    }

    // Verify Flashlight Draw noticeably moves RightArmHand skinned vertices forward/up
    const rightArmMesh = rig.root.getObjectByName('Evan_RightArmHand_Skinned') as THREE.SkinnedMesh;
    const rightPosAttr = rightArmMesh.geometry.getAttribute('position');
    let maxDisp = 0;
    rig.applyPose('flashlight-draw', 0, false);
    rig.root.updateMatrixWorld(true);
    rig.skeleton.update();
    for (let i = 0; i < rightPosAttr.count; i += 5) {
      restPos.fromBufferAttribute(rightPosAttr, i);
      skinnedPos.copy(restPos);
      rightArmMesh.applyBoneTransform(i, skinnedPos);
      maxDisp = Math.max(maxDisp, restPos.distanceTo(skinnedPos));
    }
    assert.ok(maxDisp > 0.25, `Expected large skeletal deformation on right arm, got ${maxDisp}`);
  } finally {
    rig.dispose();
  }
});

test('Gate 2: GLTFExporter outputs valid glTF skin, 63 joints, and JOINTS_0/WEIGHTS_0 primitives', async () => {
  if (typeof globalThis.FileReader === 'undefined') {
    (globalThis as Record<string, unknown>).FileReader = class {
      result: ArrayBuffer | string | null = null;
      onloadend: (() => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      readAsArrayBuffer(blob: Blob) {
        blob
          .arrayBuffer()
          .then((buf) => {
            this.result = buf;
            this.onloadend?.();
          })
          .catch((err) => this.onerror?.(err));
      }
      readAsDataURL(blob: Blob) {
        blob
          .arrayBuffer()
          .then((buf) => {
            const b64 = Buffer.from(buf).toString('base64');
            this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
            this.onloadend?.();
          })
          .catch((err) => this.onerror?.(err));
      }
    };
  }

  const rig = createEvanCharacterRig();
  try {
    rig.setActivePart('assembled');
    rig.applyPose('a-pose', 0, false);
    rig.skeletonRig.bones.hips.position.y = 0.820;
    rig.skeletonRig.skeleton.update();
    rig.root.updateMatrixWorld(true);

    const exporter = new GLTFExporter();
    const gltf = await new Promise<Record<string, unknown>>((resolve, reject) => {
      exporter.parse(
        rig.getExportTarget('assembled'),
        (res) => resolve(res as Record<string, unknown>),
        (err) => reject(err),
        { binary: false, onlyVisible: true },
      );
    });

    const skins = gltf.skins as Array<{ joints: number[] }> | undefined;
    assert.ok(skins && skins.length >= 1, 'Exported glTF must include skins array');
    assert.equal(skins[0].joints.length, 63, 'Exported glTF skin must reference all 63 bones');

    const meshes = gltf.meshes as Array<{
      name?: string;
      primitives: Array<{ attributes: Record<string, number> }>;
    }>;
    const skinnedPrimitives = meshes.filter((m) =>
      m.primitives.some((p) => 'JOINTS_0' in p.attributes && 'WEIGHTS_0' in p.attributes),
    );
    assert.ok(
      skinnedPrimitives.length >= 8,
      `Expected >= 8 skinned meshes in glTF export, got ${skinnedPrimitives.length}`,
    );
  } finally {
    rig.dispose();
  }
});
