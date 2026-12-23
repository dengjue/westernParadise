import { Color } from 'three';
import { LAND_REGION_SURFACE_HEIGHT as floor, LAND_WORLD, RING } from '@/01-shared';
import { landBankDistance, landTerrainHeight, ringDistance, Rng } from '@/02-core';
import type { LandRegion } from '@/02-core';
import { RingBatch } from './RingBatch';
import { groveTree, speciesFor } from './RingFlora';

const { colors: c, half, span, coast, falls } = RING;

// 地形高度源已上移到 02-core，渲染网格与野外落点共用同一公式。
export const bankDistance = landBankDistance;
export const groundY = landTerrainHeight;

// 复用的临时色：生成期把湿/干/坡/花斑全部烘进顶点色，运行时零成本。
const surfaceColor = new Color();
const wetColor = new Color(c.moss);
const dryColor = new Color(c.light);
const rockColor = new Color(c.rock);
const coreBorderColor = new Color(c.stone);
const coreBorderJade = new Color(c.jadeStone);
const bloomColor = new Color();

/** 确定性值噪声，不消耗 RNG 流，远近网格取样一致。 */
function field(x: number, z: number, frequency: number): number {
  const px = x * frequency,
    pz = z * frequency;
  const ix = Math.floor(px),
    iz = Math.floor(pz);
  const fx = px - ix,
    fz = pz - iz;
  const sx = fx * fx * (3 - 2 * fx),
    sz = fz * fz * (3 - 2 * fz);
  const hash = (a: number, b: number) => {
    const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const north = hash(ix, iz) * (1 - sx) + hash(ix + 1, iz) * sx;
  const south = hash(ix, iz + 1) * (1 - sx) + hash(ix + 1, iz + 1) * sx;
  return north * (1 - sz) + south * sz;
}

function terrain(batch: RingBatch, region: LandRegion, step: number): void {
  const { minX, minZ, maxX, maxZ } = region.bounds;
  const spring = region.id === 'northeast-spring';
  const west = region.id === 'west-garden';
  const flowers = region.id === 'southwest-garden' || west;
  const pathColor = flowers
    ? c.apricotStone
    : spring || region.id === 'northwest-ridge'
      ? c.cloudStone
      : region.id === 'north-grove'
        ? c.jadeStone
        : c.stone;
  const verge = new Color(
    flowers ? c.blossom : spring ? c.rock : region.id === 'southeast-garden' ? c.plume : c.grass,
  );
  bloomColor.setHex(
    region.id === 'southwest-garden'
      ? c.blossom
      : region.id === 'southeast-garden'
        ? c.plume
        : c.bud,
  );
  const stride = span / step + 1;
  for (let z = minZ; z <= maxZ; z += step) {
    for (let x = minX; x <= maxX; x += step) {
      const distance = ringDistance(x, z);
      const y = groundY(x, z, distance);
      const grass = z > half && x > -half ? c.light : c.moss;
      const road = distance <= RING.width + 0.7;
      const d = RING.detail;
      // 两层世界坐标波动烘进顶点色：粗尺度定地貌色块，细尺度打散均匀感。
      // 不消耗随机流，远近网格共用位置种子时色相也不会错位。
      const coarse = Math.sin(x * 0.083 + Math.sin(z * 0.061) * 1.7);
      const fine = Math.sin(x * 0.47 + z * 0.29) * Math.cos(z * 0.41 - x * 0.13);
      const shade =
        0.87 +
        0.12 * Math.sin(x * 0.31 + Math.sin(z * 0.47)) +
        0.07 * Math.cos(z * 0.39) +
        RING.detail.tintVariance * (coarse * 0.6 + fine * 0.4);
      const bank = x >= half && z >= half ? bankDistance(x, z) : -Infinity;
      const shore = bank > -6 && bank < 3;
      const surface = road
        ? RING.surface.paving
        : shore || y < 0
          ? RING.surface.shore
          : RING.surface.ground;
      // 湿/干用两层值噪声定色块，坡度补裸岩；全部在生成期完成，
      // 运行时既没有额外顶点也没有额外片元计算。
      surfaceColor.setHex(road ? pathColor : distance < 6 ? c.edge : y < 0 ? c.rock : grass);
      // 让路肩有宽窄变化。褪色带进入石路约一米，花坡向粉白、竹径向青苔过渡。
      const border = Math.max(0, 1 - Math.abs(distance - RING.width - 0.6) / 2.4);
      if (border > 0) surfaceColor.lerp(verge, border * (0.46 + fine * 0.22));
      if (west) {
        const { x: mx, z: mz, bays, bayDepth, aisle } = RING.moon;
        const shade = Math.abs(Math.abs(x - mx) - aisle);
        if (z >= mz && z <= mz + bays * bayDepth && shade < 5)
          surfaceColor.multiplyScalar(0.46 + shade * 0.108);
      }
      if (!road && y >= 0) {
        const moisture = field(x, z, d.wetField) * 0.7 + field(x, z, d.fineField) * 0.3;
        if (moisture > d.wetStart)
          surfaceColor.lerp(wetColor, (moisture - d.wetStart) * d.wetBlend);
        else if (moisture < d.dryEnd)
          surfaceColor.lerp(dryColor, (d.dryEnd - moisture) * d.dryBlend);
        const slope =
          Math.hypot(groundY(x + step, z, distance) - y, groundY(x, z + step, distance) - y) / step;
        if (slope > d.slopeStart)
          surfaceColor.lerp(rockColor, Math.min(d.slopeMax, (slope - d.slopeStart) * d.slopeBlend));
        // 花田用低频噪声成片出现，不再是均匀撒点。
        const flower = field(x, z, d.flowerField);
        if (flower > d.flowerStart) surfaceColor.lerp(bloomColor, (flower - d.flowerStart) * 2.2);
        if (shore) surfaceColor.lerp(bloomColor, d.shoreFade * (1 - Math.abs(bank) / d.shoreWidth));
        // 水线两侧一米压低明度，岸与水的交界有一道柔和的接触影。
        if (shore && !road)
          surfaceColor.multiplyScalar(
            1 - d.shoreLip * Math.max(0, 1 - Math.abs(bank) / d.shoreLipWidth),
          );
        // 中心区不渲染地形，外环三缘用带起伏的暖石过渡带收住直边。
        // 近远网格共用 field()，切档时过渡带不会跳变。
        let coreGap = Infinity;
        if (region.id === 'south-forecourt') coreGap = z - half;
        else if (region.id === 'north-grove') coreGap = -half - z;
        else if (region.id === 'west-garden') coreGap = -half - x;
        const band = d.borderBand;
        if (coreGap < band.width + band.jitter) {
          const wobble = (field(x, z, band.noise) - 0.5) * band.jitter;
          const weight = Math.min(1, Math.max(0, 1 - (coreGap + wobble) / band.width));
          surfaceColor.lerp(
            region.id === 'north-grove' ? coreBorderJade : coreBorderColor,
            weight * weight * band.strength,
          );
        }
      }
      const speckle = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      const patchColor = !road && speckle < d.speckleRock ? c.rock : undefined;
      const index = batch.vertex(
        x,
        y,
        z,
        surfaceColor,
        shade,
        0,
        surface,
        RING.regionalTint[region.id],
        patchColor,
        patchColor === undefined ? 0 : d.rockBlend,
      );
      if (x > minX && z > minZ) batch.quad(index - stride - 1, index - 1, index, index - stride);
    }
  }
}

/** 只补核心边缘缺少的栈道；东院流式地面下设低一层的远眺底色。 */
export function approaches(batch: RingBatch): void {
  const { westElbow, westJoin, northJoin, southJoin, width } = RING;
  const path = (x0: number, z0: number, x1: number, z1: number) => {
    batch.box((x0 + x1) / 2, floor - 2, (z0 + z1) / 2, x1 - x0, 2, z1 - z0, c.stone);
  };
  path(-width, -half, width, northJoin);
  path(-width, southJoin, width, half);
  // 核心横路止于 85 m，而水院的第一格从 120 m 开始，必须补全水上的 35 m。
  path(-westJoin, LAND_WORLD.prototype.east.route.minZ, half, LAND_WORLD.prototype.east.route.maxZ);
  path(-half, -width, westElbow + width, width);
  path(westElbow - width, width, westElbow + width, 83 + width);
  path(westElbow + width, 83 - width, westJoin, 83 + width);
  batch.box(span, floor - 2, 0, span, 1.9, span, c.moss);
  // 东院南北门与桥头的接引石，避开桥面和原有横路。
  for (const stone of LAND_WORLD.prototype.east.gatePaths)
    path(stone.minX, stone.minZ, stone.maxX, stone.maxZ);
}

/** 建树时顺带记下树基，地形顶点回写冠影时近远两档共用同一组位置。 */
interface Crown {
  x: number;
  z: number;
  radius: number;
  flower: boolean;
}

function forest(
  batch: RingBatch,
  region: LandRegion,
  rng: Rng,
  distant: boolean,
  crowns: Crown[],
): void {
  const { id, bounds } = region;
  const species = speciesFor(id);
  const meadow = id === 'south-forecourt',
    reed = id === 'southeast-garden';
  const crown = (x: number, z: number, h: number) => {
    const factor = RING.detail.canopyShade.radius * (species === 'bamboo' ? 0.6 : 1);
    crowns.push({ x, z, radius: h * factor, flower: species === 'apricot' });
  };
  const count = meadow ? 28 : id === 'north-grove' ? 188 : 108;
  for (let i = 0; i < count; i++) {
    const x = rng.range(bounds.minX + 4, bounds.maxX - 4),
      z = rng.range(bounds.minZ + 4, bounds.maxZ - 4);
    const distance = ringDistance(x, z);
    if (distance < 7 || (meadow && distance < 43) || (reed && x > span - 20 && z < coast.end + 30))
      continue;
    if (Math.hypot(x - falls.x, z - falls.z) < 34) continue;
    // 岭上向东南望殿的视锥与南门中轴都要留出天光。
    if (x < 0 && z < 0 && x > -span && z > -span && Math.abs(x - z - 18) < 30) continue;
    if (meadow && Math.abs(x) < 24) continue;
    const y = groundY(x, z, distance);
    const height = rng.range(7, id === 'southwest-garden' ? 12 : 17);
    // 远近共用位置种子，树形的随机抽样不得改变下一棵树的位置。
    const treeSeed = rng.int(1, 0x7fffffff);
    // 在远近两级都按世界坐标开林窗，保留临路树带与林下视线。
    const { groveSpacing, clearing } = RING.landscape;
    if (distance > 20 && Math.sin(x / groveSpacing) * Math.cos(z / groveSpacing) > clearing)
      continue;
    groveTree(
      batch,
      treeSeed,
      x,
      y - 1,
      z,
      height,
      species,
      distant,
      distance < RING.landscape.accentRange,
    );
    crown(x, z, height);
  }
  if (reed) {
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const px = span + side * (7 + i * 0.8),
          pz = half + 6 + i * 6,
          h = 14 + i;
        groveTree(batch, rng.int(1, 0x7fffffff), px, floor - 1, pz, h, species, distant);
        crown(px, pz, h);
      }
  }
  // 临路补成疏密不同的竹组和杏枝，防止整片均匀撒点后主视线反而空旷。
  if (id === 'north-grove' || id === 'southwest-garden') {
    const bamboo = id === 'north-grove';
    for (const side of [-1, 1])
      for (let j = 0; j < (bamboo ? 48 : 20); j++) {
        const offset = rng.range(7.5, 15) * side;
        const along = rng.range(-half + 3, half - 3);
        const x = bamboo ? along : -span + offset,
          z = bamboo ? -span + offset : span + along;
        if (ringDistance(x, z) < 5) continue;
        // 先取种子再取高度，保持原来的随机流次序。
        const treeSeed = rng.int(1, 0x7fffffff),
          h = rng.range(8, 14);
        groveTree(batch, treeSeed, x, groundY(x, z) - 0.8, z, h, species, distant, true);
        crown(x, z, h);
      }
  }
}

