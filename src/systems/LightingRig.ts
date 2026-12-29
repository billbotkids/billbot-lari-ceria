import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Bright, sunlit Astro Bot-style lighting rig:
 * - Studio RoomEnvironment baked into PMREM for glossy toy clearcoat reflections
 * - Vibrant gradient Sky Dome with crisp sun disc & warm horizon glow
 * - Shadow-casting warm key light following player Z + hemisphere fill + cool cyan rim light
 */
export class LightingRig {
  readonly sky: THREE.Mesh;
  readonly keyLight: THREE.DirectionalLight;
  readonly rimLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, _isMobile: boolean) {
    // Bake studio IBL safely so unsupported laptop GPUs still render cleanly with direct lights
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = this.envRT.texture;
      scene.environmentIntensity = 0.62;
      pmrem.dispose();
    } catch (err) {
      console.warn('LightingRig: PMREM env bake skipped.', err);
    }

    // Soft distant atmospheric fog starting far past immediate decision space
    scene.background = new THREE.Color('#4fc0ff');
    scene.fog = new THREE.Fog('#7dd4ff', 76, 175);

    // Gradient sky dome shader with sun disc and cloud-warm horizon
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 18),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: true,
        uniforms: {
          uTop: { value: new THREE.Color('#0d68eb') },
          uMid: { value: new THREE.Color('#3cbcff') },
          uHorizon: { value: new THREE.Color('#c8f0ff') },
          uBelow: { value: new THREE.Color('#69d2ff') },
          uSunColor: { value: new THREE.Color('#fff5c2') },
          uSunDir: { value: new THREE.Vector3(-0.35, 0.36, -0.86).normalize() },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform vec3 uTop;
          uniform vec3 uMid;
          uniform vec3 uHorizon;
          uniform vec3 uBelow;
          uniform vec3 uSunColor;
          uniform vec3 uSunDir;
          void main() {
            float h = clamp(vDir.y, 0.0, 1.0);
            vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
            col = mix(col, uTop, smoothstep(0.28, 0.92, h));
            if (vDir.y < 0.0) {
              col = mix(uHorizon, uBelow, smoothstep(0.0, -0.55, vDir.y));
            }
            float d = clamp(dot(normalize(vDir), normalize(uSunDir)), 0.0, 1.0);
            col += uSunColor * (pow(d, 420.0) * 1.15 + pow(d, 10.0) * 0.22);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    // Balanced sky + soft green-mint ground bounce so bright white surfaces never clip
    this.hemiLight = new THREE.HemisphereLight('#d6eeff', '#5fd6a0', 0.92);
    scene.add(this.hemiLight);

    // Sunlit warm key light with crisp soft shadows
    this.keyLight = new THREE.DirectionalLight('#fff4d4', 1.55);
    this.keyLight.position.set(-14, 24, 16);
    this.keyLight.castShadow = true;
    const shadowSize = 1024;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 90;
    this.keyLight.shadow.camera.left = -22;
    this.keyLight.shadow.camera.right = 22;
    this.keyLight.shadow.camera.top = 28;
    this.keyLight.shadow.camera.bottom = -28;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    scene.add(this.keyLight);
    scene.add(this.keyLight.target);

    // Cool cyan rim light from ahead/right to sculpt Billy's glossy silhouette
    this.rimLight = new THREE.DirectionalLight('#54e4ff', 0.85);
    this.rimLight.position.set(14, 10, -18);
    scene.add(this.rimLight);
  }

  follow(playerZ: number): void {
    this.sky.position.set(0, 0, playerZ);
    this.keyLight.position.set(-14, 24, playerZ + 14);
    this.keyLight.target.position.set(0, 0, playerZ - 14);
    this.keyLight.target.updateMatrixWorld();
    this.rimLight.position.set(14, 10, playerZ - 20);
  }

  dispose(): void {
    this.envRT?.dispose();
    this.sky.geometry.dispose();
    (this.sky.material as THREE.Material).dispose();
  }
}
