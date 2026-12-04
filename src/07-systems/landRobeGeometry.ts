import { BufferGeometry, Float32BufferAttribute, MathUtils, Vector3 } from 'three';
import { LAND_AVATAR } from '@/01-shared';

const { torso, robe, shoulder, hip } = LAND_AVATAR.appearance;
const hem = torso.profile[0]!.y;
const fullTurn = 2 * Math.PI;
/** 宽袖网格的三个形态与构造时的控制片顺序对应。 */
export const SLEEVE_POSE = Object.freeze({ lifted: 0, gathered: 1, passing: 2 });

/** 各水平环共用顶点，缝合首尾；袖子按从肩到手的次序裁，要反转绕序。 */
function ringIndices(columns: number, rows: number, descending = false): number[] {
  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let col = 0; col < columns; col++) {
      const a = row * columns + col,
        b = row * columns + ((col + 1) % columns);
      const c = a + columns,
        d = b + columns;
      if (descending) indices.push(a, c, b, c, d, b);
      else indices.push(a, b, c, c, b, d);
    }
  }
  return indices;
}

function clothSurface(points: number[], indices: number[], poses: number[][] = []): BufferGeometry {
  const surface = new BufferGeometry();
  surface.setAttribute('position', new Float32BufferAttribute(points, 3));
  surface.setIndex(indices);
  surface.computeVertexNormals();
  // 只在裁制时求各端点姿态及其法线。远端角色可共享整个网格，各自混合自己的权重。
  for (const pose of poses) {
    const end = new BufferGeometry();
    end.setAttribute('position', new Float32BufferAttribute(pose, 3));
    end.setIndex(surface.index);
    end.computeVertexNormals();
    (surface.morphAttributes.position ??= []).push(end.getAttribute('position'));
    (surface.morphAttributes.normal ??= []).push(end.getAttribute('normal'));
    end.dispose();
  }
  return surface;
}

/** 半圈从衣身前中线到后中线；把余布收到几道圆钝褶谷里，越接近胸口越浅。 */
function foldInsetAt(arc: number, y: number): number {
  const fullness = MathUtils.clamp((robe.foldTopY - y) / (robe.foldTopY - hem), 0, 1);
  let inset = 0;
  for (const fold of robe.folds) {
    const distance = Math.abs(Math.abs(arc) - fold.arc) / fold.halfArc;
    if (distance < 1) inset += (fullness * fold.inset * (1 + Math.cos(Math.PI * distance))) / 2;
  }
  return inset;
}

function clothPoint(arc: number, y: number, width: number, depth: number): Vector3 {
  const angle = arc * Math.PI;
  // 只放低颈前几圈的前中点：实际领口从颈侧落成小 V，露出里面的颈部。
  const atNeck = Math.max(
    0,
    (y - robe.necklineStartY) / (torso.profile.at(-1)!.y - robe.necklineStartY),
  );
  const opening = Math.max(0, 1 - 2 * Math.abs(arc));
  return new Vector3(
    width * Math.sin(angle),
    y - robe.necklineDip * atNeck * opening,
    depth * Math.cos(angle),
  );
}

/** 踝上长袍的中性裁片与左右迈步各一片放量。只有当前迈出的腿前侧、对侧腿后侧推开布。 */
export function createLandRobeGeometry(): BufferGeometry {
  const points: number[] = [];
  const tones: number[] = [];
  const deepestFold = Math.max(...robe.folds.map((fold) => fold.inset));
  const steps: [number[], number[]] = [[], []];
  for (const { y, width, depth } of torso.profile) {
    const belowHip = Math.max(0, (hip.y - y) / (hip.y - hem));
    for (let col = 0; col < robe.columns; col++) {
      const arc = ((col < robe.columns / 2 ? col : col - robe.columns) * 2) / robe.columns;
      const inset = foldInsetAt(arc, y);
      const point = clothPoint(arc, y, width - inset, depth - inset);
      // 同色布在深褶内略遮光；背光机位也能读出垂褶，不在衣面画条纹。
      const tone = 1 - (robe.foldShade * inset) / deepestFold;
      tones.push(tone, tone, tone);
      points.push(point.x, point.y, point.z);
      const x = Math.sin(arc * Math.PI),
        z = Math.cos(arc * Math.PI);
      for (const index of [0, 1] as const) {
        const gait = index === 0 ? 1 : -1;
        // 以半片宽度交接两个方向，跨过前后中线时不出现一条折断的竖缝。
        const side = MathUtils.clamp(0.5 - 2 * gait * x * Math.sign(z), 0, 1);
        steps[index].push(point.x, point.y, point.z + robe.stepRoom * belowHip * z * side);
      }
    }
  }
  const surface = clothSurface(points, ringIndices(robe.columns, torso.profile.length), steps);
  surface.setAttribute('color', new Float32BufferAttribute(tones, 3));
  return surface;
}

