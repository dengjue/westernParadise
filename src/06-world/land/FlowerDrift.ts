import { BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import type { Group } from 'three';
import { Rng } from '@/02-core';

/** 花瓣的四种天然色，固定的小调色板避免出现刺眼的随机色。 */
const PETAL_COLORS = [0xffe1ba, 0xf3c4d0, 0xf4ecd6, 0xd6e5c8] as const;

/** 轻缓天华与黄昏微尘全部在顶点着色器中移动，无需逐帧上传坐标。 */
export function createFlowerDrift(parent: Group, seed: number, count: number) {
  const rng = new Rng(seed ^ 0x46574c52);
  const positions = new Float32Array(count * 3);
  const tints = new Float32Array(count * 3);
  const swatches = PETAL_COLORS.map((hex) => new Color(hex));
  for (let i = 0; i < count; i++) {
    positions[i * 3] = rng.range(-90, 90);
    positions[i * 3 + 1] = rng.range(0, 45);
    positions[i * 3 + 2] = rng.range(-95, 110);
    const tint = swatches[Math.floor(rng.next() * swatches.length)]!;
    tints[i * 3] = tint.r;
    tints[i * 3 + 1] = tint.g;
    tints[i * 3 + 2] = tint.b;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aTint', new Float32BufferAttribute(tints, 3));
  const uniforms = { time: { value: 0 }, tint: { value: new Color(0xffffff) } };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute vec3 aTint;
      varying float vAngle;
      varying vec3 vTint;
      void main() {
        vec3 p=position;
        p.y=mod(p.y-time*0.34+45.0,45.0);
        p.x+=sin(time*0.24+position.z)*1.4;
        p.z+=cos(time*0.18+position.x)*0.7;
        vAngle=time*0.2+position.x;
        vTint=aTint;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(85.0/-mv.z,1.0,5.0);
      }
    `,
    fragmentShader: `
      uniform vec3 tint;
      varying float vAngle;
      varying vec3 vTint;
      void main() {
        vec2 p=gl_PointCoord-0.5;
        p=mat2(cos(vAngle),-sin(vAngle),sin(vAngle),cos(vAngle))*p;
        float r=length(p*vec2(1.0,1.8));
        float alpha=(1.0-smoothstep(0.25,0.5,r))*0.55;
        if(alpha<0.01)discard;
        gl_FragColor=vec4(tint*vTint,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new Points(geometry, material);
  points.name = 'flower-drift';
  parent.add(points);

  // 黄昏萤光：数量固定、位置不动，亮度由时段权重淡入，正午完全透明。
  const moteCount = Math.max(24, Math.floor(count / 8));
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = rng.range(-70, 70);
    motePositions[i * 3 + 1] = rng.range(0.8, 12);
    motePositions[i * 3 + 2] = rng.range(-70, 70);
  }
  const moteGeometry = new BufferGeometry();
  moteGeometry.setAttribute('position', new Float32BufferAttribute(motePositions, 3));
  const moteUniforms = { time: { value: 0 }, dusk: { value: 0 } };
  const motes = new Points(
    moteGeometry,
    new ShaderMaterial({
      uniforms: moteUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float time;
        varying float vPulse;
        void main() {
          vec3 p=position;
          p.y+=sin(time*0.7+position.x*0.6)*0.35;
          p.x+=sin(time*0.3+position.z)*0.5;
          vPulse=0.55+0.45*sin(time*1.6+position.z*1.7);
          vec4 mv=modelViewMatrix*vec4(p,1.0);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp(70.0/-mv.z,1.0,6.0);
        }
      `,
      fragmentShader: `
        uniform float dusk;
        varying float vPulse;
        void main() {
          float r=length(gl_PointCoord-0.5);
          float alpha=(1.0-smoothstep(0.05,0.5,r))*dusk*vPulse*0.75;
          if(alpha<0.01)discard;
          gl_FragColor=vec4(1.0,0.86,0.5,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  motes.name = 'dusk-fireflies';
  motes.visible = false;
  parent.add(motes);

  return {
    update: (seconds: number, dusk = 0) => {
      uniforms.time.value = seconds;
      moteUniforms.time.value = seconds;
      moteUniforms.dusk.value = dusk;
      motes.visible = dusk > 0.01;
    },
  };
}
