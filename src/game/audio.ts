import { AtmosphereId } from './types';

const combatClips = {
  arrowShot: new URL('./sounds/bow-release.wav', import.meta.url),
  arrowHit: new URL('./sounds/arrow-hit.wav', import.meta.url),
  cannonFire: new URL('./sounds/cannon-fire.wav', import.meta.url),
  cannonExplosion: new URL('./sounds/shell-blast.wav', import.meta.url),
  frostCast: new URL('./sounds/frost-cast.wav', import.meta.url),
  frostHit: new URL('./sounds/frost-shatter.wav', import.meta.url),
  lightningStrike: new URL('./sounds/thunder-strike.wav', import.meta.url),
  lightningChain: new URL('./sounds/lightning-chain.wav', import.meta.url),
};

type CombatSound = keyof typeof combatClips;
export type MusicIntensity = 'prep' | 'battle' | 'milestone';

// Traditional Chinese Pentatonic scales (宫调 D major vs 羽调 B minor)
const BRIGHT_PENTATONIC = [
  293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0,
];
const NOCTURNAL_PENTATONIC = [
  246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99,
];

const GUZHENG_PHRASE = [0, 2, 4, 5, 4, 3, 2, 0, 1, 3, 5, 6, 5, 4, 3, 1];
const XIAO_PHRASE = [5, -1, -1, 4, -1, 3, -1, -1, 6, -1, 5, -1, 4, -1, 2, -1];

async function loadClip(ctx: AudioContext, url: URL): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(response.statusText);
    return await ctx.decodeAudioData(await response.arrayBuffer());
  } catch (error) {
    console.warn('Could not load sound', url.href, error);
    return null;
  }
}

export class InkAudio {
  private ctx: AudioContext | null = null;
  private sfxOutput!: GainNode;
  private bgmOutput!: GainNode;
  private noiseBuffer: AudioBuffer | null = null;

  private readonly buffers = new Map<CombatSound, Promise<AudioBuffer | null>>();
  private readonly lastPlayed = new Map<CombatSound, number>();

  private isMuted = false;
  private masterVolume = 0.85;

  private isBgmMuted = false;
  private bgmLevel = 0.45;
  private musicIntensity: MusicIntensity = 'prep';
  private musicAtmosphere: AtmosphereId = 'dawn';
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  constructor() {
    this.masterVolume = this.loadNumber('ink_td_volume', 0.85);
    if (this.masterVolume <= 0.001) {
      this.isMuted = true;
    }
    this.bgmLevel = this.loadNumber('ink_td_bgm_volume', 0.45);
    this.isBgmMuted = this.loadBool('ink_td_bgm_muted', false) || this.bgmLevel <= 0.001;
  }

