import { expect, it } from 'vitest';
import { LAND_WORLD, LAND_TOURS, PURE_LAND, RING } from '@/01-shared';
import {
  landTerrainHeight,
  moveLandPosition,
  resolveLandRegionSeed,
  ringDistance,
  Rng,
  sampleLandHeight,
} from '@/02-core';
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { createRingSteps } from '@/06-world/land/RingWorld';
import { approaches, horizon, landscape } from '@/06-world/land/RingLandscape';
import { RingBatch } from '@/06-world/land/RingBatch';
import { landmarks } from '@/06-world/land/RingLandmarks';
import { groveTree } from '@/06-world/land/RingFlora';
import { cascade } from '@/06-world/land/RingSpring';

it('杏坡分区微染向相邻园区轻微收拢并保留花坡暖色方向', () => {
  const tint = RING.regionalTint;
  const apricot = tint['southwest-garden']!,
    forecourt = tint['south-forecourt']!,
    west = tint['west-garden']!;
  expect(apricot).toEqual([1.095, 0.972, 1.04]);
  expect(apricot[0]).toBeGreaterThan(forecourt[0]);
  expect(apricot[1]).toBeLessThan(forecourt[1]);
  expect(apricot[2]).toBeCloseTo(west[2]);
  const distance = (left: readonly number[], right: readonly number[]) =>
    left.reduce((sum, channel, index) => sum + Math.abs(channel - right[index]!), 0);
  expect(distance(apricot, west)).toBeLessThan(distance([1.1, 0.97, 1.04], west));
});

it('北境与东北泉院林色微收但仍保留泉院偏冷色相', () => {
  const north = RING.regionalTint['north-grove']!;
  const spring = RING.regionalTint['northeast-spring']!;
  const distance = (left: readonly number[], right: readonly number[]) =>
    left.reduce((sum, channel, index) => sum + Math.abs(channel - right[index]!), 0);
  expect(north).toEqual([0.88, 1.1, 0.97]);
  expect(spring).toEqual([0.93, 1.06, 1.07]);
  expect(distance(spring, north)).toBeLessThan(distance([0.94, 1.05, 1.09], north));
  expect(spring[2]).toBeGreaterThan(spring[0]);
});

it('裸岩稀疏斑点微提命中率且不改变近远网格结构', () => {
  expect(RING.detail.speckleRock).toBe(0.0145);
  expect(RING.detail.speckleRock).toBeLessThanOrEqual(0.015);
  const region = LAND_WORLD.regions.find((item) => item.id === 'southwest-garden')!;
  const seed = resolveLandRegionSeed(37, region.id)!;
  const near = landscape(region, seed).mesh(
    new MeshBasicMaterial({ vertexColors: true }),
    'rock-speckle-near',
  );
  const far = landscape(region, seed, true).mesh(
    new MeshBasicMaterial({ vertexColors: true }),
    'rock-speckle-far',
  );
  expect(near.geometry.index!.count).toBeGreaterThan(0);
  expect(far.geometry.index!.count).toBeGreaterThan(0);
  expect(far.geometry.index!.count).toBeLessThan(near.geometry.index!.count);
  expect(near.geometry.getAttribute('position').count).toBeGreaterThan(0);
  expect(far.geometry.getAttribute('position').count).toBeGreaterThan(0);
  near.geometry.dispose();
  far.geometry.dispose();
});

it('六处小品在水面以上、坡上有基础，门廊与花枝给主路留出净高', () => {
  const batch = new RingBatch();
  landmarks(batch, new Rng(37));
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = batch.mesh(material, 'landmarks');
  // 对实际网格打向上射线：从地底先遇基脚，再出地面。景牌测两侧支柱，亭测四角。
  for (const { kind, x, z } of RING.gardenNodes) {
    const width = kind === 'pavilion' ? RING.pavilion.post : kind === 'plaque' ? 1.2 : 0;
    for (const dx of width ? [-width, width] : [0]) {
      for (const dz of kind === 'pavilion' ? [-width, width] : [0]) {
        const px = x + dx,
          pz = z + dz;
        const y = landTerrainHeight(px, pz);
        expect(y).toBeGreaterThan(PURE_LAND.waterY);
        expect(ringDistance(px, pz)).toBeGreaterThan(RING.width);
        const ray = new Raycaster(new Vector3(px, y - 3, pz), new Vector3(0, 1, 0));
        const hits = ray.intersectObject(mesh);
        expect(hits[0]?.point.y, `${kind} ${px},${pz}`).toBeLessThan(y);
        expect(hits.some((hit) => hit.point.y > y)).toBe(true);
      }
    }
  }
  // 穿门时对路宽内多条平行线扫掠，能查出“顶点都在路外、横梁却横穿路面”的问题。
  // 按真实道路轴线取样：偏心布置的月洞中心与路中心不同。
  for (const [x, z] of [
    [0, RING.gate.z],
    [-RING.span, RING.moon.z],
    [-RING.span, RING.moon.z - 15],
  ] as const) {
    const axis = x + RING.bend * Math.sin((z * Math.PI) / RING.half);
    for (let i = -10; i <= 10; i++) {
      const px = axis + (RING.width * i) / 10;
      expect(ringDistance(px, z)).toBeLessThanOrEqual(RING.width + 0.0001);
      const origin = new Vector3(px, landTerrainHeight(px, z) + 0.1, z);
      const ray = new Raycaster(origin, new Vector3(0, 1, 0), 0, 2.5);
      expect(ray.intersectObject(mesh), `道路净空 ${px},${z}`).toHaveLength(0);
    }
  }
  mesh.geometry.dispose();
  material.dispose();
});

