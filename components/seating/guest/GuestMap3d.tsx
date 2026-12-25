'use client'
// ===== ร้านผังงานแต่ง: ผังของหน้าแขก = ผัง 3 มิติในหน้า (สำรองเป็นผัง 2 มิติเองเงียบๆ — ไม่มีปุ่มสลับ) =====
// บอสสั่ง 08/12/2569 "ผังของแขกให้โชว์เป็น 3D เท่านั้นครับ ไม่ต้องมีปุ่มกดเปลี่ยนรูปแบบ"
// - ทุกที่ที่หน้าแขกมีผัง (การ์ดโต๊ะของคุณ · QR โต๊ะ /t/ · ลิงก์ส่วนตัว /p/ · ผังทั้งหมดใต้ช่องค้นหา) มาที่นี่ผ่าน MapBlock
// - กล่องสูง MAP3D_BOX (ui.tsx) เท่ากันตั้งแต่โครงรอโหลด (เซิร์ฟเวอร์วาดมาใน HTML) จนผัง 3 มิติขึ้น → หน้าไม่กระตุก
// - เลือกผังหลัง mount (เซิร์ฟเวอร์ไม่รู้ว่าเครื่องรองรับไหม) ด้วย chooseGuestMap (lib/seatingMap3dGuard.ts — ฟังก์ชันล้วน มีชุดทดสอบ)
// - ใช้ 2 มิติแทนเอง (ผัง GuestMap เดิม โหลดเฉพาะตอนต้องใช้) เมื่อ: เบราว์เซอร์ไม่รองรับ CSS 3D · โหลดก้อนผัง 3 มิติไม่ได้ (ลองใหม่แล้ว 1 ครั้ง)
//   · สร้างฉาก/ตัวขับพัง · error ระหว่างใช้ (onError) · ErrorBoundary · หน้าเว็บดับระหว่างสร้างผังครั้งก่อน (ใช้ 2 มิติบนเครื่องนั้น 24 ชม.)
//   พังแล้วครั้งหนึ่ง = ผังที่เปิดต่อในหน้านี้ใช้ 2 มิติจนกว่าจะโหลดหน้าใหม่ ; ไม่มีข้อความเตือน (แขกเห็นผังที่ใช้ได้เสมอ)
// - ตัวกันดับซ้ำ (iPhone หน่วยความจำไม่พอ → LINE/Safari ปิดหน้าแล้วโหลดใหม่): ตั้งธง try ก่อนสร้างฉาก (onBuild)
//   วาดเฟรมแรกแล้วล้างธงหลัง GUARD_CLEAR_MS ; ผังหาย/ออกจากหน้า/สลับแอป = ล้างทันที (กลับมาก่อนครบเวลา = ตั้งธงใหม่)
// - ข้อมูลที่รีเฟรชมา (กลับมาที่แท็บ/ปุ่มรีเฟรช) เนื้อหาเดิมแต่เป็นออบเจกต์ใหม่ = ใช้ออบเจกต์เดิม → ไม่สร้างฉากใหม่ กล้องไม่เด้งกลับ
//   โต๊ะ/ที่นั่ง/ผังเปลี่ยนจริง = สร้างฉากใหม่ (ตัวขับเดิมถูกทำลาย) ; ปุ่ม "อยู่ตรงไหน" เปลี่ยน = ไม่สร้างใหม่ (ตัวขับเน้นจุด + ขยับกล้อง)
import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PublicMap } from '@/components/seating/map/LayoutSvg'
import type { SeatLandmark, SeatPublicChair, SeatPublicMate } from '@/lib/seating'
import type { Map3dSource } from '@/components/seating/map3d/types'
import { css3d, loadMap3dViewer, readGuard, writeGuard } from '@/components/seating/map3d/load'
import { chooseGuestMap, GUARD_CLEAR_MS, tryFlag } from '@/lib/seatingMap3dGuard'
import { t } from './i18n'
import { MAP3D_BOX } from './ui'

const Viewer3d = lazy(loadMap3dViewer)
const wait = (ms: number): Promise<unknown> => new Promise(res => setTimeout(res, ms))
const load2d = () => import('./GuestMap').catch(() => wait(700).then(() => import('./GuestMap')))
const GuestMap2d = lazy(load2d)

/** ผัง 3 มิติพังแล้วในหน้านี้ → ผังที่เปิดต่อจากนี้ใช้ 2 มิติ จนกว่าจะโหลดหน้าใหม่ */
let failedThisPage = false
/** ธง try ล่าสุดที่หน้านี้ตั้งเอง — ผังใหม่ในหน้าเดียวกันเจอธงนี้ = ไม่ใช่หน้าเว็บดับ (ไม่ถือเป็นพัง) */
let ownTry: string | null = null
function arm(): void {
  ownTry = tryFlag(Date.now())
  writeGuard(ownTry)
}

class Boundary extends Component<{ onError?: (e: unknown) => void; fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  componentDidCatch(e: unknown): void { this.props.onError?.(e) }
  render(): ReactNode { return this.state.failed ? this.props.fallback : this.props.children }
}

/** ผังเนื้อหาเดิม (ออบเจกต์ใหม่จากการรีเฟรช) → ออบเจกต์เดิม */
function useStableMap(map: PublicMap): PublicMap {
  const ref = useRef<{ key: string; map: PublicMap } | null>(null)
  return useMemo(() => {
    let key = ''
    try { key = JSON.stringify([map.room, map.view_rot, map.items]) } catch { key = '' }
    const prev = ref.current
    if (prev && key && prev.key === key) return prev.map
    ref.current = { key, map }
    return map
  }, [map])
}

type Mode = 'wait' | '3d' | '2d'

