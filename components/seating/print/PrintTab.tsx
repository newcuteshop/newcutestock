'use client'
// ===== ร้านผังงานแต่ง: แท็บ "พิมพ์/QR" =====
// เลือกเอกสาร → ตั้งค่า → ดูตัวอย่าง (ขนาดจริงย่อพอดีจอ) → "พิมพ์ / บันทึกเป็น PDF" (PrintPortal + @page ของเอกสาร) · โปสเตอร์/แปลนบันทึกเป็นรูปได้
// - QR ทุกตัวสร้างเป็นรูปไว้ก่อน (useSeatDocAssets) ; ลิงก์ใช้ที่อยู่เว็บหลักของร้าน + คำเตือนเหนือปุ่มพิมพ์ถ้าเป็นที่อยู่ชั่วคราว
// - ข้อมูลมาจาก EventStore ชุดเดียวกับแท็บอื่น (แท็บนี้แสดงอยู่ = อัปเดตทุก 60 วินาที)
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import {
  AlertTriangle, ClipboardList, FileText, LayoutGrid, Loader2, Printer, QrCode, Sheet, Tag, Users, Utensils,
  type LucideIcon,
} from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import PrintPortal from '@/components/pos/PrintPortal'
import ScaledPreview from '@/components/wedding/docs/ScaledPreview'
import ImageExportBar, { ExportMessageBox, ExportResultView } from '@/components/wedding/docs/ImageExportBar'
import { useImageExport } from '@/components/wedding/docs/useImageExport'
import { formatThaiDate } from '@/lib/format'
import { DEFAULT_SEATING_SHOP_NAME } from '@/lib/seating'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { useSeatDocAssets } from './useSeatDocAssets'
import { SeatPageStyle, frameWidthPx, type Orientation, type PaperSize } from './SeatDocKit'
import { SIDE_FILTER_LABEL, byFile, bySeatThenName, codeCollator, partySeatText, comingParties, groupNameMap, sideOk, signTables, tableInfos, type SideFilter } from './printModel'
import PosterDoc from './PosterDoc'
import TentCardsDoc, { TENT_MARGIN } from './TentCardsDoc'
import BoardDoc, { type BoardSize } from './BoardDoc'
import DeskListDoc from './DeskListDoc'
import TableSheetDoc from './TableSheetDoc'
import PlaceCardsDoc, { PLACE_MARGIN } from './PlaceCardsDoc'
import PlanDoc from './PlanDoc'
import TableNamesDoc, { nameSignUnits } from './TableNamesDoc'

type DocKey = 'poster' | 'tents' | 'names' | 'board' | 'desk' | 'tables' | 'place' | 'plan'

const DOCS: { key: DocKey; label: string; icon: LucideIcon; note: string }[] = [
  { key: 'poster', label: 'โปสเตอร์ QR', icon: QrCode, note: 'ตั้งหน้างาน แขกสแกนแล้วพิมพ์ชื่อหาโต๊ะ (A4/A3 · บันทึกรูปได้)' },
  { key: 'tents', label: 'ป้ายเลขโต๊ะ', icon: Tag, note: 'ป้ายตั้งโต๊ะพับครึ่ง 2 ป้ายต่อ A4 (ใส่ QR ของโต๊ะได้)' },
  { key: 'names', label: 'ป้ายรายชื่อโต๊ะ', icon: Users, note: 'ตั้งบนโต๊ะ 1 โต๊ะต่อ A4: เลขโต๊ะตัวใหญ่ + รายชื่อแขกที่นั่งโต๊ะนี้ตามผัง (เรียงตามเลขที่นั่ง) + รูปโต๊ะพร้อมเลขที่นั่ง' },
  { key: 'board', label: 'บอร์ดรายชื่อ', icon: FileText, note: 'รายชื่อ ก–ฮ พร้อมโต๊ะ ติดบอร์ดหน้างาน (A3/A4)' },
  { key: 'desk', label: 'รายชื่อโต๊ะลงทะเบียน', icon: ClipboardList, note: 'สำรองเมื่อเน็ต/ไฟดับ ติ๊กคนที่มา (A4)' },
  { key: 'tables', label: 'ใบสรุปต่อโต๊ะ', icon: Utensils, note: 'ให้ทีมงาน/ครัว: จำนวนคน ไม่ทานหมู มังสวิรัติ เก้าอี้เด็ก (A4)' },
  { key: 'place', label: 'การ์ดชื่อ', icon: Sheet, note: 'การ์ดวางบนโต๊ะ 8 ใบต่อ A4' },
  { key: 'plan', label: 'แปลนจัดโต๊ะ', icon: LayoutGrid, note: 'ผังทั้งห้องพร้อมขนาด (A3/A4 แนวนอน · บันทึกรูปได้)' },
]

