import { ShotEntry, SHOTS, getShotAtTime, getTotalRuntimeSec } from '../../data/shotList';
import { roadSurfaceY } from '../environment/envStreetDetails';
import { EvanExpressionId, EvanPoseId } from '../types';

export const BUILT_SHOT_CODES = ['0a', '0b', '1a'] as const;
export type BuiltShotCode = (typeof BUILT_SHOT_CODES)[number];

export interface FilmCameraEval {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  near: number;
  far: number;
}

export interface FilmLightingEval {
  backgroundHex: string;
  fogHex: string;
  fogDensity: number;
  exposure: number;
  envIntensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  crossFillColor: string;
  crossFillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  heroLampMultiplier: number;
  recedingLampMultiplier: number;
  subwayGlowMultiplier: number;
}

export interface FilmWeatherEval {
  elapsedSec: number;
  rainVisible: boolean;
  mistVisible: boolean;
  ripplesVisible: boolean;
}

export interface FilmEvanEval {
  visible: boolean;
  opacity: number;
  position: [number, number, number];
  rotationY: number;
  pose: EvanPoseId;
  expression: EvanExpressionId;
  animated: boolean;
}

export interface FilmEvaluation {
  shot: ShotEntry;
  isBuilt: boolean;
  globalTimeSec: number;
  localTimeSec: number;
  progress: number;
  camera: FilmCameraEval;
  lighting: FilmLightingEval;
  weather: FilmWeatherEval;
  evan: FilmEvanEval;
}

export interface FootstepCue {
  timeSec: number;
  gain: number;
  pan: number;
}

// Faint approaching wet footsteps in Shot 0a (0:02.8 – 0:06.0), spaced at 0.898s stride cadence
export const SHOT_0A_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 2.86, gain: 0.08, pan: -0.16 },
  { timeSec: 3.76, gain: 0.11, pan: -0.14 },
  { timeSec: 4.66, gain: 0.14, pan: -0.12 },
  { timeSec: 5.55, gain: 0.175, pan: -0.1 },
];

// Stride-synced wet concrete footsteps in Shot 0b (0:06.0 – 0:12.0) locked to heel-strike phase
export const SHOT_0B_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.45, gain: 0.185, pan: -0.08 },
  { timeSec: 1.35, gain: 0.21, pan: -0.07 },
  { timeSec: 2.25, gain: 0.235, pan: -0.05 },
  { timeSec: 3.14, gain: 0.26, pan: -0.04 },
  { timeSec: 4.04, gain: 0.285, pan: -0.03 },
  { timeSec: 4.94, gain: 0.31, pan: -0.01 },
  { timeSec: 5.84, gain: 0.33, pan: 0.0 },
];

// Stride-synced wet concrete footsteps in Shot 1a (0:12.0 – 0:21.0) advancing toward worm's-eye lens
export const SHOT_1A_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.45, gain: 0.34, pan: -0.02 },
  { timeSec: 1.35, gain: 0.37, pan: 0.02 },
  { timeSec: 2.25, gain: 0.4, pan: -0.02 },
  { timeSec: 3.14, gain: 0.43, pan: 0.02 },
  { timeSec: 4.04, gain: 0.46, pan: -0.03 },
  { timeSec: 4.94, gain: 0.49, pan: 0.03 },
  { timeSec: 5.84, gain: 0.52, pan: -0.03 },
  { timeSec: 6.74, gain: 0.55, pan: 0.03 },
  { timeSec: 7.64, gain: 0.58, pan: -0.04 },
  { timeSec: 8.53, gain: 0.61, pan: 0.04 },
];

const SHOT_FOOTSTEPS_BY_CODE: Record<string, readonly FootstepCue[]> = {
  '0a': SHOT_0A_FOOTSTEPS,
  '0b': SHOT_0B_FOOTSTEPS,
  '1a': SHOT_1A_FOOTSTEPS,
};

export function isShotBuilt(code: string): code is BuiltShotCode {
  return (BUILT_SHOT_CODES as readonly string[]).includes(code);
}

export function getBuiltShots(): ShotEntry[] {
  return SHOTS.filter((s) => isShotBuilt(s.code));
}

export function getMaxBuiltEndSec(): number {
  const built = getBuiltShots();
  if (built.length === 0) return 6;
  return built[built.length - 1].endSec;
}

/**
 * Computes the vertical Z ground intersection of the top camera frustum ray
 * for validating that Shot 0a/0b keeps the subway cutout (z >= 3.6) out of frame.
 */
export function computeShotTopGroundZ(cam: FilmCameraEval): number {
  const dx = cam.target[0] - cam.position[0];
  const dy = cam.position[1] - cam.target[1];
  const dz = cam.target[2] - cam.position[2];
  const horizDist = Math.hypot(dx, dz);
  const centerPitch = Math.atan2(dy, horizDist);
  const halfFovRad = (cam.fov * Math.PI) / 360;
  const topPitch = Math.max(0.05, centerPitch - halfFovRad);
  const forwardReach = cam.position[1] / Math.tan(topPitch);
  const dirZ = dz / Math.max(1e-5, horizDist);
  return cam.position[2] + dirZ * forwardReach;
}