it('核心四向补道具有与行走采样一致的实体表面', () => {
  const batch = new RingBatch();
  approaches(batch);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = batch.mesh(material, 'approaches');
  for (const [x, z] of [
    [99, 83],
    [-98, 83],
    [-104, 44],
    [-113, 0],
    [0, -106],
    [0, 112],
    [240, 119],
    [240, -119],
    [246, -46],
    [252, -25],
  ] as const) {
    const ray = new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0));
    expect(ray.intersectObject(mesh)[0]?.point.y).toBeCloseTo(sampleLandHeight(x, z, true)!);
  }
  mesh.geometry.dispose();
  material.dispose();
});

it('远岫按层渐变，山脚暖雾与山顶冷岭使用不同顶点色', () => {
  const batch = new RingBatch();
  horizon(batch, new Rng(42));
  const material = new MeshBasicMaterial();
  const mesh = batch.mesh(material, 'horizon');
  const positions = mesh.geometry.getAttribute('position');
  const colors = mesh.geometry.getAttribute('color');
  let graded = 0;
  for (let i = 0; i + 1 < positions.count; i += 2) {
    if (positions.getY(i) >= positions.getY(i + 1)) continue;
    const bottom = [colors.getX(i), colors.getY(i), colors.getZ(i)];
    const top = [colors.getX(i + 1), colors.getY(i + 1), colors.getZ(i + 1)];
    if (bottom.some((value, axis) => Math.abs(value - top[axis]!) > 0.01)) graded++;
  }
  expect(graded).toBeGreaterThan(100);
  expect(RING.detail.mountainVeil).toBeGreaterThanOrEqual(0.749);
  expect(RING.detail.mountainVeil).toBeLessThan(0.75);
  mesh.geometry.dispose();
  material.dispose();
});

it('远岫山簇按角步与半径错峰，三角形数不变', () => {
  const build = () => {
    const batch = new RingBatch();
    horizon(batch, new Rng(42));
    return batch.mesh(new MeshBasicMaterial(), 'horizon').geometry;
  };
  const jittered = build();
  expect(jittered.index!.count / 3).toBe(26544);
  const jitter = RING.landscape.horizonJitter as { angle: number; radius: number };
  const saved = { ...jitter };
  jitter.angle = 0;
  jitter.radius = 0;
  const uniform = build();
  Object.assign(jitter, saved);
  expect(jittered.getAttribute('position').count).toBe(uniform.getAttribute('position').count);
  expect(jittered.getAttribute('position').array).not.toEqual(
    uniform.getAttribute('position').array,
  );
  jittered.dispose();
  uniform.dispose();
});

it('月洞借景与桥头框景退到游线外，仍在同一合并网格', () => {
  const batch = new RingBatch();
  landmarks(batch, new Rng(37));
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = batch.mesh(material, 'landmarks');
  const positions = mesh.geometry.getAttribute('position');
  const nearest = (x: number, z: number) => {
    let best = Infinity;
    for (let i = 0; i < positions.count; i++)
      best = Math.min(best, Math.hypot(positions.getX(i) - x, positions.getZ(i) - z));
    return best;
  };
  const bridge = LAND_WORLD.prototype.east.pond.bridge;
  expect(nearest(RING.moon.x - 16, RING.moon.z + 25)).toBeLessThan(2);
  expect(nearest(RING.moon.x - 10, RING.moon.z + 7)).toBeLessThan(2);
  expect(nearest(bridge.centerX - 16, bridge.minZ + 15)).toBeLessThan(2);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      z = positions.getZ(i);
    if (z < RING.moon.z || z > RING.moon.z + 45 || x > -220 || x < -275) continue;
    const above = positions.getY(i) - landTerrainHeight(x, z);
    if (above > 0.2 && above < 2.4) expect(ringDistance(x, z)).toBeGreaterThanOrEqual(RING.width);
  }
  mesh.geometry.dispose();
  material.dispose();
});

it('定点补景落在可走带外，并全部并入地标合并网格', () => {
  const batch = new RingBatch();
  landmarks(batch, new Rng(37));
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = batch.mesh(material, 'landmarks');
  const positions = mesh.geometry.getAttribute('position');
  const targets: [number, number][] = [
    ...RING.journey.rocks.map(([x, z]) => [x, z] as [number, number]),
    ...RING.journey.pines.map(([x, z]) => [x, z] as [number, number]),
    ...RING.journey.apricots.map(([x, z]) => [x, z] as [number, number]),
    ...RING.journey.bamboo.map(([x, z]) => [x, z] as [number, number]),
  ];
  for (const [x, z] of targets) {
    expect(ringDistance(x, z)).toBeGreaterThan(RING.width + 2);
    let found = false;
    for (let i = 0; i < positions.count && !found; i++)
      found = Math.hypot(positions.getX(i) - x, positions.getZ(i) - z) < 2.6;
    expect(found, `补景 ${x},${z}`).toBe(true);
  }
  mesh.geometry.dispose();
  material.dispose();
});

