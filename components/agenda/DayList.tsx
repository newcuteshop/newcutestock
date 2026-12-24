'use client'
// รายการงานของวัน (และของผลค้นหา): เวลาใหญ่ชัด · ชื่องาน · สถานที่ · รายละเอียดย่อ 3 บรรทัด · ปุ่มกลม = เสร็จแล้ว · แตะที่งาน = เปิดแก้ไข
// ตารางที่ใช้ร่วมกัน (job.by) มีชื่อคนลงงานทุกงาน · งานที่ขึ้นมาเองจาก b.oncloud (job.wed) บอกที่มาแทน
import clsx from 'clsx'
import { Camera, Check, Layers, MapPin, Plus, UserRound } from 'lucide-react'
import { minutesOf, timeLabel, type AgendaJob } from '@/lib/agenda'
import { ICON, ICON_XS } from '@/components/theme/icons'
import { colorVars, groupLabel } from './model'

export function JobRow({ job, onOpen, onTick }: { job: AgendaJob; onOpen(job: AgendaJob): void; onTick?(job: AgendaJob, done: boolean): void }) {
  const group = groupLabel(job)
  const overnight = job.end !== null && (minutesOf(job.end) ?? 0) <= (minutesOf(job.start) ?? 0)
  return (
    <li className={clsx('agd-job', job.done && 'agd-done')} style={colorVars(job.color)} data-job={job.id}>
      <button type="button" className="agd-job-open" onClick={() => onOpen(job)} aria-label={`${timeLabel(job)} ${job.title}${job.wed ? ' จาก b.oncloud' : job.by ? ` ลงโดย ${job.by}` : ''}${job.done ? ' เสร็จแล้ว' : ''} แตะเพื่อเปิด`}>
        <span className="agd-time">
          {job.start ? <b>{job.start}</b> : <b className="agd-allday">ทั้งวัน</b>}
          {job.end && <span>ถึง {job.end}{overnight && ' วันถัดไป'}</span>}
        </span>
        <span className="agd-title">{job.title}</span>
        {job.place && <span className="agd-place"><MapPin {...ICON_XS} /><span>{job.place}</span></span>}
        {job.note && <span className="agd-note">{job.note}</span>}
        {(group || job.by) && (
          <span className="agd-tags">
            {group && <span className="agd-tag"><Layers {...ICON_XS} />{group}</span>}
            {job.by && <span className="agd-tag agd-by">{job.wed ? <Camera {...ICON_XS} /> : <UserRound {...ICON_XS} />}<span>{job.by}</span></span>}
          </span>
        )}
      </button>
      {onTick && (
        <button type="button" role="checkbox" aria-checked={job.done} aria-label={`เสร็จแล้ว: ${job.title}`} className="agd-tick" onClick={() => onTick(job, !job.done)}>
          <span><Check {...ICON} strokeWidth={3} /></span>
        </button>
      )}
    </li>
  )
}

export default function DayList({ jobs, failed, onOpen, onTick, onAdd }: {
  /** null = ยังไม่ได้ข้อมูลของวันนี้ */
  jobs: readonly AgendaJob[] | null
  failed: boolean
  onOpen(job: AgendaJob): void
  onTick(job: AgendaJob, done: boolean): void
  onAdd(): void
}) {
  if (!jobs) {
    if (failed) return null // กล่อง "โหลดไม่สำเร็จ" ด้านบนบอกแล้ว
    return (
      <div className="agd-wait" role="status">
        <span className="sr-only">กำลังโหลด...</span>
        <span className="skeleton" /><span className="skeleton" />
      </div>
    )
  }
  if (jobs.length === 0) {
    return (
      <div className="agd-empty">
        <p>ยังไม่มีงานในวันที่เลือก</p>
        <button type="button" className="agd-btn" onClick={onAdd}><Plus {...ICON} />เพิ่มงาน</button>
      </div>
    )
  }
  return <ul className="agd-jobs">{jobs.map(j => <JobRow key={j.id} job={j} onOpen={onOpen} onTick={onTick} />)}</ul>
}
