import type { BuckId } from '../achievements';
import {
  INK,
  circlePath,
  ellipsePath,
  fillCircle,
  fillEllipse,
  fillPath,
  fillRoundedRect,
  lineStroke,
  makeArt,
  roundedRectPath,
  type Ctx,
} from './helpers';

export type BuckAnim = 'idle' | 'run' | 'jump' | 'dodge' | 'hit' | 'death' | 'victory';
export type BuckDirection = 'down' | 'up' | 'left' | 'right';

export const BUCK_CANVAS = 88;
export const BUCK_ANIMS: Record<BuckAnim, number> = {
  idle: 2,
  run: 4,
  jump: 1,
  dodge: 2,
  hit: 1,
  death: 1,
  victory: 2,
};

interface SkinPalette {
  body: string;
  bodyDark: string;
  bodyLight: string;
  belly: string;
  accent: string;
  antler: string;
  antlerShade: string;
  hoof: string;
  eye: string;
  nose: string;
  tail: string;
  sunglasses: boolean;
}

export const BUCK_PALETTES: Record<BuckId, SkinPalette> = {
  classic: {
    body: '#bb6c35',
    bodyDark: '#8d4c24',
    bodyLight: '#e2a064',
    belly: '#f7e4c7',
    accent: '#f3a59a',
    antler: '#f3e2c3',
    antlerShade: '#c9aa7c',
    hoof: '#3b291d',
    eye: '#17130f',
    nose: '#2b1d17',
    tail: '#fff7e8',
    sunglasses: false,
  },
  albino: {
    body: '#f3efe8',
    bodyDark: '#c9c1b6',
    bodyLight: '#ffffff',
    belly: '#ffffff',
    accent: '#ffc1cd',
    antler: '#eadcc3',
    antlerShade: '#b8a588',
    hoof: '#8c8279',
    eye: '#b43b4c',
    nose: '#e39aa5',
    tail: '#ffffff',
    sunglasses: false,
  },
  golden: {
    body: '#e2a326',
    bodyDark: '#b27812',
    bodyLight: '#ffd66c',
    belly: '#fff1c3',
    accent: '#ffe6a0',
    antler: '#fff3ca',
    antlerShade: '#d8b365',
    hoof: '#5d4216',
    eye: '#221a10',
    nose: '#5b3b12',
    tail: '#fff7dc',
    sunglasses: false,
  },
  midnight: {
    body: '#364362',
    bodyDark: '#202a44',
    bodyLight: '#677eae',
    belly: '#bcc5dc',
    accent: '#8fd8ff',
    antler: '#d7e5ff',
    antlerShade: '#91a7d4',
    hoof: '#10131d',
    eye: '#7fe4ff',
    nose: '#1b2236',
    tail: '#dfe8ff',
    sunglasses: false,
  },
  sunglasses: {
    body: '#bb6c35',
    bodyDark: '#8d4c24',
    bodyLight: '#e2a064',
    belly: '#f7e4c7',
    accent: '#f3a59a',
    antler: '#f3e2c3',
    antlerShade: '#c9aa7c',
    hoof: '#3b291d',
    eye: '#17130f',
    nose: '#2b1d17',
    tail: '#fff7e8',
    sunglasses: true,
  },
};

interface Pose {
  bob: number;
  swing: number;
  dx: number;
  tucked: boolean;
  face: 'normal' | 'hit' | 'x';
  spin: number;
  legRaise: boolean;
  happy: boolean;
}

