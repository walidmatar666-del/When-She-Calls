import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createEnvStreetEnhanced } from './envStreetEnhanced';
import { createEnvSubway, evaluateFluorescentFlicker } from './envSubway';
import { SUBWAY_LAYOUT } from './envSubwayDetails';
import { ENV_STREET_BOUNDS } from '../types';

test('Step 3 Subway (2.4m): constructs 14-step descent, deep void, iron parapet, corner globes, wide sign, tile band & dual teal tubes', () => {
  assert.ok(
    Math.abs(ENV_STREET_BOUNDS.subwayCutout.maxX - ENV_STREET_BOUNDS.subwayCutout.minX - 2.4) < 1e-4,
    'Locked subway cutout must measure 2.40m across',
  );
  const subway = createEnvSubway();
  const street = createEnvStreetEnhanced();
  try {
    assert.ok(subway.bigGroup.children.length >= 3, 'Expected Big layer stairwell meshes');
    assert.ok(subway.mediumGroup.children.length >= 5, 'Expected Medium layer parapet, globes, tile & sign frame');
    assert.ok(subway.smallGroup.children.length >= 7, 'Expected Small layer nosings, sign, dual fluorescent tubes & water meshes');

    const expectedNames = [
      'Env_SubwayConcreteSteps',
      'Env_SubwayOverhangAndLanding',
      'Env_SubwayTunnelVoid',
      'Env_SubwayIronParapet',
      'Env_SubwayCornerGlobes',
      'Env_SubwayTileBand',
      'Env_SubwaySignFrame',
      'Env_SubwayStairNosings',
      'Env_SubwayStationSign',
      'Env_SubwayFluorescentHousing',
      'Env_SubwayFluorescentTube',
      'Env_SubwayFluorescentTubeSecondary',
      'Env_SubwayStepPuddles',
      'Env_SubwayTealOverhangLight',
      'Env_SubwayTealUplightBounce',
    ];
    for (const name of expectedNames) {
      assert.ok(subway.group.getObjectByName(name), `Missing Step 3 subway object: ${name}`);
    }

    // Verify 14 steps drop at least 2.6m underground into the lower tunnel
    const landingMesh = subway.bigGroup.getObjectByName('Env_SubwayOverhangAndLanding') as THREE.Mesh;
    const landingBox = new THREE.Box3().setFromObject(landingMesh);
    assert.ok(
      landingBox.min.y <= SUBWAY_LAYOUT.bottomY - 0.1,
      `Subterranean landing minY=${landingBox.min.y} must descend past -2.66m`,
    );

    // Verify stairwell stays strictly inside 2.4m cutout X bounds
    const ironMesh = subway.mediumGroup.getObjectByName('Env_SubwayIronParapet') as THREE.Mesh;
    const ironBox = new THREE.Box3().setFromObject(ironMesh);
    assert.ok(
      ironBox.min.x >= ENV_STREET_BOUNDS.subwayCutout.minX - 0.02,
      `Iron parapet minX=${ironBox.min.x} encroaches into West storefront walkway`,
    );
    assert.ok(
      ironBox.max.x <= ENV_STREET_BOUNDS.subwayCutout.maxX + 0.02,
      `Iron parapet maxX=${ironBox.max.x} encroaches toward curb`,
    );
    assert.ok(ironBox.max.x - ironBox.min.x > 2.2, 'Expected 2.4m wider parapet span');
    assert.ok(ironBox.max.y > 2.6, 'Corner lamp posts must rise cleanly above 2.6m for sign portal');

    const signMesh = subway.smallGroup.getObjectByName('Env_SubwayStationSign') as THREE.Mesh;
    const signBox = new THREE.Box3().setFromObject(signMesh);
    assert.ok(signBox.max.x - signBox.min.x > 1.8, 'Expected wider ~1.88m porcelain sign');

    // Confirm no sidewalk concrete slabs overlap the 2.4m cutout opening
    for (const meshName of [
      'Env_SidewalkSlabsLight',
      'Env_SidewalkSlabsDark',
      'Env_CrackedSlabs',
    ] as const) {
      const m = street.mediumGroup.getObjectByName(meshName) as THREE.Mesh;
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 3) {
        const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
        const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
        const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
        if (cy > -0.01 && cz > 3.7 && cz < 9.5) {
          assert.ok(
            cx < ENV_STREET_BOUNDS.subwayCutout.minX + 0.02 ||
              cx > ENV_STREET_BOUNDS.subwayCutout.maxX - 0.02,
            `${meshName} triangle overlaps 2.4m cutout`,
          );
        }
      }
    }

    // Verify finite vertices across all geometry
    subway.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const pos = (obj as THREE.Mesh).geometry.getAttribute('position');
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

    // Verify fluorescent flicker curve and update modulation
    const tube = subway.smallGroup.getObjectByName('Env_SubwayFluorescentTube') as THREE.Mesh;
    const tubeMat = tube.material as THREE.MeshStandardMaterial;
    subway.update(0.5, 'night-ambient');
    const steadyIntensity = tubeMat.emissiveIntensity;
    subway.update(2.72, 'night-ambient');
    const sputterIntensity = tubeMat.emissiveIntensity;
    assert.ok(sputterIntensity < steadyIntensity, 'Expected fluorescent flicker dip around 2.72s');
    assert.ok(evaluateFluorescentFlicker(0.5) > 0.85);
  } finally {
    subway.dispose();
    street.dispose();
  }
});

test('Step 3 Subway: GLTFExporter exports stairwell, signage, tile band & ironwork cleanly', async () => {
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

  const subway = createEnvSubway();
  try {
    const exporter = new GLTFExporter();
    const gltf = await new Promise<Record<string, unknown>>((resolve, reject) => {
      exporter.parse(
        subway.group,
        (res) => resolve(res as Record<string, unknown>),
        (err) => reject(err),
        { binary: false, onlyVisible: true },
      );
    });
    const meshes = gltf.meshes as Array<unknown> | undefined;
    assert.ok(meshes && meshes.length >= 10, `Expected >= 10 subway meshes in glTF, got ${meshes?.length}`);
  } finally {
    subway.dispose();
    if (typeof prevDoc === 'undefined') {
      delete (globalThis as Record<string, unknown>).document;
      if (typeof prevHtmlCanvas === 'undefined') {
        delete (globalThis as Record<string, unknown>).HTMLCanvasElement;
      }
    }
  }
});
