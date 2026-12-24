'use client'
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, AlertTriangle, CalendarDays, CheckCircle2, ChevronDown, Loader2, RefreshCw, Smartphone } from 'lucide-react'
import CopyField from '@/components/integrations/CopyField'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDateTime } from '@/lib/format'
import type { AgendaLink } from '@/lib/agenda'
import { SCRIPTABLE_SCRIPT_NAME, scriptableLoader } from '@/lib/agendaWidgetCode'
import { createWidgetLinkAction, forgetLinkAction, rememberDeviceAction, type WidgetApp } from './actions'
import ScriptableSetup from './ScriptableSetup'

// ชื่อตัวเชื่อมที่ widget มองหา — ต้องพิมพ์ในแอป Claude ให้ตรงตัว
const CONNECTOR_NAME = 'Newcute Agenda'
const NET_MSG = 'เชื่อมต่อไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง'

type Part = 'device' | 'links' | WidgetApp
type Note = { part: Part; ok: boolean; text: string }
/** กุญแจที่เพิ่งสร้าง ; before = รายการที่มีอยู่ก่อนสร้าง (ยกเลิกแถวที่ไม่อยู่ในนี้ = ยกเลิกอันที่กำลังโชว์) */
type Made = { app: WidgetApp; token: string; before: string[] }

