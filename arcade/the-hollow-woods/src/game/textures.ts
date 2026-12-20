import type Phaser from 'phaser';

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function addTex(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
}

/** Deterministic local LCG for organic texture grain without altering gameplay RNG. */
function makeGrainRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function buildForestFloor(isNight: boolean): HTMLCanvasElement {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = makeGrainRng(isNight ? 9012 : 4417);

  ctx.fillStyle = isNight ? '#0d1514' : '#1b2820';
  ctx.fillRect(0, 0, size, size);

  // Seamlessly wrapped damp moss & earth patches (zero tile edge seams)
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 34;
    const col = rand() > 0.45
      ? (isNight ? 'rgba(24, 38, 30, 0.42)' : 'rgba(42, 64, 44, 0.36)')
      : (isNight ? 'rgba(18, 16, 14, 0.48)' : 'rgba(34, 28, 22, 0.35)');
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const g = ctx.createRadialGradient(px, py, 2, px, py, r);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fallen pine needles, twigs & leaf litter
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = rand() * Math.PI * 2;
    const len = 3 + rand() * 8;
    ctx.strokeStyle = rand() > 0.65
      ? (isNight ? 'rgba(66, 52, 38, 0.45)' : 'rgba(96, 74, 48, 0.42)')
      : (isNight ? 'rgba(32, 48, 38, 0.5)' : 'rgba(54, 78, 52, 0.46)');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  // Occasional small fern fronds
  for (let i = 0; i < 8; i++) {
    const fx = rand() * size;
    const fy = rand() * size;
    ctx.strokeStyle = isNight ? 'rgba(36, 58, 44, 0.55)' : 'rgba(62, 92, 60, 0.55)';
    ctx.lineWidth = 1.4;
    for (let f = 0; f < 5; f++) {
      const a = (Math.PI * 2 * f) / 5 + rand() * 0.4;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(a) * 11, fy + Math.sin(a) * 11);
      ctx.stroke();
    }
  }
  return canvas;
}

function buildTreeCanopy(kind: 'pine' | 'birch', variant: number, isNight: boolean): HTMLCanvasElement {
  const size = 148;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const { canvas, ctx } = makeCanvas(size, size);
  const rand = makeGrainRng((kind === 'pine' ? 1100 : 2200) + variant * 97 + (isNight ? 31 : 7));

  // Soft cast ground shadow
  const sh = ctx.createRadialGradient(cx + 8, cy + 10, 12, cx + 8, cy + 10, 62);
  sh.addColorStop(0, 'rgba(2, 5, 6, 0.62)');
  sh.addColorStop(1, 'rgba(2, 5, 6, 0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(cx + 8, cy + 10, 62, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'pine') {
    // Three jagged organic hemlock/spruce bough tiers
    const layers = [
      { r: 54, spikes: 13, fill: isNight ? '#0c1916' : '#182e23', stroke: '#060c0a' },
      { r: 39, spikes: 11, fill: isNight ? '#12241f' : '#223e2e', stroke: '#0a1411' },
      { r: 23, spikes: 9, fill: isNight ? '#19312a' : '#2d4f3a', stroke: '#0d1915' },
    ];
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li]!;
      ctx.beginPath();
      for (let i = 0; i <= L.spikes * 2; i++) {
        const ang = (Math.PI * 2 * i) / (L.spikes * 2) + li * 0.45;
        const rad = i % 2 === 0 ? L.r * (0.9 + rand() * 0.22) : L.r * (0.56 + rand() * 0.14);
        const px = cx - li * 2 + Math.cos(ang) * rad;
        const py = cy - li * 2.5 + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = L.fill;
      ctx.fill();
      ctx.strokeStyle = L.stroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // Subtle needle moonlight rim strokes on top-left
    ctx.strokeStyle = isNight ? 'rgba(130, 165, 160, 0.14)' : 'rgba(176, 206, 170, 0.16)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 16; i++) {
      const a = Math.PI + rand() * 1.4;
      const r1 = 10 + rand() * 24;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * (r1 + 9), cy + Math.sin(a) * (r1 + 9));
      ctx.stroke();
    }
  } else {
    // Pale ghostly birch cluster with dark gnarled branches
    for (let i = 0; i < 9; i++) {
      const a = (Math.PI * 2 * i) / 9 + rand() * 0.4;
      const dist = 12 + rand() * 22;
      const rad = 16 + rand() * 13;
      ctx.fillStyle = isNight
        ? (i % 2 === 0 ? '#152321' : '#1d2d2a')
        : (i % 2 === 0 ? '#2b4032' : '#3d5640');
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Exposed pale dead-birch crown twigs
    ctx.strokeStyle = isNight ? 'rgba(182, 186, 178, 0.36)' : 'rgba(210, 206, 194, 0.44)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = rand() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 36, cy + Math.sin(a) * 36);
      ctx.stroke();
    }
  }
  return canvas;
}

