import { LAND_REGION_SURFACE_HEIGHT as floor, RING } from '@/01-shared';
import type { Rng } from '@/02-core';
import type { RingBatch } from './RingBatch';
import { groveTree } from './RingFlora';

const { colors: c, falls, surface } = RING;

/** 山石以一大一小两道折肩收顶。共用一条斜向岩理，上沿生苔，下壁收进水色。 */
export function crag(
  batch: RingBatch,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  moss = true,
  wet = false,
): void {
  const sides = falls.rockSides;
  const phase = x * 0.53 + z * 0.7;
  const tilt = Math.sin(phase) * width * 0.32;
  for (let layer = 0; layer < 4; layer++) {
    const t = [0, 0.56, 0.89, 1][layer]!;
    const scale = [1, 0.94, 0.78, 0.54][layer]!;
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides + phase;
      const edge = Math.sin(angle * 4 + phase + t);
      const radius = scale * (1 + edge * 0.21);
      const tone = layer === 3 ? (moss ? c.lichen : c.rim) : layer === 2 ? c.rock : c.crag;
      // 贴水岩石只在底部两层压向深青，干岩与崖松承托石保持原色。
      const wetBlend = wet && layer < 2 ? (layer === 0 ? 0.45 : 0.18) : 0;
      // 大块色斑按世界坐标错开，崖壁与岸石不再整片同一明暗；只乘顶点明暗。
      const patina = 1 + Math.sin(phase * 2.3 + t * 3.1 + angle) * RING.falls.cragPatina;
      const point = batch.vertex(
        x + tilt * t + Math.cos(angle) * width * radius,
        y + height * t * (1 + Math.sin(angle * 3 + phase) * 0.045),
        z + Math.sin(angle) * depth * radius,
        tone,
        (0.8 + 0.25 * edge + 0.16 * t) * patina,
        0,
        surface.rock,
        undefined,
        wet ? c.dark : undefined,
        wetBlend,
      );
      if (layer > 0) {
        const next = i + 1 === sides ? point - i : point + 1;
        batch.quad(point - sides, point, next, next - sides);
      }
    }
  }
  const tip = batch.vertex(
    x + tilt,
    y + height * 1.04,
    z,
    moss ? c.light : c.rim,
    1,
    0,
    surface.rock,
  );
  for (let i = 0; i < sides; i++)
    batch.triangle(tip - sides + i, tip, tip - sides + ((i + 1) % sides));
}

/** 一条水绢从岩唇翻出、顺势下坠、在末端散开。各股流量和高度有差，不做整扇水帘。 */
function ribbon(
  batch: RingBatch,
  x: number,
  top: number,
  z: number,
  width: number,
  phase: number,
  color: number,
) {
  const drop = falls.height / 2;
  const start = batch.count;
  for (let row = 0; row <= 4; row++) {
    const t = row / 4;
    const px = x + t * (Math.sin(phase * 1.7) * 0.2 - 0.43);
    const y = top - drop * t * t + (1 - t) * Math.sin(phase) * 0.25;
    const pz = z + (row === 0 ? -0.7 : t * 2.35) + Math.sin(phase * 3) * 0.14;
    const w = width * (0.57 + 0.43 * t * t);
    const tone = row === 4 ? c.spray : row === 0 ? c.flow : color;
    const wave = falls.ribbonWave;
    for (const side of [-1, 1]) {
      // 左右边缘按行与相位错开小幅横波；顶行 t=0 垂向不动，水绢仍贴住岩唇。
      const ripple = Math.sin(phase * 4.3 + row * 1.65 + side * 1.1);
      batch.vertex(
        px + w * side + ripple * wave.cross,
        y + ripple * wave.drop * t,
        pz + Math.cos(phase * 2.9 + row * 1.2 + side) * wave.cross,
        tone,
        1.14 + side * 0.1 + ripple * wave.shade,
        0,
        surface.water,
      );
    }
    if (row) {
      const end = start + 2 * row;
      batch.quad(end - 2, end - 1, end + 1, end);
    }
  }
}

