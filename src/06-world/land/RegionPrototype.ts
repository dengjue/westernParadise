import { BoxGeometry, CircleGeometry, Group, Mesh, RingGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { LAND_CRAFT, LAND_REGION_SURFACE_HEIGHT, LAND_RENDER, LAND_WORLD } from '@/01-shared';
import { LandCellResourceScope } from '@/02-core';
import type { PureLandMaterials } from '@/05-materials';
import { LandBuilder } from './Builder';
import {
  buildEastCourtBanks,
  createEastCourtPalette,
  eastCourtRidgeGeometry,
  eastCourtWaterGeometry,
} from './EastCourtScenery';
import type { EastCourtPalette } from './EastCourtScenery';
import { roofGeometry, roofPoint } from './Roof';

export interface EastRegionCellCoordinates {
  readonly column: number;
  readonly row: number;
}

export interface EastRegionCellPayload {
  readonly key: string;
  readonly coordinates: EastRegionCellCoordinates;
  readonly root: Group;
  /** 从父组卸下并释放 cell 独占几何；共享材质仍归世界材质所有者管理。 */
  dispose(): void;
}

type EastRoadsideBed = (typeof LAND_WORLD.prototype.east.roadsidePlanting.beds)[number];
type EastRoadsidePlanting = typeof LAND_WORLD.prototype.east.roadsidePlanting;

/** 将一组双树花台作为静态合批构件写入唯一所属 cell。 */
function buildEastRoadsidePlanting(
  builder: LandBuilder,
  materials: PureLandMaterials,
  bed: EastRoadsideBed,
  config: EastRoadsidePlanting,
  surfaceHeight: number,
): void {
  builder.box(
    materials.carvedStone,
    [bed.x, surfaceHeight + config.bedHeight / 2, bed.z],
    [config.bedWidth, config.bedHeight, config.bedDepth],
  );

  const soilTop = surfaceHeight + config.bedHeight + config.soilThickness;
  builder.box(
    materials.dark,
    [bed.x, surfaceHeight + config.bedHeight + config.soilThickness / 2, bed.z],
    [
      config.bedWidth - config.soilInset * 2,
      config.soilThickness,
      config.bedDepth - config.soilInset * 2,
    ],
  );

  for (const side of [-1, 1] as const) {
    const treeX = bed.x + side * (config.treeSpacing / 2);
    builder.cylinder(
      materials.wood,
      [treeX, soilTop + config.trunkHeight / 2, bed.z],
      config.trunkRadius,
      config.trunkHeight,
    );
    builder.sphere(
      materials.leaf,
      [treeX, soilTop + config.trunkHeight + config.canopy.lowerOffset, bed.z],
      config.canopy.lowerSize,
    );
    builder.sphere(
      materials.leaf,
      [treeX, soilTop + config.trunkHeight + config.canopy.upperOffset, bed.z],
      config.canopy.upperSize,
    );
  }
}

/** 独立构建东侧水院的一个 cell；payload 可直接交给有界队列管理。 */
export function createEastRegionCellPayload(
  coordinates: EastRegionCellCoordinates,
  materials: PureLandMaterials,
  cellSize: number = LAND_WORLD.cellSize,
  sharedScenery?: EastCourtPalette,
): EastRegionCellPayload {
  const { east } = LAND_WORLD.prototype;
  const region = LAND_WORLD.regions.find(({ id }) => id === 'east-water-court');
  if (!region) throw new Error('缺少东侧水院分区定义');
  if (
    !LAND_RENDER.cellCandidates.includes(cellSize as (typeof LAND_RENDER.cellCandidates)[number]) ||
    LAND_WORLD.regionSize % cellSize !== 0
  )
    throw new RangeError(`东侧原型 cellSize 必须是有效候选值：${cellSize}`);

  const { bounds } = region;
  const { column, row } = coordinates;
  if (!Number.isInteger(column) || !Number.isInteger(row))
    throw new RangeError('东侧 cell 坐标必须是整数');
  const minColumn = Math.floor((bounds.minX - LAND_WORLD.cellOrigin.x) / cellSize);
  const maxColumn = Math.ceil((bounds.maxX - LAND_WORLD.cellOrigin.x) / cellSize);
  const minRow = Math.floor((bounds.minZ - LAND_WORLD.cellOrigin.z) / cellSize);
  const maxRow = Math.ceil((bounds.maxZ - LAND_WORLD.cellOrigin.z) / cellSize);
  if (column < minColumn || column >= maxColumn || row < minRow || row >= maxRow)
    throw new RangeError(`cell ${column},${row} 不属于东侧水院`);

  const key = `${column},${row}`;
  const root = new Group();
  root.name = `region-prototype-east-cell-${key}`;
  root.userData['regionId'] = region.id;
  root.userData['cellSize'] = cellSize;
  root.userData['cell'] = key;
  const scope = new LandCellResourceScope();
  const ownedGeometries = new Set<BufferGeometry>();
  let localScenery: EastCourtPalette | undefined;
  const scenery = (): EastCourtPalette =>
    sharedScenery ??
    (localScenery ??= scope.own(createEastCourtPalette(), (value) => value.dispose()));
  const ownGeometry = <T extends BufferGeometry>(geometry: T): T => {
    if (!ownedGeometries.has(geometry)) {
      ownedGeometries.add(geometry);
      scope.own(geometry, (value) => value.dispose());
    }
    return geometry;
  };

  const cellMinX = LAND_WORLD.cellOrigin.x + column * cellSize;
  const cellMaxX = cellMinX + cellSize;
  const cellMinZ = LAND_WORLD.cellOrigin.z + row * cellSize;
  const cellMaxZ = cellMinZ + cellSize;
  const route = east.route;
  const bridge = east.pond.bridge;
  const approach = east.bridgeApproach;
  const approachStartZ = bridge.maxZ;
  const approachEndZ = route.minZ;
  const approachMinX = Math.max(bridge.centerX - approach.width / 2, cellMinX);
  const approachMaxX = Math.min(bridge.centerX + approach.width / 2, cellMaxX);
  const approachMinZ = Math.max(approachStartZ, cellMinZ);
  const approachMaxZ = Math.min(approachEndZ, cellMaxZ);
  const contains = (x: number, z: number): boolean =>
    Math.floor((x - LAND_WORLD.cellOrigin.x) / cellSize) === column &&
    Math.floor((z - LAND_WORLD.cellOrigin.z) / cellSize) === row;
  const builder = new LandBuilder({
    cellSize,
    cellOrigin: [LAND_WORLD.cellOrigin.x, LAND_WORLD.cellOrigin.z],
  });
  const groundTop = east.groundHeight;

  try {
    // 每个 cell 只生成自己的地面网格。
    if (
      cellMinX >= bounds.minX &&
      cellMaxX <= bounds.maxX &&
      cellMinZ >= bounds.minZ &&
      cellMaxZ <= bounds.maxZ
    ) {
      const routeMinZ = Math.max(route.minZ, cellMinZ);
      const routeMaxZ = Math.min(route.maxZ, cellMaxZ);
      const routeCoversCellX = cellMinX >= route.minX && cellMaxX <= route.maxX;
      const groundRanges =
        routeCoversCellX && routeMaxZ > routeMinZ
          ? [[cellMinZ, routeMinZ] as const, [routeMaxZ, cellMaxZ] as const]
          : [[cellMinZ, cellMaxZ] as const];
      const addGround = (minX: number, maxX: number, minZ: number, maxZ: number): void => {
        if (maxX <= minX || maxZ <= minZ) return;
        builder.box(
          scenery().ground,
          [(minX + maxX) / 2, groundTop - east.groundThickness / 2, (minZ + maxZ) / 2],
          [maxX - minX, east.groundThickness, maxZ - minZ],
        );
      };
      // 沿 Z 扫过互不重叠的铺装带，仅在石面左右补地基，避免同高闪烁。
      const strips = [
        ...east.gatePaths,
        {
          minX: approachMinX,
          maxX: approachMaxX,
          minZ: approachMinZ,
          maxZ: approachMaxZ,
        },
      ].sort((a, b) => a.minZ - b.minZ);
      for (const [groundMinZ, groundMaxZ] of groundRanges) {
        let cursor = groundMinZ;
        for (const strip of strips) {
          const left = Math.max(cellMinX, strip.minX);
          const right = Math.min(cellMaxX, strip.maxX);
          const start = Math.max(cursor, strip.minZ);
          const end = Math.min(groundMaxZ, strip.maxZ);
          if (left >= right || start >= end) continue;
          addGround(cellMinX, cellMaxX, cursor, start);
          addGround(cellMinX, left, start, end);
          addGround(right, cellMaxX, start, end);
          cursor = end;
        }
        addGround(cellMinX, cellMaxX, cursor, groundMaxZ);
      }
    }

    // 路面沿 X 按 cell 边界切片，只把本格片段与边缘金线写入本 payload。
    if (contains((cellMinX + cellMaxX) / 2, (route.minZ + route.maxZ) / 2)) {
      const segmentStart = Math.max(route.minX, cellMinX);
      const segmentEnd = Math.min(route.maxX, cellMaxX);
      if (segmentEnd > segmentStart) {
        const paving = LAND_CRAFT.floor.courtPavingThickness;
        const centerX = (segmentStart + segmentEnd) / 2;
        builder.box(
          materials.stone,
          [centerX, LAND_REGION_SURFACE_HEIGHT - paving / 2, (route.minZ + route.maxZ) / 2],
          [segmentEnd - segmentStart, paving, route.maxZ - route.minZ],
        );
        for (const edge of [-1, 1] as const) {
          builder.box(
            materials.goldDark,
            [
              centerX,
              LAND_REGION_SURFACE_HEIGHT + 0.045,
              edge < 0 ? route.minZ + 0.25 : route.maxZ - 0.25,
            ],
            [segmentEnd - segmentStart, 0.07, 0.12],
          );
        }
      }
    }

    // 支路从桥北端接到主路南缘；按 cell 的 X/Z 边界切片，不留下跨格悬空几何。
    if (approachMaxX > approachMinX && approachMaxZ > approachMinZ) {
      const paving = LAND_CRAFT.floor.courtPavingThickness;
      builder.box(
        materials.stone,
        [
          (approachMinX + approachMaxX) / 2,
          LAND_REGION_SURFACE_HEIGHT - paving / 2,
          (approachMinZ + approachMaxZ) / 2,
        ],
        [approachMaxX - approachMinX, paving, approachMaxZ - approachMinZ],
      );
    }

    // 花台按中心归属 cell；尺寸在共享配置中留出两种 cell 网格的接缝余量。
    const planting = east.roadsidePlanting;
    for (const bed of planting.beds) {
      if (!contains(bed.x, bed.z)) continue;
      const fitsCell =
        bed.x - planting.bedWidth / 2 >= cellMinX &&
        bed.x + planting.bedWidth / 2 <= cellMaxX &&
        bed.z - planting.bedDepth / 2 >= cellMinZ &&
        bed.z + planting.bedDepth / 2 <= cellMaxZ;
      if (!fitsCell) throw new RangeError(`路侧花台 ${bed.x},${bed.z} 必须完整归属单一 cell`);
      buildEastRoadsidePlanting(builder, materials, bed, planting, groundTop);
    }

    // 外缘栏杆按构件中心归属一个 cell，西侧保持门户畅通。
    const boundary = east.boundary;
    const boundaryY = groundTop + boundary.height / 2;
    const boundaryCenterX = (bounds.minX + bounds.maxX) / 2;
    const northCenterZ = bounds.minZ + boundary.thickness / 2;
    const southCenterZ = bounds.maxZ - boundary.thickness / 2;
    // 按格裁切两段墙，避免卸载门户时整条岸墙随之消失。
    for (const wallZ of [northCenterZ, southCenterZ]) {
      if (!contains((cellMinX + cellMaxX) / 2, wallZ)) continue;
      for (const [left, right] of [
        [cellMinX, Math.min(cellMaxX, boundaryCenterX - boundary.gateHalfWidth)],
        [Math.max(cellMinX, boundaryCenterX + boundary.gateHalfWidth), cellMaxX],
      ] as const) {
        if (right > left)
          builder.box(
            materials.carvedStone,
            [(left + right) / 2, boundaryY, wallZ],
            [right - left, boundary.height, boundary.thickness],
          );
      }
    }
    const eastCenterX = bounds.maxX - boundary.thickness / 2;
    const eastCenterZ = (bounds.minZ + bounds.maxZ) / 2;
    if (contains(eastCenterX, eastCenterZ))
      builder.box(
        materials.dark,
        [eastCenterX, boundaryY, eastCenterZ],
        [boundary.thickness, boundary.height, bounds.maxZ - bounds.minZ],
      );

    const { pond } = east;
    if (contains(pond.x, pond.z)) {
      const scenic = scenery();
      const waterGeometry = ownGeometry(eastCourtWaterGeometry());
      const water = new Mesh(waterGeometry, scenic.water);
      water.rotation.x = -Math.PI / 2;
      water.position.set(pond.x, groundTop + 0.035, pond.z);
      water.name = 'region-prototype-east-pond';
      water.receiveShadow = true;
      water.layers.enable(LAND_RENDER.layers.reflection);
      water.userData['cell'] = key;
      water.geometry.computeBoundingBox();
      water.geometry.computeBoundingSphere();
      root.add(water);

      // 浮叶随池心格驻留：贴在水面上方几厘米，缺口用两片错开的圆叶表现。
      // 半径、离心距离、缺口起始角与平面朝向按索引小幅错开，避免同心花环。
      const jitter = pond.leafJitter;
      for (let i = 0; i < 8; i++) {
        const angle = i * 2.39996323,
          radius = pond.radius * (0.3 + (i % 3) * 0.11) + Math.cos(i * 1.9) * jitter.spread;
        for (const split of [0, 1]) {
          const size = 0.8 + (i % 3) * 0.16 + Math.sin(i * 2.3 + split) * jitter.size;
          const arc = 0.16 + split * 0.9 + Math.sin(i * 1.7 + split * 0.6) * jitter.arc;
          const pad = new Mesh(ownGeometry(new CircleGeometry(size, 14, arc, 2.5)), scenic.leaf);
          pad.rotation.x = -Math.PI / 2;
          pad.rotation.z = angle + i * 0.37 + split * 0.8;
          pad.name = 'east-court-floating-leaf';
          pad.position.set(
            pond.x + Math.cos(angle) * radius + split * 0.3,
            groundTop + 0.052 + split * 0.002,
            pond.z + Math.sin(angle) * radius,
          );
          root.add(pad);
        }
      }

      const shore = new Mesh(
        ownGeometry(new RingGeometry(pond.radius - 0.65, pond.radius, 64)),
        scenic.rock,
      );
      shore.rotation.x = -Math.PI / 2;
      shore.position.set(pond.x, groundTop + 0.048, pond.z);
      shore.name = 'region-prototype-east-pond-shore';
      shore.receiveShadow = true;
      shore.layers.enable(LAND_RENDER.layers.reflection);
      root.add(shore);
      // 湖岸小件统一跟随池心载荷，不再按几何中心拆成数十个跨格绘制批。
      const bankBuilder = new LandBuilder({
        cellSize: LAND_WORLD.regionSize,
        cellOrigin: [pond.x - LAND_WORLD.regionSize / 2, pond.z - LAND_WORLD.regionSize / 2],
        detail: 'far',
      });
      try {
        buildEastCourtBanks(bankBuilder, materials, scenic, groundTop + 0.035);
        bankBuilder.flush(root);
        root.traverse((object) => {
          if (object instanceof Mesh) ownGeometry(object.geometry);
        });
      } catch (error) {
        bankBuilder.abort();
        throw error;
      }
      // 简化步桥完整归入池心 cell，不沿池面切开。
      const bridge = pond.bridge;
      const bridgeCenterZ = (bridge.minZ + bridge.maxZ) / 2;
      const bridgeLength = bridge.maxZ - bridge.minZ;
      const bridgeHeight = LAND_REGION_SURFACE_HEIGHT + bridge.rise;
      const bridgeDeckThickness = LAND_CRAFT.floor.courtPavingThickness * 1.5;
      const flatLength = bridgeLength - 2 * bridge.rampLength;
      builder.box(
        materials.stone,
        [bridge.centerX, bridgeHeight - bridgeDeckThickness / 2, bridgeCenterZ],
        [bridge.width, bridgeDeckThickness, flatLength],
      );
      // 石边下探到支路表面，使原有高差读作短台阶，而非悬空黑缝。
      const skirt = bridge.rise - bridgeDeckThickness;
      builder.box(
        materials.carvedStone,
        [bridge.centerX, LAND_REGION_SURFACE_HEIGHT + skirt / 2, bridgeCenterZ],
        [bridge.width - 0.06, skirt, flatLength],
      );
      for (const side of [-1, 1] as const) {
        // 剪切桥端石块的顶面，底面埋入地基；坡长与碰撞采样使用相同的水平投影。
        const ramp = new BoxGeometry(bridge.width, bridgeDeckThickness, bridge.rampLength);
        const vertices = ramp.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) {
          if (vertices.getY(i) <= 0) continue;
          const inner = side * vertices.getZ(i) < 0;
          vertices.setY(i, bridgeDeckThickness / 2 + (inner ? bridge.rise : 0));
        }
        ramp.computeVertexNormals();
        builder.shapeOwned(ramp, materials.stone, [
          bridge.centerX,
          LAND_REGION_SURFACE_HEIGHT - bridgeDeckThickness / 2,
          bridgeCenterZ + (side * (flatLength + bridge.rampLength)) / 2,
        ]);
        const x = bridge.centerX + side * (bridge.width / 2 - 0.18);
        const railCap = 0.15;
        builder.box(
          materials.pathBronze,
          [x, bridgeHeight + bridge.railHeight - railCap / 2, bridgeCenterZ],
          [0.24, railCap, bridgeLength],
        );
        const bays = Math.ceil(bridgeLength / 3.2);
        for (let bay = 0; bay <= bays; bay++) {
          const inset = 0.12;
          const z = bridge.minZ + inset + ((bridgeLength - 2 * inset) * bay) / bays;
          const post = bridge.railHeight - railCap;
          builder.box(materials.carvedStone, [x, bridgeHeight + post / 2, z], [0.22, post, 0.22]);
        }
      }
    }

    // 四柱观景台作为整体归入其中心 cell。
    const landmark = east.landmark;
    if (contains(landmark.x, landmark.z)) {
      // 林脊随对岸亭台而非身后的池心驻留，走近亭时远景仍完整。
      const scenic = scenery();
      for (const far of [false, true]) {
        const ridge = new Mesh(
          ownGeometry(eastCourtRidgeGeometry(bounds.maxX, far)),
          far ? scenic.far : scenic.near,
        );
        ridge.name = far ? 'east-court-far-ridge' : 'east-court-near-ridge';
        root.add(ridge);
      }
      const halfSpan = landmark.span / 2;
      const eaveDrop = 0.68;
      const pillarHeight = landmark.pillarHeight - eaveDrop;
      for (const xSide of [-1, 1] as const)
        for (const zSide of [-1, 1] as const)
          builder.box(
            materials.wood,
            [
              landmark.x + xSide * halfSpan,
              groundTop + pillarHeight / 2,
              landmark.z + zSide * halfSpan,
            ],
            [landmark.pillarSize, pillarHeight, landmark.pillarSize],
          );
      const base = groundTop + pillarHeight;
      const lamp = east.scenery.pavilionLamp;
      // 小型檐灯只显示材质亮度，既没有灯光投射，也不进入安全净空的脚下区域。
      for (const xSide of [-1, 1])
        for (const zSide of [-1, 1]) {
          const x = landmark.x + xSide * halfSpan;
          const z = landmark.z + zSide * (halfSpan - lamp.inset);
          const y = base - lamp.hang - lamp.shadeHeight / 2;
          const shade = lamp.shadeWidth;
          builder.box(scenic.lamp, [x, y, z], [shade, lamp.shadeHeight, shade]);
          builder.box(
            materials.wood,
            [x, y + lamp.shadeHeight / 2, z],
            [shade * 1.18, 0.11, shade * 1.18],
          );
          builder.box(
            materials.wood,
            [x, y - lamp.shadeHeight / 2, z],
            [shade * 1.14, 0.09, shade * 1.14],
          );
          builder.rod(materials.wood, [x, y + lamp.shadeHeight / 2, z], [x, base - 0.22, z], 0.034);
        }
      for (const side of [-1, 1]) {
        const beamY = base - 0.19;
        const beamLength = landmark.span + landmark.pillarSize;
        builder.box(
          materials.wood,
          [landmark.x, beamY, landmark.z + side * halfSpan],
          [beamLength, 0.38, 0.44],
        );
        builder.box(
          materials.wood,
          [landmark.x + side * halfSpan, beamY, landmark.z],
          [0.44, 0.38, beamLength],
        );
      }
      const roof = {
        x: landmark.x,
        z: landmark.z,
        base,
        width: landmark.span + 2.4,
        depth: landmark.span + 2.4,
        height: landmark.roofHeight + eaveDrop,
      };
      builder.shapeOwned(roofGeometry(roof, 'far'), scenery().roof, [roof.x, roof.base, roof.z]);
      for (let face = 0; face < 4; face++) {
        const curve: [number, number, number][] = [];
        for (let step = 0; step <= 8; step++) {
          const point = roofPoint(step / 4 - 1, 1, face, roof.width, roof.depth, roof.height);
          curve.push([roof.x + point.x, roof.base + point.y, roof.z + point.z]);
        }
        builder.tube(materials.pathBronze, curve, 0.095, 8);
      }
      builder.box(
        materials.pathBronze,
        [landmark.x, base + roof.height - 0.06, landmark.z],
        [roof.width * 0.52, 0.12, 0.14],
      );
    }

    builder.flush(root);
    root.traverse((object) => {
      if (object instanceof Mesh) {
        ownGeometry(object.geometry);
        // 单一 payload 可含跨格的完整桥、池和林脊，标记所有权而非子批中心格。
        object.userData['cell'] = key;
      }
    });
  } catch (error) {
    builder.abort();
    scope.dispose();
    root.clear();
    throw error;
  }

  let disposed = false;
  return {
    key,
    coordinates: { column, row },
    root,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      try {
        scope.dispose();
      } finally {
        root.clear();
      }
    },
  };
}

