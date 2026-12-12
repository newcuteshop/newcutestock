// รายชื่อโต๊ะลงทะเบียน (A4) — สำรองเมื่อเน็ต/ไฟดับ: เรียง ก–ฮ · ☐ | ชื่อ (ชื่อเล่น) | ฝ่าย | กลุ่ม | จำนวน (ผู้ใหญ่/เด็ก) | โต๊ะ | มาจริง | หมายเหตุ
// แยกพิมพ์ทีละฝ่ายได้ (โต๊ะลงทะเบียนแต่ละฝั่ง) · หัวกระดาษมีชื่องาน + เวลาที่พิมพ์ (รู้ว่าข้อมูลล่าสุดถึงเมื่อไร)
import { SIDE_LABEL, coupleTitle, type SeatEvent, type SeatParty } from '@/lib/seating'
import { formatThaiDateTime, formatThaiDayLong } from '@/lib/format'
import { expectedCounts, partyFlags } from '@/components/seating/onsite/onsiteModel'
import { DocHead, SeatDocFrame } from './SeatDocKit'
import { SIDE_FILTER_LABEL, byFile, partySeatText, printCode, type SideFilter, type TableInfo } from './printModel'

export default function DeskListDoc({
  event, parties, tables, groupNames, side, printedAt,
}: {
  event: SeatEvent
  parties: readonly SeatParty[]
  tables: readonly TableInfo[]
  groupNames: ReadonlyMap<string, string>
  side: SideFilter
  printedAt: Date
}) {
  // 11/12/2569 โต๊ะไม่มีเลข/ชื่อ = "โต๊ะยาว 18 ที่ (ไม่มีเลข)" (printCode — เดิมช่องโต๊ะขึ้นแค่ "· 1–2")
  const code = new Map(tables.map(t => [t.table.id, printCode(t)]))
  const tableOf = new Map(tables.map(t => [t.table.id, t.table]))
  const list = parties.slice().sort(byFile)
  return (
    <SeatDocFrame paper="A4" orientation="portrait" label="รายชื่อโต๊ะลงทะเบียน">
      <DocHead
        title={`รายชื่อลงทะเบียน · ${SIDE_FILTER_LABEL[side]}`}
        sub={`${coupleTitle(event)} · ${formatThaiDayLong(event.event_date)}${event.start_time ? ` ${event.start_time} น.` : ''}`}
        meta={<>พิมพ์เมื่อ {formatThaiDateTime(printedAt)}<br />{list.length} กลุ่ม</>}
      />
      <table className="sdoc-table">
        <thead>
          <tr>
            <th className="c" style={{ width: '6%' }}>มา</th>
            <th>ชื่อ (ชื่อเล่น)</th>
            <th className="nw">ฝ่าย</th>
            <th>กลุ่ม</th>
            <th className="c">จำนวน<br />ผญ./เด็ก</th>
            <th className="c">โต๊ะ</th>
            <th className="c">มาจริง</th>
            <th>หมายเหตุ</th>
          </tr>
        </thead>
        <tbody>
          {list.map(p => {
            const e = expectedCounts(p)
            const notes = partyFlags(p)
            if (p.rsvp === 'no') notes.unshift('ตอบไม่มา')
            if (p.checked_in_at) notes.unshift('เช็คอินแล้ว')
            return (
              <tr key={p.id}>
                <td className="c"><span className="sdoc-box" /></td>
                <td>{p.name}{p.nickname ? ` (${p.nickname})` : ''}</td>
                <td className="nw">{SIDE_LABEL[p.side].replace('ฝ่าย', '')}</td>
                <td>{p.group_id ? groupNames.get(p.group_id) ?? '' : ''}</td>
                <td className="c">{e.adults}/{e.kids}</td>
                <td className="c" style={{ fontWeight: 700 }}>{p.table_id ? `${code.get(p.table_id) ?? ''}${partySeatText(tableOf.get(p.table_id), p, event.kids_take_seat) ? ` · ${partySeatText(tableOf.get(p.table_id), p, event.kids_take_seat)}` : ''}` : '-'}</td>
                <td className="c"><span className="sdoc-blank" /></td>
                <td>{notes.join(', ')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {list.length === 0 && <p style={{ marginTop: '4mm' }}>ไม่มีรายชื่อ</p>}
    </SeatDocFrame>
  )
}
