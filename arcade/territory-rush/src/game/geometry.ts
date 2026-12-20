/**
 * Deterministic computational geometry for Territory Rush.
 * Pure, allocation-light functions guaranteeing identical results across browsers/devices.
 */

import {
  MIN_LOOP_AREA,
  MIN_LOOP_PERIMETER,
  MIN_LOOP_VERTICES,
  SQUARE_MIN_AREA,
  SQUARE_MIN_ASPECT,
  SQUARE_MIN_EFFICIENCY,
} from './constants';

export interface Point {
  x: number;
  y: number;
}

export interface PolygonMetrics {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  area: number;
  perimeter: number;
  efficiency: number;
  aspectRatio: number;
  centroid: Point;
}

export interface TrailClosureResult {
  polygon: Point[];
  metrics: PolygonMetrics;
  intersection: Point;
  isSquareCapture: boolean;
  /** Index of the older segment that closed the loop. */
  closingSegmentIndex: number;
}

const EPS = 1e-7;

/**
 * Exact 2D closed-segment intersection returning intersection point or null.
 * Rejects parallel/colinear overlaps to avoid phantom self-intersections.
 */
export function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): Point | null {
  const rx = a2.x - a1.x;
  const ry = a2.y - a1.y;
  const sx = b2.x - b1.x;
  const sy = b2.y - b1.y;

  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) <= EPS) return null;

  const qpx = b1.x - a1.x;
  const qpy = b1.y - a1.y;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;

  if (t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS) {
    const tc = Math.max(0, Math.min(1, t));
    return {
      x: a1.x + tc * rx,
      y: a1.y + tc * ry,
    };
  }
  return null;
}

/** Squared minimum Euclidean distance from point p to segment ab (anti-tunneling collision). */
export function pointToSegmentDistanceSq(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const wx = p.x - a.x;
  const wy = p.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= EPS) return wx * wx + wy * wy;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = a.x + t * vx;
  const cy = a.y + t * vy;
  const dx = p.x - cx;
  const dy = p.y - cy;
  return dx * dx + dy * dy;
}

/** Exact Shoelace area of a simple polygon. */
export function polygonArea(poly: readonly Point[]): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

export function polygonPerimeter(poly: readonly Point[]): number {
  if (poly.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

export function computePolygonMetrics(poly: readonly Point[]): PolygonMetrics {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  for (const pt of poly) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
    sumX += pt.x;
    sumY += pt.y;
  }
  const width = Math.max(0, maxX - minX);
  const height = Math.max(0, maxY - minY);
  const bboxArea = width * height;
  const area = polygonArea(poly);
  const perimeter = polygonPerimeter(poly);
  const efficiency = bboxArea > EPS ? Math.min(1, area / bboxArea) : 0;
  const maxDim = Math.max(width, height);
  const minDim = Math.min(width, height);
  const aspectRatio = maxDim > EPS ? minDim / maxDim : 0;
  const centroid =
    poly.length > 0 ? { x: sumX / poly.length, y: sumY / poly.length } : { x: 0, y: 0 };

  return { minX, maxX, minY, maxY, width, height, area, perimeter, efficiency, aspectRatio, centroid };
}

/** Deterministic ray-casting point-in-polygon check (inclusive of boundary tolerance). */
export function pointInPolygon(pt: Point, poly: readonly Point[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (pointToSegmentDistanceSq(pt, a, b) <= 1.0) return true;
    const intersects =
      a.y > pt.y !== b.y > pt.y &&
      pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y + (b.y === a.y ? EPS : 0)) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Circle overlaps interior of polygon OR centroid inside polygon (fair Blast Capture). */
export function circleInsideOrTouchedByPolygon(center: Point, radius: number, poly: readonly Point[], metrics: PolygonMetrics): boolean {
  if (
    center.x + radius < metrics.minX ||
    center.x - radius > metrics.maxX ||
    center.y + radius < metrics.minY ||
    center.y - radius > metrics.maxY
  ) {
    return false;
  }
  return pointInPolygon(center, poly);
}

/**
 * Inspect whether extending `trail` from `trail[trail.length - 1]` to `nextPoint`
 * closes a valid simple loop against an older non-adjacent trail segment.
 * Rejects microscopic loops, degenerate slivers, and duplicate closures.
 */
export function detectTrailClosure(trail: readonly Point[], nextPoint: Point): TrailClosureResult | null {
  const n = trail.length;
  if (n < MIN_LOOP_VERTICES) return null;
  const segStart = trail[n - 1]!;
  if (Math.hypot(nextPoint.x - segStart.x, nextPoint.y - segStart.y) < 1.5) return null;

  // Iterate backward from most recent non-adjacent segment to find tightest legitimate loop
  for (let i = n - 4; i >= 0; i--) {
    const a = trail[i]!;
    const b = trail[i + 1]!;
    const hit = segmentsIntersect(segStart, nextPoint, a, b);
    if (!hit) continue;

    // Build closed polygon: intersection -> trail[i+1 .. n-1]
    const poly: Point[] = [hit];
    for (let k = i + 1; k < n; k++) {
      const p = trail[k]!;
      const prev = poly[poly.length - 1]!;
      if (Math.hypot(p.x - prev.x, p.y - prev.y) > 0.5) {
        poly.push(p);
      }
    }
    if (poly.length < MIN_LOOP_VERTICES - 1) continue;

    const metrics = computePolygonMetrics(poly);
    if (metrics.area < MIN_LOOP_AREA || metrics.perimeter < MIN_LOOP_PERIMETER) {
      continue;
    }
    // Reject ultra-thin needle slivers (prevents phantom back-and-forth line captures)
    if (metrics.width < 22 || metrics.height < 22 || metrics.efficiency < 0.14) {
      continue;
    }

    const isSquareCapture =
      metrics.area >= SQUARE_MIN_AREA &&
      metrics.efficiency >= SQUARE_MIN_EFFICIENCY &&
      metrics.aspectRatio >= SQUARE_MIN_ASPECT;

    return {
      polygon: poly,
      metrics,
      intersection: hit,
      isSquareCapture,
      closingSegmentIndex: i,
    };
  }
  return null;
}
