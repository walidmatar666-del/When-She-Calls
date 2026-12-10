import * as THREE from 'three';

export interface EnvStreetEnhancedTexturePack {
  asphaltMap: THREE.Texture;
  asphaltRoughnessMap: THREE.Texture;
  asphaltBumpMap: THREE.Texture;
  concreteMap: THREE.Texture;
  concreteRoughnessMap: THREE.Texture;
  concreteBumpMap: THREE.Texture;
  ironMap: THREE.Texture;
  ironBumpMap: THREE.Texture;
  puddleHaloAlphaMap: THREE.Texture;
  puddleWaterAlphaMap: THREE.Texture;
  puddleRippleBumpMap: THREE.Texture;
  lanePaintMap: THREE.Texture;
  lanePaintBumpMap: THREE.Texture;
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
    sum += periodicNoise(u, v, period, seed + o * 13) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function clampByte(val: number): number {
  return Math.max(0, Math.min(255, Math.round(val)));
}

function makeTexture(
  size: number,
  data: Uint8Array,
  colorSpace: THREE.ColorSpace,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.Texture {
  let tex: THREE.Texture;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext?.('2d');
    if (ctx) {
      const clamped = new Uint8ClampedArray(data.length);
      clamped.set(data);
      ctx.putImageData(new ImageData(clamped, size, size), 0, 0);
      tex = new THREE.CanvasTexture(canvas);
    } else {
      tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    }
  } else {
    tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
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

/**
 * Generates high-resolution (512px) procedural urban street textures,
 * feathered radial puddle masks, concentric raindrop ripple bump maps,
 * and chipped paint maps for the Enhanced (After) street module.
 */
export function createEnvStreetEnhancedTextures(): EnvStreetEnhancedTexturePack {
  // 1. High-Res 512px Wet Aggregate Asphalt (Albedo, Roughness, Bump)
  const asphaltSize = 512;
  const asphaltColor = new Uint8Array(asphaltSize * asphaltSize * 4);
  const asphaltRough = new Uint8Array(asphaltSize * asphaltSize * 4);
  const asphaltBump = new Uint8Array(asphaltSize * asphaltSize * 4);
  const tireTrackCenters = [0.198, 0.36, 0.64, 0.802];

  for (let y = 0; y < asphaltSize; y++) {
    const v = y / asphaltSize;
    for (let x = 0; x < asphaltSize; x++) {
      const u = x / asphaltSize;
      const idx = (y * asphaltSize + x) * 4;

      const macroGrime = fbmPeriodic(u, v, 5, 4, 7);
      const mediumPebble = fbmPeriodic(u, v, 36, 3, 23);
      const fineAggregate = fbmPeriodic(u, v, 96, 2, 47);
      const microSpeck = hash2(x, y, 61);
      // Exposed pale quartz flecks in worn asphalt
      const quartzFleck = microSpeck > 0.965 && mediumPebble > 0.45 ? (microSpeck - 0.965) * 420 : 0;

      let tireWear = 0;
      for (const center of tireTrackCenters) {
        const dist = Math.abs(u - center);
        const band = Math.exp(-(dist * dist) / (2 * 0.044 * 0.044));
        tireWear = Math.max(tireWear, band);
      }
      const gutterEdge = Math.min(u, 1 - u);
      const gutterDamp = gutterEdge < 0.1 ? 1 - gutterEdge / 0.1 : 0;

      const oilPatch = Math.max(0, fbmPeriodic(u, v, 7, 3, 89) - 0.54) * 2.4;
      const oilStrength = Math.min(1, oilPatch * (0.4 + 0.6 * tireWear));
      const dampPocket = Math.max(0, fbmPeriodic(u, v, 8, 3, 113) - 0.56) * 2.2;

      let lum =
        38 +
        (macroGrime - 0.5) * 20 +
        (mediumPebble - 0.5) * 22 +
        (fineAggregate - 0.5) * 16 +
        (microSpeck - 0.5) * 12 +
        quartzFleck;
      lum -= tireWear * 12.0;
      lum -= gutterDamp * 13.0;
      lum -= oilStrength * 9.0;
      lum -= dampPocket * 6.5;

      asphaltColor[idx] = clampByte(lum * 0.94 + oilStrength * 3.5);
      asphaltColor[idx + 1] = clampByte(lum * 0.98 + (1 - tireWear) * 1.5);
      asphaltColor[idx + 2] = clampByte(lum * 1.08 + gutterDamp * 4.0 + oilStrength * 5.0);
      asphaltColor[idx + 3] = 255;

      const rVal = clampByte(
        212 +
          (mediumPebble - 0.5) * 38 -
          tireWear * 72 -
          gutterDamp * 94 -
          oilStrength * 84 -
          dampPocket * 62,
      );
      asphaltRough[idx] = rVal;
      asphaltRough[idx + 1] = rVal;
      asphaltRough[idx + 2] = rVal;
      asphaltRough[idx + 3] = 255;

      const bVal = clampByte(
        128 +
          (mediumPebble - 0.5) * 110 * (1 - tireWear * 0.35) +
          (fineAggregate - 0.5) * 85 +
          (microSpeck - 0.5) * 65 +
          quartzFleck * 1.4,
      );
      asphaltBump[idx] = bVal;
      asphaltBump[idx + 1] = bVal;
      asphaltBump[idx + 2] = bVal;
      asphaltBump[idx + 3] = 255;
    }
  }

  // 2. High-Res 512px Weathered Sidewalk Concrete (Albedo, Roughness, Bump)
  const concreteSize = 512;
  const concreteColor = new Uint8Array(concreteSize * concreteSize * 4);
  const concreteRough = new Uint8Array(concreteSize * concreteSize * 4);
  const concreteBump = new Uint8Array(concreteSize * concreteSize * 4);

  for (let y = 0; y < concreteSize; y++) {
    const v = y / concreteSize;
    for (let x = 0; x < concreteSize; x++) {
      const u = x / concreteSize;
      const idx = (y * concreteSize + x) * 4;

      const stainMacro = fbmPeriodic(u, v, 4, 4, 131);
      const pitting = fbmPeriodic(u, v, 32, 3, 151);
      const trowelGrain = fbmPeriodic(u, v, 72, 2, 173);
      const grit = hash2(x, y, 193);
      const streak = fbmPeriodic(u * 2, v * 0.5, 5, 3, 211);
      const crackLine = Math.abs(fbmPeriodic(u, v, 6, 4, 233) - 0.5);
      const crackMask = crackLine < 0.014 ? 1 - crackLine / 0.014 : 0;

      let base =
        72 +
        (stainMacro - 0.5) * 30 +
        (pitting - 0.5) * 20 +
        (trowelGrain - 0.5) * 14 +
        (grit - 0.5) * 10;
      if (streak > 0.6) base -= (streak - 0.6) * 38;
      base -= crackMask * 26;

      const rustShift = Math.max(0, stainMacro - 0.56) * 20;
      concreteColor[idx] = clampByte(base * 0.94 + rustShift);
      concreteColor[idx + 1] = clampByte(base * 0.99 + rustShift * 0.45);
      concreteColor[idx + 2] = clampByte(base * 1.05 - rustShift * 0.3);
      concreteColor[idx + 3] = 255;

      const rough = clampByte(
        214 + (pitting - 0.5) * 32 - (streak > 0.6 ? (streak - 0.6) * 105 : 0),
      );
      concreteRough[idx] = rough;
      concreteRough[idx + 1] = rough;
      concreteRough[idx + 2] = rough;
      concreteRough[idx + 3] = 255;

      const pitDrop = pitting < 0.34 ? (0.34 - pitting) * 150 : 0;
      const bump = clampByte(
        136 +
          (trowelGrain - 0.5) * 65 +
          (pitting - 0.5) * 85 -
          pitDrop -
          crackMask * 90,
      );
      concreteBump[idx] = bump;
      concreteBump[idx + 1] = bump;
      concreteBump[idx + 2] = bump;
      concreteBump[idx + 3] = 255;
    }
  }

  // 3. 256px Cast Iron & Diamond Plate (Albedo + Bump)
  const ironSize = 256;
  const ironColor = new Uint8Array(ironSize * ironSize * 4);
  const ironBump = new Uint8Array(ironSize * ironSize * 4);
  for (let y = 0; y < ironSize; y++) {
    const v = y / ironSize;
    for (let x = 0; x < ironSize; x++) {
      const u = x / ironSize;
      const idx = (y * ironSize + x) * 4;
      const rustNoise = fbmPeriodic(u, v, 8, 4, 251);
      const grain = hash2(x, y, 277);
      const gx = ((u * 18) % 1) - 0.5;
      const gy = ((v * 18) % 1) - 0.5;
      const diamond = Math.abs(gx) + Math.abs(gy) < 0.27 ? 1 : 0;

      const rust = Math.max(0, rustNoise - 0.5) * 2.2;
      const base = 38 + (grain - 0.5) * 12 + diamond * 12;
      ironColor[idx] = clampByte(base + rust * 34);
      ironColor[idx + 1] = clampByte(base + rust * 12);
      ironColor[idx + 2] = clampByte(base * 1.06 - rust * 6);
      ironColor[idx + 3] = 255;

      const bump = clampByte(115 + diamond * 88 + (grain - 0.5) * 40);
      ironBump[idx] = bump;
      ironBump[idx + 1] = bump;
      ironBump[idx + 2] = bump;
      ironBump[idx + 3] = 255;
    }
  }

  // 4. Feathered Radial Alpha Maps for Damp-Asphalt Halo & Standing Puddle Water (256x256)
  // UVs use [0.5 + 0.5*cos, 0.5 + 0.5*sin] so radius r=1.0 is the outer polygon edge
  const maskSize = 256;
  const haloAlpha = new Uint8Array(maskSize * maskSize * 4);
  const waterAlpha = new Uint8Array(maskSize * maskSize * 4);

  for (let y = 0; y < maskSize; y++) {
    const ny = (y / (maskSize - 1)) * 2 - 1;
    for (let x = 0; x < maskSize; x++) {
      const nx = (x / (maskSize - 1)) * 2 - 1;
      const idx = (y * maskSize + x) * 4;

      const u = x / maskSize;
      const v = y / maskSize;
      const r = Math.hypot(nx, ny);
      const edgeNoise = (fbmPeriodic(u, v, 5, 3, 307) - 0.5) * 0.22;

      // Halo: solid damp ring mid-band fading smoothly from r=0.58 to r=0.96
      const rHalo = r + edgeNoise * 0.6;
      const haloFalloff =
        rHalo >= 0.96 ? 0 : rHalo <= 0.45 ? 0.92 : 0.92 * (1 - (rHalo - 0.45) / (0.96 - 0.45));
      const hVal = clampByte(Math.pow(Math.max(0, haloFalloff), 1.25) * 235);
      haloAlpha[idx] = hVal;
      haloAlpha[idx + 1] = hVal;
      haloAlpha[idx + 2] = hVal;
      haloAlpha[idx + 3] = 255;

      // Water surface: crisp reflective core feathering softly along outer shoreline (0.76..0.96)
      const rWater = r + edgeNoise * 0.42;
      const wFactor =
        rWater <= 0.72
          ? 1.0
          : rWater >= 0.96
            ? 0.0
            : 1.0 - (rWater - 0.72) / (0.96 - 0.72);
      const wVal = clampByte(Math.pow(Math.max(0, wFactor), 1.4) * 246);
      waterAlpha[idx] = wVal;
      waterAlpha[idx + 1] = wVal;
      waterAlpha[idx + 2] = wVal;
      waterAlpha[idx + 3] = 255;
    }
  }

  // 5. Concentric Raindrop Ripple Bump Map (256x256, tileable)
  const rippleSize = 256;
  const rippleBump = new Uint8Array(rippleSize * rippleSize * 4);
  const drops = [
    { x: 0.24, y: 0.28, freq: 38, amp: 1.15, radius: 0.25 },
    { x: 0.68, y: 0.34, freq: 44, amp: 1.05, radius: 0.22 },
    { x: 0.46, y: 0.72, freq: 36, amp: 1.15, radius: 0.26 },
    { x: 0.82, y: 0.78, freq: 42, amp: 0.95, radius: 0.21 },
    { x: 0.18, y: 0.76, freq: 46, amp: 0.95, radius: 0.19 },
    { x: 0.5, y: 0.2, freq: 40, amp: 0.9, radius: 0.2 },
  ];

  for (let y = 0; y < rippleSize; y++) {
    const v = y / rippleSize;
    for (let x = 0; x < rippleSize; x++) {
      const u = x / rippleSize;
      const idx = (y * rippleSize + x) * 4;
      let wave = 0;
      for (const d of drops) {
        // Periodic wrapped distance in [0..1)
        let dx = Math.abs(u - d.x);
        let dy = Math.abs(v - d.y);
        if (dx > 0.5) dx = 1 - dx;
        if (dy > 0.5) dy = 1 - dy;
        const dist = Math.hypot(dx, dy);
        if (dist < d.radius) {
          const env = Math.cos((dist / d.radius) * Math.PI * 0.5);
          wave += Math.sin(dist * d.freq * Math.PI) * env * env * d.amp;
        }
      }
      // Subtle wind micro-chop
      const chop = (fbmPeriodic(u, v, 14, 2, 353) - 0.5) * 0.14;
      const bVal = clampByte(128 + (wave + chop) * 84);
      rippleBump[idx] = bVal;
      rippleBump[idx + 1] = bVal;
      rippleBump[idx + 2] = bVal;
      rippleBump[idx + 3] = 255;
    }
  }

  // 6. Chipped & Weathered Road Paint Map (256x256)
  const paintSize = 256;
  const paintColor = new Uint8Array(paintSize * paintSize * 4);
  const paintBump = new Uint8Array(paintSize * paintSize * 4);
  for (let y = 0; y < paintSize; y++) {
    const v = y / paintSize;
    for (let x = 0; x < paintSize; x++) {
      const u = x / paintSize;
      const idx = (y * paintSize + x) * 4;
      const chipNoise = fbmPeriodic(u, v, 8, 4, 409);
      const grime = fbmPeriodic(u, v, 4, 3, 431);
      const speck = hash2(x, y, 449);
      const peeled = chipNoise < 0.36;

      if (peeled) {
        // Dark asphalt bleeding through chipped paint
        const lum = 34 + (speck - 0.5) * 12;
        paintColor[idx] = clampByte(lum * 0.94);
        paintColor[idx + 1] = clampByte(lum * 0.98);
        paintColor[idx + 2] = clampByte(lum * 1.06);
        paintColor[idx + 3] = 255;
        paintBump[idx] = 80;
        paintBump[idx + 1] = 80;
        paintBump[idx + 2] = 80;
        paintBump[idx + 3] = 255;
      } else {
        const lum = 122 + (grime - 0.5) * 32 + (speck - 0.5) * 14;
        paintColor[idx] = clampByte(lum * 0.96);
        paintColor[idx + 1] = clampByte(lum * 0.97);
        paintColor[idx + 2] = clampByte(lum * 0.92);
        paintColor[idx + 3] = 255;
        const bVal = clampByte(168 + (speck - 0.5) * 28);
        paintBump[idx] = bVal;
        paintBump[idx + 1] = bVal;
        paintBump[idx + 2] = bVal;
        paintBump[idx + 3] = 255;
      }
    }
  }

  const asphaltMap = makeTexture(asphaltSize, asphaltColor, THREE.SRGBColorSpace);
  const asphaltRoughnessMap = makeTexture(asphaltSize, asphaltRough, THREE.NoColorSpace);
  const asphaltBumpMap = makeTexture(asphaltSize, asphaltBump, THREE.NoColorSpace);

  const concreteMap = makeTexture(concreteSize, concreteColor, THREE.SRGBColorSpace);
  const concreteRoughnessMap = makeTexture(concreteSize, concreteRough, THREE.NoColorSpace);
  const concreteBumpMap = makeTexture(concreteSize, concreteBump, THREE.NoColorSpace);

  const ironMap = makeTexture(ironSize, ironColor, THREE.SRGBColorSpace);
  const ironBumpMap = makeTexture(ironSize, ironBump, THREE.NoColorSpace);

  const puddleHaloAlphaMap = makeTexture(
    maskSize,
    haloAlpha,
    THREE.NoColorSpace,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );
  const puddleWaterAlphaMap = makeTexture(
    maskSize,
    waterAlpha,
    THREE.NoColorSpace,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );
  const puddleRippleBumpMap = makeTexture(rippleSize, rippleBump, THREE.NoColorSpace);

  const lanePaintMap = makeTexture(paintSize, paintColor, THREE.SRGBColorSpace);
  const lanePaintBumpMap = makeTexture(paintSize, paintBump, THREE.NoColorSpace);

  return {
    asphaltMap,
    asphaltRoughnessMap,
    asphaltBumpMap,
    concreteMap,
    concreteRoughnessMap,
    concreteBumpMap,
    ironMap,
    ironBumpMap,
    puddleHaloAlphaMap,
    puddleWaterAlphaMap,
    puddleRippleBumpMap,
    lanePaintMap,
    lanePaintBumpMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltRoughnessMap.dispose();
      asphaltBumpMap.dispose();
      concreteMap.dispose();
      concreteRoughnessMap.dispose();
      concreteBumpMap.dispose();
      ironMap.dispose();
      ironBumpMap.dispose();
      puddleHaloAlphaMap.dispose();
      puddleWaterAlphaMap.dispose();
      puddleRippleBumpMap.dispose();
      lanePaintMap.dispose();
      lanePaintBumpMap.dispose();
    },
  };
}
