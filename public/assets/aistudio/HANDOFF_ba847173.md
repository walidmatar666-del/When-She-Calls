# Project Handoff: Subway Call — 2-Minute Low-Poly Horror Short Film

## 1. Project Overview & Core Specifications
- **Title:** Subway Call (Film Working Title: *When She Calls*)
- **Format:** 2-minute (120-second), 14-shot procedural flat-shaded low-poly 3D horror short film built with Three.js and Web Audio API.
- **Protagonist:** Evan (weary build, draped black hoodie with hood up, blue jeans, worn dark shoes, dark backpack with side pocket for flashlight).
- **Sound Architecture:** Procedural Web Audio API synthesis only (rain bed, stride-synced footsteps, fluorescent buzz, FM rail scrape, formant whispered call, metallic switch click). Zero external audio files or subtitles.
- **GitHub Repository:** `https://github.com/StoryManiaLowPoly/When-she-calls.git` (Tracked branch: `main`, clean commit `8e1e385`).
- **Interactive Apps:**
  - Vite / React timeline and reference viewer running at `http://localhost:3000`.
  - Self-contained offline HTML shot list with interactive keyboard deck (`← / →`) at `/public/shot-list.html`.

---

## 2. Storyboard Status & Pipeline Rules

### Storyboard Rules (Must Be Followed)
1. **Approved Shots Directory:** Every approved storyboard **must** be stored in `/src/assets/accepted_shots/` and referenced in `src/data/shotList.ts` via `shot.storyboardImage`.
2. **Current Working Drafts (WIP):** Unapproved working drafts live in `/src/assets/images/` and use `shot.wipStoryboardImage`. They render with an `"In Progress (Current Working Shot)"` badge and dashed teal border in both the web app and `shot-list.html`.
3. **Approval Gate:** Only move an image to `/src/assets/accepted_shots/` **after** the user explicitly says "approved".
4. **Single Source of Truth:** Whenever `src/data/shotList.ts` changes, regenerate `/public/shot-list.html` using:
   ```bash
   npx --yes tsx -e "import fs from 'node:fs'; import { SHOTS, buildStandaloneShotListHtml } from './src/data/shotList'; fs.writeFileSync('public/shot-list.html', buildStandaloneShotListHtml(SHOTS) + '\n', 'utf8');"
   ```
5. **Automated Unit Tests:** `src/data/shotList.test.ts` asserts 120s total duration, approved files existing on disk in `accepted_shots`, act filtering, timecode lookup, and WIP serialization.

---

## 3. Shot-by-Shot Progress Matrix

