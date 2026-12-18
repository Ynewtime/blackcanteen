# 黑食堂

抽检查询只展示明确判为不合格的食品样品。独立的下游名单记录公开资料能确认的供货关系。可查商户、上游、地区、品类、批次、抽样编号及原文，也可管理个人黑名单。

[打开网页版](https://black-canteen.glossy-vine-6352.chatgpt.site/) · [下游企业名单](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream) · [逐家核查](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=reviews) · [深圳龙岗区](https://black-canteen.glossy-vine-6352.chatgpt.site/#/home?side=partner&partner=%E5%B9%BF%E4%B8%9C%2F%E6%B7%B1%E5%9C%B3%2F%E9%BE%99%E5%B2%97%E5%8C%BA) · [有购销记录的门店与摊位](https://black-canteen.glossy-vine-6352.chatgpt.site/#/home?side=partner&kind=stores&proof=trade)

[使用流程复核与示例](docs/user-journey.md) · [数据范围和核查方法](docs/downstream.md)

## 快速上手

- 搜索「龙岗区」查看被抽样商户，或在地区筛选中选择商户或供应商所在地。搜索「哈尔滨福润」可核对密云同一家商户的两份不合格样品。
- 多个关键词用空格隔开，例如「冯氏 姜」。展开供货路径可查看中间商。只有被抽样商户会计入商户结果。
- 可按日期、记录数、关联主体数、地区或名称拼音排序。组合筛选品类、商户类型和供货依据。购销记录限于有明确购进或销售依据的不合格样品。
- 商户结果可复制筛选链接、导出 CSV 或勾选拉黑，误操作可以撤销。从供应商档案批量操作时，候选为该供应商及其历年相关的被抽样商户。
- 「下游名单」可搜索供应商、品牌、门店、商品或中间商，也可从上游档案点击「查看下游名单」。点下游名称看路径、历次交易、资料标题和原文位置。
- 在「全部状态」里可以查看各状态的数量和时间界线。「筛选」可切换关联范围，指定下游所在地、角色、业态、供应商、品类与时间依据，或更改排序。「⋯」内可逐家核查、查看判定标准、复制链接和导出 CSV。
- [关系图](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=graph)直观看上游、商品或经手方和下游。[分栏](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=columns)适合连续对照企业与原文。[时间线](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=timeline)按年份逐次核对购销或披露，导出对应年份的明细。抽检页也提供这三种视图，保留卡片和列表。手机上点击企业打开凭据抽屉。
- 「逐家核查」可单看[未确认下游的供应商](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=all&view=reviews&coverage=missing)，核对缺哪一环证据。下游名单与核查页都可以复制筛选链接或按当前结果导出 CSV，导出不限于已展开或已加载的行。
- 「数据说明」可下载离线版。构建后也可打开 [dist/blackcanteen.html](dist/blackcanteen.html)。离线查询可用，查看外部原文需要网络。

## 收录范围

截至 2026 年 12 月 17 日，当前版本人工选录 68 条不合格样品记录，涉及 63 家被抽样商户、53 家关联上游、65 条事件及 54 个不同来源链接。商户覆盖 14 个省级行政区。同一商户出现多次时只计一家，逐条列出不合格样品。

被抽样单位、标称生产商、进口商和供货方的身份各有不同。检验结论仅限所列样品，不能据此认定责任或推断整家企业及同品牌其他门店的情况。未收录不代表安全。

合格样品、单纯的供货关系不进入抽检结果、抽检档案、抽检统计、批量选择或不合格样品 CSV。旧链接指向已移除的档案或条件时会给出提示。旧版个人标记保留在「我的黑名单」，原有备份仍可导入。

### 下游企业名单

[默认名单](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream)只展示有明确问题批次依据的 47 条关系，涉及 34 家供应商和 45 个下游名称。其中 42 条对应受检单位，5 条对应经手方。[按日期查看](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=timeline)可核对 49 条记录。受检和经手是不同角色，检验结论限于对应样品。

在「筛选」中选[未证实关联](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=unlinked)，可单看另外 48 条关系。选[全部往来](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=all)可查看 95 条关系及 112 条记录，含相同双方的其他订单。列表、图、分栏、时间线、核查摘要和 CSV 使用同一范围。重置回到问题批次。「逐家核查」中默认有 34 家在当前范围有记录，其余 19 家包括只有其他往来证据的 7 家和暂未核实具名下游的 12 家。

下游所在地按省份、城市、区县逐级选择，直辖市直接选区县。选择上级会包含其下级，换省会清除原城市和区县。只披露到省或市的记录保留在该层，未披露地区单列。企业所在地不代表各门店地址。选[未证实关联下的广东省深圳市](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=unlinked&region=广东+·+深圳)可以看到两条公司交易。两条都没有证据指向问题批次。

图中单独列出上游的收录原因和实际受检单位，财报客户用虚线表示，销售额只放在交易依据内。举例可看[山东龙盛与深圳秦海](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=unlinked&view=graph&q=老碗会)。

完整核查覆盖 53 家上游。41 家能确认具名下游，12 家暂未核到。112 条资料按供应商与下游全称归为 95 条关系，共 92 个不同下游名称。品牌、公司和分店按原文列示，不能换算为独立法人数量。按关系数分，餐饮 9 条、生鲜与商超 45 条、小店与摊位 12 条、其他企业 29 条。

默认名单有 38 条历史供货、8 条时间待核、1 条曾停采。切换到「全部往来」后，截至 2026 年 12 月 17 日，[近期供货](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=all&status=recent)有 3 条，历史供货 67 条，时间待核 24 条，曾停采 1 条。近期按核查日往前六个月计算，两端均包含在内。尚未查到足以确认核查日仍在供货的公开资料。未确认不等于停供。交易不能单独证明对方收到问题批次，也不用于批量拉黑。详见[下游核查方法和示例](docs/downstream.md)。

## 存储与迁移

- 应用使用浏览器的 `localStorage` 保存清单，不上传搜索、个人条目或备注。同一来源的标签页共享变更。不同浏览器、设备、站点地址和独立文件可能使用不同存储区。
- 清除浏览器数据、更换地址或移动离线文件前请导出 JSON。导入先检查格式、展示新增条目，再合并去重，保留现有条目和备注。备份为明文，请妥善保管。
- 如果浏览器禁止写入或旧数据损坏，页面会提示本次修改仅临时保留，请及时导出。建议使用受信任的个人浏览器环境。

## 本机开发

使用 Node.js 22.18 或更新版本及 npm，在本目录运行以下命令。

```sh
npm ci
npm run dev
```

生产版是静态网页，使用 React、TypeScript 和 Vite。构建后可将整个 `dist/` 部署至站点根目录。在线版通过 URL 片段定位档案。抽检主页普通输入不更新地址，下游页将筛选写入地址的片段，方便刷新、后退与分享。分享链接可包含查询词、地区、分类、排序和显示模式。链接和各项公开 CSV 均不包含个人黑名单和备注。另有不依赖服务器的单文件版。

```sh
npm test
npm run build
npm run preview
```

## 验证

端到端测试读取最新构建，先执行 `npm run build`，并保持本地端口 5184 空闲。两种浏览器测试分开运行。

```sh
npx playwright install chromium webkit
npm run test:e2e
PW_WEBKIT=1 npm run test:e2e
```

测试覆盖正反向查询、多段路径、年份切换、跨标签页同步、批量选择和撤销、导入导出、离线重载、不同屏宽以及 axe 无障碍扫描。可另外运行 `npm run check:links` 用 curl 检查抽检档案、供货记录与逐家核查引用的来源链接和 PDF 类型。这一步需要联网，响应成功仍须人工核对正文与批次。

## 维护公开记录

1. 从监管通报、原始抽检表、判决、企业回应或可查证的媒体调查核对公司全称、披露日、商品和样本。保留具体网页或 PDF 页码，避免只引用社交平台截图。
2. 按 [数据类型](src/data/schema.ts) 维护 [福润与华康](src/data/furun.ts)、[餐饮及食品品牌](src/data/dining.ts)、[加工企业](src/data/processing.ts)、[抽检样品](src/data/sampling.ts)、[各地补充记录](src/data/regional.ts)、[深圳](src/data/shenzhen.ts)、[吉林](src/data/jilin.ts) 或 [购销路径](src/data/procurement.ts)。事件和供货关系各自附来源。
3. 同一主体沿用稳定的 `id`。把真实别名放进 `aliases`，商品、地点、抽样编号等检索词放进 `keywords`。门店单独抽检时使用门店的身份和名称。按已披露信息填入 `place`，直辖市省级下直接写区县。
4. 把抽检结果和购销证据分开标注。只在有明确购销依据时填写 `purchase` 或相应的交易标签。尽量在 `locator` 记录表格序号或页码，在 `sampleId` 记录抽样编号。仅将明确对应某次事件的关系写入 `eventDate`。只有资料逐环节披露时才设置有序的 `via`。仅凭共同企业、品牌归属、投标信息或日期接近，不推断同批次流向。
5. 下游名单单独维护[核查说明](src/data/downstream/reviews.ts)及[供货记录](src/data/downstream/index.ts)。上游有抽检档案但未核实具体买家的，保留查证说明，不能补造供货关系。对照同一来源中的受检单位和经手方后，才可用 `sample` 指向具体样品。更新时按[时间与来源规则](docs/downstream.md)核对。
6. 将新增主体加入 [原始选录](src/data/source.ts)，复核 `reviewedOn`，重新运行测试、构建和链接检查。核对具体页面与 [检索及关联规则](src/catalog.ts) 的结果。

[公开目录](src/data/index.ts) 按样品的 `test` 或 `evidence` 判定结论，只保留有明确对应不合格样品的通报。核对展示文案、别名和来源标题。构建时 [Vite](vite.config.ts) 将筛选后的数据写入在线和离线版，旧条目保留 ID 以兼容个人清单。

[插画资源与生成提示词](docs/illustrations.md)
