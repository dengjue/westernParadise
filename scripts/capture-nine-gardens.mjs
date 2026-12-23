/** Node 22 + 本机 Chrome：离线复拍九个游赏点。独立管道和临时目录，不连接日常浏览器。 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , label = 'gardens', tiers = 'low,high', indices = '012345678'] = process.argv;
const customPoints = process.env.GARDEN_POINTS ? JSON.parse(process.env.GARDEN_POINTS) : null;
const orbit = process.env.GARDEN_ORBIT === '1';
const tod = process.env.GARDEN_TOD ?? '';
const aerialPoints = process.env.GARDEN_AERIAL ? JSON.parse(process.env.GARDEN_AERIAL) : null;
if (tod && !/^(dawn|noon|dusk)$/.test(tod)) throw new Error('GARDEN_TOD 只能是 dawn / noon / dusk');
if (!/^[\w-]+$/.test(label) || !/^[0-9]+$/.test(indices)) throw new Error('请指定报告名和视点序号');
if (customPoints && !Array.isArray(customPoints)) throw new Error('GARDEN_POINTS 必须是数组');
const file = resolve(process.env.GARDEN_HTML ?? 'dist/single/index.html');
const bytes = statSync(file).size;
const profile = mkdtempSync(join(tmpdir(), 'nine-gardens-'));
const chrome = spawn(
  process.env.CHROME_BIN ?? 'google-chrome',
  [
    '--headless',
    '--remote-debugging-pipe',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--disable-background-networking',
    '--enable-unsafe-swiftshader',
    ...(process.env.CHROME_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
);
const closed = once(chrome, 'close');
const pending = new Map();
let sequence = 0;
let sessionId;
let inbox = '';
const errors = [];
const requests = [];
// CDP 的 pipe 使用 NUL 分帧，截图可能跨越多个数据块。
chrome.stdio[4].setEncoding('utf8').on('data', (chunk) => {
  inbox += chunk;
  const parts = inbox.split('\0');
  inbox = parts.pop();
  for (const part of parts) {
    const { id, method, params, result, error } = JSON.parse(part);
    if (id) {
      pending.get(id)?.(result, error);
      pending.delete(id);
    } else if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.text);
    else if (method === 'Runtime.consoleAPICalled' && params.type === 'error')
      errors.push(params.args.map((arg) => arg.value ?? arg.description).join(' '));
    else if (method === 'Log.entryAdded' && params.entry.level === 'error')
      errors.push(params.entry.text);
    else if (method === 'Network.requestWillBeSent' && /^https?:/.test(params.request.url))
      requests.push(params.request.url);
  }
});
function call(method, params = {}) {
  return new Promise((ok, fail) => {
    const id = ++sequence;
    const timeout = setTimeout(() => fail(new Error(`CDP 超时：${method}`)), 120_000);
    pending.set(id, (result, error) => {
      clearTimeout(timeout);
      if (error) fail(new Error(error.message));
      else ok(result);
    });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}
chrome.on('close', () => {
  for (const reject of pending.values()) reject(null, { message: 'Chrome 已关闭' });
});
async function evaluate(expression) {
  const { result, exceptionDetails } = await call('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails)
    throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

// 由 CDP 在页面内执行；等待东院实际挂载数和近景格稳定，避免只拍到远眺底板。
async function visit(index, sampleFrames, custom, isOrbit, aerial) {
  const g = window.__G;
  const next = () => new Promise((ready) => requestAnimationFrame(ready));
  if (aerial) {
    // 高空俯瞰：按观览相机的球面参数就位，使每帧 desired 与当前位置一致。
    const cam = g.landCamera;
    cam.walking = cam.flying = cam.touring = cam.traveling = false;
    cam.avatar?.setVisible?.(false);
    cam.target.fromArray(aerial.target);
    cam.look.copy(cam.target);
    cam.position.fromArray(aerial.position);
    cam.offset.copy(cam.position).sub(cam.target);
    cam.distance = cam.offset.length();
    cam.orbitYaw = Math.atan2(cam.offset.x, cam.offset.z);
    cam.orbitPitch = Math.asin(cam.offset.y / cam.distance);
    cam.zoom = 1;
    g.camera.position.copy(cam.position);
    g.camera.lookAt(cam.look);
  } else if (isOrbit) {
    // 观览相机默认带缓动；采集时立即就位，避免截图取到过渡中的机位。
    if (index !== null) g.landCamera.selectView(index, true);
  } else if (custom) {
    // 走查用：从观览态进入临时步行机位，仍走 startWalking 的真实地形采样。
    g.landCamera.selectView(0);
    g.landCamera.startWalking(false, [
      custom.name,
      custom.x,
      custom.z,
      custom.yaw,
      custom.pitch ?? 0,
    ]);
    g.landCamera.avatar?.setVisible?.(true);
  } else if (index !== null) g.events.emit('land:visit', { index });
  const root = g.scene.getObjectByName('nine-gardens');
  let previous = -1;
  let stable = 0;
  for (let frame = 0; frame < 300 && stable < 3; frame++) {
    await next();
    const stream = g.world.cellStreaming;
    const count = root.children.length;
    stable = (!stream || stream.desired === stream.mounted) && previous === count ? stable + 1 : 0;
    previous = count;
  }
  if (stable < 3 || (!isOrbit && !aerial && index !== null && !g.landCamera.isWalking))
    throw new Error('视点没有就绪');
  const times = [];
  // 静止时水面可能复用上一帧倒影，单帧总调用数不能直接作对照。
  const samples = [];
  const { info, properties } = g.renderer;
  const reflection = g.world.reflection.stats;
  let last = await next();
  for (let i = 0; i < sampleFrames; i++) {
    const now = await next();
    times.push(now - last);
    samples.push([
      info.render.calls,
      info.render.triangles,
      reflection.calls,
      reflection.triangles,
    ]);
    last = now;
  }
  const gl = g.renderer.getContext();
  const linked = info.programs.every((p) => gl.getProgramParameter(p.program, gl.LINK_STATUS));
  const atlas = info.programs.some((p) => gl.getUniformLocation(p.program, 'groundAtlas') !== null);
  const ring = root.children.filter((mesh) => mesh.visible);
  // 可见标记与实际投进视锥的网格不同。记录主视角的提交明细，便于区分格边误差和新增批次。
  const main = g.renderer.renderLists.get(g.scene, 0);
  const submitted = main.opaque
    .filter(({ object }) => object.parent === root)
    .map(({ object }) => {
      const { center, radius } = object.geometry.boundingSphere;
      return [
        object.name,
        Math.round(center.x),
        Math.round(center.z),
        Math.round(radius * 100) / 100,
      ];
    });
  const bufferBytes = root.children.reduce((total, { geometry }) => {
    const bytes = Object.values(geometry.attributes).reduce(
      (sum, attr) => sum + attr.array.byteLength,
      0,
    );
    return total + geometry.index.array.byteLength + bytes;
  }, 0);
  // 仅有 uniform 声明不代表纹理已上传。核对地标共用材质当前程序、uniform 值和 GPU 对象。
  const { uniforms, currentProgram } = properties.get(
    root.getObjectByName('ring-landmarks').material,
  );
  function textureSize(name) {
    const texture = uniforms?.[name]?.value;
    if (!texture || !currentProgram || gl.getUniformLocation(currentProgram.program, name) === null)
      return null;
    if (!gl.isTexture(properties.get(texture).__webglTexture)) throw Error(`未上传纹理：${name}`);
    return [texture.image.width, texture.image.height];
  }
  return {
    index,
    orbit: isOrbit || !!aerial,
    name: aerial?.name ?? custom?.name ?? null,
    position: g.landCamera.position.toArray(),
    linked,
    atlas,
    groundAtlas: textureSize('groundAtlas'),
    groveMask: textureSize('groveMask'),
    mounted: g.world.cellStreaming?.mounted,
    calls: info.render.calls,
    triangles: info.render.triangles,
    textures: info.memory.textures,
    geometries: info.memory.geometries,
    programs: info.programs.length,
    ringMeshes: ring.length,
    reflectionCalls: reflection.calls,
    reflectionTriangles: reflection.triangles,
    samples,
    submitted,
    bufferBytes,
    ringTriangles: ring.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0),
    times,
  };
}

async function capture(tier) {
  const reduced = tier.endsWith('-reduced');
  const quality = tier.replace('-reduced', '');
  const prefix = `reports/${label}-${tier}`;
  const url = `${pathToFileURL(file)}?cam=third&quality=${quality}&seed=37&debug=1${tod ? `&tod=${tod}` : ''}`;
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }],
  });
  await call('Page.navigate', { url });
  const loaded = await evaluate(`(async () => {
    while (!window.__G?.startup.firstFrameMs && !window.__fatal)
      await new Promise(r => requestAnimationFrame(r));
    if(window.__fatal) throw Error(String(window.__fatal));
    document.querySelector('.land-ui').style.visibility='hidden';
    return [window.__G.quality, matchMedia('(prefers-reduced-motion: reduce)').matches];
  })()`);
  if (loaded[0] !== quality || loaded[1] !== reduced)
    throw new Error(`画质或减动效不符：${loaded}`);
  const results = [];
  for (const index of indices) {
    if (orbit && !aerialPoints && Number(index) >= 4) throw new Error('默认观览机位仅有 0–3');
    const sample =
      !orbit && !aerialPoints && (process.env.GARDEN_SAMPLE_VIEWS ?? '8').includes(index);
    const frames = sample ? Number(process.env.GARDEN_FRAMES ?? 0) : 0;
    const point = customPoints ? customPoints[Number(index)] : null;
    if (customPoints && !point) throw new Error(`缺少走查机位 ${index}`);
    const overhead = aerialPoints ? aerialPoints[Number(index)] : null;
    if (aerialPoints && !overhead) throw new Error(`缺少俯瞰机位 ${index}`);
    const view = await evaluate(
      `(${visit})(${index},${frames},${JSON.stringify(point)},${orbit},${JSON.stringify(overhead)})`,
    );
    const shot = await call('Page.captureScreenshot', { format: 'jpeg', quality: 94 });
    writeFileSync(`${prefix}-${index}.jpg`, Buffer.from(shot.data, 'base64'));
    results.push(view);
    console.log(
      tier,
      index,
      view.position,
      view.mounted,
      view.calls,
      view.triangles,
      view.textures,
    );
  }
  const report = {
    bytes,
    quality,
    reduced,
    orbit,
    tod: tod || null,
    aerial: !!aerialPoints,
    results,
    points: customPoints,
    errors,
    requests,
  };
  writeFileSync(`${prefix}.json`, JSON.stringify(report, null, 2));
  if (errors.length || requests.length || results.some((r) => !r.linked))
    throw new Error(JSON.stringify({ errors, requests, linked: results.map((r) => r.linked) }));
  console.log(`${prefix}: ${results.length} 个视点，程序链接通过，页面错误 0，外部请求 0`);
}

try {
  mkdirSync('reports', { recursive: true });
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await call('Target.attachToTarget', { targetId, flatten: true }));
  for (const name of ['Page', 'Runtime', 'Log', 'Network']) await call(`${name}.enable`);
  await call('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  await call('Emulation.setFocusEmulationEnabled', { enabled: true });
  await call('Emulation.setDeviceMetricsOverride', {
    width: 900,
    height: 506,
    deviceScaleFactor: 1,
    mobile: false,
  });
  for (const tier of tiers.split(',')) await capture(tier);
} finally {
  sessionId = undefined;
  const kill = setTimeout(() => chrome.kill('SIGKILL'), 5000);
  if (chrome.exitCode === null) await call('Browser.close').catch(() => chrome.kill());
  await closed;
  clearTimeout(kill);
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
