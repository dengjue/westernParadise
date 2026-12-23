import { Group, Material } from 'three';
import type { Scene, WebGLRenderer } from 'three';
import type { QualityTier, TimeOfDayId } from '@/00-types';
import { LAND_DETAIL_BY_QUALITY, LAND_RENDER } from '@/01-shared';
import {
  createHallPlaqueSteps,
  createLandGroundAtlas,
  createPureLandMaterialsSteps,
} from '@/05-materials';
import type { CanvasFactory, PureLandMaterials } from '@/05-materials';
import { disposeObjectTree } from '@/04-engine';
import type { LandCellCameraPose } from '@/02-core';
import { createArchitectureSteps } from './land/Architecture';
import { createLandAtmosphereSteps } from './land/Atmosphere';
import type { LandAtmosphereHandle } from './land/Atmosphere';
import type { LandPmremAtlasHandle } from './land/LandPmremAtlas';
import { LandBuilder } from './land/Builder';
import { createGardenSteps } from './land/Garden';
import { createSculpturesSteps } from './land/Sculpture';
import { createFlowerDrift } from './land/FlowerDrift';
import { partitionGardenSteps } from './land/SpatialGarden';
import { createContactShadows } from './land/ContactShadows';
import { createEastRegionCellStream } from './land/EastRegionCellStream';
import { createRingSteps } from './land/RingWorld';
import type { LandPmremAtlasGate } from './land/LandPmremAtlasGate';

type GardenResult =
  ReturnType<typeof createGardenSteps> extends Generator<void, infer T, void> ? T : never;

export interface PureLandWorldOptions {
  canvasFactory: CanvasFactory;
  renderer: WebGLRenderer;
  quality: QualityTier;
  seed: number;
  anisotropy: number;
  time: TimeOfDayId;
  reducedMotion: boolean;
  cellSize?: number;
  cellOrigin?: readonly [number, number];
  /** 九境共用地表；东院和外环近景按游历位置装卸。 */
  regionPrototype?: boolean;
  /** 第三人称可传入已分帧解码的离线环境图集；未提供时保留运行时 PMREM。 */
  prebakedEnvironment?: LandPmremAtlasHandle;
  /** 第三人称异步图集加载 gate；构建只在 atmosphere 阶段等待它。 */
  prebakedEnvironmentGate?: LandPmremAtlasGate;
}

export interface PureLandBuildProgress {
  stage: string;
  detailed?: boolean;
}

function ownedMaterials(
  materials: PureLandMaterials | undefined,
  plaque: Material | undefined,
): Material[] {
  const owned = plaque ? [plaque] : [];
  if (!materials) return owned;
  for (const value of Object.values(materials))
    for (const material of Array.isArray(value) ? value : [value])
      if (material instanceof Material) owned.push(material);
  return owned;
}

