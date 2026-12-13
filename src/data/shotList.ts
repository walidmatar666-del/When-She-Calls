export type ShotAct = 'all' | 'street' | 'first-call' | 'descent';
export type DeckPass = 'original' | 'dof';
export type FilmCutVersion = 'original' | 'beat-timed';
export const DEFAULT_CUT_VERSION: FilmCutVersion = 'original';

export interface ShotVariant {
  id: string;
  label: string;
  src: string;
  notes?: string;
}

export interface ShotEntry {
  id: number;
  code: string;
  title: string;
  act: Exclude<ShotAct, 'all'>;
  actLabel: string;
  startSec: number;
  endSec: number;
  timecode: string;
  durationSec: number;
  cameraFraming: string;
  cameraMove: string;
  action: string;
  expression: string;
  lighting: string;
  audioCue: string;
  referenceImage: string;
  storyboardImage?: string;
  wipStoryboardImage?: string;
  wipVariants?: ShotVariant[];
  dofStoryboardImage?: string;
  dofWipStoryboardImage?: string;
  dofSpec?: string;
}

export interface ReferenceSheet {
  id: string;
  title: string;
  category: string;
  resolutionNote: string;
  description: string;
  src: string;
}

export interface AudioLayer {
  id: string;
  name: string;
  triggerWindow: string;
  synthesisMethod: string;
  role: string;
}

export const ASSET_PATHS = {
  concept:
    '/assets/aistudio/subway_concept_dark_1796632135592_upscayl_3x_ultramix-balanced-4x_46ac2578.jpg',
  turnaround:
    '/assets/aistudio/character_turnaround_sheet_1796633133653_upscayl_3x_ultramix-balanced-4x_297230e2.jpg',
  expressions:
    '/assets/aistudio/character_expression_6panel_1796633895401_upscayl_3x_ultramix-balanced-4x_01bcdd18.jpg',
  setting:
    '/assets/aistudio/street_subway_setting_sheet_1796634396169_upscayl_3x_ultramix-balanced-4x_64595b30.jpg',
  shot0aStoryboard: '/src/assets/accepted_shots/shot_00_no_subway_1796643052033.jpg',
  shot0bStoryboard: '/src/assets/accepted_shots/shot_00b_no_subway_1796643224389.jpg',
  shot1aStoryboard: '/src/assets/accepted_shots/shot_01a_worms_eye_1796641951323.jpg',
  shot1bStoryboard: '/src/assets/accepted_shots/shot_01b_foreshortened_1796642161716.jpg',
  shot1bDofStoryboard: '/src/assets/accepted_shots_dof/shot_1b_dof_foot_1796736881835.jpg',
  shot1cStoryboard: '/src/assets/accepted_shots/shot_1c_passing_forward_1796729493288.jpg',
  shot02Storyboard: '/src/assets/accepted_shots/shot_02_close_ots_1796644281515.jpg',
  shot02DofStoryboard: '/src/assets/accepted_shots_dof/shot_02_dof_ots_v3_1796731159193.jpg',
  shot03Storyboard: '/src/assets/accepted_shots/shot_03_ortho_left_1796645157712.jpg',
  shot04Storyboard: '/src/assets/accepted_shots/shot_04_blocked_34_1796650422560.jpg',
  shot05Storyboard: '/src/assets/accepted_shots/shot_05_onepoint_glance.png',
  shot05DofStoryboard: '/src/assets/accepted_shots_dof/shot_05_dof_glance_1796732212537.jpg',
  shot06Storyboard: '/src/assets/accepted_shots/shot_06_onepoint_far_subway_1796673463271.jpg',
  shot06DofStoryboard: '/src/assets/accepted_shots_dof/shot_06_dof_hesitation_1796732380012.jpg',
  shot07Storyboard: '/src/assets/accepted_shots/shot_07_turn_1796676057883.jpg',
  shot07DofStoryboard: '/src/assets/accepted_shots_dof/shot_07_dof_turn_1796732849827.jpg',
  shot8aStoryboard: '/src/assets/accepted_shots/shot_8a_worms_eye_1796677247314.jpg',
  shot8bStoryboard: '/src/assets/accepted_shots/shot_8b_threshold_1796681276436.jpg',
  shot8cStoryboard: '/src/assets/accepted_shots/shot_8c_deep_wide_1796722948175.jpg',
  shot9aStoryboard: '/src/assets/accepted_shots/shot_9a_upangle_1796724482612.jpg',
  shot9aDofStoryboard: '/src/assets/accepted_shots_dof/shot_9a_dof_dark_1796733016779.jpg',
  shot9bStoryboard: '/src/assets/accepted_shots/shot_9b_clean_1796725269145.jpg',
  shot9cStoryboard: '/src/assets/accepted_shots/shot_9c_flashlight_1796725681541.jpg',
  shot9dStoryboard: '/src/assets/accepted_shots/shot_9d_camera_beam_1796727415714.jpg',
  shot10Storyboard: '/src/assets/accepted_shots/shot_10_descent_1796728240338.jpg',
  shot11Storyboard: '/src/assets/accepted_shots/shot_11_empty_stairs_1796728889025.jpg',
} as const;

