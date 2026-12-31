'use client'
// หน้าลูกค้าเช่ารถ: ประกอบทุกส่วนตามสถานะ (รายละเอียดแต่ละส่วนอยู่ในไฟล์ของตัวเอง)
// การแชร์ตำแหน่งอยู่ที่นี่ จึงไม่หยุดตอนเปิดอ่านสัญญา
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { RefreshCw } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { sampleNote } from '@/lib/carModelPhotos'
import type { MyCarShop, MyCarView } from '@/lib/carsLink'
import ContractCard from './ContractCard'
import HelpCard from './HelpCard'
import InfoCard from './InfoCard'
import LiveCard, { newKeep } from './LiveCard'
import MoneyCard from './MoneyCard'
import Notice from './Notice'
import { Message } from './parts'
import PayCard from './PayCard'
import PhotosCard from './PhotosCard'
import { canSign, infoStage, payStage, type ContractPage, type SignDraft } from './portalModel'
import RulesCard from './RulesCard'
import ShareCard from './ShareCard'
import Shell from './Shell'
import StatusCard from './StatusCard'
import TripCard from './TripCard'
import { useBackClose, useOwnScroll } from './useBack'
import { useLive } from './useLive'
import { useMyCar } from './useMyCar'
import { useShare } from './useShare'

