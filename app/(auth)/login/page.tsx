'use client'
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, Check, Eye, EyeOff, Loader2, Lock, UserRound } from 'lucide-react'
import { loginAction } from './actions'
import { thaiError } from '@/lib/format'
import { loginToEmail } from '@/lib/auth/credentials'
import { safeAgendaNext } from '@/lib/agenda'
import { signOutAction } from '@/lib/auth/sign-out-action'
import {
  clearEnteredThisWindow,
  markEnteredThisWindow,
  unlockEntryGate,
  windowStorageWorks,
} from '@/lib/auth/entry-gate'
import ShopThemeSync from '@/components/theme/ShopThemeSync'
import { ICON, ICON_SM } from '@/components/theme/icons'
import LiveBag, { reducedMotion } from './LiveBag'
import './login.css'

// รอออกจากระบบเดิมไม่เกินเท่านี้ แล้วเปิดปุ่มเข้าสู่ระบบเลย (กันฟอร์มค้าง)
// ถ้ายังไม่เสร็จ loginAction จะเข้าคิวต่อท้ายเอง (Next.js รัน server action ทีละตัว) → ไม่มีทางลบ session ใหม่
const SIGN_OUT_WAIT_MS = 3000

// เข้าได้แล้ว: ให้เห็นถุงโบว์บินขึ้นก่อนเปลี่ยนหน้า (ระหว่างโหลดหน้าถัดไปภาพยังเล่นต่อ จึงรอแค่นี้พอ)
const LAUNCH_MS = 650

const STORAGE_BLOCKED =
  'เบราว์เซอร์นี้บล็อกการเก็บข้อมูลของเว็บ จึงเข้าสู่ระบบไม่ได้ — อนุญาตคุกกี้/ข้อมูลเว็บไซต์สำหรับเว็บนี้ แล้วลองใหม่'

// ความใสของการ์ด: เขียนใน style เพราะตอน build ตัด -webkit- ใน .css ทิ้ง (iPhone ก่อน iOS 18 ต้องใช้)
const GLASS = { WebkitBackdropFilter: 'blur(12px) saturate(160%)', backdropFilter: 'blur(12px) saturate(160%)' }

// ลูกแก้วในพื้นหลัง: ขนาดตามด้านสั้นของจอ วางให้พาดหลังขอบการ์ดทุกขนาดจอ
const ORBS = [
  { x: 'calc(50% - 62vmin)', y: '5%', size: '38vmin' },
  { x: 'calc(50% + 20vmin)', y: '54%', size: '46vmin' },
  { x: 'calc(50% + 38vmin)', y: '10%', size: '15vmin' },
  { x: 'calc(50% - 56vmin)', y: '74%', size: '20vmin' },
]

