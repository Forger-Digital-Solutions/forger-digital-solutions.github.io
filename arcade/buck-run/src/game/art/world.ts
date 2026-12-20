import {
  INK,
  circlePath,
  darken,
  ellipsePath,
  fillCircle,
  fillEllipse,
  fillPath,
  fillRoundedRect,
  lighten,
  lineStroke,
  polygonPath,
  roundedRectPath,
  seededRandom,
  starPath,
  type Ctx,
} from './helpers';

export interface ArtSpec {
  key: string;
  w: number;
  h: number;
  draw: (ctx: Ctx, w: number, h: number) => void;
}

// ------------------------------------------------------------------ tiles

type TileKind = 'rest' | 'meadow' | 'forest' | 'hunting' | 'road' | 'water';

function drawTile(ctx: Ctx, kind: TileKind, seed: number): void {
  const rand = seededRandom(seed);
  const palette: Record<TileKind, { base: string; dark: string; light: string; accent: string[] }> = {
    rest: { base: '#5c9b48', dark: '#4b8740', light: '#75b35a', accent: ['#f7efb0', '#ffd4de', '#ffffff'] },
    meadow: { base: '#67a54c', dark: '#558f42', light: '#84bd60', accent: ['#f8e58a', '#fff5d2'] },
    forest: { base: '#3f7a41', dark: '#336a3b', light: '#55914c', accent: ['#d8893f', '#c35f34', '#e7b34e'] },
    hunting: { base: '#7c8a45', dark: '#6a783b', light: '#9aa65a', accent: ['#d7bd68', '#e7d38e'] },
    road: { base: '#4a4d56', dark: '#3e4149', light: '#5a5e68', accent: ['#666a75', '#353840'] },
    water: { base: '#2f7f9f', dark: '#276e8d', light: '#4a9cba', accent: ['#8bd4e6', '#c5f0f8'] },
  };
  const p = palette[kind];
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, 96, 96);

  // Large soft patches (kept inside the tile edges for seamless tiling).
  for (let i = 0; i < 7; i++) {
    const x = 10 + rand() * 76;
    const y = 10 + rand() * 76;
    const rx = 5 + rand() * 10;
    const ry = 3 + rand() * 6;
    ctx.save();
    ctx.globalAlpha = 0.26 + rand() * 0.18;
    fillEllipse(ctx, x, y, rx, ry, rand() < 0.5 ? p.dark : p.light, undefined, 0, rand() * 3);
    ctx.restore();
  }

  if (kind === 'road') {
    for (let i = 0; i < 46; i++) {
      ctx.save();
      ctx.globalAlpha = 0.35 + rand() * 0.3;
      fillCircle(ctx, 3 + rand() * 90, 3 + rand() * 90, 0.5 + rand() * 1.2, rand() < 0.5 ? p.light : p.dark);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(12, 22);
    ctx.lineTo(24, 29);
    ctx.lineTo(29, 40);
    ctx.moveTo(70, 72);
    ctx.lineTo(80, 64);
    ctx.stroke();
    ctx.restore();
  } else if (kind === 'water') {
    for (let i = 0; i < 12; i++) {
      const x = 8 + rand() * 58;
      const y = 6 + rand() * 84;
      const len = 12 + rand() * 18;
      ctx.save();
      ctx.globalAlpha = 0.35 + rand() * 0.25;
      ctx.strokeStyle = rand() < 0.6 ? p.light : p.dark;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y - 2.5, x + len, y);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Grass blades and tiny accents.
    for (let i = 0; i < 26; i++) {
      const x = 4 + rand() * 88;
      const y = 5 + rand() * 86;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = rand() < 0.55 ? p.light : p.dark;
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 1.5, y - 3.5 - rand() * 2.5);
      ctx.moveTo(x + 2, y);
      ctx.lineTo(x + 3.5, y - 2.5 - rand() * 2);
      ctx.stroke();
      ctx.restore();
    }
    const accentCount = kind === 'forest' ? 7 : kind === 'hunting' ? 10 : 5;
    for (let i = 0; i < accentCount; i++) {
      const x = 7 + rand() * 82;
      const y = 7 + rand() * 82;
      ctx.save();
      ctx.globalAlpha = 0.64 + rand() * 0.3;
      if (kind === 'hunting') {
        ctx.strokeStyle = p.accent[i % p.accent.length];
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x - 3, y + 2);
        ctx.lineTo(x, y - 4);
        ctx.lineTo(x + 3, y + 1);
        ctx.stroke();
      } else if (kind === 'forest') {
        fillEllipse(ctx, x, y, 2.6, 1.5, p.accent[i % p.accent.length], undefined, 0, rand() * 3);
      } else {
        fillCircle(ctx, x, y, 1.1 + rand() * 0.8, p.accent[i % p.accent.length]);
      }
      ctx.restore();
    }
  }
}

// ------------------------------------------------------------------ trees & plants

function drawTrunk(ctx: Ctx, cx: number, baseY: number, width: number, height: number, color = '#6f492c'): void {
  const left = cx - width / 2;
  ctx.beginPath();
  ctx.moveTo(left - 5, baseY - 2);
  ctx.quadraticCurveTo(left + 2, baseY - 6, left + 1, baseY - height);
  ctx.lineTo(left + width - 1, baseY - height);
  ctx.quadraticCurveTo(left + width - 2, baseY - 6, left + width + 5, baseY - 2);
  ctx.closePath();
  fillPath(ctx, color, INK, 2.8);
  ctx.save();
  ctx.globalAlpha = 0.35;
  fillRoundedRect(ctx, left + width * 0.56, baseY - height + 4, width * 0.22, height - 8, 2, lighten(color, 0.3));
  ctx.restore();
  ctx.strokeStyle = darken(color, 0.35);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.15, baseY - height + 8);
  ctx.lineTo(cx - width * 0.08, baseY - 10);
  ctx.stroke();
}

