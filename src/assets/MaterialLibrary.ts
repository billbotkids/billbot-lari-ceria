import * as THREE from 'three';
import {
  createBoostPadTexture,
  createCautionStripeTexture,
  createContactShadowTexture,
  createDuckDecalTexture,
  createJumpDecalTexture,
  createPillarStripeTexture,
  createTrackTileTexture,
} from './ProceduralTextures';

/**
 * Shared Astro Bot glossy toy-world material library.
 * Reusing roles keeps draw calls and memory minimal while creating tactile material contrast.
 */
export class MaterialLibrary {
  readonly trackDeck: THREE.MeshPhysicalMaterial;
  readonly trackSideWhite: THREE.MeshPhysicalMaterial;
  readonly railGlowCyan: THREE.MeshStandardMaterial;
  readonly hurdleStripe: THREE.MeshPhysicalMaterial;
  readonly hurdleBody: THREE.MeshPhysicalMaterial;
  readonly laserMagenta: THREE.MeshStandardMaterial;
  readonly archWhite: THREE.MeshPhysicalMaterial;
  readonly pillarStriped: THREE.MeshPhysicalMaterial;
  readonly pillarCapGold: THREE.MeshPhysicalMaterial;
  readonly starGold: THREE.MeshPhysicalMaterial;
  readonly boostPad: THREE.MeshStandardMaterial;
  readonly duckDecal: THREE.MeshBasicMaterial;
  readonly jumpDecal: THREE.MeshBasicMaterial;
  readonly contactShadow: THREE.MeshBasicMaterial;
  readonly islandGrass: THREE.MeshStandardMaterial;
  readonly islandCliff: THREE.MeshStandardMaterial;
  readonly quizFrameBlue: THREE.MeshPhysicalMaterial;
  readonly quizGlowGold: THREE.MeshStandardMaterial;

  private readonly textures: THREE.Texture[] = [];

  constructor() {
    const trackTex = createTrackTileTexture();
    trackTex.repeat.set(1, 2);
    const cautionTex = createCautionStripeTexture();
    cautionTex.repeat.set(2, 1);
    const pillarTex = createPillarStripeTexture();
    const duckTex = createDuckDecalTexture();
    const jumpTex = createJumpDecalTexture();
    const boostTex = createBoostPadTexture();
    const shadowTex = createContactShadowTexture();

    this.textures.push(trackTex, cautionTex, pillarTex, duckTex, jumpTex, boostTex, shadowTex);

    this.trackDeck = new THREE.MeshPhysicalMaterial({
      map: trackTex,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.9,
    });

    this.trackSideWhite = new THREE.MeshPhysicalMaterial({
      color: '#e9f4ff',
      roughness: 0.22,
      metalness: 0.06,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.0,
    });

    this.railGlowCyan = new THREE.MeshStandardMaterial({
      color: '#19c3ff',
      emissive: '#0284c7',
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.0,
    });

    this.hurdleStripe = new THREE.MeshPhysicalMaterial({
      map: cautionTex,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });

    this.hurdleBody = new THREE.MeshPhysicalMaterial({
      color: '#ff5d38',
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
    });

    this.laserMagenta = new THREE.MeshStandardMaterial({
      color: '#e879f9',
      emissive: '#c026d3',
      emissiveIntensity: 1.38,
      roughness: 0.15,
      metalness: 0.0,
      toneMapped: false,
    });

    this.archWhite = new THREE.MeshPhysicalMaterial({
      color: '#f8fbff',
      roughness: 0.18,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    this.pillarStriped = new THREE.MeshPhysicalMaterial({
      map: pillarTex,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
    });

    this.pillarCapGold = new THREE.MeshPhysicalMaterial({
      color: '#ffbe15',
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });

    this.starGold = new THREE.MeshPhysicalMaterial({
      color: '#ffd024',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      roughness: 0.14,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    this.boostPad = new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: '#06b6d4',
      emissiveMap: boostTex,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.duckDecal = new THREE.MeshBasicMaterial({
      map: duckTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.jumpDecal = new THREE.MeshBasicMaterial({
      map: jumpTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.contactShadow = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });

    this.islandGrass = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.55,
    });

    this.islandCliff = new THREE.MeshStandardMaterial({
      color: '#ffd8a8',
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });

    this.quizFrameBlue = new THREE.MeshPhysicalMaterial({
      color: '#0ea5ff',
      roughness: 0.18,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    this.quizGlowGold = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#fbbf24',
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.2,
      toneMapped: false,
    });
  }

  dispose(): void {
    const mats: THREE.Material[] = [
      this.trackDeck,
      this.trackSideWhite,
      this.railGlowCyan,
      this.hurdleStripe,
      this.hurdleBody,
      this.laserMagenta,
      this.archWhite,
      this.pillarStriped,
      this.pillarCapGold,
      this.starGold,
      this.boostPad,
      this.duckDecal,
      this.jumpDecal,
      this.contactShadow,
      this.islandGrass,
      this.islandCliff,
      this.quizFrameBlue,
      this.quizGlowGold,
    ];
    for (const m of mats) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
