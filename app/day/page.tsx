import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { DEVICE_TOKEN_RE, isAgendaDay } from '@/lib/agenda'
import { agendaDb, dayLoginUrl, runAgendaOp } from '@/lib/agendaServer'
import { DAY_COOKIE } from '@/lib/auth/entry-gate'
import { bangkokTodayKey } from '@/lib/format'
import { monthGridRange, monthOfDay } from '@/components/rental/calendar/dates'
import AgendaApp from '@/components/agenda/AgendaApp'

// /day?d=YYYY-MM-DD[&add=1] — widget บนไอโฟนเปิดหน้านี้: เครื่องที่จำไว้เห็นตารางงานทันที ไม่ต้องใส่รหัส (add=1 = เปิดฟอร์มเพิ่มงานเลย)
// - ไม่มีคุกกี้ / โทเคนถูกยกเลิก → หน้าเข้าสู่ระบบ แล้วกลับมาที่ /agenda วันเดิม (ที่นั่นถามว่าจะจำเครื่องนี้ไหม — RememberDevice)
// - ถามฐานข้อมูลครั้งเดียว (agd_list): ได้ทั้งคำตอบว่าโทเคนใช้ได้ไหมและงานของเดือนนั้น → เปิดเร็วที่สุด
// - ฐานข้อมูลล่ม/ยังไม่รัน SQL ≠ โทเคนผิด: ส่งผลที่ผิดพลาดให้ AgendaApp แสดงพร้อมปุ่มลองใหม่ ไม่พาไปหน้าเข้าสู่ระบบ
// - ต่ออายุคุกกี้ทำใน middleware.ts (หน้า server component ตั้งคุกกี้ไม่ได้)
// ห้ามเพิ่ม loading.tsx ใต้โฟลเดอร์นี้: หน้าจะเริ่มส่งก่อนรู้ผล redirect กลายเป็นหน้าว่างแวบหนึ่งแทน 307
export const dynamic = 'force-dynamic'
// manifest ของ NEWCUTE เริ่มที่ /login → ตัดออก ไอคอนที่เพิ่มลงหน้าจอโฮมจึงเปิดตารางงานตรงๆ
// (ต้องอยู่ที่ page: Next 14 ใส่ manifest ของ app/ ซ้ำให้ layout ของโฟลเดอร์ชั้นแรก)
export const metadata: Metadata = { manifest: null }

type Search = { d?: string | string[]; add?: string | string[] }

export default async function DayPage({ searchParams }: { searchParams: Search }) {
  const today = bangkokTodayKey()
  const day = isAgendaDay(searchParams.d) ? searchParams.d : today
  const add = searchParams.add === '1'

  const token = cookies().get(DAY_COOKIE)?.value ?? ''
  if (!DEVICE_TOKEN_RE.test(token)) redirect(dayLoginUrl(day, add))

  const range = monthGridRange(monthOfDay(day))
  const initial = await runAgendaOp(agendaDb, { op: 'list', ...range }, token)
  if (!initial.ok && initial.signin) redirect(dayLoginUrl(day, add))

  return <AgendaApp mode="device" today={today} initialDay={day} initialAdd={add} range={range} initial={initial} />
}