/** 每区一份地表和大形，世界边缘另铺错峰山脊，飞行时可看到完整山背。 */
export function landscape(region: LandRegion, seed: number, distant = false): RingBatch {
  const batch = new RingBatch(),
    rng = new Rng(seed);
  terrain(batch, region, distant ? RING.distantStep : RING.terrainStep);
  const groundEnd = batch.count;
  const crowns: Crown[] = [];
  forest(batch, region, rng, distant, crowns);
  // 树位已知后再回写地表顶点：树冠与影子使用同一组坐标，LOD 切换不跳变。
  const shade = RING.detail.canopyShade;
  for (const item of crowns)
    batch.shadeGround(
      0,
      groundEnd,
      item.x,
      item.z,
      item.radius,
      shade.strength,
      item.flower ? shade.flower : shade.pine,
    );
  // 檐下、台基与灯座的椭圆暗部同样烘进地形，近远两档一致。
  for (const spot of RING.contactShade)
    batch.shadeGround(
      0,
      groundEnd,
      spot.x,
      spot.z,
      spot.rx,
      spot.strength,
      RING.detail.contactTint,
      spot.rz,
    );
  batch.tintRange(groundEnd, RING.regionalTint[region.id]!);
  return batch;
}

/** 共享环带法线，按方位起伏山肩，避免分段锥体的平顶和横向接缝。 */
function peak(
  batch: RingBatch,
  x: number,
  z: number,
  rise: number,
  lean: number,
  top: number,
  foot: number,
  sides: number,
): void {
  const { profile, footY, radius } = RING.landscape;
  const { mountainLowBand, mountainHighBand, mountainVeil } = RING.detail;
  for (const [level, [h, width, offset]] of profile.entries()) {
    // 末环半径为零时只写一个山尖，三角扇代替一圈折叠成线的退化面。
    if (width === 0) {
      const tip = batch.vertex(
        x + lean * offset,
        footY + rise * h,
        z,
        top,
        1,
        0,
        RING.surface.mountain,
      );
      for (let i = 0; i < sides; i++)
        batch.triangle(tip - sides + i, tip, tip - sides + ((i + 1) % sides));
      continue;
    }
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides;
      // 多一层高频错峰：山肩不再等距圆滑，轮廓有主峰与侧峰的节奏。
      const fold =
        Math.sin(angle * 3 + x) +
        0.5 * Math.sin(angle * 5 + z) +
        0.4 * Math.sin(angle * RING.landscape.shoulderHarmonic + x * 0.31 + z * 0.23);
      const r = radius * width * (1 + fold * 0.24);
      // 皴纹：沿坡面方向的斜向明暗条带，生成期烘进顶点色，运行时零成本。
      const streak = Math.sin(angle * 5 + x * 0.6 + h * 0.9) * Math.sin(z * 0.42 - x * 0.18);
      const y = footY + rise * (h + fold * 0.16 * h * width);
      // 用现成山肩顶点留出不等高的两道山岚。随山势散开，避免山体铺满屏幕时逐像素算雾。
      const altitude = y + Math.sin(x * 0.032 + z * 0.021 + angle) * 7;
      const veil = Math.max(
        0,
        1 - Math.abs(altitude - mountainLowBand) / 19,
        0.58 - Math.abs(altitude - mountainHighBand) / 21,
      );
      const point = batch.vertex(
        x + lean * offset + r * Math.cos(angle),
        y,
        z + r * Math.sin(angle),
        level < 2 ? foot : top,
        0.74 + 0.12 * fold + 0.14 * streak,
        0,
        RING.surface.mountain,
        undefined,
        c.veil,
        veil * mountainVeil,
      );
      if (level > 0) {
        const next = i === sides - 1 ? point - i : point + 1;
        batch.quad(point - sides, point, next, next - sides);
      }
    }
  }
}

