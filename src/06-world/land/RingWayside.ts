import { LAND_REGION_SURFACE_HEIGHT as floor, LAND_WORLD, RING } from '@/01-shared';
import { landTerrainHeight, ringDistance, Rng } from '@/02-core';
import type { RingBatch } from './RingBatch';
import { groveTree } from './RingFlora';
import { crag } from './RingSpring';

const { span, colors: c, eastShore, overlook } = RING;

/** 低竹篱贴着弯路外侧。横竿沿每对桩的实际高差搭接，交叉处压一道深色绑绳。 */
function fence(batch: RingBatch, start: number, side: number, count: number) {
  const pitch = 2.35;
  const axis = (x: number) =>
    -span + RING.bend * Math.sin((x * Math.PI) / RING.half) + side * (RING.width + 1.65);
  for (let i = 0; i <= count; i++) {
    const x = start + pitch * i,
      z = axis(x);
    const y = landTerrainHeight(x, z);
    // 竹桩微倾与高低错落按世界坐标推导；幅度远小于 1.65 m 路缘余量，不侵占可走带。
    const leanX = Math.sin(x * 0.63 + side) * 0.055;
    const leanZ = Math.cos(x * 0.47 - side) * 0.045;
    const height = 1.26 + 0.13 * Math.sin(x) + 0.07 * Math.sin(x * 1.9 + side);
    const post = Math.sin(x * 2.1 + side) > 0.35 ? c.bamboo : c.reed;
    batch.taper(x, y - 0.16, z, 0.09, 0.09, height, 0.9, post, 5, leanX, leanZ);
    if (i === count) continue;
    const nextZ = axis(x + pitch),
      nextY = landTerrainHeight(x + pitch, nextZ);
    for (const h of [0.38, 0.82]) {
      // 相邻两跨横竿错开端点高差与前后位置，打破尺子般笔直的竹篱上沿。
      const sag = Math.sin(x * 0.9 + h * 3 + side) * 0.035;
      const shift = Math.sin(x * 0.7 + h) * 0.02;
      // 从路侧观看的双面横片；竹色上亮下暗，无需实心圆柱。
      const bar = (dx: number, dy: number) =>
        batch.vertex(
          x + dx + leanX * (dx ? 0.3 : 0.6),
          (dx ? nextY : y) + h + dy + (dx ? -sag : sag),
          (dx ? nextZ : z) - side * 0.05 + shift,
          dy ? c.shoot : c.wood,
        );
      batch.quad(bar(0, 0), bar(0, 0.11), bar(pitch, 0.11), bar(pitch, 0));
    }
    batch.box(x + leanX * 0.6, y + 0.78, z + leanZ * 0.6, 0.2, 0.16, 0.2, c.wood);
  }
}

/** 东院墙前做连续起伏的岸丘，沿两侧栽高松。过石桥正中留出对岸暖亭的剪影。 */
function eastBank(batch: RingBatch) {
  const { from, to, spacing, setback, seed } = eastShore;
  const rng = new Rng(seed);
  const east = LAND_WORLD.prototype.east;
  const x = LAND_WORLD.prototype.bounds.maxX - setback;
  for (let z = from; z <= to; z += spacing) {
    // 让出横路，藉路南北的林端藏住墙角。
    if (z > east.route.minZ - spacing && z < east.route.maxZ + spacing) continue;
    const px = x + rng.range(-4, 2);
    const rise = rng.range(3, 8);
    crag(batch, px, floor - 1.5, z, 9, 9, rise);
    const center = Math.abs(z - east.landmark.z) < spacing * 1.55;
    if (!center)
      groveTree(batch, rng.int(1, 65535), px, floor + rise - 3, z, rng.range(8, 17), 'pine');
  }
}

