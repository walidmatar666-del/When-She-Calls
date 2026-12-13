# Subway Call — Project Session Handoff

> **Film Project**: *Subway Call*  
> **Type**: Procedural Flat-Shaded Low-Poly Nocturnal Urban Horror Short Film Workshop  
> **Stack**: React 19, Vite 8, TypeScript 5.9, Tailwind CSS v4, Three.js `^0.187.0`, Web Audio API  
> **Current Date / Status**: December 10, 2026 — Shots `0a` & `0b` approved; Shot `1a` active in Film Player. All 37 unit tests passing.

---

## 1. Executive Summary & Narrative Context

*Subway Call* is a stylized nocturnal urban horror animated short film following **Evan**, a weary young man in a black hoodie with the hood pulled up, worn blue jeans, dark backpack, and boots, walking hands-in-pockets down a decaying, rain-slicked city street toward a glowing subway entrance where a mysterious voice calls his name.

### Approved Production Architecture
1. **Procedural Low-Poly 3D Assets** (`/src/three/`):
   - Flat-shaded geometry, hand-crafted normal & color palettes, zero external 3D model files (`.gltf`/`.glb`/`.obj`). All meshes, skeletons, morph targets, textures, and weather are procedurally generated in TypeScript and exportable via `GLTFExporter`.
2. **Deterministic Film Player & Shot Director** (`/src/three/film/shotDirector.ts`, `/src/components/FilmPlayer.tsx`):
   - Pure function `evaluateFilmAtTime(t, { brightnessPct })` deterministically outputs camera pose, FOV, lighting, fog, weather timing, character position, opacity, and pose for any playhead timecode.
   - Built shots are gated by `BUILT_SHOT_CODES`. Currently active: `['0a', '0b', '1a']`.
   - Film Player features:
     - Real-time WebGL canvas with ACES Filmic tone mapping.
     - 3-Way Storyboard Comparison: **Live 3D**, **Side-by-Side**, and **Overlay Blend** (with opacity slider).
     - Calibrated Brightness Slider (0% – 100%, default `40%`).
     - Collapsible Director Notes Drawer (`H` key shortcut).
     - Transport controls: Play/Pause (`Space`), restart active shot, loop shot toggle, timeline scrubber.
     - Procedural Web Audio engine (rain bed, stride-synced wet footsteps, metallic rail scrape, whispered voice calls, 60Hz hum).
     - Full-stage binary `.glb` download.

---

## 2. Current Progress & Built Shot Status

| Shot Code | Title | Start | End | Dur | Camera Framing | Evan Action & State | Status |
|:---:|:---|:---:|:---:|:---:|:---|:---|:---:|
| **0a** | Empty Bird's-Eye Street | `0:00` | `0:06` | `6s` | Rooftop 3/4 canyon angle (`pos: [-0.35, 13.6, -20.2], target: [0.1, 0.4, -8.0], fov: 34°`, ~47.2° pitch). Subway cutout strictly cropped out above frame. | Evan hidden (`visible: false, opacity: 0`). Faint distant footsteps begin at `2.86s`. | **Approved** |
| **0b** | Emerging From the Mist | `0:06` | `0:12` | `6s` | Locked match-cut on exact same rooftop camera. | Evan starts deep behind tall northern mist wall (`z = +0.6m`). Holds `0.4s` hidden (`opacity = 0`), eases smoothly out over `3.5s` (quintic smootherstep), reaching full opacity (`1.0`) beside hero lamp (`z = -4.47m`) and arriving at edge of warm amber puddle (`z = -7.2m`). Shadow suppressed while inside mist (`opacity < 0.85`). | **Approved** |
| **1a** | Worm's-Eye Street Approach | `0:12` | `0:21` | `9s` *(to trim to 6s)* | Low ground-level angle inches above wet puddle (`pos: [0.55, 0.24, -17.2], target: [0.0, 1.38, -6.5], fov: 42°`), tilting up past cracked East curb and looming brick tenements. | Evan strides forward in `pockets-walk` from amber puddle edge (`z = -7.2m`) advancing toward lens (`z = -13.6m`). 10 wet footsteps synced. | **Active (Pending trim to 6s)** |
| **1b** | Foreshortened Step Over Lens | `0:21` | `0:27` | `6s` | Extreme wide-angle worm's-eye | Boot looms large stepping over lens | Queued |
| **1c..11** | Subway Approach, Calls, Descent | `0:27` | `2:14` | `107s` | Storyboards accepted, scripts ready | Approaching and descending subway | Queued |

