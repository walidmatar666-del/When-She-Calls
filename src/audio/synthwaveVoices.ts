import type { SynthwaveScoreEvent } from './synthwaveScoreTimeline';

export interface SynthwaveBusRig {
  dryBus: GainNode;
  delaySend: GainNode;
  filterNode: BiquadFilterNode;
  sectionGain: GainNode;
  duckGain: GainNode;
  toggleGain: GainNode;
  padGain: GainNode;
  padOscs: OscillatorNode[];
  dispose: () => void;
}

function createPannedDest(
  ctx: BaseAudioContext,
  dest: AudioNode,
  pan: number,
  whenSec: number,
): AudioNode {
  if (typeof ctx.createStereoPanner !== 'function') return dest;
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), whenSec);
  panner.connect(dest);
  return panner;
}

/**
 * Builds the shared synthwave score mix bus:
 * dryBus + stereo ping-pong delay -> dynamic low-pass filter -> sectionGain -> duckGain -> toggleGain -> dest,
 * plus a continuous 3-voice detuned dark atmospheric pad.
 */
export function createSynthwaveBusRig(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startSec = 0,
  initialEnabled = true,
): SynthwaveBusRig {
  const toggleGain = ctx.createGain();
  toggleGain.gain.setValueAtTime(initialEnabled ? 1 : 0, startSec);
  toggleGain.connect(destination);

  const duckGain = ctx.createGain();
  duckGain.gain.setValueAtTime(1, startSec);
  duckGain.connect(toggleGain);

  const sectionGain = ctx.createGain();
  sectionGain.gain.setValueAtTime(0.65, startSec);
  sectionGain.connect(duckGain);

  const filterNode = ctx.createBiquadFilter();
  filterNode.type = 'lowpass';
  filterNode.frequency.setValueAtTime(1400, startSec);
  filterNode.Q.setValueAtTime(0.85, startSec);
  filterNode.connect(sectionGain);

  const dryBus = ctx.createGain();
  dryBus.gain.setValueAtTime(0.42, startSec);
  dryBus.connect(filterNode);

  // Stereo dotted-eighth / quarter ping-pong delay return
  const delaySend = ctx.createGain();
  delaySend.gain.setValueAtTime(1.0, startSec);

  const delayL = ctx.createDelay(1.0);
  delayL.delayTime.setValueAtTime(0.25, startSec);
  const delayR = ctx.createDelay(1.0);
  delayR.delayTime.setValueAtTime(0.375, startSec);

  const delayLp = ctx.createBiquadFilter();
  delayLp.type = 'lowpass';
  delayLp.frequency.setValueAtTime(2400, startSec);

  const fbL = ctx.createGain();
  fbL.gain.setValueAtTime(0.26, startSec);
  const fbR = ctx.createGain();
  fbR.gain.setValueAtTime(0.24, startSec);

  const delayReturn = ctx.createGain();
  delayReturn.gain.setValueAtTime(0.34, startSec);
  delayReturn.connect(filterNode);

  delaySend.connect(delayLp);
  delayLp.connect(delayL);
  delayLp.connect(delayR);

  delayL.connect(fbL);
  fbL.connect(delayR);
  delayR.connect(fbR);
  fbR.connect(delayL);

  if (typeof ctx.createStereoPanner === 'function') {
    const panL = ctx.createStereoPanner();
    panL.pan.setValueAtTime(-0.55, startSec);
    delayL.connect(panL);
    panL.connect(delayReturn);

    const panR = ctx.createStereoPanner();
    panR.pan.setValueAtTime(0.55, startSec);
    delayR.connect(panR);
    panR.connect(delayReturn);
  } else {
    delayL.connect(delayReturn);
    delayR.connect(delayReturn);
  }

  // Continuous 3-voice detuned dark atmospheric pad (G minor triad by default)
  const padLp = ctx.createBiquadFilter();
  padLp.type = 'lowpass';
  padLp.frequency.setValueAtTime(720, startSec);
  padLp.Q.setValueAtTime(0.7, startSec);

  const padGain = ctx.createGain();
  padGain.gain.setValueAtTime(0.08, startSec);
  padLp.connect(padGain);
  padGain.connect(dryBus);

  const padOscs: OscillatorNode[] = [];
  const defaultHz = [196.0, 233.08, 293.66]; // G3, Bb3, D4
  for (let i = 0; i < 3; i++) {
    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(defaultHz[i], startSec);
    oscA.detune.setValueAtTime(-7, startSec);
    oscA.connect(padLp);
    oscA.start(startSec);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(defaultHz[i], startSec);
    oscB.detune.setValueAtTime(7, startSec);
    oscB.connect(padLp);
    oscB.start(startSec);

    padOscs.push(oscA, oscB);
  }

  return {
    dryBus,
    delaySend,
    filterNode,
    sectionGain,
    duckGain,
    toggleGain,
    padGain,
    padOscs,
    dispose: () => {
      for (const osc of padOscs) {
        try {
          osc.stop();
        } catch {
          // Ignore already stopped oscillator
        }
      }
    },
  };
}

