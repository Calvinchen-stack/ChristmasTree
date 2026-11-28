// Procedural Web Audio API crystalline holiday chime & sparkle synth (zero external audio files)

class HolidayAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private lastNoteTime = 0;

  // Lydian / Pentatonic celesta frequencies for magical winter chimes
  private readonly scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playChime(index?: number, gainScale = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (now - this.lastNoteTime < 0.09) return;
    this.lastNoteTime = now;

    const freq =
      index !== undefined
        ? this.scale[((index % this.scale.length) + this.scale.length) % this.scale.length]
        : this.scale[Math.floor(Math.random() * this.scale.length)];

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2.0, now);

    const peak = 0.085 * gainScale;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.exponentialRampToValueAtTime(peak * 0.28, now + 0.01);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    gain.connect(ctx.destination);
    overtoneGain.connect(ctx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.5);
    overtone.stop(now + 0.7);
  }

  public playArpeggio(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const indices = [0, 2, 3, 5, 7];
    indices.forEach((noteIdx, i) => {
      window.setTimeout(() => {
        this.playChime(noteIdx, 0.85);
      }, i * 75);
    });
  }

  public playThemeSwitch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [4, 5, 7].forEach((noteIdx, i) => {
      window.setTimeout(() => {
        this.playChime(noteIdx, 0.7);
      }, i * 65);
    });
  }
}

export const holidayAudio = new HolidayAudioEngine();
