'use client'
// แท็บ "การเงิน": พร้อมเพย์ + บัญชีธนาคารที่ลูกค้าโอนเข้า
import { Landmark, QrCode } from 'lucide-react'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import QrImage from '@/components/rental/QrImage'
import BankAccountsEditor from '@/components/rental/settings/BankAccountsEditor'
import { formatPromptPayId, isValidPromptPayId, promptPayPayload } from '@/lib/promptpay'
import { SectionCard, TextField, useSettings } from './parts'

export default function MoneyTab() {
  const { form, set, errors, tried, busy, live } = useSettings()
  const id = form.promptpay.trim(), ok = isValidPromptPayId(id)
  const nothing = !id && live.banks.length === 0
  return (
    <div className="space-y-4 sm:space-y-6">
      {nothing && <DialogMessage tone="warn" text="ยังไม่มีช่องทางรับโอน เอกสารที่ส่งลูกค้าจะไม่มี QR และเลขบัญชี" />}
      <SectionCard icon={QrCode} title="พร้อมเพย์" note="ระบบใส่ยอดที่ต้องจ่ายลงใน QR ให้เองทุกครั้ง">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <TextField k="promptpay" label="เบอร์พร้อมเพย์" inputMode="numeric" placeholder="เช่น 0812345678"
            hint={!id ? 'เบอร์มือถือ 10 หลัก หรือเลขบัตรประชาชน/เลขผู้เสียภาษี 13 หลัก · เว้นว่าง = ไม่ใช้พร้อมเพย์' : ok ? `จะบันทึกเป็น ${formatPromptPayId(id)}` : <span className="font-medium text-amber-800">ยังไม่ครบ ต้องมี 10 หลัก (เบอร์มือถือ) หรือ 13 หลัก</span>} />
          {ok && (
            <div className="panel flex flex-col items-center gap-3 p-3 text-center">
              <QrImage text={promptPayPayload(id, 1)} size={160} label="QR ทดสอบ ยอด 1 บาท" />
              <p className="text-sm text-gray-700">เปิดแอปธนาคารแล้วสแกน ต้องขึ้น <b>ชื่อของร้าน</b> และยอด <b>1.00 บาท</b> ดูแล้วกดยกเลิกได้เลย ไม่ต้องโอนจริง</p>
            </div>
          )}
        </div>
      </SectionCard>
      <SectionCard icon={Landmark} title="บัญชีธนาคาร" note="บัญชีแรกคือบัญชีหลักที่ลูกค้าเห็นก่อน">
        <BankAccountsEditor rows={form.banks} onChange={rows => set('banks', rows)} errors={errors} showErrors={tried > 0} disabled={busy} />
      </SectionCard>
    </div>
  )
}
