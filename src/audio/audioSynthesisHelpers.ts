/**
 * Pure Web Audio procedural synthesis building blocks shared by both real-time playback
 * and deterministic OfflineAudioContext MP4 soundtrack rendering.
 */

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildPinkNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec = 3.0,
  rand: () => number = Math.random,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = rand() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.18));
  }
  return buffer;
}

function createPannedTarget(
  ctx: BaseAudioContext,
  destination: AudioNode,
  pan: number,
  whenSec: number,
): AudioNode {
  if (typeof ctx.createStereoPanner !== 'function') return destination;
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), whenSec);
  panner.connect(destination);
  return panner;
}

export function scheduleDropletPing(
  ctx: BaseAudioContext,
  target: AudioNode,
  whenSec: number,
  rand: () => number = Math.random,
  gainMultiplier = 1,
): void {
  const peak = (0.0101 + rand() * 0.0079) * gainMultiplier;
  if (peak <= 0.0002) return;

  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const baseFreq = 950 + rand() * 1450;

  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq, whenSec);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, whenSec + 0.045);

  g.gain.setValueAtTime(0.0001, whenSec);
  g.gain.linearRampToValueAtTime(peak, whenSec + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.065);

  osc.connect(g);
  g.connect(target);
  osc.start(whenSec);
  osc.stop(whenSec + 0.07);
}

export function scheduleWetFootstep(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  gain = 0.15,
  pan = 0,
  rand: () => number = Math.random,
): void {
  const outputNode = createPannedTarget(ctx, destination, pan, whenSec);

  const thudOsc = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thudOsc.type = 'sine';
  thudOsc.frequency.setValueAtTime(115, whenSec);
  thudOsc.frequency.exponentialRampToValueAtTime(46, whenSec + 0.09);

  thudGain.gain.setValueAtTime(0.0001, whenSec);
  thudGain.gain.linearRampToValueAtTime(gain * 0.72, whenSec + 0.012);
  thudGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.11);

  thudOsc.connect(thudGain);
  thudGain.connect(outputNode);
  thudOsc.start(whenSec);
  thudOsc.stop(whenSec + 0.12);

  const splashSrc = ctx.createBufferSource();
  splashSrc.buffer = noiseBuf;
  const splashFilter = ctx.createBiquadFilter();
  splashFilter.type = 'bandpass';
  splashFilter.frequency.setValueAtTime(1850, whenSec);
  splashFilter.Q.setValueAtTime(1.1, whenSec);

  const splashGain = ctx.createGain();
  splashGain.gain.setValueAtTime(0.0001, whenSec);
  splashGain.gain.linearRampToValueAtTime(gain * 0.55, whenSec + 0.015);
  splashGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.125);

  splashSrc.connect(splashFilter);
  splashFilter.connect(splashGain);
  splashGain.connect(outputNode);
  splashSrc.start(whenSec, rand() * 1.8, 0.14);
}

export function schedulePuddleSplashStep(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  gain = 0.72,
  pan = 0.14,
  rand: () => number = Math.random,
): void {
  const outputNode = createPannedTarget(ctx, destination, pan, whenSec);

  const subOsc = ctx.createOscillator();
  const subGain = ctx.createGain();
  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(102, whenSec);
  subOsc.frequency.exponentialRampToValueAtTime(34, whenSec + 0.14);

  subGain.gain.setValueAtTime(0.0001, whenSec);
  subGain.gain.linearRampToValueAtTime(gain * 0.88, whenSec + 0.01);
  subGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.16);

  subOsc.connect(subGain);
  subGain.connect(outputNode);
  subOsc.start(whenSec);
  subOsc.stop(whenSec + 0.17);

  const spraySrc = ctx.createBufferSource();
  spraySrc.buffer = noiseBuf;
  const sprayBand = ctx.createBiquadFilter();
  sprayBand.type = 'bandpass';
  sprayBand.frequency.setValueAtTime(1450, whenSec);
  sprayBand.frequency.exponentialRampToValueAtTime(780, whenSec + 0.24);
  sprayBand.Q.setValueAtTime(0.7, whenSec);

  const sprayGain = ctx.createGain();
  sprayGain.gain.setValueAtTime(0.0001, whenSec);
  sprayGain.gain.linearRampToValueAtTime(gain * 0.78, whenSec + 0.014);
  sprayGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.27);

  spraySrc.connect(sprayBand);
  sprayBand.connect(sprayGain);
  sprayGain.connect(outputNode);
  spraySrc.start(whenSec, rand() * 1.4, 0.28);

  const fizzSrc = ctx.createBufferSource();
  fizzSrc.buffer = noiseBuf;
  const fizzHp = ctx.createBiquadFilter();
  fizzHp.type = 'highpass';
  fizzHp.frequency.setValueAtTime(2800, whenSec);

  const fizzGain = ctx.createGain();
  fizzGain.gain.setValueAtTime(0.0001, whenSec + 0.01);
  fizzGain.gain.linearRampToValueAtTime(gain * 0.42, whenSec + 0.025);
  fizzGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.22);

  fizzSrc.connect(fizzHp);
  fizzHp.connect(fizzGain);
  fizzGain.connect(outputNode);
  fizzSrc.start(whenSec, rand() * 1.5, 0.24);
}

