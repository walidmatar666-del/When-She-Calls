import {
  DEFAULT_CUT_VERSION,
  type FilmCutVersion,
  getShotAtTime,
  getShotsForCutVersion,
  getTotalRuntimeSec,
  SHOTS,
  ShotEntry,
} from '../../data/shotList';
import {
  computeEvanStairDescentKinematics,
  SHOT_10_STAIR_FOOTSTEP_TIMES_SEC,
} from '../character/evanLegsBoots';
import { roadSurfaceY } from '../environment/envStreetDetails';
import {
  EvanExpressionId,
  EvanFacialControls,
  EvanPoseId,
  EvanPoseOverrides,
  getExpressionFacialControls,
} from '../types';

export const FILM_ASPECT_RATIO = 21 / 9;
export const WIDE_SEQUENCE_FOV = 54;

export const BUILT_SHOT_CODES = [
  '0a',
  '0b',
  '1a',
  '1b',
  '1c',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '8a',
  '8b',
  '8c',
  '9a',
  '9b',
  '9c',
  '9d',
  '10',
  '11',
] as const;
export type BuiltShotCode = (typeof BUILT_SHOT_CODES)[number];

export interface FilmDofEval {
  enabled: boolean;
  focus: number;
  aperture: number;
  maxblur: number;
}

export interface FilmCameraEval {
  projection?: 'perspective' | 'orthographic';
  orthoHalfHeight?: number;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  near: number;
  far: number;
  mirrorX?: boolean;
  dof?: FilmDofEval;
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
  poseOverrides?: EvanPoseOverrides;
  expression: EvanExpressionId;
  facialControls?: EvanFacialControls;
  animated: boolean;
  poseTimeSec: number;
}

export interface FilmFlashlightEval {
  beamIntensity: number;
  glareIntensity: number;
}

export interface FilmAudioEval {
  tunnelDroneGain: number;
  hum60HzGain: number;
  rainExteriorGain: number;
  masterFade?: number;
}

export interface FilmSubtitleEval {
  text: string;
  opacity: number;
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
  audio: FilmAudioEval;
  evan: FilmEvanEval;
  flashlight: FilmFlashlightEval;
  masterFade: number;
  subtitle: FilmSubtitleEval | null;
}

export interface FootstepCue {
  timeSec: number;
  gain: number;
  pan: number;
  kind?: 'step' | 'splash' | 'stair-echo';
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

// Stride-synced wet concrete footsteps in Shot 1a (0:12.0 – 0:18.0) locked to continuous 0b->1a phase
export const SHOT_1A_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.73, gain: 0.35, pan: 0.02, kind: 'step' },
  { timeSec: 1.63, gain: 0.39, pan: -0.02, kind: 'step' },
  { timeSec: 2.53, gain: 0.43, pan: 0.02, kind: 'step' },
  { timeSec: 3.42, gain: 0.47, pan: -0.03, kind: 'step' },
  { timeSec: 4.32, gain: 0.51, pan: 0.03, kind: 'step' },
  { timeSec: 5.22, gain: 0.55, pan: -0.03, kind: 'step' },
];

// Stride-synced wet concrete footsteps in Shot 1b (0:18.0 – 0:24.0) with close puddle splash beside lens
export const SHOT_1B_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.12, gain: 0.59, pan: 0.03, kind: 'step' },
  { timeSec: 1.02, gain: 0.65, pan: -0.02, kind: 'step' },
  { timeSec: 1.91, gain: 0.73, pan: 0.06, kind: 'step' },
  { timeSec: 2.81, gain: 0.84, pan: 0.08, kind: 'splash' },
  { timeSec: 3.71, gain: 0.94, pan: 0.22, kind: 'splash' },
  { timeSec: 4.61, gain: 0.8, pan: 0.16, kind: 'step' },
  { timeSec: 5.5, gain: 0.68, pan: 0.24, kind: 'step' },
];

// Stride-synced receding footsteps in Shot 1c (0:24.0 – 0:31.0) walking away toward the subway
export const SHOT_1C_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.4, gain: 0.62, pan: -0.08, kind: 'step' },
  { timeSec: 1.3, gain: 0.56, pan: -0.07, kind: 'step' },
  { timeSec: 2.2, gain: 0.51, pan: -0.06, kind: 'step' },
  { timeSec: 3.09, gain: 0.47, pan: -0.06, kind: 'step' },
  { timeSec: 3.99, gain: 0.43, pan: -0.05, kind: 'step' },
  { timeSec: 4.89, gain: 0.39, pan: -0.05, kind: 'step' },
  { timeSec: 5.79, gain: 0.36, pan: -0.04, kind: 'step' },
  { timeSec: 6.68, gain: 0.33, pan: -0.04, kind: 'step' },
];

// Stride-synced steady footsteps in Shot 02 (0:31.0 – 0:42.0) close over Evan's right shoulder
export const SHOT_02_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.58, gain: 0.54, pan: -0.14, kind: 'step' },
  { timeSec: 1.48, gain: 0.56, pan: -0.1, kind: 'step' },
  { timeSec: 2.38, gain: 0.55, pan: -0.14, kind: 'step' },
  { timeSec: 3.27, gain: 0.57, pan: -0.1, kind: 'step' },
  { timeSec: 4.17, gain: 0.56, pan: -0.14, kind: 'step' },
  { timeSec: 5.07, gain: 0.58, pan: -0.1, kind: 'step' },
  { timeSec: 5.97, gain: 0.57, pan: -0.14, kind: 'step' },
  { timeSec: 6.86, gain: 0.58, pan: -0.1, kind: 'step' },
  { timeSec: 7.76, gain: 0.57, pan: -0.14, kind: 'step' },
  { timeSec: 8.66, gain: 0.59, pan: -0.1, kind: 'step' },
  { timeSec: 9.56, gain: 0.58, pan: -0.14, kind: 'step' },
  { timeSec: 10.46, gain: 0.59, pan: -0.1, kind: 'step' },
];

// Stride-synced steady footsteps in Shot 03 (0:42.0 – 0:52.0) walking continuously past the subway
export const SHOT_03_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.36, gain: 0.48, pan: 0.04, kind: 'step' },
  { timeSec: 1.26, gain: 0.49, pan: -0.02, kind: 'step' },
  { timeSec: 2.16, gain: 0.5, pan: 0.04, kind: 'step' },
  { timeSec: 3.05, gain: 0.51, pan: -0.02, kind: 'step' },
  { timeSec: 3.95, gain: 0.51, pan: 0.04, kind: 'step' },
  { timeSec: 4.85, gain: 0.51, pan: -0.02, kind: 'step' },
  { timeSec: 5.75, gain: 0.5, pan: 0.04, kind: 'step' },
  { timeSec: 6.64, gain: 0.5, pan: -0.02, kind: 'step' },
  { timeSec: 7.54, gain: 0.49, pan: 0.04, kind: 'step' },
  { timeSec: 8.44, gain: 0.49, pan: -0.02, kind: 'step' },
  { timeSec: 9.34, gain: 0.48, pan: 0.03, kind: 'step' },
];

// Stride-synced steady footsteps in Shot 04 (0:52.0 – 1:02.0) walking past the station
export const SHOT_04_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.24, gain: 0.48, pan: -0.18, kind: 'step' },
  { timeSec: 1.14, gain: 0.49, pan: -0.16, kind: 'step' },
  { timeSec: 2.04, gain: 0.49, pan: -0.18, kind: 'step' },
  { timeSec: 2.93, gain: 0.5, pan: -0.16, kind: 'step' },
  { timeSec: 3.83, gain: 0.5, pan: -0.18, kind: 'step' },
  { timeSec: 4.73, gain: 0.5, pan: -0.16, kind: 'step' },
  { timeSec: 5.63, gain: 0.49, pan: -0.18, kind: 'step' },
  { timeSec: 6.52, gain: 0.49, pan: -0.16, kind: 'step' },
  { timeSec: 7.42, gain: 0.48, pan: -0.18, kind: 'step' },
  { timeSec: 8.32, gain: 0.48, pan: -0.16, kind: 'step' },
  { timeSec: 9.22, gain: 0.47, pan: -0.17, kind: 'step' },
];

// Stride-synced walk-in / halt / walk-on footsteps in Shot 05 (1:02.0 – 1:10.0)
export const SHOT_05_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.12, gain: 0.46, pan: 0.02, kind: 'step' },
  { timeSec: 1.02, gain: 0.48, pan: -0.02, kind: 'step' },
  { timeSec: 6.48, gain: 0.46, pan: 0.02, kind: 'step' },
  { timeSec: 7.38, gain: 0.48, pan: -0.02, kind: 'step' },
];

