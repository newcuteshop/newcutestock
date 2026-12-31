'use client'
// บันทึกตอนส่งรถและตอนรับคืนเทียบกันข้างๆ ; รูปโหลดเมื่อกดดูเท่านั้น (รูปเยอะ 10+ คู่)
import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { ArrowLeftRight, Camera } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { agreedRule, carWhen, kmAllowed, type CarSettings, type HandoverInfo, type Rental } from '@/lib/cars'
import { photoSpotsOf } from '@/lib/carsContract'
import { baht } from '@/lib/format'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { PhotoTile, useCarUrls } from '@/components/cars/kit/Photos'
import type { VideoQueue } from '@/components/cars/kit/useVideoQueue'
import { SignatureView } from '@/components/cars/kit/Signature'
import { photoPairs } from './logic'
import { skipOf } from './logText'
import { Block } from './parts'
import RentalVideos from './RentalVideos'

const int = (n: number | undefined, unit: string) => (typeof n === 'number' ? `${n.toLocaleString('en-US')} ${unit}` : '-')

function Side({ title, info }: { title: string; info: HandoverInfo | null }) {
  if (!info) return null
  const bad = (info.checks ?? []).filter(c => !c.ok)
  return (
    <div className="panel min-w-0 space-y-2 p-3 text-sm text-gray-700">
      <p className="font-semibold text-gray-900">{title}</p>
      {bad.length > 0
        ? <ul className="space-y-1">{bad.map(c => <li key={c.name} className="break-words font-medium text-red-800">ไม่ผ่าน: {c.name}{c.note && ` (${c.note})`}</li>)}</ul>
        : <p>{(info.checks?.length ?? 0) > 0 ? `ตรวจ ${info.checks?.length} รายการ ผ่านหมด` : 'ไม่ได้บันทึกรายการตรวจ'}</p>}
      <p className="whitespace-pre-line break-words">ร่องรอย/ความเสียหาย: {info.damage?.trim() || 'ไม่ได้ระบุ'}</p>
      {info.sign ? <div><p className="text-xs text-gray-600">{info.sign_by ? `ลูกค้าเซ็นเองในลิงก์: ${info.sign_by.name} ${carWhen(info.sign_by.at, true)}` : 'ลายเซ็นลูกค้า'}</p><SignatureView path={info.sign} className="h-16 w-full max-w-[14rem] rounded-lg border border-gray-200 bg-white" /></div> : <p>ไม่มีลายเซ็นลูกค้า</p>}
      {info.share && <p className="break-words">แชร์ตำแหน่งตอนรับรถ: {info.share === 'on' ? 'แชร์แล้ว' : `ไม่ได้แชร์ (${info.share})`}</p>}
    </div>
  )
}

