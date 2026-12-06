'use client'
// ===== ร้านผังงานแต่ง: ฟอร์มตอบรับแบบเปิด /seat/<slug>/rsvp (แขกที่ยังไม่มีชื่อในรายชื่อ — โหลดแยกเมื่อแสดงเท่านั้น) =====
// - ส่งไป /api/seat/rsvp-open → รายการใหม่เข้า "รอตรวจ" ของเจ้าภาพเสมอ (ไม่แก้รายชื่อเดิม ไม่ตอบโต๊ะกลับ)
// - รหัสคำขอ (client_id) เก็บใน sessionStorage จนกว่าจะส่งสำเร็จ → กดส่งซ้ำ/สัญญาณหลุดแล้วส่งใหม่ ไม่เกิดรายการซ้ำ
// - กรอกเบอร์โทร → ต้องติ๊กยินยอมก่อนส่ง (PDPA) ; ประกาศความเป็นส่วนตัวแสดงเหนือปุ่มส่งเสมอ
// - "ส่งคำตอบแล้ว" แสดงเฉพาะเมื่อเซิร์ฟเวอร์ยืนยัน (received) เท่านั้น
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { guestUuid, sendOpenRsvp } from './api'
import { t, type GuestLang } from './i18n'
import { tf } from './i18nForms'
import Notice from './Notice'
import { guestEventPath } from './paths'
import Stepper from './Stepper'
import { BTN_CHOICE, BTN_PRIMARY, BTN_SECONDARY, CARD, LABEL } from './ui'

const PHONE_RE = /^[0-9+ -]*$/