export function scheduleFirstCall(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  pan = 0.08,
  rand: () => number = Math.random,
): void {
  const out = createPannedTarget(ctx, destination, pan, whenSec);

  const echoInput = ctx.createGain();
  echoInput.gain.setValueAtTime(1.0, whenSec);
  echoInput.connect(out);

  const delayA = ctx.createDelay(0.5);
  delayA.delayTime.setValueAtTime(0.115, whenSec);
  const delayB = ctx.createDelay(0.5);
  delayB.delayTime.setValueAtTime(0.245, whenSec);
  const echoFilter = ctx.createBiquadFilter();
  echoFilter.type = 'lowpass';
  echoFilter.frequency.setValueAtTime(1650, whenSec);
  const echoGainA = ctx.createGain();
  echoGainA.gain.setValueAtTime(0.36, whenSec);
  const echoGainB = ctx.createGain();
  echoGainB.gain.setValueAtTime(0.22, whenSec);

  echoInput.connect(delayA);
  delayA.connect(echoFilter);
  echoFilter.connect(echoGainA);
  echoGainA.connect(out);

  delayA.connect(delayB);
  delayB.connect(echoGainB);
  echoGainB.connect(out);

  const modOsc = ctx.createOscillator();
  modOsc.type = 'sine';
  modOsc.frequency.setValueAtTime(148, whenSec);
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(95, whenSec);
  modGain.gain.exponentialRampToValueAtTime(18, whenSec + 1.25);

  const railOscA = ctx.createOscillator();
  railOscA.type = 'triangle';
  railOscA.frequency.setValueAtTime(386, whenSec);
  railOscA.frequency.exponentialRampToValueAtTime(318, whenSec + 1.35);

  const railOscB = ctx.createOscillator();
  railOscB.type = 'sine';
  railOscB.frequency.setValueAtTime(614, whenSec);
  railOscB.frequency.exponentialRampToValueAtTime(524, whenSec + 1.2);

  modOsc.connect(modGain);
  modGain.connect(railOscA.frequency);
  modGain.connect(railOscB.frequency);

  const railBus = ctx.createGain();
  railBus.gain.setValueAtTime(0.0001, whenSec);
  railBus.gain.linearRampToValueAtTime(0.154, whenSec + 0.08);
  railBus.gain.exponentialRampToValueAtTime(0.0448, whenSec + 0.55);
  railBus.gain.exponentialRampToValueAtTime(0.0001, whenSec + 1.45);

  railOscA.connect(railBus);
  railOscB.connect(railBus);
  railBus.connect(echoInput);

  const scrapeNoise = ctx.createBufferSource();
  scrapeNoise.buffer = noiseBuf;
  const scrapeBp = ctx.createBiquadFilter();
  scrapeBp.type = 'bandpass';
  scrapeBp.frequency.setValueAtTime(1420, whenSec);
  scrapeBp.frequency.exponentialRampToValueAtTime(860, whenSec + 1.15);
  scrapeBp.Q.setValueAtTime(8.5, whenSec);

  const scrapeGain = ctx.createGain();
  scrapeGain.gain.setValueAtTime(0.0001, whenSec);
  scrapeGain.gain.linearRampToValueAtTime(0.252, whenSec + 0.07);
  scrapeGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 1.25);

  scrapeNoise.connect(scrapeBp);
  scrapeBp.connect(scrapeGain);
  scrapeGain.connect(echoInput);

  modOsc.start(whenSec);
  railOscA.start(whenSec);
  railOscB.start(whenSec);
  scrapeNoise.start(whenSec, rand() * 1.2, 1.3);
  modOsc.stop(whenSec + 1.5);
  railOscA.stop(whenSec + 1.5);
  railOscB.stop(whenSec + 1.5);

  const windSrc = ctx.createBufferSource();
  windSrc.buffer = noiseBuf;
  windSrc.loop = true;

  const windFormant1 = ctx.createBiquadFilter();
  windFormant1.type = 'bandpass';
  windFormant1.frequency.setValueAtTime(295, whenSec + 0.18);
  windFormant1.frequency.exponentialRampToValueAtTime(175, whenSec + 3.2);
  windFormant1.Q.setValueAtTime(3.0, whenSec);

  const windFormant2 = ctx.createBiquadFilter();
  windFormant2.type = 'bandpass';
  windFormant2.frequency.setValueAtTime(620, whenSec + 0.18);
  windFormant2.frequency.exponentialRampToValueAtTime(390, whenSec + 3.2);
  windFormant2.Q.setValueAtTime(2.6, whenSec);

  const windGain = ctx.createGain();
  windGain.gain.setValueAtTime(0.0001, whenSec + 0.15);
  windGain.gain.linearRampToValueAtTime(0.448, whenSec + 0.72);
  windGain.gain.exponentialRampToValueAtTime(0.154, whenSec + 2.1);
  windGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 3.45);

  windSrc.connect(windFormant1);
  windSrc.connect(windFormant2);
  windFormant1.connect(windGain);
  windFormant2.connect(windGain);
  windGain.connect(echoInput);
  windSrc.start(whenSec + 0.15);
  windSrc.stop(whenSec + 3.5);

  const humOsc1 = ctx.createOscillator();
  humOsc1.type = 'sawtooth';
  humOsc1.frequency.setValueAtTime(60, whenSec);
  const humOsc2 = ctx.createOscillator();
  humOsc2.type = 'triangle';
  humOsc2.frequency.setValueAtTime(120, whenSec);

  const humLp = ctx.createBiquadFilter();
  humLp.type = 'lowpass';
  humLp.frequency.setValueAtTime(420, whenSec);

  const humGain = ctx.createGain();
  humGain.gain.setValueAtTime(0.0001, whenSec);
  humGain.gain.linearRampToValueAtTime(0.095, whenSec + 0.06);
  humGain.gain.setValueAtTime(0.031, whenSec + 0.16);
  humGain.gain.setValueAtTime(0.087, whenSec + 0.24);
  humGain.gain.setValueAtTime(0.067, whenSec + 1.45);
  humGain.gain.setValueAtTime(0.025, whenSec + 1.58);
  humGain.gain.setValueAtTime(0.078, whenSec + 1.72);
  humGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 4.75);

  humOsc1.connect(humLp);
  humOsc2.connect(humLp);
  humLp.connect(humGain);
  humGain.connect(out);
  humOsc1.start(whenSec);
  humOsc2.start(whenSec);
  humOsc1.stop(whenSec + 4.8);
  humOsc2.stop(whenSec + 4.8);
}

