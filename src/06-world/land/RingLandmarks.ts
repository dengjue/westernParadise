import { LAND_REGION_SURFACE_HEIGHT as floor, RING } from '@/01-shared';
import { landTerrainHeight, type Rng } from '@/02-core';
import type { RingBatch } from './RingBatch';
import { groveTree } from './RingFlora';
import { cascade } from './RingSpring';
import { wayside } from './RingWayside';

const { colors: c, moon, gate } = RING;

/** 双坡瓦顶逐段起翘。瓦口加细边，仰看时有厚度，两侧山面收口。 */
function roof(
  batch: RingBatch,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
): void {
  for (const side of [-1, 1]) {
    for (let i = -8; i < 8; i++) {
      const edge = (j: number, ridge: boolean, rim = false) => {
        const t = j / 8;
        // 沿屋脊错开每片瓦的釉色明暗，打破一整排等亮的瓦垄；不改色相与几何。
        const glaze = 1 + Math.sin((x + t * width) * 0.55 + side * 1.3) * RING.detail.roofTileGlaze;
        return batch.vertex(
          x + t * width * (ridge ? 0.38 : 0.5),
          y + (ridge ? 1.7 : t ** 6 * 0.96) - (rim ? 0.15 : 0),
          z + (ridge ? 0 : (side * depth) / 2),
          rim ? c.gold : ridge ? c.tile : c.dark,
          glaze,
        );
      };
      batch.quad(edge(i, false), edge(i + 1, false), edge(i + 1, true), edge(i, true));
      batch.quad(
        edge(i, false, true),
        edge(i + 1, false, true),
        edge(i + 1, false),
        edge(i, false),
      );
    }
  }
  batch.box(x, y + 1.65, z, width * 0.85, 0.22, 0.26, c.gold);
  for (const end of [-1, 1]) {
    const tip = x + end * width * 0.5;
    batch.triangle(
      batch.vertex(tip, y + 0.96, z - depth / 2, c.dark),
      batch.vertex(x + end * width * 0.38, y + 1.7, z, c.tile),
      batch.vertex(tip, y + 0.96, z + depth / 2, c.dark),
    );
  }
}

/** 朱漆挂饰上下以铜箍束口，细穗朝下。 */
function pendant(batch: RingBatch, x: number, y: number, z: number) {
  batch.box(x, y - 1.7, z, 0.065, 1.75, 0.065, c.gold);
  batch.taper(x, y - 1.25, z, 0.21, 0.21, 0.45, 1.84, c.red, 8);
  batch.taper(x, y - 0.8, z, 0.39, 0.39, 0.45, 0.54, c.amber, 8, 0, 0, 0, c.red);
  for (const dy of [0.39, 1.28]) batch.box(x, y - dy, z, 0.42, 0.09, 0.42, c.gold);
}

function gatehouse(batch: RingBatch): void {
  const { x, z, height } = gate;
  for (const side of [-1, 1]) {
    const px = x + (side * gate.span) / 2;
    batch.taper(px, floor - 0.3, z, 0.51, 0.51, height + 0.3, 1, c.red, 12);
    batch.box(px, floor - 0.16, z, 1.48, 0.8, 1.48, c.rock);
    for (let j = 0; j < 3; j++)
      batch.box(px, floor + height - 1 + j * 0.32, z, 1.5 + j * 0.6, 0.34, 1.2 + j * 0.7, c.wood);
    for (const dy of [0.66, height - 1.2])
      batch.taper(px, floor + dy, z, 0.55, 0.55, 0.16, 1, c.gold, 10);
    pendant(batch, x + side * gate.pendantOffset, floor + height - 0.9, z);
  }
  batch.box(x, floor + height - 1, z, gate.span + 4, 0.85, 0.6, c.red);
  batch.box(x, floor + height - 0.26, z, gate.span + 5, 0.16, 0.76, c.gold);
  batch.box(x, floor + height - 1.46, z, 3.7, 1.48, 0.86, c.gold);
  batch.box(x, floor + height - 1.35, z, 3.48, 1.26, 0.93, c.tile);
  for (const side of [-1, 1]) {
    const pz = z + side * 0.48;
    // 匾心用云头花纹，保持素面，不写字。
    for (let i = -2; i <= 2; i++) {
      const h = 0.78 - Math.abs(i) * 0.23;
      batch.box(x + i * 0.38, floor + height - 0.72 - h / 2, pz, 0.2, h, 0.05, c.gold);
    }
  }
  roof(batch, x, floor + height, z, gate.span + 9, 6);
}

