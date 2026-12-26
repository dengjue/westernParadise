import { DoubleSide, Group, MeshLambertMaterial, Vector2 } from 'three';
import type { Mesh, Texture } from 'three';
import { LAND_WORLD, RING } from '@/01-shared';
import { resolveLandRegion, resolveLandRegionSeed, ringDistance, ringHeight, Rng } from '@/02-core';
import type { LandCellCameraPose } from '@/02-core';
import { RingBatch } from './RingBatch';
import { approaches, bankDistance, groundY, horizon, landscape } from './RingLandscape';
import { landmarks } from './RingLandmarks';
import { spray } from './RingFlora';

const { colors: c, half, span, coast } = RING;

/**
 * 九境共用近景材质。地形插值和独立物件分开着色；仅高档地表采一次线性图集。
 */
export function ringMaterial(
  time: { value: number },
  wet: { value: number },
  options: {
    far?: boolean;
    low?: boolean;
    atlas?: Texture | null;
    leaf?: Texture | null;
    feet?: Vector2;
  } = {},
): MeshLambertMaterial {
  const { far = false, low = false, atlas = null } = options;
  const { surface: s, detail: d } = RING;
  const groundAtlas = low || far ? null : atlas;
  const leaf = far ? null : options.leaf;
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  material.defines = {
    ...material.defines,
    ...(far ? { RING_FAR: '' } : {}),
    ...(low ? { RING_LOW: '' } : {}),
    ...(groundAtlas ? { RING_ATLAS: '' } : {}),
    ...(leaf ? { RING_BRUSH: '' } : {}),
  };
  material.customProgramCacheKey = () =>
    `nine-gardens-${far ? 'far' : 'near'}-${low ? 'low' : 'full'}${groundAtlas ? '-atlas' : ''}${leaf ? '-brush' : ''}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms['gardenTime'] = time;
    shader.uniforms['gardenRain'] = wet;
    shader.uniforms['gardenFeet'] = { value: options.feet ?? new Vector2(span * 2, span * 2) };
    if (groundAtlas) shader.uniforms['groundAtlas'] = { value: groundAtlas };
    if (leaf) shader.uniforms['groveMask'] = { value: leaf };
    const common =
      'uniform float gardenTime, gardenRain; varying vec3 gardenPos; varying float gardenKind;' +
      ' varying float gardenMottle; varying float gardenFine; varying float gardenDapple;\n';
    // 高频细节在顶点阶段算一次再插值，避免每个像素重复三角函数；
    // 地形顶点远少于像素，这是保持“免费细节”的关键。
    // uniform 必须声明在 main 之外，放在 color_fragment 替换块内会导致编译失败。
    const fragmentCommon =
      common +
      'uniform vec2 gardenFeet;\n' +
      (groundAtlas ? 'uniform sampler2D groundAtlas;\n' : '') +
      (leaf ? 'uniform sampler2D groveMask;\n' : '');
    shader.vertexShader =
      common +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      // 风只沿 X 平移，切线斜率由位移的偏导给出；用雅可比逆转置修正法线，
      // 让草叶和竹叶受光方向跟随实际摆动，而不是停留在静止时的朝向。
      // 负的 uv.x 只用于近林笔刷。沿用原 UV 与插值槽，无需全图多传一份属性。
      float gardenWind=uv.x<0. ? ${RING.brush.wind} * (uv.y<=${1 - RING.brush.size / RING.brush.height} ? -uv.x-1. : .78) : uv.x;
      float gardenShear=gardenWind*cos(gardenTime*1.45+position.x*.37+position.z*.16);
      float gardenSlopeX=gardenShear*.37, gardenSlopeZ=gardenShear*.16;
      objectNormal=normalize(vec3(
        objectNormal.x/(1.0+gardenSlopeX),
        objectNormal.y,
        objectNormal.z-objectNormal.x*gardenSlopeZ/(1.0+gardenSlopeX)
      ));
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      gardenPos=position;
      gardenKind=uv.y;
      gardenDapple=0.;
      if(uv.x<0.){
        gardenKind=${s.spray}.0;
        gardenMottle=-uv.x-1.;
        gardenFine=uv.y;
      }else{
        gardenMottle=sin(position.x*.23+sin(position.z*.19)*1.7)*.5+.5;
        gardenFine=sin(position.x*2.9+sin(position.z*2.3+gardenTime*.05)*1.3)*.5+.5;
        // 只有地形需要林隙明暗，叶片、山脊和建筑跳过五次正弦。
        if(abs(uv.y)<=1.){
          gardenDapple=sin(position.x*1.7+sin(position.z*2.))*.4+
            sin(position.z*.85+sin(position.x*1.15))*.4+
            sin(position.x*4.+position.z*3.)*.2;
        }
      }
      transformed.x+=gardenWind*sin(gardenTime*1.45+position.x*.37+position.z*.16);
    `,
        );
    shader.fragmentShader =
      fragmentCommon +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
