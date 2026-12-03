import { BufferGeometry, Float32BufferAttribute } from 'three';
import { LAND_AVATAR } from '@/01-shared';

/** 生成一只素面布鞋的闭合网格（鞋中心为原点，+Z 为鞋尖），供两条腿共用。 */
export function createLandShoeGeometry(): BufferGeometry {
  const foot = LAND_AVATAR.appearance.foot;
  const sides = foot.radialSegments;
  const length = foot.depth * foot.soleDepthScale;
  const bottom = -foot.height / 2;
  const rim = bottom + foot.soleThickness;
  const sole = { heel: 0, toe: 1, widthScale: 1 };
  const rings = [
    { ...sole, y: bottom },
    { ...sole, y: rim },
    ...foot.upperProfile.map((row) => ({
      ...row,
      y: rim + row.rise * (foot.height - foot.soleThickness),
    })),
  ];
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const [row, ring] of rings.entries()) {
    for (let i = 0; i < sides; i++) {
      const angle = (i * 2 * Math.PI) / sides;
      const cos = Math.cos(angle);
      const halfWidth =
        (foot.width * ring.widthScale * (1 - foot.heelTaper * Math.max(0, -cos))) / 2;
      const along = ring.heel + ((1 + cos) / 2) * (ring.toe - ring.heel);
      vertices.push(halfWidth * Math.sin(angle), ring.y, (along - 0.5) * length);
      if (row + 1 === rings.length) continue;
      const a = row * sides + i;
      const b = row * sides + ((i + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  // 鞋边和鞋面已共用整圈顶点；只为平底、鞋口端盖分开法线，避免底面像球面一样接光。
  for (const row of [0, rings.length - 1]) {
    const cap = vertices.length / 3;
    vertices.push(...vertices.slice(row * sides * 3, (row + 1) * sides * 3));
    for (let i = 1; i < sides - 1; i++) {
      if (row === 0) indices.push(cap, cap + i + 1, cap + i);
      else indices.push(cap, cap + i, cap + i + 1);
    }
  }
  // 只压暗与地面相接的薄边；摆脚时能读出鞋底厚度，又无需叠放第二片网格。
  const colors: number[] = [];
  for (let i = 1; i < vertices.length; i += 3) {
    const shade = vertices[i]! <= rim ? foot.soleShade : 1;
    colors.push(shade, shade, shade);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