// Stride-synced walk-away footsteps in Shot 06 (1:10.0 – 1:22.0), halting at 1:16.2
export const SHOT_06_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.28, gain: 0.47, pan: 0.02, kind: 'step' },
  { timeSec: 1.18, gain: 0.47, pan: -0.02, kind: 'step' },
  { timeSec: 2.08, gain: 0.46, pan: 0.02, kind: 'step' },
  { timeSec: 2.97, gain: 0.46, pan: -0.02, kind: 'step' },
  { timeSec: 3.87, gain: 0.45, pan: 0.02, kind: 'step' },
  { timeSec: 4.77, gain: 0.45, pan: -0.02, kind: 'step' },
  { timeSec: 5.67, gain: 0.42, pan: 0.02, kind: 'step' },
];

// First steps back toward the subway at end of Shot 07 (1:28.1 – 1:30.0)
export const SHOT_07_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 6.74, gain: 0.44, pan: -0.05, kind: 'step' },
  { timeSec: 7.52, gain: 0.4, pan: -0.08, kind: 'step' },
];

// Heavy foreground wet concrete footsteps in Shot 8a (1:30.0 – 1:35.0) crossing left foreground onto right threshold
export const SHOT_8A_FOOTSTEPS: readonly FootstepCue[] = [
  { timeSec: 0.46, gain: 0.84, pan: -0.4, kind: 'step' },
  { timeSec: 1.37, gain: 0.76, pan: -0.26, kind: 'step' },
  { timeSec: 2.29, gain: 0.66, pan: -0.04, kind: 'step' },
  { timeSec: 3.2, gain: 0.58, pan: 0.08, kind: 'step' },
  { timeSec: 4.12, gain: 0.52, pan: 0.14, kind: 'step' },
  { timeSec: 4.68, gain: 0.44, pan: 0.18, kind: 'step' },
];

// Echoing descending wet concrete stair steps in Shot 10 (1:57.0 – 2:05.0) locked to exact tread touchdown frames
export const SHOT_10_FOOTSTEPS: readonly FootstepCue[] = SHOT_10_STAIR_FOOTSTEP_TIMES_SEC.map(
  (timeSec, idx) => ({
    timeSec,
    gain: Number(Math.max(0.14, 0.54 - idx * 0.044).toFixed(3)),
    pan: idx % 2 === 0 ? 0.025 : -0.025,
    kind: 'stair-echo' as const,
  }),
);

export interface ShotEventCue {
  timeSec: number;
  kind:
    | 'first-call'
    | 'second-call'
    | 'tense-breath'
    | 'pocket-brush'
    | 'pocket-rustle'
    | 'flashlight-rustle'
    | 'flashlight-click';
  pan?: number;
}

const SHOT_FOOTSTEPS_BY_CODE: Record<string, readonly FootstepCue[]> = {
  '0a': SHOT_0A_FOOTSTEPS,
  '0b': SHOT_0B_FOOTSTEPS,
  '1a': SHOT_1A_FOOTSTEPS,
  '1b': SHOT_1B_FOOTSTEPS,
  '1c': SHOT_1C_FOOTSTEPS,
  '02': SHOT_02_FOOTSTEPS,
  '03': SHOT_03_FOOTSTEPS,
  '04': SHOT_04_FOOTSTEPS,
  '05': SHOT_05_FOOTSTEPS,
  '06': SHOT_06_FOOTSTEPS,
  '07': SHOT_07_FOOTSTEPS,
  '8a': SHOT_8A_FOOTSTEPS,
  '10': SHOT_10_FOOTSTEPS,
};

// First Call in Shot 05 (1:03.05), louder whispered "Evan..." in Shot 06 (1:15.5),
// tense breath in 9a, backpack/flashlight foley across 9b–9c, and flashlight click in 9d
const SHOT_EVENTS_BY_CODE: Record<string, readonly ShotEventCue[]> = {
  '05': [{ timeSec: 1.05, kind: 'first-call', pan: -0.35 }],
  '06': [{ timeSec: 5.5, kind: 'second-call', pan: -0.3 }],
  '9a': [{ timeSec: 0.9, kind: 'tense-breath', pan: 0 }],
  '9b': [
    { timeSec: 0.42, kind: 'pocket-brush', pan: 0.08 },
    { timeSec: 1.65, kind: 'pocket-rustle', pan: 0.08 },
  ],
  '9c': [{ timeSec: 1.15, kind: 'flashlight-rustle', pan: 0.08 }],
  '9d': [{ timeSec: 0.3, kind: 'flashlight-click', pan: -0.15 }],
};

export function isShotBuilt(code: string): code is BuiltShotCode {
  return (BUILT_SHOT_CODES as readonly string[]).includes(code);
}

export function getBuiltShots(cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION): ShotEntry[] {
  return getShotsForCutVersion(cutVersion).filter((s) => isShotBuilt(s.code));
}

