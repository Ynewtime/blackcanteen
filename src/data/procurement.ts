import { merchant } from './records.ts'
import { place, source, type Incident, type Link, type Partner, type Source, type Status, type Supplier } from './schema.ts'

// Only named transactions established by a public notice or an inspection decision.
// "via" is a documented route within that notice. An intermediate business was not
// necessarily sampled, so the test result belongs only to the relevant endpoint.
function transaction(target: Partner, ref: Source, period: string, item: string,
  locator: string, note: string, details: { via?: Partner; tested?: boolean; through?: string; sheet?: Source } = {}): Link {
  return {
    target, period, item, note, locator, eventDate: ref.date, purchase: true,
    sources: details.sheet ? [ref, details.sheet] : [ref], through: details.through,
    evidence: details.via ? '间接供货' : '购销记录', via: details.via ? [details.via.id] : undefined,
    test: details.tested ? '抽检不合格' : undefined,
  }
}

function disclosure(ref: Source, title: string, summary: string, status: Status = '抽检不合格', sheet?: Source): Incident {
  return { date: ref.date, title, summary, status, sources: sheet ? [ref, sheet] : [ref] }
}

function zhengzhou(area: '新郑市' | '中原区', date: string, issue: string, page: string) {
  return source(area === '新郑市' ? '新郑市市场监管局' : '郑州市中原区市场监管局', date,
    '不合格食品核查处置通告 · ' + issue,
    'https://public.' + (area === '新郑市' ? 'xinzheng' : 'zhongyuan') + '.gov.cn/D49Y/' + page + '.jhtml')
}
const xz91 = zhengzhou('新郑市', '2025-10-10', '2025 年第 9-1 期', '10002237')
const xz93 = zhengzhou('新郑市', '2025-10-10', '2025 年第 9-3 期', '10002317')
const jk1 = source('郑州经开区市场监管局', '2025-02-17', '17 批次不合格食品核查处置通告 2025 年第 1 期',
  'https://public.zzjkq.gov.cn/D49Y/9076648.jhtml')
const zy16 = zhengzhou('中原区', '2024-12-13', '第 16 期', '8890828')
const xz11 = zhengzhou('新郑市', '2025-12-10', '2025 年第 11-1 期', '10002477')
const xz12 = zhengzhou('新郑市', '2026-01-12', '2025 年第 12-2 期', '10002692')
const zy13 = zhengzhou('中原区', '2024-10-18', '第 13 期', '8816129')
const zy14 = zhengzhou('中原区', '2024-11-06', '第 14 期', '8796461')
const zy31 = zhengzhou('中原区', '2025-12-04', '第 31 期', '9769405')
const zy33 = zhengzhou('中原区', '2025-12-23', '第 33 期', '9804111')

const xiaodeng = merchant('xiaodeng', '小邓蔬菜店', '新郑市小邓蔬菜店', '生鲜门店',
  '河南', '郑州', '新郑市', '龙湖镇紫荆山南路新商都市场蔬菜区 9 号')
const dennis = merchant('dennis-lt', '丹尼斯礼通一街分公司', '河南丹尼斯百货有限公司礼通一街分公司',
  '商贸企业', '河南', '郑州', '经济技术开发区')
const liancai = merchant('liancai', '景田中央厨房（莲菜网）', '河南景田中央厨房有限公司',
  '食品企业', '河南', '郑州', '', '', ['莲菜网'])
