'use client'
// ใบสั่งมาทางไปรษณีย์: ดูว่าวันเวลานั้นรถอยู่กับใคร (car_who) → ทำหนังสือแจ้งชื่อผู้ขับ / ลงค่าปรับในใบเช่า
import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CalendarDays, CarFront, ChevronRight, Clock, FileSignature, FileText, Info, Loader2, Receipt, Search, Users, type LucideIcon } from 'lucide-react'
import { carTitle, carWhen, fromBkkParts, type CarBoot, type CarCustomer, type CarDriver, type Rental, type RentalRow } from '@/lib/cars'
import { setPageUrl } from '@/components/cars/kit/useBackLayer'
import { carRpc } from '@/lib/carsRpc'
import { addDaysToKey, baht, daysBetweenKeys, formatThaiDate, formatThaiDayLong, isDayKey } from '@/lib/format'
import { parseMoneyInput } from '@/lib/money'
import { ICON, ICON_SM } from '@/components/theme/icons'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { ContactButtons, Field, StatusBadge } from '@/components/cars/kit/ui'
import type { ToastValue } from '@/components/wedding/settings/PageToast'
import { DateField, TimeField } from '@/components/wedding/booking-form/fields'

const CarDocDialog = lazy(() => import('@/components/cars/docs/CarDocDialog'))

/** 1 แถวของ car_who */
export type WhoRow = RentalRow & { customer: CarCustomer; drivers: CarDriver[] }
export interface TicketQuery { car: string; day: string; time: string }
type Task = 'notice' | 'contract' | 'fine'
const TELL_DAYS = 30

/** กำหนดแจ้งชื่อผู้ขับ: 30 วันนับจากวันที่ได้รับใบสั่ง */
export function noticeDeadline(received: string, today: string): { day: string; left: number } | null {
  if (!isDayKey(received)) return null
  const day = addDaysToKey(received, TELL_DAYS)
  return { day, left: daysBetweenKeys(today, day) }
}

