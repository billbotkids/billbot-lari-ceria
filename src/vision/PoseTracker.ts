import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';

export type PoseStatus =
  | 'idle'
  | 'loading'
  | 'calibrating'
  | 'ready'
  | 'no-pose'
  | 'error';

export interface PoseTelemetry {
  status: PoseStatus;
  message: string;
  calibrationProgress: number;
  lane: -1 | 0 | 1;
  jumpTriggered: boolean;
  duckHeld: boolean;
  runEnergy: number; // 0..1 from jog-in-place knees OR upper-body arm/shoulder rhythm
  actionLabel: string;
}

const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

// Clean upper-body + leg skeleton connections for the PiP mirror
const CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

/**
 * 100% client-side MediaPipe Pose tracker designed specifically for Indonesian kids (ages 3-7)
 * playing on either a phone stand (full body) or laptop webcam (upper body fallback!).
 * Video never leaves the user's device.
 */
export class PoseTracker {
  private landmarker: PoseLandmarker | null = null;
  private video: HTMLVideoElement | null = null;
  private pipCanvas: HTMLCanvasElement | null = null;
  private pipCtx: CanvasRenderingContext2D | null = null;
  private stream: MediaStream | null = null;
  private active = false;
  private lastVideoTime = -1;
  private lastProcessTime = 0;

  // Calibration state (3s average neutral standing posture)
  private calibrating = false;
  private calElapsed = 0;
  private readonly calDuration = 3.0;
  private calSamplesX: number[] = [];
  private calSamplesY: number[] = [];
  private calSamplesScale: number[] = [];

  private baseCenterX = 0.5;
  private baseShoulderY = 0.45;
  private torsoScale = 0.28;
  private calibrated = false;

  // Filtered motion signals
  private smoothX = 0.5;
  private smoothY = 0.45;
  private prevSmoothY = 0.45;
  private currentLane: -1 | 0 | 1 = 0;
  private jumpCooldown = 0;
  private jumpPulse = false;
  private duckHeld = false;
  private runEnergy = 0;
  private prevKneeDelta = 0;
  private prevElbowDiff = 0;
  private prevWristDiff = 0;
  private prevArmY = 0;
  private lastJogStepMs = 0;
  private lastPoseSeenMs = 0;
  private status: PoseStatus = 'idle';
  private message = '';
  private actionLabel = 'SIAP!';

  attachPipCanvas(canvas: HTMLCanvasElement | null): void {
    this.pipCanvas = canvas;
    this.pipCtx = canvas ? canvas.getContext('2d') : null;
  }

  get isActive(): boolean {
    return this.active;
  }

  get isCalibrated(): boolean {
    return this.calibrated;
  }

  async start(): Promise<boolean> {
    if (this.active) {
      this.startCalibration();
      return true;
    }

    this.status = 'loading';
    this.message = 'Menyalakan kamera & pelacak gerak...';

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Browser ini tidak mendukung akses kamera.');
      }

      // Open front-facing selfie camera (mobile & laptop)
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      const video = document.createElement('video');
      video.srcObject = this.stream;
      video.playsInline = true;
      video.muted = true;
      video.autoplay = true;
      await video.play();
      this.video = video;

