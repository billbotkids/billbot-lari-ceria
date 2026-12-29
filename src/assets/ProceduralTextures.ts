import * as THREE from 'three';

/**
 * Generates crisp, Astro Bot-grade procedural CanvasTextures:
 * ceramic track panels, caution stripes, duck arrow decals, contact shadows, and 3D quiz cards.
 */
export function createTrackTileTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Crisp cool-ceramic toy deck base (avoids HDR clipping under sunlit lighting)
  ctx.fillStyle = '#d9e8f8';
  ctx.fillRect(0, 0, size, size);

  // Subtle alternating panel bands for crisp speed perception
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(186, 218, 250, 0.55)');
  grad.addColorStop(0.5, 'rgba(244, 250, 255, 0.35)');
  grad.addColorStop(1, 'rgba(176, 212, 248, 0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Three crisp lane tracks tinted slightly sky-blue for instant lane readability
  const laneW = size / 3;
  const laneColors = ['rgba(155, 206, 250, 0.42)', 'rgba(242, 249, 255, 0.55)', 'rgba(155, 206, 250, 0.42)'];
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = laneColors[i];
    ctx.fillRect(i * laneW + 10, 0, laneW - 20, size);
  }

  // Soft beveled ceramic tile seams
  ctx.strokeStyle = 'rgba(130, 175, 222, 0.42)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(size, 4);
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.stroke();

  // Subtle chevron speed arrows down each lane
  ctx.strokeStyle = 'rgba(26, 178, 255, 0.35)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i += 1) {
    const cx = i * laneW + laneW * 0.5;
    for (const cy of [size * 0.25, size * 0.75]) {
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy + 16);
      ctx.lineTo(cx, cy - 12);
      ctx.lineTo(cx + 28, cy + 16);
      ctx.stroke();
    }
  }

  // Luminous lane divider strips
  for (const x of [laneW, laneW * 2]) {
    ctx.fillStyle = '#0ea5ff';
    ctx.fillRect(x - 6, 0, 12, size);
    ctx.fillStyle = '#a8f4ff';
    ctx.fillRect(x - 2, 0, 4, size);
  }

  // Crisp edge trim stripes
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 12, size);
  ctx.fillRect(size - 12, 0, 12, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createCautionStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#ff6b2b';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#ffe047';
  for (let i = -256; i < 512; i += 56) {
    ctx.beginPath();
    ctx.moveTo(i, 128);
    ctx.lineTo(i + 28, 128);
    ctx.lineTo(i + 92, 0);
    ctx.lineTo(i + 64, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Clean top/bottom trim border
  ctx.fillStyle = '#fff9ee';
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 118, 256, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createPillarStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#fef3c7';
  for (let y = 0; y < 256; y += 64) {
    ctx.fillRect(0, y, 256, 18);
  }
  ctx.fillStyle = '#fb7185';
  for (let y = 32; y < 256; y += 64) {
    ctx.fillRect(0, y, 256, 12);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createDuckDecalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Soft magenta-purple rounded pad warning kids to duck/slide under
  ctx.fillStyle = 'rgba(217, 70, 239, 0.28)';
  ctx.beginPath();
  ctx.roundRect(18, 18, 220, 220, 34);
  ctx.fill();

  ctx.strokeStyle = 'rgba(240, 171, 252, 0.92)';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Double downward chevron arrows
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [96, 152]) {
    ctx.beginPath();
    ctx.moveTo(76, cy);
    ctx.lineTo(128, cy + 42);
    ctx.lineTo(180, cy);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createJumpDecalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(251, 146, 60, 0.30)';
  ctx.beginPath();
  ctx.roundRect(18, 18, 220, 220, 34);
  ctx.fill();

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [112, 168]) {
    ctx.beginPath();
    ctx.moveTo(76, cy);
    ctx.lineTo(128, cy - 42);
    ctx.lineTo(180, cy);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBoostPadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#a5f3fc';
  ctx.lineWidth = 24;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const y of [80, 168]) {
    ctx.beginPath();
    ctx.moveTo(42, y + 36);
    ctx.lineTo(128, y - 36);
    ctx.lineTo(214, y + 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(12, 32, 68, 0.56)');
  grad.addColorStop(0.55, 'rgba(12, 32, 68, 0.24)');
  grad.addColorStop(1, 'rgba(12, 32, 68, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createQuizCardTexture(
  label: string,
  accentHex: string,
  laneBadge: string,
  swatchHex?: string,
  shape?: 'circle' | 'square' | 'triangle' | 'star',
): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Glossy white rounded billboard with bright colored border
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 46);
  ctx.fill();

  const innerGrad = ctx.createLinearGradient(0, 22, 0, h - 22);
  innerGrad.addColorStop(0, '#ffffff');
  innerGrad.addColorStop(1, '#e8f4ff');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.roundRect(26, 26, w - 52, h - 52, 34);
  ctx.fill();

  // Top lane tag pill
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(w / 2 - 92, 42, 184, 52, 26);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 28px "Fredoka", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(laneBadge, w / 2, 69);

  // Optional shape / color swatch for PAUD visual recognition
  const centerY = swatchHex || shape ? 200 : 216;
  if (swatchHex && !shape) {
    ctx.fillStyle = swatchHex;
    ctx.beginPath();
    ctx.arc(w / 2, 182, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.lineWidth = 8;
    ctx.stroke();
    // Glossy highlight dot
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(w / 2 - 20, 160, 18, 10, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape) {
    ctx.fillStyle = swatchHex || accentHex;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.lineWidth = 7;
    if (shape === 'circle') {
      ctx.beginPath();
      ctx.arc(w / 2, 182, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'square') {
      ctx.beginPath();
      ctx.roundRect(w / 2 - 52, 130, 104, 104, 16);
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(w / 2, 124);
      ctx.lineTo(w / 2 + 62, 232);
      ctx.lineTo(w / 2 - 62, 232);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (shape === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 === 0 ? 60 : 28;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = w / 2 + Math.cos(a) * r;
        const py = 182 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Main answer text scaled to fit comfortably
  const textY = swatchHex || shape ? 298 : centerY;
  const maxLen = label.length;
  const fontSize = swatchHex || shape ? (maxLen > 9 ? 44 : 56) : maxLen <= 3 ? 116 : maxLen <= 7 ? 82 : 58;
  ctx.fillStyle = '#0f274c';
  ctx.font = `700 ${fontSize}px "Fredoka", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, textY, w - 84);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
