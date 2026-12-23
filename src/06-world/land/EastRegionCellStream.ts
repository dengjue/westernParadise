import { Group, Mesh } from 'three';
import { LAND_RENDER, LAND_WORLD } from '@/01-shared';
import { LandCellQueue, prioritizeLandCells } from '@/02-core';
import type { LandCellCameraPose, LandCellCandidate, LandCellQueueSnapshot } from '@/02-core';
import type { PureLandMaterials } from '@/05-materials';
import { createEastCourtPalette } from './EastCourtScenery';
import { createEastRegionCellPayload } from './RegionPrototype';
import type { EastRegionCellPayload } from './RegionPrototype';

/** 原型观测值；距离/并发/驻留上限不是最终设备预算。 */
export interface EastRegionCellStreamSnapshot {
  readonly desired: number;
  readonly mounted: number;
  readonly queue: LandCellQueueSnapshot;
}

export interface EastRegionCellStream {
  /** deltaMs 驱动低频 reconcile；null 姿态立即回收此前驻留的东区 cell。 */
  update(pose: LandCellCameraPose | null, deltaMs: number): void;
  setDusk(weight: number): void;
  snapshot(): EastRegionCellStreamSnapshot;
  dispose(): void;
}

const RECONCILE_INTERVAL_MS = 120;
const MAX_CONCURRENT = 2;
const MAX_PENDING = 14;
const MAX_CELLS = MAX_CONCURRENT + MAX_PENDING;

interface CellBuildWaiter {
  grant(): void;
  cancel(): void;
}

/**
 * 第三人称东区原型调度器：队列拥有 cell payload，有限需求由姿态规划；
 * cell factory 仍在主线程执行，本模块不宣称 worker/GPU 异步构建。
 */