export const DEFAULT_FILM_BRIGHTNESS_PCT = 40;
const BRIGHTNESS_BASELINE_ANCHOR_PCT = 20;

export interface FilmEvaluationOptions {
  brightnessPct?: number;
}

function interpolateHexColor(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * clamped);
  const g = Math.round(ag + (bg - ag) * clamped);
  const bl = Math.round(ab + (bb - ab) * clamped);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

/**
 * Pure deterministic evaluation of the 3D scene at global film time `t` (in seconds).
 * Currently Shots 0a (0:00 – 0:06), 0b (0:06 – 0:12), and 1a (0:12 – 0:21) are active;
 * future shots 1b..11 will be added one by one.
 */
export function evaluateFilmAtTime(
  t: number,
  options: FilmEvaluationOptions = {},
): FilmEvaluation {
  const totalSec = getTotalRuntimeSec(SHOTS);
  const clampedT = Math.max(0, Math.min(t, totalSec));
  const rawShot = getShotAtTime(SHOTS, clampedT) ?? SHOTS[0];
  const built = isShotBuilt(rawShot.code);
  const shot = built ? rawShot : SHOTS[0];

  const duration = Math.max(0.001, shot.durationSec);
  const localTimeSec = Math.max(0, Math.min(clampedT - shot.startSec, duration));
  const progress = localTimeSec / duration;

  const brightnessPct = Math.max(
    0,
    Math.min(100, options.brightnessPct ?? DEFAULT_FILM_BRIGHTNESS_PCT),
  );

  // Anchor 20% at the baseline dark pass (1.0x), scale down smoothly to 0%,
  // and lift exposure + cool moonlit fill + reflections + lamps cleanly up to 100%
  // (so DEFAULT_FILM_BRIGHTNESS_PCT = 40 preserves the exact calibrated 40% look).
  let exposureMul = 1.0;
  let moonFillMul = 1.0;
  let envMul = 1.0;
  let lampMul = 1.0;
  let fogMul = 1.0;
  let skyHex = '#040609';
  let hemiGroundHex = '#040608';

  if (brightnessPct <= BRIGHTNESS_BASELINE_ANCHOR_PCT) {
    const u = brightnessPct / BRIGHTNESS_BASELINE_ANCHOR_PCT;
    exposureMul = 0.58 + u * 0.42;
    moonFillMul = 0.35 + u * 0.65;
    envMul = 0.4 + u * 0.6;
    lampMul = 0.6 + u * 0.4;
    fogMul = 1.12 - u * 0.12;
    skyHex = interpolateHexColor('#020305', '#040609', u);
    hemiGroundHex = interpolateHexColor('#020304', '#040608', u);
  } else {
    const u =
      (brightnessPct - BRIGHTNESS_BASELINE_ANCHOR_PCT) /
      (100 - BRIGHTNESS_BASELINE_ANCHOR_PCT);
    exposureMul = 1.0 + u * 0.95;
    moonFillMul = 1.0 + u * 2.4;
    envMul = 1.0 + u * 1.65;
    lampMul = 1.0 + u * 0.85;
    fogMul = 1.0 - u * 0.38;
    skyHex = interpolateHexColor('#040609', '#101824', u);
    hemiGroundHex = interpolateHexColor('#040608', '#0c121b', u);
  }

  // Exact locked rooftop three-quarter camera (~47.2° pitch, 34° FOV) shared by
  // Shot 0a (0:00 – 0:06) & Shot 0b (0:06 – 0:12) for a seamless match cut.
  // Frames flanking brick facades, hero lamp verticality, and wet center roadbed
  // while cropping the distant subway cutout (z=3.6..9.6) strictly above the top edge.
  const rooftopCamera: FilmCameraEval = {
    position: [-0.35, 13.6, -20.2],
    target: [0.1, 0.4, -8.0],
    fov: 34,
    near: 0.15,
    far: 105,
  };

  const rooftopLighting: FilmLightingEval = {
    backgroundHex: skyHex,
    fogHex: skyHex,
    fogDensity: 0.0345 * fogMul,
    exposure: 1.0 * exposureMul,
    envIntensity: 0.34 * envMul,
    keyColor: '#7691b2',
    keyIntensity: 0.55 * moonFillMul,
    keyPosition: [-2.5, 22, -12],
    hemiSky: '#213146',
    hemiGround: hemiGroundHex,
    hemiIntensity: 0.42 * moonFillMul,
    crossFillColor: '#3f5a7a',
    crossFillIntensity: 0.24 * moonFillMul,
    rimColor: '#4c718c',
    rimIntensity: 0.2 * moonFillMul,
    heroLampMultiplier: 1.35 * lampMul,
    recedingLampMultiplier: 0.18 * lampMul,
    subwayGlowMultiplier: 0.0,
  };

  const weather: FilmWeatherEval = {
    elapsedSec: clampedT + 0.6,
    rainVisible: true,
    mistVisible: true,
    ripplesVisible: true,
  };

  if (shot.code === '0b') {
    // Shot 0b: Emerging From the Mist (0:06 – 0:12)
    // Evan begins hidden deep behind the tall northern mist curtain (z = +0.6m), holds 0.4s,
    // and eases smoothly out over 3.5s (solid beside the lamp at 3.9s, z = -4.47m) as he
    // walks at a natural pace down the center lane to the edge of the warm amber puddle (z = -7.2m).
    const evanX = -0.05;
    const evanZ = 0.6 - progress * 7.8;
    const evanY = roadSurfaceY(evanX, evanZ);
    const fadeU =
      localTimeSec <= 0.4 + 1e-6 ? 0 : Math.min(1, (localTimeSec - 0.4) / 3.5);
    const evanOpacity = fadeU * fadeU * fadeU * (fadeU * (fadeU * 6 - 15) + 10);

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: rooftopCamera,
      lighting: rooftopLighting,
      weather,
      evan: {
        visible: true,
        opacity: evanOpacity,
        position: [evanX, evanY, evanZ],
        rotationY: Math.PI,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
      },
    };
  }

  if (shot.code === '1a') {
    // Shot 1a: Worm's-Eye Street Approach (0:12 – 0:21)
    // Low ground-level camera inches above the foreground wet puddle & cracked East curb,
    // tilting slightly upward so towering brick facades frame Evan walking steadily toward
    // the lens from the lamp pool (z = -7.2m) to foreground approach (z = -13.6m).
    const evanX = -0.05;
    const evanZ = -7.2 - progress * 6.4;
    const evanY = roadSurfaceY(evanX, evanZ);

    const wormsEyeCamera: FilmCameraEval = {
      position: [0.55, 0.24, -17.2],
      target: [0.0, 1.38, -6.5],
      fov: 42,
      near: 0.12,
      far: 105,
    };

    const wormsEyeLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.032 * fogMul,
      rimIntensity: 0.26 * moonFillMul,
      heroLampMultiplier: 1.35 * lampMul,
      recedingLampMultiplier: 0.18 * lampMul,
      subwayGlowMultiplier: 0.0,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: wormsEyeCamera,
      lighting: wormsEyeLighting,
      weather,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: Math.PI,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
      },
    };
  }

  // Shot 0a: Empty Rooftop Street (0:00 – 0:06)
  return {
    shot,
    isBuilt: built,
    globalTimeSec: clampedT,
    localTimeSec,
    progress,
    camera: rooftopCamera,
    lighting: rooftopLighting,
    weather,
    evan: {
      visible: false,
      opacity: 0,
      position: [-0.05, roadSurfaceY(-0.05, 0.6), 0.6],
      rotationY: Math.PI,
      pose: 'pockets-walk',
      expression: 'weary-neutral',
      animated: false,
    },
  };
}

