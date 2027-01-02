import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  MeshStandardMaterial,
  RingGeometry,
} from 'three';
import { LAND_WORLD, RING } from '@/01-shared';
import { Rng } from '@/02-core';
import type { PureLandMaterials } from '@/05-materials';
import type { LandBuilder } from './Builder';

const { scenery, pond, landmark, groundTransition } = LAND_WORLD.prototype.east;
const colors = scenery.palette;

/** 同一世界坐标场覆盖各 cell，不靠重叠贴片，石纹也不会沿地面块的接缝重来。 */
function eastCourtGround(): MeshStandardMaterial {
  const ground = new MeshStandardMaterial({
    color: colors.ground,
    roughness: 0.6,
    metalness: 0.15,
  });
  ground.name = 'east-court-forest-floor';
  const moss = new Color(colors.moss);
  const stone = new Color(colors.paleStone);
  ground.onBeforeCompile = (shader) => {
    shader.uniforms['eastMoss'] = { value: moss };
    shader.uniforms['eastStone'] = { value: stone };
    shader.vertexShader =
      'varying vec2 eastFloorXZ;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\neastFloorXZ = (modelMatrix * vec4(transformed, 1.0)).xz;',
      );
    shader.fragmentShader =
      'varying vec2 eastFloorXZ;\nuniform vec3 eastMoss, eastStone;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec2 p = eastFloorXZ - vec2(${landmark.x.toFixed(1)}, ${landmark.z.toFixed(1)});
         float terrace = 1.0 - smoothstep(0.60, 1.0, length((p + vec2(14.0, 9.0)) / vec2(57.0, 47.0)));
         // 西缘过渡裙边：内院苔石椭圆到外环接界之间原有一片深青平色，
         // 用同一世界坐标苔斑缓推过去，不新增采样或材质变体。
         float apron = 1.0 - smoothstep(0.55, 1.0,
           length((eastFloorXZ - vec2(185.0, 75.0)) / vec2(100.0, 105.0)));
         float groundCover = max(terrace, apron * ${groundTransition.westApronBlend.toFixed(2)});
         float broad = sin(p.x * 0.23 + cos(p.y * 0.21) * 1.6) * cos(p.y * 0.24 + p.x * 0.11);
         float detail = sin(p.x * 0.78 - p.y * 0.22) * sin(p.y * 0.67 + p.x * 0.19);
         float mossMask = smoothstep(-0.58, 0.70, broad + 0.27 * detail);
         float stoneLine = 1.0 - smoothstep(1.5, 6.5, abs(p.y + sin(p.x * 0.17) * 3.4));
         float stoneEnds = 1.0 - smoothstep(10.0, 27.0, abs(p.x));
         diffuseColor.rgb = mix(diffuseColor.rgb, eastMoss, groundCover * (0.17 + 0.62 * mossMask));
         diffuseColor.rgb = mix(diffuseColor.rgb, eastStone,
           groundCover * stoneLine * stoneEnds * (0.12 + 0.30 * smoothstep(0.04, 0.87, detail + broad * 0.34)));
         // 复用九境地表细纹强度，给东院林地补近看细颗粒，不增采样或程序变体。
         float floorGrit = sin(eastFloorXZ.x * 3.7 + eastFloorXZ.y * 2.9) *
           sin(eastFloorXZ.y * 4.3 - eastFloorXZ.x * 1.9);
         diffuseColor.rgb *= 1.0 + floorGrit * ${RING.detail.mediumGrain.toFixed(3)};`,
      );
  };
  ground.customProgramCacheKey = () => 'east-court-forest-floor-v1';
  return ground;
}

/** 水院独享的材质；同一流内各 cell 共享落照权重，不引入灯光或新渲染通道。 */
export function createEastCourtPalette() {
  const matte = (color: number) => new MeshStandardMaterial({ color, roughness: 0.91 });
  const waterDusk = { value: 0 };
  const water = new MeshStandardMaterial({ vertexColors: true, roughness: 0.53 });
  // 在原水面同一通道内着色；静态条纹与对象中心绑定，换机位不沿屏幕滑动。
  water.onBeforeCompile = (shader) => {
    shader.uniforms['eastWaterDusk'] = waterDusk;
    shader.vertexShader =
      'varying vec2 eastWaterUv;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\neastWaterUv = uv;',
      );
    shader.fragmentShader =
      'varying vec2 eastWaterUv;\nuniform float eastWaterDusk;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec2 p = eastWaterUv - 0.5;
         float phase = p.y * 235.0 + sin(p.x * 19.0 + p.y * 35.0) * 1.25;
         float rippleVisibility = 1.0 - smoothstep(0.7, 3.0, fwidth(phase));
         float grain = 0.5 + 0.5 * sin(phase) * rippleVisibility;
         float broken = smoothstep(-0.35, 0.85, cos(p.x * 53.0 + sin(p.y * 27.0) * 1.5));
         // 与九境水面共用涌动幅度，让细丝明暗按大尺度波群缓变；不增采样或 uniform。
         float swell = ${(1 - RING.detail.waterSwell).toFixed(2)} + ${RING.detail.waterSwell.toFixed(2)} * sin(p.x * 9.0 + p.y * 7.0);
         diffuseColor.rgb *= 0.94 + grain * (0.09 + broken * 0.09) * swell;
         float shore = smoothstep(0.365, 0.48, length(p));
         float clusters = smoothstep(0.22, 0.84, sin(p.x * 28.0 - p.y * 37.0));
         float light = shore * clusters * broken * smoothstep(0.78, 1.0, grain);
         diffuseColor.rgb += vec3(0.045, 0.29, 0.24) * light * eastWaterDusk;`,
      );
  };
  water.customProgramCacheKey = () => 'east-court-ripples-v1';
  const materials = {
    water,
    ground: eastCourtGround(),
    rock: matte(colors.rock),
    roof: new MeshStandardMaterial({ color: colors.crown[1], roughness: 0.78, side: DoubleSide }),
    crowns: colors.crown.map(matte),
    leaf: new MeshStandardMaterial({ color: colors.leaf, roughness: 0.84, side: DoubleSide }),
    glow: new MeshStandardMaterial({
      color: colors.leaf,
      roughness: 0.84,
      side: DoubleSide,
      emissive: colors.glow,
      emissiveIntensity: 0,
    }),
    near: matte(colors.nearRidge),
    far: matte(colors.farRidge),
    lamp: new MeshStandardMaterial({
      color: colors.lampShade,
      emissive: colors.lampGlow,
      emissiveIntensity: 0,
      roughness: 0.81,
    }),
  };
  return {
    ...materials,
    setDusk(weight: number) {
      materials.glow.emissiveIntensity = colors.duskGlow * weight;
      materials.lamp.emissiveIntensity = colors.duskLamp * weight;
      waterDusk.value = colors.duskWater * weight;
    },
    dispose() {
      for (const value of Object.values(materials))
        if (Array.isArray(value)) for (const material of value) material.dispose();
        else value.dispose();
    },
  };
}

