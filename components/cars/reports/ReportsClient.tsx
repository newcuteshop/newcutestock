'use client'
// รายงานร้านเช่ารถ (ผู้จัดการ): รายได้ ค่าใช้จ่าย กำไร การใช้รถ ลูกค้า ภาษี — นับตามวันที่เงินเข้า-ออกจริง
import { useMemo, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import clsx from 'clsx'
import { BarChart3, Car as CarIcon, Coins, FileSpreadsheet, Gauge, Info, Loader2, Megaphone, PiggyBank, ReceiptText, RefreshCw, Users } from 'lucide-react'
import CarExportButton, { type Col } from '@/components/cars/kit/CarExportButton'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import StatCard from '@/components/cars/kit/StatCard'
import MoneyExports from '@/components/cars/money/MoneyExports'
import RangeBar, { rangeText } from '@/components/cars/money/RangeBar'
import { effectOf, parseMoney, rangeFromQuery } from '@/components/cars/money/moneySum'
import { useRangeData, useToday, type RangeFirst } from '@/components/cars/money/useRangeData'
import CountUp from '@/components/motion/CountUp'
import GrowBar from '@/components/motion/GrowBar'
import InView from '@/components/motion/InView'
import { ICON, ICON_SM } from '@/components/theme/icons'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { vatOn, vatParts, type CarBoot } from '@/lib/cars'
import { carRpc, type CarResult } from '@/lib/carsRpc'
import { baht, daysBetweenKeys } from '@/lib/format'
import { round2, sumBy } from '@/lib/money'
import VideoStorage from './VideoStorage'
import { VAT_LIMIT, buildReport, fileSize, parseCarReport, vatWarning, type CarRow, type MonthRow, type ReportData } from './reportSum'

const CarBarChart = dynamic(() => import('@/components/cars/kit/CarBarChart'), { ssr: false, loading: () => <div className="skeleton h-full rounded-lg" /> })

async function getReport(from: string, to: string): Promise<CarResult<ReportData>> {
  const p = { p_from: from, p_to: to }
  const [report, money] = await Promise.all([carRpc('car_report', p), carRpc('car_money', p)])
  if (!report.ok) return report
  if (!money.ok) return money
  return { ok: true, data: { report: parseCarReport(report.data), money: parseMoney(money.data) } }
}

const MONTH_COLS: readonly Col<MonthRow>[] = [
  { header: 'เดือน', cell: m => m.title },
  { header: 'รายได้', cell: m => m.income },
  { header: 'ค่าใช้จ่าย', cell: m => m.expense },
  { header: 'กำไร', cell: m => round2(m.income - m.expense) },
  { header: 'ถูกหัก ณ ที่จ่าย (รวมอยู่ในรายได้)', cell: m => m.wht },
]
const count = (n: number) => n.toLocaleString('en-US')
const percent = (n: number | null) => (n === null ? '–' : `${n.toFixed(0)}%`)
const share = (n: number, all: number) => (all > 0 ? (n / all) * 100 : 0)
const signed = (n: number) => (n < 0 ? 'text-red-700' : 'text-gray-900')

export default function ReportsClient({ boot, first }: { boot: CarBoot; first: RangeFirst<ReportData> }) {
  const today = useToday(boot.today)
  const { want, view, loading, error, load } = useRangeData(getReport, first, q => rangeFromQuery(q, first))
  const [toast, setToast] = useToast()
  const go = (from: string, to: string) => void load(from, to)
  const r = useMemo(() => view && buildReport(view.data, boot.cars, view.from, view.to, view.at), [view, boot.cars])
  const vat = r && vatWarning(r.income, boot.settings.vat)

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header"><div className="min-w-0"><h1 className="page-title">รายงาน</h1><p className="page-subtitle">รายได้ ค่าใช้จ่าย กำไร และการใช้รถ</p></div></div>
      <RangeBar from={want.from} to={want.to} today={today} loading={loading} onPick={go} />

      {error && (
        <div className="space-y-2">
          <DialogMessage tone="err" text={view ? `${error}\nตัวเลขด้านล่างเป็นของ ${rangeText(view.from, view.to)}` : error} />
          <button type="button" className="btn-secondary" onClick={() => go(want.from, want.to)}><RefreshCw {...ICON_SM} />ลองอีกครั้ง</button>
        </div>
      )}
      {!view && loading && <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-gray-600"><Loader2 {...ICON} className="animate-spin" />กำลังโหลดรายงาน...</p>}

      {view && r && (
        <div aria-busy={loading} className={clsx('space-y-4 sm:space-y-6', loading && 'opacity-60')}>
          <div className="text-sm text-gray-600">
            <p className="font-semibold text-gray-900">{rangeText(view.from, view.to)} <span className="font-normal text-gray-600">({count(daysBetweenKeys(view.from, view.to) + 1)} วัน)</span></p>
            <p>ทุกยอดนับตามวันที่เงินเข้า-ออกจริง (เกณฑ์เงินสด) ไม่ใช่วันที่เช่ารถ และไม่นับเงินประกันเป็นรายได้</p>
          </div>
          {vat && <DialogMessage tone={vat === 'over' ? 'err' : 'warn'} text={`รายได้ช่วงนี้ ${baht(r.income)} ${vat === 'over' ? 'เกิน' : 'ใกล้ถึง'} 1.8 ล้านบาทต่อปี ${vat === 'over' ? 'ต้องจดทะเบียน VAT ภายใน 30 วันนับจากวันที่รายได้เกิน คุยกับนักบัญชีทันที' : `เหลืออีก ${baht(VAT_LIMIT - r.income)} จะต้องจดทะเบียน VAT คุยกับนักบัญชีไว้ก่อน`}\nนับเฉพาะรายได้ในระบบนี้ ถ้ามีรายได้ขายของ/บริการทางอื่นด้วยต้องนับรวมกัน`} />}

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:gap-6">
            <StatCard hot label="รายได้" value={baht(r.income)} sub={boot.settings.vat ? 'รวม VAT แล้ว' : 'ไม่รวมเงินประกัน'} icon={Coins} tone={r.income < 0 ? 'neg' : undefined} />
            <StatCard label="ค่าใช้จ่าย" value={baht(r.expense)} icon={ReceiptText} />
            <StatCard label="กำไร" value={baht(r.profit)} sub={r.income > 0 ? `${((r.profit / r.income) * 100).toFixed(0)}% ของรายได้` : undefined} icon={PiggyBank} tone={r.profit < 0 ? 'neg' : undefined} />
            <StatCard label="รถถูกเช่า" value={percent(r.usedPct)} sub={`ของเวลาทั้งช่วง · ${count(r.trips)} เที่ยว`} icon={Gauge} />
          </div>

          <Box title="รายได้เทียบค่าใช้จ่ายรายเดือน" icon={<BarChart3 {...ICON} />}><Months rows={r.months} income={r.income} expense={r.expense} /></Box>
          <Box title="แยกตามรถ" icon={<CarIcon {...ICON} />}><Cars rows={r.cars} shared={r.shared} /></Box>

          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
            <Box title="ค่าใช้จ่ายแยกประเภท" icon={<ReceiptText {...ICON} />}>
              <Shares empty="ยังไม่มีค่าใช้จ่ายในช่วงนี้ ลงได้ที่เมนูการเงิน" rows={r.cats.map(c => ({ key: c.cat, label: c.label, value: baht(c.amount), pct: share(c.amount, r.expense) }))} />
            </Box>
            <Box title="ลูกค้าที่จ่ายมากที่สุด" icon={<Users {...ICON} />}>
              <Shares empty="ยังไม่มีลูกค้าจ่ายเงินในช่วงนี้" rows={r.customers.map(c => ({ key: c.customer_id, label: c.name, href: `/cars/customers/${c.customer_id}`, sub: `${count(c.trips)} ใบเช่า`, value: baht(c.amount), pct: share(c.amount, r.income) }))} />
            </Box>
            <Box title="ลูกค้ารู้จักร้านจาก" icon={<Megaphone {...ICON} />}>
              <Shares empty="ยังไม่มีการเช่าในช่วงนี้" rows={r.sources.map(s => ({ key: s.label, label: s.label, value: `${count(s.trips)} เที่ยว`, pct: share(s.trips, r.sourceTrips) }))} />
              <p className="field-hint">นับใบเช่าที่เริ่มเช่าในช่วงนี้ ไม่รวมใบที่ยกเลิก</p>
            </Box>
            <Box title="ภาษี เงินประกัน และพื้นที่เก็บไฟล์" icon={<Info {...ICON} />}>
              <dl className="divide-y divide-gray-150">
                <Fact label="ลูกค้าบริษัทหัก ณ ที่จ่าย" sub="ช่วงที่เลือก รวมอยู่ในรายได้แล้ว ใช้ใบ 50 ทวิ หักภาษีปลายปี" value={baht(r.wht)} />
                {boot.settings.vat && <Fact label="VAT ที่อยู่ในรายได้" sub="คิดจากยอด 7% รวมใน ให้นักบัญชีตรวจอีกครั้ง" value={baht(vatParts(sumBy(view.data.money.payments.filter(p => !p.void_at && vatOn(boot.settings, p.paid_on)), p => effectOf(p).income)).vat)} />}
                <Fact label="เงินประกันที่ถืออยู่ตอนนี้" sub="ทุกใบเช่า เป็นเงินของลูกค้า ไม่ใช่รายได้" value={baht(view.data.report.held_now)} />
                <Fact label="พื้นที่เก็บรูปและวิดีโอ" sub="รูปรถ บัตร สลิป รูปและวิดีโอรับ-คืนรถทั้งหมด" value={fileSize(view.data.report.files)} />
              </dl>
              <VideoStorage />
            </Box>
          </div>

          <Box title="ไฟล์ให้นักบัญชี" icon={<FileSpreadsheet {...ICON} />}>
            <p className="mb-3 text-sm text-gray-700">ช่วง {rangeText(view.from, view.to)} เปิดด้วย Excel ได้ รวมช่อง &quot;นับเป็นรายได้&quot; แล้วต้องได้ {baht(r.income)} เท่ากับหน้านี้</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <CarExportButton label="สรุปรายเดือน (Excel)" filename={`car-months-${view.from}-${view.to}.csv`} cols={MONTH_COLS} disabled={loading} load={() => r.months} onResult={setToast} />
              <MoneyExports from={view.from} to={view.to} cars={boot.cars} income={r.income} expense={r.expense} disabled={loading} onResult={setToast} onStale={() => go(view.from, view.to)} />
            </div>
          </Box>
        </div>
      )}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function Box({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="card min-w-0 p-4 sm:p-5" aria-label={title}><h2 className="section-title mb-3">{icon}{title}</h2>{children}</section>
}
function Fact({ label, sub, value }: { label: string; sub: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <dt className="min-w-0 text-sm text-gray-900">{label}<span className="block text-xs text-gray-600">{sub}</span></dt>
      <dd className="money shrink-0 whitespace-nowrap font-semibold text-gray-900"><CountUp text={value} /></dd>
    </div>
  )
}

function Shares({ rows, empty }: { rows: { key: string; label: string; href?: string; sub?: string; value: string; pct: number }[]; empty: string }) {
  if (rows.length === 0) return <p className="py-2 text-sm text-gray-600">{empty}</p>
  return (
    <InView as="ul" className="space-y-3">
      {rows.map((x, i) => (
        <li key={x.key} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words text-gray-800">{x.href ? <Link href={x.href} prefetch={false} className="-my-2 inline-block py-2 font-medium text-brand-700 hover:underline">{x.label}</Link> : x.label}{x.sub && <span className="ml-1.5 whitespace-nowrap text-xs text-gray-600">{x.sub}</span>}</span>
            <span className="shrink-0 whitespace-nowrap"><CountUp className="money font-semibold text-gray-900" text={x.value} /><span className="ml-1.5 text-xs tabular-nums text-gray-600">{percent(x.pct)}</span></span>
          </div>
          <GrowBar index={i} pct={x.pct} />
        </li>
      ))}
    </InView>
  )
}

function Months({ rows, income, expense }: { rows: readonly MonthRow[]; income: number; expense: number }) {
  if (rows.every(m => m.income === 0 && m.expense === 0)) {
    return <div className="empty-state"><span className="icon-bubble icon-bubble-lg"><BarChart3 size={28} strokeWidth={1.75} aria-hidden="true" /></span><p className="empty-state-title">ยังไม่มีเงินเข้า-ออกในช่วงนี้</p><p className="text-sm text-gray-600">ลองเลือกช่วงที่ยาวขึ้น เช่น ปีนี้</p></div>
  }
  // เดือนเดียว: กราฟแท่ง 2 แท่งไม่บอกอะไรเพิ่ม ใช้แถบเทียบกันแทน
  if (rows.length === 1) {
    const top = Math.max(income, expense, 1)
    return (
      <InView as="ul" className="space-y-3">
        {([['รายได้', income, 'bg-brand-400'], ['ค่าใช้จ่าย', expense, 'bg-gray-350']] as const).map(([label, n, bar], i) => (
          <li key={label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-gray-800">{label}</span><CountUp className={clsx('money whitespace-nowrap font-semibold', signed(n))} text={baht(n)} /></div>
            <GrowBar index={i} trackClass="h-4 bg-gray-150" barClass={bar} pct={(n / top) * 100} />
          </li>
        ))}
      </InView>
    )
  }
  return (
    <>
      <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-700">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-sm bg-brand-400" />รายได้</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-sm bg-gray-350" />ค่าใช้จ่าย</span>
      </p>
      <div className="relative h-56 sm:h-72"><CarBarChart data={rows} ariaLabel={`กราฟรายได้เทียบค่าใช้จ่าย ${rows.length} เดือน รายได้รวม ${baht(income)} ค่าใช้จ่ายรวม ${baht(expense)}`} /></div>
      <ul className="mt-4 divide-y divide-gray-150 border-t border-gray-150 sm:hidden">
        {[...rows].reverse().map(m => (
          <li key={m.key} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="min-w-0"><span className="block text-gray-900">{m.title}</span><span className="block text-xs tabular-nums text-gray-600">รับ {baht(m.income)} · จ่าย {baht(m.expense)}</span></span>
            <span className={clsx('money shrink-0 whitespace-nowrap text-right font-semibold', signed(m.income - m.expense))}><span className="block text-xs font-normal text-gray-600">กำไร</span>{baht(round2(m.income - m.expense))}</span>
          </li>
        ))}
      </ul>
      <div className="table-wrap mt-4 hidden sm:block">
        <table className="table-soft min-w-[440px]">
          <thead><tr><th>เดือน</th><th className="text-right">รายได้</th><th className="text-right">ค่าใช้จ่าย</th><th className="text-right">กำไร</th></tr></thead>
          <tbody>
            {[...rows].reverse().map(m => (
              <tr key={m.key}>
                <td className="whitespace-nowrap">{m.title}</td>
                <td className="whitespace-nowrap text-right tabular-nums">{baht(m.income)}</td>
                <td className="whitespace-nowrap text-right tabular-nums">{baht(m.expense)}</td>
                <td className={clsx('money whitespace-nowrap text-right font-semibold', signed(m.income - m.expense))}>{baht(round2(m.income - m.expense))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Cars({ rows, shared }: { rows: readonly CarRow[]; shared: number }) {
  if (rows.length === 0 && shared === 0) return <p className="py-2 text-sm text-gray-600">ยังไม่มีรถในระบบ เพิ่มได้ที่เมนูรถ</p>
  return (
    <>
      <InView as="ul" className="divide-y divide-gray-150">
        {rows.map((c, i) => (
          <li key={c.id} className="py-3 first:pt-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words font-medium text-gray-900">{c.title === 'รถที่ลบแล้ว' ? c.title : <Link href={`/cars/fleet/${c.id}`} prefetch={false} className="-my-2 inline-block py-2 font-medium text-brand-700 hover:underline">{c.title}</Link>}</span>
              <span className="shrink-0 whitespace-nowrap text-sm text-gray-700">{c.pct === null ? 'ไม่คิด %' : <>ถูกเช่า <b className="text-gray-900"><CountUp text={percent(c.pct)} /></b> ของเวลา</>}</span>
            </div>
            <div className="mt-2"><GrowBar index={i} pct={c.pct ?? 0} /></div>
            <dl className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-2 text-sm sm:grid-cols-5">
              {([['เที่ยว', count(c.trips)], ['จำนวนวัน', count(c.days)], ['รายได้', baht(c.income)], ['ค่าใช้จ่าย', baht(c.expense)], ['กำไร', baht(round2(c.income - c.expense))]] as const).map(([k, v]) => (
                <div key={k} className="min-w-0"><dt className="text-xs text-gray-600">{k}</dt><dd className={clsx('money whitespace-nowrap font-semibold', v.startsWith('-') ? 'text-red-700' : 'text-gray-900')}>{v}</dd></div>
              ))}
            </dl>
          </li>
        ))}
        {shared > 0 && <li className="flex items-baseline justify-between gap-3 py-3 text-sm"><span className="text-gray-800">ค่าใช้จ่ายส่วนกลางของร้าน <span className="text-xs text-gray-600">(ไม่ระบุคัน)</span></span><span className="money whitespace-nowrap font-semibold text-gray-900">{baht(shared)}</span></li>}
      </InView>
      <p className="field-hint">ถูกเช่ากี่ % = ชั่วโมงที่รถอยู่กับลูกค้า เทียบกับชั่วโมงทั้งหมดของช่วงจนถึงตอนนี้ รถที่เพิ่งเพิ่มในระบบเริ่มนับจากวันที่เพิ่ม รถที่เลิกใช้แล้วไม่คิด %</p>
    </>
  )
}
