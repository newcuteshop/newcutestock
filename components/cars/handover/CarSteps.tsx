'use client'
// ขั้นที่ใช้ทั้งตอนส่งและตอนรับ: ถ่ายรูป · เลขไมล์/พลังงาน (+ เวลาคืน) · ตรวจรถและอุปกรณ์
import clsx from 'clsx'
import { CheckCheck, Clock, Minus, Plus } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import GrowBar from '@/components/motion/GrowBar'
import { PhotoGrid, PhotoTile, useCarUrls } from '@/components/cars/kit/Photos'
import { Field } from '@/components/cars/kit/ui'
import { DateField, TimeField } from '@/components/wedding/booking-form/fields'
import { agreedRule, carSpan, carWhen, energyNeed, kmAllowed, toBkkParts } from '@/lib/cars'
import { parseMoneyInput } from '@/lib/money'
import { BigTick, MarkList, Note, SpotTile, type StepProps } from './parts'
import { checkItems, energyWord, handAt, infoOf, km, meterOf, spotsFor, tellEnergy } from './model'

export function PhotosStep({ x, patch, queue }: StepProps) {
  const { mode, d, r, s } = x
  const before = mode === 'done' ? r.out_info?.photos ?? [] : []
  const spots = spotsFor(s, d.photos)
  const urls = useCarUrls([...d.photos, ...before].map(p => p.path))
  const count = infoOf(x).photos?.length ?? 0
  const at = (spot: string) => d.photos.find(p => p.spot === spot)?.path
  const next = spots.find(n => !at(n) && !queue.shots.some(q => q.to === `spot:${n}`))
  const extra = before.filter(p => !spots.includes(p.spot))
  return (
    <div className="space-y-4">
      <div className="space-y-1.5" aria-live="polite">
        <p className="flex items-baseline justify-between gap-2 text-gray-700"><span>ถ่ายแล้ว</span><b className="text-2xl font-bold tabular-nums text-gray-900">{count} <span className="text-base font-medium text-gray-600">/ {Math.max(s.min_photos, spots.length)} รูป</span></b></p>
        <GrowBar pct={(count / Math.max(1, s.min_photos, spots.length)) * 100} barClass="bg-brand-600" label="จำนวนรูปที่ถ่ายแล้ว" />
        <p className="text-sm text-gray-600">{s.min_photos > 0 ? `อย่างน้อย ${s.min_photos} รูป ` : ''}{mode === 'done' ? 'ถ่ายมุมเดียวกับตอนส่ง แล้วดูว่าต่างกันไหม' : 'เดินวนรอบรถทีละมุม ให้เห็นรถเต็มคัน'}</p>
      </div>
      <ol className={mode === 'done' ? 'space-y-4' : 'grid grid-cols-2 gap-3 sm:grid-cols-3'}>
        {spots.map((spot, i) => {
          const old = before.find(p => p.spot === spot), path = at(spot)
          const tile = <SpotTile no={i + 1} spot={spot} path={path} url={path && urls[path]} next={spot === next} queue={queue} />
          const name = <p className="text-sm font-medium leading-snug text-gray-900 break-words">{i + 1}. {spot}</p>
          return mode === 'out' ? <li key={spot} className="min-w-0 space-y-1.5">{tile}{name}</li> : (
            <li key={spot} className="min-w-0 space-y-1.5">
              {name}
              <div className="grid grid-cols-2 gap-2">
                <div>{old ? <PhotoTile url={urls[old.path]} alt={`ตอนส่ง ${spot}`} /> : <div className="grid aspect-[4/3] place-items-center rounded-xl border border-gray-200 bg-gray-50 p-2 text-center text-xs text-gray-600">ตอนส่งไม่ได้ถ่ายมุมนี้</div>}<p className="mt-1 text-center text-xs text-gray-600">ตอนส่ง</p></div>
                <div>{tile}{!path && <p className="mt-1 text-center text-xs text-gray-600">ตอนนี้</p>}</div>
              </div>
            </li>
          )
        })}
      </ol>
      {mode === 'out' ? (
        <section className="space-y-3 border-t border-gray-200 pt-4">
          <div><h3 className="section-title">ร่องรอยที่มีอยู่แล้ว</h3><p className="text-sm text-gray-600">รอยขีด บุบ ร้าว ที่เห็นก่อนส่ง ถ่ายใกล้ๆ ไว้ให้ลูกค้าดูด้วยกัน ไม่มีก็ข้ามได้</p></div>
          <MarkList x={x} patch={patch} queue={queue} />
        </section>
      ) : (r.out_info?.damage || extra.length > 0) && (
        <section className="space-y-2 border-t border-gray-200 pt-4">
          <h3 className="section-title">ร่องรอยเดิมตอนส่งรถ</h3>
          {r.out_info?.damage && <p className="break-words text-gray-800">{r.out_info.damage}</p>}
          <PhotoGrid paths={extra.map(p => p.path)} alt="ร่องรอยเดิม" />
        </section>
      )}
    </div>
  )
}