export function getMaxBuiltEndSec(cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION): number {
  const built = getBuiltShots(cutVersion);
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
  cutVersion?: FilmCutVersion;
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

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smootherstep(u: number): number {
  const c = clamp01(u);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpTuple3(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  return [lerpNum(a[0], b[0], t), lerpNum(a[1], b[1], t), lerpNum(a[2], b[2], t)];
}

function blendCamera(
  a: FilmCameraEval,
  b: FilmCameraEval,
  t: number,
): FilmCameraEval {
  return {
    position: lerpTuple3(a.position, b.position, t),
    target: lerpTuple3(a.target, b.target, t),
    fov: lerpNum(a.fov, b.fov, t),
    near: lerpNum(a.near, b.near, t),
    far: lerpNum(a.far, b.far, t),
  };
}

function lerpFacialControls(
  a: EvanFacialControls,
  b: EvanFacialControls,
  t: number,
): EvanFacialControls {
  return {
    mouthOpen: lerpNum(a.mouthOpen, b.mouthOpen, t),
    mouthFrown: lerpNum(a.mouthFrown, b.mouthFrown, t),
    mouthPress: lerpNum(a.mouthPress, b.mouthPress, t),
    eyeWide: lerpNum(a.eyeWide, b.eyeWide, t),
    eyeSquint: lerpNum(a.eyeSquint, b.eyeSquint, t),
    lidDroop: lerpNum(a.lidDroop, b.lidDroop, t),
    browInnerUp: lerpNum(a.browInnerUp, b.browInnerUp, t),
    browFurrow: lerpNum(a.browFurrow, b.browFurrow, t),
    browLower: lerpNum(a.browLower, b.browLower, t),
    browAsymmetry: lerpNum(a.browAsymmetry, b.browAsymmetry, t),
    gazeX: lerpNum(a.gazeX, b.gazeX, t),
    gazeY: lerpNum(a.gazeY, b.gazeY, t),
  };
}


type FilmEvalWithoutBeamDefaults = Omit<
  FilmEvaluation,
  'flashlight' | 'masterFade' | 'subtitle'
> & {
  flashlight?: FilmFlashlightEval;
  masterFade?: number;
  subtitle?: FilmSubtitleEval | null;
};

/**
 * Pure deterministic evaluation of the 3D scene at global film time `t` (in seconds).
 * All 20 shots (0a at 0:00 through 11 at 2:17) are active.
 */
export function evaluateFilmAtTime(
  t: number,
  options: FilmEvaluationOptions = {},
): FilmEvaluation {
  const core = evaluateFilmCoreAtTime(t, options);
  const actualLocalTimeSec = Math.max(
    0,
    Math.min(core.globalTimeSec - core.shot.startSec, core.shot.durationSec),
  );
  return {
    ...core,
    localTimeSec: actualLocalTimeSec,
    flashlight: core.flashlight ?? { beamIntensity: 0, glareIntensity: 0 },
    masterFade: core.masterFade ?? 1,
    subtitle: core.subtitle ?? null,
  };
}

function evaluateFilmCoreAtTime(
  t: number,
  options: FilmEvaluationOptions = {},
): FilmEvalWithoutBeamDefaults {
  const cutVersion: FilmCutVersion = options.cutVersion ?? DEFAULT_CUT_VERSION;
  const shots = getShotsForCutVersion(cutVersion);
  const totalSec = getTotalRuntimeSec(shots);
  const clampedT = Math.max(0, Math.min(t, totalSec));
  const rawShot = getShotAtTime(shots, clampedT) ?? shots[0];
  const built = isShotBuilt(rawShot.code);
  const shot = built ? rawShot : shots[0];

  const duration = Math.max(0.001, shot.durationSec);
  const actualLocalTimeSec = Math.max(0, Math.min(clampedT - shot.startSec, duration));
  const progress = actualLocalTimeSec / duration;
  const originalShot = SHOTS.find((s) => s.code === shot.code) ?? shot;
  const localTimeSec =
    cutVersion === 'original' ? actualLocalTimeSec : progress * originalShot.durationSec;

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
    mistVisible: shot.code === '0a' || shot.code === '0b',
    ripplesVisible: true,
  };

  const defaultAudio: FilmAudioEval = {
    tunnelDroneGain: 0,
    hum60HzGain: 0,
    rainExteriorGain: 1,
  };

  const poseTimeSec = Math.max(0, clampedT - 6.0);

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
      audio: defaultAudio,
      evan: {
        visible: true,
        opacity: evanOpacity,
        position: [evanX, evanY, evanZ],
        rotationY: Math.PI,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
        poseTimeSec,
      },
    };
  }

  // Shared 1a <-> 1b camera & lighting handoff at t = 18.0s locked to 1c's 54° wide lens
  const camera1aStart: FilmCameraEval = {
    position: [0.55, 0.24, -17.2],
    target: [0.0, 1.38, -6.5],
    fov: WIDE_SEQUENCE_FOV,
    near: 0.12,
    far: 105,
  };
  const camera1a1bHandoff: FilmCameraEval = {
    position: [0.36, 0.19, -17.05],
    target: [-0.05, 1.22, -11.2],
    fov: WIDE_SEQUENCE_FOV,
    near: 0.1,
    far: 105,
  };
  const camera1bHero: FilmCameraEval = {
    position: [0.24, 0.16, -17.15],
    target: [-0.08, 1.12, -13.4],
    fov: WIDE_SEQUENCE_FOV,
    near: 0.08,
    far: 105,
  };
  const camera1bLegSweep: FilmCameraEval = {
    position: [0.18, 0.22, -17.25],
    target: [-0.22, 0.88, -15.6],
    fov: WIDE_SEQUENCE_FOV,
    near: 0.1,
    far: 105,
  };

  if (shot.code === '1a') {
    // Shot 1a: Worm's-Eye Street Approach (0:12 – 0:18)
    // Opens on the low 54° wide puddle angle and smoothly glides lower into the
    // matched 54° handoff pose at 0:18 so Shot 1b picks up with zero optical snap.
    const evanX = -0.05;
    const evanZ = -7.2 - progress * 5.1;
    const evanY = roadSurfaceY(evanX, evanZ);
    const glideU = smootherstep((progress - 0.35) / 0.65);

    const wormsEyeCamera = blendCamera(camera1aStart, camera1a1bHandoff, glideU);

    const wormsEyeLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: lerpNum(0.032, 0.0315, glideU) * fogMul,
      keyIntensity: lerpNum(0.55, 0.565, glideU) * moonFillMul,
      rimIntensity: lerpNum(0.26, 0.28, glideU) * moonFillMul,
      heroLampMultiplier: lerpNum(1.35, 1.365, glideU) * lampMul,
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
      audio: defaultAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: Math.PI,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
        poseTimeSec,
      },
    };
  }

  if (shot.code === '1b') {
    // Shot 1b: Foreshortened Step Over Lens (0:18 – 0:24)
    // Eases seamlessly from 1a on the same locked 54° wide lens across the puddle step,
    // then tracks Evan's close left-leg sweep past the right edge of the lens at 0:24.
    const evanX = -0.05;
    const evanZ = -12.3 - progress * 5.1;
    const evanY = roadSurfaceY(evanX, evanZ);

    let wideWormCamera: FilmCameraEval;
    let rampU = 1;
    if (progress <= 0.45) {
      rampU = smootherstep(progress / 0.45);
      wideWormCamera = blendCamera(camera1a1bHandoff, camera1bHero, rampU);
    } else if (progress <= 0.72) {
      wideWormCamera = camera1bHero;
    } else {
      const sweepU = smootherstep((progress - 0.72) / 0.28);
      wideWormCamera = blendCamera(camera1bHero, camera1bLegSweep, sweepU);
    }

    const wideWormLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: lerpNum(0.0315, 0.031, rampU) * fogMul,
      keyIntensity: lerpNum(0.565, 0.58, rampU) * moonFillMul,
      rimIntensity: lerpNum(0.28, 0.3, rampU) * moonFillMul,
      heroLampMultiplier: lerpNum(1.365, 1.38, rampU) * lampMul,
      recedingLampMultiplier: 0.18 * lampMul,
      subwayGlowMultiplier: 0.0,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: wideWormCamera,
      lighting: wideWormLighting,
      weather,
      audio: defaultAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: Math.PI,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
        poseTimeSec,
      },
    };
  }

  if (shot.code === '1c') {
    // Shot 1c: Passing Behind His Back (0:24 – 0:31)
    // Continues seamlessly from 1b's -17.4m center-road position (x = -0.05), pivoting
    // low from pavement height behind Evan's right shoulder so he holds the left third
    // while amber streetlamps line the left, puddle sits below, and teal subway glows ahead right.
    const evanX = -0.05;
    const evanZ = -17.4 + progress * 5.95;
    const evanY = roadSurfaceY(evanX, evanZ);

    const camera1cPivotStart: FilmCameraEval = {
      position: [-0.65, 0.32, -21.25],
      target: [-0.55, 0.82, -13.5],
      fov: WIDE_SEQUENCE_FOV,
      near: 0.1,
      far: 105,
    };
    const camera1cSettled: FilmCameraEval = {
      position: [-1.2, 1.02, -20.85],
      target: [-1.35, 0.86, 2.5],
      fov: WIDE_SEQUENCE_FOV,
      near: 0.14,
      far: 105,
    };
    const pivotU = smootherstep(progress / 0.34);
    const rearCamera = blendCamera(camera1cPivotStart, camera1cSettled, pivotU);

    const subwayRevealU = smootherstep(progress / 0.45);
    const rearLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: lerpNum(0.031, 0.0325, pivotU) * fogMul,
      keyIntensity: lerpNum(0.58, 0.56, pivotU) * moonFillMul,
      rimIntensity: lerpNum(0.3, 0.34, pivotU) * moonFillMul,
      heroLampMultiplier: lerpNum(1.38, 1.28, pivotU) * lampMul,
      recedingLampMultiplier: lerpNum(0.18, 0.34, pivotU) * lampMul,
      subwayGlowMultiplier: subwayRevealU * 0.85 * lampMul,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: rearCamera,
      lighting: rearLighting,
      weather,
      audio: defaultAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: 0,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
        poseTimeSec,
      },
    };
  }

  if (shot.code === '02') {
    // Shot 02: Over-the-Shoulder Street Walk (0:31 – 0:42)
    // Hard cut from 1c straight into close OTS tracking just behind Evan's right shoulder
    // as he walks straight down the center roadbed from -11.45m to +0.50m beside the subway railings.
    const evanX = -0.05;
    const evanZ = -11.45 + progress * 11.95;
    const evanY = roadSurfaceY(evanX, evanZ);
    const camZ = evanZ - 1.24;
    const focusDistance = Math.max(4.5, 5.2 - camZ);
    const subtleAperture = 0.0055 / Math.max(3.5, focusDistance - 1.24);

    const otsCamera: FilmCameraEval = {
      position: [evanX - 0.54, evanY + 1.48, camZ],
      target: [evanX - 0.86, evanY + 1.15, evanZ + 8.5],
      fov: 46,
      near: 0.12,
      far: 105,
      dof: {
        enabled: true,
        focus: focusDistance,
        aperture: subtleAperture,
        maxblur: 0.006,
      },
    };

    const approachU = smootherstep(progress);
    const otsLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: lerpNum(0.0325, 0.0315, approachU) * fogMul,
      keyIntensity: lerpNum(0.56, 0.5, approachU) * moonFillMul,
      rimIntensity: lerpNum(0.34, 0.38, approachU) * moonFillMul,
      heroLampMultiplier: lerpNum(1.28, 0.82, approachU) * lampMul,
      recedingLampMultiplier: lerpNum(0.34, 0.42, approachU) * lampMul,
      subwayGlowMultiplier: lerpNum(0.85, 1.15, approachU) * lampMul,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: otsCamera,
      lighting: otsLighting,
      weather,
      audio: defaultAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: 0,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
        poseTimeSec,
      },
    };
  }

  if (shot.code === '03') {
    // Shot 03: Passing the Subway Station (0:42 – 0:52)
    // Flat 90° orthographic upper-body profile looking west (-X) across the street as Evan
    // walks steadily right-to-left (+Z) from +0.50m all the way past the subway railings to +9.50m.
    const evanX = -0.05;
    const evanZ = 0.5 + localTimeSec * 0.9;
    const evanY = roadSurfaceY(evanX, evanZ);
    const flickerPulse = 1.06 + Math.sin(localTimeSec * 9.0) * 0.08;

    const orthoCamera: FilmCameraEval = {
      projection: 'orthographic',
      orthoHalfHeight: 0.98,
      position: [2.65, 0.92, evanZ],
      target: [-4.82, 0.92, evanZ],
      fov: 35,
      near: 0.1,
      far: 60,
    };

    const stationLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.023 * fogMul,
      keyIntensity: 0.44 * moonFillMul,
      hemiIntensity: 0.38 * moonFillMul,
      crossFillColor: '#365564',
      crossFillIntensity: 0.24 * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: 0.34 * flickerPulse * moonFillMul,
      heroLampMultiplier: 0.36 * lampMul,
      recedingLampMultiplier: 0.45 * lampMul,
      subwayGlowMultiplier: flickerPulse * lampMul,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: orthoCamera,
      lighting: stationLighting,
      weather,
      audio: defaultAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: 0,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
        poseTimeSec,
      },
    };
  }

  if (shot.code === '04') {
    // Shot 04: Walk Past the Station (0:52 – 1:02)
    // Deep-focus 3/4 upper-body tracking view ahead of Evan looking back down-street (-Z):
    // Evan holds the left third, subway railings & pale-teal stairwell glow behind his left
    // shoulder, while East curb puddles, trash mounds, and amber lamps recede on the right.
    const evanX = -0.05;
    const evanZ = 9.5 + progress * 5.2;
    const evanY = roadSurfaceY(evanX, evanZ);
    const camZ = evanZ + 1.85;

    const threeQuarterCamera: FilmCameraEval = {
      projection: 'perspective',
      position: [1.05, 1.14, camZ],
      target: [-0.2, 1.14, evanZ - 9.5],
      fov: 38,
      near: 0.12,
      far: 105,
    };

    const walkPastU = smootherstep(progress);
    const walkPastLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.022 * fogMul,
      keyIntensity: 0.46 * moonFillMul,
      hemiIntensity: 0.38 * moonFillMul,
      crossFillColor: '#3a596c',
      crossFillIntensity: 0.26 * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: lerpNum(0.42, 0.34, walkPastU) * moonFillMul,
      heroLampMultiplier: lerpNum(0.85, 1.1, walkPastU) * lampMul,
      recedingLampMultiplier: lerpNum(0.65, 0.78, walkPastU) * lampMul,
      subwayGlowMultiplier: lerpNum(1.08, 0.92, walkPastU) * lampMul,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: threeQuarterCamera,
      lighting: walkPastLighting,
      weather,
      audio: defaultAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: 0,
        pose: 'pockets-walk',
        expression: 'weary-neutral',
        animated: true,
        poseTimeSec,
      },
    };
  }

  if (shot.code === '05') {
    // Shot 05: First Call & Front Glance Left (1:02 – 1:10)
    // Staggered human reaction: First Call sounds mid-stride at 1.05s, Evan slows to a
    // complete stop at 1.55s, holds frozen for a 0.25s beat, then drifts both eyes
    // cautiously screen-left (1.80s – 2.55s) before dismissing it and walking on at 6.00s.
    const evanX = -0.05;
    const baseZ = 14.7;
    const baseWalkTime = 56.0; // continuous with Shot 04 end (62 - 6)
    const frozenWalkTime = (64 * Math.PI) / 3.5; // ~57.44626s: neutral planted square stance

    let walkDist = 0;
    let shotPoseTime = baseWalkTime;

    if (localTimeSec <= 1.12) {
      walkDist = 0.52 * localTimeSec;
    } else if (localTimeSec <= 1.55) {
      const u = (localTimeSec - 1.12) / 0.43;
      walkDist = 0.5824 + 0.1118 * (2 * u - u * u);
    } else if (localTimeSec <= 6.0) {
      walkDist = 0.6942;
    } else {
      const dt = localTimeSec - 6.0;
      const walkEase = dt <= 0.4 ? (dt * dt) / 0.8 : dt - 0.2;
      walkDist = 0.6942 + walkEase * 0.52;
    }

    if (localTimeSec <= 0.85) {
      shotPoseTime = baseWalkTime + localTimeSec;
    } else if (localTimeSec <= 1.55) {
      const u = (localTimeSec - 0.85) / 0.7;
      const delta = frozenWalkTime - (baseWalkTime + 0.85);
      shotPoseTime =
        baseWalkTime +
        0.85 +
        (u * u * u - 2 * u * u + u) * 0.7 +
        (-2 * u * u * u + 3 * u * u) * delta;
    } else if (localTimeSec <= 6.0) {
      shotPoseTime = frozenWalkTime;
    } else {
      const dt = localTimeSec - 6.0;
      const walkEase = dt <= 0.4 ? (dt * dt) / 0.8 : dt - 0.2;
      shotPoseTime = frozenWalkTime + walkEase;
    }

    const evanZ = baseZ + walkDist;
    const evanY = roadSurfaceY(evanX, evanZ);
    const camZ = evanZ + 1.32;

    const neutralControls = getExpressionFacialControls('weary-neutral');
    const sideEyeLeftControls: EvanFacialControls = {
      ...getExpressionFacialControls('guarded-side-eye'),
      gazeX: -1.0,
      browAsymmetry: -1.0,
    };
    const dismissiveControls = getExpressionFacialControls('dismissive-fatigue');

    let expression: EvanExpressionId = 'weary-neutral';
    let facialControls: EvanFacialControls = neutralControls;

    if (localTimeSec >= 1.8 && localTimeSec < 2.55) {
      expression = 'guarded-side-eye';
      facialControls = lerpFacialControls(
        neutralControls,
        sideEyeLeftControls,
        smootherstep((localTimeSec - 1.8) / 0.75),
      );
    } else if (localTimeSec >= 2.55 && localTimeSec < 5.45) {
      expression = 'guarded-side-eye';
      facialControls = sideEyeLeftControls;
    } else if (localTimeSec >= 5.45 && localTimeSec < 6.05) {
      expression = 'dismissive-fatigue';
      facialControls = lerpFacialControls(
        sideEyeLeftControls,
        dismissiveControls,
        smootherstep((localTimeSec - 5.45) / 0.6),
      );
    } else if (localTimeSec >= 6.05) {
      expression = 'dismissive-fatigue';
      facialControls = dismissiveControls;
    }

    const onePointCamera: FilmCameraEval = {
      projection: 'perspective',
      position: [evanX, evanY + 1.48, camZ],
      target: [evanX, evanY + 1.48, evanZ - 24.0],
      fov: 34,
      near: 0.12,
      far: 105,
      dof: {
        enabled: true,
        focus: 1.24,
        aperture: 0.0022,
        maxblur: 0.0055,
      },
    };

    const flickerAccent =
      localTimeSec >= 1.5 && localTimeSec <= 3.6
        ? 1.05 + Math.sin((localTimeSec - 1.5) * 14.0) * 0.09
        : 1.02;

    const onePointLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.021 * fogMul,
      keyIntensity: 0.48 * moonFillMul,
      hemiIntensity: 0.4 * moonFillMul,
      crossFillColor: '#3a5a6e',
      crossFillIntensity: 0.28 * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: 0.42 * flickerAccent * moonFillMul,
      heroLampMultiplier: 0.95 * lampMul,
      recedingLampMultiplier: 0.78 * lampMul,
      subwayGlowMultiplier: 1.05 * flickerAccent * lampMul,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: onePointCamera,
      lighting: onePointLighting,
      weather,
      audio: defaultAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: 0,
        pose: 'pockets-walk',
        expression,
        facialControls,
        animated: true,
        poseTimeSec: shotPoseTime,
      },
    };
  }

  if (shot.code === '06') {
    // Shot 06: Walking Away & The Name Call (1:10 – 1:22)
    // Pulls slightly wider (1.32m -> 1.56m) in the same one-point perspective with subtle 50mm DOF:
    // walks 5.5s in Dismissive Fatigue, hears whispered "Evan..." at 1:15.5 (5.50s), slows to a
    // complete halt by 1:16.2 (6.20s), holds a frozen beat, then widens eyes & parts mouth in disbelief.
    const evanX = -0.05;
    const baseZ = 16.3302; // continuous with Shot 05 end (14.7 + 0.6942 + 1.8 * 0.52)
    const baseWalkTime = (64 * Math.PI) / 3.5 + 1.8; // ~59.24626s continuous with Shot 05 end
    const frozenWalkTime = (73 * Math.PI) / 3.5; // ~65.52465s: clean square planted stance

    let walkDist = 0;
    let shotPoseTime = baseWalkTime;

    if (localTimeSec <= 5.58) {
      walkDist = 0.52 * localTimeSec;
    } else if (localTimeSec <= 6.2) {
      const u = (localTimeSec - 5.58) / 0.62;
      walkDist = 2.9016 + 0.1612 * (2 * u - u * u);
    } else {
      walkDist = 3.0628;
    }

    if (localTimeSec <= 5.55) {
      shotPoseTime = baseWalkTime + localTimeSec + 0.006 * localTimeSec * localTimeSec;
    } else if (localTimeSec <= 6.2) {
      const u = (localTimeSec - 5.55) / 0.65;
      const startTime = baseWalkTime + 5.55 + 0.006 * 5.55 * 5.55;
      const startRate = 1 + 0.012 * 5.55;
      const delta = frozenWalkTime - startTime;
      shotPoseTime =
        startTime +
        (u * u * u - 2 * u * u + u) * (startRate * 0.65) +
        (-2 * u * u * u + 3 * u * u) * delta;
    } else {
      shotPoseTime = frozenWalkTime;
    }

    const evanZ = baseZ + walkDist;
    const evanY = roadSurfaceY(evanX, evanZ);

    const pullU = smootherstep(localTimeSec / 1.2);
    const camOffsetZ = lerpNum(1.32, 1.56, pullU);
    const camYOffset = lerpNum(1.48, 1.44, pullU);
    const camZ = evanZ + camOffsetZ;

    const dismissiveControls = getExpressionFacialControls('dismissive-fatigue');
    const caughtListeningControls: EvanFacialControls = {
      ...getExpressionFacialControls('weary-neutral'),
      mouthOpen: 0.08,
      eyeWide: 0.36,
      browInnerUp: 0.24,
      gazeY: -0.12,
    };
    const disturbedDisbeliefControls: EvanFacialControls = {
      mouthOpen: 0.62,
      mouthFrown: 0.52,
      mouthPress: 0,
      eyeWide: 0.92,
      eyeSquint: 0,
      lidDroop: 0,
      browInnerUp: 0.86,
      browFurrow: 0.16,
      browLower: 0,
      browAsymmetry: -0.15,
      gazeX: -0.12,
      gazeY: -0.15,
    };

    let expression: EvanExpressionId = 'dismissive-fatigue';
    let facialControls: EvanFacialControls = dismissiveControls;

    if (localTimeSec >= 5.55 && localTimeSec < 6.2) {
      expression = 'tense-hesitation';
      facialControls = lerpFacialControls(
        dismissiveControls,
        caughtListeningControls,
        smootherstep((localTimeSec - 5.55) / 0.65),
      );
    } else if (localTimeSec >= 6.2 && localTimeSec < 6.5) {
      expression = 'tense-hesitation';
      facialControls = caughtListeningControls;
    } else if (localTimeSec >= 6.5 && localTimeSec < 7.45) {
      expression = 'tense-hesitation';
      facialControls = lerpFacialControls(
        caughtListeningControls,
        disturbedDisbeliefControls,
        smootherstep((localTimeSec - 6.5) / 0.95),
      );
    } else if (localTimeSec >= 7.45) {
      expression = 'tense-hesitation';
      facialControls = disturbedDisbeliefControls;
    }

    const farOnePointCamera: FilmCameraEval = {
      projection: 'perspective',
      position: [evanX, evanY + camYOffset, camZ],
      target: [evanX, evanY + camYOffset, evanZ - 26.0],
      fov: 34,
      near: 0.12,
      far: 105,
      dof: {
        enabled: true,
        focus: camOffsetZ - 0.08,
        aperture: 0.0022,
        maxblur: 0.0055,
      },
    };

    const farOnePointLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.0215 * fogMul,
      keyIntensity: 0.47 * moonFillMul,
      hemiIntensity: 0.39 * moonFillMul,
      crossFillColor: '#3a5a6e',
      crossFillIntensity: 0.27 * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: 0.38 * moonFillMul,
      heroLampMultiplier: 0.92 * lampMul,
      recedingLampMultiplier: 0.8 * lampMul,
      subwayGlowMultiplier: 1.02 * lampMul,
    };

    let subtitle: FilmSubtitleEval | null = null;
    if (localTimeSec >= 5.42 && localTimeSec <= 7.72) {
      const fadeIn =
        localTimeSec < 5.7
          ? smootherstep((localTimeSec - 5.42) / 0.28)
          : 1;
      const fadeOut =
        localTimeSec > 7.1
          ? 1 - smootherstep((localTimeSec - 7.1) / 0.62)
          : 1;
      const subOpacity = fadeIn * fadeOut;
      if (subOpacity > 0.002) {
        subtitle = { text: 'Evan...', opacity: subOpacity };
      }
    }

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: farOnePointCamera,
      lighting: farOnePointLighting,
      weather,
      audio: defaultAudio,
      subtitle,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY: 0,
        pose: 'pockets-walk',
        expression,
        facialControls,
        animated: true,
        poseTimeSec: shotPoseTime,
      },
    };
  }

  const sharedFrozenWalkTime = (73 * Math.PI) / 3.5;

  if (shot.code === '07') {
    // Shot 07: Slow Turn (1:22 – 1:30, 8s)
    // Holds frozen 1.5s facing forward in disturbed disbelief, slowly turns 180° left
    // toward the subway entrance (rotationY: 0 -> -π) across 1.5s..5.0s as expression
    // settles into Quiet Dread, racks focus onto the glowing subway (5.0s..6.1s), then
    // begins walking back down the wet street toward the West subway curb (6.1s..8.0s).
    const baseEvanX = -0.05;
    const baseEvanZ = 19.393; // continuous with Shot 06 end (16.3302 + 3.0628)

    const pushU = smootherstep(localTimeSec / 3.0);
    const turnU = localTimeSec <= 1.5 ? 0 : smootherstep((localTimeSec - 1.5) / 3.5);
    const rackU = localTimeSec <= 5.0 ? 0 : smootherstep((localTimeSec - 5.0) / 1.1);

    const walkDt = Math.max(0, localTimeSec - 6.1);
    const walkEase = walkDt <= 0.5 ? (walkDt * walkDt) / 1.0 : walkDt - 0.25;
    const walkDist = walkEase * 0.68;
    const curbAngle = 0.22;
    const angleU = walkDt <= 0 ? 0 : smootherstep(walkDt / 0.8);

    const evanX = baseEvanX - walkDist * Math.sin(curbAngle);
    const evanZ = baseEvanZ - walkDist * Math.cos(curbAngle);
    const evanY = roadSurfaceY(evanX, evanZ);
    const baseCamY = roadSurfaceY(baseEvanX, baseEvanZ);

    const rotationY = lerpNum(0, -Math.PI, turnU) + lerpNum(0, curbAngle, angleU);
    const shotPoseTime = sharedFrozenWalkTime + walkEase * 1.15;

    const disturbedDisbeliefControls: EvanFacialControls = {
      mouthOpen: 0.62,
      mouthFrown: 0.52,
      mouthPress: 0,
      eyeWide: 0.92,
      eyeSquint: 0,
      lidDroop: 0,
      browInnerUp: 0.86,
      browFurrow: 0.16,
      browLower: 0,
      browAsymmetry: -0.15,
      gazeX: -0.12,
      gazeY: -0.15,
    };
    const quietDreadControls = getExpressionFacialControls('quiet-dread');
    let expression: EvanExpressionId = 'tense-hesitation';
    let facialControls = disturbedDisbeliefControls;

    if (localTimeSec >= 1.5 && localTimeSec < 4.2) {
      expression = 'quiet-dread';
      facialControls = lerpFacialControls(
        disturbedDisbeliefControls,
        quietDreadControls,
        smootherstep((localTimeSec - 1.5) / 2.7),
      );
    } else if (localTimeSec >= 4.2) {
      expression = 'quiet-dread';
      facialControls = quietDreadControls;
    }

    const camX = lerpNum(baseEvanX, -0.32, turnU);
    const camYOffset = lerpNum(1.44, 1.45, pushU);
    const camZOffset = lerpNum(1.56, 1.25, pushU);
    const camZ = baseEvanZ + camZOffset;
    const targetX = lerpNum(baseEvanX, 0.08, turnU);
    const targetZ = baseEvanZ - lerpNum(26.0, 20.0, turnU);

    const faceDist = Math.hypot(camX - baseEvanX, camYOffset - 1.52, camZ - baseEvanZ);
    const faceFocus = Math.max(0.85, faceDist - 0.06);
    const subwayFocus = Math.hypot(-4.82 - camX, 0.45 - (baseCamY + camYOffset), 6.2 - camZ);
    const dofFocus = lerpNum(faceFocus, subwayFocus, rackU);

    const turnCamera: FilmCameraEval = {
      projection: 'perspective',
      position: [camX, baseCamY + camYOffset, camZ],
      target: [targetX, baseCamY + camYOffset, targetZ],
      fov: 34,
      near: 0.12,
      far: 105,
      dof: {
        enabled: true,
        focus: dofFocus,
        aperture: lerpNum(0.0022, 0.0026, rackU),
        maxblur: lerpNum(0.0055, 0.0068, rackU),
      },
    };

    const dreadU = smootherstep(progress);
    const turnLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.0215 * fogMul,
      keyIntensity: lerpNum(0.47, 0.44, dreadU) * moonFillMul,
      hemiIntensity: lerpNum(0.39, 0.36, dreadU) * moonFillMul,
      crossFillColor: '#3a5d6f',
      crossFillIntensity: 0.29 * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: lerpNum(0.38, 0.48, dreadU) * moonFillMul,
      heroLampMultiplier: 0.9 * lampMul,
      recedingLampMultiplier: 0.8 * lampMul,
      subwayGlowMultiplier: lerpNum(1.02, 1.24, dreadU) * lampMul,
    };

    const turnAudio: FilmAudioEval = {
      tunnelDroneGain: lerpNum(0.08, 0.42, dreadU),
      hum60HzGain: lerpNum(0.05, 0.34, dreadU),
      rainExteriorGain: 1.0,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: turnCamera,
      lighting: turnLighting,
      weather,
      audio: turnAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY,
        pose: 'pockets-walk',
        expression,
        facialControls,
        animated: true,
        poseTimeSec: shotPoseTime,
      },
    };
  }

  // Exact locked 64° wide worm's-eye frame shared across Shot 8a & Shot 8b (true world orientation, subway screen-right)
  const lockedWormsEyeCamera: FilmCameraEval = {
    projection: 'perspective',
    position: [-2.75, 0.11, 1.05],
    target: [-4.15, 0.42, 4.35],
    fov: 64,
    near: 0.08,
    far: 105,
  };

  if (shot.code === '8a') {
    // Shot 8a: Worm's-Eye Subway Approach (1:30 – 1:35, 5s)
    // Camera sits close behind Evan's worn boots & blue jeans on screen-left at entry,
    // then tracks him continuously stepping up the West curb all the way onto the
    // exact Shot 8b concrete threshold lip (-4.82, 0.0, 3.74) with zero cut teleport.
    const startX = -2.32;
    const startZ = 1.98;
    const endX = -4.82;
    const endZ = 3.74;

    const decelStartSec = 4.15;
    const decelDurSec = 0.85;
    const vScale = 1 / (decelStartSec + 0.5 * decelDurSec);
    const walkTravelU =
      localTimeSec <= decelStartSec
        ? localTimeSec * vScale
        : 1 - 0.5 * vScale * decelDurSec * Math.pow((5.0 - localTimeSec) / decelDurSec, 2);

    const evanX = lerpNum(startX, endX, walkTravelU);
    const evanZ = lerpNum(startZ, endZ, walkTravelU);
    const roadY = roadSurfaceY(evanX, evanZ);
    const curbStepU = smootherstep((-3.55 - evanX) / 0.3);
    const evanY = lerpNum(roadY, 0.0, curbStepU);

    const walkHeadingY = Math.atan2(endX - startX, endZ - startZ);
    const pivotToStairsU = localTimeSec <= 4.0 ? 0 : smootherstep((localTimeSec - 4.0) / 1.0);
    const rotationY = lerpNum(walkHeadingY, 0, pivotToStairsU);

    const startWalkTime = (72 * Math.PI) / 3.5;
    const endWalkTime = (77 * Math.PI) / 3.5;
    const strideWalkTime = lerpNum(startWalkTime, endWalkTime, walkTravelU);

    const settleU = localTimeSec <= 4.2 ? 0 : smootherstep((localTimeSec - 4.2) / 0.8);
    const approachLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: lerpNum(0.0215, 0.021, settleU) * fogMul,
      keyColor: '#67e8f9',
      keyIntensity: lerpNum(0.78, 0.72, settleU) * moonFillMul,
      keyPosition: [-4.82, lerpNum(0.72, 0.65, settleU), lerpNum(4.1, 4.15, settleU)],
      hemiSky: '#1f3644',
      hemiGround: '#103030',
      hemiIntensity: lerpNum(0.44, 0.42, settleU) * moonFillMul,
      crossFillColor: '#4fd1c5',
      crossFillIntensity: lerpNum(0.46, 0.44, settleU) * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: lerpNum(0.74, 0.78, settleU) * moonFillMul,
      heroLampMultiplier: lerpNum(0.9, 0.84, settleU) * lampMul,
      recedingLampMultiplier: lerpNum(0.56, 0.52, settleU) * lampMul,
      subwayGlowMultiplier: lerpNum(1.52, 1.62, settleU) * lampMul,
    };

    const approachAudio: FilmAudioEval = {
      tunnelDroneGain: lerpNum(0.42, 0.58, progress),
      hum60HzGain: lerpNum(0.34, 0.52, progress),
      rainExteriorGain: lerpNum(1.0, 0.92, settleU),
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: lockedWormsEyeCamera,
      lighting: approachLighting,
      weather,
      audio: approachAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [evanX, evanY, evanZ],
        rotationY,
        pose: 'pockets-walk',
        expression: 'quiet-dread',
        animated: true,
        poseTimeSec: strideWalkTime,
      },
    };
  }

  if (shot.code === '8b') {
    // Shot 8b: Threshold — Locked Wide (1:35 – 1:39, 4s)
    // Hard match cut across the identical 64° locked worm's-eye frame: Evan now stands small
    // on the top concrete threshold lip (screen-left) with crisp teal stairwell rim on his denim & hood.
    const thresholdX = -4.82;
    const thresholdY = 0.0;
    const thresholdZ = 3.74;

    const thresholdLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.021 * fogMul,
      keyColor: '#67e8f9',
      keyIntensity: 0.72 * moonFillMul,
      keyPosition: [-4.82, 0.65, 4.15],
      hemiSky: '#1e3442',
      hemiGround: '#103030',
      hemiIntensity: 0.42 * moonFillMul,
      crossFillColor: '#4fd1c5',
      crossFillIntensity: 0.44 * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: 0.78 * moonFillMul,
      heroLampMultiplier: 0.84 * lampMul,
      recedingLampMultiplier: 0.52 * lampMul,
      subwayGlowMultiplier: 1.62 * lampMul,
    };

    const thresholdAudio: FilmAudioEval = {
      tunnelDroneGain: lerpNum(0.58, 0.68, progress),
      hum60HzGain: lerpNum(0.52, 0.62, progress),
      rainExteriorGain: 0.92,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: lockedWormsEyeCamera,
      lighting: thresholdLighting,
      weather,
      audio: thresholdAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [thresholdX, thresholdY, thresholdZ],
        rotationY: 0,
        pose: 'pockets',
        expression: 'quiet-dread',
        animated: true,
        poseTimeSec: localTimeSec,
      },
    };
  }

  if (shot.code === '8c') {
    // Shot 8c: Looking Up From the Stairs (1:39 – 1:44, 5s)
    // Deep inside the concrete overhang looking steeply up the 14 wet steps and sloped
    // rusted handrails at Evan standing centered at the top threshold against the night sky.
    const thresholdX = -4.82;
    const thresholdY = 0.0;
    const thresholdZ = 3.74;

    const stairwellUpCamera: FilmCameraEval = {
      projection: 'perspective',
      position: [-4.82, -2.02, 8.55],
      target: [-4.82, 0.72, 3.72],
      fov: 58,
      near: 0.1,
      far: 105,
    };

    const stairwellLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.02 * fogMul,
      keyColor: '#67e8f9',
      keyIntensity: 0.74 * moonFillMul,
      keyPosition: [-4.82, -1.5, 7.2],
      hemiSky: '#1e3540',
      hemiGround: '#103632',
      hemiIntensity: 0.44 * moonFillMul,
      crossFillColor: '#4fd1c5',
      crossFillIntensity: 0.42 * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: 0.54 * moonFillMul,
      heroLampMultiplier: 0.35 * lampMul,
      recedingLampMultiplier: 0.25 * lampMul,
      subwayGlowMultiplier: 1.56 * lampMul,
    };

    const stairwellAudio: FilmAudioEval = {
      tunnelDroneGain: lerpNum(0.78, 0.9, progress),
      hum60HzGain: lerpNum(0.78, 0.88, progress),
      rainExteriorGain: 0.62,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: stairwellUpCamera,
      lighting: stairwellLighting,
      weather,
      audio: stairwellAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [thresholdX, thresholdY, thresholdZ],
        rotationY: 0,
        pose: 'pockets',
        expression: 'focused-squint',
        animated: true,
        poseTimeSec: localTimeSec,
      },
    };
  }

  if (shot.code === '9a') {
    // Shot 9a: Threshold Hesitation (1:44 – 1:47, 3s)
    // Tight upward close-up from inside the upper stairwell looking under Evan's hood
    // with 50mm shallow street DOF, pale-green fluorescent uplight on chin/face, while
    // Evan tucks his chin down slightly and drops both eyes downward into the dark stairwell.
    const thresholdX = -4.82;
    const thresholdY = 0.0;
    const thresholdZ = 3.74;

    const upwardCloseupCamera: FilmCameraEval = {
      projection: 'perspective',
      position: [-4.82, 1.16, 4.72],
      target: [-4.82, 1.52, 3.72],
      fov: 28,
      near: 0.08,
      far: 105,
      dof: {
        enabled: true,
        focus: 1.04,
        aperture: 0.0024,
        maxblur: 0.0062,
      },
    };

    const closeupLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.026 * fogMul,
      keyColor: '#8ce6b2',
      keyIntensity: 0.88 * moonFillMul,
      keyPosition: [-4.82, -0.35, 5.2],
      hemiSky: '#152229',
      hemiGround: '#1a4236',
      hemiIntensity: 0.42 * moonFillMul,
      crossFillColor: '#5fdba7',
      crossFillIntensity: 0.34 * moonFillMul,
      rimColor: '#6ee7b7',
      rimIntensity: 0.66 * moonFillMul,
      heroLampMultiplier: 0.12 * lampMul,
      recedingLampMultiplier: 0.1 * lampMul,
      subwayGlowMultiplier: 1.68 * lampMul,
    };

    const closeupAudio: FilmAudioEval = {
      tunnelDroneGain: 0.88,
      hum60HzGain: 0.84,
      rainExteriorGain: 0.72,
    };

    const lookDownFacialControls: EvanFacialControls = {
      ...getExpressionFacialControls('frozen-unease'),
      gazeX: -0.06,
      gazeY: -0.96,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: upwardCloseupCamera,
      lighting: closeupLighting,
      weather,
      audio: closeupAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [thresholdX, thresholdY, thresholdZ],
        rotationY: 0,
        pose: 'pockets',
        poseOverrides: { neckPitchOffset: 0.22 },
        expression: 'frozen-unease',
        facialControls: lookDownFacialControls,
        animated: true,
        poseTimeSec: localTimeSec,
      },
    };
  }

  // Exact locked rear-3/4 shallow-depth macro camera shared across Shot 9b & Shot 9c:
  // frames backpack rear pocket screen-left, open -X side pocket + cuff + hand dead center,
  // and soft pale-green stairwell bokeh spill off Evan's front-right flank.
  const lockedBackpackMacroCamera: FilmCameraEval = {
    projection: 'perspective',
    position: [-5.48, 1.14, 3.14],
    target: [-4.95, 1.17, 3.58],
    fov: 36,
    near: 0.05,
    far: 105,
    dof: {
      enabled: true,
      focus: 0.66,
      aperture: 0.0028,
      maxblur: 0.0068,
    },
  };

  const macroLighting: FilmLightingEval = {
    ...rooftopLighting,
    fogDensity: 0.023 * fogMul,
    keyColor: '#8ae8b8',
    keyIntensity: 0.82 * moonFillMul,
    keyPosition: [-4.82, -0.45, 5.4],
    hemiSky: '#16242b',
    hemiGround: '#1a4236',
    hemiIntensity: 0.44 * moonFillMul,
    crossFillColor: '#63d8ac',
    crossFillIntensity: 0.36 * moonFillMul,
    rimColor: '#86efac',
    rimIntensity: 0.72 * moonFillMul,
    heroLampMultiplier: 0.16 * lampMul,
    recedingLampMultiplier: 0.14 * lampMul,
    subwayGlowMultiplier: 1.75 * lampMul,
  };

  const macroAudio: FilmAudioEval = {
    tunnelDroneGain: 0.82,
    hum60HzGain: 0.78,
    rainExteriorGain: 0.8,
  };

  if (shot.code === '9b') {
    // Shot 9b: Reaching Into Backpack (1:47 – 1:50, 3s)
    // Right hand leaves hoodie kangaroo pocket, clears torso/pocket rim, and slips cleanly
    // down into the open dark backpack side pocket.
    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: lockedBackpackMacroCamera,
      lighting: macroLighting,
      weather,
      audio: macroAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [-4.82, 0.0, 3.74],
        rotationY: 0,
        pose: 'backpack-reach',
        expression: 'frozen-unease',
        animated: true,
        poseTimeSec: localTimeSec,
      },
    };
  }

  if (shot.code === '9c') {
    // Shot 9c: Drawing the Flashlight (1:50 – 1:53, 3s)
    // Matched locked macro camera from Shot 9b as Evan grips and pulls the unlit
    // dark gunmetal flashlight cleanly out of the open backpack side pocket.
    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: lockedBackpackMacroCamera,
      lighting: macroLighting,
      weather,
      audio: macroAudio,
      evan: {
        visible: true,
        opacity: 1,
        position: [-4.82, 0.0, 3.74],
        rotationY: 0,
        pose: 'flashlight-pull',
        expression: 'frozen-unease',
        animated: true,
        poseTimeSec: localTimeSec,
      },
    };
  }

  if (shot.code === '9d') {
    // Shot 9d: Beam On / Camera Angle (1:53 – 1:57, 4s)
    // Matched Shot 8c deep stairwell camera looking steeply up the wet steps at Evan
    // on the threshold; walls are dimmed so the sudden warm-white flashlight cone
    // aimed down center stairs and lens glare halo/streak dominate the frame.
    const stairwellMatchedCamera: FilmCameraEval = {
      projection: 'perspective',
      position: [-4.82, -2.02, 8.55],
      target: [-4.82, 0.72, 3.72],
      fov: 58,
      near: 0.1,
      far: 105,
    };

    const dimmedStairwellLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.021 * fogMul,
      keyColor: '#67e8f9',
      keyIntensity: 0.36 * moonFillMul,
      keyPosition: [-4.82, -1.5, 7.2],
      hemiSky: '#162830',
      hemiGround: '#0a2220',
      hemiIntensity: 0.28 * moonFillMul,
      crossFillColor: '#4fd1c5',
      crossFillIntensity: 0.22 * moonFillMul,
      rimColor: '#5eead4',
      rimIntensity: 0.44 * moonFillMul,
      heroLampMultiplier: 0.22 * lampMul,
      recedingLampMultiplier: 0.16 * lampMul,
      subwayGlowMultiplier: 0.42 * lampMul,
    };

    const beamClickU =
      cutVersion === 'beat-timed'
        ? 0.35 + 0.65 * smootherstep(actualLocalTimeSec / 0.12)
        : localTimeSec <= 0.28
          ? 0
          : smootherstep((localTimeSec - 0.28) / 0.14);
    const shimmer = 1 + Math.sin(localTimeSec * 2.2) * 0.03;

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: stairwellMatchedCamera,
      lighting: dimmedStairwellLighting,
      weather,
      audio: {
        tunnelDroneGain: 0.88,
        hum60HzGain: 0.62,
        rainExteriorGain: 0.56,
      },
      evan: {
        visible: true,
        opacity: 1,
        position: [-4.82, 0.0, 3.74],
        rotationY: 0,
        pose: 'flashlight-draw',
        poseOverrides: {
          neckPitchOffset: 0.14,
          rightArmPitchOffset: 0.14,
          rightArmYawOffset: 0.06,
          flashlightAimDown: 0.24,
        },
        expression: 'focused-squint',
        animated: true,
        poseTimeSec: localTimeSec,
      },
      flashlight: {
        beamIntensity: 1.05 * beamClickU * shimmer,
        glareIntensity: 1.0 * beamClickU * shimmer,
      },
    };
  }

  // Exact locked high-angle overhead stairwell camera shared by Shot 10 & Shot 11 match cut
  const overheadStairwellCamera: FilmCameraEval = {
    projection: 'perspective',
    position: [-4.82, 1.62, 2.38],
    target: [-4.82, -1.52, 8.15],
    fov: 52,
    near: 0.1,
    far: 105,
  };

  if (shot.code === '10') {
    // Shot 10: The Descent (1:57 – 2:05, 8s)
    // High-angle centered stairwell POV looking down past the iron railings.
    // The overhang fluorescent tube is dark/off while Evan descends cautiously one
    // tread at a time with anchored stance feet, sweeping his right-hand beam across
    // the damp screen-right (-X) wall & lower treads before vanishing into the void.
    const stair = computeEvanStairDescentKinematics(localTimeSec, true);

    const voidFade =
      localTimeSec <= 5.85 ? 1 : 1 - smootherstep((localTimeSec - 5.85) / 1.65);
    const beamSweepYaw = -0.68 + Math.sin(localTimeSec * 1.45) * 0.24;

    const descentLighting: FilmLightingEval = {
      ...rooftopLighting,
      fogDensity: 0.018 * fogMul,
      keyColor: '#507288',
      keyIntensity: 0.24 * moonFillMul,
      keyPosition: [-4.82, 6.0, 2.0],
      hemiSky: '#0f1b24',
      hemiGround: '#040608',
      hemiIntensity: 0.2 * moonFillMul,
      crossFillColor: '#283d4a',
      crossFillIntensity: 0.16 * moonFillMul,
      rimColor: '#4a6e7a',
      rimIntensity: 0.28 * moonFillMul,
      heroLampMultiplier: 0.26 * lampMul,
      recedingLampMultiplier: 0.18 * lampMul,
      subwayGlowMultiplier: 0.08 * lampMul,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: overheadStairwellCamera,
      lighting: descentLighting,
      weather,
      audio: {
        tunnelDroneGain: lerpNum(0.86, 0.96, progress),
        hum60HzGain: 0.14,
        rainExteriorGain: 0.44,
      },
      evan: {
        visible: voidFade > 0.002,
        opacity: voidFade,
        position: [-4.82, stair.hipsOffsetY, stair.hipsWorldZ],
        rotationY: 0,
        pose: 'flashlight-draw',
        poseOverrides: {
          neckPitchOffset: 0.16,
          lowerBodyPose: 'stair-descent',
          rightArmYawOffset: beamSweepYaw,
          rightArmPitchOffset: 0.12,
          flashlightAimDown: 0.22,
        },
        expression: 'focused-squint',
        animated: true,
        poseTimeSec: localTimeSec,
      },
      flashlight: {
        beamIntensity: 1.2 * voidFade,
        glareIntensity: 0.16 * voidFade,
      },
    };
  }

  if (shot.code === '11') {
    // Shot 11: The Empty Stairs (2:05 – 2:17, 12s)
    // Exact locked match cut from Shot 10 onto an empty stairwell: pale-teal overhead
    // fluorescent tube flickers weakly back on over the wet lower treads before
    // fading cleanly to black and silence at 2:17.
    const sputter =
      0.78 +
      Math.sin(localTimeSec * 16.0) * 0.16 +
      (localTimeSec > 2.25 && localTimeSec < 2.55 ? -0.35 : 0);
    const endFade =
      localTimeSec <= 10.4
        ? 1
        : localTimeSec >= 11.999
          ? 0
          : 1 - smootherstep((localTimeSec - 10.4) / 1.6);

    const emptyStairsLighting: FilmLightingEval = {
      ...rooftopLighting,
      backgroundHex: interpolateHexColor('#000000', skyHex, endFade),
      fogHex: interpolateHexColor('#000000', skyHex, endFade),
      fogDensity: 0.021 * fogMul,
      exposure: rooftopLighting.exposure * endFade,
      envIntensity: rooftopLighting.envIntensity * endFade,
      keyColor: '#5eead4',
      keyIntensity: 0.34 * moonFillMul * endFade,
      keyPosition: [-4.82, 4.5, 4.2],
      hemiSky: '#162933',
      hemiGround: '#081b1a',
      hemiIntensity: 0.28 * moonFillMul * endFade,
      crossFillColor: '#385866',
      crossFillIntensity: 0.22 * moonFillMul * endFade,
      rimColor: '#5eead4',
      rimIntensity: 0.3 * moonFillMul * endFade,
      heroLampMultiplier: 0.22 * lampMul * endFade,
      recedingLampMultiplier: 0.14 * lampMul * endFade,
      subwayGlowMultiplier: Math.max(0.28, 0.88 * sputter) * lampMul * endFade,
    };

    return {
      shot,
      isBuilt: built,
      globalTimeSec: clampedT,
      localTimeSec,
      progress,
      camera: overheadStairwellCamera,
      lighting: emptyStairsLighting,
      weather,
      audio: {
        tunnelDroneGain: lerpNum(0.92, 0.72, progress),
        hum60HzGain: 0.56 * Math.max(0.4, sputter),
        rainExteriorGain: 0.42,
        masterFade: endFade,
      },
      evan: {
        visible: false,
        opacity: 0,
        position: [-4.82, -2.66, 9.95],
        rotationY: 0,
        pose: 'pockets',
        expression: 'quiet-dread',
        animated: false,
        poseTimeSec: 0,
      },
      flashlight: {
        beamIntensity: 0,
        glareIntensity: 0,
      },
      masterFade: endFade,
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
    audio: defaultAudio,
    evan: {
      visible: false,
      opacity: 0,
      position: [-0.05, roadSurfaceY(-0.05, 0.6), 0.6],
      rotationY: Math.PI,
      pose: 'pockets-walk',
      expression: 'weary-neutral',
      animated: false,
      poseTimeSec: 0,
    },
  };
}

