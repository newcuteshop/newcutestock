'use client'
// งานที่ขึ้นมาเองจากร้าน b.oncloud (job.wed): แตะแล้วเปิดแผ่นนี้ — อ่านอย่างเดียว แก้ที่ b.oncloud ที่เดียว ตารางงานเปลี่ยนตามเอง
// ใช้แผ่น/ปุ่มแก้วชุดเดียวกับ JobSheet (agenda.css)
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { Camera, Clock, ExternalLink, MapPin, X } from 'lucide-react'
import { timeLabel, type AgendaJob } from '@/lib/agenda'
import { ICON, ICON_SM, ICON_XS } from '@/components/theme/icons'
import { colorVars, fullDayLabel } from './model'

export default function WedJobSheet({ job, onClose }: { job: AgendaJob; onClose(): void }) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const booking = job.wed?.booking

  // เปิด: หน้าหลังไม่เลื่อน โฟกัสอยู่ในแผ่น ; ปิด: โฟกัสกลับที่เดิม
  useLayoutEffect(() => {
    const back = document.activeElement
    const html = document.documentElement
    const overflow = html.style.overflow
    html.style.overflow = 'hidden'
    sheetRef.current?.focus({ preventScroll: true })
    return () => {
      html.style.overflow = overflow
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true })
    }
  }, [])

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
    } else if (e.key === 'Tab') {
      const list = Array.from(sheetRef.current?.querySelectorAll<HTMLElement>('button,a[href]') ?? [])
      const at = list.indexOf(document.activeElement as HTMLElement)
      const go = e.shiftKey ? (at <= 0 ? list[list.length - 1] : null) : (at === -1 || at === list.length - 1 ? list[0] : null)
      if (go) { e.preventDefault(); go.focus() }
    }
  }

  return (
    <div className="agd-modal" onKeyDown={onKey}>
      <div className="agd-scrim" />
      <div className="agd-layer" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
        <div ref={sheetRef} role="dialog" aria-modal="true" aria-labelledby="agd-wed-title" tabIndex={-1} className="agd-sheet agd-sheet-view" style={colorVars(job.color)}>
          <div className="agd-sheet-head">
            <div>
              <h2 id="agd-wed-title">{job.title}</h2>
              <p className="agd-by"><Camera {...ICON_XS} /><span>งานจาก b.oncloud{job.done && ' เสร็จแล้ว'}</span></p>
            </div>
            <button type="button" className="agd-round" aria-label="ปิด" onClick={onClose}><X {...ICON} /></button>
          </div>
          <div className="agd-sheet-body">
            <div className="agd-facts">
              <p><Clock {...ICON_SM} /><span>{fullDayLabel(job.day)}<b>{timeLabel(job)}</b></span></p>
              {(job.place || job.wed?.map) && (
                <p>
                  <MapPin {...ICON_SM} />
                  <span>
                    {job.place}
                    {job.wed?.map && <a href={job.wed.map} target="_blank" rel="noopener noreferrer">เปิดแผนที่</a>}
                  </span>
                </p>
              )}
            </div>
            {job.note && <p className="agd-wed-note">{job.note}</p>}
            <p className="agd-hint">แก้วัน เวลา สถานที่ และรายละเอียดได้ที่ร้าน b.oncloud ตารางนี้จะเปลี่ยนตามเอง</p>
          </div>
          <div className="agd-sheet-foot">
            <div className="agd-foot-row">
              {booking && (
                // เครื่องที่จำไว้ (/day): เข้าสู่ระบบก่อน แล้วไปหน้างานนี้เลย (safeAgendaNext)
                <a className="agd-btn" href={`/wedding/bookings/${booking}`}>
                  <ExternalLink {...ICON} />เปิดใน b.oncloud
                </a>
              )}
              <button type="button" className="agd-btn agd-btn-main" onClick={onClose}>ปิด</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
