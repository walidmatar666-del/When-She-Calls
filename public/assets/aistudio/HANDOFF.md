# Project Handoff: Subway Call — 2:18 Low-Poly Horror Short Film

> **Current Project Status**: **Milestone 4 Complete — Master Storyboard Sequence Locked & 24fps Depth-of-Field Integration Active**  
> **Session Hand-Off Date**: 2026-12-08  
> **Repository Target**: AI Studio Build (React 18 + Vite + TypeScript + Tailwind CSS on Node.js / Linux)  
> **Total Runtime**: **2:18 (138 seconds)** across **20 directed shots**  
> **Target Framerate**: **24 fps** (cinematic cadence for Three.js / WebGL procedural low-poly animation)  
> **Standalone Offline Deck**: `/public/shot-list.html` (interactive deck with keyboard arrows, global Original vs. DOF switcher, and A/B compare cards)

---

## 1. Executive Summary & Creative Direction

*Subway Call* (working title *When She Calls*) is a procedural flat-shaded low-poly 3D horror short film designed for real-time WebGL rendering with synchronized Web Audio sound design.

### Protagonist & Visual Language
- **Character**: Evan — stylized low-poly male figure.
  - **Attire**: Matte-black hoodie (hood pulled up throughout), dark navy-charcoal backpack with accessible right-side pocket, blue jeans, worn dark work boots.
  - **Prop**: Compact dark gunmetal cylindrical flashlight drawn from the right backpack side pocket at the subway threshold.
- **Visual Style**: Flat-shaded faceted low-poly 3D with untextured geometric faces, stark directional lighting, wet pavement reflections with ripple rings, diagonal night rain streaks, and low-lying ground mist.
- **Palette**: Cold, oppressive monochromatic night canvas (`#050505`) accented by warm amber sodium-vapor streetlamps (`#f59e0b`), cold pale-teal subway fluorescent tubes (`#2dd4bf` / `#14b8a6`), and a dominant warm-white flashlight cone (`#fef08a`).
- **Sound Design**: 100% real-time Web Audio API synthesis (filtered noise rain bed, transient concrete footsteps, detuned FM metallic rail scrape, synthesized formant whisper `"Evan..."`, 60Hz fluorescent flicker hum, flashlight switch transient). **Subtitles are strictly disabled**.

---

## 2. Master 20-Shot Sequence Breakdown (138s / 2:18)

Every shot has contiguous timecodes, complete camera framing, action, expression, lighting, audio cue, and dual-pass storyboard assets.

