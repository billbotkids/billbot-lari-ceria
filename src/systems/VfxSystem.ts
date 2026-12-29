import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
}

interface RingWave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

const CONFETTI_COLORS = [0x38d9ff, 0xff5860, 0xffda45, 0x63dd71, 0xcb75f7, 0xff9141, 0xf472ff];

/**
 * Pooled, event-driven Astro Bot VFX system:
 * - Star pickup sparkles & golden ring contraction
 * - Jump launch puff & landing ring
 * - Turbo jog cyan thruster sparks
 * - Rainbow confetti celebration burst for Quiz Correct & Victory
 * - Gentle cartoon bump stars on obstacle hit
 */
export class VfxSystem {
  readonly group = new THREE.Group();
  private readonly particles: Particle[] = [];
  private readonly rings: RingWave[] = [];
  private readonly shardGeo = new THREE.OctahedronGeometry(0.14, 0);
  private readonly confettiGeo = new THREE.BoxGeometry(0.18, 0.04, 0.12);
  private readonly ringGeo = new THREE.RingGeometry(0.55, 0.8, 28);
  private readonly materials: THREE.Material[] = [];

  private readonly sparkPool: THREE.Mesh[] = [];
  private readonly confettiPool: THREE.Mesh[] = [];
  private readonly ringPool: THREE.Mesh[] = [];
  private trailTimer = 0;
  private slideTimer = 0;

  constructor() {
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.materials.push(sparkMat);

    // Pre-allocate pooled spark meshes
    for (let i = 0; i < 64; i += 1) {
      const m = new THREE.Mesh(this.shardGeo, sparkMat.clone());
      m.visible = false;
      this.materials.push(m.material as THREE.Material);
      this.group.add(m);
      this.sparkPool.push(m);
    }

    // Pre-allocate pooled confetti meshes
    for (let i = 0; i < 72; i += 1) {
      const mat = new THREE.MeshStandardMaterial({
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        emissive: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        emissiveIntensity: 0.35,
        roughness: 0.25,
        side: THREE.DoubleSide,
      });
      this.materials.push(mat);
      const m = new THREE.Mesh(this.confettiGeo, mat);
      m.visible = false;
      this.group.add(m);
      this.confettiPool.push(m);
    }

    // Pre-allocate expanding ring waves
    for (let i = 0; i < 12; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38d9ff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      this.materials.push(mat);
      const m = new THREE.Mesh(this.ringGeo, mat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.group.add(m);
      this.ringPool.push(m);
    }
  }

  private spawnParticle(
    pool: THREE.Mesh[],
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    maxLife: number,
    gravity: number,
    scale: number,
    overrideColor = true,
  ): void {
    const mesh = pool.find((m) => !m.visible);
    if (!mesh) return;
    mesh.visible = true;
    mesh.position.copy(pos);
    mesh.scale.setScalar(scale);
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    if (overrideColor && mesh.material instanceof THREE.MeshBasicMaterial) {
      mesh.material.color.setHex(colorHex);
    }
    this.particles.push({
      mesh,
      vel: vel.clone(),
      rotVel: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8),
      life: 0,
      maxLife,
      gravity,
      baseScale: scale,
    });
  }

  private spawnRing(pos: THREE.Vector3, colorHex: number, startScale: number, endScale: number, maxLife = 0.42): void {
    const mesh = this.ringPool.find((m) => !m.visible);
    if (!mesh) return;
    mesh.visible = true;
    mesh.position.set(pos.x, Math.max(0.06, pos.y), pos.z);
    mesh.scale.setScalar(startScale);
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = 0.9;
    this.rings.push({ mesh, life: 0, maxLife, startScale, endScale });
  }

