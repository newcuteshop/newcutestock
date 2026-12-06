'use client'
// ===== ผังสถานที่: หน้าแก้ผังต้นแบบ 1 ผัง — Editor โหมด venue + seat_save_venue (ล็อกเวอร์ชันด้วย updated_at) =====
// ไม่รู้ผลตอนบันทึก → อ่านผังจริง (seat_get_venue) เทียบ: ตรง = บันทึกแล้ว ; updated_at เดิม = ยังไม่บันทึก ; อื่น = เครื่องอื่นบันทึก (ชน)
// ผังร้านตั้งต้น (is_seed) → แถบเตือนว่าเป็นผังโดยประมาณจากภาพถ่ายดาวเทียม
import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowLeft, MapPin, Pencil } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { parseSeatVenue, type LayoutDoc, type SeatVenue } from '@/lib/seating'
import { isVersionConflictText, seatErrorText, seatRpc } from '@/components/seating/rpc'
import Editor, { type LayoutRev, type LayoutSaveFn, type LayoutSaveResult } from '@/components/seating/editor/Editor'
import { layoutHash } from '@/components/seating/editor/ops'
import { SEED_CHIP } from './VenueCard'
import VenueInfoDialog from './VenueInfoDialog'

export const SEED_BANNER = 'ผังนี้ทำจากภาพถ่ายดาวเทียม ตำแหน่งห้องน้ำ/ครัว/สนามเด็กเล่นยังต้องยืนยันกับร้าน'

export default function VenueEditorClient({ venue: initial }: { venue: SeatVenue }) {
  const sb = useMemo(() => createClient(), [])
  const [venue, setVenue] = useState(initial)
  const [editInfo, setEditInfo] = useState(false)
  const id = venue.id

  const fetchFresh = useCallback(async (): Promise<SeatVenue | { error: string }> => {
    const res = await seatRpc(sb, 'seat_get_venue', { p_id: id })
    if (!res.ok) return { error: seatErrorText(res.error) }
    return parseSeatVenue(res.data) ?? { error: 'อ่านผังสถานที่ไม่ได้ — ลองใหม่อีกครั้ง' }
  }, [sb, id])

  const onSave: LayoutSaveFn = useCallback(async (doc, rev, opts) => {
    const verify = async (): Promise<LayoutSaveResult> => {
      const fresh = await fetchFresh()
      if ('error' in fresh) return { status: 'unsure', message: 'ไม่แน่ใจว่าบันทึกผังแล้วหรือยัง (เน็ตหลุด) — แตะเพื่อลองใหม่ ระบบไม่บันทึกซ้ำ' }
      if (layoutHash(fresh.layout) === layoutHash(doc)) {
        setVenue(fresh)
        return { status: 'ok', rev: fresh.updated_at, savedAt: fresh.updated_at }
      }
      if (fresh.updated_at === rev) return { status: 'error', message: 'บันทึกผังไม่สำเร็จ (อินเทอร์เน็ตขัดข้อง) — แตะเพื่อลองใหม่' }
      return { status: 'conflict' }
    }
    const res = await seatRpc(sb, 'seat_save_venue', { p: { id, updated_at: String(rev), layout: doc } })
    if (res.ok) {
      const v = parseSeatVenue(res.data)
      if (!v) return verify()
      setVenue(v)
      return { status: 'ok', rev: v.updated_at, savedAt: v.updated_at }
    }
    if (res.answered) {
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
  }, [sb, id, fetchFresh])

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
          <button type="button" className="btn-secondary" onClick={() => setEditInfo(true)}>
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
      />

      {editInfo && <VenueInfoDialog venue={venue} onSaved={setVenue} onClose={() => setEditInfo(false)} />}
    </div>
  )
}
