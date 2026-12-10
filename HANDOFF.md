# Subway Call — Project State & Step 2 Handoff Guide

This handoff document provides a complete technical, aesthetic, and architectural snapshot of the *Subway Call* 3D short film production codebase so work can resume immediately in the next session.

---

## 1. Executive Summary & Tech Stack

- **Project**: *Subway Call* — 90-second atmospheric low-poly nocturnal urban horror film.
- **Framework**: React 19, Vite 8, TypeScript 7, Tailwind CSS v4 (`@import "tailwindcss";`), Three.js `^0.187.0`, Node test runner (`tsx`).
- **Dev Server**: Runs on port 3000 (`npm run dev`).
- **Automated Tests**: Run via `npm test` (`tsx --test src/data/*.test.ts src/three/**/*.test.ts`). Currently **21/21 test suites passing**.
- **Lint / Build**: `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) both pass cleanly with 0 errors or warnings.
- **Default Workshop**: Set to the modular **`3D Environment`** tab in `src/App.tsx` (with top bar tabs: `3D Character`, `3D Environment`, and `Production Bible`).

---

## 2. Core Methodology (Strict Requirement)

The user has mandated the following workflow rules for all current and future work:
1. **Divide-and-Conquer**: Build the world in strict modular sequence:
   - **Step 1 (DONE & APPROVED)**: Street & Sidewalks (`Env_StreetRoot`)
   - **Step 2 (NEXT UP)**: Brick Row Buildings (`Env_BuildingsRoot`)
   - **Step 3 (QUEUED)**: Subway Entrance & Sunken Stairwell (`Env_SubwayRoot`)
   - **Step 4 (QUEUED)**: Props, Streetlamps & Night Weather (`Env_PropsWeatherRoot`)
2. **Step-by-Step & Pause for Review**: Finish one step completely, run tests, verify visual quality, and **explicitly pause for the user's visual review and approval** before starting the next step. Do not build ahead.
3. **Big → Medium → Small Hierarchy**: Every module must be strictly decomposed into 3 named sub-groups with independent layer visibility toggles:
   - `Big`: Primary structural massing, silhouettes, grades, and bounds.
   - `Medium`: Architectural joints, bevels, steps, frames, fixtures, and damage.
   - `Small`: Fine scatter, surface stains, decals, debris, litter, and micro-accents.
4. **UI Restraint**: Single-row top header (`Subway Call` | tabs | `Export GLB`), slim collapsible 320px right inspector (`H` key shortcut), zero floating viewport cards, and zero fake status tags or badges.

---

## 3. Directory Layout & Organization

Following the clean-up pass, the repository is organized cleanly by domain:

```
src/
├── App.tsx                            # Main application shell & tab routing
├── main.tsx                           # React entry point
├── index.css                          # Global styles & Tailwind CSS v4 setup
├── components/
│   ├── TopBar.tsx                     # Single-row header (Character / Environment / Bible)
│   ├── CharacterWorkshop.tsx          # 3D Character viewer, morph sliders & poses
│   ├── EnvironmentWorkshop.tsx        # 3D Environment viewer, camera presets & lighting
│   ├── ReferenceLightbox.tsx          # Fullscreen concept art reference viewer
│   └── ShotTimeline.tsx               # 138s film timeline & storyboard scrubber
├── data/
│   ├── shotList.ts                    # Complete 20-shot production bible & timing
│   └── shotList.test.ts               # Shot boundary and duration verification tests
├── three/
│   ├── types.ts                       # Shared rig, camera, workshop & environment types
│   ├── evanRigTypes.ts                # Backward-compatibility re-export shim
│   ├── index.ts                       # Root barrel export
│   ├── character/                     # Evan Humanoid Rig (Gate 1, 2, 3 approved)
│   │   ├── evanAssembly.ts            # Root character assembly & pose dispatch
│   │   ├── evanSkeleton.ts            # 63-bone humanoid armature
│   │   ├── evanSkeleton.test.ts
│   │   ├── evanSkinning.ts            # Bone weight vertex bindings & transforms
│   │   ├── evanSkinning.test.ts
│   │   ├── evanSkinnedModules.ts      # SkinnedMesh generators for all body parts
│   │   ├── evanHeadShell.ts           # Cranium, ears, neck & jaw morph targets
│   │   ├── evanEyesBrows.ts           # Continuous facial blendshapes & gaze tracking
│   │   ├── evanBlendShapes.test.ts
│   │   ├── evanHood.ts                # Matte-black hoodie hood geometry
│   │   ├── evanTorso.ts               # Torso & kangaroo pocket geometry
│   │   ├── evanArmsHands.ts           # Articulated arms, hands & fingers
│   │   ├── evanArmsHands.test.ts
│   │   ├── evanLegsBoots.ts           # Jeans & lugged boot soles (flush on y=0)
│   │   ├── evanLegsBoots.test.ts
│   │   ├── evanBackpackFlashlight.ts  # Navy backpack & tactical flashlight
│   │   ├── evanBackpackFlashlight.test.ts
│   │   └── index.ts                   # Character barrel export
│   └── environment/                   # Modular 3D Urban Environment
│       ├── envStreet.ts               # Step 1 Street root & Big/Medium/Small assembly
│       ├── envStreet.test.ts          # Step 1 geometry, cutout & glTF export tests
│       ├── envStreetDetails.ts        # Potholes, tar seams, manholes, inlets & litter
│       ├── envStreetTextures.ts       # Procedural tileable grime, bump & roughness maps
│       └── index.ts                   # Environment barrel export
public/
├── shot-list.html                     # Standalone offline storyboard bible
└── assets/
    └── aistudio/                      # Production concept & reference art sheets
        ├── character_expression_6panel_*.jpg
        ├── character_turnaround_sheet_*.jpg
        ├── street_subway_setting_sheet_*.jpg
        └── subway_concept_dark_*.jpg