/** 镂空格扇只做双面木条。空隙透见廊外杏花，不需要透明贴图。 */
function lattice(batch: RingBatch, x: number, y: number, z: number, width: number) {
  const half = width / 2;
  const bar = (a: number, b: number, dz: number, dy: number, color: number) => {
    // 按世界坐标错开每根格扇条的漆光，配合瓦垄节奏，不改色相与几何。
    const shade = 1 + Math.sin((z + a) * 0.9 + (y + b) * 0.6) * RING.detail.latticeGlaze;
    const corner = (u: number, v: number) => batch.vertex(x, y + b + v, z + a + u, color, shade);
    batch.quad(corner(0, 0), corner(dz, 0), corner(dz, dy), corner(0, dy));
  };
  for (let i = 0; i <= 8; i++) {
    const pz = -half + (i * width) / 8;
    const frame = i % 4 === 0;
    bar(pz - 0.04, 0, frame ? 0.15 : 0.06, 3.3, frame ? c.red : c.wood);
  }
  for (const h of [0, 0.42, 2.71, 3.15]) bar(-half, h, width, 0.13, c.wood);
  for (let i = 0; i < 8; i++) {
    for (const h of [0.12, 2.84]) bar(-half + ((i + 0.5) * width) / 8, h, 0.065, 0.31, c.gold);
  }
}

/** 一条连檐从墙体伸向来路，格扇和开间交替；在屋檐下仍能看见院外。 */
function coveredWalk(batch: RingBatch, side: number) {
  const { x, z, bays, bayDepth, aisle, eaves } = moon;
  const px = x + side * aisle,
    length = bays * bayDepth;
  const middle = z + length / 2,
    y = floor + eaves;
  batch.box(px, floor - 1, middle, 1.45, 1.28, length, c.rock);
  batch.box(px, y - 0.34, middle, 1.12, 0.4, length, c.wood);
  for (const s of [-1, 1]) {
    const end = px + s * 2.38;
    batch.quad(
      batch.vertex(px, y + 1.38, z, c.tile),
      batch.vertex(px, y + 1.38, z + length, c.tile),
      batch.vertex(end, y, z + length, c.dark),
      batch.vertex(end, y, z, c.dark),
    );
    batch.box(end, y - 0.12, middle, 0.14, 0.18, length, c.gold);
  }
  batch.box(px, y + 1.28, middle, 0.26, 0.26, length + 0.6, c.tile);
  for (let j = 1; j <= bays; j++) {
    const pz = z + j * bayDepth;
    batch.taper(px, floor, pz, 0.26, 0.26, eaves, 1, c.red);
    batch.box(px, floor + 0.28, pz, 0.76, 0.42, 0.76, c.stone);
    batch.box(px, y - 0.62, pz, 1.8, 0.31, 0.82, c.red);
    batch.box(px, y - 0.33, pz, 3.9, 0.32, 0.58, c.wood);
    const center = pz - bayDepth / 2;
    batch.box(px, floor + 1.01, center, 0.24, 0.17, bayDepth, c.red);
    if (j % 2 === 0) lattice(batch, px, floor + 1.16, center, bayDepth);
    else pendant(batch, px - side * 1.52, y, pz);
  }
}

/** 月洞的白墙由圆弧到墙顶/墙脚的四边形生成，圆内真实留空供穿行。 */
function gallery(batch: RingBatch): void {
  const { x, z, radius: r } = moon;
  const center = floor + r * 0.53;
  const count = 64;
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count,
      next = ((i + 1) * Math.PI * 2) / count;
    const edge = Math.sin(angle + Math.PI / count) > 0 ? floor + r * 1.68 : floor - 0.5;
    const point = (a: number, offset: number, outer = false) =>
      batch.vertex(
        x + Math.cos(a) * r,
        outer ? edge : center + Math.sin(a) * r,
        z + offset,
        outer ? c.wall : c.stone,
      );
    for (const side of [-0.35, 0.35]) {
      batch.quad(
        point(angle, side),
        point(next, side),
        point(next, side, true),
        point(angle, side, true),
      );
      // 双侧青砖包口。两条弧带把月洞和白墙分开，圆内不添几何。
      const rim = (a: number, inset: number, color: number) =>
        batch.vertex(
          x + Math.cos(a) * (r + inset),
          center + Math.sin(a) * (r + inset),
          z + side * 1.08,
          color,
        );
      batch.quad(
        rim(angle, 0, c.tile),
        rim(next, 0, c.tile),
        rim(next, 0.37, c.rock),
        rim(angle, 0.37, c.rock),
      );
    }
    batch.quad(point(angle, -0.35), point(angle, 0.35), point(next, 0.35), point(next, -0.35));
  }
  for (const side of [-1, 1]) {
    batch.box(x + side * (r + 6), floor - 0.5, z, 12, r * 1.68 + 0.5, 0.7, c.wall);
    coveredWalk(batch, side);
  }
  roof(batch, x, floor + r * 1.68, z, 38, 4);
  for (const [dx, dz, h, seed] of moon.branches)
    groveTree(
      batch,
      seed,
      x + dx,
      landTerrainHeight(x + dx, z + dz) - 0.55,
      z + dz,
      h,
      'apricot',
      false,
      true,
    );
}

