'use client'
// ===== ร้านผังงานแต่ง: ช่องค้นหาชื่อของแขก =====
// ช่อง 16px (iOS ไม่ซูมเอง) ปิดเติมอัตโนมัติ ปุ่ม Enter บนคีย์บอร์ดเป็น "ค้นหา" ; ค้นเองหลังหยุดพิมพ์ 400 ms หรือกดปุ่มค้นหา
// อย่างน้อย 2 ตัวอักษร (นับคร่าวๆ ที่นี่ — ฐานข้อมูลตัดสินจริงด้วย seat_query_key แล้วตอบ too_short ; ไม่โหลด lib/seatingSearch เพื่อให้หน้าแรกเบา)
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { t, type GuestLang } from './i18n'
import { BTN_PRIMARY, Icon } from './ui'

const DEBOUNCE_MS = 400

/** คีย์คร่าวๆ ของคำค้น (ตัวพิมพ์เล็ก ตัดวรรณยุกต์/ช่องว่าง/เครื่องหมาย) — ใช้นับความยาวขั้นต่ำและกันค้นคำเดิมซ้ำ */
export function searchKey(q: string): string {
  return q.toLowerCase().replace(/[\u0E47-\u0E4C]/g, '').replace(/[^0-9a-z\u0E01-\u0E5B]/g, '')
}

export default function SearchBox({
  lang,
  busy,
  onSearch,
  label,
  autoFocus = false,
}: {
  lang: GuestLang
  busy: boolean
  /** explicit = กดค้นหาเอง (ไม่ใช่ค้นอัตโนมัติระหว่างพิมพ์) */
  onSearch: (q: string, explicit: boolean) => void
  label?: string
  autoFocus?: boolean
}) {
  const [q, setQ] = useState('')
  const [short, setShort] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onSearchRef = useRef(onSearch)
  onSearchRef.current = onSearch

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  function change(v: string) {
    setQ(v)
    setShort(false)
    if (timer.current) clearTimeout(timer.current)
    if (searchKey(v).length < 2) return
    timer.current = setTimeout(() => onSearchRef.current(v, false), DEBOUNCE_MS)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (timer.current) clearTimeout(timer.current)
    if (searchKey(q).length < 2) {
      setShort(true)
      return
    }
    onSearchRef.current(q, true)
  }

  return (
    <form role="search" onSubmit={submit} className="w-full">
      <label htmlFor="seat-q" className="mb-2 block text-base font-extrabold text-gray-900">
        {label ?? t('search_label', lang)}
      </label>
      <div className="flex gap-2">
        <input
          id="seat-q"
          type="search"
          className="input min-w-0 flex-1 !text-base"
          value={q}
          onChange={e => change(e.target.value)}
          placeholder={t('search_placeholder', lang)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={60}
          autoFocus={autoFocus}
          aria-describedby="seat-q-hint"
        />
        <button type="submit" className={`${BTN_PRIMARY} shrink-0`} disabled={busy}>
          <Icon name="search" />
          <span>{busy ? t('searching', lang) : t('search_button', lang)}</span>
        </button>
      </div>
      <p id="seat-q-hint" className={`mt-1.5 text-sm ${short ? 'text-red-700' : 'text-gray-500'}`} aria-live="polite">
        {t('search_min', lang)}
      </p>
    </form>
  )
}