function drawPine(ctx: Ctx, w: number, h: number, snowy: boolean): void {
  const cx = w / 2;
  drawTrunk(ctx, cx, h - 5, 12, 42, snowy ? '#5d4a3e' : '#6f492c');
  const tones = snowy ? ['#20575c', '#2d7776', '#46988d', '#8ccabd'] : ['#1e5a3a', '#2b7847', '#3d9554', '#6dbb69'];
  const tiers: Array<{ top: number; bottom: number; half: number }> = [
    { top: 58, bottom: 110, half: 48 },
    { top: 36, bottom: 88, half: 39 },
    { top: 14, bottom: 64, half: 30 },
    { top: 2, bottom: 40, half: 20 },
  ];
  tiers.forEach((tier, index) => {
    const { top, bottom, half } = tier;
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.quadraticCurveTo(cx + half * 0.45, top + (bottom - top) * 0.45, cx + half, bottom - 4);
    ctx.quadraticCurveTo(cx + half * 0.55, bottom + 3, cx + 6, bottom - 2);
    ctx.lineTo(cx - 6, bottom - 2);
    ctx.quadraticCurveTo(cx - half * 0.55, bottom + 3, cx - half, bottom - 4);
    ctx.quadraticCurveTo(cx - half * 0.45, top + (bottom - top) * 0.45, cx, top);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(cx - half, top, cx + half, bottom);
    gradient.addColorStop(0, tones[3]);
    gradient.addColorStop(0.35, tones[2]);
    gradient.addColorStop(1, tones[0]);
    fillPath(ctx, gradient, INK, 3);
    // Left highlight facet.
    ctx.beginPath();
    ctx.moveTo(cx, top + 5);
    ctx.quadraticCurveTo(cx - half * 0.35, top + (bottom - top) * 0.55, cx - half * 0.72, bottom - 8);
    ctx.quadraticCurveTo(cx - half * 0.3, bottom - 3, cx - 5, bottom - 6);
    ctx.closePath();
    ctx.fillStyle = tones[1];
    ctx.globalAlpha = 0.8;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (snowy) {
      ctx.beginPath();
      ctx.moveTo(cx, top + 2);
      ctx.quadraticCurveTo(cx + half * 0.5, top + (bottom - top) * 0.36, cx + half * 0.86, bottom - 9);
      ctx.quadraticCurveTo(cx + half * 0.45, bottom - 7, cx + half * 0.18, bottom - 11);
      ctx.quadraticCurveTo(cx + half * 0.08, top + 16, cx, top + 2);
      ctx.closePath();
      ctx.fillStyle = '#f2fbf7';
      ctx.globalAlpha = 0.92;
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (index % 2 === 0) {
      // Small needle highlights.
      ctx.strokeStyle = tones[3];
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.moveTo(cx - half * 0.45, bottom - 14);
      ctx.lineTo(cx - half * 0.22, bottom - 8);
      ctx.moveTo(cx - half * 0.2, bottom - 20);
      ctx.lineTo(cx - half * 0.02, bottom - 14);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  });
}

function drawOak(ctx: Ctx, w: number, h: number, tones: [string, string, string, string]): void {
  const cx = w / 2;
  drawTrunk(ctx, cx, h - 5, 17, 62, '#70492c');
  // Little branch stubs.
  lineStroke(ctx, [[cx - 5, h - 58], [cx - 24, h - 86]], '#70492c', 5, INK, 8);
  lineStroke(ctx, [[cx + 5, h - 60], [cx + 25, h - 84]], '#70492c', 5, INK, 8);
  const blobs: Array<[number, number, number, string]> = [
    [cx - 27, 74, 24, tones[0]],
    [cx + 27, 74, 24, tones[0]],
    [cx, 82, 28, tones[0]],
    [cx - 17, 54, 25, tones[1]],
    [cx + 19, 55, 25, tones[1]],
    [cx, 44, 27, tones[1]],
    [cx - 23, 69, 16, tones[2]],
    [cx + 15, 62, 19, tones[2]],
    [cx, 50, 19, tones[2]],
    [cx - 15, 51, 10, tones[3]],
    [cx + 22, 59, 8, tones[3]],
    [cx + 2, 42, 9, tones[3]],
  ];
  blobs.forEach(([x, y, r, color], index) => {
    // Outlined circle for silhouette-defining blobs, then leaf clumps inside.
    fillCircle(ctx, x, y, r, color, index < 6 ? INK : undefined, index < 6 ? 3 : 0);
  });
  // Leafy texture dots.
  const rand = seededRandom(Math.round(w * 13 + h));
  for (let i = 0; i < 16; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 8 + rand() * 34;
    const x = cx + Math.cos(angle) * radius;
    const y = 60 + Math.sin(angle) * radius * 0.62;
    ctx.save();
    ctx.globalAlpha = 0.4 + rand() * 0.3;
    fillEllipse(ctx, x, y, 3.2, 1.8, rand() < 0.5 ? tones[3] : tones[0], undefined, 0, rand() * 3);
    ctx.restore();
  }
}

function drawBush(ctx: Ctx, w: number, h: number, berry: boolean, palette: [string, string, string] = ['#2c6d3e', '#3d8c4c', '#63ad61']): void {
  const cx = w / 2;
  const baseY = h - 6;
  const blobs: Array<[number, number, number]> = [
    [cx - 17, baseY - 14, 14],
    [cx + 17, baseY - 14, 14],
    [cx, baseY - 21, 18],
    [cx - 8, baseY - 10, 15],
    [cx + 9, baseY - 11, 14],
  ];
  blobs.forEach(([x, y, r], i) => fillCircle(ctx, x, y, r, i % 2 === 0 ? palette[0] : palette[1], INK, 2.8));
  ctx.save();
  ctx.globalAlpha = 0.9;
  fillEllipse(ctx, cx - 8, baseY - 27, 10, 5, palette[2], undefined, 0, -0.4);
  fillEllipse(ctx, cx + 12, baseY - 24, 6, 3.5, palette[2], undefined, 0, -0.3);
  ctx.restore();
  if (berry) {
    const points: Array<[number, number]> = [[cx - 18, baseY - 18], [cx - 4, baseY - 24], [cx + 9, baseY - 19], [cx + 20, baseY - 12], [cx + 2, baseY - 9]];
    points.forEach(([x, y]) => {
      fillCircle(ctx, x, y, 3, '#e3484f', INK, 1.3);
      fillCircle(ctx, x - 0.8, y - 0.9, 0.9, '#ffd3d3');
    });
  }
}

function drawThicket(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  drawBush(ctx, w, h, false, ['#245c3a', '#2f7545', '#4a945c']);
  // Crossed twigs poking out of the thicket.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 4, h - 16);
  ctx.lineTo(cx - 21, 9);
  ctx.moveTo(cx + 2, h - 18);
  ctx.lineTo(cx + 19, 7);
  ctx.stroke();
  ctx.strokeStyle = '#8a5a36';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 4, h - 16);
  ctx.lineTo(cx - 21, 9);
  ctx.moveTo(cx + 2, h - 18);
  ctx.lineTo(cx + 19, 7);
  ctx.stroke();
  fillCircle(ctx, cx - 21, 9, 3, '#e3484f', INK, 1.2);
  fillCircle(ctx, cx + 19, 7, 3, '#e3484f', INK, 1.2);
}

function drawFlower(ctx: Ctx, w: number, h: number, petal: string, center: string): void {
  const baseY = h - 3;
  const stems: Array<[number, number, number]> = [
    [w * 0.34, h * 0.36, 1],
    [w * 0.62, h * 0.24, 0.85],
    [w * 0.52, h * 0.56, 0.7],
  ];
  stems.forEach(([x, topY, scale]) => {
    ctx.strokeStyle = '#2c6d3a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x - 2, (topY + baseY) / 2, x, topY);
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha = 0.8;
    fillEllipse(ctx, x + (x > w / 2 ? 4 : -4), (topY + baseY) / 2 + 2, 4.5, 2.2, '#4f9952', undefined, 0, x > w / 2 ? -0.6 : 0.6);
    ctx.restore();
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      fillCircle(ctx, x + Math.cos(angle) * 4.6 * scale, topY + Math.sin(angle) * 4.6 * scale, 3.4 * scale, petal, INK, 1.3);
    }
    fillCircle(ctx, x, topY, 2.5 * scale, center, INK, 1.2);
  });
}

function drawGrass(ctx: Ctx, w: number, h: number, tall: boolean): void {
  const blades = tall ? 7 : 5;
  for (let i = 0; i < blades; i++) {
    const x = w * (0.18 + (0.64 * i) / (blades - 1));
    const baseY = h - 3;
    const topY = tall ? 4 + (i % 3) * 5 : h * 0.3 + (i % 2) * 4;
    const bend = (i - (blades - 1) / 2) * 3.4;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + bend * 0.3, (baseY + topY) / 2, x + bend, topY);
    ctx.stroke();
    ctx.strokeStyle = i % 2 === 0 ? '#4d8f45' : '#77ad51';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + bend * 0.3, (baseY + topY) / 2, x + bend, topY);
    ctx.stroke();
  }
}

function drawFern(ctx: Ctx, w: number, h: number): void {
  const baseX = w / 2;
  const baseY = h - 4;
  for (const side of [-1, 0, 1]) {
    const tipX = baseX + side * 20;
    const tipY = side === 0 ? 4 : 12 + Math.abs(side) * 4;
    lineStroke(ctx, [[baseX, baseY], [baseX + side * 12, (baseY + tipY) / 2], [tipX, tipY]], '#3d8c4c', 2.6, INK, 4.6);
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const x = baseX + (tipX - baseX) * t;
      const y = baseY + (tipY - baseY) * t - 3 * Math.sin(Math.PI * t);
      fillEllipse(ctx, x - 4, y, 4.2, 1.9, '#5aa85c', undefined, 0, -0.5);
      fillEllipse(ctx, x + 4, y, 4.2, 1.9, '#5aa85c', undefined, 0, 0.5);
    }
  }
}

