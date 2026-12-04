import { Group, Mesh, MeshStandardMaterial } from 'three';
import type { Object3D, Vector3 } from 'three';
import type { MultiplayerPlayer, MultiplayerSnapshot } from '@/00-types';
import { LAND_AVATAR, LAND_FLIGHT, LAND_PEERS, MULTIPLAYER, companionColor } from '@/01-shared';
import { LandAvatar } from './LandAvatar';
import { shortestAngle } from './turn';

interface RemotePlayer {
  readonly model: Group;
  readonly avatar: LandAvatar | undefined;
  readonly origin: Vector3;
  readonly previousPosition: Vector3;
  startYaw: number;
  targetYaw: number;
  yawDelta: number;
  target: MultiplayerPlayer;
  startedAt: number | null;
  lastUpdatedAt: number;
}

/** 只管远端渲染。克隆节点复用本地角色几何与材质，不在离场时释放共享资源。 */
export class CourtyardRemotePlayers {
  private readonly group = new Group();
  private readonly players = new Map<string, RemotePlayer>();
  private readonly coats = new Map<number, MeshStandardMaterial>();

  get count(): number {
    return this.players.size;
  }

  nearbyIds(): string[] {
    return [...this.players.keys()].sort((a, b) => Number(a) - Number(b));
  }

  companion(id: string): MultiplayerPlayer | undefined {
    return this.players.get(id)?.target;
  }

  /** 只扫描当前兴趣范围内的角色，按水平距离选择；同距保留较小编号。 */
  nearestTo(x: number, z: number): MultiplayerPlayer | undefined {
    let nearest: MultiplayerPlayer | undefined;
    let best = Infinity;
    for (const { target } of this.players.values()) {
      const d = (target.x - x) ** 2 + (target.z - z) ** 2;
      if (d < best || (nearest && d === best && Number(target.id) < Number(nearest.id))) {
        best = d;
        nearest = target;
      }
    }
    return nearest;
  }

  /** 对本地分轴小步做扫掠检查，允许从重叠处退出；不改写他人位置。 */
  readonly allowsGroundStep = (
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
  ): boolean => {
    const length2 = dx * dx + dz * dz;
    if (!length2) return true;
    for (const { target, model } of this.players.values()) {
      if (target.flying || Math.abs(target.y - y) >= LAND_PEERS.height) continue;
      // 同时保护网络目标和屏幕当前显示的位置，插值期间也不会主动穿入伙伴。
      if (
        towardsContact(x - target.x, z - target.z, dx, dz, length2) ||
        towardsContact(x - model.position.x, z - model.position.z, dx, dz, length2)
      )
        return false;
    }
    return true;
  };

  constructor(
    parent: Object3D,
    private readonly template: Group,
    private readonly reducedMotion: boolean,
    private readonly roomColors = false,
  ) {
    this.group.name = 'courtyard-remote-players';
    parent.add(this.group);
  }

  apply(snapshot: MultiplayerSnapshot, now: number): void {
    for (const id of snapshot.removed) {
      const remote = this.players.get(id);
      remote?.avatar?.dispose();
      remote?.model.removeFromParent();
      this.players.delete(id);
    }
    for (const target of snapshot.changed) {
      const remote = this.players.get(target.id);
      if (remote) {
        // 从当前可见姿态继续插值，快照到达时间不规则时也不会先跳到上一目标。
        remote.targetYaw = resolveRemoteYaw(remote, target);
        remote.origin.copy(remote.model.position);
        remote.startYaw = remote.model.rotation.y;
        remote.yawDelta = shortestAngle(remote.targetYaw - remote.startYaw);
        if (this.reducedMotion && !!remote.target.flying !== !!target.flying) {
          remote.avatar?.updateFlightMotion(0, target.flying ? 'glide' : 'ground', 0, 0, false);
        }
        remote.target = target;
        remote.startedAt = now;
        if (this.reducedMotion) setPose(remote.model, target, remote.targetYaw);
        continue;
      }
      const model = this.template.clone();
      const avatar = LandAvatar.fromClone(this.group, model);
      if (this.reducedMotion && target.flying) avatar?.updateFlightMotion(0, 'glide', 0, 0, false);
      const body = this.roomColors ? model.getObjectByName('player-body') : null;
      const cloth = body instanceof Mesh ? body.material : undefined;
      let coat: MeshStandardMaterial | undefined;
      if (cloth instanceof MeshStandardMaterial) {
        const { hex } = companionColor(target.id);
        coat = this.coats.get(hex);
        if (!coat) {
          coat = cloth.clone();
          coat.color.setHex(hex);
          this.coats.set(hex, coat);
        }
      }
      model.visible = true;
      model.name = `remote-player-${target.id}`;
      model.traverse((node) => {
        // 同一匹布做的袍身和宽袖共用房间色；领片、鞋和本地模板保持自己的材质。
        if (coat && node instanceof Mesh && node.material === cloth) node.material = coat;
        node.castShadow = false;
        // 其他玩家是视觉节点，不能触发镜头避墙或阻止起飞。
        node.raycast = ignoreRaycast;
      });
      setPose(model, target, target.yaw);
      if (!avatar) this.group.add(model);
      this.players.set(target.id, {
        model,
        avatar,
        origin: model.position.clone(),
        previousPosition: model.position.clone(),
        startYaw: target.yaw,
        targetYaw: target.yaw,
        yawDelta: 0,
        target,
        startedAt: null,
        lastUpdatedAt: now,
      });
    }
  }

