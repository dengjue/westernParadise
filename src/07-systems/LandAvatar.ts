import {
  BufferGeometry,
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Float32BufferAttribute,
} from 'three';
import type { Material, Object3D, Vector3 } from 'three';
import { LAND_AVATAR, LAND_FLIGHT, companionColor } from '@/01-shared';
import { createLandShoeGeometry } from './landShoeGeometry';
import { shortestAngle } from './turn';

const FULL_TURN = Math.PI * 2;
const MODEL = LAND_AVATAR.appearance;

/** 每个水平截面共用一圈顶点，首尾也相连；同一块布的两道后褶靠法线接光。 */
function createRobeGeometry(profile: readonly { radius: number; y: number }[]): BufferGeometry {
  const { halfSection, waistHeightRatio } = MODEL.robe;
  const columnCount = (halfSection.length - 1) * 2;
  const hemY = profile[0]!.y;
  const drapeLength = MODEL.torso.height * waistHeightRatio;
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let column = 0; column < columnCount; column++) {
    const mirrored = column >= halfSection.length;
    const { arc, hemOffset } = halfSection[mirrored ? columnCount - column : column]!;
    const angle = (mirrored ? -arc : arc) * Math.PI;
    const x = Math.sin(angle),
      z = Math.cos(angle);
    const nextColumn = (column + 1) % columnCount;
    for (const [row, ring] of profile.entries()) {
      // 腰线以上不收褶；从腰向摆逐渐加深，放宽的截面自然让左右褶线略向外分开。
      const drop = Math.max(0, 1 - (ring.y - hemY) / drapeLength);
      const radius = ring.radius + hemOffset * drop;
      vertices.push(radius * x, ring.y, radius * z);
      if (row + 1 < profile.length) {
        const left = column * profile.length + row;
        const right = nextColumn * profile.length + row;
        indices.push(left, right, left + 1, left + 1, right, right + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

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
    if (sharedRoot) {
      this.bindMotionParts(sharedRoot);
      this.resetFlightMotion();
      this.resetGroundMotion();
    } else {
      this.root.visible = false;
    }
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
    for (let index = 0; index < this.legPivots.length; index++) {
      const side = index === 0 ? -1 : 1;
      const leg = this.legPivots[index]!;
      leg.rotation.x = side * gait * motion.legSwing;
      leg.position.y = MODEL.hip.y + walkingFootClearance(leg.rotation.x);
      this.armPivots[index]!.rotation.x = -side * gait * motion.armSwing;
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
      this.resetFlightMotion();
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
    this.upperBody.position.y = this.flightLowering === 0 ? 0 : -this.flightLowering;
    for (let index = 0; index < this.armPivots.length; index++) {
      const side = index === 0 ? -1 : 1;
      this.armPivots[index]!.rotation.x = armPitch;
      this.armPivots[index]!.rotation.z = side * armSpread;
      this.legPivots[index]!.rotation.x = legPitch;
      this.legPivots[index]!.position.y = MODEL.hip.y;
    }
  }

  private resetGroundMotion(): void {
    this.idlePhase = 0;
    this.walkPhase = 0;
    this.walkBlend = 0;
    this.upperBody.position.y = this.flightLowering === 0 ? 0 : -this.flightLowering;
    for (let index = 0; index < this.legPivots.length; index++) {
      this.legPivots[index]!.rotation.x = 0;
      this.legPivots[index]!.position.y = MODEL.hip.y;
      this.armPivots[index]!.rotation.x = 0;
    }
  }

  private resetFlightMotion(): void {
    this.flightBlend = 0;
    this.flightCruiseBlend = 0;
    this.takeoffBlend = 0;
    this.takeoffElapsedSeconds = 0;
    this.previousFlightMode = 'ground';
    this.landingBlend = 0;
    this.flightLowering = 0;
    this.upperBody.rotation.x = 0;
    this.upperBody.position.y = 0;
    for (let index = 0; index < this.armPivots.length; index++) {
      this.armPivots[index]!.rotation.z = 0;
      this.legPivots[index]!.rotation.x = 0;
      this.legPivots[index]!.position.y = MODEL.hip.y;
    }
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

    // 袍身随上身呼吸；裤腿仍绕各自的髋摆动，步幅由衣摆的裁量留出。
    const torsoBottom = MODEL.torso.centerY - MODEL.torso.height / 2;
    const torsoProfile = MODEL.torso.profile.map(({ base, scale, height }) => ({
      radius: (base === 'bottom' ? MODEL.torso.bottomRadius : MODEL.torso.topRadius) * scale,
      y: torsoBottom + MODEL.torso.height * height,
    }));
    const torso = new Mesh(createRobeGeometry(torsoProfile), robeMaterial);
    add(torso, 'player-body');
    const torsoRadiusAt = (y: number): number => {
      for (let index = 1; index < torsoProfile.length; index++) {
        const lower = torsoProfile[index - 1]!;
        const upper = torsoProfile[index]!;
        if (y > upper.y) continue;
        const amount = (y - lower.y) / (upper.y - lower.y);
        return lower.radius + (upper.radius - lower.radius) * amount;
      }
      return torsoProfile[torsoProfile.length - 1]!.radius;
    };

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

    // 两片窄襟在胸前相交，形成可辨认但低对比的交领；不加纹样、饰边或仪式性标识。
    for (const [panelIndex, panel] of MODEL.robe.collarPanels.entries()) {
      const panelShape = new Shape();
      const [firstPoint, ...remainingPoints] = panel.points;
      panelShape.moveTo(firstPoint!.x, firstPoint!.y);
      for (const point of remainingPoints) panelShape.lineTo(point.x, point.y);
      panelShape.closePath();
      const flatPanelGeometry = new ShapeGeometry(panelShape);
      const flatPositions = flatPanelGeometry.getAttribute('position');
      const flatIndex = flatPanelGeometry.getIndex();
      type CollarPoint = [number, number];
      type CollarTriangle = [CollarPoint, CollarPoint, CollarPoint];
      const pointAt = (index: number): CollarPoint => {
        const vertexIndex = flatIndex?.getX(index) ?? index;
        return [flatPositions.getX(vertexIndex), flatPositions.getY(vertexIndex)];
      };
      let triangles: CollarTriangle[] = [];
      for (let index = 0; index < (flatIndex?.count ?? flatPositions.count); index += 3)
        triangles.push([pointAt(index), pointAt(index + 1), pointAt(index + 2)]);
      // 先细分再投射到袍身曲面，避免整片领片被三角形平面切穿或浮在布面外。
      for (let level = 0; level < MODEL.robe.surfaceSubdivisions; level++) {
        const refined: CollarTriangle[] = [];
        const midpoint = (start: CollarPoint, end: CollarPoint): CollarPoint => [
          (start[0] + end[0]) / 2,
          (start[1] + end[1]) / 2,
        ];
        for (const [a, b, c] of triangles) {
          const ab = midpoint(a, b);
          const bc = midpoint(b, c);
          const ca = midpoint(c, a);
          refined.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
        }
        triangles = refined;
      }
      const surfaceVertices = new Float32Array(triangles.length * 9);
      let vertexOffset = 0;
      for (const triangle of triangles) {
        for (const [x, y] of triangle) {
          const radius = torsoRadiusAt(y);
          surfaceVertices[vertexOffset++] = x;
          surfaceVertices[vertexOffset++] = y;
          surfaceVertices[vertexOffset++] =
            Math.sqrt(Math.max(radius * radius - x * x, 0)) +
            MODEL.robe.surfaceOffset +
            panelIndex * MODEL.robe.layerOffset;
        }
      }
      flatPanelGeometry.dispose();
      const surfaceGeometry = new BufferGeometry();
      surfaceGeometry.setAttribute('position', new Float32BufferAttribute(surfaceVertices, 3));
      surfaceGeometry.computeVertexNormals();
      add(new Mesh(surfaceGeometry, robeFold), panel.name);
    }

    const headProfile = MODEL.head.profile.map(({ radiusScale, heightScale }) => ({
      radius: MODEL.head.radius * radiusScale,
      y: MODEL.head.radius * heightScale,
    }));
    const head = new Mesh(
      new LatheGeometry(
        headProfile.map(({ radius, y }) => new Vector2(radius, y)),
        MODEL.head.radialSegments,
      ),
      skin,
    );
    head.position.y = MODEL.head.centerY;
    add(head, 'player-head');
    const hair = new Mesh(
      new SphereGeometry(
        MODEL.head.radius * MODEL.hairCap.radiusScale,
        12,
        7,
        0,
        FULL_TURN,
        0,
        MODEL.hairCap.thetaLength,
      ),
      hairMaterial,
    );
    hair.position.y = MODEL.head.centerY + MODEL.hairCap.centerYOffset;
    add(hair, 'player-hair');
    const fringeShape = new Shape();
    const fringe = MODEL.hairFringe;
    fringeShape.moveTo(
      -fringe.halfWidth,
      MODEL.head.centerY + MODEL.head.radius * fringe.edgeYScale,
    );
    for (const { controlX, controlY, endX, endY } of fringe.outline) {
      fringeShape.quadraticCurveTo(
        fringe.halfWidth * controlX,
        MODEL.head.centerY + MODEL.head.radius * controlY,
        fringe.halfWidth * endX,
        MODEL.head.centerY + MODEL.head.radius * endY,
      );
    }
    fringeShape.closePath();
    const fringeShapeGeometry = new ShapeGeometry(fringeShape);
    const shapePositions = fringeShapeGeometry.getAttribute('position');
    const shapeIndex = fringeShapeGeometry.getIndex();
    type FringePoint = [number, number];
    type FringeTriangle = [FringePoint, FringePoint, FringePoint];
    const pointAt = (index: number): FringePoint => {
      const vertexIndex = shapeIndex?.getX(index) ?? index;
      return [shapePositions.getX(vertexIndex), shapePositions.getY(vertexIndex)];
    };
    let triangles: FringeTriangle[] = [];
    for (let index = 0; index < (shapeIndex?.count ?? shapePositions.count); index += 3)
      triangles.push([pointAt(index), pointAt(index + 1), pointAt(index + 2)]);
    // 球面上的稀疏平面三角形会被发帽本体遮住中段；细分后再投影到曲面，避免肤色断缝。
    for (let level = 0; level < MODEL.hairFringe.surfaceSubdivisions; level++) {
      const refined: FringeTriangle[] = [];
      const midpoint = (start: FringePoint, end: FringePoint): FringePoint => [
        (start[0] + end[0]) / 2,
        (start[1] + end[1]) / 2,
      ];
      for (const [a, b, c] of triangles) {
        const ab = midpoint(a, b);
        const bc = midpoint(b, c);
        const ca = midpoint(c, a);
        refined.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
      }
      triangles = refined;
    }
    const capRadius = MODEL.head.radius * MODEL.hairCap.radiusScale;
    const capCenterY = MODEL.head.centerY + MODEL.hairCap.centerYOffset;
    const fringeVertices = new Float32Array(triangles.length * 9);
    let vertexOffset = 0;
    for (const triangle of triangles) {
      for (const [x, y] of triangle) {
        const relativeY = y - capCenterY;
        fringeVertices[vertexOffset++] = x;
        fringeVertices[vertexOffset++] = y;
        fringeVertices[vertexOffset++] =
          Math.sqrt(Math.max(capRadius * capRadius - x * x - relativeY * relativeY, 0)) +
          MODEL.hairFringe.surfaceOffset;
      }
    }
    fringeShapeGeometry.dispose();
    const fringeGeometry = new BufferGeometry();
    fringeGeometry.setAttribute('position', new Float32BufferAttribute(fringeVertices, 3));
    fringeGeometry.computeVertexNormals();
    add(new Mesh(fringeGeometry, hairMaterial), 'player-hair-fringe');
    const hairBack = new Mesh(
      new SphereGeometry(MODEL.head.radius * MODEL.backHair.radiusScale, 10, 7),
      hairMaterial,
    );
    hairBack.scale.set(1, MODEL.backHair.scaleY, MODEL.backHair.scaleZ);
    hairBack.position.set(0, MODEL.head.centerY + MODEL.backHair.offsetY, MODEL.backHair.offsetZ);
    add(hairBack, 'player-hair-back');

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

    // 肩部与髋部各自作为旋转枢轴，供步行时手臂与双腿自然交替摆动。
    const sleeveHalfHeight = MODEL.shoulder.limbLength / 2 + MODEL.shoulder.limbRadius;
    const sleeveGeometry = new LatheGeometry(
      MODEL.shoulder.sleeveProfile.map(
        ({ heightScale, radiusScale }) =>
          new Vector2(MODEL.shoulder.limbRadius * radiusScale, sleeveHalfHeight * heightScale),
      ),
      MODEL.shoulder.sleeveRadialSegments,
    );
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
      sleeve.position.y = MODEL.shoulder.sleeveCenterY;
      add(sleeve, `player-arm-${side}`, arm);
      const hand = new Mesh(handGeometry, skin);
      hand.position.y = MODEL.hand.palmY;
      add(hand, `player-hand-${side}`, arm);
      const thumb = new Mesh(thumbGeometry, skin);
      thumb.rotation.z = -side * (Math.PI / 2);
      thumb.position.set(side * MODEL.hand.thumbX, MODEL.hand.thumbY, MODEL.hand.thumbZ);
      add(thumb, `player-thumb-${side}`, arm);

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
