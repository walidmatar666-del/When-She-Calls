import { DEFAULT_CUT_VERSION, type FilmCutVersion } from '../data/shotList';
import {
  evaluateFilmAtTime,
  getAllTimelineAudioCues,
  getBuiltShots,
} from '../three/film/shotDirector';
import {
  buildPinkNoiseBuffer,
  createSeededRng,
  scheduleDropletPing,
  scheduleFirstCall,
  scheduleFlashlightClick,
  scheduleFlashlightDrawRustle,
  schedulePocketReachFoley,
  schedulePuddleSplashStep,
  scheduleSecondCall,
  scheduleStairFootstep,
  scheduleTenseBreath,
  scheduleWetFootstep,
} from './audioSynthesisHelpers';
import {
  computeMusicDuckMultiplierAtTime,
  DEFAULT_SCORE_MODE,
  evaluateMusicSectionAtTime,
  type FilmScoreMode,
  getFlashlightSwitchTimeSec,
  getMusicEventsInRange,
} from './synthwaveScoreTimeline';
import { createSynthwaveBusRig, scheduleScoreEvent } from './synthwaveVoices';

export const OFFLINE_AUDIO_SAMPLE_RATE = 48000;

export interface OfflineAudioAutomationPoint {
  timeSec: number;
  tunnelDroneGain: number;
  hum60HzGain: number;
  rainExteriorGain: number;
  masterFade: number;
}

export function buildAudioAutomationTimeline(
  durationSec: number,
  brightnessPct: number,
  stepSec = 0.05,
  cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION,
): OfflineAudioAutomationPoint[] {
  const sampleTimes = new Set<number>([0, durationSec]);
  for (let t = 0; t < durationSec; t += stepSec) {
    sampleTimes.add(Number(t.toFixed(4)));
  }
  for (const shot of getBuiltShots(cutVersion)) {
    if (shot.startSec > 0 && shot.startSec < durationSec) {
      sampleTimes.add(Math.max(0, shot.startSec - 0.001));
      sampleTimes.add(shot.startSec);
    }
  }

  const sortedTimes = Array.from(sampleTimes).sort((a, b) => a - b);
  return sortedTimes.map((timeSec) => {
    const ev = evaluateFilmAtTime(timeSec, { brightnessPct, cutVersion });
    return {
      timeSec,
      tunnelDroneGain: ev.audio.tunnelDroneGain,
      hum60HzGain: ev.audio.hum60HzGain,
      rainExteriorGain: ev.audio.rainExteriorGain,
      masterFade: ev.audio.masterFade ?? ev.masterFade ?? 1,
    };
  });
}

export interface OfflineSoundtrackOptions {
  durationSec: number;
  brightnessPct: number;
  volume?: number;
  sampleRate?: number;
  scoreMode?: FilmScoreMode;
  cutVersion?: FilmCutVersion;
  musicEnabled?: boolean;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

interface PendingChunkNodes {
  drainUntilSec: number;
  nodes: AudioNode[];
}

interface ScheduledDropletItem {
  timeSec: number;
  exteriorFactor: number;
}

function createTrackedAudioContext(
  ctx: OfflineAudioContext,
  trackedNodes: AudioNode[],
): BaseAudioContext {
  return new Proxy(ctx, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== 'function') {
        return value;
      }
      if (
        prop === 'createOscillator' ||
        prop === 'createBufferSource' ||
        prop === 'createGain' ||
        prop === 'createBiquadFilter' ||
        prop === 'createStereoPanner' ||
        prop === 'createDelay' ||
        prop === 'createDynamicsCompressor'
      ) {
        return (...args: unknown[]) => {
          const node = (value as (...a: unknown[]) => AudioNode).apply(target, args);
          trackedNodes.push(node);
          return node;
        };
      }
      return value.bind(target);
    },
  }) as unknown as BaseAudioContext;
}

function disconnectNodeGroup(nodes: AudioNode[]): void {
  for (let i = 0; i < nodes.length; i++) {
    try {
      nodes[i].disconnect();
    } catch {
      // Ignore already disconnected node
    }
  }
}

/**
 * Deterministically synthesizes the complete Subway Call soundtrack offline
 * at 48kHz stereo, matching all live ambience curves, active score mode, footsteps, calls, and Shot 11 blackout.
 */
