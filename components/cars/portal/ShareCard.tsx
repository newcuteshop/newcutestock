'use client'
// แชร์ตำแหน่งให้ร้าน: บอกให้ครบก่อนว่าส่งอะไร เมื่อไร ใครเห็น ลบเมื่อไร แล้วค่อยให้กด
import { Loader2, MapPin, MapPinOff, RefreshCw } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { SHARE_EVERY_S, SHARE_KEEP_DAYS, agoText } from '@/lib/carsLink'
import { Fact, Message, Section } from './parts'
import type { ShareApi, ShareFail } from './useShare'

const often = SHARE_EVERY_S === 60 ? 'นาทีละครั้ง' : `${SHARE_EVERY_S} วินาทีต่อครั้ง`
const CONSENT: readonly (readonly [string, string])[] = [
  ['ส่งอะไร', 'ตำแหน่งของมือถือเครื่องนี้'],
  ['เพื่ออะไร', 'ช่วยเมื่อรถเสียหรือเกิดอุบัติเหตุ นัดจุดรับ-คืนรถ และตามรถเมื่อเลยเวลาคืน'],
  ['ส่งตอนไหน', `เฉพาะตอนที่เปิดหน้านี้อยู่บนเครื่องนี้ อย่างมากราว${often} จนกว่าจะคืนรถ`],
  ['ใครเห็น', 'ร้านนี้เท่านั้น โดยเปิดดูบน Google Maps'],
  ['ลบเมื่อไร', `เมื่อครบ ${SHARE_KEEP_DAYS} วันหลังคืนรถ ถึงกดหยุดแชร์แล้ว ร้านยังเห็นจุดที่ส่งไปแล้วจนถึงวันนั้น`],
]
const FAIL: Readonly<Record<Exclude<ShareFail, 'denied'>, string>> = {
  unsupported: 'เบราว์เซอร์นี้ส่งตำแหน่งไม่ได้ เปิดลิงก์นี้ด้วย Safari หรือ Chrome แทน',
  insecure: 'เปิดหน้านี้จากลิงก์ที่ร้านส่งให้ (ขึ้นต้นด้วย https) แล้วลองอีกครั้ง',
  unavailable: 'หาตำแหน่งไม่ได้ ตรวจว่าเปิด "ตำแหน่ง" ในมือถือแล้ว ลองอีกครั้งในที่โล่ง',
  timeout: 'หาตำแหน่งไม่ทันเวลา ขยับไปที่โล่งแล้วกดอีกครั้ง',
  network: 'ส่งตำแหน่งไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วกดอีกครั้ง',
  ended: 'หยุดแชร์แล้ว ตอนนี้ร้านไม่ได้รับตำแหน่ง',
}

/** กลับมาที่การ์ดนี้หลังโหลดใหม่ (#share ใน MyCarClient) */
function reloadHere() {
  window.history.replaceState(window.history.state, '', '#share')
  window.location.reload()
}

function Denied() {
  return (
    <Message tone="warn">
      <p className="font-semibold">มือถือยังไม่อนุญาตให้ส่งตำแหน่ง</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        <li>iPhone: เปิด ตั้งค่า {'>'} ความเป็นส่วนตัวและความปลอดภัย {'>'} บริการหาตำแหน่งที่ตั้ง เปิดสวิตช์ แล้วเลือก Safari หรือแอปที่ใช้เปิดหน้านี้ ให้เป็น "ขณะใช้แอป"</li>
        <li>ถ้าเปิดด้วย Safari: แตะปุ่มข้างที่อยู่เว็บ {'>'} การตั้งค่าเว็บไซต์ {'>'} ตำแหน่ง {'>'} อนุญาต</li>
        <li>Android: ปัดจากขอบบนลงมา เปิด "ตำแหน่ง" แล้วแตะรูปหน้าที่อยู่เว็บ {'>'} สิทธิ์ {'>'} ตำแหน่ง เลือก "อนุญาต"</li>
      </ul>
      <p className="mt-1">เสร็จแล้วกด "โหลดหน้านี้ใหม่" แล้วกดแชร์อีกครั้ง (iPhone จำว่าไม่อนุญาต จนกว่าจะโหลดหน้าใหม่)</p>
      <button type="button" className="btn-secondary mt-3 w-full" onClick={reloadHere}><RefreshCw {...ICON_SM} />โหลดหน้านี้ใหม่</button>
    </Message>
  )
}

