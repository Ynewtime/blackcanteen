import { place, source, type Link, type Supplier } from './schema.ts'
import { merchant, sampleRow } from './records.ts'

const investigation = source('哈尔滨市联合调查组 · 中新网', '2026-12-12', '哈尔滨通报企业宰销濒死猪肉，已控制相关责任人', 'https://www.chinanews.com/sh/2026/12-12/10747353.shtml')
const blueWhale = source('蓝鲸新闻 · 东方财富', '2026-12-11', '哈尔滨两家屠宰厂被曝宰售濒死病猪及北京市场抽检情况', 'https://finance.eastmoney.com/a/202612113953919846.html')
const shandong = source('澎湃新闻', '2026-12-12', '山东三家企业与宰销濒死猪企业存在关联，当地均开展调查', 'https://www.thepaper.cn/newsDetail_forward_34685434?commTag=true')
const supervise = source('国务院食安办 · 央视网', '2026-12-17', '国务院食安办对黑龙江哈尔滨屠宰销售濒死猪肉事件查处挂牌督办', 'https://news.cctv.com/2026/12/17/ARTItE8blWX3fAY5TucTZQD2261217.shtml')
const tierUp = source('黑龙江广播电视台 · 观察者网', '2026-12-20', '黑龙江对宰销濒死病猪问题提级调查，已对60人采取刑事强制措施', 'https://www.guancha.cn/ChengShi/2026_12_20_913252.shtml')
const interviewTop = source('香港中通社', '2026-12-20', '黑龙江提级调查病猪案：四部门约谈哈尔滨，60人被采取刑事强制措施、15人批捕、5人留置', 'https://www.hkcna.hk/cn/content/s6b27c299e4b0a99eedc71030.html')
const peopleDaily = source('人民日报', '2026-12-21', '让“合格证”真合格才放行（民生观）', 'https://paper.people.com.cn/rmrb/pc/content/202612/21/content_30198070.html')
const miyun = source('北京市密云区市场监管局', '2023-09-01', '食品安全监督抽检公告 2023 年第 4 期，第 2、3 项', 'https://www.bjmy.gov.cn/zwgk/zfxxgk/fdzdgknr/spyp/spaq/202309/t20230901_158699.html')
const linfeng = source('北京市市场监管局', '2026-09-14', '第 4 期抽检结果信息表 · 第 1765 项（PDF 第 42 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202609/P020261216633869450904.pdf#page=42')
const miyunAttachment = source(miyun.publisher, miyun.date, '第 4 期附件 4 · 不合格信息表', 'https://www.bjmy.gov.cn/zwgk/zfxxgk/fdzdgknr/spyp/spaq/202309/P020231222605368643018.xls')
const miyunTable = source('密云区市场监管局 · 中国质量新闻网', '2023-08-10', '“你点我检”不合格产品信息 · 第 1、2 项', 'https://www.cqn.com.cn/ms/content/2023-08/10/content_8968248.htm')
const yuee = source('北京市市场监管局', '2026-12-04', '第 6 期抽检结果信息表 · 第 2641 项（PDF 第 65 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202612/P020261204770719462977.pdf#page=65')
const liu = source('北京市市场监管局', '2026-03-27', '第 2 期抽检结果信息表 · 第 208 项（PDF 第 6 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202603/P020260327635934885548.pdf#page=6')
const haitai = source('北京市市场监管局', '2024-11-29', '第 67 期附件 2 合格信息 · 第 251 项（PDF 第 14 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202411/P020241129628511768407.pdf#page=14')
const bin = source('黑龙江省市场监管局 · 中国质量新闻网', '2026-05-08', '第 4 期“你点我检” · 第 183 项（PDF 第 10 页）', 'https://www.cqn.com.cn/ms/att/2026-05/08/69d1a753-cae4-41b8-b742-85f0e5373b20.pdf#page=10')
const zes = source('黑龙江省市场监管局 · 中国质量新闻网', '2026-09-20', '第 9 期合格信息 · 第 2075 项（PDF 第 108 页）', 'https://www.cqn.com.cn/ms/att/2026-09/20/0bd2f2f2-01ec-4ab1-9854-a01c492da14e.pdf#page=108')
const suihua = source('黑龙江省市场监管局 · 中国质量新闻网', '2026-04-03', '第 2 期合格信息 · 第 267、269、270 项（PDF 第 14 页）', 'https://www.cqn.com.cn/ms/att/2026-04/03/236e8aa7-e7df-444a-a76d-5393305d8374.pdf#page=14')
const liaoyang = source('辽阳市市场监管局 · 新浪财经', '2023-12-08', '2023 年第 12 期合格产品信息 · 第 16 项', 'https://finance.sina.com.cn/jjxw/2023-12-08/doc-imzxhsmu8303120.shtml')
const changchun = source('吉林省市场监管厅 · 中国质量新闻网', '2023-03-27', '2023 年第 3 期食品抽检通告及附件', 'https://www.cqn.com.cn/ms/content/2023-03/27/content_8922629.htm')
const changchunRows = source(changchun.publisher, changchun.date, '第 3 期附件 4 合格信息 · 第 754、755 项（PDF 第 28 页）',
  'https://www.cqn.com.cn/ms/att/2023-03/27/0acae987-7238-4c63-9706-9309f7ec8214.pdf#page=28')