export function horizon(batch: RingBatch, rng: Rng): void {
  // 三层远岫：颜色逐层变淡、间距逐层拉开。每层山脚用雾色、山顶用岭色，
  // 让轮廓在暖雾中自然消隐，而不是一整块纯色剪影。
  const jitter = RING.landscape.horizonJitter;
  for (const [index, layer] of RING.landscape.layers.entries()) {
    const step = Math.PI / (layer.peaks / 2);
    for (let i = 0; i < layer.peaks; i++) {
      // 在等角基准上按角步错峰、按半径错落，山头不再沿方形周界等距排列；
      // 只改山簇中心位置，峰数、面数与三层雾色渐变完全不变。
      const angle = (i + index * 0.5) * step + rng.range(-step, step) * jitter.angle;
      const radius =
        (span * 1.5) / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle))) +
        90 +
        layer.gap +
        rng.range(-jitter.radius, jitter.radius);
      const x = Math.sin(angle) * radius,
        z = Math.cos(angle) * radius;
      const height = rng.range(26, 77) * layer.scale * (z > 0 ? 0.53 : 1);
      for (let j = 0; j < 3; j++) {
        const dx = rng.range(-36, 36);
        const baseX = x + dx,
          baseZ = z + rng.range(-25, 25);
        const rise = height * (1 - j * 0.19);
        const lean = rng.range(-27, 27);
        peak(batch, baseX, baseZ, rise, lean, c[layer.top], c[layer.foot], layer.sides);
      }
    }
  }
}