function quanrixian(id: string, branch: string) {
  return merchant('qr-' + id, '全日鲜' + branch, '郑州市全日鲜生活便利店有限公司' + branch, '商超零售', '河南', '郑州', '中原区')
}
const fengshi: Supplier = {
  id: 'fengshi', name: '河南冯氏蔬菜配送', fullName: '河南冯氏蔬菜配送有限公司', aliases: ['冯氏配送'],
  place: place('河南', '郑州', '中牟县'), category: '果蔬及制品', food: '姜、黄瓜', art: 'ginger',
  scope: '八份通报分别记载了购进方、配送方和终端门店。部分门店经中间商进货，抽检结论仅对应各自的商品和批次。',
  events: [
    disclosure(xz11, '餐饮店采购的姜检出噻虫胺超标',
      '新郑市市场监管局从那拉提西域餐饮店的进货单追到小邓蔬菜店，再查到冯氏配送。餐饮店已履行进货查验义务，未予立案，复查通过。上游线索已移送属地部门。'),
    disclosure(zy31, '西站路店销售的黄瓜噻虫嗪不合格',
      '全日鲜西站路店提供了冯氏配送开具的销货清单和门店配送进货单。该店张贴了召回公告，并完善进货台账。'),
    // Two different notices share a publication date. Keep the finding and citation on each sample.
    disclosure(xz93, '玉前路店生姜和龙湖泰山店黄瓜抽检不合格',
      '新郑市同日发布两份通告。第 9-3 期记载丹尼斯玉前路店的生姜噻虫胺不合格，第 9-1 期记载全日鲜龙湖泰山店的黄瓜噻虫嗪不合格。两店均提供进货凭证，监管部门决定不予立案。', '抽检不合格', xz91),
    disclosure(jk1, '第十九大街店的水洗生姜抽检不合格',
      '通告第四项确认从冯氏配送购入水洗生姜，未列具体不合格项目。该店发布召回公告，整改复查通过。标题与正文的店名写法不同，按同一条记录列示。'),
    disclosure(zy16, '长椿路二店的姜毒死蜱不合格',
      '中原区通告列明供货企业和购进日期。门店已履行进货查验义务，免予处罚，整改时曾停止向该批姜的采购处采买。是否恢复采购未知。'),
    disclosure(zy14, '冉屯西路店的姜两项农残不合格',
      '丹尼斯礼通一街分公司于 6 月 29 日购进，6 月 30 日进入冉屯西路店。监管抽检发现噻虫胺、噻虫嗪不合格。经协查核实来源，门店免予处罚。'),
    disclosure(zy13, '秦岭路二店的姜两项农残不合格',
      '丹尼斯礼通一街分公司于 7 月 1 日购进，7 月 2 日进入秦岭路二店。监督抽检发现噻虫胺、噻虫嗪不合格。门店提供进货证明，免予处罚。'),
  ],
  links: [
    transaction(xiaodeng, xz11, '2025.09.03 购进', '姜', '第十九项 · 上游追溯',
      '通报确认该店从冯氏配送购入这批姜，次日售给那拉提西域餐饮店。监管抽样地点为餐饮店。'),
    transaction(merchant('nalati', '那拉提西域餐饮店', '新郑市那拉提西域餐饮店', '餐饮门店', '河南', '郑州', '新郑市'),
      xz11, '2025.09.04 购进', '姜 · 4 公斤', '第十九项 · 检验报告 SC2025090374',
      '从小邓蔬菜店进货，当天抽检的姜噻虫胺不合格。门店提供进货单据、供货方营业执照和检测报告。监管部门不予立案，整改复查通过。', { via: xiaodeng, tested: true }),
    transaction(quanrixian('xizhan', '西站路店'), zy31, '2025.07.31 购进', '黄瓜 · 10 公斤', '第一项 · 检验报告 F2025073113196',
      '直接向冯氏配送采购，留有销货清单和进货单。当批黄瓜噻虫嗪不合格，门店已张贴召回公告。', { tested: true }),
    { ...transaction(merchant('dennis-yuqian', '丹尼斯新郑玉前路店', '郑州丹尼斯生活广场有限公司新郑玉前路分公司', '商超零售', '河南', '郑州', '新郑市'),
      xz93, '2025.07.28 购进', '生姜 · 15 公斤', '第七项（二）（四）',
      '该批生姜噻虫胺不合格。玉前路店提供购进凭证和供货方营业执照，未予立案，整改复查通过。', {tested:true}),
      finding:'生姜噻虫胺不合格' },
    { ...transaction(merchant('qr-taishan', '全日鲜龙湖泰山店', '郑州市全日鲜生活便利店有限公司龙湖泰山店', '商超零售', '河南', '郑州', '新郑市'),
      xz91, '2025.06.21 购进', '黄瓜 · 20 公斤', '第六项（二）（四）· 检验报告 F2025062309023',
      '6 月 23 日抽检的黄瓜噻虫嗪不合格。门店提供了该批进货凭证，监管部门不予立案，整改复查通过。', {tested:true}),
      finding:'黄瓜噻虫嗪不合格' },
    transaction(merchant('qr-shijiu', '全日鲜第十九大街店', '郑州市全日鲜生活便利店有限公司（经开区门店）', '商超零售', '河南', '郑州', '经开区'),
      jk1, '2024.12.03 购进', '水洗生姜 · 5 公斤', '网页所附 Word 文档第四项（一）（二）',
      '检验结论不合格，通告未列具体项目。第四项标题写「第十九大街店店」，正文写「第十九店」。门店已发布召回公告，整改复查通过。', {tested:true}),
    transaction(quanrixian('changchun','长椿路二店'), zy16, '2024.08.13 购进', '姜 · 5 公斤', '第十五项（一）至（三）· 购进和停止采买',
      '该批姜毒死蜱不合格。门店获免予处罚，整改时曾停止向该批食品的采购处采买，复查通过。', {tested:true}),
    transaction(dennis, zy13, '2024.07.01 购进', '姜', '第八项 · 购进与协查记录',
      '从冯氏配送购进，当日快检合格，次日进入秦岭路二店。后续监督抽检在门店进行。'),
    transaction(quanrixian('qinling', '秦岭路二店'), zy13, '2024.07.02 上架', '姜 · 5 公斤', '第八项 · 检验报告 RPSP240700346',
      '经丹尼斯礼通一街分公司购入。7 月 3 日监督抽检噻虫胺、噻虫嗪不合格，门店免予处罚。', { via: dennis, tested: true }),
    transaction(dennis, zy14, '2024.06.29 购进', '姜', '第十七项 · 购进与协查记录',
      '从冯氏配送购进，当日快检合格，翌日进入冉屯西路店。与 7 月 1 日的采购分开列示。'),
    transaction(quanrixian('rantun', '冉屯西路店'), zy14, '2024.06.30 上架', '姜 · 5 公斤', '第十七项 · 检验报告 RPSP240700151',
      '经丹尼斯礼通一街分公司购入。7 月 2 日监督抽检噻虫胺、噻虫嗪不合格，门店免予处罚。', { via: dennis, tested: true }),
  ],
}
const yihe: Supplier = {
  id: 'yihe', name: '河南怡禾农产品', fullName: '河南怡禾农产品有限公司',
  place: place('河南', '郑州', '中牟县', '河南万邦国际农产品物流城'), category: '果蔬及制品', food: '姜', art: 'ginger',
  events: [disclosure(zy33, '餐饮店使用的姜噻虫胺不合格',
    '中原区监管部门查明，涉案姜由景田中央厨房从怡禾购进，再配送给须水邓记。餐饮公司获免罚，整改复查通过。通报未认定污染发生在哪一环节。')],
  links: [
    transaction(liancai, zy33, '2025.10.09、10.12 配送', '姜', '第三项 · 来源核查',
      '莲菜网从河南万邦国际农产品物流城的怡禾购入，再分两次送至须水邓记。所列是配送日期，未披露向怡禾进货的确切日期。', { through: '2025-10-12' }),
    transaction(merchant('xushui', '须水邓记餐饮', '郑州须水邓记餐饮有限公司', '餐饮门店', '河南', '郑州', '中原区'),
      zy33, '2025.10.09、10.12 收货', '姜 · 共 4 公斤', '第三项 · 检验报告 DBJ25410100148633554',
      '莲菜网两次配送。10 月 14 日店内取样，噻虫胺不合格。餐饮公司免予处罚，复查通过。',
      { via: liancai, through: '2025-10-12', tested: true }),
  ],
}