  update(now: number): void {
    if (this.reducedMotion) return;
    for (const remote of this.players.values()) {
      const { target, origin, model, startedAt } = remote;
      if (startedAt === null && !remote.avatar) continue;
      const deltaSeconds = Math.max(0, (now - remote.lastUpdatedAt) / 1000);
      remote.lastUpdatedAt = now;
      if (startedAt !== null) {
        const t = Math.min(1, Math.max(0, (now - startedAt) / MULTIPLAYER.tickMs));
        if (t === 1) {
          setPose(model, target, remote.targetYaw);
          remote.startedAt = null;
        } else {
          model.position.set(
            origin.x + (target.x - origin.x) * t,
            origin.y + (target.y - origin.y) * t,
            origin.z + (target.z - origin.z) * t,
          );
          model.rotation.y = remote.startYaw + remote.yawDelta * t;
        }
      }

      if (remote.avatar) {
        const deltaX = model.position.x - remote.previousPosition.x;
        const deltaY = model.position.y - remote.previousPosition.y;
        const deltaZ = model.position.z - remote.previousPosition.z;
        const traveledDistance = Math.hypot(deltaX, deltaZ);
        if (target.flying) {
          // 协议只有 flying 标记；空中姿态由插值位移估算，不为伙伴增加速度消息。
          const verticalSpeed = deltaSeconds > 0 ? deltaY / deltaSeconds : 0;
          const flight = LAND_AVATAR.motion.flight;
          const mode =
            verticalSpeed <= -flight.remotePhaseVerticalSpeed
              ? 'landing'
              : model.position.y < LAND_FLIGHT.minAltitude &&
                  verticalSpeed >= flight.remotePhaseVerticalSpeed
                ? 'takeoff'
                : 'glide';
          remote.avatar.updateGroundMotion(deltaSeconds, 0, false);
          remote.avatar.updateFlightMotion(
            deltaSeconds,
            mode,
            deltaSeconds > 0 ? traveledDistance / deltaSeconds : 0,
            verticalSpeed,
            true,
          );
        } else {
          remote.avatar.updateFlightMotion(deltaSeconds, 'ground', 0, 0, true);
          remote.avatar.updateGroundMotion(deltaSeconds, traveledDistance, true);
        }
      }
      remote.previousPosition.copy(model.position);
    }
  }

  clear(): void {
    for (const remote of this.players.values()) remote.avatar?.dispose();
    this.players.clear();
    this.group.clear();
  }

  dispose(): void {
    this.clear();
    for (const coat of this.coats.values()) coat.dispose();
    this.coats.clear();
    this.group.removeFromParent();
  }
}

function ignoreRaycast(): void {}

/** 步行朝向若与实际位移近乎相反，优先信任位移，避免远端角色倒着走。 */
function resolveRemoteYaw(remote: RemotePlayer, target: MultiplayerPlayer): number {
  if (!remote.avatar || target.flying) return target.yaw;
  const dx = target.x - remote.model.position.x;
  const dz = target.z - remote.model.position.z;
  if (dx * dx + dz * dz < 0.000001) return target.yaw;
  const movementYaw = Math.atan2(dx, dz);
  return Math.abs(shortestAngle(target.yaw - movementYaw)) > (Math.PI * 3) / 4
    ? movementYaw
    : target.yaw;
}

function towardsContact(rx: number, rz: number, dx: number, dz: number, length2: number): boolean {
  const dot = rx * dx + rz * dz;
  if (dot >= 0) return false;
  const t = Math.min(1, -dot / length2);
  return (rx + t * dx) ** 2 + (rz + t * dz) ** 2 < LAND_PEERS.distance ** 2;
}

function setPose(model: Group, { x, y, z }: MultiplayerPlayer, yaw: number): void {
  model.position.set(x, y, z);
  model.rotation.y = yaw;
}