it('杏枝带折面弯折并独占树皮编码，近景树形面数不增', () => {
  const batch = new RingBatch();
  groveTree(batch, 402130, -240, 0, 240, 10, 'apricot');
  const mesh = batch.mesh(new MeshBasicMaterial(), 'apricot');
  const uv = mesh.geometry.getAttribute('uv');
  const pos = mesh.geometry.getAttribute('position');
  let bark = 0;
  for (let i = 0; i < uv.count; i++) if (uv.getY(i) === RING.surface.bark) bark++;
  // 1 主干 + 3 侧枝，每枝两环三棱共 6 顶点 / 6 三角形；折角只改位置不改拓扑。
  expect(bark).toBe(24);
  expect(mesh.geometry.index!.count / 3).toBe(48);
  const normal = (a: number, b: number, c: number) => {
    const ab = [pos.getX(b) - pos.getX(a), pos.getY(b) - pos.getY(a), pos.getZ(b) - pos.getZ(a)];
    const ac = [pos.getX(c) - pos.getX(a), pos.getY(c) - pos.getY(a), pos.getZ(c) - pos.getZ(a)];
    return [
      ab[1]! * ac[2]! - ab[2]! * ac[1]!,
      ab[2]! * ac[0]! - ab[0]! * ac[2]!,
      ab[0]! * ac[1]! - ab[1]! * ac[0]!,
    ];
  };
  // 三棱侧面沿对角线折出弧度：同一侧面的两片三角形法线不再完全一致。
  const index = mesh.geometry.index!;
  const first = normal(index.getX(0), index.getX(1), index.getX(2));
  const second = normal(index.getX(3), index.getX(4), index.getX(5));
  const dot =
    (first[0]! * second[0]! + first[1]! * second[1]! + first[2]! * second[2]!) /
    (Math.hypot(...first) * Math.hypot(...second));
  expect(dot).toBeLessThan(0.9999);
  mesh.geometry.dispose();
});

it('远林树冠轮廓随坐标错相并统一减面', () => {
  const distant = (seed: number, x: number, z: number) => {
    const batch = new RingBatch();
    groveTree(batch, seed, x, 0, z, 12, 'pine', true);
    return batch.mesh(new MeshBasicMaterial(), 'distant');
  };
  const a = distant(402130, -120, 180),
    b = distant(402130, 80, -60),
    reduced = distant(402131, 80, -60);
  expect(RING.landscape.farCanopySides).toBe(2);
  expect(RING.detail.barkGrain).toBe(0.374);
  // 双侧冠缘不变；两种 seed 都只生成一簇，原奇数 seed 少一簇远景冠面。
  expect(a.geometry.index!.count / 3).toBe(10);
  expect(b.geometry.index!.count / 3).toBe(10);
  expect(reduced.geometry.index!.count / 3).toBe(10);
  // 每株远林的第一枚 canopy 顶点就是偏心亮顶，借表面编码排除木质树干。
  const topOffset = (mesh: Mesh, x: number, z: number): [number, number] => {
    const pos = mesh.geometry.getAttribute('position');
    const uv = mesh.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++)
      if (uv.getY(i) === RING.surface.canopy) return [pos.getX(i) - x, pos.getZ(i) - z];
    throw new Error('未找到远林树冠顶点');
  };
  // 顶偏心不再恒为 -X，不同世界坐标的树冠朝向彼此错开。
  expect(topOffset(a, -120, 180)).not.toEqual(topOffset(b, 80, -60));
  a.geometry.dispose();
  b.geometry.dispose();
  reduced.geometry.dispose();
});

it('路缘野花风姿错落且细景格生成确定性不变', () => {
  expect(RING.verge.sway).toBeGreaterThan(0);
  expect(RING.verge.sway).toBeGreaterThanOrEqual(0.28);
  expect(RING.verge.sway).toBeLessThan(0.3);
  expect(RING.falls.ribbonWave.cross).toBeGreaterThanOrEqual(0.17);
  expect(RING.falls.ribbonWave.shade).toBeGreaterThanOrEqual(0.12);
  const build = () => {
    const root = new Group();
    const steps = createRingSteps(root, 37, false, { value: 0 });
    let part = steps.next();
    while (!part.done) part = steps.next();
    part.value({ x: 0, z: 85, forwardX: 0, forwardZ: 1 }, 0);
    part.value({ x: 0, z: 85, forwardX: 0, forwardZ: 1 }, 1);
    const mesh = root.getObjectByName('ring-grasses') as Mesh;
    const pos = Array.from(mesh.geometry.getAttribute('position').array);
    const count = mesh.geometry.index!.count;
    root.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose();
        node.material.dispose();
      }
    });
    return { pos, count };
  };
  const a = build(),
    b = build();
  expect(a.count).toBe(b.count);
  expect(a.pos).toEqual(b.pos);
});

it('门楼瓦垄带世界坐标釉色明暗，地标面数不变', () => {
  const batch = new RingBatch();
  landmarks(batch, new Rng(37));
  const mesh = batch.mesh(new MeshBasicMaterial({ vertexColors: true }), 'roof');
  const pos = mesh.geometry.getAttribute('position');
  const colors = mesh.geometry.getAttribute('color');
  const shades = new Set<string>();
  for (let i = 0; i < pos.count; i++) {
    if (
      pos.getZ(i) > 210 &&
      pos.getZ(i) < 220 &&
      pos.getY(i) > 8 &&
      pos.getY(i) < 10.5 &&
      Math.abs(pos.getX(i)) < 12
    )
      shades.add(colors.getX(i).toFixed(4));
  }
  expect(shades.size).toBeGreaterThan(20);
  expect(RING.detail.roofTileGlaze).toBeGreaterThanOrEqual(0.1);
  expect(RING.detail.roofTileGlaze).toBeLessThan(0.15);
  expect(RING.detail.latticeGlaze).toBeGreaterThanOrEqual(0.1);
  expect(RING.detail.latticeGlaze).toBe(0.105);
  expect(RING.detail.latticeGlaze).toBeLessThan(0.15);
  expect(mesh.geometry.index!.count / 3).toBe(17531);
  mesh.geometry.dispose();
});

