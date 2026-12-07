'use client'
// ===== ตัวแก้ผัง: บันทึกอัตโนมัติ =====
// - แก้แล้วรอ 1.5 วินาทีหลังการแก้ครั้งสุดท้าย → บันทึก ; ส่งได้ทีละคำขอ (ระหว่างส่ง แก้ต่อได้ — ส่งชุดล่าสุดต่อเมื่อเสร็จ)
// - ตรวจผังด้วย normalizeLayout ก่อนส่งทุกครั้ง (ผิด = ไม่ส่ง แสดงข้อผิดพลาด)
// - ล็อกเวอร์ชัน: งาน = layout_rev / ผังต้นแบบ = updated_at (ส่งค่าที่โหลดมา) — ชนกับเครื่องอื่น = หยุดบันทึกอัตโนมัติ (ConflictDialog)
// - ลบโต๊ะที่ยังมีแขก (ฐานข้อมูลตอบ unassign_required) = หยุด รอยืนยัน (RemoveTablesDialog)
// - ไม่รู้ผล (เน็ตหลุด) = ฝั่งผู้เรียกโหลดข้อมูลจริงมาเทียบก่อนตัดสิน ; ยังไม่รู้ = "บันทึกไม่สำเร็จ — แตะเพื่อลองใหม่" (ห้ามขึ้น "บันทึกแล้ว")
// - ยังไม่ได้บันทึก → เตือนก่อนปิดหน้า (beforeunload) ; กดลิงก์ในแอปไปหน้าอื่น → บันทึกให้เสร็จก่อนแล้วค่อยไป
//   บันทึกไม่ได้ (ผิดพลาด/ไม่รู้ผล/ชน/รอยืนยัน/ผังผิด) → ถามก่อนออก (leaveTo ≠ null — ผู้เรียกแสดงกล่องถาม)
// - ออกจากหน้าด้วยวิธีอื่น (ปุ่มย้อนกลับของเบราว์เซอร์) ขณะยังมีที่แก้ค้าง → ส่งบันทึกครั้งสุดท้ายให้ (ไม่ยกเลิกแขกจากโต๊ะที่ลบ)
// - การยืนยันให้แขกหลุดโต๊ะใช้ได้กับการบันทึกครั้งถัดไปครั้งเดียว (สำเร็จหรือไม่ก็ล้าง)
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { normalizeLayout, type LayoutDoc } from '@/lib/seating'
import type { LayoutRev } from './ops'

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'unsure' | 'conflict' | 'unassign' | 'invalid'

export type LayoutSaveResult =
  | { status: 'ok'; rev: LayoutRev; savedAt: string }
  | { status: 'conflict' }
  | { status: 'unassign'; count: number; kind?: 'tables' | 'chairs'; chairs?: number }
  | { status: 'error'; message: string }
  | { status: 'unsure'; message: string }

export interface SaveOpts {
  /** ยืนยันแล้วว่าให้แขกของโต๊ะที่ถูกลบกลายเป็นยังไม่มีโต๊ะ */
  unassign: boolean
  /** ครั้งก่อนจบแบบไม่รู้ผล — ถ้าครั้งนี้ชนเวอร์ชัน ให้ตรวจก่อนว่าเป็นผังของเราเองที่บันทึกไปแล้วหรือไม่ */
  wasUnsure: boolean
}

export type LayoutSaveFn = (doc: LayoutDoc, rev: LayoutRev, opts: SaveOpts) => Promise<LayoutSaveResult>

export const AUTOSAVE_DELAY_MS = 1500

export interface Autosave {
  status: SaveStatus
  message: string | null
  errors: string[]
  savedAt: string | null
  unassignCount: number
  /** รอยืนยันเรื่องอะไร: tables = ลบโต๊ะที่มีแขก ; chairs = เก้าอี้ที่แขกเลือกไว้จะหายไป (fix-14) */
  unassignKind: 'tables' | 'chairs'
  /** kind 'tables': แขกโต๊ะอื่นที่เก้าอี้ที่เลือกไว้จะหายไปด้วยเมื่อยืนยัน (fix-14 — ถามครั้งเดียวให้ครบ) */
  unassignChairs: number
  rev: () => LayoutRev
  savedDoc: () => LayoutDoc
  /** ไม่มีที่แก้ค้าง + ไม่มีคำขอค้าง */
  isClean: () => boolean
  saveNow: () => void
  /** ยืนยันให้แขกของโต๊ะที่ลบกลายเป็นยังไม่มีโต๊ะ (ส่งพร้อมการบันทึกครั้งถัดไป) */
  allowUnassign: () => void
  /** ทำต่อหลังหยุด (ชนเวอร์ชัน/รอยืนยัน) */
  resume: () => void
  /** ผังนี้คือผังที่อยู่ในฐานข้อมูลแล้ว (โหลดล่าสุด / ใช้ผังต้นแบบสำเร็จ) ; savedAt = เวลาบันทึกจากฐานข้อมูล (มี = แสดง "บันทึกแล้ว เวลานั้น") */
  adopt: (doc: LayoutDoc, rev: LayoutRev, savedAt?: string | null) => void
  setRev: (rev: LayoutRev) => void
  /** ลิงก์ที่กดออกจากหน้าไว้ (รอบันทึก หรือรอถาม) — null = ไม่ได้กำลังออก */
  leaveTo: string | null
  /** อยู่หน้านี้ต่อ */
  cancelLeave: () => void
  /** ออกไปเลยโดยไม่บันทึก */
  forceLeave: () => void
}