export function MeterStep({ x, patch }: StepProps) {
  const { mode, d, r, car, s } = x
  const m = meterOf(mode, d, r, car), word = energyWord(car.fuel), ev = car.fuel === 'ev'
  const at = handAt(d, r), late = at ? Date.parse(at) - Date.parse(r.end_at) : 0
  const pct = parseMoneyInput(d.energy)
  const bump = (n: number) => patch({ energy: String(Math.min(100, Math.max(0, Math.round((pct ?? (n > 0 ? 0 : 100)) + n)))) })
  const had = r.out_info?.energy, need = energyNeed(r.out_info, s, car.fuel), rule = tellEnergy(x)
  return (
    <div className="space-y-5">
      {mode === 'done' && (
        <section className="space-y-2">
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
            <DateField id="ho-day" label="วันที่คืนรถ" value={d.day} onChange={day => patch({ day, timed: true })} />
            <TimeField id="ho-time" label="เวลา" value={d.time} onChange={time => patch({ time, timed: true })} />
          </div>
          <button type="button" className="btn-soft w-full" onClick={() => { const n = toBkkParts(Date.now()); patch({ day: n.day, time: n.time, timed: false }) }}><Clock {...ICON_SM} />ใช้เวลาตอนนี้</button>
          <p className="text-sm text-gray-700">กำหนดคืน {carWhen(r.end_at)}</p>
          {at && (late > agreedRule(r, s).grace_hours * 3600_000 ? <Note tone="err">คืนช้า {carSpan(late)}</Note>
            : late > 60_000 ? <Note>ช้า {carSpan(late)} ยังอยู่ในเวลาผ่อนผัน ไม่คิดเงิน</Note>
            : late < -3600_000 ? <Note>คืนก่อนกำหนด {carSpan(-late)}</Note> : <Note tone="ok">คืนตรงเวลา</Note>)}
        </section>
      )}
      <Field label="เลขไมล์บนหน้าปัด (กม.)" required error={m.odo === null || (m.used ?? 0) < 0 ? m.error : ''} hint={m.from !== null ? `ตอนส่งรถ ${km(m.from)} กม.` : mode === 'done' ? 'ตอนส่งไม่ได้จดเลขไมล์ จึงคิดระยะทางเกินให้ไม่ได้' : `ครั้งล่าสุด ${km(car.odo)} กม.`}>
        {p => <input {...p} className="input h-16 text-center text-3xl font-bold tabular-nums" inputMode="numeric" autoComplete="off" maxLength={8} value={d.odo} onChange={e => patch({ odo: e.target.value.replace(/[^0-9๐-๙,]/g, '') })} />}
      </Field>
      {m.warn && <div className="space-y-2"><Note tone="warn">เลขไมล์{m.warn}</Note><BigTick on={d.odoOk === String(m.odo)} onToggle={() => patch({ odoOk: d.odoOk === String(m.odo) ? '' : String(m.odo) })} title="ดูหน้าปัดอีกครั้งแล้ว เลขถูกต้อง" /></div>}
      {m.used !== null && m.used >= 0 && (
        <p className="panel p-3 text-gray-800">ใช้ไป <b className="text-lg tabular-nums text-gray-900">{km(m.used)} กม.</b>{r.km_per_day ? ` จากสิทธิ์ ${km(kmAllowed(r, at, agreedRule(r, s)) ?? 0)} กม.` : ' (ไม่จำกัดระยะทาง)'}</p>
      )}
      <Field label={`${word}เหลือ (%)`} required error={m.odo !== null && (m.used ?? 0) >= 0 ? m.error : ''} hint={had !== undefined && mode === 'done' ? `ตอนส่งรถ ${had}%${need !== null && need < had ? ` คืนได้ตั้งแต่ ${need}%` : ''}` : rule ? `ข้อตกลง: ${rule}` : undefined}>
        {p => (
          <div className="flex items-stretch gap-2">
            <button type="button" className="btn-secondary w-16 shrink-0" aria-label={`ลด${word}`} onClick={() => bump(ev ? -1 : -5)}><Minus {...ICON} /></button>
            <input {...p} className="input h-16 min-w-0 flex-1 text-center text-3xl font-bold tabular-nums" inputMode="numeric" autoComplete="off" maxLength={3} value={d.energy} onChange={e => patch({ energy: e.target.value.replace(/[^0-9๐-๙]/g, '') })} />
            <button type="button" className="btn-secondary w-16 shrink-0" aria-label={`เพิ่ม${word}`} onClick={() => bump(ev ? 1 : 5)}><Plus {...ICON} /></button>
          </div>
        )}
      </Field>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={`เลือกระดับ${word}`}>
        {(ev ? [[100, 'เต็ม'], [80, '80%'], [60, '60%'], [40, '40%']] as const : [[100, 'เต็ม'], [75, '3 ใน 4'], [50, 'ครึ่ง'], [25, '1 ใน 4']] as const).map(([n, t]) => <button key={n} type="button" className="choice" aria-pressed={pct === n} onClick={() => patch({ energy: String(n) })}>{t}</button>)}
      </div>
      {mode === 'done' && had !== undefined && need !== null && m.energy !== null && m.energy < had && (m.energy < need
        ? <Note tone="warn">{word}{need < had ? `ต่ำกว่า ${need}% ที่ตกลงไว้` : 'น้อยกว่าตอนส่ง'} ขาด {need - m.energy}%{s.energy_fee > 0 ? ' ระบบคิดเงินให้ในขั้นคิดเงิน' : ''}</Note>
        : <Note tone="ok">{word}เหลือ {need}% ขึ้นไปตามที่ตกลง ไม่คิดเงิน</Note>)}
    </div>
  )
}