function poseFor(anim: BuckAnim, frame: number): Pose {
  const pose: Pose = {
    bob: 0,
    swing: 0,
    dx: 0,
    tucked: false,
    face: 'normal',
    spin: 0,
    legRaise: false,
    happy: false,
  };
  switch (anim) {
    case 'idle':
      pose.bob = frame % 2 === 0 ? 0 : -1.1;
      break;
    case 'run': {
      const bobs = [0, -2.2, -0.4, -1.6];
      const swings = [0, 4, 0, -4];
      pose.bob = bobs[frame % 4];
      pose.swing = swings[frame % 4];
      break;
    }
    case 'jump':
      pose.bob = -4.2;
      pose.tucked = true;
      pose.swing = 0;
      break;
    case 'dodge':
      pose.bob = -2.5;
      pose.tucked = true;
      pose.spin = frame % 2 === 0 ? 0.42 : 1.02;
      break;
    case 'hit':
      pose.dx = 1.6;
      pose.face = 'hit';
      pose.bob = 1;
      break;
    case 'death':
      pose.face = 'x';
      pose.tucked = true;
      pose.spin = 1.35;
      break;
    case 'victory':
      pose.bob = frame % 2 === 0 ? 0 : -2.4;
      pose.legRaise = true;
      pose.happy = true;
      break;
  }
  return pose;
}

function drawAntlerBeam(ctx: Ctx, draw: () => void, color: string): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.4;
  draw();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.9;
  draw();
}

function drawFrontAntlers(ctx: Ctx, p: SkinPalette, bob = 0): void {
  for (const side of [-1, 1]) {
    const ox = 36 + side * 7;
    const oy = 25 + bob;
    // Back beam, slightly darker.
    drawAntlerBeam(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(ox, oy + 1);
        ctx.quadraticCurveTo(ox + side * 7, oy - 7, ox + side * 6, oy - 17);
        ctx.quadraticCurveTo(ox + side * 5, oy - 21, ox + side * 9, oy - 24);
        ctx.moveTo(ox + side * 6, oy - 11);
        ctx.quadraticCurveTo(ox + side * 1, oy - 13, ox - side * 2, oy - 18);
        ctx.stroke();
      },
      p.antlerShade,
    );
    drawAntlerBeam(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(ox + side * 1.5, oy);
        ctx.quadraticCurveTo(ox + side * 8.5, oy - 8, ox + side * 8, oy - 17);
        ctx.quadraticCurveTo(ox + side * 7.5, oy - 20, ox + side * 12, oy - 22);
        ctx.moveTo(ox + side * 8, oy - 12);
        ctx.quadraticCurveTo(ox + side * 15, oy - 11, ox + side * 18, oy - 16);
        ctx.stroke();
      },
      p.antler,
    );
  }
}

function drawLeg(
  ctx: Ctx,
  x: number,
  top: number,
  length: number,
  dx: number,
  fill: string,
  hoof: string,
  outlineWidth = 7.6,
  fillWidth = 4.6,
): void {
  ctx.lineCap = 'round';
  const endX = x + dx;
  const endY = top + length;
  ctx.strokeStyle = INK;
  ctx.lineWidth = outlineWidth;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.strokeStyle = fill;
  ctx.lineWidth = fillWidth;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  fillEllipse(ctx, endX + 0.3, endY + 1.2, 3.5, 2.8, hoof, INK, 1.6);
}

function drawSunglassesFront(ctx: Ctx, bob: number): void {
  fillRoundedRect(ctx, 26.3, 26.5 + bob, 9.6, 6.6, 2.6, '#141820', '#07090c', 1.6);
  fillRoundedRect(ctx, 36.1, 26.5 + bob, 9.6, 6.6, 2.6, '#141820', '#07090c', 1.6);
  ctx.strokeStyle = '#07090c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(35.5, 28.4 + bob);
  ctx.lineTo(36.5, 28.4 + bob);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150, 220, 255, 0.8)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(28.2, 31.2 + bob);
  ctx.lineTo(31.6, 27.6 + bob);
  ctx.moveTo(38, 31.2 + bob);
  ctx.lineTo(41.4, 27.6 + bob);
  ctx.stroke();
}

function drawSunglassesSide(ctx: Ctx, bob: number): void {
  fillRoundedRect(ctx, 51.4, 24.6 + bob, 14.2, 6.4, 2.6, '#141820', '#07090c', 1.6);
  ctx.strokeStyle = '#07090c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(52.2, 26.6 + bob);
  ctx.lineTo(48.8, 25.6 + bob);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150, 220, 255, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(53.6, 29.4 + bob);
  ctx.lineTo(57.2, 25.8 + bob);
  ctx.stroke();
}