function drawMushroom(ctx: Ctx, w: number, h: number): void {
  const baseY = h - 4;
  fillRoundedRect(ctx, w / 2 - 5, h * 0.45, 10, h * 0.5, 4, '#f3e2c1', INK, 2.2);
  ctx.beginPath();
  ctx.moveTo(w / 2 - 15, h * 0.5);
  ctx.quadraticCurveTo(w / 2 - 13, 6, w / 2, 6);
  ctx.quadraticCurveTo(w / 2 + 13, 6, w / 2 + 15, h * 0.5);
  ctx.quadraticCurveTo(w / 2, h * 0.56, w / 2 - 15, h * 0.5);
  ctx.closePath();
  fillPath(ctx, '#d94b3e', INK, 2.4);
  fillCircle(ctx, w / 2 - 6, 14, 2.5, '#fff4df');
  fillCircle(ctx, w / 2 + 5, 18, 2, '#fff4df');
  fillCircle(ctx, w / 2 - 1, 21, 1.5, '#fff4df');
}

// ------------------------------------------------------------------ rocks, logs, signs, stands

function drawRock(ctx: Ctx, w: number, h: number, seed: number): void {
  const rand = seededRandom(seed);
  const baseY = h - 3;
  const pts: Array<[number, number]> = [
    [6, baseY],
    [3, baseY - 13],
    [13, baseY - 28 - rand() * 4],
    [30, baseY - 38 - rand() * 3],
    [50, baseY - 35],
    [65, baseY - 22],
    [w - 3, baseY - 9],
    [w - 8, baseY],
  ];
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  const gradient = ctx.createLinearGradient(0, 4, 0, baseY);
  gradient.addColorStop(0, '#b8bcc2');
  gradient.addColorStop(0.45, '#8a9099');
  gradient.addColorStop(1, '#5e646e');
  fillPath(ctx, gradient, INK, 2.8);
  // Highlight facet.
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.moveTo(15, baseY - 26);
  ctx.lineTo(31, baseY - 34);
  ctx.lineTo(46, baseY - 29);
  ctx.lineTo(30, baseY - 20);
  ctx.closePath();
  ctx.fillStyle = '#e4e8ed';
  ctx.fill();
  ctx.restore();
  // Crack and moss.
  ctx.strokeStyle = 'rgba(30, 32, 38, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(40, baseY - 24);
  ctx.lineTo(46, baseY - 13);
  ctx.lineTo(42, baseY - 5);
  ctx.stroke();
  ctx.save();
  ctx.globalAlpha = 0.8;
  fillEllipse(ctx, w - 20, baseY - 11, 10, 4, '#6c9b4e', undefined, 0, -0.2);
  fillEllipse(ctx, 18, baseY - 34, 7, 3, '#7fae55', undefined, 0, 0.2);
  ctx.restore();
}

function drawFallenLog(ctx: Ctx, w: number, h: number): void {
  const baseY = h - 4;
  ctx.save();
  ctx.globalAlpha = 0.22;
  fillEllipse(ctx, w / 2, baseY - 1, w / 2 - 4, 5, '#000000');
  ctx.restore();
  // Main log cylinder.
  fillRoundedRect(ctx, 5, h - 35, w - 22, 26, 10, (() => {
    const g = ctx.createLinearGradient(0, h - 36, 0, h - 8);
    g.addColorStop(0, '#a36c40');
    g.addColorStop(0.5, '#82512d');
    g.addColorStop(1, '#5f391e');
    return g;
  })(), INK, 2.8);
  // End grain.
  fillEllipse(ctx, w - 18, h - 22, 10, 12.5, '#d6a66d', INK, 2.6);
  fillEllipse(ctx, w - 18, h - 22, 6, 8, '#b9854f', undefined, 0, 0);
  ctx.strokeStyle = '#8f6238';
  ctx.lineWidth = 1.3;
  ellipsePath(ctx, w - 18, h - 22, 3.2, 4.5, 0);
  ctx.stroke();
  // Bark lines.
  ctx.strokeStyle = 'rgba(45, 26, 14, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(16, h - 28);
  ctx.quadraticCurveTo(34, h - 26, 54, h - 29);
  ctx.moveTo(22, h - 17);
  ctx.quadraticCurveTo(42, h - 15, 64, h - 18);
  ctx.stroke();
  // Moss.
  fillEllipse(ctx, 34, h - 34, 18, 4.2, '#6c9b4e', undefined, 0, -0.05);
  fillEllipse(ctx, 48, h - 33, 9, 3.2, '#84b65d', undefined, 0, 0.1);
  // Sprout.
  ctx.strokeStyle = '#3f8a44';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, h - 35);
  ctx.quadraticCurveTo(24, h - 42, 20, h - 41);
  ctx.moveTo(28, h - 35);
  ctx.quadraticCurveTo(32, h - 43, 36, h - 42);
  ctx.stroke();
}

function drawStump(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const baseY = h - 4;
  ctx.save();
  ctx.globalAlpha = 0.22;
  fillEllipse(ctx, cx, baseY, 21, 5, '#000');
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx - 17, baseY - 2);
  ctx.quadraticCurveTo(cx - 20, baseY - 16, cx - 15, baseY - 26);
  ctx.lineTo(cx + 15, baseY - 26);
  ctx.quadraticCurveTo(cx + 20, baseY - 16, cx + 17, baseY - 2);
  ctx.closePath();
  fillPath(ctx, '#7d502e', INK, 2.8);
  // Roots.
  fillEllipse(ctx, cx - 19, baseY - 4, 8, 4.5, '#6e4528', INK, 2.2, 0.2);
  fillEllipse(ctx, cx + 19, baseY - 4, 8, 4.5, '#6e4528', INK, 2.2, -0.2);
  // Top cut.
  fillEllipse(ctx, cx, baseY - 27, 16, 6.8, '#e2b57d', INK, 2.6);
  ctx.strokeStyle = '#b68451';
  ctx.lineWidth = 1.3;
  ellipsePath(ctx, cx, baseY - 27, 10, 4.2, 0);
  ctx.stroke();
  ellipsePath(ctx, cx, baseY - 27, 5, 2.2, 0);
  ctx.stroke();
  ctx.save();
  ctx.globalAlpha = 0.7;
  fillEllipse(ctx, cx - 11, baseY - 13, 5, 2.6, '#78a555', undefined, 0, 0.3);
  ctx.restore();
}

