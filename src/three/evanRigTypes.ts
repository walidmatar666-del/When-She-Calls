export type WorkspaceTab = 'bible' | 'character';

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

export type EvanPoseId = 'pockets' | 'walk' | 'flashlight-draw' | 'a-pose';
export type LightingPresetId = 'turnaround' | 'amber-street' | 'teal-subway';
export type CameraAngleId = 'three-quarter' | 'front' | 'side' | 'back';

export const EVAN_PARTS: EvanPartMeta[] = [
  {
    id: 'assembled',
    label: 'Assembled Rig',
    shortLabel: 'Assembled',
    status: 'approved',
    summary: 'Approved: All 7 Evan character modules assembled on the shared standing humanoid rig.',
    cameraPosition: [1.72, 1.02, 2.72],
    cameraTarget: [0, 0.74, 0.0],
  },
  {
    id: 'head-shell',
    label: 'Head Shell',
    shortLabel: 'Head Shell',
    status: 'approved',
    summary:
      'Approved (Version B): 2-tier under-eye bags, flared nostril wings & shadow, philtrum, squared chin, cheekbones, Weary Neutral mouth, ears, hair, and neck.',
    cameraPosition: [0.38, 0.23, 0.51],
    cameraTarget: [0, 0.135, 0.0],
  },
  {
    id: 'eyes-brows',
    label: 'Eyes & Brows',
    shortLabel: 'Eyes & Brows',
    status: 'approved',
    summary:
      'Approved (01–08): All 8 facial expressions sculpted with conformed bidirectional gaze and expression-coupled mouths.',
    cameraPosition: [0.22, 0.19, 0.36],
    cameraTarget: [0, 0.155, 0.045],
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
    id: 'walk',
    label: 'Street Walk',
    description: 'Rhythmic 24fps-feel stride bob and gentle head counter-sway.',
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
