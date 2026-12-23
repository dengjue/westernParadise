import { describe, expect, it } from 'vitest';
import { LAND_LIGHT, LAND_TIMES, skyStarStrength } from '@/01-shared';

/** 天空星光强度必须跟随三时段权重；纯函数便于在无浏览器环境回归。 */
describe('云水九境天空时段', () => {
  it('三档离散权重的星光强度与时段相符', () => {
    const weights = (id: (typeof LAND_TIMES)[number]) =>
      LAND_TIMES.map((time) => Number(time === id));
    expect(skyStarStrength(weights('noon'))).toBe(0);
    expect(skyStarStrength(weights('dawn'))).toBeCloseTo(0.14, 6);
    expect(skyStarStrength(weights('dusk'))).toBeCloseTo(0.3, 6);
  });

  it('过渡中的混合权重得到连续强度，不会跳变', () => {
    expect(skyStarStrength([0, 0.5, 0.5])).toBeCloseTo(0.15, 6);
    expect(skyStarStrength([0.5, 0.5, 0])).toBeCloseTo(0.07, 6);
    expect(skyStarStrength([])).toBe(0);
  });

  it('三档天空色彼此不同且暮色最暖', () => {
    const names = LAND_TIMES.map((id) => LAND_LIGHT[id].label);
    expect(new Set(names).size).toBe(3);
    const warmth = (hex: number) => ((hex >> 16) & 255) - (hex & 255);
    expect(warmth(LAND_LIGHT.dusk.horizon)).toBeGreaterThan(warmth(LAND_LIGHT.noon.horizon));
  });
});
