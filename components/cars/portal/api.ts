// หน้าลูกค้า /my-car: คุยกับ POST /api/my-car และจำค่าในเครื่องนี้ (เบอร์ 4 ตัวที่ถูก / เคยกดแชร์ตำแหน่ง)
import type { MyCarOp } from '@/lib/carsLink'

export const OFFLINE_MSG = 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง'
const TIMEOUT_MS = 20_000

export type Answer = { ok: true; data: unknown } | { ok: false; message: string; stale: boolean }

const SLIP_TIMEOUT_MS = 60_000 // รูปใหญ่กว่าคำสั่งอื่น เน็ตมือถือช้าได้

/** ไม่ throw ; stale = ร้านแก้สัญญาหลังจากเปิดหน้านี้ */
export const postMyCar = (op: MyCarOp): Promise<Answer> =>
  post({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op), keepalive: op.op === 'stop' }, TIMEOUT_MS) // keepalive: กดหยุดแชร์แล้วปิดหน้าทันที คำสั่งยังไปถึง
/** แนบสลิป (รูปที่ย่อแล้ว) ; id เดิมส่งซ้ำได้ ไม่เกิดรายการซ้ำ */
export interface SlipInput { id: string; blob: Blob; kind: 'book' | 'rest'; amount: number }
export function postSlip(token: string, pin: string, p: SlipInput): Promise<Answer> {
  const f = new FormData()
  for (const [k, v] of Object.entries({ token, pin, id: p.id, kind: p.kind, amount: String(p.amount) })) f.append(k, v)
  f.append('file', p.blob, 'slip')
  return post({ body: f }, SLIP_TIMEOUT_MS)
}

async function post(init: RequestInit, ms: number): Promise<Answer> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch('/api/my-car', { method: 'POST', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl.signal, ...init })
    const b = (await res.json()) as { ok?: unknown; data?: unknown; message?: unknown; stale?: unknown } | null
    if (b?.ok === true) return { ok: true, data: b.data }
    return { ok: false, message: typeof b?.message === 'string' && b.message ? b.message : OFFLINE_MSG, stale: b?.stale === true }
  } catch {
    return { ok: false, message: OFFLINE_MSG, stale: false }
  } finally {
    clearTimeout(timer)
  }
}

/** pin = จำแค่จนปิดแท็บ (sessionStorage) ; share = เคยกดยอมแชร์จากเครื่องนี้ ; stop = กดหยุดแล้วแต่ยังแจ้งร้านไม่สำเร็จ */
export interface Memory { pin?: string; share?: true; stop?: true }
type Box = 'localStorage' | 'sessionStorage'
const keyOf = (token: string) => `my-car:${token}`

function readBox(box: Box, token: string): Record<string, unknown> {
  try {
    return (JSON.parse(window[box].getItem(keyOf(token)) ?? '{}') as Record<string, unknown> | null) ?? {}
  } catch {
    return {}
  }
}
function writeBox(box: Box, token: string, value: Memory): void {
  try {
    const next = JSON.stringify(value)
    if (next === '{}') window[box].removeItem(keyOf(token))
    else window[box].setItem(keyOf(token), next)
  } catch {
    // โหมดส่วนตัว / พื้นที่เต็ม
  }
}

export function readMemory(token: string): Memory {
  const { pin } = readBox('sessionStorage', token), o = readBox('localStorage', token)
  return {
    ...(typeof pin === 'string' && /^[0-9]{4}$/.test(pin) ? { pin } : {}),
    ...(o.share === true ? { share: true as const } : {}),
    ...(o.stop === true ? { stop: true as const } : {}),
  }
}

/** ค่า undefined = ลืมช่องนั้น ; เบราว์เซอร์ไม่ให้จำ = ใช้ต่อได้ แค่ต้องใส่เบอร์ใหม่ครั้งหน้า */
export function patchMemory(token: string, patch: Memory): void {
  const { pin, ...flags } = { ...readMemory(token), ...patch }
  writeBox('sessionStorage', token, { pin })
  writeBox('localStorage', token, flags)
}
