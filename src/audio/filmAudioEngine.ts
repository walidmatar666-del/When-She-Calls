import { DEFAULT_CUT_VERSION, type FilmCutVersion } from '../data/shotList';
import {
  computeMusicDuckMultiplierAtTime,
  DEFAULT_SCORE_MODE,
  evaluateMusicSectionAtTime,
  type FilmScoreMode,
  getFlashlightSwitchTimeSec,
  getMusicEventsInRange,
} from './synthwaveScoreTimeline';
import {
  createSynthwaveBusRig,
  scheduleScoreEvent,
  type SynthwaveBusRig,
} from './synthwaveVoices';

/**
 * Procedural Web Audio synthesizer for Subway Call.
 * Zero external audio assets: synthesizes continuous rain hiss, nocturnal city sub-drone,
 * stride-synced wet concrete footsteps, and a Katana Zero-inspired dynamic synthwave score.
 */
export class FilmAudioEngine {
  private ctx: AudioContext | null = null;
  private fadeGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private rainNoiseBuffer: AudioBuffer | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainExteriorGainNode: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private tunnelAirSource: AudioBufferSourceNode | null = null;
  private tunnelAirGainNode: GainNode | null = null;
  private humOsc60: OscillatorNode | null = null;
  private humOsc120: OscillatorNode | null = null;
  private humGainNode: GainNode | null = null;
  private musicRig: SynthwaveBusRig | null = null;
  private dropletTimer: number | null = null;

  private pendingTunnelDroneGain = 0;
  private pendingHum60HzGain = 0;
  private pendingRainExteriorGain = 1;
  private pendingMasterFade = 1;

