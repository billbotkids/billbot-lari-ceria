import { ROBOT_ROSTER, type RobotId } from '../entities/BillBotPlayer';
import type { QuizTopic } from '../game/QuizManager';
import type { PoseTelemetry } from '../vision/PoseTracker';

export type UiScreenState =
  | 'title'
  | 'calibrating'
  | 'playing'
  | 'quiz'
  | 'paused'
  | 'victory'
  | 'gameover';

export interface HudSnapshot {
  screen: UiScreenState;
  hearts: number;
  maxHearts: number;
  score: number;
  stars: number;
  quizSolved: number;
  quizTotal: number;
  endless: boolean;
  jumps: number;
  ducks: number;
  runEnergy: number;
  hasShield: boolean;
  cameraActive: boolean;
  quizPrompt: string;
  pose: PoseTelemetry | null;
  needJogPrompt: boolean;
}

export interface HudCallbacks {
  onStartCamera: () => void;
  onStartKeyboard: () => void;
  onSelectRobot: (id: RobotId) => void;
  onSelectTopic: (topic: QuizTopic) => void;
  onPauseToggle: () => void;
  onRestart: () => void;
  onHome: () => void;
  onContinueEndless: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onSpeakQuiz: () => void;
  onRecalibrate: () => void;
  onTogglePip: () => void;
}

/**
 * Tactile, glossy toy-inspired HUD & overlay controller for BillBot Lari Ceria.
 * All UI reads from Game state snapshots and dispatches intents back via callbacks.
 */
export class Hud {
  private readonly titleOverlay = document.getElementById('title-overlay')!;
  private readonly calOverlay = document.getElementById('calibration-overlay')!;
  private readonly pauseOverlay = document.getElementById('pause-overlay')!;
  private readonly endOverlay = document.getElementById('end-overlay')!;
  private readonly gameplayHud = document.getElementById('gameplay-hud')!;
  private readonly touchControls = document.getElementById('touch-controls')!;
  private readonly quizBanner = document.getElementById('quiz-banner')!;
  private readonly quizText = document.getElementById('quiz-text')!;
  private readonly heartsEl = document.getElementById('hearts-cluster')!;
  private readonly quizDotsEl = document.getElementById('quiz-dots')!;
  private readonly scoreEl = document.getElementById('score-value')!;
  private readonly turboFill = document.getElementById('turbo-fill')!;
  private readonly shieldPill = document.getElementById('shield-pill')!;
  private readonly toastEl = document.getElementById('action-toast')!;
  private readonly pipWrap = document.getElementById('pose-pip-wrap')!;
  private readonly pipCanvas = document.getElementById('pose-pip-canvas') as HTMLCanvasElement;
  private readonly pipLabel = document.getElementById('pose-pip-label')!;
  private readonly calMessage = document.getElementById('cal-message')!;
  private readonly calBarFill = document.getElementById('cal-bar-fill')!;
  private readonly speedLines = document.getElementById('speed-lines')!;
  private readonly muteBtn = document.getElementById('btn-mute')!;
  private readonly voiceBtn = document.getElementById('btn-voice')!;
  private readonly endTitle = document.getElementById('end-title')!;
  private readonly endSub = document.getElementById('end-subtitle')!;
  private readonly endScore = document.getElementById('end-score')!;
  private readonly endQuiz = document.getElementById('end-quiz')!;
  private readonly endJumps = document.getElementById('end-jumps')!;
  private readonly endDucks = document.getElementById('end-ducks')!;
  private readonly btnEndless = document.getElementById('btn-endless')!;
  private readonly btnRecal = document.getElementById('btn-recalibrate')!;
  private readonly jogPromptEl = document.getElementById('jog-prompt')!;

  private toastTimer = 0;
  private pipCollapsed = false;
  private lastScreen: UiScreenState = 'title';
  private lastQuizPrompt = '';

  constructor(private readonly cb: HudCallbacks) {
    this.buildRobotPicker();
    this.bindEvents();
  }

