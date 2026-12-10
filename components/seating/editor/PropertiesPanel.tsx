'use client'
// ===== ตัวแก้ผัง: แผงรายละเอียดของที่เลือก (1 ชิ้น / หลายชิ้น) =====
// จอใหญ่ = แถบขวา ; แท็บเล็ต/มือถือ = ชีตล่าง (Editor เปิดจากปุ่ม "รายละเอียด")
// ทุกการแก้ = commit ใหม่ (ย้อนกลับได้) ; เลขโต๊ะซ้ำ/อักษรนำหน้าผิดรูปแบบ = ไม่บันทึก แสดงข้อความแทน
import clsx from 'clsx'
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter, Combine, Copy, Crosshair, Lock, Split, Trash2, Unlock,
} from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import {
  displayCode, FILL_STATE_LABEL, fillText, LAYOUT_LIMITS, mergeGroupOf, partySize, tableCode,
  type LayoutDoc, type LayoutItem, type SeatParty, type SeatTableFill, type SeatTableRole, type SeatTableShape,
} from '@/lib/seating'
import { ITEM_CATALOG, TABLE_ROLE_LABEL, TABLE_SHAPE_LABEL, tableFormOf, tableShapeOf } from '@/lib/seatingItems'
import { mergeSelected, SHAPE_TH, splitBlock, splitGroup, splitTables } from '@/lib/seatingMerge'
import { alignItems, distributeItems, patchItems, patchTables, type AlignMode } from './ops'
import { NumField, SwitchRow, TextField } from './fields'
import { GlyphIcon } from './Palette'
import SeatNumbersPanel from './SeatNumbersPanel'
import TableFormControls from './TableFormControls'

const PREFIX_RE = /^[A-Za-zก-ฮ0-9]{0,4}$/
const COLOR_RE = /^#[0-9A-Fa-f]{6}$/

export const FILL_TONE: Record<SeatTableFill['state'], string> = {
  free: 'bg-green-50 text-green-700',
  near: 'bg-amber-50 text-amber-800',
  full: 'bg-brand-100 text-brand-700',
  over: 'bg-red-50 text-red-700',
}

export function FillChip({ f }: { f: SeatTableFill }) {
  return (
    <span className={clsx('chip border-transparent', FILL_TONE[f.state])}>
      {f.state === 'free' || f.state === 'near' ? `${FILL_STATE_LABEL[f.state]} ${fillText(f)}` : fillText(f)}
    </span>
  )
}

function codeClash(doc: LayoutDoc, self: LayoutItem, prefix: string | undefined, num: number | undefined): string | null {
  if (num === undefined) return null
  const code = `${prefix ?? ''}${num}`.toLowerCase()
  const other = doc.items.find(i => i.type === 'table' && i.id !== self.id && typeof i.num === 'number' && tableCode(i).toLowerCase() === code)
  return other ? `เลขโต๊ะ ${prefix ?? ''}${num} มีอยู่แล้ว` : null
}

export interface PanelCtx {
  doc: LayoutDoc
  sel: string[]
  commit: (doc: LayoutDoc, sel?: string[]) => void
  stretchRound: boolean
  setStretchRound: (v: boolean) => void
  fills: ReadonlyMap<string, SeatTableFill> | null
  partiesByTable: ReadonlyMap<string, readonly SeatParty[]> | null
  onDuplicate: () => void
  onDelete: () => void
  onFocus: (id: string) => void
}

export default function PropertiesPanel(ctx: PanelCtx) {
  const { doc, sel } = ctx
  const items = doc.items.filter(i => sel.includes(i.id))
  if (items.length === 0) return null
  if (items.length === 1) return <SingleItem ctx={ctx} item={items[0]} />
  return <MultiItems ctx={ctx} items={items} />
}

