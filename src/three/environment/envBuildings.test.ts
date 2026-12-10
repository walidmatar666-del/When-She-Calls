import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createEnvBuildings } from './envBuildings';
import { BUILDING_LOTS } from './envBuildingDetails';
import { ENV_STREET_BOUNDS } from '../types';

test('Step 2 Buildings: constructs Big, Medium, Small brownstone & brick layers cleanly', () => {
  const buildings = createEnvBuildings();
  try {
    assert.ok(buildings.bigGroup.children.length >= 5, 'Expected Big massing meshes');
    assert.ok(buildings.mediumGroup.children.length >= 4, 'Expected Medium stoop/cornice/fire-escape meshes');
    assert.ok(buildings.smallGroup.children.length >= 7, 'Expected Small glazing/conduit/grime meshes');

    const expectedMeshes = [
      'Env_Buildings_RedBrickMassing',
      'Env_Buildings_BrownstoneMassing',
      'Env_Buildings_CharcoalMassing',
      'Env_Buildings_StonePlinths',
      'Env_Buildings_RoofCoping',
      'Env_Buildings_RecessedCavities',
      'Env_Buildings_CornicesSillsLintels',
      'Env_Buildings_Stoops',
      'Env_Buildings_WindowSashes',
      'Env_Buildings_FireEscapesAndRailings',
      'Env_Buildings_DarkGlass',
      'Env_Buildings_AmberLitWindows',
      'Env_Buildings_DimAmberWindows',
      'Env_Buildings_EntryDoors',
      'Env_Buildings_BrassBuzzers',
      'Env_Buildings_DownspoutsAndConduit',
      'Env_Buildings_RunoffGrime',
    ];

    for (const name of expectedMeshes) {
      assert.ok(buildings.group.getObjectByName(name), `Missing expected building mesh: ${name}`);
    }

    // Verify finite vertices and UVs on every mesh
    buildings.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const pos = mesh.geometry.getAttribute('position');
        assert.ok(pos && pos.count >= 3, `${obj.name} must have geometry`);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(
            Number.isFinite(pos.getX(i)) &&
              Number.isFinite(pos.getY(i)) &&
              Number.isFinite(pos.getZ(i)),
            `${obj.name} has non-finite vertex`,
          );
        }
        const uv = mesh.geometry.getAttribute('uv');
        if (uv) {
          assert.equal(uv.count, pos.count, `${obj.name} UV count mismatch`);
          for (let i = 0; i < uv.count; i++) {
            assert.ok(
              Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)),
              `${obj.name} has non-finite UV`,
            );
          }
        }
      }
    });

    // Verify 3-4 dim amber lit windows exist across the block
    const totalLit = BUILDING_LOTS.reduce((acc, lot) => acc + lot.litWindows.length, 0);
    assert.ok(totalLit >= 3 && totalLit <= 5, `Expected 3-5 lit amber windows, got ${totalLit}`);
  } finally {
    buildings.dispose();
  }
});

test('Step 2 Buildings: respects building lines, sidewalk cutout walkway clearance & overhead ladder clearance', () => {
  const buildings = createEnvBuildings();
  try {
    const outerX = ENV_STREET_BOUNDS.roadHalfWidth + ENV_STREET_BOUNDS.sidewalkWidth; // 6.8m
    const cutout = ENV_STREET_BOUNDS.subwayCutout;

    // Verify no Big massing encroaches onto the road or sidewalk beyond building plinth/pilaster tolerance
    for (const massName of [
      'Env_Buildings_RedBrickMassing',
      'Env_Buildings_BrownstoneMassing',
      'Env_Buildings_CharcoalMassing',
    ]) {
      const mesh = buildings.bigGroup.getObjectByName(massName) as THREE.Mesh;
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        assert.ok(
          Math.abs(x) >= outerX - 0.09,
          `${massName} encroached past building line at x=${x.toFixed(3)}`,
        );
      }
    }

    // Verify stoops, plinths, and railings in cutout zone (z in [3.6, 9.6], x < 0)
    // do not protrude more than 0.25m from x = -6.8, preserving >= 0.90m of the 1.15m walkway
    for (const checkName of [
      'Env_Buildings_Stoops',
      'Env_Buildings_StonePlinths',
      'Env_Buildings_FireEscapesAndRailings',
      'Env_Buildings_DownspoutsAndConduit',
    ]) {
      const mesh = buildings.group.getObjectByName(checkName) as THREE.Mesh;
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const inCutoutBand = x < 0 && z >= cutout.minZ - 0.15 && z <= cutout.maxZ + 0.15;
        if (inCutoutBand && y < 2.4) {
          assert.ok(
            x <= -outerX + 0.28,
            `${checkName} ground-level vertex at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) narrows cutout walkway`,
          );
        }
        // Any vertex projecting > 0.35m off the facade on the Right or Left must either be a stoop/rail or >= 2.5m overhead
        if (checkName === 'Env_Buildings_FireEscapesAndRailings') {
          const projFromWall = outerX - Math.abs(x);
          if (projFromWall > 0.3 && Math.abs(x) < outerX) {
            const isFireEscapeHeight = y >= 2.5;
            const isGroundStoopRail = y <= 1.85;
            assert.ok(
              isFireEscapeHeight || isGroundStoopRail,
              `Unexpected iron projection height y=${y.toFixed(2)}`,
            );
          }
        }
      }
    }
  } finally {
    buildings.dispose();
  }
});

test('Step 2 Buildings: GLTFExporter exports textured facades and ironwork cleanly', async () => {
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

  const buildings = createEnvBuildings();
  try {
    const exporter = new GLTFExporter();
    const gltf = await new Promise<Record<string, unknown>>((resolve, reject) => {
      exporter.parse(
        buildings.group,
        (res) => resolve(res as Record<string, unknown>),
        (err) => reject(err),
        { binary: false, onlyVisible: true },
      );
    });
    const meshes = gltf.meshes as Array<unknown> | undefined;
    assert.ok(meshes && meshes.length >= 16, `Expected >= 16 exported building meshes, got ${meshes?.length}`);
  } finally {
    buildings.dispose();
    if (typeof prevDoc === 'undefined') {
      delete (globalThis as Record<string, unknown>).document;
      if (typeof prevHtmlCanvas === 'undefined') {
        delete (globalThis as Record<string, unknown>).HTMLCanvasElement;
      }
    }
  }
});
