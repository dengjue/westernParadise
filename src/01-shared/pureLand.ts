import type { QualityTier } from '@/00-types';
import { LAND_STRUCTURE } from './landCraft';
import { LAND_JOURNEY } from './landJourney';

/** 世界采用米制建筑尺度。经籍中的无限尺度转译为可辨认、可进入的空间层级。 */
export const PURE_LAND = Object.freeze({
  name: '西方极乐',
  subtitle: '一念清净 · 万象庄严',
  english: 'S U K H Ā V A T Ī',
  eyeHeight: LAND_JOURNEY.eyeHeight,
  walkSpeed: LAND_JOURNEY.walkSpeed,
  cameraEase: 2.2,
  fov: 49,
  near: 0.2,
  far: 1800,
  waterY: -0.45,
  bounds: { minX: -88, maxX: 88, minZ: -104, maxZ: 110 },
  hall: LAND_STRUCTURE.hall,
  palette: {
    stone: 0xe4e3d6,
    gold: 0xe5b659,
    goldDark: 0x8e632a,
    jade: 0x1f6660,
    roof: 0x34766f,
    wood: 0x974637,
    leaf: 0xf3e7c7,
    water: 0x338986,
  },
  rendering: {
    bloomStrength: 0.23,
    bloomRadius: 0.68,
    bloomThreshold: 1.25,
    focus: { clear: 115, soft: 330, blurPixels: 1.25 },
    shafts: { range: 210, strength: 0.14, tint: [1, 0.76, 0.42] },
    grade: { shadow: [0.94, 1.02, 1.045], light: [1.055, 1.01, 0.955] },
    reflectionSize: { low: 256, medium: 512, high: 768, ultra: 1024 },
  },
  views: [
    {
      id: 'overview',
      title: '极乐全境',
      label: '01 / 全境',
      position: [78, 40, 112],
      target: [0, 9, -29],
      description: '宝池映天，楼阁相望。沿着一条金色中轴，走入清净与光明。',
    },
    {
      id: 'lotus',
      title: '七宝莲池',
      label: '02 / 莲池',
      position: [10, 5.8, 56],
      target: [2, 5, -40],
      description: '青、黄、赤、白，四色莲花浮于澄水。低下视线，细看莲瓣与檐影。',
    },
    {
      id: 'hall',
      title: '无量光殿',
      label: '03 / 宝殿',
      position: [0, 7.8, 10],
      target: [0, 13, -51],
      description: '重檐舒展，金柱成林。拾级而上，莲华座与金色造像渐次显现。',
    },
    {
      id: 'grove',
      title: '七重宝树',
      label: '04 / 宝林',
      position: [-38, 8, 35],
      target: [-20, 11, -50],
      description: '行树相当，珠网垂光。宝叶的细微色差，在风与光中交织。',
    },
  ],
  // 中心青石御道：起止、板距、板宽/进深与错边幅度（米）；按世界坐标微错位打散直边。
  jadePath: { startZ: -18, endZ: 102, pitch: 4, width: 8, depth: 3.8, wobble: 0.06 },
  paths: [
    { minX: -7, maxX: 7, minZ: -32, maxZ: 106, height: 1.2 },
    { minX: -85, maxX: 85, minZ: 75, maxZ: 91, height: 1.2 },
    { minX: -85, maxX: 85, minZ: -32, maxZ: -19, height: 1.2 },
    { minX: -69, maxX: -57, minZ: -82, maxZ: 90, height: 1.2 },
    { minX: 57, maxX: 69, minZ: -82, maxZ: 90, height: 1.2 },
    { minX: -64, maxX: 64, minZ: -87, maxZ: -76, height: 1.2 },
    {
      minX: -LAND_STRUCTURE.terrace.halfWidth,
      maxX: LAND_STRUCTURE.terrace.halfWidth,
      minZ: LAND_STRUCTURE.terrace.backZ,
      maxZ: LAND_STRUCTURE.stairs.backZ,
      height: LAND_STRUCTURE.hall.base,
    },
    {
      minX: -LAND_STRUCTURE.stairs.width / 2,
      maxX: LAND_STRUCTURE.stairs.width / 2,
      minZ: LAND_STRUCTURE.stairs.backZ,
      maxZ: LAND_STRUCTURE.stairs.frontZ,
      height: LAND_STRUCTURE.hall.base,
    },
  ],
  copy: {
    enter: '步入此境',
    walk: '自由漫游',
    tour: '自动游览',
    pause: '暂停游览',
    sources: '造境手记',
    sourceTitle: '从经典意象，到可游历的世界',
    sourceIntro:
      '以《阿弥陀经》与《观无量寿经》的空间描写为视觉依据，采用传统木构、琉璃与金石语言重新造境。建筑布局与米制尺度为艺术转译。',
    sourceItems: [
      ['七宝池 · 四色莲', '《阿弥陀经》：取宝池、金沙、四边阶道与青黄赤白莲花意象，构成开阔水庭。'],
      [
        '琉璃地 · 黄金界',
        '《观无量寿经》第二、三观：取映彻地面与黄金分界意象，构成青金中轴与白石台地。',
      ],
      [
        '宝树 · 真珠网',
        '《观无量寿经》第四观、《阿弥陀经》：取七重行树、宝叶与珠网意象，形成两侧有序宝林。',
      ],
      [
        '宝楼 · 莲华座',
        '《观无量寿经》第六至八观：取宝楼、莲华座与金色造像意象，建立主殿与远景层次。',
      ],
    ],
    controls: '右键拖动环顾 · 滚轮推近 · WASD 步行 · H 隐藏界面',
    touchControls: '左下移动 · 右下环顾 · 点击景点切换视角',
    note: '经典意象的数字建筑演绎',
  },
} as const);

export { LAND_LIGHT } from './landLighting';

export const LAND_QUALITY: Readonly<Record<QualityTier, string>> = Object.freeze({
  low: '流畅',
  medium: '均衡',
  high: '精致',
  ultra: '极致',
});