export default function useAutosave(opts: {
  doc: LayoutDoc
  rev: LayoutRev
  save: LayoutSaveFn
  onSaved?: (doc: LayoutDoc, rev: LayoutRev, savedAt: string) => void
  savedAtInitial?: string | null
}): Autosave {
  const { doc } = opts
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [message, setMessage] = useState<string | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [savedAt, setSavedAt] = useState<string | null>(opts.savedAtInitial ?? null)
  const [unassignCount, setUnassignCount] = useState(0)
  const [unassignKind, setUnassignKind] = useState<'tables' | 'chairs'>('tables')
  const [unassignChairs, setUnassignChairs] = useState(0)

  const docRef = useRef(doc)
  docRef.current = doc
  const savedDocRef = useRef(doc)
  const revRef = useRef<LayoutRev>(opts.rev)
  const saveRef = useRef(opts.save)
  saveRef.current = opts.save
  const onSavedRef = useRef(opts.onSaved)
  onSavedRef.current = opts.onSaved
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inflight = useRef(false)
  const paused = useRef(false)
  const wasUnsure = useRef(false)
  const allowUnassignRef = useRef(false)
  const alive = useRef(true)
  const exitPending = useRef(false)
  const router = useRouter()
  const [leaveTo, setLeaveTo] = useState<string | null>(null)
  const statusRef = useRef<SaveStatus>(status)
  statusRef.current = status

  // ออกจากหน้าแล้วแต่ยังมีที่แก้ค้าง → ส่งบันทึกครั้งสุดท้าย (ไม่รอผล ; ชน/ต้องยืนยัน = ฐานข้อมูลไม่บันทึก ไม่มีอะไรเสีย)
  const flushOnExit = useCallback(() => {
    if (paused.current) return
    const cur = docRef.current
    if (cur === savedDocRef.current) return
    const { doc: norm, errors: errs } = normalizeLayout(cur)
    if (errs.length > 0) return
    void saveRef.current(norm, revRef.current, { unassign: false, wasUnsure: wasUnsure.current }).catch(() => undefined)
  }, [])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (timer.current) clearTimeout(timer.current)
      if (inflight.current) exitPending.current = true
      else flushOnExit()
    }
  }, [flushOnExit])

  const run = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    if (inflight.current || paused.current) return
    const sent = docRef.current
    if (sent === savedDocRef.current) { setStatus('saved'); return }
    const { doc: norm, errors: errs } = normalizeLayout(sent)
    if (errs.length > 0) {
      setErrors(errs)
      setStatus('invalid')
      return
    }
    setErrors([])
    inflight.current = true
    setStatus('saving')
    let res: LayoutSaveResult
    const carried = allowUnassignRef.current
    try {
      res = await saveRef.current(norm, revRef.current, { unassign: carried, wasUnsure: wasUnsure.current })
    } catch {
      res = { status: 'unsure', message: 'ไม่แน่ใจว่าบันทึกผังแล้วหรือยัง — แตะเพื่อลองใหม่' }
    } finally {
      inflight.current = false
      // คำยืนยันให้แขกหลุดโต๊ะใช้ได้กับคำขอที่ส่งไปครั้งเดียว — บันทึกไม่สำเร็จก็ต้องถามใหม่ (เครื่องอื่นอาจจัดแขกเข้าโต๊ะที่จะลบเพิ่ม)
      if (carried) allowUnassignRef.current = false
    }
    if (!alive.current) {
      // ออกจากหน้าไประหว่างส่ง → ถ้าครั้งนี้สำเร็จและยังมีที่แก้หลังจากนั้น ส่งต่ออีกครั้ง
      if (exitPending.current && res.status === 'ok') {
        exitPending.current = false
        revRef.current = res.rev
        savedDocRef.current = sent
        flushOnExit()
      }
      return
    }
    switch (res.status) {
      case 'ok': {
        revRef.current = res.rev
        savedDocRef.current = sent
        wasUnsure.current = false
        setSavedAt(res.savedAt)
        setMessage(null)
        onSavedRef.current?.(norm, res.rev, res.savedAt)
        if (docRef.current !== sent) {
          setStatus('dirty')
          timer.current = setTimeout(() => { void run() }, 300)
        } else setStatus('saved')
        return
      }
      case 'conflict':
        paused.current = true
        setStatus('conflict')
        return
      case 'unassign':
        paused.current = true
        setUnassignCount(res.count)
        setUnassignKind(res.kind ?? 'tables')
        setUnassignChairs(res.chairs ?? 0)
        setStatus('unassign')
        return
      case 'error':
        setMessage(res.message)
        setStatus('error')
        return
      case 'unsure':
        wasUnsure.current = true
        setMessage(res.message)
        setStatus('unsure')
    }
  }, [flushOnExit])

  // แก้เอกสาร → นับเวลาใหม่ ; ย้อนกลับไปตรงกับที่บันทึกแล้ว → บันทึกแล้ว
  useEffect(() => {
    if (paused.current) return
    if (doc === savedDocRef.current) {
      if (timer.current) { clearTimeout(timer.current); timer.current = null }
      if (!inflight.current) setStatus('saved')
      return
    }
    if (!inflight.current) setStatus('dirty')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void run() }, AUTOSAVE_DELAY_MS)
  }, [doc, run])

  // ยังไม่ได้บันทึก → เตือนก่อนปิด/ออกจากหน้า
  useEffect(() => {
    if (status === 'saved') return
    const onBefore = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
      return ''
    }
    window.addEventListener('beforeunload', onBefore)
    return () => window.removeEventListener('beforeunload', onBefore)
  }, [status])

  // ยังไม่ได้บันทึก → กดลิงก์ในแอปไปหน้าอื่น (เมนูข้าง/ปุ่มกลับ) = หยุดไว้ก่อน บันทึกให้เสร็จแล้วค่อยไป
  useEffect(() => {
    if (status === 'saved') return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const t = e.target as Element | null
      const a = t && typeof t.closest === 'function' ? t.closest('a[href]') as HTMLAnchorElement | null : null
      if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return
      let url: URL
      try { url = new URL(a.href, window.location.href) } catch { return }
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return
      e.preventDefault()
      e.stopPropagation()
      setLeaveTo(url.pathname + url.search + url.hash)
      if (statusRef.current === 'dirty') void run()
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [status, run])

  // รอออกอยู่ + บันทึกเสร็จแล้ว → ไปหน้าที่กดไว้
  useEffect(() => {
    if (leaveTo && status === 'saved') {
      setLeaveTo(null)
      router.push(leaveTo)
    }
  }, [leaveTo, status, router])

  const saveNow = useCallback(() => { void run() }, [run])
  const allowUnassign = useCallback(() => { allowUnassignRef.current = true }, [])
  const resume = useCallback(() => {
    paused.current = false
    if (docRef.current === savedDocRef.current) setStatus('saved')
    else {
      setStatus('dirty')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => { void run() }, 0)
    }
  }, [run])
  const adopt = useCallback((d: LayoutDoc, rev: LayoutRev, at?: string | null) => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    savedDocRef.current = d
    revRef.current = rev
    if (at) setSavedAt(at)
    paused.current = false
    wasUnsure.current = false
    allowUnassignRef.current = false
    setMessage(null)
    setErrors([])
    setStatus(docRef.current === d ? 'saved' : 'dirty')
  }, [])
  const setRev = useCallback((rev: LayoutRev) => { revRef.current = rev }, [])
  const cancelLeave = useCallback(() => setLeaveTo(null), [])
  const leaveRef = useRef<string | null>(null)
  leaveRef.current = leaveTo
  const forceLeave = useCallback(() => {
    const to = leaveRef.current
    setLeaveTo(null)
    if (!to) return
    // ตั้งใจทิ้งที่แก้ — ไม่ต้องส่งบันทึกตอนออก
    paused.current = true
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    router.push(to)
  }, [router])

  return {
    status, message, errors, savedAt, unassignCount, unassignKind, unassignChairs,
    rev: () => revRef.current,
    savedDoc: () => savedDocRef.current,
    isClean: () => !inflight.current && docRef.current === savedDocRef.current,
    saveNow, allowUnassign, resume, adopt, setRev, leaveTo, cancelLeave, forceLeave,
  }
}