  get pipCanvasElement(): HTMLCanvasElement {
    return this.pipCanvas;
  }

  get touchButtons(): {
    left: HTMLElement | null;
    right: HTMLElement | null;
    jump: HTMLElement | null;
    duck: HTMLElement | null;
  } {
    return {
      left: document.getElementById('touch-left'),
      right: document.getElementById('touch-right'),
      jump: document.getElementById('touch-jump'),
      duck: document.getElementById('touch-duck'),
    };
  }

  private buildRobotPicker(): void {
    const host = document.getElementById('robot-picker');
    if (!host) return;
    host.innerHTML = '';
    for (const meta of ROBOT_ROSTER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chip-btn robot-chip${meta.id === 'billy' ? ' is-active' : ''}`;
      btn.dataset.robot = meta.id;
      btn.style.setProperty('--chip-accent', meta.accent);
      btn.innerHTML = `<span class="chip-dot"></span>${meta.label}`;
      btn.addEventListener('click', () => {
        host.querySelectorAll('.robot-chip').forEach((n) => n.classList.remove('is-active'));
        btn.classList.add('is-active');
        this.cb.onSelectRobot(meta.id);
      });
      host.appendChild(btn);
    }
  }

  private bindEvents(): void {
    document.getElementById('btn-start-camera')?.addEventListener('click', () => this.cb.onStartCamera());
    document.getElementById('btn-start-keyboard')?.addEventListener('click', () => this.cb.onStartKeyboard());
    document.getElementById('btn-pause')?.addEventListener('click', () => this.cb.onPauseToggle());
    document.getElementById('btn-resume')?.addEventListener('click', () => this.cb.onPauseToggle());
    document.getElementById('btn-restart-pause')?.addEventListener('click', () => this.cb.onRestart());
    document.getElementById('btn-home-pause')?.addEventListener('click', () => this.cb.onHome());
    document.getElementById('btn-restart-end')?.addEventListener('click', () => this.cb.onRestart());
    document.getElementById('btn-home-end')?.addEventListener('click', () => this.cb.onHome());
    document.getElementById('btn-endless')?.addEventListener('click', () => this.cb.onContinueEndless());
    document.getElementById('btn-mute')?.addEventListener('click', () => this.cb.onToggleMute());
    document.getElementById('btn-voice')?.addEventListener('click', () => this.cb.onToggleVoice());
    document.getElementById('btn-speak-quiz')?.addEventListener('click', () => this.cb.onSpeakQuiz());
    document.getElementById('btn-recalibrate')?.addEventListener('click', () => this.cb.onRecalibrate());
    document.getElementById('btn-pip-toggle')?.addEventListener('click', () => {
      this.pipCollapsed = !this.pipCollapsed;
      this.pipWrap.classList.toggle('is-collapsed', this.pipCollapsed);
      this.cb.onTogglePip();
    });
    document.getElementById('btn-cal-skip')?.addEventListener('click', () => this.cb.onStartKeyboard());

    document.querySelectorAll<HTMLButtonElement>('.topic-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.topic-chip').forEach((n) => n.classList.remove('is-active'));
        btn.classList.add('is-active');
        this.cb.onSelectTopic((btn.dataset.topic as QuizTopic) || 'mixed');
      });
    });
  }

  setMuteState(muted: boolean, voiceOn: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.muteBtn.setAttribute('aria-label', muted ? 'Nyalakan suara' : 'Bisukan suara');
    this.voiceBtn.textContent = voiceOn && !muted ? '🗣️' : '🙊';
    this.voiceBtn.classList.toggle('is-off', !voiceOn || muted);
  }

  showToast(text: string, tone: 'good' | 'action' | 'warn' = 'action', duration = 1.25): void {
    this.toastEl.textContent = text;
    this.toastEl.className = `action-toast is-visible tone-${tone}`;
    this.toastTimer = duration;
  }

  clearToast(): void {
    this.toastTimer = 0;
    this.toastEl.classList.remove('is-visible');
  }

  update(dt: number, snap: HudSnapshot): void {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer === 0) {
        this.toastEl.classList.remove('is-visible');
      }
    }

    const inRun = snap.screen === 'playing' || snap.screen === 'quiz';
    this.titleOverlay.classList.toggle('is-hidden', snap.screen !== 'title');
    this.calOverlay.classList.toggle('is-hidden', snap.screen !== 'calibrating');
    this.pauseOverlay.classList.toggle('is-hidden', snap.screen !== 'paused');
    this.endOverlay.classList.toggle('is-hidden', snap.screen !== 'victory' && snap.screen !== 'gameover');
    this.gameplayHud.classList.toggle('is-hidden', !inRun && snap.screen !== 'paused');
    this.touchControls.classList.toggle('is-hidden', !inRun);
    this.quizBanner.classList.toggle('is-hidden', snap.screen !== 'quiz');
    this.pipWrap.classList.toggle('is-hidden', !snap.cameraActive || !(inRun || snap.screen === 'calibrating'));
    this.btnRecal.classList.toggle('is-hidden', !snap.cameraActive);
    this.jogPromptEl.classList.toggle('is-hidden', !snap.needJogPrompt);

    if (snap.screen === 'calibrating' && snap.pose) {
      this.calMessage.textContent = snap.pose.message || 'Berdiri siap di tengah kamera!';
      this.calBarFill.style.width = `${Math.round(snap.pose.calibrationProgress * 100)}%`;
    }

    if (snap.screen === 'quiz' && snap.quizPrompt !== this.lastQuizPrompt) {
      this.lastQuizPrompt = snap.quizPrompt;
      this.quizText.textContent = snap.quizPrompt;
    }

    if (snap.screen !== this.lastScreen) {
      if (snap.screen === 'victory') {
        this.endTitle.textContent = 'HEBAT! JUARA!';
        this.endSub.textContent = 'Kamu berhasil menyelesaikan semua soal sambil berolahraga!';
        this.btnEndless.classList.remove('is-hidden');
      } else if (snap.screen === 'gameover') {
        this.endTitle.textContent = 'Ayo Coba Lagi!';
        this.endSub.textContent = 'Bagus sekali usahamu! Yuk lari dan lompat lagi bersama Billy!';
        this.btnEndless.classList.add('is-hidden');
      }
      this.lastScreen = snap.screen;
    }

    if (snap.screen === 'victory' || snap.screen === 'gameover') {
      this.endScore.textContent = String(snap.score);
      this.endQuiz.textContent = `${snap.quizSolved}`;
      this.endJumps.textContent = String(snap.jumps);
      this.endDucks.textContent = String(snap.ducks);
    }

    // Score & hearts (tabular numerals avoid jitter)
    this.scoreEl.textContent = String(snap.score).padStart(4, '0');
    let heartsHtml = '';
    for (let i = 0; i < snap.maxHearts; i += 1) {
      heartsHtml += `<span class="heart-icon${i < snap.hearts ? ' is-full' : ''}">❤</span>`;
    }
    this.heartsEl.innerHTML = heartsHtml;

    if (snap.endless) {
      this.quizDotsEl.textContent = `⭐ ${snap.quizSolved} Soal`;
    } else {
      let dots = '';
      for (let i = 0; i < snap.quizTotal; i += 1) {
        dots += `<span class="q-dot${i < snap.quizSolved ? ' is-done' : ''}"></span>`;
      }
      this.quizDotsEl.innerHTML = dots;
    }

    this.turboFill.style.width = `${Math.round(Math.min(1, snap.runEnergy) * 100)}%`;
    this.shieldPill.classList.toggle('is-hidden', !snap.hasShield);
    this.speedLines.style.opacity = inRun && snap.runEnergy > 0.65 ? String(Math.min(0.65, (snap.runEnergy - 0.6) * 1.4)) : '0';

    if (snap.cameraActive && snap.pose) {
      this.pipLabel.textContent = snap.pose.actionLabel || 'AKTIF';
    }
  }
}
