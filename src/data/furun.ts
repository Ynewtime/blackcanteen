import { source, type Link, type Supplier } from './schema.ts'

const investigation = source('哈尔滨市联合调查组 · 中新网', '2026-12-12', '哈尔滨通报企业宰销濒死猪肉，已控制相关责任人', 'https://www.chinanews.com/sh/2026/12-12/10747353.shtml')
const blueWhale = source('蓝鲸新闻 · 东方财富', '2026-12-11', '哈尔滨两家屠宰厂被曝宰售濒死病猪及北京市场抽检情况', 'https://finance.eastmoney.com/a/202612113953919846.html')
const shandong = source('澎湃新闻', '2026-12-12', '山东三家企业与宰销濒死猪企业存在关联，当地均开展调查', 'https://www.thepaper.cn/newsDetail_forward_34685434?commTag=true')
const miyun = source('北京市密云区市场监管局', '2023-09-01', '食品安全监督抽检公告 2023 年第 4 期，第 2、3 项', 'https://www.bjmy.gov.cn/zwgk/zfxxgk/fdzdgknr/spyp/spaq/202309/t20230901_158699.html')
const linfeng = source('北京市市场监管局', '2026-09', '食品安全监督抽检结果信息表 · 第 1765 项（PDF 第 46 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202609/P020260914360179105654.pdf#page=46')
const xiangyun = source('北京市市场监管局', '2025-08', '食品安全监督抽检合格信息 · 第 358 项（PDF 第 20 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202508/P020250904529684954985.pdf#page=20')

function recipient(id: string, name: string): Link {
  return {
    target: { id, name, fullName: name + '食品有限公司', kind: '食品企业', keywords: ['山东'] },
    period: '2026.08.18 – 12.01', evidence: '交易记录', item: '猪胴体',
    note: '媒体援引的交易记录将该企业列为山东三家收货方之一。问题批次及后续流向仍待核实。',
    sources: [blueWhale, shandong],
  }
}

export const furun: Supplier = {
  id: 'furun', name: '哈尔滨福润食品', fullName: '哈尔滨福润食品有限公司',
  area: '黑龙江 · 哈尔滨', category: '肉禽及制品', food: '猪肉', art: 'pig',
  scope: '北京的三条记录来自不同时期的抽检。所引报道还提到小饭店和单位食堂，但未列出具体餐饮品牌。',
  aliases: ['福润', 'furun'], keywords: ['病猪肉', '病死猪', '917吨', '917.4吨', '呼兰', '生鲜', '白条肉'],
  events: [
    {
      date: '2026-12-11', title: '涉嫌收购、屠宰濒死病猪', status: '调查中',
      summary: '媒体暗访指向哈尔滨福润等屠宰企业。哈尔滨市联合调查组次日通报，已控制相关责任人并查封有关现场。报道中的 917.4 吨是 8 月 18 日至 12 月 1 日发往山东三家企业的猪胴体总量，问题肉品占比尚未查明。',
      sources: [investigation, blueWhale, shandong],
    },
    {
      date: '2023-09-01', title: '后尖肉与通脊兽药残留不合格', status: '抽检不合格',
      summary: '北京密云区抽检发现，标称该公司生产的后尖肉中恩诺沙星和磺胺类总量不符合标准，通脊中恩诺沙星不符合标准。两份样品均来自北京龙洋腾胜鲜肉店。',
      sources: [miyun],
    },
  ],
  links: [
    {
      target: { id: 'xiangyun', name: '北京祥云彩旺', fullName: '北京祥云彩旺商贸有限公司', kind: '商贸企业' },
      item: '猪里脊', period: '2025.05.20', evidence: '抽检合格',
      note: '北京市监局合格信息表列明标称生产企业与被抽样单位。负责人另向媒体确认曾销售福润白条肉。仅为历史记录。', sources: [xiangyun, blueWhale],
    },
    {
      target: { id: 'linfeng', name: '北京林凤御味', fullName: '北京林凤御味商贸有限公司', kind: '商贸企业', keywords: ['延庆'] },
      item: '猪前尖肉', period: '2026.04.25', evidence: '抽检合格',
      note: '延庆区样品标称由哈尔滨福润生产。该批次检测合格，早于 12 月报道，未查明与该事件有批次关联。', sources: [linfeng],
    },
    {
      target: { id: 'longyang', name: '龙洋腾胜鲜肉店', fullName: '北京龙洋腾胜鲜肉店', kind: '生鲜门店', aliases: ['北京龙洋腾胜'], keywords: ['密云'] },
      item: '后尖肉、通脊', period: '2023.09 公告', evidence: '抽检不合格', eventDate: '2023-09-01',
      note: '密云区公告确认两份样品兽药残留不符合标准，标称生产企业为哈尔滨福润。这是 2023 年的另一件事。', sources: [miyun],
    },
    recipient('hongkang', '临沂宏康'),
    recipient('baoli', '临沂宝利'),
    recipient('fuzhiyuan', '日照福之源'),
  ],
}

export const huakang: Supplier = {
  id: 'huakang', name: '哈尔滨华康肉制品', fullName: '哈尔滨华康肉制品加工有限责任公司',
  aliases: ['华康食品'], keywords: ['巴彦', '病猪肉', '生鲜'], area: '黑龙江 · 哈尔滨', category: '肉禽及制品', food: '猪肉', art: 'ham',
  events: [{
    date: '2026-12-11', title: '被曝参与宰销濒死病猪', status: '调查中',
    summary: '媒体调查同时提及哈尔滨华康和哈尔滨福润。当地联合调查组已通报查封有关现场，通报未分列各企业情形。报道中的山东三家收货方对应福润，本档案未将其计入华康。',
    sources: [investigation, blueWhale],
  }],
  links: [{
    target: { id: 'guanghong', name: '广红生态猪肉销售店', fullName: '北京广红生态猪肉销售店', kind: '生鲜门店' },
    item: '猪后尖肉', period: '2025.04.26', evidence: '抽检合格',
    note: '北京市食品抽检合格表中，该店的猪后尖肉标称由华康生产。这份记录早于 2026 年的调查，无法据此推断后续采购情况。',
    sources: [source('北京市市场监管局', '2025-07', '食品抽检合格产品信息 · 第 696 项（PDF 第 36 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202507/P020260121517462882739.pdf#page=36')],
  }],
}
