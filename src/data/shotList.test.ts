import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SHOTS,
  BEAT_TIMED_SHOTS,
  REFERENCE_SHEETS,
  filterShotsByAct,
  getShotsForCutVersion,
  getTotalRuntimeSec,
  formatSecondsClock,
  getShotAtTime,
  mapTimeBetweenCutVersions,
  buildStandaloneShotListHtml,
} from './shotList';

test('shot list sums to exactly 137 seconds (2:17) with contiguous timecodes', () => {
  assert.equal(SHOTS.length, 20);
  assert.equal(getTotalRuntimeSec(SHOTS), 137);
  assert.equal(formatSecondsClock(137), '2:17');

  let cursor = 0;
  for (const shot of SHOTS) {
    assert.equal(shot.startSec, cursor);
    assert.equal(shot.endSec - shot.startSec, shot.durationSec);
    cursor = shot.endSec;
  }
  assert.equal(cursor, 137);
});

test('beat-timed shot list aligns all 20 cuts to 80/120 BPM beats (~2:17) and maps cut times cleanly', () => {
  assert.equal(BEAT_TIMED_SHOTS.length, 20);
  assert.equal(getShotsForCutVersion('original'), SHOTS);
  assert.equal(getShotsForCutVersion('beat-timed'), BEAT_TIMED_SHOTS);
  assert.equal(getTotalRuntimeSec(BEAT_TIMED_SHOTS), 136.5);

  let cursor = 0;
  for (const shot of BEAT_TIMED_SHOTS) {
    assert.equal(shot.startSec, cursor);
    assert.ok(Math.abs(shot.endSec - shot.startSec - shot.durationSec) < 1e-6);
    if (shot.startSec < 112.5) {
      const beats = shot.startSec / 0.75;
      assert.ok(
        Math.abs(beats - Math.round(beats)) < 1e-6,
        `Shot ${shot.code} start ${shot.startSec}s is not on 80 BPM beat`,
      );
    } else {
      const bars = (shot.startSec - 112.5) / 2.0;
      assert.ok(
        Math.abs(bars - Math.round(bars)) < 1e-6,
        `Shot ${shot.code} start ${shot.startSec}s is not on 120 BPM bar`,
      );
    }
    cursor = shot.endSec;
  }
  assert.equal(cursor, 136.5);

  const shot9dBeat = BEAT_TIMED_SHOTS.find((s) => s.code === '9d');
  assert.equal(shot9dBeat?.startSec, 112.5);
  assert.equal(shot9dBeat?.endSec, 116.5);

  const mappedToBeat = mapTimeBetweenCutVersions(113.0, 'original', 'beat-timed');
  assert.equal(mappedToBeat, 112.5);
  const mappedMid9d = mapTimeBetweenCutVersions(115.0, 'original', 'beat-timed');
  assert.equal(mappedMid9d, 114.5);
  const roundTrip = mapTimeBetweenCutVersions(mappedMid9d, 'beat-timed', 'original');
  assert.ok(Math.abs(roundTrip - 115.0) < 1e-6);
});

test('approved storyboards (0a..11) live in accepted_shots and backup archive', () => {
  const approvedShots = SHOTS.filter((s) => Boolean(s.storyboardImage));
  assert.deepEqual(
    approvedShots.map((s) => s.code),
    ['0a', '0b', '1a', '1b', '1c', '02', '03', '04', '05', '06', '07', '8a', '8b', '8c', '9a', '9b', '9c', '9d', '10', '11'],
  );
  for (const shot of approvedShots) {
    const src = shot.storyboardImage;
    assert.ok(src && src.startsWith('/src/assets/accepted_shots/'));
    const diskPath = path.resolve(process.cwd(), src.slice(1));
    assert.equal(fs.existsSync(diskPath), true, `Missing file: ${diskPath}`);
    const backupPath = path.resolve(
      process.cwd(),
      'src/assets/accepted_shots_backup_non_dof',
      path.basename(src),
    );
    assert.equal(fs.existsSync(backupPath), true, `Missing non-DOF backup: ${backupPath}`);
  }
});

