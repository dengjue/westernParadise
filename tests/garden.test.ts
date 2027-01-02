import { describe, expect, it, vi } from 'vitest';
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  InstancedBufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { LAND_GARDEN, LAND_GARDEN_QUALITY, LAND_WORLD, PURE_LAND } from '@/01-shared';
import {
  createGardenLayout,
  createGardenLayoutSteps,
  isPondClear,
  sampleGardenLeaf,
} from '@/02-core';
import type { PondCircle } from '@/02-core';
import type { PureLandMaterials } from '@/05-materials';
import { createGardenWind } from '@/05-materials';
import { createGarden, createGardenSteps } from '@/06-world/land/Garden';
import { LandBuilder } from '@/06-world/land/Builder';
import {
  finishGardenInstancesSteps,
  lilyGeometry,
  lotusPetalGeometry,
  treeLeafGeometry,
} from '@/06-world/land/GardenGeometry';
import { partitionGarden } from '@/06-world/land/SpatialGarden';
import { DistanceLod } from '@/04-engine';

function materials(): PureLandMaterials {
  return {
    stone: new MeshStandardMaterial(),
    carvedStone: new MeshStandardMaterial(),
    gold: new MeshStandardMaterial(),
    goldDark: new MeshStandardMaterial(),
    pathBronze: new MeshStandardMaterial(),
    sculpture: new MeshStandardMaterial(),
    sculptureFold: new MeshStandardMaterial(),
    jade: new MeshStandardMaterial(),
    roof: new MeshStandardMaterial(),
    giltTile: new MeshStandardMaterial(),
    tileEnd: new MeshStandardMaterial(),
    frieze: new MeshStandardMaterial(),
    wood: new MeshStandardMaterial(),
    dark: new MeshStandardMaterial(),
    pearl: new MeshStandardMaterial(),
    glow: new MeshBasicMaterial(),
    leaf: new MeshStandardMaterial(),
    lily: new MeshStandardMaterial(),
    lotus: LAND_GARDEN.lotus.colors.map(() => new MeshStandardMaterial()),
  };
}

function measure(root: Group) {
  const buffers = new Set<unknown>();
  let triangles = 0,
    geometryBytes = 0,
    instanceBytes = 0,
    calls = 0;
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    calls++;
    const geometry: BufferGeometry = object.geometry;
    triangles +=
      ((geometry.index?.count ?? geometry.getAttribute('position').count) / 3) *
      (object instanceof InstancedMesh ? object.count : 1);
    const account = (
      attribute: { array: ArrayLike<number> & { byteLength: number } },
      instance = false,
    ) => {
      if (buffers.has(attribute)) return;
      buffers.add(attribute);
      if (instance) instanceBytes += attribute.array.byteLength;
      else geometryBytes += attribute.array.byteLength;
    };
    if (geometry.index) account(geometry.index);
    for (const attribute of Object.values(geometry.attributes))
      account(attribute, 'isInstancedBufferAttribute' in attribute);
    if (object instanceof InstancedMesh) {
      account(object.instanceMatrix, true);
      if (object.instanceColor) account(object.instanceColor, true);
    }
  });
  return { triangles, geometryBytes, instanceBytes, calls };
}

function dispose(root: Group, fixture: PureLandMaterials): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    if (object.name === 'garden-crown-shadow-proxy') object.material.dispose();
  });
  for (const value of Object.values(fixture)) {
    if (Array.isArray(value)) for (const material of value) material.dispose();
    else value.dispose();
  }
}

