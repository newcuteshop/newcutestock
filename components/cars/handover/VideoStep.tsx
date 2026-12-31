'use client'
// ขั้นถ่ายวิดีโอรอบคัน: ตอนรับคืนเปิดคลิปตอนส่งเทียบได้ในหน้าเดียว
import { useState } from 'react'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import { ClipCard, ClipsButton, SavedClips, VideoAdder } from '@/components/cars/kit/Videos'
import { removeCarVideos } from '@/lib/carsVideo'
import { Note, type StepProps } from './parts'

export default function VideoStep({ x, patch, videos, boot }: StepProps) {
  const { mode, d, r } = x
  const mine = videos.clips.filter(c => c.side === mode), saved = d.videos.filter(v => !mine.some(c => c.path === v.path))
  const count = mine.length + saved.length
  const [gone, setGone] = useState<{ path: string; key?: string } | null>(null) // คลิปที่กำลังถามก่อนลบ
  const remove = (path: string, key?: string) => {
    if (key) videos.drop(key)
    patch(v => ({ videos: v.videos.filter(q => q.path !== path) }))
    if (path && boot.manager) void removeCarVideos([path]) // คนอื่นไม่มีสิทธิ์ลบไฟล์ : ผู้จัดการลบได้ที่เมนูรายงาน
  }
  return (
    <div className="space-y-4">
      <p className="text-gray-700">{mode === 'out' ? 'ถ่ายรอบคัน 1 รอบก่อนมอบรถ ใช้เทียบตอนรับคืนว่ามีรอยใหม่ไหม' : 'ถ่ายรอบคัน 1 รอบต่อหน้าลูกค้า แล้วเปิดเทียบกับตอนส่ง'} ราว 1 นาที ไม่บันทึกเสียง</p>
      {mode === 'done' && (r.out_info?.videos?.length ? <ClipsButton videos={r.out_info.videos} label="วิดีโอตอนส่งรถ" /> : <Note>ตอนส่งรถไม่ได้ถ่ายวิดีโอไว้ ใช้รูปตอนส่งเทียบแทน</Note>)}
      <VideoAdder side={mode} queue={videos} count={count} big />
      {saved.length > 0 && <SavedClips videos={saved} label="วิดีโอที่ถ่ายไว้" onRemove={path => setGone({ path })} />}
      {mine.map((c, i) => <ClipCard key={c.key} clip={c} no={saved.length + i + 1} name={`${r.code}-${mode === 'out' ? 'send' : 'return'}`} queue={videos} onRemove={() => (c.error ? remove(c.path, c.key) : setGone({ path: c.path, key: c.key }))} />)}
      {mine.some(c => c.stage !== 'sent' && !c.error) && <p className="text-sm text-gray-600">ทำขั้นต่อไปได้เลย ระหว่างส่งอย่าปิดหน้านี้</p>}
      <ConfirmDialog open={gone !== null} title="ลบคลิปนี้" confirmLabel="ลบคลิป" tone="danger" onCancel={() => setGone(null)} onConfirm={() => { if (gone) remove(gone.path, gone.key); setGone(null) }}>
        <p>ลบแล้วเอาคลิปกลับมาไม่ได้ ต้องถ่ายใหม่</p>
      </ConfirmDialog>
    </div>
  )
}
