import * as THREE from 'three';
import { createQuizCardTexture } from '../assets/ProceduralTextures';
import type { MaterialLibrary } from '../assets/MaterialLibrary';
import { LANE_SPACING } from '../assets/WorldKit';

export type QuizTopic = 'mixed' | 'math' | 'color' | 'letter' | 'animal';

export interface QuizChoice {
  label: string;
  swatchHex?: string;
  shape?: 'circle' | 'square' | 'triangle' | 'star';
}

export interface QuizQuestion {
  topic: Exclude<QuizTopic, 'mixed'>;
  prompt: string;
  speakText: string;
  choices: [QuizChoice, QuizChoice, QuizChoice];
  correctIndex: 0 | 1 | 2;
}

const LANE_BADGES = ['KIRI', 'TENGAH', 'KANAN'] as const;
const LANE_ACCENTS = ['#0ea5ff', '#f59e0b', '#ec4899'] as const;

const QUESTION_BANK: QuizQuestion[] = [
  // Berhitung (PAUD/TK/SD awal)
  {
    topic: 'math',
    prompt: '1 + 2 = ?',
    speakText: 'Berapa satu ditambah dua?',
    choices: [{ label: '2' }, { label: '3' }, { label: '4' }],
    correctIndex: 1,
  },
  {
    topic: 'math',
    prompt: '2 + 2 = ?',
    speakText: 'Berapa dua ditambah dua?',
    choices: [{ label: '4' }, { label: '5' }, { label: '3' }],
    correctIndex: 0,
  },
  {
    topic: 'math',
    prompt: '3 + 2 = ?',
    speakText: 'Berapa tiga ditambah dua?',
    choices: [{ label: '4' }, { label: '6' }, { label: '5' }],
    correctIndex: 2,
  },
  {
    topic: 'math',
    prompt: '5 - 1 = ?',
    speakText: 'Berapa lima dikurang satu?',
    choices: [{ label: '3' }, { label: '4' }, { label: '6' }],
    correctIndex: 1,
  },
  {
    topic: 'math',
    prompt: '4 + 3 = ?',
    speakText: 'Berapa empat ditambah tiga?',
    choices: [{ label: '7' }, { label: '6' }, { label: '8' }],
    correctIndex: 0,
  },
  {
    topic: 'math',
    prompt: '6 - 2 = ?',
    speakText: 'Berapa enam dikurang dua?',
    choices: [{ label: '5' }, { label: '3' }, { label: '4' }],
    correctIndex: 2,
  },
  {
    topic: 'math',
    prompt: '5 + 5 = ?',
    speakText: 'Berapa lima ditambah lima?',
    choices: [{ label: '9' }, { label: '10' }, { label: '8' }],
    correctIndex: 1,
  },
  {
    topic: 'math',
    prompt: '3 + 3 = ?',
    speakText: 'Berapa tiga ditambah tiga?',
    choices: [{ label: '6' }, { label: '5' }, { label: '7' }],
    correctIndex: 0,
  },
  {
    topic: 'math',
    prompt: '8 - 3 = ?',
    speakText: 'Berapa delapan dikurang tiga?',
    choices: [{ label: '4' }, { label: '6' }, { label: '5' }],
    correctIndex: 2,
  },
  {
    topic: 'math',
    prompt: '7 + 1 = ?',
    speakText: 'Berapa tujuh ditambah satu?',
    choices: [{ label: '8' }, { label: '9' }, { label: '6' }],
    correctIndex: 0,
  },

  // Warna & Bentuk
  {
    topic: 'color',
    prompt: 'Mana warna BIRU?',
    speakText: 'Lari ke gerbang warna biru!',
    choices: [
      { label: 'MERAH', swatchHex: '#ff4968' },
      { label: 'BIRU', swatchHex: '#129eff' },
      { label: 'KUNING', swatchHex: '#ffd629' },
    ],
    correctIndex: 1,
  },
  {
    topic: 'color',
    prompt: 'Mana warna HIJAU?',
    speakText: 'Mana yang warna hijau?',
    choices: [
      { label: 'HIJAU', swatchHex: '#2ed66c' },
      { label: 'UNGU', swatchHex: '#9b5cff' },
      { label: 'ORANYE', swatchHex: '#ff8a24' },
    ],
    correctIndex: 0,
  },
  {
    topic: 'color',
    prompt: 'Mana warna KUNING?',
    speakText: 'Ayo pilih warna kuning!',
    choices: [
      { label: 'PINK', swatchHex: '#ff6ba8' },
      { label: 'BIRU', swatchHex: '#0ea5ff' },
      { label: 'KUNING', swatchHex: '#ffd824' },
    ],
    correctIndex: 2,
  },
  {
    topic: 'color',
    prompt: 'Mana BINTANG?',
    speakText: 'Pilih bentuk bintang!',
    choices: [
      { label: 'BULAT', shape: 'circle', swatchHex: '#38bdf8' },
      { label: 'BINTANG', shape: 'star', swatchHex: '#facc15' },
      { label: 'KOTAK', shape: 'square', swatchHex: '#fb7185' },
    ],
    correctIndex: 1,
  },
  {
    topic: 'color',
    prompt: 'Mana SEGITIGA?',
    speakText: 'Mana bentuk segitiga?',
    choices: [
      { label: 'SEGITIGA', shape: 'triangle', swatchHex: '#4ade80' },
      { label: 'BULAT', shape: 'circle', swatchHex: '#f97316' },
      { label: 'KOTAK', shape: 'square', swatchHex: '#a855f7' },
    ],
    correctIndex: 0,
  },
  {
    topic: 'color',
    prompt: 'Mana KOTAK?',
    speakText: 'Lari ke bentuk kotak!',
    choices: [
      { label: 'SEGITIGA', shape: 'triangle', swatchHex: '#facc15' },
      { label: 'BINTANG', shape: 'star', swatchHex: '#fb7185' },
      { label: 'KOTAK', shape: 'square', swatchHex: '#3b82f6' },
    ],
    correctIndex: 2,
  },
  {
    topic: 'color',
    prompt: 'Mana warna UNGU?',
    speakText: 'Mana yang warna ungu?',
    choices: [
      { label: 'MERAH', swatchHex: '#ff4968' },
      { label: 'UNGU', swatchHex: '#9353ff' },
      { label: 'HIJAU', swatchHex: '#34d399' },
    ],
    correctIndex: 1,
  },
  {
    topic: 'color',
    prompt: 'Mana LINGKARAN?',
    speakText: 'Pilih bentuk lingkaran bulat!',
    choices: [
      { label: 'BULAT', shape: 'circle', swatchHex: '#ff5d8f' },
      { label: 'SEGITIGA', shape: 'triangle', swatchHex: '#22c55e' },
      { label: 'KOTAK', shape: 'square', swatchHex: '#f59e0b' },
    ],
    correctIndex: 0,
  },

  // Huruf & Kata
  {
    topic: 'letter',
    prompt: 'APEL dimulai huruf?',
    speakText: 'Kata apel dimulai dari huruf apa?',
    choices: [{ label: 'B' }, { label: 'A' }, { label: 'C' }],
    correctIndex: 1,
  },
  {
    topic: 'letter',
    prompt: 'BOLA dimulai huruf?',
    speakText: 'Kata bola dimulai dari huruf apa?',
    choices: [{ label: 'B' }, { label: 'D' }, { label: 'A' }],
    correctIndex: 0,
  },
  {
    topic: 'letter',
    prompt: 'KUCING dimulai huruf?',
    speakText: 'Kata kucing dimulai dari huruf apa?',
    choices: [{ label: 'M' }, { label: 'L' }, { label: 'K' }],
    correctIndex: 2,
  },
  {
    topic: 'letter',
    prompt: 'MATA dimulai huruf?',
    speakText: 'Kata mata dimulai dari huruf apa?',
    choices: [{ label: 'N' }, { label: 'M' }, { label: 'P' }],
    correctIndex: 1,
  },
  {
    topic: 'letter',
    prompt: 'Setelah A, B, ...?',
    speakText: 'Setelah huruf A, B, lalu huruf apa?',
    choices: [{ label: 'C' }, { label: 'E' }, { label: 'F' }],
    correctIndex: 0,
  },
  {
    topic: 'letter',
    prompt: 'IKAN dimulai huruf?',
    speakText: 'Kata ikan dimulai dari huruf apa?',
    choices: [{ label: 'U' }, { label: 'O' }, { label: 'I' }],
    correctIndex: 2,
  },
  {
    topic: 'letter',
    prompt: 'SUSU dimulai huruf?',
    speakText: 'Kata susu dimulai dari huruf apa?',
    choices: [{ label: 'T' }, { label: 'S' }, { label: 'R' }],
    correctIndex: 1,
  },
  {
    topic: 'letter',
    prompt: 'Huruf pertama BILLY?',
    speakText: 'Nama Billy dimulai dari huruf apa?',
    choices: [{ label: 'B' }, { label: 'D' }, { label: 'P' }],
    correctIndex: 0,
  },

  // Hewan & Alam
  {
    topic: 'animal',
    prompt: 'Siapa bunyi "Meong"?',
    speakText: 'Hewan apa yang bunyinya meong?',
    choices: [{ label: 'SAPI' }, { label: 'KUCING' }, { label: 'AYAM' }],
    correctIndex: 1,
  },
  {
    topic: 'animal',
    prompt: 'Siapa bunyi "Kukuruyuk"?',
    speakText: 'Hewan apa yang bunyinya kukuruyuk?',
    choices: [{ label: 'AYAM' }, { label: 'BEBEK' }, { label: 'IKAN' }],
    correctIndex: 0,
  },
  {
    topic: 'animal',
    prompt: 'Hewan yang berenang?',
    speakText: 'Mana hewan yang hidup dan berenang di air?',
    choices: [{ label: 'BURUNG' }, { label: 'KELINCI' }, { label: 'IKAN' }],
    correctIndex: 2,
  },
  {
    topic: 'animal',
    prompt: 'Hewan berbelalai panjang?',
    speakText: 'Hewan apa yang punya belalai panjang?',
    choices: [{ label: 'SEMUT' }, { label: 'GAJAH' }, { label: 'BEBEK' }],
    correctIndex: 1,
  },
  {
    topic: 'animal',
    prompt: 'Hewan suka wortel?',
    speakText: 'Hewan apa yang telinganya panjang dan suka wortel?',
    choices: [{ label: 'KELINCI' }, { label: 'KUDA' }, { label: 'CICAK' }],
    correctIndex: 0,
  },
  {
    topic: 'animal',
    prompt: 'Yang bersinar siang hari?',
    speakText: 'Apa yang bersinar terang di langit pada siang hari?',
    choices: [{ label: 'BINTANG' }, { label: 'BULAN' }, { label: 'MATAHARI' }],
    correctIndex: 2,
  },
  {
    topic: 'animal',
    prompt: 'Siapa bunyi "Moo"?',
    speakText: 'Hewan apa yang bunyinya moo?',
    choices: [{ label: 'BEBEK' }, { label: 'SAPI' }, { label: 'KAMBING' }],
    correctIndex: 1,
  },
  {
    topic: 'animal',
    prompt: 'Siapa punya sayap terbang?',
    speakText: 'Mana hewan yang bisa terbang tinggi di langit?',
    choices: [{ label: 'BURUNG' }, { label: 'KUCING' }, { label: 'PENYU' }],
    correctIndex: 0,
  },
];

