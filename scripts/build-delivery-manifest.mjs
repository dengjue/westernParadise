/** 汇总九境交付产物、实拍统计与已知阻塞，生成机器可读清单。 */
import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
// 默认沿用 52 号冻结实拍；后续迭代可用 `npm run manifest -- final58` 指定新实拍标签。
const label = process.argv[2] ?? 'final52';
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
  const report = readJson(`reports/${label}-${tier}.json`);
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
  const now = readJson(`reports/${label}-${tier}.json`);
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
  '02-方案/58-云水九境-杏枝弯折与树皮石面细纹.md',
  'reports/树皮石纹对照-52-58.jpg',
  '02-方案/59-云水九境-远林轮廓去重复.md',
  'reports/远林轮廓对照-58-59.jpg',
  '02-方案/60-云水九境-月洞至松岭与竹径中段补景移位.md',
  'reports/过渡补景对照-59-60.jpg',
  '02-方案/61-云水九境-竹篱交界去整齐感.md',
  'reports/竹篱交界对照-60-61.jpg',
  '02-方案/62-云水九境-中档近地程序化细纹.md',
  'reports/中档地纹对照-61-62.jpg',
  '02-方案/63-云水九境-白石台面苔斑与细颗粒.md',
  'reports/白石台面对照-62-63.jpg',
  '02-方案/64-云水九境-芦汀苇丛疏密节奏.md',
  'reports/芦汀苇丛对照-63-64.jpg',
  '02-方案/65-云水九境-近景树冠簇形错相.md',
  'reports/近景树冠对照-64-65.jpg',
  '02-方案/66-云水九境-远岫方位错峰.md',
  'reports/远岫错峰对照-65-66.jpg',
  '02-方案/67-云水九境-石涧水绢波纹.md',
  'reports/石涧水绢对照-66-67.jpg',
  '02-方案/68-云水九境-青石御道错边.md',
  'reports/青石御道对照-67-68.jpg',
  '02-方案/69-云水九境-冠影檐影边缘起伏.md',
  'reports/冠影起伏对照-68-69.jpg',
  '02-方案/70-云水九境-水纹涌动起伏.md',
  'reports/水纹涌动对照-69-70.jpg',
  '02-方案/71-云水九境-远林减面配对.md',
  'reports/远林减面对照-70-71.jpg',
  '02-方案/72-云水九境-落瓣朝向错落.md',
  'reports/落瓣朝向对照-71-72.jpg',
  '02-方案/73-云水九境-远岫肩线与外山减面.md',
  'reports/外山减面对照-72-73.jpg',
  '02-方案/74-云水九境-树皮纵纹疏密起伏.md',
  'reports/树皮疏密对照-73-74.jpg',
  '02-方案/75-云水九境-地表斑驳对比增强.md',
  'reports/地表斑驳对照-74-75.jpg',
  '02-方案/76-云水九境-花田成片阈值收敛.md',
  'reports/花田成片对照-75-76.jpg',
  '02-方案/77-云水九境-檐下接触影加深.md',
  'reports/檐下接触影对照-76-77.jpg',
  '02-方案/78-云水九境-树冠接地影加深.md',
  'reports/树冠接地影对照-77-78.jpg',
  '02-方案/79-云水九境-杏坡竹径微染强化.md',
  'reports/分区微染对照-78-79.jpg',
  '02-方案/80-云水九境-门楼瓦垄明暗节奏.md',
  'reports/门楼瓦垄对照-79-80.jpg',
  '02-方案/81-云水九境-月洞后树石互换补疏.md',
  'reports/树石互换对照-80-81.jpg',
  '02-方案/82-云水九境-路缘野花风姿错落.md',
  'reports/路缘野花对照-81-82.jpg',
  '02-方案/83-云水九境-潭面泡沫错向.md',
  'reports/潭面泡沫对照-82-83.jpg',
  '02-方案/84-云水九境-芦汀石涧微染强化.md',
  'reports/芦汀石涧微染对照-83-84.jpg',
  '02-方案/85-云水九境-灯顶潭沫圆盘错褶.md',
  'reports/灯顶潭沫对照-84-85.jpg',
  '02-方案/86-云水九境-中层远岫减面与阶段终评.md',
  'reports/中层远岫对照-85-86.jpg',
  '02-方案/87-云水九境-崖石色斑错落.md',
  'reports/崖石色斑对照-86-87.jpg',
  '02-方案/88-云水九境-花廊格扇漆光节奏.md',
  'reports/花廊格扇对照-87-88.jpg',
  '02-方案/89-云水九境-三时段与多档交叉复核.md',
  'reports/三时段交叉复核-89.jpg',
  '02-方案/90-云水九境-东池浮叶疏密错向.md',
  'reports/东池浮叶对照-88-90.jpg',
  '02-方案/91-云水九境-东池水纹涌动起伏.md',
  'reports/东池涌动对照-90-91.jpg',
  '02-方案/92-云水九境-东院林地细颗粒.md',
  'reports/东院林地对照-91-92.jpg',
  '02-方案/93-云水九境-近层远岫减面与体积余量.md',
  'reports/近层远岫对照-92-93.jpg',
  '02-方案/94-云水九境-山岚淡雾微增.md',
  'reports/山岚淡雾对照-93-94.jpg',
  '02-方案/95-云水九境-脚下接触影微加深.md',
  'reports/脚下接触影对照-94-95.jpg',
  '02-方案/96-云水九境-五分钟离线环线长测.md',
  '02-方案/97-云水九境-文档链接与证据索引复核.md',
  '02-方案/96-云水九境-五分钟离线环线长测.md',
  '02-方案/98-云水九境-当前画面总览与证据索引.md',
  'reports/九境总览-95.jpg',
  '02-方案/99-云水九境-近林笔刷覆盖微调.md',
  'reports/近林笔刷对照-95-99.jpg',
  '02-方案/100-云水九境-百号里程碑与交付复核.md',
  'reports/九境总览-99.jpg',
  '02-方案/101-云水九境-水面涌动幅度微增.md',
  'reports/水面涌动对照-99-101.jpg',
  '02-方案/102-云水九境-树皮石面细纹加深.md',
  'reports/树皮石纹对照-101-102.jpg',
  '02-方案/103-云水九境-中心外环过渡带微加宽.md',
  'reports/中心边界过渡对照-102-103.jpg',
  '02-方案/104-云水九境-树冠接地影微加深.md',
  'reports/树冠接地影对照-103-104.jpg',
  '02-方案/105-云水九境-水院池树构图挪位.md',
  'reports/水院池树对照-104-105.jpg',
  '02-方案/106-云水九境-松岭右松错位避让亭檐.md',
  'reports/松岭右松对照-105-106.jpg',
  '02-方案/107-云水九境-环线中段过渡走查.md',
  'reports/环线中段走查-107.jpg',
  '02-方案/108-云水九境-东院西缘苔石过渡裙边.md',
  'reports/东院西缘对照-107-108.jpg',
  '02-方案/109-云水九境-东院路侧花台冠幅收敛.md',
  'reports/东院花台对照-108-109.jpg',
  '02-方案/110-云水九境-青石御道玉泽微提.md',
  'reports/青石玉泽对照-109-110.jpg',
  '02-方案/111-云水九境-石板缝与倒角微提.md',
  'reports/石板缝倒角对照-110-111.jpg',
  '02-方案/112-云水九境-东院与铺装三时段交叉复核.md',
  'reports/三时段交叉复核-112.jpg',
  '02-方案/113-云水九境-地表斑驳与中档细纹微提.md',
  'reports/地表斑驳对照-111-113.jpg',
  '02-方案/114-云水九境-113版驻留与总览复核.md',
  'reports/九境总览-113.jpg',
  '02-方案/115-云水九境-冠层斑驳与水岸接触影微提.md',
  'reports/冠层水岸对照-113-115.jpg',
  '02-方案/116-云水九境-近林簇叶横向柔光.md',
  'reports/簇叶横向柔光对照-115-116.jpg',
  '02-方案/117-云水九境-脚下与檐下接地影再沉一档.md',
  'reports/接地影对照-116-117.jpg',
  '02-方案/118-云水九境-岸石色斑与潭沫路缘微提.md',
  'reports/岸石潭沫对照-117-118.jpg',
  '02-方案/119-云水九境-暗部边缘落瓣与水绢微形.md',
  'reports/微形对照-118-119.jpg',
  '02-方案/120-云水九境-百二十号阶段复核与总览.md',
  'reports/九境总览-119.jpg',
  '02-方案/121-云水九境-近树冠轮廓错相微增.md',
  'reports/近树冠错相对照-119-121.jpg',
  '02-方案/122-云水九境-瓦垄格扇与圆盘折皱微提.md',
  'reports/瓦垄格扇对照-121-122.jpg',
  '02-方案/123-云水九境-环线中段复走查.md',
  'reports/环线中段复走查-123.jpg',
  '02-方案/124-云水九境-122版三时段交叉复核.md',
  'reports/三时段交叉复核-124.jpg',
  '02-方案/125-云水九境-路缘灌丛与地表色差微提.md',
  'reports/路缘灌丛对照-122-125.jpg',
  '02-方案/126-云水九境-高档地表图集与岩斑微增.md',
  'reports/地表图集对照-125-126.jpg',
  '02-方案/127-云水九境-地表干湿色斑与花田连贯微提.md',
  'reports/干湿花田对照-126-127.jpg',
  '02-方案/128-云水九境-芦汀苇荡疏密再收敛.md',
  'reports/苇荡疏密对照-127-128.jpg',
  '02-方案/129-云水九境-风动幅度与水绢横波微提.md',
  'reports/风动水绢对照-128-129.jpg',
  '02-方案/130-云水九境-129版驻留与总览复核.md',
  'reports/九境总览-129.jpg',
  '02-方案/131-云水九境-山腰雾带再柔一档.md',
  'reports/山岚雾带对照-129-131.jpg',
  '02-方案/132-云水九境-岸缘花晕与坡面细斑微提.md',
  'reports/岸缘细斑对照-131-132.jpg',
  '02-方案/133-云水九境-东池宝树冠顶入画收敛.md',
  'reports/东池宝树对照-132-133.jpg',
  '02-方案/134-云水九境-远岫雾带与错峰微调.md',
  'reports/远岫错峰对照-133-134.jpg',
  '02-方案/135-云水九境-灯座接地影微加深.md',
  '02-方案/136-云水九境-树皮与白石细纹再提半档.md',
  '02-方案/137-云水九境-路缘明度与格扇漆光微提.md',
  '02-方案/138-云水九境-137版驻留与总览复核.md',
  'reports/九境总览-137.jpg',
  '02-方案/139-云水九境-水面宽幅明暗起伏.md',
  'reports/水面宽幅对照-137-139.jpg',
  '02-方案/140-云水九境-三时段与中段回归复核.md',
  'reports/三时段与中段复核-140.jpg',
  '02-方案/141-云水九境-坡面裸岩与干湿分色微提.md',
  'reports/坡面干湿对照-139-141.jpg',
  '02-方案/142-云水九境-东院西缘苔石权重微提.md',
  'reports/东院裙边权重对照-140-142.jpg',
  '02-方案/143-云水九境-水面波群与潭沫微提.md',
  '02-方案/144-云水九境-叠泉崖松错开水绢.md',
  'reports/叠泉崖松对照-143-144.jpg',
  '02-方案/145-云水九境-144版驻留与总览复核.md',
  'reports/九境总览-144.jpg',
  '02-方案/146-云水九境-东院西缘苔石裙边扩幅.md',
  'reports/东院裙边扩幅对照-142-146.jpg',
  '02-方案/147-云水九境-三时段与中段复核.md',
  'reports/三时段与中段复核-147.jpg',
  '02-方案/148-云水九境-器物折皱与饰面微提.md',
  '02-方案/149-云水九境-叠泉水绢横波与崖石色斑微提.md',
  'reports/叠泉水绢崖石对照-148-149.jpg',
  '02-方案/150-云水九境-近林笔刷覆盖与冠层水岸微提.md',
  'reports/近林笔刷对照-149-150.jpg',
  '02-方案/151-云水九境-中心外环暖石过渡带收口.md',
  'reports/中心外环过渡对照-147-151.jpg',
  '02-方案/152-云水九境-树冠错相与远岫轮廓微提.md',
  'reports/树冠远岫对照-151-152.jpg',
  '02-方案/153-云水九境-152版驻留与总览复核.md',
  'reports/九境总览-152.jpg',
  '02-方案/154-云水九境-东路花台避开中段近镜.md',
  'reports/东路花台避让对照-151-154.jpg',
  '02-方案/155-云水九境-东院路侧花台错开望水视线.md',
  'reports/东院花台退远对照-154-155.jpg',
  '02-方案/156-云水九境-月洞北途近石上坡落位.md',
  'reports/月洞北途近石对照-155-156.jpg',
  '02-方案/157-云水九境-近地细纹与山岚岸色微提.md',
  'reports/近地细纹山岚对照-156-157.jpg',
  '02-方案/158-云水九境-157版三时段与中段复核.md',
  'reports/三时段与中段复核-158.jpg',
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
  captureLabel: label,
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