function drawSign(ctx: Ctx, w: number, h: number, deer: boolean): void {
  // Post.
  fillRoundedRect(ctx, w / 2 - 4, 38, 8, h - 42, 3, '#76502f', INK, 2.6);
  ctx.save();
  ctx.globalAlpha = 0.35;
  fillRoundedRect(ctx, w / 2 + 0.5, 44, 2.5, h - 52, 1.2, '#d2a36f');
  ctx.restore();
  const cx = w / 2;
  const cy = 31;
  const half = 29;
  // Diamond board.
  polygonPath(ctx, [
    [cx, cy - half],
    [cx + half, cy],
    [cx, cy + half],
    [cx - half, cy],
  ]);
  fillPath(ctx, '#f4c430', INK, 3.2);
  polygonPath(ctx, [
    [cx, cy - half + 5],
    [cx + half - 5, cy],
    [cx, cy + half - 5],
    [cx - half + 5, cy],
  ]);
  ctx.strokeStyle = '#1d1a12';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (deer) {
    // Silhouette of a leaping deer.
    ctx.fillStyle = '#1d1a12';
    ctx.beginPath();
    ctx.ellipse(cx - 1, cy + 3, 10, 4.6, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 9, cy - 4, 4.2, 3.4, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#1d1a12';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy + 7);
    ctx.lineTo(cx - 13, cy + 14);
    ctx.moveTo(cx + 2, cy + 7);
    ctx.lineTo(cx + 7, cy + 15);
    ctx.moveTo(cx + 3, cy + 8);
    ctx.lineTo(cx - 3, cy + 15);
    ctx.moveTo(cx - 7, cy + 6);
    ctx.lineTo(cx - 15, cy + 8);
    // Antlers.
    ctx.moveTo(cx + 9, cy - 7);
    ctx.lineTo(cx + 7, cy - 14);
    ctx.moveTo(cx + 8, cy - 11);
    ctx.lineTo(cx + 12, cy - 15);
    ctx.moveTo(cx + 11, cy - 6);
    ctx.lineTo(cx + 15, cy - 11);
    ctx.stroke();
  } else {
    // Winding road arrow.
    ctx.strokeStyle = '#1d1a12';
    ctx.lineWidth = 5.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy + 15);
    ctx.bezierCurveTo(cx - 15, cy + 2, cx + 16, cy + 2, cx + 3, cy - 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 9);
    ctx.lineTo(cx + 3, cy - 14);
    ctx.lineTo(cx + 9, cy - 5);
    ctx.stroke();
  }
}

function drawStand(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const baseY = h - 3;
  // Four legs.
  fillRoundedRect(ctx, cx - 25, 36, 8, baseY - 36, 2, '#7a5333', INK, 2.6);
  fillRoundedRect(ctx, cx + 17, 36, 8, baseY - 36, 2, '#6e4a2c', INK, 2.6);
  // Ladder rungs.
  ctx.strokeStyle = '#c79558';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const y = 52 + i * 10;
    ctx.beginPath();
    ctx.moveTo(cx - 8, y);
    ctx.lineTo(cx + 8, y);
    ctx.stroke();
  }
  // Platform.
  fillRoundedRect(ctx, cx - 31, 27, 62, 11, 3, '#a06d3e', INK, 2.8);
  ctx.strokeStyle = 'rgba(45,26,14,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 22, 28);
  ctx.lineTo(cx - 22, 37);
  ctx.moveTo(cx - 4, 28);
  ctx.lineTo(cx - 4, 37);
  ctx.moveTo(cx + 14, 28);
  ctx.lineTo(cx + 14, 37);
  ctx.stroke();
  // Railing.
  fillRoundedRect(ctx, cx - 29, 20, 58, 5, 2, '#b9854f', INK, 2.2);
  fillRoundedRect(ctx, cx - 22, 4, 5, 22, 2, '#7a5333', INK, 2.2);
  fillRoundedRect(ctx, cx + 17, 4, 5, 22, 2, '#7a5333', INK, 2.2);
  // Roof.
  ctx.beginPath();
  ctx.moveTo(cx - 35, 15);
  ctx.lineTo(cx, 1);
  ctx.lineTo(cx + 35, 15);
  ctx.lineTo(cx + 30, 20);
  ctx.lineTo(cx - 30, 20);
  ctx.closePath();
  fillPath(ctx, '#4f7f63', INK, 2.8);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 21, 12);
  ctx.lineTo(cx, 5);
  ctx.lineTo(cx + 16, 11);
  ctx.stroke();
  // Small pennant.
  polygonPath(ctx, [
    [cx + 22, 4],
    [cx + 36, 8],
    [cx + 22, 13],
  ]);
  fillPath(ctx, '#e36a3d', INK, 2);
}

function drawFence(ctx: Ctx, w: number, h: number): void {
  const baseY = h - 4;
  for (const x of [10, w - 18]) {
    fillRoundedRect(ctx, x, 5, 8, baseY - 5, 2.5, '#9a6a3e', INK, 2.4);
    polygonPath(ctx, [[x, 5], [x + 4, 0], [x + 8, 5]]);
    fillPath(ctx, '#b78454', INK, 2.2);
  }
  for (const y of [baseY - 26, baseY - 12]) {
    fillRoundedRect(ctx, 2, y, w - 4, 8, 3, '#b07c49', INK, 2.4);
    ctx.save();
    ctx.globalAlpha = 0.3;
    fillRoundedRect(ctx, 6, y + 1.5, w - 12, 2, 1, '#f0cfa3');
    ctx.restore();
  }
}

function drawReeds(ctx: Ctx, w: number, h: number): void {
  const baseY = h - 2;
  const stems: Array<[number, number, number]> = [
    [w * 0.28, h * 0.2, -4],
    [w * 0.48, h * 0.06, 1],
    [w * 0.66, h * 0.3, 5],
    [w * 0.8, h * 0.44, 3],
  ];
  stems.forEach(([x, topY, bend], i) => {
    lineStroke(ctx, [[x, baseY], [x + bend * 0.4, (baseY + topY) / 2], [x + bend, topY]], i === 1 ? '#3f8442' : '#57954a', 2.6, INK, 4.6);
    if (i < 3) {
      fillRoundedRect(ctx, x + bend - 3, topY - 2, 6, 16, 3, '#7b4a2b', INK, 2);
    }
  });
  ctx.strokeStyle = '#3f8442';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.28, baseY - 12);
  ctx.quadraticCurveTo(w * 0.12, baseY - 22, w * 0.08, baseY - 38);
  ctx.moveTo(w * 0.66, baseY - 14);
  ctx.quadraticCurveTo(w * 0.86, baseY - 22, w * 0.92, baseY - 36);
  ctx.stroke();
}

function drawLilypad(ctx: Ctx, w: number, h: number, flower: boolean): void {
  const cx = w / 2;
  const cy = h * 0.62;
  // Ripple.
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#a9e2ee';
  ctx.lineWidth = 1.6;
  ellipsePath(ctx, cx, cy + 3, w * 0.4, h * 0.28, 0);
  ctx.stroke();
  ctx.restore();
  // Pad with a notch.
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, w * 0.34, 0.3, Math.PI * 2 - 0.2);
  ctx.closePath();
  ctx.save();
  ctx.scale(1, 0.58);
  ctx.restore();
  // Draw as a squashed oval using ellipse path then cut with background-less notch.
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.35, h * 0.27, 0, 0.25, Math.PI * 2 - 0.12);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  const gradient = ctx.createLinearGradient(cx - 20, cy - 8, cx + 20, cy + 10);
  gradient.addColorStop(0, '#6fbb59');
  gradient.addColorStop(1, '#3f8b45');
  fillPath(ctx, gradient, INK, 2.2);
  ctx.strokeStyle = 'rgba(30, 80, 40, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 3, cy);
  ctx.lineTo(cx - 13, cy - 5);
  ctx.moveTo(cx - 3, cy);
  ctx.lineTo(cx - 12, cy + 5);
  ctx.moveTo(cx - 2, cy);
  ctx.lineTo(cx + 9, cy - 6);
  ctx.stroke();
  if (flower) {
    const fx = cx + 4;
    const fy = cy - 5;
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI * 2) / 6;
      fillEllipse(ctx, fx + Math.cos(angle) * 5, fy + Math.sin(angle) * 3.4, 4.2, 2.6, '#ffd5e2', INK, 1.3, angle);
    }
    fillCircle(ctx, fx, fy, 2.4, '#ffd35a', INK, 1.1);
  }
}

