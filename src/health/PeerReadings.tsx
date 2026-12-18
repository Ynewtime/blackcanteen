import { useId, useState } from 'react'
import { ChartNoAxesColumn, ChevronDown, ArrowUpRight } from 'lucide-react'
import type { Assay } from './assays.ts'
import { healthHash, type Sample } from './registry.ts'
import { peersFor } from './peers.ts'

export function PeerReadings({ sample, assay }: { sample:Sample; assay:Assay }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const rows = peersFor(sample, assay)
  if (rows.length < 2) return null
  const high = rows.at(-1)!
  const low = rows[0]
  const peak = high.amount
  const unit = assay[2]!.replace(/^≤[\d.]+/, '').replaceAll('µ', 'μ')
  return <div className="peer-readings">
    <button aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} type="button">
      <ChartNoAxesColumn size={16} aria-hidden="true"/>
      对照同名食品的 {rows.length} 份结果
      <ChevronDown size={16} aria-hidden="true"/>
    </button>
    <div id={id} hidden={!open}>
      {open && <>
        <p>{sample.link.item} · {assay[0]} · 上限 {assay[2]!.slice(1)}<br/>
          这组不合格样品的实测值{high.amount===low.amount?'均为':'为'}上限的 <strong>
            {low.multiple.replace('≈','约 ')}{high.amount!==low.amount && <> 至 {high.multiple.replace('≈','约 ')}</>} 倍</strong>
        </p>
        <table aria-label={sample.link.item + '的' + assay[0] + '实测值对照'}>
          <thead><tr><th scope="col">通报日期</th><th scope="col">实测值 <small>({unit})</small></th><th scope="col">实测/上限</th></tr></thead>
          <tbody>{rows.map(({sample:peer,reading,amount,multiple}) => {
            const current = peer.id === sample.id
            const date = peer.link.sources[0].date.replaceAll('-', '.')
            const title = [date, peer.link.target.fullName || peer.link.target.name, peer.link.locator].filter(Boolean).join(' · ')
            return <tr key={peer.id} className={current ? 'peer-current' : ''}>
              <th scope="row">{current ? <span>{date}<em>本份</em></span> :
                <a target="_blank" rel="noopener noreferrer" href={healthHash(peer,assay[0])}
                  title={title} aria-label={'在新标签页查看 ' + title + '，实测 ' + reading}>
                  {date}<ArrowUpRight size={12} aria-hidden="true"/>
                </a>}</th>
              <td><div><i aria-hidden="true" style={{width: 100 * amount / peak + '%'}}/>{reading.replace(/[^0-9.].*$/, '')}</div></td>
              <td>{multiple}</td>
            </tr>
          })}</tbody>
        </table>
        <p>只比较本站收录的同名食品、同一项目和上限。条长表示实测值。点日期可查看对应样品。</p>
      </>}
    </div>
  </div>
}
