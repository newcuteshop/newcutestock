'use client'
// ===== ร้านผังงานแต่ง (แท็บแขก): หน้าต่างเลือกโต๊ะแบบเร็ว — 08/12/2569 บอส "การจัดแขกลงโต๊ะต้องง่ายและสะดวก" =====
// เปิดจากปุ่มโต๊ะในแถว (1 รายชื่อ) หรือแถบล่าง "ย้ายไปโต๊ะ…" (หลายรายชื่อ) — แตะโต๊ะครั้งเดียว = จัดทันที (ย้อนกลับได้ที่โทสต์)
// - พิมพ์รหัส/ชื่อโต๊ะเพื่อกรอง (Enter = โต๊ะแรกที่ตรง) ; โต๊ะแบ่งตามโซน สีโซนเดียวกับเก้าอี้ในผัง
// - ทุกโต๊ะมี "ใช้/ทั้งหมด" + แถบความเต็มสีเดียวกับผัง (ว่าง เขียว · ใกล้เต็ม อำพัน · เต็ม แดง · เกิน แดงเข้ม) — สี/ตัวเลขนับทุกคนที่นั่งอยู่ตอนนี้ ; "ว่าง/ขาด" ไม่นับคนที่กำลังย้าย (09/12/2569)
// - "แนะนำ" ด้านบน (guestUx.suggestTables): ตามไฟล์ > กลุ่มเดียวกัน > ฝ่ายเดียวกัน > ความสำคัญเดียวกัน > เติมโต๊ะให้เต็มพอดี > โต๊ะว่าง
// - รายชื่อที่อยู่ในกลุ่ม → เลือก "ทั้งกลุ่ม (N คน)" ได้ (คนในกลุ่มที่ยังไม่มีโต๊ะ)
// - โต๊ะที่นั่งไม่พอยังแตะได้ → ระบบถามก่อนจัดเกิน (OverCapacityDialog เดิม) ; โต๊ะมีเลขที่นั่ง = ระบบเลือกเก้าอี้ติดกันให้ (เลือกเองได้ทีหลัง)
// 09/12/2569 บอส: "ตอนกดเลือกโต๊ะให้เด้งเป็นป็อปอัพผัง 3D ขึ้นมาครับ แล้วกดเลือกตามที่นั่งได้เลย แล้วก็แสดงด้วยว่าที่นั่งนั้นมีชื่อใครแล้วบ้าง"
// - เปิดมาเป็นผัง 3 มิติ (TablePick3d → map3d/PickViewer) ; ปุ่ม "ผัง 3D / รายการ" สลับได้ จำไว้ในเครื่อง ; ใช้ผังไม่ได้ = รายการเดิมเงียบๆ (ไม่มีปุ่ม)
//   แบบ "รายการ" ทำงานเหมือนเดิมทุกอย่าง
// - ในผัง: สีโต๊ะ = ความเต็มชุดเดียวกับรายการ (คนที่นั่งอยู่ตอนนี้ ตรงกับเก้าอี้ที่ระบาย) · เก้าอี้สีเข้ม = มีคนแล้ว · ป้าย "เลข ชื่อ" (โต๊ะที่เลือกเห็นเสมอ / โต๊ะอื่นเมื่อซูมใกล้)
//   · แตะเก้าอี้ว่าง (โต๊ะมีเลขที่นั่ง) = จัดลงโต๊ะนั้นทันที เริ่มที่เก้าอี้ที่แตะ (withChairsFrom — กลุ่ม N คนได้เก้าอี้ติดกัน N ตัว ไม่ทับใคร)
//   · แตะเก้าอี้ที่มีคนแล้ว = การ์ดบอกเลขที่นั่ง + ชื่อ (ไม่ย้ายใคร) · แตะโต๊ะ = กล้องไปที่โต๊ะ + การ์ด "ใครนั่งที่ไหน" + ปุ่มจัดแบบเลือกที่นั่งให้อัตโนมัติ
//   · โต๊ะไม่มีเลขที่นั่ง: แตะเก้าอี้ = จัดลงโต๊ะ (แบบเดิม) · โต๊ะแนะนำ / พิมพ์รหัส+Enter = กล้องไปที่โต๊ะนั้น (ยังไม่จัด)
//   · งานล็อก (เก็บถาวร/ลบข้อมูลส่วนตัว) = ดูอย่างเดียว ; ทุกการจัดผ่าน onPick → GuestsTab.runAssign (โทสต์ย้อนกลับ + ถามก่อนจัดเกินเหมือนเดิม)
// 09/12/2569 บอส: "ขยายป็อปอัพนี้ให้เกือบเต็มจอเลยครับ สามารถกดเข้าไปที่โต๊ะนั้น แล้วเอาคนออกจากโต๊ะนั้นได้
//   และสามารถเอาคนที่กดอยู่เข้าไปแทนได้ตามต้องการ"
// - หน้าต่างเกือบเต็มจอ (DialogShell full) ; ผังสูงเต็มที่เหลือ (TablePick3d fill) ; จอกว้าง ≥1024px = การ์ดโต๊ะอยู่แผงขวาข้างผัง (ไม่ทับผัง)
// - การ์ดโต๊ะ: "คนที่โต๊ะนี้" ทุกรายชื่อ + ปุ่ม "เอาออก" (หน้าต่างยังเปิดอยู่ จัดต่อได้) / "ให้ <คนที่กำลังจัด> นั่งแทน"
//   (เอาคนนั้นออก + จัดคนที่กำลังจัดลงเก้าอี้ของเขา ส่งครั้งเดียว — GuestsTab.runReplace) ; แตะเก้าอี้ที่มีคน = ปุ่มเดียวกัน
// 09/12/2569 บอส: "บาร์ค้นหาตรงนี้เปลี่ยนเป็นค้นหาชื่อแขกที่นั่งอยู่ดีกว่าครับ"
// - ช่องค้นหา = ชื่อแขกที่นั่งโต๊ะแล้ว (searchSeated — ตัวค้นเดียวกับแท็บจัดการแขก สะกดวรรณยุกต์ผิดก็เจอ) ; รหัส/ชื่อโต๊ะยังพิมพ์ได้ (ต่อท้าย)
// - ผัง: แถวผลค้น "พบ N รายชื่อ · ชื่อสั้น · โต๊ะ X · ที่นั่ง N" แตะ/Enter = กล้องไปที่โต๊ะ + การ์ดโต๊ะ (ยังไม่จัด)
//   ป้ายชื่อที่ตรงบนเก้าอี้ + แถวในการ์ด = พื้นเหลือง ; เจอไม่เกิน 5 คน = ป้ายขึ้นโดยไม่ต้องซูม (นอกอาคารที่หลังคาปิด) — เกินนั้นเห็นเมื่อซูมเหมือนป้ายอื่น
// - รายการ: ค้นชื่อ = ไม่ซ่อนโต๊ะ (กฎค้นหาแบบ Google Sheets ของบอส) โต๊ะที่มีชื่อตรง = ขอบ + บรรทัด "พบ: ชื่อ" สีเหลือง + เลื่อนไปโต๊ะแรกที่เจอ
//   ค้นรหัสโต๊ะ (ไม่มีชื่อตรง) = กรองโต๊ะแบบเดิม ; Enter จัดทันทีเฉพาะพิมพ์รหัสโต๊ะตรงตัว (ค้นชื่อ + Enter = แค่เลื่อนไปโต๊ะนั้น ไม่จัด)
// - แถบแจ้งโทสต์อยู่ใต้หน้าต่างนี้ → ผลล่าสุด + "ย้อนกลับ" แสดงในแถบล่างของหน้าต่างเอง (เฉพาะที่ทำตอนหน้าต่างเปิดอยู่)
// 09/12/2569 บอส: "ทำให้ย้ายแขกแต่ละคนไปที่โต๊ะอื่นได้ โดยการคลิกโต๊ะที่ต้องการได้เลย" + "ยกเลิกปุ่ม ให้ชื่อแขกนั่งแทน แล้วเปลี่ยนเป็นปุ่มย้ายโต๊ะ"
// - การ์ดโต๊ะ: ทุกรายชื่อมี "เอาออก" + "ย้ายโต๊ะ" (ปุ่ม "ให้ … นั่งแทน" เอาออกแล้ว)
// - กด "ย้ายโต๊ะ" = หน้าต่างนี้เปลี่ยนไปย้ายคนนั้น (moveOne) → แตะโต๊ะ = ย้ายทันที (เลือกที่นั่งให้อัตโนมัติ) · แตะเก้าอี้ว่าง = ย้ายลงที่นั่งนั้น
//   ย้ายแล้ว (หรือกด "ยกเลิกการย้าย") = กลับไปจัดรายชื่อเดิมต่อ หน้าต่างไม่ปิด ; ย้อนกลับได้ที่แถบล่าง ; โต๊ะเกิน = ถามก่อนเหมือนเดิม
// 10/12/2569 บอส: แท็บ "ผัง" ของงาน "แก้ไขผังไม่ได้ เพิ่มลบวัตถุไม่ได้ แต่จะใช้เป็นสำหรับดูรายชื่อแขกรวมตามโต๊ะได้ แบบ 3D เหมือนตอนเพิ่มแขกเข้าโต๊ะ"
//   + "ผังที่อยู่เมนูงานทั้งหมด จะไว้ใช้ดูภาพรวมงานทั้งหมดที่มีรายชื่อแขก แล้วกดเข้าไปตามโต๊ะก็สามารถย้าย หรือเพิ่มแขกเข้าโต๊ะได้เลย"
// - browse = แสดงในหน้า (ไม่ใช่หน้าต่าง) ไม่มีใครถูกเลือกไว้ (ids []) · ไม่มีโต๊ะแนะนำ — LayoutTab
//   แตะโต๊ะ = รายชื่อทุกคน + เลขที่นั่ง + ปุ่มเอาออก/ย้ายโต๊ะ (ย้าย = แตะโต๊ะ/เก้าอี้ว่างปลายทาง เหมือนหน้าต่างเลือกโต๊ะ)
//   ปุ่ม "เพิ่มแขกเข้าโต๊ะนี้" (การ์ดโต๊ะ / แตะโต๊ะในแบบรายการ) = onAdd → ผู้เรียกเปิดหน้าต่างเลือกแขก (TableGuestsDialog)
//   บอส: "เพิ่มรายงานเป็นการ์ดไข่ปลาเล็กๆเป็นแนวนอน เช่น โต๊ะ3คนมี4โต๊ะ โต๊ะ4คนมี10โต๊ะ แล้วกดไปก็จะบอกตำแหน่งพิกัดโต๊ะเหล่านี้
//   ว่าอยู่ตรงไหนโดยทำเป็นสี่เหลี่ยมรอบโต๊ะใน 3D" → การ์ดเรียงตามจำนวนคน (ที่นั่งที่ใช้ — เลขเดียวกับสี/การ์ดโต๊ะ) ;
//   แตะ = กรอบส้มรอบโต๊ะเหล่านั้น + กล้องให้เห็นครบ + รายการรหัสโต๊ะ (แตะรหัส = ไปที่โต๊ะ) ; แตะซ้ำ = ซ่อนกรอบ
// 10/12/2569 บอส: "เพิ่มปุ่มรวมโต๊ะด้วย โดยคลิกที่โต๊ะที่จะรวม การรวมโต๊ะได้ต้องเป็นโต๊ะรูปทรงเดียวกัน ส่วนหมายเลขโต๊ะก็จะขึ้นว่า c22,c23
//   แล้วสามารถกดแยกโต๊ะได้อีกครั้ง" (supabase-fix-20) — browse เท่านั้น:
//   การ์ดโต๊ะ "รวมโต๊ะ" = โหมดรวม (แถบบอก + กรอบส้มรอบกลุ่ม) → แตะโต๊ะทรงเดียวกัน = รวม (แตะต่อได้หลายโต๊ะ) → "เสร็จ"
//   โต๊ะที่รวมแล้ว: หัวการ์ด "โต๊ะ C22,C23" + ปุ่มเลือกดูแต่ละโต๊ะในกลุ่ม (แขก/เลขที่นั่งยังแยกตามโต๊ะจริง) + "แยกโต๊ะ"
//   การ์ดจำนวนคน: กลุ่มที่รวม = 1 โต๊ะ (คนรวมทั้งกลุ่ม) ; ป้ายในผัง 3D = "C22,C23" ป้ายเดียวกลางกลุ่ม
import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Armchair, Box, Check, CircleDashed, Combine, List, Lock, MousePointerClick, MoveRight, Search, Sparkles, Split, Undo2, UserCheck, UserMinus, UserPlus, X } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { compareTableCodes, mergeGroups, partyNeed, type SeatParty } from '@/lib/seating'
import { mergeTables, SHAPE_TH } from '@/lib/seatingMerge'
import { chairsInLabelOrder, chairsText, seatLabel, spareChairs } from '@/lib/seatingChairs'
import { fileTableCodes } from '@/lib/seatingFileCode'
import { searchSeated, seatQueryKey } from '@/lib/seatingSearch'
import { FILL_STATES, STATE_STYLE } from '@/lib/seatingTheme'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import type { PickTableMark, PickTarget } from '@/components/seating/map3d/types'
import type { ActionToastValue } from './ActionToast'
import { distinctShortNames } from './ChairPickerDialog'
import { partyChairs, tableItemOf, tableSeatExtras, tableSeatMarks, unseatedAt } from './chairMoves'
import {
  commonValue, countText, fillKey, fillPct, filterTables, groupMoveIds, peopleOf, suggestTables, tableOccupancy,
  zoneGroups, zoneTitle, type Suggestion,
} from './guestUx'
import { partyLabel, partyWords } from './partyBits'
import TablePick3d, { pick3dAvailable, savedPickView, savePickView, type PickView } from './TablePick3d'
import type { TableInfo, TableInfoSet } from './TableButton'
import CountUp from '@/components/motion/CountUp'

