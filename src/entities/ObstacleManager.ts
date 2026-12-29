import * as THREE from 'three';
import type { MaterialLibrary } from '../assets/MaterialLibrary';
import { LANE_SPACING } from '../assets/WorldKit';

export type ObstacleKind = 'hurdle' | 'laser_arch' | 'pillar' | 'boost';

export interface ActiveObstacle {
  kind: ObstacleKind;
  lane: -1 | 0 | 1;
  z: number;
  group: THREE.Group;
  collider: THREE.Box3;
  hitHandled: boolean;
  beacon?: THREE.Object3D;
}

export interface ActiveStar {
  lane: -1 | 0 | 1;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Mesh;
  collected: boolean;
  phase: number;
}

/**
 * Authored 3-family Astro Bot obstacle & collectible spawner:
 * 1. `hurdle` (LOW - JUMP!): beveled coral-orange caution barrier + yellow upward floor decal
 * 2. `laser_arch` (HIGH - DUCK!): glossy white side pylons + pulsing magenta energy beam + floor down-chevron decal
 * 3. `pillar` (FULL - DODGE!): tall striped toy bumper column with spinning gold beacon
 * 4. `boost`: glowing cyan speed pad
 * 5. `star`: rotating glossy gold energy stars forming guiding jump/duck arcs
 */
export class ObstacleManager {
  readonly group = new THREE.Group();
  readonly obstacles: ActiveObstacle[] = [];
  readonly stars: ActiveStar[] = [];

