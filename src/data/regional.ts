import { place, source, type Link, type Supplier } from './schema.ts'
import { merchant, sampleRow } from './records.ts'
import { yongyiSample } from './jilin.ts'
import { bulletin, result, sz251219 } from './shenzhen.ts'

// Attachments are linked alongside the bulletin. The displayed serial numbers
// are those printed in the documents, not row positions in an imported file.
function chongqing(date: string, issue: number, page: string, file: string, attachment = 1) {
  const title = '2026 年第 ' + issue + ' 号食品安全抽检通告'
  const prefix = 'https://scjgj.cq.gov.cn/zfxxgk_225/fdzdgknr/jdcj/spaq_1/jcjgxx/' + date.slice(0, 7).replace('-', '') + '/'
  return {
    notice: source('重庆市市场监管局', date, title, prefix + page + '.html'),
    sheet: source('重庆市市场监管局', date, title + ' · 附件 ' + attachment + '（Excel）', prefix + file + '.xlsx'),
    attachment,
  }
}
const cq12 = chongqing('2026-09-18', 12, 't20260918_16097454', 'W020260918599369538894')
const cq13 = chongqing('2026-10-08', 13, 't20261008_16201288', 'W020261008639746664664')
const cq15 = chongqing('2026-11-04', 15, 't20261104_16352796', 'W020261104554314524210', 2)
const cq16 = chongqing('2026-11-09', 16, 't20261109_16387535', 'W020261109629394434076')
const cq20 = chongqing('2026-12-15', 20, 't20261215_16771395', 'W020261215612182188385')
const sz1 = bulletin('2026-02-14', '1', '12650221', '1/1683/1683537/12650221.xlsx')

function hotpot(ref: ReturnType<typeof chongqing>, serial: number, target: Link['target'], date: string, product: string) {
  const row = sampleRow(target, date, product, ref.sheet, '附件 ' + ref.attachment + ' 第 ' + serial + ' 项',
    ref.attachment === 2 ? { mark: '厨元帅和图形', eventDate: ref.notice.date,
      note: '该批底料山梨酸及其钾盐（以山梨酸计）检出 0.183 g/kg，不符合产品标签标示要求。' } : {})
  row.sources.unshift(ref.notice)
  return row
}

