import { describe, expect, it } from 'vitest';
import { MeshBasicMaterial } from 'three';
import { RING } from '@/01-shared';
import { RingBatch } from '@/06-world/land/RingBatch';
import { spray } from '@/06-world/land/RingFlora';

describe('合并网格的分区微染与表面编码', () => {
  it('顶点染色与区间染色都只改颜色，不改坐标和索引', () => {
    const batch = new RingBatch();
    const before = batch.count;
    batch.vertex(1, 2, 3, 0x888888, 1, 0, RING.surface.ground);
    batch.vertex(4, 5, 6, 0xffffff, 1, 0, RING.surface.canopy, [1, 0.5, 0.25]);
    const mesh = batch.mesh(new MeshBasicMaterial({ vertexColors: true }), 'colors');
    const colors = mesh.geometry.getAttribute('color');
    expect(colors.getX(0)).toBeCloseTo(colors.getY(0), 6);
    expect(colors.getY(0)).toBeCloseTo(colors.getZ(0), 6);
    expect(colors.getX(1)).toBeCloseTo(colors.getY(1) * 2, 6);
    expect(mesh.geometry.getAttribute('uv').getY(1)).toBe(RING.surface.canopy);

    batch.tintRange(before + 1, [0.5, 1, 2]);
    const tinted = batch.mesh(new MeshBasicMaterial({ vertexColors: true }), 'tinted');
    expect(tinted.geometry.getAttribute('color').getX(1)).toBeCloseTo(colors.getX(1) * 0.5, 6);
    mesh.geometry.dispose();
    tinted.geometry.dispose();
  });

  it('树冠投影只压暗范围内的地表顶点，不碰树冠与山体', () => {
    const batch = new RingBatch();
    const near = batch.vertex(0, 0, 0, 0xffffff, 1, 0, RING.surface.ground);
    const far = batch.vertex(20, 0, 0, 0xffffff, 1, 0, RING.surface.paving);
    const canopy = batch.vertex(0, 5, 0, 0xffffff, 1, 0, RING.surface.canopy);
    const mountain = batch.vertex(0, 0, 0, 0xffffff, 1, 0, RING.surface.mountain);
    batch.shadeGround(0, 4, 0, 0, 10, 0.5, [0.8, 0.9, 1]);
    const mesh = batch.mesh(new MeshBasicMaterial({ vertexColors: true }), 'shade');
    const colors = mesh.geometry.getAttribute('color');
    expect(colors.getX(near)).toBeCloseTo(0.9, 5);
    expect(colors.getY(near)).toBeCloseTo(0.95, 5);
    expect(colors.getX(far)).toBe(1);
    expect(colors.getX(canopy)).toBe(1);
    expect(colors.getX(mountain)).toBe(1);
    mesh.geometry.dispose();
  });

  it('檐下椭圆暗部按横纵半径分别收边，圆形调用仍沿用旧签名', () => {
    const batch = new RingBatch();
    const inside = batch.vertex(0, 0, 0, 0xffffff, 1, 0, RING.surface.paving);
    const alongX = batch.vertex(3, 0, 0, 0xffffff, 1, 0, RING.surface.paving);
    const alongZ = batch.vertex(0, 0, 3, 0xffffff, 1, 0, RING.surface.paving);
    batch.shadeGround(0, 3, 0, 0, 4, 0.5, [0.8, 0.9, 1], 2);
    const mesh = batch.mesh(new MeshBasicMaterial({ vertexColors: true }), 'ellipse');
    const colors = mesh.geometry.getAttribute('color');
    expect(colors.getX(inside)).toBeCloseTo(0.9, 5);
    expect(colors.getX(alongX)).toBeLessThan(1);
    expect(colors.getX(alongZ)).toBe(1);
    mesh.geometry.dispose();
  });

  it('冠影边缘按世界坐标起伏，中心强度与范围约束不变', () => {
    const batch = new RingBatch();
    const center = batch.vertex(10, 0, 10, 0xffffff, 1, 0, RING.surface.ground);
    const east = batch.vertex(13, 0, 10, 0xffffff, 1, 0, RING.surface.ground);
    const west = batch.vertex(7, 0, 10, 0xffffff, 1, 0, RING.surface.ground);
    const outside = batch.vertex(30, 0, 10, 0xffffff, 1, 0, RING.surface.ground);
    batch.shadeGround(0, 4, 10, 10, 4, 0.5, [0.8, 0.9, 1]);
    const mesh = batch.mesh(new MeshBasicMaterial({ vertexColors: true }), 'wobble');
    const colors = mesh.geometry.getAttribute('color');
    expect(colors.getX(center)).toBeCloseTo(0.9, 5);
    expect(colors.getX(outside)).toBe(1);
    expect(colors.getX(east)).toBeLessThan(1);
    expect(colors.getX(west)).toBeLessThan(1);
    // 同一半径上的东西两点因世界坐标相位不同，压暗程度不再完全对称。
    expect(Math.abs(colors.getX(east) - colors.getX(west))).toBeGreaterThan(0.001);
    expect(RING.detail.shadeWobble).toBeGreaterThanOrEqual(0.23);
    expect(RING.detail.shadeWobble).toBeLessThan(0.3);
    mesh.geometry.dispose();
  });

  it('圆盘折皱随世界坐标错相且索引数不变', () => {
    const build = (z: number) => {
      const batch = new RingBatch();
      batch.disc(0, 5, z, 1, 7, 0xffffff, 0x888888, 0.23);
      return batch.mesh(new MeshBasicMaterial({ vertexColors: true }), 'disc').geometry;
    };
    const a = build(0),
      b = build(7);
    expect(a.index!.count).toBe(b.index!.count);
    const pa = a.getAttribute('position'),
      pb = b.getAttribute('position');
    let maxFoldDiff = 0;
    for (let i = 8; i < 15; i++)
      maxFoldDiff = Math.max(maxFoldDiff, Math.abs(pa.getY(i) - pb.getY(i)));
    expect(maxFoldDiff).toBeGreaterThan(0.005);
    expect(RING.detail.discFold.amplitude).toBeGreaterThanOrEqual(0.5);
    expect(RING.detail.discFold.cross).toBeGreaterThanOrEqual(0.5);
    a.dispose();
    b.dispose();
  });

  it('檐下接触影保持冷青压暗且强度克制', () => {
    const [r, g, b] = RING.detail.contactTint;
    expect(r).toBeGreaterThanOrEqual(0.73);
    expect(r).toBeLessThanOrEqual(0.74);
    expect(g).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(r);
    expect(g).toBeLessThan(0.9);
    expect(RING.contactShade.length).toBeGreaterThan(0);
    expect(RING.contactShade[0]!.strength).toBeGreaterThanOrEqual(0.38);
    expect(RING.contactShade[0]!.strength).toBeLessThan(0.45);
    for (const spot of RING.contactShade.slice(1, 4)) {
      expect(spot.strength).toBeGreaterThanOrEqual(0.34);
      expect(spot.strength).toBeLessThan(0.45);
    }
    for (const spot of RING.contactShade.slice(4))
      expect(spot.strength).toBeGreaterThanOrEqual(0.29);
    const canopy = RING.detail.canopyShade;
    expect(canopy.strength).toBeGreaterThanOrEqual(0.4);
    expect(canopy.strength).toBeLessThanOrEqual(0.45);
    expect(canopy.radius).toBeGreaterThanOrEqual(0.6);
    expect(canopy.radius).toBeLessThanOrEqual(0.6);
    expect(canopy.flower[2]).toBeGreaterThan(canopy.flower[0]);
    expect(canopy.flower[0]).toBeLessThanOrEqual(0.76);
    expect(canopy.pine[1]).toBeGreaterThan(canopy.pine[0]);
    expect(canopy.pine[0]).toBeLessThanOrEqual(0.72);
  });

  it('笔刷的明度收敛只改颜色，不改坐标与索引', () => {
    const a = new RingBatch(),
      b = new RingBatch();
    spray(a, 0, 0, 0, 1, 0.5, 0, 0, 0xffffff, 0x888888);
    spray(b, 0, 0, 0, 1, 0.5, 0, 0, 0xffffff, 0x888888, false, RING.verge.dim);
    const ma = a.mesh(new MeshBasicMaterial(), 'a'),
      mb = b.mesh(new MeshBasicMaterial(), 'b');
    expect(Array.from(ma.geometry.getAttribute('position').array)).toEqual(
      Array.from(mb.geometry.getAttribute('position').array),
    );
    expect(Array.from(ma.geometry.index!.array)).toEqual(Array.from(mb.geometry.index!.array));
    const ca = ma.geometry.getAttribute('color'),
      cb = mb.geometry.getAttribute('color');
    expect(cb.getX(0)).toBeLessThan(ca.getX(0));
    expect(RING.verge.dim).toBeGreaterThanOrEqual(0.92);
    expect(RING.verge.dim).toBeLessThan(1);
    expect(RING.verge.shrubScale).toBeGreaterThanOrEqual(0.99);
    expect(RING.verge.shrubScale).toBeLessThan(1);
    expect(RING.verge.borderScale).toBeGreaterThanOrEqual(0.92);
    expect(RING.verge.borderScale).toBeLessThan(RING.verge.shrubScale);
    ma.geometry.dispose();
    mb.geometry.dispose();
  });

  it('每个分区都有微染配置，且表面码互不重叠', () => {
    const codes = Object.values(RING.surface);
    expect(new Set(codes).size).toBe(codes.length);
    for (const region of ['northwest-ridge', 'east-water-court', 'core-court'] as const)
      expect(RING.regionalTint[region]).toHaveLength(3);
  });
});
