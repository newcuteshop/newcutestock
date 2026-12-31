'use client'
// หน้าย่อยของสัญญา: ใส่เบอร์ → อ่านทั้งฉบับ → เซ็น → เก็บสำเนา (โหลดเมื่อเปิดครั้งแรก หน้าหลักจึงเบา)
// ลายเซ็นผูกกับฉบับที่อ่าน (contract.key): ร้านเปลี่ยนสัญญา = อ่านและเซ็นใหม่ ; ส่งไม่สำเร็จ = ทุกอย่างยังอยู่ กดซ้ำได้ (id เดิม ไม่เซ็นซ้ำ)
import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { ChevronLeft } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import type { MyCar } from '@/lib/carsLink'
import { newUuid } from '@/lib/products'
import { Message } from './parts'
import PinStep from './PinStep'
import { signedDoc, signProblem, waiting, type ContractPage, type SignDraft } from './portalModel'
import SignedContract from './SignedContract'
import SignForm from './SignForm'
import type { MyCarApi } from './useMyCar'

const blank = (key: string, name: string | null = null): SignDraft => ({ id: newUuid(), key, read: false, agree: false, ink: '', name })
const CHANGED = 'ร้านแก้ไขสัญญาแล้ว กรุณาอ่านฉบับล่าสุดก่อนเซ็น'

/** keep = ที่เก็บร่างซึ่งอยู่นอกหน้าย่อยนี้: กดกลับแล้วเข้าใหม่ ที่อ่าน ติ๊ก และเซ็นไว้ยังอยู่ (โหลดหน้าใหม่ = เริ่มใหม่) */
export default function ContractView({ rent: r, api, page: { prev, save }, preview, keep, onBack }: {
  rent: MyCar; api: Pick<MyCarApi, 'checkPin' | 'sign'>; page: ContractPage; preview: boolean; keep: MutableRefObject<SignDraft | null>; onBack(): void
}) {
  const [draft, setDraft] = useState(() => keep.current ?? blank(r.contract.key))
  if (!prev) keep.current = draft
  const [msg, setMsg] = useState<{ tone: 'warn' | 'err'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [fresh, setFresh] = useState(false) // เพิ่งเซ็นเสร็จในรอบนี้
  const lock = useRef(false)
  const alive = useRef(true)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    alive.current = true
    title.current?.focus({ preventScroll: true })
    return () => { alive.current = false }
  }, [])

  const wait = !prev && waiting(r) // เลยเวลาเก็บคิวระหว่างเซ็น: ยังอยู่หน้านี้ เซิร์ฟเวอร์เป็นคนบอก
  // สัญญาเปลี่ยนฉบับระหว่างอ่านหรือเซ็น
  if (wait && draft.key !== r.contract.key) {
    setDraft(blank(r.contract.key, draft.name))
    if (draft.key) setMsg({ tone: 'warn', text: CHANGED })
  }
  const top = () => { window.scrollTo(0, 0); title.current?.focus({ preventScroll: true }) }
  useEffect(() => { if (fresh) top() }, [fresh])

  async function submit() {
    if (lock.current || !r.snap) return
    const name = (draft.name ?? '').trim(), wrong = preview ? 'นี่คือหน้าตัวอย่างของร้าน เซ็นแทนลูกค้าไม่ได้' : signProblem({ ...draft, name })
    if (wrong) { setMsg({ tone: 'err', text: wrong }); return }
    lock.current = true
    setBusy(true)
    setMsg(null)
    const res = await api.sign({ id: draft.id, key: draft.key, name, sign: draft.ink })
    lock.current = false
    if (!alive.current) return
    setBusy(false)
    if (res.kind === 'signed') setFresh(true)
    else if (res.kind === 'error') setMsg({ tone: 'err', text: `${res.message}\nลายเซ็นยังอยู่ กดส่งอีกครั้งได้` })
    else if (res.kind === 'stale') {
      setDraft(d => blank(d.key, d.name))
      setMsg({ tone: 'warn', text: res.message || CHANGED })
      top()
    }
  }

  const signed = prev || r.contract.state === 'signed', doc = signed ? signedDoc(r, prev) : null
  return (
    <div className="space-y-4">
      <div>
        <button type="button" className="btn-ghost -ml-2 px-2" onClick={onBack}><ChevronLeft {...ICON_SM} />กลับ</button>
        <h1 ref={title} tabIndex={-1} className="break-words text-2xl font-extrabold leading-tight text-gray-900 outline-none">{prev ? 'สัญญาฉบับที่เซ็นไว้เดิม' : r.snap?.title || 'สัญญาเช่ารถ'}</h1>
        <p className="text-base text-gray-600">เลขที่ {r.code}</p>
      </div>
      {!signed && !wait ? (
        <Message tone="info">ร้านกำลังเตรียมสัญญา จะส่งมาให้อ่านและเซ็นที่นี่</Message>
      ) : r.pin !== 'ok' ? (
        <section className="card p-4 sm:p-5"><PinStep locked={r.pin === 'locked'} onCheck={api.checkPin} /></section>
      ) : doc ? (
        <SignedContract doc={doc} fresh={fresh} save={save} />
      ) : signed || !r.snap ? (
        <Message tone="err">เปิดสัญญาไม่ได้ กรุณาติดต่อร้าน</Message>
      ) : (
        <SignForm snap={r.snap} rentName={r.name} draft={draft} busy={busy} msg={msg} onChange={p => { setDraft(d => ({ ...d, ...p })); setMsg(null) }} onSubmit={() => void submit()} />
      )}
    </div>
  )
}
