import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  applyBillBotV45Materials,
  type BillBotShaderController,
  type VisorExpression,
} from '../assets/BillBotShaders';
import type { MaterialLibrary } from '../assets/MaterialLibrary';
import { LANE_SPACING } from '../assets/WorldKit';

export type RobotId = 'billy' | 'si_per' | 'dj' | 'anjing' | 'bunny' | 'rocket';

export interface RobotMeta {
  id: RobotId;
  label: string;
  accent: string;
  url: string;
  yLift: number;
}

export const ROBOT_ROSTER: RobotMeta[] = [
  { id: 'billy', label: 'Billy', accent: '#13bef6', url: 'models/robots/billy.glb', yLift: 0.14 },
  { id: 'anjing', label: 'Anjing', accent: '#ff719e', url: 'models/robots/anjing.glb', yLift: 0.0 },
  { id: 'si_per', label: 'Si Per', accent: '#63dd71', url: 'models/robots/si_per.glb', yLift: 0.0 },
  { id: 'dj', label: 'DJ', accent: '#7c5cff', url: 'models/robots/dj.glb', yLift: 0.0 },
  { id: 'bunny', label: 'Bunny', accent: '#cb75f7', url: 'models/robots/bunny.glb', yLift: 0.18 },
  { id: 'rocket', label: 'Rocket', accent: '#ff5860', url: 'models/robots/rocket.glb', yLift: 0.2 },
];

export type HeroAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'wave' | 'victory';

interface LoadedRobot {
  id: RobotId;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<HeroAnimState, THREE.AnimationAction>;
  shaderCtrl: BillBotShaderController;
  yLift: number;
}

const GRAVITY = 21.5;
const JUMP_VEL = 10.4;

/**
 * Playable Master V4.5 Base.scn Robot Hero with:
 * - Authentic Aurora candy / living aquarium goggles / animated LED visor shaders
 * - Real AnimationMixer clips exported from Base.scn with smooth crossfades
 * - Tactile Astro Bot squash-and-stretch, duck slide, lane banking, and dynamic contact shadow
 * - Separate collision proxy box shrinking height cleanly when ducking!
 */
export class BillBotPlayer {
  readonly group = new THREE.Group();
  readonly visualRoot = new THREE.Group();
  readonly contactShadow: THREE.Mesh;
  readonly shieldMesh: THREE.Mesh;

  private readonly loader = new GLTFLoader();
  private readonly loaded = new Map<RobotId, LoadedRobot>();
  private currentRobot: LoadedRobot | null = null;
  private activeId: RobotId = 'billy';
  private activeAction: THREE.AnimationAction | null = null;
  private activeAnimState: HeroAnimState | null = null;

  lane: -1 | 0 | 1 = 0;
  posY = 0;
  velY = 0;
  grounded = true;
  ducking = false;
  invulnTimer = 0;
  shieldTimer = 0;
  emoteTimer = 0;
  facingCamera = true;
  hitFlashTimer = 0;

  private smoothX = 0;
  private squashX = 1;
  private squashY = 1;
  private squashZ = 1;
  private currentYaw = 0; // 0 = facing +Z (toward camera); PI = facing -Z (down track)
  private duckBlend = 0;
  private fallbackMesh: THREE.Group;
  private loadToken = 0;

