import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { Vector2 } from 'three';
import { LAND_AVATAR } from '@/01-shared';

/** 插值取头部旋转体剖面在给定高度的半径；剖面与发壳共用头部局部坐标。 */
function headRadiusAt(profile: readonly Vector2[], y: number): number {
  for (let i = 1; i < profile.length; i++) {
    const lower = profile[i - 1]!,
      upper = profile[i]!;
    if (y <= upper.y) return lower.x + ((y - lower.y) / (upper.y - lower.y)) * (upper.x - lower.x);
  }
  return profile[profile.length - 1]!.x;
}

/** 从头部剖面生成一片短发；前刘海、耳后和后颈共用一圈连续的发际。 */
export function createLandHairGeometry(headProfile: readonly Vector2[]): BufferGeometry {
  const { head, hairCap: cap } = LAND_AVATAR.appearance;
  const radius = head.radius * cap.radiusScale;
  const frontY = radius * Math.cos(cap.foreheadTheta);
  const columns = cap.rimDrop.length * 2;
  const stride = cap.bands + 1;
  const positions = [0, radius, 0]; // 顶点只留一个，各经线在头顶汇合。
  const indices: number[] = [];
  const skinInradiusScale = Math.cos(Math.PI / head.radialSegments);
  for (let col = 0; col < columns; col++) {
    // 每段取 1/4、3/4 两处后连到下一段，削去控制点的锐角。闭环处的刘海也同样过渡。
    const start = Math.floor(col / 2),
      t = col % 2 === 0 ? 0.25 : 0.75;
    const angle = ((start + t) * 2 * Math.PI) / cap.rimDrop.length;
    const x = Math.sin(angle),
      z = Math.cos(angle); // +Z 朝脸。
    const drop = (1 - t) * cap.rimDrop[start]! + t * cap.rimDrop[(start + 1) % cap.rimDrop.length]!;
    const edgeY = frontY - head.radius * drop;
    const lastTheta = Math.acos((edgeY + cap.edgeTaper) / radius);
    for (let band = 1; band <= cap.bands; band++) {
      const level = band / cap.bands;
      const theta = level * lastTheta;
      const y = radius * Math.cos(theta);
      let r = radius * Math.sin(theta);
      if (y < frontY) {
        const fitted = headRadiusAt(headProfile, y + cap.centerYOffset) + cap.edgeClearance;
        r += (fitted - r) * Math.min(1, (frontY - y) / cap.fitHeight);
      }
      // 顺侧分方向只留一束宽缓的体积变化，头顶和发际处衰减为零。
      r += (cap.sweepFullness * Math.sin(level * Math.PI) * (1 + Math.sin(angle + theta))) / 2;
      positions.push(r * x, y, r * z);
    }
    // 最后几毫米折入头模的内切圆以内，斜后方或仰看时边沿不会悬空或露出内侧。
    const tucked =
      headRadiusAt(headProfile, edgeY + cap.centerYOffset) * skinInradiusScale - cap.edgeClearance;
    positions.push(tucked * x, edgeY, tucked * z);

    const first = 1 + col * stride;
    const next = 1 + ((col + 1) % columns) * stride;
    indices.push(0, first, next);
    for (let row = 0; row < stride - 1; row++) {
      const a = first + row,
        b = next + row;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
