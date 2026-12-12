'use client'
// แก้ข้อมูลงาน (seat_update_event) — 4 แท็บ: ข้อมูลงาน / หน้าแขก / ตอบรับ / กำหนดการ
// - ส่ง updated_at ที่โหลดมา (เครื่องอื่นแก้ก่อน = ถูกปฏิเสธ ไม่เขียนทับ) → ปุ่ม "โหลดข้อมูลล่าสุด"
// - ไม่รู้ผล → อ่านงานล่าสุดมาเทียบทุกช่องก่อนตัดสิน (saveRecord) ; ห้ามบอก "บันทึกแล้ว" ถ้าเซิร์ฟเวอร์ยังไม่ยืนยัน
// 11/12/2569 แก้ก่อนงานจริง (ผลตรวจบัค): เดิมส่ง updated_at ล่าสุดของ store (รอบดึงข้อมูลอัปเดตให้ระหว่างเปิดหน้าต่าง) + ค่าทุกช่องจากตอนเปิด
//   = เขียนทับที่เครื่องอื่นแก้แบบเงียบ → จำ updated_at + ฟอร์มตอนเปิดหน้าต่างไว้ ส่ง updated_at ตอนเปิด + เฉพาะช่องที่แก้
import { useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, CalendarDays, Globe, ListChecks, Loader2, Plus, RefreshCw, Save, Trash2, Users } from 'lucide-react'
import clsx from 'clsx'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import TabBar, { tabPanelProps, type TabDef } from '@/components/wedding/settings/TabBar'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDayLong, isDayKey } from '@/lib/format'
import { httpsLower, parseSeatBundle, parseSeatEvent, type SeatEvent, type SeatScheduleRow } from '@/lib/seating'
import { saveRecord, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import CoupleNamesField from '@/components/seating/events/CoupleNamesField'

type InfoTab = 'info' | 'guest' | 'rsvp' | 'schedule'
const TABS: readonly TabDef<InfoTab>[] = [
  { key: 'info', label: 'ข้อมูลงาน', icon: CalendarDays },
  { key: 'guest', label: 'หน้าแขก', icon: Globe },
  { key: 'rsvp', label: 'ตอบรับ', icon: Users },
  { key: 'schedule', label: 'กำหนดการ', icon: ListChecks },
]

interface Form {
  name1: string; name2: string; name1_en: string; name2_en: string
  event_date: string; start_time: string; venue_name: string; venue_address: string; map_url: string; note: string
  lookup_enabled: boolean; en_enabled: boolean; show_tablemates: boolean
  welcome_text: string; welcome_text_en: string; announcement: string; announcement_en: string
  wifi_name: string; wifi_pass: string; guest_window_days: string; spare_seats: string; kids_take_seat: boolean
  rsvp_enabled: boolean; rsvp_open_enabled: boolean; rsvp_deadline: string; rsvp_allow_more: boolean
  schedule: { key: number; time: string; label: string; label_en: string }[]
}

let rowKey = 1

export function formOf(e: SeatEvent): Form {
  const s = (v: string | null) => v ?? ''
  return {
    name1: e.name1, name2: e.name2, name1_en: s(e.name1_en), name2_en: s(e.name2_en),
    event_date: e.event_date, start_time: s(e.start_time), venue_name: s(e.venue_name), venue_address: s(e.venue_address),
    map_url: s(e.map_url), note: s(e.note),
    lookup_enabled: e.lookup_enabled, en_enabled: e.en_enabled, show_tablemates: e.show_tablemates,
    welcome_text: s(e.welcome_text), welcome_text_en: s(e.welcome_text_en), announcement: s(e.announcement),
    announcement_en: s(e.announcement_en), wifi_name: s(e.wifi_name), wifi_pass: s(e.wifi_pass),
    guest_window_days: String(e.guest_window_days), spare_seats: String(e.spare_seats), kids_take_seat: e.kids_take_seat,
    rsvp_enabled: e.rsvp_enabled, rsvp_open_enabled: e.rsvp_open_enabled, rsvp_deadline: s(e.rsvp_deadline),
    rsvp_allow_more: e.rsvp_allow_more,
    schedule: e.schedule.map(r => ({ key: rowKey++, time: r.time, label: r.label, label_en: s(r.label_en) })),
  }
}

const nz = (v: string) => (v.trim() ? v.trim() : null)
// 12/12/2569: "Https://" → "https://" (ฐานข้อมูลรับเฉพาะตัวเล็ก — httpsLower)
const nzUrl = (v: string) => (v.trim() ? httpsLower(v) : null)

function validate(f: Form): string | null {
  if (!f.name1.trim() || !f.name2.trim()) return 'กรุณาใส่ชื่อบ่าวสาวทั้ง 2 ช่อง'
  if (!isDayKey(f.event_date)) return 'กรุณาเลือกวันงาน'
  if (f.map_url.trim() && !/^https:\/\//i.test(f.map_url.trim())) return 'ลิงก์แผนที่ต้องขึ้นต้นด้วย https://'
  const w = Number(f.guest_window_days)
  if (!Number.isInteger(w) || w < 1 || w > 365) return 'จำนวนวันที่เปิดหน้าแขกหลังวันงานต้องเป็น 1–365'
  const sp = Number(f.spare_seats)
  if (!Number.isInteger(sp) || sp < 0 || sp > 10) return 'ที่นั่งเผื่อต่อโต๊ะต้องเป็น 0–10'
  if (f.rsvp_deadline && !isDayKey(f.rsvp_deadline)) return 'วันสุดท้ายที่ตอบรับไม่ถูกต้อง'
  for (let i = 0; i < f.schedule.length; i++) {
    const r = f.schedule[i]
    if (!/^\d{2}:\d{2}$/.test(r.time)) return `กำหนดการแถวที่ ${i + 1}: ใส่เวลา`
    if (!r.label.trim()) return `กำหนดการแถวที่ ${i + 1}: ใส่รายการ`
  }
  return null
}

function payloadOf(e: Pick<SeatEvent, 'id' | 'updated_at'>, f: Form): Record<string, unknown> {
  const schedule: SeatScheduleRow[] = f.schedule.map(r => ({ time: r.time, label: r.label.trim().slice(0, 80), label_en: nz(r.label_en) }))
  return {
    id: e.id, updated_at: e.updated_at,
    name1: f.name1.trim(), name2: f.name2.trim(), name1_en: nz(f.name1_en), name2_en: nz(f.name2_en),
    event_date: f.event_date, start_time: nz(f.start_time), venue_name: nz(f.venue_name), venue_address: nz(f.venue_address),
    map_url: nzUrl(f.map_url), note: nz(f.note),
    lookup_enabled: f.lookup_enabled, en_enabled: f.en_enabled, show_tablemates: f.show_tablemates,
    welcome_text: nz(f.welcome_text), welcome_text_en: nz(f.welcome_text_en), announcement: nz(f.announcement),
    announcement_en: nz(f.announcement_en), wifi_name: nz(f.wifi_name), wifi_pass: nz(f.wifi_pass),
    guest_window_days: Number(f.guest_window_days), spare_seats: Number(f.spare_seats), kids_take_seat: f.kids_take_seat,
    rsvp_enabled: f.rsvp_enabled, rsvp_open_enabled: f.rsvp_open_enabled, rsvp_deadline: nz(f.rsvp_deadline),
    rsvp_allow_more: f.rsvp_allow_more, schedule,
  }
}

/** 11/12/2569 ส่ง updated_at ตอนเปิดหน้าต่าง + เฉพาะช่องที่แก้จากตอนเปิด (เทียบค่าที่จะส่งจริง)
 *  เครื่องอื่นบันทึกหลังเปิดหน้าต่าง = ถูกปฏิเสธ ("ถูกแก้ไขจากเครื่องอื่น") ไม่เขียนทับเงียบ ; ช่องที่ไม่ได้แก้ไม่ถูกส่ง */
export function changedPayload(opened: { id: string; updated_at: string; form: Form }, f: Form): Record<string, unknown> {
  const stamp = { id: opened.id, updated_at: opened.updated_at }
  const now = payloadOf(stamp, f)
  const before = payloadOf(stamp, opened.form)
  const out: Record<string, unknown> = { ...stamp }
  for (const k of Object.keys(now)) {
    if (k === 'id' || k === 'updated_at') continue
    if (JSON.stringify(now[k] ?? null) !== JSON.stringify(before[k] ?? null)) out[k] = now[k]
  }
  return out
}

/** งานล่าสุดตรงกับที่ส่งไปทุกช่องไหม (ใช้ตอนไม่รู้ผล) */
function matches(fresh: SeatEvent, payload: Record<string, unknown>): boolean {
  const rec = fresh as unknown as Record<string, unknown>
  for (const [k, v] of Object.entries(payload)) {
    if (k === 'id' || k === 'updated_at') continue
    const a = JSON.stringify(rec[k] ?? null)
    const b = JSON.stringify(v ?? null)
    if (a !== b) return false
  }
  return true
}

export default function EventInfoDialog({ onClose, onSaved }: { onClose(): void; onSaved(text: string): void }) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const event = store.event as SeatEvent
  const [form, setForm] = useState<Form>(() => formOf(event))
  // 11/12/2569: ภาพตอนเปิดหน้าต่าง (store.event เปลี่ยนตามรอบดึงข้อมูลได้ระหว่างเปิด — ห้ามใช้ updated_at ของมันตอนบันทึก)
  const [opened] = useState(() => ({ id: event.id, updated_at: event.updated_at, form: formOf(event) }))
  const [tab, setTab] = useState<InfoTab>('info')
  const busyRef = useRef(false)
  const unsureRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string; conflict?: boolean } | null>(null)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }))

  async function save() {
    if (busyRef.current) return
    // 11/12/2569: updated_at ตอนเปิด + เฉพาะช่องที่แก้ ; ไม่ได้แก้อะไร = ปิดเลย
    const payload = changedPayload(opened, form)
    if (Object.keys(payload).length <= 2) {
      if (unsureRef.current) setMsg({ tone: 'warn', text: 'ไม่แน่ใจว่าการกดบันทึกครั้งก่อนสำเร็จหรือยัง — ปิดแล้วเปิดหน้าต่างนี้ใหม่เพื่อดูข้อมูลล่าสุด' })
      else onClose()
      return
    }
    const err = validate(form)
    if (err) {
      setMsg({ tone: 'err', text: err })
      return
    }
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const out = await saveRecord<SeatEvent>({
        sb, fn: 'seat_update_event', args: { p: payload }, parse: parseSeatEvent, wasUnsure: unsureRef.current,
        reload: async () => {
          const r = await seatRpc(sb, 'seat_get_event', { p_id: opened.id })
          return r.ok ? parseSeatBundle(r.data)?.event ?? null : null
        },
        matches: fresh => matches(fresh, payload),
      })
      if (out.status === 'ok') {
        unsureRef.current = false
        store.applyEvent(out.value)
        onSaved('บันทึกข้อมูลงานแล้ว')
        return
      }
      if (out.status === 'unsure') {
        unsureRef.current = true
        setMsg({ tone: 'warn', text: out.message })
        return
      }
      setMsg({ tone: 'err', text: out.conflict ? 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว — โหลดข้อมูลล่าสุดก่อนแก้' : out.message, conflict: out.conflict })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function reloadLatest() {
    await store.reload()
    onClose()
  }

  const moveRow = (i: number, d: -1 | 1) => setForm(f => {
    const j = i + d
    if (j < 0 || j >= f.schedule.length) return f
    const rows = f.schedule.slice()
    const t = rows[i]
    rows[i] = rows[j]
    rows[j] = t
    return { ...f, schedule: rows }
  })

  return (
    <DialogShell
      title="แก้ไขข้อมูลงาน"
      busy={busy}
      wide
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            {msg?.conflict ? (
              <button type="button" className="btn-primary" onClick={() => void reloadLatest()} disabled={busy}>
                <RefreshCw {...ICON_SM} />
                โหลดข้อมูลล่าสุด (ทิ้งที่แก้)
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy}>
                {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
                บันทึก
              </button>
            )}
          </div>
        </>
      }
    >
      <div className="lift-scroll">
        <TabBar tabs={TABS} value={tab} onChange={setTab} idPrefix="seat-info" label="ส่วนของข้อมูลงาน" />
      </div>

      <div {...tabPanelProps('seat-info', 'info')} hidden={tab !== 'info'} className="space-y-3">
        <CoupleNamesField name1={form.name1} name2={form.name2} onChange={(a, b) => setForm(f => ({ ...f, name1: a, name2: b }))} disabled={busy} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField id="ei-date" label="วันงาน *" type="date" value={form.event_date} onChange={v => set('event_date', v)} disabled={busy}
            hint={isDayKey(form.event_date) ? formatThaiDayLong(form.event_date) : undefined} />
          <TextField id="ei-time" label="เวลาเริ่มงาน" type="time" value={form.start_time} onChange={v => set('start_time', v)} disabled={busy} />
        </div>
        <TextField id="ei-venue" label="ชื่อสถานที่" value={form.venue_name} max={120} onChange={v => set('venue_name', v)} disabled={busy} />
        <TextField id="ei-addr" label="ที่อยู่สถานที่" value={form.venue_address} max={300} onChange={v => set('venue_address', v)} disabled={busy} />
        <TextField id="ei-map" label="ลิงก์แผนที่ (https://)" value={form.map_url} max={500} onChange={v => set('map_url', v)} disabled={busy} inputMode="url" />
        <TextArea id="ei-note" label="หมายเหตุภายใน (แขกไม่เห็น)" value={form.note} max={2000} onChange={v => set('note', v)} disabled={busy} />
      </div>

      <div {...tabPanelProps('seat-info', 'guest')} hidden={tab !== 'guest'} className="space-y-3">
        <SwitchRow label="เปิดให้แขกค้นหาโต๊ะด้วยชื่อ" on={form.lookup_enabled} onToggle={() => set('lookup_enabled', !form.lookup_enabled)} disabled={busy} />
        <SwitchRow
          label="แสดงชื่อเล่นเพื่อนร่วมโต๊ะ"
          note={'เปิดเป็นค่าเริ่มต้น — แขกเห็น "เพื่อนร่วมโต๊ะ (N)" เฉพาะชื่อเล่น/ชื่อต้นของคนโต๊ะเดียวกัน ไม่เห็นเบอร์หรือข้อมูลอื่น'}
          on={form.show_tablemates}
          onToggle={() => set('show_tablemates', !form.show_tablemates)}
          disabled={busy}
        />
        <TextArea id="ei-wel" label="ข้อความต้อนรับ" value={form.welcome_text} max={300} onChange={v => set('welcome_text', v)} disabled={busy} />
        <TextArea id="ei-ann" label="ประกาศบนหน้าแขก" value={form.announcement} max={300} onChange={v => set('announcement', v)} disabled={busy} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField id="ei-wifi" label="ชื่อ Wi-Fi" value={form.wifi_name} max={64} onChange={v => set('wifi_name', v)} disabled={busy} />
          <TextField id="ei-wifi-p" label="รหัส Wi-Fi" value={form.wifi_pass} max={64} onChange={v => set('wifi_pass', v)} disabled={busy} />
          <TextField id="ei-win" label="เปิดหน้าแขกหลังวันงาน (วัน)" value={form.guest_window_days} inputMode="numeric" onChange={v => set('guest_window_days', v.replace(/\D+/g, ''))} disabled={busy} />
          <TextField id="ei-spare" label="ที่นั่งเผื่อต่อโต๊ะ (0–10)" value={form.spare_seats} inputMode="numeric" onChange={v => set('spare_seats', v.replace(/\D+/g, ''))} disabled={busy} />
        </div>
        <SwitchRow label="เด็กนับเป็นที่นั่ง" on={form.kids_take_seat} onToggle={() => set('kids_take_seat', !form.kids_take_seat)} disabled={busy} />
      </div>

      <div {...tabPanelProps('seat-info', 'rsvp')} hidden={tab !== 'rsvp'} className="space-y-3">
        <SwitchRow
          label="เปิดรับการตอบรับผ่านลิงก์ส่วนตัว"
          note="แขกที่ได้ลิงก์ส่วนตัวตอบ มา/ไม่มา จำนวนคน และอาหารที่ทานไม่ได้"
          on={form.rsvp_enabled}
          onToggle={() => set('rsvp_enabled', !form.rsvp_enabled)}
          disabled={busy}
        />
        <SwitchRow
          label="ให้ตอบจำนวนคนมากกว่าที่เชิญได้"
          on={form.rsvp_allow_more}
          onToggle={() => set('rsvp_allow_more', !form.rsvp_allow_more)}
          disabled={busy}
        />
        <SwitchRow
          label="เปิดตอบรับแบบเปิด (แขกที่ยังไม่มีชื่อ ผ่าน QR งาน)"
          note={'คำตอบใหม่เข้า "รอตรวจ" ในแท็บ "จัดการแขก" ก่อน ไม่ทับรายชื่อเดิม'}
          on={form.rsvp_open_enabled}
          onToggle={() => set('rsvp_open_enabled', !form.rsvp_open_enabled)}
          disabled={busy}
        />
        <TextField id="ei-dl" label="ตอบรับได้ถึงวันที่" type="date" value={form.rsvp_deadline} onChange={v => set('rsvp_deadline', v)} disabled={busy}
          hint={isDayKey(form.rsvp_deadline) ? formatThaiDayLong(form.rsvp_deadline) : 'ไม่ใส่ = ตอบได้จนปิดหน้าแขก'} />
      </div>

      <div {...tabPanelProps('seat-info', 'schedule')} hidden={tab !== 'schedule'} className="space-y-3">
        {form.schedule.length === 0 && <p className="text-sm text-gray-600">ยังไม่มีกำหนดการ — แขกจะไม่เห็นส่วนนี้</p>}
        <ol className="space-y-2">
          {form.schedule.map((r, i) => (
            <li key={r.key} className="panel space-y-2 p-3">
              <div className="flex items-end gap-2">
                <div className="w-32 shrink-0">
                  <label htmlFor={`sch-t-${r.key}`} className="field-label">เวลา</label>
                  <input id={`sch-t-${r.key}`} type="time" className="input" value={r.time} disabled={busy}
                    onChange={e => setForm(f => ({ ...f, schedule: f.schedule.map(x => (x.key === r.key ? { ...x, time: e.target.value } : x)) }))} />
                </div>
                <div className="ml-auto flex gap-1">
                  <button type="button" className="btn-icon" aria-label="เลื่อนขึ้น" onClick={() => moveRow(i, -1)} disabled={busy || i === 0}><ArrowUp {...ICON_SM} /></button>
                  <button type="button" className="btn-icon" aria-label="เลื่อนลง" onClick={() => moveRow(i, 1)} disabled={busy || i === form.schedule.length - 1}><ArrowDown {...ICON_SM} /></button>
                  <button type="button" className="btn-icon text-red-700" aria-label="ลบแถวนี้" disabled={busy}
                    onClick={() => setForm(f => ({ ...f, schedule: f.schedule.filter(x => x.key !== r.key) }))}><Trash2 {...ICON_SM} /></button>
                </div>
              </div>
              <div>
                <input className="input" aria-label={`รายการแถวที่ ${i + 1}`} placeholder="เช่น พิธีหลั่งน้ำพระพุทธมนต์" value={r.label} maxLength={80} disabled={busy}
                  onChange={e => setForm(f => ({ ...f, schedule: f.schedule.map(x => (x.key === r.key ? { ...x, label: e.target.value } : x)) }))} />
              </div>
            </li>
          ))}
        </ol>
        <button type="button" className="btn-dashed w-full" disabled={busy || form.schedule.length >= 20}
          onClick={() => setForm(f => ({ ...f, schedule: [...f.schedule, { key: rowKey++, time: '', label: '', label_en: '' }] }))}>
          <Plus {...ICON_SM} />
          เพิ่มแถว ({form.schedule.length}/20)
        </button>
      </div>
    </DialogShell>
  )
}

