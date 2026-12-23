import type { QualityTier, TimeOfDayId } from '@/00-types';

export const LAND_TIMES = ['dawn', 'noon', 'dusk'] as const;

/**
 * 晨昏星空的可见强度，按三个时段的混合权重线性求和。
 * 正午为零，暮色略强于晨光；着色器据此淡入淡出，过渡时不会跳变。
 */
export function skyStarStrength(weights: ArrayLike<number>): number {
  return (
    (weights[LAND_TIMES.indexOf('dawn')] ?? 0) * 0.14 +
    (weights[LAND_TIMES.indexOf('dusk')] ?? 0) * 0.3
  );
}

/** 光照、空气透视与材质共用的美术参数；颜色均为 sRGB 输入，混合时转为线性空间。 */
export const LAND_ATMOSPHERE = Object.freeze({
  transitionMs: 3200,
  flock: { count: 9, center: [-20, 46, -105], spacing: 5, speed: 0.052, radius: 48 },
  koi: { center: [19, 40], radius: 4.2, speed: 0.19, fade: 32 },
  sky: { radius: 1400, cloudSpeed: 0.002, cloudStrength: 0.8, shaft: 0.4, gradientHeight: 0.51 },
  // 山脚留月白，山腰以上减薄雾层，保留三重山脊的明度差。
  haze: { start: 86, density: 0.00285, heightFalloff: 0.024 },
  water: {
    extent: 5000,
    reflection: 0.39,
    fresnel: 0.44,
    highlight: 0.52,
    glint: 0.86,
    // 东南水岸的近岸反射衰减：与地形水线压暗衔接，不新增采样。
    shoreFade: 0.4,
    shoreWidth: 8,
    shoreTone: 0.62,
  },
  shadow: { span: 114, near: 1, far: 560, bias: -0.00008, normalBias: 0.025 },
  fill: { sky: 0xe1eff2, ground: 0x92a6a2, color: 0xf1f4ee, position: [45, 65, 95] },
  interior: { color: 0xffe0ae, intensity: 105, distance: 44, position: [0, 13, -40] },
  contact: { textureSize: 128, opacity: 0.22, color: 0x22372e, radiusRatio: 2.35, lift: 0.012 },
  // PMREM 已做 roughness 预滤波；sigma=0 避免额外两次初始 cube blur pass。
  environment: { size: 256, blur: 0, intensity: 0.68 },
} as const);

/** 第三人称离线 PMREM 图集与随包 gzip 数据的版本化布局。 */
export const LAND_PMREM_ATLAS = Object.freeze({
  maxMipSize: 128,
  minMipSize: 8,
  channelCount: 3,
  rgbaChannelCount: 4,
  bytesPerChannel: 2,
  compressedBytes: 429_554,
  decodedBytes: 2_356_992,
  base64CharsPerSlice: 262_144,
  bytesPerDecodeSlice: 524_288,
  rowsPerDecodeSlice: 128,
} as const);

export const LAND_LIGHT_QUALITY: Readonly<Record<QualityTier, { shadowHz: number }>> = {
  low: { shadowHz: 0 },
  medium: { shadowHz: 0 },
  high: { shadowHz: 20 },
  ultra: { shadowHz: 24 },
};

export const LAND_LIGHT: Readonly<
  Record<
    TimeOfDayId,
    {
      label: string;
      top: number;
      horizon: number;
      fog: number;
      sun: number;
      sunIntensity: number;
      ambient: number;
      fill: number;
      exposure: number;
      sunPosition: readonly [number, number, number];
    }
  >
> = Object.freeze({
  dawn: {
    label: '晨光',
    top: 0x4389a8,
    horizon: 0xffcca0,
    fog: 0xd6eae2,
    sun: 0xffdcb0,
    sunIntensity: 2.65,
    ambient: 1.5,
    fill: 0.95,
    exposure: 0.95,
    sunPosition: [-100, 90, -120],
  },
  noon: {
    label: '晴昼',
    top: 0x428fbe,
    horizon: 0xd4e7e6,
    fog: 0xc8e0e0,
    sun: 0xfff6e2,
    sunIntensity: 3,
    ambient: 1.65,
    fill: 0.85,
    exposure: 0.92,
    sunPosition: [-100, 170, 70],
  },
  dusk: {
    label: '落照',
    top: 0x495d80,
    horizon: 0xe6a778,
    fog: 0xcbbcb5,
    sun: 0xffc28c,
    sunIntensity: 2.6,
    ambient: 1.35,
    fill: 1.05,
    exposure: 0.94,
    sunPosition: [-130, 75, -105],
  },
});