/** สีเดียวกับในผัง: PICK_COLOR (โต๊ะที่เลือก) / PICK_TAKEN (เก้าอี้มีคน) ของ lib/seatingMap3d.ts — ไม่ import ไฟล์ฉากทั้งไฟล์มาที่นี่ (ชุดทดสอบเทียบให้) */
export const PICK_COLOR_UI = '#1D4ED8'
export const PICK_TAKEN_UI = '#3F3F46'
/** 09/12/2569 ชื่อแขกที่ตรงคำค้น: พื้นเหลือง / ขอบ / ตัวอักษร — สีเดียวกับป้าย pk.hit ในผัง */
export const HIT_BG_UI = '#FEF08A'
/** 10/12/2569 กรอบโต๊ะตามการ์ดจำนวนคน — สีเดียวกับ PICK_BOX_COLOR (lib/seatingMap3d) */
export const BOX_COLOR_UI = '#EA580C'
export const HIT_RIM_UI = '#A16207'
export const HIT_INK_UI = '#422006'
const HIT_STYLE = { backgroundColor: HIT_BG_UI, borderColor: HIT_RIM_UI, color: HIT_INK_UI } as const

type SeatsAt = { list: SeatParty[]; chairs: Map<string, SeatParty> }
/** 10/12/2569 กลุ่มโต๊ะที่รวมกัน (fix-20): รหัสรวม + id โต๊ะในกลุ่ม */
export type MergeInfo = { code: string; ids: readonly string[] }
/** การ์ดโต๊ะของกลุ่มที่รวม: รหัสรวม + แต่ละโต๊ะ (คนที่นั่ง/ที่นั่ง) + รวมทั้งกลุ่ม */
export type CardGroup = { code: string; members: readonly { id: string; code: string; seated: number; seats: number }[]; seated: number; seats: number }

