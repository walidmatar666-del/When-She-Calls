import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createEvanCharacterRig } from './evanAssembly';
import {
  EVAN_EXPRESSIONS,
  EVAN_NEUTRAL_FACIAL_CONTROLS,
  getExpressionFacialControls,
} from '../types';

function installNodeFileReaderPolyfill() {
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
}

test('Gate 3: head, eyelid, and brow meshes use continuous relative morph targets without swapping geometries', () => {
  const rig = createEvanCharacterRig();
  try {
    const headMesh = rig.root.getObjectByName('Evan_WeldedCraniumFace_Skinned') as THREE.SkinnedMesh;
    const leftUpper = rig.eyesBrows.group.getObjectByName('Evan_LeftUpperLid') as THREE.Mesh;
    const rightUpper = rig.eyesBrows.group.getObjectByName('Evan_RightUpperLid') as THREE.Mesh;
    const leftLower = rig.eyesBrows.group.getObjectByName('Evan_LeftLowerLid') as THREE.Mesh;
    const rightLower = rig.eyesBrows.group.getObjectByName('Evan_RightLowerLid') as THREE.Mesh;
    const leftBrow = rig.eyesBrows.group.getObjectByName('Evan_LeftBrow') as THREE.Mesh;
    const rightBrow = rig.eyesBrows.group.getObjectByName('Evan_RightBrow') as THREE.Mesh;

    const initialGeos = [
      headMesh.geometry,
      leftUpper.geometry,
      rightUpper.geometry,
      leftLower.geometry,
      rightLower.geometry,
      leftBrow.geometry,
      rightBrow.geometry,
    ];

    assert.equal(headMesh.geometry.morphTargetsRelative, true);
    assert.deepEqual(Object.keys(headMesh.morphTargetDictionary ?? {}), [
      'mouthOpen',
      'mouthFrown',
      'mouthPress',
    ]);
    assert.deepEqual(Object.keys(leftUpper.morphTargetDictionary ?? {}), [
      'eyeWide',
      'eyeSquint',
      'lidDroop',
    ]);
    assert.deepEqual(Object.keys(leftBrow.morphTargetDictionary ?? {}), [
      'browInnerUp',
      'browFurrow',
      'browLower',
      'browGuardArch',
    ]);

    // Verify all morph attribute arrays are finite and non-trivial
    for (const mesh of [headMesh, leftUpper, rightUpper, leftLower, rightLower, leftBrow, rightBrow]) {
      const attrs = mesh.geometry.morphAttributes.position;
      assert.ok(attrs && attrs.length >= 3, `${mesh.name} missing morphAttributes.position`);
      for (const attr of attrs) {
        let maxAbs = 0;
        for (let i = 0; i < attr.array.length; i++) {
          const v = attr.array[i];
          assert.ok(Number.isFinite(v), `${mesh.name} morph "${attr.name}" has non-finite value`);
          maxAbs = Math.max(maxAbs, Math.abs(v));
        }
        assert.ok(maxAbs > 1e-5, `${mesh.name} morph "${attr.name}" is unexpectedly zero`);
      }
    }

    // Cycle through all 8 expression presets and verify geometry references remain constant
    for (const expr of EVAN_EXPRESSIONS) {
      rig.setExpression(expr.id);
      assert.equal(headMesh.geometry, initialGeos[0], `Head geometry swapped on ${expr.id}`);
      assert.equal(leftUpper.geometry, initialGeos[1], `LeftUpperLid swapped on ${expr.id}`);
      assert.equal(rightUpper.geometry, initialGeos[2], `RightUpperLid swapped on ${expr.id}`);
      assert.equal(leftLower.geometry, initialGeos[3], `LeftLowerLid swapped on ${expr.id}`);
      assert.equal(rightLower.geometry, initialGeos[4], `RightLowerLid swapped on ${expr.id}`);
      assert.equal(leftBrow.geometry, initialGeos[5], `LeftBrow swapped on ${expr.id}`);
      assert.equal(rightBrow.geometry, initialGeos[6], `RightBrow swapped on ${expr.id}`);
    }

    // Verify continuous custom blendslider interpolation and facial bone tracking
    rig.setFacialControls({
      ...EVAN_NEUTRAL_FACIAL_CONTROLS,
      mouthOpen: 0.64,
      mouthFrown: 0.32,
      mouthPress: 0.12,
      eyeWide: 0.55,
      eyeSquint: 0.25,
      browInnerUp: 0.7,
      browAsymmetry: 0.85,
      gazeX: -0.75,
      gazeY: 0.5,
    });
    assert.ok(Math.abs((headMesh.morphTargetInfluences?.[0] ?? 0) - 0.64) < 1e-6);
    assert.ok(Math.abs((headMesh.morphTargetInfluences?.[1] ?? 0) - 0.32) < 1e-6);
    assert.ok(Math.abs((headMesh.morphTargetInfluences?.[2] ?? 0) - 0.12) < 1e-6);
    assert.ok(Math.abs((leftUpper.morphTargetInfluences?.[0] ?? 0) - 0.55) < 1e-6);
    assert.ok(Math.abs((leftBrow.morphTargetInfluences?.[3] ?? 0) - 0.85) < 1e-6);
    assert.equal(rightBrow.morphTargetInfluences?.[3], 0);

    // Skeleton jaw, brow, and eye bones follow continuous facial controls
    assert.ok(rig.skeletonRig.bones.jaw.rotation.x > 0.04);
    assert.ok(
      rig.skeletonRig.bones.leftBrow.position.y > rig.skeletonRig.bones.rightBrow.position.y,
    );
    assert.ok(rig.skeletonRig.bones.leftEye.rotation.x < 0);
  } finally {
    rig.dispose();
  }
});

