import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
} from 'three';
import type { Material, Object3D, Vector3 } from 'three';
import { LAND_AVATAR, LAND_FLIGHT, companionColor } from '@/01-shared';
import { createLandHairGeometry } from './landHairGeometry';
import {
  createLandCollarGeometry,
  createLandRobeGeometry,
  createLandSleeveGeometry,
  SLEEVE_POSE,
} from './landRobeGeometry';
import { createLandShoeGeometry } from './landShoeGeometry';
import { shortestAngle } from './turn';

const FULL_TURN = Math.PI * 2;
const MODEL = LAND_AVATAR.appearance;

/**
 * 刚性腿绕髋摆动时，鞋底前后沿会随俯仰角上下偏移。只向上补偿越过地面的部分，
 * 让最低鞋底点仍贴近根节点地面；圆底保留了同一高度的鞋尖和后跟触地点。
 */
function walkingFootClearance(angle: number): number {
  const soleBottomY = MODEL.foot.centerY - MODEL.foot.height / 2;
  const soleHalfDepth = (MODEL.foot.depth * MODEL.foot.soleDepthScale) / 2;
  const soleBackZ = MODEL.foot.forward - soleHalfDepth;
  const soleFrontZ = MODEL.foot.forward + soleHalfDepth;
  const sine = Math.sin(angle);
  const lowestSoleY = soleBottomY * Math.cos(angle) - (sine >= 0 ? soleFrontZ : soleBackZ) * sine;
  return Math.max(0, -MODEL.hip.y - lowestSoleY);
}

/**
 * 第三人称漫游角色（低多边形程序化访客）。
 *
 * 姿势骨架只负责视觉表现，不承载玩法数值；
 * 根节点原点位于脚底，y 由地面采样决定。相比旧庭院 `Character`，这里只负责
 * 「视觉表现、地面动作与朝向缓动」，移动与碰撞仍由 LandCamera 的步行分支统一处理，
 * 保证第一人称/第三人称使用同一条移动、贴地与步频逻辑。
 */
export class LandAvatar {
  readonly root: Group;

  private upperBody!: Group;
  private readonly armPivots: Group[] = [];
  private readonly legPivots: Group[] = [];
  private readonly robeWeights: number[] | undefined;
  private readonly cuffs: {
    side: number;
    weights: number[] | undefined;
    wrist: Object3D | undefined;
    thumb: Object3D | undefined;
  }[];
  private gatheredWeight = -1;
  private readonly ownsVisual: boolean;
  private yawRad = 0;
  private idlePhase = 0;
  private walkPhase = 0;
  private walkBlend = 0;
  private flightBlend = 0;
  private flightCruiseBlend = 0;
  private takeoffBlend = 0;
  private takeoffElapsedSeconds = 0;
  private previousFlightMode: 'ground' | 'takeoff' | 'glide' | 'landing' = 'ground';
  private landingBlend = 0;
  private flightLowering = 0;
  private disposed = false;

  constructor(parent: Object3D, sharedRoot?: Group) {
    this.ownsVisual = sharedRoot === undefined;
    this.root = sharedRoot ?? this.createVisual();
    this.root.name = 'land-avatar';
    const weights = (name: string) => {
      const part = this.root.getObjectByName(name);
      return part instanceof Mesh ? part.morphTargetInfluences : undefined;
    };
    this.robeWeights = weights('player-body');
    this.cuffs = [-1, 1].map((side) => ({
      side,
      weights: weights(`player-arm-${side}`),
      wrist: this.root.getObjectByName(`player-wrist-${side}`),
      thumb: this.root.getObjectByName(`player-thumb-${side}`),
    }));
    if (sharedRoot) this.bindMotionParts(sharedRoot);
    else this.root.visible = false;
    this.resetFlightMotion();
    this.resetGroundMotion();
    parent.add(this.root);
  }

  /** 为共享几何的远端克隆绑定独立动作状态；非访客角色模板保持原样、不参与动作。 */
  static fromClone(parent: Object3D, root: Group): LandAvatar | undefined {
    if (
      !(root.getObjectByName('player-upper-body') instanceof Group) ||
      !(root.getObjectByName('player-arm-pivot--1') instanceof Group) ||
      !(root.getObjectByName('player-arm-pivot-1') instanceof Group) ||
      !(root.getObjectByName('player-leg-pivot--1') instanceof Group) ||
      !(root.getObjectByName('player-leg-pivot-1') instanceof Group)
    )
      return undefined;
    return new LandAvatar(parent, root);
  }

