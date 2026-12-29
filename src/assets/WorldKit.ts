import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { MaterialLibrary } from './MaterialLibrary';
import { createSeededRandom } from '../utils/random';

export const LANE_SPACING = 2.45;
export const TRACK_WIDTH = 8.1;
export const SEGMENT_LENGTH = 26;
const TRACK_FRONT_BUFFER = 28; // how far behind player Z=0 a segment stays before recycling

interface PropTemplate {
  scene: THREE.Group;
  height: number;
}

interface FloatingProp {
  root: THREE.Object3D;
  baseY: number;
  phase: number;
  amp: number;
  rotSpeed: number;
}

/**
 * Floating Sky-Island Astro Track built from glossy beveled ceramic tiles + cyan energy rails
 * flanked by sunlit floating islands dressed with real Desa BillBot GLB assets:
 * rainbow arches, windmills, PAUD Ceria, round & orange trees, flower bushes, clouds, and balloons.
 */
export class WorldKit {
  readonly group = new THREE.Group();
  private readonly segments: THREE.Group[] = [];
  private readonly segmentCount: number;
  private readonly skyClouds: FloatingProp[] = [];
  private readonly balloons: FloatingProp[] = [];
  private readonly arches: THREE.Group[] = [];
  private readonly loader = new GLTFLoader();
  private readonly rng = createSeededRandom(2026);
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private worldTravel = 0;

  private templates: Record<string, PropTemplate> = {};

  constructor(
    private readonly mats: MaterialLibrary,
    private readonly isMobile = false,
  ) {
    this.segmentCount = isMobile ? 5 : 6;
    this.buildTrackSegments();
    this.buildFallbackBackdrop();
  }