function drawBunny(ctx: Ctx, w: number, h: number): void {
  const baseY = h - 4;
  ctx.save();
  ctx.globalAlpha = 0.2;
  fillEllipse(ctx, w / 2, baseY, 16, 3.5, '#000');
  ctx.restore();
  // Body and head.
  fillEllipse(ctx, w * 0.42, baseY - 11, 13, 10, '#d8d6d2', INK, 2.4, -0.1);
  fillEllipse(ctx, w * 0.5, baseY - 14, 8, 7.5, '#f4f2ef', undefined, 0);
  fillEllipse(ctx, w * 0.66, baseY - 20, 9, 8, '#e7e5e1', INK, 2.4);
  // Ears.
  fillEllipse(ctx, w * 0.62, baseY - 34, 3.6, 10, '#e7e5e1', INK, 2.2, -0.1);
  fillEllipse(ctx, w * 0.7, baseY - 33, 3.6, 10, '#d5d3cf', INK, 2.2, 0.16);
  fillEllipse(ctx, w * 0.625, baseY - 34, 1.7, 6.5, '#f2b8c0', undefined, 0, -0.1);
  fillEllipse(ctx, w * 0.695, baseY - 33, 1.7, 6.5, '#f2b8c0', undefined, 0, 0.16);
  // Face and tail.
  fillCircle(ctx, w * 0.7, baseY - 22, 1.6, INK);
  fillCircle(ctx, w * 0.755, baseY - 19, 1.3, '#e78f9c');
  fillCircle(ctx, w * 0.22, baseY - 13, 4.2, '#ffffff', INK, 2);
  // Feet.
  fillEllipse(ctx, w * 0.48, baseY - 2.5, 6.5, 3, '#f4f2ef', INK, 2);
}

function drawButterfly(ctx: Ctx, w: number, h: number, color: string, color2: string): void {
  const cx = w / 2;
  const cy = h / 2;
  // Upper wings.
  fillEllipse(ctx, cx - 7, cy - 5, 8, 6, color, INK, 2, -0.4);
  fillEllipse(ctx, cx + 7, cy - 5, 8, 6, color, INK, 2, 0.4);
  // Lower wings.
  fillEllipse(ctx, cx - 5, cy + 4, 5.5, 4.2, color2, INK, 1.8, 0.3);
  fillEllipse(ctx, cx + 5, cy + 4, 5.5, 4.2, color2, INK, 1.8, -0.3);
  fillCircle(ctx, cx - 8, cy - 5, 2, '#fff3c4');
  fillCircle(ctx, cx + 8, cy - 5, 2, '#fff3c4');
  // Body and antennae.
  fillEllipse(ctx, cx, cy + 1, 1.9, 7, '#3a2a22', INK, 1.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx - 1, cy - 5);
  ctx.quadraticCurveTo(cx - 5, cy - 11, cx - 7, cy - 10);
  ctx.moveTo(cx + 1, cy - 5);
  ctx.quadraticCurveTo(cx + 5, cy - 11, cx + 7, cy - 10);
  ctx.stroke();
}

function drawBird(ctx: Ctx, w: number, h: number): void {
  const baseY = h - 5;
  fillRoundedRect(ctx, w * 0.48, baseY - 12, 3, 10, 1.4, '#5a4632', INK, 1.5);
  fillEllipse(ctx, w * 0.52, baseY - 19, 10, 8, '#4c8fd0', INK, 2.2, -0.15);
  fillCircle(ctx, w * 0.64, baseY - 25, 6.2, '#5da3e2', INK, 2.2);
  fillEllipse(ctx, w * 0.43, baseY - 20, 7, 4, '#3473b3', INK, 2, 0.35);
  fillEllipse(ctx, w * 0.6, baseY - 16, 5.5, 4.5, '#f2a54a', INK, 1.8, -0.1);
  polygonPath(ctx, [[w * 0.69, baseY - 26], [w * 0.79, baseY - 23.5], [w * 0.69, baseY - 21.5]]);
  fillPath(ctx, '#f0b53d', INK, 1.7);
  fillCircle(ctx, w * 0.66, baseY - 27, 1.5, INK);
  fillCircle(ctx, w * 0.655, baseY - 27.5, 0.5, '#ffffff');
}

// ------------------------------------------------------------------ hazards

function drawAcorn(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  // Ground shadow / glow.
  ctx.save();
  ctx.globalAlpha = 0.28;
  fillEllipse(ctx, cx, h - 6, 11, 3.5, '#000');
  ctx.restore();
  // Nut.
  const gradient = ctx.createLinearGradient(cx - 10, 12, cx + 10, h - 6);
  gradient.addColorStop(0, '#d99a55');
  gradient.addColorStop(0.5, '#b06f37');
  gradient.addColorStop(1, '#7c4a25');
  ctx.beginPath();
  ctx.moveTo(cx - 10, 14);
  ctx.quadraticCurveTo(cx - 14, 27, cx - 7, 33);
  ctx.quadraticCurveTo(cx, 38, cx + 7, 33);
  ctx.quadraticCurveTo(cx + 14, 27, cx + 10, 14);
  ctx.closePath();
  fillPath(ctx, gradient, INK, 2.6);
  ctx.save();
  ctx.globalAlpha = 0.55;
  fillEllipse(ctx, cx - 4.5, 24, 2.6, 6, '#ffe3b8', undefined, 0, 0.25);
  ctx.restore();
  // Cap.
  ctx.beginPath();
  ctx.moveTo(cx - 12.5, 15);
  ctx.quadraticCurveTo(cx - 12, 4, cx, 4);
  ctx.quadraticCurveTo(cx + 12, 4, cx + 12.5, 15);
  ctx.quadraticCurveTo(cx, 20, cx - 12.5, 15);
  ctx.closePath();
  fillPath(ctx, '#8d5a2a', INK, 2.6);
  ctx.strokeStyle = 'rgba(45, 24, 10, 0.5)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx - 9, 9);
  ctx.lineTo(cx - 7, 15);
  ctx.moveTo(cx - 3, 6);
  ctx.lineTo(cx - 2, 16);
  ctx.moveTo(cx + 3, 6);
  ctx.lineTo(cx + 2, 16);
  ctx.moveTo(cx + 9, 9);
  ctx.lineTo(cx + 7, 15);
  ctx.stroke();
  // Stem and leaf.
  lineStroke(ctx, [[cx, 4], [cx + 2, 1.5]], '#6d4524', 2.6, INK, 4.4);
  fillEllipse(ctx, cx + 10, 5, 5.5, 2.6, '#6da54d', INK, 1.6, -0.45);
}

function drawTrap(ctx: Ctx, w: number, h: number, sprung: boolean): void {
  const cx = w / 2;
  const cy = h * 0.56;
  ctx.save();
  ctx.globalAlpha = 0.2;
  fillEllipse(ctx, cx, h - 5, 27, 5, '#000');
  ctx.restore();
  // Base chain/plate.
  fillRoundedRect(ctx, cx - 21, cy + 3, 42, 9, 4, '#5d6068', INK, 2.4);
  // Jaws.
  if (sprung) {
    fillEllipse(ctx, cx, cy, 25, 8, '#a4aab5', INK, 2.6);
    fillEllipse(ctx, cx, cy, 19, 5, '#6f747e', INK, 1.8);
    // Teeth.
    for (let i = -3; i <= 3; i++) {
      fillCircle(ctx, cx + i * 5.5, cy - 3, 1.7, '#e6e9ee', INK, 1);
    }
  } else {
    // Open jaws like a metal flower.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 25, 14, side * 0.28, side > 0 ? Math.PI : 0, side > 0 ? Math.PI * 2 : Math.PI, side < 0);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8.2;
      ctx.stroke();
      ctx.strokeStyle = '#a4aab5';
      ctx.lineWidth = 4.6;
      ctx.stroke();
    }
    for (let i = -3; i <= 3; i++) {
      const offset = i * 5.8;
      const toothY = cy - 7 + Math.abs(i) * 1.3;
      polygonPath(ctx, [[cx + offset - 2.3, toothY], [cx + offset, toothY - 5], [cx + offset + 2.3, toothY]]);
      fillPath(ctx, '#e6e9ee', INK, 1.2);
    }
    fillEllipse(ctx, cx, cy + 3, 9, 4.5, '#c58f3f', INK, 2);
    ctx.strokeStyle = '#7a5b25';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy + 3);
    ctx.lineTo(cx + 5, cy + 3);
    ctx.stroke();
  }
}