  get yaw(): number {
    return this.yawRad;
  }

  /** 放置到脚底位置并立即对齐朝向；用于进入步行瞬间的落位，不做缓动。 */
  place(position: Vector3, yawRad: number): void {
    this.root.position.copy(position);
    this.yawRad = yawRad;
    this.root.rotation.y = yawRad;
    this.resetFlightMotion();
    this.resetGroundMotion();
    this.root.visible = true;
  }

  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  setRoomColor(id?: string): void {
    const body = this.root.getObjectByName('player-body');
    if (body instanceof Mesh && body.material instanceof MeshStandardMaterial)
      body.material.color.setHex(id ? companionColor(id).hex : LAND_AVATAR.appearance.bodyColor);
  }

  /** 从场景移除并释放此角色独占的几何与材质；重复调用安全。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (!this.ownsVisual) {
      this.root.removeFromParent();
      return;
    }
    const geometries = new Set<Mesh['geometry']>();
    const materials = new Set<Material>();
    this.root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      geometries.add(node.geometry);
      if (Array.isArray(node.material))
        node.material.forEach((material) => materials.add(material));
      else materials.add(node.material);
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.root.removeFromParent();
  }

  /** 朝向缓动：角色面向移动方向；静止时不转动。返回实际转过的角度（供测试断言）。 */
  faceYaw(targetYaw: number, deltaSeconds: number): number {
    const difference = shortestAngle(targetYaw - this.yawRad);
    if (difference === 0) return 0;
    const maxStep = LAND_AVATAR.turnSpeed * Math.max(deltaSeconds, 0);
    if (Math.abs(difference) <= maxStep) {
      this.yawRad += difference;
    } else {
      this.yawRad += Math.sign(difference) * maxStep;
    }
    // 保持角度在 [-π, π) 区间，避免长期累计浮点漂移。
    this.yawRad = ((((this.yawRad + Math.PI) % FULL_TURN) + FULL_TURN) % FULL_TURN) - Math.PI;
    this.root.rotation.y = this.yawRad;
    return difference;
  }

  /**
   * 更新地面呼吸与步态。步态相位只由真实位移推进，停步时相位冻结并平滑回到站姿；
   * reduced motion 下完全回到中性姿态。该方法不创建临时对象，供每帧调用。
   */
  updateGroundMotion(deltaSeconds: number, traveledDistance: number, enabled: boolean): void {
    if (!enabled) {
      this.resetGroundMotion();
      return;
    }
    const motion = LAND_AVATAR.motion;
    const dt = Math.max(0, deltaSeconds);
    if (dt > 0) {
      this.idlePhase = (this.idlePhase + (dt / motion.idleCycleSeconds) * FULL_TURN) % FULL_TURN;
      this.walkBlend +=
        ((traveledDistance > 0 ? 1 : 0) - this.walkBlend) * (1 - Math.exp(-motion.blendRate * dt));
    }
    if (traveledDistance > 0) {
      this.walkPhase =
        (this.walkPhase + (traveledDistance / motion.walkCycleDistance) * FULL_TURN) % FULL_TURN;
    }

    const gait = Math.sin(this.walkPhase) * this.walkBlend;
    this.setHemStep(gait);
    for (let index = 0; index < this.legPivots.length; index++) {
      const side = index === 0 ? -1 : 1;
      const leg = this.legPivots[index]!;
      leg.rotation.x = side * gait * motion.legSwing;
      leg.position.y = MODEL.hip.y + walkingFootClearance(leg.rotation.x);
    }
    const idleWeight = 1 - this.walkBlend;
    this.upperBody.position.y =
      Math.sin(this.idlePhase) * motion.idleBreath * idleWeight +
      Math.sin(this.walkPhase * 2) * motion.walkBodyBob * this.walkBlend -
      this.flightLowering;
  }

