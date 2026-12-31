'use client'
// วิดีโอรอบคันตอนส่งและตอนรับคืนข้างกัน (มือถือซ้อนบน-ล่าง) ; แนบเพิ่มทีหลังได้ ระบบจดเวลาที่แนบ
import { useState } from 'react'
import { Video } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { ClipCard, SavedClips, VideoAdder } from '@/components/cars/kit/Videos'
import type { Side, VideoQueue } from '@/components/cars/kit/useVideoQueue'
import type { Rental } from '@/lib/cars'

/** queue อยู่กับหน้าหลัก: เปิดหน้าเซ็นสัญญาระหว่างส่ง คลิปไม่หาย */
export default function RentalVideos({ r, queue }: { r: Rental; queue: VideoQueue }) {
  const [open, setOpen] = useState(false)
  const count = (r.out_info?.videos?.length ?? 0) + (r.in_info?.videos?.length ?? 0)
  const side = (key: Side, title: string, has: boolean) => {
    const info = key === 'out' ? r.out_info : r.in_info, saved = info?.videos ?? [], mine = queue.clips.filter(c => c.side === key)
    return (
      <div className="min-w-0 space-y-3">
        <p className="font-semibold text-gray-900">{title}</p>
        {info?.video_skip && saved.length === 0 && <p className="break-words text-sm text-gray-600">ผู้จัดการข้ามการถ่าย: {info.video_skip}</p>}
        {saved.length > 0 && <SavedClips videos={saved} label={title} />}
        {mine.map((c, i) => <ClipCard key={c.key} clip={c} no={saved.length + i + 1} name={`${r.code}-${key === 'out' ? 'send' : 'return'}`} queue={queue} onRemove={c.error ? () => queue.drop(c.key) : undefined} />)}
        {!has ? <p className="text-sm text-gray-600">ยังไม่ได้รับรถคืน</p> : saved.length + mine.length === 0 && <p className="text-sm text-gray-600">ยังไม่มีวิดีโอ</p>}
        {has && <VideoAdder side={key} queue={queue} count={saved.length + mine.length} keep />}
      </div>
    )
  }
  return (
    <>
      <button type="button" className="btn-secondary w-full" aria-expanded={open} onClick={() => setOpen(v => !v)}><Video {...ICON_SM} />{open ? 'ซ่อนวิดีโอ' : count > 0 ? `${r.in_info ? 'ดูวิดีโอเทียบตอนส่ง-ตอนคืน' : 'ดูวิดีโอตอนส่งรถ'} (${count} คลิป)` : 'วิดีโอรอบคัน (ยังไม่มี)'}</button>
      {(open || queue.clips.length > 0) && <div className="grid gap-4 md:grid-cols-2">{side('out', 'ตอนส่งรถ', !!r.out_info)}{side('done', 'ตอนรับคืน', !!r.in_info)}</div>}
    </>
  )
}
