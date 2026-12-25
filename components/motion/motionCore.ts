// ของกลางของชุดเคลื่อนไหว (ฝั่งเบราว์เซอร์): ตัวดู "อยู่ในจอไหม" ตัวเดียว + ตัวจบทันทีตอนพิมพ์/ซ่อนแท็บ ตัวเดียว
// ทุกฟังก์ชันพังไม่ได้: เบราว์เซอร์เก่าไม่มีของพวกนี้ = แสดงผลจริงทันที ไม่มีการเคลื่อนไหว

export function motionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (document.visibilityState === 'hidden') return false
  if (typeof window.matchMedia !== 'function') return false
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !window.matchMedia('print').matches
}

/** ratio = ต้องเห็นอย่างน้อยกี่ส่วนของความสูง (0 = แตะขอบจอก็นับ) */
export function inViewport(el: Element, ratio = 0): boolean {
  const r = el.getBoundingClientRect()
  if (r.width === 0 && r.height === 0) return false
  const seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)
  return seen > 0 && seen >= r.height * ratio
}

const waiting = new Map<Element, { fn: () => void; ratio: number }>()
let watcher: IntersectionObserver | null = null

/** เรียก fn ครั้งเดียวเมื่อเลื่อนมาเห็น — คืนฟังก์ชันยกเลิก (ผู้เรียกตัดสินเองว่าตอนนั้นควรเคลื่อนไหวไหม) */
export function whenSeen(el: Element, fn: () => void, ratio = 0): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {}
  watcher ??= new IntersectionObserver(entries => {
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]
      const w = waiting.get(e.target)
      if (!e.isIntersecting || !w || e.intersectionRatio < w.ratio) continue
      waiting.delete(e.target)
      watcher?.unobserve(e.target)
      w.fn()
    }
    // scrollMargin (เบราว์เซอร์รุ่นใหม่): เริ่มก่อนโผล่ขอบจอเล็กน้อย — แอปนี้เลื่อนในกล่อง <main> จึงใช้ rootMargin ไม่ได้ผล
  }, { threshold: [0, 0.4], scrollMargin: '96px' } as IntersectionObserverInit)
  waiting.set(el, { fn, ratio })
  watcher.observe(el)
  return () => {
    if (waiting.get(el)?.fn !== fn) return
    waiting.delete(el)
    watcher?.unobserve(el)
  }
}

const running = new Set<() => void>()
let listening = false
function finishAll() {
  const list = Array.from(running)
  running.clear()
  for (let i = 0; i < list.length; i++) list[i]()
}

/** กำลังเคลื่อนไหวอยู่ แล้วสั่งพิมพ์/สลับแท็บ → เรียก done ให้จบที่ค่าจริงทันที ; คืนฟังก์ชันถอนตัว */
export function finishOnPrintOrHide(done: () => void): () => void {
  if (!listening) {
    listening = true
    window.addEventListener('beforeprint', finishAll)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') finishAll() })
  }
  running.add(done)
  return () => { running.delete(done) }
}