/**
 * 阶段 3 的静态展示适配器：一次装配全部东区 cell，但每格已有独立资源所有权边界。
 * 返回值供 world 生命周期统一释放；后续运行时调度可直接改为按需调用 cell factory。
 */
export function createEastRegionPrototype(
  parent: Group,
  materials: PureLandMaterials,
  cellSize: number = LAND_WORLD.cellSize,
): () => void {
  const region = LAND_WORLD.regions.find(({ id }) => id === 'east-water-court');
  if (!region) throw new Error('缺少东侧水院分区定义');
  if (
    !LAND_RENDER.cellCandidates.includes(cellSize as (typeof LAND_RENDER.cellCandidates)[number]) ||
    LAND_WORLD.regionSize % cellSize !== 0
  )
    throw new RangeError(`东侧原型 cellSize 必须是有效候选值：${cellSize}`);

  const regionRoot = new Group();
  regionRoot.name = 'region-prototype-east-water-court';
  regionRoot.userData['regionId'] = region.id;
  regionRoot.userData['cellSize'] = cellSize;
  const cells: EastRegionCellPayload[] = [];
  const minColumn = Math.floor((region.bounds.minX - LAND_WORLD.cellOrigin.x) / cellSize);
  const maxColumn = Math.ceil((region.bounds.maxX - LAND_WORLD.cellOrigin.x) / cellSize);
  const minRow = Math.floor((region.bounds.minZ - LAND_WORLD.cellOrigin.z) / cellSize);
  const maxRow = Math.ceil((region.bounds.maxZ - LAND_WORLD.cellOrigin.z) / cellSize);

  try {
    for (let column = minColumn; column < maxColumn; column++)
      for (let row = minRow; row < maxRow; row++)
        cells.push(createEastRegionCellPayload({ column, row }, materials, cellSize));
  } catch (error) {
    disposePayloads(cells);
    throw error;
  }

  for (const cell of cells) regionRoot.add(cell.root);
  parent.add(regionRoot);
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    disposePayloads(cells);
    regionRoot.removeFromParent();
    regionRoot.clear();
  };
}

function disposePayloads(payloads: readonly EastRegionCellPayload[]): void {
  let firstError: unknown;
  let failed = false;
  for (const payload of payloads) {
    try {
      payload.dispose();
    } catch (error) {
      if (!failed) firstError = error;
      failed = true;
    }
  }
  if (failed) throw firstError;
}