const beatTimedFootstepsCache: Record<string, readonly FootstepCue[]> = {};
const beatTimedEventsCache: Record<string, readonly ShotEventCue[]> = {};

function getShotFootstepsForCut(
  shotCode: string,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): readonly FootstepCue[] | undefined {
  const base = SHOT_FOOTSTEPS_BY_CODE[shotCode];
  if (!base || cutVersion === 'original') return base;
  if (beatTimedFootstepsCache[shotCode]) return beatTimedFootstepsCache[shotCode];
  const origShot = SHOTS.find((s) => s.code === shotCode);
  const beatShot = getShotsForCutVersion('beat-timed').find((s) => s.code === shotCode);
  const ratio =
    origShot && beatShot && origShot.durationSec > 0
      ? beatShot.durationSec / origShot.durationSec
      : 1;
  const scaled = base.map((c) => ({
    ...c,
    timeSec: Number((c.timeSec * ratio).toFixed(4)),
  }));
  beatTimedFootstepsCache[shotCode] = scaled;
  return scaled;
}

function getShotEventsForCut(
  shotCode: string,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): readonly ShotEventCue[] | undefined {
  const base = SHOT_EVENTS_BY_CODE[shotCode];
  if (!base || cutVersion === 'original') return base;
  if (beatTimedEventsCache[shotCode]) return beatTimedEventsCache[shotCode];
  const origShot = SHOTS.find((s) => s.code === shotCode);
  const beatShot = getShotsForCutVersion('beat-timed').find((s) => s.code === shotCode);
  const ratio =
    origShot && beatShot && origShot.durationSec > 0
      ? beatShot.durationSec / origShot.durationSec
      : 1;
  const scaled = base.map((c) => ({
    ...c,
    timeSec:
      shotCode === '9d' && c.kind === 'flashlight-click'
        ? 0
        : Number((c.timeSec * ratio).toFixed(4)),
  }));
  beatTimedEventsCache[shotCode] = scaled;
  return scaled;
}

