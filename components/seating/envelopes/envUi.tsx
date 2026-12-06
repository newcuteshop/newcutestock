'use client'
// ===== ร้านผังงานแต่ง: ชิ้นส่วนเล็กที่ใช้ร่วมกันในแท็บ "ซอง" (ปุ่มเลือก ฝ่าย/วิธีรับ, อ่านยอดที่พิมพ์, สิทธิ์ปุ่ม) =====
import { parseMoneyInput } from '@/lib/money'
import { SIDE_LABEL, type SeatSide } from '@/lib/seating'
import {
  ENV_LIMITS, ENV_METHODS, ENV_METHOD_LABEL, envAmountError,
  type SeatEnvMethod, type SeatEnvView, type SeatEnvelope,
} from '@/lib/seatingEnvelopes'

export const ENV_SIDES: readonly SeatSide[] = ['groom', 'bride', 'both']

/** ปุ่มเลือกแบบแบ่งช่อง (role=group + aria-pressed) */
export function EnvSeg<V extends string>({
  label, value, options, onChange, disabled, big,
}: {
  label: string
  value: V
  options: readonly { v: V; t: string }[]
  onChange: (v: V) => void
  disabled?: boolean
  big?: boolean
}) {
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="group" aria-label={label}>
        {options.map(o => (
          <button
            key={o.v}
            type="button"
            className={big ? 'choice min-h-[56px] text-base' : 'choice'}
            aria-pressed={value === o.v}
            onClick={() => onChange(o.v)}
            disabled={disabled}
          >
            {o.t}
          </button>
        ))}
      </div>
    </div>
  )
}

export const SIDE_OPTIONS = ENV_SIDES.map(v => ({ v, t: SIDE_LABEL[v] }))
export const METHOD_OPTIONS: readonly { v: SeatEnvMethod; t: string }[] = ENV_METHODS.map(v => ({ v, t: ENV_METHOD_LABEL[v] }))

function asciiDigits(s: string): string {
  return s.replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0e50))
}

/**
 * อ่านยอดที่ผู้ใช้พิมพ์: ว่าง/0 = ไม่ระบุยอด (value null) ; พิมพ์ผิด = error (ข้อความเดียวกับฐานข้อมูล)
 * ทศนิยมเกิน 2 ตำแหน่งต้องแจ้ง (parseMoneyInput ปัดให้เอง — ห้ามปัดเงียบๆ)
 */
export function readAmount(
  text: string, max: number = ENV_LIMITS.amountMax, label = 'ยอดเงิน',
): { value: number | null; error: string | null; empty: boolean } {
  const raw = text.trim()
  if (!raw) return { value: null, error: null, empty: true }
  const n = parseMoneyInput(raw)
  if (n === null) return { value: null, error: `${label}ไม่ถูกต้อง`, empty: false }
  const plain = asciiDigits(raw).replace(/[,\s฿]|บาท/g, '')
  if (/\.\d{2}\d*[1-9]/.test(plain)) return { value: null, error: `${label}ใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง`, empty: false }
  const err = envAmountError(n, max, label)
  if (err) return { value: null, error: err, empty: false }
  return { value: n === 0 ? null : n, error: null, empty: false }
}

/** ยอดเงินเป็นข้อความในช่องพิมพ์ (แก้ไข) */
export function amountInputText(n: number | null): string {
  if (n === null) return ''
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}

/** ปุ่มแก้ไข/ยกเลิกของแถวนี้ (ฐานข้อมูลตรวจซ้ำเสมอ — ที่นี่แค่ซ่อนปุ่ม) */
export function canEditEnvelope(view: SeatEnvView, e: SeatEnvelope, lastCountAt: string | null): boolean {
  if (e.voided) return false
  return view === 'manager' || (e.mine && !lastCountAt)
}

const SIDE_KEY = 'seat-env-side'
/** ฝ่ายล่าสุดที่เครื่องนี้ใช้ (ชื่อที่ไม่มีในรายชื่อ) */
export function readLastSide(): SeatSide {
  try {
    const v = typeof window === 'undefined' ? null : window.localStorage.getItem(SIDE_KEY)
    return v === 'groom' || v === 'bride' || v === 'both' ? v : 'both'
  } catch {
    return 'both'
  }
}
export function saveLastSide(v: SeatSide): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(SIDE_KEY, v)
  } catch {
    // โหมดส่วนตัวของ Safari เก็บไม่ได้ — ใช้ค่าในหน้าแทน
  }
}

/** ข้อความผิดพลาดจากฐานข้อมูลเป็นการชนเวอร์ชัน (เครื่องอื่นแก้ก่อน) */
export function isEnvConflict(text: string): boolean {
  return /ถูกแก้ไขจากเครื่องอื่น/.test(text)
}
