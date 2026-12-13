import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createEvanCharacterRig } from '../character';
import { roadSurfaceY } from '../environment/envStreetDetails';
import { ENV_STREET_BOUNDS } from '../types';
import { buildAudioAutomationTimeline } from '../../audio/offlineAudioRenderer';
import {
  computeExportFrameCount,
  computeFrameDurationUs,
  computeFrameTimestampUs,
  EXPORT_FPS,
  EXPORT_HEIGHT,
  EXPORT_WIDTH,
} from './mp4Exporter';
import {
  BUILT_SHOT_CODES,
  DEFAULT_FILM_BRIGHTNESS_PCT,
  FILM_ASPECT_RATIO,
  WIDE_SEQUENCE_FOV,
  collectEventCuesForStep,
  collectFootstepCuesForStep,
  collectFootstepCuesInRange,
  computeShotTopGroundZ,
  evaluateFilmAtTime,
  getAllTimelineAudioCues,
  getMaxBuiltEndSec,
  isShotBuilt,
} from './shotDirector';
import {
  computeVelocityTimeScale,
  shouldResetVelocityHistory,
} from './velocityMotionBlur';

test('Shot Director: all 20 shots (0a..11) are active at 21:9 spanning 137s runtime', () => {
  assert.ok(Math.abs(FILM_ASPECT_RATIO - 21 / 9) < 1e-6);
  assert.deepEqual(
    [...BUILT_SHOT_CODES],
    [
      '0a',
      '0b',
      '1a',
      '1b',
      '1c',
      '02',
      '03',
      '04',
      '05',
      '06',
      '07',
      '8a',
      '8b',
      '8c',
      '9a',
      '9b',
      '9c',
      '9d',
      '10',
      '11',
    ],
  );
  for (const code of BUILT_SHOT_CODES) {
    assert.equal(isShotBuilt(code), true, `Expected Shot ${code} to be built`);
  }
  assert.equal(getMaxBuiltEndSec(), 137);

  // Ground mist is restricted strictly to Shots 0a and 0b
  assert.equal(evaluateFilmAtTime(3).weather.mistVisible, true);
  assert.equal(evaluateFilmAtTime(9).weather.mistVisible, true);
  for (const t of [15, 21, 27, 36, 47, 57, 66, 76, 86, 92, 97, 101, 105.5, 108.5, 111.5, 115, 121, 128]) {
    assert.equal(evaluateFilmAtTime(t).weather.mistVisible, false, `Expected mist hidden at t=${t}s`);
  }
});

