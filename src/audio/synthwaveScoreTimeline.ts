import { DEFAULT_CUT_VERSION, type FilmCutVersion } from '../data/shotList';
import { getAllTimelineAudioCues } from '../three/film/shotDirector';

export type FilmScoreMode = 'dynamic' | 'somber-dark' | 'synthwave' | 'off';
export const DEFAULT_SCORE_MODE: FilmScoreMode = 'dynamic';
export const FLASHLIGHT_SWITCH_TIME_SEC = 113.3;
export const BEAT_TIMED_FLASHLIGHT_SWITCH_TIME_SEC = 112.5;

export function getFlashlightSwitchTimeSec(
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): number {
  return cutVersion === 'beat-timed'
    ? BEAT_TIMED_FLASHLIGHT_SWITCH_TIME_SEC
    : FLASHLIGHT_SWITCH_TIME_SEC;
}

export const SCORE_BPM = 120;
export const SIXTEENTH_SEC = 60 / SCORE_BPM / 4; // 0.125s at 120 BPM
export const BEAT_SEC = SIXTEENTH_SEC * 4; // 0.500s
export const BAR_SEC = BEAT_SEC * 4; // 2.000s (aligns cleanly with shot cut timestamps)

export const SOMBER_BPM = 80;
export const SOMBER_SIXTEENTH_SEC = 60 / SOMBER_BPM / 4; // 0.1875s at 80 BPM
export const SOMBER_BEAT_SEC = SOMBER_SIXTEENTH_SEC * 4; // 0.750s
export const SOMBER_BAR_SEC = SOMBER_BEAT_SEC * 4; // 3.000s (aligns cleanly with 3s/6s/12s/24s/42s/90s cuts)

export type SynthwaveEventKind =
  | 'kick'
  | 'snare'
  | 'hat'
  | 'bass'
  | 'arp'
  | 'lead'
  | 'muted-kick'
  | 'dark-rim';

export interface SynthwaveScoreEvent {
  kind: SynthwaveEventKind;
  timeSec: number;
  durationSec: number;
  freqHz: number;
  slideFromHz?: number;
  velocity: number;
  pan?: number;
  open?: boolean;
  style?: 'somber' | 'synthwave';
}

