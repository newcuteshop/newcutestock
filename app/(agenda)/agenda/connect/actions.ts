'use server'
import { cookies, headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getSession, isAgendaStaff } from '@/lib/auth/permissions'
import { DAY_COOKIE, dayCookieOptions } from '@/lib/auth/entry-gate'
import { DEVICE_TOKEN_RE, WIDGET_TOKEN_RE } from '@/lib/agenda'
import { AGENDA_GENERIC_MSG, AGENDA_SIGNIN_MSG, agendaFail } from '@/lib/agendaClient'
import { DAY_ID_COOKIE, UUID_RE, deviceLabel, parseAgendaLinks } from '@/lib/agendaServer'

// จำเครื่องนี้ / สร้างลิงก์เชื่อม widget / ยกเลิก — ทำในนามผู้ที่เข้าสู่ระบบอยู่ (ฐานข้อมูลตรวจสิทธิ์และความเป็นเจ้าของซ้ำ)
// โทเคนของเครื่องไม่ถูกส่งกลับไปให้ JavaScript ของหน้าเลย: เซิร์ฟเวอร์ใส่เป็นคุกกี้ HttpOnly ให้ตรงๆ
// ส่วนโทเคนของลิงก์เชื่อมต้องแสดงให้เจ้าของคัดลอก 1 ครั้ง (ฐานข้อมูลเก็บแค่ sha256 เปิดดูซ้ำไม่ได้)

type Fail = { ok: false; message: string }
/** แอปที่จะใช้กุญแจ: scriptable = โค้ดของแอป Scriptable · claude = ลิงก์เชื่อมของแอป Claude */
export type WidgetApp = 'scriptable' | 'claude'
const fail = (message: string): Fail => ({ ok: false, message })

async function notAllowed(): Promise<Fail | null> {
  const session = await getSession()
  if (!session) return fail(AGENDA_SIGNIN_MSG)
  return isAgendaStaff(session) ? null : fail('ไม่มีสิทธิ์ใช้ตารางงาน')
}

/** คุกกี้เลขที่ของเครื่องนี้ (ใช้แค่หน้า /agenda/*) — อายุเท่าคุกกี้โทเคน */
const idCookie = (value: string, maxAge?: number) => ({ name: DAY_ID_COOKIE, value, ...dayCookieOptions(maxAge), path: '/agenda' })

/** จำเบราว์เซอร์นี้ → เปิด /day ได้โดยไม่ต้องใส่รหัส ; touch = จอสัมผัส (แยก iPad ออกจาก Mac ในป้ายชื่อ) */
export async function rememberDeviceAction(touch?: boolean): Promise<{ ok: true } | Fail> {
  try {
    const denied = await notAllowed()
    if (denied) return denied
    const supabase = createClient()
    const store = cookies()
    const oldId = store.get(DAY_ID_COOKIE)?.value ?? ''

    const label = deviceLabel(headers().get('user-agent'), touch === true)
    const { data: token, error } = await supabase.rpc('agd_link_new', { p_kind: 'device', p_label: label })
    if (error) return fail(agendaFail(error).message)
    if (typeof token !== 'string' || !DEVICE_TOKEN_RE.test(token)) return fail(AGENDA_GENERIC_MSG)
    store.set({ name: DAY_COOKIE, value: token, ...dayCookieOptions() })

    // เลขที่ของเครื่องที่เพิ่งสร้าง (รายการเรียงใหม่สุดก่อน) — อ่านไม่ได้ก็ไม่เป็นไร เครื่องถูกจำแล้ว แค่ไม่มีป้าย "เครื่องนี้"
    const links = parseAgendaLinks((await supabase.rpc('agd_links')).data)
    const id = links?.find(l => l.kind === 'device')?.id ?? ''
    store.set(id ? idCookie(id) : idCookie('', 0))

    // กดจำซ้ำในเครื่องเดิม → ปิดของเก่า (คุกกี้เก่าถูกทับไปแล้ว) รายการจะได้ไม่มีเครื่องเดิมหลายแถว
    // ของเก่าเป็นของผู้ใช้คนอื่นที่เคยใช้เครื่องนี้ → ฐานข้อมูลไม่ปิดให้ (ปิดได้เฉพาะของตัวเอง)
    if (UUID_RE.test(oldId) && oldId !== id) await supabase.rpc('agd_link_off', { p_id: oldId })
    return { ok: true }
  } catch (err) {
    return fail(agendaFail(err).message)
  }
}

/** ชื่อในรายการ: 'widget Scriptable · ไอโฟน' (สร้างจากคอม = ไม่บอกเครื่อง เพราะยังไม่รู้ว่าจะไปวางเครื่องไหน) */
function widgetLabel(app: WidgetApp | undefined, touch: boolean): string {
  if (app !== 'scriptable') return 'แอป Claude (widget)'
  const device = deviceLabel(headers().get('user-agent'), touch).split(' · ')[0]
  return device === 'ไอโฟน' || device === 'ไอแพด' ? `widget Scriptable · ${device}` : 'widget Scriptable'
}

/** สร้างกุญแจของ widget — คืนโทเคนให้แสดงครั้งเดียว (หน้าจอต่อเป็นโค้ด/ลิงก์เต็มจากชื่อเว็บที่เปิดอยู่) */
export async function createWidgetLinkAction(app?: WidgetApp, touch?: boolean): Promise<{ ok: true; token: string } | Fail> {
  try {
    const denied = await notAllowed()
    if (denied) return denied
    const { data: token, error } = await createClient().rpc('agd_link_new', { p_kind: 'widget', p_label: widgetLabel(app, touch === true) })
    if (error) return fail(agendaFail(error).message)
    return typeof token === 'string' && WIDGET_TOKEN_RE.test(token) ? { ok: true, token } : fail(AGENDA_GENERIC_MSG)
  } catch (err) {
    return fail(agendaFail(err).message)
  }
}

/** ยกเลิกเครื่องที่จำไว้ / ลิงก์เชื่อม — มีผลทันทีทุกที่ ; เป็นเครื่องนี้เอง = ลบคุกกี้ด้วย */
export async function forgetLinkAction(id: string): Promise<{ ok: true } | Fail> {
  try {
    const denied = await notAllowed()
    if (denied) return denied
    if (typeof id !== 'string' || !UUID_RE.test(id)) return fail(AGENDA_GENERIC_MSG)
    const { error } = await createClient().rpc('agd_link_off', { p_id: id })
    if (error) return fail(agendaFail(error).message)
    // ฐานข้อมูลตอบ false = ถูกยกเลิกไปก่อนแล้ว → ผลเหมือนกัน ถือว่าสำเร็จ
    const store = cookies()
    if (store.get(DAY_ID_COOKIE)?.value === id) {
      store.set({ name: DAY_COOKIE, value: '', ...dayCookieOptions(0) })
      store.set(idCookie('', 0))
    }
    return { ok: true }
  } catch (err) {
    return fail(agendaFail(err).message)
  }
}
