'use client'
// ป็อปอัปแก้เรื่องเล็กในหน้าใบเช่า: พนักงานส่ง/รับ · โน้ต · ค่าใช้จ่ายที่มาทีหลัง
import { useState } from 'react'
import { ReceiptText, StickyNote, UserCheck } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { baht } from '@/lib/format'
import { round2 } from '@/lib/money'
import { sumLines, type CarSettings, type Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { Field, LinesEditor, fromDrafts, newLine, toDrafts } from '@/components/cars/kit/ui'
import { editRental } from './logic'
import { Row, SaveFooter, useSave } from './parts'

interface Props { rental: Rental; onClose(): void; onSaved(r: Rental): void; onReload(): void }

export function AssignDialog({ rental: r, staff, onClose, onSaved, onReload }: Props & { staff: readonly string[] }) {
  const [send, setSend] = useState(r.send_by)
  const [take, setTake] = useState(r.take_by)
  const save = useSave(onSaved)
  const before = r.status === 'hold' || r.status === 'booked' // ส่งรถไปแล้ว = เปลี่ยนคนส่งไม่ได้
  const patch = { ...(before && send.trim() !== r.send_by ? { send_by: send.trim() } : {}), ...(take.trim() !== r.take_by ? { take_by: take.trim() } : {}) }
  const pick = (label: string, value: string, set: (v: string) => void) => (
    <div className="space-y-2">
      <Field label={label} hint={staff.length === 0 ? 'ผู้จัดการเพิ่มรายชื่อพนักงานได้ที่ตั้งค่าร้าน จะได้แตะเลือก' : undefined}>
        {p => <input {...p} className="input" maxLength={80} autoComplete="off" placeholder="พิมพ์ชื่อ" value={value} disabled={save.busy} onChange={e => set(e.target.value)} />}
      </Field>
      <div className="flex flex-wrap gap-2" role="group" aria-label={`เลือก${label}`}>
        {staff.map(n => <button key={n} type="button" className="chip-toggle" aria-pressed={value.trim() === n} disabled={save.busy} onClick={() => set(value.trim() === n ? '' : n)}>{n}</button>)}
      </div>
    </div>
  )
  return (
    <CarDialog title="พนักงานส่ง-รับรถ" subtitle={r.code} icon={<UserCheck {...ICON_SM} />} busy={save.busy} onClose={onClose}
      footer={<SaveFooter save={save} label="บันทึกพนักงาน" disabled={Object.keys(patch).length === 0} onSave={() => void save.run(() => editRental(r, patch))} onClose={onClose} onReload={onReload} />}>
      {before && pick('คนส่งรถ', send, setSend)}
      {pick('คนรับรถคืน', take, setTake)}
    </CarDialog>
  )
}

export function NoteDialog({ rental: r, onClose, onSaved, onReload }: Props) {
  const [note, setNote] = useState(r.note)
  const save = useSave(onSaved)
  return (
    <CarDialog title="โน้ตของใบเช่า" subtitle={r.code} icon={<StickyNote {...ICON_SM} />} busy={save.busy} onClose={onClose}
      footer={<SaveFooter save={save} label="บันทึกโน้ต" disabled={note.trim() === r.note} onSave={() => void save.run(() => editRental(r, { note: note.trim() }))} onClose={onClose} onReload={onReload} />}>
      <Field label="โน้ต" hint="เห็นเฉพาะคนในร้าน ไม่ขึ้นในสัญญา">
        {p => <textarea {...p} className="input" rows={5} maxLength={2000} value={note} disabled={save.busy} onChange={e => setNote(e.target.value)} />}
      </Field>
    </CarDialog>
  )
}

/** ใบสั่ง ค่าทางด่วน ค่าเสียหาย ฯลฯ ที่รู้ทีหลัง */
export function ChargesDialog({ rental: r, settings, onClose, onSaved, onReload }: Props & { settings: CarSettings }) {
  const [lines, setLines] = useState(() => toDrafts(r.charges))
  const [tried, setTried] = useState(false)
  const save = useSave(onSaved)
  const parsed = fromDrafts(lines)
  const diff = parsed ? round2(sumLines(parsed) - sumLines(r.charges)) : 0
  const same = !!parsed && JSON.stringify(parsed) === JSON.stringify(r.charges.map(l => ({ name: l.name, amount: l.amount })))
  const scratch = r.out_info?.scratch_fee ?? 0, marks = lines.filter(l => l.name.startsWith('ค่าซ่อมรอยใหม่')).length
  const presets = [{ name: 'ค่าทำความสะอาด', amount: settings.clean_fee }, { name: 'ค่ากำจัดกลิ่นบุหรี่', amount: settings.smoke_fee }, { name: 'ค่าเสียหายส่วนแรก', amount: r.deductible }].filter(p => p.amount > 0)
  function submit() {
    setTried(true)
    if (!parsed || same) return
    void save.run(() => carRpc<Rental>('car_set_charges', { p_id: r.id, p_charges: parsed, p_seen: r.updated_at }))
  }
  return (
    <CarDialog title="ค่าใช้จ่ายเพิ่ม" subtitle={`${r.code} · ใบสั่ง ค่าทางด่วน ค่าเสียหาย`} icon={<ReceiptText {...ICON_SM} />} busy={save.busy} onClose={onClose}
      footer={<SaveFooter save={save} label="บันทึกค่าใช้จ่าย" disabled={same} onSave={submit} onClose={onClose} onReload={onReload} />}>
      <div className="flex flex-wrap gap-2" role="group" aria-label="เพิ่มรายการที่ใช้บ่อย">
        {['ใบสั่งจราจร', 'ค่าทางด่วน', 'ค่าซ่อม'].map(n => <button key={n} type="button" className="chip-toggle" disabled={save.busy} onClick={() => setLines([...lines, newLine(n)])}>+ {n}</button>)}
        {scratch > 0 && <button type="button" className="chip-toggle" disabled={save.busy} onClick={() => setLines([...lines, newLine(`ค่าซ่อมรอยใหม่ รอยที่ ${marks + 1}`, scratch)])}>+ ค่าซ่อมรอยใหม่ {baht(scratch)}</button>}
      </div>
      <LinesEditor lines={lines} onChange={setLines} presets={presets} addLabel="รายการอื่น" disabled={save.busy} />
      {tried && !parsed && <DialogMessage tone="err" text="ใส่ชื่อและจำนวนเงินให้ครบทุกรายการ หรือลบบรรทัดที่ไม่ใช้" />}
      {parsed && !same && (
        <dl className="panel space-y-1 px-3.5 py-3 text-sm text-gray-700" aria-live="polite">
          <Row label="ค่าใช้จ่ายเพิ่มรวม" className="font-semibold text-gray-900">{baht(sumLines(parsed))}</Row>
          <Row label={r.due + diff < 0 ? 'ต้องคืนลูกค้า' : 'ค้างชำระหลังบันทึก'}>{baht(Math.abs(round2(r.due + diff)))}</Row>
        </dl>
      )}
      <p className="text-sm leading-relaxed text-gray-600">เก็บได้เท่าที่จ่ายจริงและต้องมีหลักฐานให้ลูกค้าดู</p>
    </CarDialog>
  )
}
