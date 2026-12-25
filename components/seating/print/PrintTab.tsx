'use client'
// ===== ร้านผังงานแต่ง: แท็บ "พิมพ์/QR" =====
// เลือกเอกสาร → ตั้งค่า → ดูตัวอย่าง (ขนาดจริงย่อพอดีจอ) → "พิมพ์ / บันทึกเป็น PDF" (PrintPortal + @page ของเอกสาร) · โปสเตอร์/แปลนบันทึกเป็นรูปได้
// - QR ทุกตัวสร้างเป็นรูปไว้ก่อน (useSeatDocAssets) ; ลิงก์ใช้ที่อยู่เว็บหลักของร้าน + คำเตือนเหนือปุ่มพิมพ์ถ้าเป็นที่อยู่ชั่วคราว
// - ข้อมูลมาจาก EventStore ชุดเดียวกับแท็บอื่น (แท็บนี้แสดงอยู่ = อัปเดตทุก 60 วินาที)
// - 11/12/2569 เปิดแท็บนี้/กดพิมพ์ = อัปเดตข้อมูลทันที (กดพิมพ์รอข้อมูลใหม่ก่อน "กำลังอัปเดตข้อมูล..." ไม่สำเร็จ = พิมพ์ได้แต่เตือน)
//   QR สร้างไม่สำเร็จ = ปุ่ม "ลองสร้าง QR อีกครั้ง" + ลองเองเมื่อกลับมาเปิดแท็บนี้ ; โต๊ะไม่มีเลข/ชื่อ = printCode + คำเตือน
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import {
  AlertTriangle, ClipboardList, FileText, LayoutGrid, Loader2, Printer, QrCode, RefreshCw, Sheet, Tag, Users, Utensils,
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
import { SIDE_FILTER_LABEL, byFile, bySeatThenName, codeCollator, partySeatText, comingParties, groupNameMap, printCode, sideOk, signTables, tableInfos, type SideFilter } from './printModel'
import PosterDoc from './PosterDoc'
import TentCardsDoc, { TENT_MARGIN } from './TentCardsDoc'
import BoardDoc, { type BoardSize } from './BoardDoc'
import DeskListDoc from './DeskListDoc'
import TableSheetDoc from './TableSheetDoc'
import PlaceCardsDoc, { PLACE_MARGIN } from './PlaceCardsDoc'
import PlanDoc from './PlanDoc'
import TableNamesDoc, { nameSignUnits, signOverflows } from './TableNamesDoc'

type DocKey = 'poster' | 'tents' | 'names' | 'board' | 'desk' | 'tables' | 'place' | 'plan'

const DOCS: { key: DocKey; label: string; icon: LucideIcon; note: string }[] = [
  { key: 'poster', label: 'โปสเตอร์ QR', icon: QrCode, note: 'ตั้งหน้างาน แขกสแกนแล้วพิมพ์ชื่อหาโต๊ะ (A4/A3 · บันทึกรูปได้)' },
  { key: 'tents', label: 'ป้ายเลขโต๊ะ', icon: Tag, note: 'ป้ายตั้งโต๊ะพับครึ่ง 2 ป้ายต่อ A4 (ใส่ QR ของโต๊ะได้)' },
  { key: 'names', label: 'ป้ายรายชื่อโต๊ะ', icon: Users, note: 'ตั้งบนโต๊ะ 1 โต๊ะต่อ A4 แนวนอน: เลขโต๊ะ + ชื่อแขกที่นั่งโต๊ะนี้ตามผัง ตัวใหญ่' },
  { key: 'board', label: 'บอร์ดรายชื่อ', icon: FileText, note: 'รายชื่อ ก–ฮ พร้อมโต๊ะ ติดบอร์ดหน้างาน (A3/A4)' },
  { key: 'desk', label: 'รายชื่อโต๊ะลงทะเบียน', icon: ClipboardList, note: 'สำรองเมื่อเน็ต/ไฟดับ ติ๊กคนที่มา (A4)' },
  { key: 'tables', label: 'ใบสรุปต่อโต๊ะ', icon: Utensils, note: 'ให้ทีมงาน/ครัว: จำนวนคน ไม่ทานหมู มังสวิรัติ เก้าอี้เด็ก (A4)' },
  { key: 'place', label: 'การ์ดชื่อ', icon: Sheet, note: 'การ์ดวางบนโต๊ะ 8 ใบต่อ A4' },
  { key: 'plan', label: 'แปลนจัดโต๊ะ', icon: LayoutGrid, note: 'ผังทั้งห้องพร้อมขนาด (A3/A4 แนวนอน · บันทึกรูปได้)' },
]

const SIDES: SideFilter[] = ['all', 'groom', 'bride', 'both']
/** 11/12/2569 กดพิมพ์: รออัปเดตข้อมูลได้นานสุดเท่านี้ แล้วพิมพ์เลย (ขึ้นคำเตือนถ้าข้อมูลยังไม่มา) */
const PRINT_SYNC_WAIT_MS = 8000

export default function PrintTab({ active }: { active: boolean }): JSX.Element {
  const store = useSeatEvent()
  const { event, parties, groups, fills, settings, setPollMs, sync, lastSyncAt, syncError } = store
  const [doc, setDoc] = useState<DocKey>('poster')
  const [posterPaper, setPosterPaper] = useState<PaperSize>('A4')
  const [wifi, setWifi] = useState(true)
  const [tentQr, setTentQr] = useState(true)
  const [tentSel, setTentSel] = useState<ReadonlySet<string> | null>(null)
  // ป้ายรายชื่อโต๊ะ (11/12/2569): null = ทุกโต๊ะที่มีแขก
  const [namesSel, setNamesSel] = useState<ReadonlySet<string> | null>(null)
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
  // 11/12/2569 กดพิมพ์ = อัปเดตข้อมูลก่อน (refreshing) ; อัปเดตไม่สำเร็จ = ยังพิมพ์ได้แต่เตือน (stale)
  const [refreshing, setRefreshing] = useState(false)
  const [stale, setStale] = useState(false)
  // 11/12/2569 ระหว่างรออัปเดต ถ้าออกจากแท็บพิมพ์/เปลี่ยนเอกสาร/QR ไม่พร้อม = ไม่เปิดหน้าพิมพ์ (ให้กดพิมพ์ใหม่)
  const [printSkipped, setPrintSkipped] = useState(false)
  const activeRef = useRef(active)
  activeRef.current = active
  const docRef = useRef(doc)
  docRef.current = doc
  const syncAtRef = useRef(lastSyncAt)
  syncAtRef.current = lastSyncAt
  const syncErrRef = useRef(syncError)
  syncErrRef.current = syncError
  const previewRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!active) return
    setPollMs(60000)
    // 11/12/2569 เปิดแท็บนี้ = อัปเดตข้อมูลทันที (เดิมรอรอบ 60 วินาที ตัวอย่างก่อนพิมพ์ค้างข้อมูลเก่าได้)
    void sync()
  }, [active, setPollMs, sync])

  const tables = useMemo(() => (event ? tableInfos(event) : []), [event])
  // 11/12/2569 โต๊ะไม่มีเลข/ชื่อ = "โต๊ะยาว 18 ที่ (ไม่มีเลข)" บนการ์ดชื่อ (printCode — เดิมว่าง)
  const codes = useMemo(() => new Map(tables.map(t => [t.table.id, printCode(t)])), [tables])
  const groupNames = useMemo(() => groupNameMap(groups), [groups])
  // ป้ายเลขโต๊ะ: เฉพาะโต๊ะที่มีเลข/ชื่อ (ไม่มีทั้งคู่ = ป้าย "-" ใช้ไม่ได้ — signTables)
  const signable = useMemo(() => signTables(tables), [tables])
  const tentTables = useMemo(() => (tentSel ? signable.filter(t => tentSel.has(t.table.id)) : signable), [signable, tentSel])
  const qrTableIds = useMemo(
    () => (doc === 'tents' && tentQr ? tentTables.map(t => t.table.id) : null),
    [doc, tentQr, tentTables],
  )
  const assets = useSeatDocAssets(event?.slug ?? '', settings, qrTableIds)
  // 11/12/2569 กลับมาเปิดแท็บพิมพ์ขณะที่ QR ยังสร้างไม่สำเร็จ = ลองใหม่เอง (เดิมต้องโหลดทั้งหน้าใหม่)
  const qrErrRef = useRef(false)
  qrErrRef.current = !!assets.error
  const retryQr = assets.retry
  useEffect(() => {
    if (active && qrErrRef.current) retryQr()
  }, [active, retryQr])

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
  // ป้ายที่รายชื่อยาวเกิน 1 แผ่น (บางชื่อจะไม่ถูกพิมพ์) + โต๊ะไม่มีเลข/ชื่อที่หัวป้ายซ้ำกัน — เตือนก่อนพิมพ์
  const namesOver = useMemo(
    () => namesUnits.filter(x => signOverflows(x, namesMembers)).map(x => (x.noCode ? x.code : `โต๊ะ ${x.code}`)),
    [namesUnits, namesMembers],
  )
  const namesSameHead = useMemo(() => {
    const heads = namesUnits.filter(x => x.noCode).map(x => `${x.code} ${x.sub}`)
    return new Set(heads).size < heads.length
  }, [namesUnits])
  const dataSig = useMemo(() => {
    let max = ''
    for (const p of parties) if (p.updated_at > max) max = p.updated_at
    return `${parties.length}|${max}|${event?.updated_at ?? ''}|${event?.layout_rev ?? 0}`
  }, [parties, event?.updated_at, event?.layout_rev])

  const imageDoc = doc === 'poster' || doc === 'plan'
  const paper: PaperSize = doc === 'poster' ? posterPaper : doc === 'board' ? boardPaper : doc === 'plan' ? planPaper : 'A4'
  // ป้ายรายชื่อโต๊ะ = A4 แนวนอน (บอส 11/12/2569)
  const orientation: Orientation = doc === 'plan' || doc === 'names' ? 'landscape' : 'portrait'
  const margin = doc === 'tents' ? TENT_MARGIN : doc === 'place' ? PLACE_MARGIN : undefined
  // 11/12/2569 ป้ายเลขโต๊ะรอเฉพาะ QR ของโต๊ะ (ไม่ใช้ QR ของงาน — เดิมรอทั้งคู่ QR งานพลาด = พิมพ์ป้ายไม่ได้)
  const docReady = doc === 'poster' ? !!assets.eventQr : doc === 'tents' ? !tentQr || assets.tablesOk : true
  const qrFailed = !docReady && !!assets.error
  const docReadyRef = useRef(docReady)
  docReadyRef.current = docReady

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
        return <TableNamesDoc units={namesUnits} members={namesMembers} />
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
  // 11/12/2569 โต๊ะไม่มีเลข/ชื่อที่มีแขกในเอกสารนี้ (บอร์ด/การ์ดชื่อ/รายชื่อลงทะเบียน) — เตือนเหมือนแท็บป้ายเลขโต๊ะ
  const noCodeInfo = (() => {
    if (doc !== 'board' && doc !== 'desk' && doc !== 'place') return null
    const list = doc === 'desk' ? deskParties : sideParties
    const used = tables.filter(t => !t.code.trim() && list.some(p => p.table_id === t.table.id))
    if (used.length === 0) return null
    const ids = new Set(used.map(t => t.table.id))
    const labels = used.map(t => printCode(t))
    return {
      tables: used.length,
      guests: list.filter(p => !!p.table_id && ids.has(p.table_id)).length,
      labels: Array.from(new Set(labels)),
      same: new Set(labels).size < labels.length,
    }
  })()

  // 11/12/2569 กดพิมพ์ = อัปเดตข้อมูลจากเครื่องอื่นก่อน (เดิมพิมพ์ข้อมูลที่ค้างได้ราว 1 นาที ทั้งที่หัวกระดาษบอก "พิมพ์เมื่อ" เวลาปัจจุบัน)
  // sync() คืนทันทีถ้ามีรอบอื่นกำลังโหลดอยู่ (จองรอบถัดไปไว้ให้) → รอจนข้อมูลรอบใหม่มาถึง หรือรู้ว่าไม่สำเร็จ (ไม่เกิน 8 วินาที)
  // อัปเดตไม่สำเร็จ/ช้าเกิน = ยังพิมพ์ได้ แต่ขึ้นคำเตือนว่าข้อมูลอาจไม่ล่าสุด
  // ระหว่างรอ (ไม่เกิน 8 วินาที) ทีมงานยังสลับแท็บ/เปลี่ยนเอกสาร/ตั้งค่าได้ → ตอนจะเปิดหน้าพิมพ์ ตรวจซ้ำว่า
  // ยังอยู่แท็บพิมพ์ + ยังเป็นเอกสารเดิมที่กด + เอกสารพร้อม (QR ครบ) ; ไม่ครบ = ไม่พิมพ์ บอกให้กดพิมพ์ใหม่
  // (กันหน้าต่างพิมพ์เด้งทับจุดต้อนรับ และกันพิมพ์โปสเตอร์/ป้ายโต๊ะที่ไม่มี QR)
  async function refreshThenPrint() {
    if (refreshing || printing) return
    const docAtClick = doc
    setPrintSkipped(false)
    setRefreshing(true)
    const t0 = Date.now()
    const until = t0 + PRINT_SYNC_WAIT_MS
    try {
      await Promise.race([sync(), new Promise<void>(r => window.setTimeout(r, PRINT_SYNC_WAIT_MS))])
      while (Date.now() < until) {
        await new Promise<void>(r => window.setTimeout(r, 150))
        if ((syncAtRef.current ?? 0) >= t0 || syncErrRef.current) break
      }
    } finally {
      const go = activeRef.current && docRef.current === docAtClick && docReadyRef.current
      setStale(go && !((syncAtRef.current ?? 0) >= t0 && !syncErrRef.current))
      setRefreshing(false)
      setPrintSkipped(!go)
      if (go) {
        setPrintedAt(new Date())
        setPrinting(true)
      }
    }
  }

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
      {assets.error && (
        <div className="space-y-2">
          <p role="alert" className="alert-err">
            <AlertTriangle {...ICON_SM} />
            <span className="min-w-0 break-words">{assets.error}</span>
          </p>
          <button type="button" className="btn-secondary" onClick={assets.retry}>
            <RefreshCw {...ICON_SM} />
            ลองสร้าง QR อีกครั้ง
          </button>
        </div>
      )}

      <div className="lift-scroll -mx-1 overflow-x-auto px-1">
        <div className="flex gap-2 sm:flex-wrap" role="group" aria-label="เลือกเอกสาร">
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
              {namesOver.length > 0 && (
                <p role="alert" className="text-sm text-amber-800">
                  รายชื่อยาวเกิน 1 แผ่น: {namesOver.join(', ')} — บางชื่อจะไม่ถูกพิมพ์ · ปิด &quot;แสดงชื่อคนที่มาด้วย&quot; หรือแยกแขกไปโต๊ะอื่นก่อน
                </p>
              )}
              {namesSameHead && (
                <p className="text-sm text-amber-800">โต๊ะที่ยังไม่มีเลขหรือชื่อหลายโต๊ะได้หัวป้ายเหมือนกัน วางผิดโต๊ะได้ · ตั้งเลข/ชื่อโต๊ะที่เมนูผังสถานที่ก่อน</p>
              )}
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
        {noCodeInfo && (
          <p className="text-sm text-amber-800">
            โต๊ะที่ยังไม่มีเลขหรือชื่อ {noCodeInfo.tables} โต๊ะ (แขก {noCodeInfo.guests} กลุ่ม) — เอกสารนี้พิมพ์เป็น &quot;{noCodeInfo.labels.join('", "')}&quot;
            {noCodeInfo.same ? ' ซึ่งซ้ำกันหลายโต๊ะ แขกจะแยกไม่ออก' : ''} · ตั้งเลข/ชื่อโต๊ะที่เมนูผังสถานที่ก่อน เพื่อให้แขกหาโต๊ะง่าย
          </p>
        )}
        {doc === 'plan' && (
          <>
            <Check label="แสดงจำนวนที่จัดแล้ว/ที่นั่ง ใต้รหัสโต๊ะ" on={planFill} onChange={setPlanFill} />
            <Check label="แสดงชื่อแขกใต้โต๊ะ" on={planNames} onChange={setPlanNames} />
            {event.layout.bg && <Check label="แสดงรูปพื้นหลังของผัง" on={planBg} onChange={setPlanBg} />}
          </>
        )}

        <div className="flex flex-col gap-2 border-t border-gray-150 pt-3 lg:flex-row lg:items-center">
          <button
            type="button"
            className="btn-primary"
            disabled={printing || refreshing || !docReady}
            onClick={() => void refreshThenPrint()}
          >
            {qrFailed ? <AlertTriangle {...ICON_SM} /> : printing || refreshing || !docReady ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Printer {...ICON_SM} />}
            {refreshing ? 'กำลังอัปเดตข้อมูล...' : qrFailed ? 'QR ยังไม่พร้อม — กด "ลองสร้าง QR อีกครั้ง" ด้านบน' : !docReady ? 'กำลังเตรียม QR...' : 'พิมพ์ / บันทึกเป็น PDF'}
          </button>
          {imageDoc && <ImageExportBar exp={exp} disabled={!docReady} className="lg:flex-1 lg:max-w-xl" />}
        </div>
        {stale && !refreshing && (
          <p role="alert" className="alert-warn">
            <AlertTriangle {...ICON_SM} />
            <span className="min-w-0 break-words">อัปเดตข้อมูลล่าสุดไม่สำเร็จ — เอกสารที่พิมพ์อาจไม่ตรงกับเครื่องอื่น (ตรวจอินเทอร์เน็ตแล้วกดพิมพ์อีกครั้ง)</span>
          </p>
        )}
        {printSkipped && !refreshing && (
          <p role="status" className="alert-info">
            <AlertTriangle {...ICON_SM} />
            <span className="min-w-0 break-words">ยังไม่ได้พิมพ์ — ระหว่างอัปเดตข้อมูลมีการเปลี่ยนเอกสาร/ออกจากแท็บพิมพ์ หรือ QR ยังไม่พร้อม · ตรวจตัวอย่างแล้วกดพิมพ์อีกครั้ง</span>
          </p>
        )}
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