const SIDES: SideFilter[] = ['all', 'groom', 'bride', 'both']

export default function PrintTab({ active }: { active: boolean }): JSX.Element {
  const store = useSeatEvent()
  const { event, parties, groups, fills, settings, setPollMs } = store
  const [doc, setDoc] = useState<DocKey>('poster')
  const [posterPaper, setPosterPaper] = useState<PaperSize>('A4')
  const [wifi, setWifi] = useState(true)
  const [tentQr, setTentQr] = useState(true)
  const [tentSel, setTentSel] = useState<ReadonlySet<string> | null>(null)
  // ป้ายรายชื่อโต๊ะ (11/12/2569): null = ทุกโต๊ะที่มีแขก
  const [namesSel, setNamesSel] = useState<ReadonlySet<string> | null>(null)
  const [namesChart, setNamesChart] = useState(true)
  const [namesMembers, setNamesMembers] = useState(false)
  const [boardPaper, setBoardPaper] = useState<PaperSize>('A3')
  const [boardSize, setBoardSize] = useState<BoardSize>('M')
  const [boardByTable, setBoardByTable] = useState(false)
  const [side, setSide] = useState<SideFilter>('all')
  const [planPaper, setPlanPaper] = useState<PaperSize>('A3')
  const [planNames, setPlanNames] = useState(false)
  const [planFill, setPlanFill] = useState(true)
  const [planBg, setPlanBg] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [printedAt, setPrintedAt] = useState(() => new Date())
  const previewRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (active) setPollMs(60000)
  }, [active, setPollMs])

  const tables = useMemo(() => (event ? tableInfos(event) : []), [event])
  const codes = useMemo(() => new Map(tables.map(t => [t.table.id, t.code])), [tables])
  const groupNames = useMemo(() => groupNameMap(groups), [groups])
  // ป้ายเลขโต๊ะ: เฉพาะโต๊ะที่มีเลข/ชื่อ (ไม่มีทั้งคู่ = ป้าย "-" ใช้ไม่ได้ — signTables)
  const signable = useMemo(() => signTables(tables), [tables])
  const tentTables = useMemo(() => (tentSel ? signable.filter(t => tentSel.has(t.table.id)) : signable), [signable, tentSel])
  const qrTableIds = useMemo(
    () => (doc === 'tents' && tentQr ? tentTables.map(t => t.table.id) : null),
    [doc, tentQr, tentTables],
  )
  const assets = useSeatDocAssets(event?.slug ?? '', settings, qrTableIds)

  const coming = useMemo(() => comingParties(parties), [parties])
  const sideParties = useMemo(() => coming.filter(p => sideOk(p, side)), [coming, side])
  const deskParties = useMemo(() => parties.filter(p => !p.needs_review && sideOk(p, side)), [parties, side])
  // fix-14: เรียงตามโต๊ะ แล้วตามเลขที่นั่ง (ไม่มีเลขที่นั่ง = ตามไฟล์รายชื่อ — 09/12/2569)
  const kts = event?.kids_take_seat ?? true
  const tableItems = useMemo(() => new Map((event?.layout.items ?? []).filter(i => i.type === 'table').map(i => [i.id, i])), [event?.layout])
  const placeParties = useMemo(
    () => sideParties.filter(p => p.table_id && codes.has(p.table_id)).sort((a, b) =>
      codeCollator.compare(codes.get(a.table_id ?? '') ?? '', codes.get(b.table_id ?? '') ?? '')
      || (a.table_id === b.table_id ? bySeatThenName(tableItems.get(a.table_id ?? ''), kts)(a, b) : byFile(a, b))),
    [sideParties, codes, tableItems, kts],
  )
  const placeSeats = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of placeParties) {
      const s = partySeatText(tableItems.get(p.table_id ?? ''), p, kts)
      if (s) m.set(p.id, s)
    }
    return m
  }, [placeParties, tableItems, kts])
  const nameUnits = useMemo(() => (event ? nameSignUnits(event, parties, tables) : []), [event, parties, tables])
  const namesUnits = useMemo(
    () => (namesSel ? nameUnits.filter(x => namesSel.has(x.id)) : nameUnits.filter(x => x.rows.length > 0)),
    [nameUnits, namesSel],
  )
  const dataSig = useMemo(() => {
    let max = ''
    for (const p of parties) if (p.updated_at > max) max = p.updated_at
    return `${parties.length}|${max}|${event?.updated_at ?? ''}|${event?.layout_rev ?? 0}`
  }, [parties, event?.updated_at, event?.layout_rev])

  const imageDoc = doc === 'poster' || doc === 'plan'
  const paper: PaperSize = doc === 'poster' ? posterPaper : doc === 'board' ? boardPaper : doc === 'plan' ? planPaper : 'A4'
  const orientation: Orientation = doc === 'plan' ? 'landscape' : 'portrait'
  const margin = doc === 'tents' ? TENT_MARGIN : doc === 'place' ? PLACE_MARGIN : undefined
  const docReady = doc === 'poster' ? !!assets.eventQr : doc === 'tents' ? assets.ready || !tentQr : true

  const name = event ? `${event.name1}-${event.name2}-${formatThaiDate(event.event_date).replace(/\//g, '-')}` : 'seating'
  const exp = useImageExport({
    getNode: () => previewRef.current,
    fileBase: `${doc === 'plan' ? 'ผัง' : 'โปสเตอร์'}-${name}`,
    signature: `${doc}|${posterPaper}|${wifi}|${planPaper}|${planNames}|${planFill}|${planBg}|${assets.eventUrl}|${dataSig}`,
    ready: active && imageDoc && docReady,
    pixelRatio: Math.min(3, 2160 / frameWidthPx(paper, orientation)),
  })

  if (!event) return <div className="empty-state">กำลังโหลด...</div>

  const shopName = settings?.shop_name || DEFAULT_SEATING_SHOP_NAME

  function renderDoc(forPrint: boolean): ReactNode {
    if (!event) return null
    const ref = forPrint ? undefined : previewRef
    switch (doc) {
      case 'poster':
        return <PosterDoc ref={ref} event={event} shopName={shopName} qr={assets.eventQr} url={assets.eventUrl} paper={posterPaper} showWifi={wifi} />
      case 'tents':
        return <TentCardsDoc event={event} tables={tentTables} qrs={assets.tableQr} withQr={tentQr} />
      case 'names':
        return <TableNamesDoc event={event} units={namesUnits} chart={namesChart} members={namesMembers} />
      case 'board':
        return <BoardDoc event={event} parties={sideParties} tables={tables} paper={boardPaper} size={boardSize} side={side} byTable={boardByTable} />
      case 'desk':
        return <DeskListDoc event={event} parties={deskParties} tables={tables} groupNames={groupNames} side={side} printedAt={printedAt} />
      case 'tables':
        return <TableSheetDoc event={event} parties={parties} tables={tables} printedAt={printedAt} />
      case 'place':
        return <PlaceCardsDoc parties={placeParties} codes={codes} seats={placeSeats} />
      case 'plan':
        return <PlanDoc ref={ref} event={event} parties={coming} tables={tables} fills={fills} paper={planPaper} names={planNames} showFill={planFill} bg={planBg} />
    }
  }

  const unassignedComing = sideParties.filter(p => !p.table_id || !codes.has(p.table_id)).length
  const current = DOCS.find(d => d.key === doc) ?? DOCS[0]

  return (
    <div className="space-y-4">
      {assets.warning && (
        <p role="alert" className="alert-warn">
          <AlertTriangle {...ICON_SM} />
          <span className="min-w-0 break-words">{assets.warning}</span>
        </p>
      )}
      {event.public_state !== 'ok' && (
        <p className="alert-info">
          <AlertTriangle {...ICON_SM} />
          <span className="min-w-0 break-words">หน้าแขกยังไม่เปิด — QR พิมพ์ได้เลย แต่จะใช้ได้เมื่อกด &quot;เปิดให้แขกดู&quot; ในแท็บสรุป</span>
        </p>
      )}
      {assets.error && <p role="alert" className="alert-err">{assets.error}</p>}

      <div className="lift-scroll -mx-1 overflow-x-auto px-1">
        <div className="flex gap-2" role="group" aria-label="เลือกเอกสาร">
          {DOCS.map(d => {
            const Icon = d.icon
            return (
              <button key={d.key} type="button" className="chip-toggle lift-hover lift-tab" aria-pressed={doc === d.key} onClick={() => setDoc(d.key)}>
                <Icon {...ICON_SM} />
                {d.label}
              </button>
            )
          })}
        </div>
      </div>

      <section className="card space-y-3 p-4 sm:p-5" aria-label={`ตั้งค่า ${current.label}`}>
        <p className="text-sm text-gray-700">{current.note}</p>

        {(doc === 'poster' || doc === 'board' || doc === 'plan') && (
          <Seg
            label="ขนาดกระดาษ"
            value={paper}
            options={[{ v: 'A4', t: 'A4' }, { v: 'A3', t: 'A3' }]}
            onChange={v => (doc === 'poster' ? setPosterPaper(v) : doc === 'board' ? setBoardPaper(v) : setPlanPaper(v))}
          />
        )}
        {doc === 'poster' && event.wifi_name && <Check label="แสดง Wi-Fi บนโปสเตอร์" on={wifi} onChange={setWifi} />}
        {doc === 'tents' && (
          <>
            <Check label="ใส่ QR ของโต๊ะ (แขกสแกนแล้วเห็นว่าอยู่โต๊ะนี้)" on={tentQr} onChange={setTentQr} />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="field-label !mb-0">โต๊ะที่จะพิมพ์ ({tentTables.length})</p>
                <button type="button" className="btn-ghost" onClick={() => setTentSel(null)}>ทุกโต๊ะ</button>
                <button type="button" className="btn-ghost" onClick={() => setTentSel(new Set())}>ไม่เลือกเลย</button>
              </div>
              <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {signable.map(t => {
                  const on = !tentSel || tentSel.has(t.table.id)
                  return (
                    <button
                      key={t.table.id}
                      type="button"
                      className="chip-toggle"
                      aria-pressed={on}
                      onClick={() => {
                        const next = new Set(tentSel ?? signable.map(x => x.table.id))
                        if (on) next.delete(t.table.id)
                        else next.add(t.table.id)
                        setTentSel(next)
                      }}
                    >
                      {t.code}
                    </button>
                  )
                })}
              </div>
              {tables.length > signable.length && (
                <p className="text-sm text-amber-800">โต๊ะที่ยังไม่มีเลขหรือชื่อ {tables.length - signable.length} โต๊ะ — ไม่พิมพ์ป้าย (ตั้งเลข/ชื่อโต๊ะที่เมนูผังสถานที่ก่อน)</p>
              )}
            </div>
          </>
        )}
        {doc === 'names' && (
          <>
            <Check label="แสดงรูปโต๊ะพร้อมเลขที่นั่ง (โต๊ะที่มีเลขที่นั่ง)" on={namesChart} onChange={setNamesChart} />
            <Check label="แสดงชื่อคนที่มาด้วย (ใต้ชื่อกลุ่ม ตัวเล็ก)" on={namesMembers} onChange={setNamesMembers} />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="field-label !mb-0">โต๊ะที่จะพิมพ์ ({namesUnits.length} แผ่น)</p>
                <button type="button" className="btn-ghost" onClick={() => setNamesSel(null)}>ทุกโต๊ะที่มีแขก</button>
                <button type="button" className="btn-ghost" onClick={() => setNamesSel(new Set())}>ไม่เลือกเลย</button>
              </div>
              <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {nameUnits.map(x => {
                  const on = namesSel ? namesSel.has(x.id) : x.rows.length > 0
                  return (
                    <button
                      key={x.id}
                      type="button"
                      className="chip-toggle"
                      aria-pressed={on}
                      onClick={() => {
                        const next = new Set(namesSel ?? nameUnits.filter(y => y.rows.length > 0).map(y => y.id))
                        if (on) next.delete(x.id)
                        else next.add(x.id)
                        setNamesSel(next)
                      }}
                    >
                      {x.noCode && x.sub ? `${x.code} (${x.sub})` : x.code}{x.rows.length === 0 ? ' · ว่าง' : ''}
                    </button>
                  )
                })}
              </div>
              <p className="field-hint">พิมพ์ทีละโต๊ะได้: กด &quot;ไม่เลือกเลย&quot; แล้วแตะโต๊ะที่ต้องการ · แขกที่จัดโต๊ะเพิ่มทีหลัง ให้พิมพ์เฉพาะโต๊ะนั้นใหม่</p>
            </div>
          </>
        )}
        {doc === 'board' && (
          <>
            <Seg label="ขนาดตัวอักษร" value={boardSize} options={[{ v: 'S', t: 'เล็ก' }, { v: 'M', t: 'กลาง' }, { v: 'L', t: 'ใหญ่' }]} onChange={setBoardSize} />
            <Seg label="เรียง" value={boardByTable ? 'table' : 'name'} options={[{ v: 'name', t: 'ชื่อ ก–ฮ' }, { v: 'table', t: 'ตามโต๊ะ' }]} onChange={v => setBoardByTable(v === 'table')} />
          </>
        )}
        {(doc === 'board' || doc === 'desk' || doc === 'place') && (
          <Seg label="ฝ่าย" value={side} options={SIDES.map(s => ({ v: s, t: SIDE_FILTER_LABEL[s] }))} onChange={setSide} />
        )}
        {(doc === 'board' || doc === 'place') && unassignedComing > 0 && (
          <p className="text-sm text-amber-800">ยังไม่มีโต๊ะ {unassignedComing} กลุ่ม — ไม่อยู่ในเอกสารนี้</p>
        )}
        {doc === 'plan' && (
          <>
            <Check label="แสดงจำนวนที่จัดแล้ว/ที่นั่ง ใต้รหัสโต๊ะ" on={planFill} onChange={setPlanFill} />
            <Check label="แสดงชื่อแขกใต้โต๊ะ" on={planNames} onChange={setPlanNames} />
            {event.layout.bg && <Check label="แสดงรูปพื้นหลังของผัง" on={planBg} onChange={setPlanBg} />}
          </>
        )}

        <div className="flex flex-col gap-2 border-t border-gray-150 pt-3 sm:flex-row sm:items-center">
          <button
            type="button"
            className="btn-primary"
            disabled={printing || !docReady}
            onClick={() => { setPrintedAt(new Date()); setPrinting(true) }}
          >
            {printing || !docReady ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Printer {...ICON_SM} />}
            {!docReady ? 'กำลังเตรียม QR...' : 'พิมพ์ / บันทึกเป็น PDF'}
          </button>
          {imageDoc && <ImageExportBar exp={exp} disabled={!docReady} className="sm:flex-1 lg:max-w-xl" />}
        </div>
        {imageDoc && <ExportMessageBox message={exp.message} />}
        {imageDoc && <ExportResultView exp={exp} alt={current.label} />}
        <p className="field-hint">ในหน้าต่างพิมพ์ เลือกเครื่องพิมพ์ หรือ &quot;บันทึกเป็น PDF&quot; · ปิด &quot;หัวกระดาษและท้ายกระดาษ&quot; เพื่อไม่ให้มีลิงก์เว็บติดมุมกระดาษ</p>
      </section>

      <section aria-label="ตัวอย่างก่อนพิมพ์" className="space-y-2">
        <h2 className="section-title">ตัวอย่าง</h2>
        <div className={clsx('rounded-lg border border-gray-200 bg-gray-100 p-2 sm:p-3', doc !== 'poster' && doc !== 'plan' && 'max-h-[75dvh] overflow-y-auto')}>
          <div className="bg-white">
            {active && (
              <ScaledPreview docWidth={frameWidthPx(paper, orientation, margin)} label={`ตัวอย่าง ${current.label}`}>
                {renderDoc(false)}
              </ScaledPreview>
            )}
          </div>
        </div>
      </section>

      <PrintPortal open={printing} paper="a4" onDone={() => setPrinting(false)}>
        <div data-shop="seating">
          <SeatPageStyle paper={paper} orientation={orientation} margin={margin} />
          {printing ? renderDoc(true) : null}
        </div>
      </PrintPortal>
    </div>
  )
}

function Seg<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { v: V; t: string }[]; onChange: (v: V) => void }) {
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1" role="group" aria-label={label}>
        {options.map(o => (
          <button key={o.v} type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
            {o.t}
          </button>
        ))}
      </div>
    </div>
  )
}

function Check({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-[44px] items-center gap-3 text-sm text-gray-800">
      <input type="checkbox" className="h-5 w-5 shrink-0" checked={on} onChange={e => onChange(e.target.checked)} />
      <span className="min-w-0">{label}</span>
    </label>
  )
}