export function scheduleSynthKick(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  whenSec: number,
  velocity: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(148, whenSec);
  osc.frequency.exponentialRampToValueAtTime(52, whenSec + 0.045);
  osc.frequency.exponentialRampToValueAtTime(38, whenSec + 0.21);

  const peak = Math.max(0.02, Math.min(0.95, velocity * 0.85));
  gain.gain.setValueAtTime(0.0001, whenSec);
  gain.gain.linearRampToValueAtTime(peak, whenSec + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.23);

  osc.connect(gain);
  gain.connect(dryBus);
  osc.start(whenSec);
  osc.stop(whenSec + 0.24);

  // Crisp analog beater click
  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = 'triangle';
  clickOsc.frequency.setValueAtTime(1250, whenSec);
  clickOsc.frequency.exponentialRampToValueAtTime(220, whenSec + 0.018);

  clickGain.gain.setValueAtTime(0.0001, whenSec);
  clickGain.gain.linearRampToValueAtTime(peak * 0.28, whenSec + 0.002);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.022);

  clickOsc.connect(clickGain);
  clickGain.connect(dryBus);
  clickOsc.start(whenSec);
  clickOsc.stop(whenSec + 0.025);
}

export function scheduleMutedHeartbeatKick(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  whenSec: number,
  velocity: number,
): void {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(240, whenSec);
  lp.Q.setValueAtTime(0.7, whenSec);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(92, whenSec);
  osc.frequency.exponentialRampToValueAtTime(42, whenSec + 0.085);
  osc.frequency.exponentialRampToValueAtTime(34, whenSec + 0.30);

  const peak = Math.max(0.02, Math.min(0.88, velocity * 0.78));
  gain.gain.setValueAtTime(0.0001, whenSec);
  gain.gain.linearRampToValueAtTime(peak, whenSec + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.32);

  osc.connect(lp);
  lp.connect(gain);
  gain.connect(dryBus);
  osc.start(whenSec);
  osc.stop(whenSec + 0.34);
}

export function scheduleDarkRim(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  delaySend: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  velocity: number,
  rand: () => number = Math.random,
): void {
  const peak = Math.max(0.015, Math.min(0.65, velocity * 0.42));

  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(155, whenSec);
  body.frequency.exponentialRampToValueAtTime(98, whenSec + 0.11);

  bodyGain.gain.setValueAtTime(0.0001, whenSec);
  bodyGain.gain.linearRampToValueAtTime(peak * 0.55, whenSec + 0.01);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.16);

  body.connect(bodyGain);
  bodyGain.connect(dryBus);
  body.start(whenSec);
  body.stop(whenSec + 0.18);

  const brushSrc = ctx.createBufferSource();
  brushSrc.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1080, whenSec);
  bp.Q.setValueAtTime(1.1, whenSec);

  const brushGain = ctx.createGain();
  brushGain.gain.setValueAtTime(0.0001, whenSec);
  brushGain.gain.linearRampToValueAtTime(peak * 0.65, whenSec + 0.012);
  brushGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.19);

  brushSrc.connect(bp);
  bp.connect(brushGain);
  brushGain.connect(dryBus);
  brushGain.connect(delaySend);
  brushSrc.start(whenSec, rand() * 1.5, 0.21);
}