function drawEye(ctx: Ctx, x: number, y: number, p: SkinPalette, face: Pose['face']): void {
  if (face === 'x') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 3);
    ctx.lineTo(x + 3, y + 3);
    ctx.moveTo(x + 3, y - 3);
    ctx.lineTo(x - 3, y + 3);
    ctx.stroke();
    return;
  }
  if (face === 'hit') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 2.4);
    ctx.lineTo(x + 2, y);
    ctx.lineTo(x - 3, y + 2.4);
    ctx.stroke();
    return;
  }
  fillCircle(ctx, x, y, 3.5, '#ffffff', INK, 1.7);
  fillCircle(ctx, x + 0.7, y + 0.25, 2.05, p.eye);
  fillCircle(ctx, x - 0.25, y - 0.9, 0.85, '#ffffff');
}

function drawFront(ctx: Ctx, p: SkinPalette, pose: Pose): void {
  const bob = pose.bob;
  const tuckShift = pose.tucked ? -4.5 : 0;
  const legLen = pose.tucked ? 6.5 : 11;

  // Antlers sit behind ears and head.
  drawFrontAntlers(ctx, p, bob + (pose.tucked ? -1 : 0));

  // Far hind legs.
  drawLeg(ctx, 23.5, 51 + bob * 0.4 + tuckShift, legLen - 1, pose.swing * 0.4, p.bodyDark, p.hoof, 7.2, 4.2);
  drawLeg(ctx, 48.5, 51 + bob * 0.4 + tuckShift, legLen - 1, -pose.swing * 0.4, p.bodyDark, p.hoof, 7.2, 4.2);

  // Ears behind head.
  for (const side of [-1, 1]) {
    fillEllipse(ctx, 36 + side * 14.5, 23 + bob, 6.6, 3.9, p.body, INK, 2.2, side * 0.55);
    fillEllipse(ctx, 36 + side * 15.2, 23 + bob, 3.9, 2.1, p.accent, undefined, 0, side * 0.55);
  }

  // Body.
  fillEllipse(ctx, 36, 48 + bob * 0.35, 15.2, 13.2, p.body, INK, 2.7);
  fillEllipse(ctx, 36, 52 + bob * 0.35, 9.2, 7.3, p.belly, undefined, 0);
  // Light patch.
  ctx.save();
  ctx.globalAlpha = 0.5;
  fillEllipse(ctx, 30.2, 42.4 + bob * 0.35, 5.8, 3.1, p.bodyLight, undefined, 0, -0.55);
  ctx.restore();
  fillCircle(ctx, 34, 41 + bob * 0.35, 1.15, p.bodyLight);
  fillCircle(ctx, 38.2, 42.4 + bob * 0.35, 0.95, p.bodyLight);
  fillCircle(ctx, 31.2, 44.6 + bob * 0.35, 0.85, p.bodyLight);

  // Front legs.
  const nearLen = pose.tucked ? 6.5 : 10;
  drawLeg(ctx, 29.6, 54 + bob * 0.4 + tuckShift, nearLen, -pose.swing, p.body, p.hoof);
  if (pose.legRaise) {
    // One foreleg lifted in celebration.
    drawLeg(ctx, 42.6, 48 + bob * 0.3, 7, 3.5, p.body, p.hoof);
  } else {
    drawLeg(ctx, 42.4, 54 + bob * 0.4 + tuckShift, nearLen, pose.swing, p.body, p.hoof);
  }

  // Head.
  fillEllipse(ctx, 36, 31 + bob, 11.2, 10.6, p.body, INK, 2.7);
  // Forehead blaze and spots.
  ctx.save();
  ctx.globalAlpha = 0.5;
  fillEllipse(ctx, 36, 26 + bob, 2.8, 5.4, p.bodyLight);
  ctx.restore();
  fillCircle(ctx, 33.6, 22.6 + bob, 1.05, p.bodyLight);
  fillCircle(ctx, 37.6, 21.8 + bob, 0.95, p.bodyLight);
  fillCircle(ctx, 39.6, 23.8 + bob, 0.8, p.bodyLight);

  // Muzzle.
  fillEllipse(ctx, 36, 37.6 + bob, 6.6, 5.1, p.belly, INK, 2.1);
  fillEllipse(ctx, 36, 35.3 + bob, 3.1, 2.25, p.nose, INK, 1.3);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (pose.happy || pose.face === 'hit') {
    ellipsePath(ctx, 36, 39.4 + bob, 2.6, 2.1, 0);
    ctx.stroke();
  } else {
    ctx.moveTo(36, 37.4 + bob);
    ctx.quadraticCurveTo(33.9, 39.8 + bob, 32.3, 38 + bob);
    ctx.moveTo(36, 37.4 + bob);
    ctx.quadraticCurveTo(38.1, 39.8 + bob, 39.7, 38 + bob);
    ctx.stroke();
  }

  // Cheeks.
  ctx.save();
  ctx.globalAlpha = 0.42;
  fillCircle(ctx, 27.4, 35.5 + bob, 2.15, p.accent);
  fillCircle(ctx, 44.6, 35.5 + bob, 2.15, p.accent);
  ctx.restore();

  // Eyes or sunglasses.
  if (p.sunglasses) {
    drawSunglassesFront(ctx, bob);
  } else {
    drawEye(ctx, 31, 29.6 + bob, p, pose.face);
    drawEye(ctx, 41, 29.6 + bob, p, pose.face);
  }
}

