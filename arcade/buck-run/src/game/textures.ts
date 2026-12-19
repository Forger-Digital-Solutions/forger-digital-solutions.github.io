import type Phaser from 'phaser';
import { BUCKS, type BuckId } from './achievements';
import { BUCK_ANIMS, BUCK_CANVAS, drawBuckFrame, type BuckAnim, type BuckDirection } from './art/buck';
import { makeArt } from './art/helpers';
import { VEHICLE_VARIANTS, vehicleArtSpecs } from './art/vehicles';
import { worldArtSpecs } from './art/world';

const BUCK_DIRECTIONS: BuckDirection[] = ['down', 'up', 'left', 'right'];
const BUCK_ANIM_NAMES: BuckAnim[] = ['idle', 'run', 'jump', 'dodge', 'hit', 'death', 'victory'];

export const BUCK_ANIM_RATE: Record<BuckAnim, number> = {
  idle: 2.2,
  run: 14,
  jump: 1,
  dodge: 12,
  hit: 1,
  death: 1,
  victory: 4,
};

export const BUCK_ANIM_REPEAT: Record<BuckAnim, number> = {
  idle: -1,
  run: -1,
  jump: 0,
  dodge: 0,
  hit: 0,
  death: 0,
  victory: -1,
};

export function buckAnimKey(skin: BuckId, dir: BuckDirection, anim: BuckAnim): string {
  return `buck_${skin}_${dir}_${anim}`;
}

export function vehicleTextureKey(type: string, id: string): string {
  if (type === 'emergency') return 'vehicle_emergency_0';
  // Stable simple hash of the vehicle id picks one of the colour variants.
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return `vehicle_${type}_${hash % VEHICLE_VARIANTS}`;
}

function addCanvas(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
}

/** Generate every original game texture at boot. No external image files are required. */
export function generateTextures(scene: Phaser.Scene): void {
  // Buck sprite frames.
  for (const buck of BUCKS) {
    for (const dir of BUCK_DIRECTIONS) {
      for (const anim of BUCK_ANIM_NAMES) {
        const frames = BUCK_ANIMS[anim];
        for (let frame = 0; frame < frames; frame++) {
          const art = makeArt(BUCK_CANVAS, BUCK_CANVAS, 2);
          drawBuckFrame(art.ctx, buck.id, dir, anim, frame);
          addCanvas(scene, `buck_${buck.id}_${dir}_${anim}_${frame}`, art.canvas);
        }
      }
    }
  }

  for (const spec of vehicleArtSpecs()) {
    const art = makeArt(spec.w, spec.h, 2);
    spec.draw(art.ctx, spec.w, spec.h);
    addCanvas(scene, spec.key, art.canvas);
  }

  for (const spec of worldArtSpecs()) {
    const art = makeArt(spec.w, spec.h, 2);
    spec.draw(art.ctx, spec.w, spec.h);
    addCanvas(scene, spec.key, art.canvas);
  }
}

/** Register Phaser animations for every buck frame set. Safe to call more than once. */
export function registerBuckAnimations(scene: Phaser.Scene): void {
  for (const buck of BUCKS) {
    for (const dir of BUCK_DIRECTIONS) {
      for (const anim of BUCK_ANIM_NAMES) {
        const key = buckAnimKey(buck.id, dir, anim);
        if (scene.anims.exists(key)) continue;
        const frames = BUCK_ANIMS[anim];
        const list = Array.from({ length: frames }, (_, frame) => ({
          key: `buck_${buck.id}_${dir}_${anim}_${frame}`,
        }));
        scene.anims.create({
          key,
          frames: list,
          frameRate: BUCK_ANIM_RATE[anim],
          repeat: BUCK_ANIM_REPEAT[anim],
        });
      }
    }
  }
}