it('杏坡与竹径的分区微染拉开暖粉与青翠色差', () => {
  const apricot = RING.regionalTint['southwest-garden']!;
  const bamboo = RING.regionalTint['north-grove']!;
  expect(apricot[0]).toBeGreaterThan(apricot[1]);
  expect(apricot[2]).toBeGreaterThan(apricot[1]);
  expect(bamboo[1]).toBeGreaterThan(bamboo[0]);
  expect(bamboo[1]).toBeGreaterThan(bamboo[2]);
  expect(apricot[0] - bamboo[0]).toBeGreaterThan(0.18);
  expect(apricot[0]).toBeGreaterThanOrEqual(1.095);
  const reed = RING.regionalTint['southeast-garden']!;
  const forecourt = RING.regionalTint['south-forecourt']!;
  expect(reed).toEqual([1.07, 1.04, 0.9]);
  const tintDistance = (left: readonly number[], right: readonly number[]) =>
    left.reduce((sum, channel, index) => sum + Math.abs(channel - right[index]!), 0);
  expect(tintDistance(reed, forecourt)).toBeLessThan(tintDistance([1.08, 1.03, 0.89], forecourt));
  const spring = RING.regionalTint['northeast-spring']!;
  expect(reed[0]).toBeGreaterThan(reed[2]);
  expect(spring[2]).toBeGreaterThan(spring[0]);
  expect(reed[0] - spring[0]).toBeGreaterThan(0.12);
  expect(Object.keys(RING.regionalTint)).toHaveLength(LAND_WORLD.regions.length);
});

it('常规石面细颗粒再微提并保持既有强度上限', () => {
  expect(RING.detail.stoneGrain).toBe(0.055);
  expect(RING.detail.stoneGrain).toBeLessThanOrEqual(0.055);
});

it('花田阈值收敛使杏坡花斑更连贯，地形面数不变', () => {
  const region = LAND_WORLD.regions.find((item) => item.id === 'southwest-garden')!;
  const seed = resolveLandRegionSeed(37, region.id)!;
  const measure = () => {
    const mesh = landscape(region, seed).mesh(
      new MeshBasicMaterial({ vertexColors: true }),
      'flower',
    );
    const colors = mesh.geometry.getAttribute('color');
    let pink = 0;
    for (let i = 0; i < colors.count; i++) if (colors.getX(i) - colors.getY(i) > 0.08) pink++;
    const triangles = mesh.geometry.index!.count / 3;
    mesh.geometry.dispose();
    return { pink, triangles };
  };
  const now = measure();
  const detail = RING.detail as { flowerStart: number };
  const saved = detail.flowerStart;
  detail.flowerStart = 0.74;
  const before = measure();
  detail.flowerStart = saved;
  expect(now.triangles).toBe(before.triangles);
  expect(now.pink).toBeGreaterThan(before.pink);
});

