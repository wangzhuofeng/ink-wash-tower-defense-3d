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
  private output!: GainNode;
  private readonly buffers = new Map<CombatSound, Promise<AudioBuffer | null>>();
  private readonly lastPlayed = new Map<CombatSound, number>();
  private isMuted = false;
  private masterVolume = 0.85;

  constructor() {
    this.masterVolume = this.loadVolume();
    if (this.masterVolume <= 0.001) {
      this.isMuted = true;
    }
  }

  private loadVolume(): number {
    try {
      const raw = window.localStorage.getItem('ink_td_volume');
      if (raw === null) return 0.85;
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(1, parsed));
      }
    } catch {
      // Ignore storage failures
    }
    return 0.85;
  }

  private saveVolume(val: number): void {
    try {
      window.localStorage.setItem('ink_td_volume', val.toFixed(2));
    } catch {
      // Ignore storage failures
    }
  }

  get volume(): number {
    return this.isMuted ? 0 : this.masterVolume;
  }

  set volume(value: number) {
    const clamped = Math.max(0, Math.min(1, value));
    if (clamped <= 0.001) {
      this.isMuted = true;
      this.saveVolume(0);
    } else {
      this.masterVolume = clamped;
      this.isMuted = false;
      this.saveVolume(clamped);
      this.ensureContext();
    }
    if (this.ctx) {
      const targetGain = this.isMuted ? 0 : this.masterVolume;
      this.output.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.012);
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
        this.saveVolume(this.masterVolume);
      }
      this.ensureContext();
    }
    if (this.ctx) {
      // Fade out even the long tail of a shell that has already exploded.
      const targetGain = value ? 0 : this.masterVolume;
      this.output.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.008);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.output = this.ctx.createGain();
      this.output.gain.value = this.isMuted ? 0 : this.masterVolume;
      this.output.connect(this.ctx.destination);
      // Decode once during the first build or wave cue, ahead of combat.
      for (const name of Object.keys(combatClips) as CombatSound[]) {
        this.buffers.set(name, loadClip(this.ctx, combatClips[name]));
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private async playCombatSound(name: CombatSound, volume: number): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const requestedAt = ctx.currentTime;
    const buffer = await this.buffers.get(name);
    const now = ctx.currentTime;
    // Skip stale cues on slow loads and merge near-simultaneous volleys.
    if (!buffer || this.muted || now - requestedAt > 0.1) return;
    if (now - (this.lastPlayed.get(name) ?? -Infinity) < 0.03) return;
    this.lastPlayed.set(name, now);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.95 + Math.random() * 0.1;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(this.output);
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
    // A single extra crackle for the whole chain keeps dense groups at the same volume.
    if (chained) void this.playCombatSound('lightningChain', 0.16);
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
    gain.connect(this.output);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playBuild(): void {
    // Pentatonic two-note plucked guzheng chime (D5 -> A5)
    this.playChime([587.33, 880], 0.075, 0.12);
  }

  playUpgrade(): void {
    // Ascending pentatonic chord (D5 -> E5 -> A5)
    this.playChime([587.33, 659.25, 880], 0.065, 0.13);
  }

  playSell(): void {
    this.playChime([523.25, 392.0], 0.06, 0.09);
  }

  playWaveStart(): void {
    // War drum + pentatonic bronze chime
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
      gain.connect(this.output);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  }
}