export interface MusicSectionEval {
  sectionGain: number;
  filterCutoffHz: number;
  drumIntensity: number;
  bassIntensity: number;
  arpIntensity: number;
  leadIntensity: number;
  padIntensity: number;
  padChordHz: [number, number, number];
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// G minor neo-noir chord palette (1 chord per bar):
// Bar 0: Gm   (G, Bb, D)
// Bar 1: EbM7 (Eb, G, Bb, D)
// Bar 2: Cm9  (C, Eb, G, D)
// Bar 3: D7sus4 -> D7 (D, G/F#, A, C)
interface BarHarmony {
  bassRootMidi: number;
  bassFifthMidi: number;
  arpNotesMidi: number[]; // 4-note pattern cycled over steps
  padNotesMidi: [number, number, number];
}

const HARMONY_CYCLE: BarHarmony[] = [
  {
    // Gm
    bassRootMidi: 31, // G1
    bassFifthMidi: 38, // D2
    arpNotesMidi: [55, 62, 67, 70], // G3, D4, G4, Bb4
    padNotesMidi: [55, 58, 62], // G3, Bb3, D4
  },
  {
    // EbM7
    bassRootMidi: 27, // Eb1
    bassFifthMidi: 34, // Bb1
    arpNotesMidi: [51, 58, 63, 67], // Eb3, Bb3, Eb4, G4
    padNotesMidi: [51, 58, 62], // Eb3, Bb3, D4
  },
  {
    // Cm9
    bassRootMidi: 36, // C2
    bassFifthMidi: 43, // G2
    arpNotesMidi: [48, 55, 62, 63], // C3, G3, D4, Eb4
    padNotesMidi: [48, 55, 62], // C3, G3, D4
  },
  {
    // D7 / Dsus4 dark harmonic minor turnaround
    bassRootMidi: 38, // D2
    bassFifthMidi: 45, // A2
    arpNotesMidi: [50, 57, 62, 66], // D3, A3, D4, F#4
    padNotesMidi: [50, 57, 66], // D3, A3, F#4
  },
];

// Somber Dark tragic progression: Gm(add9) -> EbMaj7(#11) -> Cm(add9) -> D7(b9)
const SOMBER_HARMONY_CYCLE: BarHarmony[] = [
  {
    bassRootMidi: 31, // G1
    bassFifthMidi: 38, // D2
    arpNotesMidi: [55, 58, 62, 69], // G3, Bb3, D4, A4 (add9 ache)
    padNotesMidi: [55, 58, 62], // G3, Bb3, D4
  },
  {
    bassRootMidi: 27, // Eb1
    bassFifthMidi: 34, // Bb1
    arpNotesMidi: [51, 55, 58, 69], // Eb3, G3, Bb3, A4 (#11 tension)
    padNotesMidi: [51, 55, 62], // Eb3, G3, D4
  },
  {
    bassRootMidi: 36, // C2
    bassFifthMidi: 43, // G2
    arpNotesMidi: [48, 55, 58, 62], // C3, G3, Bb3, D4
    padNotesMidi: [48, 55, 63], // C3, G3, Eb4
  },
  {
    bassRootMidi: 38, // D2
    bassFifthMidi: 45, // A2
    arpNotesMidi: [50, 54, 57, 63], // D3, F#3, A3, Eb4 (b9 sorrow)
    padNotesMidi: [50, 54, 63], // D3, F#3, Eb4
  },
];

// Climb variation used in Shots 8a..9a climax (Gm -> Bb -> F -> D7)
const CLIMAX_HARMONY_CYCLE: BarHarmony[] = [
  {
    bassRootMidi: 31, // G1
    bassFifthMidi: 38,
    arpNotesMidi: [55, 62, 67, 70],
    padNotesMidi: [55, 58, 62],
  },
  {
    bassRootMidi: 34, // Bb1
    bassFifthMidi: 41,
    arpNotesMidi: [58, 62, 65, 70],
    padNotesMidi: [58, 62, 65],
  },
  {
    bassRootMidi: 29, // F1
    bassFifthMidi: 36,
    arpNotesMidi: [53, 60, 65, 69],
    padNotesMidi: [53, 60, 69],
  },
  {
    bassRootMidi: 38, // D2
    bassFifthMidi: 45,
    arpNotesMidi: [50, 57, 62, 66],
    padNotesMidi: [50, 57, 66],
  },
];

interface LeadMotifNote {
  stepIn8BarPhrase: number; // 0..127 (16th steps across 8 bars)
  midi: number;
  durationSteps: number;
  velocity: number;
  slideFromMidi?: number;
}

// Restrained, haunting Katana Zero-inspired neo-noir synth lead motif in G minor
const MAIN_LEAD_PHRASE: LeadMotifNote[] = [
  { stepIn8BarPhrase: 0, midi: 74, durationSteps: 6, velocity: 0.85 }, // D5
  { stepIn8BarPhrase: 6, midi: 70, durationSteps: 4, velocity: 0.78 }, // Bb4
  { stepIn8BarPhrase: 10, midi: 69, durationSteps: 6, velocity: 0.82 }, // A4
  { stepIn8BarPhrase: 16, midi: 67, durationSteps: 10, velocity: 0.88, slideFromMidi: 69 }, // G4
  { stepIn8BarPhrase: 28, midi: 66, durationSteps: 4, velocity: 0.72 }, // F#4

  { stepIn8BarPhrase: 32, midi: 67, durationSteps: 6, velocity: 0.85 }, // G4
  { stepIn8BarPhrase: 38, midi: 70, durationSteps: 6, velocity: 0.82 }, // Bb4
  { stepIn8BarPhrase: 44, midi: 74, durationSteps: 4, velocity: 0.88 }, // D5
  { stepIn8BarPhrase: 48, midi: 75, durationSteps: 10, velocity: 0.92, slideFromMidi: 74 }, // Eb5
  { stepIn8BarPhrase: 60, midi: 74, durationSteps: 4, velocity: 0.75 }, // D5

  { stepIn8BarPhrase: 64, midi: 72, durationSteps: 6, velocity: 0.86 }, // C5
  { stepIn8BarPhrase: 70, midi: 70, durationSteps: 4, velocity: 0.78 }, // Bb4
  { stepIn8BarPhrase: 74, midi: 69, durationSteps: 6, velocity: 0.80 }, // A4
  { stepIn8BarPhrase: 80, midi: 67, durationSteps: 12, velocity: 0.84 }, // G4

  { stepIn8BarPhrase: 96, midi: 74, durationSteps: 6, velocity: 0.88 }, // D5
  { stepIn8BarPhrase: 102, midi: 77, durationSteps: 6, velocity: 0.92 }, // F5
  { stepIn8BarPhrase: 108, midi: 75, durationSteps: 4, velocity: 0.84 }, // Eb5
  { stepIn8BarPhrase: 112, midi: 74, durationSteps: 8, velocity: 0.88, slideFromMidi: 75 }, // D5
  { stepIn8BarPhrase: 120, midi: 70, durationSteps: 8, velocity: 0.78 }, // Bb4
];

// Urgent climax variation for Shots 07..9a & 9d..10
const CLIMAX_LEAD_PHRASE: LeadMotifNote[] = [
  { stepIn8BarPhrase: 0, midi: 79, durationSteps: 6, velocity: 0.95, slideFromMidi: 74 }, // G5
  { stepIn8BarPhrase: 6, midi: 77, durationSteps: 4, velocity: 0.86 }, // F5
  { stepIn8BarPhrase: 10, midi: 74, durationSteps: 6, velocity: 0.90 }, // D5
  { stepIn8BarPhrase: 16, midi: 75, durationSteps: 10, velocity: 0.94 }, // Eb5
  { stepIn8BarPhrase: 28, midi: 74, durationSteps: 4, velocity: 0.82 }, // D5

  { stepIn8BarPhrase: 32, midi: 70, durationSteps: 6, velocity: 0.88 }, // Bb4
  { stepIn8BarPhrase: 38, midi: 74, durationSteps: 6, velocity: 0.90 }, // D5
  { stepIn8BarPhrase: 44, midi: 75, durationSteps: 4, velocity: 0.92 }, // Eb5
  { stepIn8BarPhrase: 48, midi: 74, durationSteps: 12, velocity: 0.94 }, // D5
  { stepIn8BarPhrase: 60, midi: 70, durationSteps: 4, velocity: 0.80 }, // Bb4

  { stepIn8BarPhrase: 64, midi: 72, durationSteps: 6, velocity: 0.90 }, // C5
  { stepIn8BarPhrase: 70, midi: 74, durationSteps: 4, velocity: 0.86 }, // D5
  { stepIn8BarPhrase: 74, midi: 75, durationSteps: 6, velocity: 0.92 }, // Eb5
  { stepIn8BarPhrase: 80, midi: 74, durationSteps: 12, velocity: 0.90, slideFromMidi: 75 }, // D5

  { stepIn8BarPhrase: 96, midi: 78, durationSteps: 6, velocity: 0.94 }, // F#5
  { stepIn8BarPhrase: 102, midi: 79, durationSteps: 10, velocity: 0.98, slideFromMidi: 78 }, // G5
  { stepIn8BarPhrase: 112, midi: 74, durationSteps: 16, velocity: 0.88 }, // D5
];

// Slow, mournful weeping portamento lead phrases at 80 BPM (long sustains & sighing glides)
const SOMBER_MAIN_LEAD_PHRASE: LeadMotifNote[] = [
  // Bar 0 (Gm): long sighing D5 -> Bb4 -> G4
  { stepIn8BarPhrase: 0, midi: 74, durationSteps: 8, velocity: 0.82 }, // D5
  { stepIn8BarPhrase: 8, midi: 70, durationSteps: 8, velocity: 0.78, slideFromMidi: 74 }, // Bb4 glide down
  // Bar 1 (EbM7): A4 -> G4 crying half-step resolve
  { stepIn8BarPhrase: 16, midi: 69, durationSteps: 6, velocity: 0.76, slideFromMidi: 70 }, // A4
  { stepIn8BarPhrase: 22, midi: 67, durationSteps: 10, velocity: 0.84, slideFromMidi: 69 }, // G4 long lament
  // Bar 2 (Cm9): Eb5 crying fall into D5
  { stepIn8BarPhrase: 32, midi: 75, durationSteps: 8, velocity: 0.88, slideFromMidi: 74 }, // Eb5
  { stepIn8BarPhrase: 40, midi: 74, durationSteps: 8, velocity: 0.80, slideFromMidi: 75 }, // D5
  // Bar 3 (D7b9): Bb4 -> A4 -> F#4
  { stepIn8BarPhrase: 48, midi: 70, durationSteps: 6, velocity: 0.76 }, // Bb4
  { stepIn8BarPhrase: 54, midi: 69, durationSteps: 4, velocity: 0.72, slideFromMidi: 70 }, // A4
  { stepIn8BarPhrase: 58, midi: 66, durationSteps: 6, velocity: 0.74, slideFromMidi: 69 }, // F#4

  // Bar 4 (Gm): low desolate G4 -> Bb4 -> D5
  { stepIn8BarPhrase: 64, midi: 67, durationSteps: 6, velocity: 0.78 }, // G4
  { stepIn8BarPhrase: 70, midi: 70, durationSteps: 6, velocity: 0.82, slideFromMidi: 67 }, // Bb4
  { stepIn8BarPhrase: 76, midi: 74, durationSteps: 4, velocity: 0.85 }, // D5
  // Bar 5 (EbM7): F5 -> Eb5 -> D5 weeping crest
  { stepIn8BarPhrase: 80, midi: 77, durationSteps: 6, velocity: 0.88, slideFromMidi: 74 }, // F5
  { stepIn8BarPhrase: 86, midi: 75, durationSteps: 10, velocity: 0.84, slideFromMidi: 77 }, // Eb5
  // Bar 6 (Cm9): C5 -> Bb4 -> G4
  { stepIn8BarPhrase: 96, midi: 72, durationSteps: 8, velocity: 0.82, slideFromMidi: 74 }, // C5
  { stepIn8BarPhrase: 104, midi: 70, durationSteps: 8, velocity: 0.76, slideFromMidi: 72 }, // Bb4
  // Bar 7 (D7b9): long fading A4 -> G4
  { stepIn8BarPhrase: 112, midi: 69, durationSteps: 8, velocity: 0.78, slideFromMidi: 70 }, // A4
  { stepIn8BarPhrase: 120, midi: 67, durationSteps: 8, velocity: 0.72, slideFromMidi: 69 }, // G4
];

// Somber tragic climax weeping lead for Shots 07..9d (higher register grief & sliding falls)
const SOMBER_CLIMAX_LEAD_PHRASE: LeadMotifNote[] = [
  { stepIn8BarPhrase: 0, midi: 79, durationSteps: 10, velocity: 0.92, slideFromMidi: 74 }, // G5 tragic swell
  { stepIn8BarPhrase: 10, midi: 77, durationSteps: 6, velocity: 0.84, slideFromMidi: 79 }, // F5
  { stepIn8BarPhrase: 16, midi: 75, durationSteps: 10, velocity: 0.90, slideFromMidi: 77 }, // Eb5 weeping hold
  { stepIn8BarPhrase: 26, midi: 74, durationSteps: 6, velocity: 0.80, slideFromMidi: 75 }, // D5

  { stepIn8BarPhrase: 32, midi: 72, durationSteps: 8, velocity: 0.86, slideFromMidi: 74 }, // C5
  { stepIn8BarPhrase: 40, midi: 70, durationSteps: 8, velocity: 0.82, slideFromMidi: 72 }, // Bb4
  { stepIn8BarPhrase: 48, midi: 74, durationSteps: 8, velocity: 0.88, slideFromMidi: 70 }, // D5
  { stepIn8BarPhrase: 56, midi: 78, durationSteps: 8, velocity: 0.86, slideFromMidi: 74 }, // F#5 mournful edge

  { stepIn8BarPhrase: 64, midi: 79, durationSteps: 8, velocity: 0.92, slideFromMidi: 78 }, // G5
  { stepIn8BarPhrase: 72, midi: 75, durationSteps: 8, velocity: 0.86, slideFromMidi: 79 }, // Eb5 fall
  { stepIn8BarPhrase: 80, midi: 74, durationSteps: 12, velocity: 0.88, slideFromMidi: 75 }, // D5 sustain
  { stepIn8BarPhrase: 92, midi: 70, durationSteps: 4, velocity: 0.76 }, // Bb4

  { stepIn8BarPhrase: 96, midi: 72, durationSteps: 8, velocity: 0.86, slideFromMidi: 70 }, // C5
  { stepIn8BarPhrase: 104, midi: 75, durationSteps: 8, velocity: 0.88, slideFromMidi: 72 }, // Eb5
  { stepIn8BarPhrase: 112, midi: 74, durationSteps: 16, velocity: 0.84, slideFromMidi: 75 }, // D5 fading lament
];

function lerp(a: number, b: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return a + (b - a) * clamped;
}

function mapSectionTimeForCut(
  t: number,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): number {
  if (cutVersion !== 'beat-timed') return t;
  const clamped = Math.max(0, t);
  if (clamped < 24.0) return clamped;
  if (clamped < 61.5) return 24.0 + ((clamped - 24.0) / 37.5) * 38.0;
  if (clamped < 69.0) return 62.0 + ((clamped - 61.5) / 7.5) * 8.0;
  if (clamped < 81.0) return 70.0 + ((clamped - 69.0) / 12.0) * 12.0;
  if (clamped < 90.0) return 82.0 + ((clamped - 81.0) / 9.0) * 8.0;
  if (clamped < 103.5) return 90.0 + ((clamped - 90.0) / 13.5) * 14.0;
  if (clamped < 112.5) return 104.0 + ((clamped - 103.5) / 9.0) * 9.0;
  if (clamped < 116.5) return 113.0 + ((clamped - 112.5) / 4.0) * 4.0;
  if (clamped < 124.5) return 117.0 + ((clamped - 116.5) / 8.0) * 8.0;
  return 125.0 + ((clamped - 124.5) / 12.0) * 12.0;
}

function getHarmonyForBar(
  barIndex: number,
  timeSec: number,
  mode: Exclude<FilmScoreMode, 'off'> = 'synthwave',
): BarHarmony {
  // Shot 06 freeze tension holds unresolved Dsus4/Gm9 suspension
  if (timeSec >= 75.0 && timeSec < 82.0) {
    return {
      bassRootMidi: 38,
      bassFifthMidi: 45,
      arpNotesMidi: [55, 62, 63, 70],
      padNotesMidi: [55, 62, 63], // Gm(b6) eerie suspended dissonance
    };
  }
  if (mode === 'somber-dark') {
    const cycle = timeSec >= 84.0 && timeSec < 105.0 ? CLIMAX_HARMONY_CYCLE : SOMBER_HARMONY_CYCLE;
    return cycle[((barIndex % cycle.length) + cycle.length) % cycle.length];
  }
  const cycle = timeSec >= 84.0 && timeSec < 113.0 ? CLIMAX_HARMONY_CYCLE : HARMONY_CYCLE;
  return cycle[((barIndex % cycle.length) + cycle.length) % cycle.length];
}

function evaluateSomberDarkSectionAtTime(
  t: number,
  rawTimeSec = t,
): MusicSectionEval {
  const barIndex = Math.floor(rawTimeSec / SOMBER_BAR_SEC);
  const harmony = getHarmonyForBar(barIndex, t, 'somber-dark');
  const padChordHz: [number, number, number] = [
    midiToHz(harmony.padNotesMidi[0]),
    midiToHz(harmony.padNotesMidi[1]),
    midiToHz(harmony.padNotesMidi[2]),
  ];

  // 0a..0b (0..12s): Deep G-minor rain mist sub-drone & heavily filtered dark pad
  if (t < 12.0) {
    const p = t / 12.0;
    return {
      sectionGain: lerp(0.52, 0.72, p),
      filterCutoffHz: lerp(340, 560, p),
      drumIntensity: 0,
      bassIntensity: lerp(0.32, 0.56, p),
      arpIntensity: t >= 6.0 ? lerp(0, 0.36, (t - 6.0) / 6.0) : 0,
      leadIntensity: 0,
      padIntensity: lerp(0.62, 0.78, p),
      padChordHz,
    };
  }

  // 1a..1b (12..24s): Muted heartbeat kick & sparse delayed 8th arp enter under low streetlamps
  if (t < 24.0) {
    const p = (t - 12.0) / 12.0;
    return {
      sectionGain: lerp(0.76, 0.86, p),
      filterCutoffHz: lerp(620, 820, p),
      drumIntensity: lerp(0.54, 0.68, p),
      bassIntensity: lerp(0.72, 0.84, p),
      arpIntensity: lerp(0.45, 0.64, p),
      leadIntensity: t >= 18.0 ? lerp(0, 0.48, (t - 18.0) / 6.0) : 0,
      padIntensity: 0.74,
      padChordHz,
    };
  }

  // 1c..02 (24..42s): Slow weeping portamento lead + soft dark rim & heartbeat over wet street walk
  if (t < 42.0) {
    const p = (t - 24.0) / 18.0;
    return {
      sectionGain: 0.88,
      filterCutoffHz: lerp(840, 960, p),
      drumIntensity: 0.72,
      bassIntensity: 0.86,
      arpIntensity: 0.68,
      leadIntensity: 0.88,
      padIntensity: 0.76,
      padChordHz,
    };
  }

  // 03..04 (42..62s): Passing subway entrance — darker brooding pulse & receding sorrow
  if (t < 62.0) {
    const p = (t - 42.0) / 20.0;
    return {
      sectionGain: 0.84,
      filterCutoffHz: lerp(860, 620, p),
      drumIntensity: 0.66,
      bassIntensity: 0.82,
      arpIntensity: 0.64,
      leadIntensity: t < 54.0 ? 0.74 : 0.42,
      padIntensity: 0.78,
      padChordHz,
    };
  }

  // 05 (62..70s): First Call drops heartbeat & lead cleanly (62.5..67.5) for rail scrape, then resumes
  if (t < 70.0) {
    if (t < 62.5) {
      return {
        sectionGain: lerp(0.84, 0.62, (t - 62.0) / 0.5),
        filterCutoffHz: 580,
        drumIntensity: 0.25,
        bassIntensity: 0.5,
        arpIntensity: 0.4,
        leadIntensity: 0,
        padIntensity: 0.76,
        padChordHz,
      };
    }
    if (t < 67.5) {
      return {
        sectionGain: 0.44,
        filterCutoffHz: 360,
        drumIntensity: 0,
        bassIntensity: 0.18,
        arpIntensity: 0.12,
        leadIntensity: 0,
        padIntensity: 0.72,
        padChordHz,
      };
    }
    const p = (t - 67.5) / 2.5;
    return {
      sectionGain: lerp(0.48, 0.76, p),
      filterCutoffHz: lerp(420, 720, p),
      drumIntensity: lerp(0.25, 0.62, p),
      bassIntensity: lerp(0.38, 0.74, p),
      arpIntensity: lerp(0.25, 0.56, p),
      leadIntensity: 0,
      padIntensity: 0.74,
      padChordHz,
    };
  }

  // 06 (70..82s): Muted pulse cuts dead at 74.8s before "Evan..." whisper (75.5s), holding cold minor drone
  if (t < 82.0) {
    if (t < 74.8) {
      return {
        sectionGain: 0.80,
        filterCutoffHz: 780,
        drumIntensity: 0.64,
        bassIntensity: 0.78,
        arpIntensity: 0.62,
        leadIntensity: 0.45,
        padIntensity: 0.74,
        padChordHz,
      };
    }
    if (t < 75.25) {
      const drop = (t - 74.8) / 0.45;
      return {
        sectionGain: lerp(0.80, 0.28, drop),
        filterCutoffHz: lerp(760, 320, drop),
        drumIntensity: 0,
        bassIntensity: 0,
        arpIntensity: 0,
        leadIntensity: 0,
        padIntensity: lerp(0.74, 0.46, drop),
        padChordHz,
      };
    }
    const rise = (t - 75.25) / 6.75;
    return {
      sectionGain: lerp(0.30, 0.52, rise),
      filterCutoffHz: lerp(310, 480, rise),
      drumIntensity: 0,
      bassIntensity: 0,
      arpIntensity: 0,
      leadIntensity: 0,
      padIntensity: lerp(0.48, 0.84, rise),
      padChordHz,
    };
  }

  // 07 (82..90s): 180-deg turn swells into tragic weeping climax & heavy muffled half-time weight
  if (t < 90.0) {
    const p = (t - 82.0) / 8.0;
    return {
      sectionGain: lerp(0.56, 0.92, p),
      filterCutoffHz: lerp(520, 1020, p),
      drumIntensity: lerp(0.32, 0.82, p),
      bassIntensity: lerp(0.45, 0.90, p),
      arpIntensity: lerp(0.34, 0.74, p),
      leadIntensity: lerp(0.36, 0.94, p),
      padIntensity: 0.82,
      padChordHz,
    };
  }

  // 8a..8c (90..104s): Heavy brooding tragic darksynth across crosswalk & stairwell lip
  if (t < 104.0) {
    return {
      sectionGain: 0.94,
      filterCutoffHz: 1080,
      drumIntensity: 0.86,
      bassIntensity: 0.94,
      arpIntensity: 0.78,
      leadIntensity: 0.96,
      padIntensity: 0.82,
      padChordHz,
    };
  }

  // 9a..9c (104..113s): Threshold hesitation & backpack draw — solitary heartbeat kick + ghostly arp
  if (t < 113.0) {
    return {
      sectionGain: 0.66,
      filterCutoffHz: 560,
      drumIntensity: 0.28,
      bassIntensity: 0.58,
      arpIntensity: 0.56,
      leadIntensity: t < 106.5 ? 0.42 : 0,
      padIntensity: 0.76,
      padChordHz,
    };
  }

  // 9d (113..117s): Flashlight click ignites deep low-passed chord & final descending lament
  if (t < 117.0) {
    const p = (t - 113.0) / 4.0;
    return {
      sectionGain: lerp(0.76, 0.86, p),
      filterCutoffHz: lerp(780, 920, p),
      drumIntensity: 0.70,
      bassIntensity: 0.84,
      arpIntensity: 0.68,
      leadIntensity: 0.82,
      padIntensity: 0.78,
      padChordHz,
    };
  }

  // 10 (117..125s): Slow descent — heavy subterranean low-pass closes down into the dark
  if (t < 125.0) {
    const p = (t - 117.0) / 8.0;
    return {
      sectionGain: lerp(0.84, 0.40, p),
      filterCutoffHz: lerp(860, 220, p),
      drumIntensity: lerp(0.62, 0.18, p),
      bassIntensity: lerp(0.78, 0.34, p),
      arpIntensity: lerp(0.58, 0.16, p),
      leadIntensity: lerp(0.66, 0.12, p),
      padIntensity: lerp(0.74, 0.50, p),
      padChordHz,
    };
  }

  // 11 (125..137s): Empty stairwell — lone dark pad & sub dissolve cleanly to 0 by 2:17
  const fadeOut = Math.max(0, 1 - (t - 125.0) / 11.4);
  return {
    sectionGain: 0.36 * fadeOut,
    filterCutoffHz: lerp(240, 140, 1 - fadeOut),
    drumIntensity: 0,
    bassIntensity: 0,
    arpIntensity: 0,
    leadIntensity: 0,
    padIntensity: 0.58 * fadeOut,
    padChordHz,
  };
}

/**
 * Evaluates dynamic film-scored section intensities, pad chord, and filter sweep for the active score mode.
 */
export function evaluateMusicSectionAtTime(
  timeSec: number,
  mode: FilmScoreMode = 'synthwave',
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): MusicSectionEval {
  const rawT = Math.max(0, timeSec);
  const t = mapSectionTimeForCut(rawT, cutVersion);
  const switchTime = getFlashlightSwitchTimeSec(cutVersion);
  if (mode === 'off') {
    const harmony = getHarmonyForBar(0, t, 'synthwave');
    return {
      sectionGain: 0,
      filterCutoffHz: 200,
      drumIntensity: 0,
      bassIntensity: 0,
      arpIntensity: 0,
      leadIntensity: 0,
      padIntensity: 0,
      padChordHz: [
        midiToHz(harmony.padNotesMidi[0]),
        midiToHz(harmony.padNotesMidi[1]),
        midiToHz(harmony.padNotesMidi[2]),
      ],
    };
  }
  if (mode === 'somber-dark' || (mode === 'dynamic' && rawT < switchTime)) {
    return evaluateSomberDarkSectionAtTime(t, rawT);
  }

  const barIndex =
    mode === 'dynamic'
      ? Math.max(0, Math.floor((rawT - switchTime) / BAR_SEC))
      : Math.floor(rawT / BAR_SEC);
  const harmony = getHarmonyForBar(barIndex, t, 'synthwave');
  const padChordHz: [number, number, number] = [
    midiToHz(harmony.padNotesMidi[0]),
    midiToHz(harmony.padNotesMidi[1]),
    midiToHz(harmony.padNotesMidi[2]),
  ];

  // 0a..0b (0..12s): Brooding rooftop mist intro — dark pads + soft sub pulse + faint arp
  if (t < 12.0) {
    const p = t / 12.0;
    return {
      sectionGain: lerp(0.55, 0.78, p),
      filterCutoffHz: lerp(560, 1020, p),
      drumIntensity: t >= 10.0 ? lerp(0, 0.35, (t - 10.0) / 2.0) : 0,
      bassIntensity: lerp(0.35, 0.65, p),
      arpIntensity: lerp(0.18, 0.55, p),
      leadIntensity: 0,
      padIntensity: lerp(0.55, 0.72, p),
      padChordHz,
    };
  }

  // 1a..1b (12..24s): Worm's-eye street approach — kick, crisp 16th hats, driving bass & arp lock in
  if (t < 24.0) {
    const p = (t - 12.0) / 12.0;
    return {
      sectionGain: lerp(0.84, 0.94, p),
      filterCutoffHz: lerp(1150, 1750, p),
      drumIntensity: lerp(0.74, 0.88, p),
      bassIntensity: lerp(0.84, 0.92, p),
      arpIntensity: lerp(0.72, 0.86, p),
      leadIntensity: t >= 20.0 ? lerp(0, 0.5, (t - 20.0) / 4.0) : 0,
      padIntensity: 0.68,
      padChordHz,
    };
  }

  // 1c..02 (24..42s): Gated 80s snare + haunting neo-noir detuned lead over wet street walk
  if (t < 42.0) {
    const p = (t - 24.0) / 18.0;
    return {
      sectionGain: 0.96,
      filterCutoffHz: lerp(1800, 1950, p),
      drumIntensity: 0.92,
      bassIntensity: 0.94,
      arpIntensity: 0.88,
      leadIntensity: 0.86,
      padIntensity: 0.72,
      padChordHz,
    };
  }

  // 03..04 (42..62s): Passing subway entrance — slightly darker teal filter tension
  if (t < 62.0) {
    const p = (t - 42.0) / 20.0;
    return {
      sectionGain: 0.92,
      filterCutoffHz: lerp(1650, 1280, p),
      drumIntensity: 0.84,
      bassIntensity: 0.90,
      arpIntensity: 0.86,
      leadIntensity: t < 54.0 ? 0.72 : 0.45,
      padIntensity: 0.74,
      padChordHz,
    };
  }

  // 05 (62..70s): First Call drops drums out for rail scrape & glance (62.75..67.5), resumes lightly
  if (t < 70.0) {
    if (t < 62.75) {
      return {
        sectionGain: lerp(0.92, 0.70, (t - 62.0) / 0.75),
        filterCutoffHz: 950,
        drumIntensity: 0.35,
        bassIntensity: 0.65,
        arpIntensity: 0.62,
        leadIntensity: 0,
        padIntensity: 0.72,
        padChordHz,
      };
    }
    if (t < 67.5) {
      return {
        sectionGain: 0.52,
        filterCutoffHz: 520,
        drumIntensity: 0,
        bassIntensity: 0.25,
        arpIntensity: 0.18,
        leadIntensity: 0,
        padIntensity: 0.68,
        padChordHz,
      };
    }
    const p = (t - 67.5) / 2.5;
    return {
      sectionGain: lerp(0.55, 0.85, p),
      filterCutoffHz: lerp(650, 1380, p),
      drumIntensity: lerp(0.3, 0.76, p),
      bassIntensity: lerp(0.45, 0.86, p),
      arpIntensity: lerp(0.35, 0.78, p),
      leadIntensity: 0,
      padIntensity: 0.68,
      padChordHz,
    };
  }

  // 06 (70..82s): Beat drives until 74.8s, then cuts dead before "Evan..." whisper (75.5s) into frozen dissonance
  if (t < 82.0) {
    if (t < 74.8) {
      return {
        sectionGain: 0.90,
        filterCutoffHz: 1580,
        drumIntensity: 0.82,
        bassIntensity: 0.88,
        arpIntensity: 0.84,
        leadIntensity: 0.55,
        padIntensity: 0.68,
        padChordHz,
      };
    }
    if (t < 75.25) {
      const drop = (t - 74.8) / 0.45;
      return {
        sectionGain: lerp(0.90, 0.30, drop),
        filterCutoffHz: lerp(1500, 480, drop),
        drumIntensity: 0,
        bassIntensity: 0,
        arpIntensity: 0,
        leadIntensity: 0,
        padIntensity: lerp(0.68, 0.45, drop),
        padChordHz,
      };
    }
    // Frozen disbelief hold (75.25..82.0s)
    const rise = (t - 75.25) / 6.75;
    return {
      sectionGain: lerp(0.34, 0.58, rise),
      filterCutoffHz: lerp(460, 740, rise),
      drumIntensity: 0,
      bassIntensity: 0,
      arpIntensity: 0,
      leadIntensity: 0,
      padIntensity: lerp(0.48, 0.82, rise),
      padChordHz,
    };
  }

  // 07 (82..90s): 180-deg turn swells into full darksynth drive
  if (t < 90.0) {
    if (t < 84.0) {
      const p = (t - 82.0) / 2.0;
      return {
        sectionGain: lerp(0.62, 0.94, p),
        filterCutoffHz: lerp(780, 1780, p),
        drumIntensity: lerp(0.35, 0.86, p),
        bassIntensity: lerp(0.45, 0.94, p),
        arpIntensity: lerp(0.4, 0.88, p),
        leadIntensity: lerp(0.25, 0.85, p),
        padIntensity: 0.78,
        padChordHz,
      };
    }
    return {
      sectionGain: 0.98,
      filterCutoffHz: 2150,
      drumIntensity: 0.96,
      bassIntensity: 0.98,
      arpIntensity: 0.92,
      leadIntensity: 0.95,
      padIntensity: 0.76,
      padChordHz,
    };
  }

  // 8a..8c (90..104s): Peak Katana Zero-style darksynth surge across crosswalk & stairwell threshold
  if (t < 104.0) {
    return {
      sectionGain: 1.0,
      filterCutoffHz: 2450,
      drumIntensity: 1.0,
      bassIntensity: 1.0,
      arpIntensity: 0.96,
      leadIntensity: 1.0,
      padIntensity: 0.78,
      padChordHz,
    };
  }

  // 9a (104..107s): Threshold hesitation — half-time weight & brooding tension
  if (t < 107.0) {
    return {
      sectionGain: 0.78,
      filterCutoffHz: 1120,
      drumIntensity: 0.38,
      bassIntensity: 0.72,
      arpIntensity: 0.65,
      leadIntensity: 0.48,
      padIntensity: 0.82,
      padChordHz,
    };
  }

  // 9b..9c (107..113s): Backpack reach & flashlight draw — hypnotic 16th arp + heartbeat kick
  if (t < 113.0) {
    return {
      sectionGain: 0.68,
      filterCutoffHz: 940,
      drumIntensity: 0.25,
      bassIntensity: 0.62,
      arpIntensity: 0.82,
      leadIntensity: 0,
      padIntensity: 0.70,
      padChordHz,
    };
  }

  // 9d (113..117s): Flashlight click ignites final darksynth push into stairwell
  if (t < 117.0) {
    if (mode === 'dynamic') {
      const harmonyDrop = getHarmonyForBar(0, t, 'synthwave');
      const dropPadHz: [number, number, number] = [
        midiToHz(harmonyDrop.padNotesMidi[0]),
        midiToHz(harmonyDrop.padNotesMidi[1]),
        midiToHz(harmonyDrop.padNotesMidi[2]),
      ];
      return {
        sectionGain: 0.94,
        filterCutoffHz: 1980,
        drumIntensity: 0.92,
        bassIntensity: 0.96,
        arpIntensity: 0.90,
        leadIntensity: 0.94,
        padIntensity: 0.78,
        padChordHz: dropPadHz,
      };
    }
    const p = (t - 113.0) / 4.0;
    return {
      sectionGain: lerp(0.86, 0.94, p),
      filterCutoffHz: lerp(1550, 1850, p),
      drumIntensity: 0.85,
      bassIntensity: 0.92,
      arpIntensity: 0.90,
      leadIntensity: 0.82,
      padIntensity: 0.74,
      padChordHz,
    };
  }

  // 10 (117..125s): Slow descent — Katana Synthwave drives energetically through the stairwell descent
  if (t < 125.0) {
    const p = (t - 117.0) / 8.0;
    return {
      sectionGain: lerp(0.94, 0.88, p),
      filterCutoffHz: lerp(1980, 1620, p),
      drumIntensity: lerp(0.90, 0.80, p),
      bassIntensity: lerp(0.94, 0.86, p),
      arpIntensity: lerp(0.90, 0.82, p),
      leadIntensity: lerp(0.92, 0.78, p),
      padIntensity: lerp(0.76, 0.68, p),
      padChordHz,
    };
  }

  // 11a (125..131.5s): Empty stairwell — synthwave groove lingers over flickering stairs
  if (t < 131.5) {
    const p = (t - 125.0) / 6.5;
    return {
      sectionGain: lerp(0.86, 0.62, p),
      filterCutoffHz: lerp(1560, 860, p),
      drumIntensity: lerp(0.76, 0.42, p),
      bassIntensity: lerp(0.84, 0.56, p),
      arpIntensity: lerp(0.78, 0.48, p),
      leadIntensity: lerp(0.70, 0.25, p),
      padIntensity: lerp(0.68, 0.58, p),
      padChordHz,
    };
  }

  // 11b (131.5..137s): Subterranean low-pass sweep and clean fade-out into 2:17 blackout
  const fadeOut = Math.max(0, 1 - (t - 131.5) / 5.1);
  return {
    sectionGain: 0.58 * fadeOut,
    filterCutoffHz: lerp(820, 160, 1 - fadeOut),
    drumIntensity: t < 134.0 ? lerp(0.36, 0, (t - 131.5) / 2.5) : 0,
    bassIntensity: t < 134.8 ? lerp(0.48, 0, (t - 131.5) / 3.3) : 0,
    arpIntensity: t < 134.8 ? lerp(0.42, 0, (t - 131.5) / 3.3) : 0,
    leadIntensity: 0,
    padIntensity: 0.56 * fadeOut,
    padChordHz,
  };
}

function getSomberDarkEventsInRange(
  clampedStart: number,
  clampedEnd: number,
  includeStartAtZero: boolean,
  maxTimeExclusive?: number,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): SynthwaveScoreEvent[] {
  const firstStep = includeStartAtZero && clampedStart === 0
    ? 0
    : Math.floor(clampedStart / SOMBER_SIXTEENTH_SEC) + 1;
  const lastStep = Math.floor(clampedEnd / SOMBER_SIXTEENTH_SEC);
  const hardCutoff = cutVersion === 'beat-timed' ? 136.3 : 136.8;

  const out: SynthwaveScoreEvent[] = [];

  for (let step = firstStep; step <= lastStep; step++) {
    const t = Number((step * SOMBER_SIXTEENTH_SEC).toFixed(6));
    if (t >= hardCutoff) break;
    if (maxTimeExclusive !== undefined && t >= maxTimeExclusive) break;
    if (!includeStartAtZero && t <= clampedStart) continue;
    if (includeStartAtZero && clampedStart > 0 && t <= clampedStart) continue;
    if (t > clampedEnd) continue;

    const sectionT = mapSectionTimeForCut(t, cutVersion);
    const section = evaluateSomberDarkSectionAtTime(sectionT, t);
    if (section.sectionGain <= 0.01) continue;

    const barIndex = Math.floor(step / 16);
    const stepInBar = step % 16; // 0..15
    const stepInPhrase = step % 128; // 8 bars (24.0s)
    const harmony = getHarmonyForBar(barIndex, sectionT, 'somber-dark');
    const inThresholdPause = sectionT >= 104.0 && sectionT < 113.0;
    const inClimax = sectionT >= 82.0 && sectionT < 104.0;

    // 1. Muted Heartbeat Kick & Soft Dark Rim (zero harsh hats)
    if (section.drumIntensity > 0.05) {
      const isHeartbeat = inThresholdPause
        ? stepInBar === 0
        : stepInBar === 0 ||
          stepInBar === 8 ||
          (stepInBar === 6 && barIndex % 2 === 1 && t >= 24.0 && t < 104.0);
      if (isHeartbeat) {
        const isGhostBeat = stepInBar === 6;
        out.push({
          kind: 'muted-kick',
          timeSec: t,
          durationSec: 0.34,
          freqHz: 46,
          velocity: Math.min(1, section.drumIntensity * (isGhostBeat ? 0.52 : 0.88)),
          style: 'somber',
        });
      }

      const isRimStep = inClimax
        ? stepInBar === 4 || stepInBar === 12
        : !inThresholdPause && stepInBar === 12 && t >= 24.0;
      if (isRimStep && section.drumIntensity >= 0.35) {
        out.push({
          kind: 'dark-rim',
          timeSec: t,
          durationSec: 0.22,
          freqHz: 155,
          velocity: Math.min(0.85, section.drumIntensity * 0.68),
          style: 'somber',
        });
      }
    }

    // 2. Deep Brooding Sub-Bass Pulse
    if (section.bassIntensity > 0.05) {
      const isIntro = t < 12.0;
      const playBass = isIntro
        ? stepInBar === 0
        : inClimax
          ? stepInBar % 4 === 0 || stepInBar === 14
          : stepInBar === 0 || stepInBar === 8 || (stepInBar === 14 && barIndex % 2 === 1);
      if (playBass) {
        const midi = stepInBar === 14 ? harmony.bassFifthMidi : harmony.bassRootMidi;
        out.push({
          kind: 'bass',
          timeSec: t,
          durationSec: isIntro ? 1.35 : inClimax ? 0.52 : 0.78,
          freqHz: midiToHz(midi),
          velocity: section.bassIntensity * (stepInBar === 0 ? 0.94 : 0.74),
          style: 'somber',
        });
      }
    }

    // 3. Sparse Echoing Dark Arp (long, glassy minor add9 reflections)
    if (section.arpIntensity > 0.05) {
      const playArp = inClimax ? stepInBar % 2 === 0 : stepInBar % 4 === 0;
      if (playArp) {
        const arpCycle = [0, 1, 2, 3, 2, 1, 3, 2];
        const noteMidi = harmony.arpNotesMidi[arpCycle[(stepInBar / 2) % arpCycle.length | 0]];
        const stereoSweep = Math.sin(step * 0.35) * 0.42;
        out.push({
          kind: 'arp',
          timeSec: t,
          durationSec: inClimax ? 0.32 : 0.48,
          freqHz: midiToHz(noteMidi),
          velocity: section.arpIntensity * (stepInBar === 0 ? 0.78 : 0.60),
          pan: stereoSweep,
          style: 'somber',
        });
      }
    }

    // 4. Slow Weeping Portamento Lead
    if (section.leadIntensity > 0.05) {
      const phrase = t >= 82.0 ? SOMBER_CLIMAX_LEAD_PHRASE : SOMBER_MAIN_LEAD_PHRASE;
      const hit = phrase.find((n) => n.stepIn8BarPhrase === stepInPhrase);
      if (hit) {
        out.push({
          kind: 'lead',
          timeSec: t,
          durationSec: hit.durationSteps * SOMBER_SIXTEENTH_SEC * 0.96,
          freqHz: midiToHz(hit.midi),
          slideFromHz: hit.slideFromMidi ? midiToHz(hit.slideFromMidi) : undefined,
          velocity: hit.velocity * section.leadIntensity,
          style: 'somber',
        });
      }
    }
  }

  return out;
}

function getSynthwaveEventsOnGrid(
  clampedStart: number,
  clampedEnd: number,
  includeStartAtZero: boolean,
  anchorSec: number,
  evalMode: 'dynamic' | 'synthwave',
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): SynthwaveScoreEvent[] {
  if (clampedEnd < anchorSec) return [];

  const relStart = clampedStart - anchorSec;
  const relEnd = clampedEnd - anchorSec;
  const firstStep = relStart < 0
    ? 0
    : relStart === 0 && includeStartAtZero && anchorSec === 0
      ? 0
      : Math.floor(relStart / SIXTEENTH_SEC) + 1;
  const lastStep = Math.floor((relEnd + 1e-9) / SIXTEENTH_SEC);
  const hardCutoff = cutVersion === 'beat-timed' ? 136.3 : 136.8;

  const out: SynthwaveScoreEvent[] = [];

  for (let step = Math.max(0, firstStep); step <= lastStep; step++) {
    const t = Number((anchorSec + step * SIXTEENTH_SEC).toFixed(6));
    if (t >= hardCutoff) break;
    if (anchorSec === 0) {
      if (!includeStartAtZero && t <= clampedStart) continue;
      if (includeStartAtZero && clampedStart > 0 && t <= clampedStart) continue;
    } else if (t <= clampedStart && !(clampedStart === 0 && includeStartAtZero)) {
      // Strictly follow (clampedStart, clampedEnd] when stepping past anchorSec
      if (t <= clampedStart) continue;
    }
    if (t > clampedEnd) continue;

    const sectionT = mapSectionTimeForCut(t, cutVersion);
    const section = evaluateMusicSectionAtTime(t, evalMode, cutVersion);
    if (section.sectionGain <= 0.01) continue;

    const barIndex = Math.floor(step / 16);
    const stepInBar = step % 16; // 0..15
    const stepInPhrase = step % 128; // 8 bars
    const harmony = getHarmonyForBar(barIndex, sectionT, 'synthwave');
    const inHalfTime = sectionT >= 104.0 && sectionT < 113.0;

    // 1. Synthwave Drums (4-on-floor kick, gated snare on 2 & 4, 16th crisp hats)
    if (section.drumIntensity > 0.05) {
      const isKickStep = inHalfTime
        ? stepInBar === 0
        : stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12;
      if (isKickStep) {
        out.push({
          kind: 'kick',
          timeSec: t,
          durationSec: 0.24,
          freqHz: 52,
          velocity: Math.min(1, section.drumIntensity * 0.96),
          style: 'synthwave',
        });
      }

      const isSnareStep = !inHalfTime && (stepInBar === 4 || stepInBar === 12) && t >= 24.0;
      const isHalfTimeSnare = inHalfTime && stepInBar === 8 && t < 107.0;
      if ((isSnareStep || isHalfTimeSnare) && section.drumIntensity >= 0.3) {
        out.push({
          kind: 'snare',
          timeSec: t,
          durationSec: 0.24,
          freqHz: 185,
          velocity: Math.min(1, section.drumIntensity * 0.92),
          style: 'synthwave',
        });
      }

      // Crisp driving 16th hi-hats (off-beat accented, subtle open-hat lift on step 14)
      if (!inHalfTime && t >= 12.0 && section.drumIntensity >= 0.35) {
        const isOpen = stepInBar === 14 && barIndex % 2 === 1;
        const accent = stepInBar % 4 === 2 ? 0.85 : stepInBar % 2 === 1 ? 0.56 : 0.40;
        out.push({
          kind: 'hat',
          timeSec: t,
          durationSec: isOpen ? 0.20 : 0.06,
          freqHz: 7400,
          velocity: section.drumIntensity * accent,
          open: isOpen,
          style: 'synthwave',
        });
      }
    }

    // 2. Pulsing Analog Synth Bass (driving 8th notes, occasional 16th pickup)
    if (section.bassIntensity > 0.05) {
      const isIntroSparse = t < 12.0;
      const playBass = isIntroSparse
        ? stepInBar === 0 || stepInBar === 6 || stepInBar === 12
        : stepInBar % 2 === 0 || (stepInBar === 15 && barIndex % 2 === 1);
      if (playBass) {
        const useOctave = !isIntroSparse && stepInBar % 4 === 2;
        const midi = useOctave
          ? harmony.bassRootMidi + 12
          : stepInBar === 14
            ? harmony.bassFifthMidi
            : harmony.bassRootMidi;
        out.push({
          kind: 'bass',
          timeSec: t,
          durationSec: isIntroSparse ? 0.42 : 0.21,
          freqHz: midiToHz(midi),
          velocity: section.bassIntensity * (stepInBar % 4 === 0 ? 0.95 : 0.78),
          style: 'synthwave',
        });
      }
    }

    // 3. 16th-Note Analog Synthwave Arpeggiator
    if (section.arpIntensity > 0.05) {
      const isSparseIntro = t < 12.0;
      const playArp = isSparseIntro ? stepInBar % 4 === 0 : stepInBar % 2 === 0 || section.arpIntensity > 0.6;
      if (playArp) {
        const arpCycle = [0, 1, 2, 3, 2, 1, 3, 2];
        const noteMidi = harmony.arpNotesMidi[arpCycle[stepInBar % arpCycle.length]];
        const stereoSweep = Math.sin(step * 0.45) * 0.38;
        out.push({
          kind: 'arp',
          timeSec: t,
          durationSec: isSparseIntro ? 0.34 : 0.16,
          freqHz: midiToHz(noteMidi),
          velocity: section.arpIntensity * (stepInBar % 4 === 0 ? 0.85 : 0.68),
          pan: stereoSweep,
          style: 'synthwave',
        });
      }
    }

    // 4. Sharp Detuned Neo-Noir Synth Lead
    if (section.leadIntensity > 0.05) {
      const phrase = t >= 82.0 ? CLIMAX_LEAD_PHRASE : MAIN_LEAD_PHRASE;
      const hit = phrase.find((n) => n.stepIn8BarPhrase === stepInPhrase);
      if (hit) {
        out.push({
          kind: 'lead',
          timeSec: t,
          durationSec: hit.durationSteps * SIXTEENTH_SEC * 0.94,
          freqHz: midiToHz(hit.midi),
          slideFromHz: hit.slideFromMidi ? midiToHz(hit.slideFromMidi) : undefined,
          velocity: hit.velocity * section.leadIntensity,
          style: 'synthwave',
        });
      }
    }
  }

  return out;
}

/**
 * Generates deterministic score events strictly inside (startSec, endSec]
 * (or [0, endSec] when includeStartAtZero is true) for the selected FilmScoreMode.
 */
export function getMusicEventsInRange(
  startSec: number,
  endSec: number,
  includeStartAtZero = false,
  mode: FilmScoreMode = 'synthwave',
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): SynthwaveScoreEvent[] {
  if (mode === 'off' || endSec < 0 || endSec < startSec) return [];
  const clampedStart = Math.max(0, startSec);
  const maxEnd = cutVersion === 'beat-timed' ? 136.5 : 137.0;
  const clampedEnd = Math.min(maxEnd, endSec);
  if (clampedEnd <= clampedStart && !(includeStartAtZero && clampedStart === 0)) {
    return [];
  }

  if (mode === 'somber-dark') {
    return getSomberDarkEventsInRange(clampedStart, clampedEnd, includeStartAtZero, undefined, cutVersion);
  }

  if (mode === 'dynamic') {
    const switchTime = getFlashlightSwitchTimeSec(cutVersion);
    const somberPart =
      clampedStart < switchTime
        ? getSomberDarkEventsInRange(
            clampedStart,
            Math.min(clampedEnd, switchTime),
            includeStartAtZero,
            switchTime,
            cutVersion,
          )
        : [];
    const synthPart =
      clampedEnd >= switchTime
        ? getSynthwaveEventsOnGrid(
            clampedStart,
            clampedEnd,
            includeStartAtZero,
            switchTime,
            'dynamic',
            cutVersion,
          )
        : [];
    return somberPart.length === 0
      ? synthPart
      : synthPart.length === 0
        ? somberPart
        : [...somberPart, ...synthPart];
  }

  return getSynthwaveEventsOnGrid(clampedStart, clampedEnd, includeStartAtZero, 0, 'synthwave', cutVersion);
}

interface DuckEnvelope {
  startSec: number;
  peakDip: number; // multiplier at peak ducking (e.g. 0.24 = ducks by 76%)
  attackSec: number;
  holdSec: number;
  releaseSec: number;
}

const cachedDuckEnvelopes: Partial<Record<FilmCutVersion, DuckEnvelope[]>> = {};

function getDuckEnvelopes(cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION): DuckEnvelope[] {
  const existing = cachedDuckEnvelopes[cutVersion];
  if (existing) return existing;
  const { footsteps, events } = getAllTimelineAudioCues(cutVersion);
  const envs: DuckEnvelope[] = [];
  let secondCallTimeSec: number | null = null;
  let flashlightClickTimeSec: number | null = null;

  for (const ev of events) {
    if (ev.kind === 'first-call') {
      envs.push({
        startSec: Math.max(0, ev.globalTimeSec - 0.06),
        peakDip: 0.32,
        attackSec: 0.08,
        holdSec: 1.0,
        releaseSec: 0.85,
      });
    } else if (ev.kind === 'second-call') {
      secondCallTimeSec = ev.globalTimeSec;
      envs.push({
        startSec: Math.max(0, ev.globalTimeSec - 0.08),
        peakDip: 0.22,
        attackSec: 0.07,
        holdSec: 1.7,
        releaseSec: 0.9,
      });
    } else if (ev.kind === 'tense-breath') {
      envs.push({
        startSec: Math.max(0, ev.globalTimeSec - 0.04),
        peakDip: 0.45,
        attackSec: 0.06,
        holdSec: 0.8,
        releaseSec: 0.65,
      });
    } else if (ev.kind === 'flashlight-click') {
      flashlightClickTimeSec = ev.globalTimeSec;
      envs.push({
        startSec: Math.max(0, ev.globalTimeSec - 0.02),
        peakDip: 0.62,
        attackSec: 0.02,
        holdSec: 0.08,
        releaseSec: 0.22,
      });
    } else {
      envs.push({
        startSec: Math.max(0, ev.globalTimeSec - 0.02),
        peakDip: 0.70,
        attackSec: 0.03,
        holdSec: 0.2,
        releaseSec: 0.28,
      });
    }
  }

  // Sustained OST tension duck (~45% level) from Evan's name call until the Shot 9d flashlight click
  if (
    secondCallTimeSec !== null &&
    flashlightClickTimeSec !== null &&
    flashlightClickTimeSec > secondCallTimeSec
  ) {
    const sustainStart = Math.max(0, secondCallTimeSec - 0.08);
    const attackSec = 0.14;
    const holdSec = Math.max(0.2, flashlightClickTimeSec - sustainStart - attackSec);
    envs.push({
      startSec: sustainStart,
      peakDip: 0.45,
      attackSec,
      holdSec,
      releaseSec: 0.22,
    });
  }

  for (const step of footsteps) {
    if (step.kind === 'splash') {
      envs.push({
        startSec: Math.max(0, step.globalTimeSec - 0.015),
        peakDip: 0.68,
        attackSec: 0.02,
        holdSec: 0.06,
        releaseSec: 0.22,
      });
    } else if (step.kind === 'stair-echo') {
      envs.push({
        startSec: Math.max(0, step.globalTimeSec - 0.015),
        peakDip: 0.74,
        attackSec: 0.02,
        holdSec: 0.05,
        releaseSec: 0.20,
      });
    } else {
      envs.push({
        startSec: Math.max(0, step.globalTimeSec - 0.015),
        peakDip: 0.84,
        attackSec: 0.015,
        holdSec: 0.03,
        releaseSec: 0.16,
      });
    }
  }

  cachedDuckEnvelopes[cutVersion] = envs;
  return envs;
}

/**
 * Computes the deterministic ducking gain multiplier [0.22..1.0] at a given global film time
 * so whispered calls, breaths, and wet footsteps cut cleanly through the synthwave score,
 * holding a ~45% OST level from Evan's name call until the Shot 9d flashlight click.
 */
export function computeMusicDuckMultiplierAtTime(
  timeSec: number,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): number {
  const envs = getDuckEnvelopes(cutVersion);
  let multiplier = 1.0;

  for (const env of envs) {
    const endSec = env.startSec + env.attackSec + env.holdSec + env.releaseSec;
    if (timeSec < env.startSec || timeSec > endSec) continue;

    const dt = timeSec - env.startSec;
    let duckFactor = 1.0;
    if (dt < env.attackSec) {
      duckFactor = lerp(1.0, env.peakDip, dt / Math.max(0.001, env.attackSec));
    } else if (dt < env.attackSec + env.holdSec) {
      duckFactor = env.peakDip;
    } else {
      const relT = (dt - env.attackSec - env.holdSec) / Math.max(0.001, env.releaseSec);
      duckFactor = lerp(env.peakDip, 1.0, relT);
    }

    multiplier = Math.min(multiplier, duckFactor);
  }

  return multiplier;
}