it('外环过渡点密度复核，补景仍避开可走带', () => {
  expect(RING.journey.apricots[0]).toEqual([-231, 96, 9, 402130]);
  expect(ringDistance(-231, 96)).toBeGreaterThan(RING.width + 2);
  for (const [x, z] of RING.journey.rocks)
    expect(ringDistance(x, z)).toBeGreaterThan(RING.width + 2);
  const southRock = RING.journey.rocks[4]!;
  expect(southRock).toEqual([-126, 228, 1.6]);
  expect(RING.journey.rocks[0]).toEqual([-45, 249, 2.4]);
  expect(RING.journey.rocks[1]).toEqual([-251, -41, 2.1]);
  expect(ringDistance(-251, -41)).toBeGreaterThan(RING.width + 2);
  expect(RING.journey.rocks.map(([x, z]) => [x, z])).not.toContainEqual([132, -248]);
  expect(RING.journey.pines[1]).toEqual([-178, -245, 9, 18042]);
  expect(ringDistance(-178, -245)).toBeGreaterThan(RING.width + 2);
  expect(RING.journey.rocks.map(([x, z]) => [x, z])).not.toContainEqual([-246, -191]);
  expect(ringDistance(-120, 228)).toBeGreaterThan(RING.width + 6);
  expect(ringDistance(-45, 249)).toBeGreaterThan(RING.width + 2);
  expect(RING.journey.rocks[2]).toEqual([-196, -250, 2.2]);
  expect(ringDistance(-196, -250)).toBeGreaterThan(RING.width + 6);
  expect(RING.journey.rocks.map(([x, z]) => [x, z])).not.toContainEqual([-228, -102]);
  expect(ringDistance(-195, -252)).toBeGreaterThan(RING.width + 6);
  expect(RING.journey.rocks[3]).toEqual([192, -234, 2.2]);
  expect(ringDistance(192, -234)).toBeGreaterThan(RING.width + 2);
  expect(RING.journey.rocks[5]).toEqual([220, -248, 1.8]);
  expect(ringDistance(220, -248)).toBeGreaterThan(RING.width + 2);
  expect(RING.journey.pines[2]).toEqual([-245, -167, 10, 476]);
  expect(ringDistance(-245, -167)).toBeGreaterThan(RING.width + 2);
  const batch = new RingBatch();
  // landmarks() 内部已调用 wayside()；在这里重复调用会把补景顶点统计两次。
  landmarks(batch, new Rng(37));
  for (const region of LAND_WORLD.regions) {
    if (region.id === 'core-court' || region.id === 'east-water-court') continue;
    const local = landscape(region, resolveLandRegionSeed(37, region.id)!);
    const position = local
      .mesh(new MeshBasicMaterial(), region.id)
      .geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      if (y - landTerrainHeight(x, z) > 1.4) batch.vertex(x, y, z, 0xffffff);
    }
  }
  const mesh = batch.mesh(new MeshBasicMaterial(), 'density');
  const position = mesh.geometry.getAttribute('position');
  const density = (x: number, z: number) => {
    let count = 0;
    for (let i = 0; i < position.count; i++)
      if (Math.hypot(position.getX(i) - x, position.getZ(i) - z) < 14) count++;
    return count;
  };
  // 既有移位补景要进入目标采样半径；末端计数如实保留 30 点阈值边缘。
  expect(density(-240, -47)).toBeGreaterThanOrEqual(30);
  expect(density(-240, -35)).toBe(34);
  expect(density(-240, -59)).toBeGreaterThanOrEqual(30);
  expect(density(-240, -71)).toBeGreaterThanOrEqual(30);
  expect(density(-240, -83)).toBeGreaterThanOrEqual(30);
  expect(density(-240, -167)).toBeGreaterThanOrEqual(30);
  // 292 号松树过渡及本轮 1m 微移后，216m 提至 40；204m 与 240m 邻点均仍高于 30。
  expect(density(-240, -143)).toBe(54);
  expect(density(-240, -155)).toBe(40);
  expect(density(-240, -179)).toBe(48);
  // 北→东北 180m 样点由既有近石微移衔接，132m 与更东侧景物仍保持连续分布。
  expect(density(132, -240)).toBeGreaterThan(0);
  expect(density(180, -240)).toBeGreaterThanOrEqual(30);
  expect(density(192, -240)).toBeGreaterThan(0);
  expect(density(228, -240)).toBe(37);
  // 249 号补南口密度；265 号移走旧近石后，此处三点如实记录为 0。
  const transitionLength = Math.hypot(240, 60);
  const southeastChecks: readonly (readonly [number, number])[] = [
    [168, 0],
    [180, 0],
    [192, 0],
  ];
  for (const [distance, expected] of southeastChecks) {
    const transitionT = distance / transitionLength;
    expect(density(240 * (1 - transitionT), 180 + 60 * transitionT)).toBe(expected);
  }
  // 250 号在南→西南段补回两个稀疏点；251 号补西北→北 48m，同时记录西→西北 168m 回落。
  expect(density(-36, 240)).toBe(23);
  expect(density(-48, 240)).toBe(29);
  // 295 号近石沿西北→北路缘微移 2m，36m 增强且 48m 邻点保持在线。
  expect(density(-204, -240)).toBe(52);
  expect(density(-192, -240)).toBe(37);
  expect(density(-180, -240)).toBeGreaterThanOrEqual(30);
  expect(density(-168, -240)).toBeGreaterThanOrEqual(30);
  expect(density(-240, -191)).toBe(0);
  // 259 号将既有近石移至北→东北 216m 过渡点；邻近旧点的变化由扫描报告记录。
  expect(density(216, -240)).toBe(55);
  // 270 号近石微移后补北→东北 204m，180m 邻点保持在线。
  expect(density(180, -240)).toBeGreaterThanOrEqual(30);
  expect(density(204, -240)).toBe(30);
  // 杏树沿杏坡→月洞游线微移，西南→西 156m（z≈84）样点密度由 12 提升至 21。
  expect(density(-240, 84)).toBeGreaterThanOrEqual(20);
  // 256 号将既有近石前移：156m 至少补到 20，168m 达到路线提示线。
  expect(density(-240, -95)).toBeGreaterThanOrEqual(20);
  expect(density(-240, -107)).toBeGreaterThanOrEqual(30);
  // 265 号近石再沿路缘微移 6m：120m 保持非空，132m 过渡点达到提示线。
  expect(RING.journey.rocks[4]).toEqual([-126, 228, 1.6]);
  expect(ringDistance(-126, 228)).toBeGreaterThan(RING.width + 6);
  expect(density(-120, 240)).toBeGreaterThanOrEqual(20);
  expect(density(-132, 240)).toBeGreaterThanOrEqual(30);
  mesh.geometry.dispose();
});

it('竹篱桩身微倾错落且不侵占可走带，地标面数不变', () => {
  const batch = new RingBatch();
  landmarks(batch, new Rng(37));
  const mesh = batch.mesh(new MeshBasicMaterial(), 'fences');
  const pos = mesh.geometry.getAttribute('position');
  const [startX, side] = RING.fences[0]!;
  const axis = (x: number) =>
    -RING.span + RING.bend * Math.sin((x * Math.PI) / RING.half) + side * (RING.width + 1.65);
  const leans: number[] = [];
  for (let i = 0; i <= 6; i++) {
    const x = startX + 2.35 * i,
      z = axis(x);
    const baseY = landTerrainHeight(x, z) - 0.16;
    const height = 1.26 + 0.13 * Math.sin(x) + 0.07 * Math.sin(x * 1.9 + side);
    const topY = baseY + height;
    let sum = 0,
      count = 0;
    for (let v = 0; v < pos.count; v++) {
      if (
        Math.abs(pos.getX(v) - x) < 0.25 &&
        Math.abs(pos.getZ(v) - z) < 0.25 &&
        Math.abs(pos.getY(v) - topY) < 0.02
      ) {
        sum += pos.getX(v) - x;
        count++;
      }
    }
    expect(count).toBe(5);
    leans.push(sum / count);
  }
  // 倾角按世界坐标变化，且远小于 1.65 m 路缘余量。
  expect(new Set(leans.map((value) => value.toFixed(3))).size).toBeGreaterThan(3);
  expect(Math.max(...leans.map(Math.abs))).toBeLessThan(0.07);
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v),
      z = pos.getZ(v);
    if (z > -RING.half - 12 || z < -RING.half + 12) continue;
    expect(ringDistance(x, z)).toBeGreaterThan(RING.width);
  }
  expect(mesh.geometry.index!.count / 3).toBe(17531);
  mesh.geometry.dispose();
});

