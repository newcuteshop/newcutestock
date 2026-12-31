'use client'
// ขั้นของงานรับรถคืน: ความเสียหาย · คิดเงินและคืนประกัน
import { useState } from 'react'
import clsx from 'clsx'
import { CircleSlash, Hammer, RotateCcw } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import QrImage from '@/components/rental/QrImage'
import PhotoPicker from '@/components/cars/kit/Photos'
import { ClipsButton } from '@/components/cars/kit/Videos'
import { LinesEditor, newLine } from '@/components/cars/kit/ui'
import { CAR_PAY_METHOD_LABEL, energyNeed, sumLines, type CarPayMethod, type Rental } from '@/lib/cars'
import { baht } from '@/lib/format'
import { parseMoneyInput } from '@/lib/money'
import { isValidPromptPayId, promptPayPayload } from '@/lib/promptpay'
import { BigTick, MarkList, Note, newMark, newScratch, useBusyAny, type StepProps } from './parts'
import SlipNotice from './SlipNotice'
import { cashDeposit, cashKey, energyWord, liveMarks, meterOf, returnMoney, scratchOf, shopLines, type Cash } from './model'

export function DamageStep({ x, patch, queue }: StepProps) {
  const { d, r } = x, fee = scratchOf(x)
  const before = r.out_info?.checks ?? []
  // ข้อที่ตอนส่งปกติแต่ตอนนี้ไม่ปกติ : เสนอเพิ่มเป็นรายการเสียหาย
  const found = d.checks.filter(c => !c.ok && before.find(b => b.name === c.name)?.ok !== false).map(c => ({ name: c.name, text: `${c.name}${c.note?.trim() ? `: ${c.note.trim()}` : ''}` }))
  const left = found.filter(t => !d.marks.some(m => (m.from ? m.from === t.name : m.note === t.text))) // แก้ข้อความทีหลังได้ ไม่ถูกเสนอซ้ำ
  const marks = liveMarks('done', d).filter(m => m.scratch), sum = marks.reduce((n, m) => n + (parseMoneyInput(m.amount) ?? 0), 0)
  return (
    <div className="space-y-4">
      {r.out_info?.damage?.trim() && <Note><span className="font-semibold">รอยเดิมตอนส่งรถ ไม่คิดเงิน:</span> {r.out_info.damage}</Note>}
      <ClipsButton videos={r.out_info?.videos} label="วิดีโอตอนส่งรถ" />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="choice tone-leaf min-h-[96px] text-base" aria-pressed={d.noDamage} onClick={() => patch({ noDamage: true })}><CircleSlash {...ICON} />ไม่มีรอยหรือความเสียหายใหม่</button>
        <button type="button" className="choice tone-cherry min-h-[96px] text-base" aria-pressed={!d.noDamage && d.marks.length > 0} onClick={() => patch(v => ({ noDamage: false, marks: v.marks.length > 0 ? v.marks : [fee > 0 ? newScratch(fee) : newMark()] }))}><Hammer {...ICON} />{fee > 0 ? 'มีรอยใหม่หรือเสียหาย' : 'มีความเสียหาย'}</button>
      </div>
      {left.length > 0 && (
        <Note tone="warn">
          <p className="font-semibold">ขั้นตรวจรถพบของผิดปกติ</p>
          <ul className="mt-1 space-y-2">{left.map(t => <li key={t.name} className="break-words">{t.text}<button type="button" className="btn-secondary mt-1 w-full" onClick={() => patch(v => ({ noDamage: false, marks: [...v.marks.filter(m => m.note || m.photos.length > 0), newMark(t.text, t.name)] }))}>เพิ่มเป็นรายการเสียหาย</button></li>)}</ul>
        </Note>
      )}
      {!d.noDamage && d.marks.length > 0 && (
        <>
          <Note>{fee > 0 ? `รอยขีดข่วนใหม่ คิดค่าซ่อมรอยละ ${baht(fee)} ตามที่ลูกค้าเซ็นตกลงไว้ ชี้รอยและเปิดรูปหรือวิดีโอตอนส่งให้ลูกค้าดูก่อน ส่วนรอยบุบ แตก หรือต้องเปลี่ยนชิ้นส่วน คิดตามใบเสนอราคาหรือบิล ไม่คิดซ้ำกับค่ารอย` : 'หักเงินได้เฉพาะค่าซ่อมจริงที่มีหลักฐาน เช่น ใบเสนอราคาหรือบิล ให้ลูกค้าดูรูปหรือวิดีโอตอนส่งเทียบกับตอนนี้ด้วยกัน'}{r.deductible > 0 ? ` กรณีเคลมประกันภัย สัญญาตกลงค่าเสียหายส่วนแรกไว้ ${baht(r.deductible)}` : ''}</Note>
          <MarkList x={x} patch={patch} queue={queue} />
          {marks.length > 0 && <p className="flex items-baseline justify-between gap-3 border-t border-gray-300 pt-3 text-gray-900" aria-live="polite"><span className="font-semibold">รอยใหม่ {marks.length} รอย รวม</span><span className="money text-2xl font-bold">{baht(sum)}</span></p>}
        </>
      )}
    </div>
  )
}

