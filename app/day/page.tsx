import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { DAY_TOKEN_RE, isAgendaDay } from '@/lib/agenda'
import { agendaDb, dayLoginUrl, runAgendaOp } from '@/lib/agendaServer'
import { DAY_COOKIE } from '@/lib/auth/entry-gate'
import { bangkokTodayKey } from '@/lib/format'
import { monthGridRange, monthOfDay } from '@/components/rental/calendar/dates'
import AgendaApp from '@/components/agenda/AgendaApp'
import DayDoor from '@/components/agenda/DayDoor'

// /day?d=YYYY-MM-DD[&add=1][#k=w_…] — widget บนไอโฟนเปิดหน้านี้: เห็นตารางงานทันที ไม่ต้องใส่รหัส (add=1 = เปิดฟอร์มเพิ่มงานเลย)
// - มีคุกกี้ที่ใช้ได้ (เคยกดจำเครื่อง หรือเคยแตะ widget) → แสดงตารางงานเลย
// - ไม่มีคุกกี้ / โทเคนถูกยกเลิก → DayDoor: มีกุญแจของ widget หลัง # = แลกเป็นคุกกี้แล้วเปิดต่อเอง (Safari โหมดส่วนตัวลืมคุกกี้ทุกแท็บ ก็ยังเข้าได้)
//   ไม่มีกุญแจ/ถูกยกเลิก = บอกเหตุ + ปุ่มเข้าสู่ระบบ แล้วกลับมาที่ /agenda วันเดิม (ที่นั่นถามว่าจะจำเครื่องนี้ไหม — RememberDevice)
// - off=1 = widget รู้แล้วว่าโค้ดของมันถูกยกเลิก → ไปประตูเสมอ แม้เครื่องนี้มีคุกกี้ของอันอื่น (จะได้เห็นวิธีสร้างโค้ดใหม่)
// - ถามฐานข้อมูลครั้งเดียว (agd_list): ได้ทั้งคำตอบว่าโทเคนใช้ได้ไหมและงานของเดือนนั้น → เปิดเร็วที่สุด
// - ฐานข้อมูลล่ม/ยังไม่รัน SQL ≠ โทเคนผิด: ส่งผลที่ผิดพลาดให้ AgendaApp แสดงพร้อมปุ่มลองใหม่ ไม่พาไปหน้าเข้าสู่ระบบ
// - ต่ออายุคุกกี้ทำใน middleware.ts (หน้า server component ตั้งคุกกี้ไม่ได้)
export const dynamic = 'force-dynamic'
// manifest ของ NEWCUTE เริ่มที่ /login → ตัดออก ไอคอนที่เพิ่มลงหน้าจอโฮมจึงเปิดตารางงานตรงๆ
// (ต้องอยู่ที่ page: Next 14 ใส่ manifest ของ app/ ซ้ำให้ layout ของโฟลเดอร์ชั้นแรก)
export const metadata: Metadata = { manifest: null }

type Search = { d?: string | string[]; add?: string | string[]; off?: string | string[] }

export default async function DayPage({ searchParams }: { searchParams: Search }) {
  const today = bangkokTodayKey()
  const day = isAgendaDay(searchParams.d) ? searchParams.d : today
  const add = searchParams.add === '1'

  const token = cookies().get(DAY_COOKIE)?.value ?? ''
  const door = <DayDoor day={day} add={add} loginUrl={dayLoginUrl(day, add)} />
  if (searchParams.off === '1' || !DAY_TOKEN_RE.test(token)) return door

  const range = monthGridRange(monthOfDay(day))
  const initial = await runAgendaOp(agendaDb, { op: 'list', ...range }, token)
  if (!initial.ok && initial.signin) return door

  return <AgendaApp mode="device" today={today} initialDay={day} initialAdd={add} range={range} initial={initial} />
}