it('近景树皮纵纹微调并保持既有安全上限', () => {
  expect(RING.detail.barkGrain).toBe(0.374);
  expect(RING.detail.barkGrain).toBeLessThanOrEqual(0.374);
});

it('近景树冠簇形随世界坐标错相并微弯枝段，树形面数不变', () => {
  expect(RING.crownVariety.branchBend).toBe(0.082);
  expect(RING.crownVariety.branchBend).toBeLessThanOrEqual(0.082);
  const tree = (x: number, z: number) => {
    const batch = new RingBatch();
    groveTree(batch, 402130, x, 0, z, 10, 'apricot');
    return batch.mesh(new MeshBasicMaterial(), 'near');
  };
  const a = tree(-240, 240),
    b = tree(120, -60);
  expect(a.geometry.index!.count / 3).toBe(48);
  expect(b.geometry.index!.count / 3).toBe(48);
  // 第一团花簇的顶点高度含倾角贡献，同种子不同世界坐标应彼此错开。
  const topRise = (mesh: Mesh) => {
    const pos = mesh.geometry.getAttribute('position'),
      uv = mesh.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++)
      if (uv.getX(i) === -1 && uv.getY(i) === 1) return pos.getY(i);
    throw new Error('未找到近景花簇顶点');
  };
  expect(Math.abs(topRise(a) - topRise(b))).toBeGreaterThan(0.01);
  expect(RING.crownVariety.tilt).toBeGreaterThanOrEqual(0.24);
  expect(RING.crownVariety.tilt).toBeLessThanOrEqual(0.24);
  expect(RING.crownVariety.reach).toBeGreaterThanOrEqual(0.12);
  expect(RING.crownVariety.reach).toBeLessThanOrEqual(0.12);
  expect(RING.crownVariety.azimuth).toBeGreaterThanOrEqual(0.45);
  expect(RING.crownVariety.azimuth).toBeLessThanOrEqual(0.45);
  expect(RING.landscape.flowerReach).toBeGreaterThanOrEqual(0.35);
  expect(RING.landscape.flowerReach).toBeLessThanOrEqual(0.35);
  expect(RING.landscape.pineReach).toBeGreaterThanOrEqual(0.26);
  expect(RING.landscape.pineReach).toBeLessThanOrEqual(0.26);
  expect(RING.landscape.bambooSpread).toBeGreaterThanOrEqual(1.35);
  expect(RING.landscape.bambooSpread).toBeLessThanOrEqual(1.35);
  expect(RING.detail.tintVariance).toBeGreaterThanOrEqual(0.1195);
  expect(RING.detail.tintVariance).toBeLessThan(0.12);
  expect(RING.detail.rockBlend).toBe(0.545);
  expect(RING.detail.rockBlend).toBeGreaterThanOrEqual(0.54);
  expect(RING.detail.rockBlend).toBeLessThan(0.55);
  expect(RING.detail.fineField).toBeGreaterThanOrEqual(0.18);
  expect(RING.detail.wetBlend).toBeGreaterThanOrEqual(0.6);
  expect(RING.detail.dryBlend).toBeGreaterThanOrEqual(0.45);
  expect(RING.detail.slopeMax).toBeGreaterThanOrEqual(0.55);
  expect(RING.detail.shoreLipWidth).toBeGreaterThanOrEqual(2.2);
  expect(RING.detail.flowerStart).toBeGreaterThanOrEqual(0.64);
  expect(RING.detail.flowerStart).toBeLessThanOrEqual(0.64);
  expect(RING.detail.shoreFade).toBeGreaterThanOrEqual(0.395);
  expect(RING.detail.shoreFade).toBeLessThan(0.4);
  expect(RING.detail.shoreWidth).toBeGreaterThanOrEqual(21);
  expect(RING.detail.speckleRock).toBeGreaterThanOrEqual(0.0119);
  expect(RING.detail.speckleRock).toBeLessThanOrEqual(0.015);
  expect(RING.detail.mountainLowBand).toBeGreaterThanOrEqual(23);
  expect(RING.detail.mountainHighBand).toBeGreaterThanOrEqual(56);
  expect(RING.falls.trees).toHaveLength(4);
  for (const [dx, dz, rise] of RING.falls.trees) {
    expect(Math.abs(dx)).toBeLessThanOrEqual(18);
    expect(Math.abs(dz)).toBeLessThanOrEqual(6);
    expect(rise).toBeGreaterThanOrEqual(7);
    expect(rise).toBeLessThanOrEqual(12);
  }
  expect(RING.falls.trees[1]![0]).toBeGreaterThanOrEqual(14);
  expect(RING.landscape.horizonJitter.angle).toBeGreaterThanOrEqual(0.53);
  expect(RING.landscape.horizonJitter.radius).toBeGreaterThanOrEqual(19);
  expect(RING.detail.slopeStart).toBeLessThanOrEqual(0.22);
  expect(RING.detail.slopeBlend).toBeGreaterThanOrEqual(1.5);
  expect(RING.detail.wetStart).toBeLessThanOrEqual(0.56);
  expect(RING.detail.dryEnd).toBeGreaterThanOrEqual(0.44);
  a.geometry.dispose();
  b.geometry.dispose();
});

