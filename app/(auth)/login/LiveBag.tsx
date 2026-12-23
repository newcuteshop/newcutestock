'use client'
import { useEffect, useRef, useState } from 'react'

// โลโก้มีชีวิตของหน้าเข้าสู่ระบบ (บอสสั่ง 23/12/2569 จากคลิปตัวอย่างการ์ดแก้วใส + จรวด: "มีลูกเล่นตรงโลโก้ ไม่ให้ดูนิ่ง")
// รูปเดียวกับ components/theme/BrandMark.tsx (ถุงช้อปปิ้งโบว์) แต่แยกชิ้นให้ขยับได้ — หน้าอื่นยังใช้ BrandMark แบบนิ่งเหมือนเดิม
//   เปิดหน้า  ถุงหล่นลงแท่นแล้วเด้ง โบว์ผูกตัวเอง     · อยู่เฉยๆ  ถุงแกว่งเบาๆ โบว์กระพือ ประกายวิบ
//   พิมพ์     เสื้อผ้าหล่นลงถุงทีละชิ้น ถุงยุบรับ       · level     กรอกครบแค่ไหน (0-1) → สีในถุงสูงขึ้น เสื้อผ้าโผล่พ้นปากถุง
//   busy      โบว์กระพือถี่ (กำลังตรวจรหัส)            · done      โบว์กระพือเป็นปีก ถุงบินขึ้นพ้นการ์ด
//   ผิด       ถุงส่ายหน้า (wrong เพิ่มขึ้นทีละ 1)       · แตะโลโก้  เสื้อผ้ากระโดดลงถุง 3 ชิ้น
// ตกแต่งล้วน aria-hidden · เครื่องที่ตั้ง "ลดการเคลื่อนไหว" เห็นเป็นโลโก้นิ่ง (CSS ปิดใน globals.css · ส่วนที่สั่งจาก JS เช็ค reducedMotion() เอง)

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// เสื้อผ้าชิ้นเล็ก วาดรอบจุด (0,0) กว้างราว 14 หน่วย
const WEAR = {
  tee: 'M-6.2 -5L-2.4 -6.4Q0 -3.8 2.4 -6.4L6.2 -5L7.6 -.6L4.6 .4V6.6H-4.6V.4L-7.6 -.6Z',
  dress: 'M-3 -7.4L-2.4 -4.6Q0 -3 2.4 -4.6L3 -7.4L4 -7V-1.2L6.8 6.4Q0 8.4 -6.8 6.4L-4 -1.2V-7Z',
  pants: 'M-4.6 -6.6H4.6L6 6.6H1.4L0 -1.4L-1.4 6.6H-6Z',
  heart: 'M0 6C-9 .2 -6.8 -5.8 -3.2 -5.8C-1.4 -5.8 0 -4.4 0 -3.2C0 -4.4 1.4 -5.8 3.2 -5.8C6.8 -5.8 9 .2 0 6Z',
} as const
type Wear = keyof typeof WEAR
const WEAR_ORDER: Wear[] = ['tee', 'heart', 'dress', 'pants']

// ถุงบินขึ้น: ประกายพุ่งตามใต้ถุง (ตำแหน่งตายตัว ไม่สุ่ม — หน้านี้ prerender ค่าต้องตรงกันสองฝั่ง)
const TRAIL = [
  { x: 24, y: 58, r: 2.6, d: 0 }, { x: 32, y: 61, r: 3.4, d: 60 }, { x: 40, y: 58, r: 2.6, d: 30 },
  { x: 28, y: 66, r: 2, d: 130 }, { x: 37, y: 67, r: 2.2, d: 160 }, { x: 32, y: 72, r: 1.6, d: 220 },
]
const TWINKLE = [
  { x: 7, y: 17, s: 1, d: 0 }, { x: 57, y: 11, s: 1.25, d: 1.5 }, { x: 61, y: 37, s: 0.75, d: 2.6 },
]
const STAR = 'M0 -4Q.5 -.5 4 0Q.5 .5 0 4Q-.5 .5 -4 0Q-.5 -.5 0 -4Z'
const BAG = 'M18.5 22L45.5 22Q47 22 47.2 23.5L49.8 51.5Q50 54.5 47 54.5L17 54.5Q14 54.5 14.2 51.5L16.8 23.5Q17 22 18.5 22Z'

const REST_MS = 120_000 // ไม่มีใครแตะเครื่องนานเท่านี้ โลโก้หยุดพัก (เปิดหน้านี้ทิ้งไว้ทั้งวันเครื่องไม่ร้อน) ขยับเมาส์/แตะ/พิมพ์ = เล่นต่อ
const MAX_DROPS = 5 // พิมพ์รัว/กดค้าง ไม่ให้ชิ้นที่กำลังหล่นกองเกินนี้

type LiveBagProps = {
  level: number
  typed: number // เพิ่มทุกครั้งที่พิมพ์เพิ่ม
  wrong: number // เพิ่มทุกครั้งที่เข้าไม่ผ่าน
  mood: 'idle' | 'busy' | 'done'
}

