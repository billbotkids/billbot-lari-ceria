import type { PoseTelemetry } from '../vision/PoseTracker';

export interface InputIntent {
  laneDelta: -1 | 0 | 1; // discrete step from keyboard / swipe / touch
  poseLane: -1 | 0 | 1 | null; // absolute lane from camera pose when active
  jumpPressed: boolean;
  duckHeld: boolean;
  turboHeld: boolean;
  runEnergy: number; // 0..1
  pausePressed: boolean;
}

/**
 * Unified input controller merging:
 * - Camera PoseTracker (HP & laptop webcam)
 * - Keyboard (WASD / Arrows / Space / Shift / P / Esc)
 * - Mobile touch buttons + canvas swipe gestures (full pointercancel/blur safety!)
 */
export class InputController {
  private keys = new Set<string>();
  private queuedLaneDelta = 0;
  private queuedJump = false;
  private queuedPause = false;
  private touchDuckHeld = false;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchActive = false;

  private readonly onKeyDown: (e: KeyboardEvent) => void;
  private readonly onKeyUp: (e: KeyboardEvent) => void;
  private readonly onBlur: () => void;
  private readonly onVisibility: () => void;
  private readonly onTouchStart: (e: PointerEvent) => void;
  private readonly onTouchEnd: (e: PointerEvent) => void;
  private readonly cleanups: Array<() => void> = [];

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.onKeyDown = (e) => {
      const code = e.code;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (code === 'ArrowLeft' || code === 'KeyA') this.queuedLaneDelta -= 1;
        if (code === 'ArrowRight' || code === 'KeyD') this.queuedLaneDelta += 1;
        if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') this.queuedJump = true;
        if (code === 'KeyP' || code === 'Escape') this.queuedPause = true;
      }
      this.keys.add(code);
    };

    this.onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this.onBlur = () => {
      this.keys.clear();
      this.touchDuckHeld = false;
      this.touchActive = false;
    };

    this.onVisibility = () => {
      if (document.hidden) this.onBlur();
    };

    this.onTouchStart = (e) => {
      if (e.pointerType !== 'touch') return;
      this.touchActive = true;
      this.touchStartX = e.clientX;
      this.touchStartY = e.clientY;
    };

    this.onTouchEnd = (e) => {
      if (!this.touchActive || e.pointerType !== 'touch') return;
      this.touchActive = false;
      const dx = e.clientX - this.touchStartX;
      const dy = e.clientY - this.touchStartY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (Math.max(absX, absY) < 28) return;
      if (absX > absY) {
        this.queuedLaneDelta += dx < 0 ? -1 : 1;
      } else if (dy < 0) {
        this.queuedJump = true;
      } else {
        this.touchDuckHeld = true;
        window.setTimeout(() => {
          this.touchDuckHeld = false;
        }, 620);
      }
    };

    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('pointerdown', this.onTouchStart);
    canvas.addEventListener('pointerup', this.onTouchEnd);
    canvas.addEventListener('pointercancel', this.onBlur);
  }

  bindTouchButtons(buttons: {
    left: HTMLElement | null;
    right: HTMLElement | null;
    jump: HTMLElement | null;
    duck: HTMLElement | null;
  }): void {
    const bindTap = (el: HTMLElement | null, handler: () => void) => {
      if (!el) return;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        el.classList.add('is-pressed');
        handler();
      };
      const up = () => el.classList.remove('is-pressed');
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
      this.cleanups.push(() => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.removeEventListener('lostpointercapture', up);
      });
    };

    bindTap(buttons.left, () => {
      this.queuedLaneDelta -= 1;
    });
    bindTap(buttons.right, () => {
      this.queuedLaneDelta += 1;
    });
    bindTap(buttons.jump, () => {
      this.queuedJump = true;
    });

    if (buttons.duck) {
      const duckEl = buttons.duck;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        this.touchDuckHeld = true;
        duckEl.classList.add('is-pressed');
      };
      const release = () => {
        this.touchDuckHeld = false;
        duckEl.classList.remove('is-pressed');
      };
      duckEl.addEventListener('pointerdown', down);
      duckEl.addEventListener('pointerup', release);
      duckEl.addEventListener('pointercancel', release);
      duckEl.addEventListener('lostpointercapture', release);
      this.cleanups.push(() => {
        duckEl.removeEventListener('pointerdown', down);
        duckEl.removeEventListener('pointerup', release);
        duckEl.removeEventListener('pointercancel', release);
        duckEl.removeEventListener('lostpointercapture', release);
      });
    }
  }

  consume(pose: PoseTelemetry | null, cameraMode: boolean): InputIntent {
    const laneDelta: -1 | 0 | 1 =
      this.queuedLaneDelta < 0 ? -1 : this.queuedLaneDelta > 0 ? 1 : 0;
    this.queuedLaneDelta = 0;

    const keyDuck = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    const turboHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const jumpPressed = this.queuedJump || Boolean(pose?.jumpTriggered);
    this.queuedJump = false;

    const pausePressed = this.queuedPause;
    this.queuedPause = false;

    const duckHeld = keyDuck || this.touchDuckHeld || Boolean(pose?.duckHeld);
    const poseLane = cameraMode && pose?.status === 'ready' ? pose.lane : null;
    // In camera mode, Billy ONLY moves forward when the child actually jogs in place (no auto-floor!).
    const runEnergy = cameraMode
      ? turboHeld
        ? 1.0
        : (pose?.runEnergy ?? 0)
      : turboHeld
        ? 1.0
        : 0.55;

    return {
      laneDelta,
      poseLane,
      jumpPressed,
      duckHeld,
      turboHeld,
      runEnergy,
      pausePressed,
    };
  }

  resetTransient(): void {
    this.queuedLaneDelta = 0;
    this.queuedJump = false;
    this.queuedPause = false;
    this.touchDuckHeld = false;
    this.touchActive = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('pointerdown', this.onTouchStart);
    this.canvas.removeEventListener('pointerup', this.onTouchEnd);
    this.canvas.removeEventListener('pointercancel', this.onBlur);
    for (const c of this.cleanups) c();
  }
}
