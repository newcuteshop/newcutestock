'use client'
import { useRef, useState } from 'react'
import { AlertCircle, Loader2, Smartphone } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { rememberDeviceAction } from '@/app/(agenda)/agenda/connect/actions'

// การ์ดถาม "จำเครื่องนี้ไหม" ในหน้า /agenda หลังเข้าสู่ระบบครั้งแรกจาก widget (?remember=1 — app/day/page.tsx ส่งมา)
// - กดจำ → เซิร์ฟเวอร์ใส่คุกกี้ของเครื่องนี้ (JavaScript อ่านไม่ได้) แล้วไป /day วันเดิม : ครั้งต่อไปกด widget เข้าได้เลย
// - กดไม่ใช่เครื่องของฉัน → แค่ปิดการ์ด ใช้หน้านี้ต่อได้ตามปกติ (เปิดหน้าต่างใหม่ต้องเข้าสู่ระบบเหมือนทุกร้าน)
//   AgendaApp ตัด ?remember ออกจากที่อยู่ให้แล้ว → กด F5 การ์ดไม่กลับมาถามซ้ำ
export default function RememberDevice({ day, add }: { day: string; add: boolean }) {
  const [closed, setClosed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const busyRef = useRef(false)

  async function remember() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    let message = 'เชื่อมต่อไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง'
    try {
      const r = await rememberDeviceAction(navigator.maxTouchPoints > 1)
      if (r.ok) {
        // โหลดหน้าใหม่ทั้งหน้า ให้คุกกี้ที่เพิ่งได้ถูกใช้ทันที (ปุ่มยังหมุนอยู่จนหน้าเปลี่ยน)
        window.location.assign(`/day?d=${day}${add ? '&add=1' : ''}`)
        return
      }
      message = r.message
    } catch { /* เรียกเซิร์ฟเวอร์ไม่ได้ → ข้อความด้านบน */ }
    setError(message)
    setBusy(false)
    busyRef.current = false
  }

  if (closed) return null
  return (
    <section aria-labelledby="agd-remember" className="card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="icon-bubble shrink-0" aria-hidden="true"><Smartphone {...ICON_SM} /></span>
        <div className="min-w-0">
          <h2 id="agd-remember" className="text-base font-semibold leading-snug text-gray-900">ให้จำเครื่องนี้ไว้ไหม</h2>
          <p className="mt-1 text-sm leading-relaxed text-gray-600">
            ครั้งต่อไปกด widget แล้วเข้าตารางงานได้เลย ไม่ต้องใส่รหัส เครื่องนี้จะเปิดได้เฉพาะตารางงานของคุณ
            ร้านอื่นยังต้องเข้าสู่ระบบเหมือนเดิม
          </p>
        </div>
      </div>
      {error && (
        <div role="alert" className="alert-err mt-3">
          <AlertCircle {...ICON_SM} />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={remember} disabled={busy} className="btn-primary w-full sm:order-2 sm:w-auto">
          {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
          จำเครื่องนี้ไว้
        </button>
        <button type="button" onClick={() => setClosed(true)} disabled={busy} className="btn-secondary w-full sm:w-auto">
          ไม่ใช่เครื่องของฉัน
        </button>
      </div>
    </section>
  )
}
