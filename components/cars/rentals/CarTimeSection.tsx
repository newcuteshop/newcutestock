'use client'
// ส่วนที่ 1 ของฟอร์มจอง: วันเวลา รถ (ป้ายว่าง/ไม่ว่างตามวันที่เลือก) เช็กคิวสด จำนวนวัน และราคาต่อวัน
import { useCallback, useEffect, useState } from 'react'
import clsx from 'clsx'
import { CalendarClock, Car as CarIcon, CheckCircle2, Copy, Loader2, RefreshCw } from 'lucide-react'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { copyText } from '@/components/rental/booking/rpc'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { DateField, TimeField } from '@/components/wedding/booking-form/fields'
import { CAR_STATUS_LABEL, carName, carSpan, carTitle, carWhen, findClash, rateLabel, type Car, type CarBlock, type RentalRow } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { coverPath } from '@/lib/carModelPhotos'
import { carPublicUrl } from '@/lib/carsServer'
import { addDaysToKey, baht, daysBetweenKeys, isDayKey } from '@/lib/format'
import { docsEnding, moveStart, neighbours, quoteText } from './bookingModel'
import { NumField, Section, type FormBits } from './parts'

export interface Queue { state: 'idle' | 'loading' | 'ready' | 'error'; rows: RentalRow[]; blocks: CarBlock[]; error: string; capped: boolean; reload(): void }
type Answer = { key: string; rows: RentalRow[]; blocks: CarBlock[]; error: string }

/** คิวของรถทุกคันรอบช่วงที่เลือก (ก่อน/หลัง 7 วัน) */
export function useQueue(startDay: string, endDay: string): Queue {
  const [n, setN] = useState(0)
  const [got, setGot] = useState<Answer | null>(null)
  const ok = isDayKey(startDay) && startDay > '2020' && isDayKey(endDay) && endDay >= startDay
  const want = ok ? addDaysToKey(endDay, 7) : '', cap = ok ? addDaysToKey(startDay, 90) : '' // ฐานข้อมูลตอบครั้งละไม่เกิน 100 วัน
  const from = ok ? addDaysToKey(startDay, -7) : '', to = want < cap ? want : cap
  const key = ok ? `${from}|${to}|${n}` : ''
  useEffect(() => {
    if (!key) return
    let alive = true
    const t = setTimeout(async () => {
      const res = await carRpc<{ rows: RentalRow[]; blocks: CarBlock[] }>('car_calendar', { p_from: from, p_to: to })
      if (alive) setGot(res.ok ? { key, rows: res.data.rows, blocks: res.data.blocks, error: '' } : { key, rows: [], blocks: [], error: res.error })
    }, 250)
    return () => { alive = false; clearTimeout(t) }
  }, [key, from, to])
  const reload = useCallback(() => setN(x => x + 1), [])
  const mine = got?.key === key && key ? got : null
  return { state: !key ? 'idle' : !mine ? 'loading' : mine.error ? 'error' : 'ready', rows: mine?.rows ?? [], blocks: mine?.blocks ?? [], error: mine?.error ?? '', capped: ok && endDay > to, reload }
}

const LENGTHS = [1, 2, 3, 5, 7, 15, 30]
const at = (ms: number) => carWhen(new Date(ms).toISOString(), true)

