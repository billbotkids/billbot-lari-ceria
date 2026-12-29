import GUI from 'lil-gui';

export interface GameTuning {
  baseSpeed: number;
  maxSpeedBonus: number;
  exposure: number;
  maxDpr: number;
}

export class DebugTools {
  private gui: GUI | null = null;

  constructor(tuning: GameTuning, onChange: () => void) {
    const enabled = new URLSearchParams(window.location.search).has('debug');
    if (!enabled) return;

    this.gui = new GUI({ title: 'BillBot Tuning' });
    this.gui.add(tuning, 'baseSpeed', 6, 26, 0.5);
    this.gui.add(tuning, 'maxSpeedBonus', 0, 14, 0.5);
    this.gui.add(tuning, 'exposure', 0.6, 1.6, 0.02).onChange(onChange);
    this.gui.add(tuning, 'maxDpr', 1, 2, 0.25).onChange(onChange);
  }

  setHidden(hidden: boolean): void {
    if (!this.gui) return;
    if (hidden) this.gui.hide();
    else this.gui.show();
  }

  dispose(): void {
    this.gui?.destroy();
    this.gui = null;
  }
}
