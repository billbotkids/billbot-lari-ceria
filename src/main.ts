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

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
if (!canvas) {
  throw new Error('Missing #game-canvas element.');
}

const game = new Game(canvas);
game.start();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    game.dispose();
  });
}
