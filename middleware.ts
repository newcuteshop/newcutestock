import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { sessionCookieOptions } from '@/lib/supabase/cookies'
import { DAY_COOKIE, dayCookieOptions, isDayPath, isPublicPath } from '@/lib/auth/entry-gate'
import { DAY_TOKEN_RE, safeAgendaNext } from '@/lib/agenda'
import { seatEventForHost, seatHostRewrite } from '@/lib/seating'
import { carHostRewrite, isCarHost } from '@/lib/carsLink'

type PendingCookie = { name: string; value: string; options: CookieOptions }

export async function middleware(request: NextRequest) {
  // ชื่อเว็บเฉพาะงาน (เช่น maxbewwedding.vercel.app — SEAT_HOST_EVENTS ใน lib/seating.ts): เป็นของแขกเท่านั้น
  //   "/", "/p/<โทเคน>", "/t/<โต๊ะ>", "/rsvp" → แสดงหน้าแขกของงานนั้น (rewrite — ที่อยู่บนจอยังสั้นเหมือนเดิม)
  //   /seat/... และ /api/seat/... ไม่ผ่าน middleware (matcher ข้าม) ทำงานตามปกติ ; path อื่น (หน้าทีมงาน) → พากลับ "/"
  // ชื่อเว็บของร้านเช่ารถ (CAR_HOST ใน lib/carsLink.ts): "/<โทเคน>" → หน้าลูกค้า ; หน้าหลังร้านเปิดจากชื่อนี้ไม่ได้
  const host = request.headers.get('host'), hostSlug = seatEventForHost(host), carHost = isCarHost(host)
  if (hostSlug || carHost) {
    const target = hostSlug ? seatHostRewrite(hostSlug, request.nextUrl.pathname) : carHostRewrite(request.nextUrl.pathname)
    const url = request.nextUrl.clone()
    if (target) {
      url.pathname = target
      return NextResponse.rewrite(url)
    }
    url.pathname = '/'
    url.search = ''
    return NextResponse.redirect(url)
  }

  const path = request.nextUrl.pathname

  // /.well-known/* : ระบบนี้ไม่มีไฟล์พวกนี้ — ตอบ 404 ตรงๆ (เดิมพาไป /login = 307)
  // ตัวเชื่อมของแอป Claude (MCP) ถามที่นี่ก่อนว่าต้องล็อกอินแบบ OAuth ไหม ; ได้หน้าเข้าสู่ระบบกลับไป = เข้าใจผิดแล้วต่อไม่ติด
  if (path === '/.well-known' || path.startsWith('/.well-known/')) {
    return new NextResponse('not found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  // ตารางงานของเครื่องที่จำไว้ (/day — ไม่ต้อง login ตัวหน้าตรวจโทเคนเอง): ต่ออายุคุกกี้ nc_day อีก 400 วันทุกครั้งที่เปิด
  // ต้องทำที่นี่ เพราะหน้า (server component) ของ Next 14 ตั้งคุกกี้ไม่ได้ → /day จึงผ่าน matcher ต่างจากหน้าสาธารณะอื่น
  // ไม่ถามฐานข้อมูล: โทเคนที่ถูกยกเลิกไปแล้วต่ออายุคุกกี้ไปก็เปิดอะไรไม่ได้ · ไม่แตะ session ของพนักงาน
  if (isDayPath(path)) {
    const res = NextResponse.next()
    const token = request.cookies.get(DAY_COOKIE)?.value
    if (token && DAY_TOKEN_RE.test(token)) res.cookies.set({ name: DAY_COOKIE, value: token, ...dayCookieOptions() })
    return res
  }

  // หน้าสาธารณะ (/book, /book/..., /api/book/..., /wedding-status/..., /seat/..., /api/seat/..., /my-car/..., /api/my-car, /api/day, /api/mcp/..., /widget/...) ไม่ต้อง login — matcher ด้านล่างข้ามอยู่แล้ว
  // กันไว้อีกชั้นเผื่อ matcher ถูกแก้ภายหลัง: ไม่แตะ session ไม่ redirect
  if (isPublicPath(path)) return NextResponse.next()

  // เก็บทุก cookie ที่ Supabase ตั้ง/ลบระหว่าง request นี้
  // session ถูกแบ่งเป็นหลายชิ้น (sb-xxx-auth-token.0, .1, ...) — ถ้าไม่เก็บไว้ครบ
  // ชิ้นก่อนหน้าจะหายตอนสร้าง response ใหม่ แล้วผู้ใช้จะหลุดออกจากระบบ
  const pending = new Map<string, PendingCookie>()

  function applyPending(res: NextResponse): NextResponse {
    pending.forEach(({ name, value, options }) => {
      res.cookies.set({ name, value, ...options })
    })
    return res
  }

  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions) {
          // อัปเดต request ด้วย เพื่อให้ server component เห็น session ใหม่ทันที
          request.cookies.set(name, value)
          // คุกกี้ session (ไม่มีวันหมดอายุ) → ปิดเบราว์เซอร์/แอปแล้วต้องเข้าสู่ระบบใหม่
          pending.set(name, { name, value, options: sessionCookieOptions(options) })
          response = applyPending(NextResponse.next({ request }))
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.delete(name)
          pending.set(name, { name, value: '', options: { ...options, maxAge: 0 } })
          response = applyPending(NextResponse.next({ request }))
        },
      },
    }
  )

  // getUser() ตรวจ token กับ Supabase และต่ออายุ session ถ้าใกล้หมด (จะเรียก set/remove ด้านบน)
  let isLoggedIn = false
  try {
    const { data: { user } } = await supabase.auth.getUser()
    isLoggedIn = !!user
  } catch {
    // เชื่อมต่อ Supabase ไม่ได้ → ถือว่ายังไม่ login (fail-closed)
    isLoggedIn = false
  }

  const isLoginPage = path.startsWith('/login')

  // ถ้ายังไม่ login และพยายามเข้าหน้าอื่น → redirect ไป login
  if (!isLoggedIn && !isLoginPage) {
    const url = request.nextUrl.clone()
    // หน้าตารางงาน: จำไว้ว่าจะไปวันไหน แล้วกลับมาหลังเข้าสู่ระบบ (รับเฉพาะ /agenda และหน้างาน b.oncloud ที่เปิดจากตารางงาน — safeAgendaNext) ; หน้าอื่นไม่ส่งต่อ
    const next = safeAgendaNext(path + request.nextUrl.search)
    url.pathname = '/login'
    url.search = next ? `?next=${encodeURIComponent(next)}` : ''
    return applyPending(NextResponse.redirect(url))
  }

  // login อยู่แล้วแต่เปิด /login → ไม่พาไป dashboard อีกต่อไป: หน้าเข้าสู่ระบบต้องโชว์ฟอร์มเสมอ
  // (หน้านั้นออกจากระบบเดิมให้เอง — ต้องเข้าสู่ระบบใหม่ทุกครั้งที่เปิดลิงก์ ดู lib/auth/entry-gate.ts)

  return response
}

