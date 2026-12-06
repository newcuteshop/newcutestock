'use client'
// ===== ตัวแก้ผัง: เรียงเลขโต๊ะใหม่ — เลือกโต๊ะ (ทั้งหมด/ที่เลือก/ตามอักษรนำหน้า) · ลำดับ (เป็นแถว / ใกล้เวทีก่อน) · เลขเริ่ม · อักษรนำหน้า =====
// ดูตัวอย่าง เดิม → ใหม่ ก่อนกดใช้ · id ของโต๊ะไม่เปลี่ยน → แขกที่จัดไว้ยังอยู่โต๊ะเดิม · ย้อนกลับได้ 1 ขั้น
import { useMemo, useState } from 'react'
import { ListOrdered } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON } from '@/components/theme/icons'
import type { LayoutDoc } from '@/lib/seating'
import { applyRenumber, planRenumber, renumberClashes, type RenumberMode } from './ops'

const PREFIX_RE = /^[A-Za-zก-ฮ0-9]{0,4}$/

type Scope = 'all' | 'selected' | 'prefix'

export default function RenumberDialog({
  doc, sel, onApply, onClose,
}: {
  doc: LayoutDoc
  sel: string[]
  onApply: (doc: LayoutDoc) => void
  onClose: () => void
}) {
  const tables = doc.items.filter(i => i.type === 'table')
  const selectedTables = tables.filter(t => sel.includes(t.id))
  const prefixes = Array.from(new Set(tables.map(t => t.prefix ?? ''))).sort()
  const [scope, setScope] = useState<Scope>(selectedTables.length > 0 ? 'selected' : 'all')
  const [scopePrefix, setScopePrefix] = useState(prefixes[0] ?? '')
  const [mode, setMode] = useState<RenumberMode>('rows')
  const [start, setStart] = useState('1')
  const [keepPrefix, setKeepPrefix] = useState(true)
  const [prefix, setPrefix] = useState('')

  const ids = useMemo(() => {
    if (scope === 'selected') return selectedTables.map(t => t.id)
    if (scope === 'prefix') return tables.filter(t => (t.prefix ?? '') === scopePrefix).map(t => t.id)
    return tables.map(t => t.id)
  }, [scope, scopePrefix, tables, selectedTables])

  const startN = Number(start)
  const startOk = Number.isInteger(startN) && startN >= 0 && startN <= 9999
  const prefixOk = keepPrefix || PREFIX_RE.test(prefix.trim())
  const plan = useMemo(
    () => (startOk && prefixOk ? planRenumber(doc, ids, mode, startN, keepPrefix ? null : prefix.trim()) : []),
    [doc, ids, mode, startN, startOk, keepPrefix, prefix, prefixOk],
  )
  const tooBig = plan.some(p => p.num > 9999)
  const clashes = useMemo(() => renumberClashes(doc, plan), [doc, plan])
  const stage = doc.items.some(i => i.type === 'stage')
  const err = !startOk ? 'เลขเริ่มต้องเป็นจำนวนเต็ม 0–9999'
    : !prefixOk ? 'อักษรนำหน้าเป็นตัวอักษร/ตัวเลข ไม่เกิน 4 ตัว'
    : tooBig ? 'เลขโต๊ะเกิน 9999'
    : clashes.length ? `เลขใหม่ซ้ำกับโต๊ะอื่นที่ไม่ได้เรียง: ${clashes.slice(0, 6).join(', ')}${clashes.length > 6 ? ' …' : ''}`
    : ''

  return (
    <DialogShell
      title="เรียงเลขโต๊ะใหม่"
      subtitle="แขกที่จัดไว้ยังอยู่โต๊ะเดิม (เปลี่ยนแค่เลข) — กดย้อนกลับได้"
      icon={<ListOrdered {...ICON} />}
      wide
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone="err" text={err} />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>ยกเลิก</button>
            <button type="button" className="btn-primary" disabled={!!err || plan.length === 0}
              onClick={() => { onApply(applyRenumber(doc, plan)); onClose() }}>
              ใช้เลขใหม่ ({plan.length} โต๊ะ)
            </button>
          </div>
        </>
      }
    >
      <fieldset>
        <legend className="field-label">โต๊ะที่จะเรียง</legend>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>ทุกโต๊ะ ({tables.length})</button>
          <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={scope === 'selected'} disabled={selectedTables.length === 0}
            onClick={() => setScope('selected')}>ที่เลือกไว้ ({selectedTables.length})</button>
          <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={scope === 'prefix'} onClick={() => setScope('prefix')}>ตามอักษรนำหน้า</button>
        </div>
        {scope === 'prefix' && (
          <select className="input mt-2" aria-label="อักษรนำหน้า" value={scopePrefix} onChange={e => setScopePrefix(e.target.value)}>
            {prefixes.map(p => <option key={p} value={p}>{p ? `โต๊ะ ${p}…` : 'โต๊ะไม่มีอักษรนำหน้า'}</option>)}
          </select>
        )}
      </fieldset>

      <fieldset>
        <legend className="field-label">ลำดับ</legend>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={mode === 'rows'} onClick={() => setMode('rows')}>แถวจากบนลงล่าง ซ้ายไปขวา</button>
          <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={mode === 'stage'} disabled={!stage} onClick={() => setMode('stage')}>เริ่มจากโต๊ะใกล้เวที</button>
        </div>
        {!stage && <p className="field-hint">ผังนี้ยังไม่มีเวที</p>}
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="rn-start">เลขเริ่ม</label>
          <input id="rn-start" className="input" inputMode="numeric" value={start} onChange={e => setStart(e.target.value.replace(/[^0-9]/g, ''))} />
        </div>
        <div>
          <span className="field-label">อักษรนำหน้า</span>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={keepPrefix} onClick={() => setKeepPrefix(true)}>คงเดิม</button>
            <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={!keepPrefix} onClick={() => setKeepPrefix(false)}>ตั้งใหม่</button>
          </div>
          {!keepPrefix && (
            <input className="input mt-2" aria-label="อักษรนำหน้าใหม่" maxLength={4} placeholder="เว้นว่าง = ไม่มี" value={prefix} onChange={e => setPrefix(e.target.value)} />
          )}
        </div>
      </div>

      <section aria-label="ตัวอย่างเลขใหม่">
        <p className="field-label">ตัวอย่าง (เดิม → ใหม่)</p>
        {plan.length === 0 ? (
          <p className="text-sm text-gray-600">ไม่มีโต๊ะที่จะเรียง</p>
        ) : (
          <ul className="grid max-h-56 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2 text-sm sm:grid-cols-3">
            {plan.map(p => (
              <li key={p.id} className="whitespace-nowrap text-gray-800">
                <span className="text-gray-600">{p.from}</span> → <span className="font-semibold">{p.to}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </DialogShell>
  )
}