/**
 * Returns any footstep cues whose scheduled timestamp falls within (prevLocalT, nextLocalT]
 * while handling loop wrap-around cleanly inside a single shot.
 */
export function collectFootstepCuesInRange(
  shotCode: string,
  prevLocalT: number,
  nextLocalT: number,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): FootstepCue[] {
  const cues = getShotFootstepsForCut(shotCode, cutVersion);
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
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): FootstepCue[] {
  if (prevShotCode === nextShotCode) {
    return collectFootstepCuesInRange(nextShotCode, prevLocalT, nextLocalT, cutVersion);
  }
  return [
    ...collectFootstepCuesInRange(prevShotCode, prevLocalT, Number.POSITIVE_INFINITY, cutVersion),
    ...collectFootstepCuesInRange(nextShotCode, -1e-6, nextLocalT, cutVersion),
  ];
}

export function collectEventCuesInRange(
  shotCode: string,
  prevLocalT: number,
  nextLocalT: number,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): ShotEventCue[] {
  const cues = getShotEventsForCut(shotCode, cutVersion);
  if (!cues || nextLocalT === prevLocalT) return [];

  if (nextLocalT > prevLocalT) {
    return cues.filter((c) => c.timeSec > prevLocalT && c.timeSec <= nextLocalT);
  }

  return [
    ...cues.filter((c) => c.timeSec > prevLocalT),
    ...cues.filter((c) => c.timeSec <= nextLocalT),
  ];
}

