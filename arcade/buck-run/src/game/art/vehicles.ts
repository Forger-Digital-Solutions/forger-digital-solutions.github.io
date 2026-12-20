import { INK, darken, fillEllipse, fillPath, fillRoundedRect, lighten, polygonPath, roundedRectPath, type Ctx } from './helpers';

export interface VehicleArtSpec {
  key: string;
  w: number;
  h: number;
  draw: (ctx: Ctx, w: number, h: number) => void;
}

const SEDAN_COLORS = ['#d94a3d', '#3d7fc4', '#e0b23e', '#8458c7'];
const PICKUP_COLORS = ['#2f8b8a', '#c65b35', '#5f7f3c', '#8d949e'];
const BOX_COLORS = ['#efc04a', '#e9e2d1', '#d96848', '#5fa3a3'];

function drawWheel(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  fillRoundedRect(ctx, x, y, w, h, Math.min(3.5, h / 2), '#17181c', '#07080a', 1.8);
  ctx.save();
  ctx.globalAlpha = 0.55;
  fillRoundedRect(ctx, x + 3, y + 1.5, w - 6, Math.max(1.2, h * 0.28), 1.2, '#4b4d57');
  ctx.restore();
}

function drawGlass(ctx: Ctx, x: number, y: number, w: number, h: number, r = 2.5): void {
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, '#c8f1ff');
  gradient.addColorStop(0.5, '#7fc1df');
  gradient.addColorStop(1, '#3f789b');
  fillRoundedRect(ctx, x, y, w, h, r, gradient, INK, 1.5);
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.2, y + 1.5);
  ctx.lineTo(x + w * 0.62, y + 1.5);
  ctx.stroke();
  ctx.restore();
}

function drawLights(ctx: Ctx, w: number, h: number, yInset = 8): void {
  // Headlights on the right (front), tail lights on the left.
  fillRoundedRect(ctx, w - 8.5, yInset, 5, 6.5, 2, '#fff3ad', INK, 1.5);
  fillRoundedRect(ctx, w - 8.5, h - yInset - 6.5, 5, 6.5, 2, '#fff3ad', INK, 1.5);
  fillRoundedRect(ctx, 3.2, yInset, 4, 6, 2, '#ff5a4e', INK, 1.4);
  fillRoundedRect(ctx, 3.2, h - yInset - 6, 4, 6, 2, '#ff5a4e', INK, 1.4);
  // Bumpers.
  fillRoundedRect(ctx, w - 4.2, 11, 3, h - 22, 1.4, '#b9bcc4', INK, 1.2);
  fillRoundedRect(ctx, 1.2, 11, 3, h - 22, 1.4, '#8f929b', INK, 1.2);
}

function bodyGradient(ctx: Ctx, color: string, w: number, h: number): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, 4, 0, h - 4);
  gradient.addColorStop(0, lighten(color, 0.26));
  gradient.addColorStop(0.42, color);
  gradient.addColorStop(1, darken(color, 0.28));
  return gradient;
}

function drawShadow(ctx: Ctx, w: number, h: number): void {
  ctx.save();
  ctx.globalAlpha = 0.24;
  fillEllipse(ctx, w / 2, h / 2 + 3.5, w / 2 - 1, h / 2 - 0.5, '#000000');
  ctx.restore();
}

