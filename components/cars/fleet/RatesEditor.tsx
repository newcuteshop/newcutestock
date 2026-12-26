'use client'
// ตารางราคาต่อวันตามจำนวนวันที่เช่า (ตรวจแบบเดียวกับฐานข้อมูล)
import { Plus, Trash2, Wand2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { dayPriceFor } from '@/lib/cars'
import { RATE_TEMPLATE, newRate, parseRates, type RateDraft } from './fleetModel'

export default function RatesEditor({ rows, onChange, tried, disabled }: { rows: RateDraft[]; onChange(next: RateDraft[]): void; tried: boolean; disabled?: boolean }) {
  const { rates, labels, errors, ok } = parseRates(rows)
  const set = (key: string, p: Partial<RateDraft>) => onChange(rows.map(r => (r.key === key ? { ...r, ...p } : r)))
  const odd = ok && rates.some((r, i) => i > 0 && r.price > rates[i - 1].price)
  const sameAsTemplate = rows.length === RATE_TEMPLATE.length && rows.every((r, i) => r.min === String(RATE_TEMPLATE[i]))
  return (
    <div className="space-y-3">
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((r, i) => {
            const bad = tried && errors[i], badPrice = bad && bad.startsWith('ใส่ราคา')
            return (
            <li key={r.key} className="panel p-3">
              <div className="flex items-end gap-2">
                <label className="w-20 shrink-0 text-xs font-medium text-gray-600">ตั้งแต่ (วัน)
                  <input className="input mt-1 text-center" inputMode="numeric" value={r.min} disabled={disabled} maxLength={4} aria-invalid={bad && !badPrice ? true : undefined} onChange={e => set(r.key, { min: e.target.value })} />
                </label>
                <label className="min-w-0 flex-1 text-xs font-medium text-gray-600">ราคาต่อวัน (บาท)
                  <input className="input mt-1 text-right font-semibold" inputMode="decimal" value={r.price} disabled={disabled} maxLength={10} placeholder="เช่น 2500" aria-invalid={badPrice ? true : undefined} onChange={e => set(r.key, { price: e.target.value })} />
                </label>
                <button type="button" className="btn-icon btn-icon-plain shrink-0" disabled={disabled} aria-label={`ลบช่วงราคาที่ ${i + 1}`} onClick={() => onChange(rows.filter(x => x.key !== r.key))}><Trash2 {...ICON_SM} /></button>
              </div>
              {bad ? <p className="mt-1.5 text-xs font-medium text-red-700">{bad}</p> : labels[i] && <p className="mt-1.5 text-xs text-gray-600">ใช้เมื่อเช่า {labels[i]}</p>}
            </li>
            )
          })}
        </ul>
      )}
      {rows.length === 0 && <p className="text-sm text-amber-800">ยังไม่ได้ตั้งราคา ตอนจองพนักงานจะต้องพิมพ์ราคาเอง</p>}
      {odd && <p className="text-sm text-amber-800">เช่านานขึ้นแต่ราคาต่อวันแพงขึ้น ตรวจตัวเลขอีกครั้ง</p>}
      <div className="flex flex-wrap gap-2">
        {!sameAsTemplate && (
          <button type="button" className="btn-soft" disabled={disabled} onClick={() => onChange(RATE_TEMPLATE.map((m, i) => newRate(String(m), ok && rates.length > 0 ? String(dayPriceFor(rates, m)) : rows[i]?.price ?? '')))}><Wand2 {...ICON_SM} />ใช้ช่วง 1–3, 4–7, 8–14, 15 วันขึ้นไป</button>
        )}
        {rows.length < 12 && <button type="button" className="btn-dashed" disabled={disabled} onClick={() => onChange([...rows, newRate(rows.length === 0 ? '1' : '')])}><Plus {...ICON_SM} />เพิ่มช่วงราคา</button>}
      </div>
    </div>
  )
}