function buildCabinTexture(): HTMLCanvasElement {
  const w = 152;
  const h = 112;
  const { canvas, ctx } = makeCanvas(w, h);
  const rand = makeGrainRng(7711);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(14, 16, w - 18, h - 18);

  // Weathered timber roof base
  ctx.fillStyle = '#261f1a';
  ctx.fillRect(8, 8, w - 16, h - 18);

  // Individual roof shingle planks
  for (let y = 10; y < h - 12; y += 9) {
    ctx.strokeStyle = 'rgba(10, 8, 7, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(w - 8, y);
    ctx.stroke();
    for (let x = 14; x < w - 16; x += 18) {
      const jitter = (rand() - 0.5) * 6;
      ctx.fillStyle = rand() > 0.7 ? 'rgba(42, 58, 42, 0.38)' : 'rgba(72, 58, 46, 0.25)';
      ctx.fillRect(x + jitter, y + 1, 14, 7);
    }
  }

  // Timber ridge beam + eaves outline
  ctx.fillStyle = '#473a2f';
  ctx.fillRect(6, h * 0.5 - 4, w - 12, 8);
  ctx.strokeStyle = '#0e0b09';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(8, 8, w - 16, h - 18);

  // Crumbling stone chimney
  ctx.fillStyle = '#3b3c3a';
  ctx.fillRect(w - 34, 16, 18, 18);
  ctx.strokeStyle = '#121312';
  ctx.strokeRect(w - 34, 16, 18, 18);
  ctx.fillStyle = '#090909';
  ctx.fillRect(w - 29, 21, 8, 8);

  // Threshold doorway mat
  ctx.fillStyle = '#16110e';
  ctx.fillRect(w * 0.5 - 16, h - 14, 32, 12);
  ctx.strokeStyle = '#5a4a3c';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(w * 0.5 - 16, h - 14, 32, 12);

  return canvas;
}

