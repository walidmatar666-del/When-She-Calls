import * as THREE from 'three';

export interface EnvPropsWeatherTexturePack {
  castIronMap: THREE.Texture;
  castIronBumpMap: THREE.Texture;
  trashBagRoughnessMap: THREE.Texture;
  trashBagBumpMap: THREE.Texture;
  hydrantMap: THREE.Texture;
  hydrantBumpMap: THREE.Texture;
  mistMap: THREE.Texture;
  rainStreakMap: THREE.Texture;
  rippleRingMap: THREE.Texture;
  dispose: () => void;
}

function hash2(ix: number, iy: number, seed: number): number {
  const n = Math.sin((ix + seed * 17) * 127.1 + (iy + seed * 31) * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const n00 = hash2(ix0, iy0, seed);
  const n10 = hash2(ix1, iy0, seed);
  const n01 = hash2(ix0, iy1, seed);
  const n11 = hash2(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmPeriodic(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise(u, v, period, seed + o * 19) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function clampByte(val: number): number {
  return Math.max(0, Math.min(255, Math.round(val)));
}

function makePixelTexture(
  width: number,
  height: number,
  data: Uint8Array,
  colorSpace: THREE.ColorSpace,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.Texture {
  let tex: THREE.Texture;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext?.('2d');
    if (ctx) {
      const clamped = new Uint8ClampedArray(data.length);
      clamped.set(data);
      ctx.putImageData(new ImageData(clamped, width, height), 0, 0);
      tex = new THREE.CanvasTexture(canvas);
    } else {
      tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
    }
  } else {
    tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  }
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = colorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createEnvPropsWeatherTextures(): EnvPropsWeatherTexturePack {
  // 1. Weathered NYC Cast-Iron Streetlamp Patina (128x128)
  const ironSize = 128;
  const ironColor = new Uint8Array(ironSize * ironSize * 4);
  const ironBump = new Uint8Array(ironSize * ironSize * 4);

  for (let y = 0; y < ironSize; y++) {
    const v = y / ironSize;
    for (let x = 0; x < ironSize; x++) {
      const u = x / ironSize;
      const sandGrain = fbmPeriodic(u, v, 14, 4, 13);
      const grime = fbmPeriodic(u, v, 4, 3, 29);
      const rustFleck = Math.max(0, fbmPeriodic(u, v, 8, 3, 47) - 0.63) * 2.7;

      const base = 24 + sandGrain * 18 - grime * 10;
      const r = clampByte(base + rustFleck * 46);
      const g = clampByte(base + 3 + rustFleck * 18);
      const b = clampByte(base + 7);
      const bump = clampByte(112 + sandGrain * 92 - grime * 34);

      const idx = (y * ironSize + x) * 4;
      ironColor[idx] = r;
      ironColor[idx + 1] = g;
      ironColor[idx + 2] = b;
      ironColor[idx + 3] = 255;

      ironBump[idx] = bump;
      ironBump[idx + 1] = bump;
      ironBump[idx + 2] = bump;
      ironBump[idx + 3] = 255;
    }
  }

  // 2. Crinkled Glossy Black Trash Bag Polyethylene (128x128)
  const bagSize = 128;
  const bagRough = new Uint8Array(bagSize * bagSize * 4);
  const bagBump = new Uint8Array(bagSize * bagSize * 4);

  for (let y = 0; y < bagSize; y++) {
    const v = y / bagSize;
    for (let x = 0; x < bagSize; x++) {
      const u = x / bagSize;
      const creaseA = Math.abs(Math.sin((u * 3 + fbmPeriodic(u, v, 4, 3, 61) * 1.4) * Math.PI * 2));
      const creaseB = Math.abs(Math.cos((v * 4 - fbmPeriodic(u, v, 5, 3, 73) * 1.2) * Math.PI * 2));
      const fold = 1 - Math.min(creaseA, creaseB) * 0.72;
      const micro = fbmPeriodic(u, v, 12, 3, 89);

      // Wet polyethylene sheen: glossy 0.14..0.34 roughness
      const roughByte = clampByte(42 + fold * 48 + micro * 22);
      const bumpByte = clampByte(86 + fold * 116 + micro * 28);

      const idx = (y * bagSize + x) * 4;
      bagRough[idx] = roughByte;
      bagRough[idx + 1] = roughByte;
      bagRough[idx + 2] = roughByte;
      bagRough[idx + 3] = 255;

      bagBump[idx] = bumpByte;
      bagBump[idx + 1] = bumpByte;
      bagBump[idx + 2] = bumpByte;
      bagBump[idx + 3] = 255;
    }
  }

  // 3. Weathered NYC Cast-Iron Fire Hydrant Painted Enamel (128x128)
  const hydSize = 128;
  const hydColor = new Uint8Array(hydSize * hydSize * 4);
  const hydBump = new Uint8Array(hydSize * hydSize * 4);

  for (let y = 0; y < hydSize; y++) {
    const v = y / hydSize;
    for (let x = 0; x < hydSize; x++) {
      const u = x / hydSize;
      const grain = fbmPeriodic(u, v, 12, 4, 101);
      const wear = fbmPeriodic(u, v, 5, 3, 113);
      const chip = Math.max(0, wear - 0.68) * 3.1;
      const drip = fbmPeriodic(u * 2.5, v * 0.6, 6, 2, 127);

      const r = clampByte(132 + grain * 26 - drip * 28 - chip * 62);
      const g = clampByte(30 + grain * 10 - drip * 8 + chip * 12);
      const b = clampByte(26 + grain * 9 - drip * 7 + chip * 16);
      const bump = clampByte(116 + grain * 82 - chip * 48);

      const idx = (y * hydSize + x) * 4;
      hydColor[idx] = r;
      hydColor[idx + 1] = g;
      hydColor[idx + 2] = b;
      hydColor[idx + 3] = 255;

      hydBump[idx] = bump;
      hydBump[idx + 1] = bump;
      hydBump[idx + 2] = bump;
      hydBump[idx + 3] = 255;
    }
  }

  // 4. Feathered Radial Creeping Ground Mist Texture (256x256 RGBA, curled vapor wisps)
  const mistSize = 256;
  const mistData = new Uint8Array(mistSize * mistSize * 4);

  for (let y = 0; y < mistSize; y++) {
    const v = y / mistSize;
    const ny = v * 2 - 1;
    for (let x = 0; x < mistSize; x++) {
      const u = x / mistSize;
      const nx = u * 2 - 1;
      const dist = Math.hypot(nx, ny);
      const radial = Math.max(0, Math.min(1, (0.97 - dist) / 0.97));
      const smoothFalloff = radial * radial * (3 - 2 * radial);
      const warpU = fbmPeriodic(u, v, 3, 3, 137);
      const warpV = fbmPeriodic(u + 0.37, v + 0.19, 3, 3, 149);
      const wispBroad = fbmPeriodic(
        u + (warpU - 0.5) * 0.28,
        v + (warpV - 0.5) * 0.28,
        3,
        4,
        151,
      );
      const wispFine = fbmPeriodic(
        u * 1.4 - warpV * 0.22,
        v * 1.4 + warpU * 0.22,
        6,
        3,
        173,
      );
      const tendril = Math.min(1, Math.max(0, wispBroad * 0.72 + wispFine * 0.42 - 0.14));
      const alpha = clampByte(smoothFalloff * (0.34 + tendril * 0.82) * 255);

      const idx = (y * mistSize + x) * 4;
      mistData[idx] = 204;
      mistData[idx + 1] = 220;
      mistData[idx + 2] = 232;
      mistData[idx + 3] = alpha;
    }
  }

  // 5. Diagonal Rain Streak Alpha/Tint Texture (64x128 RGBA)
  const rainW = 64;
  const rainH = 128;
  const rainData = new Uint8Array(rainW * rainH * 4);

  for (let y = 0; y < rainH; y++) {
    const v = y / (rainH - 1);
    const tailFade = Math.sin(v * Math.PI);
    const headBias = 0.45 + 0.55 * (1 - v);
    for (let x = 0; x < rainW; x++) {
      const u = x / (rainW - 1);
      const dx = Math.abs(u - 0.5) * 2;
      const core = Math.max(0, 1 - dx);
      const crisp = Math.pow(core, 2.2);
      const alpha = clampByte(tailFade * headBias * crisp * 235);

      const idx = (y * rainW + x) * 4;
      rainData[idx] = 202;
      rainData[idx + 1] = 224;
      rainData[idx + 2] = 242;
      rainData[idx + 3] = alpha;
    }
  }

  // 6. Concentric Puddle Ripple Ring Texture (128x128 RGBA)
  const ripSize = 128;
  const ripData = new Uint8Array(ripSize * ripSize * 4);

  for (let y = 0; y < ripSize; y++) {
    const ny = (y / (ripSize - 1)) * 2 - 1;
    for (let x = 0; x < ripSize; x++) {
      const nx = (x / (ripSize - 1)) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const outerRing = Math.exp(-Math.pow((r - 0.78) / 0.085, 2));
      const innerRing = Math.exp(-Math.pow((r - 0.48) / 0.065, 2)) * 0.52;
      const edgeFade = r < 0.96 ? 1 : Math.max(0, (1 - r) / 0.04);
      const intensity = Math.min(1, (outerRing + innerRing) * edgeFade);

      const idx = (y * ripSize + x) * 4;
      ripData[idx] = 216;
      ripData[idx + 1] = 232;
      ripData[idx + 2] = 245;
      ripData[idx + 3] = clampByte(intensity * 245);
    }
  }

  const castIronMap = makePixelTexture(ironSize, ironSize, ironColor, THREE.SRGBColorSpace);
  const castIronBumpMap = makePixelTexture(ironSize, ironSize, ironBump, THREE.NoColorSpace);
  const trashBagRoughnessMap = makePixelTexture(bagSize, bagSize, bagRough, THREE.NoColorSpace);
  const trashBagBumpMap = makePixelTexture(bagSize, bagSize, bagBump, THREE.NoColorSpace);
  const hydrantMap = makePixelTexture(hydSize, hydSize, hydColor, THREE.SRGBColorSpace);
  const hydrantBumpMap = makePixelTexture(hydSize, hydSize, hydBump, THREE.NoColorSpace);
  const mistMap = makePixelTexture(
    mistSize,
    mistSize,
    mistData,
    THREE.SRGBColorSpace,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );
  const rainStreakMap = makePixelTexture(
    rainW,
    rainH,
    rainData,
    THREE.SRGBColorSpace,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );
  const rippleRingMap = makePixelTexture(
    ripSize,
    ripSize,
    ripData,
    THREE.SRGBColorSpace,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );

  return {
    castIronMap,
    castIronBumpMap,
    trashBagRoughnessMap,
    trashBagBumpMap,
    hydrantMap,
    hydrantBumpMap,
    mistMap,
    rainStreakMap,
    rippleRingMap,
    dispose: () => {
      castIronMap.dispose();
      castIronBumpMap.dispose();
      trashBagRoughnessMap.dispose();
      trashBagBumpMap.dispose();
      hydrantMap.dispose();
      hydrantBumpMap.dispose();
      mistMap.dispose();
      rainStreakMap.dispose();
      rippleRingMap.dispose();
    },
  };
}