export function scheduleSecondCall(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  pan = -0.3,
  includeOfflineFormantVoice = false,
): void {
  const out = createPannedTarget(ctx, destination, pan, whenSec);

  const echoInput = ctx.createGain();
  echoInput.gain.setValueAtTime(1.55, whenSec);
  echoInput.connect(out);

  const delay1 = ctx.createDelay(0.75);
  delay1.delayTime.setValueAtTime(0.145, whenSec);
  const delay2 = ctx.createDelay(0.75);
  delay2.delayTime.setValueAtTime(0.305, whenSec);
  const delay3 = ctx.createDelay(0.75);
  delay3.delayTime.setValueAtTime(0.47, whenSec);

  const cavernLp = ctx.createBiquadFilter();
  cavernLp.type = 'lowpass';
  cavernLp.frequency.setValueAtTime(1750, whenSec);

  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.56, whenSec);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.38, whenSec);
  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(0.24, whenSec);

  echoInput.connect(delay1);
  delay1.connect(cavernLp);
  cavernLp.connect(g1);
  g1.connect(out);

  delay1.connect(delay2);
  delay2.connect(g2);
  g2.connect(out);

  delay2.connect(delay3);
  delay3.connect(g3);
  g3.connect(out);

  const breathSrc = ctx.createBufferSource();
  breathSrc.buffer = noiseBuf;
  breathSrc.loop = true;

  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.setValueAtTime(620, whenSec + 0.04);
  f1.frequency.exponentialRampToValueAtTime(360, whenSec + 0.56);
  f1.frequency.exponentialRampToValueAtTime(265, whenSec + 1.38);
  f1.Q.setValueAtTime(4.2, whenSec);

  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.frequency.setValueAtTime(1840, whenSec + 0.04);
  f2.frequency.exponentialRampToValueAtTime(1180, whenSec + 0.56);
  f2.frequency.exponentialRampToValueAtTime(890, whenSec + 1.38);
  f2.Q.setValueAtTime(4.6, whenSec);

  const fAir = ctx.createBiquadFilter();
  fAir.type = 'bandpass';
  fAir.frequency.setValueAtTime(3100, whenSec);
  fAir.Q.setValueAtTime(1.8, whenSec);

  const whisperEnv = ctx.createGain();
  whisperEnv.gain.setValueAtTime(0.0001, whenSec);
  whisperEnv.gain.linearRampToValueAtTime(0.92, whenSec + 0.14);
  whisperEnv.gain.exponentialRampToValueAtTime(0.28, whenSec + 0.42);
  whisperEnv.gain.linearRampToValueAtTime(0.98, whenSec + 0.58);
  whisperEnv.gain.exponentialRampToValueAtTime(0.2, whenSec + 1.15);
  whisperEnv.gain.exponentialRampToValueAtTime(0.0001, whenSec + 1.56);

  const airEnv = ctx.createGain();
  airEnv.gain.setValueAtTime(0.0001, whenSec);
  airEnv.gain.linearRampToValueAtTime(0.34, whenSec + 0.16);
  airEnv.gain.exponentialRampToValueAtTime(0.0001, whenSec + 1.38);

  breathSrc.connect(f1);
  breathSrc.connect(f2);
  breathSrc.connect(fAir);
  f1.connect(whisperEnv);
  f2.connect(whisperEnv);
  fAir.connect(airEnv);
  whisperEnv.connect(echoInput);
  airEnv.connect(echoInput);
  breathSrc.start(whenSec + 0.02);
  breathSrc.stop(whenSec + 1.6);

  const subOsc = ctx.createOscillator();
  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(152, whenSec + 0.08);
  subOsc.frequency.exponentialRampToValueAtTime(114, whenSec + 1.25);

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.0001, whenSec + 0.08);
  subGain.gain.linearRampToValueAtTime(0.11, whenSec + 0.24);
  subGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 1.38);

  subOsc.connect(subGain);
  subGain.connect(echoInput);
  subOsc.start(whenSec + 0.08);
  subOsc.stop(whenSec + 1.42);

  if (includeOfflineFormantVoice) {
    // Offline substitute for window.speechSynthesis ("Eh... vuhnn...") using soft glottal harmonics
    const glottal = ctx.createOscillator();
    glottal.type = 'sawtooth';
    glottal.frequency.setValueAtTime(112, whenSec + 0.05);
    glottal.frequency.exponentialRampToValueAtTime(92, whenSec + 1.32);

    const vF1 = ctx.createBiquadFilter();
    vF1.type = 'bandpass';
    vF1.frequency.setValueAtTime(660, whenSec + 0.05);
    vF1.frequency.exponentialRampToValueAtTime(410, whenSec + 0.56);
    vF1.frequency.exponentialRampToValueAtTime(290, whenSec + 1.25);
    vF1.Q.setValueAtTime(6.0, whenSec);

    const vF2 = ctx.createBiquadFilter();
    vF2.type = 'bandpass';
    vF2.frequency.setValueAtTime(1780, whenSec + 0.05);
    vF2.frequency.exponentialRampToValueAtTime(1240, whenSec + 0.56);
    vF2.frequency.exponentialRampToValueAtTime(940, whenSec + 1.25);
    vF2.Q.setValueAtTime(7.5, whenSec);

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, whenSec + 0.05);
    voiceGain.gain.linearRampToValueAtTime(0.22, whenSec + 0.16);
    voiceGain.gain.exponentialRampToValueAtTime(0.06, whenSec + 0.44);
    voiceGain.gain.linearRampToValueAtTime(0.26, whenSec + 0.62);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 1.42);

    glottal.connect(vF1);
    glottal.connect(vF2);
    vF1.connect(voiceGain);
    vF2.connect(voiceGain);
    voiceGain.connect(echoInput);
    glottal.start(whenSec + 0.05);
    glottal.stop(whenSec + 1.46);
  }
}

