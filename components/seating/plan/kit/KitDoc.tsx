// ===== เอกสารพิมพ์ "ของที่ต้องเตรียม" A4 แนวตั้ง: แยกตามกลุ่ม · ช่องติ๊ก (✓ = เตรียมแล้ว) | ของ | จำนวน | หมายเหตุ =====
import { formatThaiDateTime } from '@/lib/format'
import { DocHead, SeatDocFrame, u } from '@/components/seating/print/SeatDocKit'
import type { PlanEventInfo, PlanKitItem } from '../contract'
import { DocTick, planDocSub } from '../checklist/docBits'
import { kitDocGroups, kitProgress } from './kitModel'

export default function KitDoc({
  event, items, onlyTodo, printedAt,
}: {
  event: Pick<PlanEventInfo, 'name1' | 'name2' | 'event_date'>
  items: readonly PlanKitItem[]
  /** เฉพาะที่ยังไม่ได้เตรียม */
  onlyTodo: boolean
  printedAt: Date
}) {
  const groups = kitDocGroups(items, onlyTodo)
  const p = kitProgress(items)
  return (
    <SeatDocFrame paper="A4" orientation="portrait" label="ของที่ต้องเตรียม">
      <DocHead
        title="ของที่ต้องเตรียม"
        sub={planDocSub(event)}
        meta={<>พิมพ์ {formatThaiDateTime(printedAt)}{onlyTodo && <><br />เฉพาะที่ยังไม่ได้เตรียม</>}</>}
      />
      <p className="sdoc-small">เตรียมแล้ว {p.prepared} จาก {p.total} รายการ{p.percent !== null ? ` (${p.percent}%)` : ''}</p>
      {groups.length === 0 && (
        <p style={{ marginTop: u(4) }}>{onlyTodo && p.total > 0 ? 'เตรียมครบทุกรายการแล้ว' : 'ยังไม่มีรายการของที่ต้องเตรียม'}</p>
      )}
      {groups.map(g => (
        <section key={g.grp} className="sdoc-keep">
          <h2 className="sdoc-h2">{g.label} <span className="sdoc-small">({g.prepared}/{g.total})</span></h2>
          <table className="sdoc-table">
            <thead>
              <tr>
                <th className="c" style={{ width: '8%' }}>เตรียม</th>
                <th>ของ</th>
                <th className="c" style={{ width: '12%' }}>จำนวน</th>
                <th>หมายเหตุ</th>
              </tr>
            </thead>
            <tbody>
              {g.items.map(i => (
                <tr key={i.id}>
                  <td className="c"><DocTick on={i.prepared} label={i.prepared ? 'เตรียมแล้ว' : 'ยังไม่ได้เตรียม'} /></td>
                  <td>{i.name}</td>
                  <td className="c">{i.qty === null ? '' : i.qty.toLocaleString('en-US')}</td>
                  <td>{i.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </SeatDocFrame>
  )
}
