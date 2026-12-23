/** 同一裁线的领口边、衣身边；角度以从正前方绕过半圈为 1，高度从脚底起算。 */
function collarStation(innerArc: number, innerY: number, outerArc: number, outerY: number) {
  return Object.freeze({ innerArc, innerY, outerArc, outerY });
}

/** 持手时的同一圈袖片：肩部局部坐标、截面半宽/深、向内转角和屈肘角。 */
function gatheredRing(
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  turn: number,
  bend: number,
) {
  return Object.freeze({ x, y, z, width, depth, turn, bend });
}

const APPEARANCE = Object.freeze({
  // 取户外行走参考中偏紫的深茶褐；领片略亮，袖底和纵褶由原有布面遮光表现。
  bodyColor: 0x483946,
  headColor: 0xd4b894,
  hairColor: 0x343b36,
  trouserColor: 0x392f34,
  shoeColor: 0x51463b,
  robeFoldColor: 0x524350,
  featureColor: 0x51463b,
  // 腰封与垂带：深袍中央的暖金点缀，让背影在中景也读出束腰结构。
  sash: Object.freeze({
    color: 0xc9a45f,
    shadeColor: 0x8c6b3c,
    y: 1.06,
    height: 0.13,
    radiusScale: 1.055,
    knotRadius: 0.052,
    tailLength: 0.46,
    tailWidth: 0.07,
    tailDepth: 0.022,
  }),
  roughness: 0.84,
  torso: Object.freeze({
    // 站立时的半宽/前后半深。腰下接近直落，肩线由外肩向颈根抬高。
    profile: Object.freeze([
      Object.freeze({ y: 0.195, width: 0.28, depth: 0.261 }),
      Object.freeze({ y: 0.3, width: 0.278, depth: 0.254 }),
      Object.freeze({ y: 0.56, width: 0.272, depth: 0.238 }),
      Object.freeze({ y: 0.8, width: 0.261, depth: 0.22 }),
      Object.freeze({ y: 1.04, width: 0.251, depth: 0.205 }),
      Object.freeze({ y: 1.21, width: 0.248, depth: 0.19 }),
      Object.freeze({ y: 1.31, width: 0.251, depth: 0.168 }),
      Object.freeze({ y: 1.366, width: 0.227, depth: 0.149 }),
      Object.freeze({ y: 1.418, width: 0.161, depth: 0.114 }),
      Object.freeze({ y: 1.458, width: 0.094, depth: 0.085 }),
      Object.freeze({ y: 1.484, width: 0.064, depth: 0.063 }),
    ]),
  }),
  robe: Object.freeze({
    columns: 64,
    foldTopY: 1.21,
    foldShade: 0.26,
    // 前片、身侧和后片各有一道纵褶，左右镜像；摆边最深，往胸口逐渐放平。
    folds: Object.freeze([
      Object.freeze({ arc: 0.13, halfArc: 0.085, inset: 0.024 }),
      Object.freeze({ arc: 0.4, halfArc: 0.075, inset: 0.026 }),
      Object.freeze({ arc: 0.8, halfArc: 0.09, inset: 0.035 }),
    ]),
    stepRoom: 0.145,
    necklineStartY: 1.39,
    necklineDip: 0.075,
    collarLift: 0.003,
    collarRoll: 0.003,
    overlapLift: 0.003,
    collarDivisions: 5,
    collarTurn: Object.freeze([
      collarStation(1, 1.484, 1, 1.443),
      collarStation(0.75, 1.484, 0.75, 1.438),
      collarStation(0.5, 1.481, 0.51, 1.418),
      collarStation(0.34, 1.467, 0.38, 1.398),
      collarStation(0.245, 1.435, 0.31, 1.375),
      collarStation(0.116, 1.393, 0.214, 1.344),
      collarStation(0.014, 1.34, 0.113, 1.299),
    ]),
    collarUnderEnd: collarStation(-0.04, 1.31, -0.005, 1.277),
    collarOverEnd: Object.freeze([
      collarStation(-0.08, 1.29, 0.01, 1.248),
      collarStation(-0.17, 1.22, -0.09, 1.19),
      collarStation(-0.28, 1.163, -0.2, 1.13),
      collarStation(-0.39, 1.123, -0.32, 1.08),
      collarStation(-0.51, 1.106, -0.49, 1.055),
    ]),
  }),
  neck: Object.freeze({
    radius: 0.068,
    topRadiusScale: 0.92,
    height: 0.13,
    centerY: 1.465,
    radialSegments: 8,
  }),
  head: Object.freeze({
    radius: 0.155,
    centerY: 1.59,
    radialSegments: 14,
    profile: Object.freeze([
      Object.freeze({ radiusScale: 0, heightScale: -1 }),
      Object.freeze({ radiusScale: 0.32, heightScale: -0.95 }),
      Object.freeze({ radiusScale: 0.58, heightScale: -0.8 }),
      Object.freeze({ radiusScale: 0.8, heightScale: -0.56 }),
      Object.freeze({ radiusScale: 0.94, heightScale: -0.28 }),
      Object.freeze({ radiusScale: 1, heightScale: 0.08 }),
      Object.freeze({ radiusScale: 0.97, heightScale: 0.36 }),
      Object.freeze({ radiusScale: 0.86, heightScale: 0.63 }),
      Object.freeze({ radiusScale: 0.66, heightScale: 0.82 }),
      Object.freeze({ radiusScale: 0.38, heightScale: 0.94 }),
      Object.freeze({ radiusScale: 0.15, heightScale: 0.99 }),
      Object.freeze({ radiusScale: 0, heightScale: 1 }),
    ]),
  }),
  face: Object.freeze({
    anchorZScale: 0.84,
    eyeRadius: 0.012,
    eyeWidthSegments: 10,
    eyeHeightSegments: 8,
    eyeWidthScale: 1.05,
    eyeHeightScale: 0.9,
    eyeDepthScale: 0.75,
    eyeSpacing: 0.05,
    eyeY: 0.012,
    eyeZ: 0.025,
    browWidth: 0.038,
    browHeight: 0.006,
    browDepth: 0.006,
    browY: 0.03,
    browZ: 0.022,
    earRadius: 0.03,
    earWidthScale: 0.58,
    earDepthScale: 0.48,
    earX: 0.148,
    noseWidth: 0.026,
    noseHeight: 0.032,
    noseDepth: 0.022,
    noseWidthSegments: 10,
    noseHeightSegments: 8,
    noseY: -0.012,
    noseZ: 0.026,
    mouthWidth: 0.032,
    mouthHeight: 0.006,
    mouthDepth: 0.008,
    mouthY: -0.052,
    mouthZ: 0.028,
  }),
  hairCap: Object.freeze({
    radiusScale: 1.04,
    centerYOffset: 0.015,
    foreheadTheta: 1.32,
    bands: 7,
    fitHeight: 0.05,
    edgeClearance: 0.0045,
    edgeTaper: 0.004,
    sweepFullness: 0.005,
    // 从前额起绕一圈等角取样，数值是相对额前基准的下落量（头部半径为 1）。
    // 前额数值取自原侧扫刘海的下边缘；两侧先经鬓角、抬高绕耳，再落到略不对称的颈线。
    rimDrop: Object.freeze([
      0.014, 0.021, 0.084, 0.08, 0.005, 0.11, 0.24, 0.07, 0.3, 0.6, 0.77, 0.86, 0.91, 0.96, 0.98,
      0.93, 0.9, 0.84, 0.75, 0.6, 0.29, 0.07, 0.24, 0.12, 0.005, 0.079, 0.127, 0.087,
    ]),
  }),
  shoulder: Object.freeze({
    x: 0.24,
    y: 1.34,
    sleeveColumns: 28,
    foldInset: 0.032,
    foldShade: 0.18,
    facingShade: 0.66,
    fullDropAt: 0.66,
    cuffLeveling: 0.86,
    gatheredFallOut: 0.39, // 手靠近中线，长袖的下缘则沿腹侧向外垂落。
    gatheredFold: 0.022,
    gatheredElbowTuck: 0.13,
    gatheredHemRound: 0.13,
    // 前缘随腕，后缘多出的布长为 drop。肩部往身侧搭接，袖底自然垂到大腿旁。
    // 截面以模型 +X 侧起稿，另一侧镜像同一片网格。
    sleeveProfile: Object.freeze([
      Object.freeze({
        y: 0.097,
        x: -0.104,
        z: 0,
        width: 0.034,
        depth: 0.04,
        drop: 0,
        gathered: null,
      }),
      Object.freeze({
        y: 0.06,
        x: -0.068,
        z: 0,
        width: 0.092,
        depth: 0.098,
        drop: 0,
        gathered: null,
      }),
      Object.freeze({
        y: -0.025,
        x: -0.03,
        z: -0.004,
        width: 0.122,
        depth: 0.123,
        drop: 0.014,
        gathered: null,
      }),
      Object.freeze({
        y: -0.14,
        x: -0.006,
        z: -0.013,
        width: 0.137,
        depth: 0.137,
        drop: 0.18,
        gathered: gatheredRing(-0.006, -0.135, 0.026, 0.122, 0.112, 0.16, 0.31),
      }),
      Object.freeze({
        y: -0.255,
        x: 0.01,
        z: -0.027,
        width: 0.149,
        depth: 0.143,
        drop: 0.305,
        gathered: gatheredRing(0.011, -0.237, 0.108, 0.12, 0.092, 0.53, 0.9),
      }),
      Object.freeze({
        y: -0.342,
        x: 0.018,
        z: -0.042,
        width: 0.15,
        depth: 0.137,
        drop: 0.378,
        gathered: gatheredRing(-0.082, -0.254, 0.212, 0.095, 0.068, 1.06, 1.48),
      }),
      Object.freeze({
        y: -0.38,
        x: 0.02,
        z: -0.061,
        width: 0.144,
        depth: 0.123,
        drop: 0.401,
        gathered: gatheredRing(-0.229, -0.254, 0.282, 0.075, 0.055, 1.47, 1.55),
      }),
      Object.freeze({
        y: -0.376,
        x: 0.02,
        z: -0.061,
        width: 0.138,
        depth: 0.117,
        drop: 0.397,
        gathered: gatheredRing(-0.225, -0.254, 0.28, 0.071, 0.051, 1.47, 1.55),
      }),
    ]),
  }),
  hip: Object.freeze({
    x: 0.115,
    y: 0.8,
    limbRadius: 0.09,
    limbLength: 0.64,
    trouserCenterY: -0.27,
    trouserRadialSegments: 8,
    trouserProfile: Object.freeze([
      // 同高的内外两圈做成裤口折边，内沿藏进鞋帮，摆腿时脚踝不再收成一个点。
      Object.freeze({ heightScale: -1.07, radiusScale: 0.44 }),
      Object.freeze({ heightScale: -1.07, radiusScale: 0.64 }),
      Object.freeze({ heightScale: -1.02, radiusScale: 0.68 }),
      Object.freeze({ heightScale: -0.86, radiusScale: 0.7 }),
      Object.freeze({ heightScale: -0.74, radiusScale: 0.82 }),
      Object.freeze({ heightScale: -0.5, radiusScale: 0.9 }),
      Object.freeze({ heightScale: -0.15, radiusScale: 0.96 }),
      Object.freeze({ heightScale: 0.25, radiusScale: 1 }),
      Object.freeze({ heightScale: 0.6, radiusScale: 0.98 }),
      Object.freeze({ heightScale: 0.82, radiusScale: 0.9 }),
      Object.freeze({ heightScale: 0.94, radiusScale: 0.62 }),
      Object.freeze({ heightScale: 1, radiusScale: 0 }),
    ]),
  }),
  foot: Object.freeze({
    width: 0.15,
    height: 0.12,
    depth: 0.25,
    forward: 0.055,
    centerY: -0.74,
    soleThickness: 0.018,
    soleDepthScale: 0.94,
    soleShade: 0.65,
    radialSegments: 12,
    heelTaper: 0.22,
    // 以大底上缘到鞋口的距离为 rise，heel/toe 是从后跟到鞋尖（0…1）的位置。
    // 升高截面时，鞋尖先收回，最后一圈回到裤脚正下方，形成低趾、高脚背。
    upperProfile: Object.freeze([
      Object.freeze({ rise: 0.07, widthScale: 0.97, heel: 0.005, toe: 0.995 }),
      Object.freeze({ rise: 0.22, widthScale: 0.99, heel: 0.008, toe: 0.985 }),
      Object.freeze({ rise: 0.42, widthScale: 0.94, heel: 0.014, toe: 0.88 }),
      Object.freeze({ rise: 0.64, widthScale: 0.8, heel: 0.024, toe: 0.67 }),
      Object.freeze({ rise: 0.84, widthScale: 0.69, heel: 0.055, toe: 0.49 }),
      Object.freeze({ rise: 1, widthScale: 0.6, heel: 0.078, toe: 0.435 }),
    ]),
  }),
  hand: Object.freeze({
    palmWidth: 0.086,
    palmHeight: 0.105,
    palmDepth: 0.052,
    palmX: 0.048,
    palmZ: 0.04,
    palmY: -0.4,
    thumbRadius: 0.016,
    thumbLength: 0.025,
    thumbX: 0.038,
    thumbY: -0.385,
    thumbZ: 0.006,
    // 腹前手心在角色坐标中的位置；上下、前后各错开少许，两掌横放在袖口之间。
    gathered: Object.freeze({
      x: 0.015,
      y: 1.09,
      z: 0.253,
      rise: 0.015,
      stagger: 0.009,
      turn: 1.4,
      tilt: 1.29,
      palmThickness: 0.72,
      tuckedThumbX: 0.014,
      thumbAngle: 0.38,
      openingRoom: 0.11, // 掌和袖口由腹前向两侧打开时，中途向前绕开袍身。
    }),
  }),
});

