import * as THREE from 'three';
import { InputController } from '../core/InputController';
import { Loop } from '../core/Loop';
import { createRenderer, resizeRenderer } from '../core/Renderer';
import { MaterialLibrary } from '../assets/MaterialLibrary';
import { WorldKit } from '../assets/WorldKit';
import { BillBotPlayer, type RobotId } from '../entities/BillBotPlayer';
import { ObstacleManager } from '../entities/ObstacleManager';
import { AudioSystem } from '../systems/AudioSystem';
import { CameraRig, type CameraMode } from '../systems/CameraRig';
import { DebugTools, type GameTuning } from '../systems/DebugTools';
import { Hud, type UiScreenState } from '../systems/Hud';
import { LightingRig } from '../systems/LightingRig';
import { RenderPipeline } from '../systems/RenderPipeline';
import { VfxSystem } from '../systems/VfxSystem';
import { PoseTracker, type PoseTelemetry } from '../vision/PoseTracker';
import { createSeededRandom } from '../utils/random';
import { QuizManager, type QuizQuestion, type QuizTopic } from './QuizManager';

const MAX_HEARTS = 3;
const QUIZ_GOAL = 5;
const QUIZ_INTERVAL_DIST = 92;

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(48, 1, 0.15, 320);
  private readonly isMobile: boolean;
  private readonly mats: MaterialLibrary;
  private readonly lighting: LightingRig;
  private readonly pipeline: RenderPipeline;
  private readonly world: WorldKit;
  private readonly player: BillBotPlayer;
  private readonly obstacles: ObstacleManager;
  private readonly quiz: QuizManager;
  private readonly vfx: VfxSystem;
  private readonly cameraRig: CameraRig;
  private readonly audio = new AudioSystem();
  private readonly pose = new PoseTracker();
  private readonly input: InputController;
  private readonly hud: Hud;
  private readonly debugTools: DebugTools;
  private readonly loop: Loop;

  private readonly tuning: GameTuning = {
    baseSpeed: 6.8,
    maxSpeedBonus: 3.4,
    exposure: 1.04,
    maxDpr: 2,
  };

  private screen: UiScreenState = 'title';
  private cameraMode = false;
  private hearts = MAX_HEARTS;
  private score = 0;
  private starsCollected = 0;
  private quizSolved = 0;
  private quizSpawnedCount = 0;
  private endless = false;
  private jumpsCount = 0;
  private ducksCount = 0;
  private wasDucking = false;
  private distanceSinceQuiz = 0;
  private turboBoostTimer = 0;
  private starCombo = 0;
  private starComboTimer = 0;
  private currentRunEnergy = 0;
  private lastSpeed = 0;
  private lastPose: PoseTelemetry | null = null;
  private rng = createSeededRandom(42);
  private pausedForScreenshot = false;
  private reducedMotion = false;
  private frame = 0;
  private elapsed = 0;
  private fpsSamples: number[] = [];
  private lowFpsStrikes = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768;
    this.tuning.maxDpr = 1.5;

    this.renderer = createRenderer(canvas);
    this.renderer.toneMappingExposure = this.tuning.exposure;

    this.mats = new MaterialLibrary();
    this.lighting = new LightingRig(this.scene, this.renderer, this.isMobile);
    this.pipeline = new RenderPipeline(this.renderer, this.scene, this.camera, this.isMobile);

    this.world = new WorldKit(this.mats, this.isMobile);
    this.scene.add(this.world.group);

    this.player = new BillBotPlayer(this.mats);
    this.scene.add(this.player.group);

    this.obstacles = new ObstacleManager(this.mats);
    this.scene.add(this.obstacles.group);

    this.quiz = new QuizManager(this.mats);
    this.scene.add(this.quiz.group);

    this.vfx = new VfxSystem();
    this.scene.add(this.vfx.group);

    this.cameraRig = new CameraRig(this.camera);
    this.input = new InputController(canvas);

    this.hud = new Hud({
      onStartCamera: () => {
        void this.startWithCamera();
      },
      onStartKeyboard: () => this.startWithKeyboard(),
      onSelectRobot: (id: RobotId) => {
        this.audio.unlock();
        void this.player.loadRobot(id);
      },
      onSelectTopic: (topic: QuizTopic) => {
        this.quiz.setTopic(topic);
      },
      onPauseToggle: () => this.togglePause(),
      onRestart: () => this.restartRun(),
      onHome: () => this.goHome(),
      onContinueEndless: () => this.continueEndless(),
      onToggleMute: () => {
        this.audio.unlock();
        this.audio.setMuted(!this.audio.isMuted);
        this.hud.setMuteState(this.audio.isMuted, this.audio.isVoiceEnabled);
      },
      onToggleVoice: () => {
        this.audio.unlock();
        this.audio.setVoiceEnabled(!this.audio.isVoiceEnabled);
        this.hud.setMuteState(this.audio.isMuted, this.audio.isVoiceEnabled);
      },
      onSpeakQuiz: () => {
        if (this.quiz.activeGate) {
          this.audio.speak(this.quiz.activeGate.question.speakText);
        }
      },
      onRecalibrate: () => {
        if (this.pose.isActive) {
          this.pose.startCalibration();
          this.screen = 'calibrating';
        }
      },
      onTogglePip: () => undefined,
    });

    this.input.bindTouchButtons(this.hud.touchButtons);
    this.pose.attachPipCanvas(this.hud.pipCanvasElement);

    this.debugTools = new DebugTools(this.tuning, () => {
      this.renderer.toneMappingExposure = this.tuning.exposure;
      this.handleResize();
    });

    this.handleResize();
    this.obstacles.seedShowcaseRunway();
    this.cameraRig.snapTo('title', 0, this.camera.aspect);
    this.installTestHooks();

    // Load Billy (Base.scn Master V4.5) and Desa BillBot world props asynchronously
    void this.player.loadRobot('billy');
    void this.world.loadProps();

    this.loop = new Loop(
      (dt, elapsed) => this.update(dt, elapsed),
      () => this.render(),
    );
    this.publishDiagnostics();
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    this.loop.stop();
    this.pose.dispose();
    this.input.dispose();
    this.audio.dispose();
    this.debugTools.dispose();
    this.world.dispose();
    this.player.dispose();
    this.obstacles.dispose();
    this.quiz.dispose();
    this.vfx.dispose();
    this.lighting.dispose();
    this.pipeline.dispose();
    this.mats.dispose();
    this.renderer.dispose();
    window.__THREE_GAME_DIAGNOSTICS__ = undefined;
    window.__THREE_GAME_TEST_HOOKS__ = undefined;
  }

  private async startWithCamera(): Promise<void> {
    this.audio.unlock();
    this.cameraMode = true;
    this.screen = 'calibrating';
    this.lastPose = {
      status: 'loading',
      message: 'Meminta izin kamera & memuat AI gerak...',
      calibrationProgress: 0.15,
      lane: 0,
      jumpTriggered: false,
      duckHeld: false,
      runEnergy: 0,
      actionLabel: 'MEMUAT...',
    };
    this.hud.update(0.016, this.buildSnapshot());
    const ok = await this.pose.start();
    if (!ok) {
      this.cameraMode = false;
      this.startWithKeyboard();
      this.hud.showToast('Kamera belum aktif — pakai Keyboard / Sentuh!', 'warn', 3.5);
    }
  }

  private startWithKeyboard(): void {
    this.audio.unlock();
    this.cameraMode = false;
    this.pose.stop();
    this.beginFreshRun();
  }

  private beginFreshRun(): void {
    this.hearts = MAX_HEARTS;
    this.score = 0;
    this.starsCollected = 0;
    this.quizSolved = 0;
    this.quizSpawnedCount = 0;
    this.endless = false;
    this.jumpsCount = 0;
    this.ducksCount = 0;
    this.wasDucking = false;
    this.distanceSinceQuiz = 0;
    this.turboBoostTimer = 0;
    this.starCombo = 0;
    this.starComboTimer = 0;
    this.currentRunEnergy = 0;
    this.input.resetTransient();
    this.world.reset();
    this.quiz.clearGate();
    this.vfx.clear();
    this.obstacles.seedShowcaseRunway();
    this.player.snapFacing(false);
    this.player.reset();
    this.screen = 'playing';
    this.cameraRig.snapTo('play', 0, this.camera.aspect);
    this.audio.startMusic();
    this.hud.showToast('AYO LARI!', 'good');
  }

  private restartRun(): void {
    this.audio.unlock();
    if (this.cameraMode && !this.pose.isActive) {
      void this.startWithCamera();
      return;
    }
    this.beginFreshRun();
  }

  private continueEndless(): void {
    this.endless = true;
    this.hearts = MAX_HEARTS;
    this.distanceSinceQuiz = 0;
    this.player.snapFacing(false);
    this.screen = 'playing';
    this.audio.startMusic();
    this.hud.showToast('MODE TANPA BATAS!', 'good');
  }

  private goHome(): void {
    this.audio.stopMusic();
    this.audio.stopSpeech();
    this.pose.stop();
    this.cameraMode = false;
    this.quiz.clearGate();
    this.vfx.clear();
    this.world.reset();
    this.obstacles.seedShowcaseRunway();
    this.player.snapFacing(true);
    this.player.reset();
    this.screen = 'title';
  }

  private togglePause(): void {
    if (this.screen === 'playing' || this.screen === 'quiz') {
      this.screen = 'paused';
      this.audio.stopMusic();
    } else if (this.screen === 'paused') {
      this.screen = this.quiz.activeGate ? 'quiz' : 'playing';
      this.audio.startMusic();
    }
  }

  private handleResize(): boolean {
    const changed = resizeRenderer(this.renderer, this.camera, this.tuning.maxDpr);
    if (changed) {
      const w = Math.max(1, Math.floor(this.canvas.clientWidth));
      const h = Math.max(1, Math.floor(this.canvas.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, this.tuning.maxDpr);
      this.pipeline.resize(w, h, dpr);
    }
    return changed;
  }

  private checkAdaptiveQuality(dt: number): void {
    if (this.isMobile || this.pipeline.activePostPasses === 0 || dt <= 0.001) return;
    this.fpsSamples.push(1 / dt);
    if (this.fpsSamples.length < 45) return;
    const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
    this.fpsSamples = [];
    if (avg < 36) {
      this.lowFpsStrikes += 1;
      if (this.lowFpsStrikes >= 2) {
        this.pipeline.setBloomEnabled(false);
      }
    } else {
      this.lowFpsStrikes = 0;
    }
  }

  private update(dt: number, elapsed: number): void {
    this.frame += 1;
    this.handleResize();

    if (this.pausedForScreenshot) {
      this.publishDiagnostics();
      return;
    }

    this.elapsed = elapsed;
    const animDt = this.reducedMotion ? 0 : dt;
    this.checkAdaptiveQuality(dt);

    // Update webcam pose tracking whenever active
    if (this.cameraMode && this.pose.isActive) {
      this.lastPose = this.pose.update(dt);
      if (this.screen === 'calibrating' && this.lastPose.status === 'ready') {
        this.beginFreshRun();
      }
    }

    const intent = this.input.consume(this.lastPose, this.cameraMode);
    if (intent.pausePressed && (this.screen === 'playing' || this.screen === 'quiz' || this.screen === 'paused')) {
      this.togglePause();
    }

    if (this.screen === 'title' || this.screen === 'calibrating' || this.screen === 'victory' || this.screen === 'gameover') {
      this.player.snapFacing(true);
      this.player.update(animDt, elapsed, false, 0, false);
      this.world.update(animDt, elapsed, this.screen === 'title' ? 2.4 : 0);
      this.vfx.update(animDt);
      this.lighting.follow(0);
      const camMode: CameraMode = this.screen === 'victory' ? 'victory' : 'title';
      this.cameraRig.update(dt, elapsed, camMode, 0, 0, this.reducedMotion);
      this.hud.update(dt, this.buildSnapshot());
      this.publishDiagnostics();
      return;
    }

    if (this.screen === 'paused') {
      this.hud.update(dt, this.buildSnapshot());
      this.publishDiagnostics();
      return;
    }

    // --- Active Gameplay & Quiz Approach ---
    if (this.turboBoostTimer > 0) this.turboBoostTimer = Math.max(0, this.turboBoostTimer - dt);
    if (this.starComboTimer > 0) {
      this.starComboTimer = Math.max(0, this.starComboTimer - dt);
      if (this.starComboTimer === 0) this.starCombo = 0;
    }

    // Lane input (camera absolute lane overrides discrete taps smoothly)
    if (intent.poseLane !== null && intent.poseLane !== this.player.lane) {
      this.player.lane = intent.poseLane;
      this.audio.playLane();
    } else if (intent.laneDelta !== 0) {
      const next = Math.max(-1, Math.min(1, this.player.lane + intent.laneDelta)) as -1 | 0 | 1;
      if (next !== this.player.lane) {
        this.player.lane = next;
        this.audio.playLane();
      }
    }

    if (intent.jumpPressed && this.player.triggerJump()) {
      this.jumpsCount += 1;
      this.audio.playJump();
      this.vfx.emitJump(this.player.group.position);
      if (this.jumpsCount % 5 === 1) this.hud.showToast('LOMPAT!', 'action');
    }

    if (intent.duckHeld && !this.wasDucking) {
      this.ducksCount += 1;
      this.audio.playDuck();
      this.hud.showToast('SLIDE!', 'action');
    }
    this.wasDucking = intent.duckHeld;

    // Kid-friendly speed & true run-in-place movement in Camera Mode!
    const rate = intent.runEnergy > this.currentRunEnergy ? 7.5 : 4.0;
    this.currentRunEnergy += (intent.runEnergy - this.currentRunEnergy) * Math.min(1, dt * rate);
    const difficulty = Math.min(1, this.quizSolved / 6);
    const isQuiz = this.screen === 'quiz';
    let rawSpeed: number;
    if (this.cameraMode) {
      if (this.currentRunEnergy >= 0.08) {
        rawSpeed =
          4.6 +
          this.currentRunEnergy * 4.4 +
          difficulty * 1.1 +
          (this.turboBoostTimer > 0 ? 2.4 : 0);
      } else if (!this.player.grounded || this.player.ducking) {
        // Gentle safety coast so Billy never stalls mid-air or underneath a laser beam
        rawSpeed = 5.2;
      } else {
        rawSpeed = 0;
      }
    } else {
      rawSpeed =
        this.tuning.baseSpeed +
        difficulty * 1.2 +
        (intent.turboHeld ? 2.6 : 0) +
        (this.turboBoostTimer > 0 ? 2.4 : 0);
    }
    const speed = isQuiz ? (rawSpeed > 0 ? Math.max(3.6, rawSpeed * 0.65) : 0) : rawSpeed;
    this.lastSpeed = speed;

    const { landed } = this.player.update(dt, elapsed, true, this.currentRunEnergy, intent.duckHeld, speed);
    if (landed) this.vfx.emitLand(this.player.group.position);

    this.vfx.emitTurboTrail(
      dt,
      new THREE.Vector3(this.player.group.position.x, this.player.posY, 0),
      speed >= 1.0 ? (this.turboBoostTimer > 0 ? 1.0 : this.currentRunEnergy) : 0,
    );
    if (this.player.ducking && this.player.grounded && speed > 0.5) {
      this.vfx.emitSlideSparks(dt, new THREE.Vector3(this.player.group.position.x, 0, 0));
    }

    this.world.update(dt, elapsed, speed);
    this.lighting.follow(0);

    // Distance & Quiz Gate scheduling
    if (!this.quiz.activeGate) {
      this.distanceSinceQuiz += speed * dt;
      if (this.distanceSinceQuiz >= QUIZ_INTERVAL_DIST) {
        this.distanceSinceQuiz = 0;
        this.quizSpawnedCount += 1;
        const gate = this.quiz.spawnGate(-54, this.rng);
        this.screen = 'quiz';
        this.hud.clearToast();
        this.audio.playQuizAppear();
        this.audio.speak(gate.question.speakText);
      }
    }

    const allowObstacleSpawn = !this.quiz.activeGate && this.distanceSinceQuiz < QUIZ_INTERVAL_DIST - 34;
    this.obstacles.update(dt, elapsed, speed, allowObstacleSpawn, difficulty, this.rng);
    this.quiz.update(dt, speed, elapsed);
    this.vfx.update(dt);

    // --- Collision Checks ---
    const pBox = this.player.getCollisionBox();

    // Collect Gold Stars
    for (const st of this.obstacles.stars) {
      if (st.collected) continue;
      const sx = st.mesh.position.x;
      const sy = st.mesh.position.y;
      const sz = st.mesh.position.z;
      if (
        Math.abs(sx - this.player.group.position.x) < 1.1 &&
        Math.abs(sz) < 0.95 &&
        sy >= pBox.min.y - 0.35 &&
        sy <= pBox.max.y + 0.55
      ) {
        st.collected = true;
        st.mesh.visible = false;
        this.starsCollected += 1;
        this.score += 10;
        this.starCombo += 1;
        this.starComboTimer = 2.2;
        this.audio.playStar(this.starCombo);
        this.vfx.emitStarPickup(new THREE.Vector3(sx, sy, sz));
      }
    }

    // Obstacles & Boost Pads
    for (const ob of this.obstacles.obstacles) {
      if (ob.hitHandled) continue;
      if (ob.kind === 'boost') {
        if (ob.z > -1.4 && ob.z < 1.2 && ob.lane === this.player.lane && this.player.grounded) {
          ob.hitHandled = true;
          this.turboBoostTimer = 2.2;
          this.score += 25;
          this.audio.playBoost();
          this.hud.showToast('TURBO!', 'good');
        }
        continue;
      }

      if (pBox.intersectsBox(ob.collider)) {
        ob.hitHandled = true;
        const hurt = this.player.triggerHit();
        this.vfx.emitHit(new THREE.Vector3(this.player.group.position.x, this.player.posY, 0));
        this.cameraRig.addShake(hurt ? 0.42 : 0.2, 0.32);
        this.audio.playHit();
        if (hurt) {
          this.hearts = Math.max(0, this.hearts - 1);
          this.hud.showToast(ob.kind === 'laser_arch' ? 'SLIDE!' : ob.kind === 'hurdle' ? 'LOMPAT!' : 'AWAS!', 'warn');
          if (this.hearts <= 0) {
            this.screen = 'gameover';
            this.audio.stopMusic();
            this.player.snapFacing(true);
            this.player.setExpression('sad');
          }
        } else {
          this.hud.showToast('PERISAI!', 'good');
        }
      }
    }

    // Quiz Gate evaluation
    if (this.quiz.activeGate && !this.quiz.activeGate.resolved && this.quiz.activeGate.z >= -0.2) {
      const gate = this.quiz.activeGate;
      gate.resolved = true;
      const chosenLaneIdx = this.player.lane + 1; // 0=left, 1=center, 2=right
      const correct = chosenLaneIdx === gate.question.correctIndex;
      if (correct) {
        this.quizSolved += 1;
        this.score += 150;
        this.player.grantShield(9.0);
        this.player.triggerEmote(2.0, 'joy');
        this.vfx.emitQuizCelebration(new THREE.Vector3(this.player.group.position.x, 0.5, 0));
        this.audio.playQuizCorrect();
        this.audio.speak('Hebat sekali! Jawabanmu benar!');
        this.hud.showToast('HEBAT! +150', 'good');
      } else {
        const rightAnswer = gate.question.choices[gate.question.correctIndex].label;
        this.player.setExpression('surprised');
        this.audio.playQuizWrong();
        this.audio.speak(`Hampir benar! Jawabannya ${rightAnswer}`);
        this.hud.showToast(`Jawab: ${rightAnswer}`, 'warn');
      }

      if (!this.endless && this.quizSolved >= QUIZ_GOAL) {
        window.setTimeout(() => {
          if (this.screen === 'playing' || this.screen === 'quiz') {
            this.screen = 'victory';
            this.audio.stopMusic();
            this.audio.playVictory();
            this.player.snapFacing(true);
            this.player.triggerEmote(4.0, 'joy');
            this.vfx.emitQuizCelebration(new THREE.Vector3(0, 0.8, 0));
          }
        }, 650);
      }

      this.screen = 'playing';
      // Give clean exit breathing room before clearing the gate visually behind Billy
      const clearedGate = gate;
      window.setTimeout(() => {
        if (this.quiz.activeGate === clearedGate) {
          this.quiz.clearGate();
        }
      }, 900);
    }

    const camMode: CameraMode = this.screen === 'quiz' ? 'quiz' : 'play';
    const turboRatio = this.turboBoostTimer > 0 ? 1 : Math.max(0, (this.currentRunEnergy - 0.45) / 0.55);
    this.cameraRig.update(dt, elapsed, camMode, this.player.group.position.x, turboRatio, this.reducedMotion);
    this.hud.update(dt, this.buildSnapshot());
    this.publishDiagnostics();
  }

  private render(): void {
    this.pipeline.render();
  }

  private buildSnapshot() {
    return {
      screen: this.screen,
      hearts: this.hearts,
      maxHearts: MAX_HEARTS,
      score: this.score,
      stars: this.starsCollected,
      quizSolved: this.quizSolved,
      quizTotal: QUIZ_GOAL,
      endless: this.endless,
      jumps: this.jumpsCount,
      ducks: this.ducksCount,
      runEnergy: this.turboBoostTimer > 0 ? 1 : this.currentRunEnergy,
      hasShield: this.player.shieldTimer > 0,
      cameraActive: this.cameraMode && this.pose.isActive,
      quizPrompt: this.quiz.activeGate?.question.prompt ?? '',
      pose: this.lastPose,
      needJogPrompt:
        this.cameraMode && (this.screen === 'playing' || this.screen === 'quiz') && this.lastSpeed < 1.2,
    };
  }

  private installTestHooks(): void {
    const sampleQuestion: QuizQuestion = {
      topic: 'math',
      prompt: '2 + 3 = ?',
      speakText: 'Berapa dua ditambah tiga?',
      choices: [{ label: '4' }, { label: '5' }, { label: '6' }],
      correctIndex: 1,
    };

    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (value: number) => {
        this.rng = createSeededRandom(value);
      },
      setState: async (name: string) => {
        const valid = ['title', 'active-play', 'quiz-gate', 'duck-action', 'victory', 'gameover'];
        if (!valid.includes(name)) throw new Error(`Unknown test state: ${name}`);

        // Ensure hero Billy GLB & world props are fully loaded before screenshot capture
        await Promise.all([
          this.player.isLoaded ? Promise.resolve() : this.player.loadRobot('billy'),
          new Promise((r) => setTimeout(r, 120)),
        ]);

        this.vfx.clear();
        this.quiz.clearGate();
        this.cameraMode = false;
        this.pose.stop();

        if (name === 'title') {
          this.screen = 'title';
          this.obstacles.seedShowcaseRunway();
          this.player.snapFacing(true);
          this.player.reset();
          this.player.update(0.016, 1.2, false, 0, false);
          this.cameraRig.snapTo('title', 0, this.camera.aspect);
        } else if (name === 'active-play') {
          this.beginFreshRun();
          this.hud.clearToast();
          this.score = 180;
          this.quizSolved = 1;
          this.currentRunEnergy = 0.72;
          this.player.update(0.016, 1.5, true, 0.72, false);
          this.cameraRig.snapTo('play', 0, this.camera.aspect);
        } else if (name === 'duck-action') {
          this.beginFreshRun();
          this.obstacles.seedShowcaseRunway();
          this.player.lane = 0;
          for (let i = 0; i < 8; i += 1) {
            this.player.update(0.05, 1.4 + i * 0.05, true, 0.68, true, 7.2);
            this.vfx.emitSlideSparks(0.05, new THREE.Vector3(0, 0, 0));
            this.vfx.update(0.05);
          }
          this.hud.showToast('SLIDE!', 'action');
          this.cameraRig.snapTo('play', 0, this.camera.aspect);
        } else if (name === 'quiz-gate') {
          this.beginFreshRun();
          this.hud.clearToast();
          this.obstacles.clear();
          this.quiz.spawnGate(-15, this.rng, sampleQuestion);
          this.screen = 'quiz';
          this.score = 310;
          this.quizSolved = 2;
          this.player.update(0.016, 1.6, true, 0.5, false);
          this.cameraRig.snapTo('quiz', 0, this.camera.aspect);
        } else if (name === 'victory') {
          this.screen = 'victory';
          this.score = 890;
          this.quizSolved = QUIZ_GOAL;
          this.jumpsCount = 14;
          this.ducksCount = 9;
          this.player.snapFacing(true);
          this.player.reset();
          this.player.triggerEmote(5, 'joy');
          this.player.update(0.016, 1.2, false, 0, false);
          this.vfx.emitQuizCelebration(new THREE.Vector3(0, 0.9, 0));
          this.vfx.update(0.18);
          this.cameraRig.snapTo('victory', 0, this.camera.aspect);
        } else if (name === 'gameover') {
          this.screen = 'gameover';
          this.hearts = 0;
          this.score = 240;
          this.quizSolved = 2;
          this.player.snapFacing(true);
          this.player.setExpression('sad');
          this.player.update(0.016, 1.2, false, 0, false);
          this.cameraRig.snapTo('victory', 0, this.camera.aspect);
        }

        this.lighting.follow(0);
        this.hud.update(0.016, this.buildSnapshot());
        this.render();
        this.publishDiagnostics();
        return { state: name };
      },
      setPausedForScreenshot: (paused: boolean) => {
        this.pausedForScreenshot = paused;
      },
      setReducedMotion: (enabled: boolean) => {
        this.reducedMotion = enabled;
      },
      hideDebugUi: (hidden: boolean) => {
        this.debugTools.setHidden(hidden);
      },
    };
  }

  private publishDiagnostics(): void {
    const info = this.renderer.info;
    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frame,
      elapsed: this.elapsed,
      score: this.score,
      targetScore: QUIZ_GOAL,
      complete: this.screen === 'victory',
      player: {
        position: {
          x: this.player.group.position.x,
          y: this.player.posY,
          z: 0,
        },
        speed: this.lastSpeed,
      },
      renderer: {
        calls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      },
      canvas: {
        clientWidth: this.canvas.clientWidth,
        clientHeight: this.canvas.clientHeight,
        width: this.canvas.width,
        height: this.canvas.height,
        dpr: Math.min(window.devicePixelRatio || 1, this.tuning.maxDpr),
      },
      postPasses: this.pipeline.activePostPasses,
      screen: this.screen,
      hearts: this.hearts,
      quizSolved: this.quizSolved,
      stars: this.starsCollected,
      jumps: this.jumpsCount,
      ducks: this.ducksCount,
      lane: this.player.lane,
      ducking: this.player.ducking,
      robotId: this.player.robotId,
      robotLoaded: this.player.isLoaded,
    };
  }
}