export default function OpenRsvpForm({ slug, lang }: { slug: string; lang: GuestLang }) {
  const storeKey = `seat-rsvp-cid:${slug}`
  const [name, setName] = useState('')
  const [nickname, setNickname] = useState('')
  const [side, setSide] = useState<'groom' | 'bride' | 'both'>('both')
  const [status, setStatus] = useState<'yes' | 'no' | null>(null)
  const [adults, setAdults] = useState(1)
  const [kids, setKids] = useState(0)
  const [noPork, setNoPork] = useState(false)
  const [veg, setVeg] = useState(false)
  const [allergy, setAllergy] = useState('')
  const [message, setMessage] = useState('')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const busyRef = useRef(false)
  const cid = useRef<string>('')

  useEffect(() => {
    try {
      cid.current = window.sessionStorage.getItem(storeKey) || ''
    } catch {
      cid.current = ''
    }
  }, [storeKey])

  function clientId(): string {
    if (cid.current) return cid.current
    cid.current = guestUuid()
    try {
      window.sessionStorage.setItem(storeKey, cid.current)
    } catch {
      // ไม่มี sessionStorage — ใช้ค่าในหน่วยความจำ (กดซ้ำในหน้านี้ยังเป็นรหัสเดิม)
    }
    return cid.current
  }

  function resetForAnother() {
    cid.current = ''
    try { window.sessionStorage.removeItem(storeKey) } catch { /* ไม่มีอะไรให้ลบ */ }
    setName('')
    setNickname('')
    setStatus(null)
    setAdults(1)
    setKids(0)
    setNoPork(false)
    setVeg(false)
    setAllergy('')
    setMessage('')
    setPhone('')
    setConsent(false)
    setErr('')
    setDone(false)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busyRef.current) return
    setErr('')
    const n = name.trim()
    const ph = phone.trim()
    if (n.length < 2) return setErr(tf('name_needed', lang))
    if (!status) return setErr(tf('rsvp_pick', lang))
    if (status === 'yes' && adults + kids < 1) return setErr(tf('need_one', lang))
    if (!PHONE_RE.test(ph)) return setErr(tf('phone_bad', lang))
    if (ph && !consent) return setErr(tf('consent_needed', lang))
    busyRef.current = true
    setBusy(true)
    const res = await sendOpenRsvp(slug, {
      client_id: clientId(),
      name: n,
      nickname: nickname.trim(),
      phone: ph,
      side,
      status,
      adults: status === 'no' ? 0 : adults,
      kids: status === 'no' ? 0 : kids,
      no_pork: noPork,
      vegetarian: veg,
      allergy: allergy.trim(),
      message: message.trim(),
      consent: ph ? consent : false,
    })
    busyRef.current = false
    setBusy(false)
    if (res.ok) {
      if (res.data.received) {
        try { window.sessionStorage.removeItem(storeKey) } catch { /* ไม่มีอะไรให้ลบ */ }
        cid.current = ''
        setDone(true)
      } else {
        setErr(t('open_closed', lang))
      }
      return
    }
    if (res.network || res.unsure) setErr(tf('unsure', lang))
    else if (res.rateLimited) setErr(tf('send_rate_limited', lang))
    else if (res.message) setErr(t('server_msg', lang, { message: res.message }))
    else setErr(tf('send_failed', lang))
  }

  if (done) {
    return (
      <Notice tone="ok" title={tf('open_done', lang)} role="status">
        <a href={guestEventPath(slug)} className={BTN_PRIMARY}>{t('back_event', lang)}</a>
        <button type="button" className={BTN_SECONDARY} onClick={resetForAnother}>{tf('open_another', lang)}</button>
      </Notice>
    )
  }

  const req = <span className="text-red-700" aria-hidden="true"> *</span>
  return (
    <form onSubmit={submit} className={`${CARD} p-4 sm:p-6`} aria-labelledby="seat-open-title" noValidate>
      <h2 id="seat-open-title" className="text-xl font-extrabold text-gray-900">{tf('open_title', lang)}</h2>
      <p className="mt-1 text-[15px] text-gray-600">{tf('open_intro', lang)}</p>

      <label className={`${LABEL} mt-4`} htmlFor="seat-o-name">{tf('name_label', lang)}{req}</label>
      <input id="seat-o-name" className="input !text-base" value={name} maxLength={120} onChange={e => setName(e.target.value)} autoComplete="name" required aria-required="true" />

      <label className={`${LABEL} mt-4`} htmlFor="seat-o-nick">{tf('nickname_label', lang)}</label>
      <input id="seat-o-nick" className="input !text-base" value={nickname} maxLength={60} onChange={e => setNickname(e.target.value)} autoComplete="nickname" />

      <p className={`${LABEL} mt-4`} id="seat-o-side">{tf('side_label', lang)}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-labelledby="seat-o-side">
        {(['groom', 'bride', 'both'] as const).map(s => (
          <button key={s} type="button" className={BTN_CHOICE} aria-pressed={side === s} onClick={() => setSide(s)}>
            {t(s === 'groom' ? 'side_groom' : s === 'bride' ? 'side_bride' : 'side_both', lang)}
          </button>
        ))}
      </div>

      <p className={`${LABEL} mt-4`} id="seat-o-coming">{tf('coming_label', lang)}{req}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-labelledby="seat-o-coming">
        <button type="button" className={BTN_CHOICE} aria-pressed={status === 'yes'} onClick={() => setStatus('yes')}>{tf('open_yes', lang)}</button>
        <button type="button" className={BTN_CHOICE} aria-pressed={status === 'no'} onClick={() => setStatus('no')}>{tf('open_no', lang)}</button>
      </div>

      {status !== 'no' && (
        <>
          <div className="mt-4 flex flex-wrap gap-6">
            <Stepper id="seat-o-a" label={tf('adults', lang)} value={adults} min={0} max={20} onChange={setAdults} lang={lang} />
            <Stepper id="seat-o-k" label={tf('kids', lang)} value={kids} min={0} max={20} onChange={setKids} lang={lang} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={BTN_CHOICE} aria-pressed={noPork} onClick={() => setNoPork(v => !v)}>{tf('no_pork', lang)}</button>
            <button type="button" className={BTN_CHOICE} aria-pressed={veg} onClick={() => setVeg(v => !v)}>{tf('vegetarian', lang)}</button>
          </div>
          <label className={`${LABEL} mt-4`} htmlFor="seat-o-allergy">{tf('allergy', lang)}</label>
          <input id="seat-o-allergy" className="input !text-base" value={allergy} maxLength={200} onChange={e => setAllergy(e.target.value)} autoComplete="off" />
        </>
      )}

      <label className={`${LABEL} mt-4`} htmlFor="seat-o-msg">{tf('message', lang)}</label>
      <textarea id="seat-o-msg" className="input min-h-[88px] !text-base" value={message} maxLength={500} rows={3} onChange={e => setMessage(e.target.value)} />

      <label className={`${LABEL} mt-4`} htmlFor="seat-o-phone">{tf('phone_label', lang)}</label>
      <input id="seat-o-phone" className="input !text-base" type="tel" inputMode="tel" value={phone} maxLength={30} onChange={e => setPhone(e.target.value)} autoComplete="tel" />
      {phone.trim() && (
        <label className="mt-2 flex min-h-[44px] cursor-pointer items-start gap-3 text-[15px] text-gray-800">
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--c-brand-600))]" checked={consent} onChange={e => setConsent(e.target.checked)} />
          <span>{tf('consent', lang)}</span>
        </label>
      )}

      <p className="mt-4 rounded-lg bg-gray-50 px-3 py-2.5 text-sm leading-relaxed text-gray-700">{tf('privacy', lang)}</p>

      {err && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
      <button type="submit" className={`${BTN_PRIMARY} mt-4 w-full`} disabled={busy}>
        {busy ? tf('sending', lang) : tf('submit', lang)}
      </button>
    </form>
  )
}