export interface ActiveQuizGate {
  group: THREE.Group;
  question: QuizQuestion;
  z: number;
  resolved: boolean;
  textures: THREE.Texture[];
  materials: THREE.Material[];
}

export class QuizManager {
  readonly group = new THREE.Group();
  activeGate: ActiveQuizGate | null = null;
  private topic: QuizTopic = 'mixed';
  private usedIndices = new Set<number>();
  private readonly pillarGeo = new THREE.CylinderGeometry(0.24, 0.28, 4.4, 12);
  private readonly beamGeo = new THREE.BoxGeometry(2.3, 0.34, 0.42);
  private readonly cardGeo = new THREE.PlaneGeometry(2.2, 1.65);
  private readonly portalGeo = new THREE.PlaneGeometry(2.15, 2.7);
  private readonly starBadgeGeo = new THREE.OctahedronGeometry(0.32, 0);

  constructor(private readonly mats: MaterialLibrary) {}

  setTopic(topic: QuizTopic): void {
    this.topic = topic;
    this.usedIndices.clear();
  }

  pickQuestion(rng: () => number): QuizQuestion {
    const pool = QUESTION_BANK.map((q, idx) => ({ q, idx })).filter(
      (item) => this.topic === 'mixed' || item.q.topic === this.topic,
    );
    const available = pool.filter((item) => !this.usedIndices.has(item.idx));
    const list = available.length > 0 ? available : pool;
    if (available.length === 0) this.usedIndices.clear();
    const chosen = list[Math.floor(rng() * list.length) % list.length];
    this.usedIndices.add(chosen.idx);
    return chosen.q;
  }

