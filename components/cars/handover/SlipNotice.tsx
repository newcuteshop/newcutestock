'use client'
// ลูกค้าส่งสลิปจากลิงก์แล้วแต่ร้านยังไม่กดรับ: เตือนคนส่ง-รับรถก่อนเก็บเงินซ้ำ ; คนที่มีแค่สิทธิ์ส่ง-รับรถดูได้ กดรับไม่ได้
import { useState } from 'react'
import { Loader2, ReceiptText, RefreshCw } from 'lucide-react'
import SlipDialog from '@/components/cars/kit/SlipDialog'
import { PhotoButton } from '@/components/cars/detail/parts'
import { ICON_SM } from '@/components/theme/icons'
import { waitingSlips, type CarBoot, type Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { baht } from '@/lib/format'
import { Note } from './parts'

export default function SlipNotice({ r, boot, driver, onRental }: { r: Rental; boot: CarBoot; driver?: boolean; onRental(r: Rental): void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const slip = waitingSlips(r)[0]
  if (!slip) return null
  async function reload() {
    setBusy(true)
    setError('')
    const res = await carRpc<Rental>('car_booking', { p_id: r.id })
    setBusy(false)
    if (res.ok) onRental(res.data)
    else setError(res.error)
  }
  return (
    <Note tone="warn">
      <p className="font-semibold">ลูกค้าส่งสลิปแล้ว ร้านยังไม่ได้กดรับ</p>
      {slip.amount > 0 && <p>ยอดที่ขอให้โอน {baht(slip.amount)}</p>}
      <p>{driver ? 'อย่าเพิ่งเก็บซ้ำ โทรให้ร้านตรวจและกดรับก่อน แล้วโหลดยอดใหม่' : 'ตรวจสลิปก่อน อย่าเพิ่งเก็บซ้ำ'}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {driver ? <PhotoButton path={slip.path} label="ดูสลิป" /> : <button type="button" className="btn-primary" onClick={() => setOpen(true)}><ReceiptText {...ICON_SM} />ตรวจสลิป</button>}
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void reload()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <RefreshCw {...ICON_SM} />}โหลดยอดใหม่</button>
      </div>
      {error && <p role="alert" className="mt-2 font-medium text-red-800">โหลดยอดใหม่ไม่สำเร็จ: {error}</p>}
      {open && <SlipDialog rental={r} slip={slip} today={boot.today} manager={boot.manager} onClose={() => { setOpen(false); void reload() }} onSaved={v => { setOpen(false); onRental(v) }} onReload={() => { setOpen(false); void reload() }} />}
    </Note>
  )
}
