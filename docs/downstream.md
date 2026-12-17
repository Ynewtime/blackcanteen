# 下游供货核查

核查截至 2026 年 12 月 17 日。名单只覆盖抽检目录中的 53 家关联上游。门店售卖了包装上标称某厂生产的商品，如果没有供货、采购、经销或委托生产的明确依据，不据此认定两者有直接交易。

[查供货记录](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream) · [查 53 家供应商](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=reviews) · [只看未确认下游的 12 家](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=reviews&coverage=missing)

## 怎样读日期

| 时间依据 | 关系数 | 可以确认的内容 |
| --- | ---: | --- |
| [购销时间](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?timing=trade) | 50 | 发生购进、销售、配送、到货的日、月或年，按原始精度列出 |
| [销售报告期](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?timing=report) | 20 | 客户在该年度或上半年有销售发生，不能据此推算最后一单 |
| [供货披露](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?timing=statement) | 6 | 供需方、监管部门或走访报道当时明确指认的供货关系 |
| [供货日未披露](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?timing=unknown) | 19 | 资料能指认下游，未给出可核实的交易时间 |

披露日期单列。抽样日、生产批号、合并统计的截止日、回顾往事的采访日都不代替某家下游的交易日期。按最近可确认时间排序时，统计期按期末比较，页面仍显示原期间。日期未知的关系排在本组最后。

同一供应商与同一披露全称合为一条关系。112 条资料合为 95 条关系，覆盖 41 家上游和 92 个下游名称。分店单独列示。品牌名、企业名与门店名有不同范围，不能相互替代。6 条经中间商的关系在展开时逐段展示。多个环节可能对应同一笔货，不可将关系数作为订单数。

## 供货状态

- 当前供货需要能覆盖核查日的履约资料，或能确认持续供货的供需方明确说明。仅凭中标、入围、历史合同、应收款、品牌展示或最近一次买卖不足以认定在供。本轮无符合条件的记录。
- 历史供货有 94 条。只能证明存在过购销、配送、经销、委托生产或供货披露，是否继续履约未知。
- 曾停采有 1 条。只标记原文明确记载停止采购的门店，后来是否恢复采购未知。

## 可复核的例子

| 例子 | 依据与适用范围 |
| --- | --- |
| [巧耕人家](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?supplier=qiaogeng) | [寻乌县政府 2026 年 5 月 13 日走访报道](https://www.xunwu.gov.cn/xwxrmzf/c103705/202605/f255e04517e74208a42ab4dd6b6f9a6f.shtml)点名海底捞、探鱼当时为直供客户，未列明具体门店和期限。 |
| [山东龙盛](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?supplier=longsheng) | [2026 年半年报第 69 页](https://pdf.dfcfw.com/pdf/H2_AN202608101827805403_1.pdf#page=69)列出上海盒马物联网有限公司的销售额。只确认报告期内对该公司的销售，不能推及某款商品或某家门店。 |
| [河南冯氏](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?supplier=fengshi) | [新郑市市场监管局 2025 年第 11-1 期第十九项](https://public.xinzheng.gov.cn/D49Y/10002477.jhtml)列出 9 月 3 日小邓蔬菜店进货、4 日那拉提西域餐饮店再购入的路径。[郑州市中原区第十六期第十五项](https://public.zhongyuan.gov.cn/D49Y/8890828.jhtml)另记全日鲜长椿路二店整改时曾停止向该批姜的采购处采买。 |
| [哈尔滨福润](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?supplier=furun) | [调查报道](https://jinguxun.com/article/news/11228156)和[蓝鲸新闻采访](https://finance.eastmoney.com/a/202612113953919846.html)能指认三家山东收货方及一家北京经销商。三家合计发货的截止日不能用于各家，未具名的餐馆与食堂不列入。 |
| [长春代赢果业](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?supplier=jl-daiying) | 瑞江水果摊床的五次购进合并显示，点开可核对各自的日期、商品和吉林省公示附表的页码及行号。 |

## 复核与更新

1. [购进记录](../src/data/downstream/purchases.ts)从原始资料中提取购销依据，不输出样品检验结果。监管公示、行政处理决定及所附 PDF、Excel 或 Word 表逐条核对。扫描件文字识别仅帮助查找，需回到原件核查供应商、购进单位和日期栏。
2. [流向调查](../src/data/downstream/tracing.ts)、[销售报告](../src/data/downstream/reports.ts)与[其他披露](../src/data/downstream/disclosures.ts)区分交易主体、品项、品牌归属和中间环节。来源包含网址、日期、发布者与行号、页码或段落说明。个别网站会拦截自动访问，遇到无法打开的链接可按页面列出的标题、发布者与日期复查。
3. [逐家说明](../src/data/downstream/reviews.ts)保留 53 家核查结果，未确认下游的企业也列出资料和原因。未找到有效续供依据不等于已经停供。检索范围受公开程度、扫描件质量及网站可访问性影响，不包含企业内部订单、完整发货台账或实时库存。
4. 按[供货数据类型](../src/data/downstream/schema.ts)维护记录。若有在供依据，核对原文覆盖的日期，填写对应的 activeOn，更新核查日并同步回归测试与本说明。旧核查日的在供标记不会自动延续。重新运行项目说明中的构建、离线、浏览器与链接检查。
5. 抽检页面仍只收录有明确不合格结论的样品。下游查询、核查明细和个人黑名单相互独立，不据供应关系判断下游收到特定问题批次或存在违法行为。
