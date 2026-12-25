'use client'
// ตั้งค่าร้านผังงานแต่ง (seat_save_settings) — ชื่อร้าน · โลโก้ · เบอร์ · LINE · ที่อยู่เว็บหลักสำหรับ QR/ลิงก์แขก · ค่าเริ่มต้นของงานใหม่
// - ส่ง updated_at ที่โหลดมา (เครื่องอื่นบันทึกก่อน = ถูกปฏิเสธ ไม่ทับ) ; ไม่รู้ผล → อ่านตั้งค่าจริงมาเทียบก่อนบอกผล
// - บันทึกแล้ว router.refresh() → ชื่อร้าน/โลโก้ในเมนูเปลี่ยนทันที
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Loader2, RefreshCw, Save } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/rental/booking/DialogShell'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { createClient } from '@/lib/supabase/client'
import { DEFAULT_SEATING_SHOP_NAME, httpsLower, parseSeatSettings, seatBaseUrlWarning, type SeatSettings } from '@/lib/seating'
import { saveRecord, seatRpc } from '@/components/seating/rpc'
import { SwitchRow } from '@/components/seating/summary/EventInfoDialog'
import SeatLogoUploader from './SeatLogoUploader'

interface Form {
  shop_name: string; phone: string; line_url: string; public_base_url: string
  default_window_days: string; default_retention_days: string; default_spare_seats: string; kids_take_seat: boolean
}

function formOf(s: SeatSettings): Form {
  return {
    shop_name: s.shop_name, phone: s.phone ?? '', line_url: s.line_url ?? '', public_base_url: s.public_base_url ?? '',
    default_window_days: String(s.default_window_days), default_retention_days: String(s.default_retention_days),
    default_spare_seats: String(s.default_spare_seats), kids_take_seat: s.kids_take_seat,
  }
}

function intIn(v: string, lo: number, hi: number): number | null {
  const n = Number(v)
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null
}