const honglian = merchant('cc-honglian', '红联副食商店', '双阳区红联副食商店', '零售小店', '吉林', '长春', '双阳区')
const sanyang = merchant('sanyang', '三洋生鲜食品超市', '绥化市北林区三洋生鲜食品超市', '生鲜门店', '黑龙江', '绥化', '北林区')
const longyang = merchant('longyang', '龙洋腾胜鲜肉店', '北京龙洋腾胜鲜肉店', '生鲜门店', '北京', '', '密云区', '华远农副产品综合批发市场 11 号厅 60 号', ['北京龙洋腾胜'])
const xiangyunStore = merchant('xiangyun', '北京祥云彩旺', '北京祥云彩旺商贸有限公司', '商贸企业', '北京', '')
const xiangyun = source('北京市市场监管局', '2025-08', '食品安全监督抽检合格信息 · 第 358 项（PDF 第 20 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202508/P020250904529684954985.pdf#page=20')

function recipient(id: string, name: string): Link {
  return {
    target: { id, name, fullName: name + '食品有限公司', kind: '食品企业', place: place('山东', id === 'fuzhiyuan' ? '日照' : '临沂', id === 'fuzhiyuan' ? '莒县' : '') },
    eventDate: '2026-12-20',
    period: '2026.08.18 – 12.01', through: '2026-12-01', evidence: '交易记录', item: '猪胴体',
    note: '媒体援引的交易记录将该企业列为山东三家收货方之一（三家合计发货 917.4 吨）。问题批次占比及后续流向以官方调查结论为准。',
    sources: [blueWhale, shandong],
  }
}

