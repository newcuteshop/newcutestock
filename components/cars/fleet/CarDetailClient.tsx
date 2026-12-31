'use client'
// หน้ารถ 1 คัน: รูป ข้อมูล ราคา เอกสาร ใบเช่า ค่าใช้จ่าย ช่วงงดให้เช่า ประวัติแก้ไข และกำไรต่อคัน (ผู้จัดการ)
// ข้อมูลมาจากเซิร์ฟเวอร์ทั้งหน้า บันทึกอะไรแล้ว router.refresh() → ตัวเลขบนเมนูและทุกส่วนตรงกันเสมอ
import { useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { Banknote, CalendarDays, CalendarOff, CalendarPlus, FileText, History, Image as ImageIcon, Info, KeyRound, Megaphone, Pencil, Plus, Receipt, Satellite, TrendingUp, Wallet } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { baht, formatThaiDate, formatThaiDateTime } from '@/lib/format'
import {
  CAR_EXPENSE_LABEL, CAR_FUEL_LABEL, CAR_GEAR_LABEL, carName, carWhen, rateLabel,
  vatOn, type Car, type CarBlock, type CarBoot, type CarExpense, type CarExpenseCat, type CarLog, type RentalRow,
} from '@/lib/cars'
import { carFileUrls } from '@/lib/carsFiles'
import { coverPath, sampleNote } from '@/lib/carModelPhotos'
import { carPublicUrl } from '@/lib/carsServer'
import GrowBar from '@/components/motion/GrowBar'
import BlockDialog from '@/components/cars/calendar/BlockDialog'
import ExpenseDialog from '@/components/cars/money/ExpenseDialog'
import { PhotoViewer } from '@/components/cars/kit/Photos'
import StatCard from '@/components/cars/kit/StatCard'
import { RentalCard } from '@/components/cars/kit/ui'
import { useNow } from '@/components/rental/calendar/useNow'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import TabBar, { tabPanelProps } from '@/components/wedding/settings/TabBar'
import CarCover from './CarCover'
import CarGps from './CarGps'
import RenewDialog from './RenewDialog'
import { AHEAD_DAYS, NOW_TONE, PAPER_COST, PAPER_LABEL, carNow, carPapers, carProfit, logView, splitFeatures, type CarCalendar, type PaperKind } from './fleetModel'

const PosterDialog = dynamic(() => import('./PosterDialog'), { ssr: false })
export interface CarHistory { rows: RentalRow[]; expenses: CarExpense[]; logs: CarLog[] }
type Tab = 'rent' | 'expense' | 'block' | 'log'
type Open = { what: 'poster' } | { what: 'expense'; cat?: CarExpenseCat } | { what: 'renew'; kind: PaperKind } | { what: 'block'; block: CarBlock | null } | null
const PAGE = 12

export default function CarDetailClient({ boot, car, history, cal }: { boot: CarBoot; car: Car; history: CarHistory; cal: CarCalendar }) {
  const router = useRouter()
  const now = useNow(60000) ?? Date.parse(boot.now)
  const [tab, setTab] = useState<Tab>('rent')
  const [open, setOpen] = useState<Open>(null)
  const [shown, setShown] = useState(PAGE)
  const [toast, setToast] = useToast()
  const { manager, settings, today } = boot
  const status = carNow(car, cal, now), blocks = cal.blocks.filter(b => b.car_id === car.id)
  const close = () => setOpen(null)
  const done = (text: string, next: Open = null) => { setOpen(next); setToast({ ok: true, text }); router.refresh() }
  const more = (total: number) => total > shown && <button type="button" className="btn-secondary mt-3 w-full" onClick={() => setShown(n => n + PAGE * 2)}>ดูเพิ่มอีก {(total - shown).toLocaleString('en-US')} รายการ</button>
  const pickTab = (t: Tab) => { setTab(t); setShown(PAGE) }

  return (
    <div className="space-y-4 sm:space-y-6">
      <section className="card flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between" aria-label="สถานะตอนนี้">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm text-gray-700"><span className={status.late ? 'badge-out' : NOW_TONE[status.key]}>{status.label}</span>{status.detail && <span className={clsx(status.late && 'font-medium text-red-700')}>{status.detail}</span>}</p>
          {status.next && <p className="mt-1 text-sm text-gray-600">{status.next}</p>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {car.status !== 'off' && <Link href={`/cars/rentals/new?car=${car.id}`} className="btn-primary px-3"><CalendarPlus {...ICON_SM} />จองคันนี้</Link>}
          <button type="button" className="btn-soft px-3" onClick={() => setOpen({ what: 'poster' })}><Megaphone {...ICON_SM} />รูปโฆษณา</button>
          {car.status !== 'off' && <button type="button" className="btn-secondary px-3" onClick={() => setOpen({ what: 'block', block: null })}><CalendarOff {...ICON_SM} />งดให้เช่า</button>}
          {car.status !== 'off' && <Link href={`/cars/calendar?car=${car.id}`} className="btn-secondary px-3"><CalendarDays {...ICON_SM} />ปฏิทิน</Link>}
        </div>
      </section>

      {manager && <Profit car={car} history={history} />}

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Gallery car={car} manager={manager} />
          <Facts car={car} />
        </div>
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Box title="ราคาเช่าต่อวัน" icon={<Banknote {...ICON_SM} />}>
            {car.rates.length === 0 ? <p className="text-sm text-amber-800">ยังไม่ได้ตั้งราคา{manager ? ' กดแก้ข้อมูลเพื่อใส่ราคา' : ' แจ้งผู้จัดการให้ใส่ราคา'}</p> : (
              <table className="w-full text-sm"><tbody>
                {car.rates.map((r, i) => <tr key={r.min} className="border-b border-gray-150 last:border-0"><th scope="row" className="py-2.5 text-left font-normal text-gray-700">{rateLabel(car.rates, i)}</th><td className="money py-2.5 text-right text-base text-gray-900">{baht(r.price)}</td></tr>)}
              </tbody></table>
            )}
            {vatOn(settings, today) && car.rates.length > 0 && <p className="mt-1 text-xs text-gray-500">ราคารวม VAT แล้ว</p>}
          </Box>
          <Box title="GPS ของรถ" icon={<Satellite {...ICON_SM} />}><CarGps key={car.id} car={car} manager={manager} /></Box>
          <Box title="เอกสารและเช็กระยะ" icon={<FileText {...ICON_SM} />}>
            <ul className="-my-2 divide-y divide-gray-150">
              {carPapers(car, today).map(p => (
                <li key={p.kind} className="flex min-h-[56px] items-center justify-between gap-2 py-2">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-gray-900">{PAPER_LABEL[p.kind]}</p>
                    <p className="text-gray-600">{p.when}</p>
                    {p.left && <p className={clsx('font-medium', p.tone === 'late' ? 'text-red-700' : p.tone === 'warn' ? 'text-amber-800' : 'text-gray-600')}>{p.left}</p>}
                  </div>
                  {manager && <button type="button" className={clsx('shrink-0', p.tone === 'late' || p.tone === 'warn' ? 'btn-soft' : 'btn-ghost')} onClick={() => setOpen({ what: 'renew', kind: p.kind })} aria-label={`${p.tone === 'none' ? 'ใส่กำหนด' : 'ต่ออายุ'} ${PAPER_LABEL[p.kind]}`}>{p.tone === 'none' ? 'ใส่กำหนด' : p.kind === 'service' ? 'เช็กแล้ว' : 'ต่ออายุ'}</button>}
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-gray-150 pt-3 text-sm text-gray-700">{[car.ins_company, car.ins_class && `ชั้น ${car.ins_class.replace(/^ชั้น\s*/, '')}`, car.ins_policy && `กรมธรรม์ ${car.ins_policy}`].filter(Boolean).join(' · ') || 'ยังไม่ได้ใส่บริษัทประกันและเลขกรมธรรม์'}</p>
            <p className="mt-2 text-xs text-gray-600">รถให้เช่าต้องจดทะเบียน รย.11 และประกันต้องระบุว่าใช้ให้เช่าได้</p>
          </Box>
        </div>
      </div>

      <section className="space-y-4">
        <TabBar<Tab> idPrefix="fleet" label="ข้อมูลของรถคันนี้" value={tab} onChange={pickTab} tabs={[
          { key: 'rent', label: 'ใบเช่า', icon: KeyRound, count: history.rows.length },
          { key: 'expense', label: 'ค่าใช้จ่าย', icon: Receipt, count: manager ? history.expenses.length : null },
          { key: 'block', label: 'งดให้เช่า', icon: CalendarOff, count: blocks.length },
          ...(manager ? [{ key: 'log' as const, label: 'ประวัติแก้ไข', icon: History }] : []),
        ]} />
        <div {...tabPanelProps('fleet', tab)}>
          {tab === 'rent' && (history.rows.length === 0
            ? <Empty title="ยังไม่เคยให้เช่า" text="ใบจองและสัญญาของรถคันนี้จะขึ้นที่นี่" />
            : <><div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">{history.rows.slice(0, shown).map(r => <RentalCard key={r.id} row={r} car={car} now={now} />)}</div>{more(history.rows.length)}</>)}

          {tab === 'expense' && (
            <div className="card">
              <div className="card-header"><h2 className="section-title min-w-0">ค่าใช้จ่ายของรถคันนี้</h2><button type="button" className="btn-secondary shrink-0 px-3" onClick={() => setOpen({ what: 'expense' })}><Plus {...ICON_SM} />ลงค่าใช้จ่าย</button></div>
              {!manager ? <p className="p-4 text-sm text-gray-600 sm:p-5">ลงค่าใช้จ่ายได้ที่นี่ ยอดรวมของรถแต่ละคันผู้จัดการเป็นคนดู</p>
                : history.expenses.length === 0 ? <Empty title="ยังไม่มีค่าใช้จ่าย" text="ล้างรถ ชาร์จไฟ ซ่อม ประกัน ลงไว้แล้วจะเห็นกำไรจริงของรถคันนี้" plain />
                : <div className="p-4 pt-0 sm:p-5 sm:pt-0"><ul className="divide-y divide-gray-150">{history.expenses.slice(0, shown).map(e => <ExpenseRow key={e.id} e={e} />)}</ul>{more(history.expenses.length)}</div>}
            </div>
          )}

          {tab === 'block' && (
            <div className="card">
              <div className="card-header"><h2 className="section-title min-w-0">ช่วงที่งดให้เช่า</h2>{car.status !== 'off' && <button type="button" className="btn-secondary shrink-0 px-3" onClick={() => setOpen({ what: 'block', block: null })}><Plus {...ICON_SM} />เพิ่มช่วง</button>}</div>
              {blocks.length === 0 ? <Empty title="ไม่มีช่วงงดให้เช่า" text={car.status === 'off' ? 'รถคันนี้เลิกใช้แล้ว จองไม่ได้อยู่แล้ว' : 'รถเข้าศูนย์หรือใช้เอง ให้เพิ่มช่วงไว้ จะได้ไม่มีคนจองทับ'} plain /> : (
                <ul className="divide-y divide-gray-150">
                  {blocks.map(b => (
                    <li key={b.id} className="flex items-center justify-between gap-3 p-4 sm:px-5">
                      <div className="min-w-0 text-sm"><p className="break-words font-medium text-gray-900">{b.reason || 'ไม่ได้ใส่เหตุผล'}</p><p className="text-gray-600">{carWhen(b.start_at)} ถึง {carWhen(b.end_at)}</p></div>
                      <button type="button" className="btn-ghost shrink-0 px-3" onClick={() => setOpen({ what: 'block', block: b })}><Pencil {...ICON_SM} />แก้</button>
                    </li>
                  ))}
                </ul>
              )}
              {car.status !== 'off' && <p className="border-t border-gray-150 px-4 py-3 text-xs text-gray-600 sm:px-5">แสดง {AHEAD_DAYS} วันข้างหน้า ช่วงที่ไกลกว่านี้ดูที่<Link href={`/cars/calendar?car=${car.id}`} className="link ml-1">ปฏิทิน</Link></p>}
            </div>
          )}

          {tab === 'log' && (history.logs.length === 0 ? <Empty title="ยังไม่มีประวัติ" text="แก้ข้อมูลรถครั้งไหน ใครแก้ จะขึ้นที่นี่" /> : (
            <ul className="card divide-y divide-gray-150">
              {history.logs.slice(0, shown).map(l => {
                const v = logView(l)
                return (
                  <li key={l.id} className="p-4 text-sm sm:px-5">
                    <p className="font-medium text-gray-900">{v.title}</p>
                    <p className="text-xs text-gray-500">{formatThaiDateTime(l.at)}{l.by_name && ` · ${l.by_name}`}</p>
                    {v.lines.length > 0 && <ul className="mt-1 space-y-0.5 text-gray-700">{v.lines.map(x => <li key={x} className="break-words">{x}</li>)}</ul>}
                  </li>
                )
              })}
              {history.logs.length > shown && <li className="p-4 pt-0 sm:px-5">{more(history.logs.length)}</li>}
            </ul>
          ))}
        </div>
      </section>

      {open?.what === 'poster' && <PosterDialog car={car} settings={settings} onClose={close} />}
      {open?.what === 'renew' && <RenewDialog car={car} kind={open.kind} today={today} onClose={close} onSaved={expense => done('บันทึกกำหนดใหม่แล้ว', expense ? { what: 'expense', cat: PAPER_COST[open.kind] } : null)} />}
      {open?.what === 'block' && <BlockDialog cars={boot.cars} carId={car.id} initial={open.block} onClose={close} onSaved={b => done(b ? 'บันทึกช่วงงดให้เช่าแล้ว' : 'ลบช่วงงดให้เช่าแล้ว')} />}
      {open?.what === 'expense' && <ExpenseDialog cars={boot.cars} carId={car.id} today={today} cat={open.cat} onClose={close} onSaved={() => done('ลงค่าใช้จ่ายแล้ว')} />}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function Box({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="card"><div className="card-header"><h2 className="section-title">{icon}{title}</h2></div><div className="p-4 sm:p-5">{children}</div></section>
}
function Empty({ title, text, plain }: { title: string; text: string; plain?: boolean }) {
  return <div className={clsx('empty-state', !plain && 'card')}><p className="empty-state-title">{title}</p><p>{text}</p></div>
}

function Gallery({ car, manager }: { car: Car; manager: boolean }) {
  const [at, setAt] = useState(0)
  const [view, setView] = useState(false)
  const path = car.photos[at] ?? car.photos[0]
  if (!path) {
    return (
      <section className="card overflow-hidden" aria-label="รูปรถ">
        <CarCover path={coverPath(car)} alt="" className={coverPath(car) ? 'aspect-[4/3] w-full' : 'aspect-[16/9] w-full'} iconSize={96} />
        <p className="p-4 text-sm text-gray-600">{sampleNote(car) ? `${sampleNote(car)} · ใส่รูปคันจริงแล้วจะขึ้นแทน` : 'ยังไม่มีรูปรถ'} {manager ? <Link href={`/cars/fleet/${car.id}/edit`} className="link">เพิ่มรูป</Link> : 'แจ้งผู้จัดการให้เพิ่มรูป'}</p>
      </section>
    )
  }
  return (
    <section className="card overflow-hidden" aria-label="รูปรถ">
      <button type="button" className="block w-full" onClick={() => setView(true)} aria-label="ดูรูปเต็มจอ"><CarCover path={path} alt={`${carName(car)} รูปที่ ${car.photos.indexOf(path) + 1}`} className="aspect-[4/3] w-full lg:aspect-[16/9]" iconSize={96} /></button>
      {car.photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto p-3 scrollbar-none">
          {car.photos.map((p, i) => <button key={p} type="button" aria-pressed={p === path} aria-label={`ดูรูปที่ ${i + 1}`} onClick={() => setAt(i)} className={clsx('h-16 w-[86px] shrink-0 overflow-hidden rounded-lg border-2', p === path ? 'border-brand-600' : 'border-gray-200')}><CarCover path={p} alt="" className="h-full w-full" iconSize={24} /></button>)}
        </div>
      )}
      {view && <PhotoViewer url={carPublicUrl(path)} alt={carName(car)} onClose={() => setView(false)} />}
    </section>
  )
}

function Facts({ car }: { car: Car }) {
  const features = splitFeatures(car.features)
  const rows: [string, string][] = [
    ['ปีรถ', car.year ? `${car.year} (พ.ศ. ${car.year + 543})` : ''], ['สี', car.color], ['พลังงาน', CAR_FUEL_LABEL[car.fuel]], ['เกียร์', CAR_GEAR_LABEL[car.gear]], ['ที่นั่ง', `${car.seats} ที่นั่ง`],
    ['ขนาดเครื่องยนต์/มอเตอร์', car.engine_size], ['เลขตัวถัง', car.vin], ['เลขเครื่องยนต์/มอเตอร์', car.engine_no], ['เลขไมล์', `${car.odo.toLocaleString('en-US')} กม.`],
    ['เงินประกัน', baht(car.deposit)], ['ระยะทาง', car.km_per_day ? `วันละ ${car.km_per_day.toLocaleString('en-US')} กม. เกินคิด กม. ละ ${baht(car.over_km_fee)}` : 'ไม่จำกัด'],
    ['คืนช้า', `ชั่วโมงละ ${baht(car.late_fee_hour)}`], ['ค่าเสียหายส่วนแรก', baht(car.deductible)],
    // ไม่มีคีย์ = พนักงาน → ไม่แสดงแถวเลย
    ...(car.owner_name === undefined ? [] : [['เจ้าของรถ', car.owner_name], ['วันที่ซื้อ', car.buy_day ? formatThaiDate(car.buy_day) : '']] as [string, string][]),
  ]
  return (
    <Box title="ข้อมูลรถ" icon={<Info {...ICON_SM} />}>
      {features.length > 0 && <ul className="mb-4 flex flex-wrap gap-2">{features.map(f => <li key={f} className="rounded-full border border-brand-300 bg-brand-50 px-3 py-1 text-sm text-gray-900">{f}</li>)}</ul>}
      <dl className="grid gap-x-6 sm:grid-cols-2">
        {rows.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-3 border-b border-gray-150 py-2.5 text-sm"><dt className="shrink-0 text-gray-600">{k}</dt><dd className={clsx('min-w-0 break-words text-right', v ? 'font-medium text-gray-900' : 'text-gray-500')}>{v || 'ยังไม่ได้ใส่'}</dd></div>)}
      </dl>
      {car.note && <p className="mt-4 whitespace-pre-line break-words text-sm text-gray-700">{car.note}</p>}
    </Box>
  )
}

function Profit({ car, history }: { car: Car; history: CarHistory }) {
  const p = carProfit(car, history.rows, history.expenses), buy = car.buy_price ?? 0
  return (
    <section className="space-y-3 sm:space-y-4" aria-label="กำไรของรถคันนี้">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:gap-6">
        <StatCard label="กำไรสะสม" value={baht(p.profit)} sub="รายได้ลบค่าใช้จ่าย" icon={TrendingUp} hot tone={p.profit < 0 ? 'neg' : undefined} />
        <StatCard label="รายได้" value={baht(p.income)} sub="ไม่รวมเงินประกันที่ถืออยู่" icon={Banknote} />
        <StatCard label="ค่าใช้จ่าย" value={baht(p.expense)} sub="เฉพาะที่ลงไว้กับรถคันนี้" icon={Wallet} />
        <StatCard label="ให้เช่าแล้ว" value={`${p.days.toLocaleString('en-US')} วัน`} sub={`${p.trips.toLocaleString('en-US')} ครั้ง`} icon={KeyRound} />
      </div>
      <div className="card space-y-3 p-4 text-sm text-gray-700 sm:p-5">
        {p.payPct === null ? <p>ใส่ราคาซื้อรถในหน้าแก้ข้อมูล แล้วจะเห็นว่าคืนทุนไปเท่าไร</p> : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="font-semibold text-gray-900">คืนทุนแล้ว {p.payPct.toLocaleString('en-US', { maximumFractionDigits: 1 })}%</p>
              <p>{p.paidBack >= buy ? 'คุ้มราคาซื้อแล้ว' : `เหลืออีก ${baht(buy - p.paidBack)}`} จากราคาซื้อ {baht(buy)}</p>
            </div>
            <GrowBar pct={p.payPct} label="คืนทุนแล้ว" />
            <p className="text-xs text-gray-600">คิดจากรายได้ลบค่าใช้จ่าย ไม่หักค่างวด เพราะค่างวดคือการผ่อนราคาซื้ออยู่แล้ว</p>
          </>
        )}
        {!!car.month_cost && <p>ต้นทุนประจำเดือนละ {baht(car.month_cost)}{p.breakEvenDays !== null && ` ต้องให้เช่าประมาณ ${p.breakEvenDays.toLocaleString('en-US')} วันต่อเดือนถึงจะคุ้ม (คิดที่ราคาต่ำสุดของคันนี้)`}</p>}
        {(history.rows.length >= 500 || history.expenses.length >= 500) && <p className="text-xs text-amber-800">นับจาก 500 รายการล่าสุด ดูยอดเต็มได้ที่เมนูรายงาน</p>}
      </div>
    </section>
  )
}

function ExpenseRow({ e }: { e: CarExpense }) {
  const [bill, setBill] = useState<string | null>(null)
  return (
    <li className={clsx('flex items-center gap-3 py-3 text-sm', e.void_at && 'text-gray-500')}>
      <div className="min-w-0 flex-1">
        <p className={clsx('font-medium', e.void_at ? 'line-through' : 'text-gray-900')}>{CAR_EXPENSE_LABEL[e.cat] ?? e.cat}</p>
        <p className="break-words text-gray-600">{[formatThaiDate(e.day), e.vendor, e.note].filter(Boolean).join(' · ')}</p>
        {e.void_at && <p className="break-words">ยกเลิกแล้ว{e.void_reason && ` (${e.void_reason})`}</p>}
        {bill === '' && <p className="text-red-700" role="alert">เปิดรูปบิลไม่ได้ ลองกดอีกครั้ง</p>}
      </div>
      {e.slip && <button type="button" className="btn-icon btn-icon-plain shrink-0" aria-label={`ดูบิล ${CAR_EXPENSE_LABEL[e.cat] ?? ''} ${formatThaiDate(e.day)}`} onClick={() => { const s = e.slip ?? ''; void carFileUrls([s]).then(u => setBill(u[s] ?? '')) }}><ImageIcon {...ICON_SM} /></button>}
      <span className={clsx('money shrink-0', e.void_at && 'line-through')}>{baht(e.amount)}</span>
      {bill && <PhotoViewer url={bill} alt="รูปบิล" onClose={() => setBill(null)} />}
    </li>
  )
}
