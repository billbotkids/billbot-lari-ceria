import * as THREE from 'three';

export type CameraMode = 'title' | 'play' | 'quiz' | 'victory';

/**
 * Dynamic Astro Bot camera controller:
 * - TITLE/VICTORY: heroic front 3/4 showcase angle showing Billy's glowing LED visor & aquarium goggles
 * - PLAY: elevated rear chase framing 45-60m down the 3-lane track with Turbo FOV punch
 * - QUIZ: slightly pulled-up wide angle so all 3 giant answer boards are crystal clear
 */
export class CameraRig {
  private shakeTimer = 0;
  private shakeStrength = 0;
  private readonly targetPos = new THREE.Vector3();
  private readonly targetLook = new THREE.Vector3();
  private readonly currentLook = new THREE.Vector3(0, 1.4, -10);

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  addShake(strength = 0.28, duration = 0.28): void {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  snapTo(mode: CameraMode, playerX: number, aspect: number): void {
    this.computeTargets(mode, playerX, 0, aspect);
    this.camera.position.copy(this.targetPos);
    this.currentLook.copy(this.targetLook);
    this.camera.lookAt(this.currentLook);
    this.camera.fov = this.targetFov(mode, 0, aspect);
    this.camera.updateProjectionMatrix();
  }

  private targetFov(mode: CameraMode, turboRatio: number, aspect: number): number {
    const isNarrow = aspect < 0.78;
    if (mode === 'title' || mode === 'victory') return isNarrow ? 50 : 44;
    if (mode === 'quiz') return isNarrow ? 66 : 54;
    return (isNarrow ? 64 : 52) + turboRatio * 6.5;
  }

  private computeTargets(mode: CameraMode, playerX: number, elapsed: number, aspect: number): void {
    const isNarrow = aspect < 0.78;
    if (mode === 'title') {
      // Frame Billy cleanly in the OPEN RIGHT half of desktop (clear of left title card!),
      // and upper center on mobile portrait (clear of bottom title card!)
      const sway = Math.sin(elapsed * 0.75) * 0.35;
      if (isNarrow) {
        this.targetPos.set(0.25 + sway * 0.35, 1.9, 5.2);
        this.targetLook.set(0, 0.45, 0);
      } else {
        this.targetPos.set(-0.95 + sway * 0.4, 1.55, 4.35);
        this.targetLook.set(-1.15, 0.95, 0);
      }
      return;
    }

    if (mode === 'victory') {
      const sway = Math.sin(elapsed * 1.1) * 0.35;
      if (isNarrow) {
        this.targetPos.set(sway * 0.4, 1.85, 5.15);
        this.targetLook.set(0, 0.38, 0);
      } else {
        this.targetPos.set(-0.85 + sway * 0.4, 1.55, 4.35);
        this.targetLook.set(-1.1, 0.95, 0);
      }
      return;
    }

    if (mode === 'quiz') {
      this.targetPos.set(playerX * 0.32, isNarrow ? 4.8 : 4.6, isNarrow ? 9.8 : 8.2);
      this.targetLook.set(playerX * 0.18, 2.15, -16.0);
      return;
    }

    // Active play: crisp sightline showing Billy, contact shadow, and upcoming hazards
    this.targetPos.set(playerX * 0.46, isNarrow ? 4.55 : 4.15, isNarrow ? 9.0 : 7.35);
    this.targetLook.set(playerX * 0.28, 1.35, -14.5);
  }

  update(
    dt: number,
    elapsed: number,
    mode: CameraMode,
    playerX: number,
    turboRatio: number,
    reducedMotion: boolean,
  ): void {
    const aspect = this.camera.aspect || 1.6;
    this.computeTargets(mode, playerX, elapsed, aspect);

    const smooth = Math.min(1, dt * 6.5);
    this.camera.position.lerp(this.targetPos, smooth);
    this.currentLook.lerp(this.targetLook, smooth);

    if (this.shakeTimer > 0 && !reducedMotion) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer > 0 ? this.shakeStrength * (this.shakeTimer / 0.28) : 0;
      this.camera.position.x += (Math.random() - 0.5) * decay;
      this.camera.position.y += (Math.random() - 0.5) * decay * 0.7;
    }

    this.camera.lookAt(this.currentLook);

    const wantFov = this.targetFov(mode, turboRatio, aspect);
    if (Math.abs(this.camera.fov - wantFov) > 0.05) {
      this.camera.fov += (wantFov - this.camera.fov) * Math.min(1, dt * 5.5);
      this.camera.updateProjectionMatrix();
    }
  }
}
