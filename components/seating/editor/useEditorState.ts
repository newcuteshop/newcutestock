'use client'
// ===== ตัวแก้ผัง: สถานะเอกสาร + ของที่เลือก + ย้อนกลับ/ทำซ้ำ (เก็บได้ 200 ขั้น) =====
// ทุกการเปลี่ยนเอกสาร (เพิ่ม/ย้าย/ย่อขยาย/หมุน/แก้ค่า/เรียงเลข/พื้นหลัง/ขนาดห้อง/ใช้ผังต้นแบบ) = commit 1 ครั้ง = ย้อนกลับได้ 1 ขั้น
// ลากของ = commit ครั้งเดียวตอนปล่อย (ระหว่างลากแสดงผลชั่วคราวในผืนผ้าใบ ไม่ผ่านที่นี่)
// reset = โหลดผังใหม่ทั้งชุด (ผังล่าสุดจากเครื่องอื่น) — ล้างประวัติ
import { useCallback, useMemo, useReducer } from 'react'
import { syncMerges, type LayoutDoc } from '@/lib/seating'
import { syncDocSeatNo } from '@/lib/seatingChairs'

export const HISTORY_CAP = 200

interface EdState {
  doc: LayoutDoc
  sel: string[]
  past: LayoutDoc[]
  future: LayoutDoc[]
}

type Action =
  | { type: 'commit'; doc: LayoutDoc; sel?: string[] }
  | { type: 'select'; sel: string[] }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; doc: LayoutDoc }

function keepSel(sel: string[], doc: LayoutDoc): string[] {
  if (sel.length === 0) return sel
  const ids = new Set(doc.items.map(i => i.id))
  const next = sel.filter(id => ids.has(id))
  return next.length === sel.length ? sel : next
}

function reducer(s: EdState, a: Action): EdState {
  switch (a.type) {
    case 'commit': {
      // fix-14: เลขที่นั่งตามรูปทรง/จำนวนที่นั่ง/รูปแบบล่าสุด (ไม่มีอะไรเปลี่ยน = ผังเดิม)
      // fix-20: กลุ่มรวมโต๊ะถูกต้องเสมอ (ลบ/เปลี่ยนทรง/เปลี่ยนเลขโต๊ะ → เลิกรวม/รหัสรวมใหม่ ; ไม่ขยับโต๊ะ)
      const d1 = syncDocSeatNo(a.doc)
      const mItems = syncMerges(d1.items)
      const doc = mItems === d1.items ? d1 : { ...d1, items: mItems }
      if (doc === s.doc) return a.sel ? { ...s, sel: keepSel(a.sel, s.doc) } : s
      const past = s.past.length >= HISTORY_CAP ? [...s.past.slice(1), s.doc] : [...s.past, s.doc]
      return { doc, sel: keepSel(a.sel ?? s.sel, doc), past, future: [] }
    }
    case 'select':
      return { ...s, sel: keepSel(a.sel, s.doc) }
    case 'undo': {
      if (s.past.length === 0) return s
      const doc = s.past[s.past.length - 1]
      return { doc, sel: keepSel(s.sel, doc), past: s.past.slice(0, -1), future: [s.doc, ...s.future] }
    }
    case 'redo': {
      if (s.future.length === 0) return s
      const doc = s.future[0]
      return { doc, sel: keepSel(s.sel, doc), past: [...s.past, s.doc], future: s.future.slice(1) }
    }
    case 'reset':
      return { doc: a.doc, sel: keepSel(s.sel, a.doc), past: [], future: [] }
  }
}

export interface EditorState {
  doc: LayoutDoc
  sel: string[]
  canUndo: boolean
  canRedo: boolean
  commit: (doc: LayoutDoc, sel?: string[]) => void
  select: (sel: string[]) => void
  undo: () => void
  redo: () => void
  reset: (doc: LayoutDoc) => void
}

export default function useEditorState(initial: LayoutDoc): EditorState {
  const [s, dispatch] = useReducer(reducer, initial, doc => ({ doc, sel: [], past: [], future: [] }))
  const commit = useCallback((doc: LayoutDoc, sel?: string[]) => dispatch({ type: 'commit', doc, sel }), [])
  const select = useCallback((sel: string[]) => dispatch({ type: 'select', sel }), [])
  const undo = useCallback(() => dispatch({ type: 'undo' }), [])
  const redo = useCallback(() => dispatch({ type: 'redo' }), [])
  const reset = useCallback((doc: LayoutDoc) => dispatch({ type: 'reset', doc }), [])
  return useMemo(() => ({
    doc: s.doc, sel: s.sel, canUndo: s.past.length > 0, canRedo: s.future.length > 0, commit, select, undo, redo, reset,
  }), [s, commit, select, undo, redo, reset])
}