  spawnGate(z: number, rng: () => number, forcedQuestion?: QuizQuestion): ActiveQuizGate {
    this.clearGate();
    const question = forcedQuestion ?? this.pickQuestion(rng);
    const gateGroup = new THREE.Group();
    gateGroup.position.set(0, 0, z);

    const textures: THREE.Texture[] = [];
    const materials: THREE.Material[] = [];

    // 4 vertical glowing Astro pillars framing the 3 lanes
    for (let i = 0; i < 4; i += 1) {
      const px = -LANE_SPACING * 1.5 + i * LANE_SPACING;
      const pillar = new THREE.Mesh(this.pillarGeo, this.mats.quizFrameBlue);
      pillar.position.set(px, 2.2, 0);
      gateGroup.add(pillar);

      const cap = new THREE.Mesh(this.starBadgeGeo, this.mats.quizGlowGold);
      cap.position.set(px, 4.65, 0);
      gateGroup.add(cap);
    }

    // 3 giant glowing answer cards + translucent hologram gates
    for (let laneIdx = 0; laneIdx < 3; laneIdx += 1) {
      const lx = (laneIdx - 1) * LANE_SPACING;
      const choice = question.choices[laneIdx];
      const accent = LANE_ACCENTS[laneIdx];

      // Overhead crossbar
      const beam = new THREE.Mesh(this.beamGeo, this.mats.archWhite);
      beam.position.set(lx, 4.35, 0);
      gateGroup.add(beam);

      // Giant readable answer card above Billy's jump height
      const tex = createQuizCardTexture(
        choice.label,
        accent,
        LANE_BADGES[laneIdx],
        choice.swatchHex,
        choice.shape,
      );
      textures.push(tex);
      const cardMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
      });
      materials.push(cardMat);
      const card = new THREE.Mesh(this.cardGeo, cardMat);
      card.position.set(lx, 3.35, 0.24);
      gateGroup.add(card);

