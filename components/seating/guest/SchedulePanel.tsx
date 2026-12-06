'use client'
// ===== ร้านผังงานแต่ง: กำหนดการของงาน + Wi-Fi ของงาน (ถ้าเจ้าภาพใส่ไว้) =====
// ภาษาอังกฤษใช้ label_en ถ้ามี ไม่มี = ภาษาไทย ; ไม่มีทั้งกำหนดการและ Wi-Fi → ไม่แสดงอะไร
import type { SeatPublicEvent } from '@/lib/seating'
import { t, type GuestLang } from './i18n'
import { CARD, Icon } from './ui'

export default function SchedulePanel({ ev, lang }: { ev: SeatPublicEvent; lang: GuestLang }) {
  const rows = ev.schedule ?? []
  const wifi = ev.wifi ?? null
  if (rows.length === 0 && !wifi) return null
  return (
    <section className={`${CARD} p-4 sm:p-5`} aria-labelledby={rows.length > 0 ? 'seat-schedule-title' : undefined}>
      {rows.length > 0 && (
        <>
          <h2 id="seat-schedule-title" className="mb-3 flex items-center gap-2 text-base font-extrabold text-gray-900">
            <Icon name="clock" className="text-brand-700" />
            {t('schedule', lang)}
          </h2>
          <ol className="divide-y divide-gray-150">
            {rows.map((r, i) => (
              <li key={i} className="flex gap-4 py-2.5">
                <span className="w-14 shrink-0 font-extrabold text-brand-700">{r.time}</span>
                <span className="min-w-0 flex-1 break-words text-gray-900">{lang === 'en' ? r.label_en || r.label : r.label}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      {wifi && (
        <div className={`flex items-start gap-2 text-sm text-gray-800 ${rows.length > 0 ? 'mt-3 border-t border-gray-150 pt-3' : ''}`}>
          <Icon name="wifi" className="mt-0.5 shrink-0 text-brand-700" />
          <p className="min-w-0 break-words">
            <span className="font-extrabold">{t('wifi', lang)}</span> {wifi.name}
            {wifi.pass ? <span className="block">{t('wifi_pass', lang, { pass: wifi.pass })}</span> : null}
          </p>
        </div>
      )}
    </section>
  )
}
