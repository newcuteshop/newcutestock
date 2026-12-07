'use client'
// ===== ร้านผังงานแต่ง (แท็บแขก): ชิ้นเล็กที่ใช้ซ้ำ — ป้ายตอบรับ/ป้ายอาหาร/จำนวนคน/จุดสีกลุ่ม/สีความเต็มของโต๊ะ =====
// ทุกป้ายมีข้อความเสมอ (ไม่ใช้สีอย่างเดียว)
import clsx from 'clsx'
import { CheckCircle2 } from 'lucide-react'
import { ICON_XS } from '@/components/theme/icons'
import { formatThaiDayLong, formatThaiTime } from '@/lib/format'
import {
  FILL_STATE_LABEL, RSVP_LABEL, SIDE_LABEL, coupleTitle, fillText, tableCode, tablesOf,
  type LayoutDoc, type SeatEvent, type SeatFillState, type SeatGroup, type SeatParty, type SeatTableFill,
} from '@/lib/seating'
import { seatSearchWords } from '@/lib/seatingSearch'

/** จำนวนคนที่รู้ล่าสุด (มาจริง > ตอบรับ > เชิญ) → [ผู้ใหญ่, เด็ก] — กติกาเดียวกับ partyNeed */
export function partyCounts(p: SeatParty): [number, number] {
  if (p.arrived_adults !== null || p.arrived_kids !== null) return [p.arrived_adults ?? 0, p.arrived_kids ?? 0]
  if (p.rsvp === 'yes' && p.rsvp_adults !== null) return [p.rsvp_adults, p.rsvp_kids ?? 0]
  return [p.adults, p.kids]
}

/** "3 (เด็ก 1)" / "2" */
export function sizeText(p: SeatParty): string {
  const [a, k] = partyCounts(p)
  return k > 0 ? `${a + k} (เด็ก ${k})` : `${a + k}`
}

/** คำค้นของแขก (ชื่อ ชื่อเล่น ชื่อคนในกลุ่ม) */
export function partyWords(p: SeatParty): string[] {
  return seatSearchWords(p.name, p.nickname, p.members)
}

/** ชื่อที่แสดง: "ชื่อ (ชื่อเล่น)" */
export function partyLabel(p: Pick<SeatParty, 'name' | 'nickname'>): string {
  return p.nickname ? `${p.name} (${p.nickname})` : p.name
}

/** รหัสโต๊ะตาม id ของโต๊ะในผัง */
export function tableCodeMap(doc: LayoutDoc | null | undefined): Map<string, string> {
  return new Map(tablesOf(doc).map(t => [t.id, tableCode(t) || '?']))
}

export const FILL_CLASS: Record<SeatFillState, string> = {
  free: 'bg-green-50 text-green-700 border-green-200',
  near: 'bg-amber-50 text-amber-800 border-amber-200',
  full: 'bg-brand-100 text-brand-700 border-brand-200',
  over: 'bg-red-50 text-red-700 border-red-200',
}

/** ป้ายความเต็มของโต๊ะ: "8/10 · ว่าง" */
export function FillChip({ fill, className }: { fill: SeatTableFill | undefined; className?: string }) {
  if (!fill) return null
  const label = fill.state === 'free' || fill.state === 'near' ? ` · ${FILL_STATE_LABEL[fill.state]}` : ''
  return (
    <span className={clsx('chip', FILL_CLASS[fill.state], className)}>
      {fillText(fill)}{label}
    </span>
  )
}

const RSVP_CLASS: Record<SeatParty['rsvp'], string> = {
  pending: 'bg-gray-100 text-gray-700 border-gray-200',
  yes: 'bg-green-50 text-green-700 border-green-200',
  no: 'bg-red-50 text-red-700 border-red-200',
  maybe: 'bg-amber-50 text-amber-800 border-amber-200',
}

export function RsvpChip({ p }: { p: SeatParty }) {
  return <span className={clsx('chip', RSVP_CLASS[p.rsvp])}>{RSVP_LABEL[p.rsvp]}</span>
}

