# AGENT_TODO.md · 探索任务清单

> 按项推进，一项做完并验证后再进入下一项。用「开始 / 继续」推进，或用「选项 X」做决策。
> 状态标记：`[ ]` 待办 · `[~]` 进行中 · `[x]` 完成 · `[!]` 阻塞
> **2026-11-12 决策：技术路线选 C，按长期维护的中型项目执行。规范见 `02-方案/04-工程化架构设计.md`。**

**多人同图入口**：按 [技术规划与 TODO](02-方案/24-多人同图-技术规划与TODO.md) 推进 MP1–MP5；该文档维护多人验收状态，不替代单机性能与设备验收队列。

---

## 阶段 0 · 资料沉淀（已完成，已推送工蜂）

| # | 任务 | 状态 | 产出 |
|---|---|---|---|
| 0.1 | 建立目录结构、复制参考原件并校验 MD5 | [x] | `00-原文件/几猫国产3A大作2.html` |
| 0.2 | 写项目规范与红线 | [x] | `AGENT.md` |
| 0.3 | 写索引与口径说明 | [x] | `README.md` |
| 0.4 | 写可复跑分析脚本，导出机器可读数据 | [x] | `03-工具/scan_single_html.py`、`04-数据/*` |
| 0.5 | 参考游戏技术拆解（三问三答 + 全量证据） | [x] | `01-分析/01-参考游戏技术拆解.md` |
| 0.6 | 原工程 36 模块架构还原 | [x] | `01-分析/02-原工程架构还原.md` |
| 0.7 | 可复用资产三档清单 | [x] | `01-分析/03-可复用资产清单.md` |
| 0.8 | 技术路线与选型、探索框架、合规红线 | [x] | `02-方案/*.md` |
| 0.9 | 纳入 Git、建工蜂私有仓库并推送 | [x] | `dengjue500/wangshangsimiao`，`main`，提交 `2e041d1` |

---

## 阶段 1 · 定方向（✅ 2026-11-12 已全部定稿）

| # | 任务 | 状态 | 说明 |
|---|---|---|---|
| 1.1 | **确认题材边界** | [x] | **按红线文档建议定稿**：文化空间 / 建筑美学 / 静观漫游；不做仪式、经文、募捐、战斗、真实寺名 |
| 1.2 | **选玩法方向** | [x] | **① 自由漫游+光影时序 为主线，② 建筑导览 为辅线，④ 静观音景 作氛围底座** |
| 1.3 | **选技术路线** | [x] | **已定 C：Vite + TypeScript + three + 单文件插件，双产物构建**；决策留痕见 `02-方案/01-技术路线与选型.md` 第 6 节 |
| 1.4 | 确定 M1 验收标准 | [x] | 定稿见 `02-方案/02-寺庙游戏探索框架.md` 第 6 节：第三人称庭院 + 晨/午/暮 + 天气切换 + ≥4 条建筑说明 |
| 1.5 | 决策写回 `02-方案/` | [x] | 定稿记录与技术影响见 `02-方案/02-寺庙游戏探索框架.md` 第 5、7 节 |
| 1.6 | 工程化架构设计定稿（C 路线落地规范） | [x] | `02-方案/04-工程化架构设计.md` |

> ⚠️ 阶段 1 已定稿，**自阶段 2.B 起进入内容开发**；一切内容仍受 `AGENT.md` 第 2 节红线与
> `check:content` 门禁约束。执行口径（时段切换 / 单庭院 / 写意调性 / 键鼠优先）见框架文档第 5 节。

---

## 阶段 2.A · 工程底座（C 路线，本轮推进）

| # | 任务 | 状态 | 说明 |
|---|---|---|---|
| 2.A1 | 初始化 npm 工程：Vite / TypeScript strict / ESLint / Prettier / Vitest | [x] | `package.json` + `package-lock.json` 入库 |
| 2.A2 | `src/` 数字前缀分层骨架 + 模块入口 + 路径别名 | [x] | 00-types … 99-boot，32 个源文件 |
| 2.A3 | 双产物构建：`build`（site）/ `build:single`（单文件内联） | [x] | `vite.config.ts` 按 mode 切换；单文件 549,981 字节 |
| 2.A4 | 架构门禁 `check-layers.mjs`：单向依赖 / 循环依赖 / 浏览器 API 越界 | [x] | 零第三方依赖，51 条内部 import 零违规 |
| 2.A5 | 离线产物校验 `verify-single.mjs`：零外链断言 + 体积/MD5 | [x] | 8 项断言通过，报告写 `reports/`（不入库） |
| 2.A6 | 内容红线词门禁 `check-content.mjs` | [x] | 37 词 / 35 文件（含产物），零命中 |
| 2.A7 | 核心层单测 + 门禁脚本 fixture 自测 | [x] | 6 文件 / 53 用例，含画质决策矩阵 13 例 |
| 2.A8 | `npm run verify` 全链路跑通 + CI 配置 | [x] | 全绿；`.gitlab-ci.yml` 复用同一命令 |
| 2.A9 | 更新 `README.md` / `AGENT.md` / `CHANGELOG.md`，提交推送 | [x] | |

---

## 阶段 2.B · M1 运行时骨架（方向已定稿，按定稿展开）

> **执行规范：`02-方案/05-阶段2B-M1运行时骨架实施规范.md`（文档驱动）**。
> 每项动手前先核对规范对应小节；实现与规范冲突时先改规范再动代码；
> 完成一项 = verify 全绿 + 回写规范验收清单 + 更新本表状态，然后才进入下一项。

| # | 任务 | 状态 | 说明 |
|---|---|---|---|
| 2.B1 | 完整 `01-shared` 配置层：庭院尺寸、时段光照、天气、**建筑说明文案**集中管理 | [x] | 规范第 2 节；文案表 M1 ≥ 4 条，逐条过红线；拒绝硬编码 |
| 2.B2 | `04-engine` 完整渲染器、画质档位、UA 降级、无 WebGL 兜底 | [x] | 规范第 3 节；含 `06-world` LightingRig / SkyDome；URL/视觉人工验收待后续 |
| 2.B3 | `99-boot` 完整装配：URL 参数、固定种子、事件总线、错误上屏 | [x] | 规范第 4 节；错误层手工抛错验收待人工 |
| 2.B4 | `07-systems` **第三人称角色 + 跟随相机 + 键鼠输入** + 碰撞（不做射击） | [x] | 规范第 5 节；`InputSource` 抽象 + 键鼠实现；触屏复用同一接口、M1 后接入；9 个测试文件 / 71 个用例通过 |
| 2.B5 | UI 底座 + **建筑说明面板**：参考件 CSS 提炼 token，HUD 重做，靠近构件触发说明 | [x] | 规范第 6 节；事件 `guide:show/hide`；不做弹窗打断漫游；10 个测试文件 / 73 个用例通过 |
| 2.B6 | 首个庭院场景 + 晨/午/暮时段光影 + 一项天气切换（M1 最小闭环） | [x] | 规范第 8 节；程序化庭院、CanvasTexture 材质、主殿/围墙碰撞和静态视觉主体已接入；11 个测试文件 / 76 个用例通过 |