export const furun: Supplier = {
  id: 'furun', labelledProducer: true, name: '哈尔滨福润食品', fullName: '哈尔滨福润食品有限公司',
  place: place('黑龙江', '哈尔滨', '呼兰区'), category: '肉禽及制品', food: '猪肉', art: 'pig',
  scope: '包含 2026 年 12 月濒死病猪挂牌督办案官方进展与披露往来线索，以及 2023 年北京密云 2 份兽药残留不合格样品。普通往来不等于已证实收到问题批次。',
  aliases: ['福润', 'furun'], keywords: ['呼兰', '生鲜', '兽药残留', '濒死病猪', '病猪', '挂牌督办', '提级调查', '合格证', '残猪'],
  events: [
    {
      date: '2026-12-20', title: '涉嫌宰销濒死病猪：国务院食安办挂牌督办、四部门约谈、黑龙江省提级调查', status: '挂牌督办',
      summary: '12 月 11 日媒体暗访曝光哈尔滨福润等定点屠宰企业违规收购屠宰濒死病猪并签发“肉品品质检验合格证”（人民日报披露该厂数月系统上报空白却由单人包揽签发）；12 月 12 日哈尔滨联合调查组查封现场并控制责任人；12 月 17 日国务院食安办挂牌督办；12 月 19 日国务院食安办、公安部、农业农村部、市场监管总局四部门约谈哈尔滨市人民政府主要负责人；12 月 20 日通报黑龙江省委、省政府提级调查，公安机关已对 60 人采取刑事强制措施，检察机关批捕 15 人，省纪委监委立案审查调查并对 5 人采取留置措施。报道提及 8 月 18 日至 12 月 1 日发往山东三家企业合计 917.4 吨猪胴体，问题肉品具体占比待官方调查公布。',
      sources: [tierUp, interviewTop, peopleDaily, supervise, investigation, blueWhale, shandong],
    },
    {
      date: '2023-09-01', title: '后尖肉与通脊兽药残留不合格', status: '抽检不合格',
      summary: '北京密云区抽检发现，标称该公司生产的后尖肉中恩诺沙星和磺胺类总量不符合标准，通脊中恩诺沙星不符合标准。两份样品均来自北京龙洋腾胜鲜肉店。',
      sources: [miyun],
    },
  ],
  links: [
    {
      target: xiangyunStore, item: '猪里脊', period: '2025.05.20 批次', evidence: '抽检合格',
      locator: '第 358 项 · 第 20 页',
      note: '北京市抽检合格信息表列明标称生产企业与被抽样单位。该表未列明采购方式。', sources: [xiangyun],
    },
    {
      target: { id: 'linfeng', place: place('北京', '', '延庆区', '日上综合商品批发市场水产厅 90 号'), name: '北京林凤御味', fullName: '北京林凤御味商贸有限公司', kind: '商贸企业', keywords: ['延庆'] },
      item: '猪前尖肉', period: '2026.04.25 批次', evidence: '抽检合格', locator: '第 1765 项 · 第 42 页',
      note: '延庆区样品标称由哈尔滨福润生产。该批次检测合格，早于 12 月报道，未查明与该事件有批次关联。', sources: [linfeng],
    },
    {
      target: longyang, item: '后尖肉（猪肉）', period: '2023.06.03 批次', evidence: '抽检不合格', eventDate: '2023-09-01',
      locator: '官方附件 4 第 2 项 · 转载表第 1 项', sampleId: 'DBJ23110118100237741',
      note: '该样品恩诺沙星和磺胺类总量不符合标准。密云区于 2023 年通报。', sources: [miyun, miyunAttachment, miyunTable],
    },
    {
      target: longyang, item: '通脊（猪肉）', period: '2023.06.03 批次', evidence: '抽检不合格', eventDate: '2023-09-01',
      locator: '官方附件 4 第 3 项 · 转载表第 2 项', sampleId: 'DBJ23110118100237742',
      note: '该份通脊的恩诺沙星项目不符合标准。', sources: [miyun, miyunAttachment, miyunTable],
    },
    sampleRow(merchant('yuee', '月娥肉摊', '密云县密云镇月娥肉摊', '市场摊位', '北京', '', '密云区', '华远农副产品综合批发市场 11 号厅 32 号'), '2026-05-23', '猪前尖', yuee, '附件 1 第 2641 项'),
    sampleRow(merchant('liulingyun', '刘玲云鲜肉店', '北京刘玲云鲜肉店', '生鲜门店', '北京', '', '密云区', '华远农副产品综合批发市场 11 号厅 62 号'), '2026-01-19', '猪后腿肉', liu, '附件 1 第 208 项'),
    sampleRow(merchant('haitailongxing', '北京海泰隆兴', '北京海泰隆兴商贸有限公司', '商贸企业', '北京', ''), '2024-10-20', '猪肉（散装）', haitai, '附件 2 第 251 项'),
    sampleRow(merchant('junqiu', '君秋小全生鲜超市', '宾县君秋小全生鲜超市（个体工商户）', '生鲜门店', '黑龙江', '哈尔滨', '宾县'), '2025-09-08', '猪里脊（猪肉）', bin, '附件 3 第 183 项'),
    sampleRow(merchant('zesheng', '义利冷鲜肉泽晟店', '哈尔滨市松北区义利冷鲜肉泽晟店', '生鲜门店', '黑龙江', '哈尔滨', '松北区'), '2025-08-17', '前槽（猪肉）', zes, '附件 2 第 2075 项'),
    {
      target: xiangyunStore, item: '白条肉', eventDate: '2026-12-20', period: '2026.12.11 采访', evidence: '购销记录', purchase: true,
      note: '负责人向蓝鲸新闻确认曾销售福润猪肉，白条肉由批发商运至市场后选购。没有披露具体进货日期、批次或餐饮客户名称。', sources: [blueWhale],
    },
    recipient('hongkang', '临沂宏康'),
    recipient('baoli', '临沂宝利'),
    recipient('fuzhiyuan', '日照福之源'),
  ],
}

