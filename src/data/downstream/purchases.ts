import { sourceSuppliers } from '../source.ts'
import { suppliers } from '../legacy.ts'
import { isSampleLink, type Link, type Partner } from '../schema.ts'
import type { Citation, CustomerKind, Supply } from './schema.ts'

// The inspection catalogue and the commercial relationship directory are
// independent projections. A supplier name on the packaging by itself is never
// evidence of a sale. Only an explicit pointer can link the two projections.
const enrolled = new Map(suppliers.map(s => [s.id, s.links.filter(isSampleLink)]))
const additionalReceipt: Citation = {
  publisher: '施甸县市场监管局', date: '2026-05-27',
  title: '云市监保施处罚〔2026〕18号', url: 'https://shidian.gov.cn/info/4501/3837343.htm',
  locator: '收货企业陈述及进货记录，2 月 11 日购进 20 件',
}

function kindOf(p: Partner): CustomerKind {
  if (p.kind.startsWith('餐饮')) return '餐饮'
  if (p.kind === '商超零售' || p.id === 'dennis-lt' || p.id === 'hd-ningmeng' || /超市/.test(p.name)) return '商超'
  if (['市场摊位', '零售小店', '生鲜门店'].includes(p.kind)) return '小店'
  return '其他'
}

function purchaseRefs(link: Link): [Citation, ...Citation[]] {
  const sources = link.sources.map(s => ({
    ...s, locator: link.locator || link.target.name,
    title: s.title.replace(/(附件 [34]) 不?合格信息/, '$1'),
  }))
  // Give the exact page priority over a general notice.
  if (sources.at(-1)?.url.includes('.pdf#page=')) sources.reverse()
  if (link.target.id === 'sd-zhenan') sources.push(additionalReceipt)
  if (!sources.length) throw Error('缺少购进来源 ' + link.target.name)
  return [sources[0], ...sources.slice(1)]
}

export const purchases: Supply[] = []
for (const s of sourceSuppliers) {
  // Separate citations for Furun and Xunxin below / in the additional disclosures.
  const failed = enrolled.get(s.id)
  if (!failed?.length || s.id === 'furun' || s.id === 'xunxin' || s.id === 'ls-youxian') continue
  for (const l of s.links) {
    if (l.purchase !== true) continue
    const p = l.target
    const via = l.via?.map(id => {
      const intermediate = s.links.find(v => v.target.id === id && v.eventDate === l.eventDate)
      if (!intermediate) throw Error('缺少同笔购销的中间商 ' + id)
      return intermediate.target.fullName || intermediate.target.name
    }).join(' → ')
    const place = [...new Set([p.place?.province, p.place?.city, p.place?.district])].filter(Boolean).join(' · ')
      .replace(/^河南 · 郑州 · 经开区$/, '河南 · 郑州 · 经济技术开发区')
    const date = l.through || l.period.slice(0, 10).replaceAll('.', '-')
    // Original source object for the inspected unit, or an explicitly named step
    // on this same notice's route. Never associate by customer or date alone.
    const matches = failed.filter(row => row === l || (row.via?.includes(p.id) && row.eventDate === l.eventDate &&
      row.sources.some(ref => l.sources.some(other => other.url === ref.url))))
    if (matches.length > 1) throw Error('核实该笔进货所涉的样品 ' + p.name)
    const sample = matches[0] && {
      target: matches[0].target.id, date: matches[0].eventDate!,
      role: matches[0] === l ? 'tested' as const : 'handled' as const,
    }
    const common = {
      id: s.id, kind: kindOf(p), name: p.name, full: p.fullName || p.name, place, product: l.item, sample,
      state: p.id === 'qr-changchun' ? 'ended' as const : 'history' as const, refs: purchaseRefs(l), via,
    }

    if (s.id === 'yn-qichun') {
      purchases.push({ ...common, when: '', basis: '通告确认采购', timing: 'unknown',
        context: '批次 ' + date,
        note: '浙江省通告点名该店采购自云南淇椿。附表记录的是批次信息，未单列这家门店的收货日。' })
    } else if (p.id === 'liancai') {
      purchases.push({ ...common, when: '', basis: '通告确认采购', timing: 'unknown',
        context: '转送至 2025-10-12',
        note: '通报确认莲菜网向怡禾进货。10 月 9 日和 12 日是再送往须水邓记的日期，未公开向怡禾进货的日期。' })
    } else if (p.id === 'qr-qinling' || p.id === 'qr-rantun') {
      // These dates belong to the arrival in store, not to the order with the supplier.
      purchases.push({ ...common, when: date, basis: '到店', timing: 'trade',
        note: '通报载明丹尼斯礼通一街分公司购入后，次日进入这家门店。按到店日记录，未认定门店直接向冯氏下单。' })
    } else if (l.period.endsWith('购进') || p.id === 'xushui') {
      const basis = p.id === 'xushui' ? '收货' : '购进'
      const details: Record<string, string> = {
        'xiaodeng': '小邓蔬菜店从冯氏购姜，次日售给那拉提西域餐饮店。',
        'nalati': '门店从小邓蔬菜店进货，留有进货单。监管部门追溯到前一天的冯氏配送。',
        'dennis-yuqian': '新郑市监管部门查明该店从万邦农产品物流园的冯氏配送购入。门店保存了购进凭证和供货商营业执照。',
        'qr-taishan': '新郑市通报列出 6 月 21 日的购进记录和供货企业。6 月 23 日为抽样日。',
        'qr-shijiu': '通告第四项标题写「第十九大街店店」，正文写「第十九店」。同项只记一家。',
        'qr-changchun': '通报列明购进日与数量。该店整改时曾停止向这一批姜的原采购处采买，未披露确切停采日。仅限这家店。',
        'qr-xizhan': '门店留有冯氏配送的销货清单和进货单，通报明确记载购进日期和数量。',
        'dennis-lt': '中原区市场监管局通过协查确认分公司从冯氏配送购入，次日送至' + (date === '2024-07-01' ? '秦岭路二店。' : '冉屯西路店。'),
        'xushui': '莲菜网于 2025 年 10 月 9 日和 12 日向该店配送两次，共 4 公斤。这里列最近一次收货日。',
        'jinyiyanqiu': '核查处置通报确认从春天里餐饮购姜，门店提供了供货方资质和票据。',
        'bingyuxuan': '通报核对了该店的进货凭证、供货商营业执照及购进数量。',
        'hou-tun': '新郑市通报列明供货方及购进数量。',
        'ls-jiajiayue': '临沭县监管部门核查了进货记录、供应商资质和检测报告，记录仅限临沭万达店。',
        'sd-zhenan': '隆阳区、施甸县两地监管文书均指向这笔交易，收货方出具了采购收货单。',
        'qy-lejia': '门店提供了购进单据、供货商营业执照和快检报告。',
        'mw-gejun': '马尾区通报列明供货企业、购买日期和重量。',
      }
      const note = details[p.id] ?? (s.id.startsWith('jl-')
        ? '吉林省公开表格同时列明该供货方、购进单位和购进日期。' + (p.place?.site ? '地点为' + p.place.site + '。' : '') : '')
      if (!note) throw Error('请复核新增购进记录 ' + p.id)
      purchases.push({ ...common, when: date, timing: 'trade', basis, note })
    } else throw Error('请复核日期类型 ' + p.id)
  }
}