/** จอกว้างพอวางแผงโต๊ะข้างผัง (≥1024px) — ค่าแรกอ่านทันที ผังไม่ต้องสร้างใหม่ตอนเปิด */
const WIDE_MQ = '(min-width: 1024px)'
function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(WIDE_MQ).matches)
  useEffect(() => {
    const mq = window.matchMedia?.(WIDE_MQ)
    if (!mq) return
    const on = (): void => setWide(mq.matches)
    on()
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return wide
}

export default function TablePicker({
  ids, prio, info, onPick, onRemove, notice, onClose, locked, browse = false, onAdd, onAddChair, onMerge, onSplit,
}: {
  /** รายชื่อที่กำลังจัด (1 = จากแถว · หลายรายการ = เลือกไว้) */
  ids: readonly string[]
  prio: ReadonlyMap<string, string>
  info: TableInfoSet
  /** startChair (ผัง 3 มิติ) = แตะเก้าอี้ว่างตัวนี้ → เก้าอี้ติดกันเริ่มที่ตัวนี้ ; keepOpen = ย้ายคนจากการ์ดโต๊ะ (หน้าต่างยังเปิด) */
  onPick: (ids: string[], tableId: string | null, startChair?: string, keepOpen?: boolean) => void
  /** เอารายชื่อนี้ออกจากโต๊ะ — หน้าต่างยังเปิดอยู่ */
  onRemove: (partyId: string) => void
  /** ผลล่าสุด (โทสต์ของแท็บ) — แสดงในหน้าต่างนี้เมื่อเกิดหลังเปิดหน้าต่าง */
  notice: ActionToastValue | null
  onClose: () => void
  locked: boolean
  /** 10/12/2569 แท็บผังของงาน: แสดงในหน้า (ส่ง ids []) — ดูรายชื่อแขกตามโต๊ะ + เอาออก/ย้ายโต๊ะ/เพิ่มแขก */
  browse?: boolean
  /** browse: "เพิ่มแขกเข้าโต๊ะนี้" */
  onAdd?: (tableId: string) => void
  /**
   * 10/12/2569 browse — บอส: "โต๊ะต้องทำให้จัดแขกนั่งตามตำแหน่งได้ โดยการกดตามเก้าอี้ได้เลย"
   *   แตะเก้าอี้ว่าง (ผัง 3 มิติ หรือช่อง "ว่าง" ในการ์ดโต๊ะ) = เลือกแขกนั่งเก้าอี้ตัวนั้น ; เก้าอี้มีคน = ดูว่าใครนั่ง (เหมือนเดิม)
   */
  onAddChair?: (tableId: string, chair: string) => void
  /** 10/12/2569 browse: รวมโต๊ะ addId เข้ากลุ่มของ baseId (บันทึกผัง)
   *  ok = รวมแล้ว · fail = ไม่ได้รวม · stop = ฐานข้อมูลยังไม่รองรับ/ตรวจไม่ได้ (ออกจากโหมดรวม) · busy = ครั้งก่อนยังไม่เสร็จ */
  onMerge?: (baseId: string, addId: string) => Promise<'ok' | 'fail' | 'stop' | 'busy'>
  /** 10/12/2569 browse: แยกทั้งกลุ่มของโต๊ะนี้ */
  onSplit?: (tableId: string) => void
}) {
  const { event, parties, partiesById, fills, groups } = useSeatEvent()
  const kts = event?.kids_take_seat ?? true
  const [scope, setScope] = useState<'one' | 'group'>('one')
  const [query, setQuery] = useState('')
  // ผัง 3 มิติ: ใช้ได้ไหม (นอกเบราว์เซอร์/ไม่รองรับ/พังแล้ว = ไม่ได้ → รายการ) + แบบที่เลือกไว้ล่าสุด
  const [can3d, setCan3d] = useState(() => pick3dAvailable())
  const [view, setViewState] = useState<PickView>(() => (can3d ? savedPickView() : 'list'))
  const mode: PickView = can3d && event ? view : 'list'
  const [sel, setSel] = useState<PickTarget | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [fly, setFly] = useState(0)
  const wide = useWide()
  // 10/12/2569 รวมโต๊ะ (fix-20): id โต๊ะ → กลุ่มที่รวม (รหัสรวม + โต๊ะในกลุ่ม)
  const layoutItems = event?.layout.items
  const mergeOf = useMemo(() => {
    const m = new Map<string, MergeInfo>()
    if (!layoutItems) return m
    for (const list of Array.from(mergeGroups(layoutItems).values())) {
      const g: MergeInfo = { code: list[0].merge?.code ?? '', ids: list.map(t => t.id) }
      for (const t of list) m.set(t.id, g)
    }
    return m
  }, [layoutItems])
  // โหมดรวมโต๊ะ: โต๊ะหลักที่กด "รวมโต๊ะ" (null = ไม่ได้รวม) + ข้อความเมื่อแตะโต๊ะที่รวมไม่ได้
  const [mergeBase, setMergeBase] = useState<string | null>(null)
  const [mergeMsg, setMergeMsg] = useState<string | null>(null)
  const mergeBusy = useRef(false)
  // 10/12/2569 แท็บผังภาพรวมงาน: การ์ดจำนวนคน → กรอบส้มรอบโต๊ะ (boxN = จำนวนคนที่เลือก ; boxFly เพิ่ม = กล้องให้เห็นครบ)
  const sizeGroups = useMemo(() => (browse ? tableSizeGroups(info.list, fills, mergeOf) : []), [browse, info.list, fills, mergeOf])
  const [boxN, setBoxN] = useState<number | null>(null)
  const [boxFly, setBoxFly] = useState(0)
  const boxGroup = boxN === null ? null : sizeGroups.find(g => g.n === boxN) ?? null
  // 10/12/2569 การ์ดสรุปที่นั่ง (ทั้งหมด / ว่าง / มีแขกแล้ว) — ตัวเลขชุดเดียวกับสีโต๊ะในผัง
  const totals = useMemo(() => (browse ? seatTotals(info.list, fills) : null), [browse, info.list, fills])
  // โหมดรวมโต๊ะ = กรอบส้มรอบกลุ่มที่กำลังรวม (แทนกรอบของการ์ดจำนวนคน)
  const boxIds = mergeBase ? mergeOf.get(mergeBase)?.ids ?? [mergeBase] : boxGroup ? boxGroup.tables.flatMap(t => t.ids ?? [t.id]) : undefined
  useEffect(() => {
    if (mergeBase && !info.byId.has(mergeBase)) setMergeBase(null)
  }, [mergeBase, info.byId])
  // ผลล่าสุดที่ทำตอนหน้าต่างเปิด — ค้างไว้จนทำอย่างอื่น/ปิดหน้าต่าง (โทสต์ของแท็บหายเองใน 8 วินาที แต่ในหน้าต่างนี้ยังย้อนกลับได้)
  const [openKey] = useState(() => notice?.key ?? 0)
  const [shownNotice, setShownNotice] = useState<ActionToastValue | null>(null)
  useEffect(() => {
    if (notice && notice.key > openKey) setShownNotice(notice)
  }, [notice, openKey])
  // 09/12/2569 ปุ่ม "ย้ายโต๊ะ" ในการ์ดโต๊ะ: ย้ายคนนี้แทนรายชื่อที่เปิดหน้าต่างมา (ย้ายเสร็จ/ยกเลิก = กลับไปจัดรายชื่อเดิม)
  const [moveOne, setMoveOne] = useState<string | null>(null)
  const moveP = moveOne ? partiesById.get(moveOne) ?? null : null
  const base = useMemo(
    () => (moveP ? [moveP] : ids.map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p)),
    [moveP, ids, partiesById],
  )
  const single = base.length === 1 ? base[0] : null
  const groupIds = useMemo(() => (single?.group_id ? groupMoveIds(single, parties) : []), [single, parties])
  const canGroup = groupIds.length > 1
  const groupName = single?.group_id ? groups.find(g => g.id === single.group_id)?.name ?? '' : ''

  const moving = useMemo(
    () => (!moveP && scope === 'group' && canGroup ? groupIds.map(id => partiesById.get(id)).filter((p): p is SeatParty => !!p) : base),
    [moveP, scope, canGroup, groupIds, partiesById, base],
  )
  const groupPeople = useMemo(
    () => groupIds.reduce((s, id) => { const p = partiesById.get(id); return s + (p ? peopleOf(p) : 0) }, 0),
    [groupIds, partiesById],
  )

  const calc = useMemo(() => {
    const movingSet = new Set(moving.map(p => p.id))
    const need = moving.reduce((s, p) => s + partyNeed(p, kts), 0)
    const people = moving.reduce((s, p) => s + peopleOf(p), 0)
    const movingAt = new Map<string, number>()
    for (const p of moving) if (p.table_id) movingAt.set(p.table_id, (movingAt.get(p.table_id) ?? 0) + partyNeed(p, kts))
    const fillEx = new Map<string, number>()
    for (const t of info.list) fillEx.set(t.id, Math.max(0, (fills.get(t.id)?.fill ?? 0) - (movingAt.get(t.id) ?? 0)))
    const current = new Set(moving.map(p => p.table_id).filter((x): x is string => !!x))
    const occ = tableOccupancy(parties, id => { const p = partiesById.get(id); return p ? partyNeed(p, kts) : 0 }, movingSet, prio)
    const fileCodes = Array.from(new Set(moving.flatMap(p => fileTableCodes(p.note))))
    const side = commonValue(moving.map(p => p.side))
    const suggestions = suggestTables({
      tables: info.list.map(t => ({ id: t.id, code: t.code, seats: t.seats, fill: fillEx.get(t.id) ?? 0, order: t.order, role: t.role })),
      occ,
      need,
      side: side === 'both' ? null : side,
      groupIds: Array.from(new Set(moving.map(p => p.group_id).filter((g): g is string => !!g))),
      prio: commonValue(moving.map(p => prio.get(p.id) ?? null)),
      fileCodes,
      exclude: current,
    })
    return { need, people, fillEx, current, suggestions, seated: moving.some(p => !!p.table_id) }
  }, [moving, kts, info.list, fills, parties, partiesById, prio])

  const q = query.trim()
  // 09/12/2569 ค้นชื่อแขกที่นั่งโต๊ะในผังแล้ว (ยังใช้ที่นั่ง — คนตอบไม่มา/รอตรวจไม่มีเก้าอี้ในผัง จึงไม่นับ)
  const words = useMemo(() => new Map(parties.map(p => [p.id, partyWords(p)])), [parties])
  const guestHits = useMemo(
    () => searchSeated(parties, p => words.get(p.id) ?? [], q, id => info.byId.has(id), p => partyNeed(p, kts) > 0),
    [parties, words, q, info.byId, kts],
  )
  // ตรวจทาน: Set ใหม่ทุกตัวอักษร = ผังลบ/สร้างป้ายทุกป้ายใหม่ทุกครั้งที่พิมพ์ (มือถือหน่วง) → ผูกกับรายชื่อ id ที่ตรง (เปลี่ยนเมื่อคนที่ตรงเปลี่ยนเท่านั้น)
  const hitKey = useMemo(() => guestHits.map(p => p.id).sort().join('|'), [guestHits])
  const hitIds = useMemo(() => new Set(hitKey ? hitKey.split('|') : []), [hitKey])
  // ชื่อสั้นของคนที่ตรง = ชื่อเดียวกับป้ายบนเก้าอี้ (distinctShortNames ต่อโต๊ะ — ชื่อเล่นซ้ำในโต๊ะเดียวกันได้ชื่อที่ต่างกัน)
  const hitShort = useMemo(() => {
    const m = new Map<string, string>()
    const tids = new Set(guestHits.map(p => p.table_id).filter((x): x is string => !!x))
    tids.forEach(tid => {
      const names = distinctShortNames(parties.filter(p => p.table_id === tid))
      for (const p of guestHits) if (p.table_id === tid) m.set(p.id, names.get(p.id) ?? p.name)
    })
    return m
  }, [guestHits, parties])
  // คำค้นสั้นเกิน = ยังไม่ได้ค้นชื่อ (บอกให้พิมพ์ต่อ แทน "ไม่พบ")
  const shortQ = q !== '' && seatQueryKey(q).length < 2
  const noneText = shortQ ? 'พิมพ์ชื่ออย่างน้อย 2 ตัวอักษร' : `ไม่พบแขกที่นั่งโต๊ะแล้ว หรือรหัสโต๊ะ "${q}"`
  // รหัส/ชื่อโต๊ะที่ตรง (แบบเดิม) — ต่อท้ายผลชื่อแขก
  const codeMatches = useMemo(() => (q ? filterTables(info.list, q) : []), [info.list, q])
  // รายการ: ค้นชื่อเจอ = ทุกโต๊ะ (ไม่ซ่อนโต๊ะข้างๆ — กฎค้นหาแบบ Google Sheets) ; ค้นรหัสโต๊ะ = กรองแบบเดิม ; ไม่ได้ค้น = ทุกโต๊ะ
  const matches = useMemo(
    () => (q && guestHits.length === 0 ? codeMatches : filterTables(info.list, '')),
    [q, guestHits.length, codeMatches, info.list],
  )
  // รายการ: ชื่อที่ตรงในแต่ละโต๊ะ (บรรทัด "พบ: …")
  const hitNamesAt = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const p of guestHits) {
      if (!p.table_id) continue
      const l = m.get(p.table_id)
      const n = hitShort.get(p.id) ?? p.name
      if (l) l.push(n); else m.set(p.table_id, [n])
    }
    return m
  }, [guestHits, hitShort])
  // รายการ: เลื่อนไปโต๊ะแรกที่มีชื่อตรง (แบบ "ค้นหา" ของ Google Sheets) — เมื่อโต๊ะแรกที่เจอเปลี่ยน
  const firstHitTable = guestHits[0]?.table_id ?? null
  const listRef = useRef<HTMLDivElement | null>(null)
  function scrollToTile(id: string | null): void {
    if (!id) return
    const el = listRef.current?.querySelector<HTMLElement>(`[data-pick-tile="${id}"]`)
    el?.scrollIntoView?.({ block: 'nearest' })
  }
  const zones = useMemo(() => zoneGroups(matches), [matches])
  useEffect(() => {
    if (mode === 'list') scrollToTile(firstHitTable)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- เลื่อนเฉพาะตอนโต๊ะแรกที่เจอเปลี่ยน
  }, [mode, firstHitTable])
  // ผัง: ปุ่มผลค้นที่แตะล่าสุด (ชื่อหลายคนโต๊ะเดียวกัน = กดค้างเฉพาะปุ่มที่แตะ)
  const [focusGuest, setFocusGuest] = useState<string | null>(null)
  const onlyCurrent = calc.current.size === 1 ? Array.from(calc.current)[0] : null

  // ----- ผัง 3 มิติ: ใครนั่งเก้าอี้ไหน (ต่อโต๊ะ) + สีความเต็ม -----
  const layout = event?.layout ?? null
  const seatsAt = useMemo(() => {
    const m = new Map<string, SeatsAt>()
    if (mode !== '3d' || !layout) return m
    for (const p of parties) {
      if (!p.table_id) continue
      let e = m.get(p.table_id)
      if (!e) { e = { list: [], chairs: new Map() }; m.set(p.table_id, e) }
      e.list.push(p)
      // ไม่ใช้ที่นั่งแล้ว (ตอบไม่มา/รอตรวจ/เด็กไม่นับ) = เก้าอี้ของเขานับเป็นว่าง (เหมือนตอนจัด — เซิร์ฟเวอร์คืนเก้าอี้ให้เอง)
      if (partyNeed(p, kts) <= 0) continue
      const item = tableItemOf(layout, p.table_id)
      // 09/12/2569 คนน้อยลงหลังเลือกที่นั่ง = ระบายเฉพาะเก้าอี้ที่ใช้อยู่จริง ตัวที่เกินว่างให้คนอื่นเลือกได้ (fix-19)
      for (const k of partyChairs(item, p, kts)) if (!e.chairs.has(k)) e.chairs.set(k, p)
    }
    return m
  }, [mode, layout, parties, kts])
  const marks = useMemo(() => {
    const out = new Map<string, PickTableMark>()
    if (mode !== '3d' || !layout) return out
    for (const t of info.list) {
      // 09/12/2569 บอส: "C6 ครบ 4 คนแล้วนะตามที่นั่งทำไมถึงยังไม่เป็นสีแดง" — สีโต๊ะ = คนที่นั่งอยู่จริงตอนนี้ (นับคนที่กำลังจัดด้วย)
      // ให้ตรงกับเก้าอี้ที่ระบายในผัง ; เดิมใช้ fillEx (หักคนที่กำลังจัดออก) → โต๊ะเดิมของเขาดูว่างกว่าที่เห็น
      const st = STATE_STYLE[fillKey(fills.get(t.id)?.fill ?? 0, t.seats)]
      const at = seatsAt.get(t.id)
      const item = tableItemOf(layout, t.id)
      // โต๊ะมีเลข = เก้าอี้จริง ; โต๊ะไม่มีเลข = ระบายเก้าอี้ตามจำนวนที่ใช้ + ป้ายชื่อ (09/12/2569 บอส: จัดแล้วไม่เห็นใครในผัง)
      const nm = at ? distinctShortNames(at.list) : new Map<string, string>()
      const all = at && item ? tableSeatMarks(item, at.chairs, at.list, kts, nm) : []
      const seats = hitIds.size > 0 ? all.map(m => (hitIds.has(m.party) ? { ...m, hit: true } : m)) : all
      // 09/12/2569 บอส: "ต้องเห็นชื่ออยู่ในโต๊ะให้ครบทุกคน" — คนที่เกินเก้าอี้ (โต๊ะเกิน) = ป้าย "เสริม ชื่อ" กลางโต๊ะ
      const ex = at && item ? tableSeatExtras(all, at.list, t.id, t.seats, kts, nm) : []
      const extra = hitIds.size > 0 ? ex.map(x => (hitIds.has(x.party) ? { ...x, hit: true } : x)) : ex
      out.set(t.id, { fill: st.fill, rim: st.rim, ...(st.dark ? { ink: st.ink } : {}), seats, ...(extra.length ? { extra } : {}) })
    }
    return out
  }, [mode, layout, info.list, fills, seatsAt, kts, hitIds])

  function pick(tableId: string | null) {
    // โหมดรวมโต๊ะ: แตะโต๊ะ (ผัง/รายการ) = รวมเข้ากลุ่ม
    if (mergeBase) { if (tableId) void mergeWith(tableId); return }
    // แท็บผังของงาน: ไม่ได้กำลังย้ายใคร = แตะโต๊ะ/ปุ่มในการ์ด → เพิ่มแขกเข้าโต๊ะนี้
    if (browse && !moveP) { if (tableId && !locked) onAdd?.(tableId); return }
    if (locked || moving.length === 0) return
    if (tableId && calc.current.size === 1 && calc.current.has(tableId) && moving.every(p => p.table_id === tableId)) return
    if (moveP) { onPick([moveP.id], tableId, undefined, true); setMoveOne(null); return }
    onPick(moving.map(p => p.id), tableId)
  }
  /** ผัง: จัดลงโต๊ะเริ่มที่เก้าอี้ว่างตัวนี้ (แขกที่นั่งโต๊ะนี้อยู่แล้ว = ย้ายไปเก้าอี้ใหม่) */
  function pickChair(tableId: string, chair: string) {
    // แท็บผังภาพรวมงาน (ไม่ได้กำลังย้ายใคร): เก้าอี้ว่าง = เลือกแขกนั่งเก้าอี้ตัวนี้
    if (browse && !moveP) { if (!locked && onAddChair) { setFocus(tableId); onAddChair(tableId, chair) } return }
    if (locked || moving.length === 0) return
    if (moveP) { onPick([moveP.id], tableId, chair, true); setMoveOne(null); return }
    onPick(moving.map(p => p.id), tableId, chair)
  }
  /** การ์ดโต๊ะ "รวมโต๊ะ" → โหมดรวม (แตะโต๊ะทรงเดียวกันต่อได้หลายโต๊ะ จนกด "เสร็จ") */
  function startMerge(id: string) {
    if (locked || !onMerge) return
    setMoveOne(null)
    setSel(null)
    setBoxN(null)
    setMergeMsg(null)
    setMergeBase(id)
  }
  function endMerge() {
    setMergeBase(null)
    setMergeMsg(null)
  }
  /** โหมดรวม: แตะโต๊ะ addId — รวมไม่ได้ (ต่างทรง/อยู่กลุ่มแล้ว/ไม่มีที่ว่างข้างโต๊ะ/ล็อกไว้) = บอกในแถบ ไม่บันทึก */
  async function mergeWith(addId: string) {
    if (!mergeBase || !layout || !onMerge || locked) return
    if (mergeBusy.current) { setMergeMsg('กำลังบันทึกโต๊ะที่แตะก่อนหน้า — รอสักครู่แล้วแตะอีกครั้ง'); return }
    const dry = mergeTables(layout, mergeBase, addId)
    if ('error' in dry) { setMergeMsg(dry.error); return }
    mergeBusy.current = true
    setMergeMsg(null)
    try {
      const r = await onMerge(mergeBase, addId)
      if (r === 'stop') endMerge()
      else if (r === 'busy') setMergeMsg('กำลังบันทึกโต๊ะที่แตะก่อนหน้า — รอสักครู่แล้วแตะอีกครั้ง')
    } finally {
      mergeBusy.current = false
    }
  }
  /** การ์ดของโต๊ะที่รวมอยู่: รหัสรวม + แต่ละโต๊ะในกลุ่ม (เรียงรหัส) */
  function cardGroup(id: string): CardGroup | null {
    const g = mergeOf.get(id)
    if (!g) return null
    const members = g.ids
      .map(mid => { const ti = info.byId.get(mid); return ti ? { id: mid, code: ti.code, seats: ti.seats, seated: fills.get(mid)?.fill ?? 0 } : null })
      .filter((x): x is CardGroup['members'][number] => !!x)
      .sort((a, b) => compareTableCodes(a.code, b.code))
    if (members.length < 2) return null
    return { code: g.code, members, seated: members.reduce((s, m) => s + m.seated, 0), seats: members.reduce((s, m) => s + m.seats, 0) }
  }
  /** การ์ดโต๊ะ: ปุ่ม "ย้ายโต๊ะ" ของคนนี้ → แตะโต๊ะ/เก้าอี้ว่างปลายทาง */
  function startMove(id: string) {
    if (locked || !partiesById.get(id)) return
    setMoveOne(id)
  }
  /** การ์ดโต๊ะ: เอารายชื่อออกจากโต๊ะ (หน้าต่างยังเปิด — ย้อนกลับได้ที่แถบล่าง) */
  function removeParty(id: string) {
    if (locked) return
    onRemove(id)
  }
  function setView(v: PickView) {
    setViewState(v)
    savePickView(v)
  }
  function focusTable(id: string) {
    setSel({ tableId: id, chair: null })
    setFocus(id)
    setFly(n => n + 1)
  }
  /** แตะเก้าอี้ว่างแล้วจัดได้: มีคนกำลังจัด/ย้าย หรือแท็บผังภาพรวมงาน (เลือกแขกนั่งเก้าอี้นั้น) */
  const canSeat = moving.length > 0 || (browse && !!onAddChair)
  function onPick3d(hit: PickTarget | null) {
    if (!hit) { setSel(null); return }
    // โหมดรวมโต๊ะ: แตะโต๊ะ/เก้าอี้ของโต๊ะไหนก็ได้ = รวมโต๊ะนั้น
    if (mergeBase) { void mergeWith(hit.tableId); return }
    const t = info.byId.get(hit.tableId)
    if (!t) { setSel(null); return }
    if (hit.chair === null) {
      // กำลังย้ายคนจากการ์ดโต๊ะ: แตะโต๊ะอื่น = ย้ายไปโต๊ะนั้นทันที (บอส: "คลิกโต๊ะที่ต้องการได้เลย") ; โต๊ะเดิมของเขา = ดูโต๊ะ
      if (moveP && !locked && moveP.table_id !== hit.tableId) { focusTable(hit.tableId); pick(hit.tableId); return }
      focusTable(hit.tableId)
      return
    }
    // 09/12/2569 (ตรวจทาน) แตะป้าย "เลข ชื่อ" = ดูว่าใครนั่งอย่างเดียว (ไม่ทะลุไปจัดลงเก้าอี้ว่างข้างป้าย)
    if (hit.info) {
      if (!t.numbered) { focusTable(hit.tableId); return }
      setFocus(hit.tableId)
      setSel({ tableId: hit.tableId, chair: hit.chair })
      return
    }
    if (!t.numbered) {
      // 09/12/2569 บอส: "ต้องเลือกนั่งได้ตามจุดของเก้าอี้ด้วย" — โต๊ะไม่มีเลขที่นั่ง: แตะเก้าอี้ว่าง = จัดลงเก้าอี้นั้น
      //   (GuestsTab เปิดเลขที่นั่งให้โต๊ะนี้ก่อน — แขกเดิมได้เก้าอี้ตัวที่เห็นอยู่) ; เก้าอี้ที่ระบายว่ามีคน / งานล็อก = ดูข้อมูลโต๊ะ
      const shown = marks.get(hit.tableId)?.seats ?? []
      if (locked || !canSeat || shown.some(m => m.key === hit.chair)) focusTable(hit.tableId)
      else pickChair(hit.tableId, hit.chair)
      return
    }
    setFocus(hit.tableId)
    // เก้าอี้มีคนแล้ว (รวมเก้าอี้ของรายชื่อที่กำลังจัดเอง) / งานล็อก = แสดงการ์ดอย่างเดียว ไม่ย้ายใคร
    if (seatsAt.get(hit.tableId)?.chairs.has(hit.chair) || locked || !canSeat) { setSel(hit); return }
    pickChair(hit.tableId, hit.chair)
  }

  const title = moveP ? `ย้ายโต๊ะ — ${partyLabel(moveP)}` : single ? `เลือกโต๊ะ — ${partyLabel(single)}` : `ย้าย ${base.length} รายชื่อไปโต๊ะ`
  /** ชื่อบนปุ่ม "ให้ … นั่งที่นั่ง N" (เก้าอี้ว่าง) — ชื่อจริง (ชื่อเล่นอาจซ้ำกับคนที่นั่งโต๊ะนั้นอยู่) */
  const mover = moving.length === 1 ? moving[0].name : moving.length > 1 ? `${moving.length} รายชื่อ` : ''
  const curInfo = onlyCurrent ? info.byId.get(onlyCurrent) : undefined
  const subtitle = (
    <>
      {countText(moving.length, calc.people)}
      {calc.need !== calc.people ? ` · ใช้ ${calc.need} ที่นั่ง` : ''}
      {curInfo ? ` · ตอนนี้อยู่โต๊ะ ${curInfo.code}` : calc.seated ? ' · บางรายชื่อมีโต๊ะแล้ว' : ''}
    </>
  )

  const selTable = sel ? info.byId.get(sel.tableId) : undefined
  const card = mode === '3d' && sel && selTable && !mergeBase ? (
    <PickCard
      sel={sel}
      t={selTable}
      fill={calc.fillEx.get(sel.tableId) ?? 0}
      seated={fills.get(sel.tableId)?.fill ?? 0}
      need={calc.need}
      seats={seatsAt.get(sel.tableId)}
      item={layout ? tableItemOf(layout, sel.tableId) : null}
      movingIds={new Set(moving.map(p => p.id))}
      hits={hitIds}
      current={moving.length > 0 && moving.every(p => p.table_id === sel.tableId)}
      locked={locked}
      kts={kts}
      mover={mover}
      onTable={id => { setSel({ tableId: id, chair: null }); setFocus(id) }}
      onAssign={pick}
      onChair={pickChair}
      onRemove={removeParty}
      onMove={startMove}
      listAll={browse}
      addMode={browse && !moveP}
      chairPick={browse && !moveP && !!onAddChair}
      group={cardGroup(sel.tableId)}
      onMergeStart={browse && onMerge && !locked && !moveP ? () => startMerge(sel.tableId) : undefined}
      onSplit={browse && onSplit && !locked && !moveP && mergeOf.has(sel.tableId) ? () => onSplit(sel.tableId) : undefined}
      onClose={() => setSel(null)}
    />
  ) : null
  const mergeHead = mergeBase ? layout?.items.find(t => t.id === mergeBase) : undefined

  const wrap = (children: JSX.Element): JSX.Element => (browse ? (
    <section aria-label="ผังแขกตามโต๊ะ" className="space-y-3">{children}</section>
  ) : (
    <DialogShell
      title={title}
      subtitle={subtitle}
      icon={<MoveRight {...ICON} />}
      full
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          {shownNotice && (
            <div role="status" className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900">
              <span className="min-w-[10rem] flex-1 break-words">{shownNotice.text}</span>
              {shownNotice.undo && (
                <button type="button" className="btn-secondary min-h-[44px] !px-3" onClick={() => { shownNotice.undo?.(); setShownNotice(null) }}>
                  <Undo2 {...ICON_SM} />
                  ย้อนกลับ
                </button>
              )}
            </div>
          )}
          <p className="min-w-0 flex-1 text-xs text-gray-600">
            {moveP
              ? `แตะโต๊ะ = ย้าย ${moveP.name} ไปโต๊ะนั้นทันที${mode === '3d' ? ' · แตะเก้าอี้ว่าง = ย้ายลงที่นั่งนั้น' : ''}`
              : mode === '3d'
                ? 'แตะเก้าอี้ว่าง = จัดลงที่นั่งนั้นทันที · แตะโต๊ะ = ดูว่าใครนั่ง เอาออก หรือย้ายโต๊ะ'
                : 'แตะโต๊ะ = จัดทันที · ย้อนกลับได้ที่แถบแจ้งด้านล่าง'}
          </p>
          {calc.seated && !locked && (
            <button type="button" className="btn-secondary" onClick={() => pick(null)}>
              <UserMinus {...ICON_SM} />
              เอาออกจากโต๊ะ
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onClose}>
            <X {...ICON_SM} />
            ปิด
          </button>
        </div>
      }
    >
      {children}
    </DialogShell>
  ))

  return wrap(
    <>
      {browse && event && totals && <SeatStats s={totals} />}

      {locked && !browse && (
        <div className="alert-warn" role="status">
          <Lock {...ICON_SM} />
          <p>งานนี้แก้ไขไม่ได้ (เก็บถาวร/ลบข้อมูลส่วนตัวแล้ว) — ดูได้อย่างเดียว</p>
        </div>
      )}

      {moveP && (
        <div className="alert-info flex flex-wrap items-center gap-2" role="status">
          <MoveRight {...ICON_SM} />
          <p className="min-w-0 flex-1 text-sm">
            กำลังย้าย <span className="font-semibold">{partyLabel(moveP)}</span>
            {moveP.table_id ? ` (ตอนนี้โต๊ะ ${info.byId.get(moveP.table_id)?.code ?? ''})` : ''} — แตะโต๊ะที่ต้องการได้เลย
          </p>
          <button type="button" className="btn-secondary min-h-[44px] !px-3" onClick={() => setMoveOne(null)}>
            <X {...ICON_SM} />
            ยกเลิกการย้าย
          </button>
        </div>
      )}

      {mergeBase && (
        <div className="alert-info flex flex-wrap items-center gap-2" role="status">
          <Combine {...ICON_SM} />
          <div className="min-w-0 flex-1 text-sm">
            <p>
              รวมโต๊ะ <span className="font-semibold">{mergeOf.get(mergeBase)?.code ?? info.byId.get(mergeBase)?.code ?? ''}</span>
              {' '}— แตะ{SHAPE_TH[mergeHead?.shape ?? 'round']}ที่จะรวมได้เลย (ต้องเป็นทรงเดียวกัน · แตะต่อได้หลายโต๊ะ)
            </p>
            {mergeMsg && <p className="mt-0.5 font-semibold text-red-700">{mergeMsg}</p>}
          </div>
          <button type="button" className="btn-primary min-h-[44px] !px-3" onClick={endMerge}>
            <Check {...ICON_SM} />
            เสร็จ
          </button>
        </div>
      )}

      {canGroup && single && !moveP && (
        <div role="group" aria-label="จัดใครบ้าง" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button type="button" className="choice !items-start text-left" aria-pressed={scope === 'one'} onClick={() => setScope('one')}>
            <span className="block font-semibold">เฉพาะรายชื่อนี้</span>
            <span className="block text-xs text-gray-600">{peopleOf(single)} คน</span>
          </button>
          <button type="button" className="choice !items-start text-left" aria-pressed={scope === 'group'} onClick={() => setScope('group')}>
            <span className="block font-semibold">ทั้งกลุ่ม ({groupPeople} คน)</span>
            <span className="block truncate text-xs text-gray-600">{groupName ? `กลุ่ม ${groupName} · ` : ''}{groupIds.length} รายชื่อที่ยังไม่มีโต๊ะ</span>
          </button>
        </div>
      )}

      <div className={clsx('flex items-center gap-2', browse && 'flex-wrap sm:flex-nowrap')}>
        <div className={clsx('relative min-w-0 flex-1', browse && 'basis-full sm:basis-0')}>
          <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="search"
            className="input pl-10"
            placeholder="ค้นหาชื่อแขก หรือรหัสโต๊ะ"
            aria-label="ค้นหาชื่อแขกที่นั่งอยู่ หรือรหัสโต๊ะ"
            autoComplete="off"
            enterKeyHint="go"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter' || !q) return
              // ผัง: กล้องไปที่โต๊ะของชื่อแรกที่ตรง (ยังไม่จัด) ; ไม่มีชื่อตรง = โต๊ะแรกที่รหัสตรง
              if (mode === '3d') {
                const id = guestHits[0]?.table_id ?? codeMatches[0]?.id
                if (id) { e.preventDefault(); setFocusGuest(guestHits[0]?.id ?? null); focusTable(id) }
                return
              }
              // รายการ: จัดทันทีเฉพาะพิมพ์รหัสโต๊ะตรงตัว ; ค้นชื่อ + Enter (ปุ่ม Go ปิดคีย์บอร์ด) = เลื่อนไปโต๊ะแรกที่เจอ ไม่จัดใคร
              const exact = codeMatches.find(t => sameCode(t.code, q))
              if (exact) { e.preventDefault(); pick(exact.id); return }
              if (firstHitTable) { e.preventDefault(); e.currentTarget.blur(); scrollToTile(firstHitTable) }
            }}
          />
        </div>
        {can3d && event && (
          <div role="group" aria-label="แบบที่แสดง" className="flex shrink-0 gap-1">
            <button type="button" className="chip-toggle !px-3" aria-pressed={mode === '3d'} onClick={() => setView('3d')}>
              <Box {...ICON_SM} />
              ผัง 3D
            </button>
            <button type="button" className="chip-toggle !px-3" aria-pressed={mode === 'list'} onClick={() => setView('list')}>
              <List {...ICON_SM} />
              รายการ
            </button>
          </div>
        )}
      </div>

      {browse && mode === '3d' && event && sizeGroups.length > 0 && !mergeBase && (
        <SizeChips groups={sizeGroups} picked={boxGroup}
          onPick={n => { if (n === boxN) { setBoxN(null); return } setBoxN(n); setSel(null); setFocus(null); setBoxFly(f => f + 1) }}
          onTable={id => { setFocusGuest(null); focusTable(id) }}
          onClear={() => setBoxN(null)} />
      )}

      {mode === '3d' && event ? (
        <>
          <TableChips
            tables={q ? codeMatches.slice(0, 12) : browse ? [] : calc.suggestions.map(s => info.byId.get(s.id)).filter((t): t is TableInfo => !!t)}
            guests={q ? guestHits : []}
            shortOf={hitShort}
            emptyText={noneText}
            focusGuest={focusGuest}
            onGuest={(pid, tid) => { setFocusGuest(pid); focusTable(tid) }}
            layout={layout}
            kts={kts}
            byId={info.byId}
            suggestions={q || browse ? null : calc.suggestions}
            query={q}
            fillEx={calc.fillEx}
            fills={fills}
            currentId={onlyCurrent && moving.every(p => p.table_id === onlyCurrent) ? onlyCurrent : null}
            need={calc.need}
            focus={focus}
            onFocus={id => { setFocusGuest(null); focusTable(id) }}
          />
          {info.list.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-title">ยังไม่มีโต๊ะในผัง</p>
              <p>เพิ่มโต๊ะที่เมนู &quot;ผังสถานที่&quot; ก่อน</p>
            </div>
          ) : (
            // จอกว้าง: ผัง | แผงโต๊ะที่เลือก (โครงเดียวกันทุกขนาด — ผังไม่ถูกสร้างใหม่ตอนหมุนจอ/ย่อหน้าต่าง)
            <div className={wide ? 'grid grid-cols-[minmax(0,1fr)_400px] gap-3' : ''}>
              <TablePick3d
                doc={event.layout}
                scope={event.id}
                marks={marks}
                focusId={focus}
                fly={fly}
                boxIds={boxIds}
                boxFly={boxFly}
                onPick={onPick3d}
                card={wide ? null : card}
                cardKey={!wide && sel ? `${sel.tableId}:${sel.chair ?? ''}` : ''}
                fill={!browse}
                height={browse ? 'max(420px, calc(100dvh - 190px))' : undefined}
                fitKey={`${wide ? 1 : 0}:${q ? 1 : 0}:${guestHits.length + codeMatches.length > 0 ? 1 : 0}:${calc.suggestions.length > 0 ? 1 : 0}:${scope}`}
                onFail={() => { setCan3d(false); setSel(null) }}
              />
              {wide && (
                <aside aria-label="โต๊ะที่เลือก" className="relative min-h-0">
                  <div className="absolute inset-0 flex flex-col overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white px-3 py-2.5">
                    {card ?? <SidePlaceholder mover={mover} locked={locked} browse={browse} merge={!!onMerge} />}
                    <div className="mt-auto border-t border-gray-200 pt-2.5">
                      <MapLegend searching={guestHits.length > 0} />
                    </div>
                  </div>
                </aside>
              )}
            </div>
          )}
          {!wide && <MapLegend searching={guestHits.length > 0} />}
        </>
      ) : (
        <>
          {!q && !browse && calc.suggestions.length > 0 && (
            <section aria-label="โต๊ะแนะนำ" className="space-y-2">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                <Sparkles {...ICON_SM} className="text-brand-600" />
                แนะนำ
              </h4>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {calc.suggestions.map(s => {
                  const t = info.byId.get(s.id)
                  if (!t) return null
                  return (
                    <Tile key={s.id} t={t} fill={calc.fillEx.get(t.id) ?? 0} seated={fills.get(t.id)?.fill ?? 0} need={calc.need} current={false} suggestion={s}
                      disabled={locked} onPick={pick} />
                  )
                })}
              </div>
            </section>
          )}

          {info.list.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-title">ยังไม่มีโต๊ะในผัง</p>
              <p>เพิ่มโต๊ะที่เมนู &quot;ผังสถานที่&quot; ก่อน</p>
            </div>
          ) : zones.length === 0 ? (
            <p className="py-4 text-center text-sm text-gray-600">{noneText}</p>
          ) : (
            <div ref={listRef} className="space-y-4">
            {zones.map(z => (
              <section key={z.zone} aria-label={zoneTitle(z.zone, info.zoneNames.get(z.zone))} className="space-y-2">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: z.tables[0].colors.swatch }} />
                  {zoneTitle(z.zone, info.zoneNames.get(z.zone))}
                  <span className="text-xs font-normal text-gray-600">{z.tables.length} โต๊ะ</span>
                </h4>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {z.tables.map(t => (
                    <Tile key={t.id} t={t} fill={calc.fillEx.get(t.id) ?? 0} seated={fills.get(t.id)?.fill ?? 0} need={calc.need}
                      found={hitNamesAt.get(t.id)}
                      current={onlyCurrent === t.id && moving.every(p => p.table_id === t.id)} disabled={locked} onPick={pick} />
                  ))}
                </div>
              </section>
            ))}
            </div>
          )}
        </>
      )}
    </>,
  )
}

