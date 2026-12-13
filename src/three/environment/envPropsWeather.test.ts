import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  createCreepingMistSpecs,
  createEnvPropsWeather,
  createRainStreakSpecs,
  HYDRANT_SPEC,
  STREETLAMP_SPECS,
  TRASH_MOUND_SPECS,
} from './index';
import { ENV_STREET_BOUNDS } from '../types';

test('Step 4 Props & Weather: places 1 hero amber lamp + 3 receding lamps along East curb with decay=2 lights', () => {
  const rig = createEnvPropsWeather();
  try {
    assert.equal(STREETLAMP_SPECS.length, 4);
    assert.equal(STREETLAMP_SPECS.filter((l) => l.isHero).length, 1);
    for (const lamp of STREETLAMP_SPECS) {
      assert.ok(lamp.x > ENV_STREET_BOUNDS.roadHalfWidth + 0.14);
    }

    const heroLight = rig.smallGroup.getObjectByName('Env_HeroStreetlampLight') as THREE.PointLight;
    assert.ok(heroLight instanceof THREE.PointLight);
    assert.equal(heroLight.decay, 2);

    const recedingLights: THREE.PointLight[] = [];
    rig.smallGroup.traverse((obj) => {
      if (obj instanceof THREE.PointLight && obj.name.startsWith('Env_RecedingStreetlampLight_')) {
        recedingLights.push(obj);
        assert.equal(obj.decay, 2);
      }
    });
    assert.equal(recedingLights.length, 3);

    rig.update(0.35, 'night-ambient');
    assert.ok(heroLight.intensity > recedingLights[0].intensity);
  } finally {
    rig.dispose();
  }
});

test('Step 4 Props & Weather: seats NYC fire hydrant and trash bag mounds clear of Evan and 2.4m subway cutout', () => {
  const rig = createEnvPropsWeather();
  try {
    const cutout = ENV_STREET_BOUNDS.subwayCutout;

    assert.ok(HYDRANT_SPEC.x < -ENV_STREET_BOUNDS.roadHalfWidth - 0.18);
    assert.ok(Math.abs(HYDRANT_SPEC.x - -4.65) > 0.75);
    assert.ok(HYDRANT_SPEC.z < cutout.minZ - 1.0);

    for (const mound of TRASH_MOUND_SPECS) {
      assert.ok(Math.abs(mound.cx) > ENV_STREET_BOUNDS.roadHalfWidth + 0.35);
      const inCutoutX = mound.cx >= cutout.minX - 0.2 && mound.cx <= cutout.maxX + 0.2;
      const inCutoutZ = mound.cz >= cutout.minZ - 0.2 && mound.cz <= cutout.maxZ + 0.2;
      assert.equal(inCutoutX && inCutoutZ, false);
    }

    assert.ok(rig.mediumGroup.getObjectByName('Env_CastIronStreetlamps'));
    assert.ok(rig.mediumGroup.getObjectByName('Env_FireHydrant'));
    assert.ok(rig.mediumGroup.getObjectByName('Env_TrashBagMounds'));
  } finally {
    rig.dispose();
  }
});

test('Step 4 Props & Weather: renders sheltered diagonal rain, creeping mist, and animated puddle ripples', () => {
  const rig = createEnvPropsWeather();
  try {
    const cutout = ENV_STREET_BOUNDS.subwayCutout;

    const rain = rig.smallGroup.getObjectByName('Env_RainStreaks') as THREE.InstancedMesh;
    const mist = rig.smallGroup.getObjectByName('Env_GroundMist') as THREE.Group;
    const ripples = rig.smallGroup.getObjectByName('Env_PuddleRipples') as THREE.InstancedMesh;

    assert.ok(rain instanceof THREE.InstancedMesh);
    assert.ok(rain.count >= 800);
    assert.ok(mist.children.length >= 16);
    assert.ok(
      mist.children.some((c) => c.position.y >= 1.4 && c.position.z >= -2.5),
      'Northern mist wall should include elevated cards above 1.4m to conceal Evan',
    );
    const subwayMist = createCreepingMistSpecs().filter(
      (s) => s.baseZ >= 2.0 && s.baseX < -1.0,
    );
    assert.ok(subwayMist.length >= 2);
    for (const sm of subwayMist) {
      assert.ok(
        sm.baseOpacityNight <= 0.1,
        `Subway-area mist should remain subtle (<=0.10), got ${sm.baseOpacityNight}`,
      );
    }
    assert.ok(ripples instanceof THREE.InstancedMesh);
    assert.ok(ripples.count >= 20);

    const specs = createRainStreakSpecs(960);
    const shelteredSpecs = specs.filter(
      (s) =>
        s.baseX >= cutout.minX - 0.1 &&
        s.baseX <= cutout.maxX + 0.1 &&
        s.baseZ >= 7.45 &&
        s.baseZ <= cutout.maxZ,
    );
    assert.ok(shelteredSpecs.length > 0);
    for (const s of shelteredSpecs) {
      assert.ok(s.yMin > 0.2, `Expected sheltered rain yMin > 0.2, got ${s.yMin}`);
    }

    const mA = new THREE.Matrix4();
    const mB = new THREE.Matrix4();
    const rA = new THREE.Matrix4();
    const rB = new THREE.Matrix4();

    rig.update(0.2, 'night-ambient');
    rain.getMatrixAt(0, mA);
    ripples.getMatrixAt(0, rA);
    const mistX0 = mist.children[0].position.x;

    rig.update(0.85, 'night-ambient');
    rain.getMatrixAt(0, mB);
    ripples.getMatrixAt(0, rB);
    const mistX1 = mist.children[0].position.x;

    assert.equal(mA.equals(mB), false);
    assert.equal(rA.equals(rB), false);
    assert.notEqual(mistX0, mistX1);
  } finally {
    rig.dispose();
  }
});

test('Step 4 Props & Weather: exports finite geometry and instanced weather cleanly via GLTFExporter', async () => {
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

  const rig = createEnvPropsWeather();
  try {
    rig.group.traverse((obj) => {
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

    const exporter = new GLTFExporter();
    const gltf = await new Promise<Record<string, unknown>>((resolve, reject) => {
      exporter.parse(
        rig.group,
        (res) => resolve(res as Record<string, unknown>),
        (err) => reject(err),
        { binary: false, onlyVisible: true },
      );
    });
    const meshes = gltf.meshes as Array<unknown> | undefined;
    assert.ok(meshes && meshes.length >= 6, `Expected >= 6 Step 4 meshes in glTF, got ${meshes?.length}`);
  } finally {
    rig.dispose();
    if (typeof prevDoc === 'undefined') {
      delete (globalThis as Record<string, unknown>).document;
      if (typeof prevHtmlCanvas === 'undefined') {
        delete (globalThis as Record<string, unknown>).HTMLCanvasElement;
      }
    }
  }
});