export const SHOTS: ShotEntry[] = [
  {
    id: 1,
    code: '0a',
    title: 'Empty Bird’s-Eye Street',
    act: 'street',
    actLabel: 'Street Walk',
    startSec: 0,
    endSec: 6,
    timecode: '0:00 – 0:06',
    durationSec: 6,
    cameraFraming: 'High-Angle Bird’s-Eye Establishing Shot',
    cameraMove: 'Static hold from high above the dark rooftops looking steeply down the empty street',
    action:
      'The street is completely empty in the rain and creeping mist (subway further ahead out of frame). Approaching footsteps begin faintly in the distance.',
    expression: 'None (Empty Street)',
    lighting:
      'Dark decaying rooftops frame the street; lone amber streetlamp casts a tight warm pool over wet puddles and dark trash bags.',
    audioCue:
      'Steady heavy rain hiss, low distant city night drone, faint approaching wet footsteps.',
    referenceImage: ASSET_PATHS.setting,
    storyboardImage: ASSET_PATHS.shot0aStoryboard,
  },
  {
    id: 2,
    code: '0b',
    title: 'Emerging From the Mist',
    act: 'street',
    actLabel: 'Street Walk',
    startSec: 6,
    endSec: 12,
    timecode: '0:06 – 0:12',
    durationSec: 6,
    cameraFraming: 'High-Angle Rooftop Match Cut',
    cameraMove: 'Locked on the exact same rooftop three-quarter framing as Shot 0a',
    action:
      'Evan emerges softly out of the dark mist bank further up the street and walks forward into the warm lamp pool—black hoodie with hood up, dark backpack, blue jeans, hands buried in pockets.',
    expression: 'Weary Neutral',
    lighting:
      'Unchanged dark exposure and mist density; his silhouette gathers gently out of the fog before amber edge light grazes his hood and jeans near the foreground puddle.',
    audioCue:
      'Approaching wet concrete footsteps grow clearer underneath the steady rain.',
    referenceImage: ASSET_PATHS.setting,
    storyboardImage: ASSET_PATHS.shot0bStoryboard,
  },
  {
    id: 3,
    code: '1a',
    title: 'Worm’s-Eye Street Approach',
    act: 'street',
    actLabel: 'Street Walk',
    startSec: 12,
    endSec: 18,
    timecode: '0:12 – 0:18',
    durationSec: 6,
    cameraFraming: 'Worm’s-Eye Medium-Wide',
    cameraMove: 'Low ground-level hold inches above the wet puddle and cracked curb, tilting slightly up',
    action:
      'Evan walks steadily forward through the mist under the lone streetlamp as dark brick buildings loom ominously overhead on both sides.',
    expression: 'Weary Neutral',
    lighting:
      'Dim amber lamp glows behind his shoulder; oil-dark foreground puddle catches raindrop ripples and faint reflections.',
    audioCue:
      'Close rhythmic wet concrete footsteps advancing toward the lens; rain pattering on asphalt.',
    referenceImage: ASSET_PATHS.turnaround,
    storyboardImage: ASSET_PATHS.shot1aStoryboard,
  },
  {
    id: 4,
    code: '1b',
    title: 'Foreshortened Step Over Lens',
    act: 'street',
    actLabel: 'Street Walk',
    startSec: 18,
    endSec: 24,
    timecode: '0:18 – 0:24',
    durationSec: 6,
    cameraFraming: 'Extreme Wide-Angle Worm’s-Eye',
    cameraMove: '18mm wide-angle fixed on pavement as Evan steps directly up to and nearly over the camera',
    action:
      'Evan’s forward leg in blue jeans and worn boot looms huge in the foreground from wide-angle foreshortening as he walks right past the lens.',
    expression: 'Weary Neutral',
    lighting:
      'Steep upward shadows swallow the upper building facades into pitch black while the lamp glows behind his waist.',
    audioCue:
      'Heavy close splash-step directly beside the camera; rain streaks rush past.',
    referenceImage: ASSET_PATHS.turnaround,
    storyboardImage: ASSET_PATHS.shot1bStoryboard,
    dofStoryboardImage: ASSET_PATHS.shot1bDofStoryboard,
    dofSpec:
      '24mm cinematic DOF — Evan’s face and upper body sharp; close foreground boot and towering street facades moderately defocused.',
  },
  {
    id: 5,
    code: '1c',
    title: 'Passing Behind His Back',
    act: 'street',
    actLabel: 'Street Walk',
    startSec: 24,
    endSec: 31,
    timecode: '0:24 – 0:31',
    durationSec: 7,
    cameraFraming: 'Low Rear-Angle Pivot',
    cameraMove: 'Pivots low from pavement level to watch Evan’s back as he continues past the camera',
    action:
      'Evan’s draped black hood and dark backpack move away from the foreground down the shadowy wet street toward the distant subway entrance glowing faintly ahead on the right.',
    expression: 'Weary Neutral (Seen From Behind)',
    lighting:
      'Subtle rim light traces the edge of his hood and backpack straps against the dark rainy street ahead, where a faint pale-teal glow leaks from the distant subway railings on the right curb.',
    audioCue:
      'Wet footsteps transition smoothly into a steady forward walking rhythm.',
    referenceImage: ASSET_PATHS.turnaround,
    storyboardImage: ASSET_PATHS.shot1cStoryboard,
  },
  {
    id: 6,
    code: '02',
    title: 'Over-the-Shoulder Street Walk',
    act: 'street',
    actLabel: 'Street Walk',
    startSec: 31,
    endSec: 42,
    timecode: '0:31 – 0:42',
    durationSec: 11,
    cameraFraming: 'Close Over-the-Shoulder Tracking Shot',
    cameraMove: 'Tracks tightly just behind Evan’s right shoulder at hood and upper-backpack height',
    action:
      'Framed closely past his hood and upper backpack, Evan walks unhurriedly down the wet street as the rusted subway entrance comes into view ahead right.',
    expression: 'Weary Neutral',
    lighting:
      'Distant amber streetlamp fades behind; faint pale-teal glow begins bleeding up from the subway stairwell ahead right.',
    audioCue:
      'Steady wet sidewalk footsteps; subtle low urban night hum.',
    referenceImage: ASSET_PATHS.turnaround,
    storyboardImage: ASSET_PATHS.shot02Storyboard,
    dofStoryboardImage: ASSET_PATHS.shot02DofStoryboard,
    dofSpec:
      '50mm subtle DOF — approaching subway entrance sharp; near foreground hood and distant street softly defocused.',
  },
  {
    id: 7,
    code: '03',
    title: 'Passing the Subway Station',
    act: 'first-call',
    actLabel: 'Street Walk',
    startSec: 42,
    endSec: 52,
    timecode: '0:42 – 0:52',
    durationSec: 10,
    cameraFraming: 'Orthographic Upper-Body Side View',
    cameraMove: 'Flat 90° orthographic side-tracking camera framed from upper thighs/waist upward',
    action:
      'In crisp upper-body profile, Evan walks steadily right-to-left past the rusted subway railings and stairwell opening without stopping.',
    expression: 'Weary Neutral',
    lighting:
      'Sickly pale-teal fluorescent tube inside the dark stairwell flickers softly against his hood and backpack silhouette.',
    audioCue:
      'Steady wet sidewalk footsteps passing the stairwell; faint 60Hz fluorescent hum from the stairs.',
    referenceImage: ASSET_PATHS.turnaround,
    storyboardImage: ASSET_PATHS.shot03Storyboard,
  },
  {
    id: 8,
    code: '04',
    title: 'Walk Past the Station',
    act: 'first-call',
    actLabel: 'Street Walk',
    startSec: 52,
    endSec: 62,
    timecode: '0:52 – 1:02',
    durationSec: 10,
    cameraFraming: '3/4 View Upper-Body Shot',
    cameraMove: 'Deep-focus 3/4 tracking shot ahead of Evan, keeping the glowing subway stairwell behind him on the left and distant streetlamp on the right',
    action:
      'Evan continues walking unhurriedly forward past the entrance with the subway stairwell receding behind his left shoulder and wet curb puddles and amber streetlamp down-street on the right.',
    expression: 'Weary Neutral',
    lighting:
      'Crisp deep focus: subtle pale-teal stairwell glow grazes the left rim of his hood and backpack while the distant amber streetlamp warms the right curb far behind.',
    audioCue:
      'Steady wet sidewalk footsteps under constant night rain.',
    referenceImage: ASSET_PATHS.concept,
    storyboardImage: ASSET_PATHS.shot04Storyboard,
  },
  {
    id: 9,
    code: '05',
    title: 'First Call & Front Glance Left',
    act: 'first-call',
    actLabel: 'First Call',
    startSec: 62,
    endSec: 70,
    timecode: '1:02 – 1:10',
    durationSec: 8,
    cameraFraming: 'One-Point Front Upper-Body Shot',
    cameraMove: 'Straight-on centered one-point tracking lock down the wet street behind Evan from mid-chest upward, freezing when he halts',
    action:
      'A hollow rail scrape and cold stairwell exhale echo mid-stride at 1:03.05; Evan slows to a complete stop at 1:03.55, holds frozen for a beat, slowly drifts both eyes screen-left toward the glowing station, then shrugs into dismissive fatigue and resumes walking.',
    expression: 'Weary Neutral → Slow Guarded Side-Eye → Dismissive Fatigue',
    lighting:
      'Centered one-point street slick with rain reflections; pale-teal stairwell light on the left grazes his hood while amber streetlamps recede on the right.',
    audioCue:
      'Hollow metallic rail scrape + cold tunnel exhale echoes from the left stairwell mid-stride at 1:03.05; footsteps halt at 1:03.55 and resume at 1:08.',
    referenceImage: ASSET_PATHS.expressions,
    storyboardImage: ASSET_PATHS.shot05Storyboard,
    dofStoryboardImage: ASSET_PATHS.shot05DofStoryboard,
    dofSpec:
      '50mm subtle DOF — Evan’s eyes and face razor sharp; receding one-point street, teal subway tube, and amber lamps softly defocused.',
  },
  {
    id: 10,
    code: '06',
    title: 'Walking Away & The Name Call',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 70,
    endSec: 82,
    timecode: '1:10 – 1:22',
    durationSec: 12,
    cameraFraming: 'One-Point Front Upper-Body Tracking Shot',
    cameraMove: 'Pulls slightly wider in the same straight-on one-point perspective as Shot 05, locking still when he halts',
    action:
      'Resumes walking forward away from the station so the glowing subway recedes further back on the left. At 1:15.5 a whispered "Evan..." echoes behind him; he slows to a stop by 1:16.2, freezes for a beat, then his eyes widen and mouth parts in disturbed disbelief.',
    expression: 'Dismissive Fatigue → Tense Hesitation (Wide-Eyed Disbelief)',
    lighting:
      'Wet one-point asphalt reflects receding amber streetlamps on the right while the pale-teal subway glow sits further back on the left.',
    audioCue:
      'Steady footsteps through 1:15.5 when a cavern-echoed breathy whisper "Evan..." drifts up from the left stairwell; footsteps stop dead by 1:16.2.',
    referenceImage: ASSET_PATHS.turnaround,
    storyboardImage: ASSET_PATHS.shot06Storyboard,
    dofStoryboardImage: ASSET_PATHS.shot06DofStoryboard,
    dofSpec:
      '50mm subtle DOF — frozen wide-eyed disbelief sharp on Evan’s face; distant subway entrance and receding amber lamps softened into shallow bokeh.',
  },
  {
    id: 11,
    code: '07',
    title: 'Slow Turn',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 82,
    endSec: 90,
    timecode: '1:22 – 1:30',
    durationSec: 8,
    cameraFraming: 'Slow Push-In Chest-Up Medium',
    cameraMove: 'Arcs slightly while drifting inward as he pivots toward the station',
    action:
      'Holds frozen for 1.5s facing forward in disbelief, slowly turns 180 degrees left toward the subway entrance, then starts walking back down the wet street toward the station.',
    expression: 'Quiet Dread',
    lighting:
      'Pale-teal stairwell glow catches his pale face, hood rim, backpack straps, and hoodie front against the dark wet street behind him.',
    audioCue:
      'Rising low tunnel air drone and faint 60Hz fluorescent ballast hum build steadily beneath two slow return footsteps.',
    referenceImage: ASSET_PATHS.expressions,
    storyboardImage: ASSET_PATHS.shot07Storyboard,
    dofStoryboardImage: ASSET_PATHS.shot07DofStoryboard,
    dofSpec:
      '50mm subtle DOF — sharp on Evan’s turning face at the start, then smoothly racks focus out to the glowing subway entrance before he steps off toward it.',
  },
  {
    id: 12,
    code: '8a',
    title: 'Worm’s-Eye Subway Approach',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 90,
    endSec: 95,
    timecode: '1:30 – 1:35',
    durationSec: 5,
    cameraFraming: 'Worm’s-Eye Low-Angle Foreground',
    cameraMove: 'Locked 64° wide lens inches above wet pavement; glowing subway entrance sits off-center right',
    action:
      'Evan’s blue jeans and worn boots enter huge in the left foreground near the lens, then stride across the wet street, step up the curb, and walk continuously onto the top subway threshold.',
    expression: 'None (Lower Legs Cropped At Entry)',
    lighting:
      'Pale-teal fluorescent glow spills from the right subway opening across wet puddles and illuminates his blue jeans and boots.',
    audioCue:
      'Heavy wet concrete footsteps striding from left foreground across the curb to a stop at the stairwell threshold.',
    referenceImage: ASSET_PATHS.setting,
    storyboardImage: ASSET_PATHS.shot8aStoryboard,
  },
  {
    id: 13,
    code: '8b',
    title: 'Threshold — Locked Wide',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 95,
    endSec: 99,
    timecode: '1:35 – 1:39',
    durationSec: 4,
    cameraFraming: 'Locked Worm’s-Eye Wide (Same Frame as 8a)',
    cameraMove: 'Identical motionless 64° camera position from Shot 8a with subway off-center right',
    action:
      'Continuing seamlessly from his arrival at the end of 8a, Evan pauses centered on the top concrete lip looking down into the glowing stairs.',
    expression: 'Guarded Listening (Distant Silhouette)',
    lighting:
      'Subway tube backlights his figure into a dark silhouette with crisp pale-teal rim light around his hood, shoulders, backpack, and jeans.',
    audioCue:
      'Footsteps halt at the concrete edge; distant fluorescent buzz and low tunnel draft.',
    referenceImage: ASSET_PATHS.setting,
    storyboardImage: ASSET_PATHS.shot8bStoryboard,
  },
  {
    id: 14,
    code: '8c',
    title: 'Looking Up From the Stairs',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 99,
    endSec: 104,
    timecode: '1:39 – 1:44',
    durationSec: 5,
    cameraFraming: 'Wide Low-Angle Deep Stairwell Up-Shot',
    cameraMove: 'Low wide-angle lens pulled deep under the dark stairwell overhang, tilted steeply up past long wet steps and rusted rails toward Evan',
    action:
      'Evan stands as a lone figure at the top threshold peering down into the pitch-black stairwell, frozen above the descent.',
    expression: 'Focused Squint',
    lighting:
      'Off-frame pale-green fluorescent uplight washes the concrete walls and illuminates his face, hood interior, chest, and jeans against the dark rainy street behind him.',
    audioCue:
      'Sharp 60Hz fluorescent hum overhead and hollow stairwell air drone.',
    referenceImage: ASSET_PATHS.setting,
    storyboardImage: ASSET_PATHS.shot8cStoryboard,
  },
  {
    id: 15,
    code: '9a',
    title: 'Threshold Hesitation',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 104,
    endSec: 107,
    timecode: '1:44 – 1:47',
    durationSec: 3,
    cameraFraming: 'Tight Upward Threshold Close-Up',
    cameraMove: 'Steeper upward head-and-shoulders close-up from inside the stairwell looking up under Evan’s hood against the dark street',
    action:
      'Evan freezes at the top step peering down into the abyss, weighing the descent before deciding to reach for his light.',
    expression: 'Frozen Unease',
    lighting:
      'Pale-green fluorescent uplight washes his chin, cheekbones, nose bridge, and hood rim with only dark rainy buildings and night sky behind him.',
    audioCue:
      'Hollow stairwell hum and quiet tense breath underneath the steady rain.',
    referenceImage: ASSET_PATHS.expressions,
    storyboardImage: ASSET_PATHS.shot9aStoryboard,
    dofStoryboardImage: ASSET_PATHS.shot9aDofStoryboard,
    dofSpec:
      '50mm subtle DOF — Evan’s green-lit close-up face and hood rim crisp; dark unlit apartment facades and night mist softened behind him.',
  },
  {
    id: 16,
    code: '9b',
    title: 'Reaching Into Backpack',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 107,
    endSec: 110,
    timecode: '1:47 – 1:50',
    durationSec: 3,
    cameraFraming: 'Macro Rear-3/4 Backpack Side-Pocket Close-Up',
    cameraMove: 'Tight shallow-depth macro framed on the lower backpack side pocket, sleeve cuff, and reaching right hand',
    action:
      'Pulls his right hand out of his hoodie pocket and reaches back into the open dark backpack side pocket.',
    expression: 'None (Hand & Backpack Insert)',
    lighting:
      'Soft out-of-focus pale-green stairwell glow rises from below-right across his sleeve cuff and open pocket against the dark rainy street behind.',
    audioCue:
      'Sharp hoodie fabric brush followed by backpack pocket zipper and cloth rustle.',
    referenceImage: ASSET_PATHS.turnaround,
    storyboardImage: ASSET_PATHS.shot9bStoryboard,
  },
  {
    id: 17,
    code: '9c',
    title: 'Drawing the Flashlight',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 110,
    endSec: 113,
    timecode: '1:50 – 1:53',
    durationSec: 3,
    cameraFraming: 'Macro Rear-3/4 Hand & Flashlight Close-Up',
    cameraMove: 'Matched macro angle from Shot 9b as his hand pulls the dark flashlight clear of the pocket',
    action:
      'Draws the compact, unlit dark gunmetal flashlight cleanly out of the open backpack side pocket.',
    expression: 'None (Hand & Prop Insert)',
    lighting:
      'Soft pale-green stairwell bokeh glow grazes his faceted knuckles, sleeve cuff, and the unlit flashlight barrel.',
    audioCue:
      'Fabric rustle as the flashlight clears the pocket rim.',
    referenceImage: ASSET_PATHS.turnaround,
    storyboardImage: ASSET_PATHS.shot9cStoryboard,
  },
  {
    id: 18,
    code: '9d',
    title: 'Flashlight Beam Into the Stairs',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 113,
    endSec: 117,
    timecode: '1:53 – 1:57',
    durationSec: 4,
    cameraFraming: 'Wide Deep Stairwell Up-Shot (Matched to 8c)',
    cameraMove: 'Same low wide-angle deep stairwell frame as Shot 8c looking steeply up at Evan under the ceiling overhang',
    action:
      'Standing at the top threshold, Evan clicks the flashlight on in his right hand and angles it downward toward the center concrete steps and camera lens, casting a bright warm glare halo.',
    expression: 'Focused Squint',
    lighting:
      'Significantly darkened stairwell walls sink into deep shadow while the warm-white flashlight cone and glare halo flood the center steps toward the lens.',
    audioCue:
      'Crisp metallic flashlight click cuts through the fluorescent hum as the beam sweeps the steps.',
    referenceImage: ASSET_PATHS.setting,
    storyboardImage: ASSET_PATHS.shot9dStoryboard,
  },
  {
    id: 19,
    code: '10',
    title: 'Slow Descent & End Scene',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 117,
    endSec: 125,
    timecode: '1:57 – 2:05',
    durationSec: 8,
    cameraFraming: 'Centered High-Angle Down-the-Stairs POV',
    cameraMove: 'Watches motionless centered just above the top step and rusted railings looking straight down as he descends into the dark',
    action:
      'Evan steps cautiously down the wet concrete stairs one tread at a time with his back to the camera, sweeping the warm-white flashlight beam in his right hand across the damp right wall and lower steps as he disappears downward.',
    expression: 'Frozen Unease (Hidden Under Hood)',
    lighting:
      'Dimmed stairwell overhang sinks into near darkness while his right-hand warm-white flashlight beam sweeps across the damp concrete wall above the pitch-black bottom void and rain falls at the top threshold.',
    audioCue:
      'Slow, deliberate echoing stair footsteps timed to each tread placement beneath the steady rain.',
    referenceImage: ASSET_PATHS.setting,
    storyboardImage: ASSET_PATHS.shot10Storyboard,
  },
  {
    id: 20,
    code: '11',
    title: 'Empty Stairwell — Descended',
    act: 'descent',
    actLabel: 'Name Call & Descent',
    startSec: 125,
    endSec: 137,
    timecode: '2:05 – 2:17',
    durationSec: 12,
    cameraFraming: 'Centered High-Angle Match Cut (Same Frame as 10)',
    cameraMove: 'Locked motionless in the exact same overhead stairwell position from Shot 10',
    action:
      'The stairwell is now completely empty—Evan and his flashlight beam are gone into the dark tunnel below, holding on rain-slick puddles and falling rain before fading to black.',
    expression: 'None (Empty Stairwell)',
    lighting:
      'Dim pale-teal fluorescent tube flickers weakly above the empty wet steps and damp concrete walls while the bottom landing drops into an impenetrable pitch-black void.',
    audioCue:
      'Faint echoing footsteps fade out below; weak 60Hz fluorescent flicker buzz, Synthwave outro, and quiet rain fade to silence by 2:17.',
    referenceImage: ASSET_PATHS.setting,
    storyboardImage: ASSET_PATHS.shot11Storyboard,
  },
];

