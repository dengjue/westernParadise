import { LAND_WORLD } from './landRegions';

/** 外环轴线与地貌公用米制参数。每半段正弦在门户处回零，过门不会横跳。 */
export const RING = {
  textTour:
    '云水九境 · 从莲庭重檐向东，跨过苍林水院的石桥，南出林隙，在芦汀晚照看水天相接。西行穿过长风前庭，登杏雨回坡，转北穿月洞花廊，登上松岭望阙俯看中庭。沿听风竹径向东，循叠泉石涧回到水院。',
  span: LAND_WORLD.regionSize,
  half: LAND_WORLD.regionSize / 2,
  width: 4,
  bend: 2.7,
  westElbow: -104,
  westJoin: -85,
  southJoin: 106,
  northJoin: -87,
  hillRise: 21,
  hillRadius: 117,
  slopeRise: 7,
  slopeRadius: 106,
  // 四种单色起伏分别写入 RGBA，整张重复一次为 4 米；128 是每种纹样的实际边长。
  groundAtlas: { size: 128, strength: 0.54, scale: 0.25, seed: 7321 },
  // 地表每 3 米采样，七区共约九万三角形；草叶另按近景格生成。
  terrainStep: 3,
  distantStep: 12,
  detailRadius: 80,
  detailExit: 104,
  nearRadius: 70,
  retireRadius: 98,
  tuftCount: 160,
  lowTufts: 70,
  fallenLeaves: 42,
  lowFallenLeaves: 18,
  coast: { inlet: 150, open: 180, bank: 246, far: 365, end: 250, windowZ: 182, opening: 3.1 },
  // 苇丛世界坐标簇场：聚成疏密不一的苇荡，观水窗附近保持原密度。
  reedCluster: { primary: 0.11, cross: 0.047, threshold: -0.25 },
  // 近景树冠簇形错相：按世界坐标扰动主簇倾角/半径与侧簇方位，幅度克制。
  crownVariety: {
    phase: 0.37,
    cross: 0.53,
    tilt: 0.24,
    reach: 0.12,
    azimuth: 0.45,
    // 杏、松、竹枝段共用的小幅弯折系数；最终位移仍由枝条半径限幅。
    branchBend: 0.082,
  },
  falls: {
    x: 246,
    z: -271,
    height: 14,
    width: 10,
    // 两级落水的横向中心、宽度、条带数。错口留下几道可以见到岩壁的水隙。
    streams: [
      [
        [-4.6, 0.55, 3],
        [-2.2, 3.35, 15],
        [0.02, 0.52, 3],
        [2.45, 1.48, 8],
      ],
      [
        [-4.1, 1.6, 7],
        [-2.3, 0.64, 3],
        [0.65, 3.96, 17],
        [3.2, 0.45, 3],
        [4.8, 0.87, 5],
      ],
    ],
    rockSides: 7,
    cliffCount: 25,
    basinRadius: 11.4,
    // 水绢左右边缘的横波幅度（米，明暗按同相位小幅错开；顶行仍贴岩唇）。
    ribbonWave: { cross: 0.17, drop: 0.23, shade: 0.12 },
    // 水潭落水泡沫的微光幅度，配合世界坐标方位错向。
    foamGlint: 0.15,
    // 共用崖石原语的世界坐标色斑幅度（生成期烘进顶点明暗，打散整片同色）。
    cragPatina: 0.14,
    trees: [
      [-14, -2, 12],
      // 上段落水右缘的崖松向外错开 3 米，让白练与岩壁分界更清晰。
      [14, 1, 10],
      [-9, 3, 7],
      [17, 4, 12],
    ],
  },
  views: [
    ['莲庭重檐', 0, 85, 180, 0],
    ['苍林水院', 252, 30, 81, 0.14],
    ['芦汀晚照', 240, 180, 73, 0.08],
    ['长风前庭', 0, 240, 180, 0.02],
    ['杏雨回坡', -240, 240, 180, 0.015],
    ['月洞花廊', -240, 61, 180, 0.06],
    ['松岭望阙', -240, -240, 52, 0.16],
    ['听风竹径', 0, -240, 90, 0.025],
    ['叠泉石涧', 240, -240, 164, -0.13],
  ],
  gate: { x: 0, z: 215, span: 13.6, height: 7, pendantOffset: 4.5 },
  /** 九境园林小品节点：纯建筑/园林陈设，不含文字或仪式内容。 */
  gardenNodes: [
    { x: 246, z: 167, kind: 'lantern' },
    { x: 14, z: 212, kind: 'pavilion' },
    { x: -231, z: 215, kind: 'plaque' },
    { x: -246, z: 37, kind: 'lantern' },
    { x: -226, z: -213, kind: 'pavilion' },
    { x: 258, z: -252, kind: 'lantern' },
  ] as const,
  moon: {
    x: -239.6,
    z: 24,
    radius: 6.4,
    bays: 6,
    bayDepth: 6,
    aisle: 8,
    eaves: 5.25,
    // 月洞后与廊外的杏树：横、纵偏移，树高与定姿种子。让花探入洞中上半部。
    branches: [
      [-6, -10, 10.5, 402130],
      [9, -15, 11, 476],
      [-15, 20, 10, 3621],
      [15, 10, 9, 7613],
    ],
  },
  pavilion: { plinth: 3.1, post: 2.35, eaves: 3.65, crown: 1.85, overhang: 4.15 },
  // 两翼沿游线错开，中央留出朝主殿金顶的视锥。
  overlook: {
    pines: [
      [22, 8.5, 12, 897224],
      // 右翼松树沿岭向外错开，进一步拉开树干与观景亭右檐的轮廓间隙。
      [7, 29, 9, 7613],
      [-9, 0, 15, 18042],
    ],
    ledges: [
      [19, 8, 3.8, 1.7],
      [16, 7, 2.1, 1.1],
      [9, 17, 3.2, 1.25],
      // 与右翼松同步微移，保持石底贴合树基坡面。
      [7, 15, 1.8, 0.94],
    ],
  },
  // 竹径篱段：起点、轴线侧、节数。东岸松丛错开亭后天光。
  fences: [
    [6, -1, 6],
    [11, 1, 5],
    [33, -1, 8],
    [67, 1, 7],
    [-56, 1, 7],
    [-87, -1, 6],
  ],
  eastShore: { from: -104, to: 110, spacing: 8, setback: 9, seed: 7481 },
  // 访客脚下软影半径与强度：与檐下/冠影接地层级一致，飞行时自动移出地图。
  footShade: { radius: 0.9, strength: 0.74 },
  // 路缘灌丛与野花收敛：顶面提亮倍率由 spray 的 dim 统一收住，不改草格随机流。
  verge: { dim: 0.96, shrubScale: 0.99, borderScale: 0.96, sway: 0.28 },
  // 檐下与台基的椭圆暗部：中心、横纵半径、强度，烘进已有地形顶点色。
  contactShade: [
    { x: 0, z: 215, rx: 13, rz: 5, strength: 0.38 },
    { x: -239.6, z: 30, rx: 11, rz: 14, strength: 0.34 },
    { x: 14, z: 212, rx: 6, rz: 6, strength: 0.34 },
    { x: -226, z: -213, rx: 6, rz: 6, strength: 0.34 },
    // 三处园林灯座略沉一档，与脚下/檐下接地影保持同一层级。
    { x: 246, z: 167, rx: 3, rz: 3, strength: 0.29 },
    { x: -246, z: 37, rx: 3, rz: 3, strength: 0.29 },
    { x: 258, z: -252, rx: 3, rz: 3, strength: 0.29 },
  ],
  // 扫描空段后的定点补景，逐项避让可走带；全部并入既有合并网格。
  journey: {
    rocks: [
      // 从杏坡西路经西北环线移至南→西南转角，补齐长空段；岩石原语和尺寸不变。
      [-45, 249, 2.4],
      // 月洞西侧近石沿环线微移 1m，补强 96m 过渡点而不打断邻近样点。
      [-251, -41, 2.1],
      // 西北→北近石向 36m 采样点微移，贴合路缘过渡且保留 48m 邻点覆盖。
      [-196, -250, 2.2],
      // 北→东北 180m 过渡样点略稀；微展既有近石轮廓，使同一岩体衔接两侧路段。
      [192, -234, 2.2],
      // 既有近石从南→西南 120m 外缘沿路微移 6m，衔接 132m 过渡点；离可走带仍超过 10m。
      [-126, 228, 1.6],
      // 北→东北 216m 过渡点密度偏低；将既有近石沿路微移 8m，净距仍过可走带保护线。
      [220, -248, 1.8],
      // 从西→西北 168m 近点前移 12m，兼顾 156m 过渡点并接住月洞至松岭坡面。
      [-234, -107, 1.5],
    ],
    pines: [
      // 月洞后东侧孤松，填平西→西北 120m/132m 两处零密度点。
      [-234, -71, 11, 897224],
      // 沿西北→北段林缘向西微移 8 米，调整松树与游线的层次；树种和种子不变。
      [-178, -245, 9, 18042],
      // 月洞→松岭林缘既有松树沿西北环线微移 1 米，补强 216m 过渡样点。
      [-245, -167, 10, 476],
    ],
    // 杏坡至月洞的既有杏树沿游线微移，增强西南→西段 156m 的近景过渡点。
    apricots: [[-231, 96, 9, 402130]],
    bamboo: [[-249, -20, 10, 7613]],
  },
  /** 合并网格的顶点表面编码，shader 用同一材质区分细节，不增加 draw call。 */
  // 只有岸、草、路会在同一地形三角形上插值，不能跨过流水、叶片等离散编号。
  surface: {
    mountain: -3,
    solid: -2,
    shore: -1,
    ground: 0,
    paving: 1,
    water: 2,
    blade: 3,
    rock: 4,
    canopy: 5,
    spray: 6,
    // 木质枝干与竹竿：片元据此画出纵纹，不新增材质或纹理。
    bark: 7,
  },
  // 原有庭树叶脉贴图的 RGB 继续用于叶面，空闲 Alpha 上半画簇花，下段画竹枝。
  // 近林笔刷墨色覆盖：生成阈值与片元 discard 共用，略提一档让花叶更饱满。
  brush: { size: 256, height: 384, seed: 915, coverage: 0.22, wind: 0.148 },
  /** 世界坐标程序化细节强度；低档由编译期开关关掉高频部分。 */
  detail: {
    tintVariance: 0.1195,
    // 地表世界坐标斑驳强度：复用顶点插值，仅影响中/高/极高档，避免草坡过平。
    mottle: 0.55,
    // 中档无地表图集时的程序化细纹强度（高档走图集，低档关闭，东院林地共用）。
    mediumGrain: 0.055,
    // 水平石面细颗粒幅度再微提一档；仅复用投影 shader 的颜色项，不改贴图与采样。
    stoneGrain: 0.054,
    // 细水丝的低频涌动幅度（低档由 RING_LOW 关掉，东池水面共用）。
    waterSwell: 0.35,
    // 树皮纵纹微提并配对远林枝簇减面；低档仍由 RING_LOW 关闭。
    barkGrain: 0.374,
    // 门楼与花廊瓦垄的釉色明暗幅度（生成期烘进顶点色）。
    roofTileGlaze: 0.1,
    // 灯顶与潭沫圆盘的折皱幅度及 Z 向相位，避免一排圆盘同褶。
    discFold: { amplitude: 0.5, cross: 0.5 },
    // 花廊格扇木条的世界坐标漆光幅度微提；生成期烘进既有顶点明暗。
    latticeGlaze: 0.105,
    // 冠层明暗起伏：复用 gardenFine 顶点插值，让花簇与竹梢内侧更有层次。
    canopyMottle: 0.42,
    // 冠影与檐下暗部半径的世界坐标起伏幅度，打散规整椭圆边缘。
    shadeWobble: 0.23,
    // 贴地落瓣的短轴比例，配合随机方位角避免一片同向菱形。
    fallenAspect: 0.84,
    // 树冠投影烘进地形顶点色：半径按树高取，杏花偏冷紫、松偏青。
    canopyShade: {
      // 冠影接地强度：与檐下接触影同一层级，边缘由 shadeWobble 打散。
      strength: 0.45,
      radius: 0.6,
      flower: [0.75, 0.82, 0.92],
      pine: [0.71, 0.86, 0.8],
    },
    // 檐下与台基椭圆接触影色调：略压深并保留冷青相，让建筑稳稳接地。
    contactTint: [0.73, 0.81, 0.79],
    // 水线两侧一米的湿岸接触影，柔和衔接岸与水。
    shoreLip: 0.2,
    shoreLipWidth: 2.2,
    // 中心区与外环地形接界的暖石过渡带：宽幅、强度、起伏频率与错边幅度。
    borderBand: { width: 23, strength: 0.65, noise: 0.05, jitter: 9 },
    // 山腰两道雾带的顶点色混合权重，适配三层远岫减面后的柔和山肩。
    mountainVeil: 0.749,
    mountainLowBand: 23,
    mountainHighBand: 56,
    shoreFade: 0.395,
    shoreWidth: 21,
    // 裸岩斑点轻微提密；沿用确定性哈希点位与既有岩色混合，不增加网格结构。
    speckleRock: 0.0145,
    rockBlend: 0.545,
    // 生成期地貌色：两层值噪声定湿/干，坡度定裸岩，花田阈值定成片花海。
    wetField: 0.045,
    fineField: 0.18,
    wetStart: 0.56,
    dryEnd: 0.44,
    wetBlend: 0.6,
    dryBlend: 0.45,
    slopeStart: 0.22,
    slopeBlend: 1.5,
    slopeMax: 0.55,
    flowerField: 0.12,
    // 花田成片阈值：收窄高位窄带使杏坡与西园的花斑更连贯，近远共用。
    flowerStart: 0.64,
  },
  /**
   * 分区微染：只改顶点色的 RGB 比例，不为每个分区新建材质。
   * 主色仍由 RING.colors 决定；杏坡与东南园区色调分别向邻区轻收，避免边界跳变。
   */
  regionalTint: {
    'northwest-ridge': [0.94, 1.03, 1.01],
    'north-grove': [0.88, 1.1, 0.97],
    // 与北境林色轻收一档，仍留泉院偏冷的树冠方向，减弱外环门户两侧色相跳变。
    'northeast-spring': [0.93, 1.06, 1.07],
    'east-water-court': [0.97, 1.03, 1.05],
    // 芦汀向相邻前庭微收暖红、补一丝绿与蓝，缩小交界两侧整体色偏。
    'southeast-garden': [1.07, 1.04, 0.9],
    'south-forecourt': [1, 1.04, 0.97],
    // 杏坡向相邻西园轻收红暖、提一丝青绿，跨园时植被色向不突跳。
    'southwest-garden': [1.095, 0.972, 1.04],
    'west-garden': [0.98, 1, 1.04],
    'core-court': [1, 1, 1],
  } as Readonly<Record<string, readonly [number, number, number]>>,
  // 破峰比例：山肩分出主峰与较低的侧峰，林窗宽度按米计算。
  landscape: {
    groveSpacing: 36,
    clearing: 0.64,
    // 近路花树多一圈碎花，树基与主枝在两个细节级别共享，竹丛疏密由种子给出。
    flowerReach: 0.35,
    pineReach: 0.26,
    accentRange: 24,
    bambooSpread: 1.35,
    // 低频缓丘：波长远大于 12m 远景格，近/远网格采样一致，LOD 切换不跳变。
    undulation: { frequencyX: 0.045, frequencyZ: 0.052, amplitude: 0.45 },
    // 高度、相对宽度、横向偏移，最后一圈收拢封顶。
    profile: [
      [0, 1, 0],
      [0.38, 0.65, 0.32],
      [0.65, 0.47, 0.8],
      [0.89, 0.28, 1],
      [1, 0, 1.15],
    ],
    // 远岫山簇中心的方位/半径抖动，打破等角与方形边界的重复节奏。
    horizonJitter: { angle: 0.53, radius: 19 },
    // 山肩第三路折皱谐波，适配 7–10 边的远岫采样而不走样。
    shoulderHarmonic: 4,
    // 三重山岚向远处逐级减面。最外层只见雾中轮廓。
    layers: [
      { peaks: 60, sides: 9, gap: 95, top: 'ridge', foot: 'ridgeFoot', scale: 1 },
      { peaks: 52, sides: 8, gap: 125, top: 'mist', foot: 'mistFoot', scale: 1.5 },
      { peaks: 44, sides: 7, gap: 195, top: 'farRidge', foot: 'farFoot', scale: 2.1 },
    ],
    // 远林冠缘两边作三角折面；世界坐标折皱与顶偏心保留，抵扣近景树皮细节增量。
    farCanopySides: 2,
    footY: -12,
    radius: 82,
  },
  colors: {
    stone: 0xb8c7bd,
    edge: 0x8d8868,
    grass: 0x557949,
    moss: 0x487b62,
    gold: 0xd7a753,
    leaf: 0x49764a,
    light: 0x94a860,
    pine: 0x23534b,
    dark: 0x163a38,
    wood: 0x64432f,
    reed: 0xc69143,
    plume: 0xffdda3,
    blossom: 0xf9949a,
    bud: 0xffdfce,
    petal: 0xfff1df,
    apricotStone: 0xcec5b8,
    jadeStone: 0x8faea3,
    cloudStone: 0xa4b6bf,
    amber: 0xffce76,
    rock: 0x66857d,
    crag: 0x374f50,
    lichen: 0x839865,
    rim: 0xa2b59c,
    spray: 0xf1fff7,
    flow: 0x8fd8d8,
    lagoon: 0x397b79,
    shallows: 0x89d4bd,
    veil: 0xc7e3d9,
    mist: 0x709e9e,
    ridge: 0x326864,
    ridgeFoot: 0x7d9a91,
    mistFoot: 0xa8bdb6,
    farRidge: 0xc7d8d9,
    farFoot: 0xe1eae6,
    tile: 0x234545,
    wall: 0xe6dac0,
    red: 0x974637,
    foam: 0xd4f3e1,
    bamboo: 0x82a851,
    shoot: 0xb8cb74,
  },
  stops: [
    { id: 'water-bridge', label: '苍林水院', x: 252, z: 30 },
    { id: 'reed', label: '芦汀晚照', x: 240, z: 240 },
    { id: 'meadow', label: '长风前庭', x: 0, z: 240 },
    { id: 'apricot', label: '杏雨回坡', x: -240, z: 240 },
    { id: 'moon', label: '月洞花廊', x: -240, z: 0 },
    { id: 'pine', label: '松岭望阙', x: -240, z: -240 },
    { id: 'bamboo', label: '听风竹径', x: 0, z: -240 },
    { id: 'spring', label: '叠泉石涧', x: 240, z: -240 },
  ],
} as const;