export default function TicketTab({ boot, start, onToast }: { boot: CarBoot; start: TicketQuery; onToast(t: ToastValue): void }) {
  const uid = useId()
  const [q, setQ] = useState<TicketQuery>(() => ({ ...start, car: boot.cars.some(c => c.id === start.car) ? start.car : boot.cars[0]?.id ?? '' }))
  const [received, setReceived] = useState('')
  const [tried, setTried] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [found, setFound] = useState<{ q: TicketQuery; rows: WhoRow[] } | null>(null)
  const [opening, setOpening] = useState('')
  const [task, setTask] = useState<{ kind: Task; rental: Rental } | null>(null)
  const seq = useRef(0)

  const at = fromBkkParts(q.day, q.time)
  const dayErr = !isDayKey(q.day) ? 'ใส่วันที่ในใบสั่ง' : q.day > boot.today ? 'วันนี้ยังมาไม่ถึง' : null
  const timeErr = !dayErr && !at ? 'ใส่เวลาให้ครบทั้งชั่วโมงและนาที' : null
  const due = noticeDeadline(received, boot.today)
  const set = (p: Partial<TicketQuery>) => { seq.current++; setLoading(false); setQ(v => ({ ...v, ...p })); setFound(null); setError('') }

  async function search() {
    setTried(true)
    if (!at || dayErr || !q.car) return
    const me = ++seq.current
    setLoading(true)
    setError('')
    // จำไว้ในลิงก์: เปิดใบเช่าแล้วกดย้อนกลับ ผลค้นหายังอยู่
    setPageUrl(`/cars/customers?${new URLSearchParams({ tab: 'ticket', ...q })}`)
    const res = await carRpc<WhoRow[]>('car_who', { p_car: q.car, p_at: at })
    if (me !== seq.current) return
    setLoading(false)
    if (res.ok) setFound({ q, rows: res.data })
    else setError(res.error)
  }
  // เปิดจากลิงก์ที่มีครบทั้งรถ วัน เวลา → ค้นให้เลย
  useEffect(() => {
    if (start.car === q.car && at && !dayErr) void search()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function open(kind: Task, row: WhoRow) {
    if (opening) return
    setOpening(`${kind}${row.id}`)
    const res = await carRpc<Rental>('car_booking', { p_id: row.id })
    setOpening('')
    if (res.ok) setTask({ kind, rental: res.data })
    else onToast({ ok: false, text: res.error })
  }

  if (boot.cars.length === 0) {
    return (
      <section className="card">
        <div className="empty-state">
          <span className="icon-bubble icon-bubble-lg"><CarFront size={28} strokeWidth={1.75} aria-hidden="true" /></span>
          <p className="empty-state-title">ยังไม่มีรถในระบบ</p>
          <Link href="/cars/fleet" className="btn-soft mt-2">ไปหน้ารถ</Link>
        </div>
      </section>
    )
  }

  const car = boot.cars.find(c => c.id === found?.q.car)
  const taskCar = boot.cars.find(c => c.id === task?.rental.car_id)
  const icon = (k: Task, row: WhoRow, Icon: LucideIcon) =>
    opening === `${k}${row.id}` ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Icon {...ICON_SM} />

  return (
    <div className="grid items-start gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-4">
        <section className="card space-y-4 p-4 sm:p-5" aria-label="ค้นหาคนขับจากใบสั่ง">
          <p className="text-sm text-gray-700">ดูทะเบียน วัน และเวลาในใบสั่ง แล้วใส่ให้ตรง ระบบจะบอกว่าตอนนั้นรถอยู่กับใคร</p>
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Field label="รถ" className="col-span-2 lg:col-span-1">
              {p => <select {...p} className="input" value={q.car} disabled={loading} onChange={e => set({ car: e.target.value })}>{boot.cars.map(c => <option key={c.id} value={c.id}>{carTitle(c)}</option>)}</select>}
            </Field>
            <DateField id={`${uid}-d`} label="วันที่ทำผิด" max={boot.today} value={q.day} onChange={day => set({ day })} disabled={loading} error={tried ? dayErr : null} />
            <TimeField id={`${uid}-t`} label="เวลา" value={q.time} onChange={time => set({ time })} disabled={loading} error={tried ? timeErr : null} />
          </div>
          <button type="button" className="btn-primary w-full sm:w-auto px-6" disabled={loading} onClick={() => void search()}>
            {loading ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Search {...ICON_SM} />}{loading ? 'กำลังค้นหา...' : 'ดูว่าใครขับ'}
          </button>
          {error && <DialogMessage tone="err" text={error} />}
        </section>

        <div aria-live="polite" className="space-y-4">
          {found && found.rows.length === 0 && (
            <section className="card">
              <div className="empty-state">
                <span className="icon-bubble icon-bubble-lg"><CarFront size={28} strokeWidth={1.75} aria-hidden="true" /></span>
                <p className="empty-state-title">ตอนนั้นรถไม่ได้อยู่กับลูกค้า</p>
                <p className="text-sm text-gray-600">{carTitle(car)} {carWhen(fromBkkParts(found.q.day, found.q.time))} ไม่มีใบเช่าที่ส่งรถแล้ว รถน่าจะอยู่ที่ร้านหรือพนักงานขับ</p>
                <Link href={`/cars/calendar?month=${found.q.day.slice(0, 7)}&car=${found.q.car}`} className="btn-soft mt-2"><CalendarDays {...ICON_SM} />ดูปฏิทินรถเดือนนั้น</Link>
              </div>
            </section>
          )}
          {found && found.rows.length > 1 && <DialogMessage tone="warn" text={`เจอ ${found.rows.length} ใบเช่า รถเปลี่ยนมือในเวลาใกล้กัน ดูเวลาส่งและคืนให้ละเอียด`} />}
          {found?.rows.map(r => {
            const c = r.customer
            const lack = [!c.id_no && 'เลขบัตร', !c.address && 'ที่อยู่'].filter(Boolean).join(' และ')
            return (
              <section key={r.id} className="card overflow-hidden" aria-label={`ใบเช่า ${r.code}`}>
                <div className="card-header flex-wrap gap-y-1">
                  <h2 className="section-title min-w-0"><Users {...ICON} /><span className="min-w-0 break-words">{r.name}</span></h2>
                  <span className="flex items-center gap-2"><span className="text-xs text-gray-600">{r.code}</span><StatusBadge status={r.status} /></span>
                </div>
                <div className="space-y-4 p-4 sm:p-5">
                  <p className="flex items-start gap-2 text-sm text-gray-900"><Clock {...ICON_SM} className="mt-0.5 shrink-0 text-gray-500" /><span className="min-w-0">รับรถ {carWhen(r.out_at)}<br />{r.in_at ? `คืนรถ ${carWhen(r.in_at)}` : 'ยังไม่คืนรถ'}</span></p>
                  <div className="text-sm text-gray-900">
                    <p className="font-medium">คนขับในใบเช่า</p>
                    {r.drivers.length === 0
                      ? <p className="text-gray-600">{c.kind === 'company' ? 'ไม่ได้ใส่ชื่อคนขับไว้ ถามบริษัทว่าใครขับ' : 'ผู้เช่าขับเอง ไม่ได้เพิ่มคนขับคนอื่น'}</p>
                      : <ul className="mt-1 space-y-1">{r.drivers.map((d, i) => <li key={i} className="break-words">{d.name}{d.phone && ` โทร ${d.phone}`}{d.license_no && <span className="text-gray-600"> ใบขับขี่ {d.license_no}</span>}</li>)}</ul>}
                  </div>
                  <p className="text-sm text-gray-700">{r.contract_ok ? 'มีสัญญาที่เซ็นแล้ว ใช้แนบเป็นหลักฐานได้' : 'ยังไม่เคยเซ็น หรือมีการแก้ใบเช่าหลังเซ็น กดดูสัญญาเพื่อตรวจ'}</p>
                  <ContactButtons phone={r.phone} line={r.line} />
                  {lack && (
                    <div className="alert-warn"><AlertTriangle {...ICON_SM} /><p className="min-w-0 break-words">ยังไม่มี{lack}ของลูกค้า หนังสือแจ้งชื่อต้องใช้ <Link href={`/cars/customers/${c.id}`} className="font-semibold underline underline-offset-4">เติมข้อมูลลูกค้า</Link></p></div>
                  )}
                  <div className="grid gap-2 sm:flex sm:flex-wrap">
                    <button type="button" className="btn-primary" disabled={!!opening} onClick={() => void open('notice', r)}>{icon('notice', r, FileText)}ทำหนังสือแจ้งชื่อผู้ขับ</button>
                    <button type="button" className="btn-secondary" disabled={!!opening} onClick={() => void open('fine', r)}>{icon('fine', r, Receipt)}ลงค่าปรับในใบเช่า</button>
                    <button type="button" className="btn-secondary" disabled={!!opening} onClick={() => void open('contract', r)}>{icon('contract', r, FileSignature)}ดูสัญญา</button>
                    <Link href={`/cars/rentals/${r.id}`} className="btn-secondary">เปิดใบเช่า<ChevronRight {...ICON_SM} /></Link>
                  </div>
                </div>
              </section>
            )
          })}
        </div>
      </div>

      <aside className="card space-y-4 p-4 sm:p-5">
        <h2 className="section-title"><Info {...ICON} />ต้องแจ้งภายใน {TELL_DAYS} วัน</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-gray-700">
          <li>กฎหมายถือว่าเจ้าของรถเป็นคนขับ เว้นแต่แจ้งภายใน {TELL_DAYS} วันหลังได้รับใบสั่งว่าใครขับ และคนนั้นยอมรับ</li>
          <li>ถ้าเจ้าของรถเป็นบริษัทแล้วไม่แจ้ง โดนปรับ 5 เท่าของค่าปรับสูงสุด</li>
          <li>ส่งหนังสือแจ้งชื่อพร้อมสำเนาสัญญาเช่าไปที่หน่วยงานที่ออกใบสั่ง</li>
          <li>ใบสั่งที่มาหลังคืนรถแล้ว เก็บเงินลูกค้าได้ ลงค่าปรับในใบเช่าแล้วส่งยอดให้ลูกค้า</li>
        </ul>
        <DateField id={`${uid}-r`} label="ได้รับใบสั่งวันที่" max={boot.today} value={received} onChange={setReceived} hint="ใส่เพื่อดูวันสุดท้ายที่ต้องแจ้ง" />
        {due && (
          <div className={due.left < 0 ? 'alert-err' : due.left <= 7 ? 'alert-warn' : 'alert-info'} role="status">
            <Clock {...ICON_SM} />
            <p className="min-w-0">แจ้งภายใน <b>{formatThaiDayLong(due.day)}</b><br />{due.left < 0 ? `เลยกำหนดมา ${-due.left} วันแล้ว รีบติดต่อหน่วยงานที่ออกใบสั่ง` : due.left === 0 ? 'วันนี้วันสุดท้าย' : `เหลือ ${due.left} วัน`}</p>
          </div>
        )}
      </aside>

      {task && task.kind !== 'fine' && taskCar && (
        <Suspense fallback={null}><CarDocDialog kind={task.kind} ticket={found ? { day: found.q.day, time: found.q.time, got: received } : undefined} rental={task.rental} car={taskCar} settings={boot.settings} onClose={() => setTask(null)} /></Suspense>
      )}
      {task?.kind === 'fine' && found && (
        <FineDialog
          rental={task.rental} name={`ใบสั่งจราจร ${formatThaiDate(found.q.day)} ${found.q.time}`} onClose={() => setTask(null)}
          onSaved={r => { setTask(null); onToast({ ok: true, text: `ลงค่าปรับใน ${r.code} แล้ว${r.due > 0 ? ` ค้างชำระ ${baht(r.due)} เก็บเงินได้ที่ใบเช่า` : ''}` }) }}
        />
      )}
    </div>
  )
}

/** เพิ่มค่าปรับ 1 บรรทัดเข้าใบเช่า (car_set_charges) — ส่งชุดเดิมซ้ำได้ ฐานข้อมูลไม่เพิ่มซ้ำ */
export function FineDialog({ rental, name, onClose, onSaved }: { rental: Rental; name: string; onClose(): void; onSaved(r: Rental): void }) {
  const [r, setR] = useState(rental)
  const [title, setTitle] = useState(name)
  const [amount, setAmount] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const busyRef = useRef(false)

  const n = parseMoneyInput(amount)
  const bad = n === null || n <= 0 ? 'ใส่จำนวนเงินมากกว่า 0' : ''
  const already = r.charges.some(x => x.name.trim() === title.trim())

  async function save() {
    if (busyRef.current) return
    setTried(true)
    if (!n || bad || !title.trim() || already) return
    busyRef.current = true
    setBusy(true)
    setError('')
    const res = await carRpc<Rental>('car_set_charges', { p_id: r.id, p_charges: [...r.charges, { name: title.trim(), amount: n }], p_seen: r.updated_at })
    if (res.ok) onSaved(res.data)
    else {
      setError(res.error)
      if (res.stale) { // มีคนแก้ใบเช่าไปก่อน → โหลดใหม่ให้ แล้วกดซ้ำได้เลย (ยอดที่พิมพ์ไว้ยังอยู่)
        const now = await carRpc<Rental>('car_booking', { p_id: r.id })
        if (now.ok) { setR(now.data); setError('มีคนแก้ใบเช่านี้เมื่อกี้ โหลดข้อมูลล่าสุดให้แล้ว กดบันทึกอีกครั้ง') }
      }
    }
    busyRef.current = false
    setBusy(false)
  }

  return (
    <CarDialog title="ลงค่าปรับในใบเช่า" subtitle={`${r.code} · ${r.name}`} icon={<Receipt {...ICON_SM} />} busy={busy} onClose={onClose} footer={
      <>
        <DialogMessage tone="err" text={error} />
        <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => void save()}>{busy && <Loader2 {...ICON_SM} className="animate-spin" />}{n && !bad ? `บันทึกค่าปรับ ${baht(n)}` : 'บันทึกค่าปรับ'}</button>
      </>
    }>
      <Field label="รายการ" required error={title.trim() === '' ? 'ใส่ชื่อรายการ' : already ? 'ใบเช่านี้มีรายการชื่อนี้อยู่แล้ว ถ้าเป็นใบสั่งอีกใบให้แก้ชื่อ' : undefined}>
        {p => <input {...p} className="input" maxLength={120} value={title} disabled={busy} onChange={e => setTitle(e.target.value)} />}
      </Field>
      <Field label="จำนวนเงิน (บาท)" required error={tried ? bad : undefined} hint="ใส่ตามยอดในใบสั่ง">
        {p => <input {...p} className="input text-right text-xl font-semibold" inputMode="decimal" maxLength={12} value={amount} disabled={busy} onChange={e => setAmount(e.target.value)} />}
      </Field>
      <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-gray-50 p-3 text-center text-sm">
        <div><dt className="text-gray-600">ค้างชำระตอนนี้</dt><dd className="money font-semibold">{baht(Math.max(0, r.due))}</dd></div>
        <div><dt className="text-gray-600">ร้านถือประกัน</dt><dd className="money font-semibold">{baht(r.held)}</dd></div>
      </dl>
      <p className="text-sm text-gray-600">ถ้าร้านจ่ายค่าปรับแทนลูกค้าไปก่อน ให้ลงค่าใช้จ่าย &quot;ใบสั่ง/ค่าปรับ&quot; ที่หน้าการเงินด้วย</p>
    </CarDialog>
  )
}