describe('稳定园林布局', () => {
  it('宝树主干半径保持近景微丰设定', () => {
    expect(LAND_GARDEN.trees.trunkRadius).toBe(0.285);
  });

  it('同 seed 重建逐位一致，独立叶片抽样不影响骨架与花心，不同 seed 有变化', () => {
    const first = createGardenLayout(20261113);
    const layoutSteps = createGardenLayoutSteps(20261113);
    let layoutYields = 0,
      next = layoutSteps.next();
    while (!next.done) {
      layoutYields++;
      next = layoutSteps.next();
    }
    expect(next.value).toEqual(first);
    expect(layoutYields).toBeGreaterThan(400);

    for (let index = 0; index < 1000; index++) sampleGardenLeaf(20261113, first.trees[0]!, index);
    expect(createGardenLayout(20261113)).toEqual(first);
    const other = createGardenLayout(20261114);
    expect(other.trees.map((tree) => tree.height)).not.toEqual(
      first.trees.map((tree) => tree.height),
    );
    expect(other.lotuses.map((flower) => [flower.x, flower.z])).not.toEqual(
      first.lotuses.map((flower) => [flower.x, flower.z]),
    );
    expect(first.trees).toHaveLength(28);
    expect(first.lotuses).toHaveLength(LAND_GARDEN.lotus.count);
    for (const side of [-1, 1]) {
      expect(
        new Set(
          first.lotuses
            .filter((flower) => Math.sign(flower.x) === side)
            .map((flower) => flower.color),
        ).size,
      ).toBe(4);
    }
  });

  it('多个种子的花瓣/莲叶连同风动外包围均不进入池岸、树岛或彼此重叠', () => {
    for (const seed of [0, 1, 7, 42, 20261113, 20261114, 0xffffffff]) {
      const layout = createGardenLayout(seed);
      const circles: PondCircle[] = layout.lotuses.flatMap((flower) => [flower, ...flower.leaves]);
      expect(circles).toHaveLength(LAND_GARDEN.lotus.count * (1 + LAND_GARDEN.lily.perFlower));
      for (let i = 0; i < circles.length; i++) {
        expect(isPondClear(circles[i]!, layout.trees), `seed=${seed}, circle=${i}`).toBe(true);
        for (let j = i + 1; j < circles.length; j++) {
          const a = circles[i]!,
            b = circles[j]!;
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(
            a.radius + b.radius + LAND_GARDEN.pond.clearance,
          );
        }
      }
    }
  }, 15_000);

  it('连续种子与高位种子均能在有限次数内完成布局', () => {
    for (let seed = 0; seed < 64; seed++) {
      expect(createGardenLayout(Math.imul(seed + 1, 0x9e3779b1)).lotuses).toHaveLength(
        LAND_GARDEN.lotus.count,
      );
    }
  });

  it('东池借景水带避开风动花叶的外缘，四色近景与两岸行树原位保留', () => {
    const { trees, lotuses } = createGardenLayout(42);
    expect(lotuses.slice(0, 4).map(({ x, z, color }) => [x, z, color])).toEqual(
      LAND_GARDEN.lotus.anchors.map(([x, z], color) => [x, z, color]),
    );
    const { from, to, radius } = LAND_GARDEN.eastPondComposition.waterWindow;
    for (const pond of lotuses.flatMap((flower) => [flower, ...flower.leaves])) {
      if (pond.x < 0) continue;
      for (let step = 0; step <= 10; step++) {
        const t = step / 10;
        const x = from[0] + (to[0] - from[0]) * t;
        const z = from[1] + (to[1] - from[1]) * t;
        expect(Math.hypot(pond.x - x, pond.z - z)).toBeGreaterThanOrEqual(radius + pond.radius);
      }
    }
    for (const tree of trees) {
      expect(tree.x).toBe(tree.side * LAND_GARDEN.trees.lanes[tree.lane]!);
      expect(tree.z).toBe(LAND_GARDEN.trees.startZ + tree.row * LAND_GARDEN.trees.spacing);
    }
  });
});

