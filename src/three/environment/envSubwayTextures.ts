import * as THREE from 'three';

export interface EnvSubwayTexturePack {
  concreteMap: THREE.Texture;
  concreteBumpMap: THREE.Texture;
  tileMap: THREE.Texture;
  tileBumpMap: THREE.Texture;
  ironMap: THREE.Texture;
  ironBumpMap: THREE.Texture;
  signMap: THREE.Texture;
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

function createSignCanvasTexture(): THREE.Texture {
  const w = 768;
  const h = 128;

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext?.('2d');
    if (ctx && typeof ctx.fillText === 'function') {
      // Deep NYC porcelain enamel charcoal plate
      ctx.fillStyle = '#0e1418';
      ctx.fillRect(0, 0, w, h);

      // Subtle weathered mottling
      for (let i = 0; i < 620; i++) {
        const rx = hash2(i, 1, 7) * w;
        const ry = hash2(i, 2, 11) * h;
        const rs = 2 + hash2(i, 3, 19) * 8;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 28, 18, 0.22)' : 'rgba(180, 195, 205, 0.04)';
        ctx.fillRect(rx, ry, rs, rs * 0.7);
      }

      // Weathered white porcelain inset border
      ctx.strokeStyle = 'rgba(218, 224, 226, 0.72)';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, w - 20, h - 20);

      // Classic forest-teal top stripe accent
      ctx.fillStyle = '#2d6a5a';
      ctx.fillRect(14, 14, w - 28, 10);

      // Main retro station title
      ctx.fillStyle = '#dfe6e8';
      ctx.font = '700 42px "Plus Jakarta Sans", "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SUBWAY', w * 0.5, 58);

      // Subtitle directional copy
      ctx.fillStyle = '#a8b6b8';
      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText('DOWNTOWN  •  BROOKLYN', w * 0.5, 96);

      // Rain streak stains across enamel
      for (let s = 0; s < 24; s++) {
        const sx = 18 + s * 31 + hash2(s, 9, 31) * 14;
        ctx.fillStyle = 'rgba(8, 11, 14, 0.28)';
        ctx.fillRect(sx, 0, 3 + hash2(s, 4, 41) * 4, 45 + hash2(s, 5, 43) * 75);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }
  }

  // Fallback raw pixel plate for Node headless tests
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const border = x < 12 || x > w - 12 || y < 12 || y > h - 12;
      const v = border ? 190 : 18;
      data[idx] = v;
      data[idx + 1] = v + 4;
      data[idx + 2] = v + 6;
      data[idx + 3] = 255;
    }
  }
  return makePixelTexture(
    w,
    h,
    data,
    THREE.SRGBColorSpace,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );
}

/**
 * Generates procedural 256px textures for the Step 3 Subway Entrance:
 * - Damp stained stairwell concrete & bump
 * - NYC glazed white/forest-green ceramic subway tile wainscot & grout bump
 * - Rusted wrought-iron patina & bump
 * - Retro NYC porcelain station sign blade
 */