export function scheduleTenseBreath(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  pan = 0,
  rand: () => number = Math.random,
): void {
  const out = createPannedTarget(ctx, destination, pan, whenSec);

  const inhaleSrc = ctx.createBufferSource();
  inhaleSrc.buffer = noiseBuf;
  const inhaleBp = ctx.createBiquadFilter();
  inhaleBp.type = 'bandpass';
  inhaleBp.frequency.setValueAtTime(980, whenSec);
  inhaleBp.frequency.exponentialRampToValueAtTime(1260, whenSec + 0.36);
  inhaleBp.Q.setValueAtTime(3.2, whenSec);

  const inhaleGain = ctx.createGain();
  inhaleGain.gain.setValueAtTime(0.0001, whenSec);
  inhaleGain.gain.linearRampToValueAtTime(0.18, whenSec + 0.16);
  inhaleGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.42);

  inhaleSrc.connect(inhaleBp);
  inhaleBp.connect(inhaleGain);
  inhaleGain.connect(out);
  inhaleSrc.start(whenSec, rand() * 1.2, 0.44);

  const exhaleSrc = ctx.createBufferSource();
  exhaleSrc.buffer = noiseBuf;
  const exhaleBp1 = ctx.createBiquadFilter();
  exhaleBp1.type = 'bandpass';
  exhaleBp1.frequency.setValueAtTime(640, whenSec + 0.56);
  exhaleBp1.frequency.exponentialRampToValueAtTime(460, whenSec + 1.42);
  exhaleBp1.Q.setValueAtTime(2.6, whenSec);

  const exhaleBp2 = ctx.createBiquadFilter();
  exhaleBp2.type = 'bandpass';
  exhaleBp2.frequency.setValueAtTime(1520, whenSec + 0.56);
  exhaleBp2.Q.setValueAtTime(3.0, whenSec);

  const exhaleGain = ctx.createGain();
  exhaleGain.gain.setValueAtTime(0.0001, whenSec + 0.56);
  exhaleGain.gain.linearRampToValueAtTime(0.24, whenSec + 0.72);
  exhaleGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 1.48);

  exhaleSrc.connect(exhaleBp1);
  exhaleSrc.connect(exhaleBp2);
  exhaleBp1.connect(exhaleGain);
  exhaleBp2.connect(exhaleGain);
  exhaleGain.connect(out);
  exhaleSrc.start(whenSec + 0.56, rand() * 1.1, 0.96);
}

