import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Direct WebGL render pipeline by default on BOTH laptop & mobile so Windows Intel/ANGLE
 * Chrome never hits HDR EffectComposer framebuffer issues (and renders with vivid contrast!).
 * Optional selective bloom can be opted in via `?bloom=1`.
 */
export class RenderPipeline {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private usePost = false;
  private postPassCount = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    _isMobile: boolean,
  ) {
    const wantBloom = new URLSearchParams(window.location.search).get('bloom') === '1';
    if (wantBloom) {
      this.setBloomEnabled(true);
    }
  }

  get activePostPasses(): number {
    return this.postPassCount;
  }

  setBloomEnabled(enabled: boolean): void {
    if (!enabled) {
      this.usePost = false;
      this.postPassCount = 0;
      return;
    }
    try {
      if (!this.composer) {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(
            Math.max(1, this.renderer.domElement.clientWidth),
            Math.max(1, this.renderer.domElement.clientHeight),
          ),
          0.15,
          0.18,
          1.42,
        );
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(new OutputPass());
      }
      this.usePost = true;
      this.postPassCount = 1;
    } catch (err) {
      console.warn('RenderPipeline: EffectComposer unavailable, using direct render.', err);
      this.usePost = false;
      this.postPassCount = 0;
    }
  }

  resize(width: number, height: number, dpr: number): void {
    if (this.composer && this.bloomPass) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(width, height);
      this.bloomPass.resolution.set(Math.max(1, width), Math.max(1, height));
    }
  }

  render(): void {
    if (this.usePost && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.bloomPass = null;
    this.composer = null;
  }
}
