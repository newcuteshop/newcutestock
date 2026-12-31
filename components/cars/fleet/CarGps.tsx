'use client'
// GPS ที่ตัวรถ: เปิดลิงก์ของกล่อง GPS หรือแอป BYD ; ลิงก์อ่านได้เฉพาะพนักงานร้าน (คนส่งรถไม่เห็น) ผู้จัดการเป็นคนใส่
import { useEffect, useId, useState } from 'react'
import { ExternalLink, Loader2, Pencil, Satellite, Save, Smartphone } from 'lucide-react'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { ICON_SM } from '@/components/theme/icons'
import { CARS_MISSING_MSG, type Car } from '@/lib/cars'
import { BYD_APP, deviceOf, gpsUrl, isByd, type Device } from '@/lib/carsGps'
import { carRpc } from '@/lib/carsRpc'

export default function CarGps({ car, manager }: { car: Pick<Car, 'id' | 'brand' | 'model'>; manager: boolean }) {
  const id = useId()
  const [url, setUrl] = useState<string | null>(null) // null = ยังไม่รู้
  const [error, setError] = useState('')
  const [device, setDevice] = useState<Device>('pc')
  const [edit, setEdit] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [bad, setBad] = useState('')
  const byd = isByd(car)
  useEffect(() => {
    let alive = true
    setDevice(deviceOf(navigator))
    void carRpc<string>('car_gps_read', { p_car: car.id }).then(res => {
      if (!alive) return
      if (res.ok) setUrl(res.data ?? '')
      else setError(res.error === CARS_MISSING_MSG ? 'ใส่ลิงก์ GPS ได้หลังรันไฟล์ supabase-fix-52' : `อ่านลิงก์ GPS ไม่ได้ ${res.error}`)
    })
    return () => { alive = false }
  }, [car.id])
  async function save() {
    const text = (edit ?? '').trim(), next = text ? gpsUrl(text) : ''
    if (next === null) { setBad('ลิงก์ไม่ถูกต้อง คัดลอกที่อยู่เว็บมาทั้งหมด และต้องไม่มีชื่อผู้ใช้หรือรหัสผ่านอยู่ในลิงก์'); return }
    setBusy(true)
    const res = await carRpc<string>('car_gps_save', { p_car: car.id, p_url: next })
    setBusy(false)
    if (!res.ok) { setBad(res.error); return }
    setUrl(next)
    setEdit(null)
  }
  const href = url ? gpsUrl(url) : null
  return (
    <div className="space-y-3">
      {href && <a href={href} target="_blank" rel="noopener noreferrer" className="btn-soft w-full"><ExternalLink {...ICON_SM} />เปิดดู GPS ของรถ</a>}
      {byd && (device === 'pc'
        ? <p className="flex items-start gap-2 text-sm text-gray-700"><Smartphone {...ICON_SM} className="mt-0.5 shrink-0" />ดูตำแหน่งรถได้ในแอป BYD บนมือถือที่ผูกกับรถคันนี้</p>
        : <a href={BYD_APP[device]} target="_blank" rel="noopener noreferrer" className={href ? 'btn-secondary w-full' : 'btn-soft w-full'}><Smartphone {...ICON_SM} />เปิดแอป BYD</a>)}
      {!byd && url === '' && edit === null && <p className="text-sm text-gray-700">ยังไม่ได้ใส่ลิงก์ GPS ของรถคันนี้{manager ? '' : ' แจ้งผู้จัดการให้ใส่'}</p>}
      {error && <DialogMessage tone="info" text={error} />}
      {manager && url !== null && (edit === null ? (
        <button type="button" className="btn-ghost w-full" onClick={() => { setEdit(url); setBad('') }}>{url ? <Pencil {...ICON_SM} /> : <Satellite {...ICON_SM} />}{url ? 'แก้ลิงก์ GPS' : 'ใส่ลิงก์จากกล่อง GPS'}</button>
      ) : (
        <div className="space-y-2">
          <label htmlFor={id} className="field-label">ลิงก์ดูตำแหน่งจากผู้ให้บริการ GPS</label>
          <input id={id} className="input" type="url" inputMode="url" autoComplete="off" maxLength={1000} placeholder="https://" value={edit} disabled={busy} aria-invalid={bad ? true : undefined} onChange={e => { setEdit(e.target.value); setBad('') }} />
          {bad && <DialogMessage tone="err" text={bad} />}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEdit(null)}>ยกเลิก</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}{busy ? 'กำลังบันทึก' : 'บันทึก'}</button>
          </div>
        </div>
      ))}
      <p className="text-xs leading-relaxed text-gray-600">เปิดดูเมื่อจำเป็น เช่น รถไม่คืนตามกำหนด รถหาย หรือเกิดอุบัติเหตุ</p>
    </div>
  )
}
