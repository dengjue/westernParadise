import { describe, expect, it, vi } from 'vitest';
import { Box3, Group, Mesh, MeshStandardMaterial, Raycaster, ShaderLib, Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { LAND_REGION_SURFACE_HEIGHT, LAND_WORLD, RING } from '@/01-shared';
import type { PureLandMaterials } from '@/05-materials';
import { sampleEastPrototypeHeight } from '@/02-core';
import { createEastCourtPalette } from '@/06-world/land/EastCourtScenery';
import { createEastRegionCellPayload } from '@/06-world/land/RegionPrototype';

function createMaterials(): {
  materials: PureLandMaterials;
  owned: MeshStandardMaterial[];
} {
  const owned = Array.from({ length: 8 }, () => new MeshStandardMaterial());
  return {
    materials: {
      stone: owned[0]!,
      carvedStone: owned[1]!,
      dark: owned[2]!,
      jade: owned[3]!,
      goldDark: owned[4]!,
      pathBronze: owned[4]!,
      gold: owned[5]!,
      wood: owned[6]!,
      leaf: owned[7]!,
    } as unknown as PureLandMaterials,
    owned,
  };
}

function cellMeshes(root: Group): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
}

function isForestFloor({ material }: Mesh): boolean {
  return !Array.isArray(material) && material.name === 'east-court-forest-floor';
}

function hasVertex(mesh: Mesh, x: number, y: number, z: number): boolean {
  const positions = mesh.geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index++) {
    if (
      Math.abs(positions.getX(index) - x) < 1e-4 &&
      Math.abs(positions.getY(index) - y) < 1e-4 &&
      Math.abs(positions.getZ(index) - z) < 1e-4
    )
      return true;
  }
  return false;
}

