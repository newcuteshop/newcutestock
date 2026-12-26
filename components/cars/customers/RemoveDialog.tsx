'use client'
// ลบรูปบัตร/เลขบัตรตามรอบ PDPA (wipe) หรือลบลูกค้าที่ไม่เคยเช่า (delete) — เฉพาะผู้จัดการ
// ลำดับ: ล้างข้อมูลในฐานข้อมูล → ลบไฟล์รูป → (ลบลูกค้า) ; ไฟล์ลบไม่ครบ = กดซ้ำได้ ฐานข้อมูลคืนรายชื่อไฟล์ที่เหลือให้ใหม่
import { useRef, useState } from 'react'
import type { CarCustomer } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { removeCarFiles } from '@/lib/carsFiles'
import ConfirmDialog from '@/components/integrations/ConfirmDialog'
import { DialogMessage } from '@/components/cars/kit/CarDialog'

export default function RemoveDialog({ customer: c, mode, onWiped, onDone, onClose }: {
  customer: CarCustomer
  mode: 'wipe' | 'delete'
  onWiped?(): void   // ฐานข้อมูลล้างแล้ว (ไฟล์อาจยังลบไม่ครบ)
  onDone(): void
  onClose(): void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const busyRef = useRef(false)

  async function run(): Promise<string> {
    const wiped = await carRpc<string[]>('car_wipe_customer', { p_id: c.id })
    if (!wiped.ok) return wiped.error
    onWiped?.()
    if (!(await removeCarFiles('car-files', wiped.data ?? []))) return 'ล้างเลขบัตรแล้ว แต่ลบไฟล์รูปยังไม่ครบ กดอีกครั้ง'
    if (mode === 'wipe') return ''
    const gone = await carRpc('car_delete', { p_what: 'customer', p_id: c.id })
    return gone.ok ? '' : gone.error
  }
  async function go() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    const problem = await run()
    busyRef.current = false
    setBusy(false)
    if (problem) setError(problem)
    else onDone()
  }

  return (
    <ConfirmDialog
      open tone="danger" busy={busy} onConfirm={() => void go()} onCancel={onClose}
      title={mode === 'wipe' ? `ลบรูปบัตรของ ${c.name}?` : `ลบลูกค้า ${c.name}?`}
      confirmLabel={mode === 'wipe' ? 'ลบรูปบัตรและเลขบัตร' : 'ลบลูกค้า'}
      requireAck="เข้าใจแล้วว่ากู้คืนไม่ได้"
    >
      {mode === 'wipe' ? (
        <>
          <p><b>ลบถาวร:</b> รูปบัตร รูปใบขับขี่ เลขบัตร เลขใบขับขี่ และที่อยู่</p>
          <p><b>ยังอยู่:</b> ชื่อ เบอร์โทร ประวัติการเช่า รายการเงิน และสัญญาที่เซ็นแล้ว (ในสัญญายังมีเลขบัตรกับที่อยู่)</p>
          <p>ถ้าลูกค้ากลับมาเช่าอีก ต้องขอบัตรและถ่ายรูปใหม่</p>
          {c.black && <p>ลูกค้าคนนี้ติดบัญชีดำ หลังลบแล้วจะค้นเจอจากชื่อกับเบอร์เท่านั้น ค้นจากเลขบัตรไม่ได้</p>}
        </>
      ) : (
        <p>รูปบัตรกับเลขบัตรถูกลบถาวร และชื่อจะไม่อยู่ในรายชื่อลูกค้าอีก ใช้เมื่อเพิ่มซ้ำหรือเพิ่มผิด</p>
      )}
      <DialogMessage tone="err" text={error} />
    </ConfirmDialog>
  )
}