**本阶段新增定稿**（详见规范第 1.2 节）：M1 天气选雾（W1）、时段三档离散预设手动切换（W2）、
庭院 44 × 34 米（W3）、导览纯距离触发（W4）、角色极简人形胶囊 + 头部（W5）。

---

## 阶段 3 · 内容与氛围

| # | 任务 | 状态 | 说明 |
|---|---|---|---|
| 3.1 | 程序化建筑构件：台基、柱列、斗拱意象、屋檐、庭院铺装 | [x] | 规范见 `02-方案/06-阶段3-内容与氛围实施规范.md`；主殿檐下 5 组 × 3 层斗拱意象已接入并通过走查 |
| 3.2 | 程序化材质：木、石、瓦、纸、苔痕，用 `CanvasTexture` / `DataTexture` | [x] | 规范见 `02-方案/06-阶段3-内容与氛围实施规范.md`；纸面屏风与铺装苔痕已接入并通过走查 |
| 3.3 | 天气与光照：晨昏、雨、雪、雾、体积光 | [x] | 规范见 `02-方案/06-阶段3-内容与氛围实施规范.md`；雨效已接入，雪与体积光后置 |
| 3.4 | 程序化环境音：风、雨、檐铃、脚步、远处环境声（**非诵经、非法会音**） | [x] | 规范见 `02-方案/06-阶段3-内容与氛围实施规范.md`；手势门控自然声床已接入 |
| 3.5 | 铭牌/匾额/说明文字（**纯建筑与文化介绍，不引经文**） | [x] | 规范见 `02-方案/06-阶段3-内容与氛围实施规范.md`；主殿实体说明牌已接入并通过走查 |
| 3.6 | 多层寻路 + `walktest` 自动走查，验证场景可通行 | [x] | 规范见 `02-方案/06-阶段3-内容与氛围实施规范.md`；配置路线覆盖庭院、台基和侧向回廊 |

---

## 阶段 4 · 验收与沉淀

| # | 任务 | 状态 | 说明 |
|---|---|---|---|
| 4.1 | 断网双击实测 + DevTools Network 复核零外链 | [x] | 规范见 `02-方案/07-阶段4-验收与沉淀实施规范.md`；静态扫描与 `file://` Network 走查通过 |
| 4.2 | 移动端 / 低端机 / 减动效 / 无 WebGL 四项兜底验证 | [x] | 规范见 `02-方案/07-阶段4-验收与沉淀实施规范.md`；触控区、低端、减动效、无 WebGL 均通过 |
| 4.3 | 体积与帧率检查，必要时裁 Three.js 未用模块 | [x] | 单文件 612,140 字节；Tabbit high/low 120 帧采样均超过 100 FPS，无需裁剪 |
| 4.4 | 按 P0/P1 做一轮代码审查（审查阶段不改代码） | [x] | 只读审查完成：P0/P1 均无阻塞项，审查期间未修改源码 |
| 4.5 | 沉淀 skill / 复用文档，记录踩坑 | [x] | README、CHANGELOG 与阶段 4 验收规范已同步，含复跑命令和踩坑口径 |
| 4.6 | 若计划对外发布：单独做合规评估（**探索期不做**） | [!] | Phase 2.1 送审材料准备、2.2 当前事实预填已完成，详见 `02-方案/08`、`02-方案/29`；拟交付范围仍待负责人确认，尚未对外送审，仍需专业书面意见，保持阻塞 |

---

## 当前状态与下一步

**2026-12-06 · 苍林微光水院（苔岸与暖亭待复看）**：沿用已认可的冠缘、蕨叶和暮色水纹，补上岸后苔地、檐灯，并解决走近亭时远山消失。主体格局、游线和边界不动；对照图和原速视频已送下载目录顶层。见[31 号方案](02-方案/31-环境美术计划-苍林微光水院.md)。

**2026-12-05 · 园境画面（核心莲池首样获认可）**：核心东莲池已做花叶疏密、斜向水面留白和局部冠叶处理，主体格局与游线不动；同机位图和 8 秒原速对照已送下载目录顶层，用户认可并要求提交推送。见[30 号方案](02-方案/30-国风园境画面优化计划.md)。

**2026-12-04 · 园境画面（入口首样）**：已按 30 号方案换用入口哑光铜饰面；同机位图片和 8 秒原速对照视频已送到下载目录顶层。