function drawBack(ctx: Ctx, p: SkinPalette, pose: Pose): void {
  const bob = pose.bob;
  const tuckShift = pose.tucked ? -4.5 : 0;
  const legLen = pose.tucked ? 6.5 : 11;

  drawFrontAntlers(ctx, p, bob + (pose.tucked ? -1 : 0));

  // Ears stick out to the sides when seen from behind.
  for (const side of [-1, 1]) {
    fillEllipse(ctx, 36 + side * 14, 25 + bob, 6.3, 3.7, p.bodyDark, INK, 2.2, -side * 0.55);
    fillEllipse(ctx, 36 + side * 14.6, 25 + bob, 3.5, 1.9, p.accent, undefined, 0, -side * 0.55);
  }

  // Outer (far) legs.
  drawLeg(ctx, 22.6, 50 + tuckShift, legLen - 2, -pose.swing * 0.5, p.bodyDark, p.hoof, 7.2, 4.2);
  drawLeg(ctx, 49.4, 50 + tuckShift, legLen - 2, pose.swing * 0.5, p.bodyDark, p.hoof, 7.2, 4.2);

  // Head seen from behind, just above the shoulders.
  fillEllipse(ctx, 36, 28.6 + bob, 9.2, 8.4, p.body, INK, 2.6);

  // Body and rump.
  fillEllipse(ctx, 36, 42 + bob * 0.5, 15.6, 13.4, p.body, INK, 2.7);
  fillEllipse(ctx, 36, 48.5 + bob * 0.5, 14.2, 8.2, p.bodyDark, undefined, 0);
  fillEllipse(ctx, 36, 47.8 + bob * 0.5, 13.1, 7.1, p.body, undefined, 0);
  ctx.save();
  ctx.globalAlpha = 0.48;
  fillEllipse(ctx, 30.2, 36 + bob * 0.5, 5.8, 3.2, p.bodyLight, undefined, 0, -0.4);
  ctx.restore();
  fillCircle(ctx, 42.2, 37.2 + bob * 0.5, 1.05, p.bodyLight);
  fillCircle(ctx, 44.6, 40.4 + bob * 0.5, 0.9, p.bodyLight);
  fillCircle(ctx, 27.4, 41.4 + bob * 0.5, 0.9, p.bodyLight);

  // Fluffy white tail wiggles with the run phase.
  const tailX = 36 + pose.swing * 0.55;
  fillEllipse(ctx, tailX - 2.2, 42.2 + bob * 0.5, 4.4, 4.2, p.tail, INK, 2);
  fillEllipse(ctx, tailX + 2.2, 42.2 + bob * 0.5, 4.4, 4.2, p.tail, INK, 2);
  fillEllipse(ctx, tailX, 39.8 + bob * 0.5, 4.1, 4.1, p.tail, INK, 2);
  fillEllipse(ctx, tailX, 42.6 + bob * 0.5, 4.8, 4.2, p.tail, INK, 2);

  // Hind legs nearest the camera.
  drawLeg(ctx, 29.4, 53 + bob * 0.3 + tuckShift, legLen, pose.swing, p.body, p.hoof);
  drawLeg(ctx, 42.6, 53 + bob * 0.3 + tuckShift, legLen, -pose.swing, p.body, p.hoof);
}