export function scheduleGatedSnare(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  velocity: number,
  rand: () => number = Math.random,
): void {
  const peak = Math.max(0.02, Math.min(0.85, velocity * 0.56));

  // Snappy 185 Hz drum body
  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(205, whenSec);
  body.frequency.exponentialRampToValueAtTime(132, whenSec + 0.09);

  bodyGain.gain.setValueAtTime(0.0001, whenSec);
  bodyGain.gain.linearRampToValueAtTime(peak * 0.58, whenSec + 0.004);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.13);

  body.connect(bodyGain);
  bodyGain.connect(dryBus);
  body.start(whenSec);
  body.stop(whenSec + 0.14);

  // Classic 80s gated noise plateau (holds wide then cuts sharply at ~210ms)
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = noiseBuf;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(920, whenSec);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(6400, whenSec);

  const gatedGain = ctx.createGain();
  gatedGain.gain.setValueAtTime(0.0001, whenSec);
  gatedGain.gain.linearRampToValueAtTime(peak * 0.85, whenSec + 0.005);
  gatedGain.gain.setValueAtTime(peak * 0.58, whenSec + 0.14);
  gatedGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.22);

  noiseSrc.connect(hp);
  hp.connect(lp);
  lp.connect(gatedGain);
  gatedGain.connect(dryBus);
  noiseSrc.start(whenSec, rand() * 1.6, 0.24);
}

export function scheduleSynthHat(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  velocity: number,
  open = false,
  rand: () => number = Math.random,
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(7200, whenSec);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(9800, whenSec);
  bp.Q.setValueAtTime(0.9, whenSec);

  const g = ctx.createGain();
  const peak = Math.max(0.008, Math.min(0.32, velocity * 0.19));
  const dur = open ? 0.19 : 0.052;
  g.gain.setValueAtTime(0.0001, whenSec);
  g.gain.linearRampToValueAtTime(peak, whenSec + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, whenSec + dur);

  src.connect(hp);
  hp.connect(bp);
  bp.connect(g);
  g.connect(createPannedDest(ctx, dryBus, 0.14, whenSec));
  src.start(whenSec, rand() * 2.0, dur + 0.02);
}

export function scheduleAnalogBass(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  whenSec: number,
  freqHz: number,
  durationSec: number,
  velocity: number,
  sectionCutoffHz: number,
  somber = false,
): void {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const envTop = somber
    ? Math.min(760, Math.max(220, sectionCutoffHz * 0.85))
    : Math.min(2600, Math.max(380, sectionCutoffHz * 1.15));
  const envBase = somber
    ? Math.min(280, Math.max(110, sectionCutoffHz * 0.26))
    : Math.min(620, Math.max(150, sectionCutoffHz * 0.34));
  filter.frequency.setValueAtTime(envTop, whenSec);
  filter.frequency.exponentialRampToValueAtTime(envBase, whenSec + durationSec * 0.85);
  filter.Q.setValueAtTime(somber ? 1.2 : 2.6, whenSec);

  const gain = ctx.createGain();
  const peak = Math.max(0.02, Math.min(0.62, velocity * (somber ? 0.42 : 0.44)));
  const attack = somber ? 0.024 : 0.008;
  gain.gain.setValueAtTime(0.0001, whenSec);
  gain.gain.linearRampToValueAtTime(peak, whenSec + attack);
  gain.gain.setValueAtTime(peak * 0.82, whenSec + Math.max(attack + 0.015, durationSec * 0.62));
  gain.gain.exponentialRampToValueAtTime(0.0001, whenSec + durationSec);

  const sawA = ctx.createOscillator();
  sawA.type = somber ? 'triangle' : 'sawtooth';
  sawA.frequency.setValueAtTime(freqHz, whenSec);
  sawA.detune.setValueAtTime(somber ? -3 : -5, whenSec);

  const sawB = ctx.createOscillator();
  sawB.type = 'sawtooth';
  sawB.frequency.setValueAtTime(freqHz, whenSec);
  sawB.detune.setValueAtTime(somber ? 3 : 5, whenSec);

  const sawBGain = ctx.createGain();
  sawBGain.gain.setValueAtTime(somber ? 0.42 : 1.0, whenSec);

  const sub = ctx.createOscillator();
  sub.type = somber ? 'sine' : 'triangle';
  sub.frequency.setValueAtTime(freqHz, whenSec);

  sawA.connect(filter);
  sawB.connect(sawBGain);
  sawBGain.connect(filter);
  sub.connect(filter);
  filter.connect(gain);
  gain.connect(dryBus);

  sawA.start(whenSec);
  sawB.start(whenSec);
  sub.start(whenSec);
  sawA.stop(whenSec + durationSec + 0.03);
  sawB.stop(whenSec + durationSec + 0.03);
  sub.stop(whenSec + durationSec + 0.03);
}

