// ===== เอกสารพิมพ์ "เช็คลิสต์งานแต่ง" A4 แนวตั้ง — แยกตามช่วงเวลา มีช่องติ๊ก (✓ = เสร็จแล้ว) =====
// ตัวเลขความคืบหน้าอ่านจาก summary ของเซิร์ฟเวอร์ ; ขาว-ดำเป็นหลัก (ไม่มีสีตายตัว)
import { formatThaiDate, formatThaiDateTime } from '@/lib/format'
import { DocHead, SeatDocFrame, u } from '@/components/seating/print/SeatDocKit'
import {
  PLAN_TASK_STATUS_LABEL, planCategoryName, planPeriodDue,
  type PlanCategory, type PlanEventInfo, type PlanTask, type PlanTaskSummary,
} from '../contract'
import { CHECKLIST_QUERY_ALL, groupTasks, taskOwnerText } from './checklistModel'
import { DocTick, planDocSub } from './docBits'

export default function ChecklistDoc({
  event, tasks, categories, summary, onlyOpen, printedAt,
}: {
  event: Pick<PlanEventInfo, 'name1' | 'name2' | 'event_date'>
  tasks: readonly PlanTask[]
  categories: readonly PlanCategory[]
  summary: PlanTaskSummary
  /** เฉพาะงานที่ยังไม่เสร็จ (ยังไม่เริ่ม / กำลังทำ) */
  onlyOpen: boolean
  printedAt: Date
}) {
  const groups = groupTasks(tasks, onlyOpen ? { ...CHECKLIST_QUERY_ALL, status: 'open' } : CHECKLIST_QUERY_ALL)
  return (
    <SeatDocFrame paper="A4" orientation="portrait" label="เช็คลิสต์งานแต่ง">
      <DocHead
        title="เช็คลิสต์งานแต่ง"
        sub={planDocSub(event)}
        meta={<>พิมพ์ {formatThaiDateTime(printedAt)}{onlyOpen && <><br />เฉพาะงานที่ยังไม่เสร็จ</>}</>}
      />
      <p className="sdoc-small">
        เสร็จแล้ว {summary.done} จาก {summary.countable} งาน
        {summary.percent !== null ? ` (${summary.percent}%)` : ''}
        {summary.skip > 0 ? ` · ไม่จำเป็น ${summary.skip} งาน` : ''}
        {summary.overdue > 0 ? ` · เลยกำหนด ${summary.overdue} งาน` : ''}
      </p>
      {groups.length === 0 && <p style={{ marginTop: u(4) }}>{onlyOpen ? 'ไม่มีงานที่ยังไม่เสร็จ' : 'ยังไม่มีรายการในเช็คลิสต์'}</p>}
      {groups.map(g => {
        const due = planPeriodDue(event.event_date, g.period)
        return (
          <section key={g.period}>
            <h2 className="sdoc-h2">{g.label}{due ? ` · ครบกำหนด ${formatThaiDate(due)}` : ''}</h2>
            <table className="sdoc-table">
              <thead>
                <tr>
                  <th className="c" style={{ width: '7%' }}>เสร็จ</th>
                  <th>สิ่งที่ต้องทำ</th>
                  <th className="nw">หมวด</th>
                  <th className="nw">ผู้รับผิดชอบ</th>
                  <th className="nw">ครบกำหนด</th>
                </tr>
              </thead>
              <tbody>
                {g.tasks.map(t => (
                  <tr key={t.id} style={t.status === 'skip' ? { opacity: 0.6, textDecoration: 'line-through' } : undefined}>
                    <td className="c"><DocTick on={t.status === 'done'} label={t.status === 'done' ? 'เสร็จแล้ว' : 'ยังไม่เสร็จ'} /></td>
                    <td>
                      {t.title}
                      {t.status === 'doing' || t.status === 'skip' ? ` (${PLAN_TASK_STATUS_LABEL[t.status]})` : ''}
                      {t.note && <div className="sdoc-small">{t.note}</div>}
                    </td>
                    <td>{t.category_id ? planCategoryName(categories, t.category_id) : '-'}</td>
                    <td className="nw">{taskOwnerText(t)}</td>
                    <td className="nw">{t.due ? formatThaiDate(t.due) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      })}
    </SeatDocFrame>
  )
}
