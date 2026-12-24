/** Node 22 + 本机 Chrome：离线九境环线 5 分钟驻留与稳定性长测。独立管道与临时目录。 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const durationMs = Number(process.env.ENDURANCE_MS ?? 300_000);
const tickMs = Number(process.env.ENDURANCE_TICK_MS ?? 30_000);
const file = resolve(process.env.GARDEN_HTML ?? 'dist/single/index.html');
const profile = mkdtempSync(join(tmpdir(), 'nine-gardens-endurance-'));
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
// CDP pipe 以 NUL 分帧，长测返回值可能跨多个数据块。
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
    const timeout = setTimeout(() => fail(new Error(`CDP 超时：${method}`)), durationMs + 120_000);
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

/** 在页面内按固定节拍循环九处观景点，每秒采样资源与帧间隔。 */
async function runEndurance(totalMs, stepMs) {
  const next = () => new Promise((ready) => requestAnimationFrame(ready));
  // 导航后 window.__G 尚未挂载，必须在每轮等待中重新读取，不能提前缓存为 undefined。
  while (!window.__G?.startup?.firstFrameMs && !window.__fatal) await next();
  if (window.__fatal) throw Error(String(window.__fatal));
  const g = window.__G;
  const started = performance.now();
  const samples = [];
  const frameTimes = [];
  let lastStep = -Infinity,
    lastSample = -Infinity,
    lastFrame = started,
    view = -1;
  while (performance.now() - started < totalMs) {
    const now = performance.now();
    if (now - lastStep >= stepMs) {
      view = (view + 1) % 9;
      g.events.emit('land:visit', { index: view });
      lastStep = now;
    }
    await next();
    const after = performance.now();
    frameTimes.push(Math.round((after - lastFrame) * 100) / 100);
    lastFrame = after;
    if (after - lastSample >= 1000) {
      const { info } = g.renderer;
      const stream = g.world.cellStreaming;
      samples.push({
        t: Math.round(after - started),
        view,
        calls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        programs: info.programs.length,
        desired: stream?.desired ?? null,
        mounted: stream?.mounted ?? null,
      });
      lastSample = after;
    }
  }
  const gl = g.renderer.getContext();
  const linked = g.renderer.info.programs.every((p) =>
    gl.getProgramParameter(p.program, gl.LINK_STATUS),
  );
  return { elapsedMs: Math.round(performance.now() - started), samples, frameTimes, linked };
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
  const url = `${pathToFileURL(file)}?cam=third&quality=high&seed=37&debug=1`;
  await call('Page.navigate', { url });
  const { result, exceptionDetails } = await call('Runtime.evaluate', {
    expression: `(${runEndurance})(${durationMs},${tickMs})`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails)
    throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  const run = result.value;
  const sorted = [...run.frameTimes].sort((a, b) => a - b);
  const quantile = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const span = (key) => {
    const values = run.samples.map((row) => row[key]);
    return {
      min: Math.min(...values),
      max: Math.max(...values),
      first: values[0],
      last: values.at(-1),
    };
  };
  const report = {
    url,
    durationMs,
    tickMs,
    elapsedMs: run.elapsedMs,
    samples: run.samples.length,
    frames: run.frameTimes.length,
    frameIntervalMs: { median: quantile(0.5), p95: quantile(0.95), max: quantile(1) },
    geometries: span('geometries'),
    textures: span('textures'),
    programs: span('programs'),
    calls: span('calls'),
    triangles: span('triangles'),
    linked: run.linked,
    errors,
    requests,
    environment: 'headless Chrome / SwiftShader / offline file:// — 桌面软件光栅化，非设备性能结论',
  };
  writeFileSync('reports/离线长测-96.json', JSON.stringify(report, null, 2));
  const failures = [];
  if (!run.linked) failures.push('程序链接失败');
  if (errors.length) failures.push(`页面错误 ${errors.length}`);
  if (requests.length) failures.push(`外部请求 ${requests.length}`);
  if (run.samples.length < Math.floor(durationMs / 5000)) failures.push('采样点不足');
  // 流式 cell 随观景点装卸，几何数在合理区间波动属正常；只拦截后半程持续增长。
  const half = Math.floor(run.samples.length / 2);
  const firstHalfGeoMax = Math.max(...run.samples.slice(0, half).map((row) => row.geometries));
  const secondHalfGeoMax = Math.max(...run.samples.slice(half).map((row) => row.geometries));
  if (secondHalfGeoMax > firstHalfGeoMax + 20)
    failures.push(`几何数后半程增长 ${firstHalfGeoMax}→${secondHalfGeoMax}`);
  if (report.textures.max - report.textures.min > 8)
    failures.push(`纹理数波动 ${report.textures.min}→${report.textures.max}`);
  console.log(
    `离线长测 ${Math.round(run.elapsedMs / 1000)}s：${run.samples.length} 次采样 / ${run.frameTimes.length} 帧，` +
      `帧间隔中位 ${report.frameIntervalMs.median}ms、p95 ${report.frameIntervalMs.p95}ms，` +
      `几何 ${report.geometries.min}–${report.geometries.max}，纹理 ${report.textures.min}–${report.textures.max}，` +
      `链接 ${run.linked}，错误 ${errors.length}，外部请求 ${requests.length}`,
  );
  if (failures.length) throw new Error(`离线长测未通过：${failures.join('；')}`);
} finally {
  sessionId = undefined;
  const kill = setTimeout(() => chrome.kill('SIGKILL'), 5000);
  if (chrome.exitCode === null) await call('Browser.close').catch(() => chrome.kill());
  await closed;
  clearTimeout(kill);
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
