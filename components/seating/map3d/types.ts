// ===== ร้านผังงานแต่ง: ข้อมูลที่ปุ่ม "ดู 3 มิติ" ส่งให้ผัง 3 มิติ (ชนิดอย่างเดียว ไม่มีโค้ดตอนรัน) =====
// guest = หน้าแขก: แผนที่สาธารณะชุดเดียวกับผัง 2 มิติ + โต๊ะที่เน้น + ที่นั่งของแขก
// staff = หลังร้าน (แท็บผังของงาน / ผังสถานที่): ผังทั้งหมด (รวมของที่ซ่อนจากแขก) ไม่มีโต๊ะเน้น
import type { LayoutDoc, SeatPublicChair, SeatPublicItem } from '@/lib/seating'

export type Map3dSource =
  | {
      kind: 'guest'
      map: { room: { w: number; d: number }; view_rot: number; items: readonly SeatPublicItem[] }
      highlightId: string | null
      /** ป้ายหมุดแทน "โต๊ะของคุณ · รหัส" (หน้า QR โต๊ะ) */
      highlightLabel?: string
      chairs?: readonly SeatPublicChair[] | null
    }
  | { kind: 'staff'; doc: Pick<LayoutDoc, 'room' | 'view_rot' | 'items'>; title?: string }

/** ทิศที่ผัง 3 มิติมองอยู่ (หัวจอบอก "มองจากทางเข้า" เฉพาะตอนจริง) — fromGate = ทิศเริ่มต้นมองจากทางเข้า, rotated = หมุนออกไปเกิน 20° */
export interface Map3dHeading { fromGate: boolean; rotated: boolean }
