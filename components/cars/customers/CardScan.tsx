'use client'
// อ่านเลขบัตรและที่อยู่จากรูปบัตรประชาชน แล้วเติมลงฟอร์มลูกค้า (อ่านในเครื่อง ไม่ส่งรูปออกไปไหน — lib/idCardBrowser.ts)
// ช่องที่ว่าง = เติมให้ ; ช่องที่มีค่าอยู่แล้วและไม่ตรงกับบัตร = ไม่ทับ ให้คนเลือกเอง ; ไม่บันทึกให้เอง
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, ScanLine } from 'lucide-react'
import { carFileUrls } from '@/lib/carsFiles'
import { readCardPhoto } from '@/lib/idCardBrowser'
import { ICON_SM } from '@/components/theme/icons'
import { cardFill, type CardFill, type CustomerForm } from './customerModel'

type Now = Pick<CustomerForm, 'id_no' | 'address'>
type State = { at: 'idle' } | { at: 'busy' } | { at: 'fail'; text: string } | { at: 'done'; fill: CardFill }
const LABEL = { id_no: 'เลขบัตร', address: 'ที่อยู่' } as const

export default function CardScan({ file, path, now, disabled, onFill, onReading }: {
  file: File | null       // เพิ่งเลือก: อ่านจากไฟล์เดิมที่ยังไม่ย่อ
  path: string | null     // รูปที่เก็บไว้แล้ว
  now: Now
  disabled: boolean
  onFill(p: Partial<Now>): void
  onReading(on: boolean): void // กำลังอ่านอยู่: กดบันทึกตอนนี้ช่องที่ว่างจะยังไม่ได้เติม
}) {
  const [s, setS] = useState<State>({ at: 'idle' })
  const latest = useRef({ now, onFill, onReading })
  latest.current = { now, onFill, onReading }
  const busy = s.at === 'busy'
  useEffect(() => { latest.current.onReading(busy); return () => latest.current.onReading(false) }, [busy])
  const run = useRef<AbortController | null>(null)

  async function read() {
    run.current?.abort()
    const me = new AbortController()
    run.current = me
    setS({ at: 'busy' })
    try {
      let photo: Blob | null = file
      if (!photo && path) {
        const url = (await carFileUrls([path]))[path], res = url ? await fetch(url, { signal: me.signal }).catch(() => null) : null
        if (!res?.ok) throw new Error('เปิดรูปบัตรไม่ได้ เช็กอินเทอร์เน็ตแล้วกดอีกครั้ง')
        photo = await res.blob()
      }
      if (!photo) return
      const got = await readCardPhoto(photo, me.signal)
      if (me.signal.aborted) return
      const fill = cardFill(latest.current.now, got) // เทียบกับค่าในช่องตอนนี้ (พิมพ์เองระหว่างรอ = ไม่ทับ)
      if (Object.keys(fill.put).length > 0) latest.current.onFill(fill.put)
      setS({ at: 'done', fill })
    } catch (e) {
      if (!me.signal.aborted) setS({ at: 'fail', text: e instanceof Error ? e.message : 'อ่านบัตรไม่สำเร็จ' })
    }
  }
  const start = useRef(read)
  start.current = read
  // เลือกรูปใหม่ = อ่านทันที ; เปิดฟอร์มที่มีรูปแล้วแต่ยังไม่มีทั้งเลขและที่อยู่ = อ่านให้เลย
  const auto = useRef(!file && !!path && !now.id_no.trim() && !now.address.trim())
  useEffect(() => {
    if (file || auto.current) { auto.current = false; void start.current() }
    return () => run.current?.abort()
  }, [file])

  const again = (label: string) => <button type="button" className="btn-secondary" disabled={disabled} onClick={() => void read()}><ScanLine {...ICON_SM} />{label}</button>
  if (s.at === 'idle') return again('ดึงเลขบัตรและที่อยู่จากรูป')
  if (s.at === 'busy') return <div className="alert-info" role="status"><Loader2 {...ICON_SM} className="animate-spin" /><p className="min-w-0">กำลังอ่านเลขบัตรและที่อยู่จากรูป ครั้งแรกในเครื่องนี้อาจใช้เวลาถึง 1 นาที พิมพ์ช่องอื่นไปก่อนได้</p></div>
  if (s.at === 'fail') return <div className="space-y-2"><div className="alert-warn" role="status"><AlertTriangle {...ICON_SM} /><p className="min-w-0">{s.text}</p></div>{again('อ่านอีกครั้ง')}</div>

  const { put, clash, same, doubt, miss } = s.fill, filled = (['id_no', 'address'] as const).filter(k => k in put)
  const warn = doubt.length > 0 || miss.length > 0
  const quiet = filled.length === 0 && same.length === 0 && !warn // มีแต่ช่องที่ต้องเลือก: ไม่มีอะไรจะบอกเพิ่ม
  return (
    <div className="space-y-2">
      {!quiet && <div className={warn ? 'alert-warn' : 'alert-ok'} role="status">
        {warn ? <AlertTriangle {...ICON_SM} /> : <CheckCircle2 {...ICON_SM} />}
        <div className="min-w-0 space-y-1">
          {miss.length === 2 ? <p>อ่านจากรูปนี้ไม่ออก ถ่ายใหม่ให้บัตรเต็มกรอบ ไม่เอียง ไม่มีแสงสะท้อน หรือพิมพ์เอง</p> : (
            <>
              {filled.length > 0 && <p><b>เติม{filled.map(k => LABEL[k]).join('และ')}จากรูปแล้ว</b> เทียบกับบัตรก่อนบันทึก</p>}
              {same.length > 0 && <p>{same.map(k => LABEL[k]).join('และ')}ในรูปตรงกับที่กรอกไว้</p>}
              {doubt.map(k => <p key={k}>{k === 'id_no' ? 'เลขบัตรอ่านไม่ชัด ดูทีละหลักอีกครั้ง' : 'ที่อยู่มีจุดที่ไม่แน่ใจ ดูบ้านเลขที่ หมู่ ซอย ถนน และตำบลอีกครั้ง'}</p>)}
              {miss.map(k => <p key={k}>{LABEL[k]}ในรูปอ่านไม่ออก {now[k].trim() ? 'เทียบกับบัตรเอง' : 'พิมพ์เอง'}</p>)}
            </>
          )}
        </div>
      </div>}
      {clash.map(c => (
        <div key={c.k} className="panel space-y-2 p-3 text-sm">
          <p className="break-words"><b>{LABEL[c.k]}ในรูปไม่ตรงกับที่กรอกไว้</b> ในรูปอ่านได้ {c.got}</p>
          <button type="button" className="btn-secondary" disabled={disabled} onClick={() => { onFill({ [c.k]: c.got }); setS({ at: 'done', fill: { ...s.fill, put: { ...put, [c.k]: c.got }, clash: clash.filter(x => x.k !== c.k) } }) }}>ใช้ตามรูปบัตร</button>
        </div>
      ))}
      {again('อ่านอีกครั้ง')}
    </div>
  )
}
