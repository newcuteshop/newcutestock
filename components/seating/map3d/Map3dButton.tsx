'use client'
// ===== ร้านผังงานแต่ง: ปุ่ม "ดู 3 มิติ" + กรอบเต็มจอของผัง 3 มิติ =====
// ไฟล์นี้อยู่ในก้อนเดียวกับผัง 2 มิติ (เล็ก) ; ตัวผัง 3 มิติจริงโหลดเมื่อกดปุ่มเท่านั้น (ก้อน JS แยก ไม่เรนเดอร์ฝั่งเซิร์ฟเวอร์)
//   ใช้ React.lazy แบบเดียวกับ GuestApp (ไม่ใช้ next/dynamic — ประหยัดขนาดหน้าแรก + ชุดทดสอบเรนเดอร์หน้าแขกใน Node โหลดได้)
//   ผังเปิดได้หลังกดปุ่มเท่านั้น (ok/snap เริ่มเป็น false/null ทั้งตอน SSR) → เท่ากับ ssr:false
// - เบราว์เซอร์ที่ไม่รองรับ CSS 3D (transform-style: preserve-3d) = ไม่แสดงปุ่ม ; ก่อนรู้ (ตอน SSR/ก่อน mount) ก็ไม่แสดง
// - เปิด: เต็มจอ 100dvh + ขอบปลอดภัย, ล็อกการเลื่อนหน้า, ดันประวัติ 1 ขั้น (ปุ่มย้อนกลับของมือถือ = ปิด), Esc = ปิด,
//   โฟกัสวนในกรอบ, ปิดแล้วโฟกัสกลับที่ปุ่ม ; ข้อมูลถูกจับไว้ตอนกดเปิด (หน้าแขกรีเฟรชแผนที่ระหว่างดู = ไม่สร้างฉากใหม่กลางทาง)
// - ผัง 3 มิติพัง (โหลดไม่ได้/สร้างฉากไม่ได้/error ระหว่างใช้) → ปิดเอง + แจ้ง "เปิดแบบ 3 มิติไม่ได้ ใช้ผัง 2 มิติแทน" — หน้า 2 มิติไม่พัง
//   โหลดก้อน JS ไม่ได้ (เน็ตหลุดชั่วครู่ในแอป LINE) = ลองใหม่เอง 1 ครั้ง ; ยังไม่ได้ = แจ้งพัง แต่กดปุ่มอีกครั้งจะโหลดใหม่ (React.lazy จำผลพังไว้ถาวร → สร้างตัวใหม่ทุกครั้งที่พัง)
// - Esc ตอนแผงคำอธิบายสีเปิดทับแผนที่ (จอแคบ) = ปิดแผงก่อน ; กดอีกครั้งจึงปิดผัง
// - หัวจอ/แถบล่าง/แผงคำอธิบายสีกันนิ้วซูมทั้งหน้า (touch-action) — Android/LINE Android ไม่มี gesturestart แบบ iOS
// - 07/12/2569: หน้าถูกถ่างซูมทั้งหน้าอยู่ตอนกดเปิด (แขกซูมอ่านข้อความ) → กรอบผังวางทับ "ส่วนที่เห็นบนจอ" (visualViewport) แทนทั้งหน้า
//   (เดิมกรอบเต็มหน้าแต่เห็นแค่บางส่วน ปุ่ม "ปิด" อยู่นอกจอ และถ่างซูมออกไม่ได้เพราะกรอบกันนิ้วซูมทั้งหน้า) — ตามส่วนที่เห็นตลอดที่เปิด
//   หัวจอ/แถบล่างย่อด้วย CSS zoom ตามอัตราซูมของหน้า (ขนาดบนจอเท่าปกติ) ; ข้อความแจ้งพังก็วางในส่วนที่เห็นบนจอ (ไม่หลุดไปล่างสุดของหน้า)
// - onOpen: ผู้ใช้ปุ่มรู้ตอนกดเปิด (หน้าแขก: แผนที่ 2 มิติทิ้งนิ้วที่ยังแตะค้าง — ไม่เลื่อนแผนที่ที่ถูกบังอยู่)
// - ก่อนรู้ว่ารองรับ CSS 3D (ตอน SSR/ก่อน mount) แสดงปุ่มล่องหนขนาดเท่ากันไว้ก่อน — ปุ่มโผล่ทีหลังไม่ดันเนื้อหา/แผนที่ลง
import { Component, Suspense, lazy, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Map3dHeading, Map3dSource } from './types'