  async loadProps(): Promise<void> {
    const entries: Array<[string, string, number]> = [
      ['rainbow_arch', 'models/world/rainbow_arch.glb', 10.5],
      ['cloud', 'models/world/cloud_lowpoly.glb', 3.4],
      ['round_tree', 'models/world/round_tree.glb', 4.6],
      ['orange_tree', 'models/world/orange_tree.glb', 4.9],
      ['balloon', 'models/props/balloon.glb', 4.8],
    ];
    if (!this.isMobile) {
      entries.push(
        ['bush_flower', 'models/world/bush_flower.glb', 1.6],
        ['windmill', 'models/world/building_windmill.glb', 10.5],
        ['paud', 'models/world/building_paud_ceria.glb', 6.8],
      );
    }

    await Promise.all(
      entries.map(async ([key, url, targetH]) => {
        try {
          const gltf = await this.loader.loadAsync(url);
          const root = gltf.scene;
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          box.getSize(size);
          const scale = size.y > 0.01 ? targetH / size.y : 1;
          root.scale.setScalar(scale);
          // Shift so min.y sits cleanly at 0
          const scaledBox = new THREE.Box3().setFromObject(root);
          root.position.y -= scaledBox.min.y;
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = false; // keep shadow budget tight for mobile 60fps
              obj.receiveShadow = true;
              const m = obj.material;
              if (m instanceof THREE.MeshStandardMaterial) {
                m.roughness = Math.min(0.72, Math.max(0.28, m.roughness));
                m.envMapIntensity = 0.85;
              }
            }
          });
          const wrapper = new THREE.Group();
          wrapper.add(root);
          this.templates[key] = { scene: wrapper, height: targetH };
        } catch (err) {
          console.warn(`WorldKit: failed to load ${url}`, err);
        }
      }),
    );

    this.dressSegmentsWithProps();
    this.buildSkyLayer();
  }

  private buildTrackSegments(): void {
    const deckGeo = new THREE.BoxGeometry(TRACK_WIDTH, 0.72, SEGMENT_LENGTH);
    const skirtGeo = new THREE.BoxGeometry(TRACK_WIDTH + 0.65, 0.9, SEGMENT_LENGTH);
    const railGeo = new THREE.BoxGeometry(0.32, 0.42, SEGMENT_LENGTH);
    const railGlowGeo = new THREE.BoxGeometry(0.14, 0.14, SEGMENT_LENGTH);
    const lampPostGeo = new THREE.CylinderGeometry(0.11, 0.15, 1.5, 8);
    const lampBulbGeo = new THREE.SphereGeometry(0.22, 10, 8);
    const islandTopGeo = new THREE.CylinderGeometry(6.8, 6.2, 1.2, 10);
    const islandCliffGeo = new THREE.ConeGeometry(6.1, 7.6, 10);
    const miniIslandTopGeo = new THREE.CylinderGeometry(4.0, 3.5, 0.95, 8);
    const miniIslandCliffGeo = new THREE.ConeGeometry(3.4, 5.2, 8);
    const stripePostGeo = new THREE.BoxGeometry(0.22, 0.52, 0.42);

    this.disposables.push(
      deckGeo,
      skirtGeo,
      railGeo,
      railGlowGeo,
      lampPostGeo,
      lampBulbGeo,
      islandTopGeo,
      islandCliffGeo,
      miniIslandTopGeo,
      miniIslandCliffGeo,
      stripePostGeo,
    );

    for (let i = 0; i < this.segmentCount; i += 1) {
      const seg = new THREE.Group();
      seg.position.z = -i * SEGMENT_LENGTH + 8;

      // Glossy beveled ceramic track deck
      const deck = new THREE.Mesh(deckGeo, this.mats.trackDeck);
      deck.position.y = -0.36;
      deck.receiveShadow = true;
      seg.add(deck);

      // White floating hull underside
      const skirt = new THREE.Mesh(skirtGeo, this.mats.trackSideWhite);
      skirt.position.y = -1.06;
      seg.add(skirt);

      // Glowing side bumper rails + toy pylons
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, this.mats.trackSideWhite);
        rail.position.set(side * (TRACK_WIDTH * 0.5 + 0.18), 0.18, 0);
        rail.receiveShadow = true;
        seg.add(rail);

        const glow = new THREE.Mesh(railGlowGeo, this.mats.railGlowCyan);
        glow.position.set(side * (TRACK_WIDTH * 0.5 + 0.04), 0.34, 0);
        seg.add(glow);

        // Buoy posts per segment (1 on mobile to cut draw calls, 2 on desktop)
        const postZs = this.isMobile ? [0] : [-SEGMENT_LENGTH * 0.25, SEGMENT_LENGTH * 0.25];
        for (const pz of postZs) {
          const post = new THREE.Mesh(lampPostGeo, this.mats.archWhite);
          post.position.set(side * (TRACK_WIDTH * 0.5 + 0.48), 0.55, pz);
          seg.add(post);

          const bulb = new THREE.Mesh(lampBulbGeo, this.mats.railGlowCyan);
          bulb.position.set(side * (TRACK_WIDTH * 0.5 + 0.48), 1.38, pz);
          seg.add(bulb);
        }
      }

      // Flanking floating Sky-Island platforms (alternating big/small for rhythmic depth)
      const isLeftBig = i % 2 === 0;
      for (const side of [-1, 1]) {
        const big = side === -1 ? isLeftBig : !isLeftBig;
        const island = new THREE.Group();
        const dist = big ? 13.8 : 11.4;
        island.position.set(side * dist, -0.6 + (this.rng() - 0.5) * 1.4, (this.rng() - 0.5) * 4);
        island.rotation.y = this.rng() * Math.PI * 2;

        const top = new THREE.Mesh(big ? islandTopGeo : miniIslandTopGeo, this.mats.islandGrass);
        top.position.y = big ? -0.6 : -0.45;
        top.receiveShadow = true;
        island.add(top);

        const cliff = new THREE.Mesh(big ? islandCliffGeo : miniIslandCliffGeo, this.mats.islandCliff);
        cliff.rotation.x = Math.PI;
        cliff.position.y = big ? -4.8 : -3.4;
        island.add(cliff);

        island.userData = { islandSlot: true, big, side };
        seg.add(island);
      }

      // Mark arch slot every 3 segments (~78m)
      if (i % 3 === 1) {
        const archSlot = new THREE.Group();
        archSlot.userData = { archSlot: true };
        seg.add(archSlot);
        this.arches.push(archSlot);
      }

      this.segments.push(seg);
      this.group.add(seg);
    }
  }

  private buildFallbackBackdrop(): void {
    // Distant fluffy toy cloud ring visible immediately even before GLBs finish loading
    const fluffGeo = new THREE.IcosahedronGeometry(3.2, 1);
    const fluffMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.65,
      metalness: 0.0,
      envMapIntensity: 0.55,
    });
    this.disposables.push(fluffGeo, fluffMat);

    for (let i = 0; i < 8; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const g = new THREE.Group();
      const s1 = new THREE.Mesh(fluffGeo, fluffMat);
      const s2 = new THREE.Mesh(fluffGeo, fluffMat);
      s2.scale.setScalar(0.75);
      s2.position.set(2.4, -0.4, 0.6);
      const s3 = new THREE.Mesh(fluffGeo, fluffMat);
      s3.scale.setScalar(0.68);
      s3.position.set(-2.3, -0.5, -0.4);
      g.add(s1, s2, s3);
      const y = 10 + (i % 3) * 4.5;
      g.position.set(side * (24 + this.rng() * 24), y, -i * 22 - 10);
      this.group.add(g);
      this.skyClouds.push({
        root: g,
        baseY: y,
        phase: this.rng() * Math.PI * 2,
        amp: 0.85,
        rotSpeed: 0,
      });
    }
  }

  private dressSegmentsWithProps(): void {
    const cloneProp = (key: string): THREE.Object3D | null => {
      const tpl = this.templates[key];
      return tpl ? tpl.scene.clone(true) : null;
    };

    // Place real Desa BillBot Rainbow Arches across track checkpoints
    for (const slot of this.arches) {
      const arch = cloneProp('rainbow_arch');
      if (arch) {
        arch.scale.set(1.18, 1.02, 1.0);
        arch.position.set(0, -0.1, 0);
        slot.add(arch);
      }
    }

    // Populate flanking sky islands with trees, bushes, windmills & PAUD Ceria!
    this.segments.forEach((seg, idx) => {
      seg.traverse((obj) => {
        if (!obj.userData?.islandSlot) return;
        const big = Boolean(obj.userData.big);
        const side = Number(obj.userData.side);

        if (big) {
          // Signature landmark on big islands
          if (idx % 4 === 0 && this.templates.windmill) {
            const wm = cloneProp('windmill');
            if (wm) {
              wm.position.set(side * 0.6, 0, 0);
              wm.rotation.y = side < 0 ? Math.PI * 0.25 : -Math.PI * 0.25;
              obj.add(wm);
            }
          } else if (idx % 4 === 2 && this.templates.paud) {
            const paud = cloneProp('paud');
            if (paud) {
              paud.position.set(side * 0.6, 0, 0);
              paud.rotation.y = side < 0 ? Math.PI * 0.48 : -Math.PI * 0.48;
              obj.add(paud);
            }
          }

          // Surrounding trees & flower bushes (kept lean for mobile 60fps!)
          const treeOffsets: Array<[number, number]> = [
            [-3.1, -2.2],
            [3.0, 1.8],
          ];
          treeOffsets.forEach(([tx, tz], ti) => {
            const tree = cloneProp(ti % 2 === 0 ? 'round_tree' : 'orange_tree');
            if (tree) {
              tree.position.set(tx, 0, tz);
              tree.scale.setScalar(0.88 + this.rng() * 0.28);
              obj.add(tree);
            }
          });
        } else {
          // Cozy small garden islands
          const t1 = cloneProp(idx % 2 === 0 ? 'orange_tree' : 'round_tree');
          if (t1) {
            t1.position.set(-0.6, 0, -0.4);
            t1.scale.setScalar(0.95);
            obj.add(t1);
          }
          const b = cloneProp('bush_flower');
          if (b) {
            b.position.set(1.1, 0, 1.2);
            obj.add(b);
          }
        }
      });
    });
  }

  private buildSkyLayer(): void {
    // Low-poly Desa BillBot clouds drifting softly above the track
    if (this.templates.cloud) {
      for (let i = 0; i < 6; i += 1) {
        const c = this.templates.cloud.scene.clone(true);
        const side = i % 2 === 0 ? -1 : 1;
        const y = 13 + (i % 3) * 4.5;
        c.position.set(side * (16 + this.rng() * 24), y, -i * 28 - 22);
        c.scale.setScalar(1.15 + this.rng() * 0.8);
        this.group.add(c);
        this.skyClouds.push({
          root: c,
          baseY: y,
          phase: this.rng() * Math.PI * 2,
          amp: 0.9,
          rotSpeed: 0,
        });
      }
    }

    // Playful floating balloons in the mid/far parallax layer
    if (this.templates.balloon) {
      for (let i = 0; i < 6; i += 1) {
        const b = this.templates.balloon.scene.clone(true);
        const side = i % 2 === 0 ? -1 : 1;
        const y = 6.5 + (i % 3) * 3.8;
        b.position.set(side * (12 + this.rng() * 14), y, -i * 30 - 18);
        b.scale.setScalar(0.85 + this.rng() * 0.45);
        this.group.add(b);
        this.balloons.push({
          root: b,
          baseY: y,
          phase: this.rng() * Math.PI * 2,
          amp: 1.35,
          rotSpeed: (this.rng() - 0.5) * 0.35,
        });
      }
    }
  }

  update(dt: number, elapsed: number, speed: number): void {
    this.worldTravel += speed * dt;
    const minZ = -((this.segmentCount - 1) * SEGMENT_LENGTH);

    for (const seg of this.segments) {
      seg.position.z += speed * dt;
      if (seg.position.z > TRACK_FRONT_BUFFER) {
        seg.position.z -= this.segmentCount * SEGMENT_LENGTH;
      }
    }

    for (const prop of this.skyClouds) {
      prop.root.position.z += speed * dt * 0.24;
      prop.root.position.y = prop.baseY + Math.sin(elapsed * 0.65 + prop.phase) * prop.amp;
      if (prop.root.position.z > 32) {
        prop.root.position.z = minZ - 12;
      }
    }

    for (const b of this.balloons) {
      b.root.position.z += speed * dt * 0.42;
      b.root.position.y = b.baseY + Math.sin(elapsed * 1.15 + b.phase) * b.amp;
      b.root.rotation.y += b.rotSpeed * dt;
      if (b.root.position.z > 28) {
        b.root.position.z = minZ;
      }
    }
  }

  reset(): void {
    this.worldTravel = 0;
    this.segments.forEach((seg, i) => {
      seg.position.z = -i * SEGMENT_LENGTH + 8;
    });
  }

  get distance(): number {
    return this.worldTravel;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