describe('曲面植物与风动', () => {
  it('取消实例包围体分帧阶段会释放尚未挂载的树叶网格', () => {
    const root = new Group(),
      fixture = materials(),
      builder = new LandBuilder();
    let stage = '';
    const disposed = vi.spyOn(InstancedMesh.prototype, 'dispose');
    const steps = createGardenSteps(root, builder, fixture, 20261113, 'high', false, (next) => {
      stage = next;
    });
    let next = steps.next();
    while (!next.done && stage !== 'garden:trees:bounds') next = steps.next();
    expect(next.done).toBe(false);
    expect(stage).toBe('garden:trees:bounds');

    steps.return(undefined as never);
    builder.abort();

    expect(disposed).toHaveBeenCalled();
    expect(root.getObjectByName('jewel-tree-leaves')).toBeUndefined();
    disposed.mockRestore();
    dispose(root, fixture);
  });

  it('分帧计算实例包围体与 Three 同步结果一致', () => {
    const count = 150,
      margin = 0.55,
      material = new MeshBasicMaterial(),
      referenceGeometry = new BoxGeometry(),
      stagedGeometry = referenceGeometry.clone(),
      reference = new InstancedMesh(referenceGeometry, material, count),
      staged = new InstancedMesh(stagedGeometry, material, count),
      transform = new Object3D();

    referenceGeometry.setAttribute(
      'gardenWind',
      new InstancedBufferAttribute(new Float32Array(count * 4), 4),
    );
    stagedGeometry.setAttribute(
      'gardenWind',
      new InstancedBufferAttribute(new Float32Array(count * 4), 4),
    );
    for (let index = 0; index < count; index++) {
      transform.position.set(index * 0.37 - 20, (index % 7) * 0.13, (index % 11) * -0.29);
      transform.rotation.set(index * 0.01, index * 0.03, index * -0.02);
      transform.scale.set(0.8 + (index % 3) * 0.1, 0.7 + (index % 5) * 0.08, 0.9);
      transform.updateMatrix();
      reference.setMatrixAt(index, transform.matrix);
      staged.setMatrixAt(index, transform.matrix);
    }

    reference.computeBoundingBox();
    reference.computeBoundingSphere();
    reference.boundingBox!.expandByScalar(margin);
    reference.boundingSphere!.radius += margin;

    let yields = 0;
    const steps = finishGardenInstancesSteps(staged, margin);
    for (let next = steps.next(); !next.done; next = steps.next()) yields++;

    expect(yields).toBe(2);
    expect(staged.boundingBox!.min.toArray()).toEqual(reference.boundingBox!.min.toArray());
    expect(staged.boundingBox!.max.toArray()).toEqual(reference.boundingBox!.max.toArray());
    expect(staged.boundingSphere!.center.toArray()).toEqual(
      reference.boundingSphere!.center.toArray(),
    );
    expect(staged.boundingSphere!.radius).toBe(reference.boundingSphere!.radius);

    reference.dispose();
    staged.dispose();
    referenceGeometry.dispose();
    stagedGeometry.dispose();
    material.dispose();
  });

  it.each([24, 48])(
    '%d 米植物分块无实例丢失，三级共享矩阵/颜色/风属性，远景仍覆盖每棵树',
    (cellSize) => {
      const root = new Group(),
        fixture = materials(),
        builder = new LandBuilder();
      const garden = createGarden(root, builder, fixture, 20261113, 'high', false);
      builder.flush(root);
      const sources = new Map(
        root.children
          .filter(
            (object): object is InstancedMesh =>
              object instanceof InstancedMesh && object.name !== 'garden-crown-shadow-proxy',
          )
          .map((object) => [object.name, object]),
      );
      partitionGarden(root, garden.layout.trees, 'high', cellSize);
      root.updateMatrixWorld(true);
      const covered = new Map<string, Set<number>>();
      for (const lod of root.children) {
        if (!(lod instanceof DistanceLod)) continue;
        const base = lod.children[0] as InstancedMesh,
          original = sources.get(base.name)!;
        const indices = base.userData['sourceIndices'] as Uint32Array;
        const seen = covered.get(base.name) ?? new Set<number>();
        covered.set(base.name, seen);
        for (let i = 0; i < indices.length; i++) {
          const source = indices[i]!;
          expect(seen.has(source)).toBe(false);
          seen.add(source);
          expect(base.instanceMatrix.array.slice(i * 16, i * 16 + 16)).toEqual(
            original.instanceMatrix.array.slice(source * 16, source * 16 + 16),
          );
        }
        const version = base.instanceMatrix.version;
        garden.update(120);
        expect(base.instanceMatrix.version).toBe(version);
        for (const object of lod.children) {
          const mesh = object as InstancedMesh;
          expect(mesh.instanceMatrix).toBe(base.instanceMatrix);
          expect(mesh.instanceColor).toBe(base.instanceColor);
          expect(mesh.geometry.getAttribute('gardenWind')).toBe(
            base.geometry.getAttribute('gardenWind'),
          );
          expect(mesh.geometry.index!.count).toBeLessThanOrEqual(base.geometry.index!.count);
          if (base.name !== 'jewel-tree-leaves') expect(mesh.count).toBe(base.count);
          else {
            const trees = (ids: Uint32Array) =>
              new Set(
                Array.from(ids, (id) => Math.floor(id / LAND_GARDEN_QUALITY.high.leavesPerTree)),
              );
            expect(trees(indices.slice(0, mesh.count))).toEqual(trees(indices));
          }
        }
      }
      for (const [name, source] of sources) expect(covered.get(name)!.size).toBe(source.count);
      dispose(root, fixture);
    },
  );

  it('第三人称阶段 3 植物 cell 使用全图西北角稳定原点', () => {
    const root = new Group();
    const fixture = materials();
    const builder = new LandBuilder();
    const garden = createGarden(root, builder, fixture, 20261113, 'high', false);
    builder.flush(root);
    const sources = new Map(
      root.children
        .filter(
          (object): object is InstancedMesh =>
            object instanceof InstancedMesh && object.name !== 'garden-crown-shadow-proxy',
        )
        .map((object) => [object.name, object]),
    );
    const cellOrigin = [LAND_WORLD.cellOrigin.x, LAND_WORLD.cellOrigin.z] as const;
    partitionGarden(root, garden.layout.trees, 'high', 48, cellOrigin);
    for (const lod of root.children) {
      if (!(lod instanceof DistanceLod)) continue;
      const base = lod.children[0] as InstancedMesh;
      const original = sources.get(base.name)!;
      const indices = base.userData['sourceIndices'] as Uint32Array;
      const cells = new Set<string>();
      for (const sourceIndex of indices) {
        const tree =
          base.name === 'jewel-tree-leaves'
            ? garden.layout.trees[Math.floor(sourceIndex / LAND_GARDEN_QUALITY.high.leavesPerTree)]
            : undefined;
        const x = tree?.x ?? original.instanceMatrix.array[sourceIndex * 16 + 12]!;
        const z = tree?.z ?? original.instanceMatrix.array[sourceIndex * 16 + 14]!;
        cells.add(
          `${Math.floor((x - cellOrigin[0]) / 48)},${Math.floor((z - cellOrigin[1]) / 48)}`,
        );
      }
      expect(cells).toEqual(new Set([base.userData['cell'] as string]));
    }
    dispose(root, fixture);
  });

  it('四档曲面坐标与法线有限；莲叶朝上且边缘高于叶心', () => {
    expect(LAND_GARDEN.lily.edgeLift).toBe(0.066);
    for (const quality of ['low', 'medium', 'high', 'ultra'] as const) {
      for (const geometry of [
        treeLeafGeometry(quality),
        lotusPetalGeometry(quality),
        lilyGeometry(quality),
      ]) {
        for (const name of ['position', 'normal', 'uv'])
          for (const value of geometry.getAttribute(name).array)
            expect(Number.isFinite(value)).toBe(true);
        geometry.dispose();
      }
      const leaf = lilyGeometry(quality),
        normal = leaf.getAttribute('normal');
      for (let index = 0; index < normal.count; index++)
        expect(normal.getY(index)).toBeGreaterThanOrEqual(0);
      leaf.computeBoundingBox();
      expect(leaf.boundingBox!.max.y).toBeGreaterThan(LAND_GARDEN.lily.edgeLift);
      expect(leaf.boundingBox!.max.y).toBeGreaterThan(0.04);
      expect(leaf.boundingBox!.min.y + PURE_LAND.waterY + LAND_GARDEN.lily.height).toBeGreaterThan(
        PURE_LAND.waterY + 0.04,
      );
      leaf.dispose();
    }
  });

  it('减动效的幅度和时钟归零，普通模式只更新时间引用', () => {
    const still = createGardenWind(true),
      moving = createGardenWind(false);
    const uniform = moving.uniforms.gardenTime;
    still.update(123);
    moving.update(123);
    expect(still.uniforms.gardenMotion.value).toBe(0);
    expect(still.uniforms.gardenTime.value).toBe(0);
    expect(moving.uniforms.gardenTime).toBe(uniform);
    expect(moving.uniforms.gardenTime.value).toBe(123);
  });

  it('high/low 真正构建后的主布局和叶片子集一致，风动不重传实例矩阵且包围体有余量', () => {
    const roots: Group[] = [],
      fixtures: PureLandMaterials[] = [],
      gardens = [],
      reports = [];
    for (const quality of ['high', 'low'] as const) {
      const root = new Group(),
        builder = new LandBuilder(),
        fixture = materials();
      const garden = createGarden(root, builder, fixture, 20261113, quality, false);
      builder.flush(root);
      roots.push(root);
      fixtures.push(fixture);
      gardens.push(garden);
      const leaves = root.getObjectByName('jewel-tree-leaves') as InstancedMesh;
      const before = leaves.instanceMatrix.array.slice(),
        version = leaves.instanceMatrix.version;
      garden.update(30);
      expect(leaves.instanceMatrix.array).toEqual(before);
      expect(leaves.instanceMatrix.version).toBe(version);
      expect(leaves.castShadow).toBe(false);
      const matrix = new Matrix4(),
        point = new Vector3();
      const geometry = leaves.geometry,
        vertices = geometry.getAttribute('position');
      for (let instance = 0; instance < leaves.count; instance += 31) {
        leaves.getMatrixAt(instance, matrix);
        for (let vertex = 0; vertex < vertices.count; vertex++) {
          point.fromBufferAttribute(vertices, vertex).applyMatrix4(matrix);
          expect(
            leaves.boundingSphere!.radius - leaves.boundingSphere!.center.distanceTo(point),
          ).toBeGreaterThanOrEqual(LAND_GARDEN.wind.treeBounds - 0.001);
        }
      }
      reports.push({ quality, ...measure(root) });
    }
    expect(gardens[0]!.layout).toEqual(gardens[1]!.layout);
    const high = roots[0]!.getObjectByName('jewel-tree-leaves') as InstancedMesh;
    const low = roots[1]!.getObjectByName('jewel-tree-leaves') as InstancedMesh;
    const a = new Matrix4(),
      b = new Matrix4();
    for (let tree = 0; tree < 28; tree++)
      for (let index = 0; index < LAND_GARDEN_QUALITY.low.leavesPerTree; index++) {
        high.getMatrixAt(tree * LAND_GARDEN_QUALITY.high.leavesPerTree + index, a);
        low.getMatrixAt(tree * LAND_GARDEN_QUALITY.low.leavesPerTree + index, b);
        expect(a.elements).toEqual(b.elements);
      }
    expect(reports[0]!.triangles).toBeLessThan(950_000);
    expect(reports[1]!.triangles).toBeLessThan(reports[0]!.triangles);
    if (process.env.LAND_GARDEN_REPORT === '1') console.info(JSON.stringify(reports, null, 2));
    for (let index = 0; index < roots.length; index++) dispose(roots[index]!, fixtures[index]!);
  });
});