test('Shot 0a: 6s empty rooftop framing hides Evan and keeps subway entrance out of frame', () => {
  const evalStart = evaluateFilmAtTime(0);
  const evalMid = evaluateFilmAtTime(3);
  const evalEnd = evaluateFilmAtTime(5.99);

  assert.equal(evalStart.shot.code, '0a');
  assert.equal(evalMid.shot.code, '0a');
  assert.equal(evalEnd.shot.code, '0a');

  assert.equal(evalStart.evan.visible, false);
  assert.equal(evalMid.evan.visible, false);
  assert.equal(evalMid.weather.rainVisible, true);
  assert.equal(evalMid.weather.mistVisible, true);
  assert.equal(evalMid.weather.ripplesVisible, true);

  // Subway glow suppressed in 0a so no teal light leaks into empty street
  assert.equal(evalMid.lighting.subwayGlowMultiplier, 0);

  // Rooftop three-quarter canyon angle (~47 deg pitch, well below the old 67 deg ground-staring angle)
  const dx = evalMid.camera.target[0] - evalMid.camera.position[0];
  const dy = evalMid.camera.position[1] - evalMid.camera.target[1];
  const dz = evalMid.camera.target[2] - evalMid.camera.position[2];
  const pitchDeg = (Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI;
  assert.ok(evalMid.camera.position[1] > 11, 'Camera should sit at rooftop height above brownstone roofs');
  assert.ok(pitchDeg >= 42 && pitchDeg <= 52, `Expected rooftop pitch 42..52 deg, got ${pitchDeg.toFixed(1)}`);

  const topGroundZ = computeShotTopGroundZ(evalMid.camera);
  assert.ok(
    topGroundZ < ENV_STREET_BOUNDS.subwayCutout.minZ,
    `Top frustum ray (${topGroundZ.toFixed(2)}) must stay south of subway cutout (${ENV_STREET_BOUNDS.subwayCutout.minZ})`,
  );

  // Verify every subway cutout corner projects above the top viewport edge & hero streetlamp sits cleanly in frame
  const cam = new THREE.PerspectiveCamera(
    evalMid.camera.fov,
    FILM_ASPECT_RATIO,
    evalMid.camera.near,
    evalMid.camera.far,
  );
  cam.position.set(...evalMid.camera.position);
  cam.lookAt(...evalMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const { minX, maxX, minZ } = ENV_STREET_BOUNDS.subwayCutout;
  for (const sx of [minX, maxX]) {
    for (const sy of [0, 1.15]) {
      const p = new THREE.Vector3(sx, sy, minZ).project(cam);
      assert.ok(p.y > 1.0, `Subway edge (${sx}, ${sy}, ${minZ}) projected inside frame: y=${p.y.toFixed(3)}`);
    }
  }

  const lampHead = new THREE.Vector3(2.86, 3.92, -5.2).project(cam);
  const lampBase = new THREE.Vector3(3.72, 0.0, -5.2).project(cam);
  assert.ok(lampHead.x < 0 && lampHead.x > -0.75, 'Hero lamp should sit in left-of-center quadrant');
  assert.ok(lampHead.y < 0.95 && lampBase.y > -0.2, 'Hero lamp pole and head must fit inside frame');
  const lampHeightPct = ((lampHead.y - lampBase.y) / 2) * 100;
  assert.ok(lampHeightPct >= 22, `Hero lamp should read clearly (>=22% height), got ${lampHeightPct.toFixed(1)}%`);
});

test('Shot 0b: exact match-cut camera onto 0a while Evan fades slowly out of mist to amber puddle in 6s', () => {
  const eval0aEnd = evaluateFilmAtTime(5.99);
  const eval0bStart = evaluateFilmAtTime(6.0);
  const eval0bHold = evaluateFilmAtTime(6.4);
  const eval0bEarly = evaluateFilmAtTime(7.2);
  const eval0bHalfFade = evaluateFilmAtTime(8.15);
  const eval0bMid = evaluateFilmAtTime(9.0);
  const eval0bSolid = evaluateFilmAtTime(9.9);
  const eval0bEnd = evaluateFilmAtTime(11.99);

  assert.equal(eval0bStart.shot.code, '0b');
  assert.equal(eval0bMid.shot.code, '0b');
  assert.equal(eval0bEnd.shot.code, '0b');
  assert.equal(eval0bMid.shot.durationSec, 6);

  // Locked match cut: zero camera position, target, or FOV delta across 0a -> 0b
  assert.deepEqual(eval0bStart.camera, eval0aEnd.camera);
  assert.deepEqual(eval0bEnd.camera, eval0aEnd.camera);
  assert.equal(eval0bMid.lighting.subwayGlowMultiplier, 0);

  // Smooth mist emergence: holds hidden at 0.0..0.4s, eases slowly over 3.5s, solid beside lamp at 3.9s
  assert.equal(eval0aEnd.evan.opacity, 0);
  assert.equal(eval0bStart.evan.opacity, 0);
  assert.equal(eval0bHold.evan.opacity, 0);
  assert.ok(
    eval0bEarly.evan.opacity > 0 && eval0bEarly.evan.opacity < 0.25,
    `Evan should remain barely visible in mist at 1.2s, got ${eval0bEarly.evan.opacity.toFixed(3)}`,
  );
  assert.ok(
    Math.abs(eval0bHalfFade.evan.opacity - 0.5) < 1e-6,
    `Expected midpoint opacity 0.5 at 2.15s, got ${eval0bHalfFade.evan.opacity}`,
  );
  assert.ok(
    eval0bMid.evan.opacity > 0.8 && eval0bMid.evan.opacity < 0.95,
    `Evan should be ~89% emerged approaching the lamp at 3.0s, got ${eval0bMid.evan.opacity.toFixed(3)}`,
  );
  assert.equal(eval0bSolid.evan.opacity, 1);
  assert.equal(eval0bEnd.evan.opacity, 1);

  // Evan visible in pockets-walk + weary-neutral facing camera (-Z -> Math.PI)
  assert.equal(eval0bStart.evan.visible, true);
  assert.equal(eval0bMid.evan.pose, 'pockets-walk');
  assert.equal(eval0bMid.evan.expression, 'weary-neutral');
  assert.equal(eval0bMid.evan.animated, true);
  assert.equal(eval0bMid.evan.rotationY, Math.PI);

  // Center roadbed path moving forward (-Z) from deep behind the northern mist wall (z = +0.6)
  // to the northern edge of the warm amber foreground puddle (z = -7.2)
  assert.ok(Math.abs(eval0bMid.evan.position[0]) < 0.25, 'Evan walks down center roadbed');
  assert.ok(eval0bStart.evan.position[2] >= 0.4, 'Evan starts deep behind upper mist wall');
  assert.ok(
    eval0bEnd.evan.position[2] <= -7.0 && eval0bEnd.evan.position[2] >= -7.4,
    `Evan reaches edge of amber puddle by end of 0b, got z=${eval0bEnd.evan.position[2].toFixed(2)}`,
  );
  assert.ok(
    eval0bStart.evan.position[2] > eval0bMid.evan.position[2] &&
      eval0bMid.evan.position[2] > eval0bEnd.evan.position[2],
    'Evan advances forward (-Z toward camera) across Shot 0b',
  );

  // Rig shadow suppression while inside mist (< 0.85 opacity) and restoration once emerged
  const evanRig = createEvanCharacterRig();
  try {
    evanRig.setOpacity(0.4);
    assert.equal(
      evanRig.skinnedMeshes.every((m) => m.castShadow === false),
      true,
      'Evan meshes must not cast dark shadows while faded inside mist',
    );
    evanRig.setOpacity(0.9);
    assert.equal(
      evanRig.skinnedMeshes.some((m) => m.castShadow === true),
      true,
      'Evan meshes must restore shadow casting once emerged from mist',
    );
  } finally {
    evanRig.dispose();
  }

  // Evan occupies >= 10% of viewport height mid-shot so he matches storyboard readability
  const cam = new THREE.PerspectiveCamera(
    eval0bMid.camera.fov,
    FILM_ASPECT_RATIO,
    eval0bMid.camera.near,
    eval0bMid.camera.far,
  );
  cam.position.set(...eval0bMid.camera.position);
  cam.lookAt(...eval0bMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const [ex, ey, ez] = eval0bMid.evan.position;
  const feet = new THREE.Vector3(ex, ey, ez).project(cam);
  const head = new THREE.Vector3(ex, ey + 1.78, ez).project(cam);
  const evanHeightPct = ((head.y - feet.y) / 2) * 100;
  assert.ok(evanHeightPct >= 10, `Expected Evan >=10% screen height, got ${evanHeightPct.toFixed(1)}%`);
  assert.ok(feet.y > -0.8 && head.y < 0.85, 'Evan stays comfortably framed in Shot 0b');

  // Grounded flush onto roadSurfaceY(x, z)
  for (const sample of [eval0bStart, eval0bMid, eval0bEnd]) {
    const [x, y, z] = sample.evan.position;
    assert.ok(
      Math.abs(y - roadSurfaceY(x, z)) < 1e-6,
      `Evan Y (${y}) must equal roadSurfaceY(${x}, ${z})`,
    );
  }
});

test('Shot 1a: worm’s-eye camera inches above puddle frames Evan walking forward under hero lamp and looming buildings', () => {
  const eval0bEnd = evaluateFilmAtTime(11.99);
  const eval1aStart = evaluateFilmAtTime(12.0);
  const eval1aMid = evaluateFilmAtTime(15.0);
  const eval1aEnd = evaluateFilmAtTime(17.99);

  assert.equal(eval1aStart.shot.code, '1a');
  assert.equal(eval1aMid.shot.code, '1a');
  assert.equal(eval1aEnd.shot.code, '1a');
  assert.equal(eval1aMid.shot.durationSec, 6);

  // Low ground-level worm's-eye camera locked to 54° wide angle while gliding smoothly into 1b
  assert.ok(eval1aMid.camera.position[1] > 0.15 && eval1aMid.camera.position[1] < 0.35);
  assert.ok(eval1aMid.camera.target[1] > eval1aMid.camera.position[1]);
  assert.equal(eval1aStart.camera.fov, WIDE_SEQUENCE_FOV);
  assert.equal(eval1aMid.camera.fov, WIDE_SEQUENCE_FOV);
  assert.equal(eval1aEnd.camera.fov, WIDE_SEQUENCE_FOV);
  assert.equal(eval1aMid.lighting.subwayGlowMultiplier, 0);

  // Seamless spatial & walk-phase continuity across 0b -> 1a
  assert.ok(
    Math.abs(eval1aStart.evan.position[2] - eval0bEnd.evan.position[2]) < 0.05,
    'Shot 1a starts seamlessly where Shot 0b ends',
  );
  assert.ok(
    Math.abs(eval1aStart.evan.poseTimeSec - eval0bEnd.evan.poseTimeSec) < 0.02,
    'Shot 1a poseTimeSec continues seamlessly from Shot 0b',
  );
  assert.equal(eval1aStart.evan.opacity, 1);
  assert.equal(eval1aMid.evan.opacity, 1);
  assert.equal(eval1aMid.evan.pose, 'pockets-walk');
  assert.equal(eval1aMid.evan.expression, 'weary-neutral');
  assert.equal(eval1aMid.evan.animated, true);
  assert.ok(eval1aEnd.evan.position[2] <= -12.1 && eval1aEnd.evan.position[2] >= -12.5);

  for (const sample of [eval1aStart, eval1aMid, eval1aEnd]) {
    const [x, y, z] = sample.evan.position;
    assert.ok(Math.abs(y - roadSurfaceY(x, z)) < 1e-6);
  }

  // Verify puddle in lower foreground, hero lamp behind Evan's right shoulder, and Evan scaling up
  const cam = new THREE.PerspectiveCamera(
    eval1aMid.camera.fov,
    FILM_ASPECT_RATIO,
    eval1aMid.camera.near,
    eval1aMid.camera.far,
  );
  cam.position.set(...eval1aMid.camera.position);
  cam.lookAt(...eval1aMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const puddle = new THREE.Vector3(-1.15, roadSurfaceY(-1.15, -14.8), -14.8).project(cam);
  assert.ok(puddle.y < -0.25 && puddle.y > -1.0, `Foreground puddle should sit in lower frame, got y=${puddle.y.toFixed(2)}`);

  const lampHead = new THREE.Vector3(2.86, 4.3, -5.2).project(cam);
  assert.ok(lampHead.x < 0 && lampHead.x > -0.6, `Hero lamp should sit left behind shoulder, got x=${lampHead.x.toFixed(2)}`);
  assert.ok(lampHead.y > 0.1 && lampHead.y < 0.9, `Hero lamp head should frame inside upper half, got y=${lampHead.y.toFixed(2)}`);

  const projectHeightPct = (pos: [number, number, number]) => {
    const feet = new THREE.Vector3(pos[0], pos[1], pos[2]).project(cam);
    const head = new THREE.Vector3(pos[0], pos[1] + 1.78, pos[2]).project(cam);
    return ((head.y - feet.y) / 2) * 100;
  };
  const hStart = projectHeightPct(eval1aStart.evan.position);
  const hMid = projectHeightPct(eval1aMid.evan.position);
  const hEnd = projectHeightPct(eval1aEnd.evan.position);
  assert.ok(hStart >= 15 && hMid >= 21 && hEnd >= 32 && hEnd <= 60, `Unexpected heights: ${hStart.toFixed(1)}/${hMid.toFixed(1)}/${hEnd.toFixed(1)}`);
});

test('Shot 1b: glides seamlessly from 1a on locked 54° wide lens and sweeps past lens into 1c', () => {
  const eval1aEnd = evaluateFilmAtTime(17.99);
  const eval1bStart = evaluateFilmAtTime(18.0);
  const eval1bMid = evaluateFilmAtTime(21.0);
  const eval1bEnd = evaluateFilmAtTime(23.99);

  assert.equal(eval1bStart.shot.code, '1b');
  assert.equal(eval1bMid.shot.code, '1b');
  assert.equal(eval1bEnd.shot.code, '1b');
  assert.equal(eval1bMid.shot.durationSec, 6);

  // Seamless optical handoff from 1a -> 1b (position, target, locked 54° FOV match at 18.0s)
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(eval1bStart.camera.position[i] - eval1aEnd.camera.position[i]) < 0.02);
    assert.ok(Math.abs(eval1bStart.camera.target[i] - eval1aEnd.camera.target[i]) < 0.03);
  }
  assert.equal(eval1bStart.camera.fov, WIDE_SEQUENCE_FOV);
  assert.equal(eval1bMid.camera.fov, WIDE_SEQUENCE_FOV);
  assert.equal(eval1bEnd.camera.fov, WIDE_SEQUENCE_FOV);
  assert.ok(eval1bMid.camera.near <= 0.1);
  assert.ok(eval1bMid.camera.position[1] > 0.1 && eval1bMid.camera.position[1] < 0.25);
  assert.ok(eval1bMid.camera.target[1] > eval1bMid.camera.position[1]);
  assert.equal(eval1bMid.lighting.subwayGlowMultiplier, 0);

  // Leg-sweep exit tilts/tracks into Evan's passing stride at end of 1b
  assert.ok(eval1bEnd.camera.target[1] < eval1bMid.camera.target[1]);

  // Seamless spatial & walk-phase continuity across 1a -> 1b and grounded 0.85 m/s stride past lens
  assert.ok(
    Math.abs(eval1bStart.evan.position[2] - eval1aEnd.evan.position[2]) < 0.05,
    'Shot 1b starts seamlessly where Shot 1a ends',
  );
  assert.ok(
    Math.abs(eval1bStart.evan.poseTimeSec - eval1aEnd.evan.poseTimeSec) < 0.02,
    'Shot 1b poseTimeSec continues seamlessly from Shot 1a',
  );
  assert.ok(eval1bEnd.evan.position[2] <= -17.2 && eval1bEnd.evan.position[2] >= -17.5);
  assert.equal(eval1bMid.evan.pose, 'pockets-walk');
  assert.equal(eval1bMid.evan.expression, 'weary-neutral');
  assert.equal(eval1bMid.evan.animated, true);

  for (const sample of [eval1bStart, eval1bMid, eval1bEnd]) {
    const [x, y, z] = sample.evan.position;
    assert.ok(Math.abs(y - roadSurfaceY(x, z)) < 1e-6);
  }

  const cam = new THREE.PerspectiveCamera(
    eval1bMid.camera.fov,
    FILM_ASPECT_RATIO,
    eval1bMid.camera.near,
    eval1bMid.camera.far,
  );
  cam.position.set(...eval1bMid.camera.position);
  cam.lookAt(...eval1bMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  // Mid-shot hero framing: foreground puddle in lower right/center, hero lamp behind left hip, Evan full-body inside frame
  const puddle = new THREE.Vector3(-1.15, roadSurfaceY(-1.15, -14.8), -14.8).project(cam);
  assert.ok(puddle.y < -0.25 && puddle.y > -1.0, `Foreground puddle should sit in lower frame, got y=${puddle.y.toFixed(2)}`);

  const lampHead = new THREE.Vector3(2.86, 4.3, -5.2).project(cam);
  assert.ok(lampHead.x < 0 && lampHead.x > -0.8, `Hero lamp should sit left behind hip, got x=${lampHead.x.toFixed(2)}`);

  const [ex, ey, ez] = eval1bMid.evan.position;
  const feet = new THREE.Vector3(ex, ey, ez).project(cam);
  const head = new THREE.Vector3(ex, ey + 1.78, ez).project(cam);
  assert.ok(head.y < 0.92 && feet.y > -0.85, `Evan should stay framed head-to-boot mid-shot: feet=${feet.y.toFixed(2)}, head=${head.y.toFixed(2)}`);
});

test('Shot 1c: low rear pivot watches Evan walk toward the distant teal subway ahead on the right', () => {
  const eval1bEnd = evaluateFilmAtTime(23.99);
  const eval1cStart = evaluateFilmAtTime(24.0);
  const eval1cMid = evaluateFilmAtTime(27.5);
  const eval1cEnd = evaluateFilmAtTime(30.99);

  assert.equal(eval1cStart.shot.code, '1c');
  assert.equal(eval1cMid.shot.code, '1c');
  assert.equal(eval1cEnd.shot.code, '1c');
  assert.equal(eval1cMid.shot.durationSec, 7);

  // Continuous walk phase, center-road X, and seamless Z position across 1b -> 1c
  assert.ok(
    Math.abs(eval1cStart.evan.poseTimeSec - eval1bEnd.evan.poseTimeSec) < 0.02,
    'Shot 1c poseTimeSec continues seamlessly from Shot 1b',
  );
  assert.equal(eval1cStart.evan.position[0], eval1bEnd.evan.position[0]);
  assert.equal(eval1cMid.evan.position[0], -0.05);
  assert.equal(eval1cEnd.evan.position[0], -0.05);
  assert.ok(
    Math.abs(eval1cStart.evan.position[2] - eval1bEnd.evan.position[2]) < 0.05,
    'Shot 1c starts seamlessly at -17.4m where Shot 1b ends',
  );
  assert.equal(eval1cMid.evan.rotationY, 0);
  assert.equal(eval1cMid.evan.pose, 'pockets-walk');
  assert.ok(eval1cEnd.evan.position[2] > eval1cStart.evan.position[2], 'Evan walks away down the street (+Z)');

  // Pivots upward from low pavement height on the same locked 54° wide lens and fades subway glow in
  assert.equal(eval1cStart.camera.fov, WIDE_SEQUENCE_FOV);
  assert.equal(eval1cMid.camera.fov, WIDE_SEQUENCE_FOV);
  assert.equal(eval1cEnd.camera.fov, WIDE_SEQUENCE_FOV);
  assert.ok(eval1cStart.camera.position[1] < 0.45);
  assert.ok(eval1cMid.camera.position[1] > 0.95);
  assert.equal(eval1cStart.lighting.subwayGlowMultiplier, 0);
  assert.ok(eval1cMid.lighting.subwayGlowMultiplier > 0.25);

  for (const sample of [eval1cStart, eval1cMid, eval1cEnd]) {
    const [x, y, z] = sample.evan.position;
    assert.ok(Math.abs(y - roadSurfaceY(x, z)) < 1e-6);
  }

  // Storyboard framing check: Evan on left third, foreground puddle below right, lamps left, subway ahead right
  const cam = new THREE.PerspectiveCamera(
    eval1cMid.camera.fov,
    FILM_ASPECT_RATIO,
    eval1cMid.camera.near,
    eval1cMid.camera.far,
  );
  cam.position.set(...eval1cMid.camera.position);
  cam.lookAt(...eval1cMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const evanProj = new THREE.Vector3(...eval1cMid.evan.position).project(cam);
  assert.ok(evanProj.x < -0.08 && evanProj.x > -0.65, `Evan should sit on left third, got x=${evanProj.x.toFixed(2)}`);

  const subwayProj = new THREE.Vector3(-4.82, 0.4, 3.6).project(cam);
  assert.ok(subwayProj.x > 0.1 && subwayProj.x < 0.85, `Subway should glow ahead on right, got x=${subwayProj.x.toFixed(2)}`);

  const lampProj = new THREE.Vector3(3.72, 3.6, -5.2).project(cam);
  assert.ok(lampProj.x < -0.1, `Streetlamp should sit on left, got x=${lampProj.x.toFixed(2)}`);

  const puddleProj = new THREE.Vector3(-1.15, roadSurfaceY(-1.15, -14.8), -14.8).project(cam);
  assert.ok(puddleProj.y < -0.25 && puddleProj.y > -1.0, `Foreground puddle should anchor lower frame, got y=${puddleProj.y.toFixed(2)}`);
});

test('Shot 02: hard cut to close OTS right-shoulder tracking with subtle hood DOF and center-road approach to +0.50m', () => {
  const eval1cEnd = evaluateFilmAtTime(30.99);
  const eval02Start = evaluateFilmAtTime(31.0);
  const eval02Mid = evaluateFilmAtTime(36.5);
  const eval02Late = evaluateFilmAtTime(40.5);
  const eval02End = evaluateFilmAtTime(41.99);

  assert.equal(eval02Start.shot.code, '02');
  assert.equal(eval02Mid.shot.code, '02');
  assert.equal(eval02End.shot.code, '02');
  assert.equal(eval02Mid.shot.durationSec, 11);

  // Hard cut in camera framing at 31.0s while keeping Evan continuous on center road (-11.45m -> +0.50m)
  assert.ok(Math.abs(eval02Start.camera.position[2] - eval1cEnd.camera.position[2]) > 5);
  assert.ok(
    Math.abs(eval02Start.evan.poseTimeSec - eval1cEnd.evan.poseTimeSec) < 0.02,
    'Shot 02 poseTimeSec continues seamlessly from Shot 1c',
  );
  assert.equal(eval02Start.evan.position[0], -0.05);
  assert.equal(eval02Mid.evan.position[0], -0.05);
  assert.equal(eval02End.evan.position[0], -0.05);
  assert.ok(
    Math.abs(eval02Start.evan.position[2] - eval1cEnd.evan.position[2]) < 0.05,
    'Shot 02 starts seamlessly at -11.45m where Shot 1c ends',
  );
  assert.ok(
    eval02End.evan.position[2] >= 0.45 && eval02End.evan.position[2] <= 0.55,
    `Shot 02 finishes beside subway railings at +0.50m, got ${eval02End.evan.position[2].toFixed(2)}`,
  );
  assert.equal(eval02Mid.evan.rotationY, 0);
  assert.equal(eval02Mid.evan.pose, 'pockets-walk');

  // Subtle DOF metadata active on Shot 02, disabled on deep-focus Shots 0a..1c
  assert.equal(eval1cEnd.camera.dof, undefined);
  assert.equal(eval02Mid.camera.dof?.enabled, true);
  assert.ok((eval02Mid.camera.dof?.focus ?? 0) > 6 && (eval02Mid.camera.dof?.maxblur ?? 0) <= 0.01);
  assert.ok(eval02End.lighting.subwayGlowMultiplier > eval02Start.lighting.subwayGlowMultiplier);
  assert.ok(eval02End.lighting.heroLampMultiplier < eval02Start.lighting.heroLampMultiplier);

  for (const sample of [eval02Start, eval02Mid, eval02End]) {
    const [x, y, z] = sample.evan.position;
    assert.ok(Math.abs(y - roadSurfaceY(x, z)) < 1e-6);
  }

  // OTS composition: hood/head on left third, subway railings/entrance approaching on right
  const cam = new THREE.PerspectiveCamera(
    eval02Mid.camera.fov,
    FILM_ASPECT_RATIO,
    eval02Mid.camera.near,
    eval02Mid.camera.far,
  );
  cam.position.set(...eval02Mid.camera.position);
  cam.lookAt(...eval02Mid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const [ex, ey, ez] = eval02Mid.evan.position;
  const hoodTop = new THREE.Vector3(ex, ey + 1.78, ez).project(cam);
  assert.ok(hoodTop.x < -0.35 && hoodTop.x > -0.9, `Evan hood should frame left third, got x=${hoodTop.x.toFixed(2)}`);
  assert.ok(hoodTop.y > 0.2 && hoodTop.y < 0.95, `Hood top should stay inside upper left frame, got y=${hoodTop.y.toFixed(2)}`);

  const subwayProj = new THREE.Vector3(-4.82, 0.4, 3.6).project(cam);
  assert.ok(subwayProj.x > 0.15 && subwayProj.x < 0.92, `Subway entrance should frame ahead right mid-shot, got x=${subwayProj.x.toFixed(2)}`);

  const lateCam = new THREE.PerspectiveCamera(
    eval02Late.camera.fov,
    FILM_ASPECT_RATIO,
    eval02Late.camera.near,
    eval02Late.camera.far,
  );
  lateCam.position.set(...eval02Late.camera.position);
  lateCam.lookAt(...eval02Late.camera.target);
  lateCam.updateMatrixWorld();
  lateCam.updateProjectionMatrix();
  const railingNear = new THREE.Vector3(-3.62, 0.45, 4.2).project(lateCam);
  assert.ok(railingNear.x > 0.25 && railingNear.x < 0.98, `Subway railings should fill right side late in Shot 02, got x=${railingNear.x.toFixed(2)}`);
});

test('Shot 03: flat 90° orthographic profile tracks Evan walking continuously past subway railings without stopping', () => {
  const eval02End = evaluateFilmAtTime(41.99);
  const eval03Start = evaluateFilmAtTime(42.0);
  const eval03Mid = evaluateFilmAtTime(47.0);
  const eval03Late = evaluateFilmAtTime(51.5);

  assert.equal(eval03Start.shot.code, '03');
  assert.equal(eval03Mid.shot.code, '03');
  assert.equal(eval03Late.shot.code, '03');
  assert.equal(eval03Mid.shot.durationSec, 10);
  assert.equal(eval03Mid.weather.mistVisible, false);

  // True flat orthographic projection positioned clear of East curb/lamps looking straight -X
  assert.equal(eval03Mid.camera.projection, 'orthographic');
  assert.ok((eval03Mid.camera.orthoHalfHeight ?? 0) > 0.7 && (eval03Mid.camera.orthoHalfHeight ?? 0) < 1.2);
  assert.ok(eval03Mid.camera.position[0] > 1.5 && eval03Mid.camera.position[0] < 3.3);
  assert.equal(eval03Mid.camera.position[1], eval03Mid.camera.target[1]);
  assert.equal(eval03Mid.camera.position[2], eval03Mid.camera.target[2]);

  // Continuous motion from Shot 02 (+0.50m) past the subway parapet (+9.50m) without freezing
  assert.ok(Math.abs(eval03Start.evan.position[2] - eval02End.evan.position[2]) < 0.05);
  assert.ok(Math.abs(eval03Start.evan.poseTimeSec - eval02End.evan.poseTimeSec) < 0.03);
  assert.ok(eval03Mid.evan.position[2] > eval03Start.evan.position[2]);
  assert.ok(eval03Late.evan.position[2] > eval03Mid.evan.position[2]);
  assert.ok(eval03Late.evan.poseTimeSec > eval03Mid.evan.poseTimeSec);
  assert.equal(eval03Mid.evan.expression, 'weary-neutral');
  assert.equal(eval03Late.evan.expression, 'weary-neutral');

  for (const sample of [eval03Start, eval03Mid, eval03Late]) {
    const [x, y, z] = sample.evan.position;
    assert.ok(Math.abs(y - roadSurfaceY(x, z)) < 1e-6);
  }

  // Verify 21:9 OrthographicCamera frames Evan's upper body profile & subway iron parapet cleanly
  const halfH = eval03Mid.camera.orthoHalfHeight ?? 0.98;
  const halfW = halfH * FILM_ASPECT_RATIO;
  const orthoCam = new THREE.OrthographicCamera(
    -halfW,
    halfW,
    halfH,
    -halfH,
    eval03Mid.camera.near,
    eval03Mid.camera.far,
  );
  orthoCam.position.set(...eval03Mid.camera.position);
  orthoCam.lookAt(...eval03Mid.camera.target);
  orthoCam.updateMatrixWorld();
  orthoCam.updateProjectionMatrix();

  const [ex, ey, ez] = eval03Mid.evan.position;
  const hoodTop = new THREE.Vector3(ex, ey + 1.8, ez).project(orthoCam);
  const waist = new THREE.Vector3(ex, ey + 0.9, ez).project(orthoCam);
  const feet = new THREE.Vector3(ex, ey, ez).project(orthoCam);
  assert.ok(Math.abs(hoodTop.x) < 0.05, 'Evan remains horizontally centered in Shot 03 frame');
  assert.ok(hoodTop.y > 0.55 && hoodTop.y < 0.92, `Hood top should sit near top with breathing room, got y=${hoodTop.y.toFixed(2)}`);
  assert.ok(waist.y > -0.3 && waist.y < 0.3, `Waist should sit near center vertical frame, got y=${waist.y.toFixed(2)}`);
  assert.ok(feet.y < -0.95, `Feet should remain cropped below lower frame, got y=${feet.y.toFixed(2)}`);

  const parapetRightPost = new THREE.Vector3(-3.62, 1.04, 3.6).project(orthoCam);
  assert.ok(parapetRightPost.x > 0.2 && parapetRightPost.x < 1.05, `Subway front post should sit on right side of frame mid-shot, got x=${parapetRightPost.x.toFixed(2)}`);
});

test('Shot 04: deep-focus 3/4 upper-body walk frames Evan on left, subway stairwell behind left, and amber lamp down-street right', () => {
  const eval03End = evaluateFilmAtTime(51.99);
  const eval04Start = evaluateFilmAtTime(52.0);
  const eval04Mid = evaluateFilmAtTime(57.0);
  const eval04End = evaluateFilmAtTime(61.99);

  assert.equal(eval04Start.shot.code, '04');
  assert.equal(eval04Mid.shot.code, '04');
  assert.equal(eval04End.shot.code, '04');
  assert.equal(eval04Mid.shot.durationSec, 10);
  assert.equal(eval04Mid.weather.mistVisible, false);
  assert.equal(eval04Mid.camera.projection, 'perspective');
  assert.equal(eval04Mid.camera.dof, undefined);

  // Seamless spatial & walk-phase continuity across 03 -> 04
  assert.ok(Math.abs(eval04Start.evan.position[2] - eval03End.evan.position[2]) < 0.05);
  assert.ok(Math.abs(eval04Start.evan.poseTimeSec - eval03End.evan.poseTimeSec) < 0.03);
  assert.ok(eval04End.evan.position[2] > eval04Mid.evan.position[2] && eval04Mid.evan.position[2] > eval04Start.evan.position[2]);
  assert.equal(eval04Mid.evan.pose, 'pockets-walk');
  assert.equal(eval04Mid.evan.expression, 'weary-neutral');
  assert.equal(eval04Mid.evan.rotationY, 0);

  for (const sample of [eval04Start, eval04Mid, eval04End]) {
    const [x, y, z] = sample.evan.position;
    assert.ok(Math.abs(y - roadSurfaceY(x, z)) < 1e-6);
  }

  const cam = new THREE.PerspectiveCamera(
    eval04Mid.camera.fov,
    FILM_ASPECT_RATIO,
    eval04Mid.camera.near,
    eval04Mid.camera.far,
  );
  cam.position.set(...eval04Mid.camera.position);
  cam.lookAt(...eval04Mid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const [ex, ey, ez] = eval04Mid.evan.position;
  const hoodTop = new THREE.Vector3(ex, ey + 1.8, ez).project(cam);
  const waist = new THREE.Vector3(ex, ey + 0.9, ez).project(cam);
  const feet = new THREE.Vector3(ex, ey, ez).project(cam);
  assert.ok(hoodTop.x < -0.25 && hoodTop.x > -0.82, `Evan should sit on left third, got x=${hoodTop.x.toFixed(2)}`);
  assert.ok(hoodTop.y > 0.35 && hoodTop.y < 0.92, `Hood top should leave headroom, got y=${hoodTop.y.toFixed(2)}`);
  assert.ok(waist.y > -0.55 && waist.y < 0.15, `Waist should sit in lower-mid frame, got y=${waist.y.toFixed(2)}`);
  assert.ok(feet.y < -0.95, `Upper-body 3/4 shot crops lower legs below frame, got y=${feet.y.toFixed(2)}`);

  const subwayGlow = new THREE.Vector3(-4.82, 0.45, 6.2).project(cam);
  assert.ok(subwayGlow.x < -0.15 && subwayGlow.x > -0.95, `Subway glow should sit behind Evan on left, got x=${subwayGlow.x.toFixed(2)}`);

  const midLamp = new THREE.Vector3(3.72, 3.92, 4.8).project(cam);
  assert.ok(midLamp.x > 0.15 && midLamp.x < 0.92, `Amber streetlamp should sit down-street on right, got x=${midLamp.x.toFixed(2)}`);
  assert.ok(midLamp.y > 0.15 && midLamp.y < 0.95, `Amber streetlamp head should stay inside upper right frame, got y=${midLamp.y.toFixed(2)}`);

  const trashRight = new THREE.Vector3(4.1, 0.3, 5.36).project(cam);
  assert.ok(trashRight.x > 0.15 && trashRight.x < 0.95, `Curb trash mound should sit on right sidewalk, got x=${trashRight.x.toFixed(2)}`);
});

test('Shot 05: staggered reaction (sound at 1.05s, stop at 1.55s, 0.25s beat, slow eye drift 1.80s-2.55s, dismissive walk-on, 50mm DOF)', () => {
  const eval04End = evaluateFilmAtTime(61.999);
  const eval05Start = evaluateFilmAtTime(62.0);
  const eval05Sound = evaluateFilmAtTime(63.05); // 1.05s: First Call begins mid-stride
  const eval05StillSlowing = evaluateFilmAtTime(63.35); // 1.35s: still decelerating, eyes still neutral
  const eval05JustStopped = evaluateFilmAtTime(63.55); // 1.55s: stop completes
  const eval05PostBeat = evaluateFilmAtTime(63.78); // 1.78s: still neutral during 0.25s post-stop beat
  const eval05MidDrift = evaluateFilmAtTime(64.175); // 2.175s: mid slow eye drift
  const eval05SideEye = evaluateFilmAtTime(65.5); // 3.50s: locked screen-left side-eye
  const eval05FreezeEnd = evaluateFilmAtTime(67.4); // 5.40s: still frozen
  const eval05Dismiss = evaluateFilmAtTime(68.2); // 6.20s: resumed walking
  const eval05End = evaluateFilmAtTime(69.99);

  assert.equal(eval05Start.shot.code, '05');
  assert.equal(eval05SideEye.shot.code, '05');
  assert.equal(eval05End.shot.code, '05');
  assert.equal(eval05SideEye.shot.durationSec, 8);
  assert.equal(eval05SideEye.weather.mistVisible, false);
  assert.equal(eval05SideEye.camera.projection, 'perspective');
  assert.equal(eval05SideEye.camera.dof?.enabled, true);
  assert.ok(
    (eval05SideEye.camera.dof?.focus ?? 0) > 1.0 && (eval05SideEye.camera.dof?.focus ?? 0) < 1.5,
    `50mm DOF focus should lock on Evan's eye plane (~1.24m), got ${eval05SideEye.camera.dof?.focus}`,
  );

  // Seamless spatial & stride continuity from Shot 04 into Shot 05
  assert.ok(Math.abs(eval05Start.evan.position[2] - eval04End.evan.position[2]) < 0.03);
  assert.ok(Math.abs(eval05Start.evan.poseTimeSec - eval04End.evan.poseTimeSec) < 0.02);
  assert.ok(eval05Sound.evan.position[2] > eval05Start.evan.position[2], 'Evan is still walking when First Call starts at 1.05s');
  assert.ok(eval05StillSlowing.evan.position[2] > eval05Sound.evan.position[2], 'Evan keeps moving briefly after sound before halting');
  assert.ok(eval05JustStopped.evan.position[2] > eval05StillSlowing.evan.position[2]);

  // Body & stride freeze completely from 1.55s to 6.00s
  assert.equal(eval05JustStopped.evan.position[2], eval05SideEye.evan.position[2]);
  assert.equal(eval05SideEye.evan.position[2], eval05FreezeEnd.evan.position[2]);
  assert.equal(eval05JustStopped.evan.poseTimeSec, eval05SideEye.evan.poseTimeSec);
  assert.equal(eval05SideEye.evan.poseTimeSec, eval05FreezeEnd.evan.poseTimeSec);

  // Resumes walking in the final 2s (1:08.0 - 1:10.0)
  assert.ok(eval05Dismiss.evan.position[2] > eval05FreezeEnd.evan.position[2]);
  assert.ok(eval05End.evan.position[2] > eval05Dismiss.evan.position[2]);
  assert.ok(eval05End.evan.poseTimeSec > eval05FreezeEnd.evan.poseTimeSec);

  // Staggered facial arc: eyes stay neutral through sound, stop, and 0.25s beat, then drift slowly screen-left
  assert.equal(eval05Start.evan.expression, 'weary-neutral');
  assert.equal(eval05Sound.evan.facialControls?.gazeX, 0);
  assert.equal(eval05JustStopped.evan.facialControls?.gazeX, 0);
  assert.equal(eval05PostBeat.evan.facialControls?.gazeX, 0);
  assert.ok(
    Math.abs((eval05MidDrift.evan.facialControls?.gazeX ?? 0) - -0.5) < 0.05,
    `Expected gradual mid-drift gazeX ~ -0.5 at 2.175s, got ${eval05MidDrift.evan.facialControls?.gazeX}`,
  );
  assert.equal(eval05SideEye.evan.expression, 'guarded-side-eye');
  assert.equal(eval05SideEye.evan.facialControls?.gazeX, -1);
  assert.equal(eval05SideEye.evan.facialControls?.browAsymmetry, -1);
  assert.equal(eval05End.evan.expression, 'dismissive-fatigue');
  assert.equal(eval05End.evan.facialControls?.lidDroop, 1);

  // Verify screen-left gaze moves Evan's rig eyeballs toward world -X (subway side)
  const rig = createEvanCharacterRig();
  rig.setFacialControls(eval05SideEye.evan.facialControls!);
  rig.applyPose(eval05SideEye.evan.pose, eval05SideEye.evan.poseTimeSec, eval05SideEye.evan.animated);
  assert.ok(rig.skeletonRig.bones.leftEye.rotation.y < -0.25, 'Left eye must rotate toward screen-left subway (-X)');
  assert.ok(rig.skeletonRig.bones.rightEye.rotation.y < -0.25, 'Right eye must rotate toward screen-left subway (-X)');
  rig.dispose();

  // Centered 21:9 chest-up framing with glowing subway left and amber lamp right
  const cam = new THREE.PerspectiveCamera(
    eval05SideEye.camera.fov,
    FILM_ASPECT_RATIO,
    eval05SideEye.camera.near,
    eval05SideEye.camera.far,
  );
  cam.position.set(...eval05SideEye.camera.position);
  cam.lookAt(...eval05SideEye.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const [ex, ey, ez] = eval05SideEye.evan.position;
  const hoodTop = new THREE.Vector3(ex, ey + 1.8, ez).project(cam);
  const eyes = new THREE.Vector3(ex, ey + 1.54, ez).project(cam);
  const midChest = new THREE.Vector3(ex, ey + 1.18, ez).project(cam);
  const waist = new THREE.Vector3(ex, ey + 0.9, ez).project(cam);
  assert.ok(Math.abs(eyes.x) < 0.05, `Evan must stay dead-center horizontally, got x=${eyes.x.toFixed(3)}`);
  assert.ok(hoodTop.y > 0.55 && hoodTop.y < 0.96, `Hood top needs clean headroom, got y=${hoodTop.y.toFixed(2)}`);
  assert.ok(midChest.y < -0.45 && midChest.y > -0.95, `Mid-chest sits near bottom edge, got y=${midChest.y.toFixed(2)}`);
  assert.ok(waist.y < -1.05, `Waist must crop below frame, got y=${waist.y.toFixed(2)}`);

  const subwayGlow = new THREE.Vector3(-4.82, 0.45, 6.2).project(cam);
  assert.ok(subwayGlow.x < -0.35 && subwayGlow.x > -0.95, `Subway glow should sit in left background, got x=${subwayGlow.x.toFixed(2)}`);

  const midLamp = new THREE.Vector3(3.72, 3.92, 4.8).project(cam);
  assert.ok(midLamp.x > 0.25 && midLamp.x < 0.85, `Amber streetlamp should sit in right background, got x=${midLamp.x.toFixed(2)}`);
});

test('Shot 06: staggered Name Call (voice at 1:15.5, stop at 1:16.2, frozen beat, eyes widen & mouth parts, wider 50mm DOF)', () => {
  const eval05End = evaluateFilmAtTime(69.999);
  const eval06Start = evaluateFilmAtTime(70.0); // 0.00s
  const eval06Walk = evaluateFilmAtTime(73.0); // 3.00s
  const eval06Voice = evaluateFilmAtTime(75.5); // 5.50s: "Evan..." begins mid-stride
  const eval06JustStopped = evaluateFilmAtTime(76.2); // 6.20s: completely stopped
  const eval06PostBeat = evaluateFilmAtTime(76.48); // 6.48s: holds frozen beat before widening
  const eval06MidShock = evaluateFilmAtTime(76.98); // 6.98s: mid disbelief ramp
  const eval06Frozen = evaluateFilmAtTime(79.0); // 9.00s: locked disturbed disbelief
  const eval06End = evaluateFilmAtTime(81.99);

  assert.equal(eval06Start.shot.code, '06');
  assert.equal(eval06Frozen.shot.code, '06');
  assert.equal(eval06End.shot.code, '06');
  assert.equal(eval06Frozen.shot.durationSec, 12);
  assert.equal(eval06Frozen.weather.mistVisible, false);
  assert.equal(eval06Frozen.camera.projection, 'perspective');
  assert.equal(eval06Frozen.camera.dof?.enabled, true);

  // Pulls slightly wider than Shot 05 (1.32m -> 1.56m) while keeping DOF focused on face
  const dist05 = eval05End.camera.position[2] - eval05End.evan.position[2];
  const dist06 = eval06Frozen.camera.position[2] - eval06Frozen.evan.position[2];
  assert.ok(dist06 > dist05 + 0.18, `Shot 06 should pull slightly wider than Shot 05 (${dist06.toFixed(2)} > ${dist05.toFixed(2)})`);
  assert.ok(
    Math.abs((eval06Frozen.camera.dof?.focus ?? 0) - (dist06 - 0.08)) < 0.02,
    '50mm DOF focus stays locked on Evan face plane as camera pulls slightly wider',
  );

  // Seamless spatial & stride continuity from Shot 05 into Shot 06
  assert.ok(Math.abs(eval06Start.evan.position[2] - eval05End.evan.position[2]) < 0.03);
  assert.ok(Math.abs(eval06Start.evan.poseTimeSec - eval05End.evan.poseTimeSec) < 0.02);
  assert.ok(eval06Walk.evan.position[2] > eval06Start.evan.position[2]);
  assert.ok(eval06Voice.evan.position[2] > eval06Walk.evan.position[2], 'Evan is still walking when voice starts at 1:15.5');
  assert.ok(eval06JustStopped.evan.position[2] > eval06Voice.evan.position[2], 'Decelerates to stop at 1:16.2');

  // Frozen motionless from 1:16.2 through 1:22.0
  assert.equal(eval06JustStopped.evan.position[2], eval06Frozen.evan.position[2]);
  assert.equal(eval06Frozen.evan.position[2], eval06End.evan.position[2]);
  assert.equal(eval06JustStopped.evan.poseTimeSec, eval06Frozen.evan.poseTimeSec);
  assert.equal(eval06Frozen.evan.poseTimeSec, eval06End.evan.poseTimeSec);

  // Staggered disturbed disbelief: dismissive walk -> stop & catch -> eyes widen & mouth parts
  assert.equal(eval06Start.evan.expression, 'dismissive-fatigue');
  assert.equal(eval06Voice.evan.facialControls?.mouthOpen, 0);
  assert.ok((eval06PostBeat.evan.facialControls?.mouthOpen ?? 1) < 0.15);
  assert.ok(
    (eval06MidShock.evan.facialControls?.eyeWide ?? 0) > (eval06PostBeat.evan.facialControls?.eyeWide ?? 0) &&
      (eval06Frozen.evan.facialControls?.eyeWide ?? 0) > 0.85,
    'Eyes should widen progressively into disturbed disbelief',
  );
  assert.ok(
    (eval06MidShock.evan.facialControls?.mouthOpen ?? 0) > (eval06PostBeat.evan.facialControls?.mouthOpen ?? 0) &&
      (eval06Frozen.evan.facialControls?.mouthOpen ?? 0) > 0.5,
    'Mouth should part gradually in disbelief',
  );
  assert.ok((eval06Frozen.evan.facialControls?.browInnerUp ?? 0) > 0.75);

  // Centered 21:9 framing with subway receding farther behind left and amber lamps right
  const cam = new THREE.PerspectiveCamera(
    eval06Frozen.camera.fov,
    FILM_ASPECT_RATIO,
    eval06Frozen.camera.near,
    eval06Frozen.camera.far,
  );
  cam.position.set(...eval06Frozen.camera.position);
  cam.lookAt(...eval06Frozen.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const [ex, ey, ez] = eval06Frozen.evan.position;
  const hoodTop = new THREE.Vector3(ex, ey + 1.8, ez).project(cam);
  const eyes = new THREE.Vector3(ex, ey + 1.54, ez).project(cam);
  assert.ok(Math.abs(eyes.x) < 0.05, `Evan must stay dead-center horizontally, got x=${eyes.x.toFixed(3)}`);
  assert.ok(hoodTop.y > 0.5 && hoodTop.y < 0.96, `Hood top needs clean headroom, got y=${hoodTop.y.toFixed(2)}`);

  const subwayGlow = new THREE.Vector3(-4.82, 0.45, 6.2).project(cam);
  assert.ok(subwayGlow.x < -0.25 && subwayGlow.x > -0.9, `Receding subway glow stays visible in left background, got x=${subwayGlow.x.toFixed(2)}`);

  const midLamp = new THREE.Vector3(3.72, 3.92, 4.8).project(cam);
  assert.ok(midLamp.x > 0.18 && midLamp.x < 0.82, `Receding amber streetlamp stays in right background, got x=${midLamp.x.toFixed(2)}`);

  // Timed Shot 06 "Evan..." subtitle synced to 5.5s whispered call-out only (null elsewhere)
  assert.equal(evaluateFilmAtTime(63.2).subtitle, null, 'Shot 05 First Call must not render Shot 06 subtitle');
  assert.equal(eval06Start.subtitle, null);
  assert.equal(eval06Walk.subtitle, null);
  assert.equal(eval06Voice.subtitle?.text, 'Evan...');
  assert.ok((eval06Voice.subtitle?.opacity ?? 0) > 0.05 && (eval06Voice.subtitle?.opacity ?? 1) < 0.9);
  assert.equal(eval06JustStopped.subtitle?.text, 'Evan...');
  assert.equal(eval06JustStopped.subtitle?.opacity, 1);
  assert.equal(eval06PostBeat.subtitle?.opacity, 1);
  const eval06SubFadeOut = evaluateFilmAtTime(77.4); // 7.40s: fading out
  assert.equal(eval06SubFadeOut.subtitle?.text, 'Evan...');
  assert.ok((eval06SubFadeOut.subtitle?.opacity ?? 0) > 0.05 && (eval06SubFadeOut.subtitle?.opacity ?? 1) < 0.9);
  assert.equal(eval06Frozen.subtitle, null);
  assert.equal(eval06End.subtitle, null);
});

test('Shot 07: 1.5s frozen beat -> 180-deg left turn -> subway rack focus -> return walk steps & rising tunnel hum', () => {
  const eval06End = evaluateFilmAtTime(81.999);
  const eval07Start = evaluateFilmAtTime(82.0);
  const eval07HoldEnd = evaluateFilmAtTime(83.48); // 1.48s
  const eval07MidTurn = evaluateFilmAtTime(85.4); // 3.40s
  const eval07TurnComplete = evaluateFilmAtTime(87.05); // 5.05s
  const eval07WalkStart = evaluateFilmAtTime(88.15); // 6.15s
  const eval07End = evaluateFilmAtTime(89.95); // 7.95s

  assert.equal(eval07Start.shot.code, '07');
  assert.equal(eval07Start.shot.durationSec, 8);

  // Seamless spatial & pose continuity across 06 -> 07 cut
  assert.ok(Math.abs(eval07Start.evan.position[2] - eval06End.evan.position[2]) < 1e-4);
  assert.equal(eval07Start.evan.rotationY, 0);
  assert.equal(eval07HoldEnd.evan.rotationY, 0, 'Evan holds frozen facing forward for first 1.5s');

  // Slow 180-deg left turn toward subway side (-X -> -Z), then walks back toward West curb
  assert.ok(eval07MidTurn.evan.rotationY < -0.5 && eval07MidTurn.evan.rotationY > -Math.PI + 0.3);
  assert.ok(Math.abs(eval07TurnComplete.evan.rotationY + Math.PI) < 0.02);
  assert.equal(eval07TurnComplete.evan.expression, 'quiet-dread');
  assert.ok(
    eval07End.evan.position[2] < eval07Start.evan.position[2] - 0.9,
    `Evan must start walking back toward subway in late Shot 07, got z=${eval07End.evan.position[2].toFixed(2)}`,
  );
  assert.ok(
    eval07End.evan.position[0] < eval07Start.evan.position[0] - 0.15,
    'Evan angles slightly toward the West subway sidewalk as he walks off',
  );
  assert.ok(eval07End.evan.poseTimeSec > eval07TurnComplete.evan.poseTimeSec);

  // DOF starts on Evan's face, holds on face through turn, then racks out to subway entrance before walk
  assert.equal(eval07Start.camera.dof?.enabled, true);
  assert.ok((eval07Start.camera.dof?.focus ?? 99) < 1.8);
  assert.ok((eval07TurnComplete.camera.dof?.focus ?? 99) < 1.8);
  assert.ok(
    (eval07WalkStart.camera.dof?.focus ?? 0) > 12.0,
    `Expected post-turn rack focus out to distant subway, got ${eval07WalkStart.camera.dof?.focus}`,
  );

  // Mid-turn 21:9 framing keeps subway left, Evan center/right, and amber lamps right
  const cam = new THREE.PerspectiveCamera(
    eval07MidTurn.camera.fov,
    FILM_ASPECT_RATIO,
    eval07MidTurn.camera.near,
    eval07MidTurn.camera.far,
  );
  cam.position.set(...eval07MidTurn.camera.position);
  cam.lookAt(...eval07MidTurn.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const [ex, ey, ez] = eval07MidTurn.evan.position;
  const evanEyes = new THREE.Vector3(ex, ey + 1.54, ez).project(cam);
  const subwayGlow = new THREE.Vector3(-4.82, 0.45, 6.2).project(cam);
  const lamp = new THREE.Vector3(3.72, 3.92, 4.8).project(cam);
  assert.ok(Math.abs(evanEyes.x) < 0.35, `Evan stays centered/balanced during turn, got x=${evanEyes.x.toFixed(2)}`);
  assert.ok(subwayGlow.x < -0.25 && subwayGlow.x > -0.95, `Subway sits left behind him, got x=${subwayGlow.x.toFixed(2)}`);
  assert.ok(lamp.x > 0.15 && lamp.x < 0.85, `Streetlamp sits right behind him, got x=${lamp.x.toFixed(2)}`);

  // Rising tunnel air drone + 60Hz ballast hum across Shot 07
  assert.ok(eval07End.audio.tunnelDroneGain > eval07Start.audio.tunnelDroneGain);
  assert.ok(eval07End.audio.hum60HzGain > eval07Start.audio.hum60HzGain);
});

test('Shots 8a & 8b: locked worm’s-eye continuous walk from foreground boots all the way onto threshold', () => {
  const eval8aStart = evaluateFilmAtTime(90.05);
  const eval8aMid = evaluateFilmAtTime(92.5);
  const eval8aEnd = evaluateFilmAtTime(94.999);
  const eval8bStart = evaluateFilmAtTime(95.0);
  const eval8bEnd = evaluateFilmAtTime(98.95);

  assert.equal(eval8aMid.shot.code, '8a');
  assert.equal(eval8bStart.shot.code, '8b');

  assert.equal(eval8aMid.camera.fov, 64);
  assert.equal(eval8aMid.camera.mirrorX, undefined);
  assert.equal(eval8bStart.camera.mirrorX, undefined);

  // Exact locked camera across 8a -> 8b cut
  assert.deepEqual(eval8aStart.camera, eval8aEnd.camera);
  assert.deepEqual(eval8bStart.camera, eval8aEnd.camera);
  assert.deepEqual(eval8bEnd.camera, eval8aEnd.camera);
  assert.ok(eval8aMid.camera.position[1] < 0.2, 'Worm’s-eye camera sits inches above pavement');

  const cam = new THREE.PerspectiveCamera(
    eval8aMid.camera.fov,
    FILM_ASPECT_RATIO,
    eval8aMid.camera.near,
    eval8aMid.camera.far,
  );
  cam.position.set(...eval8aMid.camera.position);
  cam.lookAt(...eval8aMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  // Shot 8a entry: lower blue jeans & boots loom huge behind lens on screen-left, upper body/hood cropped above frame
  const [sx, sy, sz] = eval8aStart.evan.position;
  const startBoots = new THREE.Vector3(sx, sy + 0.08, sz).project(cam);
  const startKnees = new THREE.Vector3(sx, sy + 0.48, sz).project(cam);
  const startHood = new THREE.Vector3(sx, sy + 1.8, sz).project(cam);
  assert.ok(startKnees.x < -0.35 && startKnees.x > -0.9, `8a entry legs fill left foreground, got x=${startKnees.x.toFixed(2)}`);
  assert.ok(startBoots.y > -0.95 && startKnees.y < 0.8, `8a entry boots/knees fill foreground, boots=${startBoots.y.toFixed(2)}, knees=${startKnees.y.toFixed(2)}`);
  assert.ok(startHood.y > 1.2, `8a entry upper body/hood crops above frame, got y=${startHood.y.toFixed(2)}`);

  // Shot 8a mid: steps smoothly up onto the West sidewalk curb while crossing toward the subway
  assert.ok(eval8aMid.evan.position[0] < -3.3 && eval8aMid.evan.position[0] > -4.2);
  assert.ok(eval8aMid.evan.position[1] > eval8aStart.evan.position[1]);

  // Zero teleport across 8a -> 8b: 8a arrives seamlessly at exact 8b threshold spot & facing down steps
  const [ex, ey, ez] = eval8aEnd.evan.position;
  const [bx, by, bz] = eval8bStart.evan.position;
  assert.ok(
    Math.hypot(ex - bx, ey - by, ez - bz) < 0.02,
    `8a must walk continuously onto 8b threshold without teleporting, gap=${Math.hypot(ex - bx, ey - by, ez - bz).toFixed(4)}m`,
  );
  assert.ok(Math.abs(eval8aEnd.evan.rotationY - eval8bStart.evan.rotationY) < 0.02);

  // Shot 8b: small silhouette centered on top subway apron facing down steps (+Z => rotationY=0) on screen-right
  assert.ok(Math.abs(bx + 4.82) < 0.05 && Math.abs(by) < 0.02 && bz >= 3.6 && bz <= 3.95);
  assert.equal(eval8bStart.evan.rotationY, 0);
  assert.equal(eval8bStart.evan.pose, 'pockets');

  const thresholdFeet = new THREE.Vector3(bx, by, bz).project(cam);
  const thresholdHead = new THREE.Vector3(bx, by + 1.8, bz).project(cam);
  assert.ok(thresholdFeet.x > 0.05 && thresholdFeet.x < 0.45, `8b subway threshold sits off-center right, got x=${thresholdFeet.x.toFixed(2)}`);
  assert.ok(thresholdFeet.y > -0.6 && thresholdHead.y < 0.78, '8b distant Evan silhouette fits cleanly inside frame');
});

test('Shot 8c: deep stairwell upward wide under overhang frames Evan centered above steps & rails', () => {
  const eval8cMid = evaluateFilmAtTime(101.5);
  const eval8cEnd = evaluateFilmAtTime(103.95);

  assert.equal(eval8cMid.shot.code, '8c');
  assert.equal(eval8cMid.evan.expression, 'focused-squint');
  assert.equal(eval8cMid.evan.pose, 'pockets');
  assert.equal(eval8cMid.evan.rotationY, 0);
  assert.ok(eval8cMid.camera.position[1] < -1.5 && eval8cMid.camera.position[2] > 7.5, 'Camera sits deep under overhang');

  const cam = new THREE.PerspectiveCamera(
    eval8cMid.camera.fov,
    FILM_ASPECT_RATIO,
    eval8cMid.camera.near,
    eval8cMid.camera.far,
  );
  cam.position.set(...eval8cMid.camera.position);
  cam.lookAt(...eval8cMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const [ex, ey, ez] = eval8cMid.evan.position;
  const feet = new THREE.Vector3(ex, ey, ez).project(cam);
  const head = new THREE.Vector3(ex, ey + 1.8, ez).project(cam);
  assert.ok(Math.abs(head.x) < 0.05, `Evan centered horizontally in 8c, got x=${head.x.toFixed(3)}`);
  assert.ok(feet.y > -0.55 && head.y < 0.72, `Evan stands crisply above steps in upper half, feet=${feet.y.toFixed(2)}, head=${head.y.toFixed(2)}`);

  const leftRail = new THREE.Vector3(-5.85, -1.1, 6.2).project(cam);
  const rightRail = new THREE.Vector3(-3.79, -1.1, 6.2).project(cam);
  assert.ok(leftRail.x < -0.25 && rightRail.x > 0.25, 'Sloped wall rails flank left and right symmetrically');

  // Peak stairwell hum & soffit exterior rain attenuation under concrete ceiling
  assert.ok(eval8cEnd.audio.tunnelDroneGain >= 0.85);
  assert.ok(eval8cEnd.audio.hum60HzGain >= 0.85);
  assert.ok(eval8cMid.audio.rainExteriorGain < 0.75);
});

test('Shot 9a: tight upward threshold close-up in Frozen Unease with 50mm street DOF', () => {
  const eval9aStart = evaluateFilmAtTime(104.0);
  const eval9aMid = evaluateFilmAtTime(105.5);
  const eval9aEnd = evaluateFilmAtTime(106.99);

  assert.equal(eval9aStart.shot.code, '9a');
  assert.equal(eval9aMid.shot.code, '9a');
  assert.equal(eval9aEnd.shot.code, '9a');
  assert.equal(eval9aMid.shot.durationSec, 3);
  assert.equal(eval9aMid.evan.pose, 'pockets');
  assert.equal(eval9aMid.evan.expression, 'frozen-unease');
  assert.equal(eval9aMid.evan.rotationY, 0);

  // Shallow 50mm DOF locked onto Evan's face while darkening distant street lamps
  assert.equal(eval9aMid.camera.dof?.enabled, true);
  assert.ok((eval9aMid.camera.dof?.focus ?? 0) > 0.9 && (eval9aMid.camera.dof?.focus ?? 0) < 1.25);
  assert.ok(eval9aMid.lighting.heroLampMultiplier < 0.25);
  assert.ok(eval9aMid.lighting.subwayGlowMultiplier > 1.3);

  const cam = new THREE.PerspectiveCamera(
    eval9aMid.camera.fov,
    FILM_ASPECT_RATIO,
    eval9aMid.camera.near,
    eval9aMid.camera.far,
  );
  cam.position.set(...eval9aMid.camera.position);
  cam.lookAt(...eval9aMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const [ex, ey, ez] = eval9aMid.evan.position;
  const hoodTop = new THREE.Vector3(ex, ey + 1.8, ez).project(cam);
  const eyes = new THREE.Vector3(ex, ey + 1.54, ez).project(cam);
  const chest = new THREE.Vector3(ex, ey + 1.25, ez).project(cam);
  const westRail = new THREE.Vector3(-5.588, 1.04, 3.95).project(cam);

  assert.ok(Math.abs(eyes.x) < 0.05 && Math.abs(eyes.y) < 0.25, `Eyes centered in 9a, got (${eyes.x.toFixed(2)}, ${eyes.y.toFixed(2)})`);
  assert.ok(hoodTop.y > 0.55 && hoodTop.y < 0.96, `Hood top leaves crisp headroom, got y=${hoodTop.y.toFixed(2)}`);
  assert.ok(chest.y < -0.95, `Chest/waist stays cropped below upward close-up, got y=${chest.y.toFixed(2)}`);
  assert.ok(westRail.y < -1.0, `Subway rails stay below frame in upward close-up, got y=${westRail.y.toFixed(2)}`);

  // Shot 9a downward look fix: chin pitches down inside hood and irises drop sharply downward
  assert.ok((eval9aMid.evan.poseOverrides?.neckPitchOffset ?? 0) >= 0.18, 'Head/neck pitches downward into stairwell');
  assert.ok((eval9aMid.evan.facialControls?.gazeY ?? 0) <= -0.9, 'Eyes drop sharply downward');
  const rig = createEvanCharacterRig();
  try {
    rig.setFacialControls(eval9aMid.evan.facialControls!);
    rig.applyPose(
      eval9aMid.evan.pose,
      eval9aMid.evan.poseTimeSec,
      eval9aMid.evan.animated,
      eval9aMid.evan.poseOverrides,
    );
    assert.ok(rig.skeletonRig.bones.neck.rotation.x > 0.22, 'Neck bone must tilt head downward');
    assert.ok(rig.skeletonRig.bones.leftEye.rotation.x > 0.05, 'Eye bones pitch downward toward stairwell');
  } finally {
    rig.dispose();
  }
});

test('Shots 9b & 9c: locked macro backpack reach into side pocket and clean flashlight draw', () => {
  const eval9bStart = evaluateFilmAtTime(107.0);
  const eval9bMid = evaluateFilmAtTime(108.5);
  const eval9bEnd = evaluateFilmAtTime(109.999);
  const eval9cStart = evaluateFilmAtTime(110.0);
  const eval9cMid = evaluateFilmAtTime(111.5);
  const eval9cEnd = evaluateFilmAtTime(112.99);

  assert.equal(eval9bStart.shot.code, '9b');
  assert.equal(eval9cEnd.shot.code, '9c');
  assert.equal(eval9bMid.shot.durationSec, 3);
  assert.equal(eval9cMid.shot.durationSec, 3);
  assert.equal(eval9bMid.evan.pose, 'backpack-reach');
  assert.equal(eval9cMid.evan.pose, 'flashlight-pull');

  // Exact matched shallow-depth macro camera across 9b -> 9c
  assert.deepEqual(eval9bStart.camera, eval9bEnd.camera);
  assert.deepEqual(eval9cStart.camera, eval9bEnd.camera);
  assert.deepEqual(eval9cEnd.camera, eval9bEnd.camera);
  assert.equal(eval9bMid.camera.dof?.enabled, true);
  assert.ok((eval9bMid.camera.dof?.focus ?? 99) < 0.85);
  assert.equal(eval9bMid.weather.rainVisible, true);

  const cam = new THREE.PerspectiveCamera(
    eval9bMid.camera.fov,
    FILM_ASPECT_RATIO,
    eval9bMid.camera.near,
    eval9bMid.camera.far,
  );
  cam.position.set(...eval9bMid.camera.position);
  cam.lookAt(...eval9bMid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const rig = createEvanCharacterRig();
  try {
    rig.root.position.set(...eval9bStart.evan.position);
    rig.root.rotation.set(0, eval9bStart.evan.rotationY, 0);

    const worldPos = (obj: THREE.Object3D) => {
      const v = new THREE.Vector3();
      obj.getWorldPosition(v);
      return v;
    };

    // Shot 9b end: hand inside side pocket, flashlight still holstered
    rig.applyPose(eval9bEnd.evan.pose, eval9bEnd.evan.poseTimeSec, true);
    rig.root.updateMatrixWorld(true);
    const reachEndHand = worldPos(rig.skeletonRig.bones.rightHand);
    const reachEndFlash = worldPos(rig.backpackFlashlight.flashlightGroup);
    const pocketCollar = worldPos(rig.skeletonRig.bones.holsterFlashlightAnchor);
    assert.ok(reachEndFlash.distanceTo(pocketCollar) < 0.08, 'Flashlight stays holstered during 9b reach');

    // Shot 9c start: seamless handoff from 9b end with zero hand or prop snap
    rig.applyPose(eval9cStart.evan.pose, eval9cStart.evan.poseTimeSec, true);
    rig.root.updateMatrixWorld(true);
    const pullStartHand = worldPos(rig.skeletonRig.bones.rightHand);
    const pullStartFlash = worldPos(rig.backpackFlashlight.flashlightGroup);
    assert.ok(
      reachEndHand.distanceTo(pullStartHand) < 0.025,
      `Right hand must transition seamlessly across 9b->9c, gap=${reachEndHand.distanceTo(pullStartHand).toFixed(4)}m`,
    );
    assert.ok(pullStartFlash.distanceTo(reachEndFlash) < 0.025);

    // Shot 9c end: flashlight transferred to grip and drawn cleanly above pocket rim
    rig.applyPose(eval9cEnd.evan.pose, eval9cEnd.evan.poseTimeSec, true);
    rig.root.updateMatrixWorld(true);
    const pullEndFlash = worldPos(rig.backpackFlashlight.flashlightGroup);
    const pullEndGrip = worldPos(rig.skeletonRig.bones.rightGripBone);
    assert.ok(
      pullEndFlash.y > pocketCollar.y + 0.08,
      `Flashlight must draw cleanly above pocket rim (${pullEndFlash.y.toFixed(3)} > ${(pocketCollar.y + 0.08).toFixed(3)})`,
    );
    assert.ok(pullEndFlash.distanceTo(pullEndGrip) < 0.05, 'Drawn flashlight stays mounted in right grip bone');

    // Composition check: rear backpack pocket left, side pocket centered, drawn flashlight inside frame
    const rearPocketProj = new THREE.Vector3(-0.02, -0.14, -0.25)
      .applyMatrix4(rig.skeletonRig.bones.chest.matrixWorld)
      .project(cam);
    const pocketProj = pocketCollar.clone().project(cam);
    const drawnFlashProj = pullEndFlash.clone().project(cam);
    assert.ok(rearPocketProj.x < -0.15 && rearPocketProj.x > -0.7, `Rear backpack pocket sits screen-left, got x=${rearPocketProj.x.toFixed(2)}`);
    assert.ok(Math.abs(pocketProj.x) < 0.18, `Side pocket stays horizontally centered, got x=${pocketProj.x.toFixed(2)}`);
    assert.ok(
      Math.abs(drawnFlashProj.x) < 0.65 && drawnFlashProj.y > -0.4 && drawnFlashProj.y < 0.75,
      `Drawn flashlight stays cleanly framed, got (${drawnFlashProj.x.toFixed(2)}, ${drawnFlashProj.y.toFixed(2)})`,
    );
  } finally {
    rig.dispose();
  }
});

test('Shot 9d: matched 8c stairwell camera, dimmed walls, downward center flashlight beam & glare', () => {
  const eval8cMid = evaluateFilmAtTime(101.5);
  const eval9dStart = evaluateFilmAtTime(113.0);
  const eval9dActive = evaluateFilmAtTime(114.6);

  assert.equal(eval9dStart.shot.code, '9d');
  assert.equal(eval9dActive.shot.code, '9d');
  assert.equal(eval9dActive.shot.durationSec, 4);
  assert.deepEqual(eval9dActive.camera, eval8cMid.camera, 'Shot 9d matches Shot 8c camera geometry');
  assert.ok(eval9dActive.lighting.subwayGlowMultiplier < eval8cMid.lighting.subwayGlowMultiplier * 0.45);
  assert.equal(eval9dStart.flashlight.beamIntensity, 0, 'Flashlight starts unlit before 0.28s click');
  assert.ok(eval9dActive.flashlight.beamIntensity > 0.9 && eval9dActive.flashlight.glareIntensity > 0.85);

  const rig = createEvanCharacterRig();
  try {
    rig.root.position.set(...eval9dActive.evan.position);
    rig.root.rotation.set(0, eval9dActive.evan.rotationY, 0);
    rig.applyPose(
      eval9dActive.evan.pose,
      eval9dActive.evan.poseTimeSec,
      eval9dActive.evan.animated,
      eval9dActive.evan.poseOverrides,
    );
    rig.setFlashlightBeam(eval9dActive.flashlight);
    rig.root.updateMatrixWorld(true);

    // Flashlight beam (+Z local) must point forward & downward into the stairwell toward camera
    const beamDir = new THREE.Vector3(0, 0, 1)
      .transformDirection(rig.backpackFlashlight.flashlightGroup.matrixWorld);
    assert.ok(beamDir.z > 0.65 && beamDir.y < -0.35, `Expected downward +Z beam dir, got (${beamDir.x.toFixed(2)}, ${beamDir.y.toFixed(2)}, ${beamDir.z.toFixed(2)})`);

    const beamGroup = rig.backpackFlashlight.flashlightGroup.getObjectByName('Evan_FlashlightBeamRig');
    assert.equal(beamGroup?.visible, true);
  } finally {
    rig.dispose();
  }
});

test('Shots 10 & 11: overhead descent sweeping beam right into void, then locked empty stairwell & fade to black', () => {
  const eval10Start = evaluateFilmAtTime(117.0);
  const eval10Mid = evaluateFilmAtTime(120.5);
  const eval10Void = evaluateFilmAtTime(124.6);
  const eval11Start = evaluateFilmAtTime(125.0);
  const eval11Mid = evaluateFilmAtTime(131.0);
  const eval11FadeEnd = evaluateFilmAtTime(137.0);

  assert.equal(eval10Start.shot.code, '10');
  assert.equal(eval11Start.shot.code, '11');
  assert.equal(eval10Start.shot.durationSec, 8);
  assert.equal(eval11Start.shot.durationSec, 12);

  // Exact locked overhead match cut between Shot 10 and Shot 11
  assert.deepEqual(eval10Start.camera, eval11Start.camera);
  assert.deepEqual(eval11Start.camera, eval11FadeEnd.camera);
  assert.ok(eval10Start.lighting.subwayGlowMultiplier < 0.15, 'Fluorescent overhang tube stays off during Shot 10');
  assert.ok(eval11Mid.lighting.subwayGlowMultiplier > 0.25, 'Fluorescent tube weakly flickers back on in Shot 11');

  // Evan steps cautiously down consecutive treads (Y drops ~1.9m across 10 steps) & vanishes in void
  assert.ok(eval10Mid.evan.position[2] > eval10Start.evan.position[2] + 1.0);
  assert.ok(eval10Mid.evan.position[1] < eval10Start.evan.position[1] - 0.6);
  assert.ok(eval10Void.evan.position[1] < -1.8);
  assert.equal(eval10Void.evan.visible, false);
  assert.equal(eval10Void.evan.opacity, 0);
  assert.equal(eval11Start.evan.visible, false);

  // Screen-right (-X) wall beam sweep + dedicated stair-descent legs during Shot 10
  assert.ok((eval10Mid.evan.poseOverrides?.rightArmYawOffset ?? 0) < -0.35);
  assert.equal(eval10Mid.evan.poseOverrides?.lowerBodyPose, 'stair-descent');

  // Verify zero stance-foot sliding in 3D rig world space across Step 2 (1.04s..1.78s, Right foot anchored on Step 1)
  const rig = createEvanCharacterRig();
  try {
    const sampleFootWorld = (shotLocalSec: number, boneName: 'leftFoot' | 'rightFoot') => {
      const ev = evaluateFilmAtTime(117.0 + shotLocalSec);
      rig.root.position.set(...ev.evan.position);
      rig.root.rotation.set(0, ev.evan.rotationY, 0);
      rig.applyPose(
        ev.evan.pose,
        ev.evan.poseTimeSec,
        ev.evan.animated,
        ev.evan.poseOverrides,
      );
      rig.root.updateMatrixWorld(true);
      const pos = new THREE.Vector3();
      rig.skeletonRig.bones[boneName].getWorldPosition(pos);
      return pos;
    };

    const rStart = sampleFootWorld(1.12, 'rightFoot');
    const rMidSwing = sampleFootWorld(1.30, 'rightFoot');
    const rLand = sampleFootWorld(1.62, 'rightFoot');
    assert.ok(
      Math.abs(rStart.z - rMidSwing.z) < 0.005 && Math.abs(rStart.z - rLand.z) < 0.005,
      `Right stance boot must stay locked in Z on Step 1 without sliding: ${rStart.z.toFixed(4)} / ${rMidSwing.z.toFixed(4)} / ${rLand.z.toFixed(4)}`,
    );
    assert.ok(
      Math.abs(rStart.y - rLand.y) < 0.005 && Math.abs((rStart.y - 0.085) - -0.19) < 0.01,
      `Right stance boot sole must lock onto Step 1 (-0.19m), got ${(rStart.y - 0.085).toFixed(4)}`,
    );

    // Left foot lifts clear during swing then plants squarely onto Step 2 (-0.38m, +0.30m forward)
    const lMidSwing = sampleFootWorld(1.28, 'leftFoot');
    const lLand = sampleFootWorld(1.56, 'leftFoot');
    assert.ok(lMidSwing.y - 0.085 > -0.16, `Left swing foot lifts clear over Step 1 nosing, soleY=${(lMidSwing.y - 0.085).toFixed(3)}`);
    assert.ok(
      Math.abs((lLand.y - 0.085) - -0.38) < 0.01 && Math.abs(lLand.z - rLand.z - 0.30) < 0.015,
      `Left foot plants squarely onto Step 2 (-0.38m, +0.30m), got soleY=${(lLand.y - 0.085).toFixed(3)}, dz=${(lLand.z - rLand.z).toFixed(3)}`,
    );
  } finally {
    rig.dispose();
  }

  // Shot 10 camera frames top threshold, Evan descending, and right concrete wall cleanly
  const cam = new THREE.PerspectiveCamera(
    eval10Mid.camera.fov,
    FILM_ASPECT_RATIO,
    eval10Mid.camera.near,
    eval10Mid.camera.far,
  );
  cam.position.set(...eval10Mid.camera.position);
  cam.lookAt(...eval10Mid.camera.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const evanCenter = new THREE.Vector3(
    eval10Mid.evan.position[0],
    eval10Mid.evan.position[1] + 0.9,
    eval10Mid.evan.position[2],
  ).project(cam);
  const westWall = new THREE.Vector3(-5.92, -1.2, 6.8).project(cam);
  assert.ok(Math.abs(evanCenter.x) < 0.12 && Math.abs(evanCenter.y) < 0.75);
  assert.ok(westWall.x > 0.14, `West (-X) wall appears on screen-right in overhead POV, got x=${westWall.x.toFixed(2)}`);

  // Shot 11 holds visible through 135.4s, then fades cleanly to black and audio silence at 2:17 (137s)
  assert.equal(eval11Start.masterFade, 1);
  assert.equal(eval11Mid.masterFade, 1);
  assert.ok(eval11FadeEnd.masterFade === 0);
  assert.equal(eval11FadeEnd.lighting.exposure, 0);
  assert.equal(eval11FadeEnd.audio.masterFade, 0);
});

test('Scene brightness defaults to 40% and scales lighting monotonically from 0% to 100%', () => {
  assert.equal(DEFAULT_FILM_BRIGHTNESS_PCT, 40);
  const l0 = evaluateFilmAtTime(2, { brightnessPct: 0 }).lighting;
  const l20 = evaluateFilmAtTime(2, { brightnessPct: 20 }).lighting;
  const l40 = evaluateFilmAtTime(2, { brightnessPct: 40 }).lighting;
  const l100 = evaluateFilmAtTime(2, { brightnessPct: 100 }).lighting;

  assert.equal(l20.exposure, 1.0);
  assert.ok(l0.exposure < l20.exposure && l20.exposure < l40.exposure && l40.exposure < l100.exposure);
  assert.ok(
    l0.keyIntensity < l20.keyIntensity &&
      l20.keyIntensity < l40.keyIntensity &&
      l40.keyIntensity < l100.keyIntensity,
  );
  assert.ok(
    l0.hemiIntensity < l20.hemiIntensity &&
      l20.hemiIntensity < l40.hemiIntensity &&
      l40.hemiIntensity < l100.hemiIntensity,
  );
  assert.ok(
    l0.heroLampMultiplier < l20.heroLampMultiplier &&
      l20.heroLampMultiplier < l40.heroLampMultiplier &&
      l40.heroLampMultiplier < l100.heroLampMultiplier,
  );
  assert.ok(l20.fogDensity > l40.fogDensity && l40.fogDensity > l100.fogDensity);
});

test('Shots 0a & 0b: wet footsteps step cleanly through 6s 0a, across cut into 6s 0b, and wrap on loop', () => {
  const early = collectFootstepCuesInRange('0a', 0, 2.3);
  assert.equal(early.length, 0);

  const active0a = collectFootstepCuesInRange('0a', 2.4, 6.0);
  assert.equal(active0a.length, 4);
  for (let i = 1; i < active0a.length; i++) {
    assert.ok(active0a[i].gain > active0a[i - 1].gain, '0a footsteps should rise in gain');
  }

  const active0b = collectFootstepCuesInRange('0b', 0, 6.0);
  assert.equal(active0b.length, 7);
  for (let i = 1; i < active0b.length; i++) {
    assert.ok(active0b[i].gain > active0b[i - 1].gain, '0b footsteps should rise in gain');
  }

  // Cross-shot cut 0a -> 0b must emit remaining 0a tail + opening 0b cue without loop wrap artifacts
  const crossCut = collectFootstepCuesForStep('0a', 5.4, '0b', 0.5);
  assert.deepEqual(
    crossCut.map((c) => c.timeSec),
    [5.55, 0.45],
  );

  // Single-shot loop wrap-around test for 6s 0b
  const wrapped = collectFootstepCuesForStep('0b', 5.7, '0b', 0.5);
  assert.deepEqual(
    wrapped.map((c) => c.timeSec),
    [5.84, 0.45],
  );

  // Shot 1a: 6 cadence-locked advancing footsteps across 6s + seamless 0b -> 1a stride handoff
  const active1a = collectFootstepCuesInRange('1a', 0, 6.0);
  assert.equal(active1a.length, 6);
  for (let i = 1; i < active1a.length; i++) {
    assert.ok(active1a[i].gain > active1a[i - 1].gain, '1a footsteps should rise toward lens');
  }
  const cut0bTo1a = collectFootstepCuesForStep('0b', 5.8, '1a', 0.8);
  assert.deepEqual(
    cut0bTo1a.map((c) => c.timeSec),
    [5.84, 0.73],
  );

  // Shot 1b: 7 footsteps across 6s including close foreground puddle splash cues + clean 1a -> 1b handoff
  const active1b = collectFootstepCuesInRange('1b', 0, 6.0);
  assert.equal(active1b.length, 7);
  const splashCues = active1b.filter((c) => c.kind === 'splash');
  assert.equal(splashCues.length, 2, 'Shot 1b should include close puddle splash cues');
  assert.ok(Math.max(...splashCues.map((c) => c.gain)) >= 0.9);
  const cut1aTo1b = collectFootstepCuesForStep('1a', 5.1, '1b', 0.2);
  assert.deepEqual(
    cut1aTo1b.map((c) => c.timeSec),
    [5.22, 0.12],
  );

  // Shot 1c: 8 receding footsteps across 7s + clean 1b -> 1c handoff
  const active1c = collectFootstepCuesInRange('1c', 0, 7.0);
  assert.equal(active1c.length, 8);
  for (let i = 1; i < active1c.length; i++) {
    assert.ok(active1c[i].gain < active1c[i - 1].gain, '1c footsteps should soften as Evan walks away');
  }
  const cut1bTo1c = collectFootstepCuesForStep('1b', 5.4, '1c', 0.5);
  assert.deepEqual(
    cut1bTo1c.map((c) => c.timeSec),
    [5.5, 0.4],
  );

  // Shot 02: 12 steady OTS footsteps across 11s + clean 1c -> 02 handoff
  const active02 = collectFootstepCuesInRange('02', 0, 11.0);
  assert.equal(active02.length, 12);
  assert.ok(active02.every((c) => c.pan < 0), 'Shot 02 steps track slightly left of right-shoulder mic');
  const cut1cTo02 = collectFootstepCuesForStep('1c', 6.5, '02', 0.7);
  assert.deepEqual(
    cut1cTo02.map((c) => c.timeSec),
    [6.68, 0.58],
  );

  // Shot 03: 11 continuous footsteps across all 10s (no stop) & zero First Call yet
  const active03 = collectFootstepCuesInRange('03', 0, 10.0);
  assert.equal(active03.length, 11);
  assert.ok(active03[active03.length - 1].timeSec > 9.0, 'Shot 03 footsteps continue past 0:47');
  const cut02To03 = collectFootstepCuesForStep('02', 10.4, '03', 0.5);
  assert.deepEqual(
    cut02To03.map((c) => c.timeSec),
    [10.46, 0.36],
  );
  assert.equal(collectEventCuesForStep('03', 4.9, '03', 5.05).length, 0);

  // Shot 04: 11 continuous footsteps across 10s + seamless 03 -> 04 handoff
  const active04 = collectFootstepCuesInRange('04', 0, 10.0);
  assert.equal(active04.length, 11);
  const cut03To04 = collectFootstepCuesForStep('03', 9.3, '04', 0.4);
  assert.deepEqual(
    cut03To04.map((c) => c.timeSec),
    [9.34, 0.24],
  );

  // Shot 05: 2 walk-in steps, First Call fires mid-stride at 1.05s before 1.55s stop, 2 walk-on steps
  const active05 = collectFootstepCuesInRange('05', 0, 8.0);
  assert.equal(active05.length, 4);
  assert.equal(collectFootstepCuesInRange('05', 1.5, 6.0).length, 0);
  const cut04To05 = collectFootstepCuesForStep('04', 9.2, '05', 0.2);
  assert.deepEqual(
    cut04To05.map((c) => c.timeSec),
    [9.22, 0.12],
  );
  assert.equal(collectEventCuesForStep('05', 1.5, '05', 1.6).length, 0);
  const firstCallEvents = collectEventCuesForStep('05', 1.0, '05', 1.1);
  assert.equal(firstCallEvents.length, 1);
  assert.equal(firstCallEvents[0].timeSec, 1.05);
  assert.equal(firstCallEvents[0].kind, 'first-call');
  assert.ok((firstCallEvents[0].pan ?? 0) < 0, 'First Call cue should pan toward left subway');

  // Shot 06: 7 walk-away steps halting by 6.2s + whispered "Evan..." Second Call at 5.5s (1:15.5)
  const active06 = collectFootstepCuesInRange('06', 0, 12.0);
  assert.equal(active06.length, 7);
  assert.equal(collectFootstepCuesInRange('06', 6.0, 12.0).length, 0);
  const cut05To06 = collectFootstepCuesForStep('05', 7.3, '06', 0.35);
  assert.deepEqual(
    cut05To06.map((c) => c.timeSec),
    [7.38, 0.28],
  );
  const secondCallEvents = collectEventCuesForStep('06', 5.45, '06', 5.55);
  assert.equal(secondCallEvents.length, 1);
  assert.equal(secondCallEvents[0].timeSec, 5.5);
  assert.equal(secondCallEvents[0].kind, 'second-call');
  assert.ok((secondCallEvents[0].pan ?? 0) < 0, 'Second Call cue should pan toward left subway');

  // Shot 07: silent hold/turn (0..6.1s), then 2 return steps (6.1..8.0s); Shot 8a: 6 crossing steps left-to-right; 8b..9c: silent stops
  assert.equal(collectFootstepCuesInRange('07', 0, 6.1).length, 0);
  const active07 = collectFootstepCuesInRange('07', 6.1, 8.0);
  assert.equal(active07.length, 2);
  const active8a = collectFootstepCuesInRange('8a', 0, 5.0);
  assert.equal(active8a.length, 6);
  assert.ok(active8a[0].pan < -0.3 && active8a[active8a.length - 1].pan > 0.1, '8a steps pan from left foreground onto right threshold');
  for (const code of ['8b', '8c', '9a', '9b', '9c']) {
    assert.equal(collectFootstepCuesInRange(code, 0, 5.0).length, 0, `Expected no footsteps in Shot ${code}`);
  }

  // Shots 9a..9c tactile breath & backpack/flashlight foley cues
  const breath9a = collectEventCuesForStep('9a', 0.85, '9a', 0.95);
  assert.deepEqual(breath9a.map((c) => c.kind), ['tense-breath']);

  const foley9b = collectEventCuesForStep('9a', 2.9, '9b', 2.0);
  assert.deepEqual(foley9b.map((c) => c.kind), ['pocket-brush', 'pocket-rustle']);

  const foley9c = collectEventCuesForStep('9b', 2.9, '9c', 1.5);
  assert.deepEqual(foley9c.map((c) => c.kind), ['flashlight-rustle']);

  // Shot 9d mechanical flashlight click cue + Shot 10 tread-synced echoing stair footsteps
  const click9d = collectEventCuesForStep('9c', 2.9, '9d', 0.4);
  assert.deepEqual(click9d.map((c) => c.kind), ['flashlight-click']);

  const steps10 = collectFootstepCuesInRange('10', 0, 8.0);
  assert.equal(steps10.length, 10);
  assert.ok(steps10.every((c) => c.kind === 'stair-echo'));
  assert.ok(steps10[steps10.length - 1].gain < steps10[0].gain, 'Descending stair steps recede quieter');
  assert.equal(collectFootstepCuesInRange('11', 0, 12.0).length, 0);
});

test('1080p MP4 Export: native 2520x1080 24fps frame math and full 2:17 offline audio cue coverage', () => {
  assert.equal(EXPORT_WIDTH, 2520);
  assert.equal(EXPORT_HEIGHT, 1080);
  assert.equal(EXPORT_FPS, 24);
  assert.ok(
    Math.abs(EXPORT_WIDTH / EXPORT_HEIGHT - FILM_ASPECT_RATIO) < 1e-6,
    'Export resolution matches native 21:9 cinema aspect ratio',
  );

  const durationSec = getMaxBuiltEndSec();
  assert.equal(durationSec, 137);
  const totalFrames = computeExportFrameCount(durationSec, EXPORT_FPS);
  assert.equal(totalFrames, 3288);

  let sumDurationUs = 0;
  let prevTs = -1;
  for (let i = 0; i < totalFrames; i++) {
    const ts = computeFrameTimestampUs(i, EXPORT_FPS);
    const dur = computeFrameDurationUs(i, EXPORT_FPS);
    assert.ok(ts > prevTs, `Frame ${i} timestamp must be strictly monotonic`);
    assert.ok(dur >= 41666 && dur <= 41667, `Expected ~41.67ms frame duration, got ${dur}`);
    prevTs = ts;
    sumDurationUs += dur;
  }
  assert.equal(sumDurationUs, 137_000_000, 'All 3,288 frame durations sum cleanly to 137s');

  const { footsteps, events } = getAllTimelineAudioCues();
  assert.ok(footsteps.length >= 60, `Expected full footstep sequence across film, got ${footsteps.length}`);
  assert.deepEqual(
    events.map((e) => e.kind),
    [
      'first-call',
      'second-call',
      'tense-breath',
      'pocket-brush',
      'pocket-rustle',
      'flashlight-rustle',
      'flashlight-click',
    ],
  );
  assert.ok(Math.abs(events[0].globalTimeSec - 63.05) < 1e-6);
  assert.ok(Math.abs(events[1].globalTimeSec - 75.5) < 1e-6);
  assert.ok(Math.abs(events[6].globalTimeSec - 113.3) < 1e-6);

  const automation = buildAudioAutomationTimeline(durationSec, DEFAULT_FILM_BRIGHTNESS_PCT);
  assert.equal(automation[0].timeSec, 0);
  assert.equal(automation[0].masterFade, 1);
  const lastPoint = automation[automation.length - 1];
  assert.equal(lastPoint.timeSec, 137);
  assert.equal(lastPoint.masterFade, 0, 'Offline audio envelope fades cleanly to silence at 2:17');
});

test('Beat-timed cut version maintains spatial continuity across all cuts and snaps Shot 9d click to 112.5s', () => {
  assert.equal(getMaxBuiltEndSec('beat-timed'), 136.5);

  // Seamless spatial continuity across walking transitions in beat-timed edit (0b->1a->1b->1c->02->03->04->05->06->07, 8a->8b)
  const continuousPairs: Array<[number, number]> = [
    [11.999, 12.0],
    [17.999, 18.0],
    [23.999, 24.0],
    [29.999, 30.0],
    [41.999, 42.0],
    [50.999, 51.0],
    [61.499, 61.5],
    [68.999, 69.0],
    [80.999, 81.0],
    [94.499, 94.5],
  ];
  for (const [beforeT, afterT] of continuousPairs) {
    const evBefore = evaluateFilmAtTime(beforeT, { cutVersion: 'beat-timed' });
    const evAfter = evaluateFilmAtTime(afterT, { cutVersion: 'beat-timed' });
    const gap = Math.hypot(
      evBefore.evan.position[0] - evAfter.evan.position[0],
      evBefore.evan.position[1] - evAfter.evan.position[1],
      evBefore.evan.position[2] - evAfter.evan.position[2],
    );
    assert.ok(
      gap < 0.05,
      `Spatial continuity broken across ${evBefore.shot.code}->${evAfter.shot.code} at ${afterT}s (gap=${gap.toFixed(4)}m)`,
    );
  }

  // Shot 9d opens right at 112.5s and triggers flashlight-click + beam immediately on downbeat
  const ev9dBeat = evaluateFilmAtTime(112.5, { cutVersion: 'beat-timed' });
  assert.equal(ev9dBeat.shot.code, '9d');
  assert.ok(ev9dBeat.flashlight.beamIntensity > 0);
  const beatEvents = getAllTimelineAudioCues('beat-timed').events;
  const clickBeat = beatEvents.find((e) => e.kind === 'flashlight-click');
  assert.equal(clickBeat?.globalTimeSec, 112.5);

  // Beat-timed end fades cleanly to silence at 136.5s
  const beatAuto = buildAudioAutomationTimeline(136.5, DEFAULT_FILM_BRIGHTNESS_PCT, 0.05, 'beat-timed');
  assert.equal(beatAuto[beatAuto.length - 1].timeSec, 136.5);
  assert.equal(beatAuto[beatAuto.length - 1].masterFade, 0);
});

test('Velocity motion blur normalizes shutter time-scale to 24fps and resets cleanly on cuts/scrubs', () => {
  // Export at 24fps yields exact 1.0 scale; paused dt=0 yields 0; 60fps scales up to preserve 24fps 180-deg shutter
  assert.equal(computeVelocityTimeScale(0), 0);
  assert.equal(computeVelocityTimeScale(-0.04), 0);
  assert.ok(Math.abs(computeVelocityTimeScale(1 / 24) - 1.0) < 1e-6);
  assert.ok(Math.abs(computeVelocityTimeScale(1 / 60) - 2.5) < 1e-6);

  assert.equal(
    shouldResetVelocityHistory({
      hasHistory: true,
      prevShotCode: '0b',
      nextShotCode: '0b',
      prevCutVersion: 'original',
      nextCutVersion: 'original',
      prevTimeSec: 8.0,
      nextTimeSec: 8.04167,
    }),
    false,
  );
  // Reset on shot cut
  assert.equal(
    shouldResetVelocityHistory({
      hasHistory: true,
      prevShotCode: '0b',
      nextShotCode: '1a',
      prevCutVersion: 'original',
      nextCutVersion: 'original',
      prevTimeSec: 11.98,
      nextTimeSec: 12.01,
    }),
    true,
  );
  // Reset on cut version toggle
  assert.equal(
    shouldResetVelocityHistory({
      hasHistory: true,
      prevShotCode: '0b',
      nextShotCode: '0b',
      prevCutVersion: 'original',
      nextCutVersion: 'beat-timed',
      prevTimeSec: 8.0,
      nextTimeSec: 8.0,
    }),
    true,
  );
  // Reset on backward scrub or large jump
  assert.equal(
    shouldResetVelocityHistory({
      hasHistory: true,
      prevShotCode: '02',
      nextShotCode: '02',
      prevCutVersion: 'original',
      nextCutVersion: 'original',
      prevTimeSec: 36.0,
      nextTimeSec: 35.9,
    }),
    true,
  );
  assert.equal(
    shouldResetVelocityHistory({
      hasHistory: true,
      prevShotCode: '02',
      nextShotCode: '02',
      prevCutVersion: 'original',
      nextCutVersion: 'original',
      prevTimeSec: 32.0,
      nextTimeSec: 34.0,
    }),
    true,
  );
});
