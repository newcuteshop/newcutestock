'use client'
// ชิ้นส่วนที่ทุกแท็บของหน้าตั้งค่าใช้ร่วมกัน (ช่องข้อความ ช่องตัวเลข รายการข้อความ)
import { createContext, useContext, useEffect, useState, type HTMLInputTypeAttribute, type InputHTMLAttributes, type ReactNode } from 'react'
import clsx from 'clsx'
import { ArrowDown, ArrowUp, ArrowUpDown, Plus, RotateCcw, Trash2, type LucideIcon } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { DEFAULT_CAR_SETTINGS, type CarBoot, type CarSettings } from '@/lib/cars'
import { Field } from '@/components/cars/kit/ui'
import { LIST_DEFAULTS, LIST_RULES, NUM_RULES, TEXT_MAX, moveRow, newKey, toRows, type FormKey, type ListKey, type NumKey, type SettingsForm, type TextKey } from './settingsForm'

export interface Ask { title: string; body: string; confirm: string; run(): void }
export interface SettingsCtx {
  form: SettingsForm
  set<K extends FormKey>(k: K, v: SettingsForm[K]): void
  /** ข้อผิดพลาดของช่อง (มีค่าหลังกดบันทึกครั้งแรกเท่านั้น) */
  errors: Readonly<Record<string, string>>
  /** จำนวนครั้งที่กดบันทึกแล้วไม่ผ่าน */
  tried: number
  /** ค่าที่ใช้คำนวณตัวอย่าง = ที่บันทึกไว้ + ช่องที่พิมพ์ถูกแล้ว */
  live: CarSettings
  boot: CarBoot
  busy: boolean
  ask(a: Ask): void
}
export const SettingsContext = createContext<SettingsCtx | null>(null)
export function useSettings(): SettingsCtx {
  const c = useContext(SettingsContext)
  if (!c) throw new Error('ช่องตั้งค่าต้องอยู่ในหน้าตั้งค่าร้าน')
  return c
}

/** ย้ายแถวแล้วปุ่มเดิมหลุดโฟกัส (React ย้ายกล่อง) → โฟกัสกลับ ; สุดทางแล้ว = ปุ่มอีกทิศ */
export function refocus(...ids: string[]) {
  requestAnimationFrame(() => {
    for (const id of ids) {
      const el = document.getElementById(id)
      if (el && !(el as HTMLButtonElement).disabled) { el.focus(); return }
    }
  })
}

export function SectionCard({ icon: Icon, title, note, aside, children }: { icon: LucideIcon; title: string; note?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="card min-w-0">
      <div className="card-header flex-wrap">
        <div className="min-w-0">
          <h2 className="section-title"><Icon {...ICON} />{title}</h2>
          {note && <p className="mt-0.5 text-sm text-gray-600">{note}</p>}
        </div>
        {aside}
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  )
}

/** ข้อความผิดพลาดของทั้งรายการ (data-bad = ปุ่มบันทึกเลื่อนมาหา) */
export function GroupError({ text }: { text?: string }) {
  return text ? <p data-bad tabIndex={-1} role="alert" className="text-sm font-medium text-red-700 outline-none">{text}</p> : null
}

export function TextField({ k, label, hint, rows, type = 'text', inputMode, placeholder, className }: {
  k: TextKey; label: string; hint?: ReactNode; rows?: number; type?: HTMLInputTypeAttribute; inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode']; placeholder?: string; className?: string
}) {
  const { form, set, errors } = useSettings()
  return (
    <Field label={label} hint={hint} error={errors[k]} className={className}>
      {p => rows
        ? <textarea {...p} rows={rows} maxLength={TEXT_MAX[k]} className="input" placeholder={placeholder} value={form[k]} onChange={e => set(k, e.target.value)} />
        : <input {...p} type={type} inputMode={inputMode} maxLength={TEXT_MAX[k]} autoComplete="off" className="input" placeholder={placeholder} value={form[k]} onChange={e => set(k, e.target.value)} />}
    </Field>
  )
}

/** ช่องตัวเลข + หน่วย + คำอธิบายสั้น + ตัวอย่างที่คิดจากค่าที่กำลังพิมพ์ */
export function NumField({ k, label, hint, example }: { k: NumKey; label: string; hint: string; example?: string }) {
  const { form, set, errors } = useSettings()
  return (
    <Field label={label} error={errors[k]} className="min-w-0" hint={<>{hint}{example && <span className="mt-1 block font-medium text-brand-800">{example}</span>}</>}>
      {p => (
        <div className="flex items-center gap-2">
          <input {...p} type="text" inputMode={'whole' in NUM_RULES[k] ? 'numeric' : 'decimal'} maxLength={14} autoComplete="off" className="input min-w-0 flex-1 text-right font-semibold tabular-nums"
            value={form[k]} onChange={e => set(k, e.target.value)} onFocus={e => e.currentTarget.select()} />
          <span className="w-16 shrink-0 text-sm text-gray-600">{NUM_RULES[k].unit}</span>
        </div>
      )}
    </Field>
  )
}