export function collectEventCuesForStep(
  prevShotCode: string,
  prevLocalT: number,
  nextShotCode: string,
  nextLocalT: number,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): ShotEventCue[] {
  if (prevShotCode === nextShotCode) {
    return collectEventCuesInRange(nextShotCode, prevLocalT, nextLocalT, cutVersion);
  }
  return [
    ...collectEventCuesInRange(prevShotCode, prevLocalT, Number.POSITIVE_INFINITY, cutVersion),
    ...collectEventCuesInRange(nextShotCode, -1e-6, nextLocalT, cutVersion),
  ];
}

export interface TimelineFootstepEvent extends FootstepCue {
  shotCode: string;
  globalTimeSec: number;
}

export interface TimelineSoundEvent extends ShotEventCue {
  shotCode: string;
  globalTimeSec: number;
}

/**
 * Collects every scheduled footstep and discrete sound cue across all built shots
 * at exact global timeline timestamps for deterministic offline soundtrack synthesis.
 */
export function getAllTimelineAudioCues(
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): {
  footsteps: TimelineFootstepEvent[];
  events: TimelineSoundEvent[];
} {
  const builtShots = getBuiltShots(cutVersion);
  const footsteps: TimelineFootstepEvent[] = [];
  const events: TimelineSoundEvent[] = [];

  for (const shot of builtShots) {
    const shotSteps = getShotFootstepsForCut(shot.code, cutVersion) ?? [];
    for (const step of shotSteps) {
      footsteps.push({
        ...step,
        shotCode: shot.code,
        globalTimeSec: shot.startSec + step.timeSec,
      });
    }
    const shotEvents = getShotEventsForCut(shot.code, cutVersion) ?? [];
    for (const ev of shotEvents) {
      events.push({
        ...ev,
        shotCode: shot.code,
        globalTimeSec: shot.startSec + ev.timeSec,
      });
    }
  }

  footsteps.sort((a, b) => a.globalTimeSec - b.globalTimeSec);
  events.sort((a, b) => a.globalTimeSec - b.globalTimeSec);
  return { footsteps, events };
}