export function schedulePocketReachFoley(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  pan = 0.08,
  phase: 'brush' | 'zipper' = 'brush',
  rand: () => number = Math.random,
): void {
  const out = createPannedTarget(ctx, destination, pan, whenSec);

  if (phase === 'brush') {
    const clothSrc = ctx.createBufferSource();
    clothSrc.buffer = noiseBuf;
    const clothBp = ctx.createBiquadFilter();
    clothBp.type = 'bandpass';
    clothBp.frequency.setValueAtTime(1480, whenSec);
    clothBp.frequency.exponentialRampToValueAtTime(2350, whenSec + 0.22);
    clothBp.Q.setValueAtTime(1.4, whenSec);

    const clothGain = ctx.createGain();
    clothGain.gain.setValueAtTime(0.0001, whenSec);
    clothGain.gain.linearRampToValueAtTime(0.32, whenSec + 0.045);
    clothGain.gain.exponentialRampToValueAtTime(0.08, whenSec + 0.22);
    clothGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.34);

    clothSrc.connect(clothBp);
    clothBp.connect(clothGain);
    clothGain.connect(out);
    clothSrc.start(whenSec, rand() * 1.3, 0.36);
    return;
  }

  const zipOsc = ctx.createOscillator();
  zipOsc.type = 'sawtooth';
  zipOsc.frequency.setValueAtTime(2200, whenSec);
  zipOsc.frequency.exponentialRampToValueAtTime(3900, whenSec + 0.16);

  const zipBp = ctx.createBiquadFilter();
  zipBp.type = 'bandpass';
  zipBp.frequency.setValueAtTime(3100, whenSec);
  zipBp.Q.setValueAtTime(4.5, whenSec);

  const zipGain = ctx.createGain();
  zipGain.gain.setValueAtTime(0.0001, whenSec);
  zipGain.gain.linearRampToValueAtTime(0.075, whenSec + 0.02);
  zipGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.19);

  zipOsc.connect(zipBp);
  zipBp.connect(zipGain);
  zipGain.connect(out);
  zipOsc.start(whenSec);
  zipOsc.stop(whenSec + 0.2);

  const rustleSrc = ctx.createBufferSource();
  rustleSrc.buffer = noiseBuf;
  const rustleBp = ctx.createBiquadFilter();
  rustleBp.type = 'bandpass';
  rustleBp.frequency.setValueAtTime(1250, whenSec + 0.04);
  rustleBp.frequency.exponentialRampToValueAtTime(920, whenSec + 0.38);
  rustleBp.Q.setValueAtTime(1.6, whenSec);

  const rustleGain = ctx.createGain();
  rustleGain.gain.setValueAtTime(0.0001, whenSec + 0.04);
  rustleGain.gain.linearRampToValueAtTime(0.36, whenSec + 0.12);
  rustleGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.42);

  rustleSrc.connect(rustleBp);
  rustleBp.connect(rustleGain);
  rustleGain.connect(out);
  rustleSrc.start(whenSec + 0.04, rand() * 1.4, 0.4);
}

