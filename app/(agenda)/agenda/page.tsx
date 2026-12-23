import type { Metadata } from 'next'
import { AGENDA_SHOP_NAME, isAgendaDay, type AgendaResult } from '@/lib/agenda'
import { agendaCall, agendaFail, agendaResult } from '@/lib/agendaClient'
import { requireAgenda } from '@/lib/auth/permissions'
import { bangkokTodayKey } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'
import { monthGridRange, monthOfDay } from '@/components/rental/calendar/dates'
import AgendaApp from '@/components/agenda/AgendaApp'
import RememberDevice from '@/components/agenda/RememberDevice'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { absolute: AGENDA_SHOP_NAME } }

type Search = { d?: string | string[]; add?: string | string[]; remember?: string | string[] }

// /agenda?d=YYYY-MM-DD[&add=1][&remember=1] — ตารางงานของผู้ที่เข้าสู่ระบบ (ฐานข้อมูลให้เฉพาะงานของตัวเอง + ของคนที่ใช้ตารางร่วมกัน)
// - add=1 = เปิดแผ่นเพิ่มงานทันที · remember=1 = มาจาก widget บนเครื่องที่ยังไม่ได้จำ → การ์ด "จำเครื่องนี้ไว้"
//   มาพร้อมกัน: พิมพ์งานก่อน ปิดแผ่นแล้วค่อยเห็นการ์ด (การ์ดจึงไม่ต้องเปิดแผ่นเพิ่มงานซ้ำ — add={false})
// - ยังไม่ได้รัน SQL / อ่านไม่ได้ → ส่งผลที่ผิดพลาดให้ AgendaApp บอกวิธีแก้ ไม่พังทั้งหน้า
export default async function AgendaPage({ searchParams }: { searchParams: Search }) {
  await requireAgenda()
  const today = bangkokTodayKey()
  const day = isAgendaDay(searchParams.d) ? searchParams.d : today
  const range = monthGridRange(monthOfDay(day))
  const { fn, args } = agendaCall({ op: 'list', ...range })
  let initial: AgendaResult
  try {
    const { data, error } = await createClient().rpc(fn, args)
    initial = error ? agendaFail(error) : agendaResult('list', data)
  } catch (err) {
    initial = agendaFail(err)
  }
  return (
    <AgendaApp
      mode="staff"
      today={today}
      initialDay={day}
      initialAdd={searchParams.add === '1'}
      range={range}
      initial={initial}
      banner={searchParams.remember === '1' ? <RememberDevice day={day} add={false} /> : undefined}
    />
  )
}
