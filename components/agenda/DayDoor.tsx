'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { LogIn, RefreshCw } from 'lucide-react'
import { dayKeyOf } from '@/lib/agenda'
import { openDay } from '@/lib/agendaClient'
import { ICON, ICON_SM } from '@/components/theme/icons'
import AgendaMark from './AgendaMark'
import './agenda.css'

/**
 * ประตูของ /day เมื่อเครื่องนี้ยังไม่มีคุกกี้ที่ใช้ได้ (app/day/page.tsx)
 * - มาจาก widget (#k=กุญแจ) → แลกเป็นคุกกี้ของเครื่องนี้ แล้วโหลดหน้าเดิมใหม่ = เห็นตารางงาน ไม่ต้องใส่รหัส
 * - ไม่มีกุญแจ หรือกุญแจถูกยกเลิก → หน้าเข้าสู่ระบบ ; เน็ตหลุด/ระบบไม่พร้อม → บอกและให้ลองใหม่ (ไม่พาไปหน้าเข้าสู่ระบบ)
 */
export default function DayDoor({ day, add, loginUrl }: { day: string; add: boolean; loginUrl: string }) {
  const key = useRef<string | null>(null)
  const [problem, setProblem] = useState('')

  const open = useCallback(async () => {
    setProblem('')
    const r = key.current ? await openDay(key.current) : null
    if (r?.ok) window.location.replace(`/day?d=${day}${add ? '&add=1' : ''}`)
    else if (!r || r.signin) window.location.replace(loginUrl)
    else setProblem(r.message)
  }, [day, add, loginUrl])

  useEffect(() => {
    if (key.current !== null) return // โหมดพัฒนาเรียกซ้ำ 2 รอบ
    key.current = dayKeyOf(window.location.hash)
    // เอากุญแจออกจากที่อยู่ก่อนทำอย่างอื่น: ไม่ค้างในแถบที่อยู่/ประวัติ และไม่ติดไปเมื่อกดแชร์หน้านี้
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    void open()
  }, [open])

  return (
    <div data-shop="agenda" className="agd-root agd-device">
      <div className="agd-bg" aria-hidden="true"><i /><i /><i /></div>
      <div className="agd-pane agd-box" role={problem ? 'alert' : 'status'}>
        <AgendaMark size="sm" />
        {problem ? (
          <>
            <h2>เปิดตารางงานไม่สำเร็จ</h2>
            <p>{problem}</p>
            <button type="button" className="agd-btn agd-btn-main" onClick={() => void open()}><RefreshCw {...ICON} />ลองใหม่</button>
            <a className="agd-key" href={loginUrl}><LogIn {...ICON_SM} />เข้าสู่ระบบแทน</a>
          </>
        ) : <p>กำลังเปิดตารางงาน...</p>}
      </div>
    </div>
  )
}
