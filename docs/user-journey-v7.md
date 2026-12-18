# 从查一家店到核对原文

> 第七版归档，文中数量为历史快照。网页链接指向最新版本。参阅[当前说明](user-journey.md)。

2026 年 12 月 18 日的使用流程复核。使用 12 月 17 日的同一批资料，没有新增调查结论。

## 怎样核对默认范围

| 入口 | 应当看到的内容 | 核查点 |
| --- | --- | --- |
| [下游名单](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream) | 47 条关系，45 个下游名称 | 42 条受检关系和 5 条经手关系。按最近记录排序，日期未知的排后。 |
| [时间线](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=timeline) | 49 条记录 | 一对上下游可有多笔记录。切换年份，筛选预览和下载只统计所选年份。 |
| [未证实关联](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=unlinked) | 48 条关系 | 只查到往来，无法将该组合对应到问题批次。 |
| [全部往来](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=all) | 95 条关系 | 112 条记录中，另有 12 笔属于已关联双方的其他订单。 |
| [逐家核查](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=reviews) | 53 家供应商 | 34 家在默认范围有记录。其余 19 家中，7 家有其他往来，12 家没有可确认的具名下游。 |

## 发现并修正的问题

| 使用场景 | 复核步骤 | 处理 |
| --- | --- | --- |
| 看到某品牌，想知道具体问题 | [输入老碗会](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?q=老碗会) | 默认提示未查到对应样品。主动切换范围才会看到公司交易与销售期间，页面单独列出真正受检的单位。 |
| 只看住处附近 | [广东与深圳](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?scope=unlinked&region=广东+·+深圳) | 省份、城市、区县分别选择。切换省份后清除之前的城市和区县。直辖市跳过地级市。只公开到市的记录留在全市统计内。 |
| 同一家店买过不同食品 | [瑞江水果摊床](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=graph&q=瑞江水果) | 默认显示 1 月 5 日的橙子。仅在全部往来下才会同时看到 1 月 12 日的草莓，两个品项分开标注。 |
| 由历史通报去查下游 | [2024 年 10 月 18 日的通报](https://black-canteen.glossy-vine-6352.chatgpt.site/#/home/supplier/fengshi/2024-10-18) | 先显示对应门店。进入下游时只显示这份通报里的受检单位和经手方。去掉通报日期可查看同一供应商的其他记录。 |
| 从下游反查 | [供应商与经手方](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=graph&supplier=fengshi) | 反向查看时说明下游是受检方还是经手方。切换方向保留选中关系。 |
| 从旧链接访问 | [原深圳关系图](https://black-canteen.glossy-vine-6352.chatgpt.site/#/downstream?view=graph&focus=longsheng%2F深圳秦海餐饮管理有限公司&region=广东+·+深圳) | 明示已隐藏，允许主动查看。不会改选无关企业。 |
| 查询后返回、导出、分享 | 搜索、打开档案、进入下游名单、后退 | 保留原查询与筛选。首页的普通输入不会改写地址。导出对应当前范围，复制的链接不含个人黑名单和备注。 |
| 没有匹配记录 | 搜索只有交易披露的客户 | 不会自动列入黑名单，也不会在没有抽检证据时引导拉黑该客户。 |

## 复验

运行 `npm test`、`npm run build`、`npm run test:e2e`、`PW_WEBKIT=1 npm run test:e2e` 和 `npm run check:links`。

重点用例在[范围与导出](../tests/user-scope.test.ts)、[跨页使用流程](../tests/user-journey.spec.ts)和[关系视图布局](../tests/trace-layout.spec.ts)。屏宽覆盖 320 至 1920 像素。包含手机横屏、平板、超长查询、键盘、离线文件、个人清单和无障碍检查。来源检查验证网络响应及 PDF 类型，不代表逐条重新调查。
