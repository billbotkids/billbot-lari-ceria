import './styles.css';
import { Game } from './game/Game';

// Load bundled Fredoka font relative to Vite BASE_URL so GitHub Pages subpaths always work!
if (typeof FontFace !== 'undefined' && 'fonts' in document) {
  const fredoka = new FontFace('Fredoka', `url(${import.meta.env.BASE_URL}fonts/Fredoka.ttf) format('truetype')`, {
    weight: '400 700',
    display: 'swap',
  });
  fredoka
    .load()
    .then((loaded) => {
      document.fonts.add(loaded);
    })
    .catch(() => {
      // Fallback system font keeps UI crisp if font fails to load
    });
}

function showWebglFallback(detail: string): void {
  const app = document.getElementById('app');
  if (!app) return;
  const overlay = document.createElement('section');
  overlay.className = 'screen-overlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <div class="cal-icon">🖥️</div>
      <h2>Grafik 3D Belum Aktif</h2>
      <p class="modal-sub">
        Browser Chrome di laptop ini belum bisa menjalankan WebGL.<br/>
        Coba buka <strong>chrome://settings/system</strong>, nyalakan <strong>"Use graphics acceleration"</strong>, lalu muat ulang halaman.
      </p>
      <p class="modal-sub" style="font-size:12px;opacity:0.75">${detail}</p>
      <div class="cta-stack">
        <button type="button" class="btn-primary" id="btn-reload-webgl">↻ Muat Ulang</button>
      </div>
    </div>
  `;
  app.appendChild(overlay);
  document.getElementById('btn-reload-webgl')?.addEventListener('click', () => window.location.reload());
}

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
if (!canvas) {
  throw new Error('Missing #game-canvas element.');
}

try {
  const game = new Game(canvas);
  game.start();

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      game.dispose();
    });
  }
} catch (err) {
  console.error('BillBot failed to initialize WebGL game:', err);
  const msg = err instanceof Error ? err.message : String(err);
  showWebglFallback(msg);
}
