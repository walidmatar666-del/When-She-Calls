export type WorkspaceTab = 'film' | 'character' | 'environment' | 'bible';

export type EvanPartId =
  | 'assembled'
  | 'head-shell'
  | 'eyes-brows'
  | 'hood'
  | 'torso-hoodie'
  | 'arms-hands'
  | 'legs-boots'
  | 'backpack-flashlight';

export type EvanPartStatus = 'in-review' | 'approved' | 'queued';

export interface EvanPartMeta {
  id: EvanPartId;
  label: string;
  shortLabel: string;
  status: EvanPartStatus;
  summary: string;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
}

export type EvanExpressionId =
  | 'weary-neutral'
  | 'guarded-side-eye'
  | 'dismissive-fatigue'
  | 'quiet-exhale'
  | 'focused-squint'
  | 'tense-hesitation'
  | 'quiet-dread'
  | 'frozen-unease';

export interface EvanExpressionMeta {
  id: EvanExpressionId;
  index: number;
  label: string;
  status: EvanPartStatus;
  notes: string;
}

export type EvanPoseId =
  | 'pockets'
  | 'pockets-walk'
  | 'walk'
  | 'backpack-reach'
  | 'flashlight-pull'
  | 'flashlight-draw'
  | 'a-pose';

export interface EvanPoseOverrides {
  neckPitchOffset?: number;
  lowerBodyPose?: 'pockets-walk' | 'walk' | 'stair-descent';
  rightArmYawOffset?: number;
  rightArmPitchOffset?: number;
  flashlightAimDown?: number;
}

export type LightingPresetId = 'turnaround' | 'amber-street' | 'teal-subway';
export type CameraAngleId = 'three-quarter' | 'front' | 'side' | 'back';

export interface EvanFacialControls {
  mouthOpen: number;
  mouthFrown: number;
  mouthPress: number;
  eyeWide: number;
  eyeSquint: number;
  lidDroop: number;
  browInnerUp: number;
  browFurrow: number;
  browLower: number;
  browAsymmetry: number;
  gazeX: number;
  gazeY: number;
}

export const EVAN_NEUTRAL_FACIAL_CONTROLS: EvanFacialControls = {
  mouthOpen: 0,
  mouthFrown: 0,
  mouthPress: 0,
  eyeWide: 0,
  eyeSquint: 0,
  lidDroop: 0,
  browInnerUp: 0,
  browFurrow: 0,
  browLower: 0,
  browAsymmetry: 0,
  gazeX: 0,
  gazeY: 0,
};

export function getExpressionFacialControls(expressionId: EvanExpressionId): EvanFacialControls {
  switch (expressionId) {
    case 'guarded-side-eye':
      return {
        mouthOpen: 0,
        mouthFrown: 0.14,
        mouthPress: 0.16,
        eyeWide: 0.96,
        eyeSquint: 0.1,
        lidDroop: 0,
        browInnerUp: 0,
        browFurrow: 0.42,
        browLower: 0,
        browAsymmetry: 1.0,
        gazeX: 1.0,
        gazeY: -0.08,
      };
    case 'dismissive-fatigue':
      return {
        mouthOpen: 0,
        mouthFrown: 0.1,
        mouthPress: 0.1,
        eyeWide: 0,
        eyeSquint: 0,
        lidDroop: 1.0,
        browInnerUp: 0,
        browFurrow: 0,
        browLower: 1.0,
        browAsymmetry: 0,
        gazeX: 0,
        gazeY: -0.75,
      };
    case 'quiet-exhale':
      return {
        mouthOpen: 1.0,
        mouthFrown: 0,
        mouthPress: 0,
        eyeWide: 0,
        eyeSquint: 0.18,
        lidDroop: 0.72,
        browInnerUp: 0.38,
        browFurrow: 0,
        browLower: 0.18,
        browAsymmetry: 0,
        gazeX: 0,
        gazeY: -0.5,
      };
    case 'focused-squint':
      return {
        mouthOpen: 0,
        mouthFrown: 0,
        mouthPress: 1.0,
        eyeWide: 0,
        eyeSquint: 1.0,
        lidDroop: 0,
        browInnerUp: 0,
        browFurrow: 1.0,
        browLower: 0,
        browAsymmetry: 0,
        gazeX: 0,
        gazeY: -0.38,
      };
    case 'tense-hesitation':
      return {
        mouthOpen: 0.45,
        mouthFrown: 0,
        mouthPress: 0.2,
        eyeWide: 0.26,
        eyeSquint: 0.34,
        lidDroop: 0,
        browInnerUp: 0,
        browFurrow: 0.58,
        browLower: 0,
        browAsymmetry: -0.35,
        gazeX: -0.62,
        gazeY: -0.21,
      };
    case 'quiet-dread':
      return {
        mouthOpen: 0,
        mouthFrown: 1.0,
        mouthPress: 0.15,
        eyeWide: 0.8,
        eyeSquint: 0,
        lidDroop: 0,
        browInnerUp: 0.82,
        browFurrow: 0,
        browLower: 0.1,
        browAsymmetry: 0,
        gazeX: -0.35,
        gazeY: -0.58,
      };
    case 'frozen-unease':
      return {
        mouthOpen: 0.9,
        mouthFrown: 0.92,
        mouthPress: 0,
        eyeWide: 1.0,
        eyeSquint: 0,
        lidDroop: 0,
        browInnerUp: 1.0,
        browFurrow: 0.12,
        browLower: 0,
        browAsymmetry: 0,
        gazeX: -0.45,
        gazeY: -0.33,
      };
    case 'weary-neutral':
    default:
      return { ...EVAN_NEUTRAL_FACIAL_CONTROLS };
  }
}