export function createEnvSubwayTextures(): EnvSubwayTexturePack {
  const size = 256;

  // 1. Damp Stairwell Concrete (streaked runoff & efflorescence)
  const concreteColor = new Uint8Array(size * size * 4);
  const concreteBump = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const macro = fbmPeriodic(u, v, 4, 4, 17);
      const streak = fbmPeriodic(u * 3, v * 0.4, 5, 3, 41);
      const grain = hash2(x, y, 67);
      const dampRunoff = streak > 0.56 ? (streak - 0.56) * 2.1 : 0;

      const lum = 68 + (macro - 0.5) * 26 + (grain - 0.5) * 12 - dampRunoff * 24;
      concreteColor[idx] = clampByte(lum * 0.92);
      concreteColor[idx + 1] = clampByte(lum * 0.98 + dampRunoff * 3);
      concreteColor[idx + 2] = clampByte(lum * 1.03 + dampRunoff * 2);
      concreteColor[idx + 3] = 255;

      const bVal = clampByte(128 + (macro - 0.5) * 80 + (grain - 0.5) * 52 - dampRunoff * 30);
      concreteBump[idx] = bVal;
      concreteBump[idx + 1] = bVal;
      concreteBump[idx + 2] = bVal;
      concreteBump[idx + 3] = 255;
    }
  }

  // 2. Classic NYC Glazed Ceramic Subway Tile Band (cream brick + forest-teal accent top course)
  const tileColor = new Uint8Array(size * size * 4);
  const tileBump = new Uint8Array(size * size * 4);
  const cols = 4;
  const rows = 8;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const rv = (v * rows) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const stagger = (row % 2) * 0.5;
      const cu = (u * cols + stagger) % 1;
      const col = Math.floor((u * cols + stagger) % cols);

      const isMortar = cu < 0.05 || cu > 0.95 || rv < 0.09 || rv > 0.91;
      const tileTone = hash2(col, row, 109);
      const grime = fbmPeriodic(u, v, 5, 3, 131);
      const streak = fbmPeriodic(u * 2.5, v * 0.5, 4, 3, 149);
      const isAccentBand = row === 0 || row === 7;

      if (isMortar) {
        const m = 22 + (grime - 0.5) * 10;
        tileColor[idx] = clampByte(m);
        tileColor[idx + 1] = clampByte(m + 2);
        tileColor[idx + 2] = clampByte(m + 3);
        tileColor[idx + 3] = 255;
        tileBump[idx] = 50;
        tileBump[idx + 1] = 50;
        tileBump[idx + 2] = 50;
        tileBump[idx + 3] = 255;
      } else {
        const darkStreak = Math.max(0, streak - 0.58) * 1.8;
        if (isAccentBand) {
          const baseG = 84 + (tileTone - 0.5) * 16 - darkStreak * 28;
          tileColor[idx] = clampByte(baseG * 0.34);
          tileColor[idx + 1] = clampByte(baseG * 0.96);
          tileColor[idx + 2] = clampByte(baseG * 0.84);
        } else {
          const base = 162 + (tileTone - 0.5) * 18 - (grime - 0.45) * 24 - darkStreak * 38;
          tileColor[idx] = clampByte(base * 0.98);
          tileColor[idx + 1] = clampByte(base * 1.0);
          tileColor[idx + 2] = clampByte(base * 0.94);
        }
        tileColor[idx + 3] = 255;

        const bevel = Math.min(cu, 1 - cu, rv * 1.5, (1 - rv) * 1.5);
        const bVal = clampByte(150 + Math.min(1, bevel * 5) * 48 + (grime - 0.5) * 18);
        tileBump[idx] = bVal;
        tileBump[idx + 1] = bVal;
        tileBump[idx + 2] = bVal;
        tileBump[idx + 3] = 255;
      }
    }
  }

  // 3. Rusted Cast/Wrought Iron (charcoal metal + oxidized rust streaks)
  const ironColor = new Uint8Array(size * size * 4);
  const ironBump = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const rustNoise = fbmPeriodic(u, v, 6, 4, 211);
      const grain = hash2(x, y, 229);
      const rust = Math.max(0, rustNoise - 0.46) * 2.4;

      const base = 30 + (grain - 0.5) * 10;
      ironColor[idx] = clampByte(base + rust * 58);
      ironColor[idx + 1] = clampByte(base + rust * 20);
      ironColor[idx + 2] = clampByte(base * 1.08 - rust * 8);
      ironColor[idx + 3] = 255;

      const bVal = clampByte(128 + rust * 64 + (grain - 0.5) * 44);
      ironBump[idx] = bVal;
      ironBump[idx + 1] = bVal;
      ironBump[idx + 2] = bVal;
      ironBump[idx + 3] = 255;
    }
  }

  const concreteMap = makePixelTexture(size, size, concreteColor, THREE.SRGBColorSpace);
  const concreteBumpMap = makePixelTexture(size, size, concreteBump, THREE.NoColorSpace);
  const tileMap = makePixelTexture(size, size, tileColor, THREE.SRGBColorSpace);
  const tileBumpMap = makePixelTexture(size, size, tileBump, THREE.NoColorSpace);
  const ironMap = makePixelTexture(size, size, ironColor, THREE.SRGBColorSpace);
  const ironBumpMap = makePixelTexture(size, size, ironBump, THREE.NoColorSpace);
  const signMap = createSignCanvasTexture();

  return {
    concreteMap,
    concreteBumpMap,
    tileMap,
    tileBumpMap,
    ironMap,
    ironBumpMap,
    signMap,
    dispose: () => {
      concreteMap.dispose();
      concreteBumpMap.dispose();
      tileMap.dispose();
      tileBumpMap.dispose();
      ironMap.dispose();
      ironBumpMap.dispose();
      signMap.dispose();
    },
  };
}