function createWorldHandle(
  root: Group,
  start: number,
  materialsReady: number,
  architectureReady: number,
  gardenReady: number,
  batchesReady: number,
  builder: LandBuilder,
  garden: GardenResult,
  atmosphere: LandAtmosphereHandle,
  cellSize: number,
  eastCellStream: ReturnType<typeof createEastRegionCellStream> | undefined,
  flowers: ReturnType<typeof createFlowerDrift>,
  options: PureLandWorldOptions,
  wet: { value: number },
  updateRing?: (pose: LandCellCameraPose | null, seconds: number) => void,
  groundAtlas: { dispose(): void } | null = null,
) {
  let elapsed = 0;
  let disposed = false;
  const updateEastDusk = (): void => {
    eastCellStream?.setDusk(atmosphere.stats.transition.weights[2]!);
  };
  updateEastDusk();
  return {
    root,
    startup: {
      materialsMs: materialsReady - start,
      architectureMs: architectureReady - materialsReady,
      gardenMs: gardenReady - architectureReady,
      batchesMs: batchesReady - gardenReady,
      atmosphereMs: performance.now() - batchesReady,
      curveCache: builder.cacheStats,
    },
    garden,
    reflection: atmosphere.reflection,
    lighting: atmosphere.stats,
    cellSize,
    setRain(active: boolean) {
      wet.value = active ? 1 : 0;
      atmosphere.setRain(active);
    },
    setTime(id: TimeOfDayId): void {
      atmosphere.setTime(id);
      // 减动效模式会直接取新时段，不能等进入常规动效循环才同步。
      updateEastDusk();
      flowers.update(elapsed, atmosphere.stats.transition.weights[2]);
    },
    get cellStreaming() {
      return eastCellStream?.snapshot() ?? null;
    },
    update(deltaMs: number, cellPose?: LandCellCameraPose | null): void {
      if (disposed) return;
      eastCellStream?.update(cellPose ?? null, deltaMs);
      updateRing?.(cellPose ?? null, elapsed);
      if (options.reducedMotion) return;
      elapsed += deltaMs / 1000;
      garden.update(elapsed);
      atmosphere.update(elapsed, deltaMs);
      updateEastDusk();
      flowers.update(elapsed, atmosphere.stats.transition.weights[2]);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      let firstError: unknown;
      let failed = false;
      try {
        atmosphere.dispose();
      } catch (error) {
        firstError = error;
        failed = true;
      }
      try {
        eastCellStream?.dispose();
      } catch (error) {
        if (!failed) firstError = error;
        failed = true;
      }
      try {
        groundAtlas?.dispose();
      } catch (error) {
        if (!failed) firstError = error;
        failed = true;
      }
      if (failed) throw firstError;
    },
  };
}

