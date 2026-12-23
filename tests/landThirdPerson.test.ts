import { describe, expect, it } from 'vitest';
import {
  Box3,
  BoxGeometry,
  Group,
  LatheGeometry,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three';
import type { MeshStandardMaterial, SphereGeometry } from 'three';
import type { AppEventMap } from '@/00-types';
import { LAND_AVATAR, LAND_FLIGHT, LAND_WORLD } from '@/01-shared';
import { parseParams } from '@/03-platform';
import { EventBus } from '@/02-core';
import { KeyboardMouseInput, LandAvatar, LandCamera } from '@/07-systems';

class PointerEventLike extends Event {
  readonly button: number;
  readonly buttons: number;
  readonly clientX: number;
  readonly clientY: number;

  constructor(
    type: 'pointerdown' | 'pointermove' | 'pointerup',
    button: number,
    clientX: number,
    clientY: number,
    buttons = type === 'pointerup' ? 0 : button === 0 ? 1 : 2,
  ) {
    super(type, { cancelable: true });
    this.button = button;
    this.buttons = buttons;
    this.clientX = clientX;
    this.clientY = clientY;
  }
}

describe('KeyboardMouseInput 左键环视（规范 W1）', () => {
  function makeInput(thresholdPx?: number) {
    const target = new EventTarget();
    const input = new KeyboardMouseInput({
      keyboardTarget: target,
      pointerTarget: target,
      lookSensitivityRadPerPixel: 0.001,
      ...(thresholdPx === undefined ? {} : { clickThresholdPx: thresholdPx }),
    });
    return { target, input };
  }

  it('轻点（位移小于阈值）不产生视角增量', () => {
    const { target, input } = makeInput();
    target.dispatchEvent(new PointerEventLike('pointerdown', 0, 100, 100));
    target.dispatchEvent(new PointerEventLike('pointermove', 0, 101, 101, 1));
    target.dispatchEvent(new PointerEventLike('pointerup', 0, 103, 103, 0));
    expect(input.consumeLookDelta()).toEqual({ yaw: 0, pitch: 0 });
    input.dispose();
  });

  it('越过阈值后从越界点开始累计视角，阈值内的微小抖动被丢弃', () => {
    const { target, input } = makeInput();
    target.dispatchEvent(new PointerEventLike('pointerdown', 0, 100, 100));
    // 2px 抖动：未 armed，无视角。
    target.dispatchEvent(new PointerEventLike('pointermove', 0, 102, 102, 1));
    expect(input.consumeLookDelta()).toEqual({ yaw: 0, pitch: 0 });
    // 累计位移 20px > 4px 阈值：armed 并重取原点，本步不产生视角。
    target.dispatchEvent(new PointerEventLike('pointermove', 0, 120, 120, 1));
    expect(input.consumeLookDelta()).toEqual({ yaw: 0, pitch: 0 });
    // 之后的位移正常累计。
    target.dispatchEvent(new PointerEventLike('pointermove', 0, 130, 110, 1));
    expect(input.consumeLookDelta()).toEqual({ yaw: 0.01, pitch: -0.01 });
    input.dispose();
  });

  it('拖拽中途失焦重置状态，恢复后必须重新按下才能继续转向', () => {
    const { target, input } = makeInput();
    target.dispatchEvent(new PointerEventLike('pointerdown', 0, 100, 100));
    // 越过阈值（armed，本步不累计），随后一步开始累计视角。
    target.dispatchEvent(new PointerEventLike('pointermove', 0, 160, 140, 1));
    target.dispatchEvent(new PointerEventLike('pointermove', 0, 170, 140, 1));
    expect(input.consumeLookDelta().yaw).toBeGreaterThan(0);
    target.dispatchEvent(new Event('blur'));
    target.dispatchEvent(new PointerEventLike('pointermove', 0, 300, 300, 1));
    expect(input.consumeLookDelta()).toEqual({ yaw: 0, pitch: 0 });
    input.dispose();
  });

  it('右键兼容路径保持旧语义：按下即 armed，无需阈值', () => {
    const { target, input } = makeInput();
    target.dispatchEvent(new PointerEventLike('pointerdown', 2, 10, 20));
    target.dispatchEvent(new PointerEventLike('pointermove', 2, 30, 5, 2));
    expect(input.consumeLookDelta()).toEqual({ yaw: 0.02, pitch: -0.015 });
    input.dispose();
  });
});

describe('parseParams cam 参数', () => {
  it('默认 first；third / 大写归一；非法值回退 first 并告警', () => {
    expect(parseParams('').cam).toBe('first');
    expect(parseParams('?cam=third').cam).toBe('third');
    expect(parseParams('?cam=THIRD').cam).toBe('third');
    expect(parseParams('?cam=first').cam).toBe('first');
    const warnings: string[] = [];
    const result = parseParams('?cam=side', (message) => warnings.push(message));
    expect(result.cam).toBe('first');
    expect(warnings).toHaveLength(1);
  });
});

describe('LandAvatar 程序化角色（规范 W2）', () => {
  // 从外侧水平射向角色轴心，只读近侧第一个交点；检测实际三角面，而非配置里的理想圆。
  function sectionRay(angle: number, y: number) {
    const x = Math.sin(angle),
      z = Math.cos(angle);
    return new Raycaster(new Vector3(x, y, z), new Vector3(-x, 0, -z), 0, 1);
  }

  it('默认隐藏；place 落位可见；faceYaw 按角速度钳制缓动', () => {
    const parent = new Group();
    const avatar = new LandAvatar(parent);
    expect(avatar.root.visible).toBe(false);
    expect(parent.children).toContain(avatar.root);
    const parts = new Map<string, unknown>();
    avatar.root.traverse((node) => {
      if (node.name.startsWith('player-')) parts.set(node.name, node);
    });
    expect(parts.has('player-body')).toBe(true);
    expect(parts.has('player-sash')).toBe(true);
    expect(parts.has('player-sash-knot')).toBe(true);
    expect(parts.has('player-sash-tail-left')).toBe(true);
    expect(parts.has('player-sash-tail-right')).toBe(true);
    expect(parts.has('player-head')).toBe(true);
    expect(parts.has('player-arm-pivot--1')).toBe(true);
    expect(parts.has('player-leg-pivot-1')).toBe(true);
    for (const name of [
      'player-neck',
      'player-robe-collar-left',
      'player-robe-collar-right',
      'player-hair',
      'player-ears',
      'player-eyes',
      'player-brows',
      'player-mouth',
      'player-arm--1',
      'player-hand--1',
      'player-thumb--1',
      'player-boot--1',
    ])
      expect(parts.has(name), `角色缺少视觉部件 ${name}`).toBe(true);
    for (const name of [
      'player-shirt-front',
      'player-collar',
      'player-cuff--1',
      'player-robe-overlap',
      'player-belt',
      'player-buckle',
      'player-pack',
      'player-pack-strap',
      'player-pack-flap',
      'player-pack-pocket',
    ])
      expect(parts.has(name), `海青式衣着不应保留部件 ${name}`).toBe(false);
    const appearance = LAND_AVATAR.appearance;
    const torso = parts.get('player-body') as Mesh;
    torso.geometry.computeBoundingBox();
    expect(torso.geometry.boundingBox!.min.y).toBeCloseTo(appearance.torso.profile[0]!.y);
    expect(torso.geometry.boundingBox!.max.y).toBeCloseTo(appearance.torso.profile.at(-1)!.y);
    expect((torso.material as MeshStandardMaterial).color.getHex()).toBe(appearance.bodyColor);
    const head = parts.get('player-head') as Mesh;
    expect(head.geometry.type).toBe('LatheGeometry');
    head.geometry.computeBoundingBox();
    expect(head.position.y).toBeCloseTo(LAND_AVATAR.appearance.head.centerY);
    expect(head.geometry.boundingBox?.min.y).toBeCloseTo(-LAND_AVATAR.appearance.head.radius);
    expect(head.geometry.boundingBox?.max.y).toBeCloseTo(LAND_AVATAR.appearance.head.radius);
    const eyesGeometry = (parts.get('player-eyes') as Mesh).geometry as SphereGeometry;
    expect(eyesGeometry.parameters.radius).toBe(appearance.face.eyeRadius);
    expect(eyesGeometry.parameters.widthSegments).toBe(appearance.face.eyeWidthSegments);
    expect(eyesGeometry.parameters.heightSegments).toBe(appearance.face.eyeHeightSegments);
    eyesGeometry.computeBoundingBox();
    expect(eyesGeometry.boundingBox!.max.x - eyesGeometry.boundingBox!.min.x).toBeCloseTo(
      appearance.face.eyeRadius * appearance.face.eyeWidthScale * 2,
    );
    expect(eyesGeometry.boundingBox!.max.y - eyesGeometry.boundingBox!.min.y).toBeCloseTo(
      appearance.face.eyeRadius * appearance.face.eyeHeightScale * 2,
    );
    const noseGeometry = (parts.get('player-nose') as Mesh).geometry as SphereGeometry;
    expect(noseGeometry.parameters.radius).toBe(1);
    expect(noseGeometry.parameters.widthSegments).toBe(appearance.face.noseWidthSegments);
    expect(noseGeometry.parameters.heightSegments).toBe(appearance.face.noseHeightSegments);
    noseGeometry.computeBoundingBox();
    expect(noseGeometry.boundingBox!.max.x - noseGeometry.boundingBox!.min.x).toBeCloseTo(
      appearance.face.noseWidth,
    );
    expect(noseGeometry.boundingBox!.max.y - noseGeometry.boundingBox!.min.y).toBeCloseTo(
      appearance.face.noseHeight,
    );
    expect((parts.get('player-thumb--1') as Mesh).geometry.type).toBe('CapsuleGeometry');
    for (const side of [-1, 1]) {
      const armPivot = parts.get(`player-arm-pivot-${side}`) as Group;
      expect(armPivot.position.x).toBeCloseTo(side * appearance.shoulder.x);
      expect(armPivot.position.y).toBeCloseTo(appearance.shoulder.y);
    }
    const foot = LAND_AVATAR.appearance.foot;
    const hip = LAND_AVATAR.appearance.hip;
    const legPivot = parts.get('player-leg-pivot--1') as Group;
    const trousers = parts.get('player-leg--1') as Mesh;
    const boot = parts.get('player-boot--1') as Mesh;
    expect(boot.position.y).toBeCloseTo(foot.centerY);
    expect(legPivot.position.y + foot.centerY - foot.height / 2).toBeCloseTo(0);
    expect(trousers.geometry).toBeInstanceOf(LatheGeometry);
    const trouserPositions = trousers.geometry.getAttribute('position');
    const trouserHalfHeight = hip.limbLength / 2 + hip.limbRadius;
    const radiusAtHeight = (heightScale: number) => {
      let radius = 0;
      for (let index = 0; index < trouserPositions.count; index++) {
        if (Math.abs(trouserPositions.getY(index) / trouserHalfHeight - heightScale) > 1e-5)
          continue;
        radius = Math.max(
          radius,
          Math.hypot(trouserPositions.getX(index), trouserPositions.getZ(index)),
        );
      }
      return radius;
    };
    expect(radiusAtHeight(-0.74)).toBeCloseTo(hip.limbRadius * 0.82);
    expect(radiusAtHeight(0.25)).toBeCloseTo(hip.limbRadius);
    avatar.place({ x: 1, y: 0.5, z: 2 } as never, Math.PI);
    expect(avatar.root.visible).toBe(true);
    expect(avatar.root.position.x).toBe(1);
    expect(avatar.yaw).toBe(Math.PI);

    // turnSpeed = 9 rad/s，0.1s 最多转 0.9 rad，不足 π/2；yaw 归一在 [-π, π)。
    const turned = avatar.faceYaw(Math.PI / 2 + Math.PI, 0.1);
    expect(turned).toBeCloseTo(Math.PI / 2, 6);
    expect(avatar.yaw).toBeCloseTo(Math.PI + 0.9 - Math.PI * 2, 6);
    // 到达目标后不再转动（目标 3π/2 归一为 -π/2）。
    avatar.faceYaw(Math.PI / 2 + Math.PI, 0.1);
    expect(avatar.yaw).toBeCloseTo(-Math.PI / 2, 6);
  });

  it('短发从耳后贴住后脑，前额、耳廓和颈线仍然露出', () => {
    const avatar = new LandAvatar(new Group());
    avatar.root.updateMatrixWorld(true);
    const scalp = avatar.root.getObjectByName('player-head') as Mesh;
    const hair = avatar.root.getObjectByName('player-hair') as Mesh;
    const ears = avatar.root.getObjectByName('player-ears') as Mesh;
    const { head, hairCap, face } = LAND_AVATAR.appearance;
    const radius = head.radius * hairCap.radiusScale;
    const centerY = head.centerY + hairCap.centerYOffset;
    expect(new Box3().setFromObject(hair, true).max.y).toBeCloseTo(centerY + radius, 6);
    const visible = (angle: number, y: number) =>
      sectionRay(angle, y).intersectObjects([hair, scalp, ears], false)[0]?.object;
    const forehead = centerY + radius * Math.cos(hairCap.foreheadTheta);
    expect(visible(0, forehead + 0.008)).toBe(hair);
    expect(visible(0, forehead - 0.008)).toBe(scalp);
    expect(visible(Math.PI, head.centerY - head.radius * 0.78)).toBe(scalp);
    for (const side of [-1, 1]) {
      expect(visible((side * Math.PI) / 2, head.centerY)).toBe(ears);
      expect(visible((side * Math.PI) / 2, head.centerY + face.earRadius + 0.002)).toBe(scalp);
      // 射向实际三角面：发片既不能被头模吞进去，也不能只靠悬在后面的色块遮住头皮。
      for (const degrees of [120, 135, 150, 165, 180]) {
        for (const height of [-0.2, 0, 0.16, 0.34]) {
          const ray = sectionRay(
            (side * degrees * Math.PI) / 180,
            head.centerY + height * head.radius,
          );
          const skinHit = ray.intersectObject(scalp, false)[0]!;
          const hairHit = ray.intersectObject(hair, false)[0];
          expect(hairHit, `耳后 ${degrees}°、高度 ${height}`).toBeDefined();
          const gap = skinHit.distance - hairHit!.distance;
          expect(gap).toBeGreaterThan(0);
          expect(gap).toBeLessThan(0.02);
        }
      }
    }
    avatar.dispose();
  });

  it('正脸可见侧扫刘海的两道错落弧线，眉和眼均在发际以外', () => {
    const avatar = new LandAvatar(new Group());
    avatar.root.updateMatrixWorld(true);
    const hair = avatar.root.getObjectByName('player-hair') as Mesh;
    const head = avatar.root.getObjectByName('player-head') as Mesh;
    const { face } = LAND_AVATAR.appearance;
    const edgeAt = (angle: number) => {
      let lo = head.position.y,
        hi = head.position.y + LAND_AVATAR.headRadius / 2;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (sectionRay(angle, mid).intersectObjects([head, hair], false)[0]?.object === hair)
          hi = mid;
        else lo = mid;
      }
      return hi;
    };
    const left = edgeAt(-Math.PI / 7),
      right = edgeAt(Math.PI / 6),
      center = edgeAt(0);
    expect(left).toBeLessThan(right - 0.001);
    expect(center - left).toBeGreaterThan(0.01);
    expect(center - right).toBeGreaterThan(0.004);
    expect(left).toBeGreaterThan(head.position.y + face.browY + face.browHeight / 2);
    for (const [name, y] of [
      ['player-eyes', face.eyeY],
      ['player-brows', face.browY],
    ] as const) {
      const feature = avatar.root.getObjectByName(name) as Mesh;
      for (const side of [-1, 1]) {
        const ray = new Raycaster(
          new Vector3(side * face.eyeSpacing, head.position.y + y, 1),
          new Vector3(0, 0, -1),
        );
        expect(ray.intersectObjects([head, hair, feature], false)[0]?.object).toBe(feature);
      }
    }
    avatar.dispose();
  });

  it('宽领绕过后颈，胸前外襟盖住内襟并延伸到穿着者右侧', () => {
    const avatar = new LandAvatar(new Group());
    const body = avatar.root.getObjectByName('player-body') as Mesh;
    const over = avatar.root.getObjectByName('player-robe-collar-left') as Mesh;
    const under = avatar.root.getObjectByName('player-robe-collar-right') as Mesh;
    for (const [side, panel] of [
      [-1, under],
      [1, over],
    ] as const) {
      const hit = sectionRay(side * Math.PI * 0.9, 1.465).intersectObjects([body, under, over])[0];
      expect(hit?.object).toBe(panel);
      const pos = panel.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 5) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i);
        if (y >= 1.48) continue;
        const skin = sectionRay(Math.atan2(x, z), y).intersectObject(body, false)[0]!;
        const lift = Math.hypot(x, z) - (1 - skin.distance);
        expect(lift).toBeGreaterThan(0);
        expect(lift).toBeLessThan(0.014);
        if (y < 1.18) expect(x).toBeLessThan(-0.095);
      }
    }
    const bounds = new Box3().setFromObject(under, true);
    expect(bounds.min.y - new Box3().setFromObject(over, true).min.y).toBeGreaterThan(0.18);
    const cross = new Raycaster(new Vector3(0, 1.306, 1), new Vector3(0, 0, -1));
    expect(cross.intersectObject(under, false).length).toBeGreaterThan(0);
    expect(cross.intersectObjects([over, under, body], false)[0]?.object).toBe(over);
    const neck = avatar.root.getObjectByName('player-neck') as Mesh;
    avatar.root.updateMatrixWorld(true);
    expect(sectionRay(0, 1.432).intersectObjects([body, under, over, neck], false)[0]?.object).toBe(
      neck,
    );
    avatar.dispose();
  });

  it('空中放手与展臂时袖底仍有横宽，手从上沿露出', () => {
    const avatar = new LandAvatar(new Group());
    const body = avatar.root.getObjectByName('player-body') as Mesh;
    for (const animated of [false, true]) {
      avatar.updateFlightMotion(
        1,
        'glide',
        animated ? LAND_FLIGHT.horizontalSpeed : 0,
        0,
        animated,
      );
      avatar.root.updateMatrixWorld(true);
      for (const side of [-1, 1]) {
        const sleeve = avatar.root.getObjectByName(`player-arm-${side}`) as Mesh;
        const hand = avatar.root.getObjectByName(`player-hand-${side}`) as Mesh;
        const wrist = hand.getWorldPosition(new Vector3());
        const bounds = new Box3().setFromObject(sleeve, true);
        expect(wrist.y - bounds.min.y).toBeGreaterThan(0.35);
        const hem = new Box3();
        const p = new Vector3();
        for (let i = 0; i < sleeve.geometry.getAttribute('position').count; i++) {
          sleeve.localToWorld(sleeve.getVertexPosition(i, p));
          if (p.y < bounds.min.y + 0.035) hem.expandByPoint(p);
        }
        expect(hem.max.x - hem.min.x).toBeGreaterThan(0.13);
        const fromFront = new Raycaster(
          new Vector3(wrist.x, wrist.y - 0.015, 1),
          new Vector3(0, 0, -1),
        );
        expect(fromFront.intersectObjects([sleeve, hand, body], false)[0]?.object).toBe(hand);
      }
    }
    avatar.dispose();
  });

  it('海青双手低叠在腹前，走满一周期、转向和停步时相对躯干都不摆动', () => {
    const avatar = new LandAvatar(new Group());
    const upper = avatar.root.getObjectByName('player-upper-body')!;
    const parts = (name: string) =>
      [-1, 1].map((s) => avatar.root.getObjectByName(`player-${name}-${s}`) as Mesh);
    const hands = parts('hand'),
      sleeves = parts('arm'),
      thumbs = parts('thumb');
    const relative = (mesh: Mesh) => upper.worldToLocal(mesh.getWorldPosition(new Vector3()));
    const start = hands.map(relative);
    for (const p of start) {
      expect(Math.abs(p.x)).toBeLessThan(0.035);
      expect(p.y).toBeGreaterThan(1.04);
      expect(p.y).toBeLessThan(1.15);
      expect(p.z).toBeGreaterThan(0.22);
    }
    expect(Math.abs(start[0]!.y - start[1]!.y)).toBeGreaterThan(0.01);
    expect(start[0]!.distanceTo(start[1]!)).toBeLessThan(0.07);
    // 在腹前检查第一层可见表面：两道袖口中间露出少量手指，不可把手藏没或露成两团拳头。
    const body = avatar.root.getObjectByName('player-body') as Mesh;
    const skin = [...hands, ...thumbs],
      visible = new Box3();
    avatar.root.updateMatrixWorld(true);
    for (let x = -0.13; x <= 0.13; x += 0.008)
      for (let y = 1.01; y <= 1.18; y += 0.008) {
        const ray = new Raycaster(new Vector3(x, y, 1), new Vector3(0, 0, -1));
        const hit = ray.intersectObjects([body, ...sleeves, ...skin], false)[0]!;
        if (skin.includes(hit.object as Mesh)) visible.expandByPoint(hit.point);
      }
    expect(visible.max.x - visible.min.x).toBeGreaterThan(0.012);
    expect(visible.max.x - visible.min.x).toBeLessThan(0.05);
    expect(visible.max.y - visible.min.y).toBeLessThan(0.075);
    const step = LAND_AVATAR.motion.walkCycleDistance / 64;
    for (let i = 0; i < 80; i++) {
      avatar.updateGroundMotion(step / LAND_AVATAR.walkSpeed, i < 64 ? step : 0, true);
      avatar.faceYaw(Math.PI / 2, step / LAND_AVATAR.walkSpeed);
      hands.forEach((hand, j) => expect(relative(hand).distanceTo(start[j]!)).toBeLessThan(1e-6));
    }
    avatar.dispose();
  });

  it('从持手到起飞再收回，掌指的回程绕过袍面', () => {
    const avatar = new LandAvatar(new Group());
    const skin = ['player-hand-1', 'player-thumb-1', 'player-hand--1', 'player-thumb--1'].map(
      (name) => avatar.root.getObjectByName(name) as Mesh,
    );
    const robe = avatar.root.getObjectByName('player-body') as Mesh;
    const start = skin[0]!.getWorldPosition(new Vector3());
    const p = new Vector3(),
      ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1));
    let clearance = Infinity;
    for (const mode of ['takeoff', 'glide', 'landing', 'ground'] as const) {
      for (let i = 0; i < 30; i++) {
        avatar.updateFlightMotion(
          1 / 30,
          mode,
          mode === 'glide' ? LAND_FLIGHT.horizontalSpeed : 0,
          0,
          true,
        );
        avatar.root.updateMatrixWorld(true);
        for (const mesh of skin)
          for (let k = 0; k < mesh.geometry.getAttribute('position').count; k += 5) {
            mesh.localToWorld(mesh.getVertexPosition(k, p));
            ray.ray.origin.set(p.x, p.y, 1);
            const hit = ray.intersectObject(robe, false)[0];
            if (hit) clearance = Math.min(clearance, p.z - hit.point.z);
          }
      }
      if (mode === 'glide') expect(skin[0]!.getWorldPosition(p).x).toBeGreaterThan(0.45);
    }
    expect(Number.isFinite(clearance)).toBe(true);
    expect(clearance).toBeGreaterThan(0);
    expect(skin[0]!.getWorldPosition(p).distanceTo(start)).toBeLessThan(0.001);
    avatar.dispose();
  });

  it('站立时袍身不束腰、长至踝上；身侧和前后纵褶由胸往下加深', () => {
    const avatar = new LandAvatar(new Group());
    const robe = avatar.root.getObjectByName('player-body') as Mesh;
    const { torso, robe: cloth } = LAND_AVATAR.appearance;
    const hem = torso.profile[0]!.y + 0.001;
    const waist = 1.04;
    const hip = LAND_AVATAR.appearance.hip.y;
    const radius = (angle: number, y: number) =>
      1 - sectionRay(angle, y).intersectObject(robe, false)[0]!.distance;
    const side = Math.PI / 2;
    const positions = robe.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++)
      expect(Math.hypot(positions.getX(i), positions.getZ(i))).toBeLessThanOrEqual(
        LAND_AVATAR.bodyRadius,
      );
    expect(radius(side, hem)).toBeGreaterThan(radius(side, hip));
    expect(radius(side, hip)).toBeGreaterThan(radius(side, waist));
    expect(radius(side, hem) - radius(side, waist)).toBeLessThan(0.04);
    expect(hem).toBeLessThan(0.2);
    for (const sign of [-1, 1]) {
      for (const arc of [0.13, 0.4, 0.8]) {
        const angle = sign * Math.PI * arc;
        const depth = (y: number) =>
          (radius(angle - 0.27, y) + radius(angle + 0.27, y)) / 2 - radius(angle, y);
        expect(depth(cloth.foldTopY)).toBeLessThan(0.006);
        expect(depth(hem)).toBeGreaterThan(depth(hip));
        expect(depth(hem)).toBeGreaterThan(0.015);
      }
    }
    avatar.dispose();
  });

  it('裤脚实际包住鞋口，鞋头低于脚背且前掌两角没有突出的底片', () => {
    const avatar = new LandAvatar(new Group());
    avatar.root.updateMatrixWorld(true);
    for (const side of [-1, 1]) {
      const shoe = avatar.root.getObjectByName(`player-boot-${side}`) as Mesh;
      const cuff = avatar.root.getObjectByName(`player-leg-${side}`) as Mesh;
      const bounds = new Box3().setFromObject(shoe, true);
      const ankle = shoe.parent!.getWorldPosition(new Vector3());
      expect(bounds.max.y - new Box3().setFromObject(cuff, true).min.y).toBeGreaterThan(0.02);
      // 两件都随髋刚性转动；在鞋口内 2mm 处验一整圈，包围盒在高度上重叠本身并不代表接合。
      for (let i = 0; i < 16; i++) {
        const ray = sectionRay((i * Math.PI) / 8, bounds.max.y - 0.002);
        ray.ray.origin.x += ankle.x;
        ray.ray.origin.z += ankle.z;
        const collar = ray.intersectObject(shoe, false)[0]!;
        const cloth = ray.intersectObject(cuff, false)[0]!;
        expect(1 - collar.distance).toBeGreaterThan(0.03);
        expect(cloth.distance).toBeLessThan(collar.distance);
      }
      const fromAbove = (x: number, z: number) =>
        new Raycaster(new Vector3(x, bounds.max.y + 0.1, z), new Vector3(0, -1, 0));
      const nearToe = bounds.max.z - 0.018;
      const instep = fromAbove(ankle.x, ankle.z).intersectObject(shoe, false)[0]!.point.y;
      const toe = fromAbove(ankle.x, nearToe).intersectObject(shoe, false)[0]!.point.y;
      expect(instep - toe).toBeGreaterThan(0.04);
      for (const edge of [bounds.min.x + 0.009, bounds.max.x - 0.009])
        expect(fromAbove(edge, nearToe).intersectObject(shoe.parent!, true)).toHaveLength(0);
    }
    avatar.dispose();
  });

  it('全步幅采样时裤腿在袍摆内，鞋在摆下可见', () => {
    const avatar = new LandAvatar(new Group());
    const robe = avatar.root.getObjectByName('player-body') as Mesh;
    const legs = [-1, 1].map((side) => avatar.root.getObjectByName(`player-leg-${side}`) as Mesh);
    const boots = [-1, 1].map((side) => avatar.root.getObjectByName(`player-boot-${side}`) as Mesh);
    const bounds = new Box3();
    const hem = bounds.setFromObject(robe, true).min.y;
    const hip = LAND_AVATAR.appearance.hip.y;
    // 摆边与大腿之间取多层截面；射线跟随呼吸起伏，裤腿则使用对应步相的实际世界矩阵。
    const samples = [hem + 0.001, hem + 0.05, (hem + hip) / 2, hip, hip + 0.08].flatMap((y) =>
      Array.from({ length: 32 }, (_, i) => {
        const ray = sectionRay((i * Math.PI) / 16, y);
        return { ray, y };
      }),
    );
    const distance = LAND_AVATAR.motion.walkCycleDistance / 64;
    avatar.updateGroundMotion(1, LAND_AVATAR.motion.walkCycleDistance, true);
    let minGap = Infinity;
    for (let phase = 0; phase < 64; phase++) {
      avatar.updateGroundMotion(distance / LAND_AVATAR.walkSpeed, distance, true);
      avatar.root.updateMatrixWorld(true);
      const bob = robe.parent!.position.y;
      for (const { ray, y } of samples) {
        ray.ray.origin.y = y + bob;
        const leg = ray.intersectObjects(legs, false)[0];
        if (leg)
          minGap = Math.min(minGap, leg.distance - ray.intersectObject(robe, false)[0]!.distance);
      }
      for (const boot of boots)
        expect(bounds.setFromObject(boot, true).max.y).toBeLessThan(hem + bob);
    }
    expect(Number.isFinite(minGap)).toBe(true);
    expect(minGap).toBeGreaterThan(0);
    avatar.dispose();
  });

  it('按实际行进距离驱动步态，停步回到呼吸站姿，减少动态效果时复位', () => {
    const fineFrames = new LandAvatar(new Group());
    const coarseFrame = new LandAvatar(new Group());
    const pivot = (avatar: LandAvatar, name: string) => avatar.root.getObjectByName(name) as Group;

    for (let frame = 0; frame < 10; frame++) fineFrames.updateGroundMotion(0.02, 0.04, true);
    coarseFrame.updateGroundMotion(0.2, 0.4, true);
    const leftLeg = pivot(fineFrames, 'player-leg-pivot--1');
    const rightLeg = pivot(fineFrames, 'player-leg-pivot-1');
    const leftArm = pivot(fineFrames, 'player-arm-pivot--1');
    const leftLegSwing = leftLeg.rotation.x;
    expect(leftLegSwing).not.toBe(0);
    expect(rightLeg.rotation.x).toBeCloseTo(-leftLegSwing, 6);
    expect(leftArm.rotation.x).toBe(0);
    expect(pivot(coarseFrame, 'player-leg-pivot--1').rotation.x).toBeCloseTo(leftLegSwing, 6);

    fineFrames.updateGroundMotion(1.2, 0, true);
    expect(leftLeg.rotation.x).toBeCloseTo(0, 3);
    expect(pivot(fineFrames, 'player-upper-body').position.y).not.toBe(0);

    fineFrames.updateGroundMotion(0.1, 1, false);
    expect(leftLeg.rotation.x).toBe(0);
    expect(leftArm.rotation.x).toBe(0);
    expect(pivot(fineFrames, 'player-upper-body').position.y).toBe(0);
    fineFrames.dispose();
    coarseFrame.dispose();
  });

  it('完整步态周期内整鞋不穿地且至少一只鞋触地，复位后髋枢轴归位', () => {
    const avatar = new LandAvatar(new Group());
    const shoes = [-1, 1].map((side) => avatar.root.getObjectByName(`player-boot-${side}`) as Mesh);
    const pivots = [
      avatar.root.getObjectByName('player-leg-pivot--1'),
      avatar.root.getObjectByName('player-leg-pivot-1'),
    ] as Group[];
    const bounds = new Box3();
    const phaseSamples = 64;
    let maximumLift = 0;

    for (let frame = 0; frame < phaseSamples; frame++) {
      avatar.updateGroundMotion(0.1, LAND_AVATAR.motion.walkCycleDistance / phaseSamples, true);
      avatar.root.updateMatrixWorld(true);
      let supportingY = Infinity;
      for (let index = 0; index < shoes.length; index++) {
        const lowestY = bounds.setFromObject(shoes[index]!, true).min.y;
        expect(lowestY).toBeGreaterThanOrEqual(-1e-6);
        supportingY = Math.min(supportingY, lowestY);
        maximumLift = Math.max(
          maximumLift,
          pivots[index]!.position.y - LAND_AVATAR.appearance.hip.y,
        );
      }
      expect(supportingY).toBeCloseTo(0, 5);
    }

    expect(maximumLift).toBeLessThan(0.02);
    avatar.updateGroundMotion(0.1, 0, false);
    expect(pivots[0]!.position.y).toBe(LAND_AVATAR.appearance.hip.y);
    expect(pivots[1]!.position.y).toBe(LAND_AVATAR.appearance.hip.y);
    avatar.dispose();
  });

  it('起飞、悬停、滑翔与着陆姿势平滑切换，减少动态效果时复位', () => {
    const avatar = new LandAvatar(new Group());
    const leftArm = avatar.root.getObjectByName('player-arm-pivot--1') as Group;
    const leftLeg = avatar.root.getObjectByName('player-leg-pivot--1') as Group;
    const upperBody = avatar.root.getObjectByName('player-upper-body') as Group;
    const flight = LAND_AVATAR.motion.flight;

    avatar.updateFlightMotion(0.5, 'takeoff', 0, LAND_FLIGHT.verticalSpeed, true);
    expect(Math.abs(leftArm.rotation.z)).toBeCloseTo(flight.takeoffArmSpread, 2);
    expect(upperBody.rotation.x).toBeCloseTo(flight.takeoffBodyPitch, 2);
    avatar.updateFlightMotion(0.5, 'takeoff', 0, LAND_FLIGHT.verticalSpeed, true);
    expect(Math.abs(leftArm.rotation.z)).toBeLessThan(flight.takeoffArmSpread);

    avatar.updateFlightMotion(1, 'glide', 0, 0, true);
    const hoverSpread = Math.abs(leftArm.rotation.z);
    expect(hoverSpread).toBeCloseTo(flight.hoverArmSpread, 3);
    avatar.updateFlightMotion(1, 'glide', LAND_FLIGHT.horizontalSpeed, 0, true);
    const glideSpread = Math.abs(leftArm.rotation.z);
    expect(glideSpread).toBeGreaterThan(hoverSpread);

    avatar.updateFlightMotion(1, 'landing', 0, -LAND_FLIGHT.verticalSpeed, true);
    expect(Math.abs(leftArm.rotation.z)).toBeCloseTo(flight.landingArmSpread, 3);
    expect(leftLeg.rotation.x).toBeCloseTo(flight.landingLegPitch, 3);
    expect(upperBody.position.y).toBeLessThan(0);

    avatar.updateFlightMotion(1, 'ground', 0, 0, true);
    expect(Math.abs(leftArm.rotation.z)).toBeLessThan(0.001);
    avatar.updateFlightMotion(0.1, 'ground', 0, 0, false);
    expect(leftArm.rotation.z).toBe(0);
    expect(leftLeg.rotation.x).toBe(0);
    expect(upperBody.rotation.x).toBe(0);
    expect(upperBody.position.y).toBe(0);
    avatar.dispose();
  });
});

