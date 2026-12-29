'use client'
// แท็บ "ข้อสัญญา": แก้ เพิ่ม ลบ เรียง คืนค่า แทรกช่องที่ระบบเติมให้ และดูตัวอย่างสด
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { ArrowDown, ArrowUp, ChevronDown, Eye, Plus, RotateCcw, ScrollText, Trash2 } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { Field } from '@/components/cars/kit/ui'
import { CLAUSE_VARS, DEFAULT_CAR_CLAUSES, contractClauses } from '@/lib/carsContract'
import { GroupError, SectionCard, refocus, useSettings } from './parts'
import { CLAUSE_BODY_MAX, CLAUSE_TITLE_MAX, MAX_CLAUSES, clauseValue, clauseWarnings, isEdited, moveRow, newKey, toClauseRows, type ClauseRow } from './settingsForm'

const LAW = [
  'ร้านเช่ารถต้องใช้สัญญาตามแบบของ สคบ. ตั้งแต่ 30 ธ.ค. 2568 เปลี่ยนคำพูดได้ แต่เรื่องสำคัญต้องอยู่ครบ',
  'เงินประกันที่รับเป็นเงินสดหรือโอน ต้องคืนในวันที่รับรถคืน รับผ่านบัตรเครดิตคืนได้ไม่เกิน 45 วัน จะเก็บไว้รอใบสั่งไม่ได้',
  'ลูกค้าคืนรถก่อนกำหนด ต้องคืนค่าเช่าส่วนที่เหลือ เขียนว่า "ไม่คืนเงิน" ไม่ได้',
  'ความเสียหายต้องบอกลูกค้าตอนรับรถคืน และหักได้เท่าที่จ่ายจริง มีใบเสร็จหรือใบเสนอราคาให้ดู',
  'ห้ามเขียนว่าร้านไม่ต้องรับผิดชอบอะไรเลย ร้านยกเลิกเองได้ทั้งที่ลูกค้าไม่ผิด หรือริบเงินประกันทั้งที่ลูกค้าไม่ผิด',
  'ทำสัญญา 2 ฉบับข้อความตรงกัน ให้ลูกค้า 1 ฉบับทันทีที่เซ็น มีพยาน 2 คน',
]