  /**
   * 混合起飞、滑翔、悬停与着地姿势。空中手臂舒展程度由水平速度决定，
   * 纵向速度只轻微带动上身俯仰；动作不影响角色根节点或飞行物理。
   */
  updateFlightMotion(
    deltaSeconds: number,
    mode: 'ground' | 'takeoff' | 'glide' | 'landing',
    horizontalSpeed: number,
    verticalSpeed: number,
    enabled: boolean,
  ): void {
    if (!enabled) {
      this.resetFlightMotion(mode === 'ground');
      return;
    }
    const motion = LAND_AVATAR.motion;
    const flight = motion.flight;
    const dt = Math.max(0, deltaSeconds);
    if (mode === 'takeoff') {
      if (this.previousFlightMode === 'ground' || this.previousFlightMode === 'landing')
        this.takeoffElapsedSeconds = 0;
      this.takeoffElapsedSeconds += dt;
    } else if (mode === 'ground' || mode === 'landing') {
      this.takeoffElapsedSeconds = 0;
    }
    if (dt > 0) {
      const ease = 1 - Math.exp(-motion.blendRate * dt);
      this.flightBlend += ((mode === 'ground' ? 0 : 1) - this.flightBlend) * ease;
      const targetCruise = Math.min(1, Math.max(0, horizontalSpeed / LAND_FLIGHT.horizontalSpeed));
      this.flightCruiseBlend += (targetCruise - this.flightCruiseBlend) * ease;
      const takeoffPose =
        mode === 'takeoff' && this.takeoffElapsedSeconds < flight.takeoffPoseSeconds ? 1 : 0;
      this.takeoffBlend += (takeoffPose - this.takeoffBlend) * ease;
      this.landingBlend += ((mode === 'landing' ? 1 : 0) - this.landingBlend) * ease;
    }
    this.previousFlightMode = mode;
    // 起飞和着陆占用飞行混合权重的独立部分，剩余权重自然过渡到悬停/滑翔。
    const glideBlend = Math.max(0, this.flightBlend - this.takeoffBlend - this.landingBlend);
    const glideSpread =
      flight.hoverArmSpread +
      (flight.glideArmSpread - flight.hoverArmSpread) * this.flightCruiseBlend;
    const armSpread =
      this.takeoffBlend * flight.takeoffArmSpread +
      glideBlend * glideSpread +
      this.landingBlend * flight.landingArmSpread;
    const armPitch =
      this.takeoffBlend * flight.takeoffArmPitch +
      glideBlend * flight.glideArmPitch +
      this.landingBlend * flight.landingArmPitch;
    const legPitch =
      this.takeoffBlend * flight.takeoffLegPitch +
      glideBlend *
        (flight.hoverLegPitch +
          (flight.glideLegPitch - flight.hoverLegPitch) * this.flightCruiseBlend) +
      this.landingBlend * flight.landingLegPitch;
    const verticalLean =
      (Math.min(1, Math.max(-1, verticalSpeed / LAND_FLIGHT.verticalSpeed)) *
        flight.verticalBodyPitch +
        flight.glideBodyPitch) *
      glideBlend;
    this.upperBody.rotation.x =
      this.takeoffBlend * flight.takeoffBodyPitch +
      verticalLean +
      this.landingBlend * flight.landingBodyPitch;
    this.flightLowering = this.landingBlend * flight.landingLowering;
    this.setGatheredHands(1 - this.flightBlend);
    if (mode !== 'ground') this.setHemStep(0);
    this.upperBody.position.y = this.flightLowering === 0 ? 0 : -this.flightLowering;
    for (let index = 0; index < this.armPivots.length; index++) {
      const side = index === 0 ? -1 : 1;
      this.armPivots[index]!.rotation.x = armPitch;
      this.armPivots[index]!.rotation.z = side * armSpread;
      const sleeve = this.cuffs[index]!.weights;
      if (sleeve)
        sleeve[SLEEVE_POSE.lifted] =
          this.flightBlend * Math.min(1, armSpread / flight.glideArmSpread);
      this.legPivots[index]!.rotation.x = legPitch;
      this.legPivots[index]!.position.y = MODEL.hip.y;
    }
  }

  private resetGroundMotion(): void {
    this.idlePhase = 0;
    this.walkPhase = 0;
    this.walkBlend = 0;
    this.setHemStep(0);
    this.upperBody.position.y = this.flightLowering === 0 ? 0 : -this.flightLowering;
    for (let index = 0; index < this.legPivots.length; index++) {
      this.legPivots[index]!.rotation.x = 0;
      this.legPivots[index]!.position.y = MODEL.hip.y;
    }
  }

