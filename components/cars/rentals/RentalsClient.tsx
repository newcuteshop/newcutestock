'use client'
// รายการใบเช่า: ค้นหา + กรองสถานะ + การ์ด/ตาราง + โหลดเพิ่ม + ส่งออก (ผู้จัดการ)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { FileSearch, Loader2, Plus, RefreshCw, Search, X, XCircle } from 'lucide-react'
import CarExportButton, { type Col } from '@/components/cars/kit/CarExportButton'
import { RentalAlerts, RentalCard, StatusBadge } from '@/components/cars/kit/ui'
import { useNow } from '@/components/rental/calendar/useNow'
import { ICON_SM } from '@/components/theme/icons'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { RENTAL_STATUS_LABEL, carName, carTitle, carWhen, type Car, type RentalRow, type RentalStatus } from '@/lib/cars'
import { placeDoc, readPlace } from '@/lib/carsPlace'
import { carRpc } from '@/lib/carsRpc'
import { excelTextCell } from '@/lib/csvCore'
import { baht } from '@/lib/format'

const FILTERS: readonly { key: string; label: string; status: RentalStatus[] | null }[] = [
  { key: 'open', label: 'ยังไม่จบ', status: ['hold', 'booked', 'out'] },
  { key: 'hold', label: 'รอมัดจำ', status: ['hold'] },
  { key: 'booked', label: 'จองแล้ว', status: ['booked'] },
  { key: 'out', label: 'กำลังเช่า', status: ['out'] },
  { key: 'done', label: 'คืนรถแล้ว', status: ['done'] },
  { key: 'cancelled', label: 'ยกเลิก', status: ['cancelled'] },
  { key: 'all', label: 'ทั้งหมด', status: null },
]
const ALL = FILTERS[FILTERS.length - 1]
const STORE_KEY = 'cars-rentals-list' // เปิดใบเช่าแล้วกลับมา = ตัวกรองเดิม

const columns = (byId: Map<string, Car>): readonly Col<RentalRow>[] => [
  { header: 'เลขที่', cell: r => excelTextCell(r.code) },
  { header: 'สถานะ', cell: r => RENTAL_STATUS_LABEL[r.status] },
  { header: 'ลูกค้า', cell: r => r.name },
  { header: 'เบอร์โทร', cell: r => excelTextCell(r.phone) },
  { header: 'รถ', cell: r => carName(byId.get(r.car_id)) },
  { header: 'ทะเบียน', cell: r => excelTextCell(byId.get(r.car_id)?.plate ?? '') },
  { header: 'รับรถ', cell: r => carWhen(r.start_at) },
  { header: 'คืนรถ', cell: r => carWhen(r.end_at) },
  { header: 'ส่งรถจริง', cell: r => (r.out_at ? carWhen(r.out_at) : '') },
  { header: 'รับคืนจริง', cell: r => (r.in_at ? carWhen(r.in_at) : '') },
  { header: 'วัน', cell: r => r.days },
  { header: 'ยอดรวม', cell: r => r.total },
  { header: 'รับแล้ว', cell: r => r.paid },
  { header: 'ค้างชำระ', cell: r => r.due },
  { header: 'เงินประกันที่ต้องวาง', cell: r => r.deposit },
  { header: 'เงินประกันที่ถืออยู่', cell: r => r.held },
  { header: 'เซ็นสัญญา', cell: r => (r.contract_ok ? 'เซ็นแล้ว' : 'ยังไม่เซ็น') },
  { header: 'ที่รับรถ', cell: r => placeDoc(r.pickup_place) },
  { header: 'ที่คืนรถ', cell: r => placeDoc(r.return_place) },
  { header: 'คนส่งรถ', cell: r => r.send_by },
  { header: 'คนรับรถคืน', cell: r => r.take_by },
  { header: 'แผนที่รับรถ', cell: r => readPlace(r.pickup_place).url },
  { header: 'แผนที่คืนรถ', cell: r => readPlace(r.return_place).url },
]