| # | Code | Timecode | Dur | Beat / Title | Act | Camera Framing & Move | Expression Beat | Approved Baseline Frame | Approved Cinematic DOF Plate |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **0a** | `0:00 – 0:08` | 8s | Empty Bird’s-Eye Street | Street Walk | High-angle bird’s-eye establishing shot looking steeply down empty street | None (Empty Street) | `/src/assets/accepted_shots/shot_00_no_subway_1796643052033.jpg` | *(Deep focus establishing)* |
| 2 | **0b** | `0:08 – 0:16` | 8s | Emerging From the Mist | Street Walk | High-angle bird’s-eye match cut from 0a; locked rooftop perspective | Weary Neutral | `/src/assets/accepted_shots/shot_00b_no_subway_1796643224389.jpg` | *(Deep focus establishing)* |
| 3 | **1a** | `0:16 – 0:25` | 9s | Worm’s-Eye Street Approach | Street Walk | Low ground-level hold inches above wet puddle, tilting slightly up | Weary Neutral | `/src/assets/accepted_shots/shot_01a_worms_eye_1796641951323.jpg` | *(Deep focus wide)* |
| 4 | **1b** | `0:25 – 0:31` | 6s | Foreshortened Step Over Lens | Street Walk | Extreme wide-angle worm’s-eye 18mm as forward boot looms huge | Weary Neutral | `/src/assets/accepted_shots/shot_01b_foreshortened_1796642161716.jpg` | **[NEXT SESSION PRIORITY]** |
| 5 | **1c** | `0:31 – 0:38` | 7s | Passing Behind His Back | Street Walk | Low rear-angle pivot looking forward down street toward distant subway | Weary Neutral (From Behind) | `/src/assets/accepted_shots/shot_1c_passing_forward_1796729493288.jpg` | *(Deep focus wide)* |
| 6 | **02** | `0:38 – 0:49` | 11s | Over-the-Shoulder Street Walk | Street Walk | Close over-the-shoulder tracking shot behind Evan's right shoulder | Weary Neutral | `/src/assets/accepted_shots/shot_02_close_ots_1796644281515.jpg` | `/src/assets/accepted_shots_dof/shot_02_dof_ots_v3_1796731159193.jpg` |
| 7 | **03** | `0:49 – 0:59` | 10s | Passing the Station & 1st Call | First Call | Flat 90° orthographic side-tracking camera, locking as he freezes at 0:54 | Weary Neutral → Guarded | `/src/assets/accepted_shots/shot_03_ortho_left_1796645157712.jpg` | *(Orthographic side)* |
| 8 | **04** | `0:59 – 1:09` | 10s | Walk Past & First Call Reaction | First Call | 3/4 view upper-body shot with subway entrance behind his left shoulder | Weary Neutral → Guarded | `/src/assets/accepted_shots/shot_04_blocked_34_1796650422560.jpg` | *(Medium 3/4)* |
| 9 | **05** | `1:09 – 1:17` | 8s | Front Glance Left at the Subway | First Call | Straight-on centered one-point lock down wet street; eyes dart left | Guarded Side-Eye → Dismissive | `/src/assets/accepted_shots/shot_05_onepoint_glance.png` | `/src/assets/accepted_shots_dof/shot_05_dof_glance_1796732212537.jpg` |
| 10 | **06** | `1:17 – 1:29` | 12s | Walking Away & The Name Call | Descent | Tracks backward down one-point street; stops dead at 1:24 on whisper | Tense Hesitation | `/src/assets/accepted_shots/shot_06_onepoint_far_subway_1796673463271.jpg` | `/src/assets/accepted_shots_dof/shot_06_dof_hesitation_1796732380012.jpg` |
| 11 | **07** | `1:29 – 1:37` | 8s | Slow Turn | Descent | Slow push-in chest-up medium arcing 180° as he turns to the entrance | Quiet Dread | `/src/assets/accepted_shots/shot_07_turn_1796676057883.jpg` | `/src/assets/accepted_shots_dof/shot_07_dof_turn_1796732849827.jpg` |
| 12 | **8a** | `1:37 – 1:42` | 5s | Worm’s-Eye Subway Approach | Descent | Worm’s-eye low angle; lower legs and boots stride close past lens | None (Lower Legs) | `/src/assets/accepted_shots/shot_8a_worms_eye_1796677247314.jpg` | *(Extreme low wide)* |
| 13 | **8b** | `1:42 – 1:46` | 4s | Threshold — Locked Wide | Descent | Identical motionless camera from 8a; Evan small silhouette at top lip | Guarded Silhouette | `/src/assets/accepted_shots/shot_8b_threshold_1796681276436.jpg` | *(Deep focus wide)* |
| 14 | **8c** | `1:46 – 1:51` | 5s | Looking Up From the Stairs | Descent | Wide deep stairwell up-shot tilted steeply up wet stairs toward Evan | Focused Squint | `/src/assets/accepted_shots/shot_8c_deep_wide_1796722948175.jpg` | *(Deep stairwell)* |
| 15 | **9a** | `1:51 – 1:54` | 3s | Threshold Hesitation | Descent | Steeper upward head-and-shoulders close-up under hood against dark street | Frozen Unease | `/src/assets/accepted_shots/shot_9a_upangle_1796724482612.jpg` | `/src/assets/accepted_shots_dof/shot_9a_dof_dark_1796733016779.jpg` |
| 16 | **9b** | `1:54 – 1:57` | 3s | Reaching Into Backpack | Descent | Macro rear-3/4 insert on right backpack side pocket and reaching hand | None (Hand Insert) | `/src/assets/accepted_shots/shot_9b_clean_1796725269145.jpg` | *(Macro shallow bokeh)* |
| 17 | **9c** | `1:57 – 2:00` | 3s | Drawing the Flashlight | Descent | Matched macro insert as hand pulls unlit gunmetal flashlight clear | None (Prop Insert) | `/src/assets/accepted_shots/shot_9c_flashlight_1796725681541.jpg` | *(Macro shallow bokeh)* |
| 18 | **9d** | `2:00 – 2:04` | 4s | Flashlight Beam Into the Stairs | Descent | Wide up-shot from 8c; flashlight clicked on, aiming warm beam downward | Focused Squint | `/src/assets/accepted_shots/shot_9d_camera_beam_17967415714.jpg` | *(High-contrast flare)* |
| 19 | **10** | `2:04 – 2:12` | 8s | Slow Descent & End Scene | Descent | Centered high angle above top step looking straight down stairs; Evan sweeps beam | Frozen Unease (Back) | `/src/assets/accepted_shots/shot_10_descent_1796728240338.jpg` | *(High angle deep)* |
| 20 | **11** | `2:12 – 2:18` | 6s | Empty Stairwell — Descended | Descent | Identical centered high angle from 10; Evan gone, dim teal tube flickers | None (Empty Stairs) | `/src/assets/accepted_shots/shot_11_empty_stairs_1796728889025.jpg` | *(High angle bookend)* |

