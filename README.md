<div align="center">

# When She Calls

### *Subway Call* — a procedural horror short, built in the browser

<img src="public/assets/aistudio/subway_concept_dark_1796632135592_upscayl_3x_ultramix-balanced-4x_46ac2578.jpg" alt="Low-poly man in a black hoodie pausing beside a rain-slicked street and a glowing subway stairwell" width="100%">

![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript_7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)

| 20 directed shots | 2:17 runtime | 24 fps | 21:9 cinemascope |
| :---: | :---: | :---: | :---: |

**[The Film](#the-film) · [Explore the App](#explore-the-app) · [Gallery](#gallery) · [Shot List](#shot-list) · [Getting Started](#getting-started)**

</div>

---

## The Film

Evan walks home through a rain-slicked city street at night — black hoodie up, hands buried in his pockets, backpack on, flashlight swinging loose. Nothing happens for a long time. Then an echoing noise. Then, from the subway stairwell below, his own name.

*When She Calls* (the film within the project is titled *Subway Call*) is a slow-burn, 2-minute-17-second horror short told in 20 shots — no dialogue, no subtitles. Every frame, every footstep, every whispered cue is generated procedurally in code: a flat-shaded low-poly 3D world rendered with Three.js, camera direction evaluated deterministically from the timeline, and a fully synthesized Web Audio score. There are no model files and no recorded sound effects — the entire film is built from math.

---

## Explore the App

The application is a production workshop with four workspaces, switched from the top bar:

| Workspace | What it is |
| :--- | :--- |
| **Film Player** | The finished film in progress. Scrub the 2:17 timeline, jump between shots, toggle the director's notes, adjust calibrated brightness, and play the fully synthesized soundtrack. All 20 shots are implemented in the deterministic shot director. |
| **3D Character** | Evan's procedural rig — skeleton, skinned body parts, facial blendshapes, hoodie, backpack and flashlight — with pose controls, expression sliders, layer toggles, and `.glb` export. |
| **3D Environment** | The modular city block: street and sidewalks, brick row buildings, the subway entrance and sunken stairwell, streetlamps, props and weather — each built in visibility-toggleable layers, with camera presets and `.glb` export. |
| **Production Bible** | The pre-production document come to life: interactive shot list and timeline, upscaled reference sheets and storyboard gallery, and the Web Audio cue sheet. It can also be downloaded as a standalone HTML file. |

---

## Highlights

- **Deterministic film engine** — `evaluateFilmAtTime(t)` derives camera pose, Evan's position and animation, lighting, fog, and weather purely from the playhead time. Scrubbing is frame-accurate because there is no hidden timer state.
- **100% procedural 3D** — Evan (articulated skeleton, skinned meshes, 8 facial expression targets) and the environment (faceted roadbed, brick tenements, subway cutout, rain and creeping mist) are generated in TypeScript. The repo ships no `.glb`, `.gltf`, or `.obj` files; procedural canvas textures provide the grime, brick, and asphalt.
- **100% synthesized sound** — rain, footsteps, fluorescent hum, rail scrapes, whispered name calls, and a synthwave score are all synthesized live with the Web Audio API and locked to the timeline, with Somber / Dynamic / Synthwave / Off score modes. No audio files, no subtitles.
- **Finished-film export** — render the full 2:17 film to MP4 at 2520 × 1080, 24 fps (21:9), with the soundtrack rendered offline. Exports can run in the browser or through the included server-side FFmpeg encoder (libx264, CRF 18 by default).
- **Modular construction** — character and environment are assembled from small, named, independently testable modules (`character/`, `environment/`, `film/`, `audio/`), each covered by unit tests.

---

## Gallery

Accepted storyboard frames that art-directed the 3D shots:

<table>
  <tr>
    <td width="50%">
      <img src="src/assets/accepted_shots/shot_00_no_subway_1796643052033.jpg" alt="Shot 0a storyboard: empty bird's-eye view of the rain-slicked street">
      <br><sub><b>0a — Empty Bird's-Eye Street</b></sub>
    </td>
    <td width="50%">
      <img src="src/assets/accepted_shots/shot_01a_worms_eye_1796641951323.jpg" alt="Shot 1a storyboard: worm's-eye view inches above a wet puddle">
      <br><sub><b>1a — Worm's-Eye Street Approach</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="src/assets/accepted_shots/shot_9d_camera_beam_1796727415714.jpg" alt="Shot 9d storyboard: flashlight beam cutting down the subway stairs">
      <br><sub><b>9d — Flashlight Beam Into the Stairs</b></sub>
    </td>
    <td width="50%">
      <img src="src/assets/accepted_shots/shot_11_empty_stairs_1796728889025.jpg" alt="Shot 11 storyboard: the empty stairwell after Evan has descended">
      <br><sub><b>11 — Empty Stairwell, Descended</b></sub>
    </td>
  </tr>
</table>

Concept and reference sheets (character turnaround, expression sheet, setting sheet) live in [`public/assets/aistudio/`](public/assets/aistudio/) and are browsable in the app's Production Bible.

---

## Shot List

The complete 20-shot breakdown, as defined in [`src/data/shotList.ts`](src/data/shotList.ts). All 20 shots are implemented in the film player.

| # | Code | Shot | Timecode | Duration |
| :---: | :---: | :--- | :--- | ---: |
| 1 | `0a` | Empty Bird's-Eye Street | 0:00 – 0:06 | 6s |
| 2 | `0b` | Emerging From the Mist | 0:06 – 0:12 | 6s |
| 3 | `1a` | Worm's-Eye Street Approach | 0:12 – 0:18 | 6s |
| 4 | `1b` | Foreshortened Step Over Lens | 0:18 – 0:24 | 6s |
| 5 | `1c` | Passing Behind His Back | 0:24 – 0:31 | 7s |
| 6 | `02` | Over-the-Shoulder Street Walk | 0:31 – 0:42 | 11s |
| 7 | `03` | Passing the Subway Station | 0:42 – 0:52 | 10s |
| 8 | `04` | Walk Past the Station | 0:52 – 1:02 | 10s |
| 9 | `05` | First Call & Front Glance Left | 1:02 – 1:10 | 8s |
| 10 | `06` | Walking Away & The Name Call | 1:10 – 1:22 | 12s |
| 11 | `07` | Slow Turn | 1:22 – 1:30 | 8s |
| 12 | `8a` | Worm's-Eye Subway Approach | 1:30 – 1:35 | 5s |
| 13 | `8b` | Threshold — Locked Wide | 1:35 – 1:39 | 4s |
| 14 | `8c` | Looking Up From the Stairs | 1:39 – 1:44 | 5s |
| 15 | `9a` | Threshold Hesitation | 1:44 – 1:47 | 3s |
| 16 | `9b` | Reaching Into Backpack | 1:47 – 1:50 | 3s |
| 17 | `9c` | Drawing the Flashlight | 1:50 – 1:53 | 3s |
| 18 | `9d` | Flashlight Beam Into the Stairs | 1:53 – 1:57 | 4s |
| 19 | `10` | Slow Descent & End Scene | 1:57 – 2:05 | 8s |
| 20 | `11` | Empty Stairwell — Descended | 2:05 – 2:17 | 12s |

A standalone, offline version of this shot list ships at [`public/shot-list.html`](public/shot-list.html) and can also be downloaded from the app itself.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| UI | React 19, TypeScript 7, Tailwind CSS v4, Lucide icons, Motion |
| 3D | Three.js (WebGL), procedural geometry, skinned meshes, blendshapes, canvas-generated textures |
| Audio | Web Audio API — live synthesis and offline rendering for export |
| Video export | WebCodecs + mp4-muxer in the browser, or FFmpeg/libx264 via the included Express server |
| Server | Express + Vite (the dev server is `server.ts`, not Vite alone) |
| Tooling | Vite 8, Bun lockfile (npm also works), Node's test runner via `tsx` |

---

## Getting Started

### Prerequisites

- A current Node.js LTS **or** [Bun](https://bun.sh)
- Optional, for server-side MP4 export: [FFmpeg](https://ffmpeg.org) on your `PATH` with libx264 support

### Install and run

```bash
git clone https://github.com/JusChillin96/When-she-calls.git
cd When-she-calls

# Install dependencies (Bun or npm)
bun install
# …or:
# npm install

# Optional environment setup
cp .env.example .env
# PowerShell: Copy-Item .env.example .env

# Start the app (Express server hosting Vite, with the export API)
bun run dev
# …or:
# npm run dev
```

Then open <http://localhost:3000>. Note that `npm run dev` starts the custom server in `server.ts` (Vite middleware + `/api/export/mp4`) — opening `index.html` directly will not run the app.

### Production build

```bash
bun run build        # outputs dist/
NODE_ENV=production bun run start
# PowerShell: $env:NODE_ENV = "production"; npm start
```

With `NODE_ENV=production`, `server.ts` serves the built `dist/` folder instead of the Vite dev middleware.

### Environment variables

| Variable | Purpose |
| :--- | :--- |
| `GEMINI_API_KEY` | Reserved for Google Gen AI features (`@google/genai`). The film/workshop app runs without it. |
| `DISABLE_HMR` | Set to `true` to disable Vite HMR and file watching (used in hosted AI Studio environments). |
| `PORT` | Port for `server.ts` (default `3000`). |
| `NODE_ENV` | Set to `production` to serve the built app from `dist/`. |

### Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev` / `npm run dev` | Start the Express + Vite server on port 3000 |
| `bun run start` / `npm start` | Start `server.ts` directly (pair with `NODE_ENV=production` + a build) |
| `bun run build` / `npm run build` | Production build to `dist/` |
| `bun run preview` | Preview the production build with Vite |
| `npm run lint` | Type-check the whole project (`tsc --noEmit`) |
| `npm test` | Run the test suite (`tsx --test` over data, audio, and three.js tests) |
| `npm run clean` | Remove `dist/` and `server.js` |

---

## How It Works

<details>
<summary><b>Architecture at a glance</b></summary>

<br>

- **Shot director** (`src/three/film/shotDirector.ts`) — a pure, deterministic function of time. Given any second in the 2:17 timeline it returns camera position/target, Evan's transform and pose blend, lighting state, fog, and weather. The Film Player, the MP4 exporter, and the tests all evaluate the same function, so what you scrub is exactly what exports.
- **Character rig** (`src/three/character/`) — Evan is assembled from procedural parts (head shell with morph targets, eyes/brows, hood, torso, arms/hands, legs/boots, backpack/flashlight) bound to a skeleton with painted skinning weights. Poses and expressions are driven by code, not keyframed clips.
- **Environment** (`src/three/environment/`) — street, buildings, subway, and props/weather are separate builder modules with their own procedural textures, designed around a shared spatial contract (sidewalk at `Y = 0`, a reserved subway cutout, matching walkway clearances) so the sets meet seamlessly.
- **Audio** (`src/audio/`) — every sound is synthesized: rain and footsteps from filtered noise, hums and scrapes from oscillators and buffers, and a scored synthwave/somber hybrid whose intensity is cued to the shot timeline. An offline renderer mixes the same cues into the exported MP4 soundtrack.
- **Export** (`src/three/film/mp4Exporter.ts`, `server/ffmpegExportService.ts`) — frames are rendered at 2520 × 1080 / 24 fps (3,288 frames for the full film) and encoded either in the browser or by the server's FFmpeg job queue (configurable CRF, default 18).

</details>

<details>
<summary><b>Project structure</b></summary>

<br>

```text
src/
├── App.tsx                        # App shell + workspace routing
├── main.tsx                       # React entry point
├── index.css                      # Tailwind v4 global styles
├── components/
│   ├── FilmPlayer.tsx             # 21:9 film player + timeline scrubber
│   ├── ExportMp4Modal.tsx         # MP4 export dialog (browser / FFmpeg)
│   ├── CharacterWorkshop.tsx      # Evan rig viewer, poses, expressions
│   ├── EnvironmentWorkshop.tsx    # City-block viewer, cameras, lighting
│   ├── TopBar.tsx                 # Workspace tabs + export actions
│   ├── ShotTimeline.tsx           # Production Bible shot timeline
│   └── ReferenceLightbox.tsx      # Full-screen reference-sheet viewer
├── data/
│   └── shotList.ts                # The 20-shot production bible (single source of truth)
├── audio/                         # Synthesized score, SFX, offline renderer
├── three/
│   ├── character/                 # Evan: skeleton, skinning, head, hood, limbs, gear
│   ├── environment/               # Street, buildings, subway, props & weather
│   ├── film/                      # Shot director, stage runtime, MP4 exporter
│   └── types.ts                   # Shared rig / camera / workspace types
└── assets/                        # Storyboard frames and reference imagery
server/
└── ffmpegExportService.ts         # FFmpeg MP4 export jobs (used by server.ts)
public/
├── shot-list.html                 # Standalone offline shot list
└── assets/aistudio/               # Concept keyframes and reference sheets
server.ts                          # Express + Vite dev/production server (:3000)
```

</details>

---

## Testing

The suite (Node's test runner via `tsx`) covers shot-list timing and boundaries, the character rig (skeleton, skinning, blendshapes, limbs, backpack/flashlight), each environment module, the shot director's per-shot evaluation, the synthwave score timeline, and the FFmpeg export frame math:

```bash
npm test        # data + audio + three.js tests
npm run lint    # tsc --noEmit
npm run build   # vite build
```

Current production notes and the full build history live in [`HANDOFF.md`](HANDOFF.md).

---

## Status & License

*When She Calls* is an actively developed personal project (`"private": true` — not published to npm) and no license file has been added to this repository yet. Storyboard and concept artwork in this repo was produced for the project.

<div align="center">

*He went down the stairs because something called his name.*
*When she calls — will you answer?*

</div>
