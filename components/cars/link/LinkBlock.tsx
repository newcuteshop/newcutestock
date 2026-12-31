'use client'
// บล็อก "ลิงก์ลูกค้า" ในหน้าใบเช่า: สถานะสัญญา ส่งลิงก์ทาง LINE และตำแหน่งที่ลูกค้าแชร์
// ใบที่จบแล้วและไม่เคยมีลิงก์ = ไม่แสดง ; ฐานข้อมูลยังไม่มีเรื่องนี้ = บอกในบล็อกนี้ที่เดียว ส่วนอื่นของหน้าใช้ได้ตามเดิม
import { useEffect, useRef, useState, type RefObject } from 'react'
import Link from 'next/link'
import { Check, ClipboardCheck, Copy, ExternalLink, Link2, Link2Off, MessageCircle, RefreshCw, RotateCcw, Send } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { copyText } from '@/components/rental/booking/rpc'
import { lineText, type LineKind } from '@/components/cars/detail/lineText'
import { Block } from '@/components/cars/detail/parts'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { carWhen, rentalFlag, type Car, type CarSettings, type Rental } from '@/lib/cars'
import { LINK_MISSING_MSG, PIN_TRIES, SHARE_KEEP_DAYS, agoText, lineShareUrl, myCarPath, type CarLink } from '@/lib/carsLink'
import type { LinkAsk } from './LinkAskDialog'
import { contractView, isAsking, isLive, isWaiting, lacksInfo, lineLink, linkUrl, paidAfterSend } from './linkModel'
import type { CarLinkBox } from './useCarLink'
import WhereBlock from './WhereBlock'

interface Props {
  box: CarLinkBox; r: Rental; car: Car | undefined; settings: CarSettings; now: number
  anchor?: RefObject<HTMLDivElement>     // ให้ปุ่มในการ์ด "ขั้นต่อไป" เลื่อนมาหา
  above?: 'check' | 'ask'                // ปุ่มนี้อยู่ในการ์ด "ขั้นต่อไป" ด้านบนแล้ว ไม่แสดงซ้ำ
  onMake(): void
  onFill(): void                         // ส่งลิงก์ให้ลูกค้ากรอกข้อมูลเอง
  onCheck(): void                        // ตรวจข้อมูลที่ลูกค้ากรอก
  onLine(kind: LineKind): void
  onAsk(what: LinkAsk): void
}

export default function LinkBlock(p: Props) {
  const { box, r, car, anchor, onMake, onFill } = p
  const { link, status } = box, live = isLive(r), fill = r.info !== undefined && lacksInfo(r, p.now) // info ไม่มี = ยังไม่รัน fix-49
  if (!live && (status !== 'ready' || !link)) return null
  return (
    <div ref={anchor} className="order-1 scroll-mt-4">
      <Block title="ลิงก์ลูกค้า" icon={Link2}>
        {status === 'missing' && <DialogMessage tone="info" text={LINK_MISSING_MSG} />}
        {status === 'load' && <div role="status"><span className="sr-only">กำลังโหลดลิงก์ลูกค้า</span><div className="skeleton h-11 rounded-lg" /></div>}
        {status === 'error' && <><DialogMessage tone="err" text={`โหลดลิงก์ลูกค้าไม่ได้\n${box.error}`} /><button type="button" className="btn-secondary" onClick={() => void box.load()}><RotateCcw {...ICON_SM} />ลองใหม่</button></>}
        {status === 'ready' && !link && (
          <>
            <p className="text-sm leading-relaxed text-gray-700">{r.contract_ok ? 'ลูกค้าเปิดลิงก์บนมือถือเพื่อดูรายละเอียดการเช่าและสัญญา และแชร์ตำแหน่งให้ร้านได้' : 'ลูกค้าเปิดลิงก์บนมือถือเพื่ออ่านและเซ็นสัญญาเอง ดูรายละเอียดระหว่างเช่า และแชร์ตำแหน่งให้ร้านได้'}</p>
            {fill && p.above !== 'ask' && <button type="button" className="btn-soft w-full" onClick={onFill}><Link2 {...ICON_SM} />สร้างลิงก์ให้ลูกค้ากรอกข้อมูล</button>}
            <button type="button" className={fill ? 'btn-ghost w-full' : 'btn-soft w-full sm:w-auto'} disabled={!car} onClick={onMake}><Link2 {...ICON_SM} />{r.contract_ok ? 'สร้างลิงก์ให้ลูกค้า' : fill ? 'สร้างลิงก์พร้อมสัญญา' : 'ส่งลิงก์ให้ลูกค้าเซ็น'}</button>
          </>
        )}
        {status === 'ready' && link && <Ready {...p} link={link} />}
      </Block>
    </div>
  )
}

