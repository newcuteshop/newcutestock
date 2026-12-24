'use client'
// /day: เครื่องนี้จำบัญชีหนึ่งไว้ แต่แตะมาจาก widget ของอีกบัญชี (#k=กุญแจ) → ถามว่าจะใช้ของใคร
// ไม่ถาม = งานที่เพิ่มจากเครื่องนี้ขึ้นชื่อผิดคนโดยไม่รู้ตัว ; ไม่สลับให้เอง = ลิงก์ที่คนอื่นส่งมาเปลี่ยนเจ้าของเครื่องไม่ได้
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { dayKeyOf } from '@/lib/agenda'
import { checkDay, openDay, type OwnerClash } from '@/lib/agendaClient'
import { ICON } from '@/components/theme/icons'

export default function OwnerSwitch({ day, add }: { day: string; add: boolean }) {
  const key = useRef<string | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [who, setWho] = useState<OwnerClash | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (key.current !== null) return // โหมดพัฒนาเรียกซ้ำ 2 รอบ
    key.current = dayKeyOf(window.location.hash) // อ่านก่อน AgendaApp ตัดออกจากที่อยู่ (effect ของลูกทำงานก่อนแม่)
    if (key.current) void checkDay(key.current).then(setWho)
  }, [])
  useEffect(() => { if (who) boxRef.current?.focus({ preventScroll: true }) }, [who])

  if (!who) return null

  async function change() {
    if (busy || !key.current) return
    setBusy(true)
    setError('')
    const r = await openDay(key.current)
    if (r.ok) window.location.replace(`/day?d=${day}${add ? '&add=1' : ''}`)
    else {
      setBusy(false)
      setError(r.message)
    }
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (!busy) setWho(null)
    } else if (e.key === 'Tab') {
      const list = Array.from(boxRef.current?.querySelectorAll<HTMLElement>('button') ?? [])
      const at = list.indexOf(document.activeElement as HTMLElement)
      const go = e.shiftKey ? (at <= 0 ? list[list.length - 1] : null) : (at === -1 || at === list.length - 1 ? list[0] : null)
      if (go) { e.preventDefault(); go.focus() }
    }
  }

  return (
    <div className="agd-modal" onKeyDown={onKey}>
      <div className="agd-layer"><div className="agd-ask-layer">
        <div ref={boxRef} role="alertdialog" aria-modal="true" aria-labelledby="agd-owner-title" aria-describedby="agd-owner-text" tabIndex={-1} className="agd-ask">
          <h3 id="agd-owner-title">widget นี้เป็นของ {who.widget}</h3>
          <p id="agd-owner-text">
            {who.now === null
              ? 'บัญชีที่เครื่องนี้จำไว้ ใช้ตารางงานไม่ได้แล้ว'
              : `แต่เครื่องนี้เปิดตารางงานในชื่อ ${who.now} อยู่ งานที่เพิ่มจะขึ้นชื่อ ${who.now}`}
          </p>
          {error && <p role="alert" className="agd-hint agd-hint-err">{error}</p>}
          <button type="button" className="agd-btn agd-btn-main" aria-disabled={busy} onClick={() => void change()}>
            {busy && <Loader2 {...ICON} className="animate-spin" />}ใช้ชื่อ {who.widget}
          </button>
          <button type="button" className="agd-btn" aria-disabled={busy} onClick={() => { if (!busy) setWho(null) }}>{who.now === null ? 'ปิด' : `ใช้ชื่อ ${who.now} ต่อ`}</button>
        </div>
      </div></div>
    </div>
  )
}