export function scheduleFlashlightDrawRustle(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  pan = 0.08,
  rand: () => number = Math.random,
): void {
  const out = createPannedTarget(ctx, destination, pan, whenSec);

  const slideSrc = ctx.createBufferSource();
  slideSrc.buffer = noiseBuf;
  const slideBp = ctx.createBiquadFilter();
  slideBp.type = 'bandpass';
  slideBp.frequency.setValueAtTime(1380, whenSec);
  slideBp.frequency.exponentialRampToValueAtTime(1920, whenSec + 0.28);
  slideBp.Q.setValueAtTime(1.7, whenSec);

  const slideGain = ctx.createGain();
  slideGain.gain.setValueAtTime(0.0001, whenSec);
  slideGain.gain.linearRampToValueAtTime(0.34, whenSec + 0.08);
  slideGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.38);

  slideSrc.connect(slideBp);
  slideBp.connect(slideGain);
  slideGain.connect(out);
  slideSrc.start(whenSec, rand() * 1.2, 0.4);
}

export function scheduleFlashlightClick(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  pan = -0.15,
  rand: () => number = Math.random,
): void {
  const out = createPannedTarget(ctx, destination, pan, whenSec);

  const clickOsc = ctx.createOscillator();
  clickOsc.type = 'triangle';
  clickOsc.frequency.setValueAtTime(2150, whenSec);
  clickOsc.frequency.exponentialRampToValueAtTime(640, whenSec + 0.022);

  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.0001, whenSec);
  clickGain.gain.linearRampToValueAtTime(0.46, whenSec + 0.003);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.032);

  clickOsc.connect(clickGain);
  clickGain.connect(out);
  clickOsc.start(whenSec);
  clickOsc.stop(whenSec + 0.035);

  const latchSrc = ctx.createBufferSource();
  latchSrc.buffer = noiseBuf;
  const latchBp = ctx.createBiquadFilter();
  latchBp.type = 'bandpass';
  latchBp.frequency.setValueAtTime(3400, whenSec);
  latchBp.Q.setValueAtTime(2.8, whenSec);

  const latchGain = ctx.createGain();
  latchGain.gain.setValueAtTime(0.0001, whenSec);
  latchGain.gain.linearRampToValueAtTime(0.44, whenSec + 0.004);
  latchGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.045);

  latchSrc.connect(latchBp);
  latchBp.connect(latchGain);
  latchGain.connect(out);
  latchSrc.start(whenSec, rand() * 1.1, 0.05);

  const echoDelay = ctx.createDelay(0.4);
  echoDelay.delayTime.setValueAtTime(0.095, whenSec);
  const echoLp = ctx.createBiquadFilter();
  echoLp.type = 'lowpass';
  echoLp.frequency.setValueAtTime(1800, whenSec);
  const echoGain = ctx.createGain();
  echoGain.gain.setValueAtTime(0.32, whenSec);

  latchGain.connect(echoDelay);
  clickGain.connect(echoDelay);
  echoDelay.connect(echoLp);
  echoLp.connect(echoGain);
  echoGain.connect(out);
}