export function scheduleArpNote(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  delaySend: AudioNode,
  whenSec: number,
  freqHz: number,
  durationSec: number,
  velocity: number,
  pan: number,
  sectionCutoffHz: number,
  somber = false,
): void {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const top = somber
    ? Math.min(1850, Math.max(420, sectionCutoffHz * 1.45))
    : Math.min(4400, Math.max(520, sectionCutoffHz * 1.9));
  const floor = somber
    ? Math.min(620, Math.max(210, sectionCutoffHz * 0.45))
    : Math.min(1100, Math.max(260, sectionCutoffHz * 0.55));
  filter.frequency.setValueAtTime(top, whenSec);
  filter.frequency.exponentialRampToValueAtTime(floor, whenSec + durationSec);
  filter.Q.setValueAtTime(somber ? 1.2 : 2.0, whenSec);

  const gain = ctx.createGain();
  const peak = Math.max(0.01, Math.min(0.32, velocity * (somber ? 0.16 : 0.20)));
  gain.gain.setValueAtTime(0.0001, whenSec);
  gain.gain.linearRampToValueAtTime(peak, whenSec + (somber ? 0.018 : 0.006));
  gain.gain.exponentialRampToValueAtTime(0.0001, whenSec + durationSec);

  const oscA = ctx.createOscillator();
  oscA.type = somber ? 'triangle' : 'sawtooth';
  oscA.frequency.setValueAtTime(freqHz, whenSec);
  oscA.detune.setValueAtTime(somber ? -4 : -6, whenSec);

  const oscB = ctx.createOscillator();
  oscB.type = somber ? 'sine' : 'triangle';
  oscB.frequency.setValueAtTime(somber ? freqHz : freqHz * 2, whenSec);

  const shimmerGain = ctx.createGain();
  shimmerGain.gain.setValueAtTime(somber ? 0.35 : 0.26, whenSec);

  oscA.connect(filter);
  oscB.connect(shimmerGain);
  shimmerGain.connect(filter);
  filter.connect(gain);

  const panned = createPannedDest(ctx, dryBus, pan, whenSec);
  gain.connect(panned);
  gain.connect(delaySend);

  oscA.start(whenSec);
  oscB.start(whenSec);
  oscA.stop(whenSec + durationSec + 0.03);
  oscB.stop(whenSec + durationSec + 0.03);
}

