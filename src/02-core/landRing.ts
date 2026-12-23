import { LAND_REGION_SURFACE_HEIGHT, RING } from '@/01-shared';

const { span, half, bend, westElbow, westJoin, southJoin, northJoin } = RING;

/** 点到轴线的横向距离，路面着色、种树留白、行走内缩共用。 */
export function ringDistance(x: number, z: number): number {
  if (Math.max(Math.abs(x), Math.abs(z)) <= half) {
    return Math.min(
      Math.max(Math.abs(x), Math.min(z - northJoin, southJoin - z)),
      Math.max(Math.abs(z), x - westElbow),
      Math.max(Math.abs(x - westElbow), -z, z - 83),
      Math.max(Math.abs(z - 83), westElbow - x, x - westJoin),
    );
  }
  const waveX = bend * Math.sin((Math.PI * x) / half);
  const waveZ = bend * Math.sin((Math.PI * z) / half);
  return Math.min(
    Math.max(Math.abs(z - span - waveX), Math.abs(x) - span),
    Math.max(Math.abs(z + span - waveX), Math.abs(x) - span),
    Math.max(Math.abs(x + span - waveZ), Math.abs(z) - span),
    Math.max(Math.abs(x - span - waveZ), Math.abs(z) - span, half - Math.abs(z)),
    Math.max(Math.abs(x - waveZ), Math.abs(z) - span, half - Math.abs(z)),
    Math.max(Math.abs(z - waveX), -span - x, x + half),
  );
}

/** 平滑钟形曲面在半径边缘坡度归零，两个山坡与平路无台阶。 */
function hill(dx: number, dz: number, radius: number): number {
  return Math.max(0, 1 - (dx * dx + dz * dz) / (radius * radius)) ** 2;
}
export function ringHeight(x: number, z: number): number {
  return (
    LAND_REGION_SURFACE_HEIGHT +
    RING.hillRise * hill(x + span, z + span, RING.hillRadius) +
    RING.slopeRise * hill(x + span, z - span, RING.slopeRadius)
  );
}