  emitJump(pos: THREE.Vector3): void {
    this.spawnRing(new THREE.Vector3(pos.x, 0.08, pos.z), 0x45f5ff, 0.55, 2.1, 0.38);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      this.spawnParticle(
        this.sparkPool,
        new THREE.Vector3(pos.x, pos.y + 0.15, pos.z),
        new THREE.Vector3(Math.cos(a) * 2.8, 1.8 + Math.random() * 1.4, Math.sin(a) * 2.8),
        i % 2 === 0 ? 0x62f6ff : 0xffffff,
        0.38,
        5.5,
        0.85,
      );
    }
  }

  emitLand(pos: THREE.Vector3): void {
    this.spawnRing(new THREE.Vector3(pos.x, 0.08, pos.z), 0xffffff, 0.45, 2.25, 0.32);
  }

  emitStarPickup(pos: THREE.Vector3): void {
    this.spawnRing(pos, 0xffe047, 1.35, 0.2, 0.28);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      this.spawnParticle(
        this.sparkPool,
        pos,
        new THREE.Vector3(Math.cos(a) * 3.4, 2.5 + Math.random() * 2.6, Math.sin(a) * 3.4),
        i % 2 === 0 ? 0xffe047 : 0xffffff,
        0.48,
        6.5,
        1.05,
      );
    }
  }

  emitHit(pos: THREE.Vector3): void {
    this.spawnRing(new THREE.Vector3(pos.x, pos.y + 0.8, pos.z), 0xff5860, 0.6, 2.8, 0.4);
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      this.spawnParticle(
        this.sparkPool,
        new THREE.Vector3(pos.x, pos.y + 0.9, pos.z),
        new THREE.Vector3(Math.cos(a) * 4.2, 3.2 + Math.random() * 2.2, Math.sin(a) * 4.2),
        i % 2 === 0 ? 0xff7a25 : 0xffe24a,
        0.55,
        9.5,
        1.15,
      );
    }
  }

  emitQuizCelebration(pos: THREE.Vector3): void {
    this.spawnRing(new THREE.Vector3(pos.x, 0.2, pos.z), 0x45ffbc, 0.7, 5.2, 0.68);
    this.spawnRing(new THREE.Vector3(pos.x, 1.0, pos.z), 0xffe047, 0.5, 4.4, 0.55);
    for (let i = 0; i < 42; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.6 + Math.random() * 5.2;
      this.spawnParticle(
        this.confettiPool,
        new THREE.Vector3(pos.x + (Math.random() - 0.5) * 1.4, pos.y + 1.4, pos.z),
        new THREE.Vector3(Math.cos(a) * spd, 4.8 + Math.random() * 4.6, Math.sin(a) * spd),
        0,
        1.35 + Math.random() * 0.55,
        7.5,
        1.45,
        false,
      );
    }
  }

  emitSlideSparks(dt: number, pos: THREE.Vector3): void {
    this.slideTimer += dt * 34;
    while (this.slideTimer >= 1) {
      this.slideTimer -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const color = Math.random() < 0.65 ? 0x36f5ff : 0xffe047;
      this.spawnParticle(
        this.sparkPool,
        new THREE.Vector3(pos.x + side * (0.28 + Math.random() * 0.25), 0.12 + Math.random() * 0.12, pos.z + 0.15),
        new THREE.Vector3(side * (1.4 + Math.random() * 2.0), 1.4 + Math.random() * 1.9, 4.4 + Math.random() * 2.8),
        color,
        0.32 + Math.random() * 0.16,
        7.0,
        0.72 + Math.random() * 0.35,
      );
    }
  }

  emitTurboTrail(dt: number, pos: THREE.Vector3, intensity: number): void {
    if (intensity <= 0.15) return;
    this.trailTimer += dt * (10 + intensity * 26);
    while (this.trailTimer >= 1) {
      this.trailTimer -= 1;
      const color = intensity > 0.68 ? 0x36f5ff : 0xffffff;
      this.spawnParticle(
        this.sparkPool,
        new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.6, pos.y + 0.25 + Math.random() * 0.35, pos.z + 0.45),
        new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.6 + Math.random() * 0.8, 3.8 + intensity * 3.5),
        color,
        0.28 + Math.random() * 0.14,
        1.5,
        0.55 + intensity * 0.45,
      );
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      p.mesh.scale.setScalar(p.baseScale * (1 - t * 0.82));
    }

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.mesh.visible = false;
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      const s = r.startScale + (r.endScale - r.startScale) * ease;
      r.mesh.scale.setScalar(s);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.88 * (1 - t);
    }
  }

  clear(): void {
    for (const p of this.particles) p.mesh.visible = false;
    this.particles.length = 0;
    for (const r of this.rings) r.mesh.visible = false;
    this.rings.length = 0;
  }

  dispose(): void {
    this.shardGeo.dispose();
    this.confettiGeo.dispose();
    this.ringGeo.dispose();
    for (const m of this.materials) m.dispose();
  }
}