export default function CarTimeSection({ f, queue }: { f: FormBits; queue: Queue }) {
  const { d, w, boot, rental, now, busy, set, err, can } = f
  const s = boot.settings
  const [copied, setCopied] = useState<{ ok: boolean; text: string } | null>(null)
  const span = w.start && w.end && w.end > w.start ? ([Date.parse(w.start), Date.parse(w.end)] as const) : null
  const clashOf = (carId: string) => (queue.state === 'ready' && span ? findClash(carId, span[0], span[1], queue.rows, queue.blocks, now, rental?.id) : null)
  const cars = boot.cars.filter(c => c.status !== 'off' || c.id === rental?.car_id)
  const step = w.car && w.days ? w.car.rates.reduce((at, r, i) => (w.days >= r.min ? i : at), -1) : -1
  const quotable = !!w.car && !!span && !(['days', 'day_price', 'discount', 'extras'] as const).some(k => w.errors[k])
  const text = quotable ? quoteText(d, w, s) : ''
  useEffect(() => setCopied(null), [text])

  return (
    <Section icon={<CalendarClock {...ICON} />} title="รถและวันเวลา">
      {!can('car_id') && (
        <p className="panel p-3 text-sm text-gray-800"><b>{carTitle(w.car)}</b><br />รับรถไปแล้ว {carWhen(rental?.out_at ?? w.start)} (นัดไว้ {carWhen(w.start, true)})</p>
      )}
      {can('start_at') && (
        <div>
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
            <DateField id="bk-start" label="รับรถวันที่ *" value={d.startDay} disabled={busy} error={err('start_at')} onChange={v => set(moveStart(d, v, d.startTime))} />
            <TimeField id="bk-start-t" label="เวลารับ" value={d.startTime} disabled={busy} onChange={v => set(moveStart(d, d.startDay, v))} />
          </div>
          {!rental && (
            <div className="mt-2 flex flex-wrap gap-2">
              {([['วันนี้', 0], ['พรุ่งนี้', 1], ['มะรืนนี้', 2]] as const).map(([label, n]) => {
                const day = addDaysToKey(boot.today, n)
                return <button key={n} type="button" className="chip-toggle" aria-pressed={d.startDay === day} disabled={busy} onClick={() => set(moveStart(d, day, d.startTime))}>{label}</button>
              })}
            </div>
          )}
        </div>
      )}
      <div>
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <DateField id="bk-end" label="คืนรถวันที่ *" min={d.startDay || undefined} value={d.endDay} disabled={busy} error={err('end_at')} onChange={v => set({ endDay: v })} />
          <TimeField id="bk-end-t" label="เวลาคืน" value={d.endTime} disabled={busy} onChange={v => set({ endTime: v })} />
        </div>
        {isDayKey(d.startDay) && (
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="เช่ากี่วัน">
            {LENGTHS.map(n => (
              <button key={n} type="button" className="chip-toggle" disabled={busy} aria-pressed={d.endTime === d.startTime && daysBetweenKeys(d.startDay, d.endDay) === n} onClick={() => set({ endDay: addDaysToKey(d.startDay, n), endTime: d.startTime })}>{n} วัน</button>
            ))}
          </div>
        )}
      </div>

      {can('car_id') && (
        <div>
          <span className="field-label">รถ <span className="text-red-700">*</span></span>
          {cars.length === 0 ? <DialogMessage tone="warn" text="ยังไม่มีรถในระบบ ให้ผู้จัดการเพิ่มรถที่เมนู รถ ก่อน" /> : (
            <div className="grid gap-2 md:grid-cols-2" role="group" aria-label="เลือกรถ">
              {cars.map(c => <CarChoice key={c.id} car={c} on={c.id === d.car_id} busy={busy} free={queue.state === 'ready' && span ? !clashOf(c.id) : null} onPick={() => set({ car_id: c.id })} />)}
            </div>
          )}
          {err('car_id') && <p data-bad tabIndex={-1} role="alert" className="mt-1 text-xs font-medium text-red-700">{err('car_id')}</p>}
        </div>
      )}
      <QueueStatus f={f} queue={queue} span={span} clash={w.car ? clashOf(w.car.id) : null} />

      <div className="grid grid-cols-2 gap-3">
        <NumField label="จำนวนวัน" required whole value={w.daysText} disabled={busy} error={err('days')} hint={span ? `ใช้รถ ${carSpan(span[1] - span[0])}` : undefined} onChange={v => set({ days: v })} />
        <NumField label="ราคาต่อวัน (บาท)" required value={w.priceText} disabled={busy} error={err('day_price')} hint={w.car && w.car.rates.length === 0 ? 'รถคันนี้ยังไม่ได้ตั้งราคา' : d.price === null ? 'ตามตารางราคา' : undefined} onChange={v => set({ price: v })} />
      </div>
      {((d.days !== null && w.autoDays > 0 && w.days !== w.autoDays) || (d.price !== null && w.autoPrice > 0 && w.price !== w.autoPrice)) && (
        <div className="flex flex-wrap gap-2">
          {d.days !== null && w.autoDays > 0 && w.days !== w.autoDays && <button type="button" className="btn-soft px-3" disabled={busy} onClick={() => set({ days: null })}>คิดวันตามเวลา ({w.autoDays} วัน)</button>}
          {d.price !== null && w.autoPrice > 0 && w.price !== w.autoPrice && <button type="button" className="btn-soft px-3" disabled={busy} onClick={() => set({ price: null })}>ใช้ราคาตามตาราง {baht(w.autoPrice)}</button>}
        </div>
      )}
      {w.car && w.car.rates.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="ตารางราคาต่อวัน">
          {w.car.rates.map((r, i) => (
            <li key={r.min} aria-current={i === step || undefined} className={clsx('rounded-lg border px-3 py-2 text-sm', i === step ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-gray-200 text-gray-700')}>
              <span className="flex items-center justify-between gap-1 text-xs">{rateLabel(w.car!.rates, i)}{i === step && <CheckCircle2 size={14} strokeWidth={2} aria-label="ช่วงที่ใช้" />}</span>
              <span className="money font-semibold text-gray-900">{baht(r.price)}</span>
            </li>
          ))}
        </ul>
      )}

      {text && can('car_id') && (
        <div className="space-y-2">
          <button type="button" className="btn-secondary w-full sm:w-auto" onClick={async () => { const ok = await copyText(text); setCopied({ ok, text: ok ? 'คัดลอกแล้ว วางในแชตส่งลูกค้าได้เลย' : text }) }}><Copy {...ICON_SM} />คัดลอกราคาส่งลูกค้า</button>
          {copied && (copied.ok ? <p role="status" className="text-sm font-medium text-green-800">{copied.text}</p> : <p className="panel select-all whitespace-pre-line p-3 text-sm">{copied.text}</p>)}
        </div>
      )}
    </Section>
  )
}

function CarChoice({ car, on, free, busy, onPick }: { car: Car; on: boolean; free: boolean | null; busy: boolean; onPick(): void }) {
  const url = carPublicUrl(coverPath(car))
  const tag = car.status !== 'ready' ? { text: CAR_STATUS_LABEL[car.status], cls: 'badge-return' } : free === null ? null : free ? { text: 'ว่าง', cls: 'badge-in' } : { text: 'ไม่ว่าง', cls: 'badge-out' }
  return (
    <button type="button" className="choice w-full min-w-0 flex-row justify-start gap-3 p-2 text-left" aria-pressed={on} disabled={busy} onClick={onPick}>
      <span className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-100 text-gray-500">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <CarIcon {...ICON} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="min-w-[7.5rem] flex-1">
        <span className="block break-words font-semibold">{carName(car)}</span>
        <span className="block text-xs">{car.plate || 'ยังไม่มีทะเบียน'}{car.rates[0] ? ` · ${baht(car.rates[0].price)}/วัน` : ''}</span>
      </span>
      {tag && <span className={clsx('shrink-0', tag.cls)}>{tag.text}</span>}
      </span>
    </button>
  )
}

function QueueStatus({ f: { d, w, boot, rental, now }, queue, span, clash }: { f: FormBits; queue: Queue; span: readonly [number, number] | null; clash: ReturnType<typeof findClash> }) {
  const car = w.car
  if (!car || !span) return null
  const near = queue.state === 'ready' ? neighbours(car.id, span[0], span[1], queue.rows, queue.blocks, now, rental?.id) : { before: null, after: null }
  const need = boot.settings.buffer_hours * 3600_000
  const tight = [
    near.before && span[0] - near.before.at < need ? `คิวก่อนหน้าคืนรถ ${at(near.before.at)} (${near.before.name}) ห่างแค่ ${carSpan(span[0] - near.before.at)}` : '',
    near.after && near.after.at - span[1] < need ? `คิวถัดไปรับรถ ${at(near.after.at)} (${near.after.name}) ห่างแค่ ${carSpan(near.after.at - span[1])}` : '',
  ].filter(Boolean)
  const docs = docsEnding(car, d.endDay)
  return (
    <div className="space-y-2">
      <div aria-live="polite">
        {queue.state === 'loading' && <p className="flex items-center gap-2 text-sm text-gray-600"><Loader2 {...ICON_SM} className="animate-spin" />กำลังเช็กคิวรถ...</p>}
        {queue.state === 'error' && (
          <div className="alert-warn flex-wrap items-center">
            <p className="min-w-0 flex-1 break-words">เช็กคิวไม่ได้: {queue.error}</p>
            <button type="button" className="btn-secondary px-3" onClick={queue.reload}><RefreshCw {...ICON_SM} />เช็กใหม่</button>
          </div>
        )}
        {queue.state === 'ready' && clash?.row && <DialogMessage tone="err" text={`รถไม่ว่าง ชนกับ ${clash.row.code} ${clash.row.name}\n${carWhen(clash.row.start_at)} ถึง ${carWhen(clash.row.end_at)}${clash.row.status === 'out' && Date.parse(clash.row.end_at) < now ? ' (เลยกำหนด ยังไม่คืน)' : ''}`} />}
        {queue.state === 'ready' && clash?.block && <DialogMessage tone="err" text={`รถไม่ว่าง ร้านกันรถไว้${clash.block.reason ? ` (${clash.block.reason})` : ''}\n${carWhen(clash.block.start_at)} ถึง ${carWhen(clash.block.end_at)}`} />}
        {queue.state === 'ready' && !clash && (
          <div className="alert-ok"><CheckCircle2 {...ICON_SM} />
            <p className="min-w-0 break-words">รถว่างช่วงนี้{near.after && tight.length === 0 ? ` คิวถัดไป ${at(near.after.at)}` : ''}{queue.capped ? ' (เช็กได้ 90 วันแรก ที่เหลือระบบตรวจตอนบันทึก)' : ''}</p>
          </div>
        )}
      </div>
      {!clash && tight.length > 0 && <DialogMessage tone="warn" text={`${tight.join('\n')}\nร้านตั้งเวลาเตรียมรถไว้ ${boot.settings.buffer_hours} ชม. จองได้ แต่ต้องรีบเตรียมรถ`} />}
      {car.status === 'repair' && <DialogMessage tone="warn" text="รถคันนี้อยู่สถานะซ่อม/งดให้เช่า จองล่วงหน้าได้ แต่ต้องเปลี่ยนเป็นพร้อมให้เช่าก่อนส่งรถ" />}
      {!rental && span[0] < now - 3600_000 && <DialogMessage tone="warn" text="เวลารับรถผ่านมาแล้ว ตรวจวันอีกครั้ง" />}
      {docs.length > 0 && <DialogMessage tone="warn" text={`หมดอายุก่อนวันคืนรถ: ${docs.join(', ')}`} />}
    </div>
  )
}
