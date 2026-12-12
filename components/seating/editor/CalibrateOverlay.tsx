'use client'
// ===== ตัวแก้ผัง: เทียบสเกลรูปพื้นหลัง 2 จุด — แถบบอกขั้นตอนบนผัง + ช่องกรอกระยะจริง =====
// แตะจุด A → แตะจุด B → กรอกระยะจริง (เมตร) → ย่อ/ขยายรูปโดยจุด A อยู่กับที่ (ย้อนกลับได้)
// 12/12/2569 (ผลตรวจรอบ 3): ผลที่เกินขอบเขตของฐานข้อมูล (กว้าง/สูง ≤ 2000 ม. ตำแหน่ง ±1000 ม. — BG_LIMITS) = ไม่ปรับ บอกให้ตรวจระยะ
//   เดิมปรับให้เลย แล้วบันทึกอัตโนมัติถูกปฏิเสธทุกครั้ง (กรอกเป็นเซนติเมตร เช่น 800 แทน 8)
import { useState } from 'react'
import { Ruler, X } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { bgLimitErrors, type LayoutBg } from '@/lib/seating'
import type { Pt } from '@/lib/seatingGeo'
import { r3 } from './ops'
import { UnitBox, UnitSr, unitInputClass } from './fields'
import type { CalibrateState } from './EditorCanvas'

/** ย่อ/ขยายรูปให้ระยะ A–B บนรูป = realM เมตร โดยจุด A อยู่กับที่ */
export function calibrateBg(bg: LayoutBg, a: Pt, b: Pt, realM: number): LayoutBg | null {
  const cur = Math.hypot(b.x - a.x, b.y - a.y)
  if (!(cur > 0.01) || !(realM > 0)) return null
  const k = realM / cur
  return { ...bg, x: r3(a.x - (a.x - bg.x) * k), y: r3(a.y - (a.y - bg.y) * k), w: r3(bg.w * k), h: r3(bg.h * k) }
}

export const CALIBRATE_TOO_BIG = 'ระยะที่กรอกทำให้รูปใหญ่เกินไป (กรอกเป็นเมตร ไม่ใช่เซนติเมตร) — ตรวจระยะอีกครั้ง'

/** 12/12/2569 ผลเทียบสเกลที่บันทึกได้ (อยู่ในขอบเขตของฐานข้อมูล) — เกินขอบเขต/คำนวณไม่ได้ = null */
export function calibrateBgSafe(bg: LayoutBg, a: Pt, b: Pt, realM: number): LayoutBg | null {
  const r = calibrateBg(bg, a, b, realM)
  return r && bgLimitErrors(r).length === 0 ? r : null
}

export default function CalibrateOverlay({
  state, onCancel, onApply, bg = null,
}: {
  state: CalibrateState
  onCancel: () => void
  onApply: (realM: number) => void
  /** รูปพื้นหลังตอนนี้ — ใช้ตรวจผลก่อนปรับ (12/12/2569) */
  bg?: LayoutBg | null
}) {
  const [dist, setDist] = useState('')
  const [err, setErr] = useState('')
  const step = !state.a ? 'แตะจุด A บนรูปแปลน (เช่น มุมอาคาร)' : !state.b ? 'แตะจุด B (อีกจุดที่รู้ระยะจริงจากจุด A)' : 'กรอกระยะจริงระหว่าง A–B'
  const measured = state.a && state.b ? Math.hypot(state.b.x - state.a.x, state.b.y - state.a.y) : 0

  return (
    <>
      <div className="absolute inset-x-2 top-2 z-10 flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900" role="status">
        <Ruler {...ICON_SM} className="shrink-0 text-brand-600" />
        <span className="min-w-0 flex-1 break-words">เทียบสเกล: {step}</span>
        <button type="button" className="btn-icon btn-icon-plain -my-1 shrink-0" aria-label="ยกเลิกการเทียบสเกล" onClick={onCancel}>
          <X {...ICON_SM} />
        </button>
      </div>
      {state.a && state.b && (
        <DialogShell
          title="ระยะจริงระหว่างจุด A–B"
          subtitle={`บนผังตอนนี้ยาว ${r3(measured)} ม.`}
          icon={<Ruler {...ICON} />}
          onClose={onCancel}
          footer={
            <>
              <DialogMessage tone="err" text={err} />
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary" onClick={onCancel}>ยกเลิก</button>
                <button type="button" className="btn-primary" onClick={() => {
                  const n = Number(dist.replace(',', '.'))
                  if (!(n > 0) || n > 1000) { setErr('กรอกระยะเป็นเมตร มากกว่า 0'); return }
                  // 12/12/2569: ผลเกินขอบเขตของฐานข้อมูล = ไม่ปรับ (เดิมปรับแล้วบันทึกไม่ได้)
                  if (bg && state.a && state.b && !calibrateBgSafe(bg, state.a, state.b, n)) { setErr(CALIBRATE_TOO_BIG); return }
                  onApply(n)
                }}>ปรับขนาดรูป</button>
              </div>
            </>
          }
        >
          <label className="field-label" htmlFor="cal-dist">ระยะจริง<UnitSr unit="m" /></label>
          <UnitBox unit="m">
            <input id="cal-dist" className={unitInputClass('m')} inputMode="decimal" value={dist} onChange={e => setDist(e.target.value)} placeholder="เช่น 12.5" />
          </UnitBox>
        </DialogShell>
      )}
    </>
  )
}
