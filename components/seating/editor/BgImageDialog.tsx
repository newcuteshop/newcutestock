'use client'
// ===== ตัวแก้ผัง: รูปพื้นหลัง (แปลนจริงของสถานที่) — อัปโหลด, ความจาง, ตำแหน่ง/ขนาด, ล็อก, เอาออก, เทียบสเกล 2 จุด =====
// อัปโหลดเข้าถัง seating-public เป็น 'bg/<uuid>.<ext>' (พนักงานอัปโหลดได้) — รูปเก่าไม่ลบ (ผังที่คัดลอกไปอาจยังใช้รูปเดิม)
// รูปพื้นหลังไม่ถูกส่งให้แขกเด็ดขาด (seat_pub_event ไม่ส่ง bg)
// 12/12/2569 (ผลตรวจรอบ 3): ช่องความกว้างจำกัดไม่ให้ความสูง (= กว้าง ÷ สัดส่วนรูป) เกิน 2000 ม. (ขอบเขตของฐานข้อมูล — BG_LIMITS)
//   เดิมรูปแนวตั้งใส่กว้าง 1000 ได้ → สูง 2500 → บันทึกอัตโนมัติถูกปฏิเสธทุกครั้ง
import { useMemo, useRef, useState } from 'react'
import { ImageIcon, Loader2, Maximize, Ruler, Trash2, Upload } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { BG_LIMITS, type LayoutBg, type LayoutDoc } from '@/lib/seating'
import { prepareSeatImage, SEAT_BG_MAX_EDGE, uploadSeatPublic } from '@/components/seating/storage'
import { r3, setBg } from './ops'
import { NumField, SwitchRow } from './fields'

function fitRoom(doc: LayoutDoc, ratio: number): Pick<LayoutBg, 'x' | 'y' | 'w' | 'h'> {
  const { w: rw, d: rd } = doc.room
  let w = rw
  let h = rw / ratio
  if (h > rd) { h = rd; w = rd * ratio }
  return { x: 0, y: 0, w: r3(w), h: r3(h) }
}

/** 12/12/2569 ความกว้างสูงสุดที่ใส่ได้: ≤ 1000 ม. และความสูง (กว้าง ÷ สัดส่วน) ไม่เกิน BG_LIMITS.sizeMax */
export function bgMaxWidth(ratio: number): number {
  if (!(ratio > 0) || !Number.isFinite(ratio)) return 1000
  return Math.max(0.5, Math.min(1000, Math.floor(BG_LIMITS.sizeMax * ratio)))
}

export default function BgImageDialog({
  doc, commit, onCalibrate, onClose,
}: {
  doc: LayoutDoc
  commit: (doc: LayoutDoc) => void
  onCalibrate: () => void
  onClose: () => void
}) {
  const sb = useMemo(() => createClient(), [])
  const fileRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const bg = doc.bg
  const [opacity, setOpacity] = useState(bg?.opacity ?? 0.5)
  const ratio = bg && bg.h > 0 ? bg.w / bg.h : 1
  const maxW = bgMaxWidth(ratio)

  async function onFile(f: File | undefined) {
    if (!f || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setErr('')
    try {
      const img = await prepareSeatImage(f, SEAT_BG_MAX_EDGE)
      const path = await uploadSeatPublic(sb, 'bg', img)
      const box = fitRoom(doc, img.width / img.height)
      commit(setBg(doc, { path, ...box, opacity: bg?.opacity ?? 0.5, locked: false }))
      setOpacity(bg?.opacity ?? 0.5)
    } catch (e) {
      setErr(e instanceof Error && /[฀-๿]/.test(e.message) ? e.message : 'อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      busyRef.current = false
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const patch = (p: Partial<LayoutBg>) => bg && commit(setBg(doc, { ...bg, ...p }))
  const commitOpacity = () => { if (bg && Math.abs(opacity - bg.opacity) > 0.001) patch({ opacity: r3(opacity) }) }

  return (
    <DialogShell
      title="รูปพื้นหลัง (แปลนจริง)"
      subtitle="ใช้วางผังให้ตรงของจริง — แขกไม่เห็นรูปนี้"
      icon={<ImageIcon {...ICON} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone="err" text={err} />
          <div className="flex justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>เสร็จ</button>
          </div>
        </>
      }
    >
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
        aria-label="เลือกรูปแปลน" onChange={e => void onFile(e.target.files?.[0])} />
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => fileRef.current?.click()}>
        {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Upload {...ICON_SM} />}
        {busy ? 'กำลังอัปโหลด…' : bg ? 'เปลี่ยนรูป' : 'เลือกรูปแปลน (JPG/PNG/WEBP)'}
      </button>

      {bg ? (
        <>
          <div>
            <label className="field-label" htmlFor="bg-op">ความชัดของรูป {Math.round(opacity * 100)}%</label>
            <input id="bg-op" type="range" min={0.05} max={1} step={0.05} value={opacity} className="w-full accent-brand-600 min-h-[44px]"
              onChange={e => setOpacity(Number(e.target.value))}
              onPointerUp={commitOpacity} onKeyUp={commitOpacity} onBlur={commitOpacity} />
          </div>
          <SwitchRow label="ล็อกรูป (กันเลื่อนโดยไม่ตั้งใจ)" on={bg.locked} onToggle={() => patch({ locked: !bg.locked })} />
          <fieldset className="space-y-3" disabled={bg.locked}>
            <legend className="field-label">ตำแหน่งและขนาดรูป</legend>
            <div className="grid grid-cols-3 gap-3">
              <NumField label="X" unit="m" value={bg.x} min={-100} max={400} onCommit={n => n !== null && patch({ x: n })} />
              <NumField label="Y" unit="m" value={bg.y} min={-100} max={400} onCommit={n => n !== null && patch({ y: n })} />
              <NumField label="กว้าง" unit="m" value={bg.w} min={0.5} max={maxW} onCommit={n => n !== null && n <= maxW && patch({ w: n, h: r3(n / ratio) })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-secondary" onClick={() => patch(fitRoom(doc, ratio))}>
                <Maximize {...ICON_SM} />พอดีห้อง
              </button>
              <button type="button" className="btn-secondary" onClick={onCalibrate}>
                <Ruler {...ICON_SM} />เทียบสเกล 2 จุด
              </button>
            </div>
            <p className="field-hint !mt-0">เทียบสเกล: แตะจุด A และ B บนรูปที่รู้ระยะจริง (เช่น ความยาวผนัง) แล้วกรอกระยะเป็นเมตร</p>
          </fieldset>
          <button type="button" className="btn-danger-soft w-full" onClick={() => commit(setBg(doc, null))}>
            <Trash2 {...ICON_SM} />เอารูปพื้นหลังออก
          </button>
        </>
      ) : (
        <p className="text-sm text-gray-700">ถ่ายรูปแปลน/ภาพมุมสูงของสถานที่ แล้ววางผังตามรูปได้ ระบบย่อรูปให้ไม่เกิน 3 MB</p>
      )}
    </DialogShell>
  )
}