```

---

## 4. World Coordinates & Spatial Contracts

All environment modules must strictly align with the established spatial grid defined in `src/three/types.ts` (`ENV_STREET_BOUNDS`):

| Parameter | Value | Description |
|---|---|---|
| Corridor Length ($Z$) | $48.0\text{m}$ ($Z \in [-24, +24]$) | North-South urban street block |
| Roadbed Half-Width | $3.4\text{m}$ ($X \in [-3.4, +3.4]$) | Two-way asphalt street ($6.8\text{m}$ total road width) |
| Sidewalk Width | $3.4\text{m}$ each side | Right sidewalk $X \in [-6.8, -3.4]$; Left sidewalk $X \in [+3.4, +6.8]$ |
| Sidewalk Grade ($Y$) | **$Y = 0.0\text{m}$** | Walking surface plane. **Evan's boot soles sit flush at $Y = 0.0$** |
| Curb Drop ($Y$) | **$Y = -0.14\text{m}$** | Road asphalt sits $14\text{cm}$ below sidewalk curb level |
| Road Crown Height | $+0.026\text{m}$ at center | Crown peaks at $Y = -0.114\text{m}$ along $X = 0$, dipping to gutters |
| Left Building Line | **$X = +6.8\text{m}$** | Front facades of Left row buildings align here, extending outward to $+12\text{m}$ |
| Right Building Line | **$X = -6.8\text{m}$** | Front facades of Right row buildings align here, extending outward to $-12\text{m}$ |
| Reserved Subway Cutout | $X \in [-5.65, -3.85]$, $Z \in [3.6, 9.6]$ | **STRICT CUTOUT FOOTPRINT**: Reserved for Step 3 sunken subway stairwell |
| Cutout Walkway Clearances | Behind: $1.15\text{m}$ ($[-6.8, -5.65]$); In front: $0.45\text{m}$ ($[-3.85, -3.4]$) | Guaranteed pedestrian walkway clearance around the entrance |

---

## 5. Step 1 (Street & Sidewalks) Current Implementation

Step 1 is completely built, tested, and visually approved:
- **Big Layer (`Env_Street_Big`)**:
  - `Env_Roadbed`: $24 \times 56$ faceted road surface with gentle crown, dual-lane tire ruts, and 5 physically depressed pothole craters.
  - `Env_SidewalkSubstrate`: Concrete foundations under sidewalks cleanly partitioned around the reserved subway cutout.
  - `Env_SubwayCutoutLiner`: Concrete collar pit walls lining the perimeter of the stairwell cutout down to $Y = -0.38\text{m}$.
- **Medium Layer (`Env_Street_Medium`)**:
  - `Env_BeveledCurbs`: 28 segmented curb stones per side with chipped corners and height jitter.
  - `Env_CurbInletHoods` & `Env_CurbInlets`: 3 recessed curb-face throat inlets with horizontal iron lips and vertical security bars.
  - `Env_SidewalkSlabsLight` & `Env_SidewalkSlabsDark`: Alternating beveled concrete slabs strictly flush at $Y \approx 0.0$.
  - `Env_CrackedSlabs`: Fractured diagonal slab shards with localized frost heave and tilt.
  - `Env_RoadGutters`: Segmented gutters conforming smoothly to road curvature without z-fighting.
  - `Env_StormDrains`: Cast-iron slotted drain grates in front of curb inlets.
  - `Env_Manholes` & `Env_ManholeCollars`: 4 circular ribbed cast-iron utility manhole assemblies.
  - `Env_UtilityPlates`: 4 rectangular split diamond-plate vault doors embedded flush in sidewalks and street.
  - `Env_AsphaltPatches`: 6 dark cold-patch asphalt repair trenches.
  - `Env_TarSeams`: 14 zigzag bitumen crack-seal bands across the road.
  - `Env_PotholeRims`: Broken asphalt perimeter rims surrounding the pothole craters.
- **Small Layer (`Env_Street_Small`)**:
  - `Env_LaneMarkings`: Chipped, peeling center dashed stripes and weathered crosswalk bars.
  - `Env_RainPuddles`: 5 pothole standing water pools, 9 gutter puddle slicks, and 3 sidewalk hollow pools.
  - `Env_WetLeaves`: 48 clustered damp autumn leaves along curbs and gutters.
  - `Env_CrushedCansSilver` & `Env_CrushedCansRed`: 10 faceted crushed soda cans.
  - `Env_CigaretteButts`: 24 discarded cigarette butts near curbs, grates, and approach walk.
  - `Env_CurbChips`: 40 concrete spall chips and gutter gravel clusters.
- **Procedural Textures (`envStreetTextures.ts`)**:
  - Tileable procedural albedo, roughness, and bump maps generated via seeded buffer functions and planar UV mapping.
  - Supports both standard browser Canvas context and headless Node test environments.
  - GLTF binary export (`subway-call-street.glb`) tested and functional.

---

## 6. Blueprint for Next Session: Step 2: Brick Row Buildings

In the next session, you will build **Step 2 (Brick Row Buildings)** using the same rigorous Divide-and-Conquer methodology:

### A. Stage State Toggle
In `src/three/types.ts`, update `ENV_STAGES`:
```ts
{
  id: 'buildings',
  step: 2,
  label: 'Brick Row Buildings',
  built: true, // Flip from false to true
  summary: '3–4 story brownstones & brick tenements, stoops, recessed windows, cornices, and fire escapes.',
}
```

### B. Module File Structure
Create `src/three/environment/envBuildings.ts` (with matching unit test in `src/three/environment/envBuildings.test.ts`):
- Root group: `Env_BuildingsRoot`
- Sub-groups:
  - `Env_Buildings_Big`: Massing volumes for left and right street blocks.
  - `Env_Buildings_Medium`: Stoops, steps, window recesses, lintels, sills, cornices, and fire escapes.
  - `Env_Buildings_Small`: Window glass tones (few amber lit windows, mostly dark), electrical conduit pipes, meter boxes, downspouts, and water runoff grime.

### C. Geometric Specifications & Coordinates
1. **Left Row ($X \ge +6.8\text{m}$)**:
   - Front facade plane: exactly $X = +6.8\text{m}$.
   - Depth: extends outward to $X = +12.5\text{m}$ or $+14.0\text{m}$.
   - Length: spans $Z \in [-24.0, +24.0\text{m}]$ divided into 4–5 architectural building lots (e.g. widths $8.5\text{m}$ to $11.5\text{m}$).
   - Heights: varying 3–4 stories ($11.5\text{m}$ to $15.5\text{m}$ tall) with stepped roofline parapets.
2. **Right Row ($X \le -6.8\text{m}$)**:
   - Front facade plane: exactly $X = -6.8\text{m}$.
   - Depth: extends outward to $X = -12.5\text{m}$ or $-14.0\text{m}$.
   - Length: spans $Z \in [-24.0, +24.0\text{m}]$.
   - **Crucial Clearance**: Directly opposite the reserved subway cutout ($Z \in [3.6, 9.6]$), the sidewalk width is $1.15\text{m}$ from the cutout back to $X = -6.8$. Ensure stoops in this section do not project excessively into the $1.15\text{m}$ walkway.
3. **Big Layer Breakdown (`Env_Buildings_Big`)**:
   - Facade massing boxes with weathered masonry palettes: dark red oxidized brick (`#542a27`), soot-stained brownstone (`#3d2e26`), and aged charcoal-gray masonry (`#2c323a`).
   - Recessed ground-floor entry alcoves and shopfront shadowboxes.
   - Stepped roofline parapet caps.
