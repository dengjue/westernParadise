import {
  BackSide,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  PCFSoftShadowMap,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Material, Scene, Texture, WebGLRenderer } from 'three';
import type { QualityTier, TimeOfDayId } from '@/00-types';
import {
  LAND_ATMOSPHERE,
  LAND_GARDEN,
  LAND_LIGHT,
  LAND_LIGHT_QUALITY,
  LAND_TIMES,
  LAND_RENDER,
  PURE_LAND,
  RING,
  skyStarStrength,
} from '@/01-shared';
import { LandLightTransition } from '@/02-core';
import { applyLandAtmosphere, LAND_HAZE_GLSL } from '@/05-materials';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { budgetReflection } from './LandReflection';
import { createLandAtlasEnvironment, createLandEnvironmentSteps } from './LandEnvironment';
import type { LandEnvironmentHandle } from './LandEnvironment';
import type { LandPmremAtlasHandle } from './LandPmremAtlas';

/** 输入已由 Color 转到线性空间，逐通道累加避免逐帧创建临时 Color。 */
function addWeightedColor(target: Color, source: Color, weight: number): void {
  target.r += source.r * weight;
  target.g += source.g * weight;
  target.b += source.b * weight;
}

const SKY_VERTEX = `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = `
  uniform vec3 topColor, horizonColor, hazeColor, sunDirection;
  uniform float cloudTime, starStrength;
  varying vec3 vDirection;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }
  float fbm(vec2 p) {
    float n=0.0, a=0.5;
    for(int i=0;i<5;i++){n+=noise(p)*a;p=p*2.03+vec2(8.4,2.1);a*=0.5;}
    return n;
  }
  void main() {
    vec3 d=normalize(vDirection);
    float h=max(0.0,d.y);
    // 步行时只看到近地平线的窄带，让这段也能读到从杏金到天青的过渡。
    vec3 sky=mix(horizonColor,topColor,pow(smoothstep(0.0,${LAND_ATMOSPHERE.sky.gradientHeight},h),0.46));
    float sunDot=max(0.0,dot(d,sunDirection));
    // 地平线暖光只在太阳方位附近出现；幂次压出方向性，不整圈泛黄。
    float band=pow(1.0-smoothstep(0.0,0.32,abs(d.y)),2.0);
    sky+=vec3(1.0,0.62,0.34)*pow(sunDot,6.0)*band*0.34;
    // 外层柔光加内层日轮，边缘用 smoothstep 避免低精度出现硬方块。
    sky+=vec3(1.0,0.79,0.52)*pow(sunDot,90.0)*0.38;
    sky=mix(sky,vec3(1.0,0.94,0.8),smoothstep(0.99935,0.99975,sunDot)*0.9);
    // 晨昏淡星：只在天空上半部出现，闪烁相位按网格哈希固定，正午强度为零。
    if(starStrength>0.0&&h>0.02){
      vec2 cell=floor(d.xz/(h+0.22)*46.0);
      float star=step(0.9965,hash(cell));
      float twinkle=0.65+0.35*sin(cloudTime*6.0+hash(cell+17.0)*37.0);
      sky+=vec3(0.86,0.92,1.0)*star*twinkle*starStrength*smoothstep(0.02,0.32,h);
    }
    vec2 p=d.xz/(h+0.18)*2.2;
    float clouds=fbm(p+vec2(2.1+cloudTime,0.4+cloudTime*0.23));
    float coverage=smoothstep(0.48,0.67,clouds)*smoothstep(0.01,0.13,h);
    // 云底压暗、云顶提亮，避免原来整片云同色的剪纸感。
    vec3 lit=mix(horizonColor,vec3(1.32,1.2,1.03),smoothstep(0.5,0.78,clouds));
    sky=mix(sky,lit,coverage*${LAND_ATMOSPHERE.sky.cloudStrength.toFixed(4)});
    // 高层薄云只取一次 noise，避免第二次五重 fbm 拖慢全屏着色。
    float wisps=smoothstep(0.6,0.8,noise(p*0.55+vec2(12.0+cloudTime*0.35,4.0)));
    sky=mix(sky,vec3(1.0,0.95,0.88),wisps*smoothstep(0.12,0.5,h)*(1.0-coverage)*0.1);
    sky=mix(hazeColor,sky,smoothstep(-0.015,0.13,d.y));
    // 视线在太阳切平面上的方位决定光束走向。沿仰角采样三层云隙，
    // 近地空气更厚，低太阳高度时雾中散射增强，正午自动收敛。
    vec3 right=normalize(cross(sunDirection,vec3(0.,1.,0.)));
    // 在太阳的切平面上取方位角；直接除以截断的高度差会让仰视时的光束折弯。
    float down=dot(d,cross(sunDirection,right));
    float azimuth=atan(dot(d,right),max(.0001,down));
    float scatter=0.;
    for(int layer=0;layer<3;layer++){
      float gap=noise(vec2(azimuth*14.+cloudTime*12.,float(layer)*.38+2.));
      scatter+=smoothstep(.3,.78,gap)*.333;
    }
    float shaft=pow(sunDot,5.)*smoothstep(.0,.09,h)*(1.-smoothstep(.18,.62,h))
      *(1.-coverage)*scatter*smoothstep(.0,.14,down)*(1.-smoothstep(.58,.88,sunDirection.y));
    sky+=vec3(1.,.73,.4)*shaft*${LAND_ATMOSPHERE.sky.shaft};
    gl_FragColor=vec4(sky,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const WATER_VERTEX = `
  uniform mat4 textureMatrix;
  varying vec4 vReflection;
  varying vec3 vWorld;
  void main() {
    vReflection=textureMatrix*vec4(position,1.0);
    vWorld=(modelMatrix*vec4(position,1.0)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }
`;

/** 水面着色器：导出以便核对岸线公式与配置同步。 */
export const WATER_FRAGMENT = `
  uniform sampler2D tDiffuse;
  uniform vec3 color, fogColor, sunDirection;
  uniform float time, rainStrength;
  varying vec4 vReflection;
  varying vec3 vWorld;
  ${LAND_HAZE_GLSL}
  // 只在莲池近处求鱼形。切线坐标中头宽尾窄，尾鳍与身体同相偏转；
  // 直接画在水色与反射之间，避免透明几何和不透明反射面争抢深度。
  vec3 koiPool(vec3 water,vec2 p,float distanceToEye,float fresnel){
    vec2 pool=p-vec2(${LAND_ATMOSPHERE.koi.center.join(',')});
    float visibility=(1.-smoothstep(18.,${LAND_ATMOSPHERE.koi.fade}.0,distanceToEye))*(1.-fresnel);
    if(visibility<=0. || dot(pool,pool)>49.) return water;
    for(int i=0;i<4;i++){
      float id=float(i);
      float phase=time*${LAND_ATMOSPHERE.koi.speed}+id*1.56;
      vec2 axis=vec2(cos(phase),sin(phase));
      vec2 local=vec2(dot(pool,vec2(-axis.y,axis.x)),dot(pool,axis)-${LAND_ATMOSPHERE.koi.radius}+sin(id*4.));
      if(abs(local.x)>.95 || abs(local.y)>.48) continue;
      local.y+=.13*sin(4.*time+id+local.x*4.)*smoothstep(.0,.7,-local.x);
      float body=length(local/vec2(.55,.18+.12*local.x));
      float tail=max(abs(local.x+.62)/.22,abs(local.y)/max(.01,-.5*(local.x+.34)));
      float mark=smoothstep(.12,.23,abs(local.x-.21+local.y*.7));
      vec3 scales=mix(vec3(.96,.18,.04),vec3(1.,.82,.48),mark);
      water=mix(water,scales,(1.-smoothstep(.78,1.12,min(body,tail)))*visibility*.76);
    }
    return water;
  }
  void main() {
    vec2 p=vWorld.xz;
    float a=sin(p.x*0.62+p.y*0.21+time*0.55);
    float b=sin(p.x*0.27-p.y*0.49-time*0.42);
    vec2 ripple=vec2(a,b)*${LAND_GARDEN.water.distortion.toFixed(5)};
    // 每个水面小格用不同相位扩散一圈雨纹。无需粒子贴图和额外反射通道。
    float rainRing=0.;
    if(rainStrength>0.){
      vec2 cell=p*.78;
      float phase=fract(time*1.36+fract(sin(dot(floor(cell),vec2(37.1,9.3)))*4375.));
      vec2 delta=fract(cell)-.5;
      rainRing=(1.-smoothstep(.0,.035,abs(length(delta)-phase*.46)))*(1.-phase);
      ripple+=delta*rainRing*.038;
    }
    vec2 uv=vReflection.xy/vReflection.w;
    // 远处倒影逐渐并入雾色，避免水面在天际线处像一块清晰镜面。
    float eyeDistance=length(cameraPosition-vWorld);
    vec3 sampled=texture2D(tDiffuse,uv+ripple).rgb;
    vec3 reflected=mix(sampled,fogColor,smoothstep(90.0,420.0,eyeDistance)*0.45);
    vec3 normal=normalize(vec3(a*${LAND_GARDEN.water.normalScale.toFixed(4)},1.0,b*${LAND_GARDEN.water.normalScale.toFixed(4)}));
    vec3 viewDirection=normalize(cameraPosition-vWorld);
    float fresnel=pow(1.0-max(0.0,dot(viewDirection,normal)),3.0);
    float caustic=pow(0.5+0.5*sin(p.x*1.4+sin(p.y*1.3+time*0.3))*sin(p.y*1.7-time*0.15),12.0);
    vec3 water=mix(color*(0.52+caustic*${LAND_GARDEN.water.caustic.toFixed(4)}),reflected,${LAND_ATMOSPHERE.water.reflection.toFixed(4)}+fresnel*${LAND_ATMOSPHERE.water.fresnel.toFixed(4)});
    // 东南水岸与 landBankDistance 同源：近岸减弱镜面反射并压向岸石明度。
    // 只在该象限做一次算术，核心莲池与其他水面保持原样。
    if(p.x>${RING.half}.0 && p.y>${RING.half}.0){
      float reveal=max(0.,${RING.coast.open}.0-p.y);
      float bank=min(
        p.x-${RING.coast.bank}.0-reveal*reveal*.025+sin(p.y*.18)*1.5,
        min(p.y-${RING.coast.inlet}.0,
          min(${RING.coast.end}.0-p.y+sin(p.x*.13)*3., ${RING.coast.far}.0-p.x)));
      float lip=1.-smoothstep(0.,${LAND_ATMOSPHERE.water.shoreWidth.toFixed(1)},abs(bank+1.6));
      water=mix(water,color*(${LAND_ATMOSPHERE.water.shoreTone}+caustic*.04),lip*${LAND_ATMOSPHERE.water.shoreFade});
    }
    water=koiPool(water,p+ripple*6.,eyeDistance,fresnel);
    vec3 halfDirection=normalize(sunDirection+viewDirection);
    water+=vec3(1.0,0.85,0.54)*pow(max(0.0,dot(normal,halfDirection)),260.0)*${LAND_ATMOSPHERE.water.highlight.toFixed(4)};
    // 低角度观池时，沿日光方位形成断续金路；横向细波在远景渐隐，避免闪烁。
    float alignment=max(0.,dot(-viewDirection.xz,normalize(sunDirection.xz)));
    float wave=sin(p.y*9.+a*4.+time*1.3+sin(p.x*1.4+b))+sin(p.x*3.2+b*2.-time+sin(p.y*5.7+p.x));
    // 波包相遇时才出现金斑，远离相机后抹去超出像素分辨率的细波。
    float packet=smoothstep(-.4,1.5,sin(p.x*1.27+p.y*.85+b)+sin(p.y*2.4-a*3.));
    float glint=packet*smoothstep(.98,1.86,wave)*pow(alignment,12.)*(1.-smoothstep(35.,110.,eyeDistance));
    water+=vec3(1.,.74,.32)*glint*${LAND_ATMOSPHERE.water.glint.toFixed(3)};
    water=mix(water+rainRing*.17,fogColor,landHaze(vWorld));
    gl_FragColor=vec4(water,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface LandAtmosphereHandle {
  stats: {
    transition: LandLightTransition;
    environment: LandEnvironmentHandle['stats'];
    shadowRequests: number;
  };
  setTime(id: TimeOfDayId): void;
  setRain(active: boolean): void;
  reflection: ReturnType<typeof budgetReflection>;
  update(seconds: number, deltaMs: number): void;
  dispose(): void;
}

export function* createLandAtmosphereSteps(
  scene: Scene,
  renderer: WebGLRenderer,
  quality: QualityTier,
  initial: TimeOfDayId,
  reducedMotion = false,
  onStage?: (stage: string) => void,
  prebakedEnvironment?: LandPmremAtlasHandle,
): Generator<void, LandAtmosphereHandle, void> {
  const previous = {
    fog: scene.fog,
    environment: scene.environment,
    environmentIntensity: scene.environmentIntensity,
    shadowMapType: renderer.shadowMap.type,
    shadowMapAutoUpdate: renderer.shadowMap.autoUpdate,
    shadowMapNeedsUpdate: renderer.shadowMap.needsUpdate,
  };
  let waterForCleanup: Reflector | undefined;
  let sunForCleanup: DirectionalLight | undefined;
  let environmentForCleanup: LandEnvironmentHandle | undefined;
  let completed = false;

  try {
    onStage?.('atmosphere:setup');
    const config = LAND_ATMOSPHERE;
    const transition = new LandLightTransition(initial, reducedMotion);
    const presets = LAND_TIMES.map((id) => ({
      ...LAND_LIGHT[id],
      topColor: new Color(LAND_LIGHT[id].top),
      horizonColor: new Color(LAND_LIGHT[id].horizon),
      hazeColor: new Color(LAND_LIGHT[id].fog),
      sunColor: new Color(LAND_LIGHT[id].sun),
      position: new Vector3().fromArray(LAND_LIGHT[id].sunPosition),
    }));
    const fog = new FogExp2(LAND_LIGHT[initial].fog, config.haze.density);
    scene.fog = fog;
    const uniforms = {
      topColor: { value: new Color() },
      horizonColor: { value: new Color() },
      hazeColor: { value: fog.color },
      sunDirection: { value: new Vector3() },
      cloudTime: { value: 0 },
      // 晨昏星空的可见度由时段权重给出；着色器按此强度淡入淡出。
      starStrength: { value: 0 },
    };
    const skyMaterial = new ShaderMaterial({
      uniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthWrite: false,
    });
    const sky = new Mesh(new SphereGeometry(config.sky.radius, 32, 16), skyMaterial);
    sky.name = 'land-sky';
    sky.frustumCulled = false;
    scene.add(sky);
    const sun = new DirectionalLight();
    sunForCleanup = sun;
    sun.castShadow = quality === 'high' || quality === 'ultra';
    sun.shadow.mapSize.setScalar(quality === 'ultra' ? 4096 : 2048);
    const span = config.shadow.span;
    Object.assign(sun.shadow.camera, {
      left: -span,
      right: span,
      top: span,
      bottom: -span,
      near: config.shadow.near,
      far: config.shadow.far,
    });
    sun.shadow.bias = config.shadow.bias;
    sun.shadow.normalBias = config.shadow.normalBias;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.camera.layers.set(LAND_RENDER.layers.shadow);
    renderer.shadowMap.type = PCFSoftShadowMap;
    // 稳态缓存；过渡时光源方向与阴影拍摄同频更新，避免新光源配旧阴影的漂移。
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const ambient = new HemisphereLight(config.fill.sky, config.fill.ground);
    const fill = new DirectionalLight(config.fill.color);
    fill.position.fromArray(config.fill.position);
    const interior = new PointLight(
      config.interior.color,
      config.interior.intensity,
      config.interior.distance,
      2,
    );
    interior.position.fromArray(config.interior.position);
    sun.name = 'land-sun';
    fill.name = 'land-front-fill';
    interior.name = 'land-interior-light';
    scene.add(sun, ambient, fill, interior);
    const reflectionSize = PURE_LAND.rendering.reflectionSize[quality];
    const water = new Reflector(new PlaneGeometry(config.water.extent, config.water.extent), {
      textureWidth: reflectionSize,
      textureHeight: reflectionSize,
      clipBias: 0.003,
      multisample: 0,
      color: PURE_LAND.palette.water,
      shader: {
        name: 'LotusWater',
        uniforms: {
          color: { value: new Color(PURE_LAND.palette.water) },
          tDiffuse: { value: null },
          textureMatrix: { value: null },
          time: { value: 0 },
          rainStrength: { value: 0 },
          fogColor: { value: fog.color },
          sunDirection: { value: new Vector3() },
        },
        vertexShader: WATER_VERTEX,
        fragmentShader: WATER_FRAGMENT,
      },
    });
    waterForCleanup = water;
    water.rotation.x = -Math.PI / 2;
    water.position.y = PURE_LAND.waterY;
    water.name = 'seven-jewel-water';
    scene.add(water);
    const reflection = budgetReflection(water, quality, reducedMotion);
    const waterUniforms = (water.material as ShaderMaterial).uniforms;
    // Reflector 克隆 shader uniforms，必须显式连回共同的线性雾色。
    waterUniforms['fogColor']!.value = fog.color;
    onStage?.('atmosphere:environment-prepare');
    yield;
    let environment: LandEnvironmentHandle;
    if (prebakedEnvironment) {
      environment = createLandAtlasEnvironment(prebakedEnvironment);
    } else {
      environment = yield* createLandEnvironmentSteps(
        renderer,
        sky,
        (index) => {
          const preset = presets[index]!;
          uniforms.topColor.value.copy(preset.topColor);
          uniforms.horizonColor.value.copy(preset.horizonColor);
          fog.color.copy(preset.hazeColor);
          uniforms.sunDirection.value.copy(preset.position).normalize();
        },
        (stage) => onStage?.(`atmosphere:${stage}`),
      );
    }
    environmentForCleanup = environment;
    scene.environment = environment.targets[0]?.texture ?? null;
    scene.environmentIntensity = config.environment.intensity;
    const environmentMaps: Texture[] =
      environment.atlases.length > 0
        ? environment.atlases
        : environment.targets.map((target) => target.texture);
    const materialUniforms = {
      landHazeColor: { value: fog.color },
      landLightWeights: { value: transition.weights },
      landEnvDawn: { value: environmentMaps[0]! },
      landEnvNoon: { value: environmentMaps[1]! },
      landEnvDusk: { value: environmentMaps[2]! },
    };
    const materials = new Set<Material>();
    scene.traverse((object) => {
      const material = (object as Mesh).material;
      if (!material) return;
      for (const entry of Array.isArray(material) ? material : [material]) {
        if (entry instanceof ShaderMaterial || materials.has(entry)) continue;
        materials.add(entry);
        applyLandAtmosphere(
          entry,
          materialUniforms,
          environment.stats.source === 'prebaked-atlas' ? 'atlas' : 'cube',
        );
      }
    });
    const stats = { transition, environment: environment.stats, shadowRequests: 0 };
    const desiredSun = new Vector3();
    let shadowElapsed = 0;
    function applyLighting(forceShadow: boolean): void {
      uniforms.topColor.value.setRGB(0, 0, 0);
      uniforms.horizonColor.value.setRGB(0, 0, 0);
      fog.color.setRGB(0, 0, 0);
      sun.color.setRGB(0, 0, 0);
      desiredSun.set(0, 0, 0);
      sun.intensity = ambient.intensity = fill.intensity = renderer.toneMappingExposure = 0;
      for (let i = 0; i < presets.length; i++) {
        const preset = presets[i]!,
          weight = transition.weights[i]!;
        addWeightedColor(uniforms.topColor.value, preset.topColor, weight);
        addWeightedColor(uniforms.horizonColor.value, preset.horizonColor, weight);
        addWeightedColor(fog.color, preset.hazeColor, weight);
        addWeightedColor(sun.color, preset.sunColor, weight);
        desiredSun.addScaledVector(preset.position, weight);
        sun.intensity += preset.sunIntensity * weight;
        ambient.intensity += preset.ambient * weight;
        fill.intensity += preset.fill * weight;
        renderer.toneMappingExposure += preset.exposure * weight;
      }
      uniforms.sunDirection.value.copy(desiredSun).normalize();
      uniforms.starStrength.value = skyStarStrength(transition.weights);
      (waterUniforms['sunDirection']!.value as Vector3).copy(uniforms.sunDirection.value);
      if (
        !sun.castShadow ||
        forceShadow ||
        !transition.active ||
        shadowElapsed >= 1000 / LAND_LIGHT_QUALITY[quality].shadowHz
      ) {
        sun.position.copy(desiredSun);
        shadowElapsed = 0;
        if (sun.castShadow) {
          renderer.shadowMap.needsUpdate = true;
          stats.shadowRequests++;
        }
      }
      // 连续变化由既有 15–30 Hz 反射预算采样；起止点立即同步。
      // 每个逻辑步都 invalidate 会绕过预算，在 120 Hz 显示器上重复提交整片世界。
      if (forceShadow || !transition.active) reflection.invalidate();
    }
    applyLighting(true);
    let disposed = false;
    completed = true;
    return {
      stats,
      setRain(active) {
        waterUniforms['rainStrength']!.value = active ? 1 : 0;
        reflection.invalidate();
      },
      setTime(id: TimeOfDayId): void {
        if (!transition.request(id)) return;
        if (reducedMotion) applyLighting(true);
        reflection.invalidate();
      },
      reflection,
      update(seconds: number, deltaMs: number): void {
        waterUniforms['time']!.value = reducedMotion ? 0 : seconds;
        uniforms.cloudTime.value = reducedMotion ? 0 : seconds * config.sky.cloudSpeed;
        shadowElapsed += deltaMs;
        if (transition.update(deltaMs)) applyLighting(false);
      },
      dispose(): void {
        if (disposed) return;
        disposed = true;
        scene.environment = null;
        environment.dispose();
        water.dispose();
        water.geometry.dispose();
        for (const material of Array.isArray(water.material) ? water.material : [water.material])
          material.dispose();
        scene.remove(water);
        sun.shadow.dispose();
      },
    };
  } finally {
    if (!completed) {
      environmentForCleanup?.dispose();
      prebakedEnvironment?.dispose();
      waterForCleanup?.dispose();
      sunForCleanup?.shadow.dispose();
      scene.fog = previous.fog;
      scene.environment = previous.environment;
      scene.environmentIntensity = previous.environmentIntensity;
      renderer.shadowMap.type = previous.shadowMapType;
      renderer.shadowMap.autoUpdate = previous.shadowMapAutoUpdate;
      renderer.shadowMap.needsUpdate = previous.shadowMapNeedsUpdate;
    }
  }
}

export function createLandAtmosphere(
  scene: Scene,
  renderer: WebGLRenderer,
  quality: QualityTier,
  initial: TimeOfDayId,
  reducedMotion = false,
): LandAtmosphereHandle {
  const steps = createLandAtmosphereSteps(scene, renderer, quality, initial, reducedMotion);
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}