export const REFERENCE_SHEETS: ReferenceSheet[] = [
  {
    id: 'concept',
    title: 'Approved Dark Concept Keyframe',
    category: 'Lighting & Mood',
    resolutionNote: '4x Upscaled Keyframe',
    description:
      'Establishes the shadow-enveloped street, tight amber lamp falloff, rim-lit black hoodie silhouette, and pale-teal stairwell pull.',
    src: ASSET_PATHS.concept,
  },
  {
    id: 'turnaround',
    title: 'Character Turnaround Sheet',
    category: 'Model Blueprint',
    resolutionNote: 'Front / Side / Back / 3-4 Portrait',
    description:
      'Locks down the flat-shaded proportions, hood overhang, hands-in-pockets pose, blue jeans, worn shoes, and backpack side pocket for the flashlight draw.',
    src: ASSET_PATHS.turnaround,
  },
  {
    id: 'expressions',
    title: 'Extended Facial Expression Sheet',
    category: 'Acting & Morph Targets',
    resolutionNote: '8 Micro-Subtle Beats',
    description:
      'Covers Weary Neutral, Guarded Listening, Dismissive Fatigue, Quiet Exhale, Focused Squint, Tense Hesitation, Subtle Dread, and Frozen Unease.',
    src: ASSET_PATHS.expressions,
  },
  {
    id: 'setting',
    title: 'Street & Subway Setting Sheet',
    category: 'Environment & Angles',
    resolutionNote: '4 Camera Angles',
    description:
      'Defines the empty wide street, head-on rusted subway railings, down-the-stairs black abyss, and cracked curb puddles with ripple rings.',
    src: ASSET_PATHS.setting,
  },
];