export function createEastRegionCellStream(
  parent: Group,
  materials: PureLandMaterials,
  cellSize: number = LAND_WORLD.cellSize,
): EastRegionCellStream {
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
  parent.add(regionRoot);

  const minColumn = Math.floor((region.bounds.minX - LAND_WORLD.cellOrigin.x) / cellSize);
  const maxColumn = Math.ceil((region.bounds.maxX - LAND_WORLD.cellOrigin.x) / cellSize);
  const minRow = Math.floor((region.bounds.minZ - LAND_WORLD.cellOrigin.z) / cellSize);
  const maxRow = Math.ceil((region.bounds.maxZ - LAND_WORLD.cellOrigin.z) / cellSize);
  const candidates: LandCellCandidate[] = [];
  const cells = new Map<string, { readonly column: number; readonly row: number }>();
  for (let column = minColumn; column < maxColumn; column++) {
    for (let row = minRow; row < maxRow; row++) {
      const key = `${column},${row}`;
      const cell = { column, row };
      candidates.push({
        key,
        centerX: LAND_WORLD.cellOrigin.x + (column + 0.5) * cellSize,
        centerZ: LAND_WORLD.cellOrigin.z + (row + 0.5) * cellSize,
      });
      cells.set(key, cell);
    }
  }

  const pond = LAND_WORLD.prototype.east.pond;
  const pondColumn = Math.floor((pond.x - LAND_WORLD.cellOrigin.x) / cellSize);
  const pondRow = Math.floor((pond.z - LAND_WORLD.cellOrigin.z) / cellSize);
  const pondKey = `${pondColumn},${pondRow}`;
  // 只有一个池心格。远处预取时依次首绘桥、水、岸石树木和双面叶片，
  // 避免主景和倒影同一帧首次使用全部材质。近处直达不延迟任何网格。
  let distantPond = false;
  let reveal: Mesh[][] | undefined;
  const stagePond = (root: Group): void => {
    const water: Mesh[] = [],
      banks: Mesh[] = [],
      leaves: Mesh[] = [];
    for (const mesh of root.children) {
      if (!(mesh instanceof Mesh)) continue;
      const material = mesh.material;
      if (material === scenery.water) water.push(mesh);
      else if (material === scenery.leaf || material === scenery.glow) leaves.push(mesh);
      else if (
        material === scenery.rock ||
        material === materials.wood ||
        scenery.crowns.includes(material)
      )
        banks.push(mesh);
      else continue;
      mesh.visible = false;
    }
    reveal = [water, banks, leaves];
  };
  const revealNext = (): void => {
    if (!reveal) return;
    for (const mesh of reveal.shift()!) mesh.visible = true;
    if (!reveal.length) reveal = undefined;
  };
  const queue = new LandCellQueue<EastRegionCellPayload>({
    maxConcurrent: MAX_CONCURRENT,
    maxPending: MAX_PENDING,
    dispose: (payload) => {
      if (payload.key === pondKey) reveal = undefined;
      payload.dispose();
    },
  });
  const scenery = createEastCourtPalette();
  const buildWaiters: CellBuildWaiter[] = [];
  let desiredKeys = new Set<string>();
  let reconcileElapsedMs = RECONCILE_INTERVAL_MS;
  let buildGrantScheduled = false;
  let disposed = false;

  const waitForBuildSlot = (signal: AbortSignal): Promise<void> =>
    new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new Error('cell 构建已取消'));
        return;
      }
      const waiter: CellBuildWaiter = {
        grant(): void {
          signal.removeEventListener('abort', abort);
          resolve();
        },
        cancel(): void {
          signal.removeEventListener('abort', abort);
          reject(new Error('cell 构建已取消'));
        },
      };
      const abort = (): void => {
        const index = buildWaiters.indexOf(waiter);
        if (index < 0) return;
        buildWaiters.splice(index, 1);
        waiter.cancel();
      };
      signal.addEventListener('abort', abort, { once: true });
      buildWaiters.push(waiter);
    });

  const grantOneBuildSlot = (): void => {
    const waiter = buildWaiters.shift();
    if (waiter) waiter.grant();
  };

  const scheduleOneBuildSlot = (): void => {
    if (buildGrantScheduled || (!reveal && buildWaiters.length === 0)) return;
    buildGrantScheduled = true;
    queueMicrotask(() => {
      buildGrantScheduled = false;
      // 渲染之后的微任务才放开下一组，同帧多步追赶也不会合并首绘。
      revealNext();
      grantOneBuildSlot();
    });
  };

  const unloadUndesired = (nextKeys: ReadonlySet<string>): void => {
    for (const key of desiredKeys) if (!nextKeys.has(key)) queue.unload(key);
    desiredKeys = new Set(nextKeys);
  };

  return {
    setDusk(weight): void {
      scenery.setDusk(weight);
    },
    update(pose, deltaMs): void {
      if (disposed) return;
      if (!pose) {
        if (desiredKeys.size > 0) unloadUndesired(new Set());
        return;
      }

      // 一轮同步更新（通常是一个 RAF 固定步）最多放行一个同步 cell factory；
      // 避免追赶步进在同一帧累积 permit，再由 queue 微任务泵连续创建整批几何。
      // 取消会移除等待 permit 的 loader，不留下悬挂任务。
      distantPond =
        (pose.x - pond.x) ** 2 + (pose.z - pond.z) ** 2 > LAND_RENDER.pondRevealDistance ** 2;
      if (!distantPond) while (reveal) revealNext();
      scheduleOneBuildSlot();
      reconcileElapsedMs += Math.max(0, deltaMs);
      if (reconcileElapsedMs < RECONCILE_INTERVAL_MS) return;
      reconcileElapsedMs %= RECONCILE_INTERVAL_MS;

      const plan = prioritizeLandCells(candidates, pose, {
        // 整座桥和水面由池心格拥有。24 m 网格时，背向池心站在桥端也须保持它驻留。
        activeRadius: Math.max(
          cellSize * 1.5,
          (LAND_WORLD.prototype.east.pond.bridge.maxZ -
            LAND_WORLD.prototype.east.pond.bridge.minZ) /
            2 +
            cellSize / 2,
        ),
        prefetchRadius: cellSize * 3,
        minimumForwardDot: 0.1,
        frontBias: cellSize * 0.75,
        maxCells: MAX_CELLS,
      });
      const nextKeys = new Set(plan.map(({ key }) => key));
      unloadUndesired(nextKeys);

      const snapshot = queue.snapshot();
      let available = MAX_CONCURRENT + MAX_PENDING - snapshot.active - snapshot.queued;
      for (const item of plan) {
        if (queue.state(item.key) !== null) continue;
        if (available <= 0) break;
        const coordinates = cells.get(item.key);
        if (!coordinates) continue;
        available--;
        void queue
          .request(item.key, item.priority, (signal) => {
            return waitForBuildSlot(signal).then(() => {
              if (signal.aborted) throw new Error(`cell ${item.key} 加载已取消`);
              return createEastRegionCellPayload(coordinates, materials, cellSize, scenery);
            });
          })
          .then(
            (payload) => {
              if (
                payload &&
                !disposed &&
                desiredKeys.has(item.key) &&
                queue.state(item.key) === 'ready'
              ) {
                if (distantPond && payload.key === pondKey) stagePond(payload.root);
                regionRoot.add(payload.root);
              }
            },
            () => {
              // queue 保留 error 状态供 snapshot 观察；离开需求集后才允许重试。
            },
          );
      }
    },

    snapshot(): EastRegionCellStreamSnapshot {
      return {
        desired: desiredKeys.size,
        mounted: regionRoot.children.length,
        queue: queue.snapshot(),
      };
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      desiredKeys.clear();
      regionRoot.removeFromParent();
      try {
        queue.dispose();
      } finally {
        scenery.dispose();
        regionRoot.clear();
      }
    },
  };
}