function drawSedan(ctx: Ctx, w: number, h: number, color: string): void {
  drawShadow(ctx, w, h);
  drawWheel(ctx, 15, 0.8, 21, 7.2);
  drawWheel(ctx, w - 37, 0.8, 21, 7.2);
  drawWheel(ctx, 15, h - 8, 21, 7.2);
  drawWheel(ctx, w - 37, h - 8, 21, 7.2);

  fillRoundedRect(ctx, 2, 4.5, w - 4, h - 9, 11, bodyGradient(ctx, color, w, h), INK, 2.7);
  // Soft highlight along the top flank.
  ctx.save();
  ctx.globalAlpha = 0.3;
  fillRoundedRect(ctx, 9, 6.6, w - 22, 3, 1.5, '#ffffff');
  ctx.restore();

  // Cabin / roof.
  fillRoundedRect(ctx, w * 0.275, 9.5, w * 0.44, h - 19, 7, lighten(color, 0.12), INK, 2);
  // Rear window.
  fillPath(ctx, (() => {
    polygonPath(ctx, [
      [w * 0.275, 12.5],
      [w * 0.33, 12.5],
      [w * 0.33, h - 12.5],
      [w * 0.275, h - 12.5],
    ]);
    return bodyGradient(ctx, '#7fb6d2', w, h);
  })(), INK, 1.6);
  // Front windshield.
  polygonPath(ctx, [
    [w * 0.635, 12],
    [w * 0.715, 14.5],
    [w * 0.715, h - 14.5],
    [w * 0.635, h - 12],
  ]);
  fillPath(ctx, (() => {
    const gradient = ctx.createLinearGradient(w * 0.63, 10, w * 0.73, h - 10);
    gradient.addColorStop(0, '#d6f4ff');
    gradient.addColorStop(1, '#5795b7');
    return gradient;
  })(), INK, 1.8);
  // Side windows.
  drawGlass(ctx, w * 0.36, 10.1, w * 0.25, 3.4, 1.2);
  drawGlass(ctx, w * 0.36, h - 13.5, w * 0.25, 3.4, 1.2);
  // Roof panel highlight.
  ctx.save();
  ctx.globalAlpha = 0.22;
  fillRoundedRect(ctx, w * 0.37, h * 0.38, w * 0.24, h * 0.24, 3, '#ffffff');
  ctx.restore();
  // Side mirrors.
  fillRoundedRect(ctx, w * 0.62, 7.5, 5, 2.5, 1.2, darken(color, 0.18), INK, 1.1);
  fillRoundedRect(ctx, w * 0.62, h - 10, 5, 2.5, 1.2, darken(color, 0.18), INK, 1.1);
  // Hood crease.
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.75, h * 0.36);
  ctx.lineTo(w - 9, h * 0.4);
  ctx.moveTo(w * 0.75, h * 0.64);
  ctx.lineTo(w - 9, h * 0.6);
  ctx.stroke();

  drawLights(ctx, w, h);
}

function drawPickup(ctx: Ctx, w: number, h: number, color: string): void {
  drawShadow(ctx, w, h);
  drawWheel(ctx, 22, 0.8, 22, 7.4);
  drawWheel(ctx, w - 38, 0.8, 22, 7.4);
  drawWheel(ctx, 22, h - 8.2, 22, 7.4);
  drawWheel(ctx, w - 38, h - 8.2, 22, 7.4);

  fillRoundedRect(ctx, 2, 4.5, w - 4, h - 9, 9, bodyGradient(ctx, color, w, h), INK, 2.7);

  // Cargo bed on the left.
  fillRoundedRect(ctx, 5, 8, w * 0.39, h - 16, 5, darken(color, 0.4), INK, 2);
  fillRoundedRect(ctx, 8, 11, w * 0.39 - 6, h - 22, 3, '#72543a', undefined, 0);
  // Bed planks.
  ctx.strokeStyle = 'rgba(30,18,10,0.4)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i < 4; i++) {
    const px = 8 + ((w * 0.39 - 6) * i) / 4;
    ctx.beginPath();
    ctx.moveTo(px, 12);
    ctx.lineTo(px, h - 12);
    ctx.stroke();
  }
  // Hay bale and crate in the bed.
  fillRoundedRect(ctx, 15, h / 2 - 9, 20, 18, 3, '#e7c35a', INK, 1.6);
  ctx.strokeStyle = '#b08e3e';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(20, h / 2 - 8);
  ctx.lineTo(20, h / 2 + 8);
  ctx.moveTo(30, h / 2 - 8);
  ctx.lineTo(30, h / 2 + 8);
  ctx.stroke();
  fillRoundedRect(ctx, 38, h / 2 - 6, 9, 12, 1.8, '#b9854f', INK, 1.4);

  // Cab.
  fillRoundedRect(ctx, w * 0.43, 8.5, w * 0.54, h - 17, 8, lighten(color, 0.1), INK, 2.2);
  // Windshield near the front.
  polygonPath(ctx, [
    [w * 0.84, 11.5],
    [w * 0.9, 14],
    [w * 0.9, h - 14],
    [w * 0.84, h - 11.5],
  ]);
  fillPath(ctx, '#9cd6ef', INK, 1.7);
  // Rear cab window.
  fillRoundedRect(ctx, w * 0.445, 12, w * 0.055, h - 24, 2, '#88c5e2', INK, 1.6);
  // Side windows.
  drawGlass(ctx, w * 0.52, 9.5, w * 0.29, 3.6, 1.3);
  drawGlass(ctx, w * 0.52, h - 13.1, w * 0.29, 3.6, 1.3);
  // Roof highlight.
  ctx.save();
  ctx.globalAlpha = 0.22;
  fillRoundedRect(ctx, w * 0.53, h * 0.38, w * 0.25, h * 0.24, 3, '#ffffff');
  ctx.restore();
  // Roof light bar (pickup roll bar).
  fillRoundedRect(ctx, w * 0.59, h / 2 - 10, 5, 20, 2, '#2e3036', INK, 1.4);
  // Mirror.
  fillRoundedRect(ctx, w * 0.81, 7.2, 5, 2.5, 1.2, darken(color, 0.2), INK, 1.1);
  fillRoundedRect(ctx, w * 0.81, h - 9.7, 5, 2.5, 1.2, darken(color, 0.2), INK, 1.1);

  drawLights(ctx, w, h, 7);
}