it('芦汀苇丛聚簇收敛面数，观水窗附近保持留白', () => {
  const root = new Group();
  const build = createRingSteps(root, 37, false, { value: 0 });
  let part = build.next();
  while (!part.done) part = build.next();
  part.value({ x: 240, z: 192, forwardX: 0, forwardZ: 1 }, 0);
  const mesh = root.getObjectByName('ring-grasses') as Mesh;
  expect(mesh).toBeDefined();
  const uv = mesh.geometry.getAttribute('uv');
  const pos = mesh.geometry.getAttribute('position');
  let blade = 0,
    inWindow = 0;
  for (let i = 0; i < uv.count; i++) {
    if (uv.getY(i) !== RING.surface.blade) continue;
    blade++;
    if (Math.abs(pos.getZ(i) - RING.coast.windowZ) < RING.coast.opening * 0.8) inWindow++;
  }
  // 聚簇后苇叶顶点显著少于均匀排布的 2630，观水窗附近留白仍成立。
  expect(blade).toBeGreaterThan(1200);
  expect(blade).toBeLessThan(2100);
  expect(inWindow).toBeLessThan(150);
  expect(RING.reedCluster.threshold).toBeGreaterThanOrEqual(-0.25);
  expect(RING.reedCluster.threshold).toBeLessThanOrEqual(-0.2);
  root.traverse((node) => {
    if (node instanceof Mesh) {
      node.geometry.dispose();
      node.material.dispose();
    }
  });
});

it('贴地落瓣朝向错落，仍留在原有合并细景格内', () => {
  const root = new Group();
  const build = createRingSteps(root, 37, false, { value: 0 });
  let part = build.next();
  while (!part.done) part = build.next();
  const update = part.value;
  update({ x: 0, z: 85, forwardX: 0, forwardZ: 1 }, 0);
  update({ x: 0, z: 85, forwardX: 0, forwardZ: 1 }, 1);
  const mesh = root.getObjectByName('ring-grasses') as Mesh;
  expect(mesh).toBeDefined();
  const pos = mesh.geometry.getAttribute('position');
  const uv = mesh.geometry.getAttribute('uv');
  const angles = new Set<string>();
  let leaves = 0;
  for (let i = 0; i + 3 < pos.count; i++) {
    if (uv.getY(i) !== RING.surface.ground || uv.getY(i + 2) !== RING.surface.ground) continue;
    const dx = pos.getX(i + 2) - pos.getX(i),
      dz = pos.getZ(i + 2) - pos.getZ(i);
    angles.add(Math.atan2(dz, dx).toFixed(1));
    leaves++;
  }
  expect(leaves).toBeGreaterThan(10);
  expect(angles.size).toBeGreaterThan(10);
  expect(RING.detail.fallenAspect).toBeGreaterThanOrEqual(0.84);
  expect(RING.detail.fallenAspect).toBeLessThan(1);
  root.traverse((node) => {
    if (node instanceof Mesh) {
      node.geometry.dispose();
      node.material.dispose();
    }
  });
});

it('石涧水绢左右边缘带横波，流瀑网格面数不变', () => {
  const batch = new RingBatch();
  cascade(batch, new Rng(37));
  const mesh = batch.mesh(new MeshBasicMaterial(), 'cascade');
  const pos = mesh.geometry.getAttribute('position');
  const uv = mesh.geometry.getAttribute('uv');
  let rippled = 0;
  for (let i = 0; i + 1 < uv.count; i += 2) {
    if (uv.getY(i) !== RING.surface.water || uv.getY(i + 1) !== RING.surface.water) continue;
    if (Math.abs(pos.getZ(i) - pos.getZ(i + 1)) > 0.3) continue;
    if (Math.abs(pos.getY(i) - pos.getY(i + 1)) > 0.005) rippled++;
  }
  expect(rippled).toBeGreaterThan(40);
  // 潭面泡沫按世界坐标错向，不再是一排同向的小三角片。
  const index = mesh.geometry.index!;
  const foamAngles = new Set<string>();
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t),
      b = index.getX(t + 1);
    if (Math.abs(pos.getY(a) - pos.getY(b)) > 0.001) continue;
    if (Math.hypot(pos.getX(b) - pos.getX(a), pos.getZ(b) - pos.getZ(a)) > 2) continue;
    foamAngles.add(Math.atan2(pos.getZ(b) - pos.getZ(a), pos.getX(b) - pos.getX(a)).toFixed(1));
  }
  expect(foamAngles.size).toBeGreaterThan(20);
  expect(RING.falls.ribbonWave.drop).toBeGreaterThanOrEqual(0.23);
  expect(RING.falls.basinRadius).toBeGreaterThanOrEqual(11.4);
  expect(RING.falls.foamGlint).toBeGreaterThanOrEqual(0.15);
  expect(RING.falls.foamGlint).toBeLessThan(0.2);
  expect(RING.falls.cragPatina).toBeGreaterThanOrEqual(0.14);
  expect(RING.falls.cragPatina).toBeLessThan(0.15);
  expect(mesh.geometry.index!.count / 3).toBe(7360);
  mesh.geometry.dispose();
});

it('石涧潭面与流水共用表面编码，地标合并网格面数不增', () => {
  const batch = new RingBatch();
  landmarks(batch, new Rng(37));
  const mesh = batch.mesh(new MeshBasicMaterial(), 'spring');
  const uv = mesh.geometry.getAttribute('uv');
  let water = 0;
  for (let i = 0; i < uv.count; i++) if (uv.getY(i) === RING.surface.water) water++;
  expect(water).toBeGreaterThan(700);
  expect(mesh.geometry.index!.count / 3).toBe(17531);
  mesh.geometry.dispose();
});