export default function HandoverBlock({ r, settings, videos, className }: { r: Rental; settings: CarSettings; videos: VideoQueue; className?: string }) {
  const [photos, setPhotos] = useState(false)
  const a = r.out_info, b = r.in_info
  const pairs = useMemo(() => photoPairs(a?.photos, b?.photos, photoSpotsOf(settings)), [a, b, settings])
  const paths = pairs.flatMap(p => [...p.out, ...p.back])
  const urls = useCarUrls(photos ? paths : [])
  const skips = r.logs.map(l => ({ id: l.id, at: l.at, skip: skipOf(l) })).filter(x => x.skip)
  if (!a) {
    return <Block title="บันทึกส่ง-รับรถ" icon={ArrowLeftRight} className={className}><p className="text-sm text-gray-600">ยังไม่ได้ส่งรถ เลขไมล์ รูปรถ และลายเซ็นจะขึ้นที่นี่หลังส่งรถ</p></Block>
  }
  const used = typeof a.odo === 'number' && typeof b?.odo === 'number' ? b.odo - a.odo : null
  const free = kmAllowed(r, r.in_at, agreedRule(r, settings))
  const lost = typeof a.energy === 'number' && typeof b?.energy === 'number' ? a.energy - b.energy : 0
  const rows: [string, string, string][] = [
    ['เวลา', carWhen(r.out_at, true), carWhen(r.in_at, true)], ['เลขไมล์', int(a.odo, 'กม.'), int(b?.odo, 'กม.')],
    ['แบต/น้ำมัน', int(a.energy, '%'), int(b?.energy, '%')], ['พนักงาน', a.by || '-', b?.by || '-'],
  ]
  return (
    <Block title="บันทึกส่ง-รับรถ" icon={ArrowLeftRight} className={className}>
      <table className="w-full table-fixed text-sm">
        <thead><tr className="border-b border-gray-200 text-left text-gray-600"><th scope="col" className="w-[28%] py-2 font-medium"><span className="sr-only">รายการ</span></th><th scope="col" className="py-2 font-medium">ตอนส่ง</th><th scope="col" className="py-2 font-medium">ตอนคืน</th></tr></thead>
        <tbody>{rows.map(([k, x, y]) => <tr key={k} className="border-b border-gray-150 align-top"><th scope="row" className="py-2 pr-2 text-left font-normal text-gray-600">{k}</th><td className="break-words py-2 pr-2 text-gray-900">{x}</td><td className="break-words py-2 text-gray-900">{y}</td></tr>)}</tbody>
      </table>
      {used !== null && (
        <p className={clsx('text-sm font-medium', free !== null && used > free ? 'text-red-800' : 'text-gray-900')}>
          ใช้ไป {used.toLocaleString('en-US')} กม.{free !== null ? ` จากสิทธิ์ ${free.toLocaleString('en-US')} กม.${used > free ? ` เกิน ${(used - free).toLocaleString('en-US')} กม.` : ''}` : ' (ไม่จำกัดระยะทาง)'}
          {lost > 0 && ` · แบต/น้ำมันลดลง ${lost}%`}
        </p>
      )}
      {skips.map(x => <DialogMessage key={x.id} tone="warn" text={`ผู้จัดการข้ามขั้นตอน (${carWhen(x.at, true)}): ${x.skip?.steps}\nเหตุผล: ${x.skip?.reason}`} />)}
      <div className="grid gap-3 sm:grid-cols-2">
        <Side title="ตอนส่งรถ" info={a} />
        <Side title="ตอนรับคืน" info={b} />
      </div>
      {!!a.scratch_fee && <p className="text-sm text-gray-700">ลูกค้าเซ็นตกลงค่าซ่อมรอยใหม่ รอยละ {baht(a.scratch_fee)}</p>}
      <RentalVideos r={r} queue={videos} />
      {paths.length > 0 && <button type="button" className="btn-secondary w-full" aria-expanded={photos} onClick={() => setPhotos(v => !v)}><Camera {...ICON_SM} />{photos ? 'ซ่อนรูป' : `${b ? 'ดูรูปเทียบตอนส่ง-ตอนคืน' : 'ดูรูปตอนส่งรถ'} (${paths.length} รูป)`}</button>}
      {photos && pairs.map(p => (
        <div key={p.spot} className="space-y-1.5">
          <p className="break-words text-sm font-medium text-gray-900">{p.spot || 'รูปเพิ่มเติม / ร่องรอย'}</p>
          <div className="grid grid-cols-2 gap-2">
            {([['ตอนส่ง', p.out], ['ตอนคืน', p.back]] as const).map(([label, list]) => (
              <div key={label} className="min-w-0 space-y-2">
                <p className="text-xs text-gray-600">{label}</p>
                {list.length > 0 ? list.map((x, i) => <PhotoTile key={x} url={urls[x]} alt={`${label} ${p.spot || 'รูปเพิ่มเติม'} ${i + 1}`} />) : <p className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-gray-300 text-xs text-gray-600">ไม่มีรูป</p>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </Block>
  )
}
