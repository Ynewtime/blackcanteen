import { noticeRole } from './data/schema.ts'
import { impactFields, impactHeaders } from './health/impact.ts'
import { hasTrade, type Outlet } from './catalog.ts'
import { intermediaries, reviewedOn } from './data/index.ts'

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
    '商品', '商标', '记录时间', '依据', '有明确购销记录', '该样品抽检结果', '抽样编号', '来源定位',
    '记录说明', '披露日期', '来源', '原文链接', '补充来源链接', '收录说明', '上游角色', '上游省级', '上游城市', '上游区县', '检验项目或结论', '受检方处置', ...impactHeaders,
  ]]
  for (const p of partners) {
    for (const link of p.incoming) {
      const { evidence, supplier, sources } = link
      const test = link.test ?? evidence
      if (test !== '抽检不合格') throw Error('只能导出抽检不合格样品')
      rows.push([
        p.name, p.fullName || '', p.kind, p.place?.province || '', p.place?.city || '', p.place?.district || '',
        p.place?.site || '', supplier.fullName, link.via?.map(id => intermediaries[id].fullName ?? intermediaries[id].name).join(' → ') || '',
        link.item, link.mark || '', link.period, evidence, hasTrade(link) ? '是' : '未见明确购销记录',
        test, link.sampleId || '', link.locator || '', link.note, sources[0].date,
        sources.map(s => s.publisher + '《' + s.title + '》').join(' / '),
        sources[0].url, sources.slice(1).map(s => s.url).join(' '),
        '公开资料选录至 ' + reviewedOn + '。检验结论仅限所列样品。中间环节仅供溯源，不能据此认定责任。',
        noticeRole(supplier,link) || (hasTrade(link) ? '列明供货方' : '关联上游'),
        supplier.place.province, supplier.place.city, supplier.place.district,
        link.issue || link.finding || supplier.events.find(e=>e.date===link.eventDate)?.title || '', link.outcome || '', ...impactFields([link]),
      ])
    }
  }
  return csvText(rows)
}

export function downloadMerchants(partners: Outlet[]) {
  downloadCsv(merchantCsv(partners), '黑食堂-抽检不合格明细-' + partners.length + '家-' + reviewedOn + '.csv')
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
