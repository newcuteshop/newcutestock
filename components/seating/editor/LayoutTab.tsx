'use client'
// ===== แท็บ "ผัง" ของงาน — ต่อตัวแก้ผัง (Editor) เข้ากับ EventStore + seat_save_layout =====
// - บันทึก: seat_save_layout(p_id, p_layout, p_rev = layout_rev ที่โหลดมา, p_unassign_removed)
//   ไม่รู้ผล → อ่านงานใหม่ (seat_get_event) เทียบผัง: ตรงกัน = บันทึกแล้ว ; rev เดิม = ยังไม่บันทึก (ลองใหม่ได้) ; rev ใหม่แต่ผังไม่ตรง = เครื่องอื่นบันทึก (ชน)
// - บันทึกสำเร็จ → store.setLayoutLocal (แท็บอื่นเห็นผังใหม่ทันที) ; มีแขกหลุดโต๊ะ → store.sync() ดึงแขกที่เปลี่ยน
// - แท็บนี้แสดงอยู่ → อัปเดตข้อมูลทุก 60 วินาที (ตามสเปก) ; งานเก็บถาวร/ลบข้อมูลส่วนตัวแล้ว → ดูผังได้อย่างเดียว
// - fix-15: แถบสถานะการผูกผังกับผังสถานที่ (LayoutLinkBar) ; ผู้จัดการ + งานยังไม่ปิด = ใช้ผังสถานที่แล้วผูกไว้
//   สร้างงานใหม่แล้วมีงานอื่นถูกเลิกผูก → ฟอร์มสร้างงานฝากข้อความไว้ (sessionStorage, ไม่ใส่ใน URL) แสดงครั้งเดียวที่นี่
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Info, Lock, X } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDate, formatThaiDayLong } from '@/lib/format'
import { coupleTitle, parseSeatBundle, seatLinkFlashKey, type LayoutDoc, type SeatEventBundle, type SeatParty } from '@/lib/seating'
import { isLayoutConflict, seatClearRequired, seatErrorText, seatRpc, unassignChairs, unassignRequired } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import Map3dButton from '@/components/seating/map3d/Map3dButton'
import Editor, { type LayoutRev, type LayoutSaveFn, type LayoutSaveResult } from './Editor'
import LayoutLinkBar from './LayoutLinkBar'
import { layoutHash } from './ops'

const thai = new Intl.Collator('th')