/** ป้ายความต้องการ (VIP / ไม่ทานหมู / มังสวิรัติ / แพ้ / เก้าอี้เด็ก / วีลแชร์ / รอตรวจ) */
// dup = จำนวนรายการที่ชื่อตรงกันทุกตัวอักษร (ป้าย "ชื่อซ้ำ" สีแดงอยู่หน้าสุด)
export function FlagChips({ p, compact = false, dup }: { p: SeatParty; compact?: boolean; dup?: number }) {
  const flags: { key: string; text: string; cls?: string }[] = []
  if (dup && dup > 1) flags.push({ key: 'dup', text: `ชื่อซ้ำ ${dup} รายการ`, cls: 'bg-red-50 text-red-700 border-red-200' })
  if (p.needs_review) flags.push({ key: 'review', text: 'รอตรวจ', cls: 'bg-amber-50 text-amber-800 border-amber-200' })
  if (p.vip) flags.push({ key: 'vip', text: 'VIP', cls: 'bg-brand-100 text-brand-700 border-brand-200' })
  if (p.no_pork) flags.push({ key: 'pork', text: 'ไม่ทานหมู' })
  if (p.vegetarian) flags.push({ key: 'veg', text: 'มังสวิรัติ' })
  if (p.allergy) flags.push({ key: 'allergy', text: compact ? 'แพ้อาหาร' : `แพ้: ${p.allergy}` })
  if (p.high_chair > 0) flags.push({ key: 'chair', text: `เก้าอี้เด็ก ${p.high_chair}` })
  if (p.wheelchair) flags.push({ key: 'wheel', text: 'วีลแชร์' })
  if (flags.length === 0) return null
  return (
    <>
      {flags.map(f => (
        <span key={f.key} className={clsx('chip max-w-full', f.cls)}>
          <span className="truncate">{f.text}</span>
        </span>
      ))}
    </>
  )
}

export function GroupDot({ group }: { group: SeatGroup | undefined }) {
  if (!group) return null
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: group.color }} />
      <span className="min-w-0 truncate">{group.name}</span>
    </span>
  )
}

export function SideText({ side }: { side: SeatParty['side'] }) {
  return <span>{SIDE_LABEL[side]}</span>
}

export function CheckinTick({ p }: { p: SeatParty }) {
  if (!p.checked_in_at) return null
  return (
    <span className="inline-flex items-center gap-1 text-green-700">
      <CheckCircle2 {...ICON_XS} />
      <span>เช็คอิน {formatThaiTime(p.checked_in_at)}</span>
    </span>
  )
}

/** "นุ่น, บอย และอีก 3" */
export function namesPreview(names: string[], max = 8): string {
  if (names.length <= max) return names.join(', ')
  return `${names.slice(0, max).join(', ')} และอีก ${names.length - max}`
}

/** ข้อความเชิญสำหรับส่งทาง LINE (ไม่มีอีโมจิ) — แก้ได้ในกล่องข้อความก่อนคัดลอก */
export function invitationText(
  e: Pick<SeatEvent, 'name1' | 'name2' | 'event_date' | 'start_time' | 'venue_name'>,
  p: Pick<SeatParty, 'name' | 'nickname'>,
  link: string,
): string {
  const who = (p.nickname || p.name).trim()
  const when = `${formatThaiDayLong(e.event_date)}${e.start_time ? ` เวลา ${e.start_time} น.` : ''}`
  const where = e.venue_name ? ` ที่ ${e.venue_name}` : ''
  return `สวัสดีค่ะ คุณ${who} ขอเชิญร่วมงานแต่งงาน ${coupleTitle(e)} ${when}${where}. ดูโต๊ะ/ตอบรับได้ที่ ${link}`
}

/** แถวสวิตช์เปิด/ปิด (ทั้งแถวกดได้ สูง 44px) */
export function SwitchRow({
  label, hint, checked, onChange, disabled,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className="flex w-full min-h-[44px] items-center justify-between gap-3 text-left text-sm text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-xs text-gray-500">{hint}</span>}
      </span>
      <span aria-hidden="true" className={clsx('switch', checked && 'switch-on')}>
        <span className="switch-knob" />
      </span>
    </button>
  )
}