/** 同步基线路径与第三人称分帧路径消费同一组确定性构建步骤。 */
export function* createPureLandWorldSteps(
  scene: Scene,
  options: PureLandWorldOptions,
  progress?: PureLandBuildProgress,
): Generator<void, ReturnType<typeof createWorldHandle>, void> {
  const start = performance.now();
  const root = new Group();
  root.name = 'sukhavati';
  const sceneState = {
    fog: scene.fog,
    environment: scene.environment,
    environmentIntensity: scene.environmentIntensity,
  };
  let materials: PureLandMaterials | undefined;
  let plaque: Material | undefined;
  let builder: LandBuilder | undefined;
  let eastCellStream: ReturnType<typeof createEastRegionCellStream> | undefined;
  let groundAtlas: ReturnType<typeof createLandGroundAtlas> | undefined;
  let atmosphere: LandAtmosphereHandle | undefined;
  let prebakedEnvironment = options.prebakedEnvironment;
  let atmosphereChildren: Set<(typeof scene.children)[number]> | undefined;
  let materialsReady: number;
  let architectureReady: number;
  let gardenReady: number;
  let batchesReady: number;
  let attached = false;
  let completed = false;
  const cellSize = options.cellSize ?? LAND_RENDER.cellSize;
  const setStage = (stage: string): void => {
    if (progress) progress.stage = stage;
  };

  try {
    setStage('materials');
    const worldMaterials = yield* createPureLandMaterialsSteps(
      options.canvasFactory,
      options.seed,
      options.anisotropy,
      setStage,
    );
    materials = worldMaterials;
    const hallPlaque = yield* createHallPlaqueSteps(options.canvasFactory, setStage);
    plaque = hallPlaque;
    materialsReady = performance.now();
    yield;

    const worldBuilder = new LandBuilder({
      cellSize,
      cellOrigin: options.cellOrigin,
      dynamicLod: true,
      multiDraw: options.renderer.extensions.has('WEBGL_multi_draw'),
      onStage: progress?.detailed ? setStage : undefined,
    });
    builder = worldBuilder;
    const detail = LAND_DETAIL_BY_QUALITY[options.quality];
    setStage('architecture');
    yield* createArchitectureSteps(worldBuilder, worldMaterials, hallPlaque, detail);
    setStage('sculpture');
    yield* createSculpturesSteps(worldBuilder, worldMaterials, detail);
    architectureReady = performance.now();

    const gardenResult = yield* createGardenSteps(
      root,
      worldBuilder,
      worldMaterials,
      options.seed,
      options.quality,
      options.reducedMotion,
      setStage,
    );
    setStage('garden-partition');
    yield* partitionGardenSteps(
      root,
      gardenResult.layout.trees,
      options.quality,
      cellSize,
      options.cellOrigin,
    );
    gardenReady = performance.now();

    setStage('static-flush');
    yield* worldBuilder.flushSteps(root);
    setStage('region-setup');
    const wet = { value: 0 };
    // 地表图集只在高画质创建；低/中档不生成也不采样，不增加带宽。
    groundAtlas =
      options.regionPrototype && options.quality !== 'low' && options.quality !== 'medium'
        ? createLandGroundAtlas()
        : undefined;
    const updateRing = options.regionPrototype
      ? yield* createRingSteps(
          root,
          options.seed,
          options.quality === 'low',
          wet,
          groundAtlas,
          worldMaterials.leaf.map,
        )
      : undefined;
    eastCellStream = options.regionPrototype
      ? createEastRegionCellStream(root, worldMaterials, cellSize)
      : undefined;
    createContactShadows(root, worldBuilder.contacts, options.canvasFactory);
    const flowerDrift = createFlowerDrift(
      root,
      options.seed,
      options.quality === 'low' ? 120 : 420,
    );
    batchesReady = performance.now();
    yield;

    setStage('atmosphere');
    if (options.prebakedEnvironmentGate) {
      setStage('environment:waiting-atlas');
      prebakedEnvironment = yield* options.prebakedEnvironmentGate.wait();
    }
    scene.add(root);
    attached = true;
    atmosphereChildren = new Set(scene.children);
    const landAtmosphere = yield* createLandAtmosphereSteps(
      scene,
      options.renderer,
      options.quality,
      options.time,
      options.reducedMotion,
      setStage,
      prebakedEnvironment,
    );
    atmosphere = landAtmosphere;
    yield;
    setStage('finalize');
    scene.traverse((object) => {
      if (object.layers.isEnabled(LAND_RENDER.layers.main))
        object.layers.enable(LAND_RENDER.layers.reflection);
    });

    const world = createWorldHandle(
      root,
      start,
      materialsReady,
      architectureReady,
      gardenReady,
      batchesReady,
      worldBuilder,
      gardenResult,
      landAtmosphere,
      cellSize,
      eastCellStream,
      flowerDrift,
      options,
      wet,
      updateRing,
      groundAtlas,
    );
    options.prebakedEnvironmentGate?.transfer();
    completed = true;
    return world;
  } finally {
    if (!completed) {
      try {
        options.prebakedEnvironmentGate?.dispose();
      } catch {
        // Continue releasing builder and scene-owned resources if atlas cleanup fails.
      }
      try {
        prebakedEnvironment?.dispose();
      } catch {
        // Continue releasing builder and scene-owned resources if atlas cleanup fails.
      }
      try {
        builder?.abort();
      } catch {
        // Continue releasing the remaining scene-owned resources.
      }
      try {
        eastCellStream?.dispose();
      } catch {
        // Continue releasing the remaining scene-owned resources.
      }
      try {
        atmosphere?.dispose();
      } catch {
        // Continue releasing the remaining scene-owned resources.
      }
      try {
        groundAtlas?.dispose();
      } catch {
        // Continue releasing the remaining scene-owned resources.
      }
      if (atmosphereChildren) {
        for (const child of [...scene.children]) {
          if (atmosphereChildren.has(child)) continue;
          scene.remove(child);
          try {
            disposeObjectTree(child);
          } catch {
            // Continue releasing the remaining scene-owned resources.
          }
        }
      }
      scene.fog = sceneState.fog;
      scene.environment = sceneState.environment;
      scene.environmentIntensity = sceneState.environmentIntensity;
      if (attached) root.removeFromParent();
      try {
        disposeObjectTree(root, ownedMaterials(materials, plaque));
      } catch {
        // Cancellation must not strand other resources if a disposer throws.
      }
    }
  }
}

export function createPureLandWorld(scene: Scene, options: PureLandWorldOptions) {
  const steps = createPureLandWorldSteps(scene, options);
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}
