import { place, source, type Link, type Partner, type Supplier } from './schema.ts'

const kfc: Partner = { id: 'kfc', name: '肯德基', kind: '餐饮品牌', aliases: ['KFC', '肯德基中国', 'kendeji'], keywords: ['百胜'] }

const statements = source('中国质量报 · 中新网', '2014-07-22', '福喜涉嫌使用过期食品，多品牌作出回应或撇清关系', 'https://www.chinanews.com/cj/2014/07-22/6411114.shtml')
const followUp = source('证券日报 · 人民网', '2014-08-05', '福喜事件后续影响实地调查，百胜终止福喜所有合作', 'https://finance.people.com.cn/n/2014/0805/c1004-25402853.html')
const court = source('上海法治报 · 上海三中院', '2018-06-23', '沪首份涉食药品安全刑案白皮书发布 · 福喜案', 'https://www.shszfy.gov.cn/detail.jhtml?id=2025051909080633180700c8b71a2299')

export const husi: Supplier = {
  id: 'husi', name: '上海福喜食品', fullName: '上海福喜食品有限公司',
  place: place('上海', '', '嘉定区'), category: '肉禽及制品', food: '肉制品', art: 'steak',
  aliases: ['福喜', 'husi', 'fuxi'], keywords: ['过期肉', '肉饼', '快餐'],
  events: [{
    date: '2014-07-20', title: '回收、加工过期肉制品', status: '已判决',
    summary: '上海福喜等企业将过期食品再次加工后销售，法院以生产、销售伪劣产品罪作出判决，二审维持原判。下列品牌曾使用该厂的部分原料，公开资料未认定其所有产品都有问题。',
    sources: [court, statements, followUp],
  }],
  links: [
    {
      target: { id: 'mcdonalds', name: '麦当劳', kind: '餐饮品牌', aliases: ["McDonald’s", "McDonald's", 'McDonalds', 'M记', '金拱门', 'maidanglao', 'mdl', '麦当劳中国'] },
      item: '肉类食品原料', period: '2014.07', evidence: '终止合作',
      note: '麦当劳声明停用并封存上海福喜供应的肉类食品，7 月 24 日宣布终止与上海福喜的合作。', sources: [statements, followUp],
    },
    {
      target: kfc,
      item: '两款早餐汉堡原料', period: '2014.07', evidence: '终止合作',
      note: '百胜确认仅个别省份的芝士猪柳蛋堡和香嫩烤肉堡涉及该供应商。北京地区表示未使用。百胜随后宣布终止合作。', sources: [statements, followUp],
    },
    {
      target: { id: 'pizzahut', name: '必胜客', kind: '餐饮品牌', aliases: ['Pizza Hut', 'bishengke'], keywords: ['百胜'] },
      item: '岩烤德克萨斯风味牛肉', period: '2014.07', evidence: '终止合作',
      note: '百胜声明停用相关原料，这款牛肉一度临时断货。百胜随后宣布终止合作。', sources: [statements, followUp],
    },
    {
      target: { id: 'dicos', name: '德克士', kind: '餐饮品牌', aliases: ['Dicos'] },
      item: '早餐三明治用火腿片', period: '2014.07', evidence: '曾经供货',
      note: '德克士回应称已要求餐厅封存和下架上海福喜生产的火腿片，停售早餐火腿三明治。', sources: [statements],
    },
    {
      target: { id: 'starbucks', name: '星巴克', kind: '餐饮品牌', aliases: ['Starbucks', 'xingbake'], keywords: ['咖啡'] },
      item: '鸡肉苹果酱帕尼尼', period: '2014.07', evidence: '间接供货',
      note: '星巴克中国表示，一家供应商的这款帕尼尼使用上海福喜鸡肉，产品已下架。记录仅涉及该款食品。', sources: [statements],
    },
    {
      target: { id: 'ikea', name: '宜家', kind: '餐饮品牌', aliases: ['IKEA', '宜家餐厅'] },
      item: '一种肉类产品', period: '2012.09 – 2013.08', through: '2013-08', evidence: '曾经供货',
      note: '宜家声明自 2013 年 9 月起已停止采购。合作结束早于 2014 年事件曝光。', sources: [statements],
    },
  ],
}

const hunan = source('湖南省工信厅 · 湖南日报', '2022-03-17', '湖南挂牌督办央视曝光的“土坑酸菜”', 'https://gxt.hunan.gov.cn/gxt/xxgk_71033/gzdt/rdjj/202203/t20220317_22707516.html')
const review = source('红星资本局 · 澎湃新闻', '2023-03-14', '“土坑酸菜”一年后，华容酸菜用力重生', 'https://m.thepaper.cn/newsDetail_forward_22294710')
const products = source('新华财经', '2022-04-19', '老坛酸菜面“持证上架”，是市场精准治理的第一步', 'https://www.news.cn/enterprise/20220419/70058eb47e634f109aba44eaa8567dfd/c.html')