const loadViewer = () => import('./Map3dViewer').catch(() => new Promise<void>(res => setTimeout(res, 700)).then(() => import('./Map3dViewer')))
let Map3dViewer = lazy(loadViewer)
const LOADING = <div className="flex flex-1 touch-none items-center justify-center bg-[#FAF7F3] text-[15px] text-[#5E5245]" role="status">กำลังเปิดผัง 3 มิติ</div>

const FAIL_TEXT = 'เปิดแบบ 3 มิติไม่ได้ ใช้ผัง 2 มิติแทน'

class Guard extends Component<{ onError: (e: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  componentDidCatch(e: unknown): void { this.props.onError(e) }
  render(): ReactNode { return this.state.failed ? null : this.props.children }
}

function supports3d(): boolean {
  try {
    return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('transform-style', 'preserve-3d')
  } catch {
    return false
  }
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** กล่องบนจอในพิกัดของ position: fixed ; scale = อัตราที่หน้าถูกถ่างซูม */
type VvBox = { left: number; top: number; width: number; height: number; scale: number }

/** หน้าถูกถ่างซูมทั้งหน้าอยู่ไหม → ส่วนที่เห็นบนจอ (visualViewport) ; ไม่ได้ซูม/ไม่รู้ = null (กรอบเต็มหน้าแบบเดิม) */
function zoomedViewport(): VvBox | null {
  const v = typeof window !== 'undefined' ? window.visualViewport : null
  if (!v || !(v.scale > 1.01) || !(v.width > 0) || !(v.height > 0)) return null
  return { left: v.offsetLeft, top: v.offsetTop, width: v.width, height: v.height, scale: v.scale }
}

const sameBox = (a: VvBox | null, b: VvBox | null): boolean =>
  a === b || (!!a && !!b && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height && a.scale === b.scale)

const TOAST = 'z-[1000] flex items-center gap-2 rounded-lg bg-gray-900 py-1 pl-4 pr-1 text-[15px] text-white'

const ICON_3D = (
  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
  </svg>
)

export default function Map3dButton({ source, className, onOpen }: { source: Map3dSource; className?: string; onOpen?: () => void }) {
  // null = ยังไม่รู้ว่ารองรับ (SSR/ก่อน mount → ปุ่มล่องหนจองที่ไว้) ; false = ไม่รองรับ (ไม่แสดง)
  const [ok, setOk] = useState<boolean | null>(null)
  const [snap, setSnap] = useState<Map3dSource | null>(null)
  const [vv, setVv] = useState<VvBox | null>(null)
  const [notice, setNotice] = useState(false)
  const [heading, setHeading] = useState<Map3dHeading | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const dlgRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const tokenRef = useRef<string | null>(null)
  const backWait = useRef<Promise<void> | null>(null)
  const titleId = useId()

  useEffect(() => { setOk(supports3d()) }, [])

  /** ถอยประวัติขั้นที่ดันไว้ (ถ้ายังอยู่บนสุด) — รอ popstate ไม่เกิน 400ms ก่อนให้เปิดใหม่ได้ */
  const popOwnEntry = useCallback((): void => {
    const tok = tokenRef.current
    tokenRef.current = null
    if (!tok) return
    let top = false
    try { top = (window.history.state as { m3d?: string } | null)?.m3d === tok } catch { top = false }
    if (!top) return
    backWait.current = new Promise<void>(res => {
      const done = (): void => { window.removeEventListener('popstate', done); clearTimeout(t); backWait.current = null; res() }
      const t = setTimeout(done, 400)
      window.addEventListener('popstate', done)
    })
    window.history.back()
  }, [])

  const close = useCallback((): void => {
    setSnap(null)
    popOwnEntry()
  }, [popOwnEntry])

  const fail = useCallback((e: unknown): void => {
    console.error('[map3d] เปิดผัง 3 มิติไม่ได้', e)
    // ตัวโหลดเดิมจำผลพังไว้ → ครั้งหน้าใช้ตัวใหม่ (ก้อน JS ที่โหลดแล้วจะได้จากแคชของ webpack ทันที)
    Map3dViewer = lazy(loadViewer)
    close()
    setNotice(true)
  }, [close])

  const open = async (): Promise<void> => {
    if (snap) return
    if (backWait.current) await backWait.current
    const tok = 'm3d' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
    try {
      const cur = (window.history.state ?? {}) as Record<string, unknown>
      window.history.pushState({ ...cur, m3d: tok }, '')
      tokenRef.current = tok
    } catch {
      tokenRef.current = null
    }
    setNotice(false)
    setHeading(null)
    setVv(zoomedViewport())
    setSnap(source)
    try { onOpen?.() } catch (e) { console.error('[map3d] onOpen', e) }
  }

  // เปิดอยู่: ล็อกการเลื่อนหน้า + ปุ่มย้อนกลับ = ปิด + คีย์บอร์ด (Esc ปิด, Tab วนในกรอบ, คีย์นอกกรอบไม่หลุดไปถึงหน้าใต้)
  useEffect(() => {
    if (!snap) return
    const html = document.documentElement, body = document.body
    const prev = [html.style.overflow, body.style.overflow, body.style.overscrollBehavior]
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    body.style.overscrollBehavior = 'none'
    const onPop = (): void => {
      let st: { m3d?: string } | null = null
      try { st = window.history.state as { m3d?: string } | null } catch { st = null }
      if (!tokenRef.current || st?.m3d !== tokenRef.current) { tokenRef.current = null; setSnap(null) }
    }
    const onKey = (e: KeyboardEvent): void => {
      const dlg = dlgRef.current
      if (!dlg) return
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation()
        // แผงคำอธิบายสีเปิดทับแผนที่ (จอแคบ — ปุ่มปิดแผงแสดงอยู่) → ปิดแผงก่อน (โฟกัสกลับที่ปุ่ม "คำอธิบายสี")
        const legClose = dlg.querySelector<HTMLButtonElement>('.m3d-legend:not([hidden]) .close')
        if (legClose && legClose.getClientRects().length > 0) { legClose.click(); return }
        close()
        return
      }
      const inside = e.target instanceof Node && dlg.contains(e.target)
      if (!inside) {
        e.preventDefault(); e.stopPropagation()
        closeRef.current?.focus()
        return
      }
      if (e.key === 'Tab') {
        const els = Array.from(dlg.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => !el.hasAttribute('disabled') && el.getClientRects().length > 0)
        if (!els.length) return
        const first = els[0], last = els[els.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    // หน้าถูกถ่างซูมอยู่: กรอบตามส่วนที่เห็นบนจอ (เลื่อน/ซูม/แถบของเบราว์เซอร์ยุบ-ขยาย) ; ไม่ได้ซูม = กรอบเต็มหน้าแบบเดิม
    const vvp = window.visualViewport
    const onVv = (): void => { const n = zoomedViewport(); setVv(p => (sameBox(p, n) ? p : n)) }
    vvp?.addEventListener('resize', onVv)
    vvp?.addEventListener('scroll', onVv)
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey, true)
    // โฟกัสแรก: ปุ่มปิด (ถ้าผัง 3 มิติยังไม่ได้ดึงโฟกัสไปที่แผนที่เอง)
    if (!dlgRef.current?.contains(document.activeElement)) closeRef.current?.focus({ preventScroll: true })
    const btn = btnRef.current
    return () => {
      vvp?.removeEventListener('resize', onVv)
      vvp?.removeEventListener('scroll', onVv)
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey, true)
      html.style.overflow = prev[0]
      body.style.overflow = prev[1]
      body.style.overscrollBehavior = prev[2]
      btn?.focus({ preventScroll: true })
    }
  }, [snap, close])

  // ปุ่มหายไปทั้งที่ผังเปิดอยู่ (หน้าเปลี่ยน) → ถอยประวัติขั้นของเราถ้ายังอยู่บนสุด
  useEffect(() => () => { popOwnEntry() }, [popOwnEntry])

  // ข้อความแจ้งพังหายเองใน 6 วินาที ; หน้าถูกถ่างซูมอยู่ = วางในส่วนที่เห็นบนจอ และตามเมื่อเลื่อน/ซูม (เดิมอยู่ล่างสุดของทั้งหน้า มองไม่เห็น)
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(false), 6000)
    const vvp = window.visualViewport
    const onVv = (): void => { const n = zoomedViewport(); setVv(p => (sameBox(p, n) ? p : n)) }
    onVv()
    vvp?.addEventListener('resize', onVv)
    vvp?.addEventListener('scroll', onVv)
    return () => {
      clearTimeout(t)
      vvp?.removeEventListener('resize', onVv)
      vvp?.removeEventListener('scroll', onVv)
    }
  }, [notice])

  if (ok === false) return null
  if (ok === null) {
    // ยังไม่รู้ว่ารองรับ: จองที่ไว้ด้วยปุ่มล่องหนขนาดเท่ากัน (กดไม่ได้ อ่านหน้าจอไม่เห็น)
    return (
      <button type="button" className={className} aria-hidden="true" tabIndex={-1} disabled style={{ visibility: 'hidden' }}>
        {ICON_3D}
        ดู 3 มิติ
      </button>
    )
  }
  const sub = snap ? (snap.kind === 'guest' ? (heading && heading.fromGate && !heading.rotated ? 'มองจากทางเข้า' : '') : snap.title || 'ผังทั้งหมด รวมของที่ซ่อนจากแขก') : ''
  // หน้าถูกถ่างซูมอยู่ = วางทับส่วนที่เห็นบนจอ (ทับค่า inset-0 / 100dvh ของคลาส)
  //   หัวจอ + แถบล่าง (.m3d-bar ผ่าน --m3d-z) ย่อด้วย CSS zoom = ขนาดบนจอเท่าตอนไม่ซูม (เดิมซูม 3 เท่า หัวจอ/แถบกินจอเกือบหมด)
  //   ไม่ย่อปุ่มที่ลอยบนแผนที่ (ตัวผังวัดตำแหน่งปุ่มพวกนั้นด้วย getBoundingClientRect) ; เบราว์เซอร์ที่ไม่รู้จัก zoom = ขนาดเดิม
  const box: CSSProperties | undefined = vv
    ? { left: vv.left, top: vv.top, width: vv.width, height: vv.height, right: 'auto', bottom: 'auto', ['--m3d-z' as string]: String(1 / vv.scale) }
    : undefined
  const toastBody = (
    <>
      <span>{FAIL_TEXT}</span>
      <button type="button" aria-label="ปิดข้อความ" className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-lg text-white" onClick={() => setNotice(false)}>
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </>
  )

  return (
    <>
      <button ref={btnRef} type="button" className={className} aria-haspopup="dialog" onClick={() => { void open() }}>
        {ICON_3D}
        ดู 3 มิติ
      </button>
      {snap && createPortal(
        <div
          ref={dlgRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="fixed inset-0 z-[1000] flex h-[100dvh] flex-col overflow-hidden bg-[#FAF7F3] text-[#241D17]"
          style={box}
        >
          <header
            className="flex min-h-[52px] flex-none items-center gap-2.5 bg-[#2B1D14] py-1 text-[#F7ECDF]"
            style={{
              touchAction: 'none',
              paddingTop: 'max(4px, env(safe-area-inset-top))',
              paddingLeft: 'max(14px, env(safe-area-inset-left))',
              paddingRight: 'max(8px, env(safe-area-inset-right))',
              zoom: vv ? 1 / vv.scale : undefined,
            }}
          >
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="m-0 truncate text-[15px] font-extrabold leading-tight">ผัง 3 มิติ</h2>
              {sub && <p className="m-0 truncate text-xs leading-tight text-[#E3CDB0]">{sub}</p>}
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              className="inline-flex min-h-[44px] min-w-[44px] flex-none items-center justify-center gap-1.5 rounded-xl border border-[#E3CDB0] bg-transparent px-3 text-[15px] font-extrabold text-[#F7ECDF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7ECDF]"
            >
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg>
              ปิด
            </button>
          </header>
          <Guard onError={fail}>
            <Suspense fallback={LOADING}>
              <Map3dViewer source={snap} onError={fail} onHeading={setHeading} />
            </Suspense>
          </Guard>
        </div>,
        document.body,
      )}
      {notice && createPortal(
        vv ? (
          // หน้าถูกถ่างซูมอยู่: กลางล่างของส่วนที่เห็นบนจอ ขนาดบนจอเท่าตอนไม่ซูม (zoom อยู่ที่ตัวข้อความ — ตำแหน่งอยู่ที่กรอบนอกที่ไม่ซูม)
          <div className="pointer-events-none fixed z-[1000] flex items-end justify-center" style={{ left: vv.left, top: vv.top, width: vv.width, height: vv.height }}>
            <div
              role="alert"
              className={'pointer-events-auto max-w-[calc(100%-24px)] ' + TOAST}
              style={{ marginBottom: 'max(16px, env(safe-area-inset-bottom))', zoom: 1 / vv.scale }}
            >
              {toastBody}
            </div>
          </div>
        ) : (
          <div
            role="alert"
            className={'fixed inset-x-0 mx-auto w-fit max-w-[calc(100vw-24px)] ' + TOAST}
            style={{ bottom: 'max(16px, env(safe-area-inset-bottom))' }}
          >
            {toastBody}
          </div>
        ),
        document.body,
      )}
    </>
  )
}