const chuntianli: Supplier = {
  id: 'chuntianli', name: '郑州春天里餐饮', fullName: '郑州春天里餐饮服务有限公司',
  place: place('河南', '郑州'), category: '果蔬及制品', food: '姜', art: 'ginger',
  events: [disclosure(zy14, '餐饮企业采购的姜噻虫胺不合格',
    '通报记录锦艺宴秋向春天里购进姜。抽样检出噻虫胺 0.68 mg/kg，限值为 0.2 mg/kg。采购方未索取检测报告，收到警告并完成整改。')],
  links: [transaction(merchant('jinyiyanqiu', '锦艺宴秋餐饮', '郑州锦艺宴秋餐饮服务有限公司', '餐饮门店', '河南', '郑州', '中原区'),
    zy14, '2024.07.06 购进', '姜 · 17 斤', '第三项 · 检验报告 DBJ24410100463838445',
    '有供货方资质及票据。该批姜部分用于紫苏辣牛蛙和蒜子焖黄鳝等，门店于 9 月 30 日完成整改。', { tested: true })],
}

const xianqing: Supplier = {
  id: 'xianqing', name: '新郑现清蔬菜批发部', fullName: '新郑市现清蔬菜批发部',
  place: place('河南', '郑州', '新郑市'), category: '果蔬及制品', food: '姜', art: 'ginger',
  events: [disclosure(xz12, '两家百货店购入的姜噻虫胺不合格',
    '新郑市监管部门核实两批姜来自该批发部，因批发部未履行进货查验义务、未留存进货票据而给予警告。两家门店均提供了购进凭证，未予立案，整改复查通过。', '已处罚')],
  links: [
    transaction(merchant('bingyuxuan', '冰煜轩百货店', '新郑市冰煜轩百货店', '零售小店', '河南', '郑州', '新郑市'),
      xz12, '2025.08.23 购进', '姜 · 11.5 公斤', '第十一项',
      '购进凭证及上游营业执照齐备。该批姜噻虫胺不合格，门店未被立案，整改复查通过。', { tested: true }),
    transaction(merchant('hou-tun', '后屯鑫百惠日用百货店', '新郑市后屯鑫百惠日用百货店', '零售小店', '河南', '郑州', '新郑市'),
      xz12, '2025.08.19 购进', '姜 · 15 公斤', '第十项',
      '通报列明该店进货数量及供货企业。该批姜噻虫胺不合格，门店未被立案，整改复查通过。', { tested: true }),
  ],
}

