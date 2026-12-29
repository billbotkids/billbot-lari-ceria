import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Selective Bloom + ACES Filmic Output pipeline with automatic mobile/FPS safeguard.
 * Bloom only lifts HDR emissives (LED visor eyes, lasers, stars, boost pads) above threshold 0.92.
 */
export class RenderPipeline {
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private usePost: boolean;
  private postPassCount: number;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    isMobile: boolean,
  ) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, renderer.domElement.clientWidth), Math.max(1, renderer.domElement.clientHeight)),
      0.15, // disciplined Astro Bot selective glow on LED eyes & lasers only
      0.18,
      1.42, // high threshold so bright daytime sky & white ceramic track NEVER wash out!
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Keep mobile super smooth (0 post passes by default on low-res mobile WebGL unless desktop)
    this.usePost = !isMobile;
    this.postPassCount = this.usePost ? 1 : 0;
  }

  get activePostPasses(): number {
    return this.postPassCount;
  }

  setBloomEnabled(enabled: boolean): void {
    this.usePost = enabled;
    this.postPassCount = enabled ? 1 : 0;
  }

  resize(width: number, height: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(Math.max(1, width), Math.max(1, height));
  }

  render(): void {
    if (this.usePost) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.composer.dispose();
  }
}