      // Translucent lane curtain Billy dashes through
      const portalMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(accent),
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      materials.push(portalMat);
      const portal = new THREE.Mesh(this.portalGeo, portalMat);
      portal.position.set(lx, 1.35, 0);
      gateGroup.add(portal);
    }

    this.group.add(gateGroup);
    this.activeGate = { group: gateGroup, question, z, resolved: false, textures, materials };
    return this.activeGate;
  }

  update(dt: number, speed: number, elapsed: number): void {
    if (!this.activeGate) return;
    this.activeGate.z += speed * dt;
    this.activeGate.group.position.z = this.activeGate.z;

    // Gentle floating pulse on the golden star finials
    const pulse = 1 + Math.sin(elapsed * 5.5) * 0.1;
    this.activeGate.group.children.forEach((child) => {
      if (child instanceof THREE.Mesh && child.geometry === this.starBadgeGeo) {
        child.rotation.y += dt * 2.2;
        child.scale.setScalar(pulse);
      }
    });
  }

  clearGate(): void {
    if (!this.activeGate) return;
    this.group.remove(this.activeGate.group);
    for (const t of this.activeGate.textures) t.dispose();
    for (const m of this.activeGate.materials) m.dispose();
    this.activeGate = null;
  }

  dispose(): void {
    this.clearGate();
    this.pillarGeo.dispose();
    this.beamGeo.dispose();
    this.cardGeo.dispose();
    this.portalGeo.dispose();
    this.starBadgeGeo.dispose();
  }
}

export { LANE_SPACING };
