import { BufferGeometry, Color, Float32BufferAttribute, Mesh } from 'three';
import type { Material } from 'three';
import { RING } from '@/01-shared';

/** 按片区合并带顶点色的静物；uv.x 是受风权重，uv.y 标识石板或流水。 */
export class RingBatch {
  /** 已写入的顶点数，供“只对后加的树/草染色”使用。 */
  get count(): number {
    return this.points.length / 3;
  }

  /** 对指定区间顶点再次乘色：地形已在生成时染色，树木统一在此补染。 */
  tintRange(start: number, tint: readonly [number, number, number]): void {
    for (let index = start; index < this.points.length / 3; index++) {
      this.colors[index * 3]! *= tint[0];
      this.colors[index * 3 + 1]! *= tint[1];
      this.colors[index * 3 + 2]! *= tint[2];
    }
  }

  /**
   * 把树冠或檐下的阴影烘进已有地形顶点。椭圆半径让横门和连廊各自贴合建筑，
   * 只作用于指定顶点区间和地表编码，不创建几何也不增加绘制。
   */
  shadeGround(
    start: number,
    end: number,
    x: number,
    z: number,
    radiusX: number,
    strength: number,
    tint: readonly [number, number, number],
    radiusZ = radiusX,
  ): void {
    for (let index = start; index < end; index++) {
      const surface = this.uv[index * 2 + 1]!;
      if (surface < RING.surface.shore - 0.5 || surface > RING.surface.paving + 0.5) continue;
      const px = this.points[index * 3]!,
        pz = this.points[index * 3 + 2]!;
      // 半径按世界坐标轻微起伏，让冠影与檐下暗部边缘不再是一圈规整椭圆；
      // 近远两档调用同一公式，切档不跳变，也不改顶点或 RNG 流。
      const wobble = 1 + Math.sin(px * 0.23 + pz * 0.31 + x * 0.07) * RING.detail.shadeWobble;
      const nx = (px - x) / (radiusX * wobble);
      const nz = (pz - z) / (radiusZ * wobble);
      const d2 = nx * nx + nz * nz;
      if (d2 >= 1) continue;
      const falloff = (1 - d2) ** 2 * strength;
      this.colors[index * 3]! *= 1 - (1 - tint[0]) * falloff;
      this.colors[index * 3 + 1]! *= 1 - (1 - tint[1]) * falloff;
      this.colors[index * 3 + 2]! *= 1 - (1 - tint[2]) * falloff;
    }
  }

  private readonly points: number[] = [];
  private readonly colors: number[] = [];
  private readonly uv: number[] = [];
  private readonly indices: number[] = [];
  private readonly tint = new Color();
  private readonly blend = new Color();