export default function ShareCard({ share: s, now, preview }: { share: ShareApi; now: number; preview: boolean }) {
  const last = s.sentAt ? agoText(s.sentAt, now) : ''
  const problem = s.fail === 'denied' ? <Denied /> : s.fail && <Message tone="warn">{FAIL[s.fail]}</Message>
  const go = (label: string) => (
    <button type="button" className="btn-primary min-h-[52px] w-full text-base" disabled={s.asking || s.stopping !== ''} onClick={() => void s.start()}>
      {s.asking ? <Loader2 {...ICON_SM} className="animate-spin" /> : <MapPin {...ICON_SM} />}{s.asking ? 'กำลังหาตำแหน่ง' : label}
    </button>
  )
  const halt = <button type="button" className="btn-danger-soft w-full" disabled={s.asking} onClick={s.stop}><MapPinOff {...ICON_SM} />หยุดแชร์</button>

  let body
  if (preview) body = <p className="text-base text-gray-700">หน้าตัวอย่างของร้าน แชร์ตำแหน่งแทนลูกค้าไม่ได้</p>
  else if (!s.can) body = <p className="text-base text-gray-700">การแชร์ตำแหน่งจบแล้ว ร้านไม่ได้รับตำแหน่งใหม่ แต่ยังเห็นจุดที่เคยส่ง จนถูกลบเมื่อครบ {SHARE_KEEP_DAYS} วันหลังคืนรถ</p>
  else if (s.stopping) {
    body = s.stopping === 'now'
      ? <p role="status" className="flex items-center gap-2 text-base text-gray-900"><Loader2 {...ICON_SM} className="animate-spin" />กำลังหยุดแชร์</p>
      : <Message tone="warn">เครื่องนี้หยุดส่งตำแหน่งแล้ว แต่ยังแจ้งร้านไม่ได้ จะแจ้งให้เองเมื่อต่ออินเทอร์เน็ตได้</Message>
  } else if (s.live) {
    body = (
      <>
        <div className="text-base text-gray-900" role="status">
          <p className="flex items-center gap-2 text-lg font-semibold"><MapPin {...ICON_SM} className="shrink-0 text-brand-700" />กำลังแชร์ตำแหน่ง</p>
          <p>{last ? `ส่งล่าสุด ${last}` : 'กำลังส่งครั้งแรก'}</p>
        </div>
        {s.trouble && <Message tone="warn">{s.trouble === 'send' ? 'รอบล่าสุดส่งไม่สำเร็จ จะลองใหม่ให้เอง' : 'ยังหาตำแหน่งไม่ได้ กำลังลองใหม่ให้เอง'}</Message>}
        <p className="text-base text-gray-700">ปิดหน้านี้หรือล็อกหน้าจอ การส่งจะหยุดพัก เปิดหน้านี้อีกครั้งเพื่อส่งต่อ</p>
        {halt}
      </>
    )
  } else if (s.on && s.agreed) {
    body = (
      <>
        <p className="text-base text-gray-900">คุณเปิดแชร์ไว้ แต่ตอนนี้เครื่องนี้ไม่ได้ส่งตำแหน่ง{last && ` ร้านเห็นล่าสุด ${last}`}</p>
        {problem}
        {go('แชร์ต่อ')}
        {halt}
      </>
    )
  } else {
    // on แต่เครื่องนี้ไม่เคยยอม (เปิดแชร์จากอีกเครื่อง) = อ่านให้ครบแล้วกดยอมเองก่อน แต่กดหยุดได้เลย
    body = (
      <>
        {s.on && <p className="text-base text-gray-900">ใบเช่านี้เปิดแชร์ตำแหน่งไว้ แต่ไม่ได้ส่งจากเครื่องนี้{last && ` ร้านเห็นล่าสุด ${last}`}</p>}
        <dl className="divide-y divide-gray-100">{CONSENT.map(([k, v]) => <Fact key={k} label={k}>{v}</Fact>)}</dl>
        <p className="text-base text-gray-900">หยุดได้ทุกเมื่อ ไม่แชร์ก็เช่ารถและเซ็นสัญญาได้ตามปกติ</p>
        {problem}
        {go('แชร์ตำแหน่งให้ร้าน')}
        {s.asking && <p role="status" className="text-base text-gray-700">ถ้ามือถือถาม ให้กด "อนุญาต"</p>}
        {s.on && halt}
      </>
    )
  }
  return <Section id="share" icon={MapPin} title="แชร์ตำแหน่งให้ร้าน">{body}</Section>
}