#ifdef RING_BRUSH
        // 交叉叶片代表同一团花叶，用一致的朝天漫射代替相交平面各自的阴阳面；
        // 只匹配簇叶编码，避免树皮等更高编号被一并压平。
        if(abs(gardenKind-${s.spray}.0)<.5) normal=viewMatrix[1].xyz;
#endif`,
        )
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 gardenXZ=gardenPos.xz;
      // 独立物件的三个顶点编码相同；用以编码为中心的区间，不能拼接 ".5"。
#ifdef RING_BRUSH
      if(abs(gardenKind-${s.spray}.0)<.5){
        float ink=1.-texture2D(groveMask,vec2(gardenMottle,gardenFine)).a;
        if(ink<${RING.brush.coverage}) discard;
        // 近林 spray 复用冠层斑驳强度与已有 gardenFine/gardenMottle 插值，
        // 给花簇/竹梢加一层纵横向低对比明暗，交叠卡片更易分出层次；
        // 不新增采样或 varying，系数克制以免压过交叉叶片本身的明暗面。
        diffuseColor.rgb*=(.4+ink*1.16)*(1.+(gardenFine-.5)*${(d.canopyMottle * 0.5).toFixed(3)}*2.)*(1.+(gardenMottle-.5)*.10);
      }else
#endif
      if(abs(gardenKind-${s.water}.0)<.5){
        // 纵向亮丝只作轻微摆动，沿不同流线错开水沫，避免整片等距的菱格。
        float thread=sin(gardenPos.x*24.+gardenPos.y*.46+gardenPos.z*1.7);
        float silk=sin(gardenPos.y*1.8+gardenTime*6.+thread*.55+gardenPos.x*2.1);
#ifndef RING_LOW
        // 低频涌动让细丝随波群明暗缓变，不另采样、不新增 varying。
        float swell=${(1 - RING.detail.waterSwell).toFixed(2)}+${RING.detail.waterSwell.toFixed(2)}*
          sin(gardenPos.x*.31+gardenPos.z*.27+gardenTime*.4);
        diffuseColor.rgb*=1.08+(.096*thread+.12*silk)*swell;
#else
        diffuseColor.rgb*=1.08+.096*thread+.12*silk;
#endif
        // 复用顶点世界坐标插值加一层宽幅明暗起伏，大片静水不再一片均匀。
        diffuseColor.rgb*=1.+(gardenMottle-.5)*.10;
      }else if(abs(gardenKind-${s.canopy}.0)<.5){
        diffuseColor.rgb*=1.+(gardenFine-.5)*${d.canopyMottle.toFixed(3)}*2.;
      }else if(abs(gardenKind-${s.rock}.0)<.5){
        // 岩层横纹与近瀑湿痕共用顶点插值，只在岩石表面多一次 fract。
        float strata=abs(fract(gardenPos.y*.31+gardenMottle*.2)-.5);
        float wet=1.-smoothstep(0.,26.,length(gardenXZ-vec2(${RING.falls.x}.0,${RING.falls.z}.0)));
        diffuseColor.rgb*=(.9+.38*gardenMottle)*(1.-smoothstep(.34,.49,strata)*.19-wet*.1);
#ifndef RING_LOW
        // 近岩细颗粒：两路错相正弦给出石面麻点，不采样、不新增 varying。
        float speckle=sin(gardenPos.x*8.3+gardenPos.z*6.7)*sin(gardenPos.y*9.1-gardenPos.x*2.7);
        diffuseColor.rgb*=1.+speckle*.048;
#endif
      }else if(abs(gardenKind-${s.bark}.0)<.5){
#ifndef RING_LOW
        // 树皮纵纹：沿枝干高度的两路纤维错相，相位取世界坐标使邻枝不重复。
        float fiber=sin(gardenPos.y*11.3+gardenPos.x*3.7+gardenPos.z*2.9)*
          sin(gardenPos.y*4.1-gardenPos.x*6.3+gardenPos.z*1.9);
        float grainWave=.7+.3*sin(gardenPos.y*.9+gardenPos.x*.31-gardenPos.z*.27);
        diffuseColor.rgb*=1.+fiber*${d.barkGrain.toFixed(3)}*grainWave;
#endif
      }else if(abs(gardenKind-${s.blade}.0)<.5){
        diffuseColor.rgb*=.94+.24*gardenFine;
      }else if(gardenKind>=${s.shore - 0.5} && gardenKind<${s.paving + 0.5}){
        float woodland=smoothstep(${half}.0,${half + 25}.0,max(-gardenPos.z,-gardenPos.x));
        float arbor=1.-smoothstep(10.,23.,length(gardenXZ-vec2(${span}.0,${half + 15}.0)));
        float pattern=smoothstep(-.6,.44,gardenDapple+(gardenMottle-.5)*1.3);
        diffuseColor.rgb*=1.-max(woodland,arbor)*pattern*.28;
#ifndef RING_LOW
        // mottle / fine 已由顶点插值得到，这里只剩两次乘加。
        diffuseColor.rgb*=1.-((gardenMottle-.5)*.36+(gardenFine-.5)*.24)*${d.mottle.toFixed(3)};
#endif
#if !defined(RING_ATLAS) && !defined(RING_LOW)
        // 中档无地表图集：用已有世界坐标插值补一层细地纹，石面收敛、草地略显颗粒；
        // 不采样、不新增 varying 或 define，高档仍走图集、低档仍走精简路径。
        float grain=sin(gardenXZ.x*9.7+sin(gardenXZ.y*6.3)*1.4)*
          sin(gardenXZ.y*8.1-gardenXZ.x*5.2);
        diffuseColor.rgb*=1.+grain*${d.mediumGrain.toFixed(3)}*(1.-.6*max(gardenKind,0.));
#endif
#ifndef RING_FAR
        // 在地面原片元上压暗脚下，避免叠透明阴影面。飞行时移出地图。
        vec2 offset=(gardenXZ-gardenFeet)/${RING.footShade.radius};
        float shadow=max(0.,1.-dot(offset,offset));
        diffuseColor.rgb*=1.-shadow*shadow*${RING.footShade.strength};
        if(gardenKind>.05){
          // 用已有的顶点插值扰动砖缝，长缝不再横平竖直；没有新增采样或三角函数。
          vec2 paving=gardenXZ*vec2(.62,1.2)+vec2(gardenDapple,gardenMottle-.5)*.065;
          paving.x+=mod(floor(paving.y),2.)*.5;
          vec2 gap=abs(fract(paving)-.5);
          float edge=max(gap.x,gap.y);
          float grain=fract(sin(dot(floor(paving),vec2(13.51,41.3)))*4182.);
          // 缝宽随地貌起伏；少量石格的角被磨掉，不再整片同样齐整。
          float seam=smoothstep(.466+gardenDapple*.012,.499,edge)*(1.-step(.9,grain)*.45);
          float bevel=smoothstep(.36,.452,edge)*(1.-seam);
          // 缝略压深、倒角略提亮：复用已有缝宽与噪声，增强近看石板的凿边层次。
          diffuseColor.rgb*=1.-gardenKind*(.12*grain+seam*(.27+.22*gardenRain)+.24*gardenRain);
          diffuseColor.rgb*=(1.+(grain-.5)*.1*gardenKind)*(1.+bevel*.075*gardenKind);
          // 少量石板刻回纹：按格哈希稀疏选取，内方框只在砖面中央出现。
          if(grain<.15){
            float frame=smoothstep(.27,.30,edge)*(1.-smoothstep(.37,.40,edge));
            diffuseColor.rgb*=1.-frame*.13*gardenKind;
          }
          // 缝边苔痕跟随世界坐标缓变，不随格重复；雨中略微加深。
          float mossBand=smoothstep(.40,.472,edge);
          float moss=smoothstep(.45,.9,gardenMottle);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.9,.76),
            mossBand*moss*gardenKind*(.5+.3*gardenRain));
          // 雨中石板出现低对比的湿润反光，不是贴一层镜面；相位按世界坐标固定。
          if(gardenRain>0.){
            float sheen=pow(.5+.5*sin(gardenPos.x*6.3+sin(gardenPos.z*1.2)*2.1+gardenPos.z*5.1),16.);
            diffuseColor.rgb+=vec3(.018,.028,.026)*gardenRain*sheen;
          }
          diffuseColor.rgb*=1.-.075*gardenDapple;
        }