function drawDelivery(ctx: Ctx, w: number, h: number, boxColor: string): void {
  drawShadow(ctx, w, h);
  // Three axles.
  drawWheel(ctx, 26, 0.6, 23, 7.6);
  drawWheel(ctx, 58, 0.6, 23, 7.6);
  drawWheel(ctx, w - 40, 0.6, 23, 7.6);
  drawWheel(ctx, 26, h - 8.2, 23, 7.6);
  drawWheel(ctx, 58, h - 8.2, 23, 7.6);
  drawWheel(ctx, w - 40, h - 8.2, 23, 7.6);

  // Cab at the front.
  const cabColor = '#d7d2c4';
  fillRoundedRect(ctx, w * 0.63, 4, w * 0.36, h - 8, 10, bodyGradient(ctx, cabColor, w, h), INK, 2.7);
  // Windshield.
  polygonPath(ctx, [
    [w * 0.87, 10],
    [w * 0.93, 13],
    [w * 0.93, h - 13],
    [w * 0.87, h - 10],
  ]);
  fillPath(ctx, (() => {
    const gradient = ctx.createLinearGradient(w * 0.86, 8, w * 0.95, h - 8);
    gradient.addColorStop(0, '#d6f4ff');
    gradient.addColorStop(1, '#5a97b8');
    return gradient;
  })(), INK, 1.8);
  drawGlass(ctx, w * 0.74, 9, w * 0.1, 3.6, 1.3);
  drawGlass(ctx, w * 0.74, h - 12.6, w * 0.1, 3.6, 1.3);
  fillRoundedRect(ctx, w * 0.68, 7.2, 5, 2.5, 1.2, '#8e8a80', INK, 1.1);
  fillRoundedRect(ctx, w * 0.68, h - 9.7, 5, 2.5, 1.2, '#8e8a80', INK, 1.1);

  // Cargo box.
  fillRoundedRect(ctx, 2, 5, w * 0.61, h - 10, 7, bodyGradient(ctx, boxColor, w, h), INK, 2.8);
  // Roof ribs and stripe.
  ctx.save();
  ctx.globalAlpha = 0.35;
  fillRoundedRect(ctx, 10, 8.2, w * 0.55, 3, 1.5, '#ffffff');
  ctx.restore();
  ctx.strokeStyle = 'rgba(40, 28, 18, 0.28)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i < 5; i++) {
    const px = 4 + ((w * 0.61 - 4) * i) / 5;
    ctx.beginPath();
    ctx.moveTo(px, 8);
    ctx.lineTo(px, h - 8);
    ctx.stroke();
  }
  // Brand stripe and produce emblem.
  const stripe = darken(boxColor, 0.38);
  fillRoundedRect(ctx, 8, h / 2 - 6, w * 0.56, 12, 3, lighten(boxColor, 0.4), INK, 1.6);
  ctx.save();
  ctx.globalAlpha = 0.92;
  fillEllipse(ctx, w * 0.2, h / 2, 6.2, 4.4, stripe, INK, 1.3, -0.5);
  ctx.strokeStyle = '#f7f0da';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.2 - 4, h / 2 + 3);
  ctx.lineTo(w * 0.2 + 4, h / 2 - 3);
  ctx.stroke();
  ctx.restore();
  // Small wordmark bars (not readable text).
  fillRoundedRect(ctx, w * 0.3, h / 2 - 2.6, w * 0.2, 2.4, 1.2, stripe);
  fillRoundedRect(ctx, w * 0.3, h / 2 + 0.8, w * 0.13, 2, 1, stripe);
  // Rear door seam and latch.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(8.5, 11.5);
  ctx.lineTo(8.5, h - 11.5);
  ctx.stroke();
  fillCircleHandle(ctx, 12, h / 2);

  drawLights(ctx, w, h, 7.5);
}