function buildExplorerTexture(crouching: boolean): HTMLCanvasElement {
  const s = 64;
  const c = s * 0.5;
  const { canvas, ctx } = makeCanvas(s, s);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.beginPath();
  ctx.ellipse(c, c + 4, crouching ? 15 : 17, crouching ? 13 : 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Weathered wool coat shoulders
  ctx.fillStyle = crouching ? '#2c3d38' : '#3e544b';
  ctx.strokeStyle = '#0c1110';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(c, c, crouching ? 13 : 16, crouching ? 10 : 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Leather backpack on trailing side (facing +X is angle 0)
  ctx.fillStyle = '#5c402c';
  ctx.fillRect(c - 15, c - 8, 8, 16);
  ctx.strokeRect(c - 15, c - 8, 8, 16);

  // Wide-brim felt ranger hat
  ctx.fillStyle = '#2b241d';
  ctx.beginPath();
  ctx.arc(c + 1, c, crouching ? 9 : 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#473c31';
  ctx.beginPath();
  ctx.arc(c + 2, c, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Extended hand & brass lantern mount at +X
  ctx.fillStyle = '#c89b4b';
  ctx.beginPath();
  ctx.arc(c + 17, c + 4, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  return canvas;
}

function buildPickupIcon(kind: 'wood' | 'oil' | 'rations' | 'clue'): HTMLCanvasElement {
  const s = 44;
  const c = s * 0.5;
  const { canvas, ctx } = makeCanvas(s, s);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(c, c + 5, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'wood') {
    // Tied split firewood bundle
    ctx.strokeStyle = '#120d09';
    ctx.lineWidth = 1.8;
    for (let i = -1; i <= 1; i++) {
      ctx.fillStyle = i === 0 ? '#8c5d36' : '#6e4727';
      ctx.fillRect(c - 11, c + i * 5 - 3, 22, 6);
      ctx.strokeRect(c - 11, c + i * 5 - 3, 22, 6);
    }
    ctx.strokeStyle = '#c7a97b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c - 3, c - 9);
    ctx.lineTo(c - 3, c + 9);
    ctx.moveTo(c + 4, c - 9);
    ctx.lineTo(c + 4, c + 9);
    ctx.stroke();
  } else if (kind === 'oil') {
    // Vintage brass/crimson kerosene tin
    ctx.fillStyle = '#b57b28';
    ctx.strokeStyle = '#160f08';
    ctx.lineWidth = 2;
    ctx.fillRect(c - 8, c - 9, 16, 19);
    ctx.strokeRect(c - 8, c - 9, 16, 19);
    ctx.fillStyle = '#8f2924';
    ctx.fillRect(c - 6, c - 3, 12, 7);
    ctx.fillStyle = '#e5c173';
    ctx.fillRect(c - 3, c - 13, 6, 4);
  } else if (kind === 'rations') {
    // Waxed canvas ration tin
    ctx.fillStyle = '#5c7858';
    ctx.strokeStyle = '#111711';
    ctx.lineWidth = 2;
    ctx.fillRect(c - 10, c - 8, 20, 16);
    ctx.strokeRect(c - 10, c - 8, 20, 16);
    ctx.strokeStyle = '#d9cfb8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(c - 4, c);
    ctx.lineTo(c + 4, c);
    ctx.moveTo(c, c - 4);
    ctx.lineTo(c, c + 4);
    ctx.stroke();
  } else {
    // Field note parchment & brass pin (disturbing evidence marker)
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(-0.18);
    ctx.fillStyle = '#dfd2b5';
    ctx.strokeStyle = '#1c1510';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-9, -11, 18, 22);
    ctx.strokeRect(-9, -11, 18, 22);
    ctx.strokeStyle = '#5e4b3c';
    ctx.lineWidth = 1.2;
    for (let y = -5; y <= 6; y += 4) {
      ctx.beginPath();
      ctx.moveTo(-6, y);
      ctx.lineTo(6, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#9c2f2f';
    ctx.beginPath();
    ctx.arc(0, -8, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return canvas;
}

function buildMistWisp(): HTMLCanvasElement {
  const s = 220;
  const c = s * 0.5;
  const { canvas, ctx } = makeCanvas(s, s);
  const g = ctx.createRadialGradient(c, c, 12, c, c, c);
  g.addColorStop(0, 'rgba(170, 192, 188, 0.24)');
  g.addColorStop(0.55, 'rgba(130, 152, 150, 0.10)');
  g.addColorStop(1, 'rgba(100, 120, 120, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return canvas;
}

function buildClearingGround(): HTMLCanvasElement {
  const s = 300;
  const c = s * 0.5;
  const { canvas, ctx } = makeCanvas(s, s);
  const g1 = ctx.createRadialGradient(c, c, 12, c, c, c);
  g1.addColorStop(0, 'rgba(54, 41, 30, 0.85)');
  g1.addColorStop(0.45, 'rgba(38, 36, 26, 0.58)');
  g1.addColorStop(0.8, 'rgba(24, 34, 26, 0.22)');
  g1.addColorStop(1, 'rgba(24, 34, 26, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, s, s);
  return canvas;
}

export function generateHollowTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('hw_floor_day')) return;
  addTex(scene, 'hw_floor_day', buildForestFloor(false));
  addTex(scene, 'hw_floor_night', buildForestFloor(true));
  addTex(scene, 'hw_clearing', buildClearingGround());
  addTex(scene, 'hw_pine_day_0', buildTreeCanopy('pine', 0, false));
  addTex(scene, 'hw_pine_day_1', buildTreeCanopy('pine', 1, false));
  addTex(scene, 'hw_pine_night_0', buildTreeCanopy('pine', 0, true));
  addTex(scene, 'hw_pine_night_1', buildTreeCanopy('pine', 1, true));
  addTex(scene, 'hw_birch_day', buildTreeCanopy('birch', 0, false));
  addTex(scene, 'hw_birch_night', buildTreeCanopy('birch', 0, true));
  addTex(scene, 'hw_cabin', buildCabinTexture());
  addTex(scene, 'hw_explorer_stand', buildExplorerTexture(false));
  addTex(scene, 'hw_explorer_crouch', buildExplorerTexture(true));
  addTex(scene, 'hw_pickup_wood', buildPickupIcon('wood'));
  addTex(scene, 'hw_pickup_oil', buildPickupIcon('oil'));
  addTex(scene, 'hw_pickup_rations', buildPickupIcon('rations'));
  addTex(scene, 'hw_clue', buildPickupIcon('clue'));
  addTex(scene, 'hw_mist', buildMistWisp());
}
