import * as THREE from 'three';

export interface EnvBuildingTexturePack {
  brickMap: THREE.Texture;
  brickRoughnessMap: THREE.Texture;
  brickBumpMap: THREE.Texture;
  brownstoneMap: THREE.Texture;
  brownstoneRoughnessMap: THREE.Texture;
  brownstoneBumpMap: THREE.Texture;
  charcoalMap: THREE.Texture;
  charcoalBumpMap: THREE.Texture;
  limestoneMap: THREE.Texture;
  limestoneBumpMap: THREE.Texture;
  amberRoomMap: THREE.Texture;
  grimeStreakMap: THREE.Texture;
  dispose: () => void;
}

function hash2(ix: number, iy: number, seed: number): number {
  const n = Math.sin((ix + seed * 19) * 127.1 + (iy + seed * 37) * 311.7) * 43758.5453123;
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
    sum += periodicNoise(u, v, period, seed + o * 17) * amp;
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
 * Generates deterministic, tileable procedural masonry, limestone trim,
 * nocturnal lit-room curtain, and vertical runoff grime textures.
 */
export function createEnvBuildingTextures(): EnvBuildingTexturePack {
  // 1. Oxidized Running-Bond Red Brick (256x256, tiles 1m x 1m in UV space)
  const brickSize = 256;
  const brickColor = new Uint8Array(brickSize * brickSize * 4);
  const brickRough = new Uint8Array(brickSize * brickSize * 4);
  const brickBump = new Uint8Array(brickSize * brickSize * 4);

  const coursesY = 12;
  const bricksX = 6;

  for (let y = 0; y < brickSize; y++) {
    const v = y / brickSize;
    const row = Math.floor(v * coursesY);
    const fy = (v * coursesY) - row;
    const rowOffset = (row % 2) * 0.5;

    for (let x = 0; x < brickSize; x++) {
      const u = x / brickSize;
      const idx = (y * brickSize + x) * 4;

      const colFloat = u * bricksX + rowOffset;
      const col = Math.floor(colFloat) % bricksX;
      const fx = colFloat - Math.floor(colFloat);

      const mortarH = fy < 0.14 || fy > 0.94;
      const mortarV = fx < 0.06 || fx > 0.96;
      const isMortar = mortarH || mortarV;

      const brickSeed = hash2(col, row, 11);
      const brickTint = hash2(col * 3, row * 5, 29);
      const sootMacro = fbmPeriodic(u, v, 3, 4, 43);
      const runoff = fbmPeriodic(u * 2, v * 0.5, 4, 3, 61);
      const grit = hash2(x, y, 71);
      const grain = fbmPeriodic(u, v, 24, 3, 83);

      const efflorescence = Math.max(0, sootMacro - 0.64) * 1.8;
      const dampStreak = runoff > 0.58 ? (runoff - 0.58) * 2.1 : 0;

      if (isMortar) {
        const mortarLum = 78 + (grain - 0.5) * 18 + (grit - 0.5) * 10 - dampStreak * 20;
        brickColor[idx] = clampByte(mortarLum * 0.96);
        brickColor[idx + 1] = clampByte(mortarLum * 0.95);
        brickColor[idx + 2] = clampByte(mortarLum * 0.92);
        brickColor[idx + 3] = 255;

        const mRough = clampByte(234 - dampStreak * 50);
        brickRough[idx] = mRough;
        brickRough[idx + 1] = mRough;
        brickRough[idx + 2] = mRough;
        brickRough[idx + 3] = 255;

        const mBump = clampByte(64 + (grit - 0.5) * 24);
        brickBump[idx] = mBump;
        brickBump[idx + 1] = mBump;
        brickBump[idx + 2] = mBump;
        brickBump[idx + 3] = 255;
      } else {
        // Rich dark oxidized tenement red-brown with per-brick color shift and soot
        const baseR = 118 + brickSeed * 38 - brickTint * 14 + (grain - 0.5) * 20;
        const baseG = 54 + brickSeed * 16 + brickTint * 10 + (grain - 0.5) * 12;
        const baseB = 46 + brickSeed * 12 + brickTint * 8 + (grain - 0.5) * 10;
        const darken = 1 - dampStreak * 0.34 - Math.max(0, 0.5 - sootMacro) * 0.22;

        brickColor[idx] = clampByte(baseR * darken + efflorescence * 30 + (grit - 0.5) * 8);
        brickColor[idx + 1] = clampByte(baseG * darken + efflorescence * 28 + (grit - 0.5) * 6);
        brickColor[idx + 2] = clampByte(baseB * darken + efflorescence * 26 + (grit - 0.5) * 6);
        brickColor[idx + 3] = 255;

        const bRough = clampByte(212 + (grain - 0.5) * 28 - dampStreak * 62);
        brickRough[idx] = bRough;
        brickRough[idx + 1] = bRough;
        brickRough[idx + 2] = bRough;
        brickRough[idx + 3] = 255;

        const edgeBevel =
          Math.min(fx - 0.06, 0.96 - fx, fy - 0.14, 0.94 - fy) < 0.06 ? -24 : 0;
        const bBump = clampByte(168 + edgeBevel + (grain - 0.5) * 56 + (grit - 0.5) * 32);
        brickBump[idx] = bBump;
        brickBump[idx + 1] = bBump;
        brickBump[idx + 2] = bBump;
        brickBump[idx + 3] = 255;
      }
    }
  }

  // 2. Chiseled Soot-Stained Brownstone Ashlar (256x256)
  const brownSize = 256;
  const brownColor = new Uint8Array(brownSize * brownSize * 4);
  const brownRough = new Uint8Array(brownSize * brownSize * 4);
  const brownBump = new Uint8Array(brownSize * brownSize * 4);

  const ashlarRows = 6;
  const ashlarCols = 3;

  for (let y = 0; y < brownSize; y++) {
    const v = y / brownSize;
    const row = Math.floor(v * ashlarRows);
    const fy = v * ashlarRows - row;
    const rowOffset = (row % 2) * 0.5;

    for (let x = 0; x < brownSize; x++) {
      const u = x / brownSize;
      const idx = (y * brownSize + x) * 4;

      const colFloat = u * ashlarCols + rowOffset;
      const col = Math.floor(colFloat) % ashlarCols;
      const fx = colFloat - Math.floor(colFloat);

      const joint = fy < 0.06 || fy > 0.96 || fx < 0.03 || fx > 0.97;
      const blockVar = hash2(col, row, 107);
      const sandstone = fbmPeriodic(u, v, 14, 4, 131);
      const soot = fbmPeriodic(u, v, 3, 4, 151);
      const streak = fbmPeriodic(u * 2, v * 0.4, 4, 3, 173);
      const grain = hash2(x, y, 197);

      const damp = streak > 0.57 ? (streak - 0.57) * 1.9 : 0;

      if (joint) {
        const jLum = 44 + (grain - 0.5) * 10;
        brownColor[idx] = clampByte(jLum * 1.05);
        brownColor[idx + 1] = clampByte(jLum * 0.94);
        brownColor[idx + 2] = clampByte(jLum * 0.86);
        brownColor[idx + 3] = 255;

        brownRough[idx] = 228;
        brownRough[idx + 1] = 228;
        brownRough[idx + 2] = 228;
        brownRough[idx + 3] = 255;

        brownBump[idx] = 52;
        brownBump[idx + 1] = 52;
        brownBump[idx + 2] = 52;
        brownBump[idx + 3] = 255;
      } else {
        const base =
          78 +
          blockVar * 18 +
          (sandstone - 0.5) * 22 +
          (soot - 0.5) * 18 +
          (grain - 0.5) * 10 -
          damp * 22;
        brownColor[idx] = clampByte(base * 1.18);
        brownColor[idx + 1] = clampByte(base * 0.93);
        brownColor[idx + 2] = clampByte(base * 0.78);
        brownColor[idx + 3] = 255;

        const rVal = clampByte(206 + (sandstone - 0.5) * 32 - damp * 58);
        brownRough[idx] = rVal;
        brownRough[idx + 1] = rVal;
        brownRough[idx + 2] = rVal;
        brownRough[idx + 3] = 255;

        const chamfer =
          Math.min(fx - 0.03, 0.97 - fx, fy - 0.06, 0.96 - fy) < 0.05 ? -28 : 0;
        const bVal = clampByte(158 + chamfer + (sandstone - 0.5) * 68 + (grain - 0.5) * 32);
        brownBump[idx] = bVal;
        brownBump[idx + 1] = bVal;
        brownBump[idx + 2] = bVal;
        brownBump[idx + 3] = 255;
      }
    }
  }

  // 3. Aged Charcoal-Slate Tenement Brick (256x256)
  const charSize = 256;
  const charColor = new Uint8Array(charSize * charSize * 4);
  const charBump = new Uint8Array(charSize * charSize * 4);

  for (let y = 0; y < charSize; y++) {
    const v = y / charSize;
    const row = Math.floor(v * 10);
    const fy = v * 10 - row;
    const rowOffset = (row % 2) * 0.5;
    for (let x = 0; x < charSize; x++) {
      const u = x / charSize;
      const idx = (y * charSize + x) * 4;
      const colFloat = u * 5 + rowOffset;
      const col = Math.floor(colFloat) % 5;
      const fx = colFloat - Math.floor(colFloat);

      const isMortar = fy < 0.12 || fy > 0.95 || fx < 0.05 || fx > 0.96;
      const bSeed = hash2(col, row, 221);
      const grime = fbmPeriodic(u, v, 4, 4, 241);
      const grit = hash2(x, y, 263);

      const lum = isMortar
        ? 44 + (grit - 0.5) * 10
        : 64 + bSeed * 18 + (grime - 0.5) * 20 + (grit - 0.5) * 10;
      charColor[idx] = clampByte(lum * 0.92);
      charColor[idx + 1] = clampByte(lum * 0.98);
      charColor[idx + 2] = clampByte(lum * 1.1);
      charColor[idx + 3] = 255;

      const bVal = isMortar ? 68 : clampByte(162 + (grime - 0.5) * 52 + (grit - 0.5) * 28);
      charBump[idx] = bVal;
      charBump[idx + 1] = bVal;
      charBump[idx + 2] = bVal;
      charBump[idx + 3] = 255;
    }
  }

  // 4. Weathered Limestone Cornice / Lintel / Stoop Stone (128x128)
  const limeSize = 128;
  const limeColor = new Uint8Array(limeSize * limeSize * 4);
  const limeBump = new Uint8Array(limeSize * limeSize * 4);
  for (let y = 0; y < limeSize; y++) {
    const v = y / limeSize;
    for (let x = 0; x < limeSize; x++) {
      const u = x / limeSize;
      const idx = (y * limeSize + x) * 4;
      const stain = fbmPeriodic(u, v, 3, 4, 307);
      const streak = fbmPeriodic(u * 2, v * 0.5, 4, 3, 331);
      const pitting = fbmPeriodic(u, v, 18, 3, 349);
      const grain = hash2(x, y, 367);
      const soot = streak > 0.56 ? (streak - 0.56) * 2.0 : 0;

      const lum = 88 + (stain - 0.5) * 24 + (pitting - 0.5) * 16 + (grain - 0.5) * 10 - soot * 28;
      limeColor[idx] = clampByte(lum * 1.01);
      limeColor[idx + 1] = clampByte(lum * 0.99);
      limeColor[idx + 2] = clampByte(lum * 0.95);
      limeColor[idx + 3] = 255;

      const bVal = clampByte(132 + (pitting - 0.5) * 65 + (grain - 0.5) * 30);
      limeBump[idx] = bVal;
      limeBump[idx + 1] = bVal;
      limeBump[idx + 2] = bVal;
      limeBump[idx + 3] = 255;
    }
  }

  // 5. Dim Warm Amber Apartment Interior Glow (128x128, Venetian blinds + warm ceiling falloff)
  const amberSize = 128;
  const amberColor = new Uint8Array(amberSize * amberSize * 4);
  for (let y = 0; y < amberSize; y++) {
    const v = y / amberSize;
    for (let x = 0; x < amberSize; x++) {
      const u = x / amberSize;
      const idx = (y * amberSize + x) * 4;
      // Soft top-to-bottom interior glow + subtle horizontal venetian blind slats
      const blinds = v > 0.25 && v < 0.72 ? (Math.sin(v * Math.PI * 26) > 0.35 ? 0.68 : 1.0) : 0.92;
      const curtainEdge = Math.min(u, 1 - u) < 0.14 ? 0.45 : 1.0;
      const warmth = Math.max(0.2, 1 - Math.abs(v - 0.42) * 0.95) * blinds * curtainEdge;
      const grain = hash2(x, y, 401) * 8;

      amberColor[idx] = clampByte(215 * warmth + grain);
      amberColor[idx + 1] = clampByte(132 * warmth + grain * 0.5);
      amberColor[idx + 2] = clampByte(42 * warmth);
      amberColor[idx + 3] = 255;
    }
  }

  // 6. Vertical Water Runoff & Soot Streak Map (128x128, ClampToEdge for clean localized drip streaks)
  const grimeSize = 128;
  const grimeColor = new Uint8Array(grimeSize * grimeSize * 4);
  for (let y = 0; y < grimeSize; y++) {
    const v = y / grimeSize;
    for (let x = 0; x < grimeSize; x++) {
      const u = x / grimeSize;
      const idx = (y * grimeSize + x) * 4;
      const edgeFade = Math.sin(u * Math.PI);
      const streak = fbmPeriodic(u * 3, v * 0.4, 4, 3, 443);
      const topStrong = Math.pow(1 - v, 1.35);
      const intensity = edgeFade * topStrong * Math.max(0, streak - 0.28) * 1.4;
      const lum = Math.max(8, 34 - intensity * 24);
      grimeColor[idx] = clampByte(lum * 0.9);
      grimeColor[idx + 1] = clampByte(lum * 0.95);
      grimeColor[idx + 2] = clampByte(lum * 1.05);
      grimeColor[idx + 3] = 255;
    }
  }

  const brickMap = makeTexture(brickSize, brickColor, THREE.SRGBColorSpace);
  const brickRoughnessMap = makeTexture(brickSize, brickRough, THREE.NoColorSpace);
  const brickBumpMap = makeTexture(brickSize, brickBump, THREE.NoColorSpace);

  const brownstoneMap = makeTexture(brownSize, brownColor, THREE.SRGBColorSpace);
  const brownstoneRoughnessMap = makeTexture(brownSize, brownRough, THREE.NoColorSpace);
  const brownstoneBumpMap = makeTexture(brownSize, brownBump, THREE.NoColorSpace);

  const charcoalMap = makeTexture(charSize, charColor, THREE.SRGBColorSpace);
  const charcoalBumpMap = makeTexture(charSize, charBump, THREE.NoColorSpace);

  const limestoneMap = makeTexture(limeSize, limeColor, THREE.SRGBColorSpace);
  const limestoneBumpMap = makeTexture(limeSize, limeBump, THREE.NoColorSpace);

  const amberRoomMap = makeTexture(
    amberSize,
    amberColor,
    THREE.SRGBColorSpace,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );
  const grimeStreakMap = makeTexture(
    grimeSize,
    grimeColor,
    THREE.SRGBColorSpace,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );

  return {
    brickMap,
    brickRoughnessMap,
    brickBumpMap,
    brownstoneMap,
    brownstoneRoughnessMap,
    brownstoneBumpMap,
    charcoalMap,
    charcoalBumpMap,
    limestoneMap,
    limestoneBumpMap,
    amberRoomMap,
    grimeStreakMap,
    dispose: () => {
      brickMap.dispose();
      brickRoughnessMap.dispose();
      brickBumpMap.dispose();
      brownstoneMap.dispose();
      brownstoneRoughnessMap.dispose();
      brownstoneBumpMap.dispose();
      charcoalMap.dispose();
      charcoalBumpMap.dispose();
      limestoneMap.dispose();
      limestoneBumpMap.dispose();
      amberRoomMap.dispose();
      grimeStreakMap.dispose();
    },
  };
}
