'use client'
// หน้าลูกค้า 1 คน: ยอดรวม ข้อมูลติดต่อ รูปบัตร ประวัติการเช่า และส่วนของผู้จัดการ (บัญชีดำ / ลบรูปบัตร / ลบลูกค้า)
import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Ban, CalendarPlus, CarFront, Contact, Eye, EyeOff, FileWarning, History, Contact2, Mail, Pencil, ShieldAlert, ShieldCheck, Trash2, Wallet } from 'lucide-react'
import type { CarBoot, CarCustomer, CarLog, RentalRow } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { baht, formatThaiDate, formatThaiDateTime } from '@/lib/format'
import { round2 } from '@/lib/money'
import { maskIdCard } from '@/lib/rental'
import { ICON, ICON_SM, ICON_XS } from '@/components/theme/icons'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { PhotoTile, useCarUrls } from '@/components/cars/kit/Photos'
import StatCard from '@/components/cars/kit/StatCard'
import { ContactButtons, RentalCard } from '@/components/cars/kit/ui'
import ConfirmDialog from '@/components/integrations/ConfirmDialog'
import ReasonDialog from '@/components/rental/booking/ReasonDialog'
import { SwitchRow } from '@/components/wedding/booking-form/fields'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { CustomerBadges } from './CustomerBits'
import CustomerDialog from './CustomerDialog'
import { LIFETIME_LICENSE, licenseNote, missingForContract } from './customerModel'
import RemoveDialog from './RemoveDialog'

const HOUR = 3600_000

/** ยอดรวมของลูกค้าจากใบเช่าทุกใบ (ตัวเลขเงินมาจากฐานข้อมูล) */
export function customerTotals(rows: readonly RentalRow[], graceHours: number) {
  const sum = (pick: (r: RentalRow) => number) => round2(rows.reduce((n, r) => n + pick(r), 0))
  return {
    trips: rows.filter(r => r.status === 'out' || r.status === 'done').length,
    open: rows.filter(r => r.status === 'hold' || r.status === 'booked' || r.status === 'out').length,
    cancelled: rows.filter(r => r.status === 'cancelled').length,
    late: rows.filter(r => r.status === 'done' && r.in_at && Date.parse(r.in_at) - Date.parse(r.end_at) > graceHours * HOUR).length,
    paid: sum(r => r.paid), due: sum(r => Math.max(0, r.due)), held: sum(r => r.held),
  }
}

const LOG_FIELD: Readonly<Record<string, string>> = {
  kind: 'ประเภท', name: 'ชื่อ', contact_name: 'ผู้ติดต่อ', phone: 'เบอร์โทร', phone2: 'เบอร์สำรอง', line: 'LINE', email: 'อีเมล', license_kind: 'ชนิดใบขับขี่',
  license_day: 'วันออกใบขับขี่', license_exp: 'วันหมดอายุใบขับขี่', sos_name: 'ผู้ติดต่อฉุกเฉิน', sos_phone: 'เบอร์ฉุกเฉิน', note: 'หมายเหตุ',
}
export function customerLogText(log: CarLog): string {
  const d = (log.data && typeof log.data === 'object' ? log.data : {}) as Record<string, unknown>
  const now = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[])[1] : undefined)
  const why = now('black_reason')
  if (now('black') === true) return `ขึ้นบัญชีดำ${why ? `: ${String(why)}` : ''}`
  if (now('black') === false) return 'ปลดบัญชีดำ'
  if (log.what !== 'แก้ข้อมูลลูกค้า') return log.what
  // เลขบัตร ที่อยู่ และรูป ไม่ถูกเก็บในประวัติ (ข้อมูลส่วนตัว)
  return `แก้${Object.keys(d).map(k => LOG_FIELD[k]).filter(Boolean).join(' ') || 'เลขบัตร ที่อยู่ หรือรูปบัตร'}`
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-2.5 text-sm">
    <dt className="text-gray-600">{label}</dt><dd className="min-w-0 whitespace-pre-line text-gray-900 break-words">{children || '-'}</dd>
  </div>
)

