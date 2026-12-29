'use client'
// แท็บ "การเงิน": พร้อมเพย์ + บัญชีธนาคารที่ลูกค้าโอนเข้า
import { useRef, useState } from 'react'
import { ImagePlus, Landmark, Loader2, QrCode } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import QrImage from '@/components/rental/QrImage'
import BankAccountsEditor from '@/components/rental/settings/BankAccountsEditor'
import { formatPromptPayId, isValidPromptPayId, parsePromptPayId, promptPayPayload, readPromptPayQr } from '@/lib/promptpay'
import { SectionCard, TextField, useSettings } from './parts'
import { readQrImage } from './readQrImage'

export default function MoneyTab() {
  const { form, set, errors, tried, busy, live } = useSettings()
  const id = form.promptpay.trim(), ok = isValidPromptPayId(id)
  const picker = useRef<HTMLInputElement>(null)
  const [read, setRead] = useState<{ busy?: boolean; tone?: 'ok' | 'err'; text?: string }>({})
  async function fromImage(file: File | undefined) {
    if (!file) return
    setRead({ busy: true })
    try {
      const text = await readQrImage(file), got = text ? readPromptPayQr(text) : { error: 'ไม่พบ QR ในรูปนี้ ใช้รูปที่เห็น QR เต็มและชัด' }
      if ('error' in got) { setRead({ tone: 'err', text: got.error }); return }
      // คนละบัญชีกับเดิม: ชื่อเดิมใช้ไม่ได้
      if (parsePromptPayId(id)?.display !== got.id) set('promptpay_name', '')
      set('promptpay', got.id)
      setRead({ tone: 'ok', text: 'อ่าน QR แล้ว สแกน QR ทดสอบ แล้วใส่ชื่อบัญชีตามที่เห็น จากนั้นกดบันทึก' })
    } catch (e) {
      setRead({ tone: 'err', text: e instanceof Error ? e.message : 'อ่านรูปไม่สำเร็จ ลองอีกครั้ง' })
    }
  }
  const nothing = !id && live.banks.length === 0
  return (
    <div className="space-y-4 sm:space-y-6">
      {nothing && <DialogMessage tone="warn" text="ยังไม่มีช่องทางรับโอน ลิงก์และเอกสารที่ส่งลูกค้าจะไม่มี QR และเลขบัญชี" />}
      <SectionCard icon={QrCode} title="พร้อมเพย์" note="ลูกค้าเห็น QR นี้ในลิงก์ ระบบใส่ยอดเงินจองหรือยอดที่เหลือให้เอง">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="space-y-4">
            <div className="space-y-2">
              <input ref={picker} type="file" accept="image/*" className="hidden" onChange={e => { void fromImage(e.target.files?.[0]); e.target.value = '' }} />
              <button type="button" className="btn-secondary w-full" disabled={busy || read.busy} onClick={() => picker.current?.click()}>{read.busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <ImagePlus {...ICON_SM} />}{read.busy ? 'กำลังอ่านรูป' : 'เลือกรูป QR รับเงินจากแอปธนาคาร'}</button>
              {read.text && read.tone && <DialogMessage tone={read.tone} text={read.text} />}
            </div>
            <TextField k="promptpay" label="เลขพร้อมเพย์" inputMode="numeric" placeholder="เช่น 0812345678"
              hint={!id ? 'เบอร์มือถือ 10 หลัก เลขบัตรประชาชน/เลขผู้เสียภาษี 13 หลัก หรือเลขวอลเล็ต 15 หลัก · เว้นว่าง = ไม่ใช้พร้อมเพย์' : ok ? `จะบันทึกเป็น ${formatPromptPayId(id)}` : <span className="font-medium text-amber-800">ยังไม่ครบ ต้องมี 10, 13 หรือ 15 หลัก</span>} />
            <TextField k="promptpay_name" label="ชื่อบัญชี" placeholder="ชื่อ-สกุล ตามที่ขึ้นในแอปธนาคาร" hint="ลูกค้าเห็นใต้ QR ไว้เทียบชื่อก่อนโอน · ใบเช่าที่ส่งสัญญาไปก่อนแล้วจะยังไม่ขึ้นชื่อนี้" />
          </div>
          {ok && (
            <div className="panel flex flex-col items-center gap-3 p-3 text-center">
              <QrImage text={promptPayPayload(id, 1)} size={160} label="QR ทดสอบ ยอด 1 บาท" />
              <p className="text-sm text-gray-700">เปิดแอปธนาคารแล้วสแกน ต้องขึ้น <b>ชื่อบัญชีของคุณ</b> และยอด <b>1.00 บาท</b> ดูแล้วกดยกเลิกได้เลย ไม่ต้องโอนจริง</p>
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
