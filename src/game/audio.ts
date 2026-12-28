import type { CharacterId, VehicleKind, WeatherMode } from './types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private musicInterval: number | null = null;
  private birdInterval: number | null = null;
  private muted = false;
  private masterVolume = 0.75;
  private musicVolume = 0.65;
  private sfxVolume = 0.8;
  private initialized = false;
  private chordIndex = 0;

  private readonly chords = [
    [220, 261.63, 329.63, 392.0], // Am7
    [174.61, 220, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0], // G6
    [164.81, 196.0, 246.94, 329.63], // Em7
  ];

  private effectiveMasterGain(): number {
    return this.muted ? 0 : Math.max(0, Math.min(1, this.masterVolume)) * 0.6;
  }

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.effectiveMasterGain();
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    // Filtered pink/white noise buffer for wind, rain, river
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.2;
    }

    // Wind loop
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.8;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.05;
    windSrc.connect(windFilter).connect(this.windGain).connect(this.sfxGain);
    windSrc.start();

    // Rain loop
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1400;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.sfxGain);
    rainSrc.start();

    // River loop
    const riverSrc = this.ctx.createBufferSource();
    riverSrc.buffer = noiseBuffer;
    riverSrc.loop = true;
    const riverFilter = this.ctx.createBiquadFilter();
    riverFilter.type = 'bandpass';
    riverFilter.frequency.value = 720;
    riverFilter.Q.value = 0.55;
    this.riverGain = this.ctx.createGain();
    this.riverGain.gain.value = 0;
    riverSrc.connect(riverFilter).connect(this.riverGain).connect(this.sfxGain);
    riverSrc.start();

    // Vehicle engine synthesizer
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 27.5;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 220;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.sfxGain);
    this.engineOsc.start();
    this.engineSubOsc.start();

    // Gentle ambient piano/pad music loop
    this.musicInterval = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.playAmbientChord();
    }, 5200);

    // Subtle birdsong during daytime
    this.birdInterval = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      if (Math.random() < 0.55) this.playBirdChirp();
    }, 3900);

    this.initialized = true;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.effectiveMasterGain(), this.ctx.currentTime, 0.08);
    }
  }

  public setVolumes(volumes: { master?: number; music?: number; sfx?: number }) {
    if (typeof volumes.master === 'number' && Number.isFinite(volumes.master)) {
      this.masterVolume = Math.max(0, Math.min(1, volumes.master));
    }
    if (typeof volumes.music === 'number' && Number.isFinite(volumes.music)) {
      this.musicVolume = Math.max(0, Math.min(1, volumes.music));
    }
    if (typeof volumes.sfx === 'number' && Number.isFinite(volumes.sfx)) {
      this.sfxVolume = Math.max(0, Math.min(1, volumes.sfx));
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain?.gain.setTargetAtTime(this.effectiveMasterGain(), now, 0.06);
      this.musicGain?.gain.setTargetAtTime(this.musicVolume, now, 0.06);
      this.sfxGain?.gain.setTargetAtTime(this.sfxVolume, now, 0.06);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateAmbience(params: {
    weather: WeatherMode;
    riverProximity: number; // 0..1
    elevation: number;
    timeOfDay: number;
    inVehicle: boolean;
    vehicleKind?: VehicleKind;
    speedRatio: number; // 0..1
  }) {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    const windTarget = (params.weather === 'rain' ? 0.14 : params.weather === 'mist' ? 0.09 : 0.045) +
      Math.min(0.08, Math.max(0, params.elevation - 6) * 0.004);
    this.windGain?.gain.setTargetAtTime(windTarget, now, 0.4);

    const rainTarget = params.weather === 'rain' ? 0.16 : 0;
    this.rainGain?.gain.setTargetAtTime(rainTarget, now, 0.5);

    const riverTarget = Math.max(0, Math.min(1, params.riverProximity)) * 0.13;
    this.riverGain?.gain.setTargetAtTime(riverTarget, now, 0.25);

    if (this.engineGain && this.engineOsc && this.engineSubOsc && this.engineFilter) {
      if (params.inVehicle) {
        const baseFreq =
          params.vehicleKind === 'motorcycle' ? 88 :
          params.vehicleKind === 'pickup' ? 44 :
          params.vehicleKind === 'suv' ? 48 : 56;
        const rpmFreq = baseFreq + params.speedRatio * (params.vehicleKind === 'motorcycle' ? 140 : 88);
        this.engineOsc.frequency.setTargetAtTime(rpmFreq, now, 0.08);
        this.engineSubOsc.frequency.setTargetAtTime(rpmFreq * 0.5, now, 0.08);
        this.engineFilter.frequency.setTargetAtTime(190 + params.speedRatio * 480, now, 0.08);
        this.engineGain.gain.setTargetAtTime(0.085 + params.speedRatio * 0.06, now, 0.1);
      } else {
        this.engineGain.gain.setTargetAtTime(0, now, 0.15);
      }
    }
  }

  public playFootstep(surface: 'grass' | 'road' | 'wood') {
    if (!this.ctx || this.muted || this.ctx.state !== 'running' || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = surface === 'wood' ? 'triangle' : 'sine';
    const base = surface === 'road' ? 115 : surface === 'wood' ? 165 : 85;
    osc.frequency.setValueAtTime(base + Math.random() * 24, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.055);
    gain.gain.setValueAtTime(surface === 'grass' ? 0.03 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playHorn() {
    if (!this.ctx || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [349.23, 440].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.03);
      gain.gain.setValueAtTime(0.075, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(filter).connect(gain).connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  public playChime(type: 'pickup' | 'mission' | 'unlock' | 'puzzle' | 'ui') {
    if (!this.ctx || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes =
      type === 'mission' ? [392, 493.88, 587.33, 783.99] :
      type === 'puzzle' ? [329.63, 440, 554.37, 659.25] :
      type === 'unlock' ? [293.66, 392, 523.25] :
      type === 'ui' ? [523.25] :
      [440, 659.25];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(type === 'ui' ? 0.035 : 0.085, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain).connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  public playVoiceBlip(speaker: CharacterId) {
    if (!this.ctx || this.muted || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const baseFreq =
      speaker === 'aariz' ? 420 :
      speaker === 'subhan' ? 215 :
      speaker === 'mira' ? 360 :
      speaker === 'mechanic' ? 175 :
      speaker === 'traveler' ? 280 : 255;
    osc.type = speaker === 'aariz' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq + (Math.random() - 0.5) * 70, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  private playAmbientChord() {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const notes = this.chords[this.chordIndex % this.chords.length];
    this.chordIndex++;
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      const start = now + i * 0.28;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.022, start + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 4.8);
      osc.connect(gain).connect(this.musicGain!);
      osc.start(start);
      osc.stop(start + 5.0);
    });
  }

  private playBirdChirp() {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const f = 1950 + Math.random() * 850;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 1.25, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.015, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public dispose() {
    if (this.musicInterval) clearInterval(this.musicInterval);
    if (this.birdInterval) clearInterval(this.birdInterval);
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
    } catch {
      // ignore if already stopped
    }
    void this.ctx?.close();
    this.initialized = false;
  }
}

export const gameAudio = new GameAudioEngine();
