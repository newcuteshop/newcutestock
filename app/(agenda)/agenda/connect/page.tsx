import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { AGENDA_SHOP_NAME, DEVICE_TOKEN_RE, type AgendaLink } from '@/lib/agenda'
import { AGENDA_GENERIC_MSG, agendaFail } from '@/lib/agendaClient'
import { DAY_ID_COOKIE, parseAgendaLinks } from '@/lib/agendaServer'
import { requireAgenda } from '@/lib/auth/permissions'
import { DAY_COOKIE } from '@/lib/auth/entry-gate'
import { createClient } from '@/lib/supabase/server'
import ConnectClient from './ConnectClient'

export const dynamic = 'force-dynamic'

const TITLE = 'เชื่อม widget ไอโฟน'
const SUBTITLE = 'ดูงานบนหน้าจอไอโฟน แตะแล้วเข้าตารางงานได้ทันที แต่ละคนตั้งค่าจากชื่อผู้ใช้ของตัวเอง'

export const metadata: Metadata = { title: { absolute: `${TITLE} · ${AGENDA_SHOP_NAME}` } }

// เครื่องที่จำไว้ + ลิงก์เชื่อม widget ของผู้ที่เข้าสู่ระบบอยู่ (คนอื่นไม่เห็น แม้แต่แอดมิน — ฐานข้อมูลกรองด้วย auth.uid())
export default async function AgendaConnectPage() {
  await requireAgenda()

  let links: AgendaLink[] | null = null
  let problem = ''
  try {
    const { data, error } = await createClient().rpc('agd_links')
    if (error) {
      const fail = agendaFail(error)
      if (fail.missing) return <MigrationNotice title={TITLE} subtitle={SUBTITLE} message={fail.message} />
      problem = fail.message
    } else {
      links = parseAgendaLinks(data)
      if (!links) problem = AGENDA_GENERIC_MSG
    }
  } catch (err) {
    problem = agendaFail(err).message
  }

  // แถวไหนคือเบราว์เซอร์นี้: ต้องมีทั้งคุกกี้โทเคนและเลขที่ที่ยังอยู่ในรายการของผู้ใช้คนนี้
  const store = cookies()
  const id = DEVICE_TOKEN_RE.test(store.get(DAY_COOKIE)?.value ?? '') ? store.get(DAY_ID_COOKIE)?.value ?? '' : ''
  const thisId = links?.some(l => l.id === id) ? id : ''

  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">{TITLE}</h1>
          <p className="page-subtitle">{SUBTITLE}</p>
        </div>
      </div>
      <ConnectClient links={links} problem={problem} thisId={thisId} />
    </div>
  )
}
