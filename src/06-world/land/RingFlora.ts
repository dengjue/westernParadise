import { RING } from '@/01-shared';
import { Rng, type LandRegion } from '@/02-core';
import type { RingBatch } from './RingBatch';

const { colors: c, surface, landscape } = RING;
type Species = 'apricot' | 'pine' | 'bamboo' | 'broadleaf';

/** 枝条两端都埋在相邻体内。只做三棱侧面，省下的封盖面留给花冠轮廓。 */
function branch(
  batch: RingBatch,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  radius: number,
  color: number,
): void {
  const start = batch.count;
  // 斜枝的截面沿生长方向偏转，接近水平时仍有可见的厚度。
  const length = Math.hypot(dx, dy, dz);
  // 由世界坐标推导一个小肘部与三棱侧面的折角：两环按方位错开后，
  // 每个侧面沿对角线折出弧度，直杆因此在近景读成带枝节的弯枝。
  // 幅度不超过半径，枝条两端仍埋在树干与花簇内；顶点与三角形数完全不变。
  // 近景枝段稍增弯折后少一点直杆感；最终位移仍受半径限制，端点继续埋在相邻构件内。
  const bend = Math.min(radius * 1.4, length * RING.crownVariety.branchBend);
  const elbow = Math.sin(x * 0.9 + y * 0.7 + z * 1.1) * bend;
  const px = -dz / length,
    pz = dx / length;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const u = Math.cos(a) * radius,
      v = Math.sin(a) * radius;
    const lift = -(u * dx + v * dz) / length;
    const fold = Math.sin(a * 2 + 0.7) * bend * 0.55;
    batch.vertex(
      x + px * (elbow + fold) + u,
      y + lift,
      z + pz * (elbow + fold) + v,
      color,
      0.64,
      0,
      surface.bark,
    );
    batch.vertex(
      x + dx + px * (fold - elbow) + u * 0.45,
      y + dy + lift * 0.45,
      z + dz + pz * (fold - elbow) + v * 0.45,
      color,
      1.1,
      0,
      surface.bark,
    );
    const base = start + i * 2;
    const next = start + ((i + 1) % 3) * 2;
    batch.quad(base, base + 1, next + 1, next);
  }
}

/** 一张带倾角的簇叶片。水平梢与斜梢相交，仰视和飞行时都能读出轮廓。 */
export function spray(
  batch: RingBatch,
  x: number,
  y: number,
  z: number,
  radius: number,
  depth: number,
  angle: number,
  tilt: number,
  lit: number,
  shade: number,
  bamboo = false,
  dim = 1,
): void {
  const u = Math.cos(angle),
    v = Math.sin(angle);
  const split = 1 - RING.brush.size / RING.brush.height;
  const dx = Math.sin(tilt) * depth,
    dy = Math.cos(tilt) * depth;
  const corner = (side: number, top: number) => {
    const reach = (bamboo ? side + 1 : side) * radius;
    // 复用 uv.x 的负区间编码 u；CanvasTexture 翻转后，贴图上方位于高 v。
    return batch.vertex(
      x + u * reach - v * dx * top,
      y + dy * top,
      z + v * reach + u * dx * top,
      top > 0 ? lit : shade,
      (top > 0 ? 1.4 : 0.92) * dim,
      side < 0 ? -1 : -2,
      bamboo
        ? top > 0
          ? split - 1 / RING.brush.height
          : 0
        : top > 0
          ? 1
          : split + 1 / RING.brush.height,
    );
  };
  batch.quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
}