export type EastCourtPalette = ReturnType<typeof createEastCourtPalette>;

/** 只用顶点色做深浅水和断续浅滩。原圆形水域与采样高度都不变。 */
export function eastCourtWaterGeometry(): BufferGeometry {
  const geometry = new RingGeometry(0, pond.radius, 64, 16);
  const position = geometry.getAttribute('position');
  const values = new Float32Array(position.count * 3);
  const deep = new Color(colors.deepWater);
  const shallow = new Color(colors.shallowWater);
  const bank = new Color(colors.bankWater);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const angle = Math.atan2(y, x);
    const r = Math.hypot(x, y) / pond.radius;
    const coast = (Math.sin(angle * 5 + 0.6) + Math.cos(angle * 9)) * 0.036;
    const shallows = Math.max(0, Math.min(1, (r - 0.57 + coast) * 2.8));
    const ripples = Math.sin(x * 0.9 + Math.sin(y * 0.4)) * Math.cos(y * 0.31);
    color
      .copy(deep)
      .lerp(shallow, shallows)
      .lerp(bank, Math.max(0, (r - 0.91) * 8));
    color.multiplyScalar(1 + ripples * 0.055);
    color.toArray(values, i * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(values, 3));
  return geometry;
}

/** 同一条弯叶脉托住七对渐短的羽片；一簇仍随原有批次绘制。 */
function fernBlade(): BufferGeometry {
  const geometry = new BufferGeometry();
  const vertices: number[] = [];
  const triangles: number[] = [];
  const stem = (t: number): number => Math.sin(t * 2.25) * 0.58;
  for (let i = 0; i < 8; i++) {
    const t = i / 8;
    const y = stem(t);
    const width = 0.26 * Math.sin((0.12 + t * 0.88) * Math.PI);
    for (const side of [-1, 1]) {
      const start = vertices.length / 3;
      vertices.push(
        0,
        y,
        t,
        side * width * 0.54,
        y + 0.07,
        t + 0.12,
        side * width,
        y - 0.03,
        t + 0.16,
        0,
        stem(t + 0.11),
        t + 0.11,
      );
      triangles.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
    const start = vertices.length / 3;
    const nextY = stem((i + 1) / 8);
    vertices.push(-0.013, y, t, 0.013, y, t, -0.009, nextY, t + 0.125, 0.009, nextY, t + 0.125);
    triangles.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

/** 礁石、蕨叶和冠层均立在不提供步行面的水域里，不占桥面和现有游线。 */
export function buildEastCourtBanks(
  builder: LandBuilder,
  materials: PureLandMaterials,
  palette: EastCourtPalette,
  height: number,
): void {
  const rock = new IcosahedronGeometry(1, 0);
  const canopy = new IcosahedronGeometry(1, 1);
  const blade = fernBlade();
  try {
    for (let i = 0; i < scenery.shoreAngles.length; i++) {
      const angle = scenery.shoreAngles[i]!;
      const rng = new Rng(0x45415354 + i);
      for (let j = 0; j < 5; j++) {
        const a = angle + rng.range(-0.08, 0.08);
        const r = rng.range(24.2, 27.5);
        const x = pond.x + Math.cos(a) * r;
        const z = pond.z + Math.sin(a) * r;
        // 离步桥最外缘额外留余量，水岸装饰不能触发相机回拉。
        if (Math.abs(x - pond.bridge.centerX) < pond.bridge.width / 2 + 2.8) continue;
        builder.shape(
          rock,
          palette.rock,
          [x, height + rng.range(0.05, 0.38), z],
          [rng.range(0.85, 1.7), rng.range(0.35, 0.85), rng.range(0.7, 1.5)],
          a,
        );
        for (let leaf = 0; leaf < 5; leaf++) {
          const size = rng.range(0.44, 1.12);
          builder.shape(
            blade,
            j === 1 && leaf < 2 ? palette.glow : palette.leaf,
            [x, height + 0.51, z],
            [size * 1.42, size * 1.31, size * 1.33],
            a + leaf * 1.26,
          );
        }
      }
    }
    for (const { x, z, height: tall, spread } of scenery.trees) {
      const rng = new Rng(0x47524f56 + x);
      builder.shape(rock, palette.rock, [x, height + 0.1, z], [2.5, 0.78, 2.3]);
      builder.rod(
        materials.wood,
        [x, height + 0.2, z],
        [x - 0.75, height + tall * 0.77, z + 0.9],
        0.46,
      );
      for (let i = 0; i < 7; i++) {
        const a = i * 2.39996;
        const dx = Math.cos(a) * spread;
        const dz = Math.sin(a) * spread;
        const y = height + tall * (0.71 + (i % 3) * 0.1);
        builder.rod(
          materials.wood,
          [x - 0.55, height + tall * 0.49, z + 0.6],
          [x + dx * 0.71, y, z + dz * 0.71],
          0.16,
        );
        builder.shape(
          canopy,
          palette.crowns[i % 3]!,
          [x + dx * 0.71, y + 0.83, z + dz * 0.71],
          [spread * 0.48, tall * 0.115, spread * 0.46],
          a,
        );
        // 刻出碎而连续的树冠边：枝梢的两团新叶叠进主冠，不把扇形开口填满。
        for (let tipIndex = 0; tipIndex < 3; tipIndex++) {
          const bearing = a + rng.range(-0.46, 0.55);
          const reach = rng.range(0.83, 1.07);
          const width = rng.range(0.2, 0.34);
          builder.shape(
            canopy,
            palette.crowns[(i + tipIndex + 1) % 3]!,
            [
              x + Math.cos(bearing) * spread * reach,
              y + rng.range(0.5, 1.65),
              z + Math.sin(bearing) * spread * reach,
            ],
            [spread * width, tall * rng.range(0.056, 0.1), spread * width * 0.76],
            bearing,
          );
        }
        if (i % 2 === 0) {
          // 垂枝只在外缘落下，树冠下仍有透到亭檐的空隙。
          const tip: [number, number, number] = [x + dx, y, z + dz];
          builder.rod(materials.wood, [x + dx * 0.63, y + 0.5, z + dz * 0.63], tip, 0.055);
          builder.rod(materials.wood, tip, [tip[0] + 0.28, tip[1] - 2.25, tip[2]], 0.028);
          for (let leaf = 0; leaf < 5; leaf++) {
            const offset = leaf * 0.43;
            builder.shape(
              blade,
              i === 4 && leaf === 3 ? palette.glow : palette.leaf,
              [tip[0] + offset * 0.124, tip[1] - offset, tip[2]],
              [0.89, 0.47, 0.78],
              a + leaf * 0.72,
            );
          }
        }
      }
    }
  } finally {
    rock.dispose();
    canopy.dispose();
    blade.dispose();
  }
}

/**
 * 两层不规则林脊为连续山形，不是独立漂浮岩块。脚部都在东边界之外；
 * 随可见的亭台挂载，走近地标时不依赖身后的池心 cell。
 */
export function eastCourtRidgeGeometry(eastEdge: number, far: boolean): BufferGeometry {
  const positions: number[] = [];
  const triangles: number[] = [];
  const segments = 32;
  for (let column = 0; column <= segments; column++) {
    const z = -129 + (column / segments) * 258 + (far ? 19 : 0);
    let top = 0.8;
    for (const peak of scenery.ridges) {
      const distance = (z - peak.z) / peak.spread;
      top = Math.max(top, peak.height * Math.max(0, 1 - distance * distance));
    }
    top *= (far ? 1.48 : 0.94) * (0.89 + 0.09 * Math.sin(column * 2.1));
    const x = eastEdge + (far ? 70 : 15) + Math.cos(column * 0.69) * 5;
    positions.push(x, -0.6, z, x + 9, top * 0.57, z, x + 23, top, z, x + 43, -0.6, z);
    if (column === 0) continue;
    const start = (column - 1) * 4;
    for (let row = 0; row < 3; row++) {
      const v = start + row;
      triangles.push(v, v + 4, v + 1, v + 1, v + 4, v + 5);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}