export const chudaniang: Supplier = {
  id: 'chudaniang', labelledProducer: true, name: '重庆厨大娘食品', fullName: '重庆厨大娘食品有限公司',
  place: place('重庆', '', '江津区', '德感工业园区'), category: '调味配料', food: '火锅底料', art: 'hotpot',
  events: [{
    date: cq15.notice.date, status: '抽检不合格', title: '火锅底料防腐剂与标签标示不符',
    summary: '重庆通报第 23 项列出的老火锅底料标称由厨大娘生产，样品来自万盛经开区惠多副食超市。山梨酸及其钾盐不符合标签标示要求。',
    sources: [cq15.notice, cq15.sheet],
  }],
  links: [
    hotpot(cq15, 23, merchant('cq-huiduo', '惠多副食超市', '万盛经开区惠多副食超市', '零售小店', '重庆', '', '万盛经开区', '青年镇田坝街 59 号'),
      '2025-06-12', '重庆老火锅底料 · 300 克/袋'),
    hotpot(cq12, 4638, merchant('cq-tongli', '潼李常来餐饮店', '潼南区潼李常来餐饮店', '餐饮门店', '重庆', '', '潼南区', '桂林街道莲花西路 453 号'),
      '2026-05-08', 'D3 定制底料（火锅底料）· 20 公斤/件'),
    hotpot(cq12, 4939, merchant('cq-kuangji', '匡记老火锅店', '潼南区匡记老火锅店（个体工商户）', '餐饮门店', '重庆', '', '潼南区', '桂林街道朝阳路 165 号'),
      '2026-04-24', '柒火锅 1 号番茄底料 · 250 克/袋'),
    hotpot(cq13, 2613, merchant('cq-shixin', '世鑫超市', '万盛经开区世鑫超市', '零售小店', '重庆', '', '万盛经开区', '青年镇青羊二路 25 号'),
      '2025-12-30', '重庆老火锅底料 · 300 克/袋'),
    hotpot(cq16, 1699, merchant('cq-lianhui', '联惠到家生活超市检查站店', '南川区池燕飞食品经营部东环路店', '零售小店',
      '重庆', '', '南川区', '东城街道东环路 185 号附 2 号 · 美团网络抽样', ['联惠到家生活超市（检查站店）']),
      '2026-01-27', '重庆火锅底料 · 400 克/袋'),
    hotpot(cq16, 1905, merchant('cq-liaojun', '廖军调料', '开州区廖军食品经营部', '市场摊位',
      '重庆', '', '开州区', '汉丰街道新民居农贸市场 22 号 · 美团网络抽样'),
      '2025-11-13', '重庆火锅底料 · 300 克/袋'),
    hotpot(cq20, 2439, merchant('cq-liandong', '联东生活超市', '南川区联东生活超市（个体工商户）', '零售小店', '重庆', '', '南川区', '东城街道东街 75 号'),
      '2025-09-25', '重庆老火锅底料 · 400 克/袋'),
    result(sz1, 96, 'DBJ26440300003700092ZF',
      merchant('sz-jinlefu', '观湖金乐福百货商店', '深圳市龙华区观湖金乐福百货商店', '零售小店', '广东', '深圳', '龙华区', '观湖街道大和社区大和村 300 号'),
      '2025-10-20', '重庆老火锅底料 · 75 克/份', '厨元帅'),
  ],
}
const tz19 = source('泰州市市场监管局 · 中国质量新闻网', '2020-01', '2019 年 11 月食品监督抽检与风险监测结果 · 第 637、638 项（第 32 页）',
  'https://www.cqn.com.cn/ms/att/site2/20200101/IMG00ff5a45265f52780823822.pdf#page=32')
const runxuan = merchant('tz-runxuan', '泰州润轩商业', '泰州市海陵区润轩商业有限公司', '商超零售',
  '江苏', '泰州', '海陵区', '梅兰东路 299 号')
const hkEggs = [
  sampleRow(runxuan, '2019-10-17', '新鲜谷物鸡蛋 · 510 克，12 枚/盒', tz19, '汇总表第 637 项', { sampleId: 'TZ2019MC02129' }),
  sampleRow(runxuan, '2019-10-17', '营养鸡蛋 · 510 克，12 枚/盒', tz19, '汇总表第 638 项', { sampleId: 'TZ2019MC02130' }),
]

const sc19 = source('四川省市场监管局', '2024-09-12', '食品抽检 2024 年第 19 号 · 附件 2 合格信息（第 28 至 29 页）',
  'https://scjgj.sc.gov.cn/scsjgj/c104536/2024/9/12/917889760c7e4eb2acdef3a78b038105/files/%E9%99%84%E4%BB%B62-%E5%90%88%E6%A0%BC-2024%E5%B9%B419%E5%8F%B7%E9%A3%9F%E5%93%81%E6%8A%BD%E6%A3%80%E4%BF%A1%E6%81%AF.pdf#page=28')
const cdHigh = source('成都高新区', '2026-11-30', '食品安全抽检信息 · 第 165 项（第 7 页）', 'https://www.cdht.gov.cn/cdht/c139819/2026-11/30/32de3b210ce7409eb33768cca914c570/files/2cb4888fce5b4c558b357f6820e7dd46.pdf#page=7')
const leshan = merchant('ls-sanba', '三八超市嘉州新城店', '乐山三八超市连锁有限公司嘉州新城店',
  '商超零售', '四川', '乐山')