/** 远景用共边的偏心亮顶与暗底，保留体积，不采样笔刷。 */
function tuft(
  batch: RingBatch,
  x: number,
  y: number,
  z: number,
  radius: number,
  depth: number,
  angle: number,
  lit: number,
  shade: number,
  count = 5,
): void {
  const kind = surface.canopy;
  // 远林去重复：顶偏心方向与冠缘折皱都由世界坐标推导，相邻树冠不再共用同一朝向与三瓣轮廓；
  // 只改已有顶点位置与顶点色，顶点数和三角形数不变，树位与 RNG 流也不动。
  const lean = x * 0.11 + z * 0.17 + angle * 0.25;
  const sway = Math.sin(x * 0.37 - z * 0.29);
  const top = batch.vertex(
    x + Math.cos(lean) * radius * 0.22,
    y + depth * (1.06 + sway * 0.14),
    z + Math.sin(lean) * radius * 0.22,
    lit,
    1.28,
    0,
    kind,
  );
  const bottom = batch.vertex(
    x - Math.cos(lean) * radius * 0.08,
    y - depth * (0.68 + Math.abs(sway) * 0.12),
    z - Math.sin(lean) * radius * 0.08,
    shade,
    0.75,
    0,
    kind,
  );
  const start = batch.count;
  const darkPhase = Math.round(x + z);
  for (let i = 0; i < count; i++) {
    const a = angle + (i * Math.PI * 2) / count;
    // 双频错相：低频定主枝伸展，高频定冠缘缺口，避免固定三瓣剪影反复出现。
    const fold =
      Math.sin(a * 3 + x * 1.6 + z) * 0.62 + Math.sin(a * 2 - x * 0.7 + y * 0.9 + z * 0.4) * 0.38;
    const r = radius * (1 + fold * 0.21);
    const rim = batch.vertex(
      x + r * Math.cos(a),
      y + fold * depth * 0.36 + sway * depth * 0.06,
      z + r * Math.sin(a),
      (i + darkPhase) % 3 === 0 ? shade : lit,
      0.87 + 0.15 * fold,
      0,
      kind,
    );
    const next = start + ((i + 1) % count);
    batch.triangle(top, next, rim);
    batch.triangle(bottom, rim, next);
  }
}

/** 竹叶在同一个枝点出发，各向伸展。用共享叶根和尖叶替换悬空的平行四边形。 */
function bamboo(
  batch: RingBatch,
  rng: Rng,
  x: number,
  y: number,
  z: number,
  h: number,
  distant: boolean,
) {
  const spread = landscape.bambooSpread;
  for (let i = 0; i < 3; i++) {
    const px = x + rng.range(-spread, spread),
      pz = z + rng.range(-spread, spread);
    const dx = rng.range(-spread, spread),
      dz = rng.range(-spread, spread);
    const height = h * rng.range(0.68, 1.08);
    const azimuth = rng.range(0, Math.PI * 2);
    branch(batch, px, y, pz, dx, height, dz, distant ? 0.16 : 0.11, i ? c.bamboo : c.leaf);
    for (let j = distant ? 2 : 0; j < 3; j++) {
      const t = 1 - (2 - j) * (0.25 + i * 0.03);
      const bx = px + dx * t,
        by = y + height * t,
        bz = pz + dz * t;
      const root = distant ? batch.vertex(bx, by, bz, c.pine, 1, 0, surface.blade) : 0;
      for (let k = 0; k < 3; k++) {
        const angle = azimuth + j * 2.4 + k * 2.05;
        const length = 2.4 + Math.sin(angle * 3.8) * 0.62;
        if (!distant) {
          spray(
            batch,
            bx,
            by,
            bz,
            length / 2,
            length * 0.28,
            angle,
            Math.sin(angle),
            k ? c.bamboo : c.shoot,
            c.leaf,
            true,
          );
          continue;
        }
        const u = Math.cos(angle),
          v = Math.sin(angle);
        const tipY = by - length * (0.12 + 0.36 * Math.cos(angle * 1.6));
        const mid = batch.vertex(
          bx + u * length * 0.42 - v * 0.16,
          by + 0.74,
          bz + v * length * 0.42 + u * 0.16,
          k % 2 ? c.bamboo : c.leaf,
          1.04,
          0.07,
          surface.blade,
        );
        const end = batch.vertex(
          bx + u * length,
          tipY,
          bz + v * length,
          k % 3 ? c.leaf : c.shoot,
          1.14,
          0.23,
          surface.blade,
        );
        batch.triangle(root, mid, end);
      }
    }
  }
}

