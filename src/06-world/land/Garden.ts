import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import type { Group } from 'three';
import { LAND_ATMOSPHERE, PURE_LAND } from '@/01-shared';
import type { QualityTier } from '@/00-types';
import { createGardenLayoutSteps } from '@/02-core';
import type { createGardenLayout } from '@/02-core';
import { createGardenWind } from '@/05-materials';
import type { PureLandMaterials } from '@/05-materials';
import type { LandBuilder } from './Builder';
import { createGardenTreesSteps } from './GardenTrees';
import { createGardenLotusesSteps } from './GardenLotus';

/** 一批双面翼片共用植物时钟。绕椭圆切向飞行，翼尖交错拍动，避免整群同时折返。 */
function createFlock(root: Group, gardenTime: { value: number }): void {
  const flock = LAND_ATMOSPHERE.flock;
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < flock.count; i++) {
    for (const side of [-1, 1]) {
      const start = vertices.length / 3;
      // 纵坐标暂存队列编号，着色器中恢复高度；翼根前伸形成白鸟的头颈。
      vertices.push(
        0,
        i,
        -0.85,
        side * 0.24,
        i,
        -0.12,
        side * 1.8,
        i,
        0.36,
        side * 0.74,
        i,
        0.44,
        0,
        i,
        0.88,
      );
      indices.push(
        start,
        start + 1,
        start + 4,
        start + 1,
        start + 2,
        start + 3,
        start + 1,
        start + 3,
        start + 4,
      );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({ color: PURE_LAND.palette.leaf, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['gardenTime'] = gardenTime;
    shader.vertexShader =
      'uniform float gardenTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      float lane = position.y - ${(flock.count - 1) / 2}.0;
      float phase = gardenTime * ${flock.speed} + lane * 0.04;
      vec2 radial = vec2(cos(phase), sin(phase));
      vec2 tangent = vec2(-radial.y, radial.x);
      vec3 transformed = vec3(0.);
      transformed.xz = radial * (${flock.radius}.0 + lane * ${flock.spacing}.0 + position.x)
        - tangent * (position.z + abs(lane) * 3.);
      transformed.y = sin(phase * 3. + lane) * 2.
        + abs(position.x) * (.14 + .36 * sin(gardenTime * 3.1 + lane * 1.6));
    `,
      );
  };
  const birds = new Mesh(geometry, material);
  birds.name = 'garden-white-birds';
  birds.position.set(...flock.center);
  // 顶点在 GPU 展开，CPU 的局部包围盒不包含航线。
  birds.frustumCulled = false;
  root.add(birds);
}

function consume<T>(steps: Generator<void, T, void>): T {
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}

/** 创建时生成布局与实例，更新时只改变风时间；布局可供诊断和后续空间分块使用。 */
export function* createGardenSteps(
  root: Group,
  builder: LandBuilder,
  materials: PureLandMaterials,
  seed: number,
  quality: QualityTier,
  reducedMotion: boolean,
  onStage?: (stage: string) => void,
): Generator<
  void,
  {
    layout: ReturnType<typeof createGardenLayout>;
    wind: ReturnType<typeof createGardenWind>;
    update: ReturnType<typeof createGardenWind>['update'];
  },
  void
> {
  onStage?.('garden:layout');
  const layout = yield* createGardenLayoutSteps(seed);
  yield;
  const wind = createGardenWind(reducedMotion);
  onStage?.('garden:trees');
  yield* createGardenTreesSteps(
    root,
    builder,
    materials,
    layout.trees,
    seed,
    quality,
    wind,
    onStage,
  );
  yield* createGardenLotusesSteps(
    root,
    builder,
    materials,
    layout.lotuses,
    seed,
    quality,
    wind,
    onStage,
  );
  onStage?.('garden:birds');
  createFlock(root, wind.uniforms.gardenTime);
  return { layout, wind, update: wind.update };
}

export function createGarden(
  root: Group,
  builder: LandBuilder,
  materials: PureLandMaterials,
  seed: number,
  quality: QualityTier,
  reducedMotion: boolean,
) {
  return consume(createGardenSteps(root, builder, materials, seed, quality, reducedMotion));
}