function drawRiverLog(ctx: Ctx, w: number, h: number, variant: number): void {
  const baseY = h - 12;
  // Water wake under the log.
  ctx.save();
  ctx.globalAlpha = 0.65;
  fillEllipse(ctx, w / 2, baseY + 7, w * 0.43, 7, '#b8ecf3');
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = '#e5fbff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(w / 2, baseY + 8, w * 0.47, 9, 0, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.restore();
  const top = baseY - 19;
  const gradient = ctx.createLinearGradient(0, top - 12, 0, top + 38);
  gradient.addColorStop(0, variant === 1 ? '#b47f52' : '#a46e41');
  gradient.addColorStop(0.5, variant === 2 ? '#7a4e2f' : '#84542f');
  gradient.addColorStop(1, '#57351d');
  ctx.beginPath();
  ctx.moveTo(15, top + 2);
  ctx.quadraticCurveTo(w / 2, top - 7, w - 15, top + 2);
  ctx.lineTo(w - 15, top + 34);
  ctx.quadraticCurveTo(w / 2, top + 43, 15, top + 34);
  ctx.closePath();
  fillPath(ctx, gradient, INK, 3.2);
  // End grain.
  fillEllipse(ctx, w - 16, top + 18, 10, 16, '#d7a76e', INK, 2.8);
  ctx.strokeStyle = '#a57647';
  ctx.lineWidth = 1.4;
  ellipsePath(ctx, w - 16, top + 18, 6, 10.5, 0);
  ctx.stroke();
  // Bark streaks.
  ctx.strokeStyle = 'rgba(48, 28, 15, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(30, top + 10);
  ctx.quadraticCurveTo(70, top + 6, 112, top + 11);
  ctx.moveTo(42, top + 25);
  ctx.quadraticCurveTo(94, top + 22, 142, top + 27);
  ctx.moveTo(64, top + 34);
  ctx.quadraticCurveTo(108, top + 32, 152, top + 35);
  ctx.stroke();
  // Mossy patches.
  fillEllipse(ctx, w * (0.32 + variant * 0.05), top + 3, 28, 5.2, '#74a858', undefined, 0, -0.02);
  fillEllipse(ctx, w * 0.58, top + 2, 16, 4, '#8fc26a', undefined, 0, 0.04);
  // Branch stub.
  ctx.beginPath();
  ctx.moveTo(w * 0.28, top + 1);
  ctx.lineTo(w * 0.25, top - 10);
  ctx.lineTo(w * 0.3, top - 11);
  ctx.lineTo(w * 0.32, top + 1);
  ctx.closePath();
  fillPath(ctx, '#79502f', INK, 2.4);
}

function drawRiverRock(ctx: Ctx, w: number, h: number, variant: number): void {
  const baseY = h - 7;
  ctx.save();
  ctx.globalAlpha = 0.68;
  fillEllipse(ctx, w / 2, baseY + 1, w * 0.43, 6, '#b8ecf3');
  ctx.strokeStyle = '#e5fbff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(w / 2, baseY + 2, w * 0.46, 7, 0, 0.1, Math.PI - 0.1);
  ctx.stroke();
  ctx.restore();
  const pts: Array<[number, number]> = [
    [10, baseY],
    [6, baseY - 12],
    [20, baseY - 26 - variant * 2],
    [42, baseY - 34],
    [64, baseY - 28],
    [81, baseY - 14],
    [80, baseY],
  ];
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  const gradient = ctx.createLinearGradient(0, 6, 0, baseY);
  gradient.addColorStop(0, '#c1c5cb');
  gradient.addColorStop(0.5, '#8d939c');
  gradient.addColorStop(1, '#626872');
  fillPath(ctx, gradient, INK, 3);
  ctx.save();
  ctx.globalAlpha = 0.42;
  polygonPath(ctx, [[22, baseY - 24], [42, baseY - 31], [58, baseY - 26], [38, baseY - 18]]);
  ctx.fillStyle = '#f1f3f6';
  ctx.fill();
  ctx.restore();
  // Mossy top.
  fillEllipse(ctx, 38, baseY - 30, 18, 5.2, '#77a957', undefined, 0, -0.05);
  fillEllipse(ctx, 58, baseY - 24, 10, 4, '#8cbe65', undefined, 0, 0.3);
  // Small flower accent.
  if (variant === 1) {
    fillCircle(ctx, 30, baseY - 33, 2.6, '#ffe27a', INK, 1.2);
  }
}

// ------------------------------------------------------------------ hunters, bullets, particles