/** 主干与三枝在两档使用完全相同的采样序列。每枝的附属云团只由方位推导，不取随机数。 */
export function groveTree(
  batch: RingBatch,
  seed: number,
  x: number,
  y: number,
  z: number,
  h: number,
  species: Species,
  distant = false,
  accent = false,
): void {
  const rng = new Rng(seed);
  if (species === 'bamboo') return bamboo(batch, rng, x, y, z, h, distant);
  const flower = species === 'apricot',
    pine = species === 'pine';
  const phase = rng.range(0, Math.PI * 2);
  const lean = rng.range(0.04, 0.15) * h;
  const dx = Math.cos(phase) * lean,
    dz = Math.sin(phase) * lean;
  const trunk = (pine ? 0.54 : 0.43) * h;
  branch(batch, x, y, z, dx, distant ? h * 0.86 : trunk, dz, h * 0.038, c.wood);
  // 近景冠形相位由世界坐标与既有树相位推导，不消耗 RNG；
  // 相邻同树种、同高度的树冠因此不再共用固定倾角与十字剪影。
  const variety = RING.crownVariety;
  const crown = Math.sin(x * variety.phase + z * variety.cross + phase);
  // 远林统一保留一枝，让树冠以疏朗轮廓衔接近景树皮纹理微提；近景仍保持三枝。
  // 固定枝数同时避免奇数种子远林多铺一簇相似冠面，不影响各树的位置种子与全局随机流。
  const limbs = distant ? 1 : 3;
  for (let j = 0; j < limbs; j++) {
    const angle = phase + j * 2.37 + rng.range(-0.3, 0.3);
    const reach = h * (pine ? landscape.pineReach : landscape.flowerReach) * (1 - j * 0.31);
    const u = Math.cos(angle),
      v = Math.sin(angle);
    const rise = h * ((pine ? 0.06 : 0.18) + j * 0.135 + rng.range(-0.04, 0.04));
    const r = h * (pine ? 0.25 : 0.28) * (1 - j * 0.09);
    const cx = x + dx + u * reach,
      cy = y + trunk + rise,
      cz = z + dz + v * reach;
    const lit = flower ? (j === 1 ? c.petal : c.bud) : pine ? c.pine : c.leaf;
    const shadow = flower ? c.blossom : c.dark;
    if (!distant) {
      branch(batch, x + dx, y + trunk, z + dz, u * reach, rise, v * reach, h * 0.019, c.wood);
    }
    const depth = r * (pine ? 0.37 : 0.68);
    if (distant) {
      // 与近景石面细纹配对：远林保留双侧折面，减少枝簇数以压低三角形总量。
      tuft(batch, cx, cy, cz, r * 1.24, depth, angle, lit, shadow, landscape.farCanopySides);
      continue;
    }
    spray(
      batch,
      cx,
      cy,
      cz,
      r * (1.36 + crown * variety.reach),
      depth * 1.4,
      angle,
      0.28 + crown * variety.tilt,
      lit,
      shadow,
    );
    spray(
      batch,
      cx,
      cy,
      cz,
      r * (1.32 - crown * variety.reach * 0.7),
      depth * 1.4,
      angle + 1.6,
      -0.45 + crown * variety.tilt * 0.8,
      lit,
      shadow,
    );
    spray(
      batch,
      cx,
      cy + depth * 0.28,
      cz,
      r * (1.19 + crown * variety.reach * 0.5),
      r * 1.12,
      angle + 0.7,
      1.12 - crown * variety.tilt,
      lit,
      shadow,
    );
    // 松横向分叉，杏花外缘由不等大的侧簇组成，打破伞盖的直边。
    for (let k = 0; k < (accent ? 3 : 1); k++) {
      const a = angle + k * 2.1 + 0.6 + crown * variety.azimuth;
      const scale = 0.6 + 0.14 * Math.sin(a * 5 + crown * 1.7);
      const px = cx + Math.cos(a) * r * 0.77,
        pz = cz + Math.sin(a) * r * 0.77;
      const py = cy + depth * 0.38 * Math.cos(a * 4);
      spray(
        batch,
        px,
        py,
        pz,
        r * scale * 1.25,
        depth * scale * 1.36,
        a,
        0.6 * Math.sin(a),
        flower ? (k === 1 ? c.bud : c.petal) : c.leaf,
        flower ? c.blossom : c.pine,
      );
    }
  }
}

/** 近远树形使用同一分区表，避免进出林缘时阔叶忽然变成松树。 */
export function speciesFor(id: LandRegion['id']): Species {
  if (id === 'north-grove') return 'bamboo';
  if (id === 'southwest-garden') return 'apricot';
  if (id === 'west-garden' || id === 'southeast-garden') return 'broadleaf';
  return 'pine';
}
