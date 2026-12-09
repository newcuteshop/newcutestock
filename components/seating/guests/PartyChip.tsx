'use client'
// ===== ร้านผังงานแต่ง: ชิปชื่อแขก (หน้าจัดที่นั่ง) — แตะ = เลือก/เลิกเลือก · ลากได้ · × = เอาออกจากโต๊ะ =====
// 08/12/2569 สีชุดเดียวกับรายชื่อ (guestUx TONE): แถบซ้ายสีฝ่าย (เจ้าบ่าว ฟ้า · เจ้าสาว ชมพู · ทั้งสองฝ่าย เทา) + ข้อความฝ่าย
//            วงตอบรับ ✓ มา เขียว / ✕ ไม่มา แดง / ? ยังไม่ตอบ เหลือง (มีข้อความสำหรับโปรแกรมอ่านจอ) ; เลือกอยู่ = กรอบน้ำตาลหนา + ✓
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import clsx from 'clsx'
import { Check, HelpCircle, Loader2, X } from 'lucide-react'
import { ICON_XS } from '@/components/theme/icons'
import { RSVP_LABEL, type SeatParty, type SeatSide } from '@/lib/seating'
import { sizeText } from './partyBits'
import { SIDE_SHORT, TONE, rsvpTone } from './guestUx'

const SIDE_BAR: Readonly<Record<SeatSide, string>> = { groom: 'border-l-blue-500', bride: 'border-l-pink-500', both: 'border-l-gray-350' }
const RSVP_ICON = { yes: Check, no: X, pending: HelpCircle } as const

export interface DragBind {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void
  onContextMenu: (e: ReactMouseEvent<HTMLElement>) => void
  style: CSSProperties
}

function shortFlags(p: SeatParty): string[] {
  const out: string[] = []
  if (p.vip) out.push('VIP')
  if (p.no_pork) out.push('ไม่ทานหมู')
  if (p.vegetarian) out.push('มังสวิรัติ')
  if (p.allergy) out.push('แพ้อาหาร')
  if (p.high_chair > 0) out.push(`เก้าอี้เด็ก ${p.high_chair}`)
  if (p.wheelchair) out.push('วีลแชร์')
  return out
}

export default function PartyChip({
  p, selected, pending, onClick, drag, onRemove, groupColor, disabled, seatText, seatNote,
}: {
  p: SeatParty
  selected: boolean
  pending: boolean
  onClick: () => void
  drag?: DragBind
  onRemove?: () => void
  groupColor?: string
  disabled?: boolean
  /** เลขที่นั่ง ("5–8") — fix-14 */
  seatText?: string
  /** ยังไม่เลือกที่นั่ง / เลือกไว้เกิน */
  seatNote?: { text: string; tone: 'muted' | 'warn' } | null
}) {
  const flags = shortFlags(p)
  const tone = rsvpTone(p.rsvp)
  const RIcon = RSVP_ICON[tone === 'yes' ? 'yes' : tone === 'no' ? 'no' : 'pending']
  return (
    <div
      className={clsx(
        'flex min-h-[44px] items-stretch rounded-lg border border-l-4 bg-white text-sm',
        selected ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-gray-300',
        SIDE_BAR[p.side],
        pending && 'opacity-60',
      )}
    >
      <button
        type="button"
        aria-pressed={selected}
        disabled={disabled}
        onClick={onClick}
        {...(drag && !disabled ? { onPointerDown: drag.onPointerDown, onContextMenu: drag.onContextMenu } : {})}
        style={drag?.style}
        className="flex min-w-0 flex-1 cursor-grab select-none items-center gap-2 px-2.5 py-1.5 text-left active:cursor-grabbing disabled:cursor-not-allowed"
      >
        {groupColor && <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: groupColor }} />}
        {selected && <Check {...ICON_XS} className="shrink-0 text-brand-700" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-gray-900">{p.nickname ? `${p.name} (${p.nickname})` : p.name}</span>
          <span className="block truncate text-xs text-gray-600">
            {sizeText(p)} คน · {SIDE_SHORT[p.side]}{seatText ? ` · ที่นั่ง ${seatText}` : ''}{flags.length > 0 ? ` · ${flags.join(' · ')}` : ''}
          </span>
          {seatNote && (
            <span className={clsx('block truncate text-xs', seatNote.tone === 'warn' ? 'font-semibold text-amber-800' : 'text-gray-500')}>{seatNote.text}</span>
          )}
        </span>
        <span className={clsx('inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border', TONE[tone].chip)} title={RSVP_LABEL[p.rsvp]}>
          <RIcon size={13} strokeWidth={2.6} aria-hidden="true" />
          <span className="sr-only">{RSVP_LABEL[p.rsvp]}</span>
        </span>
        {pending && <Loader2 {...ICON_XS} className="shrink-0 animate-spin text-gray-500" />}
        {pending && <span className="sr-only">กำลังย้าย</span>}
      </button>
      {onRemove && (
        <button type="button" className="btn-icon btn-icon-plain shrink-0" aria-label={`เอา ${p.name} ออกจากโต๊ะ`} onClick={onRemove} disabled={pending || disabled}>
          <X {...ICON_XS} />
        </button>
      )}
    </div>
  )
}