      if (!this.landmarker) {
        const wasmBase = `${import.meta.env.BASE_URL}mediapipe/wasm`;
        const vision = await FilesetResolver.forVisionTasks(wasmBase);
        try {
          this.landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numPoses: 1,
          });
        } catch {
          // Graceful CPU fallback when GPU WebGL delegate is unavailable
          this.landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numPoses: 1,
          });
        }
      }

      this.active = true;
      this.startCalibration();
      return true;
    } catch (err) {
      console.error('PoseTracker start failed:', err);
      this.stop();
      this.status = 'error';
      const detail = err instanceof Error ? err.message : 'Gagal mengakses kamera.';
      this.message = `Kamera tidak aktif (${detail}). Kamu bisa lanjut pakai Keyboard / Sentuh!`;
      return false;
    }
  }

  startCalibration(): void {
    this.calibrating = true;
    this.calibrated = false;
    this.calElapsed = 0;
    this.calSamplesX = [];
    this.calSamplesY = [];
    this.calSamplesScale = [];
    this.currentLane = 0;
    this.duckHeld = false;
    this.jumpPulse = false;
    this.runEnergy = 0;
    this.status = 'calibrating';
    this.message = 'Berdiri siap di tengah kamera!';
  }

  stop(): void {
    this.active = false;
    this.calibrating = false;
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.status = 'idle';
    this.message = '';
    this.runEnergy = 0;
    this.duckHeld = false;
    this.jumpPulse = false;
    this.currentLane = 0;
  }

  dispose(): void {
    this.stop();
    this.landmarker?.close();
    this.landmarker = null;
  }

  update(dt: number): PoseTelemetry {
    this.jumpPulse = false;
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);

    if (!this.active || !this.video || !this.landmarker) {
      return {
        status: this.status,
        message: this.message,
        calibrationProgress: 0,
        lane: 0,
        jumpTriggered: false,
        duckHeld: false,
        runEnergy: 0,
        actionLabel: '',
      };
    }

    const nowMs = performance.now();
    // Process video when a fresh frame arrives (~30-60 Hz)
    if (this.video.readyState >= 2 && this.video.currentTime !== this.lastVideoTime) {
      const frameDt = Math.max(0.016, Math.min(0.1, (nowMs - this.lastProcessTime) / 1000 || dt));
      this.lastVideoTime = this.video.currentTime;
      this.lastProcessTime = nowMs;

      let landmarks: NormalizedLandmark[] | null = null;
      try {
        const result = this.landmarker.detectForVideo(this.video, nowMs);
        if (result.landmarks && result.landmarks.length > 0) {
          landmarks = result.landmarks[0];
          this.lastPoseSeenMs = nowMs;
        }
      } catch {
        // Ignore transient decode frame hiccup
      }

      if (landmarks) {
        this.processLandmarks(landmarks, frameDt);
      } else {
        this.runEnergy = Math.max(0, this.runEnergy - dt * 1.4);
        if (nowMs - this.lastPoseSeenMs > 900) {
          this.actionLabel = 'LIHAT KAMERA!';
          if (!this.calibrating) {
            this.status = 'no-pose';
            this.message = 'Mundur sedikit supaya bahu terlihat!';
          }
        }
      }

      this.drawPip(landmarks);
    }

    return {
      status: this.status,
      message: this.message,
      calibrationProgress: this.calibrating ? Math.min(1, this.calElapsed / this.calDuration) : this.calibrated ? 1 : 0,
      lane: this.currentLane,
      jumpTriggered: this.jumpPulse,
      duckHeld: this.duckHeld,
      runEnergy: this.runEnergy,
      actionLabel: this.actionLabel,
    };
  }

  private processLandmarks(lm: NormalizedLandmark[], dt: number): void {
    const nose = lm[0];
    const shL = lm[11];
    const shR = lm[12];
    const elL = lm[13];
    const elR = lm[14];
    const wrL = lm[15];
    const wrR = lm[16];
    const hipL = lm[23];
    const hipR = lm[24];
    const kneeL = lm[25];
    const kneeR = lm[26];

    if (!shL || !shR) return;

    // Mirror X because selfie camera is mirrored horizontally for natural left/right movement
    const rawCenterX = 1 - (shL.x + shR.x) * 0.5;
    const rawShoulderY = (shL.y + shR.y) * 0.5;

    // Determine torso height scale (hip-to-shoulder if visible, otherwise nose-to-shoulder fallback for laptops!)
    const hipsVisible = (hipL?.visibility ?? 0) > 0.45 && (hipR?.visibility ?? 0) > 0.45;
    let rawScale = 0.28;
    if (hipsVisible) {
      const hipY = (hipL.y + hipR.y) * 0.5;
      rawScale = Math.max(0.14, Math.abs(hipY - rawShoulderY));
    } else if (nose) {
      rawScale = Math.max(0.14, Math.abs(rawShoulderY - nose.y) * 2.25);
    }

    // 3-second calibration loop
    if (this.calibrating) {
      this.status = 'calibrating';
      this.calSamplesX.push(rawCenterX);
      this.calSamplesY.push(rawShoulderY);
      this.calSamplesScale.push(rawScale);
      this.calElapsed += dt;
      const remain = Math.max(1, Math.ceil(this.calDuration - this.calElapsed));
      this.message = `Berdiri siap... ${remain}!`;
      this.actionLabel = `SIAP ${remain}`;

      if (this.calElapsed >= this.calDuration && this.calSamplesX.length >= 6) {
        const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
        this.baseCenterX = avg(this.calSamplesX);
        this.baseShoulderY = avg(this.calSamplesY);
        this.torsoScale = Math.max(0.14, avg(this.calSamplesScale));
        this.smoothX = this.baseCenterX;
        this.smoothY = this.baseShoulderY;
        this.prevSmoothY = this.baseShoulderY;
        this.calibrating = false;
        this.calibrated = true;
        this.status = 'ready';
        this.message = 'Siap bermain! Ayo lari!';
        this.actionLabel = 'AYO LARI!';
      }
      return;
    }

    this.status = 'ready';
    this.message = '';

    // Smooth tracking with gentle EMA filter to eliminate jitter
    const alpha = 0.30;
    this.smoothX += (rawCenterX - this.smoothX) * alpha;
    this.prevSmoothY = this.smoothY;
    this.smoothY += (rawShoulderY - this.smoothY) * 0.42;

    // --- 1. Horizontal Lane (-1 / 0 / +1) with deadzone & hysteresis ---
    const dx = this.smoothX - this.baseCenterX;
    const enter = 0.095;
    const exit = 0.062;
    if (this.currentLane === 0) {
      if (dx < -enter) this.currentLane = -1;
      else if (dx > enter) this.currentLane = 1;
    } else if (this.currentLane === -1) {
      if (dx > -exit) this.currentLane = 0;
    } else if (this.currentLane === 1) {
      if (dx < exit) this.currentLane = 0;
    }

    // Optional tight-room shortcut: raising left/right wrist above head nudges lane
    if (nose && wrL && wrR && Math.abs(dx) < enter) {
      const leftHigh = (wrL.visibility ?? 0) > 0.5 && wrL.y < nose.y - 0.05 * this.torsoScale;
      const rightHigh = (wrR.visibility ?? 0) > 0.5 && wrR.y < nose.y - 0.05 * this.torsoScale;
      if (leftHigh && !rightHigh) this.currentLane = 1; // mirrored: user's left is mirrored X
      else if (rightHigh && !leftHigh) this.currentLane = -1;
    }

    // --- 2. Jump Detection (shoulder pops upward sharply) ---
    const dyFromBase = this.smoothY - this.baseShoulderY;
    const velY = (this.smoothY - this.prevSmoothY) / dt;
    if (
      this.jumpCooldown <= 0 &&
      dyFromBase < -0.18 * this.torsoScale &&
      velY < -0.32 * this.torsoScale
    ) {
      this.jumpPulse = true;
      this.jumpCooldown = 0.58;
      this.actionLabel = 'LOMPAT!';
    }

    // --- 3. Duck / Crouch Detection (shoulder drops below threshold) ---
    const duckEnter = 0.21 * this.torsoScale;
    const duckExit = 0.13 * this.torsoScale;
    if (!this.duckHeld && dyFromBase > duckEnter) {
      this.duckHeld = true;
      this.actionLabel = 'TUNDUK!';
    } else if (this.duckHeld && dyFromBase < duckExit) {
      this.duckHeld = false;
    }

    // --- 4. True Run-in-Place Energy (knees + alternating arm/elbow swing + shoulder bounce) ---
    // Normalized by torsoScale so close/far camera distances behave identically.
    const scale = Math.max(0.14, this.torsoScale);
    let motionImpulse = 0;

    const kneesVisible = (kneeL?.visibility ?? 0) > 0.4 && (kneeR?.visibility ?? 0) > 0.4;
    if (kneesVisible) {
      const kneeDelta = (kneeL.y - kneeR.y) / scale;
      motionImpulse += Math.abs(kneeDelta - this.prevKneeDelta) * 2.4;
      this.prevKneeDelta = kneeDelta;
    }

    // Laptop half-body fallback: alternating elbow & wrist pumping
    if (elL && elR && ((elL.visibility ?? 0) > 0.35 || (elR.visibility ?? 0) > 0.35)) {
      const elbowDiff = (elL.y - elR.y) / scale;
      motionImpulse += Math.abs(elbowDiff - this.prevElbowDiff) * 1.4;
      this.prevElbowDiff = elbowDiff;
    }
    if (wrL && wrR && ((wrL.visibility ?? 0) > 0.35 || (wrR.visibility ?? 0) > 0.35)) {
      const wristDiff = (wrL.y - wrR.y) / scale;
      motionImpulse += Math.abs(wristDiff - this.prevWristDiff) * 1.05;
      this.prevWristDiff = wristDiff;
    }

    const armY =
      (((elL?.y ?? rawShoulderY) + (elR?.y ?? rawShoulderY) + (wrL?.y ?? rawShoulderY) + (wrR?.y ?? rawShoulderY)) *
        0.25) /
      scale;
    motionImpulse += Math.abs(armY - this.prevArmY) * 1.1;
    this.prevArmY = armY;

    // Gentle vertical shoulder bounce from jogging in place
    motionImpulse += (Math.abs(velY) / scale) * 0.42;

    // Ignore tiny idle breathing / micro-sway so standing still cleanly stops Billy!
    const cleanImpulse = motionImpulse < 0.085 ? 0 : Math.min(1, (motionImpulse - 0.06) * 1.15);
    const nowMs = performance.now();
    if (cleanImpulse > 0.14) {
      this.lastJogStepMs = nowMs;
      this.runEnergy += (Math.max(this.runEnergy, cleanImpulse) - this.runEnergy) * 0.42;
    } else if (nowMs - this.lastJogStepMs > 320) {
      // Smooth ~1.1s coast decay once child stops jogging (no stuttering mid-stride!)
      this.runEnergy = Math.max(0, this.runEnergy - dt * 0.85);
    }

    if (!this.jumpPulse && !this.duckHeld) {
      if (this.runEnergy > 0.65) this.actionLabel = 'TURBO LARI!';
      else if (this.runEnergy >= 0.09) this.actionLabel = 'LARI!';
      else this.actionLabel = 'LARI DI TEMPAT!';
    }
  }

  private drawPip(lm: NormalizedLandmark[] | null): void {
    const c = this.pipCanvas;
    const ctx = this.pipCtx;
    if (!c || !ctx || !this.video) return;

    const w = c.width;
    const h = c.height;
    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // Draw mirrored selfie video
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(this.video, 0, 0, w, h);

    // Subtle dark-cyan wash for high-contrast glowing skeleton overlay
    ctx.fillStyle = 'rgba(7, 30, 58, 0.26)';
    ctx.fillRect(0, 0, w, h);

    // Draw calibrated lane guide lines
    ctx.strokeStyle = 'rgba(130, 240, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    const leftX = (1 - (this.baseCenterX - 0.095)) * w;
    const rightX = (1 - (this.baseCenterX + 0.095)) * w;
    ctx.beginPath();
    ctx.moveTo(leftX, 0);
    ctx.lineTo(leftX, h);
    ctx.moveTo(rightX, 0);
    ctx.lineTo(rightX, h);
    ctx.stroke();
    ctx.setLineDash([]);

    if (lm) {
      ctx.strokeStyle = this.duckHeld ? '#f472ff' : this.jumpCooldown > 0.28 ? '#ffe047' : '#38f5ff';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (const [a, b] of CONNECTIONS) {
        const pa = lm[a];
        const pb = lm[b];
        if (!pa || !pb) continue;
        if ((pa.visibility ?? 0) < 0.35 || (pb.visibility ?? 0) < 0.35) continue;
        ctx.beginPath();
        ctx.moveTo(pa.x * w, pa.y * h);
        ctx.lineTo(pb.x * w, pb.y * h);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      for (const idx of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26]) {
        const p = lm[idx];
        if (!p || (p.visibility ?? 0) < 0.35) continue;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, idx === 0 ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
