'use client'
// ===== ผังสถานที่: หน้าแก้ผังต้นแบบ 1 ผัง — Editor โหมด venue + seat_save_venue (ล็อกเวอร์ชันด้วย updated_at) =====
// ไม่รู้ผลตอนบันทึก → อ่านผังจริง (seat_get_venue) เทียบ: ตรง = บันทึกแล้ว ; updated_at เดิม = ยังไม่บันทึก ; อื่น = เครื่องอื่นบันทึก (ชน)
// ผังร้านตั้งต้น (is_seed) → แถบเตือนว่าเป็นผังโดยประมาณจากภาพถ่ายดาวเทียม
// fix-15: ผังนี้ผูกกับงาน (linked_event) → แถบ "ผูกกับงาน … — แก้ที่นี่ งานเปลี่ยนตาม" ; บันทึกแล้วผังของงานเปลี่ยนตาม
//   ฐานข้อมูลถามก่อนเหมือนหน้าผังของงาน (unassign_required / seat_clear_required) → กล่องยืนยันเดียวกัน → ส่ง unassign_removed: true
//   การผูกย้ายไปงานอื่นได้โดยเวอร์ชันผังนี้ไม่ขยับ (ใช้ผังสถานที่/สร้างงานจากเครื่องอื่น) → ก่อนเปิดกล่องยืนยัน อ่านงานที่ผูกอยู่ใหม่
//   (กล่องต้องบอกชื่องานที่ถูกต้อง ; อ่านไม่ได้ = ใช้ข้อความจากฐานข้อมูลซึ่งบอกชื่องานไว้แล้ว) และอ่านใหม่ทุกครั้งที่กลับมาที่แท็บนี้
// 10/12/2569 รวมโต๊ะ (fix-20): บันทึกผังที่มีโต๊ะรวมกัน แต่ผังที่ฐานข้อมูลส่งกลับไม่มีการรวม = ยังไม่ได้รัน fix-20 → แถบเตือน
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowLeft, ExternalLink, Link2, MapPin, Pencil } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { mergeGroups, parseSeatVenue, type LayoutDoc, type SeatVenue } from '@/lib/seating'
import { FIX20_TEXT } from '@/lib/seatingMerge'
import { isVersionConflictText, seatClearRequired, seatErrorText, seatRpc, unassignChairs, unassignRequired } from '@/components/seating/rpc'
import { briefText } from '@/components/seating/editor/ApplyVenueDialog'
import Editor, { type LayoutRev, type LayoutSaveFn, type LayoutSaveResult } from '@/components/seating/editor/Editor'
import { layoutHash } from '@/components/seating/editor/ops'
import { SEED_CHIP } from './VenueCard'
import VenueInfoDialog from './VenueInfoDialog'

export const SEED_BANNER = 'ผังนี้ทำจากภาพถ่ายดาวเทียม ตำแหน่งห้องน้ำ/ครัวยังต้องยืนยันกับร้าน'