function Ready({ box, r, car, settings, now, link, above, onMake, onCheck, onLine, onAsk }: Props & { link: CarLink }) {
  const [copied, setCopied] = useState<'text' | 'url' | null>(null)
  const timer = useRef<number>()
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const view = contractView(link, r, box.signed, rentalFlag(r, now) === 'hold_expired'), wait = isWaiting(link, r), paid = wait && paidAfterSend(link, r)
  const usable = link.open && r.status !== 'cancelled' && !link.over
  const url = linkUrl(link), message = lineText('link', r, car, settings, lineLink(link, r, now))
  const got = link.info && !r.contract_ok, asking = isAsking(link, r, now), twin = isLive(r) && !r.contract_ok ? link.twin : null
  const canAsk = link.open && link.can_share
  async function copy(what: 'text' | 'url') {
    const ok = await copyText(what === 'text' ? message : url)
    window.clearTimeout(timer.current)
    if (!ok) { onLine('link'); return } // คัดลอกให้ไม่ได้: เปิดกล่องข้อความให้กดค้างคัดลอกเอง
    setCopied(what)
    timer.current = window.setTimeout(() => setCopied(null), 2500)
  }
  const copyButton = (what: 'text' | 'url', label: string) => <button type="button" className="btn-secondary px-2" onClick={() => void copy(what)}>{copied === what ? <Check {...ICON_SM} /> : <Copy {...ICON_SM} />}{copied === what ? 'คัดลอกแล้ว' : label}</button>

  return (
    <>
      <DialogMessage tone={got ? 'warn' : view.tone} text={got ? (link.state === 'stale' ? 'ลูกค้าแก้ข้อมูลหลังส่งสัญญา ตรวจข้อมูล แล้วส่งสัญญาฉบับใหม่' : 'ลูกค้ากรอกข้อมูลแล้ว ตรวจข้อมูล แล้วส่งสัญญาให้เซ็น') : asking ? 'รอลูกค้ากรอกข้อมูลผู้เช่าในลิงก์' : view.text} />
      {twin && (
        <div className="space-y-2">
          <DialogMessage tone={twin.black ? 'err' : 'warn'} text={`เลขบัตรตรงกับลูกค้าอีกคนในระบบ: ${[twin.name, twin.phone].filter(Boolean).join(' โทร ')}${twin.black ? `\nคนนี้ติดบัญชีดำ${twin.reason ? `: ${twin.reason}` : ''}` : ''}`} />
          <Link href={`/cars/customers/${twin.id}`} prefetch={false} className="btn-secondary"><ExternalLink {...ICON_SM} />เปิดดูลูกค้าคนนั้น</Link>
        </div>
      )}
      {got && above !== 'check' && <button type="button" className="btn-soft w-full" onClick={onCheck}><ClipboardCheck {...ICON_SM} />ตรวจข้อมูลที่ลูกค้ากรอก</button>}
      {usable && view.send && !got && <button type="button" className={asking ? 'btn-ghost w-full' : 'btn-soft w-full'} disabled={!car} onClick={onMake}><Send {...ICON_SM} />{view.send}</button>}
      {paid && (
        <div className="space-y-2">
          <DialogMessage tone="warn" text="รายการเงินเปลี่ยนหลังส่งสัญญา ยอดในสัญญายังเป็นยอดก่อนหน้านั้น ส่งสัญญาอีกครั้งเพื่อให้ยอดตรงกัน" />
          <button type="button" className="btn-soft w-full" disabled={!car} onClick={onMake}><Send {...ICON_SM} />ส่งสัญญาอีกครั้ง</button>
        </div>
      )}
      <div className="space-y-1 text-sm text-gray-700">
        <p className="break-words">{link.seen_at ? `ลูกค้าเปิดลิงก์ล่าสุด ${carWhen(link.seen_at, true)} (${agoText(link.seen_at, now)})` : 'ลูกค้ายังไม่ได้เปิดลิงก์'}</p>
        <p className="break-words text-xs text-gray-600">{wait ? 'ส่งสัญญา' : 'ลิงก์สร้าง'} {carWhen(link.made_at, true)}{link.made_by && ` โดย ${link.made_by}`}</p>
      </div>
      {usable && link.locked && <DialogMessage tone="warn" text={`ลูกค้าใส่เบอร์โทร 4 ตัวท้ายผิดครบ ${PIN_TRIES} ครั้ง ตอนนี้ลองต่อไม่ได้ ตรวจเบอร์โทรในข้อมูลลูกค้า\nถ้าเบอร์ผิด แก้ให้ถูก ${wait ? 'แล้วส่งสัญญาอีกครั้ง' : 'ลูกค้าลองใหม่ได้ทันที'}\nถ้าเบอร์ถูกแล้ว กด "เปลี่ยนลิงก์" แล้วส่งลิงก์ใหม่ให้ลูกค้า หรือรอ 1 ชั่วโมง`} />}
      {(!link.open || link.over) && <DialogMessage tone="info" text={link.over ? `จบการเช่าหรือเลยกำหนดคืนเกิน ${SHARE_KEEP_DAYS} วันแล้ว ลิงก์ปิดเอง ลูกค้าเปิดไม่ได้` : 'ปิดลิงก์อยู่ ลูกค้าเปิดไม่ได้'} />}

      {usable && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <a href={lineShareUrl(message)} target="_blank" rel="noopener noreferrer" className={wait || asking ? 'btn-soft px-2' : 'btn-secondary px-2'}><MessageCircle {...ICON_SM} />ส่งทาง LINE</a>
            {copyButton('text', 'คัดลอกข้อความ')}
            {copyButton('url', 'คัดลอกลิงก์')}
            <a href={`${myCarPath(link.token)}?preview=1`} target="_blank" rel="noopener noreferrer" className="btn-secondary px-2"><ExternalLink {...ICON_SM} />ดูหน้าลูกค้า</a>
          </div>
          <p className="text-xs leading-relaxed text-gray-600">ปุ่มส่งทาง LINE ใช้บนมือถือ ถ้าใช้คอมพิวเตอร์ให้คัดลอกข้อความไปวางในแชตของลูกค้า</p>
          <p className="sr-only" aria-live="polite">{copied ? 'คัดลอกแล้ว' : ''}</p>
        </div>
      )}

      {(link.share_at || link.points.length > 0 || canAsk) && <WhereBlock link={link} now={now} canAsk={canAsk} onAsk={() => onLine('where')} onForget={() => onAsk('forget')} onRefresh={box.load} />}

      {!link.over && (link.open || r.status !== 'cancelled') && <div className="border-t border-gray-200 pt-2">
        {wait && !paid && <p className="pt-1 text-xs leading-relaxed text-gray-600">กดส่งสัญญาอีกครั้งเมื่อแก้ข้อสัญญา ค่าปรับ หรือบัญชีรับเงินในตั้งค่าหลังส่ง ถ้าแค่ส่งลิงก์ซ้ำ ใช้ปุ่มส่งทาง LINE</p>}
        <div className="flex flex-wrap gap-x-1">
          {wait && !paid && <button type="button" className="btn-ghost px-3" disabled={!car} onClick={onMake}><Send {...ICON_SM} />ส่งสัญญาอีกครั้ง</button>}
          {usable && <button type="button" className="btn-ghost px-3" onClick={() => onAsk('new')}><RefreshCw {...ICON_SM} />เปลี่ยนลิงก์</button>}
          {link.open && <button type="button" className="btn-ghost px-3" onClick={() => onAsk('close')}><Link2Off {...ICON_SM} />ปิดลิงก์</button>}
          {!link.open && <button type="button" className="btn-ghost px-3" onClick={() => (view.send ? onMake() : onAsk('open'))}><Link2 {...ICON_SM} />เปิดลิงก์ใหม่</button>}
        </div>
      </div>}
    </>
  )
}