#endif
#ifdef RING_ATLAS
        vec4 brush=texture2D(groundAtlas,gardenXZ*${RING.groundAtlas.scale});
        float bank=mix(brush.r,brush.a,max(-gardenKind,0.));
        float stone=mix(brush.b,brush.g,gardenKind);
        diffuseColor.rgb*=1.+(mix(bank,stone,max(gardenKind,0.))-.5)*${RING.groundAtlas.strength};
#endif
      }
    `,
        );
  };
  return material;
}

/** 岸边刻意留出两簇之间的倒影，细茎、宽叶与浅色花穗分三层。 */
function reeds(batch: RingBatch, x0: number, z0: number, rng: Rng): void {
  for (let z = coast.inlet + 4; z < coast.end - 4; z += 0.29) {
    const x = coast.bank + Math.max(0, coast.open - z) ** 2 * 0.025 - Math.sin(z * 0.18) * 1.5;
    if (x < x0 || x >= x0 + LAND_WORLD.cellSize || z < z0 || z >= z0 + LAND_WORLD.cellSize)
      continue;
    const gap = Math.abs(z - coast.windowZ);
    if (gap < coast.opening || (gap > coast.opening * 2 && Math.sin(z * 0.36) < -0.38)) continue;
    // 世界坐标低频簇场把等距苇行聚成疏密不一的苇荡；观水窗附近保留原密度。
    // 跳过整行会少提交叶片与花穗三角形，不增批次或纹理，也不消耗 RNG。
    const { primary, cross, threshold } = RING.reedCluster;
    const clump = Math.sin(z * primary + 0.7) * Math.cos(z * cross - x * 0.09);
    if (gap >= coast.opening * 1.2 && clump < threshold) continue;
    for (let i = 0; i < 4; i++) {
      const px = x + rng.range(-1.7, 1.7),
        pz = z + rng.range(-0.4, 0.4);
      const y = groundY(px, pz, ringDistance(px, pz)) - 0.2;
      if (y < -0.95) continue;
      const top = y + rng.range(1.15, 2.7) * (0.9 + 0.16 * clump);
      const lean = rng.range(0.12, 0.56);
      const bend = rng.range(-0.35, 0.67);
      const blade = (base: number, tip: number, width: number, shift: number, color: number) => {
        const stem = (h: number, w: number) =>
          batch.vertex(
            px + lean * h,
            y + h * (top - y),
            pz + w + h * shift,
            color,
            0.62 + h * 0.38,
            h * RING.brush.wind * 0.78,
            RING.surface.blade,
          );
        batch.quad(
          stem(base, -width),
          stem(base, width),
          stem(tip, width * 0.18),
          stem(tip, -width * 0.18),
        );
      };
      blade(0, 1, 0.017, bend, c.reed);
      blade(0, 0.64, 0.052, -0.64, c.grass);
      blade(0, 0.81, 0.046, 0.44, c.light);
      // 小尺寸竖向点花笔刷代替整齐的三角穗尖。
      spray(batch, px + lean, top + 0.12, pz + bend, 0.085, 0.29, 1.4, -0.24, c.petal, c.plume);
    }
  }
}

/** 一格只生成一次，近处用细叶与穗子补密度；退到外圈后释放全部顶点。 */
function grasses(x0: number, z0: number, rng: Rng, low: boolean): RingBatch {
  const batch = new RingBatch();
  const size = LAND_WORLD.cellSize;
  if (x0 >= half && z0 >= half) reeds(batch, x0, z0, rng);
  for (let i = 0; i < (low ? RING.lowTufts : RING.tuftCount); i++) {
    const x = x0 + rng.next() * size,
      z = z0 + rng.next() * size;
    const d = ringDistance(x, z);
    if (d < RING.width + 0.5) {
      if (x < -half && z > 0 && i % 2 === 0) {
        // 低垂花枝下，路面以数片深浅不一的小花瓣成簇收边。
        for (let j = 0; j < 4; j++) {
          const px = x + 0.23 * j * Math.sin(i + j * 2.4);
          const pz = z + 0.29 * j * Math.cos(i + j * 2.4);
          const y = ringHeight(px, pz) + 0.028;
          batch.triangle(
            batch.vertex(px - 0.072, y, pz, c.petal),
            batch.vertex(px, y, pz + 0.09, c.blossom),
            batch.vertex(px + 0.09, y, pz - 0.05, c.bud),
          );
        }
      }
      continue;
    }
    // 路缘野花：按分区配色，只在离路 1–5 m 的窄带稀疏出现，不侵入可走带。
    if (d >= RING.width + 0.8 && d < RING.width + 5 && i % 4 === 0) {
      const id = resolveLandRegion(x, z)?.id;
      const bloom =
        id === 'north-grove'
          ? c.plume
          : id === 'southwest-garden'
            ? c.blossom
            : id === 'east-water-court'
              ? c.bud
              : id === 'southeast-garden'
                ? c.reed
                : c.light;
      // 世界坐标相位错开路缘野花的倾角与簇高，不消耗 RNG、不改位置与净距。
      const { dim, borderScale, sway } = RING.verge;
      const tilt = Math.sin(x * 0.37 + z * 0.29) * sway;
      const cy = groundY(x, z, d) + 0.16 + tilt * 0.25;
      spray(
        batch,
        x,
        cy,
        z,
        0.62 * borderScale,
        0.39 * borderScale,
        x,
        0.34 + tilt,
        c.grass,
        c.moss,
        false,
        dim,
      );
      spray(
        batch,
        x,
        cy,
        z,
        0.55 * borderScale,
        0.38 * borderScale,
        x + 1.6,
        -0.42 + tilt * 0.8,
        c.light,
        c.moss,
        false,
        dim,
      );
      spray(
        batch,
        x,
        cy + 0.14,
        z,
        0.41 * borderScale,
        0.19 * borderScale,
        x + 0.6,
        0.69 - tilt,
        c.bud,
        bloom,
        false,
        dim,
      );
      continue;
    }
    // 路缘散石：贴近可走带外沿的小块山石，打断草地与石路的直线拼接。
    if (d >= RING.width + 0.9 && d < RING.width + 4 && i % 7 === 0) {
      const sy = groundY(x, z, d) - 0.02;
      const size = 0.32 + (i % 3) * 0.09;
      batch.box(x, sy, z, size, 0.16, size * 0.78, c.rock, RING.surface.rock);
      continue;
    }
    const bank = x > half && z > half ? bankDistance(x, z) : -Infinity;
    // 最近的岸坡由上面的穗丛负责，避免旧草格再插一排长直杆封住观水窗。
    const reed = bank > -12 && bank < -4 && Math.abs(z - coast.windowZ) > coast.opening * 2;
    const y = groundY(x, z, d) - 0.08;
    if (y < -1) continue;
    const h = rng.range(0.5, 1) * (reed ? 2.9 : z > half ? 0.86 : 0.66);
    // 灌丛和细草共用七个生长点。换笔触也不能跳过位置采样，否则后续整格会重排，
    // 连视锥边缘的包围球和绘制数都会跟着变。灌丛用三团叶、四根单面尖草。
    const shrub = !reed && i % 3 === 0;
    for (let j = 0; j < 7; j++) {
      const dx = rng.range(-0.55, 0.55),
        dz = rng.range(-0.5, 0.5);
      const color = reed ? c.reed : j % 2 ? c.grass : c.light;
      const tip = y + h * rng.range(0.56, 1);
      const px = x + dx,
        pz = z + dz;
      if (shrub && j % 3 === 0) {
        const { dim, shrubScale } = RING.verge;
        spray(
          batch,
          px,
          y + h * 0.34,
          pz,
          h * 1.12 * shrubScale,
          h * 0.68 * shrubScale,
          x + j * 0.77,
          0.48 * Math.cos(z + j),
          j === 0 ? c.lichen : c.light,
          c.grass,
          false,
          dim,
        );
        continue;
      }
      // 每片草叶的明暗按世界坐标错开；不消耗 RNG 流，位置种子保持稳定。
      const leafShade = 0.84 + (Math.sin(px * 6.7 + pz * 4.3 + j) * 0.5 + 0.5) * 0.32;
      const left = batch.vertex(px - 0.045, y, pz, color, 0.5 * leafShade, 0, RING.surface.blade);
      const right = batch.vertex(
        px + 0.045,
        y,
        pz + 0.052,
        color,
        0.62 * leafShade,
        0,
        RING.surface.blade,
      );
      const end = batch.vertex(px + dx, tip, pz + dz, color, leafShade, 0.18, RING.surface.blade);
      if (reed) {
        const edge = batch.vertex(
          px + dx + 0.034,
          tip,
          pz + dz,
          color,
          leafShade,
          0.18,
          RING.surface.blade,
        );
        batch.quad(left, right, edge, end);
      } else batch.triangle(left, right, end);
      if (reed && j % 2)
        batch.quad(
          batch.vertex(px + dx - 0.05, tip - 0.08, pz + dz, c.plume, 1, 0.18, RING.surface.blade),
          batch.vertex(px + dx + 0.05, tip - 0.08, pz + dz, c.plume, 1, 0.18, RING.surface.blade),
          batch.vertex(px + dx + 0.23, tip + 0.44, pz + dz, c.plume, 1, 0.27, RING.surface.blade),
          batch.vertex(px + dx + 0.14, tip + 0.46, pz + dz, c.plume, 1, 0.27, RING.surface.blade),
        );
    }
  }
  // 贴地落叶并入同一合并网格，不增加 draw call；只在最近一格出现。
  const fallen = low ? RING.lowFallenLeaves : RING.fallenLeaves;
  for (let i = 0; i < fallen; i++) {
    const lx = x0 + rng.next() * size,
      lz = z0 + rng.next() * size;
    if (ringDistance(lx, lz) < RING.width + 0.5) continue;
    const ly = groundY(lx, lz, ringDistance(lx, lz)) + 0.025;
    const r = 0.12 + rng.next() * 0.14;
    const color = i % 3 === 2 ? c.reed : i % 2 ? c.blossom : c.bud;
    // 每片落瓣取一个方位角后沿长短轴铺开；它是整格 RNG 流的最后一步，
    // 不改变前面草叶/野花/散石的位置与包围球，也不增任何图元。
    const angle = rng.next() * Math.PI * 2;
    const ux = Math.cos(angle) * r,
      uz = Math.sin(angle) * r;
    const vx = -Math.sin(angle) * r * RING.detail.fallenAspect,
      vz = Math.cos(angle) * r * RING.detail.fallenAspect;
    batch.quad(
      batch.vertex(lx - ux, ly, lz - uz, color, 0.7, 0, RING.surface.ground),
      batch.vertex(lx + vx, ly + 0.012, lz + vz, color, 0.9, 0, RING.surface.ground),
      batch.vertex(lx + ux, ly, lz + uz, color, 0.8, 0, RING.surface.ground),
      batch.vertex(lx - vx, ly + 0.012, lz - vz, color, 0.75, 0, RING.surface.ground),
    );
  }
  return batch;
}

/** 逐区让出构建帧；细景按进入/退出双半径驻留，避免停在格边反复创建。 */
export function* createRingSteps(
  parent: Group,
  seed: number,
  low: boolean,
  wet: { value: number },
  atlas: Texture | null = null,
  leaf: Texture | null = null,
) {
  const root = new Group();
  root.name = 'nine-gardens';
  parent.add(root);
  const feet = new Vector2(span * 2, span * 2);
  const time = { value: 0 },
    material = ringMaterial(time, wet, { low, atlas, leaf, feet });
  // 远景保持廉价的 Lambert：分区微染、地貌扰动和树形原型都已烘进顶点色，
  // 不需要逐像素程序化。这样远山铺满屏幕时不额外付出着色成本。
  const distant = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const backdrop = new RingBatch();
  approaches(backdrop);
  horizon(backdrop, new Rng(seed));
  root.add(backdrop.mesh(distant, 'ring-horizon'));
  const accents = new RingBatch();
  landmarks(accents, new Rng(seed));
  root.add(accents.mesh(material, 'ring-landmarks'));
  yield;
  const cells: { x: number; z: number; seed: number; mesh: Mesh | null }[] = [];
  const regions: { x: number; z: number; near: Mesh; far: Mesh }[] = [];
  const size = LAND_WORLD.cellSize;
  for (const region of LAND_WORLD.regions) {
    if (region.id === 'core-court' || region.id === 'east-water-court') continue;
    const localSeed = resolveLandRegionSeed(seed, region.id)!;
    const near = landscape(region, localSeed).mesh(material, region.id);
    const far = landscape(region, localSeed, true).mesh(distant, `${region.id}-distant`);
    // Three 的射线检测不排除 invisible，代理树不能阻挡弹簧臂和着陆。
    far.raycast = () => {};
    near.visible = false;
    root.add(near, far);
    regions.push({ x: region.bounds.minX + half, z: region.bounds.minZ + half, near, far });
    for (let x = region.bounds.minX; x < region.bounds.maxX; x += size)
      for (let z = region.bounds.minZ; z < region.bounds.maxZ; z += size)
        cells.push({ x, z, seed: localSeed ^ ((x + span) * 1024 + z), mesh: null });
    yield;
  }
  let lastX = Infinity,
    lastZ = Infinity;
  return (pose: LandCellCameraPose | null, seconds: number): void => {
    time.value = seconds;
    // 细景每移动两米才重算，脚下接触色必须在此之前逐帧跟随。
    if (pose?.groundedAvatar) feet.set(pose.x, pose.z);
    else feet.set(span * 2, span * 2);
    if (!pose && lastX === Infinity) return;
    if (pose && Math.abs(lastX - pose.x) + Math.abs(lastZ - pose.z) < 2) return;
    // 到分区矩形的最近距离而非中心距离。这样在共用门户上两侧始终有完整近景。
    for (const region of regions) {
      const range = pose
        ? Math.hypot(
            Math.max(0, Math.abs(region.x - pose.x) - half),
            Math.max(0, Math.abs(region.z - pose.z) - half),
          )
        : Infinity;
      region.near.visible = range < (region.near.visible ? RING.detailExit : RING.detailRadius);
      region.far.visible = !region.near.visible;
    }
    let nearest: (typeof cells)[number] | undefined;
    let distance: number = RING.nearRadius;
    for (const cell of cells) {
      const range = pose
        ? Math.hypot(cell.x + size / 2 - pose.x, cell.z + size / 2 - pose.z)
        : Infinity;
      if (range > RING.retireRadius && cell.mesh) {
        cell.mesh.removeFromParent();
        cell.mesh.geometry.dispose();
        cell.mesh = null;
      } else if (!cell.mesh && range < distance) {
        nearest = cell;
        distance = range;
      }
    }
    if (nearest) {
      nearest.mesh = grasses(nearest.x, nearest.z, new Rng(nearest.seed), low).mesh(
        material,
        'ring-grasses',
      );
      root.add(nearest.mesh);
      lastX = Infinity;
    } else {
      lastX = pose?.x ?? Infinity;
      lastZ = pose?.z ?? Infinity;
    }
  };
}