**2026-12-04 · 海青慢步与布色**：用户已认可并要求提交，`57f9297` 已推送。地面步速 1.25 m/s，默认海青为深褐；相同输入 4 秒实测由 9.60 m 降至 5.00 m。见 [26 号方案 · 第十二轮](02-方案/26-人物形象与游历动作视觉计划.md#第十二轮实现记录地面慢步与深褐布色2026-12-04)。

**2026-12-04 · 海青步行持手**：双手按参考图低叠于腹前，地面起停和转向不摆臂；斜前方与默认背影的 64 帧同步对照已核对。对照图和短片均在复看设备下载目录顶层，待复看。见 [26 号方案 · 第十一轮](02-方案/26-人物形象与游历动作视觉计划.md#第十一轮实现记录海青步行时的腹前持手2026-12-04)。

**2026-12-04 · 海青版型**：已按服装参考重裁右衽宽襟、垂袖和踝上长袍，64 相位抽查未见裤腿穿出袍面。参考款与实装对照图、展臂与步行短片已送到复看设备下载目录顶层，待用户复看。见 [26 号方案 · 第十轮](02-方案/26-人物形象与游历动作视觉计划.md#第十轮实现记录按服装参考重裁海青2026-12-04)。

**2026-12-04 · 访客短发**：默认背影的水平发际已改为从耳后收向后颈，正面保留侧扫刘海和眉眼留白。同机位三视图与 6.4 秒环视短片已放到复看设备的下载目录顶层，待用户复看。见 [26 号方案 · 第九轮](02-方案/26-人物形象与游历动作视觉计划.md#第九轮实现记录耳后至颈后的短发轮廓2026-12-04)。

**2026-12-03 · 访客衣着**：已接顺海青袍下的裤脚和布鞋，整鞋通过 64 相位接地回归；同一步相对比图和步行短片已放到复看设备的下载目录顶层，待复看。见 [26 号方案 · 第八轮](02-方案/26-人物形象与游历动作视觉计划.md#第八轮实现记录裤脚鞋口与落脚轮廓2026-12-03)。

### 2026-11-13 · 六阶段优化

- [x] 已认可版本 commit + push：`ab591f6`，工蜂 `main`。
- [x] 建立总路线图与 Phase 1–6 独立实施文档，入口：`02-方案/10-极乐世界-六阶段优化路线图.md`。
- [x] Phase 1：四景点性能基线与索引合批完成；high 静态几何缓冲 96.70 → 35.53 MiB（-63.26%），同机位截图一致，93 个测试与离线回归通过。
- [x] Phase 2：屋檐/柱础/台阶/造像与材质精修完成，消除台面共面闪烁；101 个测试、12 张近景截图、离线和触控模拟验收通过，high/low 提交三角形减少 1.77% / 12.87%。
- [x] Phase 3：稳定植物布局、错层树冠、曲面莲叶、珠网连接与 GPU 轻风；107 个测试、三光阴近景、离线/减动效/触控验收通过。high/low 提交三角形 +7.59% / +0.21%，静态缓冲 +3.26% / +2.28%，均在预算内；high 全境 p95 回退已记录。
- [x] Phase 4：选定 48 米分块，固定远景重合批、独立相机 LOD、反射限频/失效、像素预算与共享资源释放；主殿/宝林 high 更新帧三角形 -67.54% / -53.05%，low -53.55% / -39.12%。121 个测试、离线/触控/减动效、四次同文档重挂通过；真机长测待 Phase 6 补验。
- [x] Phase 5：统一空气透视、檐下补光、柱础接触影、错层远景、3.2 秒可中断光阴与三环境图缓存；125 项测试、24 张画面检查、离线/触控/减动效与资源归零通过。严格无长帧目标尚未完全达成，已记录并交接。
- [x] Phase 6 实现与本机验收：导航碰撞、曲线游览、区域音景、输入生命周期与四种触控布局完成；135 测试、最终离线、资源归零及真实 30 分钟可见桌面长测通过。六阶段操作/证据索引已整理。
- [ ] 六阶段遗留验收：按下方 A→B→C→D 队列关闭 high 长帧、真实手机及原生生命周期项目；实施与完成标准见 [后续优化方案](02-方案/18-后续优化-性能收敛与真机验收.md)。

### 2026-11-14 · 大世界长期计划启动（阶段 0/1）

- [x] 用户确认 [长期工作计划](02-方案/19-长期工作计划-大世界第三人称与性能验收.md) 方向：可步行+可飞行的第三人称超大尺度建筑园林漫游。
- [x] 阶段 0 基线盘点完成：`npm run verify` 全绿基线、输入/相机/取证工具现状记入 `02-方案/20` 第 1 节。
- [x] 阶段 1 第三人称交互原型实现：`?cam=third` 启用；左键拖拽环视 + 轻点阈值、`LandAvatar` 程序化角色、弹簧臂跟随相机 + 限频遮挡回拉；29 文件 / 168 用例全绿，单文件 811,882 字节零外链。实施规范见 [阶段 1 实施规范](02-方案/20-阶段1-第三人称交互原型实施规范.md)。
- [ ] 阶段 1 关闭条件：用户桌面浏览器人工确认手感（左键环视、WASD、滚轮、遮挡回拉、切游览角色隐藏）。
- [ ] A4 长帧复测、B0 真机、C0 生命周期：保持未通过/阻塞，不因新功能开始而关闭。

### 2026-11-14 · 阶段 2 实现与验收

- [x] 按用户指示先更新阶段记录与实施规范；远端集成分支是 `main`，不存在 `master`，本轮沿用仓库主干，不创建额外分支别名。
- [x] 阶段 2 实施规范定稿：`02-方案/21-阶段2-飞行状态与导航信息实施规范.md`。
- [x] 阶段 2 代码与自动验收：`?cam=third` 下实现有界飞行、起降净空检查、安全降落、键鼠/触控升降及低频导航 HUD；默认第一人称键位和导航显示不变。
- [x] 阶段 2 `npm run verify` 全绿：30 文件 / 181 用例；单文件零外链静态断言通过。headless 浏览器确认实际场景从地面爬升至 42m、HUD 更新并安全落地；不等同于人工手感或真机验收。
- [~] 阶段 2 用户手感确认待补；触控升降有自动化指针事件覆盖，真实手机/B0 持续性能仍按设备阻塞处理。详细验收口径见 21 号规范。
- [!] 阶段 1 人工手感未确认：按用户要求不阻塞阶段 2，但仍保持未关闭。

### 2026-11-14 · 导航纠错与阶段 3 设计启动

- [x] 修正阶段 2 导航方位：出生点 `(0, 85)` 按北向 `-Z` 应显示“南侧入口”；新增坐标回归测试，全量 182 项测试及门禁/双构建通过，离线 headless Chrome smoke 确认 HUD 文案。
- [~] 阶段 3 空间设计草案已写入 `02-方案/22-阶段3-大世界空间与内容分区设计.md`：720 × 720m、3 × 3 区域、48m cell 是候选，不是已批准/已实现尺寸；等待用户评审后再开始灰盒代码。
- [ ] 阶段 1/2 用户手感、A4 长帧、B0 真机和 C0 生命周期仍按长期计划保持未关闭/阻塞。

### 2026-11-15 · 阶段 3 原型验收与阶段 4 启动

- [x] 用户授权 720 × 720m / 3 × 3 作为灰盒候选基线；实现中心庭园 + 东侧水院跨区灰盒、区域与门户元数据、稳定 cell 原点、区域 seed 派生、导航/碰撞和第三人称飞行边界。最终地图尺寸仍待密度与设备数据复核，其余七区未生成。
- [x] 阶段 3 固定路线自动验收：进入东区、跨桥/折返、回到中心、左键快速转向、步行/飞行及 X/Z 边界；离线 Chrome 零运行时异常/HTTP(S) 请求，默认第一人称加载、步行和 HUD/飞行入口回归通过。
- [x] `npm run verify` 全绿（31 个测试文件 / 194 项）；单文件 832,063 字节，MD5 `612d881a3d606db94b9118643d5e1bf5`。24m/48m cell 归属与 SwiftShader 单次结构对照见 22 号方案；不代表真机性能。
- [~] 阶段 4 运行时原型已接入：东区姿态驱动规划/有界队列（并发 2、排队 14、单次最多 16，均为临时值）、同步构建按更新批次节流、第三人称核心构建分帧和 PMREM 图集并行启动均有自动/桌面回归。2026-11-25 用户确认的东区试作已实现 5 组双树花台与桥至主路铺装支路，24m/48m cell 边界、连续性、地基切分和释放回归通过；全量 49 文件 / 314 项测试、类型/门禁、双构建及单文件静态检查通过。Chrome headless SwiftShader low/high 固定姿态复拍见 23 号规范，主路机位 draw calls 增加 12–14、桥北连接机位增加 2；另完成 CDP 键盘固定步进、headed AMD WebGL2 连续 RAF 键鼠路线及同位点 cell 重载 smoke。固定朝向下 cell key 集合重复一致、队列稳定，返核心 `0/0`；`renderer.info`/GL buffer 总量受静态 LOD 首次渲染影响，不作为 cell 回收或 VRAM 结论。报告与限制见 23 号规范。桌面自动化不替代人工游玩/视觉评审或性能验收；灰盒整体密度/构图、目标设备与原生 C0 仍待验收。
- [!] 阶段 1/2 人工手感、A4、B0 真机及 C0 生命周期继续保持未关闭/阻塞。

### 2026-11-16 · 第三人称首次核心构建分帧接线

- [x] 将造像、庭园、植被分区和静态 cell flush 接入可取消的世界构建 generator；`?cam=third` 显示首屏 loading 并经 RAF 切片驱动，默认第一人称继续同步消费同一确定性步骤。
- [x] 首次材质构建按小块生成纹理、叶脉/纹饰/匾额按步骤让帧；PMREM 环境图逐张烘焙。取消路径覆盖像素处理中断、已生成纹理和已装配材质的释放；环境烘焙中途也清理已完成的目标。
- [x] `FrameBudgetDriver` 覆盖首次绘制让出、时间切片、单步超预算及阶段标签统计、暂停/恢复与取消关闭 generator；world abort 继续负责 builder pending 几何和部分场景树。
- [x] `npm test`：40 个测试文件 / 243 项通过；typecheck、分层/内容门禁、改动文件 ESLint/Prettier、双构建和单文件离线断言通过。单文件 857,014 字节，MD5 `daa22e957ff4cd3d17918ea9082b2293`。完整 `npm run verify` 仍被未改宣传目录两个 ESLint 错误阻挡。
- [x] headed Firefox 160 / WebGL2 桌面 smoke：保留 blur=0、直接 ImageData、庭园布局/实例边界分步；静态 cell attributes/index 改为最多 16 个输入几何一批复制，取消时回收部分输出，仍输出单网格。三次诊断 build 中位数基本持平（11.91→11.95s），>6ms 步骤中位数 21→15，最长 37/39/38ms（PMREM）。最终单文件第三人称 `buildMs=12,427ms`，第一人称 `buildSteps=0`；均无 fatal/异常/HTTP(S) 资源，dispose 后 DOM/canvas 清零。视觉与详细记录见 23 号规范。桌面 smoke 不代表目标设备性能或人工手感通过。
- [x] 核对 Three r187 PMREM：公开 `fromScene()` / `fromCubemap()` 均同步完成整张图预滤波；逐面源捕获不能拆开逐 mip 预滤波。分 mip 需依赖未公开内部 API 或维护 Three fork，本轮不接入；详见 23 号规范。
- [!] 6ms 仅是主线程调度切片，不是设备帧时保证；单次 PMREM 烘焙仍不可抢占，桌面 smoke 不能关闭 A4、B0、C0，也不代表阶段 1/2 人工手感通过。阶段 4 保持未关闭。

### 2026-11-16 · 大型屋顶/造像几何分块变换候选

- [x] 屋顶、屋顶 underside、造像 robe/head 改为转移调用方拥有的临时几何，由 `LandBuilder.shapeOwnedSteps()` 原地按 256 顶点块应用仿射变换；成功后由 builder 接管，取消/异常路径释放几何。保留第一人称同步消费同一 generator 的行为；未接入的复制式 `shapeSteps()` API 已删除。
- [x] 变换结果与 Three 仿射变换逐属性回归（含 position/normal/tangent/UV/index、cell 归属），并覆盖分块取消释放。全量 40 个测试文件 / 245 项通过；typecheck、分层/内容门禁、改动文件 ESLint/Prettier、站点/单文件双构建和单文件离线断言通过。
- [x] 最终单文件 headed Firefox 160 / WebGL2：第三人称 `buildMs=12,488ms`、745 构建帧、13,981 steps、最长单步 36ms（PMREM）；第一人称同步 `syncMs=4,361ms`、`buildSteps=0`。两者无 JS 错误及 HTTP(S) 请求，dispose 后 canvas 与 `#app` 子节点为 0。单文件 858,284 字节，MD5 `97764a81675c0fcdd1da07fbf236a42c`。
- [x] 选择 256 顶点块以增加取消安全点；三次诊断 `buildMs=12,429/12,268/12,299ms`、frames `736/731/731`、steps `13,981`、最长单步 `31/37/31ms`（PMREM）。总耗时没有可证实的稳定收益，变换步骤偶尔仍略超 6ms；该选择是取消粒度与分块开销的折中，不代表长帧通过。第一人称同视点旧截图对比 RGB MAE `0.212/255`、max-channel 差异 >10 像素占比 `0.523%`；仅为本机单视点图像回归，不是人工视觉/手感验收。
- [!] 全仓 `npm run lint` / `npm run format:check` 仍被未改动的 `05-宣发` 目录文件阻挡；本轮不改无关宣传素材。A4、B0、C0、阶段 1/2 人工手感和阶段 4 验收保持未关闭。

### 2026-11-16 · 非 PMREM shape clone 分配收敛

- [x] 诊断模式对同步 `LandBuilder.shape()` 每 16 次采样一次，将 matrix、clone、apply、bounds、batch route 子耗时附入慢步骤；关闭诊断时不调用计时器。采样显示 clone 偶发承担整段 7–10ms，主要与临时几何克隆分配相关；据此只转移已确认一次性拥有的 geometry，缓存共享模型仍保留 clone 路径。
- [x] 新增同步 `shapeOwned()`，并将 generator 中栏础、柱身截面、台阶、匾额、檐口、造像 pedestal/sleeves、树干/枝段的临时几何转移到 builder；`ring()` / `rod()` 也不再创建克隆副本。长 generator 资产仍按 256 顶点块 yield，取消时由 builder 回收。共享瓦件、莲瓣/珠粒和 TubeGeometry cache 未转移。
- [x] 校正后的同机 Firefox 160 / WebGL2 / high / 1280×714 / DPR 1 baseline/candidate 交错 A/B 各三次。基线已恢复旧 `ring()` / `rod()` clone+dispose 路径，并使用同一 shape 采样诊断。baseline `buildMs=12,368/12,446/12,496ms`（中位 12,446）、frames `732/734/744`；candidate `11,578/11,342/11,325ms`（中位 11,342，约 -1,104ms / -8.9%）、frames `686/676/674`。steps `13,981→14,008`；>6ms steps 分别 `12/9/14` 与 `11/5/12`。最大单步仍是 PMREM（baseline `36/43/42ms`，candidate `43/39/41ms`）。这是单机 dev 诊断结果，不代表目标设备收益或帧时通过。
- [x] 校正后同机第一人称 high dawn A/B 截图 RGB MAE `0.03072/255`、max-channel 差异 >10 的像素占比 `0.0762%`；仅为单视点图像回归。最终单文件 smoke：第三人称 `buildMs=11,574ms`、689 构建帧、14,008 steps、最长 31ms（PMREM）；第一人称 `syncMs=4,032ms`、`buildSteps=0`。无 JS 错误/HTTP(S) 请求，dispose 后 canvas 与 `#app` 子节点清零。
- [x] 全量 40 个测试文件 / 247 项通过；typecheck、分层/内容门禁、改动文件 ESLint/Prettier、双构建和单文件离线断言通过。单文件 859,085 字节，MD5 `7e4dd96c3e67fe0454c84b3bae13f4c7`。校正 A/B 记录、截图和 smoke JSON 在忽略目录 `/tmp/opencode/shape-owned-ab/`、`/tmp/opencode/shape-owned-ab.json`、`/tmp/opencode/owned-one-shot-final-smoke/`；原受污染数据已替换。
- [!] 全仓 lint/format 仍受未改宣传文件阻挡；PMREM 与部分共享 TubeGeometry 步骤仍不可抢占。A4/B0/C0 和阶段 1/2 人工手感验收继续未关闭；本轮数据不调整 6ms/设备预算。

### 2026-11-17 · 共享几何变换延后到静态合批

- [x] Builder 的 box/cylinder/sphere/tube/rod 缓存源不再在每次提交时 clone+apply；将只读源与实例 Matrix4 记入 cell part，在最终 cell 合并时直接写入目标属性数组并变换 position/normal/tangent。大于 256 顶点的源按块 yield，最终仍合成原有 material/cell 网格，不改变 draw-call 合批结构。
- [x] 明确资源所有权：root Builder 缓存源在 flush/abort 结束时释放；远景 LOD 子 Builder 转交时每个唯一共享源最多克隆一次，由父 Builder 保留至合并/取消；borrowed 源从不被原地变换。覆盖 primitive/tube/rod 与 Three 矩阵结果逐属性一致、缓存 clone 次数、far LOD 转交/取消释放及共享 Tube flush 中途取消。
- [x] 同机 Firefox 160 / WebGL2 / high / 1280×714 / DPR 1 交错 A/B 三次，baseline `1f3caa2`。buildMs baseline `11,576/11,393/11,555ms`（中位 11,555），candidate `7,033/6,894/6,632ms`（中位 6,894，约 -4,661ms / -40.3%）；frames 中位 `688→408`，steps `14,008→14,022`。>6ms steps 为 `9/7/8→13/8/13`，并未减少；最长仍是 PMREM（baseline `42/29/38ms`，candidate `45/40/40ms`）。这些是本机 debug/dev 诊断结果，不是目标设备验收或帧时通过。
- [x] 减动效 high dawn 第三人称同视点像素回归 MAE `0/255`、max-channel >10 像素占比 `0%`。单文件 headed Firefox smoke：第三人称 `buildMs=6,893ms`、408 帧、14,022 steps、最长 37ms（PMREM）；第一人称 `syncMs=2,396ms`、`buildSteps=0`。无 JS 错误/HTTP(S) 请求，dispose 后 canvas 与 `#app` 子节点归零。单文件 860,917 字节，MD5 `73fa3ac66133603345925b91c3105171`。
- [x] 全量 40 个测试文件 / 251 项通过；typecheck、分层/内容门禁、改动文件 ESLint/Prettier、双构建和单文件离线断言通过。数据在忽略目录 `/tmp/opencode/shared-shape-ab-final.json`、`/tmp/opencode/shared-shape-ab/reduced/`、`/tmp/opencode/shared-shape-final-smoke/`。
- [!] >6ms 步骤数量未下降且 PMREM 长步仍存在；全仓 lint/format 及 A4/B0/C0、阶段 1/2 人工手感验收依旧未关闭。不要据本机总构建耗时收益调整切片/设备预算或宣称验收通过。
- [!] 后续归因实验（2026-11-17）：临时把诊断慢步样本上限从 12 提到 32 后，一次候选运行 `buildMs=6,697ms`、max step `32ms`（PMREM）；其后可见的峰值包括 `materials:stone:pixels=13ms` 与若干 deferred Box/Cylinder shape `6–8ms`。其他 A/B 次数中 >6ms 总量在 5–15 间波动，表明这是受机器/GC/driver 影响的桌面诊断计数，不适合作为单独验收指标；诊断上限已恢复 12。Three r187 的 `PMREMGenerator.fromScene()` 是同步调用，内部连续渲染 cube faces 与预滤 mip；当前 size 已为其最小 256，blur=0 已避开额外 blur pass，公开 API 没有可逐 mip yield 的 fromScene 接口，因此不碰私有 API/fork。
- [!] 两项未保留实验：复用 transformed-bounds scratch 的交错三轮 build 中位数 `6,823→6,820ms`，无总耗时改善且长步计数波动；把变换块从 256 降至 128 后，steps `14,022→16,234`、build 中位 `6,818→6,965ms`，取消更细但没有性能收益；另一个无 subarray wrapper 的直接变换候选 build 中位 `6,597→6,958ms`。均已撤回，保留 256 顶点策略。详细 JSON 在 `/tmp/opencode/shared-shape-overbudget-32.json`、`/tmp/opencode/shared-bounds-ab.json`、`/tmp/opencode/shared-chunk128-ab.json`、`/tmp/opencode/shared-transform-ab.json`。
- [!] 材质像素后续实验（Firefox 160 / WebGL2 / high / 1280×714 / DPR 1 交错三轮）：内联等价 `Rng.range(-13,13)` 运算并提取 base 通道后 build 中位 `6,688→6,698ms`、steps 不变、>6ms 中位 `9→11`；将纹理像素块从 8 行缩为 4 行后，build 中位 `6,795→6,762ms`（无稳定差异）、steps `14,022→14,342`、frames 中位保持 399、>6ms 中位 `9→11`。两项实现均撤回，维持原像素与 8 行切片；测试保留并扩充为逐值校验首个完整 8 行 / 4,096 像素块。样本 `/tmp/opencode/material-noise-ab.json`、`/tmp/opencode/material-rows4-ab.json`。

### 2026-11-17 · 第三人称预烘焙 PMREM 图集原型

- [x] 以公开 PMREM 读回 API 导出 dawn/noon/dusk 三组 RGB half-float 六级 mip，打包为随单文件内联的 gzip；运行时分片解码 Paeth、还原到 RGBA `DataTexture` 2D 面图集，并手动跨面双线性与 LOD 采样。资源 gzip `1,426,384 B`，解压 `9,434,880 B`，half 数据往返逐位一致；不使用 Three 私有运行时 API。
- [x] 只在 `?cam=third` 异步读取候选；base64、gzip 和 Paeth 分片响应取消，资源释放幂等。离线 Firefox 160 / WebGL2 smoke：第三人称 `source=prebaked-atlas`、PMREM bake `0`、`scene.environment=null`、无 WebGL 错误/资源请求；取消解码后 canvas 与 `#app` 子节点归零，重新载入成功。
- [x] 减动效 high / seed 42 / 1280×714 dawn/noon/dusk 全场景静态对照：RGB MAE `0.000187/0.000330/0.000229 /255`，最大通道差均为 `1/255`，无通道差超过 10；仅为本机静态像素回归，不替代人工画面验收。候选解码 `520–525ms`、31 次让帧；各时段首帧 `7.078–7.398s`、world build `6.112–6.410s`。顺序桌面样本的首帧耗时有升有降，不据此宣称总体启动变快；避免三张同步 PMREM bake，但仍有最长约 `15ms` 的其他世界构建步骤。
- [x] 扩展到四个预设观景点 × dawn/noon/dusk 共 12 对基线/候选全场景截图（减动效 high / seed 42 / 1280×714）：RGB MAE 范围 `0.000206–0.000674 /255`，最大通道差 `1/255`，无差异超过 10；各对页面均无 GL 错误/资源请求。联系表 `/tmp/opencode/land-pmrem-visual-matrix-12pairs.png`。仍是本机静态像素回归，不替代人工画面验收。
- [x] Firefox 同机交错启动 AB/BA/AB 各三次（high / 减动效 / dawn / seed 42 / 1280×714）：baseline/candidate 首帧中位 `6,703→7,189ms`（候选 +486ms），world build 中位 `6,316→6,126ms`（候选 -190ms）；候选解码 `519–528ms`、31 次让帧。baseline 最长步为 PMREM `26–39ms`，候选最长非 PMREM 步 `9–18ms`。桌面样本显示局部长步消失但首帧不变好，不是 A4 或设备结论；逐次数据 `/tmp/opencode/land-pmrem-startup-ab-20261118.json`。
- [x] 非减动效下用 `setTime()` 与受控 `1,600ms` 逻辑步检查 dawn→noon、noon→dusk、dusk→dawn 三个半程过渡（权重各为 0.5/0.5）。baseline/candidate MAE `0.000299/0.000315/0.000413 /255`，最大通道差 `1/255`、无通道差超过 10；无 GL 错误/资源请求，候选 bake 0、基线 bake 3。属于受控桌面过渡回归，不是人工操作或性能测试。
- [x] 图集环境中向东区注入第三人称姿态后，流式队列收敛到 14/14 个目标/挂载 cell，29 个 PBR 材质的 program key 均走 atlas hook；无队列错误、GL 错误或资源请求，环境 bake 0。该测试通过诊断入口直接设置姿态，不代表真实键鼠路线、持续画面或帧时验收。
- [x] Firefox 160 headed WebDriver 真实键盘事件沿入口东行至 `(x≈133,z=85)`：需求/挂载 `9/9`，17 个 streamed PBR 材质全部命中 atlas hook；按原路线折返回 `(x≈3,z=85)` 后需求/挂载与 queue 均归零。无 fatal、queue/GL 错误或资源请求，PMREM bake 0。是桌面自动输入与卸载回归，不代表手动手感、持续视觉或帧时通过。
- [x] 默认第一人称离线 smoke：候选解码字节/帧均为 `0`，仍运行时烘焙三张 PMREM、`buildSteps=0`；无资源请求/GL 错误，dispose 后 canvas 与 `#app` 子节点归零，保持原装配路径。
- [x] `npm test`：41 文件 / 254 项通过；typecheck、分层/内容门禁、改动文件 ESLint/Prettier、site/single 双构建、单文件离线断言通过。最终 `dist/single/index.html` 为 `2,778,186 B`（MD5 `de4aa714b0d28752709cdd76b9af4125`）：低于 `2,932,900 B` 硬上限 `154,714 B`，但超出 1.5 MiB 目标 `1,205,322 B`。静态零外链断言通过，运行时零请求另由本机 `file://` smoke 观察。
- [!] 全仓 lint 仍被未改的 `05-宣发/tools/make-github-shot.mjs:42`、`05-宣发/tools/render.mjs:90` 阻塞；全仓 format 仍被这两脚本与 `05-宣发/preview.html` 阻塞。A4 缺旧 A3 页面、Tabbit CLI 与 macOS `pmset`；B0 缺目标手机；C0 缺原生生命周期通道；阶段 1/2 人工手感验收未完成。原型和桌面证据不关闭这些门槛，也不调整设备预算。

### 2026-11-18 · 图集解码与世界构建并行候选

- [x] `?cam=third` 现在并行启动离线 atlas 解码与 world generator；构建至 atmosphere 时若图集未就绪，driver 暂停而不是空转，完成后恢复。取消/失败通过 `LandPmremAtlasGate` 统一释放或转交图集；第一人称仍不加载图集、同步构建并运行时烘焙 PMREM。
- [x] 增加 gate 成功/失败/解码中取消及构建中取消资源测试，并覆盖 `FrameBudgetDriver` yielded-step pause 与 callback failure cleanup。全量 42 个测试文件 / 260 项通过；typecheck、分层/内容门禁、改动文件 ESLint/Prettier、站点/单文件双构建和 `verify:single` 通过。单文件 `2,779,658 B`（MD5 `d4b3ba65eb55f6f39f5042f3e459ef2c`），低于硬上限 `153,242 B`，仍超 1.5 MiB 目标 `1,206,794 B`。
- [x] Firefox 160 / WebGL2 headed 离线 smoke：第三人称 atlas source / bake 0 / 无 GL 错误与请求；真实 W3C 东行至 `x≈132m` 时 9/9 cell、17/17 streamed PBR hook 命中。默认第一人称解码 0、运行时 bake 3；dispose 后 DOM/canvas 归零。第三人称启动早期及构建过程中触发非持久 pagehide，均清除 canvas 与 `#app` 子节点。
- [x] 补测并行启动期间 WebGL context 丢失/恢复：Firefox 160 / WebGL2 两个时点触发 `WEBGL_lose_context`——atlas 解码并行期间丢失并保持丢失 2.2s、atlas 已完成且 world 构建中丢失并保持 1.2s。丢失期间 loading 仍显示等待恢复；第一场景 atlas 解码在恢复前已完成，driver 未提前继续。显式恢复后两次均完成 world，atlas source / bake 0、GL error / 资源请求 0；dispose 后 canvas 与 `#app` 子节点归零。仅桌面启动期 context smoke，不替代 C0 原生生命周期。逐次记录 `/tmp/opencode/land-pmrem-startup-context-restore-20261118.json`。
- [x] Firefox 160 / WebGL2 localhost HTTP 启动中 BFCache 往返：第三人称启动约 150ms 后导航离开再返回，记录到 `pagehide.persisted=true` 和 `pageshow.persisted=true`；恢复后并行启动完成，atlas source / bake 0、无 GL error，dispose 后 canvas 与 `#app` 子节点归零。HTTP 仅用于 BFCache 场景，测试还观察到本地应用页/away 页请求及浏览器自动 `/favicon.ico` 404；不将此项记作离线请求断言或 C0 通过。结果 `/tmp/opencode/land-pmrem-startup-bfcache-20261118.json`。
- [x] 同机交错 6+6 启动样本（baseline/candidate 配对交替，high / 减动效 / dawn / seed 42 / 1280×714）：运行时 PMREM 基线首帧/build 中位 `6,635.5/6,197ms`，并行图集候选 `6,802/6,308.5ms`；候选分别慢约 `167/112ms`，两者范围重叠。候选解码 `544–620ms`（中位 `567ms`，31 次让帧）；最长步骤中位从 baseline PMREM `38ms` 降至候选非 PMREM `11ms`。相较此前串行图集样本首帧观察上有改善，但启动 A/B 有明显桌面波动，不能据此声称稳定提速；局部长步消失也不等于 A4/设备帧时通过。逐次数据 `/tmp/opencode/land-pmrem-parallel-startup-ab-20261118.json`。
- [x] 解码切片单变量实验（Firefox 160 / WebGL2 / 同一 `file://` single / high / 减动效 / dawn / seed 42 / 1280×714，使用相同的临时 max-slice 诊断代码做交错 6+6）：128 行的解码 max-slice 中位 `6ms`（范围 `6–7ms`），256 行为 `11ms`（`10–12ms`）；256 行解码中位快约 `74ms`、少 11 次让帧，首帧/build 中位分别快约 `32/54ms`，但首帧与 build 的样本范围重叠，且启动方向与此前未配对诊断的样本不一致。没有稳定总启动收益，保留更细的 128 行切片；撤销仅用于实验的 max-slice 计时字段，避免生产热路径增加计时开销。逐次数据 `/tmp/opencode/land-pmrem-slice-128diag-vs-256diag-20261118.json`。
- [x] 扩展 x≈210 东区机位真实动态矩阵：Firefox 160 headed / WebGL2 / `file://`，W3C 步行至东区后右拖朝东俯视；四档 × dawn/noon/dusk 共 12 张 WebDriver 视口截图。稳定态均为 12/12 需求/挂载，31/31 streamed PBR 命中 atlas hook，PMREM bake/GL error/Resource Timing 条目均为 0。
- [x] 修正返回验收姿态：朝东按 `S` 回到核心区仍可能因前向预取保留 1 格；转西后按 `W` 继续，low/medium/high/ultra 均在 x≈-5…-6 时需求、挂载、队列归零。几何计数 low/medium `518→487`、high/ultra `562→531`，纹理数回到同档基线。
- [x] 图片及逐档状态记录保存在忽略目录 `/tmp/opencode/land-pmrem-dynamic-matrix-20261118/`，报告为 `summary-x210.json`。截图仍显示大面积灰盒铺装/水面及稀疏远处构件，记录为内容密度/边界和构图待人工复核，不将 ready/mounted 当视觉通过。
- [x] 补做 42m 东区真实飞行矩阵：W3C `V` 起飞、`D` 东飞至 x≈212–214；四档 × dawn/noon/dusk 共 12 张视口截图。东行最大需求/挂载 14–15 格，队列没有 queued/pending/errors；high/ultra 各有一个采样点 active/loading=1，其余为 0。稳定飞行 14/14，转向东俯视后 12/12，31/31 streamed PBR 命中 atlas；12 张均 bake/GL/Resource Timing 为 0。
- [x] 右拖掉头向西、W 返航后东区 cell 四档均卸载为 0；V 安全落地 y=1.25。飞行全程约 300ms 轮询，无 GL 或页面错误；截图与逐段状态在 `/tmp/opencode/land-pmrem-dynamic-matrix-20261118/summary-flight42m-x210.json` 和 `*-flight42m-x210.png`。renderer 几何数与落地后初始计数略有差异，不等同进程/GPU 内存回稳证明。
- [x] 视觉复核仍看到大片深绿色水面、狭长浅色游线与稀疏构件；作为灰盒内容密度/边界和构图待人工评审，动态流式 smoke 不标记为视觉通过。
- [x] 扩展至莲池 `(x≈252,z≈10)`、东侧观景台 `(x≈314–317,z≈43)`：四档 × 两机位 × 晨/午/暮共 24 张截图，报告 `summary-flight-landmarks-20261118.json`。莲池稳定 15–16 格、观景台 15 格；PBR hook 分别 21–22/21–22、33/33，atlas bake/GL/Resource Timing 均为 0。飞行采样峰值 16 格；high active/loading 峰值 2，其余档 1，queued/pending/errors 均为 0。
- [x] 双地标路线转西返航后四档需求/挂载和队列均归零，再安全落地 y=1.25。另在观景台同坐标对照朝西/朝北：`armDistance=armTarget=7.2`、`occludedDistance=null`，排除本次画面由弹簧臂遮挡压短造成；大面积水面/窄游线和稀疏构件仍需人工复核具体场景几何与构图，不擅自调整相机参数。诊断截图为 `flight-platform-low-{west,north}-camera-diagnostic.png`。
- [x] 源码核对解释当前构图：东区显著灰盒主体是直径 60m 水池、宽 8m/长 78m 步桥、四柱观景台，主要横向铺装在 `z=75…91`；诊断角色到池心约 68m。与稳定 cell 已就绪的证据合看，现有截图的大水面/稀疏构件符合当前灰盒几何，未见 cell 漏挂证据；是否调整池桥比例、内容密度或构图需人工评审，本轮不改场景/相机。
- [x] 双地标 24 张截图、逐段采样及上述机位诊断均保存在忽略目录 `/tmp/opencode/land-pmrem-dynamic-matrix-20261118/`；renderer 几何计数返程与起点存在差异，不作为进程/GPU 总内存或单独泄漏证明。
- [x] Firefox 160 / WebGL2 / `file://` 再验当前单文件双相机路径：第三人称 low atlas/bake 0，默认第一人称 `runtime-pmrem`/bake 3；两者 Resource Timing 与 GL error 为 0，dispose 后 canvas 和 app 子节点归零。单文件 `2,779,658 B`（MD5 `d4b3ba65eb55f6f39f5042f3e459ef2c`），距硬上限尚有 `153,242 B`；Node/npm 不可用，未运行测试套件。
- [~] 体积目标探索：临时剔除 atlas 各时段现成的 256px 顶层 mip、复用 128→8px mips，重映射采样 LOD 后得到 `1,452,049 B` 候选单文件（低于 1.5 MiB `120,815 B`）。Firefox high 的晨/午/暮默认视点 MAE ≤`0.000150/255`；固定东区平台姿态 noon 像素一致，13/13 cell、26/26 PBR hook、无 GL/请求错误。候选在 `/tmp/opencode/land-pmrem-dynamic-matrix-20261118/land-pmrem-128-candidate.html`，尚未进入源码；需在 Node/npm 可用后加入版本化生成/测试、正式构建及四档和全路线回归。当前正式单文件仍 2,779,658 B，不能标记 1.5 MiB 达成。
- [!] 阶段 4、A4、B0、C0、阶段 1/2 人工手感仍未关闭；并行候选仍是 `?cam=third` 原型，不扩展为发布/设备结论。全仓 lint 与 format 阻塞仍为上节未改宣传目录问题。

### 2026-11-19 · PMREM 顶层 mip 截断正式实现

- [x] 将完整 `v187` gzip 保留为 `scripts/assets/land-pmrem-v187-source.gz`，新增 `npm run build:land-pmrem` 可重复生成正式 `land-pmrem-v187-mip128.gz`；正式 atlas gzip `429,554 B`、decoded `2,356,992 B`，保留 128→8px 五级 mip。shader 仍以 Three r187 原始 256px 源 LOD 计算，再减一级映射到 atlas；加入资产重建、纹理布局/texel 与 shader LOD 测试。
- [x] Node 22.14.0 下 typecheck、42 文件 / 263 测试、分层/内容门禁、改动文件 lint/format、站点/单文件构建、`verify:single` 均通过。正式单文件 `1,450,573 B`、MD5 `651a6ebe0a3d84fb79d85f8cd23dc1b4`，低于 1.5 MiB 目标 `122,291 B`；静态离线断言及 Firefox `file://` Resource Timing=0。
- [x] 正式构建 Firefox 160 双地标路线四档 × 两地标 × 晨/午/暮 24 张，cell 稳定、PBR atlas hook 全命中，返回卸载至 0、安全落地；第三人称 atlas bake/GL/Resource Timing/JS 错误均为 0。报告与图像：`/tmp/opencode/land-pmrem-dynamic-matrix-20261118/formal-mip128-20261119/`。
- [x] 正式文件默认第一人称仍 runtime PMREM / bake 3 / atlas decode 0；无 GL/JS/Resource Timing，dispose 后 canvas 与 `#app` 子节点清空。
- [!] 灰盒稀疏度/构图仍待人工评审；阶段 1/2 手感、阶段 4 最终视觉、A4、B0、C0 均未关闭。当前 1.5 MiB 是单文件体积目标达成，不是设备/发布或视觉验收。

### 2026-11-20 · 正式构建 mip 截断 A/B

- [x] 隔离重建完整图集正式基线（commit `3ad585d`），与 128px 截断正式产物（源码 `9f0cc31`）对照。Firefox 160 / WebGL2 / `file://` / high / 减动效 / 1280×714，进入第三人称后固定诊断姿态，在 dawn/noon/dusk 三时段均逐像素一致（MAE=0、max channel diff=0）；两边 13/13 cell、atlas bake/GL/Resource Timing/JS error 均为 0。截图与报告在 `/tmp/opencode/land-pmrem-dynamic-matrix-20261120/formal-build-ab/`。
- [x] Chrome 157.0.8103.78 / ANGLE AMD Radeon / WebGL2 / X11 对同两份正式 `file://` high 单文件复测：dawn/noon/dusk PNG 的 SHA-256 均逐对相同（MAE=0），两边 13/13 cell、atlas bake 与 Resource Timing 为 0，运行期 JS/unhandled error 为 0。报告与截图：`/tmp/opencode/land-pmrem-dynamic-matrix-20261120/chromium-formal-build-ab/`；本轮未检查 `gl.getError()`，不扩张为 GL 错误验收。
- [!] 姿态由 debug probe 固定，不是人工游玩或目标设备结论；灰盒稀疏度/构图与阶段 4 最终视觉仍待人工评审，A4、B0、C0、阶段 1/2 手感保持未关闭。

### 2026-11-20 · Chrome headless CDP / W3C 动态流式路线

- [x] 以 Chrome 157 headless 单独启动本轮会话，不连接旧 `9222` 页面、不干预 X11 `:1` 屏保；通过 CDP 采集页面状态/截图，入口点击和 `D/A` 持续键盘操作使用 W3C WebDriver。运行正式 high `file://` 单文件（`1,450,573 B`，MD5 `651a6ebe0a3d84fb79d85f8cd23dc1b4`），1280×714 / DPR 1；WebGL2 renderer 为 ANGLE AMD Radeon（非 SwiftShader）。
- [x] 东行到 `x≈131/182/237` 时需求/挂载分别稳定为 `9/9`、`13/13`、`16/16`，稳定检查时 queue 全零；`A` 返航到 `x≈1.9` 后需求、挂载与 queued/loading/ready/errors/active/pending 全归零。第三人称 atlas source / PMREM bake 为 `prebaked-atlas / 0`，Resource Timing 条目、外部请求、fatal、JS 异常、browser SEVERE 均为 0；console 仅有 Three.js `PCFSoftShadowMap` 兼容 warning。`gl.getError()` 未采样。
- [x] 启动分段记录：解码 `125.5ms`、world build `5,136.5ms`、14,004 steps、最高单步 `27.6ms`；这些是本机自动化 smoke 数据，不能当 FPS、A4 或设备性能结论。完整报告、265 点 trace 与 CDP 截图位于 `/tmp/opencode/land-pmrem-dynamic-matrix-20261120/chromium-headless-cdp-w3c-flow/`。
- [!] headless 自动输入/真实 RAF 与 AMD WebGL2 扩充了桌面路线证据，但不替代人工操作手感、截图/灰盒构图复核、目标设备、原生 C0 或阶段 4 最终视觉验收；A4、B0、C0、阶段 1/2 手感门槛均保持开放。

### 2026-11-13 · 后续性能/设备验收（历史执行摘要）

六阶段交付及 A0–A3 已完成；A4 严格性能未通过，B0 真实手机与 C0 原生生命周期条件仍阻塞。详细历史数值、步骤、验收方法保留在 [性能收敛与真机验收方案](02-方案/18-后续优化-性能收敛与真机验收.md)。**所有当前状态、下一步和新体验阶段统一以[长期工作计划](02-方案/19-长期工作计划-大世界第三人称与性能验收.md)为准**，避免在 TODO 与多个方案里并行维护互相漂移的任务队列。

### 2026-11-13 · 极乐世界画质升级

- [x] 核对 T0366、T0365 的宝池、宝树、琉璃地、宝楼与莲座意象，记录艺术转译。
- [x] 新增高细节程序化寺庙群、四色莲池、七重宝林、珠网与静态造像。
- [x] 新增水反射、环境反射、软阴影、HDR 泛光与花瓣动效，按画质降级。
- [x] 新增精简界面、四观景点、步行、自动游览、光阴、声音、画质和造境手记。
- [x] 浏览器检查桌面操作、手机触控、低画质、减动效与无 WebGL 兜底。
- [x] 最终工程门禁与离线单文件复测：88 个用例通过，单文件 0.690 MiB；浏览器离线加载、键盘步行、右键拖动与松手停止通过，HTTP(S) 请求和运行时错误均为 0。

**已完成**：阶段 0 资料沉淀、**阶段 1 方向全部定稿**（边界 / 主线 / 视角 / 文字尺度 / M1 验收）、
阶段 2.A 工程底座全部 9 项。`npm run verify` 全绿，单文件产物 549,981 字节、零外链断言 8/8 通过。

**方向定稿（2026-11-12）**：文化空间漫游边界 · ①漫游光影主线 + ②建筑导览辅线 ·
**第三人称视角** · M1 即加建筑说明。定稿与执行口径见 `02-方案/02-寺庙游戏探索框架.md` 第 5 节。

**已完成**：阶段 2.B 的 2.B1 配置层 + 文案表、2.B2 渲染器、2.B3 启动装配、2.B4 第三人称角色与输入、2.B5 UI 与建筑说明面板、2.B6 首个程序化庭院闭环，`npm run verify` 全绿。

**当前变更**：已确认 D5 净土视觉方向；规范边界已写入实施规范，三位静态程序化视觉主体已随 2.B6 场景接入，保持非交互、非敌对和非仪式化。

**当前推进**：阶段 3.1~3.6 与阶段 4.1~4.5 已完成；触控输入已补齐并通过四类兜底、体积/帧率、
离线复测和只读 P0/P1 审查。4.6 已完成内部预审材料整理，外部专业意见仍未取得，按规范保持阻塞，不在探索期发布。
`02-方案/05-阶段2B-M1运行时骨架实施规范.md`，不把人工验收结果冒充为静态门禁结论。