const linshu = source('临沭县市场监管局', '2026-04-08', '2026 年 1 至 3 月食品行政处罚典型案例信息公开',
  'https://www.linshu.gov.cn/info/3778/273094.htm')
const youxian: Supplier = {
  id: 'ls-youxian', name: '临沭优鲜蔬菜批发店', fullName: '临沭县优鲜蔬菜批发店',
  place: place('山东', '临沂', '临沭县'), category: '果蔬及制品', food: '辣椒', art: 'chili',
  events: [disclosure(linshu, '销售不合格辣椒，未能提供进货凭证',
    '批发店从临沂茂华农贸市场的流动摊位购入 7.5 公斤辣椒，全部售给正杰百货商店。监管部门给予批发店警告，没收违法所得 75 元，罚款 5,000 元。公示没有列明检验项目。', '已处罚')],
  links: [transaction(merchant('ls-zhengjie', '正杰百货商店', '临沭县正杰百货商店', '零售小店', '山东', '临沂', '临沭县'),
    linshu, '2025.12.16 上游购入', '辣椒 · 7.5 公斤', '第 17 项 · 沭市监处罚〔2026〕67 号',
    '公示指明整批不合格辣椒的买方。日期为批发店购入日期，未披露下游收货日。处罚对象为批发店。')],
}
const zhende: Supplier = {
  id: 'zhende', name: '威海珍得海洋食品', fullName: '威海珍得海洋食品有限公司',
  place: place('山东', '威海'), category: '水产海鲜', food: '海燕鱼干', art: 'fish',
  events: [disclosure(linshu, '海燕鱼干抽检不合格',
    '临沭县公示披露了这批海燕鱼干的进货记录和处置情况，未写明具体检验项目。销售门店履行进货查验义务，获免予处罚。')],
  links: [transaction(merchant('ls-jiajiayue', '家家悦临沭万达店', '临沂家家悦超市有限公司临沭万达店', '商超零售', '山东', '临沂', '临沭县'),
    linshu, '2025.08.25 购进', '海燕鱼干 · 10 袋，每袋 250 克', '第 9 项 · 沭市监处罚〔2026〕26 号',
    '售出 4 袋，另 6 袋被抽样。门店留存进货记录，能提供供应商资质和检测报告，收到不合格报告后张贴公告，免予处罚。', { tested: true })],
}
const longyang = source('保山市隆阳区市场监管局', '2026-09-11', '云市监保隆处罚〔2026〕129 号 · 鸡蛋批发行政处罚决定',
  'https://longyang.gov.cn/info/5421/14140229.htm')
