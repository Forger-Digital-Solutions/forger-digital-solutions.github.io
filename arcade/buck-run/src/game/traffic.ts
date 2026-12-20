import type { RandomSource } from './rng';

export type VehicleType = 'sedan' | 'pickup' | 'delivery' | 'tractor' | 'emergency';

export interface VehicleSpec {
  type: VehicleType;
  label: string;
  width: number;
  height: number;
  color: string;
}

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  sedan: { type: 'sedan', label: 'Sedan', width: 92, height: 44, color: '#d9493f' },
  pickup: { type: 'pickup', label: 'Pickup Truck', width: 108, height: 46, color: '#2f7f8f' },
  delivery: { type: 'delivery', label: 'Delivery Truck', width: 154, height: 52, color: '#e6b84a' },
  tractor: { type: 'tractor', label: 'Farm Tractor', width: 86, height: 52, color: '#4b9a45' },
  emergency: { type: 'emergency', label: 'Emergency Vehicle', width: 120, height: 48, color: '#f2f2ee' },
};

/** Track length includes off-screen margins so vehicles never pop into view. */
export const VEHICLE_TRACK = 1280;
export const VEHICLE_TRACK_START = -160;
export const MIN_VEHICLE_GAP = 96;

export function vehicleWeights(tier: number): Array<[VehicleType, number]> {
  const t = Math.max(0, Math.min(1, tier));
  return [
    ['sedan', 0.42],
    ['pickup', 0.25],
    ['delivery', t > 0.15 ? 0.13 + 0.05 * t : 0],
    ['tractor', 0.12],
    ['emergency', t > 0.35 ? 0.08 * t : 0],
  ];
}

export function pickVehicleType(rng: RandomSource, tier: number): VehicleType {
  const weights = vehicleWeights(tier);
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng.next() * total;
  for (const [type, weight] of weights) {
    roll -= weight;
    if (roll <= 0) return type;
  }
  return 'sedan';
}

export function laneVehicleCount(roadKind: 'road' | 'highway', tier: number): number {
  const t = Math.max(0, Math.min(1, tier));
  if (roadKind === 'highway') {
    return 3 + (t > 0.35 ? 1 : 0) + (t > 0.75 ? 1 : 0);
  }
  return 2 + (t > 0.25 ? 1 : 0) + (t > 0.65 ? 1 : 0);
}

export interface LaneVehicleSeed {
  type: VehicleType;
  /** Position of the vehicle centre along the circular lane track. */
  pos: number;
}

/**
 * Build one lane of traffic. All vehicles share the lane speed, so the gaps
 * between them stay constant. Physical edge-to-edge clearance is at least
 * MIN_VEHICLE_GAP; fairness tests assert that spacing invariant.
 */
export function buildLaneTraffic(
  rng: RandomSource,
  roadKind: 'road' | 'highway',
  tier: number,
): LaneVehicleSeed[] {
  let count = laneVehicleCount(roadKind, tier);
  let types: VehicleType[] = [];
  let totalLength = 0;

  while (count > 0) {
    types = [];
    totalLength = 0;
    for (let i = 0; i < count; i++) {
      const type = pickVehicleType(rng, tier);
      types.push(type);
      totalLength += VEHICLE_SPECS[type].width;
    }
    if (VEHICLE_TRACK - totalLength >= count * MIN_VEHICLE_GAP) break;
    count--;
  }

  if (count === 0) return [];

  const spare = VEHICLE_TRACK - totalLength - count * MIN_VEHICLE_GAP;
  const raw = types.map(() => 0.65 + 0.7 * rng.next());
  const rawSum = raw.reduce((sum, value) => sum + value, 0);
  const gaps = raw.map((value) => MIN_VEHICLE_GAP + (spare * value) / rawSum);

  let cursor = rng.next() * VEHICLE_TRACK;
  const seeds: LaneVehicleSeed[] = [];
  for (let i = 0; i < count; i++) {
    seeds.push({ type: types[i], pos: ((cursor % VEHICLE_TRACK) + VEHICLE_TRACK) % VEHICLE_TRACK });
    cursor += VEHICLE_SPECS[types[i]].width / 2 + gaps[i] + VEHICLE_SPECS[types[(i + 1) % count]].width / 2;
  }
  return seeds;
}

/** Vehicle centre X along the circular lane track at a given hazard time. */
export function laneXAt(pos: number, dir: 1 | -1, speed: number, hazardTime: number): number {
  const raw = pos + dir * speed * hazardTime;
  const wrapped = ((raw % VEHICLE_TRACK) + VEHICLE_TRACK) % VEHICLE_TRACK;
  return VEHICLE_TRACK_START + wrapped;
}