const GROW = 'input col-start-1 row-start-1 !min-h-[44px] !py-[9px] !leading-6'
/** รายการข้อความ: เพิ่ม แก้ ลบ เรียงลำดับ คืนค่าเริ่มต้น (Enter = เพิ่มบรรทัดถัดไป) */
export interface CellProps { id: string; text: string; label: string; placeholder: string; bad: boolean; onText(v: string): void; onEnter(): void }
/** cell/show = ช่องแบบพิเศษแทนช่องข้อความ และข้อความที่ใช้เรียกบรรทัดนั้น */
export function WordList({ k, item, placeholder, empty, cell, show = x => x }: { k: ListKey; item: string; placeholder: string; empty?: string; cell?(p: CellProps): ReactNode; show?(text: string): string }) {
  const { form, set, errors, ask } = useSettings()
  const [sorting, setSorting] = useState(false)
  const rows = form[k], rule = LIST_RULES[k], preset = LIST_DEFAULTS[k] ?? DEFAULT_CAR_SETTINGS[k]
  const isPreset = rows.length === preset.length && rows.every((r, i) => r.text.trim() === preset[i])
  const id = (key: string, part = '') => `cs-${k}-${key}${part}`
  const full = rows.length >= rule.max
  const alone = rows.length < 2
  useEffect(() => { if (alone) setSorting(false) }, [alone]) // เหลือแถวเดียว ปุ่มปิดโหมดเรียงหายไปแล้ว ต้องปิดให้เอง

  function addAt(i: number) {
    if (full) return
    const row = { key: newKey(), text: '' }
    set(k, [...rows.slice(0, i), row, ...rows.slice(i)])
    refocus(id(row.key))
  }
  function move(i: number, by: -1 | 1) {
    const key = rows[i].key
    set(k, moveRow(rows, i, by))
    refocus(id(key, by < 0 ? '-up' : '-down'), id(key, by < 0 ? '-down' : '-up'))
  }

  return (
    <div className="space-y-2">
      {rows.length === 0 && empty && <p className="panel p-3 text-sm text-gray-600">{empty}</p>}
      <ol className="grid gap-2 xl:grid-cols-2 xl:gap-x-6">
        {rows.map((r, i) => {
          const err = errors[`${k}.${r.key}`]
          return (
            <li key={r.key} className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-6 shrink-0 text-right text-sm tabular-nums text-gray-500">{i + 1}</span>
                {sorting ? <span className="min-w-0 flex-1 break-words text-sm text-gray-900">{show(r.text)}</span> : cell ? cell({ id: id(r.key), text: r.text, label: `${item}ที่ ${i + 1}`, placeholder, bad: !!err, onText: text => set(k, rows.map(x => (x.key === r.key ? { ...x, text } : x))), onEnter: () => addAt(i + 1) }) : (
                  // ช่องสูงตามข้อความ (กล่องซ่อนด้านหลังเป็นตัวดันความสูง) : ข้อยาวอ่านได้ครบบนมือถือ
                  <span className="grid min-w-0 flex-1">
                    <span aria-hidden="true" className={clsx(GROW, 'invisible whitespace-pre-wrap break-words')}>{r.text} </span>
                    <textarea id={id(r.key)} rows={1} className={clsx(GROW, 'resize-none overflow-hidden')} value={r.text} maxLength={rule.len} placeholder={placeholder} autoComplete="off" aria-label={`${item}ที่ ${i + 1}`} aria-invalid={err ? true : undefined}
                      onChange={e => set(k, rows.map(x => (x.key === r.key ? { ...x, text: e.target.value.replace(/[\r\n]+/g, ' ') } : x)))}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); addAt(i + 1) } }} />
                  </span>
                )}
                {sorting ? (
                  <>
                    <button type="button" id={id(r.key, '-up')} disabled={i === 0} onClick={() => move(i, -1)} className="btn-icon btn-icon-plain shrink-0" aria-label={`เลื่อน ${show(r.text)} ขึ้น`}><ArrowUp {...ICON_SM} /></button>
                    <button type="button" id={id(r.key, '-down')} disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="btn-icon btn-icon-plain shrink-0" aria-label={`เลื่อน ${show(r.text)} ลง`}><ArrowDown {...ICON_SM} /></button>
                  </>
                ) : <button type="button" onClick={() => set(k, rows.filter(x => x.key !== r.key))} className="btn-icon btn-icon-plain shrink-0" aria-label={`ลบ${item}ที่ ${i + 1}`}><Trash2 {...ICON_SM} /></button>}
              </div>
              {err && <p role="alert" className="ml-8 mt-1 text-xs font-medium text-red-700">{err}</p>}
            </li>
          )
        })}
      </ol>
      <GroupError text={errors[k]} />
      <div className="flex flex-wrap gap-2">
        {!sorting && <button type="button" disabled={full} onClick={() => addAt(rows.length)} className="btn-dashed px-3"><Plus {...ICON_SM} />{full ? `ครบ ${rule.max} รายการแล้ว` : `เพิ่ม${item}`}</button>}
        {rows.length > 1 && <button type="button" aria-pressed={sorting} onClick={() => setSorting(v => !v)} className="chip-toggle"><ArrowUpDown {...ICON_SM} />{sorting ? 'เรียงเสร็จแล้ว' : 'เรียงลำดับ'}</button>}
        {!isPreset && preset.length > 0 && (
          <button type="button" className="btn-ghost" onClick={() => ask({
            title: `คืนค่าเริ่มต้นของ${item}`, body: `รายการที่แก้ไว้ทั้งหมดจะถูกแทนด้วยชุดเริ่มต้น ${preset.length} รายการ (มีผลเมื่อกดบันทึก)`, confirm: 'คืนค่าเริ่มต้น', run: () => set(k, toRows(preset)),
          })}><RotateCcw {...ICON_SM} />คืนค่าเริ่มต้น</button>
        )}
      </div>
    </div>
  )
}