const laobiao: Supplier = {
  id: 'ly-laobiao', name: '隆阳老表鲜鸡蛋批发部', fullName: '隆阳区老表鲜鸡蛋批发部', aliases: ['佬俵鲜鸡蛋鹌鹑蛋批发部'],
  place: place('云南', '保山', '隆阳区', '九隆街道'), category: '乳品蛋类', food: '鸡蛋', art: 'eggs',
  events: [disclosure(longyang, '批发的鸡蛋甲氧苄啶超标',
    '施甸县移送的线索及双方进销单据指向这家批发部。该批鸡蛋检出甲氧苄啶 15.6 μg/kg，限值为 10 μg/kg。批发部获警告，没收违法所得 240 元，罚款 1,000 元。', '已处罚')],
  links: [transaction(merchant('sd-zhenan', '施甸浙南商贸', '施甸浙南商贸有限公司', '商贸企业', '云南', '保山', '施甸县'),
    longyang, '2026.02.11 购进', '鸡蛋 · 20 件，每件 12 板', '检验报告 DBJ26530500725331242',
    '监管部门在 3 月 3 日对该公司经营的这批鲜蛋抽样。收货方出具采购收货单和检验检测报告，处罚决定针对批发部。', { tested: true })],
}

const qiyang = source('祁阳市市场监管局', '2026-05-14', '祁阳市乐佳中润联华商贸有限公司经营鲜鸡蛋案核查处置公示',
  'https://www.qy.gov.cn/qy/cjjgxxgs/202605/a9ebf53ea0114f2e9bb726443eaccf0a.shtml')
const dongzhihui: Supplier = {
  id: 'qy-dongzhihui', name: '祁阳董志辉蛋类', fullName: '祁阳市董志辉蛋类经营有限公司',
  place: place('湖南', '永州', '祁阳市'), category: '乳品蛋类', food: '鲜鸡蛋', art: 'eggs',
  events: [disclosure(qiyang, '鲜鸡蛋两项兽药残留不合格',
    '祁阳市抽检发现，乐佳中润联华商贸购入的一批鲜鸡蛋甲氧苄啶、磺胺类总量不合格。该公司提供进购凭证，发布召回公告，监管部门对其不予立案。')],
  links: [transaction(merchant('qy-lejia', '祁阳乐佳中润联华', '祁阳市乐佳中润联华商贸有限公司', '商超零售', '湖南', '永州', '祁阳市'),
    qiyang, '2026.02.01 购进', '鲜鸡蛋 · 10 公斤', '检验报告 FS26020158014',
    '2 月 3 日抽样。买方提供购进单据、供货商营业执照及快检报告，已履行进货查验义务。', { tested: true })],
}

const mawei = source('福州经济技术开发区市场监管局', '2026-02-04', '食品流通环节风险控制与核查处置通告 · 第 6 期',
  'https://www.mawei.gov.cn/xjwz/zwgk/zfxxgkzdgz/spypaq/spypjg/202602/t20260204_5281367.htm')