/** หน้า /agenda/connect : ส่วนที่ 1 เครื่องที่จำไว้ · ส่วนที่ 2 widget บนไอโฟน (แอป Scriptable เป็นหลัก แอป Claude พับไว้) */
export default function ConnectClient({ links, problem, thisId }: { links: AgendaLink[] | null; problem: string; thisId: string }) {
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  const [busy, setBusy] = useState('') // 'remember' | 'create-<แอป>' | id ที่กำลังยกเลิก
  const busyRef = useRef(false)
  const [asking, setAsking] = useState('') // id ที่กดยกเลิกแล้วรอยืนยัน
  const [note, setNote] = useState<Note | null>(null)
  const [made, setMade] = useState<Made | null>(null) // มีอยู่แค่ในหน้านี้ ปิด/โหลดใหม่ = หาย

  const refresh = () => startRefresh(() => router.refresh())

  if (!links) {
    return (
      <div role="alert" className="alert-err">
        <AlertCircle {...ICON_SM} />
        <div className="min-w-0 space-y-2">
          <p className="break-words">{problem}</p>
          <button type="button" onClick={refresh} disabled={refreshing} className="btn-secondary">
            <RefreshCw {...ICON_SM} className={refreshing ? 'animate-spin' : undefined} />
            โหลดใหม่
          </button>
        </div>
      </div>
    )
  }

  const devices = links.filter(l => l.kind === 'device')
  const widgets = links.filter(l => l.kind === 'widget')

  /** กดได้ทีละอย่าง ; สำเร็จ = โหลดรายการใหม่ */
  async function run<T extends { ok: true }>(key: string, part: Part, call: () => Promise<T | { ok: false; message: string }>): Promise<T | null> {
    if (busyRef.current) return null
    busyRef.current = true
    setBusy(key)
    setNote(null)
    try {
      const r = await call()
      if (!r.ok) {
        setNote({ part, ok: false, text: r.message })
        return null
      }
      refresh()
      return r
    } catch {
      setNote({ part, ok: false, text: NET_MSG })
      return null
    } finally {
      busyRef.current = false
      setBusy('')
    }
  }

  async function remember() {
    const r = await run('remember', 'device', () => rememberDeviceAction(navigator.maxTouchPoints > 1))
    if (r) setNote({ part: 'device', ok: true, text: 'จำเครื่องนี้แล้ว ครั้งต่อไปเปิดตารางงานได้เลย ไม่ต้องใส่รหัส' })
  }

  async function create(app: WidgetApp) {
    const before = widgets.map(l => l.id)
    const r = await run(`create-${app}`, app, () => createWidgetLinkAction(app, navigator.maxTouchPoints > 1))
    if (r) setMade({ app, token: r.token, before })
  }
  const madeFor = (app: WidgetApp) => (made?.app === app ? made.token : '')
  const code = madeFor('scriptable') && scriptableLoader(window.location.origin, madeFor('scriptable'))
  const link = madeFor('claude') && `${window.location.origin}/api/mcp/agenda/${madeFor('claude')}`

  async function forget(l: AgendaLink) {
    const part: Part = l.kind === 'device' ? 'device' : 'links'
    const r = await run(l.id, part, () => forgetLinkAction(l.id))
    if (!r) return
    setAsking('')
    setNote({ part, ok: true, text: l.kind === 'device' ? 'ยกเลิกเครื่องนั้นแล้ว' : 'ยกเลิกแล้ว' })
    if (l.kind === 'widget' && made && !made.before.includes(l.id)) setMade(null)
  }

  const noteOf = (part: Part) => note?.part === part && (
    <div role={note.ok ? 'status' : 'alert'} className={note.ok ? 'alert-ok' : 'alert-err'}>
      {note.ok ? <CheckCircle2 {...ICON_SM} /> : <AlertCircle {...ICON_SM} />}
      <span className="min-w-0 break-words">{note.text}</span>
    </div>
  )

  const rows = (list: AgendaLink[], empty: string) => list.length === 0
    ? <p className="text-sm text-gray-500">{empty}</p>
    : (
      <ul className="divide-y divide-gray-200 border-y border-gray-200">
        {list.map(l => (
          <li key={l.id} className="py-3">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-gray-900">
                  <span className="min-w-0 break-words">{l.label || (l.kind === 'device' ? 'เครื่อง' : 'widget')}</span>
                  {l.id === thisId && <span className="chip">เครื่องนี้</span>}
                </p>
                <p className="mt-0.5 text-[13px] text-gray-500">
                  {l.last_used_at ? `ใช้ล่าสุด ${formatThaiDateTime(l.last_used_at)}` : 'ยังไม่เคยใช้'}
                  {' · '}เพิ่มเมื่อ {formatThaiDateTime(l.created_at)}
                </p>
              </div>
              {asking !== l.id && (
                <button
                  type="button"
                  onClick={() => { setAsking(l.id); setNote(null) }}
                  disabled={busy !== ''}
                  aria-label={`ยกเลิก ${l.label}`}
                  className="btn-secondary shrink-0"
                >
                  ยกเลิก
                </button>
              )}
            </div>
            {asking === l.id && (
              <div className="panel mt-3 space-y-3 p-3">
                <p className="text-sm text-gray-700">
                  {l.kind === 'device'
                    ? `เครื่องที่เลือกจะเปิดตารางงานไม่ได้จนกว่าจะเข้าสู่ระบบใหม่ งานในตารางยังอยู่ครบ${widgets.length > 0 ? ' ถ้าเครื่องนั้นมี widget ด้วย ต้องยกเลิกใน "widget ที่ใช้อยู่" ด้านล่างอีกรายการ ไม่อย่างนั้นแตะ widget แล้วยังเข้าได้' : ''}`
                    : `widget ที่ใช้โค้ดหรือลิงก์นี้จะไม่แสดงงานอีก และแตะแล้วต้องเข้าสู่ระบบ งานในตารางยังอยู่ครบ${devices.length > 0 ? ' ถ้าเครื่องนั้นอยู่ใน "เครื่องที่จำไว้" ด้านบน ต้องยกเลิกตรงนั้นด้วย ไม่อย่างนั้นยังเปิดตารางงานได้' : ''}`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" autoFocus onClick={() => void forget(l)} disabled={busy !== ''} className="btn-danger">
                    {busy === l.id && <Loader2 {...ICON_SM} className="animate-spin" />}
                    ยืนยันยกเลิก
                  </button>
                  <button type="button" onClick={() => setAsking('')} disabled={busy !== ''} className="btn-secondary">เก็บไว้</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    )

  return (
    <>
      <section aria-labelledby="agd-devices" className="card space-y-4 p-4 sm:p-5">
        <div>
          <h2 id="agd-devices" className="section-title"><Smartphone {...ICON_SM} />เครื่องที่จำไว้</h2>
          <p className="mt-1 text-sm leading-relaxed text-gray-600">
            เครื่องในรายการนี้เปิดตารางงานได้เลย ไม่ต้องใส่รหัส และเปิดได้เฉพาะตารางงาน
            iPhone ที่มี widget ของ Scriptable แตะแล้วเข้าได้เลย ไม่ต้องกดจำเครื่อง
            ถ้าเครื่องหายหรือเลิกใช้ ให้ยกเลิกทั้งในรายการนี้ และใน &ldquo;widget ที่ใช้อยู่&rdquo; ด้านล่าง
          </p>
        </div>
        {noteOf('device')}
        {rows(devices, 'ยังไม่มีเครื่องที่จำไว้')}
        {!thisId && (
          <button type="button" onClick={() => void remember()} disabled={busy !== ''} className="btn-primary w-full sm:w-auto">
            {busy === 'remember' && <Loader2 {...ICON_SM} className="animate-spin" />}
            จำเครื่องนี้
          </button>
        )}
        <p className="text-[13px] leading-relaxed text-gray-500">
          แตะ widget แล้วยังถามรหัสอยู่ ให้เปิดแอป Scriptable กด {SCRIPTABLE_SCRIPT_NAME} 1 ครั้ง แล้วรอ widget อัปเดต
          ถ้ายังถามอีก แปลว่าโค้ดถูกยกเลิกแล้ว ให้สร้างโค้ดใหม่ด้านล่าง
          (Safari โหมดส่วนตัวจำเครื่องไม่ได้ แต่แตะจาก widget เข้าได้ตามปกติ)
        </p>
      </section>

      <section aria-labelledby="agd-widget" className="card space-y-5 p-4 sm:p-5">
        <div>
          <h2 id="agd-widget" className="section-title"><CalendarDays {...ICON_SM} />widget บน iPhone (แอป Scriptable)</h2>
          <p className="mt-1 text-sm leading-relaxed text-gray-600">
            เห็นงานจริงจากตารางนี้บนหน้าจอ iPhone แตะแล้วเปิดตารางงาน
            ทำครั้งเดียวต่อ 1 เครื่อง โดยเปิดหน้านี้บน iPhone เครื่องที่จะใช้
          </p>
        </div>
        <ScriptableSetup
          code={code}
          creating={busy === 'create-scriptable'}
          disabled={busy !== ''}
          onCreate={() => void create('scriptable')}
          onHide={() => setMade(null)}
          note={noteOf('scriptable')}
        />

        <div className="space-y-2">
          <h3 className="section-kicker">widget ที่ใช้อยู่</h3>
          <p className="text-[13px] leading-relaxed text-gray-500">ถ้าเครื่องหายหรือเลิกใช้ ให้กดยกเลิก widget นั้นจะไม่แสดงงานและแตะเข้าไม่ได้อีก</p>
          {noteOf('links')}
          {rows(widgets, 'ยังไม่มี widget ที่เชื่อมไว้')}
        </div>

        <details className="group panel px-3">
          <summary className="flex min-h-[44px] cursor-pointer select-none items-center justify-between gap-2 text-sm font-semibold text-brand-700 [&::-webkit-details-marker]:hidden">
            ใช้กับ widget ของแอป Claude แทน
            <ChevronDown {...ICON_SM} className="shrink-0 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-4 pb-3">
            <p className="text-sm leading-relaxed text-gray-600">
              สำหรับคนที่มีบัญชี Claude และใช้ widget ของแอปนั้นอยู่แล้ว สร้างลิงก์เชื่อม แล้วนำไปใส่ในแอป Claude ครั้งเดียว
            </p>
            {noteOf('claude')}
            {link ? (
              <div className="space-y-4">
                <div className="alert-warn">
                  <AlertTriangle {...ICON_SM} />
                  <p className="min-w-0">
                    ลิงก์นี้เหมือนกุญแจ ใครมีก็เปิดตารางงานของคุณได้ทั้งหมด (อ่านรายละเอียด เพิ่ม แก้ และลบ) ห้ามส่งให้ใคร และจะแสดงครั้งเดียว
                    ปิดหน้านี้แล้วเปิดดูอีกไม่ได้ ถ้าหายให้สร้างใหม่
                  </p>
                </div>
                <CopyField label="ลิงก์เชื่อม" value={link} help="กดปุ่มด้านขวาเพื่อคัดลอก" />
                <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-gray-800">
                  <li>เปิดเว็บ claude.ai บนคอมพิวเตอร์ หรือแอป Claude บนไอโฟน (บัญชีเดียวกับที่ใช้ widget)</li>
                  <li>เข้า <b>Settings</b> &gt; <b>Connectors</b> &gt; <b>Add custom connector</b></li>
                  <li>
                    ช่องชื่อ (Name) ใส่ชื่อนี้ให้ตรงทุกตัว
                    <div className="mt-2 max-w-sm"><CopyField label="ชื่อตัวเชื่อม" value={CONNECTOR_NAME} /></div>
                  </li>
                  <li>ช่องลิงก์ (URL) วางลิงก์เชื่อมที่คัดลอกไว้ แล้วกด <b>Add</b></li>
                </ol>
                <button type="button" onClick={() => setMade(null)} className="btn-secondary w-full sm:w-auto">เสร็จแล้ว ซ่อนลิงก์</button>
              </div>
            ) : (
              <button type="button" onClick={() => void create('claude')} disabled={busy !== ''} className="btn-secondary w-full sm:w-auto">
                {busy === 'create-claude' && <Loader2 {...ICON_SM} className="animate-spin" />}
                สร้างลิงก์เชื่อม
              </button>
            )}
          </div>
        </details>
      </section>
    </>
  )
}
