import { RING } from '@/01-shared';
import { Rng } from '@/02-core';

/**
 * 给不透明庭树叶图的空闲 Alpha 画两枚笔刷。写入反相覆盖率，最低保留 1/4，
 * 防止浏览器预乘透明度时清空叶脉 RGB；原有叶色、法线贴图仍只读 RGB。
 */
export function paintGroveMask(ctx: CanvasRenderingContext2D): void {
  const { size, height, seed } = RING.brush;
  const image = ctx.getImageData(0, 0, size, height);
  const pixels = image.data;
  const rng = new Rng(seed);
  // 沿笔势逐点盖印短椭圆，叶尖比叶心窄，笔触相交时保留最上层的明暗。
  function stroke(x: number, y: number, angle: number, length: number, width: number, ink: number) {
    const u = Math.cos(angle),
      v = Math.sin(angle);
    const start = y < size ? 2 : size + 2;
    const end = y < size ? size - 2 : height - 2;
    for (let i = -length; i <= length; i++) {
      const radius = width * (1 - (i / length) ** 2);
      for (let j = -radius; j <= radius; j++) {
        const px = Math.round(x + u * i - v * j),
          py = Math.round(y + v * i + u * j);
        if (px < 2 || px >= size - 2 || py < start || py >= end) continue;
        pixels[(py * size + px) * 4 + 3] = 255 - ink;
      }
    }
  }

  // 簇花由中心向外长出，几团之间留天光；碎笔压在大笔上，近看有花瓣层次。
  for (let i = 0; i < 38; i++) {
    const angle = i * 2.4,
      r = Math.sqrt(i / 38) * 91;
    const x = size / 2 + Math.cos(angle) * r;
    const y = size / 2 + Math.sin(angle) * r * 0.82;
    stroke(x, y, angle, 23, 20, rng.int(75, 138));
    for (let j = 0; j < 42; j++) {
      const a = rng.range(0, 2 * Math.PI),
        d = rng.range(7, 34);
      stroke(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        a,
        rng.int(3, 8),
        rng.int(2, 5),
        rng.int(58, 190),
      );
    }
  }
  // 竹梢的左端在半高处接竿，分成几根下垂的小枝。
  for (let i = 0; i < 5; i++) {
    const angle = (i - 2) * 0.13,
      length = rng.int(125, 222);
    const mid = (size + height) / 2;
    stroke(length / 2, mid + (Math.sin(angle) * length) / 2, angle, length / 2, 1.7, 150);
    for (let j = 1; j <= 9; j++) {
      const x = (length * j) / 10,
        y = mid + Math.tan(angle) * x;
      const tilt = angle + (j % 2 ? -1 : 1) * rng.range(0.26, 1.1);
      const r = rng.int(14, 29);
      stroke(
        x + Math.cos(tilt) * r,
        y + Math.sin(tilt) * r,
        tilt,
        r,
        rng.range(2, 4.8),
        rng.int(85, 190),
      );
    }
  }
  ctx.putImageData(image, 0, 0);
}