/** สถานะโต๊ะแบบเดียวกับการ์ดในรายการ */
// 09/12/2569 ตรวจทาน: "ว่าง N ที่" = ที่นั่งว่างตอนนี้ (seats − seated) ให้บวกกับตัวเลข "ใช้/ทั้งหมด" ได้พอดีเสมอ
//   ส่วน "ขาด N" ยังคิดจาก fill ที่ไม่นับคนที่กำลังย้าย (ย้ายทั้งกลุ่ม: ที่เดิมของเขาในโต๊ะนี้ว่างให้ตัวเองได้) — ค่าเดิม
// 11/12/2569 โต๊ะที่คนเกินที่นั่งอยู่แล้ว (จัดเกิน/แขก walk-in) เคยขึ้น "ว่าง -2 ที่" → "เกิน 2 ที่" สีเตือน ; ว่างไม่ต่ำกว่า 0
//   warn = ข้อความต้องเป็นสีเตือน (ขาด หรือ เกิน ; โต๊ะปัจจุบันไม่เตือน)
export function tableStatus(
  t: Pick<TableInfo, 'seats'>, fill: number, need: number, current: boolean, seated: number = fill,
): { text: string; short: number; free: number; over: number; warn: boolean } {
  const free = Math.max(0, t.seats - seated)
  const over = Math.max(0, seated - t.seats)
  const short = Math.max(0, need - Math.max(0, t.seats - fill))
  const text = current ? 'อยู่โต๊ะนี้' : short > 0 ? `ไม่พอ ขาด ${short} ที่` : over > 0 ? `เกิน ${over} ที่` : `ว่าง ${free} ที่`
  return { text, short, free, over, warn: !current && (short > 0 || over > 0) }
}