export const huakang: Supplier = {
  id: 'huakang', name: '哈尔滨华康肉制品', fullName: '哈尔滨华康肉制品加工有限责任公司',
  aliases: ['华康食品', '哈尔滨华康'], keywords: ['巴彦', '病猪肉', '濒死病猪', '病猪', '挂牌督办', '提级调查', '生鲜'], place: place('黑龙江', '哈尔滨', '巴彦县', '兴隆镇'), category: '肉禽及制品', food: '猪肉', art: 'ham',
  scope: '2026 年 12 月因濒死病猪案被联合调查组查封，国务院食安办挂牌督办、黑龙江省提级调查。涉案流向以官方通报为准，此前未检出问题的抽检记录不计入风险名单。',
  events: [{
    date: '2026-12-20', title: '被曝参与宰销濒死病猪：查封现场、国务院食安办挂牌督办并提级调查', status: '挂牌督办',
    summary: '澎湃新闻 12 月 11 日调查报道将哈尔滨华康肉制品与哈尔滨福润同列为涉事定点屠宰企业。哈尔滨市联合调查组 12 日通报已控制相关责任人并查封有关现场；17 日国务院食安办挂牌督办；19 日四部门约谈哈尔滨市人民政府主要负责人；20 日黑龙江省通报提级调查（涉案人员 60 人被采取刑事强制措施、15 人批捕、5 人被纪检监察留置）。官方通报尚未分列各涉事企业问题肉品具体流向；报道中的山东三家收货方对应福润，未计入华康。',
    sources: [interviewTop, tierUp, supervise, investigation, blueWhale],
  }],
  links: [{
    target: { id: 'guanghong', place: place('北京'), name: '广红生态猪肉销售店', fullName: '北京广红生态猪肉销售店', kind: '生鲜门店' },
    item: '猪后尖肉', period: '2025.04.26', evidence: '抽检合格',
    note: '北京市食品抽检合格表中，该店的猪后尖肉标称由华康生产。这份记录早于 2026 年的调查，无法据此推断后续采购情况。',
    sources: [source('北京市市场监管局', '2025-07', '食品抽检合格产品信息 · 第 696 项（PDF 第 36 页）', 'https://scjgj.beijing.gov.cn/zwxx/gs/spzlgs/202507/P020260121517462882739.pdf#page=36')],
  },
    ...['前槽（猪肉）', '腰条（猪肉）'].map((item, i): Link => ({
      target: honglian, period: '2022.12.07 检疫', item, evidence: '抽检合格',
      note: '合格信息表列明标称生产企业和被抽样商店。原表记录的是检疫日期，无法据此确定采购日或供货方式。',
      locator: '附件 4 第 ' + (754 + i) + ' 项 · 第 28 页', sources: [changchun, changchunRows],
    })),
    sampleRow(sanyang, '2025-11-24', '猪梅花肉', suihua, '附件 2 第 267 项'),
    sampleRow(sanyang, '2025-11-26', '猪里脊肉', suihua, '附件 2 第 269 项'),
    sampleRow(sanyang, '2025-11-25', '猪精肉', suihua, '附件 2 第 270 项'),
    sampleRow(merchant('shengda', '盛达水果超市', '辽阳市宏伟区盛达水果超市', '生鲜门店', '辽宁', '辽阳', '宏伟区'),
      '2023-07-22', '猪前槽肉', liaoyang, '合格产品信息第 16 项', { sampleId: 'DBJ23211000219833273' }),
  ],
}
