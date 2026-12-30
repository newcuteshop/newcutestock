'use client'
// หน้าใบเช่า: ลูกค้า · รถและเวลา · สัญญาและเอกสาร · ประวัติ (แสดงผล ปุ่มเรียกกลับไปที่หน้าแม่)
import { useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { AlertTriangle, CalendarClock, CarFront, Contact, Eye, EyeOff, FileSignature, FileText, History, MapPin, Pencil, Phone, Printer, StickyNote, UserCheck } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { formatThaiDate, formatThaiDateTime } from '@/lib/format'
import { maskIdCard } from '@/lib/rental'
import { CAR_STATUS_LABEL, carName, carSpan, carWhen, toBkkParts, type Car, type CarSettings, type Rental } from '@/lib/cars'
import { contractGaps } from '@/lib/carsContract'
import { coverPath } from '@/lib/carModelPhotos'
import { carPublicUrl } from '@/lib/carsServer'
import type { CarDocKind } from '@/components/cars/docs/CarDocDialog'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import GapFix from '@/components/cars/kit/GapFix'
import { ContactButtons } from '@/components/cars/kit/ui'
import { SIGN_AGAIN, signedByLink } from '@/components/cars/link/linkModel'
import { liveNext } from './logic'
import { logView } from './logText'
import { Block, PhotoButton, Row } from './parts'

const tel = (v: string) => v.replace(/[^0-9+]/g, '')

export function CustomerBlock({ r, onEdit, className }: { r: Rental; onEdit(): void; className?: string }) {
  const c = r.customer
  const [showId, setShowId] = useState(false) // จอหน้าร้านมีคนอื่นมองเห็น: เลขบัตรเต็มแสดงเมื่อกดเท่านั้น
  const expired = !!c.license_exp && c.license_exp < toBkkParts(r.end_at).day
  return (
    <Block title="ลูกค้า" icon={Contact} className={className} action={<button type="button" className="btn-ghost px-3" onClick={onEdit}><Pencil {...ICON_SM} />แก้ข้อมูล</button>}>
      <div>
        <p className="break-words text-lg font-semibold text-gray-900">{c.name || '-'}</p>
        {c.kind === 'company' && c.contact_name && <p className="break-words text-sm text-gray-700">ผู้ติดต่อ {c.contact_name}</p>}
        <Link href={`/cars/customers/${c.id}`} className="link text-sm">ประวัติลูกค้า</Link>
      </div>
      {c.black && <DialogMessage tone="err" text={`ลูกค้าอยู่ในบัญชีดำ${c.black_reason ? `: ${c.black_reason}` : ''}`} />}
      <ContactButtons phone={c.phone} line={c.line} />
      {tel(c.phone2) && <a href={`tel:${tel(c.phone2)}`} className="btn-secondary px-3"><Phone {...ICON_SM} />{c.phone2} (สำรอง)</a>}
      <dl className="space-y-2 text-sm text-gray-700">
        <div className="flex items-center justify-between gap-2">
          <dt>{c.kind === 'company' ? 'เลขผู้เสียภาษี' : 'เลขบัตร/พาสปอร์ต'}</dt>
          <dd className="flex min-w-0 items-center gap-1">
            <span className="break-all font-mono text-gray-900">{c.id_no ? (showId ? c.id_no : maskIdCard(c.id_no)) : 'ยังไม่ได้ใส่'}</span>
            {c.id_no && <button type="button" className="btn-icon btn-icon-plain" aria-label={showId ? 'ซ่อนเลขบัตร' : 'แสดงเลขบัตรเต็ม'} aria-pressed={showId} onClick={() => setShowId(v => !v)}>{showId ? <EyeOff {...ICON_SM} /> : <Eye {...ICON_SM} />}</button>}
          </dd>
        </div>
        <Row label="ใบขับขี่" sub={c.license_kind}>{c.license_no || 'ยังไม่ได้ใส่'}</Row>
        <Row label="ใบขับขี่หมดอายุ" className={expired ? 'font-semibold text-red-700' : ''}>{c.license_exp ? formatThaiDate(c.license_exp) : c.license_kind === 'ตลอดชีพ' ? 'ตลอดชีพ' : 'ยังไม่ได้ใส่'}</Row>
        {(c.sos_name || c.sos_phone) && <Row label="ติดต่อฉุกเฉิน" sub={c.sos_name}>{tel(c.sos_phone) ? <a className="link" href={`tel:${tel(c.sos_phone)}`}>{c.sos_phone}</a> : '-'}</Row>}
      </dl>
      {expired && <DialogMessage tone="warn" text="ใบขับขี่หมดอายุก่อนวันคืนรถ ขอใบใหม่ก่อนส่งรถ" />}
      {c.address && <p className="whitespace-pre-line break-words text-sm text-gray-700">{c.address}</p>}
      <div className="flex flex-wrap gap-2">
        {c.id_photo && <PhotoButton path={c.id_photo} label="รูปบัตร" />}
        {c.license_photo && <PhotoButton path={c.license_photo} label="รูปใบขับขี่" />}
        {!c.id_photo && !c.license_photo && <p className="text-sm text-gray-600">ยังไม่มีรูปบัตรและใบขับขี่ ลูกค้าส่งเองในลิงก์ได้ หรือกด "แก้ข้อมูล" เพื่อเพิ่ม</p>}
      </div>
      {r.drivers.length > 0 && (
        <div>
          <p className="field-label">ผู้ขับเพิ่ม</p>
          <ul className="space-y-1 text-sm text-gray-700">{r.drivers.map((d, i) => <li key={i} className="break-words">{d.name}{d.phone && ` · ${d.phone}`}{d.license_no && ` · ใบขับขี่ ${d.license_no}`}</li>)}</ul>
        </div>
      )}
    </Block>
  )
}

/** จุดนัดเป็นลิงก์แผนที่ (วางลิงก์แผนที่ไว้ = เปิดลิงก์นั้น) ; ที่ร้านไม่ต้องเปิด */
export function Place({ place }: { place: string }) {
  if (!place.trim()) return <span className="text-gray-600">ยังไม่ได้ระบุสถานที่</span>
  if (/^(ที่|หน้า)?ร้าน$/.test(place.trim())) return <>{place}</>
  const url = place.match(/https?:\/\/\S+/)?.[0] ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`
  return <a href={url} rel="noopener noreferrer" className="link min-w-0 max-w-full"><MapPin {...ICON_XS} className="shrink-0" /><span className="min-w-0 break-words">{place}</span></a>
}

export function TimeBlock({ r, car, now, settings, onExtend, onAssign, onNote, className }: {
  r: Rental; car: Car | undefined; now: number; settings: CarSettings; onExtend(): void; onAssign(): void; onNote(): void; className?: string
}) {
  const open = r.status === 'hold' || r.status === 'booked' || r.status === 'out'
  const photo = carPublicUrl(coverPath(car))
  const next = open ? liveNext(r, now) : null
  const gap = next ? Date.parse(next.start_at) - Math.max(Date.parse(r.end_at), r.status === 'out' ? now : 0) : Infinity
  const side = (title: string, at: string, place: string, by: string, real: string | null, realLabel: string) => (
    <div className="panel min-w-0 space-y-1 p-3">
      <p className="section-kicker">{title}</p>
      <p className="font-semibold text-gray-900">{carWhen(at)}</p>
      <div className="text-sm text-gray-700"><Place place={place} /></div>
      <p className="break-words text-sm text-gray-700">พนักงาน: {by || 'ยังไม่ได้มอบหมาย'}</p>
      {real && <p className="text-sm font-medium text-brand-800">{realLabel} {carWhen(real, true)}</p>}
    </div>
  )
  return (
    <Block title="รถและเวลา" icon={CarFront} className={className}>
      <div className="flex items-center gap-3">
        <span className="flex aspect-[4/3] w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50 text-gray-500">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo ? <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" /> : <CarFront {...ICON_SM} />}
        </span>
        <div className="min-w-0">
          <p className="break-words font-semibold text-gray-900">{carName(car)}</p>
          <p className="text-sm text-gray-700">{car?.plate || 'ยังไม่ได้ใส่ทะเบียน'}{car?.color && ` · ${car.color}`}</p>
          <Link href={`/cars/fleet/${r.car_id}`} className="link text-sm">ดูข้อมูลรถ</Link>
        </div>
      </div>
      {car && car.status !== 'ready' && (r.status === 'hold' || r.status === 'booked') && <DialogMessage tone="err" text={`รถคันนี้ตั้งสถานะ "${CAR_STATUS_LABEL[car.status]}" ส่งรถไม่ได้จนกว่าจะแก้ที่เมนูรถ หรือเปลี่ยนรถในใบนี้`} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {side('รับรถ', r.start_at, r.pickup_place, r.send_by, r.out_at, 'ส่งรถจริง')}
        {side('คืนรถ', r.end_at, r.return_place, r.take_by, r.in_at, 'รับคืนจริง')}
      </div>
      <dl className="space-y-1.5 text-sm text-gray-700">
        <Row label="คิดเงิน" sub={`ช่วงเวลา ${carSpan(Date.parse(r.end_at) - Date.parse(r.start_at))}`}>{r.days} วัน</Row>
        <Row label="ระยะทาง">{r.km_per_day ? `วันละ ${r.km_per_day.toLocaleString('en-US')} กม.` : 'ไม่จำกัด'}</Row>
        {r.dest && <div className="flex justify-between gap-3"><dt className="shrink-0">จุดหมาย</dt><dd className="min-w-0 break-words text-right">{r.dest}</dd></div>}
        {r.source && <Row label="รู้จักร้านจาก">{r.source}</Row>}
        {next && <Row label="คิวถัดไปของรถคันนี้" sub={<Link href={`/cars/rentals/${next.id}`} className="link text-sm">{next.code} {next.name}</Link>}>{carWhen(next.start_at, true)}</Row>}
      </dl>
      {gap < settings.buffer_hours * 3600_000 && <DialogMessage tone={gap <= 0 ? 'err' : 'warn'} text={gap <= 0 ? 'เลยเวลารับรถของคิวถัดไปแล้ว รีบแจ้งลูกค้าคนถัดไป' : `คิวถัดไปห่างแค่ ${carSpan(gap)} เตรียมรถให้ทัน`} />}
      {open && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={onExtend}><CalendarClock {...ICON_SM} />ต่อเวลา / เปลี่ยนเวลาคืน</button>
          <button type="button" className="btn-secondary" onClick={onAssign}><UserCheck {...ICON_SM} />เลือกพนักงานส่ง-รับ</button>
        </div>
      )}
      <div className="border-t border-gray-200 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="section-kicker flex items-center gap-1.5"><StickyNote {...ICON_XS} />โน้ตในร้าน</span>
          <button type="button" className="btn-ghost px-3" onClick={onNote}><Pencil {...ICON_SM} />{r.note ? 'แก้โน้ต' : 'เพิ่มโน้ต'}</button>
        </div>
        {r.note && <p className="whitespace-pre-line break-words text-sm text-gray-800">{r.note}</p>}
      </div>
    </Block>
  )
}

export function DocsBlock({ r, car, settings, manager, onCustomer, onAsk, onSign, onResign, onDoc, className }: {
  r: Rental; car: Car | undefined; settings: CarSettings; manager: boolean; onCustomer(): void; onAsk?(): void; onSign(): void; onResign(): void; onDoc(kind: CarDocKind): void; className?: string
}) {
  const open = r.status === 'hold' || r.status === 'booked' || r.status === 'out'
  const signed = r.contracts.length > 0
  const gaps = open && !r.contract_ok && car ? contractGaps(r, car, settings) : []
  const docs: { kind: CarDocKind; label: string; show: boolean }[] = [
    { kind: 'confirm', label: 'ใบยืนยันการจอง', show: open },
    { kind: 'contract', label: signed ? 'สัญญาเช่า' : 'สัญญาเช่า (ยังไม่เซ็น)', show: signed || open },
    { kind: 'out', label: 'ใบตรวจรถตอนส่ง', show: !!r.out_info },
    { kind: 'in', label: 'ใบตรวจรถตอนคืน', show: !!r.in_info },
    { kind: 'notice', label: 'หนังสือแจ้งชื่อผู้ขับ (ใบสั่ง)', show: !!r.out_at },
  ]
  return (
    <Block title="สัญญาและเอกสาร" icon={FileText} className={className}>
      {r.contract_ok ? <DialogMessage tone="ok" text={`ลูกค้าเซ็นสัญญาแล้ว (ฉบับที่ ${r.contracts[0]?.no ?? 1})`} />
        : open ? <DialogMessage tone="warn" text={signed ? 'ฉบับที่เซ็นไว้ใช้ไม่ได้แล้ว ต้องให้ลูกค้าอ่านและเซ็นฉบับใหม่' : 'ลูกค้ายังไม่ได้เซ็นสัญญา'} />
          : r.status === 'done' && <DialogMessage tone="info" text={signed ? 'มีการแก้ข้อมูลหลังเซ็นฉบับล่าสุด' : 'ใบนี้ไม่มีสัญญาที่เซ็นในระบบ'} />}
      {open && r.sign_old && <DialogMessage tone="warn" text="มีการแก้ข้อมูลรถ ร้าน หรือลูกค้าหลังเซ็น สัญญาที่เซ็นไว้ยังเป็นข้อมูลเดิม ถ้าต้องการให้ตรงกัน กดให้เซ็นใหม่ด้านล่าง" />}
      {gaps.length > 0 && car && (
        <div className="space-y-1">
          <p className="text-sm font-medium text-gray-900">ข้อมูลที่สัญญายังขาด</p>
          <GapFix gaps={gaps} carId={car.id} rentalId={r.id} manager={manager} onCustomer={onCustomer} onAsk={onAsk} />
        </div>
      )}
      {/* จองแล้วแต่ยังไม่เซ็น = ปุ่มเซ็นอยู่ที่กล่อง "ขั้นต่อไป" แล้ว */}
      {open && r.status !== 'booked' && !r.contract_ok && car && <button type="button" className="btn-soft w-full" onClick={onSign}><FileSignature {...ICON_SM} />{signed ? 'ให้ลูกค้าเซ็นใหม่' : 'ให้ลูกค้าเซ็นสัญญา'}</button>}
      {/* seen = รัน fix-48 แล้ว : เปิดให้เซ็นใหม่ได้ทั้งทางลิงก์และที่ร้าน */}
      {open && car && r.contract_ok && r.seen && (
        <div className="space-y-1">
          <button type="button" className="btn-secondary w-full" onClick={onResign}><FileSignature {...ICON_SM} />ข้อมูลในสัญญาผิด ให้เซ็นใหม่</button>
          <p className="text-xs text-gray-600">แก้ข้อมูลที่ผิดให้ถูกก่อน แล้วค่อยกดปุ่มนี้</p>
        </div>
      )}
      {open && car && !r.seen && signedByLink(r) && (
        <div className="space-y-1">
          <button type="button" className="btn-secondary w-full" onClick={onSign}><FileSignature {...ICON_SM} />{SIGN_AGAIN.label}</button>
          <p className="text-xs text-gray-600">{SIGN_AGAIN.why}</p>
        </div>
      )}
      {signed && (
        <ul className="space-y-1 text-sm text-gray-700">
          {r.contracts.map((c, i) => <li key={c.id} className="break-words">ฉบับที่ {c.no} เซ็น {formatThaiDateTime(c.created_at)}{c.by_name && ` · ${c.by_name}`} · {i === 0 && r.contract_ok ? 'ใช้อยู่' : 'ฉบับเก่า'}</li>)}
        </ul>
      )}
      {car && <div className="grid gap-2 sm:grid-cols-2">{docs.filter(d => d.show).map(d => <button key={d.kind} type="button" className="btn-secondary justify-start" onClick={() => onDoc(d.kind)}><Printer {...ICON_SM} />{d.label}</button>)}</div>}
      <p className="text-xs text-gray-600">ใบรับเงินกดได้จากรายการเงินแต่ละรายการ</p>
    </Block>
  )
}

const FIRST_LOGS = 8
export function HistoryBlock({ r, cars, className }: { r: Rental; cars: readonly Car[]; className?: string }) {
  const [all, setAll] = useState(false)
  const logs = all ? r.logs : r.logs.slice(0, FIRST_LOGS)
  return (
    <Block title="ประวัติ" icon={History} className={className}>
      <ol className="space-y-3">
        {logs.map(l => {
          const v = logView(l, cars)
          return (
            <li key={l.id} className={clsx('border-l-2 pl-3 text-sm', v.warn ? 'border-amber-400' : 'border-gray-200')}>
              <p className="break-words font-medium text-gray-900">{v.warn && <AlertTriangle {...ICON_XS} className="mr-1 inline text-amber-800" />}{v.title}</p>
              {v.lines.map((x, i) => <p key={i} className="break-words text-gray-700">{x}</p>)}
              <p className="text-xs text-gray-600">{formatThaiDateTime(l.at)}{v.by && ` · ${v.by}`}</p>
            </li>
          )
        })}
      </ol>
      {r.logs.length > FIRST_LOGS && <button type="button" className="btn-secondary w-full" onClick={() => setAll(v => !v)}>{all ? 'ย่อประวัติ' : `ดูทั้งหมด ${r.logs.length} รายการ`}</button>}
    </Block>
  )
}
