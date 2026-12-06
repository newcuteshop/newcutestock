import type { Metadata } from 'next'
import Notice, { GuestPlainShell } from '@/components/seating/guest/Notice'

// /seat (ไม่มีรหัสงาน) — แขกพิมพ์ลิงก์ไม่ครบ: บอกให้สแกน QR ที่หน้างาน/เปิดลิงก์ที่ได้รับ (ไม่พาไปหน้าเข้าสู่ระบบ)
export const metadata: Metadata = {
  title: { absolute: 'หาโต๊ะของคุณ' },
}

export default function SeatIndex() {
  return (
    <GuestPlainShell>
      <Notice
        tone="info"
        title="ลิงก์ไม่ครบ · Incomplete link"
        message={
          <>
            สแกน QR ที่หน้างาน หรือเปิดลิงก์ที่เจ้าภาพส่งให้ทาง LINE (ลิงก์จะมีรหัสยาวต่อท้าย)
            <br />
            Please scan the QR code at the venue or open the link the hosts sent you.
          </>
        }
      />
    </GuestPlainShell>
  )
}