function TextField({
  id, label, value, onChange, type = 'text', max, disabled, hint, inputMode,
}: {
  id: string; label: string; value: string; onChange: (v: string) => void; type?: string; max?: number; disabled?: boolean; hint?: string
  inputMode?: 'numeric' | 'url' | 'text'
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">{label}</label>
      <input id={id} type={type} className="input" value={value} maxLength={max} disabled={disabled} inputMode={inputMode}
        autoComplete="off" onChange={e => onChange(e.target.value)} />
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}

function TextArea({
  id, label, value, onChange, max, disabled,
}: { id: string; label: string; value: string; onChange: (v: string) => void; max: number; disabled?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <textarea id={id} className="input min-h-[72px]" value={value} maxLength={max} disabled={disabled} onChange={e => onChange(e.target.value)} />
    </div>
  )
}

export function SwitchRow({
  label, note, on, onToggle, disabled,
}: { label: string; note?: string; on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <div className="panel space-y-1 p-3">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={onToggle}
        disabled={disabled}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left text-sm font-semibold text-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="min-w-0 break-words">{label}</span>
        <span aria-hidden="true" className={clsx('switch', on && 'switch-on')}>
          <span className="switch-knob" />
        </span>
      </button>
      {note && <p className="text-xs text-gray-600 break-words">{note}</p>}
    </div>
  )
}