  private resetFlightMotion(onGround = true): void {
    this.flightBlend = 0;
    this.flightCruiseBlend = 0;
    this.takeoffBlend = 0;
    this.takeoffElapsedSeconds = 0;
    this.previousFlightMode = 'ground';
    this.landingBlend = 0;
    this.flightLowering = 0;
    this.upperBody.rotation.x = 0;
    this.upperBody.position.y = 0;
    this.setGatheredHands(onGround ? 1 : 0);
    for (let index = 0; index < this.armPivots.length; index++) {
      this.armPivots[index]!.rotation.x = 0;
      this.armPivots[index]!.rotation.z = 0;
      const sleeve = this.cuffs[index]!.weights;
      if (sleeve) sleeve[SLEEVE_POSE.lifted] = 0;
      this.legPivots[index]!.rotation.x = 0;
      this.legPivots[index]!.position.y = MODEL.hip.y;
    }
  }

  /** 地面始终低位持手，只有起降才沿原飞行混合展开或收回；袖口和掌指同步。 */
  private setGatheredHands(weight: number): void {
    if (weight === this.gatheredWeight) return;
    this.gatheredWeight = weight;
    const hand = MODEL.hand,
      pose = hand.gathered;
    const passing = 2 * weight * (1 - weight);
    for (const { side, wrist, thumb, weights } of this.cuffs) {
      if (!wrist) continue;
      wrist.position.set(
        side * MathUtils.lerp(hand.palmX, pose.x - MODEL.shoulder.x, weight),
        MathUtils.lerp(hand.palmY, pose.y + side * pose.rise - MODEL.shoulder.y, weight),
        MathUtils.lerp(hand.palmZ, pose.z - side * pose.stagger, weight) +
          2 * passing * pose.openingRoom,
      );
      wrist.rotation.set(pose.tilt * weight, 0, -side * pose.turn * weight);
      wrist.scale.z = MathUtils.lerp(1, pose.palmThickness, weight);
      if (thumb) {
        thumb.position.x = side * MathUtils.lerp(hand.thumbX, pose.tuckedThumbX, weight);
        thumb.rotation.z = -side * MathUtils.lerp(Math.PI / 2, pose.thumbAngle, weight);
      }
      if (weights) {
        weights[SLEEVE_POSE.gathered] = weight * weight;
        weights[SLEEVE_POSE.passing] = passing;
      }
    }
  }

  /** 衣摆只读取现成步相；两个方向的放量互斥，不引入第二套步频。 */
  private setHemStep(gait: number): void {
    if (!this.robeWeights) return;
    this.robeWeights[0] = Math.max(0, gait);
    this.robeWeights[1] = Math.max(0, -gait);
  }

