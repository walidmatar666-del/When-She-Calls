/**
 * Procedural Web Audio synthesizer for Subway Call.
 * Zero external audio assets: synthesizes continuous rain hiss, nocturnal city sub-drone,
 * and stride-synced wet concrete footsteps unlocked cleanly on user Play interaction.
 */
export class FilmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private rainNoiseBuffer: AudioBuffer | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private dropletTimer: number | null = null;

  private isMuted = false;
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

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.isMuted ? 0 : this.volume, ctx.currentTime);
      master.connect(ctx.destination);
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
    // 1. Steady heavy rain hiss (band-shaped pink noise)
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
    rainGain.gain.setValueAtTime(0.32, ctx.currentTime);

    rainSrc.connect(rainHighpass);
    rainHighpass.connect(rainLowpass);
    rainLowpass.connect(rainGain);
    rainGain.connect(bed);
    rainSrc.start();
    this.rainSource = rainSrc;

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

    // 3. Subtle randomized water droplet pings on asphalt puddles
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
    g.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.014, now + 0.006);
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
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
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

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.isPlaying = false;
    if (this.dropletTimer !== null) {
      window.clearInterval(this.dropletTimer);
      this.dropletTimer = null;
    }
    try {
      this.rainSource?.stop();
    } catch {
      // Ignore already-stopped source
    }
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
    } catch {
      // Ignore already-stopped oscillator
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.bedGain = null;
    this.rainNoiseBuffer = null;
    this.rainSource = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
  }
}
