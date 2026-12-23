'use server'
import { createClient } from '@/lib/supabase/server'
import { getSession, isAgendaStaff } from '@/lib/auth/permissions'
import { AGENDA_GENERIC_MSG, AGENDA_SIGNIN_MSG, agendaTeamFail } from '@/lib/agendaClient'
import { UUID_RE } from '@/lib/agendaServer'

// เพิ่มคนเข้าตารางร่วม / เอาออก / เลิกเอง — ทำในนามผู้ที่เข้าสู่ระบบอยู่ (ฐานข้อมูลตรวจสิทธิ์และกลุ่มซ้ำ)
// ไม่มีคำสั่งไหนแตะงานในตาราง: เปลี่ยนแค่ว่าใครเห็นงานของใคร

type Result = { ok: true } | { ok: false; message: string }
const fail = (message: string): Result => ({ ok: false, message })

async function change(fn: 'agd_team_add' | 'agd_team_off', id: string): Promise<Result> {
  try {
    const session = await getSession()
    if (!session) return fail(AGENDA_SIGNIN_MSG)
    if (!isAgendaStaff(session)) return fail('ไม่มีสิทธิ์ใช้ตารางงาน')
    if (fn === 'agd_team_add' && session.role !== 'admin') return fail('เฉพาะแอดมินเพิ่มคนได้')
    if (typeof id !== 'string' || !UUID_RE.test(id)) return fail(AGENDA_GENERIC_MSG)
    const { error } = await createClient().rpc(fn, { p_user: id })
    return error ? fail(agendaTeamFail(error).message) : { ok: true }
  } catch (err) {
    return fail(agendaTeamFail(err).message)
  }
}

/** แอดมินเพิ่มคนให้ใช้ตารางเดียวกับตัวเอง */
export async function addTeamMemberAction(id: string): Promise<Result> {
  return change('agd_team_add', id)
}

/** เอาคนในกลุ่มออก (แอดมิน) หรือเลิกใช้ร่วมกันเอง (ทุกคน) ; ออกไปก่อนแล้ว = ผลเหมือนกัน ถือว่าสำเร็จ */
export async function removeTeamMemberAction(id: string): Promise<Result> {
  return change('agd_team_off', id)
}
