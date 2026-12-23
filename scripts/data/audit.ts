import { mkdir } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { csvText } from '../../src/merchantCsv.ts'
import { audit, snapshot } from './snapshot.ts'

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: { snapshot: { type: 'boolean' }, csv: { type: 'boolean' } },
})
if (values.snapshot) {
  console.log(JSON.stringify(snapshot()))
} else {
  const { rows, summary: s } = audit()
  console.log('核查日', s.reviewedOn, '·', s.samples, '份不合格样品 ·', s.items, '项检验')
  console.log(s.reported, '项有结果（含定性），', s.missing, '项未收录实测结果')
  console.log('复核表可计算', s.comparableItems, '项，涉及', s.comparableSamples, '份样品（兼容两种微克符号）')
  console.log('比较值只描述该项相对限量的幅度。没有可比值时留空。等级不随超限倍数调整。')
  if (values.csv) {
    await mkdir('var', { recursive: true })
    const output = 'var/limit-audit-' + s.reviewedOn + '.csv'
    await Bun.write(output, csvText([
      ['样品记录编号', '商品', '项目', '实测或结论', '标准', '明示', '实测为上限的几倍', '高于上限（%）', '不计算原因',
        '网页比较', '项目提示', '样品提示', '公告', '原文定位', '说明'],
      ...rows.map(r => [r.id, r.item, r.project, r.reading, r.standard, r.claim, r.ratio, r.percent, r.reason,
        r.text, r.grade, r.sampleGrade, r.source, r.locator, '比较只描述相对限量的幅度，不代表患病概率或伤害倍数']),
    ]))
    console.log(output)
  }
}
