'use client'
// ===== ตัวแก้ผัง: เลือก "รูปแบบโต๊ะ" + "การนั่ง" (08/12/2569) — ใช้ทั้งฟอร์มเพิ่มโต๊ะในแผงเลือกของ และแผงรายละเอียดโต๊ะ =====
// บอส: "หัวข้อโต๊ะ ต้องการให้เลือกแค่รูปแบบโต๊ะและใส่จำนวนที่นั่งได้ ส่วนกว้างยาวเดี๋ยวมากำหนดเอง
//   เลือกรูปแบบการนั่งได้ ว่าจะนั่งคนละฝั่งตรงกันข้ามตามความยาวที่ยาวที่สุด หรือให้นั่งรอบโต๊ะ"
// กลม = นั่งรอบโต๊ะเท่านั้น (ปุ่ม "นั่งสองฝั่ง" กดไม่ได้) ; รูปทรงในผัง: tableShapeOf() ใน lib/seatingItems.ts
import { TABLE_FORM_LABEL, TABLE_SEATING_LABEL, type TableForm, type TableSeating } from '@/lib/seatingItems'

const FORMS: readonly TableForm[] = ['round', 'rect']
const SEATINGS: readonly TableSeating[] = ['facing', 'around']

/** รูปเล็กแสดงแบบโต๊ะ + เก้าอี้ (ตกแต่ง — ข้อความบนปุ่มคือชื่อจริง) */
function FormIcon({ form, seating }: { form: TableForm; seating: TableSeating }) {
  const dot = (cx: number, cy: number, k: string) => <circle key={k} cx={cx} cy={cy} r={1.6} fill="currentColor" />
  const dots: JSX.Element[] = []
  if (form === 'round') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2
      dots.push(dot(16 + Math.cos(a) * 8.5, 10 + Math.sin(a) * 8.5, `r${i}`))
    }
  } else {
    for (let i = 0; i < 4; i++) {
      dots.push(dot(8.5 + i * 5, 2.2, `t${i}`), dot(8.5 + i * 5, 17.8, `b${i}`))
    }
    if (seating === 'around') dots.push(dot(2.5, 10, 'l'), dot(29.5, 10, 'r'))
  }
  return (
    <svg viewBox="0 0 32 20" width={32} height={20} aria-hidden="true" className="shrink-0">
      {form === 'round'
        ? <circle cx={16} cy={10} r={5.6} fill="none" stroke="currentColor" strokeWidth={1.6} />
        : <rect x={6} y={5.2} width={20} height={9.6} rx={1.2} fill="none" stroke="currentColor" strokeWidth={1.6} />}
      {dots}
    </svg>
  )
}

export default function TableFormControls({
  form, seating, onForm, onSeating,
}: {
  form: TableForm
  /** การนั่งของโต๊ะเหลี่ยม (โต๊ะกลมแสดงเป็น "นั่งรอบโต๊ะ" เสมอ) */
  seating: TableSeating
  onForm: (f: TableForm) => void
  onSeating: (s: TableSeating) => void
}) {
  const round = form === 'round'
  const shown: TableSeating = round ? 'around' : seating
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="field-label">รูปแบบโต๊ะ</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {FORMS.map(f => (
            <button key={f} type="button" className="choice" aria-pressed={form === f} onClick={() => f !== form && onForm(f)}>
              <FormIcon form={f} seating={f === 'round' ? 'around' : seating} />
              <span>{TABLE_FORM_LABEL[f]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="field-label">การนั่ง</legend>
        <div className="grid grid-cols-1 gap-1.5">
          {SEATINGS.map(s => (
            <button
              key={s}
              type="button"
              className="choice !flex-row !justify-start gap-2 text-left"
              aria-pressed={shown === s}
              disabled={round && s === 'facing'}
              onClick={() => !round && s !== seating && onSeating(s)}
            >
              <FormIcon form={round && s === 'around' ? 'round' : 'rect'} seating={s} />
              <span className="min-w-0 break-words">{TABLE_SEATING_LABEL[s]}</span>
            </button>
          ))}
        </div>
        {round && <p className="field-hint">โต๊ะกลมนั่งรอบโต๊ะ — เลือก &quot;เหลี่ยม&quot; ถ้าจะให้นั่งสองฝั่งตรงข้าม</p>}
      </fieldset>
    </div>
  )
}