/** ผัง: โต๊ะแนะนำ / โต๊ะที่ตรงคำค้น เป็นแถวปุ่มเลื่อนข้าง — แตะ = กล้องไปที่โต๊ะ (ยังไม่จัด) */
function TableChips({
  tables, guests, shortOf, emptyText, focusGuest, onGuest, layout, suggestions, query, fillEx, fills, currentId, byId, need, focus, onFocus, kts,
}: {
  /** งานนี้นับเด็กเป็นที่นั่ง (เลขที่นั่งของแขกที่ค้นเจอ = เก้าอี้ที่ใช้อยู่จริง) */
  kts: boolean
  tables: readonly TableInfo[]
  /** 09/12/2569 แขกที่ชื่อตรงคำค้น (นั่งโต๊ะแล้ว) — แสดงก่อนโต๊ะที่รหัสตรง */
  guests: readonly SeatParty[]
  /** ชื่อสั้นของคนที่ตรง (ตรงกับป้ายบนเก้าอี้) */
  shortOf: ReadonlyMap<string, string>
  /** ข้อความเมื่อไม่พบ / คำค้นสั้นเกิน */
  emptyText: string
  focusGuest: string | null
  onGuest: (partyId: string, tableId: string) => void
  layout: Parameters<typeof tableItemOf>[0]
  suggestions: readonly Suggestion[] | null
  query: string
  fillEx: ReadonlyMap<string, number>
  /** คนที่นั่งอยู่จริงตอนนี้ (สีโต๊ะ) */
  fills: ReadonlyMap<string, { fill: number }>
  /** โต๊ะที่รายชื่อที่กำลังจัดนั่งอยู่ (ทุกคนโต๊ะเดียวกัน) */
  currentId: string | null
  byId: ReadonlyMap<string, TableInfo>
  need: number
  focus: string | null
  onFocus: (id: string) => void
}) {
  if (query && tables.length === 0 && guests.length === 0) return <p className="text-sm text-gray-600">{emptyText}</p>
  if (tables.length === 0 && guests.length === 0) return null
  const shownGuests = guests.slice(0, GUEST_CHIPS)
  const why = new Map((suggestions ?? []).map(s => [s.id, s.reasons]))
  return (
    <section aria-label={query ? 'แขกและโต๊ะที่ตรงคำค้น' : 'โต๊ะแนะนำ'} className="flex items-center gap-2 overflow-x-auto pb-1">
      {guests.length > 0 && (
        <span className="shrink-0 text-sm font-semibold text-gray-900">
          พบ {guests.length} รายชื่อ{guests.length > shownGuests.length ? ` (แสดง ${shownGuests.length} แรก)` : ''}
        </span>
      )}
      {shownGuests.map(p => {
        const t = p.table_id ? byId.get(p.table_id) : undefined
        if (!t) return null
        const item = layout ? tableItemOf(layout, t.id) : null
        const seat = item && t.numbered ? chairsText(item, partyChairs(item, p, kts)) : ''
        return (
          <button
            key={`g-${p.id}`}
            type="button"
            className="chip-toggle shrink-0 !gap-1.5 !px-3"
            aria-pressed={focusGuest === p.id && focus === t.id}
            aria-label={`${partyLabel(p)} นั่งโต๊ะ ${t.code}${seat ? ` ที่นั่ง ${seat}` : ''} · แสดงในผัง`}
            title={partyLabel(p)}
            onClick={() => onGuest(p.id, t.id)}
          >
            <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-sm border-2" style={{ backgroundColor: HIT_BG_UI, borderColor: HIT_RIM_UI }} />
            <span className="max-w-[8rem] truncate font-semibold">{shortOf.get(p.id) ?? p.name}</span>
            <span className="shrink-0 text-xs opacity-80">โต๊ะ <span className="font-bold">{t.code}</span>{seat ? ` · ที่นั่ง ${seat}` : ''}</span>
          </button>
        )
      })}
      {!query && (
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-gray-900">
          <Sparkles {...ICON_SM} className="text-brand-600" />
          แนะนำ
        </span>
      )}
      {tables.map(t => {
        const fill = fillEx.get(t.id) ?? 0
        const seated = fills.get(t.id)?.fill ?? 0
        const st = STATE_STYLE[fillKey(seated, t.seats)]
        const here = currentId === t.id
        const s = tableStatus(t, fill, need, here, seated)
        const reasons = why.get(t.id) ?? []
        return (
          <button
            key={t.id}
            type="button"
            className="chip-toggle shrink-0 !gap-2 !px-3"
            aria-pressed={focus === t.id}
            aria-label={`โต๊ะ ${t.code}${t.title ? ` ${t.title}` : ''} · ${seated}/${t.seats} · ${s.text}${reasons.length ? ` · ${reasons.join(' · ')}` : ''} · แสดงในผัง`}
            onClick={() => onFocus(t.id)}
          >
            <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-sm border-2" style={{ backgroundColor: st.fill, borderColor: st.rim }} />
            <span className="font-bold">{t.code}</span>
            <span className={clsx('text-xs', s.warn ? 'font-semibold text-red-700' : 'opacity-80')}>{here ? 'อยู่โต๊ะนี้' : s.short > 0 ? `ขาด ${s.short}` : s.over > 0 ? `เกิน ${s.over}` : `ว่าง ${s.free}`}</span>
          </button>
        )
      })}
    </section>
  )
}