export default function LoginPage() {
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // ลูกเล่นโลโก้ (LiveBag): นับครั้งที่พิมพ์เพิ่ม / เข้าไม่ผ่าน + เข้าได้แล้ว = ถุงบินขึ้น
  const [typed, setTyped] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [done, setDone] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const launchTimer = useRef(0)
  // กรอกครบแค่ไหน: ชื่อผู้ใช้ 1/4 + รหัสผ่าน 3/4 (เต็มที่ 6 ตัว) — แค่ภาพตกแต่ง ไม่ได้บอกว่ารหัสถูกหรือเดายาก
  const level = (login.trim() ? 0.25 : 0) + 0.75 * Math.min(1, password.length / 6)
  // หน้านี้ prerender เป็น HTML นิ่ง — ก่อน JS โหลดเสร็จ ห้ามกดส่งฟอร์ม
  // (ไม่งั้นเบราว์เซอร์ส่งฟอร์มเองแบบ GET แล้วรหัสผ่านไปโผล่ใน URL / ประวัติ / log)
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => { setHydrated(true) }, [])

  // เปิดหน้านี้ = เริ่มใหม่เสมอ: ลืมการเข้าสู่ระบบของหน้าต่างนี้ + เพิกถอน session เดิม (ถ้ามี) — ดู lib/auth/entry-gate.ts
  // ปุ่มเข้าสู่ระบบรอจนออกจากระบบเสร็จ (ไม่เกิน SIGN_OUT_WAIT_MS)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    let round = 0
    let timer = 0

    function reset() {
      const mine = ++round
      // มาจากหน้าที่ถูกล็อกโดยไม่ได้โหลดหน้าใหม่ → เปิดหน้าจอ (หน้านี้ไม่มีข้อมูลร้าน)
      unlockEntryGate()
      clearEnteredThisWindow()
      setReady(false)
      const finish = () => {
        if (!alive || mine !== round) return
        window.clearTimeout(timer)
        setReady(true)
      }
      window.clearTimeout(timer)
      timer = window.setTimeout(finish, SIGN_OUT_WAIT_MS)
      signOutAction()
        .catch(() => undefined)
        .finally(finish)
    }

    reset()

    // กด Back กลับมาหน้านี้จาก back/forward cache (หน้าเดิมในหน่วยความจำ) → เริ่มใหม่อีกรอบ
    function onPageShow(e: PageTransitionEvent) {
      if (!e.persisted) return
      window.clearTimeout(launchTimer.current)
      setLoading(false)
      setDone(false)
      setError('')
      reset()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => {
      alive = false
      window.clearTimeout(timer)
      window.clearTimeout(launchTimer.current)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  // เข้าไม่ผ่าน: บอกสาเหตุ + ถุงส่ายหน้า + การ์ดสั่นเบาๆ
  // (สั่นด้วย element.animate — ใส่/ถอดคลาสที่การ์ดจะทำให้แอนิเมชันเปิดหน้าเริ่มใหม่)
  function fail(message: string) {
    setError(message)
    setLoading(false)
    setWrong(n => n + 1)
    if (reducedMotion()) return
    card.current?.animate(
      [0, -7, 6, -4, 3, 0].map(x => ({ transform: `translateX(${x}px)` })),
      { duration: 380, easing: 'ease-in-out' }
    )
  }

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (loading || !ready) return

    // อ่านค่าจากฟอร์มตรงๆ ด้วย — กันกรณีเบราว์เซอร์ autofill แล้วไม่ยิง onChange
    const fd = new FormData(e.currentTarget)
    const name = (String(fd.get('username') ?? '') || login).trim()
    const pw = String(fd.get('password') ?? '') || password
    if (!name || !pw) {
      fail('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน')
      return
    }
    // เช็ครูปแบบชื่อผู้ใช้ก่อนส่ง (เซิร์ฟเวอร์ตรวจซ้ำอีกชั้น)
    const resolved = loginToEmail(name)
    if ('error' in resolved) {
      fail(resolved.error)
      return
    }
    // ประตูเข้าระบบจำหน้าต่างด้วย sessionStorage — ถ้าเบราว์เซอร์บล็อก เข้าไปแล้วจะถูกพากลับหน้านี้วนไป → บอกก่อน
    if (!windowStorageWorks()) {
      fail(STORAGE_BLOCKED)
      return
    }

    setLoading(true)
    setError('')
    try {
      const result = await loginAction(name, pw)
      if (result?.error) {
        fail(result.error)
      } else {
        // จำว่าหน้าต่างนี้เข้าสู่ระบบเองแล้ว — ต้องตั้งก่อนเปลี่ยนหน้า ไม่งั้นหน้าระบบจะพากลับมาหน้านี้
        markEnteredThisWindow()
        // โหลดหน้าใหม่ทั้งหน้า เพื่อให้ cookie session ใหม่ถูกใช้ทันที
        // ไปหน้าเลือกร้านก่อน (/select) — มีสิทธิ์ร้านเดียว หน้านั้นพาเข้าร้านนั้นให้เองทันที
        // ยกเว้นมาจาก widget ตารางงาน (?next=/agenda?... — app/day/page.tsx ส่งมา): เข้าตารางงานเลย
        //   รับเฉพาะที่อยู่ของหน้าตารางงาน และหน้างาน b.oncloud ที่เปิดจากตารางงาน (safeAgendaNext) อย่างอื่น/ไม่มี = /select ตามเดิม
        const enter = () => {
          window.location.href = safeAgendaNext(new URLSearchParams(window.location.search).get('next')) ?? '/select'
        }
        if (reducedMotion()) return enter()
        setDone(true)
        launchTimer.current = window.setTimeout(enter, LAUNCH_MS)
      }
    } catch (err: unknown) {
      // เรียก server action ไม่ได้ (เน็ตหลุด ฯลฯ)
      fail(thaiError(err))
    }
  }

  // ช่องกรอก: พิมพ์เพิ่ม = เสื้อผ้าหล่นลงถุง 1 ชิ้น (ลบออกไม่หล่น)
  function type(value: string, before: string, set: (v: string) => void) {
    if (value.length > before.length) setTyped(n => n + 1)
    set(value)
    setError('')
  }

  return (
    // บอสสั่ง 23/12/2569 (ส่งคลิปตัวอย่าง): หน้าเข้าสู่ระบบแบบแก้วใส โทนสว่างตามสีระบบ + โลโก้มีลูกเล่น ไม่นิ่ง
    // การ์ดแก้วใบเดียวกลางจอทุกขนาดจอ (แทนการ์ดขาวแบ่งสองฝั่ง 24/11) ยังใหญ่เกือบเต็มความสูงจอเหมือนเดิม — หน้าตาทั้งหมดอยู่ใน login.css
    <div className="ng-root" data-shop="newcute">
      {/* หน้าเข้าสู่ระบบเป็นของ NEWCUTE (โรสโกลด์) เสมอ — แม้มาจากหน้าร้านเช่า */}
      <ShopThemeSync shop="newcute" />
      <div className="ng-bg" aria-hidden="true">
        {ORBS.map((o, i) => (
          <span key={i} className="ng-orb" style={{ left: o.x, top: o.y, width: o.size, height: o.size }} />
        ))}
      </div>

      <div ref={card} className="ng-card" style={GLASS}>
        <LiveBag level={level} typed={typed} wrong={wrong} mood={done ? 'done' : loading ? 'busy' : 'idle'} />
        <h1 className="ng-title">NEWCUTE</h1>
        <p className="ng-sub">ระบบสต๊อกสินค้าเสื้อผ้า</p>

        <form method="post" onSubmit={handleLogin} className="ng-form" noValidate>
          <div>
            <label htmlFor="login-username" className="ng-label">ชื่อผู้ใช้</label>
            {/* ไอคอนนำหน้าช่อง (ตกแต่ง — ชื่อช่องอยู่ใน <label>) */}
            <div className="input-icon">
              <UserRound {...ICON} />
              <input
                id="login-username" name="username"
                type="text" autoComplete="username"
                autoCapitalize="none" autoCorrect="off" spellCheck={false}
                value={login} onChange={e => type(e.target.value, login, setLogin)}
                className="input" placeholder="เช่น max" aria-describedby="login-username-hint" required
              />
            </div>
            <p id="login-username-hint" className="ng-hint">ใช้อีเมลเดิมก็ได้</p>
          </div>
          <div>
            <label htmlFor="login-password" className="ng-label">รหัสผ่าน</label>
            <div className="input-icon">
              <Lock {...ICON} />
              <input
                id="login-password" name="password"
                type={showPassword ? 'text' : 'password'} autoComplete="current-password"
                autoCapitalize="none" autoCorrect="off" spellCheck={false}
                value={password} onChange={e => type(e.target.value, password, setPassword)}
                className="input ng-pw" placeholder="••••••••" required
              />
              <button
                type="button"
                onClick={() => setShowPassword(s => !s)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 min-h-[44px] min-w-[44px] px-3 rounded-xl font-medium text-brand-700 transition-colors [@media(hover:hover)]:hover:bg-brand-100 active:bg-brand-200"
                aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
              >
                {showPassword ? <EyeOff {...ICON} /> : <Eye {...ICON} />}
                {showPassword ? 'ซ่อน' : 'แสดง'}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="alert-err text-base">
              <AlertCircle {...ICON_SM} />
              <span className="min-w-0 break-words">{error}</span>
            </div>
          )}

          {/* ปุ่มเข้าสู่ระบบ: ชี้เมาส์แล้วยกลอย + แถบแสงวิ่งผ่าน (.lift-hover — ปุ่มที่ยังกดไม่ได้ไม่ยก) */}
          <button
            type="submit"
            disabled={loading || !hydrated || !ready}
            className={`btn-primary lift-hover ng-submit${done ? ' ng-ok' : ''}`}
          >
            {done ? <Check {...ICON} /> : loading && <Loader2 {...ICON} className="animate-spin" />}
            {done ? 'เข้าสู่ระบบแล้ว' : loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            {!loading && <ArrowRight {...ICON} />}
          </button>
        </form>
      </div>
    </div>
  )
}
