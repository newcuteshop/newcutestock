'use client'
// ===== ร้านผังงานแต่ง: แท็บ "หน้างาน" (โต๊ะลงทะเบียน) =====
// ตัวเลขสด · ค้นหาชื่อ (ฝั่งเครื่อง จากข้อมูลทั้งงาน รวมชื่อคนที่มาด้วย) · สแกน QR ส่วนตัวของแขก · เช็คอิน/แก้จำนวน/ยกเลิก
// แขกไม่มีชื่อ (walk-in) พร้อมโต๊ะแนะนำ · ย้ายโต๊ะ · กระดานโต๊ะ "A1 7/10" · โหมดเต็มจอ (ไม่เปลี่ยนหน้า)
// - แท็บนี้แสดงอยู่ = อัปเดตข้อมูลทุก 15 วินาที (เครื่องอื่นเช็คอินแล้วเห็นเร็ว) ; ผลของปุ่มเข้าข้อมูลทันทีไม่ต้องรอรอบ
// - สองเครื่องเช็คอินกลุ่มเดียวกัน → ฐานข้อมูลนับครั้งเดียว อีกเครื่องเห็น "เช็คอินแล้ว"
// - โหมด "รับซอง" = ฟอร์มรับซองของแท็บ "ซอง" (โหลดข้อมูลซองเฉพาะตอนเปิดโหมดนี้ — เครื่องที่เช็คอินอย่างเดียวไม่โหลด)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Maximize2, Minimize2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import type { ScanFeedback } from '@/components/BarcodeScanner'
import { coupleTitle, parseSeatQrText, partyNeed, tableCode, type SeatParty } from '@/lib/seating'
import { byFileOrder, searchParties } from '@/lib/seatingSearch'
import { chairsText, heldChairs } from '@/lib/seatingChairs'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import Counters from './Counters'
import CheckinSearch from './CheckinSearch'
import CheckinDialog from './CheckinDialog'
import MoveTableDialog from './MoveTableDialog'
import TableBoard from './TableBoard'
import StaleBar, { onsiteStale } from './StaleBar'
import UndoCheckinDialog from './UndoCheckinDialog'
import WalkinDialog from './WalkinDialog'
import EnvelopeDesk from '@/components/seating/envelopes/EnvelopeDesk'
import { useEnvelopeBook } from '@/components/seating/envelopes/useEnvelopeBook'
import { arrivedByTable, onsiteCounts, partyWordsMap, sortedTables } from './onsiteModel'

const BarcodeScanner = dynamic(() => import('@/components/BarcodeScanner'), { ssr: false })

const POLL_MS = 15000