function fillCircleHandle(ctx: Ctx, x: number, y: number): void {
  fillRoundedRect(ctx, x - 1.6, y - 4, 3.2, 8, 1.6, '#3b3c42', INK, 1.1);
}

function drawTractor(ctx: Ctx, w: number, h: number, color: string): void {
  drawShadow(ctx, w, h);
  // Big rear wheels (left) and small front wheels (right).
  for (const y of [0.8, h - 9.4]) {
    fillRoundedRect(ctx, 3, y, 27, 8.6, 3.5, '#17181c', '#07080a', 2);
    ctx.save();
    ctx.globalAlpha = 0.75;
    fillRoundedRect(ctx, 9, y + 2.4, 14, 3.8, 1.6, '#f0c63c');
    ctx.restore();
    drawWheel(ctx, w - 25, y + 1.2, 15, 6);
  }

  // Chassis.
  fillRoundedRect(ctx, 11, 11, w - 16, h - 22, 10, bodyGradient(ctx, color, w, h), INK, 2.7);
  // Engine hood at the front.
  fillRoundedRect(ctx, w * 0.58, 14, w * 0.37, h - 28, 8, lighten(color, 0.1), INK, 2.2);
  // Grille slats.
  ctx.strokeStyle = darken(color, 0.45);
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const gx = w * 0.76 + i * 4.4;
    ctx.beginPath();
    ctx.moveTo(gx, 19);
    ctx.lineTo(gx, h - 19);
    ctx.stroke();
  }
  // Front weight block.
  fillRoundedRect(ctx, w - 7, h / 2 - 9, 5, 18, 2, '#d2a52e', INK, 1.5);
  // Cab roof.
  fillRoundedRect(ctx, 22, 10, 31, h - 20, 8, '#f1c63b', INK, 2.4);
  fillRoundedRect(ctx, 26, 14, 23, h * 0.36 - 6, 4, '#f8dd7a', INK, 1.6);
  fillRoundedRect(ctx, 26, h * 0.64 + 1.5, 23, h * 0.36 - 6, 4, '#f8dd7a', INK, 1.6);
  // Exhaust stack.
  fillCircleHandle(ctx, 56, h / 2 - 7);
  fillCircleHandle(ctx, 56, h / 2 + 7);
  // Fender arcs.
  ctx.strokeStyle = '#f1c63b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(17, 6.5, 10, 0.1, Math.PI - 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(17, h - 6.5, 10, Math.PI + 0.1, Math.PI * 2 - 0.1);
  ctx.stroke();

  // Headlights.
  fillRoundedRect(ctx, w - 8.2, 12, 4.6, 6, 2, '#fff3ad', INK, 1.4);
  fillRoundedRect(ctx, w - 8.2, h - 18, 4.6, 6, 2, '#fff3ad', INK, 1.4);
  fillRoundedRect(ctx, 4.5, h / 2 - 4, 3, 8, 1.5, '#ff5a4e', INK, 1.2);
}

