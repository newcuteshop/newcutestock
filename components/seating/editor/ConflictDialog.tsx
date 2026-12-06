'use client'
// ===== ตัวแก้ผัง: ผังถูกแก้จากเครื่องอื่น (บันทึกอัตโนมัติหยุดแล้ว) =====
// เลือก: โหลดผังล่าสุด (ทิ้งที่แก้ในเครื่องนี้) / บันทึกทับด้วยผังของเครื่องนี้ (อ่านเวอร์ชันล่าสุดก่อนแล้วบันทึก) / ดาวน์โหลดผังของเครื่องนี้ (.json) เก็บไว้ก่อน
import { useRef, useState } from 'react'
import { Download, Loader2, RefreshCw, Save, ShieldAlert } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'

export default function ConflictDialog({
  onLoadLatest, onOverwrite, onDownload, onClose,
}: {
  /** คืนข้อความผิดพลาด (ไทย) หรือ null เมื่อสำเร็จ */
  onLoadLatest: () => Promise<string | null>
  onOverwrite: () => Promise<string | null>
  onDownload: () => void
  /** ปิดไว้ก่อน (บันทึกอัตโนมัติยังหยุด — แตะสถานะบนแถบเครื่องมือเพื่อเปิดอีกครั้ง) */
  onClose: () => void
}) {
  const [busy, setBusy] = useState<'load' | 'save' | null>(null)
  const [err, setErr] = useState('')
  const [downloaded, setDownloaded] = useState(false)
  const busyRef = useRef(false)

  async function run(kind: 'load' | 'save') {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(kind)
    setErr('')
    const msg = kind === 'load' ? await onLoadLatest() : await onOverwrite()
    busyRef.current = false
    setBusy(null)
    if (msg) setErr(msg)
  }

  return (
    <DialogShell
      title="ผังนี้ถูกแก้ไขจากเครื่องอื่น"
      subtitle="หยุดบันทึกอัตโนมัติไว้ก่อน — เลือกว่าจะใช้ผังของเครื่องไหน"
      icon={<ShieldAlert {...ICON} />}
      tone="warn"
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone="err" text={err} />
          <div className="grid gap-2">
            <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => void run('load')}>
              {busy === 'load' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <RefreshCw {...ICON_SM} />}
              โหลดผังล่าสุด (ทิ้งที่แก้ในเครื่องนี้)
            </button>
            <button type="button" className="btn-primary" disabled={busy !== null} onClick={() => void run('save')}>
              {busy === 'save' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
              บันทึกทับด้วยผังของเครื่องนี้
            </button>
          </div>
        </>
      }
    >
      <p className="text-sm text-gray-700">
        มีคนบันทึกผังนี้จากอีกเครื่องหลังจากที่เครื่องนี้โหลดมา ถ้าบันทึกทับ สิ่งที่อีกเครื่องแก้จะหายไป
      </p>
      <button
        type="button"
        className="btn-ghost w-full justify-start"
        onClick={() => { onDownload(); setDownloaded(true) }}
      >
        <Download {...ICON_SM} />
        ดาวน์โหลดผังของเครื่องนี้ (.json) เก็บไว้ก่อน
      </button>
      {downloaded && <p className="text-sm text-gray-700" role="status">สั่งดาวน์โหลดไฟล์แล้ว</p>}
    </DialogShell>
  )
}