test('filterShotsByAct returns exact subsets for each act', () => {
  assert.equal(filterShotsByAct(SHOTS, 'all').length, 20);
  assert.equal(filterShotsByAct(SHOTS, 'street').length, 6);
  assert.equal(filterShotsByAct(SHOTS, 'first-call').length, 3);
  assert.equal(filterShotsByAct(SHOTS, 'descent').length, 11);
});

test('getShotAtTime resolves boundaries cleanly across the 137s timeline', () => {
  assert.equal(getShotAtTime(SHOTS, 0)?.code, '0a');
  assert.equal(getShotAtTime(SHOTS, 5.9)?.code, '0a');
  assert.equal(getShotAtTime(SHOTS, 6)?.code, '0b');
  assert.equal(getShotAtTime(SHOTS, 11.9)?.code, '0b');
  assert.equal(getShotAtTime(SHOTS, 12)?.code, '1a');
  assert.equal(getShotAtTime(SHOTS, 17.9)?.code, '1a');
  assert.equal(getShotAtTime(SHOTS, 19)?.code, '1b');
  assert.equal(getShotAtTime(SHOTS, 47)?.code, '03');
  assert.equal(getShotAtTime(SHOTS, 77)?.code, '06');
  assert.equal(getShotAtTime(SHOTS, 92)?.code, '8a');
  assert.equal(getShotAtTime(SHOTS, 96)?.code, '8b');
  assert.equal(getShotAtTime(SHOTS, 101)?.code, '8c');
  assert.equal(getShotAtTime(SHOTS, 105)?.code, '9a');
  assert.equal(getShotAtTime(SHOTS, 108)?.code, '9b');
  assert.equal(getShotAtTime(SHOTS, 111)?.code, '9c');
  assert.equal(getShotAtTime(SHOTS, 115)?.code, '9d');
  assert.equal(getShotAtTime(SHOTS, 120)?.code, '10');
  assert.equal(getShotAtTime(SHOTS, 127)?.code, '11');
  assert.equal(getShotAtTime(SHOTS, 136.5)?.code, '11');
});

test('reference sheets and standalone HTML export include 24fps, DOF assets, and compare UI', () => {
  assert.equal(REFERENCE_SHEETS.length, 4);
  const html = buildStandaloneShotListHtml(SHOTS);
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /Subway Call/);
  assert.match(html, /24 fps/);
  assert.match(html, /Original Baseline/);
  assert.match(html, /Cinematic DOF/);
  assert.match(html, /Evan\.\.\./);
  assert.match(html, /Slow Descent &amp; End Scene/);
  assert.match(html, /Empty Stairwell — Descended/);
  assert.match(html, /ArrowLeft/);
  assert.match(html, /ArrowRight/);
  assert.match(html, /\/src\/assets\/accepted_shots\/shot_04_blocked_34_1796650422560\.jpg/);

  const approvedDofShots = SHOTS.filter((s) => Boolean(s.dofStoryboardImage));
  assert.deepEqual(
    approvedDofShots.map((s) => s.code),
    ['1b', '02', '05', '06', '07', '9a'],
  );
  for (const shot of approvedDofShots) {
    const dofSrc = shot.dofStoryboardImage;
    assert.ok(dofSrc && dofSrc.startsWith('/src/assets/accepted_shots_dof/'));
    const diskPath = path.resolve(process.cwd(), dofSrc.slice(1));
    assert.equal(fs.existsSync(diskPath), true, `Missing approved DOF file: ${diskPath}`);
  }

  const dofShots = SHOTS.filter((s) => Boolean(s.dofStoryboardImage || s.dofWipStoryboardImage));
  assert.equal(dofShots.length, 6);
  for (const shot of dofShots) {
    const dofSrc = shot.dofStoryboardImage ?? shot.dofWipStoryboardImage;
    assert.ok(dofSrc);
    const diskPath = path.resolve(process.cwd(), dofSrc.slice(1));
    assert.equal(fs.existsSync(diskPath), true, `Missing DOF file: ${diskPath}`);
    assert.ok(html.includes(dofSrc), `Standalone HTML missing DOF frame for ${shot.code}`);
  }

  assert.match(html, /Compare Versions/);
});