function drawHunter(ctx: Ctx, w: number, h: number, type: 'rookie' | 'experienced' | 'sniper', aiming: boolean): void {
  const cx = 31;
  const baseY = h - 4;
  ctx.save();
  ctx.globalAlpha = 0.24;
  fillEllipse(ctx, cx, baseY, 22, 5.5, '#000');
  ctx.restore();

  const skin = '#e8b68f';
  const skinShade = '#c88f68';
  const jacket = type === 'rookie' ? '#c95f3a' : type === 'experienced' ? '#5c6c3e' : '#4a5a3f';
  const jacketDark = darken(jacket, 0.3);
  const jacketLight = lighten(jacket, 0.2);
  const pants = '#4d463d';

  // Legs.
  fillRoundedRect(ctx, cx - 14, baseY - 26, 11, 25, 4, pants, INK, 2.4);
  fillRoundedRect(ctx, cx + 3, baseY - 26, 11, 25, 4, darken(pants, 0.15), INK, 2.4);
  fillEllipse(ctx, cx - 8, baseY - 2, 8, 4, '#3b2c20', INK, 2.2);
  fillEllipse(ctx, cx + 9, baseY - 2, 8, 4, '#3b2c20', INK, 2.2);

  // Torso.
  fillRoundedRect(ctx, cx - 18, 39, 36, 29, 11, jacket, INK, 2.8);
  if (type === 'rookie') {
    // Hi-vis vest panels.
    ctx.save();
    ctx.globalAlpha = 0.9;
    fillRoundedRect(ctx, cx - 12, 44, 8, 17, 3, '#ffd54d', INK, 1.6);
    fillRoundedRect(ctx, cx + 4, 44, 8, 17, 3, '#ffd54d', INK, 1.6);
    ctx.restore();
  } else {
    // Camo patches.
    ctx.save();
    ctx.globalAlpha = 0.65;
    fillEllipse(ctx, cx - 9, 50, 7, 4.5, jacketDark, undefined, 0, 0.4);
    fillEllipse(ctx, cx + 8, 58, 7, 4, jacketLight, undefined, 0, -0.3);
    fillEllipse(ctx, cx - 3, 61, 6, 3.5, jacketDark, undefined, 0, 0.1);
    ctx.restore();
  }
  // Belt.
  fillRoundedRect(ctx, cx - 17, 64, 34, 5, 2, '#3e2c1f', INK, 1.8);
  fillRoundedRect(ctx, cx - 3, 63.5, 7, 6, 1.5, '#e5b744', INK, 1.4);

  // Head.
  fillCircle(ctx, cx + 1, 28, 12.5, skin, INK, 2.8);
  // Neck.
  fillRoundedRect(ctx, cx - 4, 36, 10, 8, 3, skinShade, INK, 2);

  // Hats / hoods.
  if (type === 'rookie') {
    // Orange beanie with a pom-pom.
    ctx.beginPath();
    ctx.arc(cx + 1, 25, 13.2, Math.PI, Math.PI * 2);
    ctx.closePath();
    fillPath(ctx, '#ef7a2e', INK, 2.8);
    fillRoundedRect(ctx, cx - 12.5, 22, 27, 5.5, 2.4, '#ffae4a', INK, 2.2);
    fillCircle(ctx, cx + 1, 10.5, 4.4, '#ffe08a', INK, 2.2);
  } else if (type === 'experienced') {
    // Olive cap with brim.
    ctx.beginPath();
    ctx.arc(cx + 1, 23, 13, Math.PI, Math.PI * 2);
    ctx.closePath();
    fillPath(ctx, '#7a6b3f', INK, 2.8);
    fillRoundedRect(ctx, cx - 12, 20.5, 26, 4.5, 2.2, '#96855a', INK, 2);
    fillRoundedRect(ctx, cx + 2, 21, 18, 5.5, 2.6, '#655831', INK, 2.2);
    // Beard.
    ctx.save();
    ctx.globalAlpha = 0.9;
    fillEllipse(ctx, cx + 5, 36, 8, 4.6, '#77563c', INK, 2);
    ctx.restore();
  } else {
    // Ghillie hood with leaf tufts.
    fillCircle(ctx, cx + 1, 26, 14.5, '#566a47', INK, 2.8);
    for (const [dx, dy, rot] of [[-10, 14, -0.6], [4, 9, 0.2], [12, 14, 0.6], [-12, 26, -0.9], [13, 28, 0.8]] as Array<[number, number, number]>) {
      fillEllipse(ctx, cx + dx, dy, 6.5, 3, '#748c5c', INK, 1.7, rot);
    }
    fillRoundedRect(ctx, cx - 7, 24, 22, 8, 4, '#3f5036', INK, 2.2);
  }

  // Face: eyes and expression.
  ctx.fillStyle = INK;
  if (aiming) {
    fillRoundedRect(ctx, cx + 3, 29, 7, 2.4, 1.2, INK);
    fillRoundedRect(ctx, cx + 2.5, 29, 1.8, 4, 0.8, INK);
  } else {
    fillCircle(ctx, cx + 4, 29.5, 1.8, INK);
    fillCircle(ctx, cx + 11, 29.5, 1.8, INK);
    fillCircle(ctx, cx + 4.6, 29, 0.6, '#ffffff');
    fillCircle(ctx, cx + 11.6, 29, 0.6, '#ffffff');
    // Eyebrows.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    if (type === 'rookie') {
      ctx.moveTo(cx + 1.5, 25.5);
      ctx.lineTo(cx + 6, 24);
      ctx.moveTo(cx + 9.5, 24);
      ctx.lineTo(cx + 13.5, 25.5);
    } else {
      ctx.moveTo(cx + 1.5, 26);
      ctx.lineTo(cx + 6.5, 27);
      ctx.moveTo(cx + 9.5, 27);
      ctx.lineTo(cx + 13.5, 26);
    }
    ctx.stroke();
  }
  // Mouth.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  if (type === 'rookie') {
    ellipsePath(ctx, cx + 8, 35, 2.5, 2.2, 0);
    ctx.stroke();
  } else {
    ctx.moveTo(cx + 5, 35.5);
    ctx.lineTo(cx + 11, 35.5);
    ctx.stroke();
  }
  // Nose.
  fillEllipse(ctx, cx + 8.6, 32, 2.2, 1.8, skinShade);

  // Rifle.
  ctx.save();
  ctx.translate(cx, 52);
  if (aiming) {
    ctx.rotate(-0.12);
    // Stock.
    fillRoundedRect(ctx, -22, -5, 16, 9, 3, '#7a4e2c', INK, 2.2);
    // Barrel.
    fillRoundedRect(ctx, -8, -3, 44, 5, 2.2, '#3c3f47', INK, 2);
    // Scope for the sniper and experienced hunter.
    if (type !== 'rookie') {
      fillRoundedRect(ctx, 3, -9, 18, 5.5, 2.5, '#2b2e35', INK, 1.8);
      fillCircle(ctx, 20, -6.3, 2.4, '#8fd8ff', INK, 1.2);
    }
    // Hands.
    fillCircle(ctx, 4, 1, 4.6, skin, INK, 2);
    fillCircle(ctx, 21, 1, 4.6, skin, INK, 2);
  } else {
    ctx.rotate(0.72);
    fillRoundedRect(ctx, -22, -5, 16, 9, 3, '#7a4e2c', INK, 2.2);
    fillRoundedRect(ctx, -8, -3, 42, 5, 2.2, '#3c3f47', INK, 2);
    if (type !== 'rookie') {
      fillRoundedRect(ctx, 2, -9, 16, 5.5, 2.5, '#2b2e35', INK, 1.8);
    }
    fillCircle(ctx, 2, 1, 4.6, skin, INK, 2);
    fillCircle(ctx, 18, 1, 4.6, skin, INK, 2);
  }
  ctx.restore();
}

function drawBullet(ctx: Ctx, w: number, h: number): void {
  const cy = h / 2;
  // Tail glow.
  const gradient = ctx.createLinearGradient(0, cy, w, cy);
  gradient.addColorStop(0, 'rgba(255, 140, 40, 0)');
  gradient.addColorStop(0.55, 'rgba(255, 160, 50, 0.75)');
  gradient.addColorStop(1, 'rgba(255, 232, 150, 1)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, cy - 2.4);
  ctx.quadraticCurveTo(w * 0.55, cy - 5.2, w, cy - 3.6);
  ctx.lineTo(w, cy + 3.6);
  ctx.quadraticCurveTo(w * 0.55, cy + 5.2, 0, cy + 2.4);
  ctx.closePath();
  ctx.fill();
  // Hot core.
  fillRoundedRect(ctx, w * 0.58, cy - 3.6, w * 0.38, 7.2, 3.6, '#fff2b0', '#9a4a12', 1.4);
  fillCircle(ctx, w * 0.89, cy, 2.2, '#ffffff');
  ctx.save();
  ctx.globalAlpha = 0.46;
  fillEllipse(ctx, w * 0.84, cy, 9, 5, '#ffd45e');
  ctx.restore();
}

function drawMuzzle(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const gradient = ctx.createRadialGradient(cx, cy, 1, cx, cy, 20);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.4, 'rgba(255,238,140,0.95)');
  gradient.addColorStop(1, 'rgba(255,150,40,0)');
  fillCircle(ctx, cx, cy, 21, gradient);
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const radius = i % 2 === 0 ? 21 : 8;
    const angle = (i * Math.PI) / 8;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  fillPath(ctx, '#ffe37a', 'rgba(255, 150, 40, 0.6)', 1.5);
  fillCircle(ctx, cx, cy, 6.5, '#ffffff');
}

export const PARTICLE_KEYS = ['p_dot', 'p_star', 'p_leaf', 'p_splash', 'p_ring', 'shadow'] as const;

function drawParticlesAndShadow(specs: ArtSpec[]): void {
  specs.push({
    key: 'p_dot',
    w: 16,
    h: 16,
    draw: (ctx) => {
      const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      fillCircle(ctx, 8, 8, 8, g);
    },
  });
  specs.push({
    key: 'p_star',
    w: 24,
    h: 24,
    draw: (ctx) => {
      starPath(ctx, 12, 12, 11, 4.8, 5);
      fillPath(ctx, '#ffffff', 'rgba(36,23,15,0.55)', 1.2);
      fillCircle(ctx, 10.5, 10.5, 2, 'rgba(255,255,255,0.7)');
    },
  });
  specs.push({
    key: 'p_leaf',
    w: 20,
    h: 20,
    draw: (ctx) => {
      ctx.beginPath();
      ctx.moveTo(2, 10);
      ctx.quadraticCurveTo(9, 0, 18, 10);
      ctx.quadraticCurveTo(9, 20, 2, 10);
      ctx.closePath();
      fillPath(ctx, '#ffffff', 'rgba(36,23,15,0.45)', 1.2);
      ctx.strokeStyle = 'rgba(36,23,15,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(4, 10);
      ctx.lineTo(16, 10);
      ctx.stroke();
    },
  });
  specs.push({
    key: 'p_splash',
    w: 16,
    h: 16,
    draw: (ctx) => {
      ctx.beginPath();
      ctx.moveTo(8, 1);
      ctx.quadraticCurveTo(14, 10, 8, 15);
      ctx.quadraticCurveTo(2, 10, 8, 1);
      ctx.closePath();
      fillPath(ctx, '#ffffff', 'rgba(255,255,255,0.5)', 0.8);
    },
  });
  specs.push({
    key: 'p_ring',
    w: 36,
    h: 36,
    draw: (ctx) => {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      circlePath(ctx, 18, 18, 14);
      ctx.stroke();
    },
  });
  specs.push({
    key: 'shadow',
    w: 72,
    h: 30,
    draw: (ctx) => {
      const g = ctx.createRadialGradient(36, 15, 2, 36, 15, 34);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.3)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.scale(1, 30 / 72);
      fillCircle(ctx, 36, 36, 35, g);
      ctx.restore();
    },
  });
}

