import { LAND_CRAFT, LAND_STRUCTURE } from './landCraft';
import { LAND_RENDER } from './landRender';

/** 大世界分区尺寸、门户与灰盒内容的唯一坐标源；坐标均为米制世界 X/Z。 */
const CELL_SIZE = LAND_RENDER.cellSize;
const REGION_SIZE = CELL_SIZE * 5;
const HALF_REGION = REGION_SIZE / 2;
const MIN_WORLD = -REGION_SIZE * 1.5;
const MAX_WORLD = REGION_SIZE * 1.5;
const BOUNDS = { minX: MIN_WORLD, maxX: MAX_WORLD, minZ: MIN_WORLD, maxZ: MAX_WORLD } as const;
const CORE = { x: 0, z: 0 };
export const LAND_REGION_SURFACE_HEIGHT =
  LAND_STRUCTURE.courtHeight + LAND_CRAFT.floor.courtPavingRise;

export const LAND_WORLD = Object.freeze({
  bounds: BOUNDS,
  regionSize: REGION_SIZE,
  cellSize: CELL_SIZE,
  /** 北西角为索引原点；每个 240m 区域恰含 5×5 个 cell。 */
  cellOrigin: { x: MIN_WORLD, z: MIN_WORLD },
  regions: [
    {
      id: 'northwest-ridge',
      label: '松岭望阙',
      seedKey: 'region:northwest-ridge',
      bounds: {
        minX: MIN_WORLD,
        maxX: -HALF_REGION,
        minZ: MIN_WORLD,
        maxZ: -HALF_REGION,
      },
      neighbors: ['north-grove', 'west-garden'],
    },
    {
      id: 'north-grove',
      label: '听风竹径',
      seedKey: 'region:north-grove',
      bounds: {
        minX: -HALF_REGION,
        maxX: HALF_REGION,
        minZ: MIN_WORLD,
        maxZ: -HALF_REGION,
      },
      neighbors: ['northwest-ridge', 'northeast-spring', 'core-court'],
    },
    {
      id: 'northeast-spring',
      label: '叠泉石涧',
      seedKey: 'region:northeast-spring',
      bounds: {
        minX: HALF_REGION,
        maxX: MAX_WORLD,
        minZ: MIN_WORLD,
        maxZ: -HALF_REGION,
      },
      neighbors: ['north-grove', 'east-water-court'],
    },
    {
      id: 'west-garden',
      label: '月洞花廊',
      seedKey: 'region:west-garden',
      bounds: {
        minX: MIN_WORLD,
        maxX: -HALF_REGION,
        minZ: -HALF_REGION,
        maxZ: HALF_REGION,
      },
      neighbors: ['northwest-ridge', 'core-court', 'southwest-garden'],
    },
    {
      id: 'core-court',
      label: '中轴庭院',
      seedKey: 'region:core-court',
      bounds: {
        minX: -HALF_REGION,
        maxX: HALF_REGION,
        minZ: -HALF_REGION,
        maxZ: HALF_REGION,
      },
      neighbors: ['north-grove', 'west-garden', 'east-water-court', 'south-forecourt'],
    },
    {
      id: 'east-water-court',
      label: '东侧水院',
      seedKey: 'region:east-water-court',
      bounds: {
        minX: HALF_REGION,
        maxX: MAX_WORLD,
        minZ: -HALF_REGION,
        maxZ: HALF_REGION,
      },
      neighbors: ['northeast-spring', 'core-court', 'southeast-garden'],
    },
    {
      id: 'southwest-garden',
      label: '杏雨回坡',
      seedKey: 'region:southwest-garden',
      bounds: {
        minX: MIN_WORLD,
        maxX: -HALF_REGION,
        minZ: HALF_REGION,
        maxZ: MAX_WORLD,
      },
      neighbors: ['west-garden', 'south-forecourt'],
    },
    {
      id: 'south-forecourt',
      label: '长风前庭',
      seedKey: 'region:south-forecourt',
      bounds: {
        minX: -HALF_REGION,
        maxX: HALF_REGION,
        minZ: HALF_REGION,
        maxZ: MAX_WORLD,
      },
      neighbors: ['core-court', 'southwest-garden', 'southeast-garden'],
    },
    {
      id: 'southeast-garden',
      label: '芦汀晚照',
      seedKey: 'region:southeast-garden',
      bounds: {
        minX: HALF_REGION,
        maxX: MAX_WORLD,
        minZ: HALF_REGION,
        maxZ: MAX_WORLD,
      },
      neighbors: ['east-water-court', 'south-forecourt'],
    },
  ],
  /** 相邻区共用同一门户坐标；中心区东门对齐既有南侧横向游线。 */
  portals: [
    { from: 'northwest-ridge', to: 'north-grove', x: -HALF_REGION, z: -REGION_SIZE },
    { from: 'north-grove', to: 'northeast-spring', x: HALF_REGION, z: -REGION_SIZE },
    { from: 'west-garden', to: 'core-court', x: -HALF_REGION, z: CORE.z },
    { from: 'core-court', to: 'east-water-court', x: HALF_REGION, z: 83 },
    { from: 'southwest-garden', to: 'south-forecourt', x: -HALF_REGION, z: REGION_SIZE },
    { from: 'south-forecourt', to: 'southeast-garden', x: HALF_REGION, z: REGION_SIZE },
    { from: 'northwest-ridge', to: 'west-garden', x: -REGION_SIZE, z: -HALF_REGION },
    { from: 'west-garden', to: 'southwest-garden', x: -REGION_SIZE, z: HALF_REGION },
    { from: 'north-grove', to: 'core-court', x: CORE.x, z: -HALF_REGION },
    { from: 'core-court', to: 'south-forecourt', x: CORE.x, z: HALF_REGION },
    { from: 'northeast-spring', to: 'east-water-court', x: REGION_SIZE, z: -HALF_REGION },
    { from: 'east-water-court', to: 'southeast-garden', x: REGION_SIZE, z: HALF_REGION },
  ],
  prototype: {
    bounds: BOUNDS,
    east: {
      groundHeight: LAND_REGION_SURFACE_HEIGHT,
      // 南北接引石边界：常驻石面与流式地基裁切共用，按 Z 不重叠。
      gatePaths: [
        { minX: 236, maxX: 244, minZ: 91, maxZ: 120 },
        { minX: 236, maxX: 244, minZ: -120, maxZ: -50 },
        { minX: 236, maxX: 256, minZ: -50, maxZ: -42 },
        { minX: 248, maxX: 256, minZ: -42, maxZ: -23 },
      ],
      groundThickness: 1.8,
      groundTransition: { westApronBlend: 0.96 },
      route: {
        minX: 80,
        maxX: MAX_WORLD,
        minZ: 75,
        maxZ: 91,
        height: LAND_STRUCTURE.courtHeight,
      },
      pond: {
        x: 252,
        z: 16,
        radius: 30,
        // 浮叶的半径、离心距离与缺口角错动幅度，打散同心圆花环。
        leafJitter: { size: 0.08, spread: 0.9, arc: 0.25 },
        /** 横跨莲池南北向的简化步桥；端点落在可走岸面。 */
        bridge: {
          centerX: 252,
          minZ: -23,
          maxZ: 55,
          width: 8,
          rise: 0.28,
          rampLength: 1.5,
          railHeight: 0.85,
        },
      },
      /** 接通步桥北端与主路南缘；高度沿用陆地铺装，不改变行走采样。 */
      bridgeApproach: {
        width: 8,
      },
      /** 东区路侧的小尺度双树花台，位置避开主路、支路和 24m/48m cell 接缝。 */
      roadsidePlanting: {
        beds: [
          // 首处花台向东、南微挪退出莲庭→苍林中点右缘，避免球冠与石座被画幅半截裁切。
          { x: 160, z: 68 },
          { x: 180, z: 108 },
          { x: 228, z: 60 },
          // 东移 24 米（仍在 24/48 米 cell 与东院区内），让苍林→芦汀中点机位正中的球冠退远。
          { x: 300, z: 108 },
          { x: 324, z: 60 },
        ],
        bedWidth: 10,
        bedDepth: 7.2,
        bedHeight: 0.32,
        soilInset: 0.45,
        soilThickness: 0.14,
        treeSpacing: 4.8,
        trunkRadius: 0.22,
        trunkHeight: 2.9,
        // 双树花台的浅色球冠略收，避免东院过渡视角里读作悬空大球。
        canopy: {
          lowerOffset: 0.42,
          lowerSize: [2.2, 1.7, 2.2],
          upperOffset: 1.12,
          upperSize: [1.5, 1.4, 1.5],
        },
      },
      landmark: {
        x: 314,
        z: 40,
        label: '水院观景台',
        pillarHeight: 5.2,
        pillarSize: LAND_CRAFT.column.footHeight * 2,
        roofHeight: 0.8,
        span: 8,
      },
      scenery: {
        // 植物与礁石在原水域内，避开桥身；林脊根部在东边界外，仅作背景。
        // 三株池树：近桥一株挪至对岸并略收冠幅，让桥上望东岸时树冠完整入画、浅色圆石不被近干遮住。
        trees: [
          { x: 273, z: 2, height: 15, spread: 6.7 },
          { x: 280, z: 22, height: 9.5, spread: 4.4 },
          { x: 230, z: 2, height: 13, spread: 5.6 },
        ],
        shoreAngles: [0.22, 0.73, 1.08, 2.03, 2.52, 3.14, 3.69, 4.18, 5.22, 5.77, 6.05],
        ridges: [
          { z: -90, height: 25, spread: 38 },
          { z: -39, height: 33, spread: 38 },
          { z: 10, height: 23, spread: 33 },
          { z: 58, height: 30, spread: 33 },
          { z: 103, height: 24, spread: 30 },
        ],
        palette: {
          deepWater: 0x16434c,
          shallowWater: 0x498585,
          bankWater: 0x2c6662,
          rock: 0x3b5351,
          crown: [0x456b57, 0x2b5c51, 0x6c8960],
          leaf: 0x437468,
          glow: 0x55efd1,
          duskGlow: 0.46,
          duskWater: 0.15,
          ground: 0x173b35,
          moss: 0x52734e,
          paleStone: 0x7a846a,
          lampShade: 0x977656,
          lampGlow: 0xffb874,
          duskLamp: 1.05,
          nearRidge: 0x305b54,
          farRidge: 0x648188,
        },
        pavilionLamp: {
          hang: 0.48,
          inset: 0.66,
          shadeWidth: 0.42,
          shadeHeight: 0.58,
        },
      },
      boundary: {
        gateHalfWidth: 7,
        height: 2.4,
        thickness: 1.2,
      },
    },
  },
} as const);