export default function GuestMap3d({
  map,
  highlightId,
  highlightLabel,
  landmark,
  ariaLabel,
  showTableButton = true,
  chairs = null,
  mates = null,
}: {
  map: PublicMap
  highlightId: string | null
  /** ป้ายหมุดแทน "โต๊ะของคุณ" (หน้า QR โต๊ะ) */
  highlightLabel?: string
  landmark: SeatLandmark | null
  ariaLabel: string
  /** ผัง 2 มิติสำรองเท่านั้น (ผัง 3 มิติมีปุ่ม "โต๊ะของคุณ" เมื่อมีโต๊ะเสมอ) */
  showTableButton?: boolean
  chairs?: readonly SeatPublicChair[] | null
  /** 09/12/2569 เพื่อนร่วมโต๊ะที่เลือกที่นั่งแล้ว — ป้ายชื่อที่เก้าอี้ (โต๊ะที่เน้นเท่านั้น) */
  mates?: readonly SeatPublicMate[] | null
}) {
  const [mode, setMode] = useState<Mode>('wait')
  const stable = useStableMap(map)
  const tid = highlightId && stable.items.some(i => i.id === highlightId && i.type === 'table') ? highlightId : null
  const mine = tid && chairs && chairs.length > 0 ? chairs : null
  const chairKey = mine ? mine.map(c => c.key + '=' + c.label).join(',') : ''
  const mt = tid && mates && mates.length > 0 ? mates : null
  const mtKey = mt ? mt.map(m => m.name + ':' + m.chairs.map(c => c.key + '=' + c.label).join(',')).join('|') : ''
  const source = useMemo<Map3dSource>(
    () => ({ kind: 'guest', map: stable, highlightId: tid, highlightLabel, chairs: mine, mates: mt }),
    // mine/mt เปลี่ยนออบเจกต์ทุกครั้งที่รีเฟรช — ใช้ chairKey/mtKey (เนื้อหา) แทน
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stable, tid, highlightLabel, chairKey, mtKey],
  )

  // ----- ตัวกันดับซ้ำ -----
  const armed = useRef(false)
  const framed = useRef(false)
  const away = useRef(false)
  const clearT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const disarm = useCallback((): void => {
    clearTimeout(clearT.current)
    clearT.current = undefined
    if (armed.current) {
      armed.current = false
      writeGuard(null)
    }
  }, [])
  const onBuild = useCallback((): void => {
    clearTimeout(clearT.current)
    clearT.current = undefined
    framed.current = false
    away.current = false
    armed.current = true
    arm()
  }, [])
  const onFirstFrame = useCallback((): void => {
    framed.current = true
    clearTimeout(clearT.current)
    clearT.current = setTimeout(disarm, GUARD_CLEAR_MS)
  }, [disarm])
  const fail = useCallback((e: unknown): void => {
    console.error('[map3d] ผัง 3 มิติในหน้าแขกใช้ไม่ได้ ใช้ผัง 2 มิติแทน', e)
    failedThisPage = true
    disarm()
    setMode('2d')
  }, [disarm])

  // เลือกผังหลัง mount (อ่าน localStorage + ถาม CSS.supports ได้เฉพาะในเบราว์เซอร์)
  useEffect(() => {
    if (failedThisPage) { setMode('2d'); return }
    const raw = readGuard()
    const c = chooseGuestMap({ css3d: css3d(), raw: raw !== null && raw === ownTry ? null : raw, now: Date.now() })
    if (c.write !== undefined) writeGuard(c.write)
    setMode(c.mode)
  }, [])

  // ออกจากหน้า/สลับแอป = ล้างธง (หน้าที่ถูกปิดทิ้งตอนอยู่เบื้องหลังไม่ใช่ผังพัง) ; กลับมาก่อนครบเวลา = ตั้งธงใหม่ ; ผังหาย = ล้าง
  useEffect(() => {
    if (mode !== '3d') return
    const hide = (): void => {
      if (!armed.current) return
      disarm()
      away.current = true
    }
    const show = (): void => {
      if (!away.current) return
      away.current = false
      armed.current = true
      arm()
      if (framed.current) clearT.current = setTimeout(disarm, GUARD_CLEAR_MS)
    }
    const onVis = (): void => { if (document.visibilityState === 'hidden') hide(); else show() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', show)
      away.current = false
      disarm()
    }
  }, [mode, disarm])

  const skeleton = <div className="skeleton flex-1" role="status" aria-label={t('loading')} />

  if (mode === '2d') {
    return (
      <Boundary fallback={<p className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-6 text-center text-[15px] text-gray-700" role="alert">{t('map_failed')}</p>}>
        <Suspense fallback={<div className={`flex flex-col overflow-hidden rounded-xl ${MAP3D_BOX}`}>{skeleton}</div>}>
          <GuestMap2d
            map={stable}
            highlightId={highlightId}
            highlightLabel={highlightLabel}
            landmark={landmark}
            showTableButton={showTableButton}
            chairs={chairs}
            ariaLabel={ariaLabel}
          />
        </Suspense>
      </Boundary>
    )
  }

  return (
    <div>
      <div className={`relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-[#FAF7F3] ${MAP3D_BOX}`} data-guest-map={mode}>
        {mode === 'wait' ? skeleton : (
          <Boundary onError={fail} fallback={skeleton}>
            <Suspense fallback={skeleton}>
              <Viewer3d
                source={source}
                variant="inline"
                landmark={landmark}
                onError={fail}
                onBuild={onBuild}
                onFirstFrame={onFirstFrame}
                ariaLabel={ariaLabel}
              />
            </Suspense>
          </Boundary>
        )}
      </div>
      <p className="mt-1.5 hidden text-center text-xs text-gray-500 [@media(pointer:coarse)]:block">{t('map_hint_3d')}</p>
    </div>
  )
}
