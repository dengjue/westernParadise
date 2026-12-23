import { describe, expect, it } from 'vitest';
import { LAND_ATMOSPHERE, RING } from '@/01-shared';
import { landBankDistance } from '@/02-core';
import { WATER_FRAGMENT } from '@/06-world/land/Atmosphere';

describe('水岸反射与地形岸线同源', () => {
  it('着色器中的岸线常数与 RING.coast 一致，并只在东南象限生效', () => {
    const { coast, half } = RING;
    const water = LAND_ATMOSPHERE.water;
    expect(WATER_FRAGMENT).toContain(`if(p.x>${half}.0 && p.y>${half}.0)`);
    expect(WATER_FRAGMENT).toContain(`max(0.,${coast.open}.0-p.y)`);
    expect(WATER_FRAGMENT).toContain(`p.x-${coast.bank}.0-reveal*reveal*.025+sin(p.y*.18)*1.5`);
    expect(WATER_FRAGMENT).toContain(`p.y-${coast.inlet}.0`);
    expect(WATER_FRAGMENT).toContain(`${coast.end}.0-p.y+sin(p.x*.13)*3.`);
    expect(WATER_FRAGMENT).toContain(`${coast.far}.0-p.x`);
    expect(WATER_FRAGMENT).toContain(`lip*${water.shoreFade}`);
    expect(water.shoreFade).toBeGreaterThan(0);
    expect(water.shoreFade).toBeLessThan(1);
  });

  it('着色器的距岸公式与地形 landBankDistance 逐点相同', () => {
    const { coast } = RING;
    const glslBank = (x: number, z: number) => {
      const reveal = Math.max(0, coast.open - z);
      return Math.min(
        x - coast.bank - reveal * reveal * 0.025 + Math.sin(z * 0.18) * 1.5,
        z - coast.inlet,
        coast.end - z + Math.sin(x * 0.13) * 3,
        coast.far - x,
      );
    };
    for (const [x, z] of [
      [240, 180],
      [246, 167],
      [250, 205],
      [270, 140],
      [300, 220],
      [258, 248],
    ] as const)
      expect(glslBank(x, z)).toBeCloseTo(landBankDistance(x, z), 10);
  });
});
