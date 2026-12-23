import { LAND_WORLD } from './landRegions';
import { RING } from './landRing';

/**
 * 阶段 2 有界飞行和导航原型配置。
 *
 * 飞行高度下限取 42m：当前主殿最高金色构件约 38.4m，留出约 3.6m 垂直余量；
 * 九境飞行水平边界由 LAND_WORLD.bounds 内缩 worldInset 得到。
 * 这些值只适用于当前原型，不作为后续大世界的固定规格。
 */
export const LAND_FLIGHT = Object.freeze({
  worldInset: 4,
  minAltitude: 42,
  maxAltitude: 64,
  horizontalSpeed: 4.5,
  verticalSpeed: 3,
  acceleration: 5,
  braking: 7,
  /** 飞行观察更远的跟随距离与轻微俯视角；步行时恢复进入飞行前的相机状态。 */
  followDistance: 7.2,
  defaultPitch: 0.34,
  navigationUpdateMs: 200,
  /**
   * 降落就近寻位：正下方不适合时，沿由近及远的同心环找一个安全落点，
   * 并在下降过程中平缓横移过去。半径都小于莲池半径，水面不会被误判为陆地。
   */
  landingSearch: {
    radii: [3.5, 7, 11, 16],
    samples: 12,
    glideSpeed: 2.4,
  },
});

/** 核心区屏幕定位点与共享地标；区域归属由 LAND_WORLD.bounds 判定。 */
export const LAND_NAVIGATION = Object.freeze({
  areas: [
    { id: 'central-court', label: '中轴庭院', x: 0, z: 42 },
    { id: 'main-hall', label: '主殿台地', x: 0, z: -51 },
    { id: 'lotus-pond', label: '莲池东庭', x: 33, z: 28 },
    { id: 'western-grove', label: '西侧宝林', x: -39, z: 28 },
  ],
  landmarks: [
    ...RING.stops,
    { id: 'main-hall', label: '无量光殿', x: 0, z: -51 },
    { id: 'lotus-pond', label: '七宝莲池', x: 33, z: 28 },
    { id: 'western-grove', label: '七重宝树', x: -39, z: 28 },
    { id: 'south-entry', label: '南侧入口', x: 0, z: 84 },
    {
      id: 'east-water-view',
      label: LAND_WORLD.prototype.east.landmark.label,
      x: LAND_WORLD.prototype.east.landmark.x,
      z: LAND_WORLD.prototype.east.landmark.z,
    },
  ],
} as const);
