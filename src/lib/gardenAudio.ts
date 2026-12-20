import type { GardenAudioScale } from './asciiGarden';

export function resolveGardenAudioUrl(baseUrl?: string): string {
  const raw = (baseUrl ?? '/').trim();
  const withLeading = raw ? (raw.startsWith('/') ? raw : `/${raw}`) : '/';
  const collapsed = withLeading.replace(/\/+/g, '/');
  const withTrailing = collapsed.endsWith('/') ? collapsed : `${collapsed}/`;
  return `${withTrailing}audio/calm-garden.mp3`;
}

export const BACKGROUND_MUSIC_URL = resolveGardenAudioUrl(
  import.meta.env?.BASE_URL ?? '/'
);

export const BACKGROUND_MUSIC_TARGET_VOLUME = 0.45;
export const BACKGROUND_MUSIC_FADE_IN_MS = 900;
export const BACKGROUND_MUSIC_FADE_OUT_MS = 350;

/** Computes the next smooth linear volume step for click-free fade-in/fade-out. */
export function computeFadeStep(
  current: number,
  target: number,
  stepMs: number,
  durationMs: number
): number {
  const safeCurrent = Number.isFinite(current) ? Math.max(0, Math.min(1, current)) : 0;
  const safeTarget = Number.isFinite(target) ? Math.max(0, Math.min(1, target)) : 0;
  if (durationMs <= 0 || stepMs <= 0) return safeTarget;
  const maxDelta = stepMs / durationMs;
  if (safeCurrent < safeTarget) return Math.min(safeTarget, safeCurrent + maxDelta);
  if (safeCurrent > safeTarget) return Math.max(safeTarget, safeCurrent - maxDelta);
  return safeTarget;
}

/**
 * Reliable looping background music player for the user-provided calm instrumental MP3.
 * Uses a monotonic playToken + event listeners so rapid clicks, autoplay blocks, or errors
 * never leave the mute/play button out of sync with real playback state.
 * Zero synthesized wind noise, drones, chimes, or haptic sound effects.
 */
export class GardenSoundEngine {
  private audio: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private enabled = false;
  private playToken = 0;
  private listeners = new Set<(enabled: boolean) => void>();

  isEnabled(): boolean {
    return this.enabled;
  }

  subscribe(listener: (enabled: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.enabled);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setEnabled(next: boolean): void {
    if (this.enabled === next) return;
    this.enabled = next;
    this.listeners.forEach((fn) => fn(next));
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (this.audio) {
      if (this.audio.error || !this.audio.getAttribute('src')) {
        this.audio.src = BACKGROUND_MUSIC_URL;
        this.audio.load();
      }
      return this.audio;
    }
    try {
      const el = new Audio(BACKGROUND_MUSIC_URL);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;

      el.addEventListener('error', () => {
        if (this.audio !== el) return;
        this.stopFade();
        this.playToken += 1;
        this.setEnabled(false);
      });

      this.audio = el;
      return el;
    } catch {
      return null;
    }
  }

  private stopFade(): void {
    if (this.fadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private fadeTo(
    audio: HTMLAudioElement,
    token: number,
    targetVolume: number,
    durationMs: number,
    pauseOnZero: boolean
  ): void {
    if (typeof window === 'undefined') return;
    this.stopFade();
    const stepMs = 40;
    this.fadeTimer = window.setInterval(() => {
      if (token !== this.playToken || this.audio !== audio) {
        this.stopFade();
        return;
      }
      const next = computeFadeStep(audio.volume, targetVolume, stepMs, durationMs);
      audio.volume = next;
      if (Math.abs(next - targetVolume) < 0.001) {
        audio.volume = targetVolume;
        this.stopFade();
        if (pauseOnZero && targetVolume === 0 && token === this.playToken) {
          audio.pause();
        }
      }
    }, stepMs);
  }

  toggle(_scale?: GardenAudioScale, _padRoot?: number): boolean {
    const audio = this.ensureAudio();
    const token = ++this.playToken;

    if (!this.enabled) {
      this.setEnabled(true);
      if (audio) {
        this.stopFade();
        // Start from a soft audible floor only if currently paused/stopped
        if (audio.paused) {
          audio.volume = 0.04;
        }
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise
            .then(() => {
              if (token !== this.playToken || this.audio !== audio) return;
              this.fadeTo(audio, token, BACKGROUND_MUSIC_TARGET_VOLUME, BACKGROUND_MUSIC_FADE_IN_MS, false);
            })
            .catch(() => {
              if (token !== this.playToken || this.audio !== audio) return;
              this.stopFade();
              audio.volume = 0;
              this.setEnabled(false);
            });
        } else {
          this.fadeTo(audio, token, BACKGROUND_MUSIC_TARGET_VOLUME, BACKGROUND_MUSIC_FADE_IN_MS, false);
        }
      }
    } else {
      this.setEnabled(false);
      if (audio) {
        this.fadeTo(audio, token, 0, BACKGROUND_MUSIC_FADE_OUT_MS, true);
      }
    }
    return this.enabled;
  }

  // Intentional no-ops: never synthesize wind, drones, or chimes over the instrumental track
  setThemeAudio(_scale: GardenAudioScale, _padRoot: number): void {}
  updateWind(_windForce: number, _cursorSpeed: number): void {}
  playBloomChime(_heightNorm: number, _panVal = 0): void {}
  playGustWhoosh(_panVal = 0): void {}

  dispose(): void {
    this.playToken += 1;
    this.stopFade();
    this.setEnabled(false);
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
      } catch {
        // Ignore teardown errors
      }
      this.audio = null;
    }
  }
}
