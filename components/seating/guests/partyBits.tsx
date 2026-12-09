'use client'
// ===== ร้านผังงานแต่ง (แท็บแขก): ชิ้นเล็กที่ใช้ซ้ำ — ป้ายตอบรับ/ป้ายอาหาร/จำนวนคน/จุดสีกลุ่ม/สีความเต็มของโต๊ะ =====
// ทุกป้ายมีข้อความเสมอ (ไม่ใช้สีอย่างเดียว)
// 08/12/2569 สีสถานะชุดเดียวทั้งแท็บ (guestUx.ts TONE): ตอบรับ เขียว✓/แดง✕/อำพัน? · เช็คอิน ฟ้าอมเขียว · รอตรวจ ม่วง · ชื่อซ้ำ ส้ม
import clsx from 'clsx'
import { AlertTriangle, Check, CheckCircle2, HelpCircle, Eye, X } from 'lucide-react'
import { formatThaiDayLong, formatThaiTime } from '@/lib/format'
import {
  FILL_STATE_LABEL, RSVP_LABEL, SIDE_LABEL, coupleTitle, fillText, tableCode, tablesOf,
  type LayoutDoc, type SeatEvent, type SeatFillState, type SeatGroup, type SeatParty, type SeatTableFill,
} from '@/lib/seating'
import { seatSearchWords } from '@/lib/seatingSearch'
import { STATE_STYLE } from '@/lib/seatingTheme'
import { SIDE_SHORT, TONE, peopleCounts, prioTone, rsvpTone, sideTone } from './guestUx'

/** จำนวนคนที่รู้ล่าสุด (มาจริง > ตอบรับ > เชิญ) → [ผู้ใหญ่, เด็ก] — กติกาเดียวกับ partyNeed */
export function partyCounts(p: SeatParty): [number, number] {
  return peopleCounts(p)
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

/** สีความเต็มของโต๊ะ = สีเดียวกับโต๊ะในผัง (STATE_STYLE: ว่าง เขียว · ใกล้เต็ม เหลือง · เต็ม แดง ตัวขาว · เกิน แดงเข้ม ตัวขาว — 09/12/2569) */
export function fillStyle(state: SeatFillState): { backgroundColor: string; borderColor: string; color: string } {
  const st = STATE_STYLE[state]
  return { backgroundColor: st.fill, borderColor: st.rim, color: st.ink }
}

/** ป้ายความเต็มของโต๊ะ: "8/10 · ว่าง" (จุดสี + ข้อความเสมอ) */
export function FillChip({ fill, className }: { fill: SeatTableFill | undefined; className?: string }) {
  if (!fill) return null
  const label = fill.state === 'free' || fill.state === 'near' ? ` · ${FILL_STATE_LABEL[fill.state]}` : ''
  return (
    <span className={clsx('chip !font-semibold', className)} style={fillStyle(fill.state)}>
      <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: STATE_STYLE[fill.state].rim }} />
      {fillText(fill)}{label}
    </span>
  )
}

const RSVP_ICON = { yes: Check, no: X, pending: HelpCircle } as const

/** ป้ายตอบรับ: มา ✓ เขียว · ไม่มา ✕ แดง · ยังไม่ตอบ/ยังไม่แน่ใจ ? อำพัน */
export function RsvpChip({ p }: { p: Pick<SeatParty, 'rsvp'> }) {
  const tone = rsvpTone(p.rsvp)
  const Icon = RSVP_ICON[tone as keyof typeof RSVP_ICON]
  return (
    <span className={clsx('chip', TONE[tone].chip)}>
      <Icon size={13} strokeWidth={2.6} aria-hidden="true" className="-ml-0.5 shrink-0" />
      {RSVP_LABEL[p.rsvp]}
    </span>
  )
}

/** ฝ่าย: จุดสี + ชื่อฝ่ายสีเดียวกัน (เจ้าบ่าว น้ำเงิน · เจ้าสาว ชมพู · ทั้งสองฝ่าย เทา) */
export function SideTag({ side, full = false }: { side: SeatParty['side']; full?: boolean }) {
  const tone = TONE[sideTone(side)]
  return (
    <span className={clsx('inline-flex min-w-0 items-center gap-1.5 font-medium', tone.text)}>
      <span aria-hidden="true" className={clsx('inline-block h-2.5 w-2.5 shrink-0 rounded-full', tone.dot)} />
      <span className="truncate">{full ? SIDE_LABEL[side] : SIDE_SHORT[side]}</span>
    </span>
  )
}

/** ป้ายความสำคัญ (จากหมายเหตุ "ความสำคัญ A") — A ทึบเข้ม · B อ่อน · C ขาว ; มีคำว่า "สำคัญ" ให้โปรแกรมอ่านจอ */
export function PriorityBadge({ prio }: { prio: string | null | undefined }) {
  if (!prio) return null
  return (
    <span className={clsx('inline-flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded-md border px-1 text-xs font-bold', TONE[prioTone(prio)].chip)}
      title={`ความสำคัญ ${prio}`}>
      <span className="sr-only">ความสำคัญ </span>{prio}
    </span>
  )
}

/** ป้ายความต้องการ (VIP / ไม่ทานหมู / มังสวิรัติ / แพ้ / เก้าอี้เด็ก / วีลแชร์ / รอตรวจ) */
// dup = จำนวนรายการที่ชื่อตรงกันทุกตัวอักษร (ป้าย "ชื่อซ้ำ" สีแดงอยู่หน้าสุด)
export function FlagChips({ p, compact = false, dup }: { p: SeatParty; compact?: boolean; dup?: number }) {
  const flags: { key: string; text: string; cls?: string }[] = []
  if (dup && dup > 1) flags.push({ key: 'dup', text: `ชื่อซ้ำ ${dup} รายการ`, cls: TONE.dup.chip })
  if (p.needs_review) flags.push({ key: 'review', text: 'รอตรวจ', cls: TONE.review.chip })
  if (p.vip) flags.push({ key: 'vip', text: 'VIP', cls: TONE.vip.chip })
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
          {f.key === 'dup' && <AlertTriangle size={13} strokeWidth={2.4} aria-hidden="true" className="-ml-0.5 shrink-0" />}
          {f.key === 'review' && <Eye size={13} strokeWidth={2.4} aria-hidden="true" className="-ml-0.5 shrink-0" />}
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
      <span className="min-w-0 truncate leading-5">{group.name}</span>
    </span>
  )
}

export function SideText({ side }: { side: SeatParty['side'] }) {
  return <span>{SIDE_LABEL[side]}</span>
}

export function CheckinTick({ p }: { p: SeatParty }) {
  if (!p.checked_in_at) return null
  return (
    <span className={clsx('chip', TONE.checked.chip)}>
      <CheckCircle2 size={13} strokeWidth={2.4} aria-hidden="true" className="-ml-0.5 shrink-0" />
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