export function ChecksStep({ x, patch }: StepProps) {
  const { mode, d, r, car, s } = x
  const items = checkItems(s, car.fuel), before = mode === 'done' ? r.out_info?.checks ?? [] : []
  const was = (name: string) => before.find(c => c.name === name && !c.ok)
  const set = (name: string, ok: boolean, note = '') => patch(v => ({ checks: items.flatMap(n => (n === name ? [{ name, ok, note }] : v.checks.filter(c => c.name === n))) }))
  const left = items.filter(n => !d.checks.some(c => c.name === n)).length
  return (
    <div className="space-y-4">
      <p className="text-gray-700">{mode === 'out' ? 'ตรวจพร้อมลูกค้า ถ้าทุกข้อเรียบร้อยแตะปุ่มเดียว แล้วแก้เฉพาะข้อที่ผิดปกติ' : 'ตรวจว่าของยังครบและใช้ได้เหมือนตอนส่ง แล้วแก้เฉพาะข้อที่ต่างไป'}</p>
      {/* เติมเฉพาะข้อที่ยังไม่ได้ตรวจ : ข้อที่จดว่าผิดปกติไว้แล้วต้องไม่หาย */}
      {left > 0 && <button type="button" className="btn-soft w-full min-h-[56px] text-base" onClick={() => patch(v => ({ checks: items.map(name => { const o = was(name); return v.checks.find(c => c.name === name) ?? { name, ok: !o, note: o?.note ?? '' } }) }))}><CheckCheck {...ICON} />{left < items.length ? (mode === 'out' ? 'ข้อที่เหลือปกติทั้งหมด' : 'ข้อที่เหลือเหมือนตอนส่ง') : mode === 'out' ? 'ปกติทั้งหมด' : 'เหมือนตอนส่งทั้งหมด'}</button>}
      <p className="text-sm text-gray-600" aria-live="polite">{left > 0 ? `เหลืออีก ${left} จาก ${items.length} ข้อ` : `ตรวจครบ ${items.length} ข้อแล้ว`}</p>
      <ul className="divide-y divide-gray-200">
        {items.map(name => {
          const c = d.checks.find(k => k.name === name), old = was(name)
          return (
            <li key={name} className="space-y-2 py-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1"><p className="break-words font-medium text-gray-900">{name}</p>{old && <p className="mt-0.5 break-words text-sm text-amber-800">มีอยู่แล้วตอนส่ง{old.note ? `: ${old.note}` : ''}</p>}</div>
                <button type="button" className="choice tone-leaf shrink-0" aria-pressed={c?.ok === true} aria-label={`${name} ปกติ`} onClick={() => set(name, true)}>ปกติ</button>
                <button type="button" className="choice tone-cherry shrink-0" aria-pressed={c?.ok === false} aria-label={`${name} ผิดปกติ`} onClick={() => set(name, false, c?.note || old?.note)}>ผิดปกติ</button>
              </div>
              {c && !c.ok && <input className={clsx('input', !c.note?.trim() && 'border-red-300')} maxLength={200} value={c.note ?? ''} aria-label={`${name} ผิดปกติอย่างไร`} placeholder="ผิดปกติอย่างไร เช่น หาย แตก ใช้ไม่ได้" onChange={e => set(name, false, e.target.value)} />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