4. **Medium Layer Breakdown (`Env_Buildings_Medium`)**:
   - **Brownstone Stoops**: 3–5 angled concrete steps rising from $Y = 0.0$ to $Y \approx 0.8\text{m}$ at building front doors, with flanking masonry cheek walls or simple iron railings.
   - **Window Recesses**: Cutout window bays with protruding stone lintels above and sloped stone sills below.
   - **Cornices**: Projecting stepped roof cornices with dental brackets along building tops.
   - **Fire Escapes**: Low-poly industrial black metal fire escapes with landing platforms, zigzag steps, and drop ladders on 2–3 selected building lots.
5. **Small Layer Breakdown (`Env_Buildings_Small`)**:
   - **Window Glazing**: Dark nocturnal reflective glass panes (`roughness: 0.12, metalness: 0.5`) with 3–4 subtly illuminated warm amber windows (`#f59e0b` emissive hint) suggesting unseen occupants.
   - **Wall Utilities**: Vertical downspouts running from roof to sidewalk gutter, conduit electrical piping, circular basement vent grates, and exterior brass door buzzers.
   - **Facade Grime**: Dark vertical water stain streaks beneath window sills, soot staining under cornices, and torn street posters/stickers on ground-level masonry.

### D. Workshop & Viewport Integration
- Wire `envBuildings` into `EnvironmentWorkshop.tsx` inside `SubwayCall_EnvironmentRoot`.
- Add Camera Presets tailored for architectural inspection (e.g. `Brownstone Stoops`, `Facade Skyline`).
- Ensure `Place Evan` toggle works seamlessly to verify character-to-stoop proportions ($1.8\text{m}$ Evan stands naturally next to doors, steps, and window sills).
- Verify wireframe toggle, Big/Medium/Small layer toggles, and GLB export.

---

## 7. Verification Checklist for the Next Session

Before requesting approval on Step 2, run these commands and checks:
1. `npm test`: All test suites (character, street, shotList, and new buildings tests) must pass.
2. `npm run lint`: `tsc --noEmit` must report zero errors.
3. `compile_applet`: AI Studio build verification must succeed.
4. Dev server check: Verify that `Place Evan` on the sidewalk ($y = 0$) aligns with door heights, stoop steps, and building massing.
5. **Explicit Pause**: State completion of Step 2 in 2–3 simple sentences and wait for the user's review before moving on to Step 3 (Subway Entrance).

---

*Handoff document generated on 2026-12-09. All systems verified and ready for Step 2: Brick Row Buildings.*