function CashBox({ r, value, onChange, onBusy, qr, laterLabel }: { r: Rental; value: Cash; onChange(p: Partial<Cash>): void; onBusy(b: boolean): void; qr?: string; laterLabel?: string }) {
  const methods: CarPayMethod[] = ['transfer', 'cash', 'card', 'other']
  const pick = (p: Partial<Cash>) => { onBusy(false); onChange(p) } // ช่องสลิปอาจหายไปกลางการอัปโหลด
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="จ่ายแบบไหน">
        {methods.map(m => <button key={m} type="button" className="chip-toggle justify-center" aria-pressed={!value.later && value.method === m} onClick={() => pick({ method: m, later: false })}>{CAR_PAY_METHOD_LABEL[m]}</button>)}
        {laterLabel && <button type="button" className="chip-toggle col-span-2 justify-center" aria-pressed={value.later} onClick={() => pick({ later: true })}>{laterLabel}</button>}
      </div>
      {!value.later && qr && value.method === 'transfer' && <div className="flex justify-center"><QrImage text={qr} size={180} label="ให้ลูกค้าสแกนพร้อมเพย์" /></div>}
      {!value.later && value.method !== 'cash' && <div><span className="field-label">รูปสลิป</span><PhotoPicker folder="pay" ownerId={r.id} max={1} alt="สลิป" addLabel="แนบสลิป" value={value.slip} onBusy={onBusy} onChange={slip => onChange({ slip })} /></div>}
    </div>
  )
}

const Sum = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={clsx('flex justify-between gap-3 py-1', strong && 'border-t border-gray-300 pt-2 text-lg font-bold')}><dt>{label}</dt><dd className="money whitespace-nowrap">{value}</dd></div>
)

