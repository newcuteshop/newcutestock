import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isSeatingManager, requireSeating } from '@/lib/auth/permissions'
import EventShell, { type SeatEventTab } from '@/components/seating/event/EventShell'

// หน้างาน 1 งาน (/seating/events/<id>?tab=layout|guests|onsite|envelopes|plan|print|summary) — ข้อมูลโหลดฝั่ง client (EventStore)
// - เรียก requireSeating ซ้ำแม้ layout เรียกแล้ว (getSession แคชในคำขอเดียว) ; ผู้จัดการ = canManage (ปุ่มเก็บถาวร/ลบ/เปลี่ยนลิงก์)
// - id ไม่ใช่ uuid → notFound() (not-found.tsx ในกรอบหลังร้าน) ; ?tab= ไม่รู้จัก/ไม่มี = แท็บผัง
export const metadata: Metadata = { title: { absolute: 'งานแต่ง · ผังที่นั่ง' } }
export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// ชุดเดียวกับ SEAT_EVENT_TABS ใน EventShell (ไฟล์ 'use client' — หน้า server เรียกค่า/ฟังก์ชันจากไฟล์นั้นไม่ได้ จึงเขียนซ้ำไว้ที่นี่ ;
// tools/seat-tests/plan-shell.test.mjs ตรวจว่าสองชุดตรงกัน) — 15/12/2569 +plan (แท็บ "วางแผนงาน")
const TABS: readonly SeatEventTab[] = ['layout', 'guests', 'onsite', 'envelopes', 'plan', 'print', 'summary']

export default async function SeatEventPage({
  params, searchParams,
}: {
  params: { id: string }
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const session = await requireSeating()
  const id = String(params.id ?? '').toLowerCase()
  if (!UUID_RE.test(id)) notFound()
  const raw = Array.isArray(searchParams.tab) ? searchParams.tab[0] : searchParams.tab
  const tab: SeatEventTab = raw && (TABS as readonly string[]).includes(raw) ? (raw as SeatEventTab) : 'layout'
  return <EventShell key={id} eventId={id} canManage={isSeatingManager(session)} initialTab={tab} />
}