  constructor(private readonly mats: MaterialLibrary) {
    this.visualRoot.rotation.order = 'YXZ';
    this.group.add(this.visualRoot);

    // Dynamic contact shadow pinned to ground Y=0.025 so jumps always read clearly
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), mats.contactShadow);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.025;
    this.group.add(this.contactShadow);

    // Subtle glowing Turbo Shield bubble shown after answering a quiz correctly
    const shieldMat = new THREE.MeshPhysicalMaterial({
      color: '#4cf8ff',
      emissive: '#0ea5ff',
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.12, 24, 18), shieldMat);
    this.shieldMesh.position.y = 0.92;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    // Temporary clean placeholder while Billy GLB finishes initial stream
    this.fallbackMesh = this.buildLoadingPlaceholder();
    this.visualRoot.add(this.fallbackMesh);
  }

  private buildLoadingPlaceholder(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({
      color: '#13bef6',
      roughness: 0.2,
      clearcoat: 1.0,
    });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.58, 8, 16), mat);
    body.position.y = 0.78;
    body.castShadow = true;
    g.add(body);
    return g;
  }

  private pickClip(clips: THREE.AnimationClip[], candidates: string[]): THREE.AnimationClip | null {
    for (const want of candidates) {
      const hit = clips.find((c) => c.name === want || c.name.includes(want));
      if (hit) return hit;
    }
    return clips[0] ?? null;
  }

  async loadRobot(id: RobotId): Promise<void> {
    this.activeId = id;
    const token = ++this.loadToken;
    const existing = this.loaded.get(id);
    if (existing) {
      this.activateRobot(existing);
      return;
    }

    const meta = ROBOT_ROSTER.find((r) => r.id === id) ?? ROBOT_ROSTER[0];
    try {
      const gltf = await this.loader.loadAsync(meta.url);
      if (token !== this.loadToken) return;

      const root = gltf.scene;
      // Measure & normalize robot height to ~1.58m matching Astro Bot hero readability
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      const targetH = 1.58;
      const scale = size.y > 0.05 ? targetH / size.y : 1.0;
      root.scale.setScalar(scale);
      const scaledBox = new THREE.Box3().setFromObject(root);
      root.position.y -= scaledBox.min.y - meta.yLift;

      // Upgrade Base.scn materials to authentic Master V4.5 Aurora + Aquarium + LED Visor shaders!
      const shaderCtrl = applyBillBotV45Materials(root);

      const mixer = new THREE.AnimationMixer(root);
      const clips = gltf.animations || [];
      const actions = new Map<HeroAnimState, THREE.AnimationAction>();

      const mapClip = (state: HeroAnimState, names: string[]) => {
        const clip = this.pickClip(clips, names);
        if (!clip) return;
        const act = mixer.clipAction(clip);
        act.enabled = true;
        if (state === 'jump') {
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = true;
        } else {
          act.setLoop(THREE.LoopRepeat, Infinity);
        }
        actions.set(state, act);
      };

      mapClip('idle', ['01_Loco_HoverIdle', '01_Loco_Idle']);
      mapClip('walk', ['02_Loco_CruiseForward', '02_Loco_Walk', '02_Loco_DriveRoll']);
      mapClip('run', ['03_Loco_TurboBoost', '03_Loco_Run', '03_Loco_TurboDrive']);
      mapClip('jump', ['05_Loco_SuperLaunch', '05_Loco_Jump', '05_Loco_BoostJump']);
      mapClip('wave', ['10_Dance_WaveAndSpin', '12_Dance_VictoryParty']);
      mapClip('victory', ['12_Dance_VictoryParty', '10_Dance_WaveAndSpin']);

      const loadedRobot: LoadedRobot = { id, root, mixer, actions, shaderCtrl, yLift: meta.yLift };
      this.loaded.set(id, loadedRobot);
      this.activateRobot(loadedRobot);
    } catch (err) {
      console.error(`BillBotPlayer: failed to load ${meta.url}`, err);
    }
  }

  private activateRobot(robot: LoadedRobot): void {
    this.fallbackMesh.visible = false;
    if (this.currentRobot && this.currentRobot !== robot) {
      this.visualRoot.remove(this.currentRobot.root);
    }
    this.currentRobot = robot;
    if (!this.visualRoot.children.includes(robot.root)) {
      this.visualRoot.add(robot.root);
    }
    this.activeAction = null;
    this.activeAnimState = null;
    this.playAnim(this.facingCamera ? 'wave' : 'idle', 0.01);
  }

  get robotId(): RobotId {
    return this.activeId;
  }

  get isLoaded(): boolean {
    return this.currentRobot !== null;
  }

  playAnim(state: HeroAnimState, fade = 0.14): void {
    if (!this.currentRobot) return;
    if (this.activeAnimState === state) return;
    const next = this.currentRobot.actions.get(state) ?? this.currentRobot.actions.get('idle');
    if (!next) return;
    this.activeAnimState = state;
    next.reset().setEffectiveWeight(1).play();
    if (this.activeAction && this.activeAction !== next) {
      this.activeAction.crossFadeTo(next, fade, false);
    }
    this.activeAction = next;
  }

  setExpression(expr: VisorExpression): void {
    this.currentRobot?.shaderCtrl.setExpression(expr);
  }

  triggerJump(): boolean {
    if (!this.grounded) return false;
    this.grounded = false;
    this.velY = JUMP_VEL;
    this.ducking = false;
    // Squash-and-stretch launch impulse!
    this.squashX = 0.84;
    this.squashY = 1.24;
    this.squashZ = 0.84;
    this.playAnim('jump', 0.08);
    return true;
  }

  triggerHit(): boolean {
    if (this.shieldTimer > 0) {
      this.shieldTimer = 0;
      this.invulnTimer = 1.2;
      this.setExpression('surprised');
      return false; // shield absorbed hit!
    }
    if (this.invulnTimer > 0) return false;
    this.invulnTimer = 1.85;
    this.hitFlashTimer = 0.65;
    this.squashX = 1.22;
    this.squashY = 0.78;
    this.squashZ = 1.22;
    this.setExpression('sad');
    return true;
  }

  grantShield(duration = 8.0): void {
    this.shieldTimer = duration;
  }

  triggerEmote(duration = 1.9, expr: VisorExpression = 'joy'): void {
    this.emoteTimer = duration;
    this.setExpression(expr);
  }

  /**
   * Returns current player collision bounds in world space (shrunk vertically when ducking!).
   */
  getCollisionBox(): THREE.Box3 {
    const halfW = 0.42;
    const height = this.ducking ? 0.72 : 1.48;
    const min = new THREE.Vector3(this.group.position.x - halfW, this.posY + 0.04, -0.36);
    const max = new THREE.Vector3(this.group.position.x + halfW, this.posY + height, 0.36);
    return new THREE.Box3(min, max);
  }

  reset(): void {
    this.lane = 0;
    this.smoothX = 0;
    this.posY = 0;
    this.velY = 0;
    this.grounded = true;
    this.ducking = false;
    this.duckBlend = 0;
    this.invulnTimer = 0;
    this.shieldTimer = 0;
    this.emoteTimer = 0;
    this.hitFlashTimer = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.squashZ = 1;
    this.group.position.set(0, 0, 0);
    this.visualRoot.position.set(0, 0, 0);
    this.visualRoot.rotation.set(0, this.facingCamera ? 0 : Math.PI, 0);
    this.visualRoot.scale.set(1, 1, 1);
    this.visualRoot.visible = true;
    this.shieldMesh.visible = false;
    this.setExpression('normal');
  }

  update(
    dt: number,
    elapsed: number,
    isPlaying: boolean,
    runEnergy: number,
    duckHeld: boolean,
    forwardSpeed = 7.0,
  ): { landed: boolean } {
    let landed = false;

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      if (this.emoteTimer === 0 && this.hitFlashTimer === 0) this.setExpression('normal');
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (this.hitFlashTimer === 0 && this.emoteTimer === 0) this.setExpression('normal');
    }

    // Smooth horizontal lane glide + expressive banking tilt
    const targetX = this.lane * LANE_SPACING;
    const prevX = this.smoothX;
    this.smoothX += (targetX - this.smoothX) * Math.min(1, dt * 13.5);
    const velX = (this.smoothX - prevX) / Math.max(0.008, dt);
    this.group.position.x = this.smoothX;

    // Vertical jump & gravity arc
    if (!this.grounded) {
      this.velY -= GRAVITY * dt;
      this.posY += this.velY * dt;
      if (this.posY <= 0) {
        this.posY = 0;
        this.velY = 0;
        this.grounded = true;
        landed = true;
        this.squashX = 1.2;
        this.squashY = 0.78;
        this.squashZ = 1.2;
      }
    }

    // Duck / crouch slide state (fast-fall if holding duck mid-air!)
    this.ducking = isPlaying && duckHeld;
    if (this.ducking && !this.grounded && this.velY > -14) {
      this.velY -= GRAVITY * 1.45 * dt;
    }
    const targetDuck = this.ducking && this.grounded ? 1 : 0;
    this.duckBlend += (targetDuck - this.duckBlend) * Math.min(1, dt * 16);

    // Recover squash-and-stretch smoothly back toward 1
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 12);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 12);
    this.squashZ += (1 - this.squashZ) * Math.min(1, dt * 12);

    // Keep Billy's sculpted toy proportions crisp (NO pancake squishing during power-slide!)
    this.visualRoot.scale.set(this.squashX, this.squashY, this.squashZ);

    // Smooth yaw turn between camera-facing showcase (0) and down-track running (PI)
    const targetYaw = this.facingCamera ? 0 : Math.PI;
    let dyaw = targetYaw - this.currentYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.currentYaw += dyaw * Math.min(1, dt * 10);

    const movingForward = isPlaying && forwardSpeed >= 0.8;
    const bankTilt = isPlaying ? Math.max(-0.26, Math.min(0.26, -velX * 0.025)) : 0;

    // Feet-first Astro Bot baseball power-slide: 3/4 side twist + clean back-lean so torso,
    // outstretched arms, and leading thruster all read unmistakably from the chase camera!
    const runPitch = movingForward ? 0.1 + runEnergy * 0.12 : 0;
    const slidePitch = -0.82;
    const pitch = isPlaying ? runPitch * (1 - this.duckBlend) + slidePitch * this.duckBlend : 0;
    const slideTwist = isPlaying ? 0.78 * this.duckBlend : 0;
    const slideBank = isPlaying ? 0.16 * this.duckBlend : 0;
    this.visualRoot.rotation.set(pitch, this.currentYaw + slideTwist, bankTilt + slideBank);

    // Gentle hover bob when standing still; lively run bob when moving; crisp low glide on slide
    const runBob = movingForward && this.grounded && !this.ducking
      ? Math.abs(Math.sin(elapsed * (7.5 + runEnergy * 5.0))) * 0.09
      : isPlaying && this.grounded && !this.ducking
        ? Math.sin(elapsed * 3.2) * 0.04
        : 0;
    const slideLiftY = isPlaying ? 0.36 * this.duckBlend : 0;
    const slideOffsetZ = isPlaying ? -0.32 * this.duckBlend : 0;
    this.visualRoot.position.set(0, this.posY + runBob + slideLiftY, slideOffsetZ);

    // Gentle blink visibility during invulnerability window
    this.visualRoot.visible = this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 14) % 2 === 0;

    // Contact shadow stays glued to track, shrinks & softens as Billy jumps high
    const heightRatio = Math.min(1, this.posY / 4.2);
    this.contactShadow.scale.setScalar(1 - heightRatio * 0.48);
    this.mats.contactShadow.opacity = 0.72 * (1 - heightRatio * 0.58);

    // Turbo Shield bubble pulse
    this.shieldMesh.visible = this.shieldTimer > 0;
    if (this.shieldMesh.visible) {
      this.shieldMesh.position.y = this.posY + (this.ducking ? 0.62 : 0.92);
      const pulse = 1 + Math.sin(elapsed * 8) * 0.05;
      this.shieldMesh.scale.setScalar(pulse);
    }

    // Choose matching Master V4.5 animation clip
    if (this.currentRobot) {
      if (this.facingCamera) {
        this.playAnim(this.emoteTimer > 0 ? 'victory' : 'wave');
      } else if (!this.grounded) {
        this.playAnim('jump', 0.08);
      } else if (this.ducking) {
        // Arms out wide in dynamic balance pose during feet-first power-slide
        this.playAnim('jump', 0.1);
      } else if (this.emoteTimer > 0) {
        this.playAnim('victory', 0.1);
      } else if (!movingForward) {
        this.playAnim('idle', 0.16);
      } else if (runEnergy > 0.68) {
        this.playAnim('run', 0.14);
      } else if (isPlaying) {
        this.playAnim('walk', 0.14);
      } else {
        this.playAnim('idle', 0.18);
      }

      const speedMult =
        this.activeAnimState === 'run'
          ? 1.18
          : this.activeAnimState === 'walk'
            ? 0.85 + Math.min(0.3, runEnergy * 0.3)
            : 1.0;
      this.currentRobot.mixer.update(dt * speedMult);
      this.currentRobot.shaderCtrl.update(
        elapsed,
        this.visualRoot.position.y + this.currentRobot.yLift,
        this.lane * 0.65,
        this.grounded ? 0 : 0.5,
      );
    }

    return { landed };
  }

  snapFacing(toCamera: boolean): void {
    this.facingCamera = toCamera;
    this.currentYaw = toCamera ? 0 : Math.PI;
    this.visualRoot.rotation.y = this.currentYaw;
  }

  dispose(): void {
    for (const r of this.loaded.values()) {
      r.mixer.stopAllAction();
      r.shaderCtrl.dispose();
    }
    this.loaded.clear();
    this.contactShadow.geometry.dispose();
    this.shieldMesh.geometry.dispose();
    (this.shieldMesh.material as THREE.Material).dispose();
  }
}