export const AUDIO_LAYERS: AudioLayer[] = [
  {
    id: 'rain',
    name: 'Continuous Rain & Wet Asphalt Bed',
    triggerWindow: '0:00 – 2:17',
    synthesisMethod: 'Filtered pink/white noise + randomized droplet impulses (quiet bed)',
    role: 'Grounds the oppressive night atmosphere at a subtle level so footsteps, calls, and score details cut cleanly through.',
  },
  {
    id: 'footsteps',
    name: 'Stride-Synced Wet Footsteps',
    triggerWindow: '0:02 – 2:08',
    synthesisMethod: 'Bandpass noise transients + low concrete thud',
    role: 'Starts faintly in the empty Shot 0a street, swells past the lens in 1b, stops dead at 0:47 and 1:17, then echoes down the stairs at 1:57 before fading out below.',
  },
  {
    id: 'first-call',
    name: 'First Call — Rail Scrape & Exhale',
    triggerWindow: '1:03 – 1:07',
    synthesisMethod: 'Boosted detuned metallic FM resonance + cold tunnel reverb tail (+40%)',
    role: 'Clearer stairwell scrape and draft behind Evan, ambiguous enough for him to dismiss with tired fatigue before walking on.',
  },
  {
    id: 'second-call',
    name: 'Second Call — Whispered "Evan..."',
    triggerWindow: '1:15.5 – 1:18.5',
    synthesisMethod: 'Formant breathy whisper + SpeechSynthesis cavern echo',
    role: 'Unmistakable personal call rising from behind him, forcing the frozen disbelief and slow turn.',
  },
  {
    id: 'props',
    name: 'Fluorescent Buzz, Backpack & Flashlight',
    triggerWindow: '0:52 – 2:17',
    synthesisMethod: '60Hz saw/hum flicker + cloth foley + sharp switch transient',
    role: 'Punctuates the threshold hesitation right before the flashlight beam cuts into the dark, then lingers faintly over the empty stairs.',
  },
  {
    id: 'synthwave-score',
    name: 'Dynamic Film Score — Somber Dark -> Katana Synthwave (Default)',
    triggerWindow: '0:00 – 2:17',
    synthesisMethod: 'Somber 80 BPM darksynth snapping at the 1:53.3 flashlight click into phase-aligned 120 BPM Katana Synthwave',
    role: 'Defaults to Dynamic (Somber until the Shot 9d flashlight click at 1:53.3, driving Synthwave through Shot 10 and fading across Shot 11 to 2:17), with Somber, Synthwave, or Off overrides.',
  },
];