export default function LayoutTab(props: { active: boolean }): JSX.Element {
  const { active } = props
  const store = useSeatEvent()
  const { event, parties, setPollMs, applyEvent, applyParties, setLayoutLocal, sync } = store
  const sb = useMemo(() => createClient(), [])

  useEffect(() => {
    if (active) setPollMs(60000)
  }, [active, setPollMs])

  const flashId = event?.id ?? ''
  const [flash, setFlash] = useState<string | null>(null)
  useEffect(() => {
    if (!flashId) return
    try {
      const k = seatLinkFlashKey(flashId)
      const v = window.sessionStorage.getItem(k)
      if (v) { setFlash(v); window.sessionStorage.removeItem(k) }
    } catch {
      // sessionStorage ใช้ไม่ได้ (โหมดส่วนตัวบางเครื่อง) — ไม่มีข้อความฝาก
    }
  }, [flashId])

  const byTable = useMemo(() => {
    const m = new Map<string, SeatParty[]>()
    for (const p of parties) {
      if (!p.table_id) continue
      const list = m.get(p.table_id)
      if (list) list.push(p)
      else m.set(p.table_id, [p])
    }
    m.forEach(list => list.sort((a, b) => thai.compare(a.name, b.name)))
    return m
  }, [parties])
  const kidsTakeSeat = event?.kids_take_seat ?? true
  const editorParties = useMemo(() => ({ byTable, kidsTakeSeat }), [byTable, kidsTakeSeat])
  const eventId = event?.id ?? ''

  /** อ่านงานล่าสุดจากฐานข้อมูล (ยังไม่รวมเข้าข้อมูลกลาง) */
  const fetchFresh = useCallback(async (): Promise<{ bundle: SeatEventBundle } | { error: string }> => {
    const res = await seatRpc(sb, 'seat_get_event', { p_id: eventId })
    if (!res.ok) return { error: seatErrorText(res.error) }
    const b = parseSeatBundle(res.data)
    return b ? { bundle: b } : { error: 'อ่านข้อมูลงานไม่ได้ — ลองใหม่อีกครั้ง' }
  }, [sb, eventId])

  const onSave: LayoutSaveFn = useCallback(async (doc, rev, opts) => {
    const verify = async (): Promise<LayoutSaveResult> => {
      const fresh = await fetchFresh()
      if ('error' in fresh) return { status: 'unsure', message: 'ไม่แน่ใจว่าบันทึกผังแล้วหรือยัง (เน็ตหลุด) — แตะเพื่อลองใหม่ ระบบไม่บันทึกซ้ำ' }
      const e = fresh.bundle.event
      if (layoutHash(e.layout) === layoutHash(doc)) return { status: 'ok', rev: e.layout_rev, savedAt: e.layout_saved_at }
      if (e.layout_rev === rev) return { status: 'error', message: 'บันทึกผังไม่สำเร็จ (อินเทอร์เน็ตขัดข้อง) — แตะเพื่อลองใหม่' }
      return { status: 'conflict' }
    }
    const res = await seatRpc(sb, 'seat_save_layout', { p_id: eventId, p_layout: doc, p_rev: rev, p_unassign_removed: opts.unassign })
    if (res.ok) {
      const d = (res.data ?? {}) as { rev?: unknown; saved_at?: unknown; unassigned?: unknown }
      const r = Number(d.rev)
      if (!Number.isFinite(r)) return verify()
      if (Number(d.unassigned) > 0 || Number((d as { chairs_cleared?: unknown }).chairs_cleared) > 0) void sync()
      return { status: 'ok', rev: r, savedAt: typeof d.saved_at === 'string' ? d.saved_at : new Date().toISOString() }
    }
    if (res.answered) {
      const n = unassignRequired(res.error)
      if (n !== null) return { status: 'unassign', count: n, chairs: unassignChairs(res.error) }
      const c = seatClearRequired(res.error)
      if (c !== null) return { status: 'unassign', count: c, kind: 'chairs' }
      if (isLayoutConflict(res.error)) {
        if (opts.wasUnsure) {
          const v = await verify()
          if (v.status === 'ok') return v
        }
        return { status: 'conflict' }
      }
      return { status: 'error', message: seatErrorText(res.error) }
    }
    return verify()
  }, [sb, eventId, fetchFresh, sync])

  const onLoadLatest = useCallback(async (): Promise<{ doc: LayoutDoc; rev: LayoutRev } | { error: string }> => {
    const fresh = await fetchFresh()
    if ('error' in fresh) return fresh
    applyEvent(fresh.bundle.event)
    applyParties(fresh.bundle.parties)
    return { doc: fresh.bundle.event.layout, rev: fresh.bundle.event.layout_rev }
  }, [fetchFresh, applyEvent, applyParties])

  const onSaved = useCallback((doc: LayoutDoc, rev: LayoutRev, savedAt: string) => {
    setLayoutLocal(doc, Number(rev), savedAt)
  }, [setLayoutLocal])

  if (!event) return <div className="empty-state">กำลังโหลดผัง…</div>

  const title = coupleTitle(event)
  const subtitle = [formatThaiDayLong(event.event_date), event.start_time ? `${event.start_time} น.` : '', event.venue_name ?? '']
    .filter(Boolean).join(' · ')
  const fileBase = `ผัง-${event.name1}-${event.name2}-${formatThaiDate(event.event_date).replace(/\//g, '-')}`

  const canLink = store.canManage && event.status !== 'closed' && !event.purged_at

  if (event.archived || event.purged_at) {
    return (
      <div className="space-y-3">
        <p className="alert-info">
          <Lock {...ICON_SM} />
          <span>{event.archived ? 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับในแท็บ "สรุป & ตั้งค่างาน" ก่อนแก้ผัง' : 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว — ดูผังได้อย่างเดียว'}</span>
        </p>
        <div className="relative h-[60dvh] min-h-[320px] overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
          {/* ดูอย่างเดียว: ลากไม่ได้ = เคอร์เซอร์ปกติ ; ไม่มี <title> ลอยทับผัง (08/12/2569) — ชื่อผังอยู่ที่ aria-label */}
          <LayoutSvg doc={event.layout} viewRotation={0} fills={store.fills} showGrid ariaLabel={`ผังของงาน ${title}`} svgTitle={false} className="absolute inset-0 h-full w-full" />
        </div>
        <Map3dButton source={{ kind: 'staff', doc: event.layout, title }} className="btn-secondary" />
      </div>
    )
  }

  return (
    <Editor
      key={event.id}
      doc={event.layout}
      rev={event.layout_rev}
      savedAt={event.layout_saved_at || null}
      mode="event"
      active={active}
      onSave={onSave}
      onLoadLatest={onLoadLatest}
      onSaved={onSaved}
      parties={editorParties}
      canManage={store.canManage}
      eventId={event.id}
      onRecheck={() => void sync()}
      exportTitle={title}
      exportSubtitle={subtitle}
      exportFileBase={fileBase}
      saveAsVenueName={event.venue_name ? `${event.venue_name} (จากงาน ${title})` : `ผังจากงาน ${title}`}
      canLink={canLink}
      linkedVenueId={event.layout_linked ? event.venue_id : null}
      renderTop={({ openApply, clean }) => (
        <>
          {flash && (
            <div className="alert-info items-center" role="status">
              <Info {...ICON_SM} />
              <p className="min-w-0 flex-1 break-words">{flash}</p>
              <button type="button" className="btn-icon" aria-label="ปิดข้อความ" onClick={() => setFlash(null)}><X {...ICON_SM} /></button>
            </div>
          )}
          <LayoutLinkBar event={event} canLink={canLink} clean={clean} openApply={openApply} onUpdated={applyEvent} onRecheck={sync} />
        </>
      )}
    />
  )
}