export default function RentalsClient({ cars, serverNow, today, manager, initialQ = '' }: { cars: Car[]; serverNow: number; today: string; manager: boolean; initialQ?: string }) {
  const byId = useMemo(() => new Map(cars.map(c => [c.id, c])), [cars])
  const cols = useMemo(() => columns(byId), [byId])
  const now = useNow(60_000) ?? serverNow
  const [input, setInput] = useState(initialQ)
  const [q, setQ] = useState(initialQ)
  const [filter, setFilter] = useState(initialQ ? ALL : FILTERS[0])
  const [ready, setReady] = useState(false)
  const [rows, setRows] = useState<RentalRow[]>([])
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState<'first' | 'more' | null>('first')
  const [error, setError] = useState('')
  const [toast, setToast] = useToast()
  const seq = useRef(0)
  const skip = useRef(0)

  // จำคำค้น/ตัวกรองของแท็บนี้ (อ่านหลัง mount เท่านั้น ; ลิงก์ที่มี ?q= มาก่อนเสมอ)
  useEffect(() => {
    try {
      const old = initialQ ? null : (JSON.parse(sessionStorage.getItem(STORE_KEY) ?? 'null') as { q?: unknown; f?: unknown } | null)
      if (typeof old?.q === 'string') { setInput(old.q); setQ(old.q) }
      const was = FILTERS.find(x => x.key === old?.f)
      if (was) setFilter(was)
    } catch { /* อ่านไม่ได้ = ค่าเริ่มต้น */ }
    setReady(true)
  }, [initialQ])
  useEffect(() => {
    if (ready) try { sessionStorage.setItem(STORE_KEY, JSON.stringify({ q, f: filter.key })) } catch { /* ไม่จำก็ใช้งานได้ */ }
  }, [ready, q, filter])

  useEffect(() => { const t = setTimeout(() => setQ(input.trim()), 350); return () => clearTimeout(t) }, [input])

  const load = useCallback(async (reset: boolean) => {
    const me = ++seq.current // คำตอบที่มาช้ากว่าคำขอใหม่ = ทิ้ง
    setLoading(reset ? 'first' : 'more')
    setError('')
    const from = reset ? 0 : skip.current
    const res = await carRpc<{ rows: RentalRow[]; more: boolean }>('car_rentals', { p_q: q, p_status: filter.status, p_skip: from })
    if (me !== seq.current) return
    setLoading(null)
    if (!res.ok) { setError(res.error); if (reset) setRows([]); return }
    const page = res.data
    skip.current = from + page.rows.length
    setMore(page.more)
    // มีใบใหม่แทรกระหว่างโหลดเพิ่ม = แถวเลื่อน → ตัดตัวซ้ำ
    setRows(old => (reset ? page.rows : [...old, ...page.rows.filter(r => !old.some(o => o.id === r.id))]))
  }, [q, filter])
  useEffect(() => { if (ready) void load(true) }, [ready, load])

  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-4 sm:p-5" aria-label="ค้นหาและกรองสถานะ">
        <form role="search" className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); setQ(input.trim()) }}>
          <div className="input-icon min-w-0 flex-1">
            <Search {...ICON_SM} />
            <input type="search" className="input pl-11 [&::-webkit-search-cancel-button]:hidden" placeholder="เลขที่ / ชื่อ / เบอร์ / ทะเบียนรถ" aria-label="ค้นหาการเช่า" enterKeyHint="search" autoComplete="off" maxLength={60} value={input} onChange={e => setInput(e.target.value)} />
          </div>
          {input && <button type="button" onClick={() => { setInput(''); setQ('') }} className="btn-icon shrink-0" aria-label="ล้างคำค้นหา"><X {...ICON_SM} /></button>}
        </form>
        <div className="lift-scroll flex gap-2 overflow-x-auto scrollbar-none sm:flex-wrap" role="group" aria-label="กรองตามสถานะ">
          {FILTERS.map(x => <button key={x.key} type="button" className="chip-toggle lift-hover lift-tab" aria-pressed={filter === x} onClick={() => setFilter(x)}>{x.label}</button>)}
        </div>
      </section>

      <section className="card overflow-hidden" aria-busy={loading !== null} aria-label="รายการใบเช่า">
        {loading === 'first' ? (
          <div className="space-y-3 p-4 sm:p-5" role="status">
            <span className="sr-only">กำลังโหลด...</span>
            {[...Array(6)].map((_, i) => <div key={i} className="skeleton h-14 rounded-lg" />)}
          </div>
        ) : rows.length === 0 && !error ? (
          <div className="empty-state">
            <span className="icon-bubble icon-bubble-lg"><FileSearch size={28} strokeWidth={1.75} aria-hidden="true" /></span>
            <p className="empty-state-title break-words">{q ? `ไม่พบ "${q}"${filter === ALL ? '' : ` ในกลุ่ม ${filter.label}`}` : filter.key === 'all' ? 'ยังไม่มีใบเช่า' : `ไม่มีใบเช่าที่${filter.label}`}</p>
            {q && filter !== ALL ? <button type="button" className="btn-secondary" onClick={() => setFilter(ALL)}><Search {...ICON_SM} />ค้นในทุกสถานะ</button>
              : <Link href="/cars/rentals/new" className="btn-primary"><Plus {...ICON_SM} />จองใหม่</Link>}
          </div>
        ) : (
          <>
            {/* มือถือ + แท็บเล็ต: ข้อมูลเดียวกับตาราง */}
            <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2 xl:hidden">{rows.map(r => <RentalCard key={r.id} row={r} car={byId.get(r.car_id)} now={now} />)}</div>
            <div className="table-wrap hidden xl:block">
              <table className="table-soft min-w-[960px]">
                <thead><tr><th>เลขที่</th><th>ลูกค้า</th><th>รถ</th><th>รับ - คืน</th><th>ต้องดู</th><th className="text-right">ยอดรวม</th></tr></thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap"><Link href={`/cars/rentals/${r.id}`} prefetch={false} className="link flex min-h-[44px] items-center font-medium">{r.code}</Link><StatusBadge status={r.status} /></td>
                      <td className="min-w-[150px] break-words font-medium text-gray-900">{r.name}</td>
                      <td className="min-w-[140px] break-words">{carTitle(byId.get(r.car_id))}</td>
                      <td className="whitespace-nowrap tabular-nums text-gray-700">{carWhen(r.start_at)}<br />{carWhen(r.end_at)} <span className="text-gray-500">({r.days} วัน)</span></td>
                      <td className="min-w-[180px]"><RentalAlerts row={r} now={now} /></td>
                      <td className="money whitespace-nowrap text-right font-semibold">{baht(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {(more || error || (manager && rows.length > 0)) && loading !== 'first' && (
          <div className="space-y-2 border-t border-gray-150 p-4 sm:p-5">
            {error && <div role="alert" className="alert-err"><XCircle {...ICON_SM} /><p className="min-w-0 break-words">{error}</p></div>}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {(more || error) && (
                <button type="button" onClick={() => void load(rows.length === 0)} disabled={loading !== null} className="btn-secondary w-full sm:w-auto">
                  {loading ? <Loader2 {...ICON_SM} className="animate-spin" /> : <RefreshCw {...ICON_SM} />}
                  {loading ? 'กำลังโหลด...' : error ? 'ลองใหม่' : 'โหลดเพิ่ม'}
                </button>
              )}
              {manager && rows.length > 0 && <CarExportButton label={`ส่งออก ${rows.length.toLocaleString('en-US')} ใบที่แสดง`} filename={`car-rentals-${today}.csv`} cols={cols} load={() => rows} onResult={setToast} />}
            </div>
          </div>
        )}
      </section>
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
