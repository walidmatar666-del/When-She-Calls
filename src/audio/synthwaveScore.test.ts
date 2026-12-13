import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllTimelineAudioCues } from '../three/film/shotDirector';
import {
  BAR_SEC,
  BEAT_TIMED_FLASHLIGHT_SWITCH_TIME_SEC,
  computeMusicDuckMultiplierAtTime,
  DEFAULT_SCORE_MODE,
  evaluateMusicSectionAtTime,
  FLASHLIGHT_SWITCH_TIME_SEC,
  getFlashlightSwitchTimeSec,
  getMusicEventsInRange,
  midiToHz,
  SCORE_BPM,
  SIXTEENTH_SEC,
  SOMBER_BAR_SEC,
  SOMBER_BPM,
  SOMBER_SIXTEENTH_SEC,
} from './synthwaveScoreTimeline';

test('Score defaults to Dynamic flashlight switch and preserves 80/120 BPM grids', () => {
  assert.equal(DEFAULT_SCORE_MODE, 'dynamic');
  assert.equal(FLASHLIGHT_SWITCH_TIME_SEC, 113.3);
  assert.equal(SOMBER_BPM, 80);
  assert.equal(SOMBER_SIXTEENTH_SEC, 0.1875);
  assert.equal(SOMBER_BAR_SEC, 3.0);

  assert.equal(SCORE_BPM, 120);
  assert.equal(SIXTEENTH_SEC, 0.125);
  assert.equal(BAR_SEC, 2.0);
  assert.ok(Math.abs(midiToHz(69) - 440) < 1e-6);
  assert.ok(Math.abs(midiToHz(55) - 195.9977) < 0.01); // G3
});

test('Dynamic score stays Somber Dark before 113.3s and snaps cleanly into Katana Synthwave on flashlight click', () => {
  const beforeClick = evaluateMusicSectionAtTime(113.29, 'dynamic');
  const somberBefore = evaluateMusicSectionAtTime(113.29, 'somber-dark');
  assert.deepEqual(beforeClick, somberBefore);

  const atClick = evaluateMusicSectionAtTime(FLASHLIGHT_SWITCH_TIME_SEC, 'dynamic');
  assert.ok(atClick.filterCutoffHz >= 1900);
  assert.ok(atClick.drumIntensity >= 0.9);
  assert.ok(atClick.leadIntensity >= 0.9);
  assert.ok(atClick.sectionGain >= 0.9);

  const fullDynamic = getMusicEventsInRange(0, 137, true, 'dynamic');
  const preClickEvents = fullDynamic.filter((e) => e.timeSec < FLASHLIGHT_SWITCH_TIME_SEC);
  const postClickEvents = fullDynamic.filter((e) => e.timeSec >= FLASHLIGHT_SWITCH_TIME_SEC);

  assert.ok(preClickEvents.length > 0 && preClickEvents.every((e) => e.style === 'somber'));
  assert.ok(postClickEvents.length > 0 && postClickEvents.every((e) => e.style === 'synthwave'));
  assert.ok(
    postClickEvents.some((e) => e.timeSec >= 125.0 && e.timeSec < 134.0 && e.kind === 'kick'),
    'Synthwave groove continues past Shot 10 into Shot 11',
  );

  // Synthwave drives strongly across Shot 10 (117..125s) and eases down across Shot 11 (125..137s)
  const shot10Mid = evaluateMusicSectionAtTime(121.0, 'dynamic');
  const shot11Early = evaluateMusicSectionAtTime(127.0, 'dynamic');
  const shot11End = evaluateMusicSectionAtTime(137.0, 'dynamic');
  assert.ok(shot10Mid.filterCutoffHz > 1650 && shot10Mid.drumIntensity >= 0.8);
  assert.ok(shot11Early.sectionGain > 0.7 && shot11Early.drumIntensity > 0.5);
  assert.equal(shot11End.sectionGain, 0);

  // Exact phase alignment at 113.300s (kick + bass + arp + climax lead drop together)
  const clickSimultaneous = postClickEvents.filter(
    (e) => Math.abs(e.timeSec - FLASHLIGHT_SWITCH_TIME_SEC) < 1e-6,
  );
  const kindsAtClick = new Set(clickSimultaneous.map((e) => e.kind));
  assert.ok(kindsAtClick.has('kick'));
  assert.ok(kindsAtClick.has('bass'));
  assert.ok(kindsAtClick.has('arp'));
  assert.ok(kindsAtClick.has('lead'));

  // Incremental chunk partitioning across exact click boundary and straddling the boundary
  const splitExactA = getMusicEventsInRange(0, FLASHLIGHT_SWITCH_TIME_SEC, true, 'dynamic');
  const splitExactB = getMusicEventsInRange(FLASHLIGHT_SWITCH_TIME_SEC, 137.0, false, 'dynamic');
  const combinedExact = getMusicEventsInRange(0, 137.0, true, 'dynamic');
  assert.equal(splitExactA.length + splitExactB.length, combinedExact.length);

  const splitStraddleA = getMusicEventsInRange(0, 113.2, true, 'dynamic');
  const splitStraddleB = getMusicEventsInRange(113.2, 113.4, false, 'dynamic');
  const combinedStraddle = getMusicEventsInRange(0, 113.4, true, 'dynamic');
  assert.equal(splitStraddleA.length + splitStraddleB.length, combinedStraddle.length);
});

