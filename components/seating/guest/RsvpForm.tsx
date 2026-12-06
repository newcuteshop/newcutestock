'use client'
// ===== ร้านผังงานแต่ง: ฟอร์มตอบรับในหน้าลิงก์ส่วนตัว (โหลดแยกเมื่อแสดงเท่านั้น) =====
// มาแน่นอน / ไม่สะดวกมา / ยังไม่แน่ใจ + จำนวนผู้ใหญ่/เด็ก (ไม่เกินที่เชิญ เว้นแต่เจ้าภาพอนุญาต) + ไม่ทานหมู/มังสวิรัติ + แพ้อาหาร + ข้อความ
// ส่งไป /api/seat/rsvp (เขียนทับคำตอบเดิมของตัวเอง — ส่งซ้ำได้) ; ขึ้น "บันทึกคำตอบแล้ว" เฉพาะเมื่อเซิร์ฟเวอร์ยืนยันเท่านั้น
// ไม่แน่ใจว่าถึงไหม (สัญญาณอ่อน) → บอกตรงๆ ให้กดส่งอีกครั้ง
import { useRef, useState, type FormEvent } from 'react'
import type { SeatPublicParty } from '@/lib/seating'
import { sendRsvp } from './api'
import { bkkTime, englishDate, t, thaiDate, type GuestLang } from './i18n'
import { tf } from './i18nForms'
import { BTN_CHOICE, BTN_PRIMARY, CARD, LABEL } from './ui'
import Stepper from './Stepper'

type Status = 'yes' | 'no' | 'maybe'

export default function RsvpForm({
  slug,
  token,
  party,
  deadline,
  lang,
  onSaved,
}: {
  slug: string
  token: string
  party: SeatPublicParty
  deadline: string | null
  lang: GuestLang
  onSaved: (p: SeatPublicParty) => void
}) {
  const r = party.rsvp
  const [status, setStatus] = useState<Status | null>(r.status === 'pending' ? null : r.status)
  const [adults, setAdults] = useState(r.adults ?? party.invited.adults)
  const [kids, setKids] = useState(r.kids ?? party.invited.kids)
  const [noPork, setNoPork] = useState(r.no_pork)
  const [veg, setVeg] = useState(r.vegetarian)
  const [allergy, setAllergy] = useState(r.allergy ?? '')
  const [message, setMessage] = useState(r.message ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const busyRef = useRef(false)

  const maxA = party.rsvp_allow_more ? 50 : Math.max(party.invited.adults, 0)
  const maxK = party.rsvp_allow_more ? 50 : Math.max(party.invited.kids, 0)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busyRef.current) return
    setErr('')
    setSavedAt(null)
    if (!status) {
      setErr(tf('rsvp_pick', lang))
      return
    }
    if (status === 'yes' && adults + kids < 1) {
      setErr(tf('need_one', lang))
      return
    }
    busyRef.current = true
    setBusy(true)
    const res = await sendRsvp(slug, token, {
      status,
      adults: status === 'no' ? 0 : Math.min(adults, maxA),
      kids: status === 'no' ? 0 : Math.min(kids, maxK),
      no_pork: noPork,
      vegetarian: veg,
      allergy: allergy.trim(),
      message: message.trim(),
    })
    busyRef.current = false
    setBusy(false)
    if (res.ok) {
      if (res.data.state === 'ok' && res.data.party) {
        onSaved(res.data.party)
        setSavedAt(res.data.party.rsvp.answered_at ?? new Date().toISOString())
      } else {
        setErr(t('rsvp_closed', lang))
      }
      return
    }
    if (res.network || res.unsure) setErr(tf('unsure', lang))
    else if (res.rateLimited) setErr(tf('send_rate_limited', lang))
    else if (res.message) setErr(t('server_msg', lang, { message: res.message }))
    else setErr(tf('send_failed', lang))
  }

  const deadlineText = deadline ? tf('rsvp_deadline', lang, { date: lang === 'en' ? englishDate(deadline, false) : thaiDate(deadline) }) : ''

  return (
    <form onSubmit={submit} className={`${CARD} mt-4 p-4 text-left sm:p-5`} aria-labelledby="seat-rsvp-title" noValidate>
      <h2 id="seat-rsvp-title" className="text-lg font-extrabold text-gray-900">{tf('rsvp_title', lang)}</h2>
      {deadlineText && <p className="mt-0.5 text-sm text-gray-600">{deadlineText}</p>}

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-label={tf('rsvp_title', lang)}>
        {(['yes', 'no', 'maybe'] as const).map(s => (
          <button key={s} type="button" className={BTN_CHOICE} aria-pressed={status === s} onClick={() => setStatus(s)}>
            {t(s === 'yes' ? 'rsvp_yes' : s === 'no' ? 'rsvp_no' : 'rsvp_maybe', lang)}
          </button>
        ))}
      </div>

      {status !== 'no' && (
        <>
          <div className="mt-4 flex flex-wrap gap-6">
            <Stepper id="seat-step-a" label={tf('adults', lang)} value={Math.min(adults, maxA)} min={0} max={maxA} onChange={setAdults} lang={lang} />
            <Stepper id="seat-step-k" label={tf('kids', lang)} value={Math.min(kids, maxK)} min={0} max={maxK} onChange={setKids} lang={lang} />
          </div>
          {!party.rsvp_allow_more && (
            <p className="mt-1.5 text-xs text-gray-500">{tf('invited_cap', lang, { adults: party.invited.adults, kids: party.invited.kids })}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={BTN_CHOICE} aria-pressed={noPork} onClick={() => setNoPork(v => !v)}>{tf('no_pork', lang)}</button>
            <button type="button" className={BTN_CHOICE} aria-pressed={veg} onClick={() => setVeg(v => !v)}>{tf('vegetarian', lang)}</button>
          </div>
          <label className={`${LABEL} mt-4`} htmlFor="seat-allergy">{tf('allergy', lang)}</label>
          <input id="seat-allergy" className="input !text-base" value={allergy} maxLength={200} onChange={e => setAllergy(e.target.value)} autoComplete="off" />
        </>
      )}
      <label className={`${LABEL} mt-4`} htmlFor="seat-msg">{tf('message', lang)}</label>
      <textarea id="seat-msg" className="input min-h-[88px] !text-base" value={message} maxLength={500} rows={3} onChange={e => setMessage(e.target.value)} />

      {err && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
      {savedAt && !err && (
        <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700" role="status">
          {tf('rsvp_saved', lang)} · {tf('rsvp_saved_at', lang, { time: bkkTime(savedAt) })}
        </p>
      )}
      <button type="submit" className={`${BTN_PRIMARY} mt-4 w-full`} disabled={busy}>
        {busy ? tf('sending', lang) : tf('submit', lang)}
      </button>
    </form>
  )
}