export const chaqi: Supplier = {
  id: 'chaqi', name: '湖南插旗菜业', fullName: '湖南插旗菜业有限公司',
  aliases: ['chaqi'], keywords: ['土坑酸菜', '华容', '老坛酸菜', '酸菜包', '方便面'],
  place: place('湖南', '岳阳'), category: '果蔬及制品', food: '腌制蔬菜', art: 'cabbage',
  events: [{
    date: '2022-03-15', title: '“土坑酸菜”生产卫生问题', status: '已整改',
    summary: '央视曝光华容县酸菜原料腌制环节的卫生问题，湖南省食安办挂牌督办。插旗菜业及相关负责人被处罚，企业整改验收合格后于 2022 年 4 月下旬逐步复产。',
    sources: [hunan, review],
  }],
  links: [{
    target: { id: 'ksf', name: '康师傅', fullName: '康师傅方便面投资（中国）有限公司', kind: '食品品牌', aliases: ['康师傅方便面', 'Master Kong', 'kangshifu', 'ksf'] },
    item: '四家工厂的酸菜原料', period: '2022.03', evidence: '终止合作',
    note: '康师傅确认江门、武汉、西安、新疆四厂曾采购，随后终止合作并下架回收相关酸菜包。后续报道指出，没有确切证据证明问题批次进入康师傅产品。', sources: [review, products],
  }],
}

export const jinrui: Supplier = {
  id: 'jinrui', name: '湖南锦瑞食品', fullName: '湖南锦瑞食品有限公司',
  keywords: ['土坑酸菜', '华容', '酸菜包', '老坛酸菜', '方便面'],
  place: place('湖南', '岳阳'), category: '果蔬及制品', food: '腌制蔬菜', art: 'pickle',
  events: [{
    date: '2022-03-15', title: '酸菜生产卫生问题被督办', status: '已处罚',
    summary: '湖南省食安办将锦瑞食品列入酸菜生产问题挂牌督办范围。次年回访报道提到，企业相关负责人受到处罚，工厂已恢复生产。',
    sources: [hunan, review],
  }],
  links: [{
    target: { id: 'uni', name: '统一', fullName: '统一企业（中国）投资有限公司', kind: '食品品牌', aliases: ['统一方便面', '统一企业', 'Uni-President'] },
    item: '酸菜包原料', period: '2022.03', evidence: '终止合作',
    note: '统一当时宣布取消湖南锦瑞供应商资格。后续报道指出，没有确切证据证明问题批次曾供应统一。', sources: [review, products],
  }],
}

const hotpotReport = source('苗建研究院 · 澎湃新闻', '2023-09-12', '超岛火锅羊肉掺假事件复盘与品牌回应', 'https://m.thepaper.cn/newsDetail_forward_24579779')
const hotpotReply = source('成都商报 · 中新网', '2023-09-09', '巴奴火锅为子品牌超岛涉事羊肉买单', 'https://www.chinanews.com.cn/sh/2023/09-09/10074734.shtml')
export const senang: Supplier = {
  id: 'senang', name: '郑州森昂商贸', fullName: '郑州森昂商贸有限公司',
  place: place('河南', '郑州'), category: '肉禽及制品', food: '羊肉卷', art: 'sheep',
  keywords: ['哈尔滨市双城区朝阳乡九洲源食品加工厂', '火锅', '鸭肉', '高钙羊肉卷'],
  events: [{
    date: '2023-09-07', title: '门店羊肉卷检出鸭肉成分', status: '已通报',
    summary: '超岛自选火锅公布涉事羊肉卷由哈尔滨市双城区朝阳乡九洲源食品加工厂生产、郑州森昂供应。巴奴确认送检结果含鸭肉。公开的采购关系无法确定掺假发生在哪一环节。',
    sources: [hotpotReport, hotpotReply],
  }],
  links: [{
    target: { id: 'chaodao', place: place('北京', '', '朝阳区', '合生汇店'), name: '超岛自选火锅合生汇店', fullName: '超岛自选火锅北京合生汇店', kind: '餐饮门店', aliases: ['北京橙梦餐饮管理有限公司广渠路分公司'] },
    period: '2023.09', item: '北京合生汇店 · 高钙羊肉卷', evidence: '终止合作',
    note: '该款羊肉卷由超岛独立采购，品牌方表示已下架并终止与郑州供应商合作。该记录只对应北京合生汇店。', sources: [hotpotReport, hotpotReply],
  }],
}
const tracing = source('央视《每周质量报告》· 新浪财经', '2005-04-10', '追剿苏丹红 · 两条原料流通链', 'https://finance.sina.com.cn/xiaofei/puguangtai/20050410/16341503667.shtml')
const seasoning = source('深圳特区报 · 新浪财经', '2005-03-29', '肯德基问题调料来源查明', 'https://finance.sina.com.cn/xiaofei/canyin/20050329/08591468171.shtml')
const heinz = source('中新网', '2005-03-07', '亨氏问题样品增至 6 个，召回措施已启动', 'https://www.chinanews.com.cn/news/2005/2005-03-07/26/547213.shtml')
const judgment = source('广州日报 · 新浪新闻', '2006-08-26', '广州市中院审理苏丹红案及判决解读', 'https://news.sina.com.cn/o/2006-08-26/06069851961s.shtml')