/**
 * Returns any footstep cues whose scheduled timestamp falls within (prevLocalT, nextLocalT]
 * while handling loop wrap-around cleanly inside a single shot.
 */
export function collectFootstepCuesInRange(
  shotCode: string,
  prevLocalT: number,
  nextLocalT: number,
): FootstepCue[] {
  const cues = SHOT_FOOTSTEPS_BY_CODE[shotCode];
  if (!cues || nextLocalT === prevLocalT) return [];

  if (nextLocalT > prevLocalT) {
    return cues.filter((c) => c.timeSec > prevLocalT && c.timeSec <= nextLocalT);
  }

  // Wrapped around loop boundary within the same shot (e.g. 5.95 -> 0.04)
  return [
    ...cues.filter((c) => c.timeSec > prevLocalT),
    ...cues.filter((c) => c.timeSec <= nextLocalT),
  ];
}

/**
 * Collects footstep cues across continuous playback, splitting cleanly across shot cuts
 * (e.g. Shot 0a -> Shot 0b) without misinterpreting the localTimeSec reset as a loop wrap.
 */
export function collectFootstepCuesForStep(
  prevShotCode: string,
  prevLocalT: number,
  nextShotCode: string,
  nextLocalT: number,
): FootstepCue[] {
  if (prevShotCode === nextShotCode) {
    return collectFootstepCuesInRange(nextShotCode, prevLocalT, nextLocalT);
  }
  return [
    ...collectFootstepCuesInRange(prevShotCode, prevLocalT, Number.POSITIVE_INFINITY),
    ...collectFootstepCuesInRange(nextShotCode, -1e-6, nextLocalT),
  ];
}
