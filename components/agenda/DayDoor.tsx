'use client'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { LogIn, RefreshCw } from 'lucide-react'
import { dayKeyOf } from '@/lib/agenda'
import { openDay } from '@/lib/agendaClient'
import { ICON } from '@/components/theme/icons'
import AgendaMark from './AgendaMark'
import './agenda.css'

/** หน้าเข้าสู่ระบบที่กลับมาหน้าสร้างโค้ดของ widget */
const NEW_CODE_URL = '/login?next=%2Fagenda%2Fconnect'

type Why = 'nokey' | 'revoked' | 'cookie'
/** บอกเหตุแทนการเด้งไปหน้าเข้าสู่ระบบเงียบๆ (บอส 24/12/2569) — รหัสท้ายหน้าเห็นในภาพหน้าจอ รู้ทันทีว่าติดตรงไหน */
const WHY: Record<Why, { code: string; title: string; text: ReactNode; go: string }> = {
  nokey: {
    code: 'W1',
    title: 'เครื่องนี้ยังไม่ได้ผูกกับตารางงาน',
    text: <>เข้าสู่ระบบครั้งเดียว แล้วกด <b>จำเครื่องนี้ไว้</b> ครั้งต่อไปแตะ widget แล้วเข้าได้เลย<br />ถ้าเคยกดจำแล้วแต่ยังเห็นหน้านี้ แปลว่า Safari อยู่ในโหมด <b>ส่วนตัว</b> ให้สลับเป็นแท็บปกติก่อน</>,
    go: 'เข้าสู่ระบบครั้งเดียว',
  },
  revoked: {
    code: 'W2',
    title: 'โค้ดของ widget นี้ถูกยกเลิกแล้ว',
    text: <>เข้าสู่ระบบแล้วสร้างโค้ดใหม่ มาวางแทนโค้ดเดิมในแอป Scriptable</>,
    go: 'เข้าสู่ระบบเพื่อสร้างโค้ดใหม่',
  },
  cookie: {
    code: 'W3',
    title: 'เบราว์เซอร์นี้ปิดคุกกี้อยู่',
    text: <>เปิดแอป <b>การตั้งค่า</b> ของไอโฟน ไปที่ แอป, Safari, ขั้นสูง แล้วปิด <b>ปิดกั้นคุกกี้ทั้งหมด</b> จากนั้นแตะ widget อีกครั้ง</>,
    go: 'เข้าสู่ระบบ',
  },
}

/**
 * ประตูของ /day เมื่อเครื่องนี้ยังไม่มีคุกกี้ที่ใช้ได้ (app/day/page.tsx)
 * - มาจาก widget (#k=กุญแจ) → แลกเป็นคุกกี้ของเครื่องนี้ แล้วโหลดหน้าเดิมใหม่ = เห็นตารางงาน ไม่ต้องใส่รหัส
 * - ไม่มีกุญแจ / กุญแจถูกยกเลิก / เบราว์เซอร์ไม่เก็บคุกกี้ (via=1 = เพิ่งแลกสำเร็จแต่คุกกี้ไม่ติดมา) → บอกเหตุและวิธีแก้
 * - เน็ตหลุด/ระบบไม่พร้อม → บอกและให้ลองใหม่ ; ไม่มีทางไหนพาไปหน้าเข้าสู่ระบบเอง
 */
export default function DayDoor({ day, add, loginUrl }: { day: string; add: boolean; loginUrl: string }) {
  const key = useRef<string | null>(null)
  const [problem, setProblem] = useState('')
  const [why, setWhy] = useState<Why | null>(null)

  const open = useCallback(async () => {
    setProblem('')
    if (!key.current) return setWhy(new URLSearchParams(window.location.search).get('via') === '1' ? 'cookie' : 'nokey')
    const r = await openDay(key.current)
    if (r.ok) window.location.replace(`/day?d=${day}${add ? '&add=1' : ''}&via=1`)
    else if (r.signin) setWhy('revoked')
    else setProblem(r.message)
  }, [day, add])

  useEffect(() => {
    if (key.current !== null) return // โหมดพัฒนาเรียกซ้ำ 2 รอบ
    key.current = dayKeyOf(window.location.hash)
    // เอากุญแจออกจากที่อยู่ก่อนทำอย่างอื่น: ไม่ค้างในแถบที่อยู่/ประวัติ และไม่ติดไปเมื่อกดแชร์หน้านี้
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    void open()
  }, [open])

  const info = why && WHY[why]
  return (
    <div data-shop="agenda" className="agd-root agd-device">
      <div className="agd-bg" aria-hidden="true"><i /><i /><i /></div>
      <div className="agd-pane agd-box" role={problem || info ? 'alert' : 'status'}>
        <AgendaMark size="sm" />
        {info ? (
          <>
            <h2>{info.title}</h2>
            <p>{info.text}</p>
            <a className="agd-btn agd-btn-main" href={why === 'revoked' ? NEW_CODE_URL : loginUrl}><LogIn {...ICON} />{info.go}</a>
            {why === 'nokey' && <a className="agd-link" href={NEW_CODE_URL}>หรือสร้างโค้ด widget ใหม่</a>}
            <small>รหัสเหตุ {info.code}</small>
          </>
        ) : problem ? (
          <>
            <h2>เปิดตารางงานไม่สำเร็จ</h2>
            <p>{problem}</p>
            <button type="button" className="agd-btn agd-btn-main" onClick={() => void open()}><RefreshCw {...ICON} />ลองใหม่</button>
            <a className="agd-link" href={loginUrl}>เข้าสู่ระบบแทน</a>
          </>
        ) : <p>กำลังเปิดตารางงาน...</p>}
      </div>
    </div>
  )
}