describe('阶段 4 · 东侧水院独立 cell payload', () => {
  it('东院林地带世界坐标细颗粒且不新增着色器变体', () => {
    const scenic = createEastCourtPalette();
    const shader = {
      uniforms: {},
      vertexShader: '#include <begin_vertex>',
      fragmentShader: 'void main() {\n#include <color_fragment>\n}',
    };
    scenic.ground.onBeforeCompile(shader as never, {} as WebGLRenderer);
    expect(LAND_WORLD.prototype.east.groundTransition.westApronBlend).toBe(0.96);
    expect(shader.fragmentShader).toContain('float apron = 1.0 - smoothstep(0.55, 1.0');
    expect(shader.fragmentShader).toContain(
      `float groundCover = max(terrace, apron * ${LAND_WORLD.prototype.east.groundTransition.westApronBlend.toFixed(2)})`,
    );
    expect(shader.fragmentShader).toContain('vec2(100.0, 105.0)');
    expect(shader.fragmentShader).toContain('float floorGrit =');
    expect(shader.fragmentShader).toContain(`floorGrit * ${RING.detail.mediumGrain.toFixed(3)}`);
    expect(scenic.ground.customProgramCacheKey()).toBe('east-court-forest-floor-v1');
    scenic.dispose();
  });

  it('水纹与檐下暖色共享时段权重，晴昼不会保留暮色微光', () => {
    const scenic = createEastCourtPalette();
    const shader = { ...ShaderLib.standard, uniforms: { ...ShaderLib.standard.uniforms } };
    scenic.water.onBeforeCompile(
      shader as Parameters<typeof scenic.water.onBeforeCompile>[0],
      {} as WebGLRenderer,
    );
    expect(shader.fragmentShader).toContain('float swell =');
    expect(shader.fragmentShader).toContain('grain * (0.09 + broken * 0.09) * swell');
    const weight = shader.uniforms['eastWaterDusk']!;
    expect(weight.value).toBe(0);
    scenic.setDusk(0.5);
    expect(weight.value).toBe(LAND_WORLD.prototype.east.scenery.palette.duskWater / 2);
    expect(scenic.lamp.emissiveIntensity).toBe(
      LAND_WORLD.prototype.east.scenery.palette.duskLamp / 2,
    );
    scenic.setDusk(1);
    expect(weight.value).toBe(LAND_WORLD.prototype.east.scenery.palette.duskWater);
    scenic.setDusk(0);
    expect(weight.value).toBe(0);
    expect(scenic.lamp.emissiveIntensity).toBe(0);
    expect(shader.vertexShader).toContain('eastWaterUv = uv;');
    scenic.dispose();
  });

  it('路侧双树花台冠幅与树干比例克制，双树间距仍在石座内', () => {
    const planting = LAND_WORLD.prototype.east.roadsidePlanting;
    expect(planting.beds.length).toBeGreaterThan(0);
    expect(planting.treeSpacing).toBeLessThan(planting.bedWidth);
    expect(planting.trunkHeight).toBeGreaterThanOrEqual(2.6);
    expect(planting.trunkHeight).toBeLessThanOrEqual(3.2);
    expect(planting.canopy.lowerSize[0]).toBeGreaterThanOrEqual(2);
    expect(planting.canopy.lowerSize[0]).toBeLessThanOrEqual(2.5);
    expect(planting.canopy.upperSize[0]).toBeGreaterThanOrEqual(1.3);
    expect(planting.canopy.upperSize[0]).toBeLessThan(planting.canopy.lowerSize[0]);
    expect(planting.canopy.upperOffset).toBeGreaterThan(planting.canopy.lowerOffset);
    // 首处花台与莲庭→苍林中点机位 [126, 57.5] 保持中景距离且退出右缘，兼容 24/48m cell。
    const first = planting.beds[0]!;
    expect(Math.hypot(first.x - 126, first.z - 57.5)).toBeGreaterThanOrEqual(35);
    expect(first.x - planting.bedWidth / 2).toBeGreaterThanOrEqual(144);
    expect(first.x + planting.bedWidth / 2).toBeLessThanOrEqual(168);
    expect(first.z + planting.bedDepth / 2).toBeLessThanOrEqual(72);
    // 第四处花台东移退远，与苍林→芦汀中点机位 [246, 105] 保持 ≥50m，兼容 24/48m cell 归属。
    const fourth = planting.beds[3]!;
    expect(Math.hypot(fourth.x - 246, fourth.z - 105)).toBeGreaterThanOrEqual(50);
    expect(fourth.x - planting.bedWidth / 2).toBeGreaterThanOrEqual(288);
    expect(fourth.x + planting.bedWidth / 2).toBeLessThanOrEqual(312);
    expect(fourth.z - planting.bedDepth / 2).toBeGreaterThanOrEqual(96);
    expect(fourth.z + planting.bedDepth / 2).toBeLessThanOrEqual(120);
  });

  it('三株池树留在池内且避让步桥，冠幅高度保持克制', () => {
    const { pond, scenery } = LAND_WORLD.prototype.east;
    expect(scenery.trees).toHaveLength(3);
    for (const tree of scenery.trees) {
      expect(Math.hypot(tree.x - pond.x, tree.z - pond.z)).toBeLessThan(pond.radius);
      expect(Math.abs(tree.x - pond.bridge.centerX)).toBeGreaterThan(pond.bridge.width / 2 + 4);
      expect(tree.height).toBeGreaterThanOrEqual(9.5);
      expect(tree.height).toBeLessThanOrEqual(16);
      expect(tree.spread).toBeGreaterThanOrEqual(4.4);
      expect(tree.spread).toBeLessThanOrEqual(7);
    }
  });

  it('桥栏可以透看但通行契约不变，林脊只在边界外，微光由共享时段控制', () => {
    const { materials, owned } = createMaterials();
    const { pond } = LAND_WORLD.prototype.east;
    const cellSize = LAND_WORLD.cellSize;
    const scenic = createEastCourtPalette();
    const payload = createEastRegionCellPayload(
      {
        column: Math.floor((pond.x - LAND_WORLD.cellOrigin.x) / cellSize),
        row: Math.floor((pond.z - LAND_WORLD.cellOrigin.z) / cellSize),
      },
      materials,
      cellSize,
      scenic,
    );
    const water = payload.root.getObjectByName('region-prototype-east-pond') as Mesh;
    expect(water.geometry.hasAttribute('color')).toBe(true);
    expect(water.material).toBe(scenic.water);
    const eastEdge = LAND_WORLD.prototype.bounds.maxX;
    const { landmark } = LAND_WORLD.prototype.east;
    const pavilion = createEastRegionCellPayload(
      {
        column: Math.floor((landmark.x - LAND_WORLD.cellOrigin.x) / cellSize),
        row: Math.floor((landmark.z - LAND_WORLD.cellOrigin.z) / cellSize),
      },
      materials,
      cellSize,
      scenic,
    );
    for (const name of ['east-court-near-ridge', 'east-court-far-ridge']) {
      const ridge = pavilion.root.getObjectByName(name)!;
      expect(new Box3().setFromObject(ridge).min.x).toBeGreaterThan(eastEdge);
    }
    expect(cellMeshes(pavilion.root).some(({ material }) => material === scenic.lamp)).toBe(true);
    const { bridge } = pond;
    const z = bridge.minZ + 1.5;
    const deck = LAND_REGION_SURFACE_HEIGHT + bridge.rise;
    const rail = bridge.centerX + bridge.width / 2 - 0.18;
    payload.root.updateMatrixWorld(true);
    const throughGap = new Raycaster(new Vector3(rail - 0.5, deck + 0.4, z), new Vector3(1), 0, 1);
    expect(throughGap.intersectObject(payload.root, true)).toHaveLength(0);
    expect(sampleEastPrototypeHeight(bridge.centerX, z)).toBe(deck);
    const leaves = payload.root.children.filter(
      (child) => child.name === 'east-court-floating-leaf',
    );
    expect(leaves.length).toBe(16);
    // 浮叶平面朝向与叶径按索引错开，不再是一圈同向同心叶。
    expect(new Set(leaves.map((leaf) => leaf.rotation.z.toFixed(3))).size).toBe(16);
    const leafRadii = leaves.map((leaf) => (leaf as Mesh).geometry.boundingSphere!.radius);
    expect(Math.max(...leafRadii) - Math.min(...leafRadii)).toBeGreaterThan(0.15);
    expect(LAND_WORLD.prototype.east.pond.leafJitter.size).toBeGreaterThan(0);
    for (const side of [-1, 1]) {
      const edge = side < 0 ? bridge.minZ : bridge.maxZ;
      for (const fraction of [0, 0.1, 0.5, 0.9, 1]) {
        const at = edge - side * fraction * bridge.rampLength;
        const ray = new Raycaster(new Vector3(bridge.centerX, deck + 1, at), new Vector3(0, -1, 0));
        const surface = ray.intersectObject(payload.root)[0]?.point.y;
        expect(surface).toBeCloseTo(LAND_REGION_SURFACE_HEIGHT + fraction * bridge.rise, 5);
        expect(sampleEastPrototypeHeight(bridge.centerX, at)).toBeCloseTo(surface!, 5);
      }
    }
    expect(sampleEastPrototypeHeight(rail, pond.z)).toBeNull();
    expect(sampleEastPrototypeHeight(pond.x + 8, pond.z)).toBeNull();
    expect(cellMeshes(payload.root).some(({ material }) => material === scenic.glow)).toBe(true);
    const onDispose = vi.fn();
    scenic.glow.addEventListener('dispose', onDispose);
    scenic.setDusk(1);
    expect(scenic.glow.emissiveIntensity).toBeGreaterThan(0);
    scenic.setDusk(0);
    expect(scenic.glow.emissiveIntensity).toBe(0);
    payload.dispose();
    pavilion.dispose();
    expect(onDispose).not.toHaveBeenCalled();
    scenic.dispose();
    expect(onDispose).toHaveBeenCalledOnce();
    for (const material of owned) material.dispose();
  });

  it.each([24, 48])('%d 米 payload 仅生成指定 cell 的构件', (cellSize) => {
    const { materials, owned } = createMaterials();
    const { pond } = LAND_WORLD.prototype.east;
    const coordinates = {
      column: Math.floor((pond.x - LAND_WORLD.cellOrigin.x) / cellSize),
      row: Math.floor((pond.z - LAND_WORLD.cellOrigin.z) / cellSize),
    };
    const payload = createEastRegionCellPayload(coordinates, materials, cellSize);
    const meshes = cellMeshes(payload.root);

    expect(payload.key).toBe(`${coordinates.column},${coordinates.row}`);
    expect(payload.root.userData['cell']).toBe(payload.key);
    expect(meshes.some(({ name }) => name === 'region-prototype-east-pond')).toBe(true);
    expect(meshes.some(({ name }) => name === 'region-prototype-east-pond-shore')).toBe(true);
    expect(meshes.filter(isForestFloor)).toHaveLength(1);
    for (const mesh of meshes)
      if (mesh.userData['cell'] !== undefined) expect(mesh.userData['cell']).toBe(payload.key);

    payload.dispose();
    for (const material of owned) material.dispose();
  });

  it.each([24, 48])('%d 米路侧双树花台完整归属单个 cell', (cellSize) => {
    const { materials, owned } = createMaterials();
    const planting = LAND_WORLD.prototype.east.roadsidePlanting;

    for (const bed of planting.beds) {
      const coordinates = {
        column: Math.floor((bed.x - LAND_WORLD.cellOrigin.x) / cellSize),
        row: Math.floor((bed.z - LAND_WORLD.cellOrigin.z) / cellSize),
      };
      const payload = createEastRegionCellPayload(coordinates, materials, cellSize);
      const foliage = cellMeshes(payload.root).filter(
        ({ material }) => material === materials.leaf,
      );

      expect(foliage).toHaveLength(1);
      expect(foliage[0]!.userData['cell']).toBe(payload.key);
      const bounds = new Box3().setFromObject(foliage[0]!);
      const cellMinX = LAND_WORLD.cellOrigin.x + coordinates.column * cellSize;
      const cellMinZ = LAND_WORLD.cellOrigin.z + coordinates.row * cellSize;
      expect(bounds.min.x).toBeGreaterThanOrEqual(cellMinX);
      expect(bounds.max.x).toBeLessThanOrEqual(cellMinX + cellSize);
      expect(bounds.min.z).toBeGreaterThanOrEqual(cellMinZ);
      expect(bounds.max.z).toBeLessThanOrEqual(cellMinZ + cellSize);

      payload.dispose();
    }

    for (const material of owned) material.dispose();
  });

  it.each([24, 48])('%d 米步桥支路在 cell Z 边界处分段且无漏段', (cellSize) => {
    const { materials, owned } = createMaterials();
    const { east } = LAND_WORLD.prototype;
    const { bridge } = east.pond;
    const { width } = east.bridgeApproach;
    const startZ = bridge.maxZ;
    const endZ = east.route.minZ;
    const leftX = bridge.centerX - width / 2;
    const rightX = bridge.centerX + width / 2;
    let segmentStart: number = startZ;

    while (segmentStart < endZ) {
      const row = Math.floor((segmentStart - LAND_WORLD.cellOrigin.z) / cellSize);
      const cellMaxZ = LAND_WORLD.cellOrigin.z + (row + 1) * cellSize;
      const segmentEnd = Math.min(endZ, cellMaxZ);
      const coordinates = {
        column: Math.floor((bridge.centerX - LAND_WORLD.cellOrigin.x) / cellSize),
        row,
      };
      const payload = createEastRegionCellPayload(coordinates, materials, cellSize);
      const paving = cellMeshes(payload.root).find(({ material }) => material === materials.stone);

      expect(paving).toBeDefined();
      for (const x of [leftX, rightX])
        for (const z of [segmentStart, segmentEnd])
          expect(hasVertex(paving!, x, LAND_REGION_SURFACE_HEIGHT, z)).toBe(true);

      const ground = cellMeshes(payload.root).find(isForestFloor);
      expect(ground).toBeDefined();
      for (const x of [leftX, rightX])
        for (const z of [segmentStart, segmentEnd])
          expect(hasVertex(ground!, x, east.groundHeight, z)).toBe(true);

      payload.dispose();
      segmentStart = segmentEnd;
    }

    expect(segmentStart).toBe(endZ);
    for (const material of owned) material.dispose();
  });

  it.each([24, 48])('%d 米路面 cell 不在铺装下重复生成同高地基', (cellSize) => {
    const { materials, owned } = createMaterials();
    const { route } = LAND_WORLD.prototype.east;
    const region = LAND_WORLD.regions.find(({ id }) => id === 'east-water-court')!;
    const x = Math.max(region.bounds.minX, route.minX) + cellSize / 2;
    const z = (route.minZ + route.maxZ) / 2;
    const coordinates = {
      column: Math.floor((x - LAND_WORLD.cellOrigin.x) / cellSize),
      row: Math.floor((z - LAND_WORLD.cellOrigin.z) / cellSize),
    };
    const payload = createEastRegionCellPayload(coordinates, materials, cellSize);
    const ground = cellMeshes(payload.root).find(isForestFloor);
    expect(ground).toBeDefined();
    const positions = ground!.geometry.getAttribute('position');
    const groundZ = Array.from({ length: positions.count }, (_, index) => positions.getZ(index));
    const groundMinZ = LAND_WORLD.cellOrigin.z + coordinates.row * cellSize;
    const groundMaxZ = groundMinZ + cellSize;

    expect(groundZ).toContain(Math.max(route.minZ, groundMinZ));
    expect(groundZ).toContain(Math.min(route.maxZ, groundMaxZ));
    expect(groundZ).not.toContain(z);

    payload.dispose();
    for (const material of owned) material.dispose();
  });

  it('释放一个 cell 只销毁自己的几何，不销毁共享材质或相邻 payload', () => {
    const { materials, owned } = createMaterials();
    const bed = LAND_WORLD.prototype.east.roadsidePlanting.beds[0]!;
    const plantedCell = {
      column: Math.floor((bed.x - LAND_WORLD.cellOrigin.x) / LAND_WORLD.cellSize),
      row: Math.floor((bed.z - LAND_WORLD.cellOrigin.z) / LAND_WORLD.cellSize),
    };
    const first = createEastRegionCellPayload(plantedCell, materials);
    const second = createEastRegionCellPayload(
      { column: plantedCell.column + 1, row: plantedCell.row },
      materials,
    );
    expect(cellMeshes(first.root).some(({ material }) => material === materials.leaf)).toBe(true);
    const parent = new Group();
    parent.add(first.root, second.root);
    const geometries = cellMeshes(first.root).map(({ geometry }) => geometry);
    const geometryDisposals = geometries.map(() => vi.fn());
    geometries.forEach((geometry, index) =>
      geometry.addEventListener('dispose', geometryDisposals[index]!),
    );
    const materialDispose = vi.fn();
    materials.jade.addEventListener('dispose', materialDispose);
    const foliageMaterialDispose = vi.fn();
    materials.leaf.addEventListener('dispose', foliageMaterialDispose);

    first.dispose();
    first.dispose();

    expect(parent.children).toEqual([second.root]);
    expect(first.root.children).toHaveLength(0);
    expect(geometryDisposals.every((dispose) => dispose.mock.calls.length === 1)).toBe(true);
    expect(cellMeshes(second.root).length).toBeGreaterThan(0);
    expect(materialDispose).not.toHaveBeenCalled();
    expect(foliageMaterialDispose).not.toHaveBeenCalled();

    second.dispose();
    for (const material of owned) material.dispose();
  });

  it('拒绝落在东区之外的 cell 坐标', () => {
    const { materials, owned } = createMaterials();
    expect(() => createEastRegionCellPayload({ column: 0, row: 0 }, materials)).toThrow(
      '不属于东侧水院',
    );
    expect(() => createEastRegionCellPayload({ column: 10.5, row: 5 }, materials)).toThrow(
      '坐标必须是整数',
    );
    for (const material of owned) material.dispose();
  });
});
