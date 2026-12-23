# 黑食堂

汇集全国官方抽检不合格食品、重大食安挂牌督办与查处案件、风险往来线索及健康影响科普。独立的下游名单记录公开资料能确认的供货关系。可查商户、上游、地区、品类、批次、抽样编号及原文，也可管理个人黑名单。

[GitHub Pages 在线版](https://ynewtime.github.io/blackcanteen/) · [溯源地图](https://ynewtime.github.io/blackcanteen/#/map) · [下游企业名单](https://ynewtime.github.io/blackcanteen/#/downstream) · [事件档案](https://ynewtime.github.io/blackcanteen/#/events) · [深圳龙岗区](https://ynewtime.github.io/blackcanteen/#/home?side=partner&partner=%E5%B9%BF%E4%B8%9C%2F%E6%B7%B1%E5%9C%B3%2F%E9%BE%99%E5%B2%97%E5%8C%BA) · [有购销记录的门店与摊位](https://ynewtime.github.io/blackcanteen/#/home?side=partner&kind=stores&proof=trade)

[健康影响与检验结果](docs/health.md) · [全国抽检与地图口径](docs/national.md) · [使用流程复核与示例](docs/user-journey.md) · [数据范围和核查方法](docs/downstream.md)

## 源码与版本

| 用途 | 入口 |
| --- | --- |
| 本次复核 | [原 184 条，收录 18 份](docs/reviews/2026-12-18.md) · [扩展 223 条，收录 33 份](docs/reviews/2026-12-18-national.md) · [另查 98 条，收录 17 份](docs/reviews/2026-12-18-followup.md) · [特殊格式 170 条，均暂缓](docs/reviews/2026-12-18-pages.md) |
| 找到已发布版本 | [第十二版源码、离线网页、数据表和逐项复核表](https://github.com/Ynewtime/blackcanteen/releases/tag/site-v12) |
| 理解相同项目的不同检出值 | [项目等级、上限倍数与两份木瓜的对照](docs/health.md#同一项目为什么显示相同等级) |
| 全国监管通报 | [每天北京时间 06:23 核对](https://github.com/Ynewtime/blackcanteen/actions/workflows/national.yml) · [全国栏目实测覆盖](docs/coverage.md) · [全国采集与复查](docs/refresh.md#全国采集) |
| 采集和核对新数据 | [刷新手册](docs/refresh.md) · [监管栏目清单](tools/refresh/feeds.json) · [历史表格回放](tools/refresh/replay.py) |
| 验证、构建与导出 | [本机开发](#本机开发) · [验证](#验证) · [维护公开记录](#维护公开记录) |

本次分四批复核 675 行，收录 68 份样品。仅 1 份有同批进货依据，其余 67 份按标称生产或进口关联展示。检验项目的关注等级与实测超限幅度分开展示。可[对照同名食品的实测值](docs/previews/health-comparison.jpg)。本地采集只生成待核资料。运行后打开新报告目录下的 `00-本地复核.html` 即可逐条查看。推送到本仓库不会改动公开网站。原始公告缓存、未核线索、本机黑名单、登录凭据和站点发布配置不随代码分发。

![离线版溯源地图和样品关联](docs/previews/map.jpg)

## 快速上手

- 点样品上的健康影响等级查看逐项检验结果、适用人群、可能后果与依据。点「吃过怎么办」可看对应提示。等级仅为本站科普说明。试查[同批次 11 个项目](https://black-canteen.glossy-vine-6352.chatgpt.site/#/health/r-59adb70afe85?project=维生素B2)或[标示与标准不同的样品](https://black-canteen.glossy-vine-6352.chatgpt.site/#/health/r-87894fbf990a)。
- 每份样品按最需关注的项目归入一个等级。筛选可选「重点关注」「需留意」「指标提示」「资料不足」。点结果旁的样品数查看分级说明，或下载全部 2,574 个项目条目的 CSV。
- 从[溯源地图](https://black-canteen.glossy-vine-6352.chatgpt.site/#/map)进入省、市、区县，或框选地图上的多个区域。切换图标角色和记录范围，点开样品看抽检项目、供货路径和原文。年份按披露时间统计，近期供货单独筛选。
- 搜索「龙岗区」查看被抽样商户，或在地区筛选中选择商户或供应商所在地。搜索「哈尔滨福润」可核对密云同一家商户的两份不合格样品。
- 多个关键词用空格隔开，例如「冯氏 姜」。展开供货路径可查看中间商。只有被抽样商户会计入商户结果。
- 可按日期、记录数、关联主体数、地区或名称拼音排序。组合筛选品类、商户类型和供货依据。购销记录限于有明确购进或销售依据的不合格样品。
- 供应商与商户结果可复制筛选链接、导出 CSV，筛选后的商户还可勾选拉黑，误操作可以撤销。从供应商档案批量操作时，候选为该供应商及其历年相关的被抽样商户。
- 「下游名单」可搜索供应商、品牌、门店、商品或中间商，也可从上游档案点击「查看下游名单」。点下游名称看路径、历次交易、资料标题和原文位置。
- 在「全部状态」里可以查看各状态的数量和时间界线。「筛选」可切换关联范围，指定下游所在地、角色、业态、供应商、品类与时间依据，或更改排序。标题旁可逐家核查。判定标准、复制链接和导出 CSV 在宽屏直接显示，小屏收进更多菜单。
- [关系图](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=graph)直观看上游、商品或经手方和下游。[分栏](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=columns)适合连续对照企业与原文。[时间线](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=timeline)按年份逐次核对购销或披露，导出对应年份的明细。抽检页也提供这三种视图，保留卡片和列表。手机上点击企业打开凭据抽屉。
- 「逐家核查」可单看[未确认下游的供应商](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=all&view=reviews&coverage=missing)，核对缺哪一环证据。下游名单与核查页都可以复制筛选链接或按当前结果导出 CSV，导出不限于已展开或已加载的行。
- 「数据说明」可下载离线版。构建后也可打开 `dist/blackcanteen.html`。离线查询可用，查看外部原文需要网络。

## 收录范围与自动同步

本站采用分层风险口径，严格区分三类公开记录，同时保留人工复核与自动采集的核对状态标记：

1. **抽检不合格样品**：来自国家及地方市场监管部门公开发布的不合格抽检通告与核查处置原文，提供完整检验项目、实测超限幅度与健康影响提示。
2. **重大督办与涉案通报**：来自联合调查组、国务院食安办挂牌督办、行政处罚或法院判决的重大食安案件（如 2026 年 12 月哈尔滨福润/华康濒死病猪案、双氧水漂白、土坑酸菜、上海福喜过期肉判决等），展示权威进展与原文出处。
3. **风险往来线索**：与涉案企业存在交易记录、受访确认、委托生产或曾合作关系的下游名单，明确标注证据类型，不等同于已证实收到问题批次。纯「抽检合格」记录不进入风险列表。

### 每日自动入库与核对状态（`reviewStatus`）

- [GitHub Actions 每日巡检](https://github.com/Ynewtime/blackcanteen/actions/workflows/national.yml) 于每天北京时间 06:23 扫描全国 156 个官方监管栏目（含新接入的哈尔滨市、临沂市栏目）。
- 满足高确定性门槛（`.gov.cn` 官方原文与附件、无更正/撤回/异议/公式冲突、主体与日期可核实、无个人隐私字段）的新增抽检不合格行会自动入库至 `src/data/national.json` 和 `src/data/assays.json`，并在记录上标注 **`reviewStatus: 'auto'`（「机采待核」）**。
- 含扫描件、正文缺表、复检异议或主体歧义的行不会自动入库，继续保留在待人工排查队列。
- 自动入库通过全部单元测试、`data:audit` 与生产构建校验后自动提交到 `main` 并触发 [GitHub Pages 部署](https://github.com/Ynewtime/blackcanteen/actions/workflows/pages.yml)。人工或 AI 复核确认后，可执行 `bun run data:verify-auto` 将对应记录转为「已人工复核」并更新 `src/data/meta.json`。

截至 2026 年 12 月 23 日，共收录 2,498 份不合格样品（含 2,243 份已人工复核 + 255 份机采待核）及 38 起督办/涉案通报，涉及 1,951 个上游与涉案主体、2,260 个受检及关联商户，覆盖大陆 31 个省级行政区。资料选录不均，不能据此比较不同地区的风险。见[资料范围与地图口径](docs/national.md)。

被抽样单位、标称生产商、进口商和供货方的身份各有不同。检验结论仅限所列样品，不能据此认定责任或推断整家企业及同品牌其他门店的情况。未收录不代表安全。

### 下游企业名单

[默认名单](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream)只展示有明确问题批次依据的 553 组关系，涉及 481 个上游和 515 个下游名称。其中 547 组对应受检单位，6 组对应经手方。[按日期查看](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=timeline)可核对 589 条记录。受检和经手是不同角色，检验结论限于对应样品。

在「筛选」中选[未证实关联](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=unlinked)，可单看另外 48 组关系。选[全部往来](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=all)可查看 601 组关系及 652 条记录，含相同双方的其他往来。列表、图、分栏、时间线、核查摘要和 CSV 使用同一范围。重置回到问题批次。「逐家核查」保留所有上游，包括尚未找到同批采购证据的标称生产方。

下游所在地按省份、城市、区县逐级选择，直辖市直接选区县。选择上级会包含其下级，换省会清除原城市和区县。只披露到省或市的记录保留在该层，未披露地区单列。企业所在地不代表各门店地址。选[未证实关联下的广东省深圳市](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=unlinked&region=广东+·+深圳)可以看到两条公司交易。两条都没有证据指向问题批次。

图中单独列出上游的收录原因和实际受检单位，财报客户用虚线表示，销售额只放在交易依据内。举例可看[山东龙盛与深圳秦海](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=unlinked&view=graph&q=老碗会)。

按全部往来统计，488 个上游有具名下游。652 条资料按供应商与下游全称归为 601 组关系，共 562 个不同下游名称。品牌、公司和分店按原文列示，不能换算为独立法人数量。

默认名单有 17 组[近期供货](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?status=recent)、208 组历史供货、326 组时间待核、2 组停采或闭店。近期按核查日往前六个月计算，包含 2026 年 6 月 18 日及 12 月 18 日。尚未查到足以确认核查日仍在供货的公开资料。未确认不等于停供。普通往来不能单独证明对方收到问题批次，也不用于批量拉黑。详见[下游核查方法和示例](docs/downstream.md)。

## 存储与迁移

- 应用使用浏览器的 `localStorage` 保存清单，不上传搜索、个人条目或备注。同一来源的标签页共享变更。不同浏览器、设备、站点地址和独立文件可能使用不同存储区。
- 清除浏览器数据、更换地址或移动离线文件前请导出 JSON。导入先检查格式、展示新增条目，再合并去重，保留现有条目和备注。备份为明文，请妥善保管。
- 如果浏览器禁止写入或旧数据损坏，页面会提示本次修改仅临时保留，请及时导出。建议使用受信任的个人浏览器环境。

## 本机开发

使用 [Bun](https://bun.sh) 1.3 或更新版本（本项目锁定 1.5.0），在本目录运行以下命令。

```sh
bun install
bun run dev
```

生产版是静态网页，使用 React、TypeScript 与 Bun 原生打包器（`Bun.build` + `Bun.serve`，零 Vite/Node 运行时依赖）。构建后可将整个 `dist/` 部署至站点根目录。在线版通过 URL 片段定位档案。抽检主页普通输入不更新地址，地图及下游页将筛选写入地址的片段，方便刷新、后退与分享。分享链接可包含查询词、地区、分类、排序和显示模式。链接和各项公开 CSV 均不包含个人黑名单和备注。另有不依赖服务器的单文件离线版 `dist/blackcanteen.html`。

```sh
bun run verify
bun run data:audit -- --csv
bun run data:export -- var/exports-2026-12-23
bun run preview
```

如需采集新资料，请另装 uv、Python 和 curl，按[刷新手册](docs/refresh.md)检查栏目、复检结果和证据。只开发网页不需要这些采集依赖。

```sh
bun run data:test
bun run data:refresh
```

## 验证

端到端测试读取最新构建，先执行 `bun run build`，并保持本地端口 5184 空闲。两种浏览器测试分开运行。

```sh
bunx playwright install chromium webkit
bun test
bun run test:e2e
PW_WEBKIT=1 bun run test:e2e
```

测试覆盖全国新收录样品、地图下钻、框选、图层和导出、正反向查询、多段路径、年份切换、跨标签页同步、批量选择和撤销、导入导出、离线重载、不同屏宽以及 axe 无障碍扫描。可另外运行 `bun run check:links` 用 curl 检查抽检档案、供货记录与逐家核查引用的来源链接和 PDF 类型。这一步需要联网，响应成功仍须人工核对正文与批次。

## 维护公开记录

补充项目与检验数据前请先看[样品键、判定与健康资料校验](docs/health.md)。不要从同一家企业或另一份样品套用结果。

1. 从监管通报、原始抽检表、判决、企业回应或可查证的媒体调查核对公司全称、披露日、商品和样本。保留具体网页或 PDF 页码，避免只引用社交平台截图。
2. 按 [数据类型](src/data/schema.ts) 维护 [福润与华康](src/data/furun.ts)、[餐饮及食品品牌](src/data/dining.ts)、[加工企业](src/data/processing.ts)、[抽检样品](src/data/sampling.ts)、[各地补充记录](src/data/regional.ts)、[深圳](src/data/shenzhen.ts)、[吉林](src/data/jilin.ts) 或 [购销路径](src/data/procurement.ts)。事件和供货关系各自附来源。
3. 同一主体沿用稳定的 `id`。把真实别名放进 `aliases`，商品、地点、抽样编号等检索词放进 `keywords`。门店单独抽检时使用门店的身份和名称。按已披露信息填入 `place`，直辖市省级下直接写区县。
4. 把抽检结果和购销证据分开标注。只在有明确购销依据时填写 `purchase` 或相应的交易标签。尽量在 `locator` 记录表格序号或页码，在 `sampleId` 记录抽样编号。仅将明确对应某次事件的关系写入 `eventDate`。只有资料逐环节披露时才设置有序的 `via`。仅凭共同企业、品牌归属、投标信息或日期接近，不推断同批次流向。
5. 下游名单单独维护[核查说明](src/data/downstream/reviews.ts)及[供货记录](src/data/downstream/index.ts)。上游有抽检档案但未核实具体买家的，保留查证说明，不能补造供货关系。对照同一来源中的受检单位和经手方后，才可用 `sample` 指向具体样品。更新时按[时间与来源规则](docs/downstream.md)核对。
6. 旧版源选录由 [legacy.ts](src/data/legacy.ts) 统一筛选。新收录记录维护 [national.json](src/data/national.json)，按 [national.ts](src/data/national.ts) 原样映射到抽检、下游和地图。在[目录入口](src/data/index.ts)复核 `reviewedOn`，运行测试、构建和链接检查。核对具体页面与 [检索及关联规则](src/catalog.ts) 的结果。

构建时 [scripts/build.ts](scripts/build.ts) 通过 `Bun.build` 插件将筛选后的公开目录及全国补录写入在线与离线版，旧条目保留 ID 以兼容个人清单。

[插画资源与生成提示词](docs/illustrations.md)
