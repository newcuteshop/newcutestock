'use client'
// ===== ร้านผังงานแต่ง: ชิ้นส่วนเล็กที่ใช้ร่วมกันในแท็บ "ซอง" (ปุ่มเลือก ฝ่าย/วิธีรับ, อ่านยอดที่พิมพ์, สิทธิ์ปุ่ม) =====
import { parseMoneyInput } from '@/lib/money'
import { SIDE_LABEL, type SeatSide } from '@/lib/seating'
import {
  ENV_LIMITS, ENV_METHODS, ENV_METHOD_LABEL, envAmountError, envRound2,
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

function sameMoney(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b
  return Math.abs(envRound2(a) - envRound2(b)) < 0.005
}

/**
 * 11/12/2569: ส่งแก้ซอง (seat_env_update) แล้วไม่รู้ผล (เน็ตหลุด) → ข้อมูลที่อัปเดตมาตรงกับ "ช่องที่ส่งไป" ทุกช่อง
 * = ครั้งก่อนบันทึกสำเร็จแล้ว (ไม่ใช่เครื่องอื่นแก้) ; ช่องที่ไม่รู้จัก = ไม่แน่ใจ ถือว่าไม่ตรง
 */
export function envMatchesSent(e: SeatEnvelope, sent: Readonly<Record<string, unknown>>): boolean {
  if (sent.id !== e.id) return false
  return Object.keys(sent).every(k => {
    const v = sent[k]
    switch (k) {
      case 'id': case 'updated_at': case 'reason': return true
      case 'amount': return sameMoney(e.amount, typeof v === 'number' ? v : null)
      case 'note': return (e.note ?? null) === (v ?? null)
      case 'party_id': return e.party_id === v
      case 'giver_name': return e.giver_name === v
      case 'side': return e.side === v
      case 'method': return e.method === v
      default: return false
    }
  })
}

/** ซองที่ฐานข้อมูลบันทึกไว้จริงของ client_id ที่ไม่รู้ผล (ผู้ให้ + ยอด) — เทียบกับฟอร์มตอนข้อมูลอัปเดตมา */
export interface EnvPendingSave { cid: string; partyId: string | null; giverName: string | null; amount: number | null }

// ช่องว่าง/อักขระล่องหนหัว-ท้ายชื่อ — ชุดเดียวกับ product_clean_text ฝั่งฐานข้อมูล (ชื่อที่บันทึกถูกตัดแบบนี้)
const EDGE_SPACE = /^[\u0009-\u000d\u0020\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]+|[\u0009-\u000d\u0020\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]+$/g
function cleanEdge(s: string | null): string | null {
  return s === null ? null : s.replace(EDGE_SPACE, '')
}

/**
 * 11/12/2569: ฟอร์มรับซองตอนนี้ยังเป็นซองเดียวกับซองที่บันทึกไว้ไหม (ผู้ให้ + ยอด — กฎเดียวกับ "differs" ตอนกดซ้ำ)
 * ไม่ใช่ (กด "เปลี่ยน" แล้วพิมพ์ซองถัดไปอยู่) = ห้ามล้างฟอร์ม
 */
export function envFormIsPending(
  p: EnvPendingSave, giver: { party: { id: string } | null; name: string } | null, amountText: string,
): boolean {
  if (!giver) return false
  if (giver.party) { if (giver.party.id !== p.partyId) return false }
  else if (p.partyId !== null || cleanEdge(giver.name.slice(0, ENV_LIMITS.giverMax)) !== cleanEdge(p.giverName)) return false
  const a = readAmount(amountText)
  return !a.error && sameMoney(a.value, p.amount)
}