/** 月洞之外按近石、中竹与影壁、远松排三层。中央保留穿行与望山的开口。 */
function moonApproach(batch: RingBatch): void {
  const { x, z } = RING.moon;
  for (const [dx, dz, width] of [
    [-10, 7, 2.6],
    [11, 9, 2.1],
    [-12, 18, 1.8],
  ] as const) {
    const px = x + dx,
      pz = z + dz;
    crag(batch, px, landTerrainHeight(px, pz) - 0.5, pz, width, width * 0.7, 1.6 + width * 0.2);
  }
  for (const [dx, dz, h] of [
    [-15, 13, 11],
    [14, 21, 9],
  ] as const) {
    const px = x + dx,
      pz = z + dz;
    groveTree(batch, 402130 + dz, px, landTerrainHeight(px, pz) - 0.6, pz, h, 'bamboo');
  }
  const wx = x - 16,
    wz = z + 25,
    wy = landTerrainHeight(wx, wz);
  batch.box(wx, wy - 0.2, wz, 7.4, 2.5, 0.6, c.wall);
  batch.box(wx, wy + 2.3, wz, 8.2, 0.28, 1.1, c.tile);
  for (const [dx, dz, h, seed] of [
    [-21, 33, 12, 897224],
    [20, 37, 10, 18042],
  ] as const) {
    const px = x + dx,
      pz = z + dz;
    groveTree(batch, seed, px, landTerrainHeight(px, pz) - 0.6, pz, h, 'pine', true);
  }
}

/** 桥头两侧用低石和斜松收边，过桥回望时前景不再只剩一排栏杆。 */
function bridgeView(batch: RingBatch): void {
  const { centerX: x, minZ, maxZ } = LAND_WORLD.prototype.east.pond.bridge;
  for (const [dx, dz, width] of [
    [-16, minZ + 15, 3.2],
    [-14, maxZ - 13, 2.6],
  ] as const) {
    const px = x + dx,
      pz = dz;
    crag(batch, px, landTerrainHeight(px, pz) - 0.5, pz, width, width * 0.7, 2.1 + width * 0.24);
  }
  for (const [dx, dz, h, seed] of [
    [-19, minZ + 11, 14, 476],
    [-20, maxZ - 7, 11, 3621],
  ] as const) {
    const px = x + dx,
      pz = dz;
    groveTree(batch, seed, px, landTerrainHeight(px, pz) - 0.6, pz, h, 'pine', true);
  }
}

/** 扫描空段后的定点补景。逐项避让可走带，树石仍用原有生成原语。 */
function journeyProps(batch: RingBatch): void {
  for (const [x, z, width] of RING.journey.rocks) {
    if (ringDistance(x, z) < RING.width + 2) continue;
    const y = landTerrainHeight(x, z);
    crag(batch, x, y - 0.42, z, width, width * 0.72, width * 0.62);
  }
  const grow = (items: readonly (readonly number[])[], species: 'pine' | 'apricot' | 'bamboo') => {
    for (const [x, z, h, seed] of items) {
      if (x === undefined || z === undefined || h === undefined || seed === undefined) continue;
      if (ringDistance(x, z) < RING.width + 2) continue;
      groveTree(batch, seed, x, landTerrainHeight(x, z) - 0.5, z, h, species);
    }
  };
  grow(RING.journey.pines, 'pine');
  grow(RING.journey.apricots, 'apricot');
  grow(RING.journey.bamboo, 'bamboo');
}

export function wayside(batch: RingBatch): void {
  for (const [dx, dz, width, height] of overlook.ledges) {
    const x = dx - span,
      z = dz - span;
    crag(batch, x, landTerrainHeight(x, z) - 0.64, z, width, width * 0.56, height + 0.45);
  }
  for (const [dx, dz, h, seed] of overlook.pines) {
    const x = dx - span,
      z = dz - span;
    groveTree(batch, seed, x, landTerrainHeight(x, z) - 0.75, z, h, 'pine', false, true);
  }
  for (const [x, side, count] of RING.fences) fence(batch, x, side, count);
  moonApproach(batch);
  bridgeView(batch);
  journeyProps(batch);
  eastBank(batch);
}