---

## 3. Three-Tier Asset Directory Architecture

The asset directory is structured strictly to guarantee that deep-focus baseline plates and cinematic shallow-focus plates remain separated, verified, and backed up.

```
/
├── src/
│   ├── assets/
│   │   ├── accepted_shots/                   # TIER 1: Current 20 approved baseline storyboards (0a..11)
│   │   │   ├── shot_00_no_subway_1796643052033.jpg
│   │   │   ├── shot_00b_no_subway_1796643224389.jpg
│   │   │   ├── shot_01a_worms_eye_1796641951323.jpg
│   │   │   ├── shot_01b_foreshortened_1796642161716.jpg
│   │   │   ├── shot_1c_passing_forward_1796729493288.jpg  # (Fixed forward view)
│   │   │   ├── shot_02_close_ots_1796644281515.jpg
│   │   │   ├── shot_03_ortho_left_1796645157712.jpg
│   │   │   ├── shot_04_blocked_34_1796650422560.jpg
│   │   │   ├── shot_05_onepoint_glance.png
│   │   │   ├── shot_06_onepoint_far_subway_1796673463271.jpg
│   │   │   ├── shot_07_turn_1796676057883.jpg
│   │   │   ├── shot_8a_worms_eye_1796677247314.jpg
│   │   │   ├── shot_8b_threshold_1796681276436.jpg
│   │   │   ├── shot_8c_deep_wide_1796722948175.jpg
│   │   │   ├── shot_9a_upangle_1796724482612.jpg
│   │   │   ├── shot_9b_clean_1796725269145.jpg
│   │   │   ├── shot_9c_flashlight_1796725681541.jpg
│   │   │   ├── shot_9d_camera_beam_1796727415714.jpg      # (Option B promoted)
│   │   │   ├── shot_10_descent_1796728240338.jpg
│   │   │   └── shot_11_empty_stairs_1796728889025.jpg
│   │   ├── accepted_shots_backup_non_dof/    # TIER 2: Exact frozen archive of all 20 non-DOF plates
│   │   │   └── (20 identical deep-focus reference plates matching accepted_shots)
│   │   ├── accepted_shots_dof/               # TIER 3: Approved 35mm-50mm Depth-of-Field plates
│   │   │   ├── shot_02_dof_ots_v3_1796731159193.jpg       # (Subway entrance sharp, hood & distant street blurred)
│   │   │   ├── shot_05_dof_glance_1796732212537.jpg       # (Face & glance sharp, receding street blurred)
│   │   │   ├── shot_06_dof_hesitation_1796732380012.jpg   # (Face & freeze sharp, distant streetlamps blurred)
│   │   │   ├── shot_07_dof_turn_1796732849827.jpg         # (3/4 turn sharp, background misty street blurred)
│   │   │   └── shot_9a_dof_dark_1796733016779.jpg         # (Face & green uplight sharp, dark buildings blurred)
│   │   └── images/                           # Working drafts (WIP) during active iteration
│   └── data/
│       ├── shotList.ts                       # Single source of truth (SHOTS, ASSET_PATHS, HTML generator)
│       └── shotList.test.ts                  # Automated unit test suite (asserts 20 shots, 138s, asset paths)
└── public/
    ├── assets/aistudio/                      # Reference sheets (Concept, Turnaround, Expressions, Setting)
    │   ├── subway_concept_dark_1796632135592_upscayl_3x_ultramix-balanced-4x_46ac2578.jpg
    │   ├── character_turnaround_sheet_1796633133653_upscayl_3x_ultramix-balanced-4x_297230e2.jpg
    │   ├── character_expression_6panel_1796633895401_upscayl_3x_ultramix-balanced-4x_01bcdd18.jpg
    │   ├── street_subway_setting_sheet_1796634396169_upscayl_3x_ultramix-balanced-4x_64595b30.jpg
    │   └── HANDOFF.md                        # THIS DOCUMENT
    └── shot-list.html                        # Self-contained offline HTML presentation deck
```

---

## 4. Key Technical Patterns & Commands

