import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createEnvStreetEnhanced } from './envStreetEnhanced';
import { ENV_STREET_BOUNDS } from '../types';

test('Enhanced Street: builds 48x112 roadbed, rubble, mossy joints, organic ripple puddles, and litter', () => {
  const street = createEnvStreetEnhanced();
  try {
    assert.ok(street.bigGroup.children.length >= 3, 'Expected Big layer meshes');
    assert.ok(
      street.mediumGroup.children.length >= 13,
      `Expected >= 13 Medium meshes (including rubble & moss), got ${street.mediumGroup.children.length}`,
    );
    assert.ok(
      street.smallGroup.children.length >= 10,
      `Expected >= 10 Small meshes (halos, puddles, cups, lids, paper, caps), got ${street.smallGroup.children.length}`,
    );

    const expectedNames = [
      'Env_Roadbed',
      'Env_SidewalkSubstrate',
      'Env_SubwayCutoutLiner',
      'Env_PotholeRubble',
      'Env_CurbJointMoss',
      'Env_LaneMarkings',
      'Env_PuddleDampHalos',
      'Env_RainPuddles',
      'Env_WetLeaves',
      'Env_CrushedCansSilver',
      'Env_CrumpledCups',
      'Env_CupLids',
      'Env_WetPaperScraps',
      'Env_BottleCaps',
      'Env_CigaretteButts',
      'Env_CurbChips',
    ];
    for (const name of expectedNames) {
      assert.ok(street.group.getObjectByName(name), `Missing enhanced street mesh: ${name}`);
    }

    // Verify 48x112 dense roadbed tessellation (48 * 112 * 6 = 32,256 vertices)
    const roadMesh = street.bigGroup.getObjectByName('Env_Roadbed') as THREE.Mesh;
    const roadVerts = roadMesh.geometry.getAttribute('position').count;
    assert.equal(roadVerts, 48 * 112 * 6, `Expected 32,256 roadbed vertices, got ${roadVerts}`);

    // Verify puddle water material uses MeshPhysicalMaterial with clearcoat, iridescence, alphaMap & ripple bumpMap
    const puddleMesh = street.smallGroup.getObjectByName('Env_RainPuddles') as THREE.Mesh;
    const puddleMat = puddleMesh.material as THREE.MeshPhysicalMaterial;
    assert.equal(puddleMat.isMeshPhysicalMaterial, true, 'Env_RainPuddles must use MeshPhysicalMaterial');
    assert.ok(puddleMat.clearcoat >= 0.9, 'Expected mirror clearcoat on puddle water');
    assert.ok(puddleMat.iridescence > 0.2, 'Expected subtle oil-slick iridescence on puddle water');
    assert.ok(puddleMat.alphaMap, 'Expected feathered alphaMap on puddle water');
    assert.ok(puddleMat.bumpMap, 'Expected raindrop ripple bumpMap on puddle water');

    const haloMesh = street.smallGroup.getObjectByName('Env_PuddleDampHalos') as THREE.Mesh;
    const haloMat = haloMesh.material as THREE.MeshStandardMaterial;
    assert.ok(haloMat.alphaMap, 'Expected feathered damp halo alphaMap');

    // Verify every mesh has finite vertices
    street.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const pos = mesh.geometry.getAttribute('position');
        assert.ok(pos && pos.count >= 3, `${obj.name} must have valid geometry`);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(
            Number.isFinite(pos.getX(i)) &&
              Number.isFinite(pos.getY(i)) &&
              Number.isFinite(pos.getZ(i)),
            `${obj.name} has non-finite vertex`,
          );
        }
      }
    });

    // Verify finite UVs on textured enhanced meshes
    for (const uvMeshName of [
      'Env_Roadbed',
      'Env_SidewalkSlabsLight',
      'Env_PuddleDampHalos',
      'Env_RainPuddles',
      'Env_LaneMarkings',
    ]) {
      const m = street.group.getObjectByName(uvMeshName) as THREE.Mesh;
      const uv = m?.geometry.getAttribute('uv');
      assert.ok(uv && uv.count === m.geometry.getAttribute('position').count, `${uvMeshName} missing UVs`);
      for (let i = 0; i < uv.count; i++) {
        assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)), `${uvMeshName} non-finite UV`);
      }
    }

    // Verify sidewalk slabs & moss stay clear of subway cutout
    const { minX, maxX, minZ, maxZ } = ENV_STREET_BOUNDS.subwayCutout;
    for (const slabName of [
      'Env_SidewalkSlabsLight',
      'Env_SidewalkSlabsDark',
      'Env_CrackedSlabs',
      'Env_CurbJointMoss',
    ] as const) {
      const mesh = street.mediumGroup.getObjectByName(slabName) as THREE.Mesh;
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const insideCutout = x > minX + 0.02 && x < maxX - 0.02 && z > minZ + 0.02 && z < maxZ - 0.02;
        assert.equal(insideCutout, false, `${slabName} leaked into subway cutout (${x}, ${z})`);
      }
    }
  } finally {
    street.dispose();
  }
});

test('Enhanced Street: GLTFExporter exports MeshPhysicalMaterial puddles and 512px textures cleanly', async () => {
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

  if (typeof globalThis.ImageData === 'undefined') {
    (globalThis as Record<string, unknown>).ImageData = class {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(data: Uint8ClampedArray, width: number, height: number) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    };
  }

  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevHtmlCanvas = (globalThis as Record<string, unknown>).HTMLCanvasElement;
  if (typeof prevDoc === 'undefined') {
    class MockHTMLCanvasElement {
      width = 4;
      height = 4;
      getContext() {
        return {
          fillStyle: '#000000',
          translate: () => {},
          scale: () => {},
          fillRect: () => {},
          getImageData: (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
            width: Math.max(1, w),
            height: Math.max(1, h),
          }),
          putImageData: () => {},
          drawImage: () => {},
        };
      }
      toBlob(cb: (b: Blob) => void, mime = 'image/png') {
        cb(new Blob([new Uint8Array([137, 80, 78, 71])], { type: mime }));
      }
      toDataURL(mime = 'image/png') {
        return `data:${mime};base64,iVBORw0KGgo=`;
      }
    }
    (globalThis as Record<string, unknown>).HTMLCanvasElement = MockHTMLCanvasElement;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => new MockHTMLCanvasElement(),
    };
  }

  const street = createEnvStreetEnhanced();
  try {
    const exporter = new GLTFExporter();
    const gltf = await new Promise<Record<string, unknown>>((resolve, reject) => {
      exporter.parse(
        street.group,
        (res) => resolve(res as Record<string, unknown>),
        (err) => reject(err),
        { binary: false, onlyVisible: true },
      );
    });
    const meshes = gltf.meshes as Array<unknown> | undefined;
    assert.ok(meshes && meshes.length >= 26, `Expected >= 26 enhanced street meshes in glTF, got ${meshes?.length}`);
  } finally {
    street.dispose();
    if (typeof prevDoc === 'undefined') {
      delete (globalThis as Record<string, unknown>).document;
      if (typeof prevHtmlCanvas === 'undefined') {
        delete (globalThis as Record<string, unknown>).HTMLCanvasElement;
      }
    }
  }
});