const loadContract = () => import('./ContractView')
const ContractView = dynamic(loadContract, { ssr: false, loading: () => <div className="space-y-3" role="status"><span className="sr-only">กำลังโหลดสัญญา</span><div className="skeleton h-8 w-2/3" /><div className="skeleton h-64 w-full" /></div> })
const loadInfo = () => import('./InfoView')
const InfoView = dynamic(loadInfo, { ssr: false, loading: () => <div className="space-y-3" role="status"><span className="sr-only">กำลังโหลดแบบฟอร์ม</span><div className="skeleton h-8 w-2/3" /><div className="skeleton h-64 w-full" /></div> })
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export default function MyCarClient({ token, initial, preview }: { token: string; initial: MyCarView; preview: boolean }) {
  const my = useMyCar(token, initial, preview)
  const { view, now, reload } = my
  const rent = view.state === 'ok' ? view.rent : null
  const refresh = useCallback(async () => { await reload() }, [reload])
  const [trying, setTrying] = useState(false)
  const share = useShare(token, rent?.share ?? null, refresh, preview)
  const track = useLive(token, rent, my, preview), { live } = track
  // ลิงก์ถูกเปลี่ยนระหว่างเปิดหน้าอยู่: ยังมีปุ่มติดต่อร้านเดิม
  const known = useRef<MyCarShop | null>(null)
  if (view.state === 'ok') known.current = view.rent.shop
  else if (view.state !== 'none') known.current = view.shop

  // หน้าย่อย (สัญญา หรือกรอกข้อมูลผู้เช่า): เปิด = ขึ้นบนสุด ; ปิด = กลับมาที่เดิม
  const [page, setPage] = useState<ContractPage | 'info' | null>(null)
  if (page !== null && page !== 'info' && page.prev && rent && !rent.prev) setPage(null) // เซ็นฉบับใหม่จากอีกเครื่องแล้ว ไม่มีฉบับเดิมให้เปิด
  const draft = useRef<SignDraft | null>(null) // ร่างการเซ็น อยู่ต่อแม้ปิดหน้าย่อย
  const closePage = useCallback(() => setPage(null), [])
  const open = page !== null && rent !== null
  useBackClose(open, closePage)
  useOwnScroll()
  const y = useRef(0)
  const wasOpen = useRef(false)
  useIsoLayoutEffect(() => {
    if (wasOpen.current === open) return
    wasOpen.current = open
    window.scrollTo(0, open ? 0 : y.current)
  }, [open])
  const show = (p: ContractPage | 'info') => { y.current = window.scrollY; setPage(p) }
  // ส่งข้อมูลแล้ว: กลับหน้าหลักให้เห็นการ์ดว่าส่งแล้ว
  const infoSent = () => { closePage(); setTimeout(() => document.getElementById('info')?.scrollIntoView({ block: 'center' }), 80) }
  // เปิดจากข้อความขอตำแหน่งของร้าน (ลิงก์ลงท้าย #share): เลื่อนไปที่การ์ดแชร์ 1 ครั้ง ; ตอนนี้แชร์ไม่ได้ = ไม่ทำอะไร
  const canShare = useRef(rent?.share.can === true)
  useEffect(() => { if (canShare.current && window.location.hash === '#share') document.getElementById('share')?.scrollIntoView({ block: 'start' }) }, [])

  // สแกนจากเครื่องพนักงาน (ลิงก์ลงท้าย #live หรือ #share): การ์ดงานขึ้นแล้วหน้าเลื่อน พาไปที่การ์ดนั้นอีกครั้ง ; #share เฉพาะตอนเพิ่งเปิด
  const jumped = useRef(false), since = useRef(0)
  useEffect(() => { since.current ||= Date.now() }, [])
  useEffect(() => {
    if (!live || jumped.current) return
    jumped.current = true
    const { hash } = window.location
    if (hash === '#live' || (hash === '#share' && Date.now() - since.current < 15_000)) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [live])
  const keep = useRef(newKeep())
  // พนักงานรอให้แชร์ = ย้ายการ์ดแชร์ขึ้นมา แล้วอยู่ตรงนั้นจนจบงาน
  const up = useRef(false)
  if (!live) up.current = false
  else if (live.steps.some(s => s.k === 'where' && s.s === 'now')) up.current = true

  const wait = rent !== null && canSign(rent, now)
  useEffect(() => { if (wait) loadContract().catch(() => {}) }, [wait]) // โหลดรอไว้ กดแล้วเปิดทันที
  const ask = rent !== null && infoStage(rent) === 'fill'
  useEffect(() => { if (ask) loadInfo().catch(() => {}) }, [ask])

  if (!rent) return <Shell shop={known.current}><Notice kind={view.state === 'ok' ? 'none' : view.state} code={view.state === 'closed' || view.state === 'cancelled' ? view.code : ''} /></Shell>

  const contract = <ContractCard rent={rent} now={now} onOpen={show} />
  const pay = <PayCard key="pay" rent={rent} now={now} api={my} preview={preview} />, payNow = payStage(rent, now).top
  const info = <InfoCard key="info" rent={rent} onOpen={() => show('info')} />, askNow = ask && !wait
  const first = [askNow && info, payNow && pay] // ยังไม่จ่ายเงินจอง = โอนก่อน แล้วค่อยกรอกข้อมูล
  const place = (rent.share.can || rent.share.on) && <ShareCard share={share} now={now} preview={preview} />, placeNow = up.current
  const using = rent.status === 'booked' || rent.status === 'out'
  return (
    <Shell shop={rent.shop}>
      {preview && <div className="mb-4"><Message tone="info">หน้าตัวอย่างสำหรับร้าน ลูกค้าเห็นแบบนี้ (กรอกข้อมูล เซ็น และแชร์ตำแหน่งจากหน้านี้ไม่ได้)</Message></div>}
      {page === 'info' ? <InfoView token={token} rent={rent} api={my} preview={preview} onBack={closePage} onSent={infoSent} /> : page ? <ContractView rent={rent} api={my} page={page} preview={preview} keep={draft} onBack={closePage} /> : (
        <div className="space-y-4">
          {my.failed && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-gray-700" role="status">
              <span>อัปเดตไม่ได้ กำลังแสดงข้อมูลเดิม</span>
              <button type="button" className="btn-ghost px-2" disabled={trying} onClick={() => { setTrying(true); void refresh().finally(() => setTrying(false)) }}><RefreshCw {...ICON_SM} className={trying ? 'animate-spin' : undefined} />{trying ? 'กำลังลองใหม่' : 'ลองอีกครั้ง'}</button>
            </div>
          )}
          <StatusCard rent={rent} now={now} onHelp={rent.status === 'out' ? () => document.getElementById('my-car-help')?.scrollIntoView({ block: 'start' }) : undefined} />
          {live && <LiveCard rent={rent} live={live} api={track} pin={my} preview={preview} keep={keep} />}
          {wait && contract}
          {placeNow && place}
          {rent.status === 'hold' ? first.reverse() : first}
          <TripCard rent={rent} late={rent.status === 'out' && now > Date.parse(rent.end_at)} api={my} />
          {!payNow && pay}
          <MoneyCard rent={rent} now={now} />
          {!askNow && info}
          {!wait && contract}
          {rent.status !== 'done' && <RulesCard rent={rent} />}
          {using && <HelpCard rent={rent} />}
          {(rent.out || rent.in) && <PhotosCard rent={rent} api={my} />}
          {!placeNow && place}
          {sampleNote(rent.car) && <p className="break-words px-1 text-xs text-gray-600">{sampleNote(rent.car)}</p>}
        </div>
      )}
    </Shell>
  )
}