function collarPoint(shell: BufferGeometry, arc: number, y: number, lift: number): Vector3 {
  const rows = torso.profile;
  let i = 1;
  while (i < rows.length - 1 && y > rows[i]!.y) i++;
  const low = rows[i - 1]!,
    high = rows[i]!;
  const v = (y - low.y) / (high.y - low.y);
  const column = ((arc < 0 ? arc + 2 : arc) * robe.columns) / 2;
  const col = Math.floor(column),
    u = column - col;
  const a = (i - 1) * robe.columns + col,
    b = (i - 1) * robe.columns + ((col + 1) % robe.columns);
  const c = a + robe.columns,
    d = b + robe.columns;
  // 在原裁片的同一对三角面上取重心坐标，前领开 V 后尤其不能投射到理想圆筒。
  const coords = shell.getAttribute('position');
  const vertex = (n: number) => new Vector3().fromBufferAttribute(coords, n);
  const p =
    u + v <= 1
      ? vertex(a)
          .multiplyScalar(1 - u - v)
          .addScaledVector(vertex(b), u)
          .addScaledVector(vertex(c), v)
      : vertex(d)
          .multiplyScalar(u + v - 1)
          .addScaledVector(vertex(b), 1 - v)
          .addScaledVector(vertex(c), 1 - u);
  const outward = 1 + lift / Math.hypot(p.x, p.z);
  p.x *= outward;
  p.z *= outward;
  return p;
}

/** 从后颈翻到胸前；内襟止在交叠下面，外襟沿穿着者的右胸包到身侧。 */
export function createLandCollarGeometry(shell: BufferGeometry, over: boolean): BufferGeometry {
  const tail = over ? robe.collarOverEnd : [robe.collarUnderEnd];
  const stations = [...robe.collarTurn, ...tail];
  const divisions = robe.collarDivisions;
  const points: number[] = [],
    indices: number[] = [];
  const lastRow = (stations.length - 1) * divisions;
  for (let row = 0; row <= lastRow; row++) {
    const i = Math.min(stations.length - 2, Math.floor(row / divisions));
    const a = stations[i]!,
      b = stations[i + 1]!,
      t = row / divisions - i;
    for (let col = 0; col <= divisions; col++) {
      const v = col / divisions;
      const arc =
        MathUtils.lerp(
          MathUtils.lerp(a.innerArc, b.innerArc, t),
          MathUtils.lerp(a.outerArc, b.outerArc, t),
          v,
        ) * (over ? 1 : -1);
      const y = MathUtils.lerp(
        MathUtils.lerp(a.innerY, b.innerY, t),
        MathUtils.lerp(a.outerY, b.outerY, t),
        v,
      );
      // 中间微隆，折边贴身；两半在后颈共边，到前胸才叠高外襟。
      const lift =
        robe.collarLift +
        robe.collarRoll * Math.sin(v * Math.PI) +
        (over ? robe.overlapLift * Math.min(1, 2 * (1 - Math.abs(arc))) : 0);
      const p = collarPoint(shell, arc, y, lift);
      points.push(p.x, p.y, p.z);
      if (row === lastRow || col === divisions) continue;
      const n = row * (divisions + 1) + col,
        next = n + divisions + 1;
      if (over) indices.push(n, next, n + 1, n + 1, next, next + 1);
      else indices.push(n, n + 1, next, n + 1, next + 1, next);
    }
  }
  return clothSurface(points, indices);
}

