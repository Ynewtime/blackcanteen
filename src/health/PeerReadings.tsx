import { ArrowUpRight, ChartNoAxesColumn } from 'lucide-react'
import { Disclosure } from '../sdk.tsx'
import type { Assay } from './assays.ts'
import { peersFor } from './peers.ts'
import { healthHash, type Sample } from './registry.ts'

export function PeerReadings({ sample, assay }: { sample: Sample; assay: Assay }) {
  const rows = peersFor(sample, assay)
  if (rows.length < 2) return null

  const high = rows.at(-1)!
  const low = rows[0]
  const peak = high.amount
  const unit = (assay[2] ?? '').replace(/^≤[\d.]+/, '').replaceAll('µ', 'μ')
  const rangeMeta =
    high.amount === low.amount
      ? `${low.multiple.replace('≈', '约 ')} 倍`
      : `${low.multiple.replace('≈', '约 ')}–${high.multiple.replace('≈', '约 ')} 倍`

  return (
    <div
      className="peer-readings"
      style={{ padding: 0, border: 'none', background: 'transparent' }}
    >
      <Disclosure
        title={
          <>
            <ChartNoAxesColumn size={14} aria-hidden="true" />
            <span>对照同名食品的 {rows.length} 份结果</span>
          </>
        }
        meta={<span className="tabular-nums">{rangeMeta}</span>}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontSize: 12, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
            {sample.link.item} · {assay[0]} · 上限 {(assay[2] ?? '').slice(1)}
            <br />
            这组不合格样品的实测值{high.amount === low.amount ? '均为' : '为'}上限的{' '}
            <strong style={{ color: 'var(--ink)' }} className="tabular-nums">
              {low.multiple.replace('≈', '约 ')}
              {high.amount !== low.amount && <> 至 {high.multiple.replace('≈', '约 ')}</>} 倍
            </strong>
          </p>

          <table
            aria-label={`${sample.link.item}的${assay[0]}实测值对照`}
            className="tabular-nums"
            style={{
              width: '100%',
              tableLayout: 'fixed',
              borderCollapse: 'collapse',
              fontSize: 12,
              color: 'var(--ink-secondary)',
            }}
          >
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--bg-canvas)' }}>
                <th
                  scope="col"
                  style={{
                    width: '38%',
                    padding: '6px 8px',
                    textAlign: 'left',
                    fontWeight: 500,
                    color: 'var(--ink-muted)',
                  }}
                >
                  通报日期
                </th>
                <th
                  scope="col"
                  style={{
                    padding: '6px 8px',
                    textAlign: 'right',
                    fontWeight: 500,
                    color: 'var(--ink-muted)',
                  }}
                >
                  实测值 <small>({unit})</small>
                </th>
                <th
                  scope="col"
                  style={{
                    width: '24%',
                    padding: '6px 8px',
                    textAlign: 'right',
                    fontWeight: 500,
                    color: 'var(--ink-muted)',
                  }}
                >
                  实测/上限
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ sample: peer, reading, amount, multiple }) => {
                const current = peer.id === sample.id
                const date = peer.link.sources[0].date.replaceAll('-', '.')
                const title = [
                  date,
                  peer.link.target.fullName || peer.link.target.name,
                  peer.link.locator,
                ]
                  .filter(Boolean)
                  .join(' · ')
                const barWidth = `${Math.max(4, (100 * amount) / peak)}%`
                return (
                  <tr
                    key={peer.id}
                    className={current ? 'peer-current' : undefined}
                    style={{
                      borderBottom: '1px solid var(--border)',
                      background: current ? 'var(--bg-subtle)' : 'transparent',
                      color: current ? 'var(--ink)' : 'var(--ink-secondary)',
                      fontWeight: current ? 600 : 400,
                    }}
                  >
                    <th
                      scope="row"
                      style={{
                        padding: '6px 8px',
                        textAlign: 'left',
                        fontWeight: current ? 600 : 400,
                      }}
                    >
                      {current ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span>{date}</span>
                          <em
                            style={{
                              fontStyle: 'normal',
                              fontSize: 10.5,
                              fontWeight: 600,
                              padding: '1px 5px',
                              borderRadius: 4,
                              background: 'var(--ink)',
                              color: '#ffffff',
                              lineHeight: 1.4,
                            }}
                          >
                            本份
                          </em>
                        </span>
                      ) : (
                        <a
                          target="_blank"
                          rel="noopener noreferrer"
                          href={healthHash(peer, assay[0])}
                          title={title}
                          aria-label={`在新标签页查看 ${title}，实测 ${reading}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          <span>{date}</span>
                          <ArrowUpRight size={11} aria-hidden="true" />
                        </a>
                      )}
                    </th>
                    <td style={{ padding: '4px 8px', textAlign: 'right' }}>
                      <div
                        style={{
                          position: 'relative',
                          isolation: 'isolate',
                          padding: '2px 6px',
                          borderRadius: 3,
                          overflow: 'hidden',
                        }}
                      >
                        <i
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            inset: '0 auto 0 0',
                            width: barWidth,
                            background: current ? 'rgba(23, 23, 23, 0.16)' : 'rgba(23, 23, 23, 0.08)',
                            borderRadius: 3,
                            zIndex: -1,
                          }}
                        />
                        <span>{reading.replace(/[^0-9.].*$/, '')}</span>
                      </div>
                    </td>
                    <td style={{ padding: '6px 8px', textAlign: 'right' }}>{multiple}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <p style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
            只比较本站收录的同名食品、同一项目和上限。条长表示实测值，点日期可查看对应样品。
          </p>
        </div>
      </Disclosure>
    </div>
  )
}
