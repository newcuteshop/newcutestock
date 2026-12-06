'use client'
// ===== ร้านผังงานแต่ง: จัดการกลุ่มแขก (เพิ่ม / เปลี่ยนชื่อ / สี / แสดงให้แขกเห็น / ลำดับ / ลบ) — seat_save_group / seat_delete_group =====
// กลุ่มเป็นแถวเล็ก ไม่มีตัวล็อกเวอร์ชัน (บันทึกล่าสุดชนะ) ; ลบกลุ่ม = แขกในกลุ่มยังอยู่ (ไม่มีกลุ่ม)
import { useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, FolderPlus, Plus, Save, Trash2, Users } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { parseSeatGroup, type SeatGroup } from '@/lib/seating'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { SwitchRow } from './partyBits'
import type { Notify } from './useAssign'

const COLORS = ['#8C6A4F', '#B9823F', '#2A7D50', '#2A6F9E', '#7A4FA3', '#BF2B2B', '#C2416E', '#5E6B2F', '#41372E', '#0F766E']

interface Draft { name: string; color: string; show_public: boolean }

export default function GroupsDialog({ onClose, notify, locked }: { onClose: () => void; notify: Notify; locked: boolean }) {
  const store = useSeatEvent()
  const { groups, parties, event } = store
  const sb = useMemo(() => createClient(), [])
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(COLORS[0])
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn' | 'ok'; text: string } | null>(null)
  const busyRef = useRef(false)
  const newClient = useRef(newUuid())

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of parties) if (p.group_id) m.set(p.group_id, (m.get(p.group_id) ?? 0) + 1)
    return m
  }, [parties])

  const draftOf = (g: SeatGroup): Draft => drafts[g.id] ?? { name: g.name, color: g.color, show_public: g.show_public }
  const dirty = (g: SeatGroup) => {
    const d = drafts[g.id]
    return !!d && (d.name.trim() !== g.name || d.color.toLowerCase() !== g.color.toLowerCase() || d.show_public !== g.show_public)
  }
  const setDraft = (g: SeatGroup, patch: Partial<Draft>) => setDrafts(cur => ({ ...cur, [g.id]: { ...draftOf(g), ...patch } }))

  async function write(key: string, fn: string, args: Record<string, unknown>): Promise<unknown | null> {
    if (busyRef.current || locked) return null
    busyRef.current = true
    setBusy(key)
    setMsg(null)
    try {
      const res = await seatRpc(sb, fn, args)
      if (res.ok) return res.data ?? {}
      if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
      else {
        setMsg({ tone: 'warn', text: UNSURE_MSG })
        void store.sync()
      }
      return null
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  async function add() {
    if (!event) return
    const name = newName.trim()
    if (!name) { setMsg({ tone: 'err', text: 'กรุณาใส่ชื่อกลุ่ม' }); return }
    const sort = groups.reduce((m, g) => Math.max(m, g.sort), 0) + 1
    const data = await write('new', 'seat_save_group', {
      p: { event_id: event.id, client_id: newClient.current, name, color: newColor, sort: Math.min(9999, sort) },
    })
    const g = data ? parseSeatGroup(data) : null
    if (g) {
      store.applyGroups([g])
      newClient.current = newUuid()
      setNewName('')
      notify({ ok: true, text: `เพิ่มกลุ่ม ${g.name} แล้ว` })
    }
  }

  async function saveOne(g: SeatGroup) {
    const d = draftOf(g)
    if (!d.name.trim()) { setMsg({ tone: 'err', text: 'กรุณาใส่ชื่อกลุ่ม' }); return }
    const data = await write(g.id, 'seat_save_group', { p: { id: g.id, name: d.name.trim(), color: d.color, show_public: d.show_public } })
    const fresh = data ? parseSeatGroup(data) : null
    if (fresh) {
      store.applyGroups([fresh])
      setDrafts(cur => {
        const next = { ...cur }
        delete next[g.id]
        return next
      })
      setMsg({ tone: 'ok', text: `บันทึกกลุ่ม ${fresh.name} แล้ว` })
    }
  }

  async function move(g: SeatGroup, dir: -1 | 1) {
    const i = groups.findIndex(x => x.id === g.id)
    if (!groups[i + dir]) return
    // ลำดับใหม่ทั้งรายการ = 1, 2, 3 … (บันทึกเฉพาะกลุ่มที่เลขเปลี่ยน — ปกติ 2 กลุ่ม)
    const order = groups.slice()
    order.splice(i, 1)
    order.splice(i + dir, 0, g)
    const saved: SeatGroup[] = []
    for (let k = 0; k < order.length; k++) {
      const x = order[k]
      if (x.sort === k + 1) continue
      const data = await write(x.id, 'seat_save_group', { p: { id: x.id, sort: Math.min(9999, k + 1) } })
      const fresh = data ? parseSeatGroup(data) : null
      if (!fresh) break
      saved.push(fresh)
    }
    store.applyGroups(saved)
  }

  async function remove(g: SeatGroup) {
    const data = await write(g.id, 'seat_delete_group', { p_id: g.id })
    if (data) {
      store.removeGroups([g.id])
      setConfirmDel(null)
      notify({ ok: true, text: `ลบกลุ่ม ${g.name} แล้ว (แขกในกลุ่มยังอยู่)` })
      void store.sync()
    }
  }

  return (
    <DialogShell
      title="กลุ่มแขก"
      subtitle="เช่น ญาติฝ่ายเจ้าบ่าว · เพื่อนมหาลัย · เพื่อนที่ทำงาน"
      icon={<Users {...ICON} />}
      busy={busy !== null}
      wide
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          <div className="flex justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>ปิด</button>
          </div>
        </>
      }
    >
      {locked && <DialogMessage tone="warn" text="งานนี้แก้ไขไม่ได้ (เก็บถาวรหรือลบข้อมูลส่วนตัวแล้ว)" />}
      <section className="card p-3 space-y-3">
        <h4 className="section-title flex items-center gap-2"><FolderPlus {...ICON_SM} />เพิ่มกลุ่ม</h4>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 min-w-0">
            <label className="field-label" htmlFor="grp-new">ชื่อกลุ่ม</label>
            <input id="grp-new" className="input" maxLength={60} value={newName} onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void add() } }} />
          </div>
          <ColorPick value={newColor} onChange={setNewColor} label="สีของกลุ่มใหม่" />
          <button type="button" className="btn-primary" onClick={() => void add()} disabled={busy !== null || locked}>
            <Plus {...ICON_SM} />
            {busy === 'new' ? 'กำลังเพิ่ม...' : 'เพิ่ม'}
          </button>
        </div>
      </section>

      {groups.length === 0 ? (
        <p className="empty-state">ยังไม่มีกลุ่ม</p>
      ) : (
        <ul className="space-y-3">
          {groups.map((g, i) => {
            const d = draftOf(g)
            const rowBusy = busy === g.id
            return (
              <li key={g.id} className="card p-3 space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1 min-w-0">
                    <label className="field-label" htmlFor={`grp-${g.id}`}>ชื่อกลุ่ม ({counts.get(g.id) ?? 0} รายการ)</label>
                    <input id={`grp-${g.id}`} className="input" maxLength={60} value={d.name} onChange={e => setDraft(g, { name: e.target.value })} />
                  </div>
                  <ColorPick value={d.color} onChange={c => setDraft(g, { color: c })} label={`สีของกลุ่ม ${g.name}`} />
                </div>
                <SwitchRow label="แสดงชื่อกลุ่มให้แขกเห็น" hint="ใช้แยกชื่อซ้ำในหน้าค้นหาโต๊ะ" checked={d.show_public} onChange={v => setDraft(g, { show_public: v })} />
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn-icon" aria-label={`เลื่อน ${g.name} ขึ้น`} disabled={i === 0 || busy !== null || locked} onClick={() => void move(g, -1)}>
                    <ArrowUp {...ICON_SM} />
                  </button>
                  <button type="button" className="btn-icon" aria-label={`เลื่อน ${g.name} ลง`} disabled={i === groups.length - 1 || busy !== null || locked} onClick={() => void move(g, 1)}>
                    <ArrowDown {...ICON_SM} />
                  </button>
                  <span className="flex-1" />
                  {dirty(g) && (
                    <button type="button" className="btn-primary" onClick={() => void saveOne(g)} disabled={busy !== null || locked}>
                      <Save {...ICON_SM} />
                      {rowBusy ? 'กำลังบันทึก...' : 'บันทึก'}
                    </button>
                  )}
                  {confirmDel === g.id ? (
                    <>
                      <button type="button" className="btn-secondary" onClick={() => setConfirmDel(null)} disabled={busy !== null}>ไม่ลบ</button>
                      <button type="button" className="btn-danger" onClick={() => void remove(g)} disabled={busy !== null || locked}>
                        {rowBusy ? 'กำลังลบ...' : 'ยืนยันลบกลุ่ม'}
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn-danger-soft" onClick={() => setConfirmDel(g.id)} disabled={busy !== null || locked}>
                      <Trash2 {...ICON_SM} />
                      ลบ
                    </button>
                  )}
                </div>
                {confirmDel === g.id && (
                  <p className="text-sm text-amber-800">ลบกลุ่ม {g.name}? แขก {counts.get(g.id) ?? 0} รายการในกลุ่มยังอยู่ แต่จะไม่มีกลุ่ม</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </DialogShell>
  )
}

function ColorPick({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="shrink-0">
      <span className="field-label">สี</span>
      <div className="flex items-center gap-2">
        <select className="input w-36" aria-label={label} value={COLORS.includes(value) ? value : ''} onChange={e => { if (e.target.value) onChange(e.target.value) }}>
          {!COLORS.includes(value) && <option value="">สีที่ตั้งไว้</option>}
          {COLORS.map((c, i) => <option key={c} value={c}>{`สีที่ ${i + 1}`}</option>)}
        </select>
        <input type="color" className="h-11 w-11 shrink-0 cursor-pointer rounded-lg border border-gray-300 bg-white p-1" aria-label={label}
          value={value} onChange={e => onChange(e.target.value.toUpperCase())} />
      </div>
    </div>
  )
}