const siqiLinks: Link[] = [
  sampleRow(leshan, '2024-07-13', '手撕牛肉 · 麻辣味', sc19, '附件 2 第 281 项 · 第 28 页'),
  sampleRow(leshan, '2024-07-11', '手撕牛肉 · 五香味', { ...sc19, url: sc19.url.replace('page=28','page=29') },
    '附件 2 第 282 项 · 第 29 页'),
  sampleRow(merchant('sn-haoshihui', '好食汇副食店', '遂宁市河东新区好食汇副食店', '零售小店', '四川', '遂宁', '河东新区'),
    '2024-06-22', '手撕牛肉 · 五香味', sc19, '附件 2 第 280 项 · 第 28 页',
    { note: '抽检表列明委托方为湖北良品铺子食品工业有限公司，生产商为西昌思奇香。这份样品合格，表内没有直接采购凭证。' }),
  {
    target: merchant('lp-foods', '湖北良品铺子食品工业', '湖北良品铺子食品工业有限公司', '食品品牌', '湖北', '武汉', '东西湖区'),
    period: '2024.06.22 批次', item: '手撕牛肉 · 五香味', evidence: '委托生产',
    locator: '附件 2 第 280 项 · 第 28 页', sources: [sc19],
    note: '合格抽检表在同一行列明委托方与生产商。抽样地点为遂宁好食汇副食店，不能据此推断其他门店供货情况。',
  },
  sampleRow(merchant('cd-itoyokado', '伊藤洋华堂高新店', '成都伊藤洋华堂有限公司高新店', '商超零售', '四川', '成都', '高新区'),
    '2026-04-12', '手撕干肉 · 五香味，120 克/袋', cdHigh, '抽检结果第 165 项', { sampleId: 'XBJ26510119003946288' }),
]
const fj = '福建省市场监管局'
const fj4 = source(fj, '2026-04-17', '2026 年第 4 期食品安全监督抽检信息通告',
  'https://scjgj.fujian.gov.cn/zt/spaqgzgx/spaqjg/202604/t20260417_7126363.htm')
const fj4table = source(fj, fj4.date, '第 4 期附件 1 · 第 1062 项（第 159 页）', 'https://scjgj.fj.gov.cn/zw/zfjd/ccjc/202604/P020260417646628148956.pdf#page=159')
const fz12 = source('福州市市场监管局', '2026-09-11', '第 12 期监督抽检 · 第 46 项（第 12 页）', 'https://www.fuzhou.gov.cn/zgfzzt/spypaq/aqjd/202609/P020260911415606085798.pdf#page=12')
const fj42 = source(fj, '2025-12-26', '第 42 期附件 1 · 第 868 项（第 146 页）', 'https://scjgj.fj.gov.cn/zw/zfjd/ccjc/202512/P020251226631324978711.pdf#page=146')
const fj6 = source(fj, '2026-05-09', '第 6 期附件 · 第 177 项（第 45 页）', 'https://scjgj.fj.gov.cn/zw/zfjd/ccjc/202605/P020260509552682394759.pdf#page=45')
const fj11 = source(fj, '2021-03-26', '第 11 期食品安全监督抽检信息公告 · 第四部分', 'https://scjgj.fujian.gov.cn/zfxxgkzl/xxgkml/zdlyxxgk/spaq/spcj/202103/t20210326_5557411.htm')
const fj11Table = source(fj, fj11.date, '第 11 期附件 1 · 不合格产品信息表', 'https://scjgj.fujian.gov.cn/zfxxgkzl/xxgkml/zdlyxxgk/spaq/spcj/202103/P020210326596753588177.xls')
const fj9 = source(fj, '2026-07-17', '第 9 期附件 1 · 第 787 至 789 项（第 197 至 198 页）', 'https://scjgj.fujian.gov.cn/zt/spaqgzgx/spaqjg/202607/P020260717639772029457.pdf#page=197')
const rt = merchant('rt-jianyang', '大润发南平建阳', '南平市建阳区大润发商业有限公司', '商超零售',
  '福建', '南平', '建阳区', '', ['RT-Mart'])
const pt = merchant('pt-runde', '莆田润德商业', '莆田润德商业有限公司', '商超零售',
  '福建', '莆田', '荔城区', '镇海街道八二一南街 98 号')

