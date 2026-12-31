'use client'
// พนักงานกำลังส่งหรือรับรถ: ลูกค้าเห็นทีละขั้นตามจริง แล้วเซ็นรับรถ/รับทราบตอนคืนรถบนมือถือตัวเอง
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import clsx from 'clsx'
import { Camera, Check, Circle, KeyRound, Loader2, PenLine } from 'lucide-react'
import SignaturePad from '@/components/cars/kit/Signature'
import { Field } from '@/components/cars/kit/ui'
import { ICON_SM } from '@/components/theme/icons'
import { inked } from '@/lib/cars'
import type { MyCar } from '@/lib/carsLink'
import type { LiveStep, MyLive } from '@/lib/carsLive'
import { Fact, Message, Section } from './parts'
import { BigPhoto, Tile, listOf, type Photo } from './PhotosCard'
import PinStep from './PinStep'
import { signerOf } from './portalModel'
import { useBackClose } from './useBack'
import type { LiveApi } from './useLive'
import type { MyCarApi } from './useMyCar'

function Step({ s }: { s: LiveStep }) {
  const state = s.s === 'done' ? 'เสร็จแล้ว' : s.s === 'now' ? 'กำลังทำ' : 'ยังไม่ถึง'
  return (
    <li className="flex items-start gap-3 py-2">
      <span aria-hidden="true" className={clsx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full', s.s === 'done' ? 'bg-green-700 text-white' : s.s === 'now' ? 'text-brand-700' : 'text-gray-400')}>
        {s.s === 'done' ? <Check size={16} strokeWidth={2.6} /> : s.s === 'now' ? <Loader2 size={22} strokeWidth={2.2} className="animate-spin" /> : <Circle size={20} strokeWidth={1.8} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={clsx('block break-words text-base', s.s === 'now' ? 'font-semibold text-gray-900' : s.s === 'done' ? 'text-gray-900' : 'text-gray-600')}>{s.t}<span className="sr-only"> {state}</span></span>
        {s.d && <span className="block break-words text-sm text-gray-600">{s.d}</span>}
      </span>
    </li>
  )
}

/** รูปที่พนักงานถ่ายไว้แล้ว: โหลดเมื่อกดดู และเมื่อมีรูปเพิ่มระหว่างเปิดดูอยู่ */
function Shots({ count, load }: { count: number; load: LiveApi['shots'] }) {
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<Photo[] | null>(null)
  const [error, setError] = useState('')
  const [big, setBig] = useState<{ alt: string; url: string } | null>(null)
  const seq = useRef(0)
  const close = useCallback(() => setBig(null), [])
  useBackClose(big !== null, close)
  const read = useCallback(async () => {
    const my = ++seq.current
    const res = await load()
    if (my !== seq.current) return
    setError(res.ok ? '' : res.message)
    if (res.ok) setList(listOf((res.data as { list?: unknown } | null)?.list))
  }, [load])
  useEffect(() => { if (open) void read(); return () => { seq.current++ } }, [open, count, read])
  if (count === 0) return null
  return (
    <div className="space-y-3">
      <button type="button" className="btn-secondary w-full" aria-expanded={open} onClick={() => setOpen(v => !v)}><Camera {...ICON_SM} />{open ? 'ซ่อนรูป' : `ดูรูปรถที่ถ่ายไว้ (${count} รูป)`}</button>
      {open && error && <><Message tone="err">{error}</Message><button type="button" className="btn-secondary w-full" onClick={() => void read()}>โหลดรูปอีกครั้ง</button></>}
      {open && !list && !error && <p role="status" className="flex items-center gap-2 text-base text-gray-700"><Loader2 {...ICON_SM} className="animate-spin" />กำลังโหลดรูป</p>}
      {open && list && <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{list.map((p, i) => <li key={`${p.spot}-${i}`} className="min-w-0"><Tile key={p.url} photo={p} alt={p.spot || `รูปที่ ${i + 1}`} onOpen={setBig} onBroken={() => {}} /></li>)}</ul>}
      {big && <BigPhoto {...big} onClose={close} />}
    </div>
  )
}

/** อยู่ต่อแม้เปิดหน้าสัญญาแล้วกลับมา ; shown = ชุดล่าสุดที่ขึ้นให้เซ็น, changed = เคยขึ้นชุดอื่นมาก่อน */
export interface LiveKeep { side: string; shown: string; changed: boolean; key: string; name: string; ink: string; agree: boolean }
export const newKeep = (side = ''): LiveKeep => ({ side, shown: '', changed: false, key: '', name: '', ink: '', agree: false })

/** ช่องเซ็น : key = ชุดข้อมูลที่เห็นอยู่ พนักงานแก้ข้อมูล = เริ่มเซ็นใหม่ */
function Sign({ live, who, api, preview, keep }: { live: MyLive; who: { company: boolean; name: string }; api: Pick<LiveApi, 'receive' | 'offline'>; preview: boolean; keep: MutableRefObject<LiveKeep> }) {
  const mine = keep.current.key === live.key
  const [name, setName] = useState(mine ? keep.current.name : who.name)
  const [ink, setInk] = useState(mine ? keep.current.ink : '')
  const [agree, setAgree] = useState(mine && keep.current.agree)
  useEffect(() => { Object.assign(keep.current, { key: live.key, name, ink, agree }) }, [keep, live.key, name, ink, agree])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const lock = useRef(false), alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const out = live.side === 'out'
  async function send() {
    if (lock.current) return
    const wrong = !agree ? 'ติ๊กรับทราบก่อน' : !name.trim() ? 'ใส่ชื่อผู้เซ็น' : !inked(ink) ? 'เซ็นชื่อในช่องลายเซ็นก่อน' : ''
    if (wrong) { setMsg(wrong); return }
    lock.current = true
    setBusy(true)
    setMsg('')
    const res = await api.receive({ key: live.key, name: name.trim(), sign: ink })
    lock.current = false
    if (!alive.current) return
    setBusy(false)
    if (!res.ok) setMsg(res.message)
  }
  if (preview) return <Message tone="info">หน้าตัวอย่างของร้าน เซ็นแทนลูกค้าไม่ได้</Message>
  return (
    <div className="space-y-4 border-t border-gray-200 pt-4">
      <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-base text-gray-900">
        <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-brand-600" checked={agree} disabled={busy} onChange={e => { setAgree(e.target.checked); setMsg('') }} />
        <span className="min-w-0">{live.doc?.ack}</span>
      </label>
      <Field label="ชื่อผู้เซ็น" hint={who.company ? 'ใส่ชื่อคนที่เซ็นแทนบริษัท' : undefined}>{p => <input {...p} className="input md:text-base" value={name} maxLength={120} autoComplete="off" disabled={busy} onChange={e => { setName(e.target.value); setMsg('') }} />}</Field>
      <SignaturePad label="ลายเซ็นของคุณ" value={ink} disabled={busy} onChange={v => { setInk(v); setMsg('') }} />
      <p className="text-sm text-gray-600">เมื่อกดส่ง ระบบจะเก็บเวลา หมายเลข IP และชนิดอุปกรณ์ที่ใช้ ไว้เป็นหลักฐานการเซ็น</p>
      {msg && <Message tone="err">{msg}</Message>}
      <button type="button" className="btn-primary min-h-[52px] w-full text-base" disabled={busy} onClick={() => void send()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <PenLine {...ICON_SM} />}{busy ? 'กำลังส่ง' : out ? 'เซ็นรับรถ' : 'เซ็นรับทราบการคืนรถ'}</button>
      {api.offline && <Lost />}
    </div>
  )
}

const Lost = () => <Message tone="warn">อินเทอร์เน็ตหลุด กำลังต่อใหม่ให้เอง</Message>

export default function LiveCard({ rent: r, live, api, pin, preview, keep }: { rent: MyCar; live: MyLive; api: LiveApi; pin: Pick<MyCarApi, 'checkPin'>; preview: boolean; keep: MutableRefObject<LiveKeep> }) {
  const out = live.side === 'out', open = r.pin === 'ok' && live.doc !== null, doc = live.doc
  const canSign = open && live.ready && !live.signed
  const [changed, setChanged] = useState(keep.current.side === live.side && keep.current.changed)
  const form = useRef<HTMLDivElement>(null), end = useRef<HTMLDivElement>(null), had = useRef(false)
  useEffect(() => { // เซ็นเสร็จ ช่องเซ็นหายไป หน้าจะเลื่อนไปที่อื่น : พากลับมาที่ข้อความว่าเซ็นแล้ว
    if (had.current && live.signed) end.current?.scrollIntoView({ block: 'center' })
    had.current = canSign
  }, [canSign, live.signed])
  useEffect(() => { // ชุดใหม่ขึ้นให้เซ็น = พาไปที่ช่องเซ็น 1 ครั้ง ; เคยขึ้นชุดอื่นมาก่อน = บอกให้อ่านใหม่
    if (keep.current.side !== live.side) keep.current = newKeep(live.side)
    const k = keep.current
    if (!canSign || k.shown === live.key) return
    k.changed = k.shown !== ''
    k.shown = live.key
    setChanged(k.changed)
    form.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [canSign, live.key, live.side, keep])
  return (
    <Section id="live" icon={KeyRound} title={out ? 'พนักงานกำลังส่งรถให้คุณ' : 'พนักงานกำลังตรวจรับรถคืน'}>
      <p className="text-base text-gray-700">หน้านี้อัปเดตเองตามที่พนักงานทำ</p>
      {api.offline && !canSign && <Lost />}
      <ol className="divide-y divide-gray-100" aria-label="ขั้นตอน">{live.steps.map(s => <Step key={s.k} s={s} />)}</ol>
      {!open || !doc ? (
        <div className="space-y-2 border-t border-gray-200 pt-4">
          <p className="text-base font-semibold text-gray-900">{out ? 'ใส่เบอร์เพื่อดูสภาพรถและเซ็นรับรถ' : 'ใส่เบอร์เพื่อดูผลการตรวจและเซ็นรับทราบ'}</p>
          <PinStep locked={r.pin === 'locked'} onCheck={pin.checkPin} />
        </div>
      ) : (
        <>
          <Shots count={live.photos} load={api.shots} />
          {!live.ready && !live.signed && live.notes.length > 0 && <div className="space-y-1 text-base text-gray-900">{live.notes.map(n => <p key={n} className="whitespace-pre-line break-words">{n}</p>)}</div>}
          {live.signed ? <div ref={end}><Message tone="ok">{`${live.sign ? `${live.sign.name} เซ็นแล้ว` : 'เซ็นแล้ว'} รอพนักงานกดยืนยัน`}</Message></div>
            : !live.ready ? <p className="text-base text-gray-700">พนักงานตรวจครบแล้ว ช่องเซ็นจะขึ้นตรงนี้</p> : (
              <div ref={form} className="scroll-mt-20 space-y-4 border-t border-gray-200 pt-4">
                <h3 className="text-lg font-semibold text-gray-900">{out ? 'อ่านแล้วเซ็นรับรถ' : 'อ่านแล้วเซ็นรับทราบ'}</h3>
                {changed && <Message tone="warn">พนักงานเพิ่งแก้ข้อมูล อ่านอีกครั้งก่อนเซ็น</Message>}
                <dl className="divide-y divide-gray-100">{doc.rows.map(([k, v]) => <Fact key={k} label={k}><span className="whitespace-pre-line">{v}</span></Fact>)}</dl>
                {doc.money.length > 0 && (
                  <div className="space-y-1 border-t border-gray-200 pt-4">
                    <h4 className="text-base font-semibold text-gray-900">สรุปเงิน</h4>
                    <dl>{doc.money.map(([k, v], i) => <div key={i} className="flex justify-between gap-3 py-1.5 text-base"><dt className="min-w-0 break-words text-gray-700">{k}</dt><dd className="money whitespace-nowrap font-semibold text-gray-900">{v}</dd></div>)}</dl>
                  </div>
                )}
                {!out && doc.money.length === 0 && <p className="text-base text-gray-900">ไม่มีเงินต้องจ่ายเพิ่มหรือคืน</p>}
                {doc.lines.length > 0 && <ul className="list-disc space-y-1.5 border-t border-gray-200 pl-5 pt-4 text-base text-gray-900">{doc.lines.map(l => <li key={l} className="break-words">{l}</li>)}</ul>}
                <Sign key={live.key} live={live} who={r.snap ? signerOf(r.snap, r.name) : { company: false, name: r.name }} api={api} preview={preview} keep={keep} />
              </div>
            )}
        </>
      )}
    </Section>
  )
}