export default function VenueEditorClient({ venue: initial }: { venue: SeatVenue }) {
  const sb = useMemo(() => createClient(), [])
  const [venue, setVenue] = useState(initial)
  const [editInfo, setEditInfo] = useState(false)
  // ข้อความจากฐานข้อมูลตอนถามยืนยัน (บอกชื่องานที่ผูกอยู่จริง) — ใช้เมื่ออ่านงานที่ผูกใหม่ไม่ได้
  const [hintNote, setHintNote] = useState<string | null>(null)
  // ฐานข้อมูลทิ้งการรวมโต๊ะตอนบันทึก (ยังไม่ได้รัน fix-20)
  const [mergeWarn, setMergeWarn] = useState(false)
  const id = venue.id

  const fetchFresh = useCallback(async (): Promise<SeatVenue | { error: string }> => {
    const res = await seatRpc(sb, 'seat_get_venue', { p_id: id })
    if (!res.ok) return { error: seatErrorText(res.error) }
    return parseSeatVenue(res.data) ?? { error: 'อ่านผังสถานที่ไม่ได้ — ลองใหม่อีกครั้ง' }
  }, [sb, id])

  // อ่านเฉพาะงานที่ผูกอยู่ใหม่ (ไม่แตะผัง/เวอร์ชันในตัวแก้) → ผูกอยู่กับงานไหนตอนนี้ (อ่านไม่ได้ = false)
  const refreshLink = useCallback(async (): Promise<SeatVenue['linked_event'] | false> => {
    const fresh = await fetchFresh()
    if ('error' in fresh) return false
    setVenue(v => ({ ...v, linked_event: fresh.linked_event }))
    return fresh.linked_event
  }, [fetchFresh])

  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') void refreshLink() }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [refreshLink])

  const onSave: LayoutSaveFn = useCallback(async (doc, rev, opts) => {
    const verify = async (): Promise<LayoutSaveResult> => {
      const fresh = await fetchFresh()
      if ('error' in fresh) return { status: 'unsure', message: 'ไม่แน่ใจว่าบันทึกผังแล้วหรือยัง (เน็ตหลุด) — แตะเพื่อลองใหม่ ระบบไม่บันทึกซ้ำ' }
      if (layoutHash(fresh.layout) === layoutHash(doc)) {
        setVenue(fresh)
        return { status: 'ok', rev: fresh.updated_at, savedAt: fresh.updated_at }
      }
      // บันทึกแล้วแต่ฐานข้อมูลทิ้งการรวมโต๊ะ (ยังไม่ได้รัน fix-20) = บันทึกสำเร็จ + แถบเตือน (ไม่ใช่ "ผังถูกแก้จากเครื่องอื่น")
      const noMerge = (d: LayoutDoc): LayoutDoc => ({ ...d, items: d.items.map(i => { if (!i.merge) return i; const c = { ...i }; delete c.merge; return c }) })
      if (mergeGroups(doc.items).size > 0 && mergeGroups(fresh.layout.items).size === 0 && layoutHash(noMerge(fresh.layout)) === layoutHash(noMerge(doc))) {
        setVenue(fresh)
        setMergeWarn(true)
        return { status: 'ok', rev: fresh.updated_at, savedAt: fresh.updated_at }
      }
      if (fresh.updated_at === rev) return { status: 'error', message: 'บันทึกผังไม่สำเร็จ (อินเทอร์เน็ตขัดข้อง) — แตะเพื่อลองใหม่' }
      return { status: 'conflict' }
    }
    const res = await seatRpc(sb, 'seat_save_venue', { p: { id, updated_at: String(rev), layout: doc, unassign_removed: opts.unassign } })
    if (res.ok) {
      const v = parseSeatVenue(res.data)
      if (!v) return verify()
      setHintNote(null)
      setMergeWarn(mergeGroups(doc.items).size > 0 && mergeGroups(v.layout.items).size === 0)
      setVenue(v)
      return { status: 'ok', rev: v.updated_at, savedAt: v.updated_at }
    }
    if (res.answered) {
      // fix-15: งานที่ผูกไว้มีแขกนั่งโต๊ะที่ถูกลบ / เก้าอี้ที่แขกเลือกไว้หายไป → รอยืนยัน (ไม่มีอะไรถูกบันทึก)
      const n = unassignRequired(res.error)
      const c = n === null ? seatClearRequired(res.error) : null
      if (n !== null || c !== null) {
        // ผังยังไม่ถูกบันทึก — อ่านงานที่ผูกอยู่จริงก่อนเปิดกล่องยืนยัน (การผูกอาจย้ายไปงานอื่นจากอีกเครื่อง)
        const linked = await refreshLink()
        setHintNote(linked ? null : seatErrorText(res.error))
        if (n !== null) return { status: 'unassign', count: n, chairs: unassignChairs(res.error) }
        return { status: 'unassign', count: c ?? 0, kind: 'chairs' }
      }
      const msg = seatErrorText(res.error)
      if (isVersionConflictText(msg)) {
        if (opts.wasUnsure) {
          const v = await verify()
          if (v.status === 'ok') return v
        }
        return { status: 'conflict' }
      }
      return { status: 'error', message: msg }
    }
    return verify()
  }, [sb, id, fetchFresh, refreshLink])

  const onLoadLatest = useCallback(async (): Promise<{ doc: LayoutDoc; rev: LayoutRev } | { error: string }> => {
    const fresh = await fetchFresh()
    if ('error' in fresh) return fresh
    setVenue(fresh)
    return { doc: fresh.layout, rev: fresh.updated_at }
  }, [fetchFresh])

  return (
    <div className="space-y-4">
      <div className="page-header">
        <div className="min-w-0 space-y-1">
          <Link href="/seating/venues" className="link inline-flex min-h-[44px] items-center gap-1 text-sm">
            <ArrowLeft {...ICON_SM} />ผังสถานที่ทั้งหมด
          </Link>
          <h1 className="page-title break-words">{venue.name}</h1>
          <p className="page-subtitle flex flex-wrap items-center gap-x-3 gap-y-1">
            {venue.is_seed && <span className="chip bg-brand-100 text-brand-700 border-transparent">{SEED_CHIP}</span>}
            {venue.archived && <span className="chip">เก็บแล้ว</span>}
            {venue.address && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin {...ICON_SM} aria-hidden="true" />
                <span className="min-w-0 break-words">{venue.address}</span>
              </span>
            )}
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn-secondary whitespace-nowrap" onClick={() => setEditInfo(true)}>
            <Pencil {...ICON_SM} />ข้อมูลผัง
          </button>
        </div>
      </div>

      {venue.is_seed && (
        <div className="alert-warn" role="note">
          <AlertTriangle {...ICON_SM} />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">{SEED_BANNER}</p>
            {venue.note && <p className="mt-1 whitespace-pre-line break-words">{venue.note}</p>}
          </div>
        </div>
      )}

      {mergeWarn && (
        <div className="alert-warn" role="alert">
          <AlertTriangle {...ICON_SM} />
          <p className="min-w-0 text-sm">
            <span className="font-semibold">{FIX20_TEXT}</span>
            {' '}— ตำแหน่งโต๊ะบันทึกแล้ว แต่การรวมยังไม่ถูกเก็บ (โหลดหน้าใหม่แล้วจะไม่เห็นการรวม) · กดย้อนกลับเพื่อคืนตำแหน่งเดิม แล้วรวมใหม่หลังรันไฟล์
          </p>
        </div>
      )}

      {venue.linked_event && (
        <div className="alert-info flex-wrap items-center" role="status">
          <Link2 {...ICON_SM} />
          <p className="min-w-0 flex-1 break-words">
            ผูกกับงาน <span className="font-semibold">{briefText(venue.linked_event)}</span> — แก้ที่นี่ งานเปลี่ยนตามทันที (แก้ผังได้ที่หน้านี้เท่านั้น)
          </p>
          <Link href={`/seating/events/${encodeURIComponent(venue.linked_event.id)}?tab=layout`} className="btn-secondary w-full sm:w-auto">
            <ExternalLink {...ICON_SM} />เปิดงาน
          </Link>
        </div>
      )}

      <Editor
        key={venue.id}
        doc={venue.layout}
        rev={venue.updated_at}
        savedAt={venue.updated_at}
        mode="venue"
        onSave={onSave}
        onLoadLatest={onLoadLatest}
        canManage
        exportTitle={venue.name}
        exportSubtitle={venue.address ?? ''}
        exportFileBase={`ผัง-${venue.name}`}
        confirmNote={hintNote ?? (venue.linked_event
          ? `ผังนี้ผูกกับงาน ${briefText(venue.linked_event)} — แขกเป็นของงานนั้น และผังของงานจะเปลี่ยนตามเมื่อบันทึก`
          : null)}
      />

      {editInfo && <VenueInfoDialog venue={venue} onSaved={setVenue} onClose={() => setEditInfo(false)} />}
    </div>
  )
}