| Shot | Timecode | Framing & Movement | Status | Approved Asset / Notes |
|---|---|---|---|---|
| **0a** | 0:00 – 0:08 (8s) | High-angle bird’s-eye rooftop hold. Completely empty rainy street, no subway visible. | **Approved** | `/src/assets/accepted_shots/shot_00_no_subway_1796643052033.jpg` |
| **0b** | 0:08 – 0:16 (8s) | Match cut on same high-angle rooftop hold. Evan emerges from dark mist bank. | **Approved** | `/src/assets/accepted_shots/shot_00b_no_subway_1796643224389.jpg` |
| **1a** | 0:16 – 0:25 (9s) | Worm’s-eye medium-wide street approach under amber streetlamp. | **Approved** | `/src/assets/accepted_shots/shot_01a_worms_eye_1796641951323.jpg` |
| **1b** | 0:25 – 0:31 (6s) | Extreme wide-angle 18mm foreshortened boot stepping directly over camera. | **Approved** | `/src/assets/accepted_shots/shot_01b_foreshortened_1796642161716.jpg` |
| **1c** | 0:31 – 0:38 (7s) | Low rear-angle pivot tracking his black hood and backpack down wet sidewalk. | **Approved** | `/src/assets/accepted_shots/shot_1c_passing_back_1796644094904.jpg` |
| **02** | 0:38 – 0:49 (11s) | Close OTS rear tracking shot tucked behind right shoulder toward subway ahead right. | **Approved** | `/src/assets/accepted_shots/shot_02_close_ots_1796644281515.jpg` |
| **03** | 0:49 – 0:59 (10s) | Flat 90° orthographic side-tracking profile (right-to-left) past subway parapet. Freezes at 0:54. | **Approved** | `/src/assets/accepted_shots/shot_03_ortho_left_1796645157712.jpg` |
| **04** | 0:59 – 1:09 (10s) | 3/4 view upper-body shot. Evan walks past with subway entrance behind his left shoulder. | **Approved** | `/src/assets/accepted_shots/shot_04_blocked_34_1796650422560.jpg` |
| **05** | 1:09 – 1:17 (8s) | Centered one-point front upper body. Shifts gaze left out of corner of eye toward subway. | **Approved** | `/src/assets/accepted_shots/shot_05_onepoint_glance.png` |
| **06** | 1:17 – 1:29 (12s) | Same centered one-point front perspective as 05. Subway further back on left. Evan stops dead at 1:24 as whisper *"Evan..."* echoes. | **Approved** | `/src/assets/accepted_shots/shot_06_onepoint_far_subway_1796673463271.jpg` |
| **07** | 1:29 – 1:37 (8s) | Slow push-in medium. Stands frozen, then slowly pivots 180° to face the subway entrance. | **Pending Next** | Needs storyboard generation. Reference expressions sheet for dread. |
| **08** | 1:37 – 1:45 (8s) | Head-on entrance medium. Walks back and pauses on top step peering into black abyss. | **Pending** | Setting sheet reference (`setting`). |
| **09** | 1:45 – 1:52 (7s) | Tight 3/4 over-shoulder into dark stairs. Reaches into backpack pocket, draws flashlight, clicks it on. | **Pending** | Character turnaround reference (`turnaround`). |
| **10** | 1:52 – 2:00 (8s) | High-angle down-the-stairs POV. Steps down sweeping beam across walls until darkness swallows him. Fade to black. | **Pending** | Final shot. |

---

## 4. Key Reference Assets (in `public/assets/aistudio/`)
- `subway_concept_dark_1796632135592_upscayl_3x_ultramix-balanced-4x_46ac2578.jpg` — Lighting, color palette (teal stairwell glow vs. amber lamps), rain wetness.
- `character_turnaround_sheet_1796633133653_upscayl_3x_ultramix-balanced-4x_297230e2.jpg` — Evan’s proportions, low-poly geometry, backpack side pocket.
- `character_expression_6panel_1796633895401_upscayl_3x_ultramix-balanced-4x_01bcdd18.jpg` — 8 micro-expressions (weary neutral, guarded listening, quiet dread, frozen unease).
- `street_subway_setting_sheet_1796634396169_upscayl_3x_ultramix-balanced-4x_64595b30.jpg` — Head-on stairs, rusted railings, curb puddles.

---

## 5. Immediate Next Steps for Next Session
1. **Generate Shot 07 Storyboard:**
   - **Scene:** Evan slowly turning 180° to face back toward the subway entrance after hearing his name whispered.
   - **Camera:** Slow push-in medium shot arcing inward as he turns.
   - **Lighting:** Pale-teal subway glow catching his face and hoodie front against the dark wet street behind him.
   - **Expression:** Quiet dread, parted lips, guarded posture.
   - **Continuity:** Maintain the established low-poly aesthetic from approved Shot 05/06 and the character turnaround.
2. **Review & Approval Flow:**
   - Save the draft to `/src/assets/images/` and wire as `wipStoryboardImage` on Shot 07.
   - Run tests (`npx --yes tsx --test src/data/shotList.test.ts`) and regenerate `/public/shot-list.html`.
   - Present to user for approval before promoting to `/src/assets/accepted_shots/`.

---

## 6. Standard Terminal Commands
```bash
# Run unit tests
npx --yes tsx --test src/data/shotList.test.ts

# Regenerate standalone HTML
npx --yes tsx -e "import fs from 'node:fs'; import { SHOTS, buildStandaloneShotListHtml } from './src/data/shotList'; fs.writeFileSync('public/shot-list.html', buildStandaloneShotListHtml(SHOTS) + '\n', 'utf8');"

# Typecheck and lint
npm run lint

# Git status and push
git status
git push origin main
```
