import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SHOTS,
  REFERENCE_SHEETS,
  filterShotsByAct,
  getTotalRuntimeSec,
  formatSecondsClock,
  getShotAtTime,
  buildStandaloneShotListHtml,
} from './shotList';

test('shot list sums to exactly 138 seconds (2:18) with contiguous timecodes', () => {
  assert.equal(SHOTS.length, 20);
  assert.equal(getTotalRuntimeSec(SHOTS), 138);
  assert.equal(formatSecondsClock(138), '2:18');

  let cursor = 0;
  for (const shot of SHOTS) {
    assert.equal(shot.startSec, cursor);
    assert.equal(shot.endSec - shot.startSec, shot.durationSec);
    cursor = shot.endSec;
  }
  assert.equal(cursor, 138);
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

test('getShotAtTime resolves boundaries cleanly across the 138s timeline', () => {
  assert.equal(getShotAtTime(SHOTS, 0)?.code, '0a');
  assert.equal(getShotAtTime(SHOTS, 10)?.code, '0b');
  assert.equal(getShotAtTime(SHOTS, 27)?.code, '1b');
  assert.equal(getShotAtTime(SHOTS, 54)?.code, '03');
  assert.equal(getShotAtTime(SHOTS, 84)?.code, '06');
  assert.equal(getShotAtTime(SHOTS, 99)?.code, '8a');
  assert.equal(getShotAtTime(SHOTS, 104)?.code, '8b');
  assert.equal(getShotAtTime(SHOTS, 108)?.code, '8c');
  assert.equal(getShotAtTime(SHOTS, 112)?.code, '9a');
  assert.equal(getShotAtTime(SHOTS, 115)?.code, '9b');
  assert.equal(getShotAtTime(SHOTS, 118)?.code, '9c');
  assert.equal(getShotAtTime(SHOTS, 122)?.code, '9d');
  assert.equal(getShotAtTime(SHOTS, 128)?.code, '10');
  assert.equal(getShotAtTime(SHOTS, 134)?.code, '11');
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