---

## 3. Immediate Next Task: Trim Shot 1a to 6 Seconds

The user requested: **"trim 1a down to 6 seconds"**.

### Exact Required Changes

#### A. `/src/data/shotList.ts`
1. Update Shot `1a` (id: 3):
   - `durationSec: 6` (was `9`)
   - `endSec: 18` (was `21`)
   - `timecode: '0:12 – 0:18'` (was `'0:12 – 0:21'`)
2. Shift all subsequent shots (`1b` through `11`) by `-3 seconds`:
   - `1b` (id: 4): `startSec: 18, endSec: 24, timecode: '0:18 – 0:24'` (duration 6s)
   - `1c` (id: 5): `startSec: 24, endSec: 31, timecode: '0:24 – 0:31'` (duration 7s)
   - `02` (id: 6): `startSec: 31, endSec: 42, timecode: '0:31 – 0:42'` (duration 11s)
   - `03` (id: 7): `startSec: 42, endSec: 52, timecode: '0:42 – 0:52'` (duration 10s)
   - `04` (id: 8): `startSec: 52, endSec: 62, timecode: '0:52 – 1:02'` (duration 10s)
   - `05` (id: 9): `startSec: 62, endSec: 70, timecode: '1:02 – 1:10'` (duration 8s)
   - `06` (id: 10): `startSec: 70, endSec: 82, timecode: '1:10 – 1:22'` (duration 12s)
   - `07` (id: 11): `startSec: 82, endSec: 90, timecode: '1:22 – 1:30'` (duration 8s)
   - `8a` (id: 12): `startSec: 90, endSec: 95, timecode: '1:30 – 1:35'` (duration 5s)
   - `8b` (id: 13): `startSec: 95, endSec: 99, timecode: '1:35 – 1:39'` (duration 4s)
   - `8c` (id: 14): `startSec: 99, endSec: 104, timecode: '1:39 – 1:44'` (duration 5s)
   - `9a` (id: 15): `startSec: 104, endSec: 107, timecode: '1:44 – 1:47'` (duration 3s)
   - `9b` (id: 16): `startSec: 107, endSec: 110, timecode: '1:47 – 1:50'` (duration 3s)
   - `9c` (id: 17): `startSec: 110, endSec: 113, timecode: '1:50 – 1:53'` (duration 3s)
   - `9d` (id: 18): `startSec: 113, endSec: 117, timecode: '1:53 – 1:57'` (duration 4s)
   - `10` (id: 19): `startSec: 117, endSec: 125, timecode: '1:57 – 2:05'` (duration 8s)
   - `11` (id: 20): `startSec: 125, endSec: 131, timecode: '2:05 – 2:11'` (duration 6s)
   - Total runtime reduces from `134s` (`2:14`) to **`131s` (`2:11`)**.
3. Shift `AUDIO_LAYERS` in `/src/data/shotList.ts`:
   - `rain`: `triggerWindow: '0:00 – 2:11'`
   - `footsteps`: `triggerWindow: '0:02 – 2:08'`
   - `first-call`: `triggerWindow: '0:47 – 0:51'` (freeze at 0:47)
   - `second-call`: `triggerWindow: '1:17 – 1:21'` (name call at 1:17)
   - `props`: `triggerWindow: '0:52 – 2:11'`

