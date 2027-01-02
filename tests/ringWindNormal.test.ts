import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial, NoColorSpace } from 'three';
import { RING } from '@/01-shared';
import { ringMaterial } from '@/06-world/land/RingWorld';
import { createLandGroundAtlas } from '@/05-materials';
import { paintGroveMask } from '@/05-materials/landGroveMask';
import { applyGardenWind, createGardenWind } from '@/05-materials';

interface CompileShader {
  uniforms: Record<string, unknown>;
  vertexShader: string;
  fragmentShader: string;
}

const compile = (material: { onBeforeCompile: (shader: never, renderer: never) => void }) => {
  const shader: CompileShader = {
    uniforms: {},
    vertexShader: '#include <beginnormal_vertex>\n#include <begin_vertex>',
    fragmentShader: 'void main() {\n#include <color_fragment>\n}',
  };
  material.onBeforeCompile(shader as never, null as never);
  return shader;
};

describe('片叶风动时的法线传递', () => {
  it('外环草叶按风位移偏导修正法线，静止顶点不受影响', () => {
    const time = { value: 0 },
      wet = { value: 0 };
    const material = ringMaterial(time, wet);
    const shader = compile(material);
    expect(shader.uniforms['gardenTime']).toBe(time);
    expect(shader.uniforms['gardenRain']).toBe(wet);
    // 法线修正必须写在默认法线变换之前，位移写在 begin_vertex 之后。
    expect(shader.vertexShader.indexOf('objectNormal')).toBeLessThan(
      shader.vertexShader.indexOf('transformed.x'),
    );
    expect(shader.vertexShader).toContain('objectNormal.x/(1.0+gardenSlopeX)');
    expect(shader.vertexShader).toContain('objectNormal.x*gardenSlopeZ/(1.0+gardenSlopeX)');
    expect(shader.vertexShader).toContain('transformed.x+=gardenWind*sin');
    // 高频 mottle 在顶点阶段算好再插值，片元阶段只做乘加。
    expect(shader.vertexShader).toContain('gardenMottle=');
    expect(shader.vertexShader).toContain('gardenFine=');
    expect(shader.fragmentShader).toContain('gardenMottle-.5');
    // 石缝扰动复用已有插值量；岩层只在独立岩石分支里多一次 fract。
    expect(shader.fragmentShader).toContain('vec2(gardenDapple,gardenMottle-.5)*.065');
    expect(shader.fragmentShader).toContain(
      'float strata=abs(fract(gardenPos.y*.31+gardenMottle*.2)-.5)',
    );
    expect(shader.fragmentShader).toContain(
      'float seam=smoothstep(.466+gardenDapple*.012,.499,edge)',
    );
    expect(shader.fragmentShader).toContain('seam*(.27+.22*gardenRain)');
    expect(shader.fragmentShader).toContain('bevel*.075*gardenKind');
    expect(shader.fragmentShader).toContain(`gardenFine-.5)*.24)*${RING.detail.mottle.toFixed(3)}`);
    expect(RING.detail.mottle).toBeGreaterThan(0.4);
    expect(RING.detail.mottle).toBeLessThanOrEqual(0.55);
    expect(shader.fragmentShader).toContain('float speckle=sin(gardenPos.x*8.3');
    expect(RING.footShade.radius).toBeGreaterThanOrEqual(0.9);
    expect(RING.footShade.radius).toBeLessThan(1);
    expect(RING.footShade.strength).toBeGreaterThanOrEqual(0.74);
    expect(RING.footShade.strength).toBeLessThan(0.75);
    expect(shader.fragmentShader).toContain(`gardenFeet)/${RING.footShade.radius}`);
    expect(shader.fragmentShader).toContain('float swell=');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb*=1.+(gardenMottle-.5)*.10;');
    expect(shader.fragmentShader).toContain(`+${RING.detail.waterSwell.toFixed(2)}*`);
    expect(RING.detail.waterSwell).toBeGreaterThanOrEqual(0.35);
    expect(RING.detail.waterSwell).toBeLessThanOrEqual(0.35);
    expect(shader.fragmentShader).toContain('float fiber=sin(gardenPos.y*11.3');
    expect(shader.fragmentShader).toContain('float grainWave=');
    expect(shader.fragmentShader).toContain(`*${RING.detail.barkGrain.toFixed(3)}*grainWave`);
    expect(RING.detail.barkGrain).toBeGreaterThanOrEqual(0.34);
    expect(RING.detail.barkGrain).toBeLessThanOrEqual(0.374);
    // 中档细纹由编译期条件隔离到「无图集且非低档」，不新增 define 或采样。
    expect(shader.fragmentShader).toContain('#if !defined(RING_ATLAS) && !defined(RING_LOW)');
    expect(shader.fragmentShader).toContain('float grain=sin(gardenXZ.x*9.7');
    expect(shader.fragmentShader).toContain(`grain*${RING.detail.mediumGrain.toFixed(3)}`);
    expect(RING.detail.mediumGrain).toBeGreaterThanOrEqual(0.055);
    expect(RING.detail.mediumGrain).toBeLessThanOrEqual(0.055);
    expect(RING.detail.canopyMottle).toBeGreaterThanOrEqual(0.4);
    expect(RING.detail.canopyMottle).toBeLessThanOrEqual(0.4);
    expect(RING.detail.shoreLip).toBeGreaterThanOrEqual(0.2);
    expect(RING.detail.shoreLip).toBeLessThanOrEqual(0.2);
    expect(RING.brush.wind).toBeGreaterThanOrEqual(0.148);
    expect(RING.brush.wind).toBeLessThan(0.15);
    // 朝天法线只匹配簇叶精确区间，树皮等更高编号不得被压平。
    expect(shader.fragmentShader).toContain(`if(abs(gardenKind-${RING.surface.spray}.0)<.5)`);
    // 流水、苇叶、岩石、树冠与树皮不得错用相邻类别的片元逻辑。
    const { water, blade, rock, canopy, bark } = RING.surface;
    for (const code of [water, blade, rock, canopy, bark])
      expect(shader.fragmentShader).toContain(`abs(gardenKind-${code}.0)<.5`);
  });

  it('远景与低画质用编译期开关裁掉高频分支，缓存键彼此独立', () => {
    const base = ringMaterial({ value: 0 }, { value: 0 });
    const low = ringMaterial({ value: 0 }, { value: 0 }, { low: true });
    const far = ringMaterial({ value: 0 }, { value: 0 }, { far: true });
    const keys = [base, low, far].map((m) => m.customProgramCacheKey());
    expect(new Set(keys).size).toBe(3);
    const lowShader = compile(low);
    const lowStart = lowShader.fragmentShader.indexOf('#ifndef RING_LOW');
    expect(lowStart).toBeGreaterThanOrEqual(0);
    expect(lowShader.fragmentShader.indexOf('#endif', lowStart)).toBeGreaterThan(lowStart);
    const farShader = compile(far);
    expect(farShader.fragmentShader).toContain('#ifndef RING_FAR');
    for (const m of [base, low, far]) m.dispose();
  });

  it('树皮纵纹使用集中强度配置且低画质编译期开关关闭', () => {
    const full = ringMaterial({ value: 0 }, { value: 0 });
    const low = ringMaterial({ value: 0 }, { value: 0 }, { low: true });
    const fullShader = compile(full),
      lowShader = compile(low);
    expect(RING.detail.barkGrain).toBe(0.374);
    const expression = `diffuseColor.rgb*=1.+fiber*${RING.detail.barkGrain.toFixed(3)}*grainWave;`;
    expect(fullShader.fragmentShader).toContain(expression);
    const barkExpression = lowShader.fragmentShader.indexOf(expression);
    const lowGuard = lowShader.fragmentShader.lastIndexOf('#ifndef RING_LOW', barkExpression);
    expect(lowGuard).toBeGreaterThanOrEqual(0);
    expect(barkExpression).toBeGreaterThan(lowGuard);
    expect(lowShader.fragmentShader.indexOf('#endif', barkExpression)).toBeGreaterThan(
      barkExpression,
    );
    full.dispose();
    low.dispose();
  });

  it('高画质共享地表图集：一次采样，低档与远景不绑定', () => {
    const atlas = createLandGroundAtlas();
    expect(atlas.colorSpace).toBe(NoColorSpace);
    const pixels = atlas.image.data;
    if (!(pixels instanceof Uint8Array)) throw new Error('地表必须为 8 位纹理');
    expect(pixels.byteLength).toBeLessThanOrEqual(65536);
    // 四路纹样远眺缩小后都应接近中性灰，不能压暗园区底色。
    for (let channel = 0; channel < 4; channel++) {
      const values = pixels.filter((_, i) => i % 4 === channel);
      expect(
        Math.abs(values.reduce((sum, value) => sum + value, 0) / values.length - 128),
      ).toBeLessThan(6);
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(60);
    }
    const full = ringMaterial({ value: 0 }, { value: 0 }, { atlas });
    const shader = compile(full);
    const medium = ringMaterial({ value: 0 }, { value: 0 });
    expect(full.customProgramCacheKey()).not.toEqual(medium.customProgramCacheKey());
    expect(full.defines).toHaveProperty('RING_ATLAS');
    expect(shader.uniforms['groundAtlas']).toEqual({ value: atlas });
    expect(shader.fragmentShader.split('void main')[0]).toContain('uniform sampler2D groundAtlas');
    expect(shader.fragmentShader.match(/texture2D\(groundAtlas/g)).toHaveLength(1);
    expect(RING.groundAtlas.strength).toBeGreaterThanOrEqual(0.54);
    expect(RING.groundAtlas.strength).toBeLessThan(0.55);
    for (const material of [
      medium,
      ringMaterial({ value: 0 }, { value: 0 }, { atlas, low: true }),
      ringMaterial({ value: 0 }, { value: 0 }, { atlas, far: true }),
    ]) {
      expect(material.defines).not.toHaveProperty('RING_ATLAS');
      expect(compile(material).uniforms['groundAtlas']).toBeUndefined();
      material.dispose();
    }
    full.dispose();
    atlas.dispose();
  });

  it('外环共用叶图：保留庭树 RGB，花簇和竹梢都有墨色、空隙和隔离边', () => {
    const { size, height, coverage } = RING.brush;
    const pixels = new Uint8ClampedArray(size * height * 4).fill(255);
    paintGroveMask({
      getImageData: () => ({ data: pixels }),
      putImageData() {},
    } as unknown as CanvasRenderingContext2D);
    expect(coverage).toBeGreaterThanOrEqual(0.22);
    expect(coverage).toBeLessThanOrEqual(0.22);
    const threshold = 255 * (1 - coverage);
    const mask = pixels.filter((_, i) => i % 4 === 3);
    expect(pixels.every((value, i) => i % 4 === 3 || value === 255)).toBe(true);
    for (const area of [mask.subarray(0, size * size), mask.subarray(size * size)]) {
      const covered = area.filter((alpha) => alpha < threshold).length / area.length;
      expect(covered).toBeGreaterThan(0.05);
      expect(covered).toBeLessThan(0.85);
      expect(area.subarray(0, size).every((alpha) => alpha === 255)).toBe(true);
      expect(area.subarray(-size).every((alpha) => alpha === 255)).toBe(true);
    }
  });

  it('近林笔刷分支复用冠层斑驳与 gardenFine 插值，不新增采样或 varying', () => {
    const leaf = createLandGroundAtlas();
    const material = ringMaterial({ value: 0 }, { value: 0 }, { leaf });
    const shader = compile(material);
    expect(shader.fragmentShader).toContain('#ifdef RING_BRUSH');
    expect(shader.fragmentShader).toContain(`if(ink<${RING.brush.coverage}) discard;`);
    expect(shader.fragmentShader).toContain(
      `(.4+ink*1.16)*(1.+(gardenFine-.5)*${(RING.detail.canopyMottle * 0.5).toFixed(3)}*2.)*(1.+(gardenMottle-.5)*.10)`,
    );
    expect(shader.fragmentShader.match(/texture2D\(groveMask/g)).toHaveLength(1);
    material.dispose();
    leaf.dispose();
  });

  it('庭院花叶的风动用同一矩阵旋转法线，不出现光形脱节', () => {
    const material = new MeshStandardMaterial();
    applyGardenWind(material, createGardenWind(false));
    const shader = compile(material);
    expect(shader.vertexShader).toContain('objectNormal = plantRotation * objectNormal;');
    expect(shader.vertexShader).toContain('transformed = plantRotation * transformed;');
    expect(shader.fragmentShader).toContain('if(!gl_FrontFacing) diffuseColor.rgb *= 0.82;');
    material.dispose();
  });
});
