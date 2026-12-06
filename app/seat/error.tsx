'use client'
import { useEffect } from 'react'
import Notice, { GuestPlainShell } from '@/components/seating/guest/Notice'
import { BTN_PRIMARY, Icon } from '@/components/seating/guest/ui'

// หน้าแขกพังระหว่างแสดงผล (ข้อมูลผิดรูปแบบไม่คาดคิด / เน็ตหลุดตอนเปลี่ยนหน้า)
// ไม่พาไปหน้าระบบหลังร้าน ไม่บอกรายละเอียดทางเทคนิคกับแขก · ไทย + อังกฤษ (ยังไม่รู้ภาษาที่แขกเลือก)
export default function SeatError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // บันทึกเฉพาะรหัสอ้างอิง (ไม่มีชื่อแขก/รหัสลิงก์ในข้อความ)
    console.error('seat page error', error?.digest ?? error?.name)
  }, [error])

  return (
    <GuestPlainShell>
      <Notice
        tone="error"
        role="alert"
        title="เกิดข้อผิดพลาดชั่วคราว · Something went wrong"
        message={
          <>
            ลองใหม่อีกครั้ง หากยังไม่ได้ สอบถามที่โต๊ะลงทะเบียน
            <br />
            Please try again, or ask at the registration desk.
            {error?.digest && <span className="mt-2 block break-all text-xs text-gray-400">#{error.digest}</span>}
          </>
        }
      >
        <button type="button" onClick={() => reset()} className={BTN_PRIMARY}>
          <Icon name="refresh" />
          ลองใหม่ · Try again
        </button>
      </Notice>
    </GuestPlainShell>
  )
}