### Dev Server & Runtime
- **Dev Server**: Vite running on `http://0.0.0.0:3000`. Configured in `vite.config.ts`:
  ```ts
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true as const,
  }
  ```
- **Build & Verification**:
  ```bash
  # Run unit test suite (verifies 20 shots, 138s, all asset paths)
  npx --yes tsx --test src/data/shotList.test.ts

  # Lint check (TypeScript)
  npx tsc --noEmit

  # Production build
  npm run build
  ```

### Standalone Offline HTML Deck Generation
Whenever `/src/data/shotList.ts` is modified, `/public/shot-list.html` **must be regenerated**:
```bash
npx --yes tsx -e "import fs from 'node:fs'; import { SHOTS, buildStandaloneShotListHtml } from './src/data/shotList'; fs.writeFileSync('public/shot-list.html', buildStandaloneShotListHtml(SHOTS) + '\n', 'utf8');"
```

### Dual Comparison System Architecture
- **Global Pass Switcher**:
  - `DeckPass`: `'original'` | `'dof'`.
  - App toolbar and standalone HTML deck have a segmented control: `[ Original Baseline ]` vs. `[ Cinematic DOF ]`.
  - Selecting `'original'` swaps all viewers to the backed-up deep-focus plates.
  - Selecting `'dof'` swaps shots with available DOF versions to their cinematic plates.
- **Per-Shot A/B Cards**:
  - Whenever a shot has both an original plate and a DOF plate (`hasDofPass`), the inspector renders side-by-side comparison cards:
    - Card A: `Original Baseline (Deep Focus)`
    - Card B: `Cinematic DOF (Approved)` or `Cinematic DOF (WIP Draft)`
  - Clicking either card immediately updates the main view and provides full-screen lightbox inspection.

---

## 5. Next Session Immediate Action Item: Shot 1b Depth of Field

In the previous turn, the user approved the 5-shot DOF pass (`02, 05, 06, 07, 9a`) and specifically requested:
> *"also give a version of 1b with depth of field due to his foot being close"*

The user's clarified preference for Shot 1b DOF is:
> **Focus**: **Evan's face and upper body sharp**, with his **close foreground boot and towering street facades softly blurred**.

### Step-by-Step Instructions for the Next Engineer/Session:

1. **Generate Shot 1b DOF Draft**:
   - Tool: `generate_image`
   - `AspectRatio`: `"16:9"`
   - `ImageName`: `"shot_1b_dof_foot"`
   - `ImagePaths`: `["/src/assets/accepted_shots/shot_01b_foreshortened_1796642161716.jpg"]`
   - `Prompt`:
     ```text
     Apply cinematic 18mm-24mm cinema lens Depth of Field to this exact flat-shaded low-poly 3D horror frame (Shot 1b) while preserving the exact composition, character pose, low-poly geometry, dark moody lighting, and asphalt puddles. Place sharp optical focus on Evan's weary face, dark hood overhang, and upper torso midground at ~5-6 feet distance. Render his giant close-up right boot, boot sole tread, and lower jeans cuff in the extreme right foreground right beside the camera with smooth, clearly noticeable near-field lens blur (bokeh) as he steps right over the lens. Let the towering dark brick apartment facades, upper windows, and dark rainy sky overhead fall off into subtle background defocus. Keep the dark amber streetlamp glow, rain streaks, and low-poly aesthetic consistent. No text, no HUD, no borders.
     ```

2. **Wire into `/src/data/shotList.ts`**:
   - Add the generated image to `ASSET_PATHS`:
     ```ts
     shot1bDofWipStoryboard: '/src/assets/images/shot_1b_dof_foot_<timestamp>.jpg',
     ```
   - On Shot `1b` (`id: 4`, `code: '1b'`), add:
     ```ts
     dofWipStoryboardImage: ASSET_PATHS.shot1bDofWipStoryboard,
     dofSpec: '24mm cinematic DOF — Evan’s face and upper body sharp; close foreground boot and towering street facades softly defocused.',
     ```

3. **Update Tests (`/src/data/shotList.test.ts`)**:
   - Expect `dofShots.length` to be `6` (5 approved + 1 WIP).

4. **Regenerate Standalone HTML & Verify**:
   - Run the regeneration script and verify `npx --yes tsx --test src/data/shotList.test.ts` passes 5/5.

5. **Prompt User for Review**:
   - Ask the user to inspect Shot 1b DOF side-by-side with the original baseline and approve it before promoting to `/src/assets/accepted_shots_dof/`.