const tianyi: Supplier = {
  id: 'jj-tianyi', name: '晋江田亿水果批发', fullName: '晋江田亿水果批发有限公司',
  place: place('福建', '泉州', '晋江市'), category: '果蔬及制品', food: '芒果', art: 'mango',
  events: [disclosure(mawei, '小金煌芒果乙酰甲胺磷不合格',
    '马尾区抽检一批购自晋江田亿的小金煌芒果，乙酰甲胺磷项目初检、复检均不合格。水果店启动召回，主管部门决定对该店不予行政处罚。')],
  links: [transaction(merchant('mw-gejun', '马尾格郡水果店', '福州市马尾区格郡水果店', '生鲜门店', '福建', '福州', '马尾区'),
    mawei, '2025.06.17 购进', '小金煌芒果 · 12.4 斤', '第一项 · 复检报告 204002500090',
    '监管通告列明进货方、供货方及购进数量。购进当天抽样，复检仍不合格，监管部门对该店不予处罚。', { tested: true })],
}

const zj39 = source('浙江省市场监管局', '2025-11-04', '2025 年第 39 期食品安全监督抽检信息通告', 'https://zjamr.zj.gov.cn/art/2025/11/4/art_1228969898_59048926.html')
const zj41 = source('浙江省市场监管局', '2025-11-17', '2025 年第 41 期食品安全监督抽检信息通告', 'https://zjamr.zj.gov.cn/art/2025/11/17/art_1228969898_59049348.html')
const rows39 = source('新浪财经', '2025-11-04', '第 39 期通告及不合格食品附表 · 第 9 项', 'https://finance.sina.com.cn/jjxw/2025-11-04/doc-infwfawv0197740.shtml')
const rows41 = source('新浪财经', '2025-11-18', '第 41 期通告及不合格食品附表 · 第 32 项', 'https://finance.sina.cn/2025-11-18/detail-infxvaxe4101870.d.html')
const qichun: Supplier = {
  id: 'yn-qichun', name: '云南淇椿供应链', fullName: '云南淇椿供应链管理有限公司',
  place: place('云南'), category: '果蔬及制品', food: '荷兰豆', art: 'snowpea',
  events: [
    disclosure(zj41, '华商星光城店荷兰豆农残不合格',
      '浙江通报明确列出淇椿为该店的采购来源。该批荷兰豆检出吡唑醚菌酯 0.116 mg/kg，标准限值为 0.02 mg/kg。', '抽检不合格', rows41),
    disclosure(zj39, '留下西溪路店荷兰豆农残不合格',
      '该店销售、购自云南淇椿的荷兰豆检出吡唑醚菌酯 0.235 mg/kg，标准限值为 0.02 mg/kg。', '抽检不合格', rows39),
  ],
  links: [
    transaction(merchant('lh-huashang', '世纪联华华商星光城店', '浙江世纪联华超市有限公司华商星光城店',
      '商超零售', '浙江', '杭州', '西湖区', '翠苑街道文三路 500 号星光城 10 幢 1 层 22 室'),
      zj41, '2024.11.21 批次', '荷兰豆', '第三部分（四）· 附表第 32 项',
      '通告点名采购来源，附表记录该店地址和这批荷兰豆的检验结果。与留下西溪路店是不同批次。', { tested: true, sheet: rows41 }),
    transaction(merchant('lh-xixi', '世纪联华留下西溪路店', '浙江世纪联华超市有限公司留下西溪路店',
      '商超零售', '浙江', '杭州', '西湖区', '留下街道留下街 118 号'),
      zj39, '2024.12.02 批次', '荷兰豆', '第三部分（四）· 附表第 9 项',
      '通告列明该店采购自云南淇椿，所列日期取自附表。结论只对应这份样品。', { tested: true, sheet: rows39 }),
  ],
}

export const procurement: Supplier[] = [
  fengshi, yihe, chuntianli, xianqing, youxian, zhende, laobiao, dongzhihui, tianyi, qichun,
]