export const EVAN_PARTS: EvanPartMeta[] = [
  {
    id: 'assembled',
    label: 'Assembled Rig',
    shortLabel: 'Assembled',
    status: 'approved',
    summary: 'All 7 character modules assembled on the shared standing humanoid rig.',
    cameraPosition: [1.85, 1.05, 3.05],
    cameraTarget: [0, 0.84, 0.0],
  },
  {
    id: 'head-shell',
    label: 'Head Shell',
    shortLabel: 'Head Shell',
    status: 'approved',
    summary:
      'Sculpted low-poly cranium, under-eye bags, nostril wings, squared chin, ears, hair, and neck.',
    cameraPosition: [0.34, 0.21, 0.56],
    cameraTarget: [0, 0.135, 0.015],
  },
  {
    id: 'eyes-brows',
    label: 'Eyes & Brows',
    shortLabel: 'Eyes & Brows',
    status: 'approved',
    summary:
      'Continuous facial blendshapes with conformed bidirectional gaze and expression-coupled mouths.',
    cameraPosition: [0.24, 0.18, 0.48],
    cameraTarget: [0, 0.140, 0.035],
  },
  {
    id: 'hood',
    label: 'Hood',
    shortLabel: 'Hood',
    status: 'approved',
    summary:
      'Approved: Matte-black faceted hoodie hood with overhanging peak, rolled front rim, deep inner lining, and V-collar base.',
    cameraPosition: [0.40, 0.24, 0.52],
    cameraTarget: [0, 0.145, 0],
  },
  {
    id: 'torso-hoodie',
    label: 'Torso & Hoodie',
    shortLabel: 'Torso',
    status: 'approved',
    summary:
      'Approved: Matte-black faceted pullover hoodie torso with raised dark inner collar, ribbed waistband cuff, front kangaroo pocket, and shoulder caps.',
    cameraPosition: [0.84, 0.54, 1.08],
    cameraTarget: [0, 0.47, 0],
  },
  {
    id: 'arms-hands',
    label: 'Arms & Hands',
    shortLabel: 'Hands',
    status: 'approved',
    summary:
      'Approved: Articulated matte-black sleeves, ribbed cuffs, faceted palms, and individual low-poly fingers across Hands in Pockets, Street Walk, Flashlight Draw, and A-Pose (Bind).',
    cameraPosition: [0.98, 0.48, 1.24],
    cameraTarget: [0, 0.39, 0],
  },
  {
    id: 'legs-boots',
    label: 'Legs & Boots',
    shortLabel: 'Feet',
    status: 'approved',
    summary:
      'Approved: Slate-indigo low-poly jeans and worn dark work boots with lugged sole tread articulated across Hands in Pockets, Street Walk, Flashlight Draw, and A-Pose (Bind).',
    cameraPosition: [1.08, 0.54, 1.56],
    cameraTarget: [0, 0.34, 0],
  },
  {
    id: 'backpack-flashlight',
    label: 'Backpack & Flashlight',
    shortLabel: 'Backpack',
    status: 'approved',
    summary:
      'Approved: Navy-charcoal backpack with surface-hugging straps, rear/side pockets, top grab loop, and pose-aware gunmetal tactical flashlight.',
    cameraPosition: [-0.90, 0.44, -1.04],
    cameraTarget: [0, 0.25, -0.10],
  },
];