  vertex(
    x: number,
    y: number,
    z: number,
    color: number | Color,
    shade = 1,
    wind = 0,
    surface: number = RING.surface.solid,
    tint?: readonly [number, number, number],
    blendColor?: number,
    blendWeight = 0,
  ): number {
    const index = this.points.length / 3;
    this.points.push(x, y, z);
    this.tint.set(color).multiplyScalar(shade);
    // 稀疏花斑/岩斑在生成期烘进顶点色，运行时不产生任何额外绘制。
    if (blendColor !== undefined && blendWeight > 0) {
      this.blend.setHex(blendColor);
      this.tint.lerp(this.blend, blendWeight);
    }
    // 分区微染在生成期烘进顶点色，shader 与材质都无需按分区分裂。
    if (tint) {
      this.tint.r *= tint[0];
      this.tint.g *= tint[1];
      this.tint.b *= tint[2];
    }
    this.colors.push(this.tint.r, this.tint.g, this.tint.b);
    this.uv.push(wind, surface);
    return index;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  /**
   * 带下垂边缘的圆扇面：松的针叶盘、杏的花簇盘共用这一个原语。
   * 中心亮、边缘暗，边缘按方位轻微下垂，侧面看有厚度而不是一张纸。
   */
  disc(
    x: number,
    y: number,
    z: number,
    radius: number,
    sides: number,
    centerColor: number,
    edgeColor: number,
    droop = 0.18,
    wind = 0,
    surface: number = RING.surface.solid,
    tint?: readonly [number, number, number],
  ): void {
    // 双层环：中心隆起、内环微降、外环明显下垂，侧面看是有厚度的伞盖而不是薄片。
    const lift = radius * 0.2;
    const center = this.vertex(x, y + lift, z, centerColor, 1.06, wind, surface, tint);
    const inner = this.points.length / 3;
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides;
      this.vertex(
        x + Math.cos(angle) * radius * 0.52,
        y + lift * 0.1 - droop * radius * 0.16,
        z + Math.sin(angle) * radius * 0.52,
        centerColor,
        0.98,
        wind,
        surface,
        tint,
      );
    }
    const outer = this.points.length / 3;
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides;
      // 折皱与明暗按世界坐标错相，避免沿 z 排开的灯顶/潭沫圆盘共用同一褶纹；
      // 仅改已有外环顶点的位置与明暗，环数与索引结构不变。
      const fold =
        0.72 +
        RING.detail.discFold.amplitude *
          Math.sin(angle * 3 + x * 0.3 + z * RING.detail.discFold.cross);
      const shade = 0.76 + 0.08 * Math.sin(angle * 2 + x * 0.7 + z * 0.5);
      this.vertex(
        x + Math.cos(angle) * radius,
        y - droop * radius * fold,
        z + Math.sin(angle) * radius,
        edgeColor,
        shade,
        wind,
        surface,
        tint,
      );
    }
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      this.triangle(center, inner + i, inner + next);
      this.quad(inner + i, outer + i, outer + next, inner + next);
    }
  }

  /** 相邻两圈可错心，复用作斜枝、石柱、树冠与山体。下暗上亮模拟冠下遮蔽。 */
  taper(
    x: number,
    y: number,
    z: number,
    rx: number,
    rz: number,
    h: number,
    top: number,
    color: number,
    sides = 7,
    dx = 0,
    dz = 0,
    wind = 0,
    baseColor = color,
    surface: number = RING.surface.solid,
    tint?: readonly [number, number, number],
  ): void {
    const start = this.points.length / 3;
    // 同一片林子里每棵树略有明暗差；生成期烘一次，运行时不增加任何计算。
    const jitter = Math.sin(x * 7.13 + y * 3.31 + z * 5.77) * 0.5 + 0.5;
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides;
      const vx = rx * Math.cos(angle),
        vz = rz * Math.sin(angle);
      const base = start + 2 * i,
        next = start + 2 * ((i + 1) % sides);
      // 山脚暖雾、顶部冷岭：同一锥体用两种顶点色，避免叠一层半透明面。
      this.vertex(x + vx, y, z + vz, baseColor, 0.56 + jitter * 0.12, 0, surface, tint);
      this.vertex(
        x + dx + vx * top,
        y + h,
        z + dz + vz * top,
        color,
        0.9 + jitter * 0.2,
        wind,
        surface,
        tint,
      );
      this.quad(base, base + 1, next + 1, next);
      if (i > 0 && i < sides - 1)
        this.indices.push(start + 1, next + 1, base + 1, start, base, next);
    }
  }

  box(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: number,
    surface: number = RING.surface.solid,
  ): void {
    const start = this.points.length / 3;
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        for (const top of [0, 1])
          this.vertex(
            x + (side * width) / 2,
            y + top * height,
            z + (end * depth) / 2,
            color,
            0.82 + top * 0.18,
            0,
            surface,
          );
    for (const [a, b, c, d] of [
      [0, 1, 3, 2],
      [4, 6, 7, 5],
      [0, 4, 5, 1],
      [2, 3, 7, 6],
      [1, 5, 7, 3],
      [0, 2, 6, 4],
    ] as const)
      this.quad(start + a, start + b, start + c, start + d);
  }

  mesh(material: Material, name: string): Mesh {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    return mesh;
  }
}