function drawSideAntlers(ctx: Ctx, p: SkinPalette, bob: number): void {
  const baseX = 52;
  const baseY = 23 + bob;
  const set = (ox: number, oy: number, color: string) => {
    drawAntlerBeam(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(baseX + ox, baseY + oy);
        ctx.quadraticCurveTo(baseX + ox - 4, baseY + oy - 9, baseX + ox - 9, baseY + oy - 17);
        ctx.moveTo(baseX + ox - 5, baseY + oy - 10);
        ctx.quadraticCurveTo(baseX + ox + 2, baseY + oy - 11, baseX + ox + 5, baseY + oy - 16);
        ctx.moveTo(baseX + ox - 7, baseY + oy - 13);
        ctx.quadraticCurveTo(baseX + ox - 13, baseY + oy - 14, baseX + ox - 15, baseY + oy - 19);
        ctx.stroke();
      },
      color,
    );
  };
  // Far antler first, then the near antler.
  set(-4.5, -0.5, p.antlerShade);
  set(0, 0, p.antler);
}

function drawSide(ctx: Ctx, p: SkinPalette, pose: Pose): void {
  const bob = pose.bob;
  const tuckShift = pose.tucked ? -4.2 : 0;
  const legLen = pose.tucked ? 6.4 : 11.2;

  drawSideAntlers(ctx, p, bob + (pose.tucked ? -1 : 0));

  // Far ear peeks out behind the antlers.
  fillEllipse(ctx, 49, 23 + bob, 3.4, 6.2, p.bodyDark, INK, 2, 0.25);

  // Tail.
  const tailY = 39 + bob * 0.5 - pose.swing * 0.25;
  fillEllipse(ctx, 13.4, tailY, 4.9, 4.6, p.tail, INK, 2.2, -0.3);
  fillEllipse(ctx, 12.6, tailY - 0.8, 2.5, 2.5, '#ffffff', undefined, 0);

  // Far legs.
  drawLeg(ctx, 27.5, 47 + tuckShift, legLen - 1, -pose.swing * 0.85, p.bodyDark, p.hoof, 7.4, 4.3);
  drawLeg(ctx, 46.5, 47 + tuckShift, legLen - 1, pose.swing * 0.85, p.bodyDark, p.hoof, 7.4, 4.3);

  // Body.
  fillEllipse(ctx, 33.5, 42 + bob * 0.4, 19.6, 12.2, p.body, INK, 2.8);
  fillEllipse(ctx, 35, 47.4 + bob * 0.4, 14.4, 4.5, p.belly, undefined, 0);
  ctx.save();
  ctx.globalAlpha = 0.48;
  fillEllipse(ctx, 27.4, 35.6 + bob * 0.4, 9, 3.4, p.bodyLight, undefined, 0, -0.25);
  ctx.restore();
  fillCircle(ctx, 38.8, 35.8 + bob * 0.4, 1.2, p.bodyLight);
  fillCircle(ctx, 43.2, 38 + bob * 0.4, 1.05, p.bodyLight);
  fillCircle(ctx, 34.4, 38.4 + bob * 0.4, 0.95, p.bodyLight);

  // Near legs.
  drawLeg(ctx, 22.2, 48.5 + tuckShift, legLen, -pose.swing, p.body, p.hoof);
  if (pose.legRaise) {
    drawLeg(ctx, 45.2, 47.5 + tuckShift, legLen - 4.5, 5, p.body, p.hoof);
  } else {
    drawLeg(ctx, 45.2, 48.5 + tuckShift, legLen, pose.swing, p.body, p.hoof);
  }

  // Neck / chest.
  fillEllipse(ctx, 47.2, 38 + bob * 0.45, 8.2, 11.4, p.body, INK, 2.7);
  fillEllipse(ctx, 48.6, 43.2 + bob * 0.45, 4.8, 5.2, p.belly, undefined, 0);

  // Head.
  fillEllipse(ctx, 54.4, 29.4 + bob, 9.8, 8.8, p.body, INK, 2.7);
  // Near ear.
  fillEllipse(ctx, 49.2, 21.4 + bob, 3.6, 6.7, p.body, INK, 2.2, -0.5);
  fillEllipse(ctx, 49.3, 21.8 + bob, 1.8, 4.1, p.accent, undefined, 0, -0.5);

  // Muzzle, nose, mouth.
  fillEllipse(ctx, 62.7, 32.2 + bob, 5.8, 4.4, p.belly, INK, 2.1);
  fillEllipse(ctx, 66.7, 30.5 + bob, 2.4, 2.05, p.nose, INK, 1.3);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (pose.happy || pose.face === 'hit') {
    ellipsePath(ctx, 63.4, 34 + bob, 2.2, 1.8, 0);
    ctx.stroke();
  } else {
    ctx.moveTo(64.4, 33.6 + bob);
    ctx.quadraticCurveTo(62.2, 35.4 + bob, 60.4, 34 + bob);
    ctx.stroke();
  }

  ctx.save();
  ctx.globalAlpha = 0.4;
  fillCircle(ctx, 56.2, 35.4 + bob, 2, p.accent);
  ctx.restore();

  if (p.sunglasses) {
    drawSunglassesSide(ctx, bob);
  } else {
    drawEye(ctx, 57.4, 28.6 + bob, p, pose.face);
  }
}