const pepperRoute: Partner[] = [
  { id: 'yuxiang', place: place('河南', '驻马店'), name: '驻马店豫香调味品', kind: '食品企业' },
  { id: 'yimen', place: place('安徽'), name: '安徽义门苔干', fullName: '安徽义门苔干有限公司', kind: '食品企业' },
  { id: 'hongfang', place: place('江苏', '苏州', '昆山市'), name: '昆山宏芳香料', fullName: '宏芳香料（昆山）有限公司', kind: '食品企业' },
  { id: 'jikaifu', place: place('广东', '中山'), name: '基快富食品', fullName: '基快富食品（中国）有限公司', kind: '食品企业', aliases: ['中山基快富'] },
]
const steps: Link[] = pepperRoute.map((target, i) => ({
  target, period: '2005.04 报道', evidence: i === 0 ? '曾经供货' : '间接供货',
  via: pepperRoute.slice(0, i).map(p => p.id),
  item: ['辣椒红一号', '特级辣椒粉', '特级辣椒粉', '中辣度辣椒粉'][i],
  note: [
    '央视追溯报道指出，这家企业购入田洋生产的复合食品添加剂，用于生产辣椒粉。',
    '报道指出，义门苔干在这条供应链中承担辣椒粉包装环节。',
    '据报道，宏芳将收到的辣椒粉加工后供应给基快富。相关记录限定于当年的辣椒粉。',
    '报道指出，基快富收到宏芳的辣椒粉后制成鸡肉腌料。百胜当时公布的问题调料溯源结果包括这一环节。',
  ][i],
  sources: i < 2 ? [tracing] : [tracing, seasoning],
}))

export const tianyang: Supplier = {
  id: 'tianyang', name: '广州田洋食品', fullName: '广州田洋食品有限公司',
  keywords: ['辣椒精', '色素', '食品添加剂', '苏丹红一号'], place: place('广东', '广州'), category: '调味配料', food: '调味配料', art: 'oil',
  events: [{
    date: '2005-04-10', title: '食品添加剂检出苏丹红一号', status: '已判决',
    summary: '央视追溯了添加剂“辣椒红一号”经加工进入辣椒粉和辣椒精的过程。广州中院查明，田洋在生产中掺入化工色素。2006 年，法院以生产、销售伪劣产品罪判处相关负责人刑罚。',
    sources: [tracing, judgment],
  }],
  scope: '以下两条路径由当年调查逐环节披露。列表还包括中间加工商，不能将它们视为品牌的现有供应商。',
  links: [
    {
      target: kfc, item: '部分鸡肉产品的腌料', period: '2005.03', evidence: '间接供货',
      via: pepperRoute.map(p => p.id),
      note: '央视追踪到该原料经辣椒粉、鸡肉腌料进入肯德基部分食品。百胜表示问题调料已回收，替代调料送检合格。此事与 2014 年上海福喜案分属不同供应链。',
      sources: [tracing, seasoning],
    },
    {
      target: { id: 'heinz', name: '亨氏美味源', fullName: '亨氏美味源（广州）食品有限公司', kind: '食品品牌', aliases: ['Heinz', '亨氏'] },
      item: '辣椒油原料', period: '2005.03', evidence: '间接供货', via: ['huihe'],
      note: '田洋的添加剂经辉和制成辣椒精，进入部分美味源辣椒油。当时企业启动召回。这里只记录报道指明的辣椒制品。', sources: [tracing, heinz],
    },
    ...steps,
    {
      target: { id: 'huihe', place: place('广东', '广州'), name: '广州辉和科技', fullName: '广州辉和科技有限公司', kind: '食品企业' },
      period: '2005.04 报道', item: '辣椒红一号', evidence: '曾经供货',
      note: '央视报道指出，辉和向田洋采购添加剂，制成油溶辣椒精再供给美味源。', sources: [tracing],
    },
  ],
}
