'use client'
// ปุ่มย้อนกลับของมือถือ: กล้องเปิดอยู่หรือมีวิดีโอที่ยังส่งไม่ถึงร้าน = ให้ชั้นบนสุดจัดการ ไม่ออกจากหน้า
// ทั้งหน้าเพิ่มรายการประวัติไว้รายการเดียว : กล้องปิดพร้อมกับคลิปเข้าคิวในจังหวะเดียวกันจึงไม่ชนกัน
import { useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

interface Layer { back(): void }
const layers: Layer[] = []
let users = 0, was = false, path = '', href = ''
const held = () => { try { return (window.history.state as { carHold?: boolean } | null)?.carHold === true } catch { return false } }
const here = () => { path = window.location.pathname; href = window.location.href }
/** อยู่บนรายการที่เพิ่มไว้ ; Next เขียนประวัติทับตอน router.refresh() ป้ายจึงหายได้ จำไว้เองด้วย */
const onHold = () => held() || (was && path === window.location.pathname)
function hold() {
  try {
    if (!onHold()) window.history.pushState({ carHold: true }, '', path === window.location.pathname ? href : undefined)
    else if (!held()) window.history.replaceState({ carHold: true }, '')
  } catch { return }
  was = true
}
let freeing: (() => void) | null = null
function onPop() {
  if (freeing) { was = held(); setTimeout(freeing, 0); freeing = null; return } // รอ Next จัดการการย้อนให้จบก่อน ไม่งั้นคำสั่งไปหน้าใหม่ถูกทิ้ง
  const from = was
  was = held()
  if (was || !from || window.location.pathname !== path) return
  const top = layers[layers.length - 1]
  if (top) { hold(); top.back() } else window.history.back() // ไม่มีอะไรค้างแล้ว = ย้อนกลับจริง
}

/** camera = อยู่บนชั้นอื่นเสมอ */
export function useBackLayer(on: boolean, onBack: () => void, camera = false): void {
  const fn = useRef(onBack)
  fn.current = onBack
  useEffect(() => {
    if (users++ === 0) { was = held(); here(); window.addEventListener('popstate', onPop) }
    return () => { if (--users === 0) window.removeEventListener('popstate', onPop) }
  }, [])
  useEffect(() => {
    if (!on) return
    const layer: Layer = { back: () => fn.current() }
    if (camera) layers.push(layer); else layers.unshift(layer)
    if (path !== window.location.pathname) was = held()
    here()
    hold()
    return () => { layers.splice(layers.indexOf(layer), 1) }
  }, [on, camera])
}
/** เปลี่ยนที่อยู่ของหน้านี้โดยไม่โหลดใหม่ */
export function setPageUrl(url: string): void {
  try { const on = onHold(); window.history.replaceState(on ? { carHold: true } : null, '', url); was = on; here() } catch { /* ที่อยู่เดิมใช้ต่อได้ */ }
}
/** เปลี่ยนหน้าหรือโหลดข้อมูลใหม่แล้ว: จำให้ตรงกับรายการประวัติที่อยู่ตอนนี้ */
export function syncPage(): void {
  if (was && path === window.location.pathname) hold(); else was = held()
  here()
}
/** ไปหน้าอื่นด้วย replace โดยไม่ทิ้งหน้านี้ไว้ในประวัติ (ฟอร์มที่บันทึกแล้ว ปัดกลับมาไม่ควรเจออีก) */
export function dropPage(go: () => void): void {
  if (!onHold() || users === 0) { go(); return }
  freeing = go
  setTimeout(() => { if (freeing === go) { freeing = null; go() } }, 600) // เบราว์เซอร์ไม่แจ้งว่าย้อนแล้ว
  window.history.back()
}

/** โหลดข้อมูลเมนูใหม่เมื่อไม่มีวิดีโอค้าง : โหลดไม่สำเร็จ Next เปิดทั้งหน้าใหม่ คลิปที่กำลังส่งจะหาย */
export function useLateRefresh(busy: boolean): () => void {
  const router = useRouter()
  const owed = useRef(false), wait = useRef(busy)
  wait.current = busy
  useEffect(() => { if (!busy && owed.current) { owed.current = false; router.refresh() } }, [busy, router])
  return useCallback(() => { if (wait.current) owed.current = true; else router.refresh() }, [router])
}
