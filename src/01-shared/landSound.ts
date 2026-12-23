/** 程序化自然声按相机与景观的距离渐变；不创建远程音源。 */
export const LAND_SOUND = Object.freeze({
  rainOffset: 4,
  streams: [
    { x: 252, y: 1, z: 16, radius: 72 },
    { x: 264, y: 4, z: -249, radius: 110 },
    { x: 258, y: 0, z: 193, radius: 80 },
  ],
  woods: [
    { x: 0, y: 5, z: -240, radius: 160 },
    { x: -240, y: 22, z: -240, radius: 146 },
    { x: -240, y: 8, z: 240, radius: 122 },
  ],
  pavilion: { x: 314, y: 6, z: 40, radius: 63 },
  updateMs: 200,
  fadeSeconds: 0.6,
  defaultVolume: 0.6,
  water: { x: 28, y: 0, z: 28, radius: 75, highPassHz: 320, lowPassHz: 1800, gain: 0.055 },
  grove: { x: 43, y: 4, z: -8, radius: 85 },
  bell: { x: 63, y: 7, z: -53, radius: 75 },
  bird: { intervalMs: 11000, frequencyHz: 1650, riseHz: 2550, gain: 0.024, duration: 0.32 },
} as const);
