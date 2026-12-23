import { LAND_WORLD } from '@/01-shared';
import { landTerrainHeight, resolveLandRegionSeed, Rng } from '@/02-core';
import { landmarks } from '@/06-world/land/RingLandmarks';
import { landscape } from '@/06-world/land/RingLandscape';
import { RingBatch } from '@/06-world/land/RingBatch';
import { MeshBasicMaterial } from 'three';

/** 沿外环每 12 米取样，统计 14 米内高出地面的顶点（树、石、亭），定位空段。 */
const batch = new RingBatch();
landmarks(batch, new Rng(37));
for (const region of LAND_WORLD.regions) {
  if (region.id === 'core-court' || region.id === 'east-water-court') continue;
  const local = landscape(region, resolveLandRegionSeed(37, region.id)!);
  const geometry = local.mesh(new MeshBasicMaterial(), region.id).geometry;
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    if (y - landTerrainHeight(x, z) > 1.4) batch.vertex(x, y, z, 0xffffff);
  }
}
const landmarksMesh = batch.mesh(new MeshBasicMaterial(), 'features').geometry;
const all = landmarksMesh.getAttribute('position');
const points: [number, number][] = [];
for (let i = 0; i < all.count; i++) points.push([all.getX(i), all.getZ(i)]);

const segments: [string, number, number, number, number][] = [
  ['西南→西', -240, 240, -240, 61],
  ['西→西北', -240, 61, -240, -240],
  ['西北→北', -240, -240, 0, -240],
  ['北→东北', 0, -240, 240, -240],
  ['东南→南', 240, 180, 0, 240],
  ['南→西南', 0, 240, -240, 240],
];
for (const [label, x0, z0, x1, z1] of segments) {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const report: string[] = [];
  for (let t = 0; t <= 1.0001; t += 12 / length) {
    const x = x0 + (x1 - x0) * t,
      z = z0 + (z1 - z0) * t;
    let count = 0;
    for (const [px, pz] of points) if (Math.hypot(px - x, pz - z) < 14) count++;
    if (count < 30) report.push(`${Math.round(t * length)}m:${count}`);
  }
  console.log(label, '低密度点', report.join(' ') || '无');
}