export default function SettingsClient({ initial }: { initial: SeatSettings }) {
  const router = useRouter()
  const sb = useMemo(() => createClient(), [])
  const [base, setBase] = useState<SeatSettings>(initial)
  const [form, setForm] = useState<Form>(() => formOf(initial))
  const [origin, setOrigin] = useState('')
  const busyRef = useRef(false)
  const unsureRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string; conflict?: boolean } | null>(null)
  const [toast, setToast] = useToast()

  useEffect(() => { setOrigin(window.location.origin) }, [])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }))
  const typedBase = form.public_base_url.trim().replace(/\/+$/, '')
  const effectiveBase = typedBase || origin
  const warn = effectiveBase ? seatBaseUrlWarning(effectiveBase, typedBase || null) : null

  async function save() {
    if (busyRef.current) return
    const name = form.shop_name.trim()
    if (!name) { setMsg({ tone: 'err', text: 'กรุณาใส่ชื่อร้าน' }); return }
    if (form.line_url.trim() && !/^https:\/\//i.test(form.line_url.trim())) { setMsg({ tone: 'err', text: 'ลิงก์ LINE ต้องขึ้นต้นด้วย https://' }); return }
    if (typedBase && !/^https:\/\/[A-Za-z0-9.-]+(:[0-9]+)?$/.test(typedBase)) {
      setMsg({ tone: 'err', text: 'ที่อยู่เว็บหลักต้องเป็น https://ชื่อเว็บ เท่านั้น (ไม่มี / หรือหน้าต่อท้าย) เช่น https://newcutestock.vercel.app' })
      return
    }
    const win = intIn(form.default_window_days, 1, 365)
    const ret = intIn(form.default_retention_days, 7, 3650)
    const spare = intIn(form.default_spare_seats, 0, 10)
    if (win === null) { setMsg({ tone: 'err', text: 'จำนวนวันที่เปิดหน้าแขกหลังวันงานต้องเป็น 1–365' }); return }
    if (ret === null) { setMsg({ tone: 'err', text: 'จำนวนวันที่เก็บข้อมูลแขกต้องเป็น 7–3650' }); return }
    if (spare === null) { setMsg({ tone: 'err', text: 'ที่นั่งเผื่อต่อโต๊ะต้องเป็น 0–10' }); return }
    const payload = {
      updated_at: base.updated_at, shop_name: name.slice(0, 100), phone: form.phone.trim() || null,
      // 12/12/2569: "Https://" → "https://" (ฐานข้อมูลรับเฉพาะตัวเล็ก — เดิมช่องนี้ผ่านแต่บันทึกไม่ได้)
      line_url: form.line_url.trim() ? httpsLower(form.line_url) : null, public_base_url: typedBase || null,
      default_window_days: win, default_retention_days: ret, default_spare_seats: spare, kids_take_seat: form.kids_take_seat,
    }
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const out = await saveRecord<SeatSettings>({
        sb, fn: 'seat_save_settings', args: { p_settings: payload },
        parse: d => (d && typeof d === 'object' ? parseSeatSettings(d) : null),
        wasUnsure: unsureRef.current,
        reload: async () => {
          const r = await seatRpc(sb, 'seat_get_settings', {})
          return r.ok ? parseSeatSettings(r.data) : null
        },
        matches: f => f.shop_name === payload.shop_name && f.phone === payload.phone && f.line_url === payload.line_url
          && f.public_base_url === payload.public_base_url && f.default_window_days === win && f.default_retention_days === ret
          && f.default_spare_seats === spare && f.kids_take_seat === payload.kids_take_seat,
      })
      if (out.status === 'ok') {
        unsureRef.current = false
        setBase(out.value)
        setForm(formOf(out.value))
        setToast({ ok: true, text: 'บันทึกตั้งค่าร้านแล้ว' })
        router.refresh()
        return
      }
      if (out.status === 'unsure') {
        unsureRef.current = true
        setMsg({ tone: 'warn', text: out.message })
        return
      }
      setMsg({ tone: 'err', text: out.conflict ? 'ตั้งค่านี้ถูกแก้ไขจากเครื่องอื่นแล้ว — โหลดหน้าใหม่ก่อนแก้' : out.message, conflict: out.conflict })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      <section className="card space-y-4 p-4 sm:p-6">
        <SeatLogoUploader
          settings={base}
          disabled={busy}
          onSaved={next => { setBase(b => ({ ...b, logo_path: next.logo_path, logo_url_path: next.logo_url_path, updated_at: next.updated_at })); router.refresh() }}
          onMessage={t => setToast({ ok: true, text: t })}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="st-name" className="field-label">ชื่อร้าน *</label>
            <input id="st-name" className="input" value={form.shop_name} maxLength={100} placeholder={DEFAULT_SEATING_SHOP_NAME} onChange={e => set('shop_name', e.target.value)} disabled={busy} />
          </div>
          <div>
            <label htmlFor="st-phone" className="field-label">เบอร์โทรร้าน</label>
            <input id="st-phone" className="input" inputMode="tel" value={form.phone} maxLength={50} onChange={e => set('phone', e.target.value)} disabled={busy} />
          </div>
          <div>
            <label htmlFor="st-line" className="field-label">ลิงก์ LINE (https://)</label>
            <input id="st-line" className="input" inputMode="url" value={form.line_url} maxLength={300} onChange={e => set('line_url', e.target.value)} disabled={busy} />
          </div>
        </div>
      </section>

      <section className="card space-y-3 p-4 sm:p-6" aria-labelledby="st-url-h">
        <h2 id="st-url-h" className="section-title">ที่อยู่เว็บหลักสำหรับ QR และลิงก์แขก</h2>
        <p className="text-sm text-gray-700">QR ที่พิมพ์และลิงก์ที่ส่งให้แขกใช้ที่อยู่นี้เสมอ — ตั้งเป็นที่อยู่ถาวรของร้าน (ที่อยู่ชั่วคราวของการอัปเดตเว็บจะเปิดไม่ได้ภายหลัง)</p>
        <div>
          <label htmlFor="st-base" className="field-label">ที่อยู่เว็บหลัก</label>
          <input id="st-base" className="input" inputMode="url" value={form.public_base_url} maxLength={200} placeholder="https://newcutestock.vercel.app"
            onChange={e => set('public_base_url', e.target.value)} disabled={busy} />
          <p className="field-hint">เว้นว่าง = ใช้ที่อยู่ของหน้าที่เปิดอยู่ตอนพิมพ์/คัดลอก{origin ? ` (ตอนนี้ ${origin})` : ''}</p>
        </div>
        {origin && origin !== typedBase && (
          <button type="button" className="btn-secondary" onClick={() => set('public_base_url', origin)} disabled={busy || !origin.startsWith('https://')}>
            ใช้ที่อยู่นี้ ({origin})
          </button>
        )}
        {warn && (
          <p role="alert" className="alert-warn">
            <AlertTriangle {...ICON_SM} />
            <span className="min-w-0 break-words">{warn}</span>
          </p>
        )}
      </section>

      <section className="card space-y-3 p-4 sm:p-6" aria-labelledby="st-def-h">
        <h2 id="st-def-h" className="section-title">ค่าเริ่มต้นของงานใหม่</h2>
        <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
          <div>
            <label htmlFor="st-win" className="field-label">เปิดหน้าแขกหลังวันงาน (วัน)</label>
            <input id="st-win" className="input" inputMode="numeric" value={form.default_window_days} onChange={e => set('default_window_days', e.target.value.replace(/\D+/g, ''))} disabled={busy} />
          </div>
          <div>
            <label htmlFor="st-ret" className="field-label">แนะนำลบข้อมูลแขกหลังงาน (วัน)</label>
            <input id="st-ret" className="input" inputMode="numeric" value={form.default_retention_days} onChange={e => set('default_retention_days', e.target.value.replace(/\D+/g, ''))} disabled={busy} />
          </div>
          <div>
            <label htmlFor="st-spare" className="field-label">ที่นั่งเผื่อต่อโต๊ะ (0–10)</label>
            <input id="st-spare" className="input" inputMode="numeric" value={form.default_spare_seats} onChange={e => set('default_spare_seats', e.target.value.replace(/\D+/g, ''))} disabled={busy} />
          </div>
        </div>
        <SwitchRow label="เด็กนับเป็นที่นั่ง" on={form.kids_take_seat} onToggle={() => set('kids_take_seat', !form.kids_take_seat)} disabled={busy} />
      </section>

      <div className="space-y-2">
        <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          {msg?.conflict && (
            <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>
              <RefreshCw {...ICON_SM} />
              โหลดหน้าใหม่
            </button>
          )}
          <button type="button" className="btn-primary sm:min-w-[10rem]" onClick={() => void save()} disabled={busy}>
            {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
            บันทึก
          </button>
        </div>
      </div>
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