export default function CustomerDetailClient({ boot, initial, rows, logs, canManage }: { boot: CarBoot; initial: CarCustomer; rows: RentalRow[]; logs: CarLog[]; canManage: boolean }) {
  const router = useRouter()
  const [c, setC] = useState(initial)
  const [dialog, setDialog] = useState<'edit' | 'black' | 'unblack' | 'wipe' | 'delete' | null>(null)
  const [showId, setShowId] = useState(false)
  const [allLogs, setAllLogs] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useToast()
  const carOf = useMemo(() => new Map(boot.cars.map(x => [x.id, x])), [boot.cars])
  const photos = [c.id_photo, c.license_photo].filter((x): x is string => !!x)
  const urls = useCarUrls(photos)

  const now = Date.parse(boot.now)
  const sum = customerTotals(rows, boot.settings.grace_hours)
  const lic = licenseNote(c, boot.today)
  const missing = missingForContract(c)
  const company = c.kind === 'company'

  function saved(next: CarCustomer, text: string) {
    setC(next)
    setDialog(null)
    setToast({ ok: true, text })
    router.refresh() // ประวัติการแก้ไข + ป้ายบัญชีดำบนใบเช่า
  }
  async function setBlack(black: boolean, reason: string): Promise<{ error: string } | null> {
    const res = await carRpc<CarCustomer>('car_save_customer', { p_id: c.id, p: { black, black_reason: reason } })
    if (!res.ok) return { error: res.error }
    saved(res.data, black ? 'ขึ้นบัญชีดำแล้ว' : 'ปลดบัญชีดำแล้ว')
    return null
  }
  async function unblack() {
    setBusy(true)
    setError('')
    const bad = await setBlack(false, '')
    setBusy(false)
    if (bad) setError(bad.error)
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title break-words">{c.name}</h1>
          <p className="page-subtitle flex flex-wrap items-center gap-2"><CustomerBadges c={c} today={boot.today} /><span>ลูกค้าตั้งแต่ {formatThaiDate(c.created_at)}</span></p>
        </div>
        <div className="page-actions">
          <Link href="/cars/customers" className="btn-secondary"><ArrowLeft {...ICON_SM} />ลูกค้า</Link>
          <button type="button" className="btn-secondary" onClick={() => setDialog('edit')}><Pencil {...ICON_SM} />แก้ข้อมูล</button>
          <Link href={`/cars/rentals/new?customer=${c.id}`} className="btn-primary"><CalendarPlus {...ICON_SM} />จองให้ลูกค้าคนนี้</Link>
        </div>
      </div>

      {c.black && (
        <div role="note" className="alert-err"><Ban {...ICON_SM} /><p className="min-w-0 break-words"><b>ลูกค้าติดบัญชีดำ</b>{c.black_reason ? ` เหตุผล: ${c.black_reason}` : ''} ถามผู้จัดการก่อนรับจอง</p></div>
      )}
      {lic && <div className="alert-warn"><Contact2 {...ICON_SM} /><p className="min-w-0">{lic.text}{lic.late ? ' ห้ามให้ขับเองจนกว่าจะต่ออายุ' : ''}</p></div>}
      {missing.length > 0 && (
        <div className="alert-info">
          <FileWarning {...ICON_SM} />
          <p className="min-w-0 flex-1 break-words">ยังขาด {missing.join(', ')} ต้องมีก่อนเซ็นสัญญา</p>
          <button type="button" className="btn-secondary shrink-0 px-3" onClick={() => setDialog('edit')}>เติมข้อมูล</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:gap-6">
        <StatCard hot label="เช่ามาแล้ว" value={`${sum.trips} ครั้ง`} icon={CarFront} sub={[sum.late > 0 && `คืนช้า ${sum.late}`, sum.cancelled > 0 && `ยกเลิก ${sum.cancelled}`, sum.open > 0 && `ยังไม่จบ ${sum.open}`].filter(Boolean).join(' · ') || undefined} />
        <StatCard label="จ่ายค่าเช่าแล้ว" value={baht(sum.paid)} icon={Wallet} sub="ไม่รวมเงินประกัน" />
        <StatCard label="ค้างชำระ" value={baht(sum.due)} icon={ShieldAlert} tone={sum.due > 0.005 ? 'neg' : undefined} />
        <StatCard label="เงินประกันที่ร้านถือ" value={baht(sum.held)} icon={ShieldCheck} sub={sum.held > 0.005 ? 'ต้องคืนลูกค้า' : undefined} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 xl:grid-cols-5">
        <div className="space-y-4 sm:space-y-6 xl:col-span-2">
          <section className="card overflow-hidden" aria-labelledby="cus-info">
            <div className="card-header"><h2 id="cus-info" className="section-title"><Contact {...ICON} />ข้อมูลลูกค้า</h2></div>
            <div className="flex flex-wrap gap-2 px-4 pt-4 empty:hidden sm:px-5">
              <ContactButtons phone={c.phone} line={c.line} />
              <ContactButtons phone={c.phone2} />
              {c.email && <a href={`mailto:${c.email}`} className="btn-secondary min-w-0 px-3"><Mail {...ICON_SM} /><span className="min-w-0 break-all">{c.email}</span></a>}
            </div>
            <dl className="divide-y divide-gray-150 px-4 pb-2 pt-2 sm:px-5">
              {company && <Row label="ผู้ลงนาม">{c.contact_name}</Row>}
              <Row label={company ? 'เลขผู้เสียภาษี' : 'เลขบัตร'}>
                {c.id_no && (
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono tabular-nums">{showId ? c.id_no : maskIdCard(c.id_no)}</span>
                    <button type="button" className="btn-ghost -my-2 px-2" aria-pressed={showId} onClick={() => setShowId(v => !v)}>{showId ? <EyeOff {...ICON_XS} /> : <Eye {...ICON_XS} />}{showId ? 'ซ่อน' : 'ดูเลขเต็ม'}</button>
                  </span>
                )}
              </Row>
              <Row label="ที่อยู่">{c.address}</Row>
              <Row label="ใบขับขี่">
                {[c.license_kind, c.license_no && `เลขที่ ${showId ? c.license_no : maskIdCard(c.license_no)}`, c.license_day && `ออก ${formatThaiDate(c.license_day)}`,
                  c.license_kind !== LIFETIME_LICENSE && c.license_exp && `หมดอายุ ${formatThaiDate(c.license_exp)}`].filter(Boolean).join('\n')}
              </Row>
              <Row label="ฉุกเฉินติดต่อ">{[c.sos_name, c.sos_phone].filter(Boolean).join(' ')}</Row>
              <Row label="หมายเหตุ">{c.note}</Row>
            </dl>
          </section>

          <section className="card overflow-hidden" aria-labelledby="cus-photo">
            <div className="card-header"><h2 id="cus-photo" className="section-title"><Contact2 {...ICON} />รูปบัตร</h2></div>
            <div className="space-y-3 p-4 sm:p-5">
              {photos.length === 0 ? (
                <div className="space-y-2 text-sm text-gray-600"><p>ยังไม่มีรูปบัตรหรือใบขับขี่</p><button type="button" className="btn-soft" onClick={() => setDialog('edit')}>เพิ่มรูป</button></div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {([[c.id_photo, company ? 'บัตรผู้ลงนาม' : 'บัตรประชาชน'], [c.license_photo, 'ใบขับขี่']] as const).map(([p, name]) => (
                    <figure key={name} className="min-w-0 space-y-1">
                      {p ? <PhotoTile url={urls[p]} alt={`รูป${name}`} /> : <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-gray-300 p-2 text-center text-xs text-gray-600">ยังไม่มีรูป</div>}
                      <figcaption className="text-center text-xs text-gray-600">{name}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
              <p className="text-xs text-gray-600">ดูได้เฉพาะพนักงานร้าน ห้ามส่งต่อ เก็บไม่เกิน 1 ปีหลังเช่าครั้งสุดท้าย</p>
            </div>
          </section>
        </div>

        <div className="space-y-4 sm:space-y-6 xl:col-span-3">
          <section className="card overflow-hidden" aria-labelledby="cus-rent">
            <div className="card-header"><h2 id="cus-rent" className="section-title"><CarFront {...ICON} />ประวัติการเช่า</h2>{rows.length > 0 && <span className="chip tabular-nums">{rows.length.toLocaleString('en-US')} ใบ</span>}</div>
            {rows.length === 0 ? (
              <div className="empty-state">
                <span className="icon-bubble icon-bubble-lg"><CarFront size={28} strokeWidth={1.75} aria-hidden="true" /></span>
                <p className="empty-state-title">ยังไม่เคยเช่า</p>
                <Link href={`/cars/rentals/new?customer=${c.id}`} className="btn-soft mt-2"><CalendarPlus {...ICON_SM} />จองให้ลูกค้าคนนี้</Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 p-3 sm:p-4 lg:grid-cols-2">{rows.map(r => <RentalCard key={r.id} row={r} car={carOf.get(r.car_id)} now={now} />)}</div>
            )}
          </section>

          {logs.length > 0 && (
            <section className="card overflow-hidden" aria-labelledby="cus-log">
              <div className="card-header"><h2 id="cus-log" className="section-title"><History {...ICON} />ประวัติการแก้ไขข้อมูล</h2></div>
              <ul className="divide-y divide-gray-150">
                {(allLogs ? logs : logs.slice(0, 4)).map(l => (
                  <li key={l.id} className="px-4 py-2.5 text-sm sm:px-5"><p className="text-gray-900 break-words">{customerLogText(l)}</p><p className="text-xs text-gray-600">{formatThaiDateTime(l.at)} · {l.by_name || 'ไม่ทราบชื่อ'}</p></li>
                ))}
              </ul>
              {logs.length > 4 && <div className="border-t border-gray-150 p-2 text-center"><button type="button" className="btn-ghost" onClick={() => setAllLogs(v => !v)}>{allLogs ? 'ย่อ' : `ดูทั้งหมด ${logs.length} รายการ`}</button></div>}
            </section>
          )}

          {canManage && (
            <section className="card overflow-hidden" aria-labelledby="cus-boss">
              <div className="card-header"><h2 id="cus-boss" className="section-title"><ShieldCheck {...ICON} />สำหรับผู้จัดการ</h2></div>
              <div className="divide-y divide-gray-150 px-4 sm:px-5">
                <div className="py-3"><SwitchRow checked={c.black} onChange={v => setDialog(v ? 'black' : 'unblack')} label="บัญชีดำ" sub="เปิดแล้วพนักงานเห็นคำเตือนพร้อมเหตุผลทุกครั้งที่เลือกลูกค้าคนนี้" /></div>
                <div className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <p className="min-w-0 flex-1 basis-56 text-gray-700"><b className="font-semibold text-gray-900">ลบรูปบัตรและเลขบัตร</b><br />{sum.open > 0 ? 'ยังลบไม่ได้ ลูกค้ามีใบเช่าที่ยังไม่จบ' : 'เมื่อครบ 1 ปีหลังเช่าครั้งสุดท้าย หรือเมื่อลูกค้าขอให้ลบ'}</p>
                  <button type="button" className="btn-danger-soft" disabled={sum.open > 0} onClick={() => setDialog('wipe')}><Trash2 {...ICON_SM} />ลบรูปบัตร</button>
                </div>
                {rows.length === 0 && (
                  <div className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <p className="min-w-0 flex-1 basis-56 text-gray-700"><b className="font-semibold text-gray-900">ลบลูกค้าคนนี้</b><br />ลบได้เพราะยังไม่เคยมีใบเช่า</p>
                    <button type="button" className="btn-danger-soft" onClick={() => setDialog('delete')}><Trash2 {...ICON_SM} />ลบลูกค้า</button>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {dialog === 'edit' && <CustomerDialog initial={c} canManage={canManage} onClose={() => setDialog(null)} onSaved={x => saved(x, 'บันทึกข้อมูลลูกค้าแล้ว')} />}
      {dialog === 'black' && (
        <ReasonDialog title="ขึ้นบัญชีดำ" keep="แสดงที่ประวัติลูกค้าและตอนจอง" subtitle={c.name} icon={<Ban {...ICON_SM} />} label="เหตุผล" confirmLabel="ขึ้นบัญชีดำ" onClose={() => setDialog(null)} onSubmit={reason => setBlack(true, reason)}
          quickReasons={['คืนรถช้าหลายครั้ง', 'รถเสียหายไม่ชดใช้', 'ค้างเงินไม่จ่าย', 'เอกสารไม่จริง', 'ให้คนอื่นขับโดยไม่แจ้ง']}>
          <p>พนักงานทุกคนจะเห็นเหตุผลนี้ เขียนเฉพาะเรื่องที่เกิดขึ้นจริง</p>
        </ReasonDialog>
      )}
      {(dialog === 'wipe' || dialog === 'delete') && (
        <RemoveDialog customer={c} mode={dialog} onClose={() => setDialog(null)}
          onWiped={() => setC(x => ({ ...x, id_photo: null, license_photo: null, id_no: '', license_no: '', address: '' }))}
          onDone={() => { if (dialog === 'delete') router.push('/cars/customers'); else { setDialog(null); setToast({ ok: true, text: 'ลบรูปบัตรและเลขบัตรแล้ว' }); router.refresh() } }} />
      )}
      <ConfirmDialog open={dialog === 'unblack'} title={`ปลดบัญชีดำของ ${c.name}?`} confirmLabel="ปลดบัญชีดำ" busy={busy} onConfirm={() => void unblack()} onCancel={() => { setDialog(null); setError('') }}>
        <p>พนักงานจะไม่เห็นคำเตือนอีก เหตุผลเดิมยังดูได้ในประวัติการแก้ไข</p>
        <DialogMessage tone="err" text={error} />
      </ConfirmDialog>
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