const qimingLinks = [
  sampleRow(pt, '2025-06-06', '巴浪鱼干 · 150 克/盒', fj4table, '第 1062 项 · 第 159 页',
    { eventDate: fj4.date, note: '过氧化值（以脂肪计）项目复检不合格。' }),
  sampleRow(pt, '2025-06-03', '梅鱼干 · 100 克/盒', { ...fj4table, title: '第 4 期附件 1 · 第 1058 项（第 159 页）' }, '第 1058 项 · 第 159 页'),
  sampleRow(merchant('fz-minzhen', '福州闽臻食品', '福州闽臻食品有限公司', '网店', '福建', '福州', '闽清县', '上莲乡上莲街 83 号-9 · 淘宝网络抽样'),
    '2026-01-29', '巴浪鱼干 · 250 克/袋', fz12, '第 46 项 · 第 12 页'),
  sampleRow(merchant('pupu-changle', '朴朴长山湖分店', '福州朴朴电子商务有限公司福州长乐区长山湖分店', '生鲜门店',
    '福建', '福州', '长乐区', '航城街道锦江花园三区超市一层', ['朴朴超市长山湖店', 'pupu']),
    '2025-08-03', '干贝 · 200 克/袋', fj42, '第 868 项 · 第 146 页'),
  sampleRow(merchant('pupu-fuqing', '朴朴福塘路分店', '福州朴朴电子商务有限公司福清市福塘路分店', '生鲜门店',
    '福建', '福州', '福清市', '音西街道福塘路音西农贸综合市场一层', ['朴朴超市福塘路店', 'pupu']),
    '2026-03-02', '干贝 · 200 克/袋', fj6, '第 177 项 · 第 45 页'),
  sampleRow(rt, '2020-08-28', '齐明干海带', fj11, '第四部分 · 附件 1 水产制品第 1 项',
    { eventDate: fj11.date, sources: [fj11, fj11Table], sampleId: 'SC20350000361480198', note: '2021 年通告记录这份干海带铅项目不合格。' }),
  sampleRow(rt, '2026-01-03', '齐明巴浪鱼 · 散装', fj9, '第 787 项 · 第 197 页'),
  sampleRow(rt, '2025-12-08', '鱿鱼干 · 散装', fj9, '第 788 项 · 第 197 页'),
  sampleRow(rt, '2026-01-06', '齐明淡虾皮 · 散装', { ...fj9, url: fj9.url.replace('page=197','page=198') }, '第 789 项 · 第 198 页'),
  result(sz251219, 2255, 'DBJ25440300601928222',
    merchant('pupu-shangsha', '朴朴福田上沙店', '深圳市朴朴网络科技有限公司福田上沙店', '生鲜门店', '广东', '深圳', '福田区',
      '沙头街道金地社区沙嘴路 53 号', ['朴朴超市福田上沙店', 'pupu']),
    '2025-08-01', '巴浪鱼干（预制动物性水产干制品）· 150 克/袋', '齐明 QI MING'),
]

export function addRegionalRecords(supplier: Supplier): Supplier {
  if (supplier.id === 'yongyi') return { ...supplier, links: [...supplier.links, yongyiSample] }
  if (supplier.id === 'siqixiang') return { ...supplier, food: '风干肉', links: [...supplier.links, ...siqiLinks] }
  if (supplier.id === 'hongxuan') return { ...supplier, links: [...supplier.links, ...hkEggs] }
  if (supplier.id !== 'qiming') return supplier
  return {
    ...supplier,
    events: [
      ...supplier.events,
      { date: fj4.date, status: '抽检不合格', title: '莆田抽检巴浪鱼干复检不合格',
        summary: '福建省第 4 期抽检附件列明，莆田润德商业的一批巴浪鱼干过氧化值（以脂肪计）复检不合格。', sources: [fj4, fj4table] },
      { date: fj11.date, status: '抽检不合格', title: '干海带铅含量不合格',
        summary: '福建省通报披露，南平市建阳区大润发商业有限公司销售、标称福州齐明生产的干海带铅项目不合格。该批次生产日期为 2020 年 8 月 28 日。', sources: [fj11, fj11Table] },
    ],
    links: [...supplier.links, ...qimingLinks],
  }
}