  private loadNumber(key: string, fallback: number): number {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(1, parsed));
      }
    } catch {
      // Ignore storage failures
    }
    return fallback;
  }

  private loadBool(key: string, fallback: boolean): boolean {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      return raw === '1';
    } catch {
      return fallback;
    }
  }

  private save(key: string, val: string): void {
    try {
      window.localStorage.setItem(key, val);
    } catch {
      // Ignore storage failures
    }
  }

  // ---- SFX Volume & Mute ----

  get volume(): number {
    return this.isMuted ? 0 : this.masterVolume;
  }

  set volume(value: number) {
    const clamped = Math.max(0, Math.min(1, value));
    if (clamped <= 0.001) {
      this.isMuted = true;
      this.save('ink_td_volume', '0.00');
    } else {
      this.masterVolume = clamped;
      this.isMuted = false;
      this.save('ink_td_volume', clamped.toFixed(2));
      this.ensureContext();
    }
    if (this.ctx) {
      const targetGain = this.isMuted ? 0 : this.masterVolume;
      this.sfxOutput.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.012);
    }
  }

  get muted(): boolean {
    return this.isMuted;
  }

  set muted(value: boolean) {
    this.isMuted = value;
    if (!value) {
      if (this.masterVolume <= 0.001) {
        this.masterVolume = 0.75;
        this.save('ink_td_volume', this.masterVolume.toFixed(2));
      }
      this.ensureContext();
    }
    if (this.ctx) {
      const targetGain = value ? 0 : this.masterVolume;
      this.sfxOutput.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.008);
    }
  }

  // ---- Dynamic Chinese BGM Volume & Mute ----

  get bgmVolume(): number {
    return this.isBgmMuted ? 0 : this.bgmLevel;
  }

  set bgmVolume(value: number) {
    const clamped = Math.max(0, Math.min(1, value));
    if (clamped <= 0.001) {
      this.isBgmMuted = true;
      this.save('ink_td_bgm_volume', '0.00');
      this.save('ink_td_bgm_muted', '1');
    } else {
      this.bgmLevel = clamped;
      this.isBgmMuted = false;
      this.save('ink_td_bgm_volume', clamped.toFixed(2));
      this.save('ink_td_bgm_muted', '0');
      this.ensureContext(true);
    }
    if (this.ctx) {
      const targetGain = this.isBgmMuted ? 0 : this.bgmLevel * 0.55;
      this.bgmOutput.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.03);
    }
  }

  get bgmMuted(): boolean {
    return this.isBgmMuted;
  }

  set bgmMuted(value: boolean) {
    this.isBgmMuted = value;
    this.save('ink_td_bgm_muted', value ? '1' : '0');
    if (!value) {
      if (this.bgmLevel <= 0.001) {
        this.bgmLevel = 0.45;
        this.save('ink_td_bgm_volume', this.bgmLevel.toFixed(2));
      }
      this.ensureContext(true);
    }
    if (this.ctx) {
      const targetGain = value ? 0 : this.bgmLevel * 0.55;
      this.bgmOutput.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.03);
    }
  }

  public unlock(): void {
    this.ensureContext(true);
  }

  public setMusicState(intensity: MusicIntensity, atmosphere: AtmosphereId): void {
    this.musicIntensity = intensity;
    this.musicAtmosphere = atmosphere;
  }

  public dispose(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private ensureContext(allowWhenSfxMuted = false): AudioContext | null {
    if (!allowWhenSfxMuted && this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.sfxOutput = this.ctx.createGain();
      this.sfxOutput.gain.value = this.isMuted ? 0 : this.masterVolume;
      this.sfxOutput.connect(this.ctx.destination);

      this.bgmOutput = this.ctx.createGain();
      this.bgmOutput.gain.value = this.isBgmMuted ? 0 : this.bgmLevel * 0.55;
      this.bgmOutput.connect(this.ctx.destination);

      // Shared white-noise buffer for fire bursts & percussion breath
      const len = Math.floor(this.ctx.sampleRate * 0.6);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      for (const name of Object.keys(combatClips) as CombatSound[]) {
        this.buffers.set(name, loadClip(this.ctx, combatClips[name]));
      }

      this.startBgmLoop();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null) return;
    this.bgmTimer = window.setInterval(() => {
      this.tickBgmStep();
    }, 520);
  }

  private tickBgmStep(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.isBgmMuted || this.bgmLevel <= 0.001) {
      return;
    }

    const now = ctx.currentTime + 0.02;
    const step = this.bgmStep++;
    const scale =
      this.musicAtmosphere === 'rain' || this.musicAtmosphere === 'night'
        ? NOCTURNAL_PENTATONIC
        : BRIGHT_PENTATONIC;

    // 1. Plucked Guzheng (古筝) pentatonic motif — calm during prep, brisker during battle
    const playGuzheng =
      this.musicIntensity !== 'prep' || step % 2 === 0 || step % 8 === 5;
    if (playGuzheng) {
      const noteIdx = GUZHENG_PHRASE[step % GUZHENG_PHRASE.length];
      const freq = scale[noteIdx];
      this.playGuzhengNote(ctx, now, freq, this.musicIntensity === 'prep' ? 0.14 : 0.16);
      // Occasional octave grace shimmer
      if (step % 4 === 0) {
        this.playGuzhengNote(ctx, now + 0.14, freq * 0.5, 0.09);
      }
    }

    // 2. Breathy Dongxiao (洞箫) lyrical phrase every few beats
    const xiaoIdx = XIAO_PHRASE[step % XIAO_PHRASE.length];
    if (xiaoIdx >= 0 && (this.musicIntensity === 'prep' || step % 2 === 0)) {
      this.playXiaoNote(ctx, now, scale[xiaoIdx], 1.15, 0.09);
    }

    // 3. Adaptive Chinese War Drums (战鼓) layer during active battle & milestone waves
    if (this.musicIntensity === 'battle' || this.musicIntensity === 'milestone') {
      const beatInBar = step % 4;
      if (beatInBar === 0) {
        this.playBgmWarDrum(ctx, now, 118, 0.24);
      } else if (beatInBar === 2) {
        this.playBgmWarDrum(ctx, now, 98, 0.16);
      } else if (this.musicIntensity === 'milestone' && beatInBar === 3) {
        this.playBgmWarDrum(ctx, now, 132, 0.14);
        this.playBgmWarDrum(ctx, now + 0.24, 108, 0.13);
      }
    }
  }

  private playGuzhengNote(
    ctx: AudioContext,
    start: number,
    freq: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 4.5, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), start + 0.9);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.05);

    const hGain = ctx.createGain();
    hGain.gain.value = 0.22;

    osc.connect(filter);
    harmonic.connect(hGain).connect(filter);
    filter.connect(gain).connect(this.bgmOutput);

    osc.start(start);
    harmonic.start(start);
    osc.stop(start + 1.1);
    harmonic.stop(start + 1.1);
  }

  private playXiaoNote(
    ctx: AudioContext,
    start: number,
    freq: number,
    dur: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    // Subtle expressive bamboo-flute vibrato
    lfo.frequency.value = 4.6;
    lfoGain.gain.value = freq * 0.008;
    lfo.connect(lfoGain).connect(osc.frequency);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);

    osc.connect(gain).connect(this.bgmOutput);
    osc.start(start);
    lfo.start(start);
    osc.stop(start + dur + 0.05);
    lfo.stop(start + dur + 0.05);
  }

  private playBgmWarDrum(
    ctx: AudioContext,
    start: number,
    startFreq: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(40, start + 0.22);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
    osc.connect(gain).connect(this.bgmOutput);
    osc.start(start);
    osc.stop(start + 0.28);
  }

  // ---- Combat & UI Sound Effects ----

  private async playCombatSound(name: CombatSound, volume: number): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const requestedAt = ctx.currentTime;
    const buffer = await this.buffers.get(name);
    const now = ctx.currentTime;
    if (!buffer || this.muted || now - requestedAt > 0.1) return;
    if (now - (this.lastPlayed.get(name) ?? -Infinity) < 0.03) return;
    this.lastPlayed.set(name, now);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.95 + Math.random() * 0.1;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(this.sfxOutput);
    source.start(now);
  }

  playArrowShot(): void {
    void this.playCombatSound('arrowShot', 0.16);
  }

  playArrowHit(): void {
    void this.playCombatSound('arrowHit', 0.24);
  }

  playCannonFire(): void {
    void this.playCombatSound('cannonFire', 0.28);
  }

  playCannonExplosion(): void {
    void this.playCombatSound('cannonExplosion', 0.31);
  }

  playFrostCast(): void {
    void this.playCombatSound('frostCast', 0.12);
  }

  playFrostHit(): void {
    void this.playCombatSound('frostHit', 0.16);
  }

  playLightningStrike(chained: boolean): void {
    void this.playCombatSound('lightningStrike', 0.24);
    if (chained) void this.playCombatSound('lightningChain', 0.16);
  }

  playFireCast(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.12);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.26);
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(filter).connect(gain).connect(this.sfxOutput);
    src.start(now);
    src.stop(now + 0.3);
  }

  playFireImpact(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.32);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(filter).connect(gain).connect(this.sfxOutput);
    src.start(now);
    src.stop(now + 0.36);
  }

  playBaguaPulse(): void {
    // Mystical resonant Taoist pentatonic chime chord
    this.playChime([440, 587.33, 659.25, 880], 0.055, 0.11);
  }

  playWarDrumsSkill(): void {
    this.playDrum();
    window.setTimeout(() => this.playDrum(), 140);
    window.setTimeout(() => this.playDrum(), 280);
    this.playChime([440, 587.33, 880], 0.08, 0.14);
  }

  playBossRoar(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.55);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(filter).connect(gain).connect(this.sfxOutput);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  private playDrum(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.sfxOutput);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playBuild(): void {
    this.playChime([587.33, 880], 0.075, 0.12);
  }

  playUpgrade(): void {
    this.playChime([587.33, 659.25, 880], 0.065, 0.13);
  }

  playSell(): void {
    this.playChime([523.25, 392.0], 0.06, 0.09);
  }

  playWaveStart(): void {
    this.playDrum();
    this.playChime([293.66, 440.0], 0.1, 0.14);
  }

  playLeak(): void {
    this.playChime([220.0, 174.61], 0.09, 0.15);
  }

  playVictory(): void {
    this.playChime([523.25, 587.33, 659.25, 783.99, 1046.5], 0.09, 0.14);
  }

  playDefeat(): void {
    this.playChime([392.0, 329.63, 293.66, 220.0], 0.14, 0.14);
  }

  private playChime(freqs: number[], stepSec: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    freqs.forEach((f, idx) => {
      const start = now + idx * stepSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
      osc.connect(gain);
      gain.connect(this.sfxOutput);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  }
}
