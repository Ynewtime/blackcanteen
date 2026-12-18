import { place, type Link, type Partner, type Source } from './schema.ts'

export function merchant(id: string, name: string, fullName: string, kind: Partner['kind'],
  province: string, city: string, district = '', site = '', aliases?: string[]): Partner {
  return { id, name, fullName, kind, place: place(province, city, district, site), aliases }
}

/** A sample only establishes the names and the result in the relevant row. */
export function sampleRow(target: Partner, date: string, item: string, ref: Source, locator: string,
  details: Partial<Pick<Link, 'sampleId' | 'note' | 'mark' | 'eventDate' | 'sources'>> = {}): Link {
  const failed = !!details.eventDate
  return {
    target,
    period: date.replaceAll('-', '.') + ' 批次',
    item, evidence: failed ? '抽检不合格' : '抽检合格',
    note: failed ? '该行所列样品不符合要求。结论仅对应本批次。' :
      '抽检表列明标称生产企业和被抽样单位。该份样品合格，不能据此推断直接采购或收到过问题批次。',
    locator, sources: [ref], ...details,
  }
}
