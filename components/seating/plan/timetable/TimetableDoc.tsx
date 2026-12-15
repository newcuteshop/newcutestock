// ===== เอกสารพิมพ์ "ลำดับงานวันจริง" A4 แนวตั้ง: เวลา | กิจกรรม | ผู้ดูแล | โทร | หมายเหตุ =====
// แจกทีมงาน/ผู้ใหญ่ — ซ่อนคอลัมน์เบอร์โทรได้ (เอกสารที่ติดประกาศ)
import { formatThaiDateTime } from '@/lib/format'
import { DocHead, SeatDocFrame, u } from '@/components/seating/print/SeatDocKit'
import type { PlanEventInfo, PlanTimelineRow } from '../contract'
import { planDocSub } from '../checklist/docBits'
import { sortTimeline, timelineTimeText } from './timetableModel'

export default function TimetableDoc({
  event, rows, showPhone, printedAt,
}: {
  event: Pick<PlanEventInfo, 'name1' | 'name2' | 'event_date'>
  rows: readonly PlanTimelineRow[]
  showPhone: boolean
  printedAt: Date
}) {
  const list = sortTimeline(rows)
  return (
    <SeatDocFrame paper="A4" orientation="portrait" label="ลำดับงานวันจริง">
      <DocHead title="ลำดับงานวันจริง" sub={planDocSub(event)} meta={<>พิมพ์ {formatThaiDateTime(printedAt)}</>} />
      {list.length === 0 ? (
        <p style={{ marginTop: u(4) }}>ยังไม่มีลำดับงาน</p>
      ) : (
        <table className="sdoc-table">
          <thead>
            <tr>
              <th className="nw" style={{ width: '16%' }}>เวลา</th>
              <th>กิจกรรม</th>
              <th>ผู้ดูแล</th>
              {showPhone && <th className="nw">โทร</th>}
              <th>หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {list.map(r => (
              <tr key={r.id}>
                <td className="nw" style={{ fontWeight: 700 }}>{r.time_at || r.time_end ? timelineTimeText(r) : '-'}</td>
                <td style={{ fontWeight: 600 }}>{r.activity}</td>
                <td>{r.person ?? ''}</td>
                {showPhone && <td className="nw">{r.phone ?? ''}</td>}
                <td>{r.note ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SeatDocFrame>
  )
}
