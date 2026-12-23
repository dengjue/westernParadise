/** 汇总九境交付产物、实拍统计与已知阻塞，生成机器可读清单。 */
import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const single = readFileSync('dist/single/index.html');
const build = readJson('reports/single-build.json');
const sha256 = createHash('sha256').update(single).digest('hex');
const md5 = createHash('md5').update(single).digest('hex');

if (build.bytes !== single.length || build.md5 !== md5)
  throw new Error('单文件与 verify:single 报告不一致，请先运行 npm run verify');
if (!build.checks.every((check) => check.ok)) throw new Error('verify:single 存在未通过项');

const tiers = ['low', 'medium', 'high', 'ultra', 'low-reduced'];
const captures = {};
for (const tier of tiers) {
  const report = readJson(`reports/final52-${tier}.json`);
  if (report.bytes !== single.length || report.errors.length || report.requests.length)
    throw new Error(`${tier}: 实拍报告与当前单文件不符`);
  if (report.results.length !== 9 || report.results.some((row) => !row.linked))
    throw new Error(`${tier}: 九机位或程序链接不完整`);
  captures[tier] = {
    views: 9,
    maxTextures: Math.max(...report.results.map((row) => row.textures)),
    maxPrograms: Math.max(...report.results.map((row) => row.programs)),
    maxGeometries: Math.max(...report.results.map((row) => row.geometries)),
    errors: report.errors.length,
    externalRequests: report.requests.length,
    positionHash: createHash('sha256')
      .update(JSON.stringify(report.results.map((row) => row.position)))
      .digest('hex')
      .slice(0, 16),
  };
}
for (const tier of Object.keys(captures))
  if (captures[tier].positionHash !== captures.low.positionHash)
    throw new Error(`${tier}: 机位坐标与低档不一致`);

const baseline = {};
for (const tier of ['low', 'high']) {
  const old = readJson(`reports/before42-${tier}.json`);
  const now = readJson(`reports/final52-${tier}.json`);
  baseline[tier] = old.results.map((row, index) => ({
    calls: [row.calls, now.results[index].calls],
    triangles: [row.triangles, now.results[index].triangles],
  }));
  for (const row of baseline[tier])
    if (row.calls[1] > row.calls[0]) throw new Error(`${tier}: 绘制次数超过 42 号基线`);
}

const artifacts = [
  '02-方案/42-云水九境-山水游赏图.svg',
  '02-方案/42-云水九境-世界地图对标与精修.md',
  '02-方案/53-云水九境-阶段总览与交付复核.md',
  '02-方案/54-云水九境-预算门禁与结构核算.md',
  '02-方案/55-云水九境-入口文档对齐.md',
  '02-方案/56-云水九境-交付清单与哈希核对.md',
  'reports/云水九境-明度与接触影图册-44.pdf',
  'reports/石涧收口对照-51-52.jpg',
].map((path) => ({ path, bytes: statSync(path).size }));

const todo = readFileSync('AGENT_TODO.md', 'utf8');
const blocker = todo.match(/^- \[!\] \*\*(.+?)\*\*/m)?.[1] ?? null;

const manifest = {
  name: '云水九境 · 离线交付清单',
  singleFile: {
    path: 'dist/single/index.html',
    bytes: single.length,
    sha256,
    md5,
    checksOk: build.checks.every((check) => check.ok),
  },
  captures,
  baseline42to52: baseline,
  artifacts,
  gates: ['npm run verify', 'npm run verify:single', 'npm run verify:budget'],
  knownBlocker: blocker,
};
writeFileSync('reports/交付清单-56.json', JSON.stringify(manifest, null, 2) + '\n');
console.log(
  `清单已生成：${single.length} 字节，sha256 ${sha256.slice(0, 16)}…，五组档位一致，阻塞 ${blocker ?? '无'}`,
);