export const EVAN_EXPRESSIONS: EvanExpressionMeta[] = [
  {
    id: 'weary-neutral',
    index: 1,
    label: 'Weary Neutral',
    status: 'approved',
    notes:
      'Approved baseline: heavy half-lidded eyes seated in sunken sockets, dark irises, upturned inner brows, and subdued downturned mouth.',
  },
  {
    id: 'guarded-side-eye',
    index: 2,
    label: 'Guarded Side-Eye',
    status: 'approved',
    notes:
      'Approved: alert widened almond eyelids, bidirectional Left/Right eye dart hugged onto the sclera ellipsoid, and asymmetric furrowed brows.',
  },
  {
    id: 'dismissive-fatigue',
    index: 3,
    label: 'Dismissive Fatigue',
    status: 'approved',
    notes:
      'Approved: heavy low-drooping upper eyelids forming a narrow tired slit, lowered flat brows, and downward-averted gaze.',
  },
  {
    id: 'quiet-exhale',
    index: 4,
    label: 'Quiet Exhale',
    status: 'approved',
    notes:
      'Approved: softly half-shut exhale eyelids, inner-lifted weary brows, sculpted lip bevels, recessed dark oral pocket, and muted upper-teeth hint.',
  },
  {
    id: 'focused-squint',
    index: 5,
    label: 'Focused Squint',
    status: 'approved',
    notes:
      'Approved: narrowed tense upper and lower eyelids, drawn-in V-furrowed inner brows, and tightly pressed closed lips.',
  },
  {
    id: 'tense-hesitation',
    index: 6,
    label: 'Tense Hesitation',
    status: 'approved',
    notes:
      'Approved: taut frozen eyelids, sharp leftward listening stare, braced flat-pinched brows, and narrowly parted caught-breath mouth.',
  },
  {
    id: 'quiet-dread',
    index: 7,
    label: 'Quiet Dread',
    status: 'approved',
    notes:
      'Approved: raised inner dread brows, open vulnerable eyelids, pale downward-left gaze, and tense downturned closed mouth.',
  },
  {
    id: 'frozen-unease',
    index: 8,
    label: 'Frozen Unease',
    status: 'approved',
    notes:
      'Approved: wide threshold eyelids, steeply raised inner brows, wary leftward-down stare, and parted tense mouth showing subtle upper-teeth hint.',
  },
];

export interface PosePreset {
  id: EvanPoseId;
  label: string;
  description: string;
}

export const EVAN_POSES: PosePreset[] = [
  {
    id: 'pockets',
    label: 'Hands in Pockets',
    description: 'Weary forward neck posture with subtle slow breathing cadence.',
  },
  {
    id: 'pockets-walk',
    label: 'Pockets Walk',
    description: 'Steady street stride with both hands buried inside the hoodie pocket.',
  },
  {
    id: 'walk',
    label: 'Street Walk',
    description: 'Rhythmic 24fps-feel stride bob and gentle head counter-sway.',
  },
  {
    id: 'backpack-reach',
    label: 'Backpack Pocket Reach',
    description: 'Withdraws right hand from hoodie pocket and slips fingers into the open backpack side pocket.',
  },
  {
    id: 'flashlight-pull',
    label: 'Flashlight Pull',
    description: 'Grips the stowed gunmetal flashlight inside the backpack pocket and draws it clear.',
  },
  {
    id: 'flashlight-draw',
    label: 'Flashlight Draw',
    description: 'Alert threshold peer with cautious rightward glance and downward tilt.',
  },
  {
    id: 'a-pose',
    label: 'A-Pose (Bind)',
    description: '45° rest bind pose with plumb spine, separated arms, and relaxed splayed fingers for rigging.',
  },
];

export interface LightingPreset {
  id: LightingPresetId;
  label: string;
  backgroundHex: string;
  fogHex: string;
  keyColor: string;
  keyIntensity: number;
  keyPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  rimPosition: [number, number, number];
}

export const LIGHTING_PRESETS: LightingPreset[] = [
  {
    id: 'turnaround',
    label: 'Studio Turnaround',
    backgroundHex: '#182128',
    fogHex: '#182128',
    keyColor: '#f6eadb',
    keyIntensity: 2.35,
    keyPosition: [1.3, 1.8, 1.5],
    hemiSky: '#6b8294',
    hemiGround: '#1a2026',
    hemiIntensity: 1.05,
    rimColor: '#7dd3fc',
    rimIntensity: 0.95,
    rimPosition: [-1.2, 1.1, -1.4],
  },
  {
    id: 'amber-street',
    label: 'Amber Streetlamp',
    backgroundHex: '#07080b',
    fogHex: '#07080b',
    keyColor: '#f59e0b',
    keyIntensity: 2.8,
    keyPosition: [1.1, 2.0, 1.1],
    hemiSky: '#1e293b',
    hemiGround: '#050505',
    hemiIntensity: 0.65,
    rimColor: '#2dd4bf',
    rimIntensity: 1.05,
    rimPosition: [-1.4, 0.9, -1.2],
  },
  {
    id: 'teal-subway',
    label: 'Teal Subway Uplight',
    backgroundHex: '#05080a',
    fogHex: '#05080a',
    keyColor: '#5eead4',
    keyIntensity: 2.55,
    keyPosition: [-0.65, -0.55, 1.35],
    hemiSky: '#1f2d38',
    hemiGround: '#0d2624',
    hemiIntensity: 0.72,
    rimColor: '#f59e0b',
    rimIntensity: 0.65,
    rimPosition: [1.2, 1.4, -1.3],
  },
];