  private isMuted = false;
  private scoreMode: FilmScoreMode = DEFAULT_SCORE_MODE;
  private cutVersion: FilmCutVersion = DEFAULT_CUT_VERSION;
  private volume = 0.72;
  private isPlaying = false;
  private disposed = false;

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const fade = ctx.createGain();
      fade.gain.setValueAtTime(this.pendingMasterFade, ctx.currentTime);
      fade.connect(ctx.destination);
      this.fadeGain = fade;

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.isMuted ? 0 : this.volume, ctx.currentTime);
      master.connect(fade);
      this.masterGain = master;

      const bed = ctx.createGain();
      bed.gain.setValueAtTime(0, ctx.currentTime);
      bed.connect(master);
      this.bedGain = bed;

      // Pre-build 3-second seamless noise buffer for rain hiss & wet footsteps
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 3.0);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.18));
      }
      this.rainNoiseBuffer = buffer;

      this.startAmbientLayers(ctx, bed, buffer);
      this.musicRig = createSynthwaveBusRig(ctx, bed, ctx.currentTime, this.scoreMode !== 'off');
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore autoplay restrictions until explicit user interaction
      });
    }

    return this.ctx;
  }

  private startAmbientLayers(
    ctx: AudioContext,
    bed: GainNode,
    noiseBuffer: AudioBuffer,
  ): void {
    // 1. Steady heavy rain hiss (band-shaped pink noise) with soffit/interior attenuation control
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;

    const rainHighpass = ctx.createBiquadFilter();
    rainHighpass.type = 'highpass';
    rainHighpass.frequency.setValueAtTime(620, ctx.currentTime);

    const rainLowpass = ctx.createBiquadFilter();
    rainLowpass.type = 'lowpass';
    rainLowpass.frequency.setValueAtTime(5400, ctx.currentTime);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.18, ctx.currentTime);

    const rainExterior = ctx.createGain();
    rainExterior.gain.setValueAtTime(this.pendingRainExteriorGain, ctx.currentTime);

    rainSrc.connect(rainHighpass);
    rainHighpass.connect(rainLowpass);
    rainLowpass.connect(rainGain);
    rainGain.connect(rainExterior);
    rainExterior.connect(bed);
    rainSrc.start();
    this.rainSource = rainSrc;
    this.rainExteriorGainNode = rainExterior;

    // 2. Low nocturnal city night sub-drone (54 Hz + 81 Hz)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(140, ctx.currentTime);

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.085, ctx.currentTime);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(54, ctx.currentTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(81, ctx.currentTime);

    osc1.connect(droneFilter);
    osc2.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(bed);
    osc1.start();
    osc2.start();
    this.droneOsc1 = osc1;
    this.droneOsc2 = osc2;

    // 3. Modulated subterranean tunnel air draft drone (activated as Evan turns & approaches stairs)
    const tunnelAirSrc = ctx.createBufferSource();
    tunnelAirSrc.buffer = noiseBuffer;
    tunnelAirSrc.loop = true;

    const tunnelAirBand = ctx.createBiquadFilter();
    tunnelAirBand.type = 'bandpass';
    tunnelAirBand.frequency.setValueAtTime(155, ctx.currentTime);
    tunnelAirBand.Q.setValueAtTime(2.3, ctx.currentTime);

    const tunnelAirLp = ctx.createBiquadFilter();
    tunnelAirLp.type = 'lowpass';
    tunnelAirLp.frequency.setValueAtTime(340, ctx.currentTime);

    const tunnelAirGain = ctx.createGain();
    tunnelAirGain.gain.setValueAtTime(this.pendingTunnelDroneGain * 0.28, ctx.currentTime);

    tunnelAirSrc.connect(tunnelAirBand);
    tunnelAirBand.connect(tunnelAirLp);
    tunnelAirLp.connect(tunnelAirGain);
    tunnelAirGain.connect(bed);
    tunnelAirSrc.start();
    this.tunnelAirSource = tunnelAirSrc;
    this.tunnelAirGainNode = tunnelAirGain;

    // 4. Modulated 60Hz fluorescent ballast hum (60 Hz + 120 Hz harmonic)
    const humLp = ctx.createBiquadFilter();
    humLp.type = 'lowpass';
    humLp.frequency.setValueAtTime(360, ctx.currentTime);

    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(this.pendingHum60HzGain * 0.068, ctx.currentTime);

    const hum60 = ctx.createOscillator();
    hum60.type = 'sawtooth';
    hum60.frequency.setValueAtTime(60, ctx.currentTime);

    const hum120 = ctx.createOscillator();
    hum120.type = 'triangle';
    hum120.frequency.setValueAtTime(120, ctx.currentTime);

    hum60.connect(humLp);
    hum120.connect(humLp);
    humLp.connect(humGain);
    humGain.connect(bed);
    hum60.start();
    hum120.start();
    this.humOsc60 = hum60;
    this.humOsc120 = hum120;
    this.humGainNode = humGain;

    // 5. Subtle randomized water droplet pings on asphalt puddles
    this.dropletTimer = window.setInterval(() => {
      if (!this.isPlaying || this.isMuted || !this.ctx || !this.bedGain) return;
      if (Math.random() > 0.55) return;
      this.triggerDropletPing(this.ctx, this.bedGain);
    }, 240);
  }

  private triggerDropletPing(ctx: AudioContext, target: GainNode): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const baseFreq = 950 + Math.random() * 1450;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.045);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.0101 + Math.random() * 0.0079, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(g);
    g.connect(target);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    if (playing) {
      const ctx = this.ensureContext();
      if (!ctx || !this.bedGain) return;
      const now = ctx.currentTime;
      this.bedGain.gain.cancelScheduledValues(now);
      this.bedGain.gain.setValueAtTime(this.bedGain.gain.value, now);
      this.bedGain.gain.linearRampToValueAtTime(1.0, now + 0.16);
    } else if (this.ctx && this.bedGain) {
      const now = this.ctx.currentTime;
      this.bedGain.gain.cancelScheduledValues(now);
      this.bedGain.gain.setValueAtTime(this.bedGain.gain.value, now);
      this.bedGain.gain.linearRampToValueAtTime(0.0, now + 0.12);
    }
    if (!playing) {
      this.cancelSpeech();
    }
  }

  private cancelSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech synthesis availability errors
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.cancelSpeech();
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(muted ? 0 : this.volume, now + 0.08);
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.max(0, Math.min(1, nextVolume));
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 0.06);
  }

  public setScoreMode(mode: FilmScoreMode): void {
    this.scoreMode = mode;
    if (!this.ctx || !this.musicRig) return;
    const now = this.ctx.currentTime;
    this.musicRig.toggleGain.gain.cancelScheduledValues(now);
    this.musicRig.toggleGain.gain.setValueAtTime(this.musicRig.toggleGain.gain.value, now);
    this.musicRig.toggleGain.gain.linearRampToValueAtTime(mode === 'off' ? 0 : 1, now + 0.12);
  }

  public setCutVersion(cutVersion: FilmCutVersion): void {
    this.cutVersion = cutVersion;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.setScoreMode(enabled ? DEFAULT_SCORE_MODE : 'off');
  }

  /**
   * Advances dynamic score automation (filter sweep, pad chord, call/footstep ducking)
   * and schedules drum/bass/arp/lead hits in real time for the active FilmScoreMode.
   */
  public stepMusicPlayback(
    prevGlobalSec: number,
    nextGlobalSec: number,
    isJumpOrWrap = false,
  ): void {
    const ctx = this.ctx;
    const rig = this.musicRig;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !rig || !noiseBuf) return;

    const now = ctx.currentTime;
    const section = evaluateMusicSectionAtTime(nextGlobalSec, this.scoreMode, this.cutVersion);
    const duckMult = computeMusicDuckMultiplierAtTime(nextGlobalSec, this.cutVersion);
    const switchTime = getFlashlightSwitchTimeSec(this.cutVersion);

    const isClickSnap =
      this.scoreMode === 'dynamic' &&
      !isJumpOrWrap &&
      prevGlobalSec < switchTime &&
      nextGlobalSec >= switchTime;
    const sectionTau = isClickSnap ? 0.012 : 0.045;
    const padGainTau = isClickSnap ? 0.018 : 0.08;
    const padFreqTau = isClickSnap ? 0.018 : 0.06;

    rig.filterNode.frequency.setTargetAtTime(section.filterCutoffHz, now, sectionTau);
    rig.sectionGain.gain.setTargetAtTime(section.sectionGain, now, sectionTau);
    rig.padGain.gain.setTargetAtTime(section.padIntensity * 0.22, now, padGainTau);
    rig.duckGain.gain.setTargetAtTime(duckMult, now, 0.025);

    for (let i = 0; i < 3; i++) {
      const hz = section.padChordHz[i];
      const oscA = rig.padOscs[i * 2];
      const oscB = rig.padOscs[i * 2 + 1];
      oscA?.frequency.setTargetAtTime(hz, now, padFreqTau);
      oscB?.frequency.setTargetAtTime(hz, now, padFreqTau);
    }

    if (!this.isPlaying || this.isMuted || this.scoreMode === 'off') return;
    if (isJumpOrWrap || nextGlobalSec < prevGlobalSec || nextGlobalSec - prevGlobalSec > 0.6) {
      return;
    }

    const includeZero = prevGlobalSec <= 0;
    const events = getMusicEventsInRange(
      Math.max(0, prevGlobalSec),
      nextGlobalSec,
      includeZero,
      this.scoreMode,
      this.cutVersion,
    );
    for (const ev of events) {
      const offsetInFrame = Math.max(0, Math.min(0.12, ev.timeSec - Math.max(0, prevGlobalSec)));
      const whenSec = now + 0.008 + offsetInFrame;
      scheduleScoreEvent(ctx, rig, noiseBuf, ev, section.filterCutoffHz, whenSec);
    }
  }

  /**
   * Smoothly modulates continuous subterranean air draft drone, 60Hz ballast hum,
   * exterior rain hiss attenuation, and Shot 11 end-of-film master fade-out.
   */
  public setTunnelAmbience(ambience: {
    tunnelDroneGain: number;
    hum60HzGain: number;
    rainExteriorGain?: number;
    masterFade?: number;
  }): void {
    this.pendingTunnelDroneGain = Math.max(0, Math.min(1, ambience.tunnelDroneGain));
    this.pendingHum60HzGain = Math.max(0, Math.min(1, ambience.hum60HzGain));
    this.pendingRainExteriorGain = Math.max(
      0,
      Math.min(1.25, ambience.rainExteriorGain ?? 1),
    );
    this.pendingMasterFade = Math.max(0, Math.min(1, ambience.masterFade ?? 1));
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tunnelAirGainNode?.gain.setTargetAtTime(
      this.pendingTunnelDroneGain * 0.28,
      now,
      0.08,
    );
    this.humGainNode?.gain.setTargetAtTime(this.pendingHum60HzGain * 0.068, now, 0.08);
    this.rainExteriorGainNode?.gain.setTargetAtTime(
      this.pendingRainExteriorGain,
      now,
      0.1,
    );
    this.fadeGain?.gain.setTargetAtTime(this.pendingMasterFade, now, 0.06);
  }

  /**
   * Triggers a wet concrete footstep transient: soft heel thud + damp splash noise burst.
   */
  public triggerWetFootstep(gain = 0.15, pan = 0): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;

    // Optional stereo placement
    const outputNode: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const panner = ctx.createStereoPanner();
            panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            panner.connect(master);
            return panner;
          })()
        : master;

    // 1. Muffled concrete heel thump
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(115, now);
    thudOsc.frequency.exponentialRampToValueAtTime(46, now + 0.09);

    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(gain * 0.72, now + 0.012);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    thudOsc.connect(thudGain);
    thudGain.connect(outputNode);
    thudOsc.start(now);
    thudOsc.stop(now + 0.12);

    // 2. Wet asphalt splash grit
    const splashSrc = ctx.createBufferSource();
    splashSrc.buffer = noiseBuf;
    const splashFilter = ctx.createBiquadFilter();
    splashFilter.type = 'bandpass';
    splashFilter.frequency.setValueAtTime(1850, now);
    splashFilter.Q.setValueAtTime(1.1, now);

    const splashGain = ctx.createGain();
    splashGain.gain.setValueAtTime(0.0001, now);
    splashGain.gain.linearRampToValueAtTime(gain * 0.55, now + 0.015);
    splashGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);

    splashSrc.connect(splashFilter);
    splashFilter.connect(splashGain);
    splashGain.connect(outputNode);
    splashSrc.start(now, Math.random() * 1.8, 0.14);
  }

  /**
   * Triggers a heavy close foreground puddle splash-step: deep boot-sole sub-impact,
   * broad layered water spray, and micro droplet scatter beside the camera lens.
   */
  public triggerPuddleSplashStep(gain = 0.72, pan = 0.14): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;

    const outputNode: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const panner = ctx.createStereoPanner();
            panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            panner.connect(master);
            return panner;
          })()
        : master;

    // 1. Heavy low-end boot-sole thud close to ground microphone
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(102, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.14);

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(gain * 0.88, now + 0.01);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    subOsc.connect(subGain);
    subGain.connect(outputNode);
    subOsc.start(now);
    subOsc.stop(now + 0.17);

    // 2. Broad puddle water displacement splash
    const spraySrc = ctx.createBufferSource();
    spraySrc.buffer = noiseBuf;
    const sprayBand = ctx.createBiquadFilter();
    sprayBand.type = 'bandpass';
    sprayBand.frequency.setValueAtTime(1450, now);
    sprayBand.frequency.exponentialRampToValueAtTime(780, now + 0.24);
    sprayBand.Q.setValueAtTime(0.7, now);

    const sprayGain = ctx.createGain();
    sprayGain.gain.setValueAtTime(0.0001, now);
    sprayGain.gain.linearRampToValueAtTime(gain * 0.78, now + 0.014);
    sprayGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);

    spraySrc.connect(sprayBand);
    sprayBand.connect(sprayGain);
    sprayGain.connect(outputNode);
    spraySrc.start(now, Math.random() * 1.4, 0.28);

    // 3. Crisp high-frequency water shimmer + scatter droplets
    const fizzSrc = ctx.createBufferSource();
    fizzSrc.buffer = noiseBuf;
    const fizzHp = ctx.createBiquadFilter();
    fizzHp.type = 'highpass';
    fizzHp.frequency.setValueAtTime(2800, now);

    const fizzGain = ctx.createGain();
    fizzGain.gain.setValueAtTime(0.0001, now + 0.01);
    fizzGain.gain.linearRampToValueAtTime(gain * 0.42, now + 0.025);
    fizzGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    fizzSrc.connect(fizzHp);
    fizzHp.connect(fizzGain);
    fizzGain.connect(outputNode);
    fizzSrc.start(now, Math.random() * 1.5, 0.24);
  }

  /**
   * Triggers the Shot 03 First Call cue at 0:47:
   * hollow metallic rail scrape, cold tunnel wind exhale, and 60Hz fluorescent flicker hum.
   */
  public triggerFirstCall(pan = 0.08): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const bed = this.bedGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !bed || !noiseBuf) return;

    const now = ctx.currentTime;

    const out: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const p = ctx.createStereoPanner();
            p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            p.connect(bed);
            return p;
          })()
        : bed;

    // Shared short subterranean delay bus for cold concrete stairwell reverb
    const echoInput = ctx.createGain();
    echoInput.gain.setValueAtTime(1.0, now);
    echoInput.connect(out);

    const delayA = ctx.createDelay(0.5);
    delayA.delayTime.setValueAtTime(0.115, now);
    const delayB = ctx.createDelay(0.5);
    delayB.delayTime.setValueAtTime(0.245, now);
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(1650, now);
    const echoGainA = ctx.createGain();
    echoGainA.gain.setValueAtTime(0.36, now);
    const echoGainB = ctx.createGain();
    echoGainB.gain.setValueAtTime(0.22, now);

    echoInput.connect(delayA);
    delayA.connect(echoFilter);
    echoFilter.connect(echoGainA);
    echoGainA.connect(out);

    delayA.connect(delayB);
    delayB.connect(echoGainB);
    echoGainB.connect(out);

    // 1. Hollow metallic rail scrape (detuned FM metallic partials + tight resonant noise bow)
    const modOsc = ctx.createOscillator();
    modOsc.type = 'sine';
    modOsc.frequency.setValueAtTime(148, now);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(95, now);
    modGain.gain.exponentialRampToValueAtTime(18, now + 1.25);

    const railOscA = ctx.createOscillator();
    railOscA.type = 'triangle';
    railOscA.frequency.setValueAtTime(386, now);
    railOscA.frequency.exponentialRampToValueAtTime(318, now + 1.35);

    const railOscB = ctx.createOscillator();
    railOscB.type = 'sine';
    railOscB.frequency.setValueAtTime(614, now);
    railOscB.frequency.exponentialRampToValueAtTime(524, now + 1.2);

    modOsc.connect(modGain);
    modGain.connect(railOscA.frequency);
    modGain.connect(railOscB.frequency);

    const railBus = ctx.createGain();
    railBus.gain.setValueAtTime(0.0001, now);
    railBus.gain.linearRampToValueAtTime(0.154, now + 0.08);
    railBus.gain.exponentialRampToValueAtTime(0.0448, now + 0.55);
    railBus.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    railOscA.connect(railBus);
    railOscB.connect(railBus);
    railBus.connect(echoInput);

    const scrapeNoise = ctx.createBufferSource();
    scrapeNoise.buffer = noiseBuf;
    const scrapeBp = ctx.createBiquadFilter();
    scrapeBp.type = 'bandpass';
    scrapeBp.frequency.setValueAtTime(1420, now);
    scrapeBp.frequency.exponentialRampToValueAtTime(860, now + 1.15);
    scrapeBp.Q.setValueAtTime(8.5, now);

    const scrapeGain = ctx.createGain();
    scrapeGain.gain.setValueAtTime(0.0001, now);
    scrapeGain.gain.linearRampToValueAtTime(0.252, now + 0.07);
    scrapeGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

    scrapeNoise.connect(scrapeBp);
    scrapeBp.connect(scrapeGain);
    scrapeGain.connect(echoInput);

    modOsc.start(now);
    railOscA.start(now);
    railOscB.start(now);
    scrapeNoise.start(now, Math.random() * 1.2, 1.3);
    modOsc.stop(now + 1.5);
    railOscA.stop(now + 1.5);
    railOscB.stop(now + 1.5);

    // 2. Cold tunnel wind exhale rising from the dark stairwell (0.2s .. 3.4s)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windFormant1 = ctx.createBiquadFilter();
    windFormant1.type = 'bandpass';
    windFormant1.frequency.setValueAtTime(295, now + 0.18);
    windFormant1.frequency.exponentialRampToValueAtTime(175, now + 3.2);
    windFormant1.Q.setValueAtTime(3.0, now);

    const windFormant2 = ctx.createBiquadFilter();
    windFormant2.type = 'bandpass';
    windFormant2.frequency.setValueAtTime(620, now + 0.18);
    windFormant2.frequency.exponentialRampToValueAtTime(390, now + 3.2);
    windFormant2.Q.setValueAtTime(2.6, now);

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.0001, now + 0.15);
    windGain.gain.linearRampToValueAtTime(0.448, now + 0.72);
    windGain.gain.exponentialRampToValueAtTime(0.154, now + 2.1);
    windGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.45);

    windSrc.connect(windFormant1);
    windSrc.connect(windFormant2);
    windFormant1.connect(windGain);
    windFormant2.connect(windGain);
    windGain.connect(echoInput);
    windSrc.start(now + 0.15);
    windSrc.stop(now + 3.5);

    // 3. Nervous 60Hz fluorescent ballast hum & sputter undertone (0 .. 4.6s)
    const humOsc1 = ctx.createOscillator();
    humOsc1.type = 'sawtooth';
    humOsc1.frequency.setValueAtTime(60, now);
    const humOsc2 = ctx.createOscillator();
    humOsc2.type = 'triangle';
    humOsc2.frequency.setValueAtTime(120, now);

    const humLp = ctx.createBiquadFilter();
    humLp.type = 'lowpass';
    humLp.frequency.setValueAtTime(420, now);

    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.0001, now);
    humGain.gain.linearRampToValueAtTime(0.095, now + 0.06);
    humGain.gain.setValueAtTime(0.031, now + 0.16);
    humGain.gain.setValueAtTime(0.087, now + 0.24);
    humGain.gain.setValueAtTime(0.067, now + 1.45);
    humGain.gain.setValueAtTime(0.025, now + 1.58);
    humGain.gain.setValueAtTime(0.078, now + 1.72);
    humGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.75);

    humOsc1.connect(humLp);
    humOsc2.connect(humLp);
    humLp.connect(humGain);
    humGain.connect(out);
    humOsc1.start(now);
    humOsc2.start(now);
    humOsc1.stop(now + 4.8);
    humOsc2.stop(now + 4.8);
  }

  /**
   * Triggers the Shot 06 Second Call at 1:15.5:
   * louder dual-syllable formant breathy whisper ("Eh... vuhnn...") layered with a clear
   * SpeechSynthesis utterance and multi-tap subterranean cavern echo.
   */
  public triggerSecondCall(pan = -0.3): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;
    const out: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const p = ctx.createStereoPanner();
            p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            p.connect(master);
            return p;
          })()
        : master;

    // Cavern stairwell multi-tap echo bus
    const echoInput = ctx.createGain();
    echoInput.gain.setValueAtTime(1.55, now);
    echoInput.connect(out);

    const delay1 = ctx.createDelay(0.75);
    delay1.delayTime.setValueAtTime(0.145, now);
    const delay2 = ctx.createDelay(0.75);
    delay2.delayTime.setValueAtTime(0.305, now);
    const delay3 = ctx.createDelay(0.75);
    delay3.delayTime.setValueAtTime(0.47, now);

    const cavernLp = ctx.createBiquadFilter();
    cavernLp.type = 'lowpass';
    cavernLp.frequency.setValueAtTime(1750, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.56, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.38, now);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.24, now);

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

    // 1. Two-syllable formant-shaped breathy whisper ("Eh..." -> "...vuhnn")
    const breathSrc = ctx.createBufferSource();
    breathSrc.buffer = noiseBuf;
    breathSrc.loop = true;

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(620, now + 0.04);
    f1.frequency.exponentialRampToValueAtTime(360, now + 0.56);
    f1.frequency.exponentialRampToValueAtTime(265, now + 1.38);
    f1.Q.setValueAtTime(4.2, now);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1840, now + 0.04);
    f2.frequency.exponentialRampToValueAtTime(1180, now + 0.56);
    f2.frequency.exponentialRampToValueAtTime(890, now + 1.38);
    f2.Q.setValueAtTime(4.6, now);

    const fAir = ctx.createBiquadFilter();
    fAir.type = 'bandpass';
    fAir.frequency.setValueAtTime(3100, now);
    fAir.Q.setValueAtTime(1.8, now);

    const whisperEnv = ctx.createGain();
    whisperEnv.gain.setValueAtTime(0.0001, now);
    whisperEnv.gain.linearRampToValueAtTime(0.92, now + 0.14);
    whisperEnv.gain.exponentialRampToValueAtTime(0.28, now + 0.42);
    whisperEnv.gain.linearRampToValueAtTime(0.98, now + 0.58);
    whisperEnv.gain.exponentialRampToValueAtTime(0.2, now + 1.15);
    whisperEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.56);

    const airEnv = ctx.createGain();
    airEnv.gain.setValueAtTime(0.0001, now);
    airEnv.gain.linearRampToValueAtTime(0.34, now + 0.16);
    airEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.38);

    breathSrc.connect(f1);
    breathSrc.connect(f2);
    breathSrc.connect(fAir);
    f1.connect(whisperEnv);
    f2.connect(whisperEnv);
    fAir.connect(airEnv);
    whisperEnv.connect(echoInput);
    airEnv.connect(echoInput);
    breathSrc.start(now + 0.02);
    breathSrc.stop(now + 1.6);

    // 2. Ghostly low sub-vocal undertone gliding across the second syllable
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(152, now + 0.08);
    subOsc.frequency.exponentialRampToValueAtTime(114, now + 1.25);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now + 0.08);
    subGain.gain.linearRampToValueAtTime(0.11, now + 0.24);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.38);

    subOsc.connect(subGain);
    subGain.connect(echoInput);
    subOsc.start(now + 0.08);
    subOsc.stop(now + 1.42);

    // 3. Clearer SpeechSynthesis whisper call layered over the cavern breath
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance('Evan...');
        utter.rate = 0.58;
        utter.pitch = 0.55;
        utter.volume = Math.max(0.24, Math.min(1, this.volume * 0.96));
        window.speechSynthesis.speak(utter);
      } catch {
        // Formant breath layer remains active if SpeechSynthesis fails
      }
    }
  }

  /**
   * Triggers Evan's quiet caught tense breath in Shot 9a at the stairwell lip.
   */
  public triggerTenseBreath(pan = 0): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;
    const out: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const p = ctx.createStereoPanner();
            p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            p.connect(master);
            return p;
          })()
        : master;

    // 1. Short taut nasal inhale (0.0 .. 0.42s)
    const inhaleSrc = ctx.createBufferSource();
    inhaleSrc.buffer = noiseBuf;
    const inhaleBp = ctx.createBiquadFilter();
    inhaleBp.type = 'bandpass';
    inhaleBp.frequency.setValueAtTime(980, now);
    inhaleBp.frequency.exponentialRampToValueAtTime(1260, now + 0.36);
    inhaleBp.Q.setValueAtTime(3.2, now);

    const inhaleGain = ctx.createGain();
    inhaleGain.gain.setValueAtTime(0.0001, now);
    inhaleGain.gain.linearRampToValueAtTime(0.18, now + 0.16);
    inhaleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    inhaleSrc.connect(inhaleBp);
    inhaleBp.connect(inhaleGain);
    inhaleGain.connect(out);
    inhaleSrc.start(now, Math.random() * 1.2, 0.44);

    // 2. Unsteady parted-mouth exhale (0.56 .. 1.48s)
    const exhaleSrc = ctx.createBufferSource();
    exhaleSrc.buffer = noiseBuf;
    const exhaleBp1 = ctx.createBiquadFilter();
    exhaleBp1.type = 'bandpass';
    exhaleBp1.frequency.setValueAtTime(640, now + 0.56);
    exhaleBp1.frequency.exponentialRampToValueAtTime(460, now + 1.42);
    exhaleBp1.Q.setValueAtTime(2.6, now);

    const exhaleBp2 = ctx.createBiquadFilter();
    exhaleBp2.type = 'bandpass';
    exhaleBp2.frequency.setValueAtTime(1520, now + 0.56);
    exhaleBp2.Q.setValueAtTime(3.0, now);

    const exhaleGain = ctx.createGain();
    exhaleGain.gain.setValueAtTime(0.0001, now + 0.56);
    exhaleGain.gain.linearRampToValueAtTime(0.24, now + 0.72);
    exhaleGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.48);

    exhaleSrc.connect(exhaleBp1);
    exhaleSrc.connect(exhaleBp2);
    exhaleBp1.connect(exhaleGain);
    exhaleBp2.connect(exhaleGain);
    exhaleGain.connect(out);
    exhaleSrc.start(now + 0.56, Math.random() * 1.1, 0.96);
  }

  /**
   * Triggers Shot 9b tactile clothing foley:
   * - 'brush': cotton hoodie pocket withdrawal brush
   * - 'zipper': backpack side pocket zipper/collar rustle as fingers slip inside
   */
  public triggerPocketReachFoley(
    pan = 0.08,
    phase: 'brush' | 'zipper' = 'brush',
  ): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;
    const out: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const p = ctx.createStereoPanner();
            p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            p.connect(master);
            return p;
          })()
        : master;

    if (phase === 'brush') {
      const clothSrc = ctx.createBufferSource();
      clothSrc.buffer = noiseBuf;
      const clothBp = ctx.createBiquadFilter();
      clothBp.type = 'bandpass';
      clothBp.frequency.setValueAtTime(1480, now);
      clothBp.frequency.exponentialRampToValueAtTime(2350, now + 0.22);
      clothBp.Q.setValueAtTime(1.4, now);

      const clothGain = ctx.createGain();
      clothGain.gain.setValueAtTime(0.0001, now);
      clothGain.gain.linearRampToValueAtTime(0.32, now + 0.045);
      clothGain.gain.exponentialRampToValueAtTime(0.08, now + 0.22);
      clothGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      clothSrc.connect(clothBp);
      clothBp.connect(clothGain);
      clothGain.connect(out);
      clothSrc.start(now, Math.random() * 1.3, 0.36);
      return;
    }

    // Crisp backpack nylon pocket zipper/collar parting + cloth slip
    const zipOsc = ctx.createOscillator();
    zipOsc.type = 'sawtooth';
    zipOsc.frequency.setValueAtTime(2200, now);
    zipOsc.frequency.exponentialRampToValueAtTime(3900, now + 0.16);

    const zipBp = ctx.createBiquadFilter();
    zipBp.type = 'bandpass';
    zipBp.frequency.setValueAtTime(3100, now);
    zipBp.Q.setValueAtTime(4.5, now);

    const zipGain = ctx.createGain();
    zipGain.gain.setValueAtTime(0.0001, now);
    zipGain.gain.linearRampToValueAtTime(0.075, now + 0.02);
    zipGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    zipOsc.connect(zipBp);
    zipBp.connect(zipGain);
    zipGain.connect(out);
    zipOsc.start(now);
    zipOsc.stop(now + 0.2);

    const rustleSrc = ctx.createBufferSource();
    rustleSrc.buffer = noiseBuf;
    const rustleBp = ctx.createBiquadFilter();
    rustleBp.type = 'bandpass';
    rustleBp.frequency.setValueAtTime(1250, now + 0.04);
    rustleBp.frequency.exponentialRampToValueAtTime(920, now + 0.38);
    rustleBp.Q.setValueAtTime(1.6, now);

    const rustleGain = ctx.createGain();
    rustleGain.gain.setValueAtTime(0.0001, now + 0.04);
    rustleGain.gain.linearRampToValueAtTime(0.36, now + 0.12);
    rustleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    rustleSrc.connect(rustleBp);
    rustleBp.connect(rustleGain);
    rustleGain.connect(out);
    rustleSrc.start(now + 0.04, Math.random() * 1.4, 0.4);
  }

  /**
   * Triggers Shot 9c nylon sleeve friction rustle as the unlit flashlight slides clear of the pocket rim.
   */
  public triggerFlashlightDrawRustle(pan = 0.08): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;
    const out: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const p = ctx.createStereoPanner();
            p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            p.connect(master);
            return p;
          })()
        : master;

    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = noiseBuf;
    const slideBp = ctx.createBiquadFilter();
    slideBp.type = 'bandpass';
    slideBp.frequency.setValueAtTime(1380, now);
    slideBp.frequency.exponentialRampToValueAtTime(1920, now + 0.28);
    slideBp.Q.setValueAtTime(1.7, now);

    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.0001, now);
    slideGain.gain.linearRampToValueAtTime(0.34, now + 0.08);
    slideGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    slideSrc.connect(slideBp);
    slideBp.connect(slideGain);
    slideGain.connect(out);
    slideSrc.start(now, Math.random() * 1.2, 0.4);
  }

  /**
   * Triggers Shot 9d mechanical tactical flashlight tail-switch click echoing down the stairwell.
   */
  public triggerFlashlightClick(pan = -0.15): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;
    const out: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const p = ctx.createStereoPanner();
            p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            p.connect(master);
            return p;
          })()
        : master;

    // 1. Tactile mechanical detent snap (double micro-transient: press + latch)
    const clickOsc = ctx.createOscillator();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(2150, now);
    clickOsc.frequency.exponentialRampToValueAtTime(640, now + 0.022);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(0.46, now + 0.003);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    clickOsc.connect(clickGain);
    clickGain.connect(out);
    clickOsc.start(now);
    clickOsc.stop(now + 0.035);

    const latchSrc = ctx.createBufferSource();
    latchSrc.buffer = noiseBuf;
    const latchBp = ctx.createBiquadFilter();
    latchBp.type = 'bandpass';
    latchBp.frequency.setValueAtTime(3400, now);
    latchBp.Q.setValueAtTime(2.8, now);

    const latchGain = ctx.createGain();
    latchGain.gain.setValueAtTime(0.0001, now);
    latchGain.gain.linearRampToValueAtTime(0.44, now + 0.004);
    latchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    latchSrc.connect(latchBp);
    latchBp.connect(latchGain);
    latchGain.connect(out);
    latchSrc.start(now, Math.random() * 1.1, 0.05);

    // 2. Crisp stairwell wall slap-echo tail
    const echoDelay = ctx.createDelay(0.4);
    echoDelay.delayTime.setValueAtTime(0.095, now);
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.setValueAtTime(1800, now);
    const echoGain = ctx.createGain();
    echoGain.gain.setValueAtTime(0.32, now);

    latchGain.connect(echoDelay);
    clickGain.connect(echoDelay);
    echoDelay.connect(echoLp);
    echoLp.connect(echoGain);
    echoGain.connect(out);
  }

  /**
   * Triggers Shot 10 damp concrete stair step with subterranean stairwell slap-echo.
   */
  public triggerStairFootstep(gain = 0.42, pan = 0): void {
    if (!this.isPlaying || this.isMuted) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    const noiseBuf = this.rainNoiseBuffer;
    if (!ctx || !master || !noiseBuf) return;

    const now = ctx.currentTime;
    const out: AudioNode =
      typeof ctx.createStereoPanner === 'function'
        ? (() => {
            const p = ctx.createStereoPanner();
            p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
            p.connect(master);
            return p;
          })()
        : master;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1.0, now);
    bus.connect(out);

    const echoA = ctx.createDelay(0.5);
    echoA.delayTime.setValueAtTime(0.095, now);
    const echoB = ctx.createDelay(0.5);
    echoB.delayTime.setValueAtTime(0.205, now);
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = 'lowpass';
    echoLp.frequency.setValueAtTime(1350, now);
    const gA = ctx.createGain();
    gA.gain.setValueAtTime(0.38, now);
    const gB = ctx.createGain();
    gB.gain.setValueAtTime(0.21, now);

    bus.connect(echoA);
    echoA.connect(echoLp);
    echoLp.connect(gA);
    gA.connect(out);
    echoA.connect(echoB);
    echoB.connect(gB);
    gB.connect(out);

    // Concrete step boot thud
    const thudOsc = ctx.createOscillator();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(128, now);
    thudOsc.frequency.exponentialRampToValueAtTime(48, now + 0.085);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(gain * 0.78, now + 0.01);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    thudOsc.connect(thudGain);
    thudGain.connect(bus);
    thudOsc.start(now);
    thudOsc.stop(now + 0.12);

    // Damp tread puddle splash grit
    const gritSrc = ctx.createBufferSource();
    gritSrc.buffer = noiseBuf;
    const gritBp = ctx.createBiquadFilter();
    gritBp.type = 'bandpass';
    gritBp.frequency.setValueAtTime(1650, now);
    gritBp.Q.setValueAtTime(1.1, now);

    const gritGain = ctx.createGain();
    gritGain.gain.setValueAtTime(0.0001, now);
    gritGain.gain.linearRampToValueAtTime(gain * 0.56, now + 0.014);
    gritGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    gritSrc.connect(gritBp);
    gritBp.connect(gritGain);
    gritGain.connect(bus);
    gritSrc.start(now, Math.random() * 1.4, 0.15);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.isPlaying = false;
    this.cancelSpeech();
    if (this.dropletTimer !== null) {
      window.clearInterval(this.dropletTimer);
      this.dropletTimer = null;
    }
    try {
      this.rainSource?.stop();
      this.tunnelAirSource?.stop();
    } catch {
      // Ignore already-stopped source
    }
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      this.humOsc60?.stop();
      this.humOsc120?.stop();
      this.musicRig?.dispose();
    } catch {
      // Ignore already-stopped oscillator
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.fadeGain = null;
    this.masterGain = null;
    this.bedGain = null;
    this.rainNoiseBuffer = null;
    this.rainSource = null;
    this.rainExteriorGainNode = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.tunnelAirSource = null;
    this.tunnelAirGainNode = null;
    this.humOsc60 = null;
    this.humOsc120 = null;
    this.humGainNode = null;
    this.musicRig = null;
  }
}