export default function LiveBag({ level, typed, wrong, mood }: LiveBagProps) {
  const bag = useRef<HTMLDivElement>(null)
  const nextId = useRef(0)
  const [drops, setDrops] = useState<{ id: number; wear: Wear; x: number; delay: number }[]>([])

  function drop(count: number) {
    if (reducedMotion()) return
    const fresh = Array.from({ length: count }, (_, i) => {
      const id = nextId.current++
      return { id, wear: WEAR_ORDER[id % WEAR_ORDER.length], x: [32, 27, 37][id % 3], delay: i * 110 }
    })
    setDrops(d => [...d, ...fresh].slice(-MAX_DROPS))
    // ถุงยุบรับน้ำหนักตอนชิ้นตกถึง แล้วเด้งกลับ (composite แทนที่ได้ — พิมพ์รัวก็เริ่มใหม่ ไม่สะสม)
    bag.current?.animate(
      [
        { transform: 'none' },
        { transform: 'scale(1.06, .93)', offset: 0.35 },
        { transform: 'scale(.97, 1.04)', offset: 0.65 },
        { transform: 'none' },
      ],
      { duration: 340, delay: 170, easing: 'ease-out' }
    )
  }

  useEffect(() => {
    if (typed > 0) drop(1)
  }, [typed])

  useEffect(() => {
    if (wrong === 0 || reducedMotion()) return
    bag.current?.animate(
      [0, -13, 11, -8, 6, -3, 0].map(deg => ({ transform: `rotate(${deg}deg)` })),
      { duration: 620, easing: 'ease-in-out' }
    )
  }, [wrong])

  const [rest, setRest] = useState(false)
  useEffect(() => {
    let timer = 0
    const wake = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setRest(true), REST_MS)
      setRest(false)
    }
    wake()
    const events = ['pointermove', 'pointerdown', 'keydown'] as const
    events.forEach(n => window.addEventListener(n, wake, { passive: true }))
    return () => {
      window.clearTimeout(timer)
      events.forEach(n => window.removeEventListener(n, wake))
    }
  }, [])

  const peek = (at: number) => (level >= at ? 'ng-peek ng-peek-in' : 'ng-peek')

  return (
    <div className={`ng-logo ng-${mood}${rest ? ' ng-rest' : ''}`} aria-hidden="true" onClick={() => mood === 'idle' && drop(3)}>
      <div className="ng-pad" />
      <div className="ng-fly">
        <div ref={bag} className="ng-bag">
          <svg viewBox="0 0 64 64" className="ng-svg" focusable="false">
            <defs>
              <clipPath id="ng-bag-clip"><path d={BAG} /></clipPath>
            </defs>
            <g className="ng-sway">
              {/* เสื้อผ้าโผล่พ้นปากถุง (อยู่หลังหูหิ้วและตัวถุง) */}
              <g transform="translate(22 14.5) rotate(-20) scale(1.15)"><path className={peek(0.4)} d={WEAR.tee} /></g>
              <g transform="translate(43 13) rotate(17) scale(1.15)"><path className={`${peek(0.7)} ng-tint`} d={WEAR.dress} /></g>
              <g transform="translate(32 4.5) scale(.8)"><path className={peek(0.95)} d={WEAR.heart} /></g>
              <path className="ng-line ng-handle" d="M24.5 27C24.5 11.5 39.5 11.5 39.5 27" />
              {/* ชิ้นที่กำลังหล่น: จบแล้วเอาออก */}
              {drops.map(d => (
                <g key={d.id} transform={`translate(${d.x} 0)`}>
                  <path
                    className={d.id % 2 ? 'ng-drop ng-tint' : 'ng-drop'}
                    style={{ animationDelay: `${d.delay}ms` }}
                    d={WEAR[d.wear]}
                    onAnimationEnd={() => setDrops(all => all.filter(o => o.id !== d.id))}
                  />
                </g>
              ))}
              {/* ตัวถุง + ระดับสีข้างใน */}
              <path className="ng-body" d={BAG} />
              <g clipPath="url(#ng-bag-clip)">
                <g className="ng-level" style={{ transform: `translateY(${4 + (1 - level) * 32}px)` }}>
                  <path className="ng-wave" d="M-32 22Q-24 19.5 -16 22T0 22T16 22T32 22T48 22T64 22T80 22T96 22V60H-32Z" />
                </g>
                <path className="ng-shine" d="M20 24L25 24L22.4 53L17.4 53Z" />
              </g>
              <path className="ng-line ng-edge" d={BAG} />
              {/* โบว์: ชาย · ห่วงซ้าย-ขวา (กระพือรอบปม) · ปม */}
              <g className="ng-bow">
                <path className="ng-rose" d="M30.5 39L27.5 47.5L31 46.5L32 49L33 46.5L36.5 47.5L33.5 39Z" />
                <path className="ng-rose ng-loop-l" d="M31 36.5C28 31.5 21 31 21 37.5C21 43.5 28 43.5 31 39.5Z" />
                <path className="ng-rose ng-loop-r" d="M33 36.5C36 31.5 43 31 43 37.5C43 43.5 36 43.5 33 39.5Z" />
                <circle className="ng-rose ng-knot" cx={32} cy={38} r={3.2} />
              </g>
            </g>
          </svg>
        </div>
      </div>
      <svg viewBox="0 0 64 64" className="ng-svg ng-sparks" focusable="false">
        {TWINKLE.map(t => (
          <g key={t.x} transform={`translate(${t.x} ${t.y}) scale(${t.s})`}>
            <path className="ng-star" style={{ animationDelay: `${t.d}s` }} d={STAR} />
          </g>
        ))}
        {TRAIL.map(t => (
          <circle key={t.d} className="ng-puff" style={{ animationDelay: `${180 + t.d}ms` }} cx={t.x} cy={t.y} r={t.r} />
        ))}
      </svg>
    </div>
  )
}