export function scheduleDetunedLead(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  delaySend: AudioNode,
  whenSec: number,
  freqHz: number,
  durationSec: number,
  velocity: number,
  slideFromHz: number | undefined,
  sectionCutoffHz: number,
): void {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const peakCutoff = Math.min(5200, Math.max(950, sectionCutoffHz * 2.3));
  const sustainCutoff = Math.min(2600, Math.max(600, sectionCutoffHz * 1.1));
  filter.frequency.setValueAtTime(peakCutoff, whenSec);
  filter.frequency.exponentialRampToValueAtTime(
    sustainCutoff,
    whenSec + Math.min(0.28, durationSec * 0.45),
  );
  filter.Q.setValueAtTime(2.4, whenSec);

  const gain = ctx.createGain();
  const peak = Math.max(0.02, Math.min(0.38, velocity * 0.26));
  const attack = 0.022;
  const releaseStart = Math.max(whenSec + attack + 0.02, whenSec + durationSec - 0.14);
  gain.gain.setValueAtTime(0.0001, whenSec);
  gain.gain.linearRampToValueAtTime(peak, whenSec + attack);
  gain.gain.setValueAtTime(peak * 0.86, releaseStart);
  gain.gain.exponentialRampToValueAtTime(0.0001, whenSec + durationSec + 0.04);

  const sawL = ctx.createOscillator();
  sawL.type = 'sawtooth';
  sawL.detune.setValueAtTime(-11, whenSec);

  const sawR = ctx.createOscillator();
  sawR.type = 'sawtooth';
  sawR.detune.setValueAtTime(11, whenSec);

  const sqrBody = ctx.createOscillator();
  sqrBody.type = 'square';
  const sqrGain = ctx.createGain();
  sqrGain.gain.setValueAtTime(0.28, whenSec);

  if (slideFromHz && slideFromHz > 0) {
    const glideEnd = whenSec + Math.min(0.095, durationSec * 0.28);
    sawL.frequency.setValueAtTime(slideFromHz, whenSec);
    sawL.frequency.exponentialRampToValueAtTime(freqHz, glideEnd);
    sawR.frequency.setValueAtTime(slideFromHz, whenSec);
    sawR.frequency.exponentialRampToValueAtTime(freqHz, glideEnd);
    sqrBody.frequency.setValueAtTime(slideFromHz, whenSec);
    sqrBody.frequency.exponentialRampToValueAtTime(freqHz, glideEnd);
  } else {
    sawL.frequency.setValueAtTime(freqHz, whenSec);
    sawR.frequency.setValueAtTime(freqHz, whenSec);
    sqrBody.frequency.setValueAtTime(freqHz, whenSec);
  }

  // Subtle 5.5 Hz pitch vibrato entering after note settles
  const vibLfo = ctx.createOscillator();
  vibLfo.type = 'sine';
  vibLfo.frequency.setValueAtTime(5.5, whenSec);
  const vibDepth = ctx.createGain();
  vibDepth.gain.setValueAtTime(0, whenSec);
  vibDepth.gain.linearRampToValueAtTime(10, whenSec + Math.min(0.32, durationSec * 0.5));
  vibLfo.connect(vibDepth);
  vibDepth.connect(sawL.detune);
  vibDepth.connect(sawR.detune);

  sawL.connect(filter);
  sawR.connect(filter);
  sqrBody.connect(sqrGain);
  sqrGain.connect(filter);
  filter.connect(gain);

  gain.connect(createPannedDest(ctx, dryBus, -0.06, whenSec));
  gain.connect(delaySend);

  const stopSec = whenSec + durationSec + 0.06;
  sawL.start(whenSec);
  sawR.start(whenSec);
  sqrBody.start(whenSec);
  vibLfo.start(whenSec);
  sawL.stop(stopSec);
  sawR.stop(stopSec);
  sqrBody.stop(stopSec);
  vibLfo.stop(stopSec);
}

export function scheduleWeepingLead(
  ctx: BaseAudioContext,
  dryBus: AudioNode,
  delaySend: AudioNode,
  whenSec: number,
  freqHz: number,
  durationSec: number,
  velocity: number,
  slideFromHz: number | undefined,
  sectionCutoffHz: number,
): void {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const peakCutoff = Math.min(1850, Math.max(680, sectionCutoffHz * 1.45));
  const sustainCutoff = Math.min(920, Math.max(420, sectionCutoffHz * 0.72));
  filter.frequency.setValueAtTime(sustainCutoff * 0.82, whenSec);
  filter.frequency.linearRampToValueAtTime(
    peakCutoff,
    whenSec + Math.min(0.16, durationSec * 0.22),
  );
  filter.frequency.exponentialRampToValueAtTime(
    sustainCutoff,
    whenSec + Math.max(0.25, durationSec * 0.72),
  );
  filter.Q.setValueAtTime(1.6, whenSec);

  const gain = ctx.createGain();
  const peak = Math.max(0.02, Math.min(0.36, velocity * 0.25));
  const attack = Math.min(0.095, durationSec * 0.22);
  const releaseStart = Math.max(whenSec + attack + 0.03, whenSec + durationSec - 0.24);
  gain.gain.setValueAtTime(0.0001, whenSec);
  gain.gain.linearRampToValueAtTime(peak, whenSec + attack);
  gain.gain.setValueAtTime(peak * 0.88, releaseStart);
  gain.gain.exponentialRampToValueAtTime(0.0001, whenSec + durationSec + 0.14);

  const sawWarm = ctx.createOscillator();
  sawWarm.type = 'sawtooth';
  sawWarm.detune.setValueAtTime(-6, whenSec);

  const triCore = ctx.createOscillator();
  triCore.type = 'triangle';
  triCore.detune.setValueAtTime(5, whenSec);

  const sineSub = ctx.createOscillator();
  sineSub.type = 'sine';
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.35, whenSec);

  if (slideFromHz && slideFromHz > 0) {
    const glideEnd = whenSec + Math.min(0.19, durationSec * 0.32);
    sawWarm.frequency.setValueAtTime(slideFromHz, whenSec);
    sawWarm.frequency.exponentialRampToValueAtTime(freqHz, glideEnd);
    triCore.frequency.setValueAtTime(slideFromHz, whenSec);
    triCore.frequency.exponentialRampToValueAtTime(freqHz, glideEnd);
    sineSub.frequency.setValueAtTime(slideFromHz * 0.5, whenSec);
    sineSub.frequency.exponentialRampToValueAtTime(freqHz * 0.5, glideEnd);
  } else {
    sawWarm.frequency.setValueAtTime(freqHz, whenSec);
    triCore.frequency.setValueAtTime(freqHz, whenSec);
    sineSub.frequency.setValueAtTime(freqHz * 0.5, whenSec);
  }

  // Expressive slow 4.2 Hz weeping pitch vibrato entering softly
  const vibLfo = ctx.createOscillator();
  vibLfo.type = 'sine';
  vibLfo.frequency.setValueAtTime(4.2, whenSec);
  const vibDepth = ctx.createGain();
  vibDepth.gain.setValueAtTime(0, whenSec);
  vibDepth.gain.linearRampToValueAtTime(14, whenSec + Math.min(0.42, durationSec * 0.55));
  vibLfo.connect(vibDepth);
  vibDepth.connect(sawWarm.detune);
  vibDepth.connect(triCore.detune);

  sawWarm.connect(filter);
  triCore.connect(filter);
  sineSub.connect(subGain);
  subGain.connect(filter);
  filter.connect(gain);

  gain.connect(createPannedDest(ctx, dryBus, -0.04, whenSec));
  gain.connect(delaySend);

  const stopSec = whenSec + durationSec + 0.18;
  sawWarm.start(whenSec);
  triCore.start(whenSec);
  sineSub.start(whenSec);
  vibLfo.start(whenSec);
  sawWarm.stop(stopSec);
  triCore.stop(stopSec);
  sineSub.stop(stopSec);
  vibLfo.stop(stopSec);
}