#### B. `/src/three/film/shotDirector.ts`
1. Update `SHOT_1A_FOOTSTEPS`:
   - Trim from 10 cues down to **7 cues** spaced at ~0.898s stride cadence across the 6-second duration:
     ```ts
     export const SHOT_1A_FOOTSTEPS: readonly FootstepCue[] = [
       { timeSec: 0.45, gain: 0.34, pan: -0.02 },
       { timeSec: 1.35, gain: 0.38, pan: 0.02 },
       { timeSec: 2.25, gain: 0.42, pan: -0.02 },
       { timeSec: 3.14, gain: 0.46, pan: 0.02 },
       { timeSec: 4.04, gain: 0.50, pan: -0.03 },
       { timeSec: 4.94, gain: 0.54, pan: 0.03 },
       { timeSec: 5.84, gain: 0.58, pan: -0.03 },
     ];
     ```
2. Update Shot `1a` evaluation inside `evaluateFilmAtTime`:
   - Keep Evan grounded on center roadbed (`evanX = -0.05`).
   - Starting position at `0:12`: `evanZ = -7.2` (exact match cut from Shot 0b finish).
   - In 6 seconds at standard stride speed (~0.85 – 0.95 m/s), Evan travels ~5.1m to arrive at `z = -12.3m` (comfortably framed approaching the worm's-eye camera at `z = -17.2m`):
     ```ts
     const evanZ = -7.2 - progress * 5.1; // -7.2m -> -12.3m
     ```

#### C. Test Updates
1. `/src/data/shotList.test.ts`:
   - Total runtime assertions: `assert.equal(getTotalRuntimeSec(SHOTS), 131)` and `assert.equal(formatSecondsClock(131), '2:11')`.
   - Update `getShotAtTime` checks for shifted timestamps (e.g. `1b` at 19s, `03` at 47s, `06` at 77s, `8a` at 92s, `8b` at 96s, `8c` at 101s, `9a` at 105s, `9b` at 108s, `9c` at 111s, `9d` at 115s, `10` at 120s, `11` at 127s).
2. `/src/three/film/shotDirector.test.ts`:
   - Update `getMaxBuiltEndSec()` assertion to `18`.
   - Update Shot 1a test: duration is `6`, sample at `12.0`, `15.0`, `17.99`.
   - Check `eval1aEnd.evan.position[2]` is near `-12.3m`.
   - Update `active1a.length` to `7`.

---

## 4. Key Files Reference

- **Shot Definitions & Timecodes**: `/src/data/shotList.ts` (and unit tests `/src/data/shotList.test.ts`)
- **Film Shot Director & Camera Poses**: `/src/three/film/shotDirector.ts` (and `/src/three/film/shotDirector.test.ts`)
- **Character Rig & Shadow Gating**: `/src/three/character/evanAssembly.ts` (`setOpacity` with `castShadow = false` when `clamped < 0.85`)
- **Street Environment & Ground Elevation**: `/src/three/environment/envStreetDetails.ts` (`roadSurfaceY(x, z)`)
- **Weather & Ground Mist System**: `/src/three/environment/envPropsWeatherDetails.ts` (`createCreepingMistSpecs()`)
- **Cinema UI & Playback Engine**: `/src/components/FilmPlayer.tsx`
- **Storyboard Frames**: `/src/assets/accepted_shots/` (`shot_00_no_subway_*.jpg`, `shot_00b_no_subway_*.jpg`, `shot_01a_worms_eye_*.jpg`, etc.)

---

## 5. Verification Commands

Always run the full suite before finishing:
```bash
# 1. Run all 37 Node.js unit tests
npm test

# 2. Verify TypeScript types and build
npx tsc --noEmit
npm run build
```

---

## 6. Workflow Guidelines for Subsequent Shots

1. **Shot-by-Shot Gate**: Do not implement future shots (`1b`, `1c`, etc.) until the user reviews and explicitly approves the previous shot in the Film Player.
2. **Deterministic Time**: Never use arbitrary timer state for 3D poses. Everything must compute through `evaluateFilmAtTime(t)`.
3. **Software WebGL Compatibility**: Keep `isSoftwareGl` checks and `afterDraw` callbacks intact to avoid GPU context loss in virtual container environments.
4. **Brightness Calibration**: Maintain `DEFAULT_FILM_BRIGHTNESS_PCT = 40` as the calibrated baseline.