export default function ClausesTab() {
  const { form, set, errors, tried, live, boot, ask } = useSettings()
  const rows = form.clauses
  const [open, setOpen] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const body = useRef<HTMLTextAreaElement>(null)
  const touched = useRef(false) // ยังไม่เคยแตะช่องข้อความ = แทรกต่อท้าย

  // กดบันทึกแล้วมีข้อที่กรอกไม่ครบ → เปิดข้อนั้นให้เห็นช่องแดง
  useEffect(() => {
    const bad = rows.find(r => errors[`clauses.${r.key}.title`] || errors[`clauses.${r.key}.body`])
    if (bad) setOpen(bad.key)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- เฉพาะตอนกดบันทึก ไม่ใช่ทุกตัวอักษร
  }, [tried])
  useEffect(() => { touched.current = false }, [open])

  const patch = (key: string, p: Partial<ClauseRow>) => set('clauses', rows.map(r => (r.key === key ? { ...r, ...p } : r)))
  const filled = (list: readonly ClauseRow[]) => contractClauses(live, { ...live, clauses: list.map(clauseValue) }, boot.cars.find(c => c.status !== 'off')?.fuel) // ตัวอย่างตามรถคันแรกของร้าน
  const standard = rows.length === DEFAULT_CAR_CLAUSES.length && rows.every((r, i) => r.base === i && !isEdited(r))
  const removed = DEFAULT_CAR_CLAUSES.map((c, i) => ({ c, i })).filter(x => !rows.some(r => r.base === x.i))
  const warned = rows.filter(r => clauseWarnings(rows, r).length > 0).length

  function add(row: ClauseRow, at: number) {
    set('clauses', [...rows.slice(0, at), row, ...rows.slice(at)])
    setOpen(row.key)
  }
  function move(i: number, by: -1 | 1) {
    const key = rows[i].key
    set('clauses', moveRow(rows, i, by))
    refocus(`cs-clause-${key}${by < 0 ? '-up' : '-down'}`, `cs-clause-${key}${by < 0 ? '-down' : '-up'}`)
  }
  function insert(r: ClauseRow, name: string) {
    const el = body.current, token = `{{${name}}}`
    const from = el && touched.current ? el.selectionStart : r.body.length, to = el && touched.current ? el.selectionEnd : from
    patch(r.key, { body: r.body.slice(0, from) + token + r.body.slice(to) })
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(from + token.length, from + token.length) })
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <details className="group panel px-3 sm:px-4">
        <summary className="flex min-h-[48px] cursor-pointer select-none items-center justify-between gap-2 text-sm font-semibold text-gray-900 [&::-webkit-details-marker]:hidden">
          สิ่งที่ต้องรู้ก่อนแก้ข้อสัญญา (กฎปี 2568)
          <ChevronDown {...ICON_SM} className="shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <ul className="list-disc space-y-1.5 pb-3 pl-5 text-sm text-gray-700">{LAW.map(x => <li key={x}>{x}</li>)}</ul>
      </details>

      <SectionCard
        icon={ScrollText}
        title={`ข้อสัญญา ${rows.length} ข้อ`}
        note="แตะที่ชื่อข้อเพื่อเปิดแก้ · สัญญาที่เซ็นไปแล้วไม่เปลี่ยน"
        aside={rows.length > 0 && <button type="button" onClick={() => setPreview(true)} className="btn-secondary px-4"><Eye {...ICON_SM} />ดูตัวอย่างทั้งฉบับ</button>}
      >
        <DialogMessage
          tone={standard ? 'ok' : 'info'}
          text={standard
            ? 'ใช้ข้อความมาตรฐานของระบบทั้งหมด เมื่อระบบปรับข้อความให้ทันกฎหมาย ร้านจะได้ข้อความใหม่เอง'
            : 'ร้านแก้ข้อความเอง เมื่อระบบปรับข้อความมาตรฐานภายหลัง ข้อความของร้านจะไม่เปลี่ยนตาม ควรให้ทนายหรือ สคบ. (โทร 1166) ตรวจก่อนใช้จริง'}
        />
        {warned > 0 && <DialogMessage tone="warn" text={`มี ${warned} ข้อที่ควรแก้ก่อนใช้ ดูที่ป้าย "ตรวจอีกครั้ง"`} />}
        <GroupError text={errors.clauses} />

        <ol className="space-y-2">
          {rows.map((r, i) => {
            const isOpen = open === r.key, warn = clauseWarnings(rows, r), edited = isEdited(r), id = `cs-clause-${r.key}`
            return (
              <li key={r.key} className="rounded-lg border border-gray-200">
                <div className="flex items-center gap-1 pr-1">
                  <button type="button" aria-expanded={isOpen} aria-controls={isOpen ? `${id}-box` : undefined} onClick={() => setOpen(isOpen ? null : r.key)} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left">
                    <span className="w-6 shrink-0 text-right text-sm tabular-nums text-gray-500">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-gray-900">{r.title.trim() || 'ยังไม่ได้ตั้งชื่อข้อ'}</span>
                      {(warn.length > 0 || edited || r.base === null) && (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {warn.length > 0 && <span className="badge-return">ตรวจอีกครั้ง</span>}
                          {edited && <span className="chip-outline">แก้แล้ว</span>}
                          {r.base === null && <span className="chip-outline">ร้านเพิ่มเอง</span>}
                        </span>
                      )}
                    </span>
                    <ChevronDown {...ICON_XS} className={clsx('shrink-0 text-gray-500 transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  <button type="button" id={`${id}-up`} disabled={i === 0} onClick={() => move(i, -1)} className="btn-icon btn-icon-plain shrink-0" aria-label={`เลื่อนข้อ ${i + 1} ขึ้น`}><ArrowUp {...ICON_SM} /></button>
                  <button type="button" id={`${id}-down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="btn-icon btn-icon-plain shrink-0" aria-label={`เลื่อนข้อ ${i + 1} ลง`}><ArrowDown {...ICON_SM} /></button>
                </div>

                {isOpen && (
                  <div id={`${id}-box`} className="space-y-4 border-t border-gray-150 p-3 sm:p-4">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="min-w-0 space-y-3">
                        <Field label="ชื่อข้อ" error={errors[`clauses.${r.key}.title`]}>
                          {p => <input {...p} autoFocus={!r.title && !r.body} className="input" maxLength={CLAUSE_TITLE_MAX} autoComplete="off" placeholder="เช่น สัตว์เลี้ยงในรถ" value={r.title} onChange={e => patch(r.key, { title: e.target.value })} />}
                        </Field>
                        <Field label="ข้อความ" error={errors[`clauses.${r.key}.body`]} hint={`${r.body.length.toLocaleString('en-US')} จาก ${CLAUSE_BODY_MAX.toLocaleString('en-US')} ตัวอักษร`}>
                          {p => <textarea {...p} ref={body} rows={10} maxLength={CLAUSE_BODY_MAX} className="input leading-relaxed" value={r.body} onFocus={() => { touched.current = true }} onChange={e => patch(r.key, { body: e.target.value })} />}
                        </Field>
                        <div>
                          <p className="field-label">แทรกค่าที่ระบบเติมให้</p>
                          <div className="flex flex-wrap gap-2">
                            {/* กันช่องข้อความหลุดโฟกัส: แทรกตรงที่เคอร์เซอร์อยู่ */}
                            {Object.entries(CLAUSE_VARS).map(([name, label]) => <button key={name} type="button" onMouseDown={e => e.preventDefault()} onClick={() => insert(r, name)} className="chip-toggle"><Plus {...ICON_XS} />{label}</button>)}
                          </div>
                        </div>
                      </div>
                      <div className="min-w-0 space-y-3">
                        {warn.map(w => <DialogMessage key={w} tone="warn" text={w} />)}
                        <ClausePreview no={i + 1} clause={filled([r])[0]} />
                        <p className="field-hint">ตัวเลขในตัวอย่างมาจากแท็บกติกาเช่า สัญญาจริงใช้ตัวเลขของใบเช่านั้น</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {edited && <button type="button" className="btn-secondary px-4" onClick={() => ask({
                        title: 'คืนข้อความมาตรฐานของข้อนี้', body: 'ข้อความที่แก้ไว้ในข้อนี้จะหายไป (มีผลเมื่อกดบันทึก)', confirm: 'คืนค่าข้อนี้', run: () => patch(r.key, DEFAULT_CAR_CLAUSES[r.base as number]),
                      })}><RotateCcw {...ICON_SM} />คืนค่าข้อนี้</button>}
                      <button type="button" className="btn-danger-soft px-4" onClick={() => ask({
                        title: `เอาข้อ ${i + 1} ออก`, body: r.base === null ? 'ข้อนี้ร้านเพิ่มเอง เอาออกแล้วต้องพิมพ์ใหม่' : 'ข้อนี้อยู่ในชุดมาตรฐาน ถ้าเอาออกสัญญาอาจไม่ครบตามแบบของ สคบ. กดเพิ่มกลับได้ภายหลัง', confirm: 'เอาข้อนี้ออก',
                        run: () => { set('clauses', rows.filter(x => x.key !== r.key)); setOpen(null) },
                      })}><Trash2 {...ICON_SM} />เอาข้อนี้ออก</button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ol>

        {removed.length > 0 && (
          <div className="panel space-y-2 p-3">
            <p className="text-sm font-medium text-gray-900">ข้อมาตรฐานที่เอาออกไป (แตะเพื่อเพิ่มกลับ)</p>
            <div className="flex flex-wrap gap-2">
              {removed.map(({ c, i }) => (
                <button key={i} type="button" disabled={rows.length >= MAX_CLAUSES} className="btn-dashed px-3 text-left" onClick={() => add({ key: newKey(), ...c, base: i }, rows.reduce((at, r, n) => (r.base !== null && r.base < i ? n + 1 : at), 0))}><Plus {...ICON_SM} />{c.title}</button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={rows.length >= MAX_CLAUSES} onClick={() => add({ key: newKey(), title: '', body: '', base: null }, rows.length)} className="btn-dashed px-4"><Plus {...ICON_SM} />เพิ่มข้อใหม่</button>
          {!standard && <button type="button" className="btn-ghost" onClick={() => ask({
            title: 'คืนข้อสัญญามาตรฐานทั้งหมด', body: `ข้อที่แก้และข้อที่ร้านเพิ่มเองจะหายไป กลับเป็นชุดมาตรฐาน ${DEFAULT_CAR_CLAUSES.length} ข้อ (มีผลเมื่อกดบันทึก)`, confirm: 'คืนค่าทั้งหมด',
            run: () => { set('clauses', toClauseRows(DEFAULT_CAR_CLAUSES)); setOpen(null) },
          })}><RotateCcw {...ICON_SM} />คืนค่าทั้งหมด</button>}
        </div>
      </SectionCard>

      {preview && (
        <CarDialog wide title="ตัวอย่างข้อสัญญา" subtitle="ใช้ตัวเลขจากแท็บกติกาเช่า รวมส่วนที่ยังไม่ได้บันทึก" icon={<ScrollText {...ICON_SM} />} onClose={() => setPreview(false)}
          footer={<button type="button" onClick={() => setPreview(false)} className="btn-secondary w-full">ปิด</button>}>
          {filled(rows).map((c, i) => <ClausePreview key={rows[i].key} no={i + 1} clause={c} />)}
        </CarDialog>
      )}
    </div>
  )
}

function ClausePreview({ no, clause }: { no: number; clause: { title: string; body: string } }) {
  return (
    <div className="panel p-3 text-sm leading-relaxed text-gray-800">
      <p className="font-semibold text-gray-900">{no}. {clause.title || '...'}</p>
      <p className="mt-1 whitespace-pre-line break-words">{clause.body || '...'}</p>
    </div>
  )
}
