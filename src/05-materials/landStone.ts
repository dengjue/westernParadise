import { MeshStandardMaterial, NoColorSpace, ShaderChunk } from 'three';
import type { CanvasTexture } from 'three';

/** 世界坐标投影同时驱动色彩、粗糙度和凹凸，防止石缝与光照凹痕错位。 */
export function projectedStone(
  texture: CanvasTexture,
  color: number,
  settings: { roughness: number; metalness: number; bump: number; scale: number; grain: number },
): MeshStandardMaterial {
  const detail = texture.clone();
  detail.colorSpace = NoColorSpace;
  const material = new MeshStandardMaterial({
    color,
    map: texture,
    bumpMap: detail,
    roughnessMap: detail,
    bumpScale: settings.bump,
    roughness: settings.roughness,
    metalness: settings.metalness,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vStoneWorld;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvStoneWorld = (modelMatrix * vec4(position,1.0)).xyz;',
    );
    shader.fragmentShader =
      `
      varying vec3 vStoneWorld;
      vec3 landStoneAxis() {
        return abs(normalize(cross(dFdx(vStoneWorld), dFdy(vStoneWorld))));
      }
      vec2 landSurfaceUv() {
        vec3 axis = landStoneAxis();
        vec2 projected = axis.y > max(axis.x, axis.z) ? vStoneWorld.xz
          : (axis.x > axis.z ? vStoneWorld.zy : vStoneWorld.xy);
        return projected * ${settings.scale.toFixed(4)};
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 仅水平石面叠世界坐标苔斑与细颗粒，打散白石直边的均匀感；
        // 复用 vStoneWorld 与同一组屏幕导数，立面、柱身与墙面不参与。
        if (landStoneAxis().y > 0.7) {
          float moss = sin(vStoneWorld.x*0.31 + sin(vStoneWorld.z*0.23)*1.4) *
            cos(vStoneWorld.z*0.27 - vStoneWorld.x*0.19);
          float speck = sin(vStoneWorld.x*2.7 + vStoneWorld.z*3.1) *
            sin(vStoneWorld.y*1.9 - vStoneWorld.x*1.3);
          diffuseColor.rgb *= 1. - smoothstep(0.15,0.85,moss)*0.085 - (speck*0.5+0.5)*${settings.grain.toFixed(3)};
        }`,
      );
    for (const [chunk, uv] of [
      ['map_fragment', 'vMapUv'],
      ['roughnessmap_fragment', 'vRoughnessMapUv'],
      ['bumpmap_pars_fragment', 'vBumpMapUv'],
    ] as const) {
      shader.fragmentShader = shader.fragmentShader.replace(
        `#include <${chunk}>`,
        ShaderChunk[chunk].replaceAll(uv, 'landSurfaceUv()'),
      );
    }
  };
  // 色/凹凸贴图数量相同的两种石材也必须按投影尺度区分 shader 缓存。
  material.customProgramCacheKey = () => `land-stone-${settings.scale}`;
  return material;
}
