import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { RING } from '@/01-shared';
import { Rng } from '@/02-core';

/**
 * 草、石、土、苔各占一个线性通道，128 表示不改原色。使用相同分辨率的独立
 * 通道代替四格彩色贴图，避免翻转、远端 mip 串色、二次伽马转换与重复砖缝。
 */
export function createLandGroundAtlas(): DataTexture {
  const { size, seed } = RING.groundAtlas;
  const rng = new Rng(seed);
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const grain = rng.next() - 0.5;
    pixels[i] = 128 + grain * 80;
    pixels[i + 1] = 128 + grain * 46;
    pixels[i + 2] = 128 + grain * 118;
    pixels[i + 3] = 128 + grain * 68;
  }
  // 笔触越界时绕回另一侧，重复平铺与 mip 缩小都不露拼接线。
  const offset = (x: number, y: number) => 4 * (((y + size) % size) * size + ((x + size) % size));
  for (let i = 0; i < size * 4; i++) {
    const x = rng.int(0, size - 1),
      y = rng.int(0, size - 1);
    const shade = rng.next() > 0.5 ? 1 : -1;
    for (let k = 0; k < 6; k++) {
      pixels[offset(x + Math.round(k * shade * 0.4), y + k)] = 128 + shade * (80 - 9 * k);
      pixels[offset(x + k, y + Math.floor(k / 4)) + 1] = 128 + shade * (42 - 5 * k);
    }
    if (i % 4) continue;
    for (let dz = -4; dz <= 4; dz++)
      for (let dx = -6; dx <= 6; dx++) {
        const weight = 1 - (dx * dx) / 36 - (dz * dz) / 16;
        if (weight > 0) pixels[offset(x + dx, y + dz) + 3] = 128 + shade * weight * 92;
      }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
