import { place, source, type Supplier } from './schema.ts'

const cctv = source('央视网 · 焦点访谈', '2026-03-16', '食品安全，底线不能破', 'https://news.cctv.com/2026/03/16/ARTI9PDIsmBE3gfU4uWU8dFs260316.shtml')
const chengdu = source('新华社', '2026-03-15', '成都市市场监管局对“漂白鸡爪”等涉事企业开展核查', 'https://www.news.cn/20260315/182ed571799041d7b21bd10ea6412731/c.html')
const reply = source('潮新闻', '2026-03-16', '满山馋声明旗下产品非曝光产品，终止与涉事企业合作', 'https://tidenews.com.cn/news.html?id=3394654')
const penalty = source('信网 · 信号新闻', '2026-11-17', '冷吃毛肚代工厂被罚，曾将双氧水漂白毛肚销往海霸王批发市场', 'https://www.qdxin.cn/xin/2026/396481.html')

export const shufuxiang: Supplier = {
  id: 'shufuxiang', name: '四川蜀福香食品', fullName: '四川省蜀福香食品有限责任公司',
  place: place('四川', '成都'), category: '肉禽及制品', food: '鸡爪', art: 'chicken',
  keywords: ['凤爪', '315', '漂白鸡爪', '过氧化氢', '邛崃'],
  events: [{
    date: '2026-03-15', title: '鸡爪加工涉嫌用双氧水漂白', status: '已通报',
    summary: '央视报道执法人员在蜀福香查获过氧化氢，并查封快检存在问题的部分凤爪。成都市市场监管局通报已责令涉事企业停产停业，查封涉事产品和原料。',
    sources: [cctv, chengdu],
  }],
  links: [{
    target: { id: 'manshanchan', name: '满山馋', fullName: '四川满山馋供应链管理有限责任公司', kind: '食品品牌' },
    item: '部分无骨鸡爪产品', period: '2026.03', evidence: '终止合作',
    note: '品牌确认部分产品由蜀福香代工，称其所售两款无骨鸡爪使用独立产线，未使用双氧水，并表示已终止全系列合作。', sources: [reply],
  }],
}

export const mingyang: Supplier = {
  id: 'mingyang', name: '成都明扬食品', fullName: '成都市明扬食品有限责任公司',
  place: place('四川', '成都'), category: '肉禽及制品', food: '鸡爪', art: 'chicken',
  keywords: ['凤爪', '315', '漂白鸡爪'],
  events: [{
    date: '2026-03-15', title: '鸡爪加工车间卫生问题', status: '已通报',
    summary: '央视记者在明扬鸡爪加工车间发现地面积水、原料直接堆地等卫生问题。成都通报已责令停产停业，央视跟进报道显示明扬被立案核查。',
    sources: [cctv, chengdu],
  }],
  links: [{
    target: { id: shufuxiang.id, place: shufuxiang.place, name: shufuxiang.name, fullName: shufuxiang.fullName, kind: '食品企业' },
    item: '鸡爪前期加工', period: '2026.03 报道', evidence: '前期加工',
    note: '央视报道明扬为蜀福香的鸡爪产品提供前期加工服务。公开资料未指明这些原料最终进入哪些品牌的产品。', sources: [cctv],
  }],
}

export const chuanniufu: Supplier = {
  id: 'chuanniufu', name: '四川川牛福食品', fullName: '四川川牛福食品有限公司',
  place: place('四川', '南充'), category: '肉禽及制品', food: '毛肚', art: 'cow',
  keywords: ['火锅', '双氧水', '白毛肚', '过氧化氢', '嘉陵'],
  events: [{
    date: '2026-11-05', title: '使用双氧水漂白毛肚边角料', status: '已处罚',
    summary: '据南充市嘉陵区行政处罚信息报道，川牛福在 2025 年 2 至 7 月间用双氧水浸泡部分白毛肚边角料，8 月停止该做法。企业被罚款 42.5 万元并吊销生产许可证。',
    sources: [penalty],
  }],
  links: [
    {
      target: { id: 'haibawang', place: place('四川', '成都'), name: '海霸王批发市场', fullName: '成都海霸王批发市场', kind: '批发市场' },
      item: '水发白千、白短千', period: '2025.02 – 07', through: '2025-07', evidence: '销往市场',
      note: '处罚信息披露这两种产品销往该市场，未列出具体摊位或下游餐厅。记录范围不包括市场内所有商户。', sources: [penalty],
    },
    {
      target: { id: 'shanxiaoya', place: place('湖北', '武汉'), name: '膳小丫', fullName: '武汉膳小丫品牌管理有限公司', kind: '食品品牌' },
      item: '冷吃毛肚系列', period: '2026.11 公示', evidence: '委托生产',
      note: '处罚信息明确，品牌委托生产的这款冷吃毛肚未使用双氧水。公告另涉及包装标注和委托方监督问题。', sources: [penalty],
    },
  ],
}