  private createVisual(): Group {
    const group = new Group();
    const upperBody = new Group();
    upperBody.name = 'player-upper-body';
    group.add(upperBody);
    this.upperBody = upperBody;
    const material = (color: number, flatShading = true) =>
      new MeshStandardMaterial({ color, roughness: MODEL.roughness, flatShading });
    const robeMaterial = material(MODEL.bodyColor, false);
    robeMaterial.vertexColors = true;
    robeMaterial.side = DoubleSide; // 展臂、低机位能看到袖口与长袍的布里。
    const skin = material(MODEL.headColor, false);
    const hairMaterial = material(MODEL.hairColor, false);
    const trousers = material(MODEL.trouserColor, false);
    const shoes = material(MODEL.shoeColor, false);
    shoes.vertexColors = true;
    const robeFold = material(MODEL.robeFoldColor, false);
    const features = material(MODEL.featureColor);
    const add = (mesh: Mesh, name: string, parent: Group = upperBody) => {
      mesh.name = name;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      parent.add(mesh);
      return mesh;
    };

    const shell = createLandRobeGeometry();
    add(new Mesh(shell, robeMaterial), 'player-body');
    add(new Mesh(createLandCollarGeometry(shell, false), robeFold), 'player-robe-collar-right');
    add(new Mesh(createLandCollarGeometry(shell, true), robeFold), 'player-robe-collar-left');

    // 腰封贴着衣身截面，不做完整圆环以免背后浮在袍面上；结与垂带留在身前。
    const sash = MODEL.sash;
    const profile = MODEL.torso.profile;
    let row = 0;
    while (row < profile.length - 2 && profile[row + 1]!.y < sash.y) row++;
    const low = profile[row]!,
      high = profile[row + 1]!;
    const blend = (sash.y - low.y) / (high.y - low.y);
    const waistWidth = MathUtils.lerp(low.width, high.width, blend) * sash.radiusScale;
    const waistDepth = MathUtils.lerp(low.depth, high.depth, blend) * sash.radiusScale;
    const belt = new Mesh(
      new CylinderGeometry(1, 1, sash.height, 28, 1, true),
      material(sash.color, false),
    );
    belt.scale.set(waistWidth, 1, waistDepth);
    belt.position.y = sash.y;
    add(belt, 'player-sash');
    const knot = new Mesh(new SphereGeometry(sash.knotRadius, 10, 7), material(sash.shadeColor));
    knot.position.set(0, sash.y, waistDepth * 0.96);
    add(knot, 'player-sash-knot');
    const tailGeometry = new BoxGeometry(sash.tailWidth, sash.tailLength, sash.tailDepth);
    for (const side of [-1, 1] as const) {
      const tail = new Mesh(tailGeometry, material(sash.color, false));
      tail.position.set(
        side * sash.tailWidth * 0.62,
        sash.y - sash.tailLength / 2,
        waistDepth * 1.02,
      );
      tail.rotation.z = side * 0.09;
      add(tail, side < 0 ? 'player-sash-tail-left' : 'player-sash-tail-right');
    }

    const neck = new Mesh(
      new CylinderGeometry(
        MODEL.neck.radius * MODEL.neck.topRadiusScale,
        MODEL.neck.radius,
        MODEL.neck.height,
        MODEL.neck.radialSegments,
      ),
      skin,
    );
    neck.position.y = MODEL.neck.centerY;
    add(neck, 'player-neck');

    const headProfile = MODEL.head.profile.map(
      ({ radiusScale, heightScale }) =>
        new Vector2(MODEL.head.radius * radiusScale, MODEL.head.radius * heightScale),
    );
    const head = new Mesh(new LatheGeometry(headProfile, MODEL.head.radialSegments), skin);
    head.position.y = MODEL.head.centerY;
    add(head, 'player-head');
    const hair = new Mesh(createLandHairGeometry(headProfile), hairMaterial);
    hair.position.y = MODEL.head.centerY + MODEL.hairCap.centerYOffset;
    add(hair, 'player-hair');
    const earGeometry = new SphereGeometry(1, 7, 5);
    earGeometry.scale(
      MODEL.face.earRadius * MODEL.face.earWidthScale,
      MODEL.face.earRadius,
      MODEL.face.earRadius * MODEL.face.earDepthScale,
    );
    const ears = new InstancedMesh(earGeometry, skin, 2);
    for (const [index, side] of [-1, 1].entries()) {
      ears.setMatrixAt(
        index,
        new Matrix4().makeTranslation(side * MODEL.face.earX, MODEL.head.centerY, 0),
      );
    }
    ears.instanceMatrix.needsUpdate = true;
    add(ears, 'player-ears');

    const face = new Group();
    face.position.set(0, MODEL.head.centerY, MODEL.head.radius * MODEL.face.anchorZScale);
    face.name = 'player-face';
    upperBody.add(face);
    const eyeGeometry = new SphereGeometry(
      MODEL.face.eyeRadius,
      MODEL.face.eyeWidthSegments,
      MODEL.face.eyeHeightSegments,
    );
    eyeGeometry.scale(
      MODEL.face.eyeWidthScale,
      MODEL.face.eyeHeightScale,
      MODEL.face.eyeDepthScale,
    );
    const eyes = new InstancedMesh(eyeGeometry, features, 2);
    for (const [index, side] of [-1, 1].entries()) {
      eyes.setMatrixAt(
        index,
        new Matrix4().makeTranslation(
          side * MODEL.face.eyeSpacing,
          MODEL.face.eyeY,
          MODEL.face.eyeZ,
        ),
      );
    }
    eyes.instanceMatrix.needsUpdate = true;
    add(eyes, 'player-eyes', face);

    const browGeometry = new SphereGeometry(1, 10, 6);
    browGeometry.scale(
      MODEL.face.browWidth / 2,
      MODEL.face.browHeight / 2,
      MODEL.face.browDepth / 2,
    );
    const brows = new InstancedMesh(browGeometry, features, 2);
    for (const [index, side] of [-1, 1].entries()) {
      brows.setMatrixAt(
        index,
        new Matrix4().makeTranslation(
          side * MODEL.face.eyeSpacing,
          MODEL.face.browY,
          MODEL.face.browZ,
        ),
      );
    }
    brows.instanceMatrix.needsUpdate = true;
    add(brows, 'player-brows', face);

    const noseGeometry = new SphereGeometry(
      1,
      MODEL.face.noseWidthSegments,
      MODEL.face.noseHeightSegments,
    );
    noseGeometry.scale(
      MODEL.face.noseWidth / 2,
      MODEL.face.noseHeight / 2,
      MODEL.face.noseDepth / 2,
    );
    const nose = new Mesh(noseGeometry, skin);
    nose.position.set(0, MODEL.face.noseY, MODEL.face.noseZ);
    add(nose, 'player-nose', face);
    const mouth = new Mesh(
      new BoxGeometry(MODEL.face.mouthWidth, MODEL.face.mouthHeight, MODEL.face.mouthDepth),
      features,
    );
    mouth.position.set(0, MODEL.face.mouthY, MODEL.face.mouthZ);
    add(mouth, 'player-mouth', face);

    // 肩枢轴负责空中展臂，地面持手由腕和袖片共同表现；髋枢轴仍驱动步态。
    const sleeveGeometry = createLandSleeveGeometry();
    const handGeometry = new SphereGeometry(1, 8, 6);
    handGeometry.scale(
      MODEL.hand.palmWidth / 2,
      MODEL.hand.palmHeight / 2,
      MODEL.hand.palmDepth / 2,
    );
    const thumbGeometry = new CapsuleGeometry(MODEL.hand.thumbRadius, MODEL.hand.thumbLength, 2, 5);
    const shoeGeometry = createLandShoeGeometry();
    const trouserHalfHeight = MODEL.hip.limbLength / 2 + MODEL.hip.limbRadius;
    const trouserGeometry = new LatheGeometry(
      MODEL.hip.trouserProfile.map(
        ({ heightScale, radiusScale }) =>
          new Vector2(MODEL.hip.limbRadius * radiusScale, trouserHalfHeight * heightScale),
      ),
      MODEL.hip.trouserRadialSegments,
    );
    for (const side of [-1, 1]) {
      const arm = new Group();
      arm.position.set(side * MODEL.shoulder.x, MODEL.shoulder.y, 0);
      arm.name = `player-arm-pivot-${side}`;
      upperBody.add(arm);
      this.armPivots.push(arm);
      const sleeve = new Mesh(sleeveGeometry, robeMaterial);
      sleeve.scale.x = side;
      add(sleeve, `player-arm-${side}`, arm);
      const wrist = new Group();
      wrist.name = `player-wrist-${side}`;
      arm.add(wrist);
      const hand = new Mesh(handGeometry, skin);
      add(hand, `player-hand-${side}`, wrist);
      const thumb = new Mesh(thumbGeometry, skin);
      thumb.rotation.z = -side * (Math.PI / 2);
      thumb.position.set(
        side * MODEL.hand.thumbX,
        MODEL.hand.thumbY - MODEL.hand.palmY,
        MODEL.hand.thumbZ,
      );
      add(thumb, `player-thumb-${side}`, wrist);

      const leg = new Group();
      leg.position.set(side * MODEL.hip.x, MODEL.hip.y, 0);
      leg.name = `player-leg-pivot-${side}`;
      group.add(leg);
      this.legPivots.push(leg);
      const trousersLeg = new Mesh(trouserGeometry, trousers);
      trousersLeg.position.y = MODEL.hip.trouserCenterY;
      add(trousersLeg, `player-leg-${side}`, leg);
      const boot = new Mesh(shoeGeometry, shoes);
      boot.position.set(0, MODEL.foot.centerY, MODEL.foot.forward);
      add(boot, `player-boot-${side}`, leg);
    }

    // 服装局部与关节统一关闭阴影，既保持轻量，也避免多人角色放大阴影成本。
    return group;
  }

  private bindMotionParts(root: Group): void {
    this.upperBody = root.getObjectByName('player-upper-body') as Group;
    for (const side of [-1, 1]) {
      this.armPivots.push(root.getObjectByName(`player-arm-pivot-${side}`) as Group);
      this.legPivots.push(root.getObjectByName(`player-leg-pivot-${side}`) as Group);
    }
  }
}