// ------------------------------------------------------------------ registry

export function worldArtSpecs(): ArtSpec[] {
  const specs: ArtSpec[] = [];

  const tileKinds: TileKind[] = ['rest', 'meadow', 'forest', 'hunting', 'road', 'water'];
  tileKinds.forEach((kind, index) => {
    specs.push({ key: `tile_${kind}`, w: 96, h: 96, draw: (ctx) => drawTile(ctx, kind, 1000 + index * 97) });
  });

  // Trees.
  specs.push({ key: 'tree_pine', w: 104, h: 132, draw: (ctx, w, h) => drawPine(ctx, w, h, false) });
  specs.push({ key: 'tree_pine_snow', w: 104, h: 132, draw: (ctx, w, h) => drawPine(ctx, w, h, true) });
  specs.push({
    key: 'tree_oak_green',
    w: 112,
    h: 132,
    draw: (ctx, w, h) => drawOak(ctx, w, h, ['#25603c', '#2f7746', '#409552', '#79bd69']),
  });
  specs.push({
    key: 'tree_oak_gold',
    w: 112,
    h: 132,
    draw: (ctx, w, h) => drawOak(ctx, w, h, ['#9b641c', '#c18725', '#dda93b', '#f6d46e']),
  });
  specs.push({
    key: 'tree_oak_rust',
    w: 112,
    h: 132,
    draw: (ctx, w, h) => drawOak(ctx, w, h, ['#873e20', '#ae5228', '#cf6c34', '#efa05a']),
  });

  specs.push({ key: 'bush', w: 64, h: 50, draw: (ctx, w, h) => drawBush(ctx, w, h, false) });
  specs.push({ key: 'bush_berry', w: 64, h: 50, draw: (ctx, w, h) => drawBush(ctx, w, h, true) });
  specs.push({ key: 'thicket', w: 68, h: 54, draw: (ctx, w, h) => drawThicket(ctx, w, h) });

  specs.push({ key: 'fern', w: 56, h: 42, draw: (ctx, w, h) => drawFern(ctx, w, h) });
  specs.push({ key: 'tall_grass', w: 44, h: 50, draw: (ctx, w, h) => drawGrass(ctx, w, h, true) });
  specs.push({ key: 'grass_tuft', w: 36, h: 30, draw: (ctx, w, h) => drawGrass(ctx, w, h, false) });
  specs.push({ key: 'clover', w: 34, h: 28, draw: (ctx, w, h) => drawFlower(ctx, w, h, '#f6f8ee', '#f0cb4b') });
  specs.push({ key: 'mushroom', w: 36, h: 34, draw: (ctx, w, h) => drawMushroom(ctx, w, h) });
  specs.push({ key: 'flowers_white', w: 36, h: 36, draw: (ctx, w, h) => drawFlower(ctx, w, h, '#fffdf2', '#f4c542') });
  specs.push({ key: 'flowers_yellow', w: 36, h: 36, draw: (ctx, w, h) => drawFlower(ctx, w, h, '#ffd84f', '#d98528') });
  specs.push({ key: 'flowers_purple', w: 36, h: 36, draw: (ctx, w, h) => drawFlower(ctx, w, h, '#b892f0', '#ffe071') });

  specs.push({ key: 'rock_large', w: 72, h: 50, draw: (ctx, w, h) => drawRock(ctx, w, h, 41) });
  specs.push({ key: 'log_fallen', w: 88, h: 48, draw: (ctx, w, h) => drawFallenLog(ctx, w, h) });
  specs.push({ key: 'stump', w: 50, h: 46, draw: (ctx, w, h) => drawStump(ctx, w, h) });
  specs.push({ key: 'sign_deer', w: 66, h: 86, draw: (ctx, w, h) => drawSign(ctx, w, h, true) });
  specs.push({ key: 'sign_curve', w: 66, h: 86, draw: (ctx, w, h) => drawSign(ctx, w, h, false) });
  specs.push({ key: 'stand', w: 76, h: 108, draw: (ctx, w, h) => drawStand(ctx, w, h) });
  specs.push({ key: 'fence', w: 92, h: 42, draw: (ctx, w, h) => drawFence(ctx, w, h) });

  specs.push({ key: 'reeds', w: 44, h: 62, draw: (ctx, w, h) => drawReeds(ctx, w, h) });
  specs.push({ key: 'lilypad', w: 54, h: 32, draw: (ctx, w, h) => drawLilypad(ctx, w, h, false) });
  specs.push({ key: 'lilypad_flower', w: 58, h: 36, draw: (ctx, w, h) => drawLilypad(ctx, w, h, true) });
  specs.push({ key: 'bunny', w: 46, h: 46, draw: (ctx, w, h) => drawBunny(ctx, w, h) });
  specs.push({ key: 'butterfly', w: 36, h: 30, draw: (ctx, w, h) => drawButterfly(ctx, w, h, '#ff9b3d', '#ffd15c') });
  specs.push({ key: 'butterfly_blue', w: 36, h: 30, draw: (ctx, w, h) => drawButterfly(ctx, w, h, '#58b4f0', '#a6e2ff') });
  specs.push({ key: 'bird', w: 38, h: 30, draw: (ctx, w, h) => drawBird(ctx, w, h) });

  specs.push({ key: 'acorn', w: 34, h: 40, draw: (ctx, w, h) => drawAcorn(ctx, w, h) });
  specs.push({ key: 'trap', w: 64, h: 38, draw: (ctx, w, h) => drawTrap(ctx, w, h, false) });
  specs.push({ key: 'trap_sprung', w: 64, h: 38, draw: (ctx, w, h) => drawTrap(ctx, w, h, true) });

  for (let i = 1; i <= 3; i++) {
    specs.push({ key: `river_log_${i}`, w: 200, h: 76, draw: (ctx, w, h) => drawRiverLog(ctx, w, h, i) });
    specs.push({ key: `river_rock_${i}`, w: 90, h: 58, draw: (ctx, w, h) => drawRiverRock(ctx, w, h, i) });
  }

  for (const type of ['rookie', 'experienced', 'sniper'] as const) {
    specs.push({ key: `hunter_${type}_idle`, w: 62, h: 78, draw: (ctx, w, h) => drawHunter(ctx, w, h, type, false) });
    specs.push({ key: `hunter_${type}_aim`, w: 62, h: 78, draw: (ctx, w, h) => drawHunter(ctx, w, h, type, true) });
  }
  specs.push({ key: 'bullet', w: 34, h: 14, draw: (ctx, w, h) => drawBullet(ctx, w, h) });
  specs.push({ key: 'muzzle', w: 44, h: 44, draw: (ctx, w, h) => drawMuzzle(ctx, w, h) });

  drawParticlesAndShadow(specs);
  return specs;
}

/** Keys of every non-tile art spec, for the asset manifest script and debugging. */
export function listWorldArtKeys(): string[] {
  return worldArtSpecs().map((spec) => spec.key);
}
