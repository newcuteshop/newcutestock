// บอร์ดรายชื่อหน้างาน (A3 ค่าเริ่มต้น / A4): เรียง ก–ฮ มีหัวหมวดตัวอักษร "ชื่อ …… โต๊ะ" หลายคอลัมน์ ; หรือแบบ "เรียงตามโต๊ะ"
// แสดงเฉพาะแขกที่จะมาและมีโต๊ะแล้ว (คนไม่มีโต๊ะ ให้ไปถามโต๊ะลงทะเบียน)
import { Fragment } from 'react'
import { coupleTitle, type SeatEvent, type SeatParty } from '@/lib/seating'
import { formatThaiDayLong } from '@/lib/format'
import { DocHead, SeatDocFrame, u, type PaperSize } from './SeatDocKit'
import { SIDE_FILTER_LABEL, bySeatThenName, byThaiName, letterOf, partySeatText, printCode, tableWord, type SideFilter, type TableInfo } from './printModel'

export type BoardSize = 'S' | 'M' | 'L'
const FONT: Record<BoardSize, number> = { S: 3.4, M: 4.2, L: 5.4 }
const COLS: Record<BoardSize, number> = { S: 4, M: 3, L: 2 }

export default function BoardDoc({
  event, parties, tables, paper, size, side, byTable,
}: {
  event: SeatEvent
  parties: readonly SeatParty[]
  tables: readonly TableInfo[]
  paper: PaperSize
  size: BoardSize
  side: SideFilter
  byTable: boolean
}) {
  // 11/12/2569 โต๊ะไม่มีเลข/ชื่อ = "โต๊ะยาว 18 ที่ (ไม่มีเลข)" (printCode — เดิมช่องโต๊ะว่าง แขกไม่รู้ว่าโต๊ะไหน)
  const code = new Map(tables.map(t => [t.table.id, printCode(t)]))
  const tableOf = new Map(tables.map(t => [t.table.id, t.table]))
  const seatOf = (p: SeatParty) => partySeatText(tableOf.get(p.table_id ?? ''), p, event.kids_take_seat)
  const list = parties.filter(p => p.table_id && code.has(p.table_id)).slice().sort(byThaiName)
  const fs = FONT[size]
  const cols = paper === 'A4' ? Math.max(1, COLS[size] - 1) : COLS[size]
  const nameOf = (p: SeatParty) => (p.nickname ? `${p.name} (${p.nickname})` : p.name)

  const row = (p: SeatParty, showCode: boolean) => (
    <li key={p.id} style={{ display: 'flex', alignItems: 'baseline', gap: u(2), padding: `${u(0.6)} 0`, borderBottom: `${u(0.2)} dotted #999999`, breakInside: 'avoid' }}>
      <span style={{ flex: '1 1 auto', minWidth: 0 }}>{nameOf(p)}</span>
      {showCode && <b style={{ flex: 'none', maxWidth: '60%', textAlign: 'right', fontWeight: 800 }}>{code.get(p.table_id ?? '') ?? ''}{seatOf(p) ? ` · ${seatOf(p)}` : ''}</b>}
      {!showCode && seatOf(p) && <b style={{ flex: 'none', fontWeight: 800 }}>ที่ {seatOf(p)}</b>}
    </li>
  )

  let body: JSX.Element
  if (byTable) {
    const groups = tables
      .map(t => ({ t, ps: list.filter(p => p.table_id === t.table.id).sort(bySeatThenName(t.table, event.kids_take_seat)) }))
      .filter(g => g.ps.length > 0)
    body = (
      <div style={{ columnCount: cols, columnGap: u(6), fontSize: u(fs) }}>
        {groups.map(g => (
          <section key={g.t.table.id} style={{ breakInside: 'avoid', marginBottom: u(3) }}>
            <h2 style={{ fontSize: u(fs * 1.35), fontWeight: 800, color: 'rgb(var(--c-brand-800))', borderBottom: `${u(0.5)} solid rgb(var(--c-brand-500))` }}>
              {tableWord(printCode(g.t))}{g.t.table.name ? ` · ${g.t.title}` : ''}
            </h2>
            <ul>{g.ps.map(p => row(p, false))}</ul>
          </section>
        ))}
      </div>
    )
  } else {
    let last = ''
    body = (
      <ul style={{ columnCount: cols, columnGap: u(6), fontSize: u(fs) }}>
        {list.map(p => {
          const l = letterOf(p)
          const head = l !== last
          last = l
          return (
            <Fragment key={p.id}>
              {head && (
                <li style={{ breakInside: 'avoid', breakAfter: 'avoid', marginTop: u(2), fontSize: u(fs * 1.3), fontWeight: 800, color: 'rgb(var(--c-brand-800))' }}>{l}</li>
              )}
              {row(p, true)}
            </Fragment>
          )
        })}
      </ul>
    )
  }

  return (
    <SeatDocFrame paper={paper} orientation="portrait" label="บอร์ดรายชื่อแขก">
      <DocHead
        title={`${coupleTitle(event)} · หาโต๊ะของคุณ`}
        sub={`${formatThaiDayLong(event.event_date)} · Find your name and table${side !== 'all' ? ` · ${SIDE_FILTER_LABEL[side]}` : ''}`}
        meta={`${list.length} รายชื่อ`}
      />
      {list.length === 0 ? <p>ยังไม่มีแขกที่จัดโต๊ะแล้ว</p> : body}
    </SeatDocFrame>
  )
}