describe('LandCamera 第三人称步行（规范 W3/W4/W5）', () => {
  function fixture(occluder?: Mesh) {
    const parent = new Group();
    const events = new EventBus<AppEventMap>();
    const camera = new PerspectiveCamera();
    const look = { yaw: 0, pitch: 0 };
    let zoom = 0;
    let vertical = 0;
    const input = {
      moveAxis: { x: 0, z: 0 },
      get verticalAxis() {
        return vertical;
      },
      consumeLookDelta: () => look,
      consumeZoomDelta: () => {
        const value = zoom;
        zoom = 0;
        return value;
      },
      consumeFlightToggle: () => false,
      dispose() {},
    };
    const avatar = new LandAvatar(parent);
    const control = new LandCamera({
      camera,
      input,
      events,
      reducedMotion: false,
      avatar,
      occluder: occluder ?? parent,
    });
    const advance = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) control.update(1000 / 60);
    };
    return {
      parent,
      events,
      camera,
      look,
      input,
      avatar,
      control,
      advance,
      setZoom: (v: number) => (zoom = v),
      setVertical: (v: number) => (vertical = v),
    };
  }

  it('进入步行：角色落在入口脚底，相机在角色背后默认臂长处', () => {
    const f = fixture();
    f.control.startWalking(true);
    expect(f.avatar.root.visible).toBe(true);
    const feet = f.avatar.root.position.clone();
    // pitch 默认为 0：相机与注视点同高，水平距离等于臂长。
    const flatAnchor = f.camera.position.clone().setY(feet.y + LAND_AVATAR.camera.lookAtHeight);
    expect(f.camera.position.distanceTo(flatAnchor)).toBeLessThan(1e-3);
    expect(f.camera.position.z - feet.z).toBeCloseTo(LAND_AVATAR.camera.defaultDistance, 3);
    f.control.dispose();
  });

  it('仅第三人称漫游提供区域流姿态，默认第一人称不驱动 cell 调度', () => {
    const f = fixture();
    const firstPerson = new LandCamera({
      camera: new PerspectiveCamera(),
      input: f.input,
      events: f.events,
      reducedMotion: false,
    });
    expect(firstPerson.cellCameraPose).toBeNull();
    firstPerson.dispose();

    expect(f.control.cellCameraPose).toBeNull();
    f.control.startWalking(true);
    const pose = f.control.cellCameraPose!;
    expect(pose).toMatchObject({ x: 0, z: 85, forwardZ: -1 });
    expect(pose.forwardX).toBeCloseTo(0);
    f.control.dispose();
  });

  it('开阔地前进、倒退、急停时人物的屏幕高度保持不变', () => {
    const f = fixture();
    f.control.startWalking(true);
    const height = () => {
      f.camera.updateMatrixWorld();
      const feet = f.avatar.root.position.clone();
      return (
        feet
          .clone()
          .setY(feet.y + LAND_AVATAR.headHeight)
          .project(f.camera).y - feet.project(f.camera).y
      );
    };
    const initial = height();
    const startZ = f.avatar.root.position.z;
    for (const direction of [1, -1, 0]) {
      f.input.moveAxis.z = direction;
      for (let i = 0; i < 24; i++) {
        f.parent.updateMatrixWorld(true);
        f.control.update(1000 / 60);
        expect(height()).toBeCloseTo(initial, 6);
      }
      if (direction === 1) expect(f.avatar.root.position.z).not.toBe(startZ);
    }
    f.control.dispose();
  });

  it('释放第三人称角色时移除场景节点并只释放独占资源一次', () => {
    const parent = new Group();
    const avatar = new LandAvatar(parent);
    const meshes: Mesh[] = [];
    avatar.root.traverse((node) => {
      if (node instanceof Mesh) meshes.push(node);
    });
    const geometries = [...new Set(meshes.map(({ geometry }) => geometry))];
    const materials = [
      ...new Set(
        meshes.flatMap(({ material }) => (Array.isArray(material) ? material : [material])),
      ),
    ];
    const geometryDisposals = geometries.map(() => 0);
    const materialDisposals = materials.map(() => 0);
    geometries.forEach((geometry, index) =>
      geometry.addEventListener(
        'dispose',
        () => (geometryDisposals[index] = geometryDisposals[index]! + 1),
      ),
    );
    materials.forEach((material, index) =>
      material.addEventListener(
        'dispose',
        () => (materialDisposals[index] = materialDisposals[index]! + 1),
      ),
    );

    avatar.dispose();
    avatar.dispose();

    expect(parent.children).not.toContain(avatar.root);
    expect(geometryDisposals.every((count) => count === 1)).toBe(true);
    expect(materialDisposals.every((count) => count === 1)).toBe(true);
  });

  it('步行推进角色并保持背后跟随，角色面向移动方向', () => {
    const f = fixture();
    f.control.startWalking(true);
    const startZ = f.avatar.root.position.z;
    f.input.moveAxis.z = 1;
    f.advance(1);
    f.input.moveAxis.z = 0;
    f.advance(0.5);
    expect(startZ - f.avatar.root.position.z).toBeCloseTo(LAND_AVATAR.walkSpeed, 2);
    // yaw = π 时前进方向为 -z，角色面向 -z 即 yaw ≈ π。
    expect(Math.abs(Math.abs(f.avatar.yaw) - Math.PI)).toBeLessThan(0.05);
    expect(f.camera.position.z).toBeGreaterThan(f.avatar.root.position.z);
    f.control.dispose();
  });

  it('步态随真实位移摆动，松开方向后平滑回到静止', () => {
    const f = fixture();
    f.control.startWalking(true);
    f.input.moveAxis.z = 1;
    f.advance(0.3);
    const leg = f.avatar.root.getObjectByName('player-leg-pivot--1') as Group;
    const movingSwing = Math.abs(leg.rotation.x);
    expect(movingSwing).toBeGreaterThan(0.05);

    f.input.moveAxis.z = 0;
    f.advance(1);
    expect(leg.rotation.x).toBeCloseTo(0, 3);
    expect(f.avatar.root.getObjectByName('player-upper-body')?.position.y).not.toBe(0);
    f.control.dispose();
  });

  it('无遮挡时向内滚动无需重进景点，实际镜头即可缩至下限并再次拉远', () => {
    const f = fixture();
    f.control.startWalking(true);
    const anchor = f.avatar.root.position.clone();
    const cfg = LAND_AVATAR.camera;
    anchor.y += cfg.lookAtHeight;
    for (let i = 0; i < 6; i++) {
      f.setZoom(-1);
      f.advance(1 / 60);
    }
    f.advance(1);
    expect(f.camera.position.distanceTo(anchor)).toBeCloseTo(cfg.minDistance, 3);
    f.setZoom(1);
    f.advance(2);
    expect(f.camera.position.distanceTo(anchor)).toBeCloseTo(cfg.minDistance + cfg.distanceStep, 3);
    f.control.dispose();
  });

  it('滚轮调距被钳制在配置范围内，俯仰被钳制在 [-0.5, 1.15]', () => {
    const f = fixture();
    f.control.startWalking(true);
    f.setZoom(1);
    f.advance(2);
    const anchor = f.avatar.root.position.clone();
    anchor.y += LAND_AVATAR.camera.lookAtHeight;
    const distance = f.camera.position.distanceTo(anchor);
    expect(distance).toBeGreaterThan(LAND_AVATAR.camera.defaultDistance);
    expect(distance).toBeLessThanOrEqual(LAND_AVATAR.camera.maxDistance + 1e-3);

    f.look.pitch = 100;
    f.advance(1);
    f.look.pitch = 0;
    f.advance(1);
    expect(f.camera.position.y - anchor.y).toBeLessThanOrEqual(
      Math.sin(LAND_AVATAR.camera.maxPitch) * LAND_AVATAR.camera.maxDistance + 1e-3,
    );
    f.control.dispose();
  });

  it('遮挡回拉：角色与相机之间的障碍把臂长压到命中距离以内', () => {
    // 在相机方向（+z，yaw=π）距注视点 2.5m 处放一块板。
    const board = new Mesh(new BoxGeometry(2, 2, 0.5));
    const f = fixture(board);
    f.control.startWalking(true);
    const anchor = f.avatar.root.position.clone();
    anchor.y += LAND_AVATAR.camera.lookAtHeight;
    board.position.set(anchor.x, anchor.y, anchor.z + 2.5);
    f.parent.add(board);
    board.updateMatrixWorld(true);
    // 遮挡按模拟时长限频：推进 1s 保证触发射线且位置阻尼充分收敛。
    f.advance(1);
    const distance = f.camera.position.distanceTo(anchor);
    expect(distance).toBeLessThan(2.2);
    expect(distance).toBeGreaterThanOrEqual(0.6);
    f.control.dispose();
  });

  it('退出步行（选景 / 自动游览接管）隐藏角色，相机回到轨道机位', () => {
    const f = fixture();
    f.control.selectView(1, true);
    f.control.startWalking(true);
    expect(f.avatar.root.visible).toBe(true);
    f.control.selectView(2, true);
    expect(f.avatar.root.visible).toBe(false);

    f.control.startWalking(true);
    f.events.emit('land:tour', { enabled: true });
    expect(f.avatar.root.visible).toBe(false);
    f.control.dispose();
    expect(f.events.size).toBe(0);
  });

  it('竖直通道被静态屋顶遮挡时拒绝起飞；开阔处可升至高度带', () => {
    const blocked = fixture();
    blocked.control.startWalking(true);
    const roof = new Mesh(new BoxGeometry(5, 2, 5));
    roof.position.set(0, 20, 85);
    blocked.parent.add(roof);
    roof.updateMatrixWorld(true);
    blocked.events.emit('land:flightToggle', {});
    expect(blocked.control.isFlying).toBe(false);
    expect(blocked.control.isWalking).toBe(true);
    blocked.control.dispose();

    const open = fixture();
    open.control.startWalking(true);
    open.events.emit('land:flightToggle', {});
    expect(open.control.isFlying).toBe(true);
    expect(open.control.isWalking).toBe(false);
    open.advance(1);
    expect(open.avatar.root.position.y).toBeLessThan(LAND_FLIGHT.minAltitude);
    open.advance(14);
    expect(open.avatar.root.position.y).toBeCloseTo(LAND_FLIGHT.minAltitude, 2);
    open.control.dispose();
  });

  it('飞行保持高度/水平边界，垂直控制在最大高度钳制', () => {
    const f = fixture();
    f.control.startWalking(true);
    f.events.emit('land:flightToggle', {});
    f.advance(15);
    f.setVertical(1);
    f.advance(20);
    expect(f.avatar.root.position.y).toBe(LAND_FLIGHT.maxAltitude);

    const maxX = LAND_WORLD.prototype.bounds.maxX - LAND_FLIGHT.worldInset;
    f.avatar.root.position.x = maxX - 0.1;
    f.input.moveAxis.x = 1;
    f.advance(100);
    expect(f.avatar.root.position.x).toBe(maxX);
    f.control.dispose();
  });

  it('飞行爬升与巡航速度按慢速配置执行', () => {
    const f = fixture();
    f.control.startWalking(true);
    f.events.emit('land:flightToggle', {});
    f.advance(15);

    f.setVertical(1);
    f.advance(2);
    const y = f.avatar.root.position.y;
    f.advance(1);
    expect(f.avatar.root.position.y - y).toBeCloseTo(LAND_FLIGHT.verticalSpeed, 1);

    f.setVertical(0);
    f.input.moveAxis.x = 1;
    f.advance(2);
    const x = f.avatar.root.position.x;
    f.advance(1);
    expect(f.avatar.root.position.x - x).toBeCloseTo(LAND_FLIGHT.horizontalSpeed, 1);
    f.control.dispose();
  });

  it('飞行控制器按起飞、悬停和水平巡航切换角色姿势', () => {
    const f = fixture();
    f.control.startWalking(true);
    f.events.emit('land:flightToggle', {});
    f.advance(0.35);
    const arm = f.avatar.root.getObjectByName('player-arm-pivot--1') as Group;
    expect(Math.abs(arm.rotation.z)).toBeCloseTo(LAND_AVATAR.motion.flight.takeoffArmSpread, 1);

    f.advance(2);
    const hoverSpread = Math.abs(arm.rotation.z);
    expect(hoverSpread).toBeCloseTo(LAND_AVATAR.motion.flight.hoverArmSpread, 2);
    f.advance(13);
    f.input.moveAxis.x = 1;
    f.advance(3);
    expect(Math.abs(arm.rotation.z)).toBeGreaterThan(hoverSpread);
    f.control.dispose();
  });

  it('第三人称可沿南侧门户步行进入东区并停在灰盒边界', () => {
    const f = fixture();
    f.control.startWalking(true);
    f.input.moveAxis.x = 1;
    const toEdge = LAND_WORLD.prototype.bounds.maxX - f.avatar.root.position.x;
    f.advance(toEdge / LAND_AVATAR.walkSpeed + 1);
    f.input.moveAxis.x = 0;
    expect(f.avatar.root.position.x).toBeGreaterThan(350);
    expect(f.avatar.root.position.x).toBeLessThan(LAND_WORLD.prototype.bounds.maxX);
    expect(f.avatar.root.position.z).toBeCloseTo(85, 2);
    f.control.dispose();
  });

  it('飞行可在有效步行面安全降落并恢复步行状态', () => {
    const f = fixture();
    const notices: string[] = [];
    f.events.on('land:flightNotice', ({ message }) => notices.push(message));
    f.control.startWalking(true);
    f.events.emit('land:flightToggle', {});
    expect(notices).toEqual(['已起飞：WASD 平移，E/Q 升降，V 请求降落。']);
    f.advance(15);
    expect(f.avatar.root.position.y).toBeCloseTo(LAND_FLIGHT.minAltitude, 2);
    const flightAnchor = f.avatar.root.position.clone();
    flightAnchor.y += LAND_AVATAR.camera.lookAtHeight;
    expect(f.camera.position.distanceTo(flightAnchor)).toBeCloseTo(LAND_FLIGHT.followDistance, 1);

    const canopy = new Mesh(new BoxGeometry(4, 2, 4));
    canopy.position.set(0, 20, 85);
    f.parent.add(canopy);
    f.events.emit('land:flightToggle', {});
    expect(f.control.isFlying).toBe(true);
    expect(notices.at(-1)).toContain('已就近调整');
    f.parent.remove(canopy);

    f.events.emit('land:flightToggle', {});
    expect(notices).toEqual([
      '已起飞：WASD 平移，E/Q 升降，V 请求降落。',
      '正下方不适合落脚，已就近调整到开阔地面，正在平稳降落…',
      '正在平稳降落…',
    ]);
    expect(f.control.isFlying).toBe(true);
    f.advance(0.2);
    const landingArm = f.avatar.root.getObjectByName('player-arm-pivot--1') as Group;
    expect(Math.abs(landingArm.rotation.z)).toBeLessThan(LAND_AVATAR.motion.flight.hoverArmSpread);
    f.advance(15);
    expect(f.control.isFlying).toBe(false);
    expect(f.control.isWalking).toBe(true);
    expect(f.avatar.root.position.y).toBeLessThan(LAND_FLIGHT.minAltitude);
    const walkAnchor = f.avatar.root.position.clone();
    walkAnchor.y += LAND_AVATAR.camera.lookAtHeight;
    expect(f.camera.position.distanceTo(walkAnchor)).toBeCloseTo(
      LAND_AVATAR.camera.defaultDistance,
      1,
    );
    f.control.dispose();
  });

  it('世界边界外没有落点时拒绝降落并保持飞行，不传送角色', () => {
    const f = fixture();
    const notices: string[] = [];
    f.events.on('land:flightNotice', ({ message }) => notices.push(message));
    f.control.startWalking(true);
    f.events.emit('land:flightToggle', {});
    f.advance(15);
    const position = (f.control as unknown as { position: Vector3 }).position;
    position.set(400, LAND_FLIGHT.minAltitude, 400);
    const before = f.avatar.root.position.clone();
    f.events.emit('land:flightToggle', {});
    expect(f.control.isFlying).toBe(true);
    expect(notices.at(-1)).toContain('附近没有安全落点');
    expect(f.avatar.root.position.toArray()).toEqual(before.toArray());
    f.control.dispose();
  });

  it('野外铺装游线之外也能直接降落并恢复步行', () => {
    const f = fixture();
    f.control.startWalking(true);
    f.events.emit('land:flightToggle', {});
    f.advance(15);
    const position = (f.control as unknown as { position: Vector3 }).position;
    // 西北松岭：离开核心铺装与环道，只有自然地形。
    position.set(-260, LAND_FLIGHT.minAltitude, -250);
    f.events.emit('land:flightToggle', {});
    expect(f.control.isFlying).toBe(true);
    f.advance(20);
    expect(f.control.isFlying).toBe(false);
    expect(f.control.isWalking).toBe(true);
    expect(f.avatar.root.position.x).toBeCloseTo(-260, 1);
    expect(f.avatar.root.position.z).toBeCloseTo(-250, 1);
    expect(f.avatar.root.position.y).toBeGreaterThan(0);
    f.control.dispose();
  });

  it('步行和飞行导航事件按 200ms 节流，约每秒最多发布五次', () => {
    const f = fixture();
    let navigationUpdates = 0;
    f.events.on('land:navigation', () => navigationUpdates++);
    f.control.startWalking(true);
    f.advance(1);
    expect(navigationUpdates).toBe(5);
    f.events.emit('land:flightToggle', {});
    navigationUpdates = 0;
    f.advance(1);
    expect(navigationUpdates).toBe(5);
    f.control.dispose();
  });
});