export function scheduleScoreEvent(
  ctx: BaseAudioContext,
  rig: SynthwaveBusRig,
  noiseBuf: AudioBuffer,
  event: SynthwaveScoreEvent,
  sectionCutoffHz: number,
  whenSec: number,
  rand: () => number = Math.random,
): void {
  const isSomber = event.style === 'somber';
  switch (event.kind) {
    case 'kick':
      scheduleSynthKick(ctx, rig.dryBus, whenSec, event.velocity);
      break;
    case 'muted-kick':
      scheduleMutedHeartbeatKick(ctx, rig.dryBus, whenSec, event.velocity);
      break;
    case 'snare':
      scheduleGatedSnare(ctx, rig.dryBus, noiseBuf, whenSec, event.velocity, rand);
      break;
    case 'dark-rim':
      scheduleDarkRim(ctx, rig.dryBus, rig.delaySend, noiseBuf, whenSec, event.velocity, rand);
      break;
    case 'hat':
      scheduleSynthHat(ctx, rig.dryBus, noiseBuf, whenSec, event.velocity, Boolean(event.open), rand);
      break;
    case 'bass':
      scheduleAnalogBass(
        ctx,
        rig.dryBus,
        whenSec,
        event.freqHz,
        event.durationSec,
        event.velocity,
        sectionCutoffHz,
        isSomber,
      );
      break;
    case 'arp':
      scheduleArpNote(
        ctx,
        rig.dryBus,
        rig.delaySend,
        whenSec,
        event.freqHz,
        event.durationSec,
        event.velocity,
        event.pan ?? 0,
        sectionCutoffHz,
        isSomber,
      );
      break;
    case 'lead':
      if (isSomber) {
        scheduleWeepingLead(
          ctx,
          rig.dryBus,
          rig.delaySend,
          whenSec,
          event.freqHz,
          event.durationSec,
          event.velocity,
          event.slideFromHz,
          sectionCutoffHz,
        );
      } else {
        scheduleDetunedLead(
          ctx,
          rig.dryBus,
          rig.delaySend,
          whenSec,
          event.freqHz,
          event.durationSec,
          event.velocity,
          event.slideFromHz,
          sectionCutoffHz,
        );
      }
      break;
  }
}