export function filterShotsByAct(shots: ShotEntry[], act: ShotAct): ShotEntry[] {
  if (act === 'all') {
    return shots;
  }
  return shots.filter((shot) => shot.act === act);
}

function formatCutEdgeClock(sec: number): string {
  const whole = Math.floor(sec);
  const frac = Math.round((sec - whole) * 10);
  const base = formatSecondsClock(whole);
  return frac > 0 ? `${base}.${frac}` : base;
}

const BEAT_TIMED_WINDOWS: Record<string, [number, number]> = {
  '0a': [0, 6],
  '0b': [6, 12],
  '1a': [12, 18],
  '1b': [18, 24],
  '1c': [24, 30],
  '02': [30, 42],
  '03': [42, 51],
  '04': [51, 61.5],
  '05': [61.5, 69],
  '06': [69, 81],
  '07': [81, 90],
  '8a': [90, 94.5],
  '8b': [94.5, 99],
  '8c': [99, 103.5],
  '9a': [103.5, 106.5],
  '9b': [106.5, 109.5],
  '9c': [109.5, 112.5],
  '9d': [112.5, 116.5],
  '10': [116.5, 124.5],
  '11': [124.5, 136.5],
};

export const BEAT_TIMED_SHOTS: ShotEntry[] = SHOTS.map((shot) => {
  const win = BEAT_TIMED_WINDOWS[shot.code];
  if (!win) return shot;
  const [startSec, endSec] = win;
  const durationSec = Number((endSec - startSec).toFixed(3));
  return {
    ...shot,
    startSec,
    endSec,
    durationSec,
    timecode: `${formatCutEdgeClock(startSec)} – ${formatCutEdgeClock(endSec)}`,
  };
});

export function getShotsForCutVersion(cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION): ShotEntry[] {
  return cutVersion === 'beat-timed' ? BEAT_TIMED_SHOTS : SHOTS;
}

export function mapTimeBetweenCutVersions(
  timeSec: number,
  fromCut: FilmCutVersion,
  toCut: FilmCutVersion,
): number {
  if (fromCut === toCut) return timeSec;
  const fromShots = getShotsForCutVersion(fromCut);
  const toShots = getShotsForCutVersion(toCut);
  const activeShot = getShotAtTime(fromShots, Math.max(0, timeSec));
  if (!activeShot) return timeSec;
  const targetShot = toShots.find((s) => s.code === activeShot.code);
  if (!targetShot) return timeSec;
  const progress = Math.max(
    0,
    Math.min(1, (timeSec - activeShot.startSec) / Math.max(0.001, activeShot.durationSec)),
  );
  return targetShot.startSec + progress * targetShot.durationSec;
}

export function getTotalRuntimeSec(shots: ShotEntry[]): number {
  return shots.reduce((total, shot) => total + shot.durationSec, 0);
}

