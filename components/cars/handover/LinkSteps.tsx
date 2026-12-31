'use client'
// ส่วนที่ลูกค้าทำบนมือถือของตัวเองระหว่างส่ง-รับรถ: QR ของลิงก์ลูกค้า และขั้น "ให้ลูกค้าแชร์ตำแหน่ง"
import { useState } from 'react'
import clsx from 'clsx'
import { Check, ChevronDown, Copy, ExternalLink, Link2, Loader2, MessageCircle, QrCode, RotateCcw } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { copyText } from '@/components/rental/booking/rpc'
import QrImage from '@/components/rental/QrImage'
import { hasTail } from '@/components/cars/link/linkModel'
import { carShopName, type Rental } from '@/lib/cars'
import { accText, agoText, lineShareUrl, mapHref } from '@/lib/carsLink'
import { isFresh, isWatching } from '@/lib/carsLive'
import { Note, type StepProps } from './parts'
import type { LiveLink } from './useLiveLink'

/** ลูกค้ายังไม่เปิดลิงก์ = QR ให้สแกน ; เปิดดูอยู่ = บอกว่าอัปเดตตามแล้ว ; hash = พาไปที่การ์ดนั้นเลย */
export function LinkBox({ live, r, shop, say, hash = '' }: { live: LiveLink; r: Pick<Rental, 'customer'>; shop: string; say: string; hash?: '' | '#live' | '#share' }) {
  const [again, setAgain] = useState(false)
  const [copied, setCopied] = useState<'' | 'ok' | 'no'>('')
  const s = live.state
  if (live.status === 'missing') return <Note tone="warn">ลิงก์ที่อัปเดตตามขั้นตอนยังใช้ไม่ได้ ต้องรันไฟล์ supabase-fix-52 ก่อน ระหว่างนี้ทำบนเครื่องนี้ได้ตามปกติ</Note>
  if (!s) return live.status === 'load' ? <div role="status"><span className="sr-only">กำลังเปิดลิงก์ลูกค้า</span><div className="skeleton h-12 rounded-lg" /></div>
    : <><Note tone="warn">ต่อลิงก์ลูกค้าไม่ได้ ทำบนเครื่องนี้ได้ตามปกติ</Note><button type="button" className="btn-secondary w-full" onClick={live.poke}><RotateCcw {...ICON_SM} />ลองใหม่</button></>
  if (s.link === 'off') return <Note>ลิงก์ของลูกค้าปิดอยู่ ให้ร้านเปิดที่หน้าใบเช่าก่อน หรือทำบนเครื่องนี้แทน</Note>
  if (s.link === 'none') {
    return (
      <div className="space-y-2">
        <button type="button" className="btn-soft w-full min-h-[52px]" disabled={live.busy} onClick={() => void live.make()}>{live.busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Link2 {...ICON_SM} />}{live.busy ? 'กำลังสร้างลิงก์' : 'สร้างลิงก์ให้ลูกค้า'}</button>
        {live.status === 'error' && <Note tone="err">ยังไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วกดอีกครั้ง</Note>}
      </div>
    )
  }
  const url = live.url + hash, lost = live.status === 'error', watching = isWatching(s) && !lost
  return (
    <div className="space-y-3">
      {lost && <><Note tone="warn">เครื่องนี้ต่อลิงก์ลูกค้าไม่ได้ หน้าจอลูกค้ายังไม่อัปเดต กำลังลองใหม่ให้เอง ทำบนเครื่องนี้ต่อได้</Note><button type="button" className="btn-secondary w-full" onClick={live.poke}><RotateCcw {...ICON_SM} />ลองเดี๋ยวนี้</button></>}
      {live.other && !lost && <><Note tone="warn">อีกเครื่องกำลังทำใบนี้อยู่ ลูกค้าเห็นข้อมูลจากเครื่องนั้น</Note>{live.claim && <button type="button" className="btn-secondary w-full" onClick={live.claim}>ให้ลูกค้าเห็นข้อมูลจากเครื่องนี้แทน</button>}</>}
      {!hasTail(r.customer) && <Note tone="warn">ยังไม่มีเบอร์โทรลูกค้า ลูกค้าจะเซ็นในลิงก์ไม่ได้ ใส่เบอร์ในข้อมูลลูกค้าก่อน หรือเซ็นบนเครื่องนี้</Note>}
      {watching && !live.other && <Note tone="ok">ลูกค้าเปิดลิงก์อยู่ หน้าจอลูกค้าอัปเดตตามทุกขั้น</Note>}
      {watching && !again ? <button type="button" className="btn-ghost w-full" onClick={() => setAgain(true)}><QrCode {...ICON_SM} />แสดง QR อีกครั้ง</button> : (
        <>
          <div className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 bg-white p-4 text-center">
            <QrImage text={url} size={208} />
            <p className="font-semibold text-gray-900">{say}</p>
            <p className="text-sm text-gray-600">เปิดแล้วใส่เบอร์โทร 4 ตัวท้ายที่ให้ไว้กับร้าน</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a href={lineShareUrl(`${shop} ลิงก์รับ-คืนรถของคุณ เปิดดูทุกขั้นตอนและเซ็นชื่อได้ที่นี่\n${url}`)} target="_blank" rel="noopener noreferrer" className="btn-secondary px-2"><MessageCircle {...ICON_SM} />ส่งทาง LINE</a>
            <button type="button" className="btn-secondary px-2" onClick={() => void copyText(url).then(ok => setCopied(ok ? 'ok' : 'no'))}>{copied === 'ok' ? <Check {...ICON_SM} /> : <Copy {...ICON_SM} />}{copied === 'ok' ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}</button>
          </div>
          {copied === 'no' && <p className="break-all text-sm text-gray-700">คัดลอกให้ไม่ได้ กดค้างที่ลิงก์นี้: {url}</p>}
        </>
      )}
    </div>
  )
}