test('Gate 3: GLTFExporter exports facial morph targets and targetNames alongside the 63-bone skin', async () => {
  installNodeFileReaderPolyfill();

  const rig = createEvanCharacterRig();
  try {
    rig.setActivePart('assembled');
    rig.setExpression('frozen-unease');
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

    const nodes = gltf.nodes as Array<{ name?: string; mesh?: number }>;
    const meshes = gltf.meshes as Array<{
      weights?: number[];
      extras?: { targetNames?: string[] };
      primitives: Array<{
        attributes: Record<string, number>;
        targets?: Array<Record<string, number>>;
      }>;
    }>;

    const findMeshDefForNode = (nodeName: string) => {
      const node = nodes.find((n) => n.name === nodeName && n.mesh !== undefined);
      assert.ok(node && node.mesh !== undefined, `Exported glTF must contain mesh node ${nodeName}`);
      return meshes[node.mesh];
    };

    const headMeshDef = findMeshDefForNode('Evan_WeldedCraniumFace_Skinned');
    assert.deepEqual(headMeshDef.extras?.targetNames, ['mouthOpen', 'mouthFrown', 'mouthPress']);
    assert.ok(
      (headMeshDef.weights?.[0] ?? 0) > 0.8 && (headMeshDef.weights?.[1] ?? 0) > 0.8,
      'Exported glTF must preserve frozen-unease morph target weights',
    );
    assert.ok(
      headMeshDef.primitives.every((p) => (p.targets?.length ?? 0) === 3 && 'POSITION' in p.targets![0]),
      'Every head primitive must carry 3 glTF POSITION morph targets',
    );

    const lidMeshDef = findMeshDefForNode('Evan_LeftUpperLid');
    assert.deepEqual(lidMeshDef.extras?.targetNames, ['eyeWide', 'eyeSquint', 'lidDroop']);

    const browMeshDef = findMeshDefForNode('Evan_LeftBrow');
    assert.deepEqual(browMeshDef.extras?.targetNames, [
      'browInnerUp',
      'browFurrow',
      'browLower',
      'browGuardArch',
    ]);

    // Sanity check preset coverage
    for (const expr of EVAN_EXPRESSIONS) {
      const ctrl = getExpressionFacialControls(expr.id);
      assert.ok(ctrl.gazeX >= -1 && ctrl.gazeX <= 1);
      assert.ok(ctrl.gazeY >= -1 && ctrl.gazeY <= 1);
    }
  } finally {
    rig.dispose();
  }
});
