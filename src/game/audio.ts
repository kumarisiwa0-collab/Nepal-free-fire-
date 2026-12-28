import { WeaponCategory } from './types';

export class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.7;
  private bellTimer = 0;
  private musicTimer = 0;
  private musicStep = 0;
  private victoryPlayed = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Pre-allocate white noise buffer for gunshots, wind, explosions, footsteps
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 1.2, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  setVolume(vol0to100: number): void {
    this.volume = Math.max(0, Math.min(1, vol0to100 / 100));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  playShot(category: WeaponCategory, distAtten = 1, pan = 0, delaySec = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime + Math.max(0, Math.min(1.5, delaySec));
    const gainScale = Math.max(0.05, Math.min(1, distAtten));
    const jitter = 0.92 + Math.random() * 0.16;

    // HRTF-style stereo binaural panning node when supported
    let outNode: AudioNode = this.masterGain;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(this.masterGain);
      outNode = panner;
    }

    if (category === 'SLINGSHOT') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340 * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(115, t + 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22 * gainScale, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g).connect(outNode);
      osc.start(t);
      osc.stop(t + 0.12);
      return;
    }

    if (category === 'MELEE' || category === 'BROOM') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400 * jitter, t);
      filter.frequency.exponentialRampToValueAtTime(420, t + 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28 * gainScale, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(filter).connect(g).connect(outNode);
      src.start(t);
      src.stop(t + 0.15);
      return;
    }

    // Main gunshot crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = category === 'SNIPER' ? 'lowpass' : 'bandpass';
    const baseFreq =
      category === 'SNIPER' ? 950 : category === 'SHOTGUN' ? 700 : category === 'SMG' ? 1650 : category === 'CROSSBOW' ? 2400 : 1200;
    filter.frequency.setValueAtTime(baseFreq * jitter, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + (category === 'SNIPER' ? 0.38 : 0.16));

    const g = this.ctx.createGain();
    const peak = category === 'SNIPER' ? 0.55 : category === 'SHOTGUN' ? 0.48 : category === 'CROSSBOW' ? 0.14 : 0.3;
    const dur = category === 'SNIPER' ? 0.42 : category === 'SHOTGUN' ? 0.28 : 0.14;
    g.gain.setValueAtTime(peak * gainScale, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(outNode);
    src.start(t);
    src.stop(t + dur + 0.02);

    // Punchy low-end body thump
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const oscFreq = category === 'SNIPER' ? 150 : category === 'SHOTGUN' ? 120 : 210;
    osc.frequency.setValueAtTime(oscFreq * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(peak * 0.7 * gainScale, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(og).connect(outNode);
    osc.start(t);
    osc.stop(t + 0.13);

    // Subtle Himalayan valley echo for sniper shots
    if (category === 'SNIPER' && gainScale > 0.4) {
      const echo = this.ctx.createBufferSource();
      echo.buffer = this.noiseBuffer;
      const ef = this.ctx.createBiquadFilter();
      ef.type = 'lowpass';
      ef.frequency.value = 520;
      const eg = this.ctx.createGain();
      eg.gain.setValueAtTime(0.001, t + 0.28);
      eg.gain.linearRampToValueAtTime(0.14 * gainScale, t + 0.31);
      eg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      echo.connect(ef).connect(eg).connect(this.masterGain);
      echo.start(t + 0.28);
      echo.stop(t + 0.92);
    }
  }

  playHitMarker(kind: 'body' | 'head' | 'kill' | 'armor'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (kind === 'head') {
      // Crisp metallic Free Fire headshot ping!
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1680, t);
      osc.frequency.exponentialRampToValueAtTime(2240, t + 0.045);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    } else if (kind === 'kill') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, t);
      osc.frequency.setValueAtTime(990, t + 0.07);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    } else if (kind === 'armor') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.09);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.exponentialRampToValueAtTime(620, t + 0.04);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    }
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.36);
  }

  playBarrierWall(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.18);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(f).connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  playExplosion(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(600, t);
    f.frequency.exponentialRampToValueAtTime(75, t + 0.7);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    src.connect(f).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.9);
  }

  playHeal(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [523, 659, 784].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.11, t + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.08 + 0.25);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + idx * 0.08);
      osc.stop(t + idx * 0.08 + 0.28);
    });
  }

  playFootstep(surface: 'stone' | 'grass' | 'snow' | 'water'): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    const base = surface === 'snow' ? 1900 : surface === 'water' ? 850 : surface === 'grass' ? 1200 : 620;
    f.frequency.value = base * (0.9 + Math.random() * 0.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    src.connect(f).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.08);
  }

  playReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.setValueAtTime(640, t + 0.07);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  tickMusic(dt: number, inCombat: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;

    const t = this.ctx.currentTime;
    const scale = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33];
    const step = this.musicStep++;
    this.musicTimer = inCombat ? 0.45 : 0.95;

    if (step % 4 === 0) {
      const root = step % 8 === 0 ? 146.83 : 110.0;
      const drone = this.ctx.createOscillator();
      drone.type = 'sine';
      drone.frequency.setValueAtTime(root, t);
      const dg = this.ctx.createGain();
      dg.gain.setValueAtTime(0.001, t);
      dg.gain.linearRampToValueAtTime(inCombat ? 0.042 : 0.032, t + 0.18);
      dg.gain.exponentialRampToValueAtTime(0.0008, t + (inCombat ? 1.6 : 3.2));
      drone.connect(dg).connect(this.masterGain);
      drone.start(t);
      drone.stop(t + (inCombat ? 1.7 : 3.3));
    }

    if (step % 2 === 0 || (inCombat && step % 3 === 1)) {
      const note = scale[(step * 3 + (inCombat ? 1 : 0)) % scale.length];
      const flute = this.ctx.createOscillator();
      flute.type = 'triangle';
      flute.frequency.setValueAtTime(note, t);
      const fg = this.ctx.createGain();
      fg.gain.setValueAtTime(0.0005, t);
      fg.gain.linearRampToValueAtTime(inCombat ? 0.022 : 0.018, t + 0.06);
      fg.gain.exponentialRampToValueAtTime(0.0005, t + 0.72);
      const ff = this.ctx.createBiquadFilter();
      ff.type = 'lowpass';
      ff.frequency.value = inCombat ? 1600 : 1200;
      flute.connect(ff).connect(fg).connect(this.masterGain);
      flute.start(t);
      flute.stop(t + 0.76);
    }

    if (inCombat && step % 2 === 0) {
      const drum = this.ctx.createOscillator();
      drum.type = 'triangle';
      drum.frequency.setValueAtTime(step % 4 === 0 ? 132 : 98, t);
      drum.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.05, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      drum.connect(pg).connect(this.masterGain);
      drum.start(t);
      drum.stop(t + 0.15);
    }
  }

  playVictoryFanfare(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.victoryPlayed) return;
    this.victoryPlayed = true;
    const t = this.ctx.currentTime;
    const chord = [293.66, 440.0, 587.33, 739.99, 880.0];
    chord.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.11);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.11 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 1.5);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 1.6);
    });
  }

  resetVictoryFlag(): void {
    this.victoryPlayed = false;
  }

  tickAmbiance(dt: number, nearTemple: boolean, weather: 'clear' | 'fog' | 'snow' | 'rain' = 'clear'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (weather === 'rain' && this.noiseBuffer && Math.random() < dt * 1.4) {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1800 + Math.random() * 900;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.018, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.85);
      src.connect(f).connect(g).connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.9);
    } else if ((weather === 'snow' || weather === 'fog') && this.noiseBuffer && Math.random() < dt * 0.65) {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 380 + Math.random() * 140;
      f.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.014, t + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.05);
      src.connect(f).connect(g).connect(this.masterGain);
      src.start(t);
      src.stop(t + 1.1);
    }
    if (!nearTemple) return;
    this.bellTimer -= dt;
    if (this.bellTimer <= 0) {
      this.bellTimer = 14 + Math.random() * 12;
      const t = this.ctx.currentTime;
      // Distant bronze Lumbini/Durbar temple bell harmonics
      [294, 588, 882].forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.035 / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 2.8);
        osc.connect(g).connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 2.9);
      });
    }
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
