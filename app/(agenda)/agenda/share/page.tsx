import type { Metadata } from 'next'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { AGENDA_SHOP_NAME, type AgendaTeam } from '@/lib/agenda'
import { AGENDA_GENERIC_MSG, agendaTeamFail, parseAgendaTeam } from '@/lib/agendaClient'
import { requireAgenda } from '@/lib/auth/permissions'
import { createClient } from '@/lib/supabase/server'
import ShareClient from './ShareClient'

export const dynamic = 'force-dynamic'

const TITLE = 'ใช้ร่วมกัน'
const SUBTITLE = 'เลือกคนที่ใช้ตารางงานเดียวกับคุณ เห็นและแก้งานของกันได้'

export const metadata: Metadata = { title: { absolute: `${TITLE} · ${AGENDA_SHOP_NAME}` } }

// คนที่ใช้ตารางร่วมกับผู้ที่เข้าสู่ระบบอยู่ (แอดมินได้รายชื่อคนที่เพิ่มได้ด้วย — ฐานข้อมูลตัดสินเองทั้งหมด)
export default async function AgendaSharePage() {
  await requireAgenda()

  let team: AgendaTeam | null = null
  let problem = ''
  try {
    const { data, error } = await createClient().rpc('agd_team_get')
    if (error) {
      const fail = agendaTeamFail(error)
      if (fail.missing) return <MigrationNotice title={TITLE} subtitle={SUBTITLE} message={fail.message} />
      problem = fail.message
    } else {
      team = parseAgendaTeam(data)
      if (!team) problem = AGENDA_GENERIC_MSG
    }
  } catch (err) {
    problem = agendaTeamFail(err).message
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">{TITLE}</h1>
          <p className="page-subtitle">{SUBTITLE}</p>
        </div>
      </div>
      <ShareClient team={team} problem={problem} />
    </div>
  )
}