/** 水潭外沿贴地收细，亮色破圈只在落水一侧聚集；没有另一层反射面。 */
function basin(batch: RingBatch, x: number, y: number, z: number, radius: number, rng: Rng) {
  // 潭面与流水共用表面编码，得到细微水纹；外沿压向湿岩色，不再是亮绿圆盘。
  const center = batch.vertex(x, y, z, c.lagoon, 0.96, 0, surface.water);
  const count = 36;
  for (let i = 0; i < count; i++) {
    const a = (i * Math.PI * 2) / count;
    const r = radius * (1 + 0.08 * Math.sin(a * 5) + 0.05 * Math.cos(a * 9));
    const edge = batch.vertex(
      x + Math.cos(a) * r,
      y,
      z + Math.sin(a) * r * 0.53,
      c.shallows,
      0.84 + 0.16 * Math.sin(a * 3 + z * 0.4),
      0,
      surface.water,
      undefined,
      c.rock,
      0.62,
    );
    batch.triangle(center, center + 1 + ((i + 1) % count), edge);
  }
  for (let i = 0; i < 56; i++) {
    const px = x + rng.range(-0.81, 0.81) * radius;
    const pz = z + rng.range(-0.14, 0.34) * radius;
    const r = rng.range(0.18, 0.8);
    // 泡沫按自身世界坐标错开朝向并带轻微波光，不消耗 RNG、不增图元。
    const angle = (px * 0.73 + pz * 1.17) * Math.PI;
    const ca = Math.cos(angle),
      sa = Math.sin(angle);
    const glint = 1 + Math.sin(px * 1.9 + pz * 2.3) * falls.foamGlint;
    batch.triangle(
      batch.vertex(px - r * ca, y + 0.012, pz - r * sa, c.flow, 0.92 * glint),
      batch.vertex(px + r * ca, y + 0.012, pz + r * sa, c.foam, 0.86 * glint),
      batch.vertex(
        px - r * sa * 0.16,
        y + 0.012,
        pz + r * ca * 0.16,
        i % 3 === 0 ? c.spray : c.flow,
        0.95 * glint,
      ),
    );
  }
}

/** 东北水口。保留原两级总落差和潭前主路，所有岩石、水线和崖松仍在地标批次。 */
export function cascade(batch: RingBatch, rng: Rng): void {
  const { x, z, height, width } = falls;
  for (let i = 0; i < falls.cliffCount; i++) {
    const dx = rng.range(-22, 22);
    const rise = height + rng.range(2, 10) - Math.abs(dx) * 0.42;
    crag(batch, x + dx, floor - 3, z + rng.range(-12, 1), rng.range(3, 6), 5, rise, i % 3 !== 0);
  }
  // 固定泉眼与每棵崖松的承托石，不能依赖种子随机出的背山刚好遮住水源和树根。
  crag(batch, x + 1, floor - 1, z + 1, width, 6, height + 4, false, true);
  for (const [dx, dz, rise] of falls.trees) {
    crag(batch, x + dx, floor - 1, z + dz, 4.7, 4.1, height * 0.73);
    groveTree(batch, rng.int(1, 65535), x + dx, floor + height * 0.59, z + dz, rise, 'pine');
  }
  for (const [level, streams] of falls.streams.entries()) {
    const top = floor + height * (1 - level / 2),
      bottom = top - height / 2;
    const lip = z + 8 + level * 5;
    // 岩唇横向起伏，背后补实体；上潭到下一级岩唇之间由平水连接。
    crag(batch, x, floor - 1, lip - 4.5, width * 0.82, 5.6, top - floor + 0.36, false, true);
    batch.box(x, floor - 0.5, lip - 2.5, width * 1.15, top - floor + 0.38, 5, c.crag, surface.rock);
    basin(batch, x, bottom + 0.045, lip + 2.4, level ? falls.basinRadius : width * 0.64, rng);
    for (const [offset, breadth, count] of streams) {
      const pitch = breadth / count;
      for (let i = 0; i < count; i++) {
        const px = x + offset + pitch * (i + 0.5 - count / 2);
        const tone = i % 4 === 0 ? c.flow : i % 3 === 0 ? c.spray : c.foam;
        ribbon(batch, px, top, lip, pitch * rng.range(0.76, 1.16), px, tone);
        const foam = rng.range(0.22, 0.65);
        batch.disc(
          px - 0.45,
          bottom + foam * 0.36,
          lip + rng.range(2.2, 2.85),
          foam,
          5,
          c.spray,
          c.flow,
          0.35,
        );
      }
    }
    for (let i = 0; i < 8; i++) {
      const px = x + (i - 3.5) * 1.53;
      crag(batch, px, top - 1.12, lip - 0.46, 1.18, 0.86, rng.range(0.76, 1.18), i % 3 === 0, true);
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 10; i++) {
        const dx = rng.range(7.3, 17) * side;
        const size = rng.range(1.5, 3.6);
        crag(
          batch,
          x + dx,
          floor - 1,
          lip + rng.range(-4, 4),
          size * 1.25,
          size,
          rng.range(2, 6) + (level ? 0 : 6),
          i % 3 !== 0,
          true,
        );
      }
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const a = i * 0.105;
      const px = x + side * Math.cos(a) * falls.basinRadius;
      const pz = z + 15.4 + Math.sin(a) * falls.basinRadius * 0.53;
      const size = rng.range(0.48, 1.5);
      crag(batch, px, floor - 0.26, pz, size, size * 0.86, size * 0.89, i % 3 !== 0, true);
    }
}