export const config = {
  // ไม่ต้องตรวจ login กับไฟล์ static และ cron (Vercel Cron ไม่มี cookie ผู้ใช้)
  // /api/integrations/* (webhook / OAuth callback / worker) และ /api/feed/* ยืนยันตัวตนเอง (ลายเซ็น / state / Bearer / โทเคนฟีด)
  // หน้าจองออนไลน์สาธารณะ: book(?:/|$) = '/book' หรือ '/book/...' เท่านั้น ('/booking' ยังผ่าน middleware ตามปกติ)
  //   และ api/book/ = API อัปโหลดสลิปของลูกค้า (ตรวจโทเคนการจองเอง) — ต้องตรงกับ isPublicPath ใน lib/auth/entry-gate.ts
  // หน้าติดตามงานคู่บ่าวสาว (ร้าน b.oncloud): wedding-status(?:/|$) = '/wedding-status' หรือ '/wedding-status/...' เท่านั้น
  //   ('/wedding', '/wedding/...', '/wedding-statusx' ยังผ่าน middleware = ต้องเข้าสู่ระบบ) — หน้านั้นอ่านข้อมูลผ่าน RPC โทเคนสาธารณะ
  // หน้าแขกหาโต๊ะ (ร้านผังงานแต่ง): seat(?:/|$) = '/seat' หรือ '/seat/...' เท่านั้น และ api/seat/ = API ค้นหา/ตอบรับของแขก
  //   ('/seating', '/seats', '/seatx' ยังผ่าน middleware = ต้องเข้าสู่ระบบ) — API ใช้ service role + จำกัดความถี่เอง
  // ตารางงาน: api/day(?:/|$) = API ของเครื่องที่จำไว้ (ตรวจคุกกี้ nc_day เอง) และ api/mcp/ = ลิงก์เชื่อม widget (ตรวจโทเคนในลิงก์เอง)
  //   หน้า '/day' ตั้งใจให้ผ่าน middleware (ไม่อยู่ในรายการข้าม) เพื่อต่ออายุคุกกี้ — โค้ดด้านบนปล่อยผ่านโดยไม่ตรวจ login
  //   widget/ = ไฟล์ static ของ widget ไอโฟน (public/widget/agenda.js — โค้ดวาดหน้าตาล้วน ไม่มีข้อมูลหรือกุญแจ) แอป Scriptable โหลดโดยไม่มีคุกกี้
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|widget/|ocr/|api/cron|api/integrations/|api/feed/|api/book/|book(?:/|$)|wedding-status(?:/|$)|api/seat/|seat(?:/|$)|api/my-car$|my-car(?:/|$)|api/day(?:/|$)|api/mcp/|.*\\.(?:svg|png|jpg|jpeg|gif|ico|webp|webmanifest)$).*)',
  ],
}