export default function OnsiteTab({ active }: { active: boolean }): JSX.Element {
  const store = useSeatEvent()
  const { event, parties, partiesById, groups, setPollMs, sync } = store
  const [query, setQuery] = useState('')
  const [tableSel, setTableSel] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [moveParty, setMoveParty] = useState<SeatParty | null>(null)
  const [undoParty, setUndoParty] = useState<SeatParty | null>(null)
  const [walkin, setWalkin] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [full, setFull] = useState(false)
  const [mode, setMode] = useState<'checkin' | 'envelope'>('checkin')
  const book = useEnvelopeBook(event?.id ?? '', active && mode === 'envelope')
  const [toast, setToast] = useToast()
  // แตะโต๊ะ = รายชื่อของโต๊ะขึ้นใต้ช่องค้นหา (อยู่เหนือกระดานโต๊ะ) → เลื่อนจอไปให้เห็น
  const searchRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (active) setPollMs(POLL_MS)
  }, [active, setPollMs])

  const tables = useMemo(() => sortedTables(event?.layout), [event?.layout])
  const tableCodes = useMemo(() => new Map(tables.map(t => [t.id, tableCode(t)])), [tables])
  const tableById = useMemo(() => new Map(tables.map(t => [t.id, t])), [tables])
  // 09/12/2569 เฉพาะเก้าอี้ที่ใช้อยู่จริง (ตัวที่เกินจำนวนคนตอนนี้ = ว่างให้คนอื่น — fix-19)
  const kts = event?.kids_take_seat ?? true
  const seatTextOf = useCallback((p: SeatParty) => {
    const t = p.table_id ? tableById.get(p.table_id) : null
    return chairsText(t, heldChairs(t, p.chairs, partyNeed(p, kts)))
  }, [tableById, kts])
  const words = useMemo(() => partyWordsMap(parties, tableCodes), [parties, tableCodes])
  const counts = useMemo(() => onsiteCounts(parties), [parties])
  // 11/12/2569 เด็กไม่นับที่นั่ง → กระดานโต๊ะนับที่นั่งเฉพาะผู้ใหญ่ (ตรงกับ "โต๊ะนี้ x/y" ในหน้าเช็คอิน)
  const arrived = useMemo(() => arrivedByTable(parties, kts), [parties, kts])

  const results = useMemo<SeatParty[] | null>(() => {
    if (tableSel) {
      return parties.filter(p => p.table_id === tableSel).sort(byFileOrder)
    }
    if (query.trim().length < 2) return null
    return searchParties(parties, p => words.get(p.id) ?? [], query).map(r => r.row)
  }, [tableSel, query, parties, words])

  // แขกจากโทเคน QR (ข้อมูลล่าสุดเสมอ — อ่านผ่าน ref หลังอัปเดต)
  const byToken = useMemo(() => new Map(parties.map(p => [p.token, p.id])), [parties])
  const byTokenRef = useRef(byToken)
  byTokenRef.current = byToken
  // 11/12/2569 รอบสแกน: สแกนใหม่/ปิดกล้องแล้ว = การหาซ้ำของรอบก่อนหยุด (ไม่เปิดหน้าต่างทับงานที่ทำอยู่ ไม่ขึ้นข้อความไม่พบค้าง)
  const scanGen = useRef(0)
  const scanningRef = useRef(scanning)
  scanningRef.current = scanning

  const handleScan = useCallback((code: string): ScanFeedback => {
    if (!event) return { ok: false, message: 'ยังโหลดข้อมูลงานไม่เสร็จ' }
    const r = parseSeatQrText(code, event.slug)
    if ('error' in r) return { ok: false, message: r.error }
    const gen = ++scanGen.current
    const id = byTokenRef.current.get(r.token)
    if (id) {
      setScanning(false)
      setTableSel(null)
      setOpenId(id)
      return { ok: true, message: 'พบแขกแล้ว' }
    }
    // ไม่พบในข้อมูลที่มี (อาจเพิ่งเพิ่ม/เปลี่ยนลิงก์จากเครื่องอื่น) → อัปเดตแล้วหาอีกรอบ
    // 11/12/2569 ถ้าเครื่องกำลังอัปเดตอยู่แล้ว sync() จะจบทันที (รอบถัดไปยังไม่มา) → ลองซ้ำอีก 5 ครั้ง ห่างกัน 1 วินาที ก่อนบอกว่าไม่พบ
    //   ระหว่างนั้นถ้าสแกน QR อื่นหรือปิดกล้องแล้ว = เลิกหา (ไม่เปิดหน้าต่างทับ / ไม่ขึ้นข้อความไม่พบทับข้อความใหม่)
    const look = (left: number) => {
      if (gen !== scanGen.current || !scanningRef.current) return
      const again = byTokenRef.current.get(r.token)
      if (again) {
        setScanning(false)
        setOpenId(again)
      } else if (left > 0) {
        window.setTimeout(() => { void sync().then(() => window.setTimeout(() => look(left - 1), 60)) }, 1000)
      } else {
        // 11/12/2569 ปิดกล้องก่อนบอกผล — ข้อความอยู่ใต้หน้าสแกน (มือถือ) จะไม่เห็น ; ข้อความเองก็บอกให้ค้นหาด้วยชื่อแทน
        setScanning(false)
        setToast({ ok: false, text: 'ไม่พบแขกจาก QR นี้ — ลิงก์อาจถูกเปลี่ยนแล้ว ค้นหาด้วยชื่อแทน' })
      }
    }
    void sync().then(() => window.setTimeout(() => look(5), 60))
    return { ok: false, message: 'กำลังตรวจกับข้อมูลล่าสุด...' }
  }, [event, sync, setToast])

  if (!event) return <div className="empty-state">กำลังโหลด...</div>

  const done = (text: string) => {
    setOpenId(null)
    setMoveParty(null)
    setUndoParty(null)
    setWalkin(false)
    setToast({ ok: true, text })
  }

  const selTable = tableSel ? tables.find(t => t.id === tableSel) ?? null : null
  const openParty = openId ? partiesById.get(openId) ?? null : null
  const stale = onsiteStale(full, mode, store, book)
  const retrySync = () => {
    if (store.syncError) void sync()
    if (mode === 'envelope' && book.syncError) void book.sync()
  }

  return (
    <div className={full ? 'fixed inset-0 z-40 overflow-y-auto overscroll-contain bg-canvas px-3 pb-safe pt-safe sm:px-6' : ''}>
      <div className={full ? 'mx-auto max-w-5xl space-y-4 py-3' : 'space-y-4'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title min-w-0 break-words">
            {mode === 'envelope' ? (full ? `รับซอง · ${coupleTitle(event)}` : 'รับซอง') : full ? `หน้างาน · ${coupleTitle(event)}` : 'เช็คอินหน้างาน'}
          </h2>
          <button type="button" className="btn-secondary" onClick={() => setFull(f => !f)} aria-pressed={full}>
            {full ? <Minimize2 {...ICON_SM} /> : <Maximize2 {...ICON_SM} />}
            {full ? 'ออกจากเต็มจอ' : 'เต็มจอ'}
          </button>
        </div>

        {stale && <StaleBar text={stale.text} at={stale.at} onRetry={retrySync} />}

        <div role="group" aria-label="โหมดหน้างาน" className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-white p-1">
          <button type="button" className="chip-toggle lift-hover lift-seg min-h-[44px]" aria-pressed={mode === 'checkin'} onClick={() => setMode('checkin')}>
            เช็คอินแขก
          </button>
          <button type="button" className="chip-toggle lift-hover lift-seg min-h-[44px]" aria-pressed={mode === 'envelope'} onClick={() => setMode('envelope')}>
            รับซอง
          </button>
        </div>

        {mode === 'envelope' ? <EnvelopeDesk book={book} compact /> : (<>
        {(event.archived || event.purged_at) && (
          <p role="alert" className="alert-warn">
            {event.purged_at ? 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว — เช็คอินไม่ได้' : 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับในแท็บสรุปก่อนเช็คอิน'}
          </p>
        )}

        <div ref={searchRef} className="scroll-mt-16">
        <CheckinSearch
          query={query}
          onQuery={q => { setQuery(q); setTableSel(null) }}
          results={results}
          title={selTable ? `โต๊ะ ${tableCode(selTable)} · ที่นั่ง ${selTable.seats ?? 0}` : null}
          tableCodes={tableCodes}
          seatTextOf={seatTextOf}
          groups={groups}
          onOpen={p => setOpenId(p.id)}
          onScan={() => setScanning(true)}
          onWalkin={() => setWalkin(true)}
        />
        </div>

        <Counters c={counts} />

        <section className="space-y-2" aria-label="กระดานโต๊ะ">
          <h3 className="section-title">โต๊ะ (มาแล้ว/ที่นั่ง)</h3>
          <TableBoard tables={tables} arrived={arrived} selected={tableSel} onSelect={id => {
            setTableSel(id)
            if (!id) return
            setQuery('')
            window.requestAnimationFrame(() => searchRef.current?.scrollIntoView({ block: 'start' }))
          }} />
        </section>
        </>)}
      </div>

      {openParty && (
        <CheckinDialog
          key={openParty.id}
          partyId={openParty.id}
          onClose={() => setOpenId(null)}
          onDone={done}
          onMove={p => { setOpenId(null); setMoveParty(p) }}
          onUndo={p => { setOpenId(null); setUndoParty(p) }}
        />
      )}
      {moveParty && <MoveTableDialog party={moveParty} onClose={() => setMoveParty(null)} onDone={done} />}
      {undoParty && <UndoCheckinDialog party={undoParty} onClose={() => setUndoParty(null)} onDone={done} />}
      {walkin && <WalkinDialog onClose={() => setWalkin(false)} onDone={done} />}
      {scanning && (
        <BarcodeScanner title="สแกน QR ส่วนตัวของแขก" onScan={handleScan} onClose={() => setScanning(false)} />
      )}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