export function formatSecondsClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getShotAtTime(shots: ShotEntry[], second: number): ShotEntry | undefined {
  return shots.find((shot) => second >= shot.startSec && second < shot.endSec) ?? shots[shots.length - 1];
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildStandaloneShotListHtml(shots: ShotEntry[] = SHOTS): string {
  const totalSec = getTotalRuntimeSec(shots);
  const firstShot = shots[0];
  const serializedShots = JSON.stringify(
    shots.map((shot) => {
      const originalSrc = shot.storyboardImage ?? shot.wipStoryboardImage ?? shot.referenceImage;
      const dofSrc = shot.dofStoryboardImage ?? shot.dofWipStoryboardImage ?? null;
      return {
        id: shot.id,
        code: shot.code,
        title: shot.title,
        actLabel: shot.actLabel,
        timecode: shot.timecode,
        durationSec: shot.durationSec,
        cameraFraming: shot.cameraFraming,
        cameraMove: shot.cameraMove,
        action: shot.action,
        expression: shot.expression,
        lighting: shot.lighting,
        audioCue: shot.audioCue,
        previewSrc: originalSrc,
        previewStatus: shot.storyboardImage
          ? dofSrc
            ? 'Original Baseline (Deep Focus)'
            : 'Approved Storyboard'
          : shot.wipStoryboardImage
            ? 'In Progress (Current Working Shot)'
            : 'Reference Sheet (Storyboard Pending)',
        dofSrc,
        dofStatus: shot.dofStoryboardImage
          ? 'Cinematic DOF (Approved)'
          : shot.dofWipStoryboardImage
            ? 'Cinematic DOF (WIP Draft)'
            : null,
        dofSpec: shot.dofSpec ?? null,
        wipVariants: shot.wipVariants ?? [],
      };
    })
  ).replaceAll('<', '\\u003c');

  const rows = shots
    .map(
      (shot, index) => `
      <tr data-shot-index="${index}" class="${index === 0 ? 'is-active' : ''}" tabindex="0">
        <td class="mono">${escapeHtml(shot.code)}</td>
        <td class="mono nowrap">${escapeHtml(shot.timecode)} <span class="muted">(${shot.durationSec}s)</span></td>
        <td><strong>${escapeHtml(shot.title)}</strong><br><span class="muted">${escapeHtml(shot.actLabel)}</span></td>
        <td><strong>${escapeHtml(shot.cameraFraming)}</strong><br><span class="muted">${escapeHtml(shot.cameraMove)}</span></td>
        <td>${escapeHtml(shot.action)}<br><span class="expr">Expression: ${escapeHtml(shot.expression)}</span></td>
        <td>${escapeHtml(shot.lighting)}</td>
        <td>${escapeHtml(shot.audioCue)}</td>
      </tr>`
    )
    .join('\n');

  const storyboardFigures = shots
    .map((shot, index) => {
      const dofSrc = shot.dofStoryboardImage ?? shot.dofWipStoryboardImage;
      const baseSrc = shot.storyboardImage ?? shot.wipStoryboardImage;
      const frameSrc = dofSrc ?? baseSrc;
      if (!frameSrc) return '';
      const isWip = (!shot.storyboardImage && Boolean(shot.wipStoryboardImage)) || Boolean(shot.dofWipStoryboardImage);
      const figClasses = [index === 0 ? 'is-active' : '', isWip ? 'is-wip' : '']
        .filter(Boolean)
        .join(' ');
      const caption = shot.dofWipStoryboardImage
        ? `Storyboard ${escapeHtml(shot.code)} (Cinematic DOF WIP) — ${escapeHtml(shot.title)}`
        : shot.dofStoryboardImage
          ? `Storyboard ${escapeHtml(shot.code)} (Cinematic DOF) — ${escapeHtml(shot.title)}`
          : !shot.storyboardImage && shot.wipStoryboardImage
            ? `Storyboard ${escapeHtml(shot.code)} (In Progress) — ${escapeHtml(shot.title)}`
            : `Storyboard ${escapeHtml(shot.code)} — ${escapeHtml(shot.title)}`;
      return `
      <figure data-shot-index="${index}"${figClasses ? ` class="${figClasses}"` : ''}>
        <img src="${escapeHtml(frameSrc)}" alt="${caption}" />
        <figcaption>${caption}</figcaption>
      </figure>`;
    })
    .filter(Boolean)
    .join('\n');

  const initialPreview = firstShot
    ? firstShot.dofStoryboardImage ??
      firstShot.dofWipStoryboardImage ??
      firstShot.storyboardImage ??
      firstShot.wipStoryboardImage ??
      firstShot.referenceImage
    : '';
  const initialPreviewLabel = firstShot?.dofStoryboardImage
    ? 'Cinematic DOF (Approved)'
    : firstShot?.dofWipStoryboardImage
      ? 'Cinematic DOF (WIP Draft)'
      : firstShot?.storyboardImage
        ? 'Approved Storyboard'
        : firstShot?.wipStoryboardImage
          ? 'In Progress (Current Working Shot)'
          : 'Reference Sheet (Storyboard Pending)';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Subway Call — Production Shot List (${formatSecondsClock(totalSec)})</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px 28px 64px;
      background: #050505;
      color: #f4f4f5;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      line-height: 1.55;
    }
    .wrap { max-width: 1280px; margin: 0 auto; }
    header {
      border-bottom: 1px solid #27272a;
      padding-bottom: 20px;
      margin-bottom: 28px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
      flex-wrap: wrap;
    }
    h1 { margin: 0 0 6px; font-size: 30px; letter-spacing: -0.02em; }
    .meta { color: #a1a1aa; font-size: 14px; }
    .mono { font-family: "JetBrains Mono", ui-monospace, monospace; font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    .muted { color: #a1a1aa; font-size: 13px; }
    .expr { display: inline-block; margin-top: 6px; color: #5eead4; font-size: 13px; }
    .deck {
      border: 1px solid #27272a;
      border-radius: 16px;
      background: #0b0d10;
      padding: 22px;
      margin-bottom: 28px;
    }
    .deck-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding-bottom: 16px;
      border-bottom: 1px solid #1f242c;
      margin-bottom: 18px;
    }
    .deck-actions {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .pass-switch {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      border-radius: 10px;
      border: 1px solid #27272a;
      background: #0d0f12;
    }
    .pass-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: #a1a1aa;
      border-radius: 7px;
      padding: 6px 11px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
    }
    .pass-btn:hover { color: #f4f4f5; }
    .pass-btn.is-active { background: #2dd4bf; color: #050505; }
    .nav-controls { display: flex; align-items: center; gap: 8px; }
    .key-hint { color: #a1a1aa; font-size: 12px; margin-right: 6px; }
    .nav-btn {
      appearance: none;
      border: 1px solid #27272a;
      background: #12151a;
      color: #f4f4f5;
      border-radius: 8px;
      height: 36px;
      padding: 0 12px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .nav-btn:hover:not(:disabled) { border-color: #2dd4bf; color: #5eead4; }
    .nav-btn:disabled { opacity: 0.35; cursor: not-allowed; }
    .deck-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 24px;
      align-items: start;
    }
    @media (max-width: 900px) { .deck-grid { grid-template-columns: 1fr; } }
    .deck h2 { margin: 0 0 8px; font-size: 24px; letter-spacing: -0.015em; }
    .deck-action { margin: 0 0 16px; color: #d4d4d8; font-size: 14px; }
    .deck-specs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px 18px;
      border-top: 1px solid #1f242c;
      padding-top: 14px;
      font-size: 13px;
    }
    @media (max-width: 600px) { .deck-specs { grid-template-columns: 1fr; } }
    .spec-label { color: #a1a1aa; font-size: 12px; margin-bottom: 3px; }
    .spec-val { color: #f4f4f5; }
    .spec-expr { color: #5eead4; font-weight: 600; }
    .deck-media {
      border: 1px solid #27272a;
      border-radius: 12px;
      background: #050505;
      padding: 10px;
    }
    .deck-media img {
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-radius: 8px;
      background: #0b0d10;
    }
    .deck-media-caption {
      margin-top: 10px;
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: #a1a1aa;
    }
    .compare-section {
      margin-top: 20px;
      padding-top: 18px;
      border-top: 1px solid #1f242c;
    }
    .compare-section[hidden] { display: none; }
    .compare-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .compare-title {
      font-size: 13px;
      font-weight: 600;
      color: #5eead4;
      letter-spacing: 0.02em;
    }
    .compare-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
    }
    .compare-card {
      appearance: none;
      width: 100%;
      text-align: left;
      padding: 10px;
      border-radius: 12px;
      border: 1px dashed rgba(45, 212, 191, 0.45);
      background: #050505;
      color: #f4f4f5;
      cursor: pointer;
      transition: border-color 0.14s ease, background 0.14s ease;
    }
    .compare-card:hover { border-color: #2dd4bf; background: #0d1117; }
    .compare-card.is-selected {
      border-style: solid;
      border-color: #2dd4bf;
      background: rgba(45, 212, 191, 0.08);
    }
    .compare-card img {
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-radius: 8px;
      background: #0b0d10;
    }
    .compare-card-head {
      margin-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 600;
    }
    .compare-card-note {
      margin-top: 4px;
      font-size: 12px;
      color: #a1a1aa;
      line-height: 1.45;
    }
    table { width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 44px; }
    th {
      text-align: left;
      padding: 12px 14px;
      border-bottom: 1px solid #3f3f46;
      color: #a1a1aa;
      font-weight: 600;
      font-size: 12px;
      letter-spacing: 0.04em;
    }
    td {
      padding: 16px 14px;
      border-bottom: 1px solid #18181b;
      vertical-align: top;
    }
    tbody tr { cursor: pointer; transition: background 0.12s ease; }
    tbody tr:hover td { background: #0d0f12; }
    tbody tr.is-active td { background: rgba(45, 212, 191, 0.1); border-bottom-color: rgba(45, 212, 191, 0.35); }
    tbody tr:focus-visible { outline: 2px solid #2dd4bf; outline-offset: -2px; }
    .sheets {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 20px;
    }
    figure { margin: 0; border: 1px solid #27272a; border-radius: 12px; overflow: hidden; background: #0d0f12; cursor: pointer; }
    figure.is-wip { border-style: dashed; border-color: rgba(45, 212, 191, 0.55); }
    figure.is-active { border-style: solid; border-color: #2dd4bf; }
    figure img { display: block; width: 100%; height: auto; }
    figcaption { padding: 12px 14px; font-size: 13px; color: #d4d4d8; }
    @media print {
      body { background: #fff; color: #111; }
      .deck, .nav-controls, .pass-switch { display: none; }
      .muted { color: #444; }
      .expr { color: #0f766e; }
      th, td { border-color: #d4d4d8; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>Subway Call — Production Shot List</h1>
        <div class="meta">Protagonist: Evan &middot; Style: Procedural Flat-Shaded Low-Poly &middot; Target: 24 fps &middot; Audio: Web Audio (No Subtitles)</div>
      </div>
      <div class="meta mono">${shots.length} Shots &middot; ${formatSecondsClock(totalSec)} (${totalSec}s) &middot; 24 fps</div>
    </header>

    <section class="deck" aria-label="Interactive shot inspector">
      <div class="deck-top">
        <div class="meta mono" id="deck-counter">${firstShot ? `Shot ${escapeHtml(firstShot.code)} (1 of ${shots.length}) · ${escapeHtml(firstShot.timecode)} · ${escapeHtml(firstShot.actLabel)}` : ''}</div>
        <div class="deck-actions">
          <div class="pass-switch" role="group" aria-label="Storyboard lens pass">
            <button type="button" class="pass-btn" id="pass-original">Original Baseline</button>
            <button type="button" class="pass-btn is-active" id="pass-dof">Cinematic DOF</button>
          </div>
          <div class="nav-controls">
            <span class="key-hint mono">← / → Arrow Keys</span>
            <button type="button" class="nav-btn" id="prev-shot" aria-label="Previous shot">← Prev</button>
            <button type="button" class="nav-btn" id="next-shot" aria-label="Next shot">Next →</button>
          </div>
        </div>
      </div>
      <div class="deck-grid">
        <div>
          <h2 id="deck-title">${firstShot ? escapeHtml(firstShot.title) : ''}</h2>
          <p class="deck-action" id="deck-action">${firstShot ? escapeHtml(firstShot.action) : ''}</p>
          <div class="deck-specs">
            <div>
              <div class="spec-label">Camera &amp; Movement</div>
              <div class="spec-val" id="deck-camera">${firstShot ? escapeHtml(firstShot.cameraFraming) : ''}</div>
              <div class="muted" id="deck-move">${firstShot ? escapeHtml(firstShot.cameraMove) : ''}</div>
            </div>
            <div>
              <div class="spec-label">Facial Expression Beat</div>
              <div class="spec-expr" id="deck-expr">${firstShot ? escapeHtml(firstShot.expression) : ''}</div>
            </div>
            <div>
              <div class="spec-label">Lighting &amp; Atmosphere</div>
              <div class="muted" id="deck-light">${firstShot ? escapeHtml(firstShot.lighting) : ''}</div>
            </div>
            <div>
              <div class="spec-label">Web Audio Cue</div>
              <div class="spec-val" id="deck-audio">${firstShot ? escapeHtml(firstShot.audioCue) : ''}</div>
            </div>
          </div>
        </div>
        <div class="deck-media">
          <img id="deck-img" src="${escapeHtml(initialPreview)}" alt="${firstShot ? escapeHtml(firstShot.title) : ''}" referrerpolicy="no-referrer" />
          <div class="deck-media-caption">
            <span id="deck-media-label">${escapeHtml(initialPreviewLabel)}</span>
            <span class="mono" id="deck-media-code">${firstShot ? `#${escapeHtml(firstShot.code)}` : ''}</span>
          </div>
        </div>
      </div>
      <div class="compare-section" id="deck-compare" hidden>
        <div class="compare-header">
          <span class="compare-title" id="deck-compare-title">Compare Versions</span>
          <span class="muted">Click either card to preview in the main viewer above</span>
        </div>
        <div class="compare-grid" id="deck-compare-grid"></div>
      </div>
    </section>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Timecode</th>
          <th>Beat</th>
          <th>Camera</th>
          <th>Action &amp; Expression</th>
          <th>Lighting &amp; Atmosphere</th>
          <th>Web Audio Cue</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>

    ${storyboardFigures ? `<div class="sheets">${storyboardFigures}</div>` : ''}
  </div>

  <script>
    (function () {
      const SHOTS = ${serializedShots};
      let currentIndex = 0;
      let globalPass = 'dof';

      const counterEl = document.getElementById('deck-counter');
      const titleEl = document.getElementById('deck-title');
      const actionEl = document.getElementById('deck-action');
      const cameraEl = document.getElementById('deck-camera');
      const moveEl = document.getElementById('deck-move');
      const exprEl = document.getElementById('deck-expr');
      const lightEl = document.getElementById('deck-light');
      const audioEl = document.getElementById('deck-audio');
      const imgEl = document.getElementById('deck-img');
      const mediaLabelEl = document.getElementById('deck-media-label');
      const mediaCodeEl = document.getElementById('deck-media-code');
      const compareEl = document.getElementById('deck-compare');
      const compareTitleEl = document.getElementById('deck-compare-title');
      const compareGridEl = document.getElementById('deck-compare-grid');
      const passOriginalBtn = document.getElementById('pass-original');
      const passDofBtn = document.getElementById('pass-dof');
      const prevBtn = document.getElementById('prev-shot');
      const nextBtn = document.getElementById('next-shot');
      const rows = Array.from(document.querySelectorAll('tbody tr[data-shot-index]'));
      const figures = Array.from(document.querySelectorAll('figure[data-shot-index]'));
      const selectedVariantByCode = {};
      const perShotPassOverride = {};

      function getEffectivePass(shot) {
        if (!shot.dofSrc) return 'original';
        return perShotPassOverride[shot.code] || globalPass;
      }

      function syncGalleryFigures() {
        figures.forEach(function (fig) {
          const idx = Number(fig.getAttribute('data-shot-index'));
          const shot = SHOTS[idx];
          if (!shot) return;
          const img = fig.querySelector('img');
          const cap = fig.querySelector('figcaption');
          const useDof = globalPass === 'dof' && Boolean(shot.dofSrc);
          const nextSrc = useDof ? shot.dofSrc : shot.previewSrc;
          if (img && nextSrc) img.src = nextSrc;
          if (cap) {
            cap.textContent = useDof
              ? 'Storyboard ' + shot.code + ' (' + (shot.dofStatus || 'Cinematic DOF') + ') — ' + shot.title
              : 'Storyboard ' + shot.code + ' — ' + shot.title;
          }
          fig.classList.toggle('is-active', idx === currentIndex);
        });
      }

      function renderCompare(shot) {
        const variants = Array.isArray(shot.wipVariants) ? shot.wipVariants : [];
        let compareItems = [];
        let activeId = null;

        if (shot.dofSrc) {
          const eff = getEffectivePass(shot);
          activeId = eff;
          compareItems = [
            {
              id: 'original',
              label: 'Original Baseline (Deep Focus)',
              src: shot.previewSrc,
              notes: 'Backed-up non-DOF deep-focus plate preserved from the baseline pass.'
            },
            {
              id: 'dof',
              label: shot.dofStatus || 'Cinematic DOF (35–50mm)',
              src: shot.dofSrc,
              notes: shot.dofSpec || 'Subtle 35mm–50mm optical depth of field.'
            }
          ];
        } else if (variants.length >= 2) {
          compareItems = variants;
          activeId = selectedVariantByCode[shot.code] || variants[0].id;
        }

        if (compareItems.length < 2) {
          compareEl.hidden = true;
          compareGridEl.replaceChildren();
          return;
        }

        compareEl.hidden = false;
        compareTitleEl.textContent = 'Compare Versions — Shot ' + shot.code;
        compareGridEl.replaceChildren();

        compareItems.forEach(function (item) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'compare-card' + (item.id === activeId ? ' is-selected' : '');
          const img = document.createElement('img');
          img.src = item.src;
          img.alt = 'Shot ' + shot.code + ' — ' + item.label;
          img.referrerPolicy = 'no-referrer';
          const head = document.createElement('div');
          head.className = 'compare-card-head';
          const titleSpan = document.createElement('span');
          titleSpan.textContent = item.label;
          const badgeSpan = document.createElement('span');
          badgeSpan.className = 'mono';
          badgeSpan.style.color = item.id === activeId ? '#5eead4' : '#a1a1aa';
          badgeSpan.style.fontSize = '11px';
          badgeSpan.textContent = item.id === activeId ? 'ACTIVE' : 'SELECT';
          head.appendChild(titleSpan);
          head.appendChild(badgeSpan);
          btn.appendChild(img);
          btn.appendChild(head);
          if (item.notes) {
            const noteEl = document.createElement('div');
            noteEl.className = 'compare-card-note';
            noteEl.textContent = item.notes;
            btn.appendChild(noteEl);
          }
          btn.addEventListener('click', function () {
            if (shot.dofSrc) {
              perShotPassOverride[shot.code] = item.id;
            } else {
              selectedVariantByCode[shot.code] = item.id;
            }
            renderShot(currentIndex, false);
          });
          compareGridEl.appendChild(btn);
        });
      }

      function renderShot(nextIndex, scrollRow) {
        if (!SHOTS.length) return;
        currentIndex = Math.max(0, Math.min(nextIndex, SHOTS.length - 1));
        const shot = SHOTS[currentIndex];
        const variants = Array.isArray(shot.wipVariants) ? shot.wipVariants : [];
        const activeVariant = variants.length >= 2
          ? (variants.find(function (v) { return v.id === selectedVariantByCode[shot.code]; }) || variants[0])
          : null;
        const effPass = getEffectivePass(shot);
        const useDof = effPass === 'dof' && Boolean(shot.dofSrc);

        passOriginalBtn.classList.toggle('is-active', globalPass === 'original');
        passDofBtn.classList.toggle('is-active', globalPass === 'dof');

        counterEl.textContent = 'Shot ' + shot.code + ' (' + (currentIndex + 1) + ' of ' + SHOTS.length + ') · ' + shot.timecode + ' · ' + shot.actLabel + (shot.dofSrc ? ' · DOF Available' : '');
        titleEl.textContent = shot.title;
        actionEl.textContent = shot.action;
        cameraEl.textContent = shot.cameraFraming;
        moveEl.textContent = shot.cameraMove;
        exprEl.textContent = shot.expression;
        lightEl.textContent = shot.lighting;
        audioEl.textContent = shot.audioCue;
        imgEl.src = useDof ? shot.dofSrc : (activeVariant ? activeVariant.src : shot.previewSrc);
        imgEl.alt = 'Shot ' + shot.code + ': ' + shot.title + (useDof ? ' (Cinematic DOF)' : (activeVariant ? ' (' + activeVariant.label + ')' : ''));
        mediaLabelEl.textContent = useDof ? (shot.dofStatus || 'Cinematic DOF') : (activeVariant ? activeVariant.label : shot.previewStatus);
        mediaCodeEl.textContent = '#' + shot.code;
        prevBtn.disabled = currentIndex === 0;
        nextBtn.disabled = currentIndex === SHOTS.length - 1;
        renderCompare(shot);

        rows.forEach(function (row, idx) {
          row.classList.toggle('is-active', idx === currentIndex);
        });
        syncGalleryFigures();

        if (scrollRow && rows[currentIndex]) {
          rows[currentIndex].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }

      passOriginalBtn.addEventListener('click', function () {
        globalPass = 'original';
        Object.keys(perShotPassOverride).forEach(function (k) { delete perShotPassOverride[k]; });
        renderShot(currentIndex, false);
      });
      passDofBtn.addEventListener('click', function () {
        globalPass = 'dof';
        Object.keys(perShotPassOverride).forEach(function (k) { delete perShotPassOverride[k]; });
        renderShot(currentIndex, false);
      });

      prevBtn.addEventListener('click', function () { renderShot(currentIndex - 1, false); });
      nextBtn.addEventListener('click', function () { renderShot(currentIndex + 1, false); });

      rows.forEach(function (row) {
        row.addEventListener('click', function () {
          renderShot(Number(row.getAttribute('data-shot-index')), false);
        });
        row.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            renderShot(Number(row.getAttribute('data-shot-index')), false);
          }
        });
      });

      figures.forEach(function (fig) {
        fig.addEventListener('click', function () {
          renderShot(Number(fig.getAttribute('data-shot-index')), true);
        });
      });

      window.addEventListener('keydown', function (event) {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const tag = event.target && event.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          renderShot(currentIndex - 1, true);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          renderShot(currentIndex + 1, true);
        }
      });

      renderShot(0, false);
    })();
  </script>
</body>
</html>`;
}