test('Somber Dark score emits muted kicks, dark rims, and weeping portamento leads without harsh hats', () => {
  const intro = evaluateMusicSectionAtTime(3.0, 'somber-dark');
  assert.equal(intro.drumIntensity, 0);
  assert.ok(intro.padIntensity > 0.6 && intro.filterCutoffHz < 560);

  const walk = evaluateMusicSectionAtTime(30.0, 'somber-dark');
  assert.ok(walk.leadIntensity > 0.8 && walk.filterCutoffHz < 1000);

  const nameCall = evaluateMusicSectionAtTime(75.5, 'somber-dark');
  assert.equal(nameCall.drumIntensity, 0);
  assert.equal(nameCall.bassIntensity, 0);
  assert.equal(nameCall.arpIntensity, 0);
  assert.equal(nameCall.leadIntensity, 0);

  const descentStart = evaluateMusicSectionAtTime(117.5, 'somber-dark');
  const descentEnd = evaluateMusicSectionAtTime(124.5, 'somber-dark');
  assert.ok(descentEnd.filterCutoffHz < descentStart.filterCutoffHz * 0.35);

  const fadeEnd = evaluateMusicSectionAtTime(137.0, 'somber-dark');
  assert.equal(fadeEnd.sectionGain, 0);

  const somberEvents = getMusicEventsInRange(0, 137, true, 'somber-dark');
  assert.ok(somberEvents.some((e) => e.kind === 'muted-kick' && e.style === 'somber'));
  assert.ok(somberEvents.some((e) => e.kind === 'dark-rim' && e.style === 'somber'));
  assert.ok(
    somberEvents.some(
      (e) => e.kind === 'lead' && e.style === 'somber' && typeof e.slideFromHz === 'number',
    ),
  );
  assert.equal(
    somberEvents.some((e) => e.kind === 'hat'),
    false,
  );

  // Zero rhythmic events emitted during Shot 06 whispered "Evan..." hold (75.3s..81.9s)
  assert.equal(getMusicEventsInRange(75.3, 81.9, false, 'somber-dark').length, 0);

  // Incremental Somber Dark playback chunks match full range exactly
  const chunkA = getMusicEventsInRange(0, 24.0, true, 'somber-dark');
  const chunkB = getMusicEventsInRange(24.0, 42.0, false, 'somber-dark');
  const combined = getMusicEventsInRange(0, 42.0, true, 'somber-dark');
  assert.equal(chunkA.length + chunkB.length, combined.length);
});

test('Katana Synthwave score choreography and Off silence mode behave deterministically', () => {
  const ots = evaluateMusicSectionAtTime(30.0, 'synthwave');
  assert.ok(ots.drumIntensity > 0.85 && ots.leadIntensity > 0.8 && ots.arpIntensity > 0.8);

  const firstCallFreeze = evaluateMusicSectionAtTime(63.5, 'synthwave');
  assert.equal(firstCallFreeze.drumIntensity, 0);
  assert.equal(firstCallFreeze.leadIntensity, 0);

  const climax = evaluateMusicSectionAtTime(94.0, 'synthwave');
  assert.equal(climax.drumIntensity, 1.0);
  assert.equal(climax.leadIntensity, 1.0);

  const fullEvents = getMusicEventsInRange(0, 137, true, 'synthwave');
  assert.ok(fullEvents.some((e) => e.kind === 'kick'));
  assert.ok(fullEvents.some((e) => e.kind === 'snare'));
  assert.ok(fullEvents.some((e) => e.kind === 'hat'));
  assert.ok(fullEvents.some((e) => e.kind === 'bass'));
  assert.ok(fullEvents.some((e) => e.kind === 'arp'));
  assert.ok(fullEvents.some((e) => e.kind === 'lead'));
  assert.equal(getMusicEventsInRange(75.3, 81.9, false, 'synthwave').length, 0);

  const offSection = evaluateMusicSectionAtTime(30.0, 'off');
  assert.equal(offSection.sectionGain, 0);
  assert.equal(getMusicEventsInRange(0, 137, true, 'off').length, 0);
});