/** Draw one buck frame in the 88 x 88 logical sprite box. */
export function drawBuckFrame(
  ctx: Ctx,
  skin: BuckId,
  dir: BuckDirection,
  anim: BuckAnim,
  frame: number,
): void {
  const p = BUCK_PALETTES[skin] ?? BUCK_PALETTES.classic;
  const pose = poseFor(anim, frame);

  ctx.save();
  ctx.translate(8, 8);

  if (anim === 'death') {
    ctx.translate(36, 39);
    ctx.rotate(pose.spin);
    ctx.scale(0.9, 0.9);
    ctx.translate(-36, -39);
    ctx.translate(0, 2);
    drawSide(ctx, p, { ...pose, spin: 0 });
    ctx.restore();
    return;
  }

  if (pose.spin !== 0) {
    ctx.translate(36, 39);
    ctx.rotate(pose.spin);
    ctx.translate(-36, -39);
  }
  ctx.translate(pose.dx, 0);

  if (anim === 'victory') {
    drawFront(ctx, p, pose);
  } else if (dir === 'down') {
    drawFront(ctx, p, pose);
  } else if (dir === 'up') {
    drawBack(ctx, p, pose);
  } else {
    if (dir === 'left') {
      ctx.translate(72, 0);
      ctx.scale(-1, 1);
    }
    drawSide(ctx, p, pose);
  }
  ctx.restore();
}

/** Render a buck to a transparent PNG data URL for the HTML menus. */
export function buckDataUrl(skin: BuckId, dir: BuckDirection = 'down', anim: BuckAnim = 'idle', frame = 0, pixels = 256): string {
  const canvas = document.createElement('canvas');
  canvas.width = pixels;
  canvas.height = pixels;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(pixels / BUCK_CANVAS, pixels / BUCK_CANVAS);
  drawBuckFrame(ctx, skin, dir, anim, frame);
  return canvas.toDataURL('image/png');
}
