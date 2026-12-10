# Subway Call — Session Handoff & Next Steps

## 1. Project Overview & Current Status

*Subway Call* is a 138-second (2:18) low-poly nocturnal urban horror short film workshop built with React 19, Vite 8, TypeScript, Tailwind CSS v4, Three.js (`^0.187.0`), and the Web Audio API.

### Current Health & Test Status
- **Unit Tests**: `30/30` passing (`node:test`)
- **TypeScript & Lint**: `0` errors (`tsc --noEmit`)
- **Runtime**: Vite dev server active on port 3000

---

## 2. Completed Milestones

### A. Production Bible & Storyboards (`/src/data/shotList.ts`)
- All **20 approved shot storyboards** (`0a` through `11`) across Act 1 (Street Walk), Act 2 (First Call), and Act 3 (Name Call & Descent).
- 4x upscaled master production sheets: Concept Keyframe, Character Turnaround, 6-Panel Expression Sheet, Street & Subway Setting Sheet.
- Depth-of-Field (DOF) specifications and storyboard overlays for key cinematic shots (`1b`, `02`, `05`, `06`, `07`, `9a`).
- Full Web Audio synthesis blueprint (sub-bass hum, rain hiss, footsteps, rail scrapes, cavernous whisper, flashlight click).
- Standalone HTML shot list exporter.

### B. Evan Character Rig (`/src/three/character/`)
- Complete **63-bone humanoid armature** (A-Pose Bind rest skeleton).
- 7 modular SkinnedMesh assemblies: `head-shell`, `eyes-brows`, `hood`, `torso-hoodie`, `arms-hands`, `legs-boots`, `backpack-flashlight`.
- 8 continuous relative facial morph targets (`weary-neutral`, `guarded-side-eye`, `dismissive-fatigue`, `quiet-exhale`, `focused-squint`, `tense-hesitation`, `quiet-dread`, `frozen-unease`) with conformed bidirectional gaze tracking.
- 4 production poses: Hands in Pockets, Street Walk (with bob/sway cadence), Flashlight Draw, and A-Pose (Bind).
- Binary GLB exporter integration.

### C. 3D Nocturnal Environment (`/src/three/environment/`)
- **Step 1 (Street & Sidewalks)**: 512px wet aggregate asphalt, dual wheel ruts, physical potholes with crushed rubble, mossy expansion joints, 24–28 vertex organic ripple puddles, gutter trash.
- **Step 2 (Brick Row Buildings)**: 3–4 story brownstones and red/charcoal brick tenements framing the street canyon at $x = \pm 6.8\text{m}$, stoops, cornices, fire escapes, downspouts, meter boxes, wheatpaste posters, lit amber windows.
- **Step 3 (Subway Entrance)**: Permanently locked **2.4m wider** NYC entrance, 14 concrete steps descending to $-2.66\text{m}$ into pitch-black void, open iron parapet, corner globe posts, porcelain station sign blade, glazed tile band, dual flickering pale-teal fluorescent tubes with 60Hz ballast sputter.
- **Step 4 (Props & Night Weather)**:
  - 1 hero foreground amber streetlamp ($z = -5.2\text{m}$) casting a tight warm pool over wet asphalt and dark trash bags.
  - 3 receding amber streetlamps down the East curb ($z = -15.2, +4.8, +14.2\text{m}$) with `PointLight` pools (`decay = 2` for clean GLTF export).
  - Weathered NYC cast-iron fire hydrant on West curb ($x = -3.76, z = -1.90\text{m}$), clear of Evan and subway cutout.
  - Glossy dark polyethylene trash bag mounds.
  - 960 instanced diagonal rain streaks with ceiling soffit shelter guard over the covered subway stairs.
  - 8 creeping ground mist layers drifting dynamically.
  - 27 animated concentric puddle ripple rings synchronized with standing puddles.

---

## 3. Approved Decisions for Next Chat