/** แถวผลค้นในผัง: แสดงชื่อแขกได้สูงสุดเท่านี้ (เลื่อนข้าง) — เกินนี้บอกจำนวนที่เหลือ */
const GUEST_CHIPS = 30

/** รหัสโต๊ะเท่ากัน (ไม่สนช่องว่าง/ตัวพิมพ์) */
function sameCode(a: string, b: string): boolean {
  const k = (x: string) => x.replace(/\s+/g, '').toLowerCase()
  return k(a) !== '' && k(a) === k(b)
}

/** แผงขวา (จอกว้าง) ตอนยังไม่ได้แตะโต๊ะ */
function SidePlaceholder({ mover, locked, browse = false, merge = false }: { mover: string; locked: boolean; browse?: boolean; merge?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 px-2 py-6 text-center text-sm text-gray-700">
      <MousePointerClick size={28} aria-hidden="true" className="text-gray-400" />
      <p className="font-semibold text-gray-900">แตะโต๊ะในผัง เพื่อดูว่าใครนั่ง</p>
      {!locked && (
        <ul className="space-y-1 text-xs text-gray-600">
          {browse && !mover
            ? <li>ในโต๊ะ: กด &quot;เพิ่มแขกเข้าโต๊ะนี้&quot; เพื่อเลือกแขกลงโต๊ะ</li>
            : <li>แตะเก้าอี้ว่าง = {mover ? `ให้ ${mover} ` : ''}นั่งที่นั่นทันที</li>}
          <li>ในโต๊ะ: เอาคนออก หรือกด &quot;ย้ายโต๊ะ&quot; แล้วแตะโต๊ะที่ต้องการ</li>
          {browse && merge && <li>ในโต๊ะ: กด &quot;รวมโต๊ะ&quot; แล้วแตะโต๊ะทรงเดียวกันที่จะรวม (แยกกลับได้)</li>}
        </ul>
      )}
    </div>
  )
}

/** การ์ดจำนวนคน: 1 หน่วย = โต๊ะเดี่ยว หรือกลุ่มที่รวม (code = รหัสรวม, ids = ทุกโต๊ะในกลุ่ม) */
export type SizeUnit = TableInfo & { ids?: readonly string[] }

/**
 * 10/12/2569 โต๊ะตามจำนวนคน (ที่นั่งที่ใช้ — เลขเดียวกับสี/การ์ดโต๊ะ) เรียงน้อย → มาก ; 0 = โต๊ะว่าง ; export ให้ชุดทดสอบ
 * กลุ่มที่รวมกัน (fix-20) = 1 หน่วย นับคนรวมทั้งกลุ่ม (อยู่ตำแหน่งของโต๊ะแรกในรายการ)
 */
export function tableSizeGroups(
  list: readonly TableInfo[], fills: ReadonlyMap<string, { fill: number }>, merged?: ReadonlyMap<string, MergeInfo>,
): { n: number; tables: SizeUnit[] }[] {
  const m = new Map<number, SizeUnit[]>()
  const done = new Set<string>()
  const used = (id: string): number => Math.max(0, fills.get(id)?.fill ?? 0)
  for (const t of list) {
    if (done.has(t.id)) continue
    const g = merged?.get(t.id)
    let unit: SizeUnit = t
    let n = used(t.id)
    if (g && g.ids.length >= 2) {
      g.ids.forEach(id => done.add(id))
      n = g.ids.reduce((s, id) => s + used(id), 0)
      unit = { ...t, code: g.code, ids: g.ids }
    }
    const at = m.get(n)
    if (at) at.push(unit)
    else m.set(n, [unit])
  }
  return Array.from(m.entries()).sort((a, b) => a[0] - b[0]).map(([n, tables]) => ({ n, tables }))
}

const sizeText = (n: number): string => (n === 0 ? 'โต๊ะว่าง' : `โต๊ะ ${n} คน`)

export interface SeatTotals {
  /** จำนวนโต๊ะในผัง */
  tables: number
  /** ที่นั่งทั้งหมด (เก้าอี้ของทุกโต๊ะ) */
  seats: number
  /** ที่นั่งที่มีแขกแล้ว (ไม่เกินเก้าอี้ของแต่ละโต๊ะ) */
  taken: number
  /** ที่นั่งว่าง = ทั้งหมด − มีแขกแล้ว */
  free: number
  /** คนเกินเก้าอี้ของโต๊ะ (เก้าอี้เสริม) — ไม่นับในที่นั่ง */
  extra: number
}

/**
 * 10/12/2569 บอส: "ขอการ์ดที่บอกจำนวนที่นั่งทั้งหมด จำนวนที่นั่งว่าง จำนวนที่นั่งที่มีแขกแล้ว"
 * คนที่นั่ง = fill ของโต๊ะ (partyNeed — เด็กนับที่นั่งตามตั้งค่างาน ; ไม่มา/รอตรวจ = 0) ชุดเดียวกับสีโต๊ะ ; export ให้ชุดทดสอบ
 */
export function seatTotals(list: readonly Pick<TableInfo, 'id' | 'seats'>[], fills: ReadonlyMap<string, { fill: number }>): SeatTotals {
  let seats = 0
  let taken = 0
  let extra = 0
  for (const t of list) {
    const cap = Math.max(0, t.seats || 0)
    const fill = Math.max(0, fills.get(t.id)?.fill ?? 0)
    seats += cap
    taken += Math.min(fill, cap)
    extra += Math.max(0, fill - cap)
  }
  return { tables: list.length, seats, taken, free: seats - taken, extra }
}

const num = (n: number): string => n.toLocaleString('en-US')

