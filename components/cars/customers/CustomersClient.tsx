'use client'
// หน้าลูกค้าร้านเช่ารถ: รายชื่อ · ใครขับวันนั้น (ใบสั่ง) · ข้อมูลที่ควรลบ (ผู้จัดการ) — แท็บอยู่ในลิงก์ ?tab=
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronRight, Contact, Loader2, ReceiptText, RefreshCw, Search, SearchX, ShieldCheck, UserPlus, X, XCircle } from 'lucide-react'
import type { CarBoot, CarCustomer } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { formatThaiDate } from '@/lib/format'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import TabBar, { tabPanelProps, type TabDef } from '@/components/wedding/settings/TabBar'
import { CustomerBadges } from './CustomerBits'
import CustomerDialog from './CustomerDialog'
import { setPageUrl } from '@/components/cars/kit/useBackLayer'
import { presetFrom, searchTerm } from './customerModel'
import OldDataTab, { type OldData } from './OldDataTab'
import TicketTab from './TicketTab'

type Tab = 'list' | 'ticket' | 'old'
const STORE_KEY = 'cars-customers-search' // คำค้นของแท็บนี้: เปิดดูลูกค้าแล้วย้อนกลับ ผลค้นยังอยู่

export default function CustomersClient({ boot, canManage, initialOld }: { boot: CarBoot; canManage: boolean; initialOld: OldData | null }) {
  const router = useRouter()
  const params = useSearchParams()
  const want = params.get('tab')
  const tab: Tab = want === 'ticket' || (want === 'old' && canManage) ? want : 'list'
  const [old, setOld] = useState(initialOld)
  const [adding, setAdding] = useState<{ q: string } | null>(null) // q = คำที่ค้นแล้วไม่เจอ เติมให้ในฟอร์ม
  const [toast, setToast] = useToast()

  const tabs: TabDef<Tab>[] = [
    { key: 'list', label: 'รายชื่อ', icon: Contact },
    { key: 'ticket', label: 'ใครขับวันนั้น (ใบสั่ง)', icon: ReceiptText },
    ...(canManage ? [{ key: 'old' as const, label: 'ข้อมูลที่ควรลบ', icon: ShieldCheck, count: old && old.rows.length > 0 ? old.rows.length : null }] : []),
  ]

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">ลูกค้า</h1><p className="page-subtitle">ข้อมูลผู้เช่า ใบขับขี่ และประวัติการเช่า</p></div>
        <div className="page-actions"><button type="button" className="btn-primary" onClick={() => setAdding({ q: '' })}><UserPlus {...ICON_SM} />เพิ่มลูกค้า</button></div>
      </div>
      <TabBar tabs={tabs} value={tab} idPrefix="cus" label="ส่วนของหน้าลูกค้า" onChange={k => setPageUrl(k === 'list' ? '/cars/customers' : `/cars/customers?tab=${k}`)} />
      <div {...tabPanelProps('cus', tab)}>
        {tab === 'list' && <CustomerList today={boot.today} now={Date.parse(boot.now)} onAdd={q => setAdding({ q })} />}
        {tab === 'ticket' && <TicketTab boot={boot} start={{ car: params.get('car') ?? '', day: params.get('day') ?? '', time: params.get('time') ?? '' }} onToast={setToast} />}
        {tab === 'old' && <OldDataTab data={old} onChange={setOld} onToast={setToast} />}
      </div>
      {adding && <CustomerDialog initial={null} preset={presetFrom(adding.q)} canManage={canManage} onClose={() => setAdding(null)} onSaved={c => { setAdding(null); router.push(`/cars/customers/${c.id}`) }} />}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

export function lastText(c: CarCustomer, now: number): string {
  if (!c.trips) return 'ยังไม่เคยเช่า'
  return c.last_at && Date.parse(c.last_at) > now ? `จองรับรถ ${formatThaiDate(c.last_at)}` : `ล่าสุด ${formatThaiDate(c.last_at)}`
}

function CustomerList({ today, now, onAdd }: { today: string; now: number; onAdd(q: string): void }) {
  const [input, setInput] = useState('')
  const [q, setQ] = useState('')
  const [ready, setReady] = useState(false)
  const [rows, setRows] = useState<CarCustomer[]>([])
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState<'first' | 'more' | null>('first')
  const [error, setError] = useState('')
  const seq = useRef(0)
  const skip = useRef(0)

  useEffect(() => {
    try { const old = sessionStorage.getItem(STORE_KEY); if (old) { setInput(old); setQ(searchTerm(old)) } } catch { /* อ่านไม่ได้ = เริ่มจากทั้งหมด */ }
    setReady(true)
  }, [])
  useEffect(() => { if (ready) try { sessionStorage.setItem(STORE_KEY, input) } catch { /* ไม่จำก็ใช้งานได้ */ } }, [ready, input])
  useEffect(() => { const t = setTimeout(() => setQ(searchTerm(input)), 350); return () => clearTimeout(t) }, [input])

  const load = useCallback(async (reset: boolean) => {
    const me = ++seq.current   // คำตอบที่มาช้ากว่าคำขอใหม่ = ทิ้ง
    setLoading(reset ? 'first' : 'more')
    setError('')
    const from = reset ? 0 : skip.current
    const res = await carRpc<{ rows: CarCustomer[]; more: boolean }>('car_customers', { p_q: q, p_skip: from })
    if (me !== seq.current) return
    setLoading(null)
    if (!res.ok) { if (reset) setRows([]); setError(res.error); return }
    const page = res.data
    skip.current = from + page.rows.length
    setMore(page.more)
    setRows(prev => (reset ? page.rows : [...prev, ...page.rows.filter(r => !prev.some(o => o.id === r.id))]))
  }, [q])
  useEffect(() => { if (ready) void load(true) }, [ready, load])

  return (
    <div className="space-y-4">
      <section className="card p-4 sm:p-5" aria-label="ค้นหาลูกค้า">
        <form role="search" className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); setQ(searchTerm(input)) }}>
          <div className="input-icon min-w-0 flex-1">
            <Search {...ICON_SM} />
            <input type="search" className="input pl-11 [&::-webkit-search-cancel-button]:hidden" placeholder="ชื่อ / เบอร์โทร / LINE / เลขบัตร" aria-label="ค้นหาลูกค้า" enterKeyHint="search" autoComplete="off" maxLength={60} value={input} onChange={e => setInput(e.target.value)} />
          </div>
          {input && <button type="button" onClick={() => { setInput(''); setQ('') }} className="btn-icon shrink-0" aria-label="ล้างคำค้นหา"><X {...ICON_SM} /></button>}
        </form>
      </section>

      <section className="card overflow-hidden" aria-busy={loading !== null} aria-label="รายชื่อลูกค้า">
        <div className="card-header">
          <h2 className="section-title"><Contact {...ICON} />{q ? 'ผลการค้นหา' : 'ลูกค้าทั้งหมด'}</h2>
          {loading !== 'first' && !error && <span className="chip tabular-nums">{rows.length.toLocaleString('en-US')}{more ? '+' : ''} คน</span>}
        </div>
        {loading === 'first' ? (
          <div className="space-y-3 p-4 sm:p-5" role="status"><span className="sr-only">กำลังโหลดรายชื่อลูกค้า</span>{[0, 1, 2, 3, 4].map(i => <div key={i} className="skeleton h-14 rounded-lg" />)}</div>
        ) : rows.length === 0 && error ? (
          <div className="p-4 sm:p-5">
            <div role="alert" className="alert-err"><XCircle {...ICON_SM} /><div className="min-w-0 space-y-2"><p className="break-words">{error}</p><button type="button" onClick={() => void load(true)} className="btn-secondary px-4"><RefreshCw {...ICON_SM} />ลองใหม่</button></div></div>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <span className="icon-bubble icon-bubble-lg">{q ? <SearchX size={28} strokeWidth={1.75} aria-hidden="true" /> : <Contact size={28} strokeWidth={1.75} aria-hidden="true" />}</span>
            <p className="empty-state-title break-words">{q ? `ไม่พบลูกค้า "${input.trim()}"` : 'ยังไม่มีลูกค้า'}</p>
            <p className="text-sm text-gray-600">{q ? 'ลองพิมพ์แค่ชื่อเล่น นามสกุล หรือเลข 4 ตัวท้ายของเบอร์ ถ้าจะค้นจากทะเบียนรถ ใช้หน้าจอง/สัญญาเช่า' : 'เพิ่มลูกค้าไว้ก่อน หรือเพิ่มตอนทำใบเช่าก็ได้'}</p>
            <button type="button" className="btn-primary mt-2" onClick={() => onAdd(q ? input : '')}><UserPlus {...ICON_SM} />เพิ่มลูกค้า</button>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-gray-150 lg:hidden">
              {rows.map(c => (
                <li key={c.id}>
                  <Link href={`/cars/customers/${c.id}`} prefetch={false} className="flex min-h-[56px] items-center gap-3 px-4 py-3 transition-colors active:bg-gray-100 sm:px-5">
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-medium text-gray-900 break-words">{c.name}</span><CustomerBadges c={c} today={today} /></span>
                      <span className="block text-sm text-gray-600 tabular-nums break-words">{[c.phone, c.line && `LINE ${c.line}`].filter(Boolean).join(' · ') || '-'}</span>
                      {c.kind === 'company' && c.contact_name && <span className="block text-sm text-gray-600 break-words">ติดต่อ {c.contact_name}</span>}
                      <span className="block text-xs text-gray-600">{c.trips ? `${c.trips.toLocaleString('en-US')} ใบเช่า · ` : ''}{lastText(c, now)}</span>
                      {c.black && c.black_reason && <span className="block text-xs text-red-800 break-words">{c.black_reason}</span>}
                    </span>
                    <ChevronRight {...ICON_SM} className="shrink-0 text-gray-400" />
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden table-wrap lg:block">
              <table className="table-soft min-w-[680px]">
                <thead><tr><th>ชื่อ</th><th>เบอร์โทร</th><th>LINE</th><th className="text-right">ใบเช่า</th><th>เช่าล่าสุด</th></tr></thead>
                <tbody>
                  {rows.map(c => (
                    <tr key={c.id}>
                      <td className="min-w-[220px]">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><Link href={`/cars/customers/${c.id}`} prefetch={false} className="font-medium text-gray-900 underline-offset-4 break-words [@media(hover:hover)]:hover:underline">{c.name}</Link><CustomerBadges c={c} today={today} /></span>
                        {c.kind === 'company' && c.contact_name && <span className="block text-xs text-gray-600">ติดต่อ {c.contact_name}</span>}
                        {c.black && c.black_reason && <span className="block text-xs text-red-800 break-words">{c.black_reason}</span>}
                      </td>
                      <td className="whitespace-nowrap tabular-nums">{c.phone || '-'}</td>
                      <td className="break-all">{c.line || '-'}</td>
                      <td className="text-right tabular-nums">{(c.trips ?? 0).toLocaleString('en-US')}</td>
                      <td className="whitespace-nowrap text-gray-700">{lastText(c, now)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {error && <div className="p-4"><DialogMessage tone="err" text={error} /></div>}
            {more && (
              <div className="border-t border-gray-150 p-3 text-center">
                <button type="button" className="btn-secondary" disabled={loading !== null} onClick={() => void load(false)}>{loading === 'more' && <Loader2 {...ICON_SM} className="animate-spin" />}โหลดเพิ่ม</button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
