'use client'
import { useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, UserPlus, Users } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import type { AgendaTeam } from '@/lib/agenda'
import { addTeamMemberAction, removeTeamMemberAction } from './actions'

const NET_MSG = 'เชื่อมต่อไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง'

type Part = 'team' | 'add'
type Note = { part: Part; ok: boolean; text: string }

/** หน้า /agenda/share : ส่วนที่ 1 คนที่ใช้ตารางร่วมกันอยู่ · ส่วนที่ 2 เพิ่มคน (แอดมิน) */
export default function ShareClient({ team, problem }: { team: AgendaTeam | null; problem: string }) {
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  const [busy, setBusy] = useState('') // id ที่กำลังเพิ่ม/เอาออก
  const busyRef = useRef(false)
  const [asking, setAsking] = useState('') // id ที่กดแล้วรอยืนยัน
  const [note, setNote] = useState<Note | null>(null)

  const refresh = () => startRefresh(() => router.refresh())

  if (!team) {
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

  const { admin, members, choices } = team
  const shared = members.length > 1
  const pair = members.length <= 2

  /** กดได้ทีละอย่าง ; สำเร็จ = โหลดรายชื่อใหม่ */
  async function run(part: Part, id: string, call: typeof addTeamMemberAction, done: string) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(id)
    setNote(null)
    try {
      const r = await call(id)
      setNote(r.ok ? { part, ok: true, text: done } : { part, ok: false, text: r.message })
      if (r.ok) {
        setAsking('')
        refresh()
      }
    } catch {
      setNote({ part, ok: false, text: NET_MSG })
    } finally {
      busyRef.current = false
      setBusy('')
    }
  }

  const ask = (id: string) => { setAsking(id); setNote(null) }

  const noteOf = (part: Part) => note?.part === part && (
    <div role={note.ok ? 'status' : 'alert'} className={note.ok ? 'alert-ok' : 'alert-err'}>
      {note.ok ? <CheckCircle2 {...ICON_SM} /> : <AlertCircle {...ICON_SM} />}
      <span className="min-w-0 break-words">{note.text}</span>
    </div>
  )

  /** กล่องยืนยันใต้ชื่อ: บอกผลก่อนกด */
  const confirmBox = (id: string, text: string, yes: string, no: string, danger: boolean, go: () => void) => asking === id && (
    <div className="panel mt-3 space-y-3 p-3">
      <p className="break-words text-sm leading-relaxed text-gray-700">{text}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" autoFocus onClick={go} disabled={busy !== ''} className={danger ? 'btn-danger' : 'btn-primary'}>
          {busy === id && <Loader2 {...ICON_SM} className="animate-spin" />}
          {yes}
        </button>
        <button type="button" onClick={() => setAsking('')} disabled={busy !== ''} className="btn-secondary">{no}</button>
      </div>
    </div>
  )

  return (
    <>
      <section aria-labelledby="agd-team" className="card space-y-4 p-4 sm:p-5">
        <div>
          <h2 id="agd-team" className="section-title"><Users {...ICON_SM} />คนที่ใช้ตารางนี้ร่วมกัน</h2>
          <p className="mt-1 text-sm leading-relaxed text-gray-600">
            {shared
              ? 'ทุกคนในรายการนี้เห็น แก้ และลบงานของกันได้ทุกงาน แต่ละงานมีชื่อคนลงงาน คนอื่นนอกรายการไม่เห็น'
              : `ตอนนี้ยังไม่ได้ใช้ร่วมกับใคร มีคุณคนเดียวที่เห็นงานของคุณ ${admin ? 'เลือกคนที่จะใช้ร่วมกันได้ด้านล่าง' : 'ถ้าจะใช้ตารางร่วมกับคนอื่น ให้แอดมินเปิดให้ที่หน้านี้'}`}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">
            งานของร้าน b.oncloud ที่ลูกค้ายืนยันและจ่ายมัดจำครบแล้ว ขึ้นในตารางให้เอง
            เห็นเฉพาะคนที่มีสิทธิ์ใช้ b.oncloud และคนที่ใช้ตารางร่วมกับคนนั้น
          </p>
        </div>
        {noteOf('team')}
        {shared && (
          <ul className="divide-y divide-gray-200 border-y border-gray-200">
            {members.map(m => (
              <li key={m.id} className="py-3">
                <div className="flex items-center gap-3">
                  <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 font-medium text-gray-900">
                    <span className="min-w-0 break-words">{m.name}</span>
                    {m.me && <span className="chip">คุณ</span>}
                  </p>
                  {(m.me || admin) && asking !== m.id && (
                    <button
                      type="button"
                      onClick={() => ask(m.id)}
                      disabled={busy !== ''}
                      aria-label={m.me ? undefined : `เอา ${m.name} ออก`}
                      className="btn-secondary shrink-0"
                    >
                      {m.me ? 'เลิกใช้ร่วมกัน' : 'เอาออก'}
                    </button>
                  )}
                </div>
                {m.me
                  ? confirmBox(
                    m.id,
                    `${pair ? 'ต่างคนจะเห็นเฉพาะงานที่ตัวเองลงไว้' : 'คุณจะเห็นเฉพาะงานที่คุณลงไว้ และคนที่เหลือจะไม่เห็นงานของคุณ'} (งานจาก b.oncloud เห็นต่อเฉพาะคนที่มีสิทธิ์ใช้ b.oncloud) งานไม่หาย${admin ? '' : ' ถ้าจะกลับมาใช้ร่วมกัน ต้องให้แอดมินเพิ่มให้ใหม่'}`,
                    'ยืนยันเลิกใช้ร่วมกัน', 'ใช้ร่วมกันต่อ', true,
                    () => void run('team', m.id, removeTeamMemberAction, 'เลิกใช้ร่วมกันแล้ว ตอนนี้คุณเห็นเฉพาะงานที่คุณลงไว้ และงานจาก b.oncloud ถ้าคุณมีสิทธิ์'),
                  )
                  : confirmBox(
                    m.id,
                    `${pair ? 'ต่างคนจะเห็นเฉพาะงานที่ตัวเองลงไว้' : `${m.name} จะเห็นเฉพาะงานที่ตัวเองลงไว้ และคนที่เหลือจะไม่เห็นงานของ ${m.name}`} (งานจาก b.oncloud เห็นต่อเฉพาะคนที่มีสิทธิ์ใช้ b.oncloud) งานไม่หาย`,
                    'ยืนยันเอาออก', 'ใช้ร่วมกันต่อ', true,
                    () => void run('team', m.id, removeTeamMemberAction, `เอา ${m.name} ออกแล้ว`),
                  )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {admin && (
        <section aria-labelledby="agd-add" className="card space-y-4 p-4 sm:p-5">
          <h2 id="agd-add" className="section-title"><UserPlus {...ICON_SM} />เพิ่มคน</h2>
          {noteOf('add')}
          {choices.length === 0 ? <p className="text-sm text-gray-600">ยังไม่มีคนที่เพิ่มได้</p> : (
            <ul className="divide-y divide-gray-200 border-y border-gray-200">
              {choices.map(c => (
                <li key={c.id} className="py-3">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium text-gray-900">{c.name}</p>
                      {c.login && <p className="mt-0.5 break-words text-[13px] text-gray-500">ชื่อผู้ใช้ {c.login}</p>}
                    </div>
                    {asking !== c.id && (
                      <button type="button" onClick={() => ask(c.id)} disabled={busy !== ''} aria-label={`เพิ่ม ${c.name}`} className="btn-secondary shrink-0">เพิ่ม</button>
                    )}
                  </div>
                  {confirmBox(
                    c.id,
                    `${shared ? `ทุกคนที่ใช้ร่วมกันอยู่กับ ${c.name}` : `คุณกับ ${c.name}`} จะเห็น แก้ และลบงานของกันได้ทุกงาน ทั้งงานที่ลงไว้แล้วและงานที่จะลงต่อไป และเห็นงานจาก b.oncloud ด้วยกัน (ชื่อคู่ สถานที่ รายละเอียด ไม่มียอดเงินและเบอร์โทรลูกค้า)`,
                    'ยืนยันเพิ่ม', 'ยังไม่เพิ่ม', false,
                    () => void run('add', c.id, addTeamMemberAction, `เพิ่ม ${c.name} แล้ว เห็นและแก้งานของกันได้ทันที`),
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="space-y-3 text-sm leading-relaxed text-gray-600">
            <p>
              ไม่เห็นชื่อคนที่ต้องการ: เพิ่มผู้ใช้ให้คนนั้นที่เมนู &ldquo;จัดการผู้ใช้&rdquo; ปิดสิทธิ์ที่เปิดมาให้แล้วทุกอัน (สินค้า สต๊อก ขาย บาร์โค้ด รายงาน)
              แล้วเปิดแค่ &ldquo;ตารางงานประจำตัว&rdquo; อันเดียว คนนั้นจะเห็นแค่ตารางงาน (รวมงานจาก b.oncloud ที่ขึ้นในตาราง) เข้าระบบร้านไม่ได้ จากนั้นกลับมาที่หน้านี้ ส่วนคนที่ใช้ตารางร่วมกับกลุ่มอื่นอยู่จะไม่ขึ้นในรายการ
            </p>
            <Link href="/users" className="btn-secondary w-full sm:w-auto">ไปหน้าจัดการผู้ใช้</Link>
          </div>
        </section>
      )}
    </>
  )
}