export async function renderOfflineFilmSoundtrack({
  durationSec,
  brightnessPct,
  volume = 0.85,
  sampleRate = OFFLINE_AUDIO_SAMPLE_RATE,
  scoreMode,
  cutVersion = DEFAULT_CUT_VERSION,
  musicEnabled,
  signal,
  onProgress,
}: OfflineSoundtrackOptions): Promise<AudioBuffer> {
  const resolvedScoreMode: FilmScoreMode =
    scoreMode ?? (musicEnabled === false ? 'off' : DEFAULT_SCORE_MODE);
  const resolvedCutVersion: FilmCutVersion = cutVersion;
  if (typeof OfflineAudioContext === 'undefined') {
    throw new Error('OfflineAudioContext is not available in this browser.');
  }
  if (signal?.aborted) {
    throw new DOMException('Export cancelled by user.', 'AbortError');
  }

  const totalSamples = Math.max(1, Math.ceil(durationSec * sampleRate));
  const ctx = new OfflineAudioContext(2, totalSamples, sampleRate);
  const rand = createSeededRng(20261212);
  const noiseBuf = buildPinkNoiseBuffer(ctx, 3.0, rand);

  // Master -> Limiter -> Final Shot-11 Fade -> Destination
  const fadeGain = ctx.createGain();
  fadeGain.gain.setValueAtTime(1, 0);
  fadeGain.connect(ctx.destination);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.setValueAtTime(-1.5, 0);
  limiter.knee.setValueAtTime(6, 0);
  limiter.ratio.setValueAtTime(8, 0);
  limiter.attack.setValueAtTime(0.002, 0);
  limiter.release.setValueAtTime(0.12, 0);
  limiter.connect(fadeGain);

  const masterGain = ctx.createGain();
  const clampedVol = Math.max(0.05, Math.min(1, volume));
  masterGain.gain.setValueAtTime(clampedVol, 0);
  masterGain.connect(limiter);

  const bedGain = ctx.createGain();
  bedGain.gain.setValueAtTime(0, 0);
  bedGain.gain.linearRampToValueAtTime(1.0, 0.16);
  bedGain.connect(masterGain);

  // 1. Steady rain hiss with exterior shelter attenuation
  const rainSrc = ctx.createBufferSource();
  rainSrc.buffer = noiseBuf;
  rainSrc.loop = true;

  const rainHp = ctx.createBiquadFilter();
  rainHp.type = 'highpass';
  rainHp.frequency.setValueAtTime(620, 0);

  const rainLp = ctx.createBiquadFilter();
  rainLp.type = 'lowpass';
  rainLp.frequency.setValueAtTime(5400, 0);

  const rainBaseGain = ctx.createGain();
  rainBaseGain.gain.setValueAtTime(0.18, 0);

  const rainExteriorGain = ctx.createGain();
  rainExteriorGain.gain.setValueAtTime(1, 0);

  rainSrc.connect(rainHp);
  rainHp.connect(rainLp);
  rainLp.connect(rainBaseGain);
  rainBaseGain.connect(rainExteriorGain);
  rainExteriorGain.connect(bedGain);
  rainSrc.start(0);
  rainSrc.stop(durationSec);

  // 2. Low nocturnal city sub-drone (54 Hz + 81 Hz)
  const droneLp = ctx.createBiquadFilter();
  droneLp.type = 'lowpass';
  droneLp.frequency.setValueAtTime(140, 0);

  const droneGain = ctx.createGain();
  droneGain.gain.setValueAtTime(0.085, 0);

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(54, 0);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(81, 0);

  osc1.connect(droneLp);
  osc2.connect(droneLp);
  droneLp.connect(droneGain);
  droneGain.connect(bedGain);
  osc1.start(0);
  osc2.start(0);
  osc1.stop(durationSec);
  osc2.stop(durationSec);

  // 3. Modulated subterranean tunnel air draft drone
  const tunnelAirSrc = ctx.createBufferSource();
  tunnelAirSrc.buffer = noiseBuf;
  tunnelAirSrc.loop = true;

  const tunnelAirBand = ctx.createBiquadFilter();
  tunnelAirBand.type = 'bandpass';
  tunnelAirBand.frequency.setValueAtTime(155, 0);
  tunnelAirBand.Q.setValueAtTime(2.3, 0);

  const tunnelAirLp = ctx.createBiquadFilter();
  tunnelAirLp.type = 'lowpass';
  tunnelAirLp.frequency.setValueAtTime(340, 0);

  const tunnelAirGain = ctx.createGain();
  tunnelAirGain.gain.setValueAtTime(0, 0);

  tunnelAirSrc.connect(tunnelAirBand);
  tunnelAirBand.connect(tunnelAirLp);
  tunnelAirLp.connect(tunnelAirGain);
  tunnelAirGain.connect(bedGain);
  tunnelAirSrc.start(0);
  tunnelAirSrc.stop(durationSec);

  // 4. Modulated 60Hz fluorescent ballast hum (60 Hz + 120 Hz)
  const humLp = ctx.createBiquadFilter();
  humLp.type = 'lowpass';
  humLp.frequency.setValueAtTime(360, 0);

  const humGain = ctx.createGain();
  humGain.gain.setValueAtTime(0, 0);

  const hum60 = ctx.createOscillator();
  hum60.type = 'sawtooth';
  hum60.frequency.setValueAtTime(60, 0);

  const hum120 = ctx.createOscillator();
  hum120.type = 'triangle';
  hum120.frequency.setValueAtTime(120, 0);

  hum60.connect(humLp);
  hum120.connect(humLp);
  humLp.connect(humGain);
  humGain.connect(bedGain);
  hum60.start(0);
  hum120.start(0);
  hum60.stop(durationSec);
  hum120.stop(durationSec);

  // 5. Sample-accurate timeline parameter automation
  const automation = buildAudioAutomationTimeline(
    durationSec,
    brightnessPct,
    0.05,
    resolvedCutVersion,
  );
  for (let i = 0; i < automation.length; i++) {
    const pt = automation[i];
    if (i === 0) {
      tunnelAirGain.gain.setValueAtTime(pt.tunnelDroneGain * 0.28, pt.timeSec);
      humGain.gain.setValueAtTime(pt.hum60HzGain * 0.068, pt.timeSec);
      rainExteriorGain.gain.setValueAtTime(pt.rainExteriorGain, pt.timeSec);
      fadeGain.gain.setValueAtTime(pt.masterFade, pt.timeSec);
    } else {
      tunnelAirGain.gain.linearRampToValueAtTime(pt.tunnelDroneGain * 0.28, pt.timeSec);
      humGain.gain.linearRampToValueAtTime(pt.hum60HzGain * 0.068, pt.timeSec);
      rainExteriorGain.gain.linearRampToValueAtTime(pt.rainExteriorGain, pt.timeSec);
      fadeGain.gain.linearRampToValueAtTime(pt.masterFade, pt.timeSec);
    }
  }

  // 6. Continuous score bus & timeline automation
  const switchTime = getFlashlightSwitchTimeSec(resolvedCutVersion);
  const musicRig =
    resolvedScoreMode !== 'off' ? createSynthwaveBusRig(ctx, bedGain, 0, true) : null;
  if (musicRig) {
    const baseAutoTimes = buildAudioAutomationTimeline(
      durationSec,
      brightnessPct,
      0.025,
      resolvedCutVersion,
    ).map((pt) => pt.timeSec);
    const sampleTimeSet = new Set<number>(baseAutoTimes);
    if (resolvedScoreMode === 'dynamic' && switchTime < durationSec) {
      sampleTimeSet.add(Number((switchTime - 0.001).toFixed(4)));
      sampleTimeSet.add(switchTime);
    }
    const musicAutoTimes = Array.from(sampleTimeSet).sort((a, b) => a - b);
    const prevPadHz: [number, number, number] = [-1, -1, -1];
    for (let i = 0; i < musicAutoTimes.length; i++) {
      const t = musicAutoTimes[i];
      const section = evaluateMusicSectionAtTime(t, resolvedScoreMode, resolvedCutVersion);
      const duckMult = computeMusicDuckMultiplierAtTime(t, resolvedCutVersion);
      if (i === 0) {
        musicRig.sectionGain.gain.setValueAtTime(section.sectionGain, t);
        musicRig.filterNode.frequency.setValueAtTime(section.filterCutoffHz, t);
        musicRig.padGain.gain.setValueAtTime(section.padIntensity * 0.22, t);
        musicRig.duckGain.gain.setValueAtTime(duckMult, t);
      } else {
        musicRig.sectionGain.gain.linearRampToValueAtTime(section.sectionGain, t);
        musicRig.filterNode.frequency.linearRampToValueAtTime(section.filterCutoffHz, t);
        musicRig.padGain.gain.linearRampToValueAtTime(section.padIntensity * 0.22, t);
        musicRig.duckGain.gain.linearRampToValueAtTime(duckMult, t);
      }
      for (let p = 0; p < 3; p++) {
        if (section.padChordHz[p] !== prevPadHz[p]) {
          prevPadHz[p] = section.padChordHz[p];
          musicRig.padOscs[p * 2]?.frequency.setValueAtTime(section.padChordHz[p], t);
          musicRig.padOscs[p * 2 + 1]?.frequency.setValueAtTime(section.padChordHz[p], t);
        }
      }
    }
    for (const osc of musicRig.padOscs) {
      osc.stop(durationSec);
    }
  }

  // 7. Partition all transient events into 2-second quantum-aligned buckets with per-event node cleanup
  // so Chromium's OfflineAudioContext never evaluates thousands of idle AudioNodes across 137s.
  const QUANTUM_FRAMES = 128;
  const chunkFrames = Math.max(QUANTUM_FRAMES, Math.round((2.0 * sampleRate) / QUANTUM_FRAMES) * QUANTUM_FRAMES);
  const numChunks = Math.max(1, Math.ceil(totalSamples / chunkFrames));
  const getChunkIdx = (timeSec: number): number =>
    Math.min(numChunks - 1, Math.max(0, Math.floor((timeSec * sampleRate) / chunkFrames)));

  const dropletBuckets: ScheduledDropletItem[][] = Array.from({ length: numChunks }, () => []);
  for (let t = 0.18; t < durationSec - 0.15; t += 0.24) {
    if (rand() > 0.55) continue;
    const ev = evaluateFilmAtTime(t, { brightnessPct, cutVersion: resolvedCutVersion });
    const exteriorFactor = Math.min(1, ev.audio.rainExteriorGain);
    if (exteriorFactor > 0.05) {
      dropletBuckets[getChunkIdx(t)].push({ timeSec: t, exteriorFactor });
    }
  }

  const { footsteps, events } = getAllTimelineAudioCues(resolvedCutVersion);
  const footstepBuckets: typeof footsteps[] = Array.from({ length: numChunks }, () => []);
  for (const step of footsteps) {
    if (step.globalTimeSec < durationSec) {
      footstepBuckets[getChunkIdx(step.globalTimeSec)].push(step);
    }
  }

  const eventBuckets: typeof events[] = Array.from({ length: numChunks }, () => []);
  for (const cue of events) {
    if (cue.globalTimeSec < durationSec) {
      eventBuckets[getChunkIdx(cue.globalTimeSec)].push(cue);
    }
  }

  const scoreEvents =
    resolvedScoreMode !== 'off'
      ? getMusicEventsInRange(0, durationSec, true, resolvedScoreMode, resolvedCutVersion)
      : [];
  const scoreBuckets: typeof scoreEvents[] = Array.from({ length: numChunks }, () => []);
  for (const ev of scoreEvents) {
    if (ev.timeSec < durationSec) {
      scoreBuckets[getChunkIdx(ev.timeSec)].push(ev);
    }
  }

  const pendingCleanup: PendingChunkNodes[] = [];
  const scheduleWithCleanup = (drainUntilSec: number, fn: (tCtx: BaseAudioContext) => void): void => {
    const nodes: AudioNode[] = [];
    const tCtx = createTrackedAudioContext(ctx, nodes);
    fn(tCtx);
    if (nodes.length > 0) {
      pendingCleanup.push({ drainUntilSec, nodes });
    }
  };

  const scheduleChunk = (chunkIdx: number, currentTimeSec: number): void => {
    // Disconnect and release all upstream AudioNodes from already-finished events
    for (let i = pendingCleanup.length - 1; i >= 0; i--) {
      if (pendingCleanup[i].drainUntilSec <= currentTimeSec) {
        disconnectNodeGroup(pendingCleanup[i].nodes);
        pendingCleanup.splice(i, 1);
      }
    }

    const chunkRand = createSeededRng((20261213 + chunkIdx * 7919) >>> 0);
    const droplets = dropletBuckets[chunkIdx];
    const chunkSteps = footstepBuckets[chunkIdx];
    const chunkEvents = eventBuckets[chunkIdx];
    const chunkScore = scoreBuckets[chunkIdx];

    if (droplets.length > 0) {
      let maxDropEnd = currentTimeSec;
      scheduleWithCleanup(currentTimeSec + 2.3, (tCtx) => {
        for (const drop of droplets) {
          const whenSec = Math.max(currentTimeSec, drop.timeSec);
          scheduleDropletPing(tCtx, bedGain, whenSec, chunkRand, drop.exteriorFactor);
          maxDropEnd = Math.max(maxDropEnd, whenSec + 0.15);
        }
      });
      if (pendingCleanup.length > 0) {
        pendingCleanup[pendingCleanup.length - 1].drainUntilSec = maxDropEnd;
      }
    }

    for (const step of chunkSteps) {
      const whenSec = Math.max(currentTimeSec, step.globalTimeSec);
      const tailSec = step.kind === 'stair-echo' ? 0.6 : step.kind === 'splash' ? 0.5 : 0.3;
      scheduleWithCleanup(whenSec + tailSec, (tCtx) => {
        if (step.kind === 'splash') {
          schedulePuddleSplashStep(tCtx, masterGain, noiseBuf, whenSec, step.gain, step.pan, chunkRand);
        } else if (step.kind === 'stair-echo') {
          scheduleStairFootstep(tCtx, masterGain, noiseBuf, whenSec, step.gain, step.pan, chunkRand);
        } else {
          scheduleWetFootstep(tCtx, masterGain, noiseBuf, whenSec, step.gain, step.pan, chunkRand);
        }
      });
    }

    for (const cue of chunkEvents) {
      const whenSec = Math.max(currentTimeSec, cue.globalTimeSec);
      const pan = cue.pan ?? 0;
      const tailSec =
        cue.kind === 'first-call'
          ? 5.35
          : cue.kind === 'second-call'
            ? 2.45
            : cue.kind === 'tense-breath'
              ? 1.75
              : 0.65;
      scheduleWithCleanup(whenSec + tailSec, (tCtx) => {
        if (cue.kind === 'first-call') {
          scheduleFirstCall(tCtx, bedGain, noiseBuf, whenSec, pan, chunkRand);
        } else if (cue.kind === 'second-call') {
          scheduleSecondCall(tCtx, masterGain, noiseBuf, whenSec, pan, true);
        } else if (cue.kind === 'tense-breath') {
          scheduleTenseBreath(tCtx, masterGain, noiseBuf, whenSec, pan, chunkRand);
        } else if (cue.kind === 'pocket-brush') {
          schedulePocketReachFoley(tCtx, masterGain, noiseBuf, whenSec, pan, 'brush', chunkRand);
        } else if (cue.kind === 'pocket-rustle') {
          schedulePocketReachFoley(tCtx, masterGain, noiseBuf, whenSec, pan, 'zipper', chunkRand);
        } else if (cue.kind === 'flashlight-rustle') {
          scheduleFlashlightDrawRustle(tCtx, masterGain, noiseBuf, whenSec, pan, chunkRand);
        } else if (cue.kind === 'flashlight-click') {
          scheduleFlashlightClick(tCtx, masterGain, noiseBuf, whenSec, pan, chunkRand);
        }
      });
    }

    if (musicRig && chunkScore.length > 0) {
      for (const ev of chunkScore) {
        const whenSec = Math.max(currentTimeSec, ev.timeSec);
        const evSection = evaluateMusicSectionAtTime(
          ev.timeSec,
          resolvedScoreMode,
          resolvedCutVersion,
        );
        const tailSec = Math.max(0.4, ev.durationSec + 0.3);
        scheduleWithCleanup(whenSec + tailSec, (tCtx) => {
          scheduleScoreEvent(
            tCtx,
            musicRig,
            noiseBuf,
            ev,
            evSection.filterCutoffHz,
            whenSec,
            chunkRand,
          );
        });
      }
    }
  };

  // Schedule chunk 0 immediately before starting offline render
  scheduleChunk(0, 0);
  onProgress?.(0);

  if (typeof ctx.suspend === 'function' && typeof ctx.resume === 'function') {
    for (let chunkIdx = 1; chunkIdx < numChunks; chunkIdx++) {
      const suspendTimeSec = (chunkIdx * chunkFrames) / sampleRate;
      if (suspendTimeSec >= durationSec - 0.01) break;
      ctx.suspend(suspendTimeSec).then(() => {
        if (!signal?.aborted) {
          scheduleChunk(chunkIdx, ctx.currentTime);
          onProgress?.(Math.min(0.98, suspendTimeSec / durationSec));
        } else {
          while (pendingCleanup.length > 0) {
            const item = pendingCleanup.pop();
            if (item) disconnectNodeGroup(item.nodes);
          }
        }
        void ctx.resume();
      });
    }
  } else {
    for (let chunkIdx = 1; chunkIdx < numChunks; chunkIdx++) {
      const startSec = (chunkIdx * chunkFrames) / sampleRate;
      scheduleChunk(chunkIdx, startSec);
    }
  }

  const buffer = await ctx.startRendering();
  while (pendingCleanup.length > 0) {
    const item = pendingCleanup.pop();
    if (item) disconnectNodeGroup(item.nodes);
  }
  if (signal?.aborted) {
    throw new DOMException('Export cancelled by user.', 'AbortError');
  }
  onProgress?.(1);
  return buffer;
}