it('中心南缘的过渡带让近界顶点偏向暖石，远处保持草色', () => {
  const band = RING.detail.borderBand;
  expect(band.width).toBeGreaterThanOrEqual(23);
  expect(band.width).toBeLessThanOrEqual(23);
  expect(band.strength).toBeGreaterThanOrEqual(0.65);
  expect(band.strength).toBeLessThanOrEqual(0.65);
  expect(band.jitter).toBeGreaterThanOrEqual(9);
  const region = LAND_WORLD.regions.find((item) => item.id === 'south-forecourt')!;
  const batch = landscape(region, resolveLandRegionSeed(37, 'south-forecourt')!);
  const mesh = batch.mesh(new MeshBasicMaterial({ vertexColors: true }), 'band');
  const pos = mesh.geometry.getAttribute('position'),
    col = mesh.geometry.getAttribute('color');
  const find = (x: number, z: number) => {
    for (let i = 0; i < pos.count; i++) if (pos.getX(i) === x && pos.getZ(i) === z) return i;
    return -1;
  };
  const edge = find(21, 120),
    open = find(21, 162);
  expect(edge).toBeGreaterThanOrEqual(0);
  expect(open).toBeGreaterThanOrEqual(0);
  // 暖石比草色更偏灰白，蓝通道抬升最稳定，不受地块明暗起伏干扰。
  expect(col.getZ(edge)).toBeGreaterThan(col.getZ(open));
  mesh.geometry.dispose();
});

it('松岭三松留在岭内，右翼松与观景亭右檐横向错开', () => {
  const pines = RING.overlook.pines;
  expect(pines).toHaveLength(3);
  for (const [dx, dz, h] of pines) {
    expect(Math.abs(dx)).toBeLessThan(30);
    expect(dz).toBeGreaterThanOrEqual(0);
    expect(h).toBeGreaterThanOrEqual(8);
    expect(h).toBeLessThanOrEqual(16);
  }
  // 按望阙视线 yaw=52° 投影右翼松的横向位置，留出亭檐右缘的轮廓间隙。
  const yaw = (52 * Math.PI) / 180;
  const [dx, dz] = pines[1]!;
  const lateral = -Math.cos(yaw) * dx! + Math.sin(yaw) * dz!;
  expect(lateral).toBeGreaterThan(18);
  expect(lateral).toBeLessThan(24);
  // 右翼近石与松树同向同距微移，保持石底与树基的相对落位。
  const ledge = RING.overlook.ledges[3]!;
  expect(dx! - ledge[0]).toBe(0);
  expect(dz! - ledge[1]).toBe(14);
});

it('九境落点可步行，三轮驻留切换后草叶全部释放，远近轮廓互斥', () => {
  const root = new Group();
  const build = createRingSteps(root, 42, true, { value: 0 });
  let part = build.next();
  while (!part.done) part = build.next();
  const update = part.value;
  let releases = 0,
    created = 0;
  for (let cycle = 0; cycle < 3; cycle++) {
    for (const [, x, z] of RING.views) {
      expect(sampleLandHeight(x, z, true)).not.toBeNull();
      for (let step = 0; step < 12; step++) update({ x, z, forwardX: 0, forwardZ: 1 }, step);
      root.traverse((node) => {
        if (node instanceof Mesh && node.name === 'ring-grasses' && !node.userData['observed']) {
          created++;
          node.userData['observed'] = true;
          node.geometry.addEventListener('dispose', () => releases++);
        }
      });
      for (const { id } of LAND_WORLD.regions) {
        const near = root.getObjectByName(id);
        if (near) expect(near.visible).not.toEqual(root.getObjectByName(`${id}-distant`)?.visible);
      }
    }
    update(null, 0);
    expect(root.getObjectByName('ring-grasses')).toBeUndefined();
    expect(releases).toBe(created);
  }
  expect(created).toBeGreaterThan(0);
  root.traverse((node) => {
    if (node instanceof Mesh) {
      node.geometry.dispose();
      node.material.dispose();
    }
  });
});

it('九境逐站导览每一段都可以沿地图直线到达', () => {
  const tour = LAND_TOURS.find((item) => item.id === 'nine-tour')!;
  const p = { x: 0, z: 85 };
  for (const {
    name,
    point: [x, z],
  } of tour.stops) {
    moveLandPosition(p, x - p.x, z - p.z, true);
    expect(p.x, name).toBeCloseTo(x);
    expect(p.z, name).toBeCloseTo(z);
  }
});

it('十二个门户双向扫掠，通行带与两侧地面相接', () => {
  for (const { x, z } of LAND_WORLD.portals) {
    for (const side of [-1, 1]) {
      const dx = Math.abs(x) === 120 ? side * 6 : 0,
        dz = dx ? 0 : side * 6;
      const p = { x: x - dx, z: z - dz };
      moveLandPosition(p, 2 * dx, 2 * dz, true);
      expect(p.x).toBeCloseTo(x + dx);
      expect(p.z).toBeCloseTo(z + dz);
    }
  }
  expect(sampleLandHeight(220, 119, true)).toBeNull();
  expect(sampleLandHeight(270, 180, true)).toBeNull();
});

it('从南口走完整个外环，经水院桥横跨回庭，验证西北两条连接线', () => {
  const p = { x: 0, z: 83 };
  const walk = (x: number, z: number) => {
    moveLandPosition(p, x - p.x, z - p.z, true);
    expect(p.x, `前往 ${x},${z}`).toBeCloseTo(x);
    expect(p.z, `前往 ${x},${z}`).toBeCloseTo(z);
  };
  walk(0, 240);
  walk(-240, 240);
  walk(-240, -240);
  walk(240, -240);
  walk(240, -50);
  walk(252, -50);
  walk(252, 83);
  walk(240, 83);
  walk(240, 240);
  walk(0, 240);
  walk(0, 83);
  walk(-104, 83);
  walk(-104, 0);
  walk(-240, 0);
  walk(-240, -240);
  walk(0, -240);
  walk(0, -81);
});
