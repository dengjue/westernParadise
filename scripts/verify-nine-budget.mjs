/** 九境离线路线预算门禁：对照 42 号冻结版，核对绘制、纹理、程序与单文件上限。 */
import { readFileSync, statSync } from 'node:fs';

const TIERS = ['low', 'medium', 'high', 'ultra', 'low-reduced'];
const BASELINE = 'before42';
const CURRENT = process.argv[2] ?? 'final52';
const LIMIT = 1572864; // 1.5 MiB

const load = (label, tier) => JSON.parse(readFileSync(`reports/${label}-${tier}.json`, 'utf8'));
const bytes = statSync('dist/single/index.html').size;
const failures = [];
const fail = (message) => failures.push(message);

if (bytes > LIMIT) fail(`单文件 ${bytes} 超过 ${LIMIT} 字节`);

const positions = load(CURRENT, 'low').results.map((item) => item.position);
for (const tier of TIERS) {
  const report = load(CURRENT, tier);
  if (report.bytes !== bytes) fail(`${tier}: 构建字节数与报告不一致`);
  if (report.errors.length || report.requests.length) fail(`${tier}: 存在页面错误或外部请求`);
  if (report.results.length !== 9) fail(`${tier}: 机位数量不是 9`);
  for (const row of report.results) {
    if (!row.linked) fail(`${tier} 机位 ${row.index}: 程序链接失败`);
    if (JSON.stringify(row.position) !== JSON.stringify(positions[row.index]))
      fail(`${tier} 机位 ${row.index}: 位置与低档不一致`);
    const atlas = tier === 'high' || tier === 'ultra' ? [128, 128] : null;
    if (JSON.stringify(row.groundAtlas) !== JSON.stringify(atlas))
      fail(`${tier} 机位 ${row.index}: 地纹绑定不符`);
    if (JSON.stringify(row.groveMask) !== JSON.stringify([256, 384]))
      fail(`${tier} 机位 ${row.index}: 叶图绑定不符`);
  }
  const max = (key) => Math.max(...report.results.map((row) => row[key]));
  console.log(
    `${tier.padEnd(11)} 纹理 ${String(max('textures')).padStart(2)}  程序 ${String(max('programs')).padStart(2)}  几何 ${String(max('geometries')).padStart(3)}  错误 ${report.errors.length}  外部请求 ${report.requests.length}`,
  );
}

console.log(`\n${BASELINE} → ${CURRENT}（低/高档九站逐站核对）`);
for (const tier of ['low', 'high']) {
  const base = load(BASELINE, tier);
  const now = load(CURRENT, tier);
  for (let i = 0; i < 9; i++) {
    const a = base.results[i],
      b = now.results[i];
    for (const key of ['calls', 'textures', 'programs'])
      if (b[key] > a[key]) fail(`${tier} 机位 ${i}: ${key} ${a[key]} → ${b[key]} 超预算`);
    const delta = ((b.triangles / a.triangles - 1) * 100).toFixed(1);
    // 倒影按频率复用，单帧总数可能偏小；有采样时补报扣掉倒影后的主画面数值。
    const main = b.samples?.length
      ? [...new Set(b.samples.map(([c, t, rc, rt]) => `${c - rc}/${t - rt}`))]
      : [];
    const reused = main.length === 1 && b.calls < a.calls;
    const note = reused ? `  倒影复用帧；主画面 ${main[0].replace('/', ' 次 / ')} 三角形` : '';
    console.log(
      `${tier.padEnd(4)} ${String(i).padStart(2)}  绘制 ${String(a.calls).padStart(3)} → ${String(b.calls).padStart(3)}  三角形 ${String(a.triangles).padStart(7)} → ${String(b.triangles).padStart(7)}  ${delta.padStart(6)}%${note}`,
    );
  }
}

if (failures.length) {
  console.error(`\n预算门禁未通过（${failures.length} 项）：\n- ${failures.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log(`\n预算门禁通过：单文件 ${bytes} 字节（${(bytes / 1048576).toFixed(3)} MiB）`);
}