export function ChargeStep({ x, patch, boot, onRental, onBusy }: StepProps) {
  const { d, r, car, s } = x
  const mark = useBusyAny(onBusy)
  const m = returnMoney(d, r, car, s)
  const fixed = x.driver ? shopLines(d) : [], own = d.lines.filter(l => !fixed.includes(l)) // คนส่งรถแก้บรรทัดที่ร้านใส่ไม่ได้
  const [more, setMore] = useState(own.length > 0)
  const presets = [{ name: 'ค่าทำความสะอาด', amount: s.clean_fee }, { name: 'ค่ากำจัดกลิ่นบุหรี่', amount: s.smoke_fee }].filter(p => p.amount > 0)
  // แบต/น้ำมันกลับมาน้อยกว่าที่ต้องคืน แต่ร้านไม่ได้ตั้งราคาต่อ 1% ไว้: เตือนให้ใส่ค่าเติมตามจริง
  const word = energyWord(car.fuel), had = r.out_info?.energy, need = energyNeed(r.out_info, s, car.fuel), got = meterOf('done', d, r, car).energy
  const short = need !== null && got !== null && got < need && !m.auto.some(c => c.key === 'energy') && !d.lines.some(l => l.name.startsWith('ค่าเติม')) ? need - got : 0
  const setAuto = (key: (typeof m.auto)[number]['key'], base: number, amount: string) => patch(v => ({ auto: { ...v.auto, [key]: { amount, base } } }))
  const givesBack = m.back > 0 || m.refund > 0, key = cashKey(m)
  const moved = (['rent', 'deposit_out', 'refund'] as const).map(k => m.pay.find(p => p.kind === k)?.amount ?? 0), out = moved[1] + moved[2]
  return (
    <div className="space-y-5">
      <SlipNotice r={r} boot={boot} driver={x.driver} onRental={onRental} />
      {m.early > 0 && (
        <section className="space-y-2">
          <h3 className="section-title">ลูกค้าคืนก่อนกำหนด</h3>
          <p className="text-sm text-gray-600">จองไว้ {r.days} วัน ใช้จริง {m.early} วัน กฎหมายให้คืนค่าเช่าส่วนที่ไม่ได้ใช้</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="choice min-h-[64px]" aria-pressed={d.days === 'less'} onClick={() => patch({ days: 'less' })}>คิด {m.early} วัน<span className="text-xs">ลด {baht((r.days - m.early) * r.day_price)}</span></button>
            <button type="button" className="choice min-h-[64px]" aria-pressed={d.days === 'full'} onClick={() => patch({ days: 'full' })}>คิดเต็ม {r.days} วัน<span className="text-xs">ลูกค้าตกลงแล้ว</span></button>
          </div>
        </section>
      )}
      {(m.auto.length > 0 || m.damages.length > 0) && (
        <section className="space-y-2">
          <h3 className="section-title">ค่าใช้จ่ายที่ต้องเก็บเพิ่ม</h3>
          {m.auto.map(c => (
            <div key={c.key} className="panel p-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1"><p className="break-words font-semibold text-gray-900">{c.name}</p><p className="break-words text-sm text-gray-600">{c.why}</p></div>
                {c.on
                  ? <input className="input w-28 shrink-0 text-right font-semibold tabular-nums" inputMode="decimal" maxLength={12} aria-label={`จำนวนเงิน ${c.name}`} value={c.text} onChange={e => setAuto(c.key, c.amount, e.target.value)} />
                  : <span className="shrink-0 font-semibold text-gray-600">ไม่คิด</span>}
              </div>
              <button type="button" className="btn-ghost mt-1 w-full" onClick={() => setAuto(c.key, c.amount, c.on ? '' : String(c.amount))}>{c.on ? 'ไม่คิดรายการนี้' : <><RotateCcw {...ICON_SM} />คิด {baht(c.amount)}</>}</button>
            </div>
          ))}
          {m.damages.map((l, i) => <div key={i} className="panel flex justify-between gap-3 p-3"><span className="min-w-0 break-words text-gray-900">{l.name}</span><span className="money whitespace-nowrap font-semibold">{baht(l.amount)}</span></div>)}
        </section>
      )}
      <section className="space-y-2">
        <h3 className="section-title">รายการอื่น</h3>
        {short > 0 && (
          <Note tone="warn">{word}{need === had ? 'น้อยกว่าตอนส่ง' : `ต่ำกว่า ${need}% ที่ตกลงไว้ ขาด`} {short}% เก็บได้เท่าที่เติมจริง
            <button type="button" className="btn-secondary mt-2 w-full" onClick={() => { setMore(true); patch({ lines: [...d.lines.filter(l => l.name.trim() || l.amount.trim()), newLine(`ค่าเติม${word} ${short}%`)] }) }}>ใส่ค่าเติม{word}</button>
          </Note>
        )}
        {fixed.map(l => <div key={l.key} className="panel flex justify-between gap-3 p-3"><span className="min-w-0 text-gray-900"><span className="block break-words">{l.name}</span><span className="block text-sm text-gray-600">ร้านใส่ไว้ แก้ได้ที่ร้าน</span></span><span className="money whitespace-nowrap font-semibold">{baht(Number(l.amount))}</span></div>)}
        {more || own.length > 0 ? <LinesEditor lines={own} onChange={lines => patch({ lines: [...fixed, ...lines] })} presets={presets} /> : <button type="button" className="btn-dashed w-full" onClick={() => setMore(true)}>เพิ่มค่าทำความสะอาด ค่ากลิ่นบุหรี่ หรืออื่นๆ</button>}
      </section>
      {m.error && <Note tone="err">{m.error}</Note>}
      <dl className="panel p-4 text-gray-800" aria-live="polite">
        <Sum label={`ค่าเช่าและบริการ (${m.days} วัน)`} value={baht(m.total - sumLines(m.charges))} />
        {m.charges.length > 0 && <Sum label="เก็บเพิ่มวันนี้" value={baht(sumLines(m.charges))} />}
        <Sum label="จ่ายมาแล้ว" value={`-${baht(r.paid)}`} />
        <Sum strong label={m.due < 0 ? 'ต้องคืนค่าเช่า' : 'ลูกค้ายังค้าง'} value={baht(Math.abs(m.due))} />
        <Sum label="เงินประกันที่ถืออยู่" value={baht(m.held)} />
      </dl>
      {m.due > 0.005 && m.held > 0.005 && (
        <section className="space-y-2">
          <h3 className="section-title">เงินที่ค้าง เก็บจากไหน</h3>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="choice min-h-[64px]" aria-pressed={d.split === 'use'} onClick={() => patch({ split: 'use' })}>หักจากเงินประกัน</button>
            <button type="button" className="choice min-h-[64px]" aria-pressed={d.split === 'pay'} onClick={() => patch(v => ({ split: 'pay', more: { ...v.more, later: false } }))}>ลูกค้าจ่ายแยก คืนประกันเต็ม</button>
          </div>
          {m.use > 0 && <p className="text-sm text-gray-600">หัก {baht(m.use)} จากประกัน ต้องมีหลักฐานให้ลูกค้าดู เช่น รูป เลขไมล์ หรือใบเสนอราคา</p>}
        </section>
      )}
      {m.more > 0 && (
        <section className="card space-y-3 border-amber-300 p-4">
          <p className="flex items-baseline justify-between gap-3"><span className="font-semibold">เก็บเพิ่มจากลูกค้า</span><span className="money text-2xl font-bold">{baht(m.more)}</span></p>
          <CashBox r={r} onBusy={b => mark('more', b)} value={d.more} onChange={p => patch(v => ({ more: { ...v.more, ...p } }))} laterLabel={d.split === 'use' ? 'ยังไม่ได้เก็บ ให้ค้างไว้ก่อน' : undefined} qr={isValidPromptPayId(s.promptpay) ? promptPayPayload(s.promptpay, m.more) : undefined} />
        </section>
      )}
      {givesBack && (
        <section className="card space-y-3 border-brand-300 p-4">
          <p className="flex items-baseline justify-between gap-3"><span className="font-semibold">คืนให้ลูกค้า</span><span className="money text-2xl font-bold">{baht(m.back + m.refund)}</span></p>
          {m.refund > 0 && <p className="text-sm text-gray-600">ประกัน {baht(m.back)} และค่าเช่าที่เกิน {baht(m.refund)}</p>}
          <CashBox r={r} onBusy={b => mark('back', b)} value={d.back} onChange={p => patch(v => ({ back: { ...v.back, ...p } }))} laterLabel="ยังไม่ได้คืนวันนี้" />
          {m.back > 0 && (cashDeposit(r)
            ? <Note tone={d.back.later ? 'err' : 'info'}>ประกันที่รับเป็นเงินสดหรือโอน กฎหมายให้คืนภายในวันที่รับรถคืน{d.back.later ? ' โทรให้ร้านโอนคืนวันนี้' : ''}</Note>
            : <Note>ประกันที่รับผ่านบัตรเครดิต คืนได้ภายใน {s.deposit_return_days} วัน</Note>)}
        </section>
      )}
      {m.more === 0 && !givesBack && <Note tone="ok">เงินลงตัวแล้ว ไม่มีเงินต้องเก็บหรือคืน</Note>}
      <BigTick on={d.moneyOk === key} onToggle={() => patch({ moneyOk: d.moneyOk === key ? '' : key })}
        title={[moved[0] > 0 && `เก็บเงินแล้ว ${baht(moved[0])}`, out > 0 && `คืนเงินลูกค้าแล้ว ${baht(out)}`].filter(Boolean).join(' และ') || 'ยอดเงินถูกต้องแล้ว'} sub="ติ๊กเมื่อลูกค้าเห็นยอดและตกลงแล้ว" />
    </div>
  )
}