test('Music ducking lowers gain smoothly under calls and close footsteps', () => {
  const quietGap = computeMusicDuckMultiplierAtTime(0.5);
  const duringFirstCall = computeMusicDuckMultiplierAtTime(63.2);
  const duringNameCall = computeMusicDuckMultiplierAtTime(75.8);
  const splashStep = getAllTimelineAudioCues().footsteps.find((f) => f.kind === 'splash');
  assert.ok(splashStep, 'Expected a Shot 1b splash footstep cue');
  const duringPuddleSplash = computeMusicDuckMultiplierAtTime(splashStep.globalTimeSec + 0.02);

  assert.equal(quietGap, 1.0);
  assert.ok(duringFirstCall < 0.4, `Expected strong ducking during First Call, got ${duringFirstCall}`);
  assert.ok(duringNameCall < 0.3, `Expected deep ducking during Name Call, got ${duringNameCall}`);
  assert.ok(duringPuddleSplash < 0.8, `Expected transient ducking on puddle splash, got ${duringPuddleSplash}`);

  // Sustained OST duck (~45%) from Evan's name call across Shots 07..9c until flashlight click
  for (const t of [84.0, 92.0, 100.5, 108.0, 112.9]) {
    const duck = computeMusicDuckMultiplierAtTime(t, 'original');
    assert.ok(
      duck >= 0.43 && duck <= 0.47,
      `Expected sustained ~45% duck before flashlight click at t=${t}s, got ${duck}`,
    );
  }
  const postClickOriginal = computeMusicDuckMultiplierAtTime(
    FLASHLIGHT_SWITCH_TIME_SEC + 0.3,
    'original',
  );
  assert.ok(
    postClickOriginal > 0.95,
    `Expected OST to release back to full gain after click, got ${postClickOriginal}`,
  );
});

test('Beat-timed score switches cleanly at 112.5s downbeat and sustains ~45% duck until click', () => {
  assert.equal(BEAT_TIMED_FLASHLIGHT_SWITCH_TIME_SEC, 112.5);
  assert.equal(getFlashlightSwitchTimeSec('original'), 113.3);
  assert.equal(getFlashlightSwitchTimeSec('beat-timed'), 112.5);

  const beforeBeatClick = evaluateMusicSectionAtTime(112.49, 'dynamic', 'beat-timed');
  const somberBefore = evaluateMusicSectionAtTime(112.49, 'somber-dark', 'beat-timed');
  assert.deepEqual(beforeBeatClick, somberBefore);

  const atBeatClick = evaluateMusicSectionAtTime(112.5, 'dynamic', 'beat-timed');
  assert.ok(atBeatClick.filterCutoffHz >= 1900);
  assert.ok(atBeatClick.drumIntensity >= 0.9);
  assert.ok(atBeatClick.leadIntensity >= 0.9);

  const beatDynamic = getMusicEventsInRange(0, 136.5, true, 'dynamic', 'beat-timed');
  const preClick = beatDynamic.filter((e) => e.timeSec < 112.5);
  const postClick = beatDynamic.filter((e) => e.timeSec >= 112.5);
  assert.ok(preClick.length > 0 && preClick.every((e) => e.style === 'somber'));
  assert.ok(postClick.length > 0 && postClick.every((e) => e.style === 'synthwave'));

  // Exact beat-timed ducking hold until 112.5s flashlight click
  assert.ok(Math.abs(computeMusicDuckMultiplierAtTime(95.0, 'beat-timed') - 0.45) < 0.02);
  assert.ok(Math.abs(computeMusicDuckMultiplierAtTime(112.0, 'beat-timed') - 0.45) < 0.02);
  assert.ok(computeMusicDuckMultiplierAtTime(112.8, 'beat-timed') > 0.95);
});
