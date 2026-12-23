import { DepthTexture, HalfFloatType, Vector2, WebGLRenderTarget } from 'three';
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LAND_RENDER_QUALITY, PURE_LAND } from '@/01-shared';
import type { QualityTier } from '@/00-types';

/** 复用输出通道，在色调映射之前按实际视深柔化远景，分色只作用于线性 HDR。
 * 深度复用主绘制附件，避免再绘制一次九境。反射、HUD 不经过此输出通道。 */
function landscapeOutput(camera: PerspectiveCamera, scene: Scene) {
  const output = new OutputPass();
  const { focus, grade, shafts } = PURE_LAND.rendering;
  const depth = { value: null as DepthTexture | null };
  const step = new Vector2();
  output.uniforms['sceneDepth'] = depth;
  output.uniforms['blurStep'] = { value: step };
  output.uniforms['clipRange'] = { value: new Vector2(camera.near, camera.far) };
  // 直接持有相机和主光的引用，切换时段、缩放与转身均不需要重建 uniform。
  const sun = scene.getObjectByName('land-sun');
  output.uniforms['sunVector'] = { value: sun?.position ?? camera.up };
  output.uniforms['eyeToWorld'] = { value: camera.matrixWorld };
  output.uniforms['inverseLens'] = { value: camera.projectionMatrixInverse };
  output.material.fragmentShader = output.material.fragmentShader
    .replace(
      'uniform sampler2D tDiffuse;',
      `uniform sampler2D tDiffuse, sceneDepth;
      uniform vec2 blurStep, clipRange;
      uniform vec3 sunVector;
      uniform mat4 eyeToWorld, inverseLens;
      // 云隙近似为垂直于日光的正弦条带。沿视线积分至首个表面：
      // cos(中点相位) * sinc(半程相位差)，解析积分避免短步进的条纹与噪点。
      float band(vec3 midpoint,vec3 halfRay,vec3 axis){
        float delta=max(.0001,abs(dot(halfRay,axis)));
        return .5+.5*cos(dot(midpoint,axis))*sin(delta)/delta;
      }
      vec3 airLight(vec2 uv,float meters){
        vec3 sun=normalize(sunVector);
        if(abs(sun.y)>.9999) return vec3(0.);
        vec3 view=(inverseLens*vec4(uv*2.-1.,1.,1.)).xyz;
        vec3 ray=mat3(eyeToWorld)*view/abs(view.z);
        float distanceToSurface=min(length(ray)*meters,${shafts.range}.0);
        vec3 halfRay=normalize(ray)*distanceToSurface*.5;
        vec3 midpoint=eyeToWorld[3].xyz+halfRay;
        vec3 axis=normalize(cross(sun,vec3(0.,1.,0.)));
        float density=band(midpoint,halfRay,axis*.15)*band(midpoint,halfRay,axis*.057);
        float forward=pow(max(0.,dot(normalize(ray),sun)),3.);
        return vec3(${shafts.tint.join(',')})*density*forward*${shafts.strength}
          *distanceToSurface/${shafts.range}.0;
      }`,
    )
    .replace(
      'gl_FragColor = texture2D( tDiffuse, vUv );',
      `
      vec3 hdr = texture2D(tDiffuse,vUv).rgb;
      float depth = texture2D(sceneDepth,vUv).x;
      float meters = clipRange.x * clipRange.y / mix(clipRange.y,clipRange.x,depth);
      float blur = smoothstep(${focus.clear}.0,${focus.soft}.0,meters);
      if(blur>0.){
        vec2 dx=vec2(blurStep.x,0.), dy=vec2(0.,blurStep.y);
        vec3 soft=(texture2D(tDiffuse,vUv+dx).rgb+texture2D(tDiffuse,vUv-dx).rgb
          +texture2D(tDiffuse,vUv+dy).rgb+texture2D(tDiffuse,vUv-dy).rgb)*.25;
        hdr=mix(hdr,soft,blur*.68);
      }
      hdr+=airLight(vUv,meters);
      float light=smoothstep(.08,1.16,dot(hdr,vec3(.2126,.7152,.0722)));
      gl_FragColor=vec4(hdr*mix(vec3(${grade.shadow.join(',')}),vec3(${grade.light.join(',')}),light),1.);
    `,
    );
  return { output, depth, step };
}

/** HDR 泛光只提取高亮，保留石材和瓦垄细节。低档直接渲染以控制带宽。 */
export function createCinematicPipeline(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  quality: QualityTier,
  width: number,
  height: number,
) {
  const config = LAND_RENDER_QUALITY[quality];
  const stats = {
    postWidth: 0,
    postHeight: 0,
    samples: 0,
    targetPixels: 0,
    estimatedTargetBytes: 0,
  };
  if (quality === 'low' || quality === 'medium') {
    return {
      stats,
      render: () => renderer.render(scene, camera),
      resize: (_w: number, _h: number) => undefined,
      setScale: (_scale: number) => undefined,
      dispose: () => undefined,
    };
  }
  const target = new WebGLRenderTarget(width, height, {
    type: HalfFloatType,
    samples: config.samples,
    depthTexture: new DepthTexture(width, height),
  });
  const composer = new EffectComposer(renderer, target);
  const postPixelRatio = Math.min(renderer.getPixelRatio(), config.postPixelRatio);
  // 直接传整数像素尺寸，避免 renderTarget.width 与驱动实际分配尺寸出现小数偏差。
  composer.setPixelRatio(1);
  const render = new RenderPass(scene, camera);
  const settings = PURE_LAND.rendering;
  const bloom = new UnrealBloomPass(
    new Vector2(width, height),
    settings.bloomStrength,
    settings.bloomRadius,
    settings.bloomThreshold,
  );
  const { output, depth, step } = landscapeOutput(camera, scene);
  composer.addPass(render);
  composer.addPass(bloom);
  composer.addPass(output);
  let scale = 1;
  function resize(w: number, h: number): void {
    width = w;
    height = h;
    // 初始化与后续 resize 使用完全相同的像素比；避免首次目标尺寸与泛光 mip 尺寸不一致。
    composer.setSize(
      Math.max(1, Math.floor(w * postPixelRatio * scale)),
      Math.max(1, Math.floor(h * postPixelRatio * scale)),
    );
    stats.postWidth = composer.renderTarget1.width;
    stats.postHeight = composer.renderTarget1.height;
    step.set(
      settings.focus.blurPixels / stats.postWidth,
      settings.focus.blurPixels / stats.postHeight,
    );
    stats.samples = config.samples;
    stats.targetPixels = 0;
    stats.estimatedTargetBytes = 0;
    const targets = [
      composer.renderTarget1,
      composer.renderTarget2,
      bloom.renderTargetBright,
      ...bloom.renderTargetsHorizontal,
      ...bloom.renderTargetsVertical,
    ];
    for (const buffer of targets) {
      const pixels = buffer.width * buffer.height;
      stats.targetPixels += pixels;
      // RGBA16F=8 B，深度按 4 B 估算；多重采样颜色/深度附件单列，不是总显存测量。
      stats.estimatedTargetBytes +=
        pixels * (8 + (buffer.depthBuffer ? 4 : 0)) * (1 + buffer.samples);
    }
  }
  resize(width, height);
  return {
    stats,
    render: () => {
      // RenderPass 与 Bloom 都不交换缓冲，OutputPass 每帧结束才交换。
      depth.value = composer.readBuffer.depthTexture;
      composer.render();
    },
    resize,
    setScale(next: number): void {
      scale = next;
      resize(width, height);
    },
    dispose: () => {
      bloom.dispose();
      output.dispose();
      composer.dispose();
    },
  };
}