export function scheduleStairFootstep(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuf: AudioBuffer,
  whenSec: number,
  gain = 0.42,
  pan = 0,
  rand: () => number = Math.random,
): void {
  const out = createPannedTarget(ctx, destination, pan, whenSec);

  const bus = ctx.createGain();
  bus.gain.setValueAtTime(1.0, whenSec);
  bus.connect(out);

  const echoA = ctx.createDelay(0.5);
  echoA.delayTime.setValueAtTime(0.095, whenSec);
  const echoB = ctx.createDelay(0.5);
  echoB.delayTime.setValueAtTime(0.205, whenSec);
  const echoLp = ctx.createBiquadFilter();
  echoLp.type = 'lowpass';
  echoLp.frequency.setValueAtTime(1350, whenSec);
  const gA = ctx.createGain();
  gA.gain.setValueAtTime(0.38, whenSec);
  const gB = ctx.createGain();
  gB.gain.setValueAtTime(0.21, whenSec);

  bus.connect(echoA);
  echoA.connect(echoLp);
  echoLp.connect(gA);
  gA.connect(out);
  echoA.connect(echoB);
  echoB.connect(gB);
  gB.connect(out);

  const thudOsc = ctx.createOscillator();
  thudOsc.type = 'sine';
  thudOsc.frequency.setValueAtTime(128, whenSec);
  thudOsc.frequency.exponentialRampToValueAtTime(48, whenSec + 0.085);

  const thudGain = ctx.createGain();
  thudGain.gain.setValueAtTime(0.0001, whenSec);
  thudGain.gain.linearRampToValueAtTime(gain * 0.78, whenSec + 0.01);
  thudGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.11);

  thudOsc.connect(thudGain);
  thudGain.connect(bus);
  thudOsc.start(whenSec);
  thudOsc.stop(whenSec + 0.12);

  const gritSrc = ctx.createBufferSource();
  gritSrc.buffer = noiseBuf;
  const gritBp = ctx.createBiquadFilter();
  gritBp.type = 'bandpass';
  gritBp.frequency.setValueAtTime(1650, whenSec);
  gritBp.Q.setValueAtTime(1.1, whenSec);

  const gritGain = ctx.createGain();
  gritGain.gain.setValueAtTime(0.0001, whenSec);
  gritGain.gain.linearRampToValueAtTime(gain * 0.56, whenSec + 0.014);
  gritGain.gain.exponentialRampToValueAtTime(0.0001, whenSec + 0.14);

  gritSrc.connect(gritBp);
  gritBp.connect(gritGain);
  gritGain.connect(bus);
  gritSrc.start(whenSec, rand() * 1.4, 0.15);
}