/** 腕位开口、后片深垂的宽袖，另一侧由 Mesh 镜像；展臂终态仍让自由布长朝地面悬垂。 */
export function createLandSleeveGeometry(): BufferGeometry {
  const points: number[] = [],
    lifted: number[] = [],
    gathered: number[] = [],
    passing: number[] = [],
    tones: number[] = [];
  const spread = LAND_AVATAR.motion.flight.glideArmSpread;
  const profile = shoulder.sleeveProfile,
    maxDrop = Math.max(...profile.map((ring) => ring.drop));
  for (const [row, ring] of profile.entries()) {
    for (let col = 0; col < shoulder.sleeveColumns; col++) {
      const angle = (fullTurn * col) / shoulder.sleeveColumns;
      const front = Math.cos(angle);
      // 腕前近乎齐口，背腕半圈有一段完整的袖底；不能把整幅布收成一个尖端。
      const fall = MathUtils.smoothstep((1 - front) / 2, 0, shoulder.fullDropAt);
      const drop = ring.drop * fall;
      const crease = (ring.drop / maxDrop) * ((1 - Math.cos(3 * angle)) / 2) ** 2;
      const pleat = shoulder.foldInset * crease;
      const across = (ring.width - pleat) * Math.sin(angle),
        x = ring.x + across;
      const z = ring.z + (ring.depth - pleat) * front;
      points.push(x, ring.y - drop, z);
      const tone =
        row === profile.length - 1 ? shoulder.facingShade : 1 - shoulder.foldShade * crease;
      tones.push(tone, tone, tone);
      // 抵消肩关节对下垂布长的侧向旋转，袖口上沿仍完整跟腕。无需逐帧模拟布料。
      // 同时放平袖底横边：手臂抬起时，袖底不是指向地面的一个尖角。
      const hanging = drop + shoulder.cuffLeveling * (drop / maxDrop) * across * Math.sin(spread);
      lifted.push(x - hanging * Math.sin(spread), ring.y - hanging * Math.cos(spread), z);
      const hold = ring.gathered;
      if (hold === null) {
        gathered.push(x, ring.y - drop, z);
        passing.push(x, ring.y - drop, z);
      } else {
        // 屈肘后截面朝向腹前；袖口的宽边随前臂转，余下的布长仍沿重力落向两侧。
        // 腕下松布在肘和袖口之间弯出一道横褶，到袖口上沿与袖底消退。
        const fold =
          shoulder.gatheredFold *
          Math.sin(Math.PI * fall) *
          Math.sin(fullTurn * fall - hold.turn) *
          Math.sin(hold.bend);
        const a = (hold.width - pleat + fold) * Math.sin(angle);
        const b = (hold.depth - pleat) * front;
        const sin = Math.sin(hold.turn),
          cos = Math.cos(hold.turn);
        const horizontal = b * Math.cos(hold.bend);
        const reach = MathUtils.clamp(
          -hold.x / (shoulder.x - LAND_AVATAR.appearance.hand.gathered.x),
          0,
          1,
        );
        // 肘下余布贴着身侧回落，只有靠近中线的袖口下端向外分开，避免两袖下摆比肘更鼓。
        const sweep = MathUtils.lerp(
          -shoulder.gatheredElbowTuck,
          shoulder.gatheredFallOut,
          reach * reach,
        );
        const gx = hold.x + a * cos - horizontal * sin + drop * fall * sweep;
        const gy =
          hold.y +
          b * Math.sin(hold.bend) -
          drop * (1 - shoulder.gatheredHemRound * Math.sin(angle) ** 2);
        const gz = hold.z + a * sin + horizontal * cos;
        gathered.push(gx, gy, gz);
        // 二次曲线的中间控制片：袖根留在肩上，越靠腕越随手向前绕，避免落地收手时切穿腹部。
        passing.push(
          (x + gx) / 2,
          (ring.y - drop + gy) / 2,
          (z + gz) / 2 + 2 * LAND_AVATAR.appearance.hand.gathered.openingRoom * Math.sin(hold.bend),
        );
      }
    }
  }
  const surface = clothSurface(points, ringIndices(shoulder.sleeveColumns, profile.length, true), [
    lifted,
    gathered,
    passing,
  ]);
  surface.setAttribute('color', new Float32BufferAttribute(tones, 3));
  return surface;
}