  private readonly hurdleBeamGeo = new THREE.BoxGeometry(2.15, 0.56, 0.42);
  private readonly hurdleLegGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.88, 10);
  private readonly archPylonGeo = new THREE.CylinderGeometry(0.16, 0.2, 2.55, 10);
  private readonly laserBeamGeo = new THREE.CylinderGeometry(0.24, 0.24, 2.25, 14);
  private readonly archTopGeo = new THREE.BoxGeometry(2.48, 0.28, 0.44);
  private readonly pillarGeo = new THREE.CylinderGeometry(0.72, 0.78, 2.75, 16);
  private readonly pillarCapGeo = new THREE.SphereGeometry(0.46, 14, 12);
  private readonly decalGeo = new THREE.PlaneGeometry(2.0, 2.0);
  private readonly boostGeo = new THREE.PlaneGeometry(1.9, 3.2);
  private readonly starGeo = this.createStarGeometry();

  private spawnDistanceLeft = 18;

  constructor(private readonly mats: MaterialLibrary) {}

  private createStarGeometry(): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    const spikes = 5;
    const outer = 0.42;
    const inner = 0.2;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outer : inner;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    geo.center();
    return geo;
  }

  private buildHurdle(lane: -1 | 0 | 1, z: number): ActiveObstacle {
    const g = new THREE.Group();
    g.position.set(lane * LANE_SPACING, 0, z);

    const beam = new THREE.Mesh(this.hurdleBeamGeo, this.mats.hurdleStripe);
    beam.position.y = 0.62;
    beam.castShadow = true;
    g.add(beam);

    for (const side of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(this.hurdleLegGeo, this.mats.hurdleBody);
      leg.position.set(side, 0.44, 0);
      leg.castShadow = true;
      g.add(leg);
    }

    const decal = new THREE.Mesh(this.decalGeo, this.mats.jumpDecal);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(0, 0.03, 2.3);
    g.add(decal);

    this.group.add(g);
    const ob: ActiveObstacle = {
      kind: 'hurdle',
      lane,
      z,
      group: g,
      collider: new THREE.Box3(),
      hitHandled: false,
    };
    this.obstacles.push(ob);
    return ob;
  }

  private buildLaserArch(lane: -1 | 0 | 1, z: number): ActiveObstacle {
    const g = new THREE.Group();
    g.position.set(lane * LANE_SPACING, 0, z);

    for (const side of [-1.08, 1.08]) {
      const pylon = new THREE.Mesh(this.archPylonGeo, this.mats.archWhite);
      pylon.position.set(side, 1.27, 0);
      pylon.castShadow = true;
      g.add(pylon);
    }

    const topCap = new THREE.Mesh(this.archTopGeo, this.mats.quizFrameBlue);
    topCap.position.y = 2.55;
    g.add(topCap);

    // Pulsing magenta energy beam at Y=1.46m (Billy MUST duck underneath!)
    const laser = new THREE.Mesh(this.laserBeamGeo, this.mats.laserMagenta);
    laser.rotation.z = Math.PI / 2;
    laser.position.y = 1.46;
    g.add(laser);

    const decal = new THREE.Mesh(this.decalGeo, this.mats.duckDecal);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(0, 0.03, 2.5);
    g.add(decal);

    this.group.add(g);
    const ob: ActiveObstacle = {
      kind: 'laser_arch',
      lane,
      z,
      group: g,
      collider: new THREE.Box3(),
      hitHandled: false,
      beacon: laser,
    };
    this.obstacles.push(ob);
    return ob;
  }

  private buildPillar(lane: -1 | 0 | 1, z: number): ActiveObstacle {
    const g = new THREE.Group();
    g.position.set(lane * LANE_SPACING, 0, z);

    const body = new THREE.Mesh(this.pillarGeo, this.mats.pillarStriped);
    body.position.y = 1.38;
    body.castShadow = true;
    g.add(body);

    const cap = new THREE.Mesh(this.pillarCapGeo, this.mats.pillarCapGold);
    cap.position.y = 2.86;
    cap.castShadow = true;
    g.add(cap);

    this.group.add(g);
    const ob: ActiveObstacle = {
      kind: 'pillar',
      lane,
      z,
      group: g,
      collider: new THREE.Box3(),
      hitHandled: false,
      beacon: cap,
    };
    this.obstacles.push(ob);
    return ob;
  }

  private buildBoostPad(lane: -1 | 0 | 1, z: number): ActiveObstacle {
    const g = new THREE.Group();
    g.position.set(lane * LANE_SPACING, 0, z);
    const pad = new THREE.Mesh(this.boostGeo, this.mats.boostPad);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.035;
    g.add(pad);
    this.group.add(g);
    const ob: ActiveObstacle = {
      kind: 'boost',
      lane,
      z,
      group: g,
      collider: new THREE.Box3(),
      hitHandled: false,
    };
    this.obstacles.push(ob);
    return ob;
  }

  spawnStar(lane: -1 | 0 | 1, y: number, z: number): void {
    const mesh = new THREE.Mesh(this.starGeo, this.mats.starGold);
    const x = lane * LANE_SPACING;
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.stars.push({ lane, x, y, z, mesh, collected: false, phase: z * 0.25 });
  }

  /**
   * Populates a crisp, showcase-readable opening sequence so the very first frame
   * shows Billy facing guiding stars, a hurdle, a duck arch, and a toy pillar.
   */
  seedShowcaseRunway(): void {
    this.clear();
    // Inviting gold star ribbon straight ahead
    for (let i = 0; i < 3; i += 1) {
      this.spawnStar(0, 1.0, -8 - i * 3.0);
    }
    // Generous kid-paced opening: hurdle at -25, laser arch at -46, pillars at -68, duck arch at -90
    this.buildHurdle(0, -25);
    this.spawnStar(0, 2.35, -25);
    this.spawnStar(-1, 1.0, -25);
    this.spawnStar(1, 1.0, -25);

    // Overhead laser arch on right lane + boost pad on left
    this.buildLaserArch(1, -46);
    this.spawnStar(1, 0.55, -46);
    this.buildBoostPad(-1, -46);

    // Toy pillars flanking center lane
    this.buildPillar(-1, -68);
    this.buildPillar(1, -68);
    this.spawnStar(0, 1.0, -68);

    // Wide center laser arch teaching ducking clearly
    this.buildLaserArch(0, -90);
    this.spawnStar(0, 0.52, -88);
    this.spawnStar(0, 0.52, -92);

    this.spawnDistanceLeft = 27;
  }

  spawnPatternRow(z: number, difficulty: number, rng: () => number): void {
    const lanes: Array<-1 | 0 | 1> = [-1, 0, 1];
    const roll = rng();

    if (roll < 0.26) {
      // Single or double hurdle (jump!)
      const l = lanes[Math.floor(rng() * 3)];
      this.buildHurdle(l, z);
      this.spawnStar(l, 2.4, z);
      if (difficulty > 0.35 && rng() < 0.5) {
        const other = lanes.find((x) => x !== l)!;
        this.buildPillar(other, z);
      } else {
        const free = lanes.find((x) => x !== l)!;
        for (let k = -1; k <= 1; k += 1) {
          this.spawnStar(free, 1.0, z + k * 2.8);
        }
      }
    } else if (roll < 0.52) {
      // Overhead Laser Limbo Arch (duck!)
      const l = lanes[Math.floor(rng() * 3)];
      this.buildLaserArch(l, z);
      this.spawnStar(l, 0.55, z);
      if (difficulty > 0.45 && rng() < 0.55) {
        const other = lanes.find((x) => x !== l)!;
        this.buildLaserArch(other, z);
      }
      const boostLane = lanes.find((x) => x !== l && rng() < 0.45);
      if (boostLane !== undefined) this.buildBoostPad(boostLane, z);
    } else if (roll < 0.78) {
      // 1-2 Toy Pillars (guaranteed >= 1 open lane!)
      const openLane = lanes[Math.floor(rng() * 3)];
      for (const l of lanes) {
        if (l !== openLane) {
          if (rng() < 0.72 || l === lanes[(lanes.indexOf(openLane) + 1) % 3]) {
            this.buildPillar(l, z);
          }
        }
      }
      for (let k = -1; k <= 1; k += 1) {
        this.spawnStar(openLane, 1.0, z + k * 2.6);
      }
    } else {
      // Friendly wave: hurdles across all 3 lanes (jump!) OR boost pad + star line
      if (rng() < 0.5) {
        for (const l of lanes) {
          this.buildHurdle(l, z);
          this.spawnStar(l, 2.35, z);
        }
      } else {
        const l = lanes[Math.floor(rng() * 3)];
        this.buildBoostPad(l, z);
        for (let k = -1; k <= 2; k += 1) {
          this.spawnStar(l, 1.05, z - k * 2.8);
        }
      }
    }
  }

  update(
    dt: number,
    elapsed: number,
    speed: number,
    allowSpawning: boolean,
    difficulty: number,
    rng: () => number,
  ): void {
    // Advance & recycle obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const ob = this.obstacles[i];
      ob.z += speed * dt;
      ob.group.position.z = ob.z;

      if (ob.beacon) {
        if (ob.kind === 'laser_arch') {
          const s = 0.92 + Math.sin(elapsed * 9) * 0.14;
          ob.beacon.scale.set(s, 1, s);
        } else if (ob.kind === 'pillar') {
          ob.beacon.rotation.y += dt * 3;
          ob.beacon.position.y = 2.86 + Math.sin(elapsed * 4 + ob.z * 0.2) * 0.08;
        }
      }

      const cx = ob.lane * LANE_SPACING;
      if (ob.kind === 'hurdle') {
        ob.collider.min.set(cx - 1.02, 0, ob.z - 0.34);
        ob.collider.max.set(cx + 1.02, 0.92, ob.z + 0.34);
      } else if (ob.kind === 'laser_arch') {
        // Dangerous band is HIGH (1.02..2.45m) so ducking (height 0.72m) clears safely!
        ob.collider.min.set(cx - 1.02, 1.02, ob.z - 0.3);
        ob.collider.max.set(cx + 1.02, 2.45, ob.z + 0.3);
      } else if (ob.kind === 'pillar') {
        ob.collider.min.set(cx - 0.72, 0, ob.z - 0.72);
        ob.collider.max.set(cx + 0.72, 2.75, ob.z + 0.72);
      } else {
        ob.collider.min.set(cx - 0.95, 0, ob.z - 1.5);
        ob.collider.max.set(cx + 0.95, 0.45, ob.z + 1.5);
      }

      if (ob.z > 14) {
        this.group.remove(ob.group);
        this.obstacles.splice(i, 1);
      }
    }

    // Advance & spin collectibles
    for (let i = this.stars.length - 1; i >= 0; i -= 1) {
      const st = this.stars[i];
      st.z += speed * dt;
      st.mesh.position.z = st.z;
      st.mesh.position.y = st.y + Math.sin(elapsed * 3.8 + st.phase) * 0.14;
      st.mesh.rotation.y += dt * 2.6;
      if (st.collected || st.z > 12) {
        this.group.remove(st.mesh);
        this.stars.splice(i, 1);
      }
    }

    // Procedural row spawning (paused cleanly during Quiz Gate recovery buffer!)
    if (allowSpawning) {
      this.spawnDistanceLeft -= speed * dt;
      if (this.spawnDistanceLeft <= 0) {
        this.spawnPatternRow(-108, difficulty, rng);
        this.spawnDistanceLeft = Math.max(20, 27 - difficulty * 4.5 + rng() * 5);
      }
    }
  }

  clear(): void {
    for (const ob of this.obstacles) this.group.remove(ob.group);
    this.obstacles.length = 0;
    for (const st of this.stars) this.group.remove(st.mesh);
    this.stars.length = 0;
    this.spawnDistanceLeft = 18;
  }

  dispose(): void {
    this.clear();
    this.hurdleBeamGeo.dispose();
    this.hurdleLegGeo.dispose();
    this.archPylonGeo.dispose();
    this.laserBeamGeo.dispose();
    this.archTopGeo.dispose();
    this.pillarGeo.dispose();
    this.pillarCapGeo.dispose();
    this.decalGeo.dispose();
    this.boostGeo.dispose();
    this.starGeo.dispose();
  }
}