function drawEmergency(ctx: Ctx, w: number, h: number): void {
  drawShadow(ctx, w, h);
  drawWheel(ctx, 18, 0.6, 22, 7.4);
  drawWheel(ctx, w - 40, 0.6, 22, 7.4);
  drawWheel(ctx, 18, h - 8, 22, 7.4);
  drawWheel(ctx, w - 40, h - 8, 22, 7.4);

  // Van body.
  fillRoundedRect(ctx, 2, 4, w - 4, h - 8, 11, bodyGradient(ctx, '#f4f3ee', w, h), INK, 2.8);
  // Red side stripes.
  fillRoundedRect(ctx, 8, 7.2, w - 22, 5, 2.4, '#d63b38', INK, 1.2);
  fillRoundedRect(ctx, 8, h - 12.2, w - 22, 5, 2.4, '#d63b38', INK, 1.2);

  // Roof panel.
  fillRoundedRect(ctx, w * 0.27, 11, w * 0.39, h - 22, 6, '#e7e6df', INK, 2);
  // Red cross on the roof.
  fillRoundedRect(ctx, w * 0.405, 15.5, 9, h - 31, 2, '#d63b38', INK, 1.7);
  fillRoundedRect(ctx, w * 0.405 - 9, h / 2 - 4.5, 27, 9, 2, '#d63b38', INK, 1.7);
  // Windshield and rear window.
  polygonPath(ctx, [
    [w * 0.69, 10],
    [w * 0.775, 13],
    [w * 0.775, h - 13],
    [w * 0.69, h - 10],
  ]);
  fillPath(ctx, (() => {
    const gradient = ctx.createLinearGradient(w * 0.68, 8, w * 0.79, h - 8);
    gradient.addColorStop(0, '#d6f4ff');
    gradient.addColorStop(1, '#5a97b8');
    return gradient;
  })(), INK, 1.8);
  fillRoundedRect(ctx, w * 0.268, 13, w * 0.045, h - 26, 2, '#86c2de', INK, 1.5);
  drawGlass(ctx, w * 0.33, 10.5, w * 0.28, 3.2, 1.2);
  drawGlass(ctx, w * 0.33, h - 13.7, w * 0.28, 3.2, 1.2);
  // Light bar.
  fillRoundedRect(ctx, w * 0.5, h / 2 - 3, w * 0.16, 6, 3, '#2f3238', INK, 1.8);
  fillRoundedRect(ctx, w * 0.5 + 1, h / 2 - 2, w * 0.075, 4, 1.5, '#e8443d');
  fillRoundedRect(ctx, w * 0.5 + w * 0.085, h / 2 - 2, w * 0.075, 4, 1.5, '#3f8cff');
  // Glow hints.
  ctx.save();
  ctx.globalAlpha = 0.35;
  fillEllipse(ctx, w * 0.535, h / 2, 10, 5, '#ff5a52');
  fillEllipse(ctx, w * 0.625, h / 2, 10, 5, '#67a5ff');
  ctx.restore();

  // Mirrors and lights.
  fillRoundedRect(ctx, w * 0.66, 6.8, 5, 2.5, 1.2, '#c9c8c4', INK, 1.1);
  fillRoundedRect(ctx, w * 0.66, h - 9.3, 5, 2.5, 1.2, '#c9c8c4', INK, 1.1);
  fillRoundedRect(ctx, w - 8, 10, 4.6, 6, 2, '#fff3ad', INK, 1.4);
  fillRoundedRect(ctx, w - 8, h - 16, 4.6, 6, 2, '#fff3ad', INK, 1.4);
  fillRoundedRect(ctx, 3.2, 14, 3.6, 6, 1.8, '#ff5a4e', INK, 1.2);
  fillRoundedRect(ctx, 3.2, h - 20, 3.6, 6, 1.8, '#ff5a4e', INK, 1.2);
}

const SIZES: Record<string, [number, number]> = {
  sedan: [92, 44],
  pickup: [108, 46],
  delivery: [154, 52],
  tractor: [86, 52],
  emergency: [120, 48],
};

export const VEHICLE_VARIANTS = 3;

export function vehicleArtSpecs(): VehicleArtSpec[] {
  const specs: VehicleArtSpec[] = [];
  for (let variant = 0; variant < VEHICLE_VARIANTS; variant++) {
    specs.push({
      key: `vehicle_sedan_${variant}`,
      w: SIZES.sedan[0],
      h: SIZES.sedan[1],
      draw: (ctx, w, h) => drawSedan(ctx, w, h, SEDAN_COLORS[variant]),
    });
    specs.push({
      key: `vehicle_pickup_${variant}`,
      w: SIZES.pickup[0],
      h: SIZES.pickup[1],
      draw: (ctx, w, h) => drawPickup(ctx, w, h, PICKUP_COLORS[variant]),
    });
    specs.push({
      key: `vehicle_delivery_${variant}`,
      w: SIZES.delivery[0],
      h: SIZES.delivery[1],
      draw: (ctx, w, h) => drawDelivery(ctx, w, h, BOX_COLORS[variant]),
    });
    specs.push({
      key: `vehicle_tractor_${variant}`,
      w: SIZES.tractor[0],
      h: SIZES.tractor[1],
      draw: (ctx, w, h) => drawTractor(ctx, w, h, ['#4f9c45', '#4a8f5f', '#5a9b3a'][variant]),
    });
  }
  specs.push({
    key: 'vehicle_emergency_0',
    w: SIZES.emergency[0],
    h: SIZES.emergency[1],
    draw: (ctx, w, h) => drawEmergency(ctx, w, h),
  });
  return specs;
}
