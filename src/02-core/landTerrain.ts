import { RING } from '@/01-shared';
import { ringDistance, ringHeight } from './landRing';

const { half, span, coast, falls } = RING;

/**
 * 水院岸线相对可走带的距离：负值代表已下切到岸缘。
 * 渲染地形、岸边植被和野外落脚判定共用同一条线，避免三者各自漂移。
 */
export function landBankDistance(x: number, z: number): number {
  const reveal = Math.max(0, coast.open - z);
  return Math.min(
    x - coast.bank - reveal * reveal * 0.025 + Math.sin(z * 0.18) * 1.5,
    z - coast.inlet,
    coast.end - z + Math.sin(x * 0.13) * 3,
    coast.far - x,
  );
}

/**
 * 九境野外任意水平坐标处的自然地形表面高度。
 *
 * 可走带内只取基准面，离开带外才叠加缓丘；瀑布沟谷和水院浅滩保持原高，
 * 以免坡脚悬空。渲染网格、行走高度和飞行落点都必须调用这个函数，
 * 不允许各自复制公式——否则会出现「看得见地面却落不下去」。
 */
export function landTerrainHeight(x: number, z: number, distance = ringDistance(x, z)): number {
  const weight = Math.min(1, Math.max(0, (distance - RING.width - 4) / 14));
  const base = ringHeight(x, z);
  if (Math.abs(x - falls.x) < 20 && z > falls.z && z < -span + 5) return base;
  if (x >= half && z >= half) {
    const bank = landBankDistance(x, z);
    if (bank > -3)
      return (
        base -
        Math.min(4, Math.max(0, bank + 3) * 0.95) * Math.min(1, Math.max(0, (distance - 5) / 3))
      );
  }
  const rolling =
    Math.sin(x * 0.082 + z * 0.018) * Math.cos(z * 0.093) + Math.sin(z * 0.16 + x * 0.1) * 0.35;
  const relief = z > half && Math.abs(x) < half ? 2.8 : 1.35;
  // 低频缓丘让野外地面不再是一张平面；幅度受权重约束，铺装带内完全不生效。
  const { frequencyX, frequencyZ, amplitude } = RING.landscape.undulation;
  const undulation =
    Math.sin(x * frequencyX + Math.cos(z * frequencyZ * 0.7) * 1.6) *
    Math.cos(z * frequencyZ - x * frequencyX * 0.5);
  return base + weight * ((rolling + 0.68) * relief + undulation * amplitude);
}
