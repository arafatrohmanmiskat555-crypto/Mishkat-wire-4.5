// Web Audio API synthesized sound effects for MISKAT WIRE Online Ludo
class LudoSoundController {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('mw_ludo_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    try {
      localStorage.setItem('mw_ludo_muted', val ? '1' : '0');
    } catch {
      // ignore
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.08,
    delay = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore
    }
  }

  public playDiceRoll(): void {
    for (let i = 0; i < 4; i += 1) {
      this.tone(240 + i * 55 + Math.random() * 60, 0.06, 'triangle', 0.07, i * 0.055);
    }
  }

  public playSix(): void {
    this.tone(523.25, 0.14, 'sine', 0.09, 0);
    this.tone(659.25, 0.14, 'sine', 0.09, 0.08);
    this.tone(783.99, 0.22, 'triangle', 0.1, 0.16);
  }

  public playMove(): void {
    this.tone(420, 0.08, 'sine', 0.07, 0);
    this.tone(520, 0.09, 'sine', 0.05, 0.045);
  }

  public playCapture(): void {
    this.tone(360, 0.11, 'sawtooth', 0.06, 0);
    this.tone(180, 0.18, 'square', 0.05, 0.06);
    this.tone(620, 0.16, 'triangle', 0.08, 0.14);
  }

  public playHomeGoal(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.18, 'triangle', 0.09, i * 0.08));
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.09, 0.18, 0.27, 0.42, 0.52];
    notes.forEach((n, i) => this.tone(n, 0.26, 'triangle', 0.11, delays[i]));
  }

  public playTurnAlert(): void {
    this.tone(587.33, 0.1, 'sine', 0.06, 0);
    this.tone(880, 0.12, 'sine', 0.05, 0.09);
  }
}

export const ludoSound = new LudoSoundController();
