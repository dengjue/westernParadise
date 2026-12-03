const APPEARANCE = Object.freeze({
  bodyColor: 0x37465f,
  headColor: 0xd4b894,
  hairColor: 0x343b36,
  trouserColor: 0x323e55,
  shoeColor: 0x51463b,
  robeFoldColor: 0x43516b,
  featureColor: 0x51463b,
  roughness: 0.84,
  torso: Object.freeze({
    topRadius: 0.2,
    bottomRadius: 0.285,
    height: 0.98,
    centerY: 0.95,
    profile: Object.freeze([
      Object.freeze({ base: 'bottom', scale: 0.97, height: 0 }),
      Object.freeze({ base: 'bottom', scale: 0.93, height: 0.1 }),
      Object.freeze({ base: 'bottom', scale: 0.8, height: 0.42 }),
      Object.freeze({ base: 'top', scale: 1.03, height: 0.61 }),
      Object.freeze({ base: 'top', scale: 1.19, height: 0.87 }),
      Object.freeze({ base: 'top', scale: 1, height: 1 }),
    ]),
  }),
  robe: Object.freeze({
    waistHeightRatio: 0.61,
    // 半圈裁片从前中线（0）到后中线（1）。仅在后褶附近加列：褶唇略凸，紧邻的褶谷收进。
    // hemOffset 为摆边的径向起伏（米），到腰线消退；另一半镜像共用这份裁片。
    halfSection: Object.freeze([
      Object.freeze({ arc: 0, hemOffset: 0 }),
      Object.freeze({ arc: 0.2, hemOffset: 0 }),
      Object.freeze({ arc: 0.4, hemOffset: 0 }),
      Object.freeze({ arc: 0.6, hemOffset: 0 }),
      Object.freeze({ arc: 0.71, hemOffset: 0 }),
      Object.freeze({ arc: 0.77, hemOffset: 0.008 }),
      Object.freeze({ arc: 0.8, hemOffset: -0.022 }),
      Object.freeze({ arc: 0.83, hemOffset: -0.013 }),
      Object.freeze({ arc: 0.86, hemOffset: 0.004 }),
      Object.freeze({ arc: 0.91, hemOffset: 0 }),
      Object.freeze({ arc: 1, hemOffset: 0 }),
    ]),
    surfaceOffset: 0.006,
    layerOffset: 0.002,
    surfaceSubdivisions: 2,
    collarPanels: Object.freeze([
      Object.freeze({
        name: 'player-robe-collar-left',
        points: Object.freeze([
          Object.freeze({ x: -0.105, y: 1.44 }),
          Object.freeze({ x: -0.068, y: 1.44 }),
          Object.freeze({ x: 0.042, y: 1.28 }),
          Object.freeze({ x: 0.005, y: 1.27 }),
        ]),
      }),
      Object.freeze({
        name: 'player-robe-collar-right',
        points: Object.freeze([
          Object.freeze({ x: 0.105, y: 1.44 }),
          Object.freeze({ x: 0.068, y: 1.44 }),
          Object.freeze({ x: -0.042, y: 1.28 }),
          Object.freeze({ x: -0.005, y: 1.27 }),
        ]),
      }),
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
  backHair: Object.freeze({
    radiusScale: 0.72,
    scaleY: 0.9,
    scaleZ: 0.76,
    offsetY: -0.01,
    offsetZ: -0.035,
  }),
  hairCap: Object.freeze({ radiusScale: 1.04, centerYOffset: 0.015, thetaLength: 1.32 }),
  hairFringe: Object.freeze({
    halfWidth: 0.12,
    edgeYScale: 0.4,
    // 刘海轮廓用归一化二次曲线控制点组成；非对称的两束弧线减弱整齐锯齿感。
    outline: Object.freeze([
      Object.freeze({ controlX: -0.9, controlY: 0.62, endX: -0.16, endY: 0.56 }),
      Object.freeze({ controlX: 0.48, controlY: 0.56, endX: 1, endY: 0.4 }),
      Object.freeze({ controlX: 0.98, controlY: 0.25, endX: 0.62, endY: 0.26 }),
      Object.freeze({ controlX: 0.28, controlY: 0.38, endX: -0.12, endY: 0.33 }),
      Object.freeze({ controlX: -0.5, controlY: 0.18, endX: -0.72, endY: 0.25 }),
      Object.freeze({ controlX: -0.98, controlY: 0.29, endX: -1, endY: 0.4 }),
    ]),
    surfaceOffset: 0.004,
    surfaceSubdivisions: 3,
  }),
  shoulder: Object.freeze({
    x: 0.24,
    y: 1.34,
    limbRadius: 0.086,
    limbLength: 0.34,
    sleeveCenterY: -0.19,
    sleeveRadialSegments: 8,
    sleeveProfile: Object.freeze([
      Object.freeze({ heightScale: -1, radiusScale: 0.9 }),
      Object.freeze({ heightScale: -0.76, radiusScale: 1.18 }),
      Object.freeze({ heightScale: -0.32, radiusScale: 1.08 }),
      Object.freeze({ heightScale: 0.16, radiusScale: 0.94 }),
      Object.freeze({ heightScale: 0.68, radiusScale: 0.88 }),
      Object.freeze({ heightScale: 1, radiusScale: 0.62 }),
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
    palmY: -0.4,
    thumbRadius: 0.016,
    thumbLength: 0.025,
    thumbX: 0.038,
    thumbY: -0.385,
    thumbZ: 0.006,
  }),
});

/** 第三人称访客的比例、配色与跟随相机参数；长度用米、角度用弧度。 */
export const LAND_AVATAR = Object.freeze({
  appearance: APPEARANCE,
  /** 第三人称漫游步行速度；第一人称速度保持历史配置。 */
  walkSpeed: 2.4,
  /** 角色碰撞/网络间距仍按外套宽度和真实头顶计算。 */
  bodyRadius: APPEARANCE.torso.bottomRadius,
  headRadius: APPEARANCE.head.radius,
  headHeight: APPEARANCE.head.centerY + APPEARANCE.head.radius,
  /** 朝向缓动角速度（弧度/秒）：角色面向移动方向，而不是瞬间转向。 */
  turnSpeed: 9,
  motion: Object.freeze({
    /** 完整左右步态周期对应的实际行进距离；相位按位移而非帧时间推进。 */
    walkCycleDistance: 1.25,
    /** 行走时四肢最大摆幅（弧度），控制在舒缓散步范围。 */
    legSwing: 0.34,
    armSwing: 0.2,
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