/** แถบใต้ข้อมูลงาน: ให้ลูกค้าเปิดดูตามได้ตั้งแต่ขั้นแรก */
export function LinkBar({ live, r, shop }: { live: LiveLink; r: Pick<Rental, 'customer'>; shop: string }) {
  const [show, setShow] = useState(false)
  if (live.status === 'missing') return null
  const s = live.state, text = !s ? '' : s.link === 'off' ? 'ปิดอยู่' : s.link === 'none' ? 'ให้ลูกค้าดูตามและเซ็นบนมือถือตัวเอง' : live.status === 'error' ? 'ต่อไม่ได้ กำลังลองใหม่' : live.other ? 'อีกเครื่องกำลังทำใบนี้อยู่' : isWatching(s) ? 'ลูกค้ากำลังดูอยู่' : 'ให้ลูกค้าสแกนเพื่อดูตาม'
  return (
    <section className="card" aria-label="ลิงก์ลูกค้า">
      <button type="button" className="flex w-full min-h-[52px] items-center gap-3 px-4 py-2 text-left" aria-expanded={show} onClick={() => setShow(v => !v)}>
        <QrCode {...ICON} className="shrink-0 text-brand-700" /><span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900">ลิงก์ลูกค้า</span>{text && <span className="block text-sm text-gray-600">{text}</span>}</span>
        <ChevronDown {...ICON} className={clsx('shrink-0 text-gray-500 transition-transform', show && 'rotate-180')} />
      </button>
      {show && <div className="border-t border-gray-200 p-4"><LinkBox live={live} r={r} shop={shop} hash="#live" say="ให้ลูกค้าสแกนด้วยกล้องมือถือ" /></div>}
    </section>
  )
}

export const NO_SHARE = ['ลูกค้าไม่สะดวกแชร์', 'มือถือลูกค้ามีปัญหา'] as const
export function WhereStep({ x, patch, boot, live }: StepProps) {
  const { d, r } = x, s = live.state, shop = carShopName(boot.settings.shop_name)
  if (d.share === 'on') {
    return (
      <div className="space-y-3">
        <Note tone="ok"><b>ร้านเห็นตำแหน่งแล้ว</b>{s?.at && <><br />{[`ล่าสุด${agoText(s.at, Date.parse(s.now))}`, accText(s.acc)].filter(Boolean).join(' · ')}</>}</Note>
        {s && !s.on && s.link === 'open' && <Note tone="warn">ลูกค้ากดหยุดแชร์แล้ว ร้านจะไม่ได้รับจุดใหม่</Note>}
        {s?.spot && <a href={mapHref(s.spot)} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full min-h-[52px]"><ExternalLink {...ICON_SM} />เปิดใน Google Maps</a>}
        <p className="text-sm text-gray-600">ตำแหน่งอัปเดตเฉพาะตอนที่ลูกค้าเปิดหน้าลิงก์ค้างไว้ บอกลูกค้าว่าถ้ารถเสียหรือหลงทาง ให้เปิดลิงก์นี้อีกครั้ง ร้านดูได้ที่หน้าใบเช่า</p>
      </div>
    )
  }
  const cant = !!s && !s.can
  return (
    <div className="space-y-4">
      {cant ? <Note>{r.status === 'hold' ? 'ใบนี้ยังไม่ได้ยืนยันการจอง ลูกค้าจะแชร์ตำแหน่งได้หลังยืนยัน' : 'ลูกค้าแชร์ตำแหน่งได้ตั้งแต่ 1 วันก่อนรับรถ'} ไปขั้นต่อไปได้เลย</Note> : (
        <>
          <ol className="list-decimal space-y-1 pl-5 text-gray-800">
            <li>ให้ลูกค้าเปิดลิงก์</li><li>กด <b>แชร์ตำแหน่งให้ร้าน</b> แล้วกด <b>อนุญาต</b></li><li>รอจนหน้านี้ขึ้นว่าร้านเห็นตำแหน่งแล้ว</li>
          </ol>
          <LinkBox live={live} r={r} shop={shop} hash="#share" say="ให้ลูกค้าสแกนเพื่อแชร์ตำแหน่ง" />
          {s?.on && !isFresh(s) && <Note tone="warn">ลูกค้ากดแชร์ไว้แล้ว แต่ยังไม่มีจุดใหม่ ให้เปิดหน้าลิงก์ค้างไว้สักครู่</Note>}
          {s?.link === 'open' && !s.on && live.status !== 'error' && <p role="status" className="flex items-center justify-center gap-2 text-gray-700"><Loader2 {...ICON_SM} className="animate-spin" />รอลูกค้ากดแชร์</p>}
          <section className="space-y-2">
            <h3 className="font-semibold text-gray-900">ถ้าไม่ได้แชร์ เลือกเหตุผล</h3>
            <div className="flex flex-wrap gap-2">{NO_SHARE.map(k => <button key={k} type="button" className="chip-toggle min-h-[44px]" aria-pressed={d.share === k} onClick={() => patch(v => ({ share: v.share === k ? '' : k }))}>{k}</button>)}</div>
            <p className="text-sm text-gray-600">ลูกค้าไม่แชร์ก็รับรถได้ตามปกติ</p>
          </section>
        </>
      )}
    </div>
  )
}