/** 亭基下埋到坡底，柱顶、瓦面与宝顶从同一基准向上量，避免斜坡上露柱或悬顶。 */
function pavilion(batch: RingBatch, x: number, z: number) {
  const { plinth, post, eaves, crown, overhang } = RING.pavilion;
  let low = Infinity,
    high = -Infinity;
  for (const sx of [-plinth, 0, plinth])
    for (const sz of [-plinth, 0, plinth]) {
      const ground = landTerrainHeight(x + sx, z + sz);
      low = Math.min(low, ground);
      high = Math.max(high, ground);
    }
  const y = high + 0.32;
  batch.box(x, low - 0.36, z, plinth * 2, high - low + 0.49, plinth * 2, c.rock);
  batch.box(x, y - 0.21, z, plinth * 2 + 0.3, 0.21, plinth * 2 + 0.3, c.stone);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const px = x + side * post,
        pz = z + end * post;
      batch.taper(px, y, pz, 0.22, 0.22, eaves, 0.88, c.red, 8);
      batch.box(px, y, pz, 0.68, 0.35, 0.68, c.rock);
      batch.box(px, y + eaves - 0.54, pz, 1, 0.42, 1, c.wood);
    }
    batch.box(x + side * post, y + eaves - 0.3, z, 0.4, 0.47, post * 2 + 1.6, c.red);
    batch.box(x, y + eaves - 0.3, z + side * post, post * 2 + 1.6, 0.47, 0.4, c.red);
    batch.box(x + side * post, y + 0.76, z, 0.19, 0.15, post * 2, c.wood);
  }
  // 四坡攒尖：檐口四角扬起，腰部内收，脊金只点在边缘。
  const apex = y + eaves + crown;
  const tip = batch.vertex(x, apex, z, c.tile);
  const count = 32,
    start = batch.count;
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count;
    const u = Math.cos(angle),
      v = Math.sin(angle);
    const radius = overhang / Math.max(Math.abs(u), Math.abs(v));
    const lift = (2 * u * v) ** 6 * 0.74;
    batch.vertex(
      x + radius * u * 0.57,
      y + eaves + 0.45 + lift * 0.34,
      z + radius * v * 0.57,
      c.tile,
    );
    batch.vertex(x + radius * u, y + eaves + lift, z + radius * v, c.dark);
    batch.vertex(x + radius * u, y + eaves + lift - 0.14, z + radius * v, c.gold);
    const point = start + 3 * i,
      next = start + 3 * ((i + 1) % count);
    batch.triangle(tip, next, point);
    batch.quad(point, next, next + 1, point + 1);
    batch.quad(point + 1, next + 1, next + 2, point + 2);
  }
  batch.taper(x, apex - 0.18, z, 0.46, 0.46, 0.44, 0.46, c.gold, 8);
  batch.taper(x, apex + 0.24, z, 0.18, 0.18, 0.64, 0.08, c.gold, 8);
}

/**
 * 九境园林节点：石灯、素面景牌、小亭。全部并入既有 accents 合并网格，
 * 不新增 draw call、材质或贴图；只做建筑美学，不放文字与仪式内容。
 */
function gardenNodes(batch: RingBatch): void {
  for (const node of RING.gardenNodes) {
    // 配置给出最终落点，避免把芦汀灯座再次沿对角线推出岸外。
    const { x: px, z: pz } = node;
    const y = landTerrainHeight(px, pz);
    if (node.kind === 'lantern') {
      batch.box(px, y - 0.45, pz, 1.4, 0.78, 1.4, c.rock);
      batch.taper(px, y + 0.3, pz, 0.31, 0.31, 1.33, 0.62, c.rock, 6);
      batch.box(px, y + 1.56, pz, 1.02, 0.19, 1.02, c.tile);
      batch.box(px, y + 1.73, pz, 0.72, 0.78, 0.72, c.amber);
      for (const sx of [-0.35, 0.35])
        for (const sz of [-0.35, 0.35])
          batch.box(px + sx, y + 1.72, pz + sz, 0.1, 0.83, 0.1, c.rock);
      batch.disc(px, y + 2.5, pz, 0.9, 8, c.tile, c.rock, 0.23);
      batch.taper(px, y + 2.65, pz, 0.17, 0.17, 0.32, 0.3, c.stone, 6);
    } else if (node.kind === 'plaque') {
      for (const side of [-1, 1]) batch.box(px + side * 1.2, y - 0.4, pz, 0.23, 3.6, 0.23, c.wood);
      batch.box(px, y + 1.6, pz, 2.8, 1.3, 0.25, c.gold);
      batch.box(px, y + 1.73, pz, 2.54, 1.04, 0.29, c.red);
      batch.box(px, y + 2.99, pz, 3.32, 0.21, 0.72, c.tile);
    } else pavilion(batch, px, pz);
  }
}

export function landmarks(batch: RingBatch, rng: Rng): void {
  gatehouse(batch);
  gallery(batch);
  cascade(batch, rng);
  gardenNodes(batch);
  wayside(batch);
}