/** 第三人称访客的比例、配色与跟随相机参数；长度用米、角度用弧度。 */
export const LAND_AVATAR = Object.freeze({
  appearance: APPEARANCE,
  /** 第三人称地面散步速度（米/秒）；配合下方步长，约半秒迈一步。 */
  walkSpeed: 1.25,
  /** 角色碰撞/网络间距是固定尺度，不随展袖或迈步时衣摆的视觉余量改变。 */
  bodyRadius: 0.285,
  headRadius: APPEARANCE.head.radius,
  headHeight: APPEARANCE.head.centerY + APPEARANCE.head.radius,
  /** 朝向缓动角速度（弧度/秒）：角色面向移动方向，而不是瞬间转向。 */
  turnSpeed: 9,
  motion: Object.freeze({
    /** 完整左右步态周期对应的实际行进距离；相位按位移而非帧时间推进。 */
    walkCycleDistance: 1.25,
    /** 海青游历只让双腿随步相摆动，单位为弧度。 */
    legSwing: 0.34,
    /** 站立呼吸周期及上身细微起伏（米）。 */
    idleCycleSeconds: 5.2,
    idleBreath: 0.012,
    walkBodyBob: 0.009,
    /** 起步与停步时动作混合的趋近速度（每秒）。 */
    blendRate: 10,
    /** 空中姿态参数：悬停收臂，水平提速后舒展；起降时四肢与上身略作收势。 */
    flight: Object.freeze({
      hoverArmSpread: 0.28,
      glideArmSpread: 0.78,
      /** 起飞初始姿势停留时间；之后即使仍在爬升也平滑过渡到悬停姿势。 */
      takeoffPoseSeconds: 0.75,
      /** 远端用插值高度变化识别起降的垂直速度门槛（米/秒）。 */
      remotePhaseVerticalSpeed: 0.8,
      takeoffArmSpread: 0.52,
      landingArmSpread: 0.2,
      glideArmPitch: -0.1,
      takeoffArmPitch: -0.25,
      landingArmPitch: 0.14,
      hoverLegPitch: 0.04,
      glideLegPitch: 0.16,
      takeoffLegPitch: -0.12,
      landingLegPitch: -0.18,
      takeoffBodyPitch: 0.12,
      glideBodyPitch: 0.04,
      landingBodyPitch: 0.13,
      verticalBodyPitch: 0.08,
      landingLowering: 0.025,
    }),
  }),
  camera: Object.freeze({
    /** 弹簧臂默认臂长与滚轮可调范围。 */
    defaultDistance: 4.4,
    minDistance: 2.4,
    maxDistance: 7.6,
    /** 每次滚轮格的臂长增量。 */
    distanceStep: 0.55,
    /** 默认俯仰与钳制范围（弧度，正值为俯视）。 */
    defaultPitch: 0.24,
    minPitch: -0.5,
    maxPitch: 1.15,
    /** 相机位置与注视点的指数阻尼基准（60fps 下的单帧趋近量，按帧率换算）。 */
    ease: 0.22,
    /** 注视点离脚底高度：略低于头顶，保证角色头部不顶出画面上沿。 */
    lookAtHeight: 1.4,
  }),
  occlusion: Object.freeze({
    /** 遮挡 raycast 间隔（毫秒）：限频避免每帧射线查询造成 GC/性能扰动。 */
    rayIntervalMs: 120,
    /** 命中后臂长的回收余量（米），防止镜头贴着墙面穿模。 */
    margin: 0.35,
    /** 回拉量与恢复的指数趋缓系数（每秒）。 */
    ease: 10,
  }),
} as const);

export type LandAvatarConfig = typeof LAND_AVATAR;

// 临时编号在当前房间内唯一，颜色循环用于辨认同伴，不作为身份标识。
const COMPANION_COLORS = [
  { name: '松青', hex: 0x477d71 },
  { name: '赭红', hex: 0xb16655 },
  { name: '靛蓝', hex: 0x557da7 },
  { name: '秋金', hex: 0xb19450 },
  { name: '藤紫', hex: 0x93799e },
  { name: '竹绿', hex: 0x839055 },
] as const;

export function companionColor(id: string) {
  return COMPANION_COLORS[(Number(id) - 1) % COMPANION_COLORS.length]!;
}