/** การ์ดสรุปที่นั่ง 3 ใบ (สีเข้มตัวอักษรขาว — น้ำตาล = ทั้งหมด · เขียว = ว่าง (สีโต๊ะว่าง) · แดง = มีแขกแล้ว (สีโต๊ะเต็ม)) */
function SeatStats({ s }: { s: SeatTotals }) {
  const pct = (n: number): number => (s.seats > 0 ? Math.round((n / s.seats) * 100) : 0)
  // มือถือ (3 ใบในแถวเดียว ~110px): ชื่อการ์ดจองที่ 2 บรรทัดทุกใบ (ตัวเลขตรงกัน) · บรรทัดล่างแบบสั้น
  const cards = [
    { key: 'all', label: 'ที่นั่งทั้งหมด', n: s.seats, sub: `${num(s.tables)} โต๊ะ`, short: `${num(s.tables)} โต๊ะ`, extra: null, bar: null, Icon: Armchair, bg: 'linear-gradient(135deg, #452A13 0%, #8B5A2B 100%)' },
    { key: 'free', label: 'ที่นั่งว่าง', n: s.free, sub: `${pct(s.free)}% ของที่นั่งทั้งหมด`, short: `${pct(s.free)}%`, extra: null, bar: pct(s.free), Icon: CircleDashed, bg: 'linear-gradient(135deg, #14532F 0%, #2A7D50 100%)' },
    {
      key: 'taken', label: 'ที่นั่งมีแขกแล้ว', n: s.taken, sub: `${pct(s.taken)}% ของที่นั่งทั้งหมด`, short: `${pct(s.taken)}%`,
      extra: s.extra > 0 ? `+ เก้าอี้เสริม ${num(s.extra)}` : null, bar: pct(s.taken), Icon: UserCheck, bg: 'linear-gradient(135deg, #7A1515 0%, #C42A2A 100%)',
    },
  ]
  return (
    <div role="group" aria-label="สรุปที่นั่งของงาน" className="grid grid-cols-3 gap-2 sm:gap-3">
      {cards.map(c => (
        <div key={c.key} className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl px-3 py-2.5 text-white sm:px-4 sm:py-3" style={{ backgroundImage: c.bg }}>
          <div className="flex items-start justify-between gap-1">
            <p className="min-h-[2.75em] min-w-0 text-xs font-semibold leading-snug text-white sm:min-h-0 sm:text-sm">{c.label}</p>
            <c.Icon aria-hidden="true" className="hidden h-5 w-5 shrink-0 opacity-90 sm:block" strokeWidth={2.25} />
          </div>
          <p className="text-2xl font-bold leading-tight tabular-nums sm:mt-1 sm:text-4xl"><CountUp text={num(c.n)} /></p>
          <p className="mt-0.5 text-[11px] leading-snug text-white sm:text-xs">
            <span className="sm:hidden">{c.short}</span>
            <span className="hidden sm:inline">{c.sub}</span>
          </p>
          {c.extra && <p className="text-[11px] font-semibold leading-snug text-white sm:text-xs">{c.extra}</p>}
          {c.bar !== null && (
            <div aria-hidden="true" className="mt-auto pt-2">
              <div className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'rgba(255,255,255,.28)' }}>
                <div className="grow-x h-full rounded-full bg-white" style={{ width: `${c.bar}%` }} />
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

/** แถบการ์ดจำนวนคน (เลื่อนแนวนอน) + รหัสโต๊ะของการ์ดที่เลือก */
function SizeChips({ groups, picked, onPick, onTable, onClear }: {
  groups: readonly { n: number; tables: readonly SizeUnit[] }[]
  picked: { n: number; tables: readonly SizeUnit[] } | null
  onPick: (n: number) => void
  onTable: (id: string) => void
  onClear: () => void
}) {
  return (
    <div className="space-y-2">
      <div role="group" aria-label="จำนวนโต๊ะตามจำนวนคนที่นั่ง — แตะเพื่อดูว่าอยู่ตรงไหนในผัง"
        className="-mx-1 flex gap-1.5 overflow-x-auto overscroll-x-contain px-1 pb-1">
        {groups.map(g => (
          <button key={g.n} type="button" className="chip-toggle shrink-0 !px-3 tabular-nums" aria-pressed={picked?.n === g.n} onClick={() => onPick(g.n)}>
            {sizeText(g.n)} · {g.tables.length} โต๊ะ
          </button>
        ))}
      </div>
      {picked && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border px-2.5 py-2 text-sm text-gray-800" style={{ borderColor: BOX_COLOR_UI, backgroundColor: 'rgba(234,88,12,.06)' }} role="status">
          <span aria-hidden="true" className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border-2" style={{ borderColor: BOX_COLOR_UI, backgroundColor: 'rgba(234,88,12,.14)' }} />
          <span className="font-semibold">กรอบสีส้ม = {sizeText(picked.n)} ({picked.tables.length} โต๊ะ):</span>
          {picked.tables.map(t => (
            <button key={t.id} type="button" className="min-h-[36px] rounded-lg border border-gray-300 bg-white px-2.5 font-semibold tabular-nums text-gray-900"
              aria-label={`ไปที่โต๊ะ ${t.code}`} onClick={() => onTable(t.id)}>
              {t.code}
            </button>
          ))}
          <button type="button" className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-gray-700 hover:bg-white" onClick={onClear}>
            <X {...ICON_SM} />
            ซ่อนกรอบ
          </button>
        </div>
      )}
    </div>
  )
}

/** คำอธิบายสีใต้ผัง (สีเดียวกับในผัง) */
function MapLegend({ searching = false }: { searching?: boolean }) {
  return (
    <ul aria-label="คำอธิบายสีในผัง" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-700">
      {FILL_STATES.map(k => (
        <li key={k} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm border-2" style={{ backgroundColor: STATE_STYLE[k].fill, borderColor: STATE_STYLE[k].rim }} />
          โต๊ะ{STATE_STYLE[k].th}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: PICK_TAKEN_UI }} />
        เก้าอี้มีคนแล้ว
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="rounded border border-gray-400 bg-white px-1 text-[10px] font-semibold leading-4 text-gray-800">เสริม</span>
        คนเกินที่นั่ง (เก้าอี้เสริม)
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full border-2" style={{ borderColor: PICK_COLOR_UI }} />
        โต๊ะที่เลือก
      </li>
      {searching && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm border-2" style={{ backgroundColor: HIT_BG_UI, borderColor: HIT_RIM_UI }} />
          ชื่อที่ค้นเจอ
        </li>
      )}
    </ul>
  )
}

/**
 * 09/12/2569 ปุ่มท้ายการ์ดติดล่างการ์ดเสมอ — จอ iPhone เตี้ย (390×664) กล่องผังเหลือ ~200px การ์ดสูงได้ ~115px
 * เนื้อหาเกิน = ปัดเลื่อนในการ์ด แต่ปุ่ม "จัดลงโต๊ะนี้"/"ดูทั้งโต๊ะ" เห็นเต็มปุ่มเสมอ (เดิมโดนตัดครึ่ง — ตรวจในเบราว์เซอร์)
 * ขอบลบ = ทับ padding ของการ์ด (.m3d-card 10px 12px) ให้พื้นขาวคลุมเนื้อหาที่เลื่อนผ่านใต้ปุ่ม
 */
const CARD_ACTION = 'sticky bottom-0 z-[1] -mx-3 -mb-2.5 bg-white px-3 pb-2.5 pt-1.5'

/**
 * การ์ดในผัง: โต๊ะที่แตะ (ใครนั่งที่ไหน + จัดลงโต๊ะ) หรือเก้าอี้ที่แตะ (เลข + ชื่อ) — export ให้ชุดทดสอบเรนเดอร์
 * 09/12/2569 (ตรวจทาน) โต๊ะมีเลขที่นั่ง: กลุ่มที่นั่งโต๊ะนี้แต่ยังไม่ได้เลือกที่นั่ง (ไม่มีเก้าอี้/ไม่ครบ) แสดงใต้ตาราง
 *   "ยังไม่เลือกที่นั่ง: ชื่อ (N ที่)" — เดิมไม่มีชื่อเลย ตารางขึ้น "ว่าง" ทุกตัวทั้งที่หัวการ์ดบอกว่ามีคนแล้ว
 */
export function PickCard({
  sel, t, fill, seated = fill, need, seats, item, movingIds, hits, current, locked, kts, mover = '', onTable, onAssign, onChair, onRemove, onMove, listAll = false, addMode = false,
  chairPick = false, group = null, onMergeStart, onSplit, onClose,
}: {
  sel: PickTarget
  t: TableInfo
  /** ที่นั่งที่ใช้แล้ว ไม่นับคนที่กำลังจัด — ใช้คิดว่าจัดลงได้ไหม (ว่าง/ขาด) */
  fill: number
  /** คนที่นั่งอยู่จริงตอนนี้ (นับคนที่กำลังจัดด้วย) — สี + ตัวเลข "ใช้/ทั้งหมด" ตรงกับเก้าอี้ในผัง ; ไม่ส่ง = fill */
  seated?: number
  need: number
  seats: SeatsAt | undefined
  item: ReturnType<typeof tableItemOf>
  movingIds: ReadonlySet<string>
  /** 09/12/2569 แขกที่ชื่อตรงคำค้น — แถว/ช่องที่นั่งพื้นเหลือง */
  hits?: ReadonlySet<string>
  current: boolean
  locked: boolean
  kts: boolean
  /** ชื่อคนที่กำลังจัด (ปุ่ม "ให้ … นั่งที่นั่ง N" ของเก้าอี้ว่าง) — ว่าง = ไม่มีปุ่มนั่งแทน */
  mover?: string
  onTable: (id: string) => void
  onAssign: (id: string) => void
  onChair: (id: string, chair: string) => void
  /** ไม่ส่ง = การ์ดแบบเดิม (ไม่มีรายชื่อพร้อมปุ่ม) */
  onRemove?: (partyId: string) => void
  /** 09/12/2569 ปุ่ม "ย้ายโต๊ะ" ของแต่ละรายชื่อ (แทนปุ่ม "ให้ … นั่งแทน" เดิม) */
  onMove?: (partyId: string) => void
  /** 10/12/2569 แท็บผังของงาน: รายชื่อทุกคนที่โต๊ะ + เลขที่นั่ง แม้ไม่มีปุ่ม (งานล็อก) */
  listAll?: boolean
  /** 10/12/2569 แท็บผังของงาน ไม่ได้กำลังย้ายใคร: ปุ่มล่าง = "เพิ่มแขกเข้าโต๊ะนี้" (onAssign → onAdd) ; เก้าอี้ว่างในตาราง = ดูอย่างเดียว */
  addMode?: boolean
  /** 10/12/2569 addMode + แตะเก้าอี้ว่าง = เลือกแขกนั่งเก้าอี้ตัวนั้น (onChair) — ไม่ส่ง = ช่อง "ว่าง" ดูอย่างเดียว */
  chairPick?: boolean
  /** 10/12/2569 โต๊ะนี้รวมอยู่กับโต๊ะอื่น (fix-20): หัวการ์ด = รหัสรวม + ปุ่มเลือกดูแต่ละโต๊ะในกลุ่ม */
  group?: CardGroup | null
  /** 10/12/2569 ปุ่ม "รวมโต๊ะ" (ไม่ส่ง = ไม่มีปุ่ม) */
  onMergeStart?: () => void
  /** 10/12/2569 ปุ่ม "แยกโต๊ะ" (เฉพาะโต๊ะที่รวมอยู่) */
  onSplit?: () => void
  onClose: () => void
}) {
  const st = STATE_STYLE[fillKey(seated, t.seats)]
  const s = tableStatus(t, fill, need, current, seated)
  const tableFull = seated >= t.seats
  const people = (seats?.list ?? []).filter(p => partyNeed(p, kts) > 0)
  const names = distinctShortNames(people)
  const actions = (p: SeatParty) => (!locked && onRemove ? (
    <PersonActions p={p} tableCode={t.code} canMove={!!onMove && !movingIds.has(p.id)} onRemove={onRemove} onMove={onMove} />
  ) : null)
  const head = (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-base font-bold leading-snug text-gray-900">
          โต๊ะ {group ? group.code : t.code}
          {t.title ? <span className="ml-1.5 text-sm font-normal text-gray-600">{t.title}</span> : null}
        </p>
        <p className="text-xs">
          {group && <span className="mr-1.5 font-semibold text-gray-800">โต๊ะ {t.code}</span>}
          <span className="font-semibold tabular-nums" style={{ color: st.text }}>{seated}/{t.seats}</span>
          <span className={clsx('ml-1.5', s.warn ? 'font-semibold text-red-700' : 'text-gray-600')}>{s.text}</span>
        </p>
      </div>
      <button type="button" className="btn-icon btn-icon-plain -mr-2 -mt-1 shrink-0" aria-label="ปิดการ์ด" onClick={onClose}>
        <X {...ICON_SM} />
      </button>
    </div>
  )

  // 10/12/2569 กลุ่มที่รวม: เลือกดูทีละโต๊ะ (แขก/เลขที่นั่งแยกตามโต๊ะจริง) ; ปุ่มรวม/แยกโต๊ะ
  const groupBar = group ? (
    <div className="space-y-1.5">
      <p className="text-xs text-gray-700">
        รวม {group.members.length} โต๊ะ · ใช้ <span className="font-semibold tabular-nums">{group.seated}/{group.seats}</span> ที่นั่ง — แตะเพื่อดูแต่ละโต๊ะ
      </p>
      <div role="group" aria-label={`โต๊ะในกลุ่ม ${group.code}`} className="flex flex-wrap gap-1.5">
        {group.members.map(m => (
          <button key={m.id} type="button" className="chip-toggle !gap-1.5 !px-3 tabular-nums" aria-pressed={m.id === t.id} onClick={() => onTable(m.id)}>
            <span className="font-bold">{m.code}</span>
            <span className="text-xs opacity-80">{m.seated}/{m.seats}</span>
          </button>
        ))}
      </div>
    </div>
  ) : null
  const tools = !locked && (onMergeStart || onSplit) ? (
    <div className="flex flex-wrap gap-1.5">
      {onMergeStart && (
        <button type="button" className="btn-secondary min-h-[44px] !px-3" onClick={onMergeStart}>
          <Combine {...ICON_SM} />
          {group ? 'รวมโต๊ะเพิ่ม' : 'รวมโต๊ะ'}
        </button>
      )}
      {onSplit && (
        <button type="button" className="btn-secondary min-h-[44px] !px-3" onClick={onSplit}>
          <Split {...ICON_SM} />
          แยกโต๊ะ
        </button>
      )}
    </div>
  ) : null

  // เก้าอี้ที่แตะ (มีคนแล้ว / งานล็อก)
  if (sel.chair !== null && item) {
    const who = seats?.chairs.get(sel.chair) ?? null
    const label = seatLabel(item, sel.chair) ?? sel.chair
    const range = who ? chairsText(item, partyChairs(item, who, kts)) : ''
    return (
      <div className="space-y-2">
        {head}
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
            <Armchair size={16} aria-hidden="true" className="shrink-0 text-gray-600" />
            ที่นั่ง {label}{who ? '' : ' · ว่าง'}
          </p>
          {who && (
            <p className="mt-0.5 text-sm text-gray-800">
              {partyLabel(who)} · {peopleOf(who)} คน{range ? ` · ที่นั่ง ${range}` : ''}
              {movingIds.has(who.id) && <span className="ml-1 font-semibold text-brand-700">(รายชื่อที่กำลังจัด)</span>}
            </p>
          )}
          {who && !locked && !onRemove && <p className="mt-1 text-xs text-gray-600">ที่นั่งนี้มีคนแล้ว — ไม่ย้ายใคร แตะเก้าอี้ว่างเพื่อจัด</p>}
          {who && actions(who)}
        </div>
        <div className={clsx(CARD_ACTION, 'space-y-1.5')}>
          {/* 09/12/2569 เอาคนออกแล้ว เก้าอี้ว่าง = ให้คนที่กำลังจัดนั่งตรงนี้ได้เลย */}
          {!who && !locked && onRemove && mover && (
            <button type="button" className="btn-primary w-full" onClick={() => onChair(t.id, sel.chair as string)}>
              ให้ {mover} นั่งที่นั่ง {label}
            </button>
          )}
          {!who && !locked && !mover && chairPick && (
            <button type="button" className="btn-primary w-full" onClick={() => onChair(t.id, sel.chair as string)}>
              เลือกแขกนั่งที่นั่ง {label}
            </button>
          )}
          <button type="button" className="btn-secondary w-full" onClick={() => onTable(t.id)}>ดูทั้งโต๊ะ</button>
        </div>
      </div>
    )
  }

  // ทั้งโต๊ะ: เลขที่นั่ง → ชื่อ (โต๊ะมีเลขที่นั่ง — เก้าอี้ว่างแตะจัดได้) หรือรายชื่อ (โต๊ะไม่มีเลข)
  const order = item && t.numbered ? chairsInLabelOrder(item) : []
  // นั่งโต๊ะนี้แต่ยังไม่มีเก้าอี้ (หรือไม่ครบ) — ไม่อยู่ในตาราง จึงบอกชื่อไว้ใต้ตาราง
  const unseated = order.length > 0 ? unseatedAt(item, people, kts) : []
  // 09/12/2569 รายชื่อทุกคนที่โต๊ะนี้ + ปุ่มเอาออก/ย้ายโต๊ะ (หน้าต่างเลือกโต๊ะ) — คนใช้ที่นั่งก่อน เรียงตามเลขที่นั่ง
  const roster = onRemove || listAll ? rosterOf(seats?.list ?? [], item, order, kts) : []
  const missing = new Map(unseated.map(u => [u.party.id, u.missing]))
  return (
    <div className="space-y-2">
      {head}
      {groupBar}
      {tools}
      {order.length > 0 ? (
        <ul aria-label={`ที่นั่งโต๊ะ ${t.code}`} className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {order.map(k => {
            const p = seats?.chairs.get(k) ?? null
            const label = (item && seatLabel(item, k)) ?? k
            if (p) {
              return (
                <li key={k} className={clsx('flex min-h-[44px] min-w-0 items-center gap-1 rounded-lg border px-2 py-1 text-xs',
                  movingIds.has(p.id) ? 'border-brand-400 bg-brand-50' : 'border-gray-200 bg-gray-100')}
                  style={!movingIds.has(p.id) && hits?.has(p.id) ? HIT_STYLE : undefined}>
                  <span className="shrink-0 font-bold tabular-nums text-gray-900">{label}</span>
                  <span className="min-w-0 truncate text-gray-800">{names.get(p.id) ?? p.name}</span>
                </li>
              )
            }
            return (
              <li key={k}>
                <button type="button" disabled={locked || (addMode && !chairPick)} onClick={() => onChair(t.id, k)}
                  aria-label={addMode ? (chairPick ? `ที่นั่ง ${label} ว่าง · เลือกแขกนั่งที่นี่` : `ที่นั่ง ${label} ว่าง`) : `ที่นั่ง ${label} ว่าง · จัดลงที่นั่งนี้`}
                  className="flex min-h-[44px] w-full min-w-0 items-center gap-1 rounded-lg border border-dashed bg-white px-2 py-1 text-left text-xs disabled:cursor-not-allowed disabled:opacity-60"
                  style={{ borderColor: PICK_COLOR_UI, color: PICK_COLOR_UI }}>
                  <span className="shrink-0 font-bold tabular-nums">{label}</span>
                  <span className="min-w-0 truncate">ว่าง</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : people.length > 0 ? (
        onRemove || listAll ? null : <p className="text-sm text-gray-800">{people.map(p => `${names.get(p.id) ?? p.name} (${peopleOf(p)})`).join(' · ')}</p>
      ) : roster.length === 0 ? (
        <p className="text-sm text-gray-600">ยังไม่มีใครนั่งโต๊ะนี้</p>
      ) : null}
      {roster.length > 0 && (
        <section aria-label={`คนที่โต๊ะ ${t.code}`} className="space-y-1.5">
          <p className="text-xs font-semibold text-gray-700">คนที่โต๊ะนี้ · {roster.length} รายชื่อ</p>
          <ul className="space-y-1.5">
            {roster.map(p => {
              const mine = movingIds.has(p.id)
              const use = partyNeed(p, kts) > 0
              const held = item ? partyChairs(item, p, kts) : []
              const miss = missing.get(p.id) ?? 0
              // ตัวที่เลือกไว้เกินจำนวนคนตอนนี้ = ว่างให้คนอื่นแล้ว (ยังไม่มีใครเลือก + คนกลับมาครบ = ของเขาเหมือนเดิม)
              const spare = use && item ? chairsText(item, spareChairs(item, p.chairs, partyNeed(p, kts))) : ''
              // 09/12/2569 โต๊ะเต็ม/เกินแล้ว = คนที่ไม่มีเก้าอี้นั่ง "เก้าอี้เสริม" (ในผังขึ้นป้าย "เสริม ชื่อ" กลางโต๊ะ) ; ยังมีเก้าอี้ว่าง = ยังไม่เลือกที่นั่ง
              const where = !use ? (p.rsvp === 'no' ? 'ตอบไม่มา' : 'ไม่ใช้ที่นั่ง')
                : order.length === 0 ? '' : held.length > 0
                  ? `ที่นั่ง ${chairsText(item, held)}${miss > 0 ? (tableFull ? ` · เก้าอี้เสริม ${miss} ที่` : ` · ยังขาด ${miss} ที่`) : ''}${spare ? ` · ที่นั่ง ${spare} ว่างให้คนอื่นแล้ว` : ''}`
                  : tableFull ? 'นั่งเก้าอี้เสริม (โต๊ะเต็ม)' : 'ยังไม่เลือกที่นั่ง'
              return (
                <li key={p.id} className={clsx('rounded-lg border px-2.5 py-2', mine ? 'border-brand-400 bg-brand-50' : 'border-gray-200 bg-white')}
                  style={!mine && hits?.has(p.id) ? { backgroundColor: HIT_BG_UI, borderColor: HIT_RIM_UI } : undefined}>
                  <p className="break-words text-sm font-semibold text-gray-900">
                    {partyLabel(p)}
                    {mine && <span className="ml-1 text-xs font-semibold text-brand-700">(กำลังจัด)</span>}
                  </p>
                  <p className="text-xs text-gray-600">{peopleOf(p)} คน{where ? ` · ${where}` : ''}</p>
                  {actions(p)}
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {!onRemove && !listAll && unseated.length > 0 && (
        <p className="text-sm text-gray-800">
          <span className="font-semibold">ยังไม่เลือกที่นั่ง:</span>{' '}
          {unseated.map(u => `${names.get(u.party.id) ?? u.party.name} (${u.missing} ที่)`).join(' · ')}
        </p>
      )}
      {!locked && (
        <div className={CARD_ACTION}>
          {addMode ? (
            <button type="button" className="btn-primary w-full" onClick={() => onAssign(t.id)}>
              <UserPlus {...ICON_SM} />
              เพิ่มแขกเข้าโต๊ะนี้
            </button>
          ) : (
            <button type="button" className="btn-primary w-full" disabled={current} onClick={() => onAssign(t.id)}>
              {current ? 'อยู่โต๊ะนี้แล้ว' : t.numbered ? 'จัดลงโต๊ะนี้ (เลือกที่นั่งให้อัตโนมัติ)' : 'จัดลงโต๊ะนี้'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** คนที่โต๊ะนี้: ใช้ที่นั่งก่อน → เลขที่นั่งน้อยก่อน (ยังไม่เลือกที่นั่งไว้ท้าย) → ชื่อ */
function rosterOf(list: readonly SeatParty[], item: ReturnType<typeof tableItemOf>, order: readonly string[], kts: boolean): SeatParty[] {
  const idx = new Map(order.map((k, i) => [k, i]))
  const firstAt = (p: SeatParty): number => {
    const ks = item ? partyChairs(item, p, kts) : []
    return ks.reduce((m, k) => Math.min(m, idx.get(k) ?? Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER)
  }
  const uses = (p: SeatParty): number => (partyNeed(p, kts) > 0 ? 0 : 1)
  return list.slice().sort((a, b) => uses(a) - uses(b) || firstAt(a) - firstAt(b) || a.name.localeCompare(b.name, 'th'))
}

/** ปุ่มของแต่ละรายชื่อในการ์ด: เอาออกจากโต๊ะ / ย้ายโต๊ะ (แตะโต๊ะปลายทางต่อ) */
function PersonActions({
  p, tableCode, canMove, onRemove, onMove,
}: {
  p: SeatParty
  tableCode: string
  canMove: boolean
  onRemove: (id: string) => void
  onMove?: (id: string) => void
}) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      <button type="button" className="btn-secondary min-h-[44px] !px-3" aria-label={`เอา ${partyLabel(p)} ออกจากโต๊ะ ${tableCode}`} onClick={() => onRemove(p.id)}>
        <UserMinus {...ICON_SM} />
        เอาออก
      </button>
      {canMove && onMove && (
        <button type="button" className="btn-primary min-h-[44px] !px-3" aria-label={`ย้าย ${partyLabel(p)} ไปโต๊ะอื่น`} onClick={() => onMove(p.id)}>
          <MoveRight {...ICON_SM} />
          ย้ายโต๊ะ
        </button>
      )}
    </div>
  )
}

function Tile({
  t, fill, seated = fill, need, current, suggestion, found, disabled, onPick,
}: {
  t: TableInfo
  /** ใช้แล้ว ไม่นับคนที่กำลังจัด — คิดว่าง/ขาด */
  fill: number
  /** คนที่นั่งอยู่จริงตอนนี้ — สี + ตัวเลข + แถบ ; ไม่ส่ง = fill */
  seated?: number
  need: number
  current: boolean
  suggestion?: Suggestion
  /** 09/12/2569 ชื่อแขกที่ตรงคำค้นที่นั่งโต๊ะนี้ */
  found?: readonly string[]
  disabled: boolean
  onPick: (id: string) => void
}) {
  const st = STATE_STYLE[fillKey(seated, t.seats)]
  const { text: status, warn } = tableStatus(t, fill, need, current, seated)
  return (
    <button
      type="button"
      disabled={disabled || current}
      onClick={() => onPick(t.id)}
      data-pick-tile={t.id}
      aria-label={`โต๊ะ ${t.code}${t.title ? ` ${t.title}` : ''} · ${seated}/${t.seats} · ${status}${found?.length ? ` · พบ ${found.join(', ')}` : ''}${suggestion ? ` · ${suggestion.reasons.join(' · ')}` : ''}`}
      className={clsx(
        'flex min-h-[64px] min-w-0 flex-col gap-1 rounded-lg border bg-white py-2 pl-3 pr-2 text-left transition-colors',
        'border-gray-200 [@media(hover:hover)]:hover:border-gray-350 [@media(hover:hover)]:hover:bg-gray-50 active:bg-gray-100',
        'disabled:cursor-not-allowed',
        current && 'bg-gray-50 opacity-70',
      )}
      style={{
        borderLeftWidth: 5, borderLeftColor: t.colors.swatch,
        // ชื่อตรงคำค้น: ขอบอีก 3 ด้านสีเหลืองเข้ม (เขียนทีละด้าน ไม่ปนกับ shorthand)
        ...(found?.length ? {
          borderTopWidth: 2, borderRightWidth: 2, borderBottomWidth: 2,
          borderTopColor: HIT_RIM_UI, borderRightColor: HIT_RIM_UI, borderBottomColor: HIT_RIM_UI,
        } : {}),
      }}
    >
      <span className="flex w-full items-baseline justify-between gap-1">
        <span className="min-w-0 truncate text-base font-bold leading-tight" style={{ color: t.colors.text }}>{t.code}</span>
        <span className="shrink-0 text-xs font-semibold tabular-nums" style={{ color: st.text }}>{seated}/{t.seats}</span>
      </span>
      <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-gray-150">
        <span className="grow-x block h-full rounded-full" style={{ width: `${fillPct(seated, t.seats)}%`, backgroundColor: st.rim }} />
      </span>
      <span className={clsx('flex w-full items-center gap-1 text-xs', warn ? 'font-semibold text-red-700' : 'text-gray-600')}>
        <span className="min-w-0 truncate">{status}</span>
        {t.numbered && <Armchair size={13} aria-hidden="true" className="ml-auto shrink-0 text-gray-500" />}
      </span>
      {found && found.length > 0 && (
        <span className="line-clamp-2 w-full break-words rounded px-1 text-xs font-semibold" style={HIT_STYLE}>พบ: {found.join(', ')}</span>
      )}
      {t.title && !suggestion && <span className="w-full truncate text-xs text-gray-500">{t.title}</span>}
      {suggestion && suggestion.reasons.length > 0 && (
        <span className="w-full text-xs font-medium leading-snug text-brand-700">{suggestion.reasons.join(' · ')}</span>
      )}
    </button>
  )
}
