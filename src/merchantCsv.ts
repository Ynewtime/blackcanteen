import { isSampleLink, noticeRole } from './data/schema.ts'
import { impactFields, impactHeaders } from './health/impact.ts'
import { hasTrade, type Outlet } from './catalog.ts'
import { catalogDate, intermediaries } from './data/index.ts'

function field(text = '') {
  // Quote every field, protect formulas, and make each physical line one record.
  const plain = text.replace(/[\r\n]+/g, ' ')
  const safe = /^\s*[=+@-]/.test(plain) ? "'" + plain : plain
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function csvText(rows: string[][]) {
  return '\uFEFF' + rows.map(row => row.map(field).join(',')).join('\r\n') + '\r\n'
}

// Deliberately takes only public results. No query, notes, or personal status.
export function merchantCsv(partners: Outlet[]) {
  const rows = [[
    '商户名称', '主体全称', '类型', '省级', '城市', '区县', '公开地点', '上游企业', '中间环节（通报列明）',
    '商品', '商标', '记录时间', '依据', '核对状态', '有明确购销记录', '记录性质', '抽样编号', '来源定位',
    '记录说明', '披露日期', '来源', '原文链接', '补充来源链接', '收录说明', '上游角色', '上游省级', '上游城市', '上游区县', '检验项目或案情', '受检方处置', ...impactHeaders,
  ]]
  for (const p of partners) {
    for (const link of p.incoming) {
      const { evidence, supplier, sources } = link
      const sample = isSampleLink(link)
      const kindLabel = sample ? '抽检不合格' : '风险往来 / 涉案关联（' + evidence + '）'
      rows.push([
        p.name, p.fullName || '', p.kind, p.place?.province || '', p.place?.city || '', p.place?.district || '',
        p.place?.site || '', supplier.retailOnly ? '（未另列标称上游）' : supplier.fullName,
        link.via?.map(id => intermediaries[id].fullName ?? intermediaries[id].name).join(' → ') || '',
        link.item, link.mark || '', link.period, evidence, link.reviewStatus === 'auto' ? '自动采集待核' : '已人工复核',
        hasTrade(link) ? '是' : '未见明确购销记录',
        kindLabel, link.sampleId || '', link.locator || '', link.note, sources[0].date,
        sources.map(s => s.publisher + '《' + s.title + '》').join(' / '),
        sources[0].url, sources.slice(1).map(s => s.url).join(' '),
        '公开资料更新至 ' + catalogDate + '。检验结论仅限所列样品，风险往来不代表已证实收到问题批次。',
        noticeRole(supplier,link) || (hasTrade(link) ? '列明供货方' : '关联上游'),
        supplier.place.province, supplier.place.city, supplier.place.district,
        link.issue || link.finding || supplier.events.find(e=>e.date===link.eventDate)?.title || '', link.outcome || '',
        ...impactFields(sample ? [link] : []),
      ])
    }
  }
  return csvText(rows)
}

export function downloadMerchants(partners: Outlet[]) {
  downloadCsv(merchantCsv(partners), '黑食堂-风险溯源明细-' + partners.length + '家-' + catalogDate + '.csv')
}

export function downloadCsv(contents: string, filename: string) {
  const csv = new Blob([contents], { type: 'text/csv;charset=utf-8' })
  const href = URL.createObjectURL(csv)
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(href), 1500)
}
