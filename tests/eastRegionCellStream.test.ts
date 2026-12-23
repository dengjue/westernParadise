import { describe, expect, it } from 'vitest';
import { Group, MeshStandardMaterial } from 'three';
import type { PureLandMaterials } from '@/05-materials';
import { createEastRegionCellStream } from '@/06-world/land/EastRegionCellStream';

function createMaterials(): {
  materials: PureLandMaterials;
  owned: MeshStandardMaterial[];
} {
  const owned = Array.from({ length: 6 }, () => new MeshStandardMaterial());
  return {
    materials: {
      stone: owned[0]!,
      carvedStone: owned[1]!,
      dark: owned[2]!,
      jade: owned[3]!,
      goldDark: owned[4]!,
      pathBronze: owned[4]!,
      gold: owned[5]!,
    } as unknown as PureLandMaterials,
    owned,
  };
}

async function flushPromises(): Promise<void> {
  for (let index = 0; index < 80; index++) await Promise.resolve();
}

describe('阶段 4 · 东侧 cell 有界运行时调度', () => {
  it('远处池心分帧首绘，追赶步不合并；近处直达立即显示，离开后取消待显示项', async () => {
    const { materials, owned } = createMaterials();
    const parent = new Group();
    const stream = createEastRegionCellStream(parent, materials, 48);
    const far = { x: 240, z: -143, forwardX: 0, forwardZ: 1 };
    const pond = () => parent.getObjectByName('region-prototype-east-pond');
    for (const cancel of [true, false]) {
      for (let i = 0; i < 24 && !pond(); i++) {
        stream.update(far, 120);
        await flushPromises();
      }
      const water = pond()!;
      const shore = parent.getObjectByName('region-prototype-east-pond-shore')!;
      expect(water.visible).toBe(false);
      for (let i = 0; i < 8; i++) stream.update(far, 16);
      await flushPromises();
      expect(water.visible).toBe(true);
      expect(shore.visible).toBe(false);
      if (!cancel) {
        stream.update({ ...far, x: 252, z: 30 }, 16);
        expect(water.parent!.children.every((mesh) => mesh.visible)).toBe(true);
      }
      stream.update(null, 16);
      await flushPromises();
      expect(pond()).toBeUndefined();
      expect(shore.visible).toBe(!cancel);
    }
    stream.dispose();
    for (const material of owned) material.dispose();
  });
  it.each([24, 48])('%d 米分格从桥端向外看时桥面不会卸载', async (size) => {
    const { materials, owned } = createMaterials();
    const parent = new Group();
    const stream = createEastRegionCellStream(parent, materials, size);
    for (const [z, forwardZ] of [
      [54, 1],
      [-22, -1],
    ] as const) {
      for (let i = 0; i < 24; i++) {
        stream.update({ x: 252, z, forwardX: 0, forwardZ }, 120);
        await flushPromises();
      }
      expect(parent.getObjectByName('region-prototype-east-pond')).toBeDefined();
      expect(stream.snapshot().mounted).toBeLessThanOrEqual(16);
    }
    stream.dispose();
    for (const material of owned) material.dispose();
  });
  it('每逻辑更新最多构建一个 cell，并按姿态装配/卸载驻留 payload', async () => {
    const { materials, owned } = createMaterials();
    const parent = new Group();
    const stream = createEastRegionCellStream(parent, materials);
    const eastPose = { x: 180, z: 0, forwardX: 1, forwardZ: 0 };
    stream.update(eastPose, 120);
    await flushPromises();

    let snapshot = stream.snapshot();
    expect(snapshot.desired).toBe(16);
    expect(snapshot.mounted).toBe(0);
    expect(snapshot.queue.loading).toBe(2);
    expect(snapshot.queue.queued).toBeLessThanOrEqual(14);
    expect(parent.children).toHaveLength(1);

    for (let tick = 0; tick < 8; tick++) stream.update(eastPose, 1000 / 60);
    await flushPromises();
    expect(stream.snapshot().mounted).toBe(1);

    for (let tick = 0; tick < 15; tick++) {
      stream.update(eastPose, 1000 / 60);
      await flushPromises();
    }
    snapshot = stream.snapshot();
    expect(snapshot.mounted).toBe(16);
    expect(snapshot.mounted).toBe(snapshot.queue.ready);

    const regionRoot = parent.children[0] as Group;
    const initialKeys = regionRoot.children.map((cell) => cell.userData['cell']);
    const turnedPose = { x: 300, z: 0, forwardX: -1, forwardZ: 0 };
    stream.update(turnedPose, 120);
    await flushPromises();
    for (let tick = 0; tick < 16; tick++) {
      stream.update(turnedPose, 1000 / 60);
      await flushPromises();
    }
    snapshot = stream.snapshot();
    const turnedKeys = regionRoot.children.map((cell) => cell.userData['cell']);
    expect(snapshot.mounted).toBe(snapshot.queue.ready);
    expect(turnedKeys).toHaveLength(16);
    expect(turnedKeys.filter((key) => initialKeys.includes(key)).length).toBeLessThan(16);

    stream.update(null, 16);
    await flushPromises();
    snapshot = stream.snapshot();
    expect(snapshot).toMatchObject({
      desired: 0,
      mounted: 0,
      queue: { ready: 0, queued: 0 },
    });
    stream.dispose();
    for (const material of owned) material.dispose();
  });

  it('取消等待构建许可的 loader 后，不会挂回迟到 payload', async () => {
    const { materials, owned } = createMaterials();
    const parent = new Group();
    const stream = createEastRegionCellStream(parent, materials);
    stream.update({ x: 180, z: 0, forwardX: 1, forwardZ: 0 }, 120);
    await flushPromises();
    stream.update(null, 16);
    await flushPromises();

    expect(stream.snapshot()).toMatchObject({
      desired: 0,
      mounted: 0,
      queue: { ready: 0, loading: 0, queued: 0 },
    });
    stream.dispose();
    expect(parent.children).toHaveLength(0);
    for (const material of owned) material.dispose();
  });
});