1. **Shot Execution Loop**: Build and review all 20 accepted shots **one shot at a time with human storyboard approval**.
2. **Workspace Location**: A dedicated **`Film Player`** tab in the top navigation bar alongside `3D Character`, `3D Environment`, and `Production Bible`.
3. **Review Tools**: **Storyboard Split-Compare** inside the Film Player allowing instant toggling between *Live 3D Only*, *Side-by-Side* (live WebGL next to accepted storyboard image, with DOF toggle), and *Overlay Blend*.
4. **Audio & Lens Strategy**: Procedural Web Audio cues and subtle depth-of-field are authored incrementally shot by shot.
5. **Immediate Next Step**: Build the **Film Player shell + Storyboard Split-Compare + Base Web Audio Engine + Shot `0a` (Empty Bird's-Eye Street, 0:00–0:08)**, then stop for visual approval before authoring Shot `0b`.

---

## 4. Full Implementation Plan

```markdown
# Subway Call — Film Player & Shot-by-Shot Execution Plan

We will add a dedicated **Film Player** workspace tab with side-by-side storyboard split-compare and synchronized Web Audio, then execute and visually approve all 20 accepted shots (`0a` through `11`) one shot at a time. Each shot turn will wire its exact 3D camera blocking, Evan animation/expression cues, lighting transitions, lens/depth-of-field tuning, and procedural sound effects for your sign-off before advancing to the next shot.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All workflow preferences below were confirmed during planning. Approving this plan will build the **Film Player** shell (with Storyboard Split-Compare and core Web Audio engine) together with **Shot `0a` (Empty Bird's-Eye Street)** as our first reviewable shot, then pause for your approval before moving to Shot `0b`.

- **Confirmed — Shot-by-Shot Approval Loop**: Every shot (`0a` -> `0b` -> `1a` -> `1b` -> `1c` -> `02` -> `03` -> `04` -> `05` -> `06` -> `07` -> `8a` -> `8b` -> `8c` -> `9a` -> `9b` -> `9c` -> `9d` -> `10` -> `11`) is built, rendered, and inspected individually with your sign-off before advancing.
- **Confirmed — New `Film Player` Tab with Split-Compare**: Lives alongside `3D Character`, `3D Environment`, and `Production Bible` in the top navigation bar so asset workshops stay uncluttered while shots get a dedicated playback and storyboard comparison studio.
- **Confirmed — Incremental Web Audio & Lens/DOF Per Shot**: Procedural Web Audio cues and lens/depth-of-field treatments are added one shot at a time as each shot is authored, rather than deferred to the end.

---

## 1. Overview & Core Concept

- **What It Does**: Combines the approved **Evan** character rig and 4-stage **Nocturnal Street & Subway** environment inside a deterministic `0:00–2:18` timeline player. Each shot maps directly to its specification (`cameraFraming`, `cameraMove`, `action`, `expression`, `lighting`, `audioCue`, and `dofSpec`) and compares live against its accepted storyboard keyframe.
- **Target Audience / Persona**: Director/creator reviewing blocking, framing fidelity, pacing, expression timing, and audio atmosphere shot by shot before locking the finished 20-shot short film.
- **Key Value**: Guarantees frame-accurate visual alignment with your accepted storyboards while building toward one continuous, playable 2:18 horror short with zero abrupt transitions or late surprises.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **Enter Film Player**: Clicking `Film Player` in the top navigation bar opens the full-height cinema canvas with a compact shot selector strip, transport controls, and split-compare toggle.
2. **Select & Scrub Shots**: Pick any built shot (starting with `0a`) or scrub within its time window (`0:00–0:08` for `0a`). Unbuilt future shots (`0b..11`) appear clearly as queued until their turn.
3. **Compare Against Accepted Storyboard**: Toggle **Split-Compare** between *Live 3D Only*, *Side-by-Side* (live WebGL viewport next to the accepted storyboard image, plus a DOF toggle when a shot has a DOF storyboard), and *Overlay Blend* to verify silhouette alignment, lamp placement, and lens perspective.
4. **Play with Audio**: Pressing Play starts the Web Audio clock cleanly on user interaction, triggering the active shot's procedural soundscape (heavy rain hiss, low city night drone, and faint distant wet footsteps for Shot `0a`), with a dedicated Mute toggle and volume control.

### Visual Identity & Theme
- **Aesthetic Direction**: Utilitarian dark cinema suite matching the existing workshops—recessed dark chrome keeping 100% focus on the nocturnal amber-and-teal frame.
- **Color Palette & Mood**: Obsidian backdrop (`#050505`), slate inspector panels (`#0b0d10`), hairline dividers (`#27272a`), active teal focus (`#2dd4bf`), paired with high-contrast zinc typography (`#f4f4f5` / `#a1a1aa`).
- **Typography & Hierarchy**: Display title and shot titles in crisp geometric sans; timecodes (`0:00 / 2:18`), shot codes (`0a`), and focal lengths in tabular monospace (`tabular-nums`) with zero decorative pills or fake telemetry badges.
- **Layout Integrity**: Single-row header (`56px`), unobstructed cinema viewport + optional split-compare panel, slim docked bottom transport bar, and compact right inspector drawer (`320px`, collapsible via `H`).

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Single-Shot Execution Gate (`0a` First, Wait for Approval)**
  - *Chosen Approach*: Build the `Film Player` tab, Split-Compare viewer, base Web Audio scheduler, and **Shot `0a`** in the first build turn, then stop for your visual approval before authoring Shot `0b`.
  - *Why*: Lets us calibrate rooftop framing, mist density, hero amber lamp falloff, and distant rain/footstep audio once on Shot `0a`—which Shot `0b` match-cuts directly onto—before compounding work across 20 shots.
  - *Alternatives Considered*: Building all Act 1 shots at once risks repeating camera or exposure adjustments across multiple shots.

- **Decision 2 — Deterministic Time-Indexed Director Engine (`t` in `[0..138s]`)**
  - *Chosen Approach*: Every shot's camera trajectory, Evan root transform, pose/expression blend, flashlight state, and weather intensity are evaluated purely from global film time `t` (`0..138s`), rather than stateful frame-by-frame physics accumulation.
  - *Why*: Makes timeline scrubbing, looping a single shot for review, instant cut playback, and software-WebGL screenshot verification 100% reproducible.
  - *Alternatives Considered*: Imperative delta-time state machines drift when users scrub backward or jump directly between shots.

- **Decision 3 — Procedural Web Audio Engine Triggered Incrementally**
  - *Chosen Approach*: A lightweight client-side Web Audio synthesizer unlocked on first Play click, with per-shot cue layers registered as each shot is built (starting with continuous rain hiss, nocturnal city sub-drone, and distant wet concrete footsteps in `0a`).
  - *Why*: Zero external audio asset dependencies, tight synchronization with `elapsedSec` and step cadences, and immediate feedback during single-shot reviews.
  - *Alternatives Considered*: Deferring audio until Shot `11` makes timing pauses, whispers, and clicks harder to judge during earlier shot reviews.

- **Decision 4 — 20-Shot Rollout Roadmap After Approval**
  1. **Foundation + Shot `0a`**: Film Player tab, Storyboard Split-Compare, Web Audio engine, and *Empty Bird's-Eye Street* (`0:00–0:08`).
  2. **Act 1 — Street Walk (`0b`, `1a`, `1b`, `1c`, `02`)**: Match-cut emerging from mist, worm's-eye puddle approach, `18mm` foreshortened boot pass-over + DOF, rear pivot revealing distant teal glow, and `50mm` over-the-shoulder tracking.
  3. **Act 2 — First Call (`03`, `04`, `05`)**: Orthographic side freeze on metallic rail scrape, `3/4` guarded listen, and `50mm` one-point eye dart + dismissive shake-off.
  4. **Act 3 — Name Call & Descent (`06`, `07`, `8a`, `8b`, `8c`, `9a`, `9b`, `9c`, `9d`, `10`, `11`)**: Cavernous *"Evan..."* whisper stop, 180° slow dread turn, worm's-eye threshold cut, deep stairwell up-shots, backpack pocket reach & flashlight draw/click beam glare, stair descent, and empty stairwell fade to black.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌────────────────────────────────────────────────────────────────────┐
│  Top Navigation Bar: 3D Character │ 3D Environment │ Film Player │ │
│                      Production Bible                              │
└───────────────────────────────┬────────────────────────────────────┘
                                │
┌───────────────────────────────▼────────────────────────────────────┐
│                     Film Player Workspace                          │
│                                                                    │
│  ┌──────────────────────────────┐  ┌────────────────────────────┐  │
│  │   Cinema 3D Viewport         │  │ Storyboard Split-Compare   │  │
│  │   - Shared Env + Evan Rigs   │  │ - Original / DOF Keyframe  │  │
│  │   - Per-Shot Camera & FOV    │  │ - Side-by-Side / Blend     │  │
│  │   - Depth-of-Field / Exposure│  │ - Shot Framing & Cue Notes │  │
│  └──────────────┬───────────────┘  └─────────────┬──────────────┘  │
│                 │                                │                 │
│  ┌──────────────▼────────────────────────────────▼──────────────┐  │
│  │  Bottom Transport & Shot Timeline (0:00 ─ 2:18)              │  │
│  │  [Play/Pause] [Loop Shot] [Mute/Vol] [Split Mode] [0a..11]   │  │
│  └──────────────────────────────┬───────────────────────────────┘  │
└─────────────────────────────────┼──────────────────────────────────┘
                                  │
       ┌──────────────────────────┴──────────────────────────┐
       ▼                                                     ▼
┌────────────────────────────────────┐   ┌───────────────────────────┐
│  Shot Choreography Registry        │   │ Procedural Web Audio      │
│  - Pure eval at (shot, localT)     │   │ - Rain / City Drone       │
│  - Camera pos, target, FOV, DOF    │   │ - Wet Footstep Cadence    │
│  - Evan pos, yaw, pose, expression │   │ - Added per shot cue      │
└────────────────────────────────────┘   └───────────────────────────┘
```

- **State & Persistence**: All shot timing, storyboard references, and approval states live deterministically in client TypeScript state (`SHOTS` + shot registry), with no backend or database required.
- **Shot Evaluation Pipeline**: At any playhead timestamp `t`, the active shot resolver selects the current shot (`0a..11`), computes normalized local progress `u = (t - startSec) / durationSec`, applies the shot's camera pose/lens (`fov`, `near`, subtle DOF/post blur when specified), positions and poses Evan (`visible = false` for empty shots like `0a` and `11`), modulates environment weather/lamp intensity for that shot's lighting cue, and dispatches scheduled sound cues to the Web Audio engine.
- **Interactive Controls Mapping**:
  - *Play / Pause & Scrubber*: Drives deterministic playhead `t` across `[0..endOfBuiltShots]` (with `Loop Active Shot` enabled by default during individual shot review).
  - *Shot Strip (`0a..11`)*: Jumps directly to any built shot's `startSec`, updates the storyboard reference panel, and marks queued shots disabled until executed.
  - *Split-Compare Selector*: Switches instantaneously between Live 3D, Side-by-Side Storyboard, and Blended Overlay without interrupting playback or losing camera sync.
  - *Audio Toggle & Slider*: Lazily initializes/resumes `AudioContext` on Play and adjusts master gain smoothly without clicks.
```

---

## 5. Kickoff Prompt for the Next Session

```text
Resume Subway Call short film development. The 3D Character (Evan) and 4-Stage 3D Environment (Street, Buildings, 2.4m Subway, Props & Weather) are complete and passing all 30 unit tests.

We have an approved implementation plan to execute the 20 accepted shots one by one with human approval.
Please proceed with Step 1 of the plan:
1. Build the new 'Film Player' workspace tab in the top bar.
2. Implement the Storyboard Split-Compare panel (Live 3D vs Accepted Storyboard Keyframe, Side-by-Side and Overlay Blend).
3. Wire the core procedural Web Audio engine (rain hiss, city sub-drone, wet footstep cadence).
4. Implement Shot 0a (Empty Bird's-Eye Street, 0:00–0:08) with high-angle rooftop camera framing, rain/mist falloff, and audio cues.
5. Verify with unit tests, compile_applet, lint_applet, and visual screenshots, then pause for my approval on Shot 0a before advancing to Shot 0b.
```