export interface CameraPreset {
  id: CameraAngleId;
  label: string;
  offset: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'three-quarter',
    label: '3/4 Portrait',
    offset: [0.38, 0.095, 0.50],
  },
  {
    id: 'front',
    label: 'Front',
    offset: [0, 0.04, 0.56],
  },
  {
    id: 'side',
    label: 'Side Profile',
    offset: [0.56, 0.04, 0.0],
  },
  {
    id: 'back',
    label: 'Back',
    offset: [0, 0.05, -0.56],
  },
];

export type EnvStageId = 'street' | 'buildings' | 'subway' | 'props';
export type EnvCameraPresetId =
  | 'birds-eye'
  | 'street-corridor'
  | 'stoops-walk'
  | 'facade-skyline'
  | 'worms-eye'
  | 'subway-cutout'
  | 'stairwell-abyss'
  | 'under-canopy';

export interface EnvStageMeta {
  id: EnvStageId;
  step: number;
  label: string;
  built: boolean;
  summary: string;
}

export interface EnvCameraPreset {
  id: EnvCameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const ENV_STREET_BOUNDS = {
  lengthZ: 48,
  roadHalfWidth: 3.4,
  sidewalkWidth: 3.4,
  curbDropY: -0.14,
  subwayCutout: {
    minX: -6.02,
    maxX: -3.62,
    minZ: 3.6,
    maxZ: 9.6,
  },
} as const;

export const ENV_STAGES: EnvStageMeta[] = [
  {
    id: 'street',
    step: 1,
    label: 'Street & Sidewalks',
    built: true,
    summary:
      '512px wet aggregate asphalt with tire tracks & potholes, pothole rubble, mossy curb joints, feathered iridescent ripple puddles, and gutter litter.',
  },
  {
    id: 'buildings',
    step: 2,
    label: 'Brick Row Buildings',
    built: true,
    summary:
      '3–4 story NYC brownstones & brick tenements with recessed window bays, stoops, bracketed cornices, fire escapes, downspouts, and 4 dim amber rooms.',
  },
  {
    id: 'subway',
    step: 3,
    label: 'Subway Entrance',
    built: true,
    summary:
      '2.4m wider NYC open iron parapet, corner globe posts, wide porcelain station sign, glazed tile band, dual flickering pale-teal fluorescent tubes, and 14-step descent into a pitch-black void.',
  },
  {
    id: 'props',
    step: 4,
    label: 'Props & Night Weather',
    built: true,
    summary:
      '1 hero amber streetlamp + 3 receding curb lamps, glossy dark trash bag mounds, NYC fire hydrant, diagonal rain streaks, creeping ground mist, and animated puddle ripples.',
  },
];

export const ENV_CAMERA_PRESETS: EnvCameraPreset[] = [
  {
    id: 'birds-eye',
    label: "Bird's-Eye",
    position: [2.4, 16.8, -18.5],
    target: [-1.0, 2.2, 2.0],
  },
  {
    id: 'street-corridor',
    label: 'Street Walk',
    position: [1.5, 1.75, -10.8],
    target: [-1.8, 2.2, 4.5],
  },
  {
    id: 'stoops-walk',
    label: 'Stoop Scale',
    position: [-1.35, 1.85, -3.2],
    target: [-5.65, 1.45, 1.1],
  },
  {
    id: 'facade-skyline',
    label: 'Facade Skyline',
    position: [2.6, 5.2, -15.5],
    target: [-3.2, 6.2, 4.0],
  },
  {
    id: 'worms-eye',
    label: "Worm's-Eye Curb",
    position: [-1.75, 0.28, -4.4],
    target: [-4.8, 2.1, 3.2],
  },
  {
    id: 'subway-cutout',
    label: 'Cutout & Curb',
    position: [-1.6, 2.25, -0.4],
    target: [-4.75, 1.05, 5.2],
  },
  {
    id: 'stairwell-abyss',
    label: 'Stairwell Abyss',
    position: [-4.75, 1.52, 2.55],
    target: [-4.75, -1.55, 8.2],
  },
  {
    id: 'under-canopy',
    label: 'Under-Canopy Up',
    position: [-4.75, -1.58, 7.65],
    target: [-4.75, 1.15, 2.35],
  },
];

