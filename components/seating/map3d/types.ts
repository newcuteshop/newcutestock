// ===== ร้านผังงานแต่ง: ข้อมูลที่ปุ่ม "ดู 3 มิติ" ส่งให้ผัง 3 มิติ (ชนิดอย่างเดียว ไม่มีโค้ดตอนรัน) =====
// guest = หน้าแขก: แผนที่สาธารณะชุดเดียวกับผัง 2 มิติ + โต๊ะที่เน้น + ที่นั่งของแขก
// staff = หลังร้าน (แท็บผังของงาน / ผังสถานที่): ผังทั้งหมด (รวมของที่ซ่อนจากแขก) ไม่มีโต๊ะเน้น
import type { LayoutDoc, SeatPublicChair, SeatPublicItem, SeatPublicMate } from '@/lib/seating'

export type Map3dSource =
  | {
      kind: 'guest'
      map: { room: { w: number; d: number }; view_rot: number; items: readonly SeatPublicItem[] }
      highlightId: string | null
      /** ป้ายหมุดแทน "โต๊ะของคุณ · รหัส" (หน้า QR โต๊ะ) */
      highlightLabel?: string
      chairs?: readonly SeatPublicChair[] | null
      /** 09/12/2569 เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว — ป้ายชื่อที่เก้าอี้ของโต๊ะที่เน้น */
      mates?: readonly SeatPublicMate[] | null
    }
  | { kind: 'staff'; doc: Pick<LayoutDoc, 'room' | 'view_rot' | 'items'>; title?: string }

/** ทิศที่ผัง 3 มิติมองอยู่ (หัวจอบอก "มองจากทางเข้า" เฉพาะตอนจริง) — fromGate = ทิศเริ่มต้นมองจากทางเข้า, rotated = หมุนออกไปเกิน 20° */
export interface Map3dHeading { fromGate: boolean; rotated: boolean }

/**
 * 09/12/2569 หน้าต่างเลือกโต๊ะของหลังร้าน (PickViewer): ต่อโต๊ะ 1 ตัว — สีความเต็ม (STATE_STYLE ชุดเดียวกับรายการ) + เก้าอี้ที่มีคนแล้ว
 * (key = รหัสเก้าอี้, label = เลขที่นั่ง, name = ชื่อสั้นในโต๊ะ, party = id กลุ่มแขก)
 */
export interface PickTableMark {
  fill: string
  rim: string
  /** 09/12/2569 สีตัวหนังสือรหัสโต๊ะบนพื้นสถานะ (เต็ม/เกิน = ขาว) ; ไม่มี = สีเดิมของป้าย */
  ink?: string
  /** hit = ชื่อตรงคำค้น (09/12/2569) — ป้ายเหลือง */
  seats: readonly { key: string; label: string; name: string; party: string; hit?: boolean }[]
  /** 09/12/2569 คนที่โต๊ะนี้ที่ไม่มีเก้าอี้ในผัง (โต๊ะเกิน) — ป้าย "เสริม ชื่อ" กลางโต๊ะ ; full = ไม่มีเก้าอี้ว่างแล้ว */
  extra?: readonly { name: string; party: string; n: number; full: boolean; hit?: boolean }[]
}
/**
 * สิ่งที่แตะในผัง: โต๊ะ (chair = null) หรือเก้าอี้ของโต๊ะนั้น
 * info (09/12/2569) = แตะป้าย "เลข ชื่อ" ของเก้าอี้ที่มีคนแล้ว — ดูข้อมูลอย่างเดียว ไม่จัดใคร
 */
export interface PickTarget { tableId: string; chair: string | null; info?: boolean }
