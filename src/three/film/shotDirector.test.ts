import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createEvanCharacterRig } from '../character';
import { roadSurfaceY } from '../environment/envStreetDetails';
import { ENV_STREET_BOUNDS } from '../types';
import {
  BUILT_SHOT_CODES,
  DEFAULT_FILM_BRIGHTNESS_PCT,
  collectFootstepCuesForStep,
  collectFootstepCuesInRange,
  computeShotTopGroundZ,
  evaluateFilmAtTime,
  getMaxBuiltEndSec,
  isShotBuilt,
} from './shotDirector';

test('Shot Director: Shots 0a, 0b, and 1a are active and subsequent shots remain queued', () => {
  assert.deepEqual([...BUILT_SHOT_CODES], ['0a', '0b', '1a']);
  assert.equal(isShotBuilt('0a'), true);
  assert.equal(isShotBuilt('0b'), true);
  assert.equal(isShotBuilt('1a'), true);
  assert.equal(isShotBuilt('1b'), false);
  assert.equal(isShotBuilt('11'), false);
  assert.equal(getMaxBuiltEndSec(), 21);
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
    16 / 9,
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
    16 / 9,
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
  const eval1aMid = evaluateFilmAtTime(16.5);
  const eval1aEnd = evaluateFilmAtTime(20.99);

  assert.equal(eval1aStart.shot.code, '1a');
  assert.equal(eval1aMid.shot.code, '1a');
  assert.equal(eval1aEnd.shot.code, '1a');
  assert.equal(eval1aMid.shot.durationSec, 9);

  // Low ground-level worm's-eye camera tilting slightly upward
  assert.ok(eval1aMid.camera.position[1] > 0.15 && eval1aMid.camera.position[1] < 0.35);
  assert.ok(eval1aMid.camera.target[1] > eval1aMid.camera.position[1]);
  assert.deepEqual(eval1aStart.camera, eval1aEnd.camera);
  assert.equal(eval1aMid.lighting.subwayGlowMultiplier, 0);

  // Seamless spatial continuity across 0b -> 1a and grounded forward stride
  assert.ok(
    Math.abs(eval1aStart.evan.position[2] - eval0bEnd.evan.position[2]) < 0.05,
    'Shot 1a starts seamlessly where Shot 0b ends',
  );
  assert.equal(eval1aStart.evan.opacity, 1);
  assert.equal(eval1aMid.evan.opacity, 1);
  assert.equal(eval1aMid.evan.pose, 'pockets-walk');
  assert.equal(eval1aMid.evan.expression, 'weary-neutral');
  assert.equal(eval1aMid.evan.animated, true);
  assert.ok(eval1aEnd.evan.position[2] <= -13.4 && eval1aEnd.evan.position[2] >= -14.0);

  for (const sample of [eval1aStart, eval1aMid, eval1aEnd]) {
    const [x, y, z] = sample.evan.position;
    assert.ok(Math.abs(y - roadSurfaceY(x, z)) < 1e-6);
  }

  // Verify puddle in lower foreground, hero lamp behind Evan's right shoulder, and Evan scaling up
  const cam = new THREE.PerspectiveCamera(
    eval1aMid.camera.fov,
    16 / 9,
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
  assert.ok(hStart >= 20 && hMid >= 30 && hEnd >= 55 && hEnd <= 80, `Unexpected heights: ${hStart.toFixed(1)}/${hMid.toFixed(1)}/${hEnd.toFixed(1)}`);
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

  // Shot 1a: 10 advancing footsteps across 9s + clean 0b -> 1a handoff
  const active1a = collectFootstepCuesInRange('1a', 0, 9.0);
  assert.equal(active1a.length, 10);
  for (let i = 1; i < active1a.length; i++) {
    assert.ok(active1a[i].gain > active1a[i - 1].gain, '1a footsteps should rise toward lens');
  }
  const cut0bTo1a = collectFootstepCuesForStep('0b', 5.8, '1a', 0.5);
  assert.deepEqual(
    cut0bTo1a.map((c) => c.timeSec),
    [5.84, 0.45],
  );
});
