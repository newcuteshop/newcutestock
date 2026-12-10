'use client'
// ===== รวมโต๊ะ / แยกโต๊ะ จากแท็บผังภาพรวมงาน (supabase-fix-20) =====
// 10/12/2569 บอส: "เพิ่มปุ่มรวมโต๊ะด้วย โดยคลิกที่โต๊ะที่จะรวม การรวมโต๊ะได้ต้องเป็นโต๊ะรูปทรงเดียวกัน
//   ส่วนหมายเลขโต๊ะก็จะขึ้นว่า c22,c23 แล้วสามารถกดแยกโต๊ะได้อีกครั้ง แล้วเมนูผังสถานที่ก็ต้องเปลี่ยนไปตามนี้ด้วย"
// - บันทึกด้วย seat_save_layout ตัวเดียวกับเปิดเลขที่นั่ง (rev ที่โหลดมา) — งานที่ผูกผังสถานที่ = ผังสถานที่เปลี่ยนตามเอง (fix-15)
// - ครั้งแรกที่รวมสำเร็จ ตรวจว่าฐานข้อมูลเก็บการรวมไว้จริง (seat_event_changes ช่วงสั้นๆ — ไม่โหลดแขกทั้งงาน)
//   ยังไม่ได้รัน fix-20 (ฐานข้อมูลทิ้งช่อง merge) = คืนตำแหน่งโต๊ะเดิมทันที + บอกให้รันไฟล์ + ออกจากโหมดรวม ; รองรับแล้ว = ไม่ตรวจซ้ำจนปิดหน้า
//   ตรวจไม่ได้ (เน็ตหลุด/มีคนแก้ผังต่อ) = ลองอีกครั้ง ; ยังไม่รู้ = บอกตรงๆ ว่าตรวจไม่ได้ (ไม่บอกว่าสำเร็จเฉยๆ)
// - รวม/แยกทีละครั้ง (กันกดซ้ำระหว่างบันทึก — ไม่งั้นครั้งที่สองชน rev แล้วขึ้นว่าผังถูกแก้จากเครื่องอื่น ทั้งที่สำเร็จแล้ว)
import { useMemo, useRef } from 'react'
import { displayCode, mergeGroupOf, parseSeatChanges, type LayoutDoc } from '@/lib/seating'
import { FIX20_TEXT, mergeTables, splitBlock, splitGroup } from '@/lib/seatingMerge'
import { createClient } from '@/lib/supabase/client'
import { isLayoutConflict, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'

/** ฐานข้อมูลเก็บการรวมโต๊ะได้แล้ว (ตรวจครั้งเดียวต่อการเปิดหน้า) */
let mergeSupported = false

type SetToast = (t: { ok: boolean; text: string } | null) => void
/** ผลการรวม: ok = รวมแล้ว · fail = ไม่ได้รวม (แตะโต๊ะอื่นต่อได้) · stop = ฐานข้อมูลยังไม่รองรับ (ออกจากโหมดรวม) · busy = ครั้งก่อนยังบันทึกไม่เสร็จ */
export type MergeResult = 'ok' | 'fail' | 'stop' | 'busy'

export function useMergeTables(setToast: SetToast) {
  const { event, setLayoutLocal, sync } = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const busy = useRef(false)

  async function save(doc: LayoutDoc, rev: number): Promise<{ rev: number; savedAt: string } | null> {
    const ev = event
    if (!ev) return null
    const res = await seatRpc(sb, 'seat_save_layout', { p_id: ev.id, p_layout: doc, p_rev: rev, p_unassign_removed: false })
    if (res.ok) {
      const d = (res.data ?? {}) as { rev?: unknown; saved_at?: unknown }
      const r = Number(d.rev)
      if (Number.isFinite(r)) {
        const savedAt = typeof d.saved_at === 'string' ? d.saved_at : new Date().toISOString()
        setLayoutLocal(doc, r, savedAt)
        return { rev: r, savedAt }
      }
    }
    void sync()
    setToast({
      ok: false,
      text: !res.ok && res.answered && !isLayoutConflict(res.error)
        ? `บันทึกผังไม่สำเร็จ — ${seatErrorText(res.error)}`
        : 'ผังเพิ่งถูกแก้จากอีกเครื่อง หรือเน็ตหลุด — โหลดผังล่าสุดแล้ว ลองอีกครั้ง',
    })
    return null
  }

  /** ฐานข้อมูลเก็บกลุ่ม g ไว้ไหม: true / false (ยังไม่ได้รัน fix-20) / null (ไม่รู้ — เน็ตหลุด หรือมีคนแก้ผังต่อแล้ว) */
  async function stored(g: string, rev: number, savedAt: string): Promise<boolean | null> {
    const ev = event
    if (!ev) return null
    const t = Date.parse(savedAt)
    const since = new Date((Number.isFinite(t) ? t : Date.now()) - 2000).toISOString()
    const res = await seatRpc(sb, 'seat_event_changes', { p_id: ev.id, p_since: since })
    if (!res.ok) return null
    const e = parseSeatChanges(res.data)?.event
    if (!e || e.layout_rev !== rev) return null
    return e.layout.items.filter(it => it.merge?.g === g).length >= 2
  }

  async function storedRetry(g: string, rev: number, savedAt: string): Promise<boolean | null> {
    const first = await stored(g, rev, savedAt)
    if (first !== null) return first
    await new Promise(res => setTimeout(res, 1500))
    return stored(g, rev, savedAt)
  }

  /** รวมโต๊ะ addId เข้ากลุ่มของ baseId */
  async function onMerge(baseId: string, addId: string): Promise<MergeResult> {
    const ev = event
    if (!ev || ev.archived || ev.purged_at) return 'fail'
    if (busy.current) return 'busy'
    const before = ev.layout
    const r = mergeTables(before, baseId, addId)
    if ('error' in r) { setToast({ ok: false, text: r.error }); return 'fail' }
    busy.current = true
    try {
      setToast({ ok: true, text: 'กำลังรวมโต๊ะ…' })
      const saved = await save(r.doc, ev.layout_rev)
      if (!saved) return 'fail'
      const head = r.doc.items.find(t => t.id === baseId)
      const g = head?.merge?.g ?? baseId
      const code = head ? displayCode(head) : ''
      if (!mergeSupported) {
        const ok = await storedRetry(g, saved.rev, saved.savedAt)
        if (ok === false) {
          // ฐานข้อมูลทิ้งการรวม แต่ย้ายโต๊ะไปแล้ว → คืนตำแหน่งเดิม (แยกโต๊ะทีหลังไม่ได้เพราะไม่มีตำแหน่งเดิมเก็บไว้)
          const back = await save(before, saved.rev)
          setToast({ ok: false, text: `${FIX20_TEXT}${back ? ' (คืนตำแหน่งโต๊ะเดิมแล้ว)' : ''}` })
          return 'stop'
        }
        if (ok === null) {
          setToast({
            ok: false,
            text: `ย้ายโต๊ะ ${code} มาต่อกันแล้ว แต่ตรวจไม่ได้ว่าฐานข้อมูลเก็บการรวมไว้ (เน็ตหลุด หรือมีคนแก้ผังพร้อมกัน) — โหลดหน้าใหม่ ถ้าไม่ขึ้น "${code}" แปลว่ายังไม่ได้รันไฟล์ fix-20`,
          })
          return 'stop'
        }
        mergeSupported = true
      }
      setToast({
        ok: true,
        text: `รวมเป็นโต๊ะ ${code} แล้ว — แขกและเลขที่นั่งของแต่ละโต๊ะเหมือนเดิม${ev.layout_linked ? ' · ผังสถานที่เปลี่ยนตามแล้ว' : ' · งานนี้ไม่ได้ผูกผังสถานที่ (ผังสถานที่ไม่เปลี่ยน)'}`,
      })
      return 'ok'
    } finally {
      busy.current = false
    }
  }

  /** แยกทั้งกลุ่มของโต๊ะนี้ (โต๊ะกลับที่เดิม) */
  async function onSplit(tableId: string): Promise<void> {
    const ev = event
    if (!ev || ev.archived || ev.purged_at) return
    if (busy.current) { setToast({ ok: false, text: 'กำลังบันทึกครั้งก่อน — รอสักครู่แล้วกดอีกครั้ง' }); return }
    const group = mergeGroupOf(ev.layout.items, tableId)
    if (group.length < 2) return
    const block = splitBlock(ev.layout, group.map(t => t.id))
    if (block) { setToast({ ok: false, text: block }); return }
    const code = displayCode(group[0])
    busy.current = true
    try {
      setToast({ ok: true, text: `กำลังแยกโต๊ะ ${code}…` })
      const saved = await save(splitGroup(ev.layout, tableId), ev.layout_rev)
      if (saved) {
        setToast({ ok: true, text: `แยกโต๊ะ ${code} แล้ว — โต๊ะกลับที่เดิม${ev.layout_linked ? ' · ผังสถานที่เปลี่ยนตามแล้ว' : ''}` })
      }
    } finally {
      busy.current = false
    }
  }

  return { onMerge, onSplit }
}