function SingleItem({ ctx, item }: { ctx: PanelCtx; item: LayoutItem }) {
  const { doc, commit } = ctx
  const def = ITEM_CATALOG[item.type]
  const isT = item.type === 'table'
  const set = (patch: Partial<LayoutItem>, removeKeys: (keyof LayoutItem)[] = []) => {
    commit(patchItems(doc, new Set([item.id]), it => {
      const next: LayoutItem = { ...it, ...patch }
      for (const k of removeKeys) delete next[k]
      return next
    }))
  }
  const text = (key: 'label' | 'name' | 'hint') => (v: string) => (v ? set({ [key]: v }) : set({}, [key]))
  /**
   * เปลี่ยนรูปทรง (รูปแบบโต๊ะ/การนั่ง — 08/12/2569): กว้าง/ยาวคงเดิม (บอสกำหนดเอง) ยกเว้นเป็นกลม = ยาว = กว้าง (เว้นแต่เปิดยืดโต๊ะกลม)
   * กลม/นั่งรอบโต๊ะ: ฐานข้อมูลรับเลขที่นั่งแบบ "วนรอบโต๊ะ" เท่านั้น (seat_check_seatno / checkSeatNo ใน lib/seating.ts)
   *   → ฝั่งละชุด/คี่-คู่ กลับเป็นวนรอบโต๊ะ ; เก้าอี้ที่หายไปแล้วมีแขกเลือกไว้ = ฐานข้อมูลถามก่อนล้าง ตอนบันทึก (เหมือนลดที่นั่ง)
   */
  const setShape = (shape: SeatTableShape) => {
    if (shape === (item.shape ?? 'round')) return
    const patch: Partial<LayoutItem> = shape === 'round' && !ctx.stretchRound ? { shape, h: item.w } : { shape }
    if (shape !== 'rect' && item.seatno && item.seatno.scheme !== 'around') patch.seatno = { ...item.seatno, scheme: 'around' }
    set(patch)
  }
  const fill = isT ? ctx.fills?.get(item.id) ?? null : null
  const parties = isT ? ctx.partiesByTable?.get(item.id) ?? [] : []
  const round = isT && item.shape === 'round'
  const lockedNote = item.fixed ? 'ของจริงในร้าน (ตำแหน่งจากผังร้าน)' : undefined

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="icon-bubble shrink-0" aria-hidden="true"><GlyphIcon glyph={def.glyph} size={20} /></span>
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 break-words">{isT ? `โต๊ะ ${tableCode(item) || '(ไม่มีเลข)'}` : item.label || def.th}</p>
          <p className="text-xs text-gray-600">{isT ? `${TABLE_ROLE_LABEL[item.role ?? 'guest']} · ${TABLE_SHAPE_LABEL[item.shape ?? 'round']}` : def.th}</p>
        </div>
      </div>

      {isT && <MergePanel ctx={ctx} item={item} />}

      {item.locked && (
        <p className="alert-info text-sm"><Lock {...ICON_SM} /><span>ล็อกอยู่ — ลากย้ายไม่ได้ ปิด &quot;ล็อกตำแหน่ง&quot; ด้านล่างเพื่อแก้</span></p>
      )}

      {fill && (
        <section className="panel space-y-2 p-3" aria-label="แขกที่โต๊ะนี้">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-gray-900">แขกที่โต๊ะนี้</span>
            <FillChip f={fill} />
          </div>
          {parties.length === 0 ? (
            <p className="text-sm text-gray-600">ยังไม่มีแขก</p>
          ) : (
            <ul className="space-y-0.5 text-sm text-gray-800">
              {parties.slice(0, 8).map(p => (
                <li key={p.id} className="break-words">{p.nickname ? `${p.name} (${p.nickname})` : p.name} · {partySize(p)} คน</li>
              ))}
              {parties.length > 8 && <li className="text-gray-600">และอีก {parties.length - 8} กลุ่ม</li>}
            </ul>
          )}
        </section>
      )}

      {isT ? (
        <div className="space-y-3">
          {/* 08/12/2569: รูปแบบโต๊ะ + การนั่ง แทนช่อง "รูปทรง" และ "เปลี่ยนเป็น…" (โต๊ะสำเร็จรูปทับกว้าง/ยาวที่บอสตั้งเอง — เอาออก) */}
          <TableFormControls
            form={tableFormOf(item.shape).form}
            seating={tableFormOf(item.shape).seating}
            onForm={f => setShape(tableShapeOf(f, 'facing'))}
            onSeating={s => setShape(tableShapeOf('rect', s))}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="อักษรนำหน้า" value={item.prefix} max={4} placeholder="เช่น A"
              validate={v => (PREFIX_RE.test(v) ? codeClash(doc, item, v || undefined, item.num) : 'ตัวอักษร/ตัวเลข ไม่เกิน 4 ตัว')}
              onCommit={v => (v ? set({ prefix: v }) : set({}, ['prefix']))} />
            <NumField label="เลขโต๊ะ" value={item.num ?? null} integer min={0} max={9999} allowEmpty
              hint={item.num === undefined ? 'ไม่มีเลข = ใช้ชื่อโต๊ะเป็นรหัส' : undefined}
              onCommit={n => {
                const num = n === null ? undefined : n
                if (codeClash(doc, item, item.prefix, num)) return
                if (num === undefined) set({}, ['num'])
                else set({ num })
              }} />
          </div>
          {item.num !== undefined && codeClash(doc, item, item.prefix, item.num) && (
            <p className="alert-err text-sm">{codeClash(doc, item, item.prefix, item.num)}</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <TextField label="ชื่อโต๊ะ" value={item.name} max={LAYOUT_LIMITS.nameMax} placeholder="ไม่บังคับ" onCommit={text('name')} />
            <NumField label="ที่นั่ง" value={item.seats ?? 10} integer min={1} max={LAYOUT_LIMITS.seatsMax} onCommit={n => n !== null && set({ seats: n })} />
            <NumField label="เตาหมูกระทะ" value={item.stoves ?? 0} integer min={0} max={10}
              onCommit={n => (n ? set({ stoves: n }) : set({}, ['stoves']))} />
          </div>
          <SeatNumbersPanel item={item} doc={doc} commit={commit} parties={ctx.partiesByTable ? parties : null} />
          <div>
            <label className="field-label" htmlFor={`role-${item.id}`}>ประเภท</label>
            <select id={`role-${item.id}`} className="input" value={item.role ?? 'guest'}
              onChange={e => set({ role: e.target.value as SeatTableRole })}>
              {(Object.keys(TABLE_ROLE_LABEL) as SeatTableRole[]).map(r => <option key={r} value={r}>{TABLE_ROLE_LABEL[r]}</option>)}
            </select>
          </div>
          <TextField label="คำบอกทางให้แขก" value={item.hint} max={LAYOUT_LIMITS.hintMax} placeholder="เช่น ใต้เต็นท์ ใกล้เวที" onCommit={text('hint')} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <TextField label="ชื่อที่แสดง" value={item.label} max={LAYOUT_LIMITS.labelMax} placeholder={def.th} onCommit={text('label')} />
        </div>
      )}

      <fieldset className="space-y-3">
        <legend className="field-label">ตำแหน่งและขนาด</legend>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="X" unit="m" value={item.x} min={-LAYOUT_LIMITS.margin} max={doc.room.w + LAYOUT_LIMITS.margin} onCommit={n => n !== null && set({ x: n })} />
          <NumField label="Y" unit="m" value={item.y} min={-LAYOUT_LIMITS.margin} max={doc.room.d + LAYOUT_LIMITS.margin} onCommit={n => n !== null && set({ y: n })} />
          {round && !ctx.stretchRound ? (
            <NumField label="เส้นผ่านศูนย์กลาง" unit="m" value={item.w} min={0.1} max={300} onCommit={n => n !== null && set({ w: n, h: n })} />
          ) : (
            <>
              <NumField label="กว้าง" unit="m" value={item.w} min={0.1} max={300} onCommit={n => n !== null && set({ w: n })} />
              <NumField label="ยาว" unit="m" value={item.h} min={0.1} max={300} onCommit={n => n !== null && set({ h: n })} />
            </>
          )}
          <NumField label="หมุน" unit="deg" value={item.rot} min={-360} max={720} onCommit={n => n !== null && set({ rot: Math.round((((n % 360) + 360) % 360) * 1000) / 1000 })} />
        </div>
        {round && (
          <SwitchRow label="ยืดโต๊ะกลมเป็นวงรีได้" on={ctx.stretchRound} onToggle={() => ctx.setStretchRound(!ctx.stretchRound)} />
        )}
      </fieldset>

      {(item.type === 'zone' || item.type === 'label' || !isT) && (
        <ColorField value={item.color} onChange={c => (c ? set({ color: c }) : set({}, ['color']))} />
      )}

      <div className="space-y-1">
        <SwitchRow label="ล็อกตำแหน่ง (ลากไม่ได้)" on={!!item.locked} onToggle={() => (item.locked ? set({}, ['locked']) : set({ locked: true }))} />
        <SwitchRow
          label="แสดงในแผนที่ของแขก"
          on={item.pub ?? def.pub}
          onToggle={() => set({ pub: !(item.pub ?? def.pub) })}
          note={!(item.pub ?? def.pub) ? 'แขกจะไม่เห็นชิ้นนี้ในแผนที่' : undefined}
        />
        <SwitchRow label="ของจริงในร้าน (จดไว้ดูเอง)" on={!!item.fixed} onToggle={() => (item.fixed ? set({}, ['fixed']) : set({ fixed: true }))} note={lockedNote} />
        {item.type === 'entrance' && (
          <SwitchRow
            label="ทางเข้าหลัก (หมุด &quot;ทางเข้า&quot; ของแขก)"
            on={!!item.main}
            onToggle={() => {
              if (item.main) set({}, ['main'])
              else commit(patchItems(doc, new Set(doc.items.filter(i => i.type === 'entrance').map(i => i.id)), it => {
                const next = { ...it }
                if (it.id === item.id) next.main = true
                else delete next.main
                return next
              }))
            }}
          />
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button type="button" className="btn-secondary px-2" onClick={() => ctx.onFocus(item.id)}><Crosshair {...ICON_SM} />ไปที่</button>
        <button type="button" className="btn-secondary px-2" onClick={ctx.onDuplicate}><Copy {...ICON_SM} />ทำซ้ำ</button>
        <button type="button" className="btn-danger-soft px-2" onClick={ctx.onDelete} disabled={!!item.locked}><Trash2 {...ICON_SM} />ลบ</button>
      </div>
    </div>
  )
}

/**
 * ค่าจาก input type=color → สีที่จะบันทึก (ตัวใหญ่) ; สีเดิม = null (ไม่บันทึก)
 * input type=color ส่งทั้ง input และ change — ค่าที่ตั้งกลับเป็นตัวใหญ่ (เบราว์เซอร์เก็บตัวเล็ก) ทำให้ React ส่ง onChange ซ้ำด้วยสีเดิม
 * เดิมบันทึกซ้ำ = ประวัติซ้ำ 1 ขั้น → กดย้อนกลับครั้งแรกหลังเลือกสีดูเหมือนไม่ทำอะไร
 */
export function colorPick(prev: string | undefined, raw: string): string | null {
  const c = raw.toUpperCase()
  return c === (prev ?? '').toUpperCase() ? null : c
}

function ColorField({ value, onChange }: { value: string | undefined; onChange: (c: string | null) => void }) {
  return (
    <div>
      <span className="field-label">สี</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label="เลือกสี"
          className="h-11 w-14 cursor-pointer rounded-lg border border-gray-300 bg-white p-1"
          value={value && COLOR_RE.test(value) ? value : '#B9823F'}
          onChange={e => {
            const c = colorPick(value, e.target.value)
            if (c) onChange(c)
          }}
        />
        <span className="text-sm text-gray-700">{value ?? 'สีตามชนิด'}</span>
        {value && <button type="button" className="btn-ghost ml-auto" onClick={() => onChange(null)}>ใช้สีตามชนิด</button>}
      </div>
    </div>
  )
}

const ALIGN: readonly { mode: AlignMode; label: string; Icon: typeof AlignStartVertical }[] = [
  { mode: 'left', label: 'ชิดซ้าย', Icon: AlignStartVertical },
  { mode: 'hcenter', label: 'กึ่งกลางแนวนอน', Icon: AlignCenterVertical },
  { mode: 'right', label: 'ชิดขวา', Icon: AlignEndVertical },
  { mode: 'top', label: 'ชิดบน', Icon: AlignStartHorizontal },
  { mode: 'vmiddle', label: 'กึ่งกลางแนวตั้ง', Icon: AlignCenterHorizontal },
  { mode: 'bottom', label: 'ชิดล่าง', Icon: AlignEndHorizontal },
]

function MultiItems({ ctx, items }: { ctx: PanelCtx; items: LayoutItem[] }) {
  const { doc, sel, commit } = ctx
  const tables = items.filter(i => i.type === 'table')
  const ids = items.map(i => i.id)
  const allLocked = items.every(i => i.locked)
  const tIds = tables.map(t => t.id)

  function prefixClash(prefix: string): string | null {
    const mine = new Set(tIds)
    const codes = new Set<string>()
    for (const t of doc.items) {
      if (t.type !== 'table' || typeof t.num !== 'number') continue
      const code = (mine.has(t.id) ? `${prefix}${t.num}` : tableCode(t)).toLowerCase()
      if (codes.has(code)) return `ตั้งแล้วเลขโต๊ะจะซ้ำ (${mine.has(t.id) ? prefix + t.num : tableCode(t)}) — ใช้ "เรียงเลขโต๊ะใหม่" แทน`
      codes.add(code)
    }
    return null
  }

  return (
    <div className="space-y-4">
      <p className="font-semibold text-gray-900">เลือก {items.length} ชิ้น{tables.length ? ` (โต๊ะ ${tables.length})` : ''}</p>
      <fieldset>
        <legend className="field-label">จัดแนว</legend>
        <div className="flex flex-wrap gap-1.5">
          {ALIGN.map(a => (
            <button key={a.mode} type="button" className="btn-icon" aria-label={a.label} title={a.label}
              onClick={() => commit(alignItems(doc, ids, a.mode))}>
              <a.Icon {...ICON_SM} />
            </button>
          ))}
          <button type="button" className="btn-icon" aria-label="กระจายแนวนอนเท่ากัน" title="กระจายแนวนอนเท่ากัน" disabled={items.length < 3}
            onClick={() => commit(distributeItems(doc, ids, 'h'))}>
            <AlignHorizontalDistributeCenter {...ICON_SM} />
          </button>
          <button type="button" className="btn-icon" aria-label="กระจายแนวตั้งเท่ากัน" title="กระจายแนวตั้งเท่ากัน" disabled={items.length < 3}
            onClick={() => commit(distributeItems(doc, ids, 'v'))}>
            <AlignVerticalDistributeCenter {...ICON_SM} />
          </button>
        </div>
      </fieldset>

      {tables.length > 0 && (
        <fieldset className="space-y-3">
          <legend className="field-label">ตั้งค่าโต๊ะที่เลือกทั้งหมด</legend>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="ที่นั่งทุกโต๊ะ" value={tables.every(t => t.seats === tables[0].seats) ? tables[0].seats ?? null : null}
              allowEmpty integer min={1} max={LAYOUT_LIMITS.seatsMax}
              onCommit={n => n !== null && commit(patchTables(doc, tIds, { seats: n }), sel)} />
            <TextField label="อักษรนำหน้า" value={tables.every(t => (t.prefix ?? '') === (tables[0].prefix ?? '')) ? tables[0].prefix : ''}
              max={4} placeholder="เช่น B"
              validate={v => (PREFIX_RE.test(v) ? prefixClash(v) : 'ตัวอักษร/ตัวเลข ไม่เกิน 4 ตัว')}
              onCommit={v => commit(patchTables(doc, tIds, { prefix: v || null }), sel)} />
          </div>
          <div>
            <label className="field-label" htmlFor="multi-role">ประเภทโต๊ะ</label>
            <select id="multi-role" className="input" value={tables.every(t => t.role === tables[0].role) ? tables[0].role ?? 'guest' : ''}
              onChange={e => e.target.value && commit(patchTables(doc, tIds, { role: e.target.value as SeatTableRole }), sel)}>
              <option value="">(หลายแบบ)</option>
              {(Object.keys(TABLE_ROLE_LABEL) as SeatTableRole[]).map(r => <option key={r} value={r}>{TABLE_ROLE_LABEL[r]}</option>)}
            </select>
          </div>
        </fieldset>
      )}

      {tables.length >= 2 && <MergeSelected ctx={ctx} tables={tables} />}

      <div className="grid grid-cols-3 gap-2">
        <button type="button" className="btn-secondary px-2"
          onClick={() => commit(patchItems(doc, new Set(ids), it => {
            if (allLocked) {
              const next = { ...it }
              delete next.locked
              return next
            }
            return { ...it, locked: true }
          }), sel)}>
          {allLocked ? <Unlock {...ICON_SM} /> : <Lock {...ICON_SM} />}{allLocked ? 'ปลดล็อก' : 'ล็อก'}
        </button>
        <button type="button" className="btn-secondary px-2" onClick={ctx.onDuplicate}><Copy {...ICON_SM} />ทำซ้ำ</button>
        <button type="button" className="btn-danger-soft px-2" onClick={ctx.onDelete}><Trash2 {...ICON_SM} />ลบ</button>
      </div>
    </div>
  )
}

/**
 * 10/12/2569 รวมโต๊ะ (supabase-fix-20) — บอส: "เมนูผังสถานที่ก็ต้องเปลี่ยนไปตามนี้ด้วย"
 * โต๊ะเดียวที่รวมอยู่: บอกรหัสรวม + แยกโต๊ะนี้ออก / แยกทั้งกลุ่ม (กลับที่เดิม) ; ไม่ได้รวม = บอกวิธีรวม
 */
function MergePanel({ ctx, item }: { ctx: PanelCtx; item: LayoutItem }) {
  const { doc, commit } = ctx
  const group = mergeGroupOf(doc.items, item.id)
  if (group.length < 2) {
    return (
      <p className="text-xs text-gray-600">
        <Combine {...ICON_SM} className="mr-1 inline align-[-2px]" />
        รวมโต๊ะ: เลือกหลายโต๊ะทรงเดียวกัน (ลากคลุม หรือกด Shift ค้างแล้วแตะ) แล้วกด &quot;รวมโต๊ะที่เลือก&quot;
      </p>
    )
  }
  const others = group.filter(t => t.id !== item.id).map(t => tableCode(t) || '?').join(', ')
  const blockOne = splitBlock(doc, [item.id])
  const blockAll = splitBlock(doc, group.map(t => t.id))
  return (
    <section className="panel space-y-2 p-3" aria-label="รวมโต๊ะ">
      <p className="text-sm text-gray-900">
        <Combine {...ICON_SM} className="mr-1 inline align-[-2px]" />
        รวมกับโต๊ะ {others} เป็นโต๊ะ <span className="font-semibold">{item.merge?.code}</span>
      </p>
      <p className="text-xs text-gray-600">แขกและเลขที่นั่งของแต่ละโต๊ะยังเหมือนเดิม — แยกแล้วโต๊ะกลับที่เดิม</p>
      <div className="flex flex-wrap gap-2">
        {group.length > 2 && (
          <button type="button" className="btn-secondary px-3" disabled={!!blockOne} onClick={() => commit(splitTables(doc, [item.id]), [item.id])}>
            <Split {...ICON_SM} />แยกโต๊ะนี้ออก
          </button>
        )}
        <button type="button" className="btn-secondary px-3" disabled={!!blockAll} onClick={() => commit(splitGroup(doc, item.id), group.map(t => t.id))}>
          <Split {...ICON_SM} />{group.length > 2 ? 'แยกทั้งกลุ่ม' : 'แยกโต๊ะ'}
        </button>
      </div>
      {(blockAll || blockOne) && <p className="text-xs font-semibold text-red-700">{blockAll || blockOne}</p>}
    </section>
  )
}

/** เลือกหลายโต๊ะ: "รวมโต๊ะที่เลือก" (ทรงเดียวกันเท่านั้น — ต่อท้ายโต๊ะแรกในผัง) / ทั้งหมดอยู่กลุ่มเดียวกัน = "แยกโต๊ะ" */
function MergeSelected({ ctx, tables }: { ctx: PanelCtx; tables: LayoutItem[] }) {
  const { doc, sel, commit } = ctx
  const shapes = Array.from(new Set(tables.map(t => t.shape ?? 'round')))
  const groupOf = (t: LayoutItem) => (t.merge ? t.merge.g : t.id)
  const oneGroup = tables.every(t => t.merge) && new Set(tables.map(groupOf)).size === 1
  if (oneGroup) {
    // ปุ่มนี้แยกทั้งกลุ่ม (รวมโต๊ะในกลุ่มที่ไม่ได้เลือก) — ตรวจล็อกทั้งกลุ่ม
    const block = splitBlock(doc, mergeGroupOf(doc.items, tables[0].id).map(t => t.id))
    return (
      <div className="space-y-1.5">
        <p className="text-sm text-gray-900">โต๊ะที่เลือกรวมกันอยู่เป็นโต๊ะ <span className="font-semibold">{tables[0].merge?.code}</span></p>
        <button type="button" className="btn-secondary w-full" disabled={!!block} onClick={() => commit(splitGroup(doc, tables[0].id), sel)}>
          <Split {...ICON_SM} />แยกโต๊ะ (กลับที่เดิม)
        </button>
        {block && <p className="text-xs font-semibold text-red-700">{block}</p>}
      </div>
    )
  }
  const mixed = shapes.length > 1
  // โต๊ะหลักเลือกตามลำดับที่แตะ (ไม่ใช่ลำดับในผัง) — ตัวที่ล็อก/รวมกลุ่มอยู่แล้วเป็นโต๊ะหลักก่อน (กลุ่มเดิมไม่ถูกย้าย)
  const r = mixed ? null : mergeSelected(doc, sel)
  const err = r && 'error' in r ? r.error : null
  const baseT = r && !('error' in r) ? tables.find(t => t.id === r.baseId) : undefined
  return (
    <div className="space-y-1.5">
      <button type="button" className="btn-secondary w-full" disabled={mixed || !!err} onClick={() => { if (r && !('error' in r)) commit(r.doc, sel) }}>
        <Combine {...ICON_SM} />รวมโต๊ะที่เลือก ({tables.length} โต๊ะ)
      </button>
      <p className={err || mixed ? 'text-xs font-semibold text-red-700' : 'text-xs text-gray-600'}>
        {mixed
          ? `รวมได้เฉพาะโต๊ะทรงเดียวกัน — ที่เลือกมี${shapes.map(s => SHAPE_TH[s]).join(' และ ')}`
          : err
            ? err
            : `โต๊ะ ${baseT ? displayCode(baseT) : ''} อยู่ที่เดิม โต๊ะอื่นย้ายมาต่อ · รหัสโต๊ะขึ้นเป็นรหัสรวม เช่น C22,C23 · แขกและเลขที่นั่งไม่เปลี่ยน`}
      </p>
    </div>
  )
}
