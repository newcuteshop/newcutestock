'use client'
// ===== ร้านผังงานแต่ง: ปุ่ม − จำนวน + (จำนวนผู้ใหญ่/เด็กในฟอร์มตอบรับ) — ปุ่มใหญ่ 44px กดง่ายบนมือถือ =====
import type { GuestLang } from './i18n'
import { tf } from './i18nForms'
import { ICON_BTN, Icon, LABEL } from './ui'

export default function Stepper({ id, label, value, min, max, onChange, lang }: { id: string; label: string; value: number; min: number; max: number; onChange: (v: number) => void; lang: GuestLang }) {
  return (
    <div>
      <span className={LABEL} id={id}>{label}</span>
      <div className="flex items-center gap-2" role="group" aria-labelledby={id}>
        <button type="button" className={ICON_BTN} aria-label={tf('fewer', lang, { label })} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
          <Icon name="minus" />
        </button>
        <output className="w-10 text-center text-xl font-extrabold text-gray-900" aria-live="polite">{value}</output>
        <button type="button" className={ICON_BTN} aria-label={tf('more', lang, { label })} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  )
}
