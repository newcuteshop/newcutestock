// "ประตูเข้าระบบ" ต่อหน้าต่าง — เปิดลิงก์ระบบ / แอปที่ติดตั้ง / แท็บหรือหน้าต่างใหม่ ต้องผ่านหน้าเข้าสู่ระบบก่อนทุกครั้ง
// - ธง sessionStorage 'newcute-entered' = '1' ตั้งตอนเข้าสู่ระบบสำเร็จในหน้าต่างนี้ (app/(auth)/login/page.tsx)
//   sessionStorage แยกต่อแท็บ/หน้าต่าง, อยู่รอดการกด F5 และการเปลี่ยนหน้าในแอป, หายเมื่อปิดหน้าต่าง
// - ไม่มีธง = หน้าต่างใหม่ → สคริปต์ใน <head> ล็อกหน้าจอก่อนวาด (html[data-gate="locked"] ซ่อนทุกอย่าง — app/globals.css)
//   แล้ว components/auth/EntryGate.tsx เพิกถอน session เดิม + พาไปหน้าเข้าสู่ระบบ
// - อ่าน/เขียน sessionStorage ไม่ได้ (เบราว์เซอร์บล็อก) = ถือว่ายังไม่ได้เข้าสู่ระบบ (fail closed)
// ไฟล์นี้ไม่มี 'use client' เพราะ app/layout.tsx (server) ต้องใช้ entryGateBootScript — ฟังก์ชันด้านล่างเรียกได้เฉพาะฝั่งเบราว์เซอร์

export const ENTRY_FLAG_KEY = 'newcute-entered'

// รันใน <head> ก่อนหน้าเว็บแสดงผล (ต่อท้าย MOTION_BOOT_SCRIPT ในสคริปต์เดียวกัน) — ทุกหน้ายกเว้น /login และหน้าจองออนไลน์สาธารณะ
// /book (ลูกค้าเปิดจาก LINE/โซเชียล ไม่มีบัญชี) — เทียบทั้งท่อน: '/book' หรือขึ้นต้น '/book/' เท่านั้น (/booking, /bookx ยังถูกล็อก)
// + หน้าติดตามงานของคู่บ่าวสาว ร้าน b.oncloud: '/wedding-status' หรือขึ้นต้น '/wedding-status/' เท่านั้น
//   (หลังร้าน '/wedding', '/wedding/...' และ '/wedding-statusx' ยังถูกล็อก)
// + หน้าแขกหาโต๊ะ ร้านผังงานแต่ง: '/seat' หรือขึ้นต้น '/seat/' และ API '/api/seat/...'
//   (หลังร้าน '/seating', '/seating/...', '/seats', '/seatx' ยังถูกล็อก)
// + หน้าลูกค้าเช่ารถ (อ่าน/เซ็นสัญญา ดูรายละเอียด แชร์ตำแหน่ง): '/my-car' หรือขึ้นต้น '/my-car/' และ API '/api/my-car'
//   (หลังร้าน '/cars', '/cars/...' และ '/my-cars', '/my-carx' ยังถูกล็อก) (29/12/2569)
// + ตารางงานของเครื่องที่กด "จำเครื่องนี้" หรือแตะเข้ามาจาก widget ไอโฟน: '/day' หรือขึ้นต้น '/day/' และ API '/api/day', '/api/mcp/...' (23/12/2569)
//   หน้านี้ตรวจคุกกี้ของเครื่องเอง (nc_day) เปิดได้แค่ตารางงาน — ในระบบ '/agenda', '/agenda/...' และ '/days', '/daily' ยังถูกล็อกเหมือนทุกร้าน
// + ไฟล์โค้ดของ widget ไอโฟน '/widget/...' (public/widget — ไฟล์ static ไม่มีหน้าเว็บ ไม่มีข้อมูล) (24/12/2569)
// ต้องตรงกับ isPublicPath ด้านล่าง และ matcher ใน middleware.ts
// + ชื่อเว็บเฉพาะงานของร้านผังงานแต่ง (publicHosts = Object.keys(SEAT_HOST_EVENTS) — app/layout.tsx ส่งมา)
//   เช่น maxbewwedding.vercel.app ทุก path เป็นหน้าแขก (middleware rewrite "/" → /seat/<slug>) แต่ที่อยู่บนจอยังเป็น "/" "/t/<id>"
//   → ดูแค่ path จะล็อกหน้าจอค้าง "กำลังตรวจสอบการเข้าระบบ..." (บอสสแกน QR แล้วเจอ 07/12/2569) จึงต้องข้ามตามชื่อเว็บด้วย
//   เทียบ location.hostname (ไม่มีพอร์ต) ตัวพิมพ์เล็ก ตรงทั้งชื่อ — ชื่อเว็บอื่นยังล็อกตามเดิม
// ไฟล์นี้ห้าม import ของจริง (tools/seat-tests โหลดตรง) → รับรายชื่อเว็บเป็นพารามิเตอร์
export function entryGateBootScript(publicHosts: readonly string[] = []): string {
  const hosts = JSON.stringify(publicHosts.map(h => String(h).trim().toLowerCase()).filter(h => /^[a-z0-9.-]+$/.test(h)))
  return `(function(){var p=location.pathname,h=String(location.hostname||'').toLowerCase(),ok=false;if(${hosts}.indexOf(h)>=0)return;if(p==='/login'||p.indexOf('/login/')===0||p==='/book'||p.indexOf('/book/')===0||p==='/wedding-status'||p.indexOf('/wedding-status/')===0||p==='/seat'||p.indexOf('/seat/')===0||p.indexOf('/api/seat/')===0||p==='/my-car'||p.indexOf('/my-car/')===0||p==='/api/my-car'||p==='/day'||p.indexOf('/day/')===0||p==='/api/day'||p.indexOf('/api/day/')===0||p.indexOf('/api/mcp/')===0||p.indexOf('/widget/')===0)return;try{ok=window.sessionStorage.getItem('${ENTRY_FLAG_KEY}')==='1'}catch(e){}if(!ok)document.documentElement.setAttribute('data-gate','locked')})()`
}

// เบราว์เซอร์ปิด JavaScript = สคริปต์ประตูเข้าระบบไม่ทำงาน (ไม่ล็อกหน้าจอ ไม่พาไปหน้าเข้าสู่ระบบ)
// → ซ่อนหน้าระบบทั้งหมดแทน (fail closed) แล้วบอกให้เปิด JavaScript — ใช้ใน <noscript> ของ layout หน้าที่ต้องเข้าสู่ระบบ
// (ชุดเดียวกับที่ app/(dashboard)/layout.tsx เขียนไว้เอง) ตัวห่อหน้าต้องมีคลาส .app-shell
export const NOSCRIPT_LOCK_HTML =
  '<style>.app-shell{display:none!important}</style>' +
  '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;text-align:center">' +
  '<p style="margin:0;max-width:22rem;font-size:15px;line-height:1.7;color:#201B1D">' +
  'ต้องเปิด JavaScript ก่อนจึงจะใช้ระบบได้<br><a href="/login" style="color:#A43D56;font-weight:600">ไปหน้าเข้าสู่ระบบ</a>' +
  '</p></div>'

/**
 * หน้าสาธารณะ (ไม่ต้องเข้าสู่ระบบ ไม่มีประตูเข้าระบบ): '/book', '/book/...' และ API '/api/book/...'
 * เทียบทั้งท่อนของ path — '/booking', '/bookx', '/api/book' (ไม่มี / ท้าย) ไม่นับเป็นสาธารณะ
 * + หน้าติดตามงานของคู่บ่าวสาว (ร้าน b.oncloud): '/wedding-status', '/wedding-status/<token>'
 *   ('/wedding', '/wedding/...', '/wedding-statusx' ไม่ใช่สาธารณะ — หลังร้านต้องเข้าสู่ระบบเสมอ)
 * + หน้าแขกหาโต๊ะ (ร้านผังงานแต่ง): '/seat', '/seat/...' และ API '/api/seat/...'
 *   ('/seating', '/seating/...', '/seats', '/seatx', '/api/seat' ไม่ใช่สาธารณะ)
 * + หน้าลูกค้าเช่ารถ: '/my-car', '/my-car/<โทเคน>' และ API '/api/my-car' ('/cars', '/my-cars', '/api/my-car/x' ไม่ใช่สาธารณะ)
 * + ตารางงานของเครื่องที่จำไว้ (ร้านตารางงานของฉัน): '/day', '/day/...' และ API '/api/day', '/api/day/...', '/api/mcp/...'
 *   "สาธารณะ" ในที่นี้ = ไม่ต้องเข้าสู่ระบบ แต่ทุกทางตรวจโทเคนเอง (คุกกี้ nc_day / โทเคนในลิงก์เชื่อม) — ไม่มีโทเคน = ไม่เห็นอะไร
 *   ('/agenda', '/agenda/...', '/days', '/daily', '/dayx', '/api/days', '/api/mcp' ไม่ใช่สาธารณะ)
 * + ไฟล์ static ของ widget ไอโฟน '/widget/...' ('/widget', '/widgets' ไม่ใช่)
 * ใช้ได้ทั้ง middleware (edge), server และ client (ไม่มีโค้ดเบราว์เซอร์)
 */
export function isPublicPath(pathname: string | null | undefined): boolean {
  if (typeof pathname !== 'string') return false
  return (
    pathname === '/book' || pathname.startsWith('/book/') || pathname.startsWith('/api/book/') ||
    pathname === '/wedding-status' || pathname.startsWith('/wedding-status/') ||
    pathname === '/seat' || pathname.startsWith('/seat/') || pathname.startsWith('/api/seat/') ||
    pathname === '/my-car' || pathname.startsWith('/my-car/') || pathname === '/api/my-car' ||
    isDayPath(pathname) || pathname === '/api/day' || pathname.startsWith('/api/day/') || pathname.startsWith('/api/mcp/') ||
    pathname.startsWith('/widget/')
  )
}

// ----- "จำเครื่องนี้" ของตารางงาน (23/12/2569) -----
// บอสสั่ง: กด widget บนไอโฟนแล้วเด้งเข้าตารางงานได้ทันที — แต่กติกา "เปิดหน้าต่างใหม่ต้องเข้าสู่ระบบทุกครั้ง" ของทุกร้านยังอยู่ครบ
// → เครื่องที่เจ้าของกด "จำเครื่องนี้" หรือแตะเข้ามาจาก widget ของตัวเอง (24/12/2569) ได้คุกกี้โทเคน เปิดได้เฉพาะ /day (ไม่ใช่ session ไม่ปลดประตูของหน้าอื่น)

/** ชื่อคุกกี้โทเคนของเครื่องที่จำไว้ (ค่า = d_/w_ + 64 ตัว — DAY_TOKEN_RE ใน lib/agenda.ts) */
export const DAY_COOKIE = 'nc_day'

/** อายุคุกกี้ 400 วัน (เพดานของเบราว์เซอร์) — middleware ต่ออายุทุกครั้งที่เปิด /day */
export const DAY_COOKIE_MAX_AGE = 400 * 24 * 60 * 60

/** ค่าตั้งของคุกกี้ nc_day — JavaScript อ่านไม่ได้ · ส่งเฉพาะ https (เครื่องพัฒนาเป็น http จึงปิด) · เว็บอื่นยิงมาไม่แนบ */
export function dayCookieOptions(maxAge: number = DAY_COOKIE_MAX_AGE) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  }
}

/** หน้าตารางงานของเครื่องที่จำไว้: '/day' หรือ '/day/...' (ทั้งท่อน — '/days', '/daily' ไม่ใช่) */
export function isDayPath(pathname: string): boolean {
  return pathname === '/day' || pathname.startsWith('/day/')
}

/** หน้า 404 รากแสดงให้ใคร (notFoundAudience) */
export type NotFoundAudience =
  | { kind: 'staff' } // หน้าระบบ → ประตูเข้าระบบ + ปุ่มกลับหน้าภาพรวม (แบบเดิม)
  | { kind: 'seat'; href: string | null } // แขกหาโต๊ะ — href = หน้าหาโต๊ะของงาน (รู้รหัสงาน) / null = ไม่รู้
  | { kind: 'wedding'; href: string | null } // คู่บ่าวสาว (หน้าติดตามงาน) — href = หน้าติดตามงานของโทเคนนั้น / null
  | { kind: 'public' } // หน้าสาธารณะอื่น (/book, API ของแขก/ลูกค้า)

/**
 * 12/12/2569 (ผลตรวจ R1-L3/R1-L16) หน้า 404 ราก (app/not-found.tsx) เป็นของใคร
 * ที่อยู่ที่ไม่มีหน้าจริงจะได้หน้า 404 ราก แม้อยู่ใต้หน้าสาธารณะ — เช่น /seat/<รหัสงาน>/p (โทเคนขาดเพราะแอปแชตตัด),
 *   /seat/<รหัสงาน>/x, /wedding-status/<โทเคน>/x — เดิมหน้านั้นมีประตูเข้าระบบเสมอ → แขกถูกพาไปหน้าเข้าสู่ระบบของร้าน
 *   และถ้าทีมงานลองเปิดลิงก์แขกที่ผิดในเครื่องตัวเอง ก็ถูกออกจากระบบด้วย
 * → path สาธารณะ (isPublicPath) หรือชื่อเว็บเฉพาะงาน (publicHosts) = แขก: ไม่มีประตูเข้าระบบ ไม่มีลิงก์หน้าหลังร้าน
 *   ลิงก์กลับ: /seat/<รหัสงาน 32 ตัว> · /wedding-status/<โทเคน 64 ตัว> · ชื่อเว็บเฉพาะงาน = "/" (หน้าหาโต๊ะของงาน)
 * ไม่มีโค้ดเบราว์เซอร์ (ชุดทดสอบเรียกตรง) — hostname = location.hostname, publicHosts = Object.keys(SEAT_HOST_EVENTS)
 */
export function notFoundAudience(
  pathname: string | null | undefined,
  hostname?: string | null,
  publicHosts: readonly string[] = [],
): NotFoundAudience {
  const host = String(hostname ?? '').trim().toLowerCase().replace(/:\d+$/, '')
  if (host && publicHosts.some(h => String(h).trim().toLowerCase() === host)) return { kind: 'seat', href: '/' }
  const p = typeof pathname === 'string' ? pathname : ''
  if (!isPublicPath(p)) return { kind: 'staff' }
  if (p === '/seat' || p.startsWith('/seat/')) {
    const m = /^\/seat\/([0-9a-f]{32})(?:\/|$)/i.exec(p)
    return { kind: 'seat', href: m ? `/seat/${m[1].toLowerCase()}` : null }
  }
  if (p === '/wedding-status' || p.startsWith('/wedding-status/')) {
    const m = /^\/wedding-status\/([0-9a-f]{64})(?:\/|$)/i.exec(p)
    return { kind: 'wedding', href: m ? `/wedding-status/${m[1].toLowerCase()}` : null }
  }
  return { kind: 'public' }
}

// หน้าต่างนี้เข้าสู่ระบบเองแล้วหรือยัง
export function hasEnteredThisWindow(): boolean {
  try {
    return window.sessionStorage.getItem(ENTRY_FLAG_KEY) === '1'
  } catch {
    return false
  }
}

// จำว่าหน้าต่างนี้เข้าสู่ระบบแล้ว (คืน false ถ้าเบราว์เซอร์ไม่ให้เขียน)
export function markEnteredThisWindow(): boolean {
  try {
    window.sessionStorage.setItem(ENTRY_FLAG_KEY, '1')
    return window.sessionStorage.getItem(ENTRY_FLAG_KEY) === '1'
  } catch {
    return false
  }
}

// ลืมการเข้าสู่ระบบของหน้าต่างนี้ (หน้าเข้าสู่ระบบ / ออกจากระบบ)
export function clearEnteredThisWindow(): void {
  try {
    window.sessionStorage.removeItem(ENTRY_FLAG_KEY)
  } catch {
    // เบราว์เซอร์บล็อก storage → ไม่มีธงให้ลบอยู่แล้ว
  }
}

// เบราว์เซอร์นี้ใช้ sessionStorage ได้ไหม — ถ้าไม่ได้ เข้าสู่ระบบไปก็จะถูกพากลับหน้าเข้าสู่ระบบวนไป
export function windowStorageWorks(): boolean {
  try {
    const probe = 'newcute-probe'
    window.sessionStorage.setItem(probe, '1')
    const ok = window.sessionStorage.getItem(probe) === '1'
    window.sessionStorage.removeItem(probe)
    return ok
  } catch {
    return false
  }
}

// ปิดหน้าจอทั้งหมด (เหลือแผ่น "กำลังตรวจสอบการเข้าระบบ...")
export function lockEntryGate(): void {
  document.documentElement.setAttribute('data-gate', 'locked')
}

// เปิดหน้าจอ
export function unlockEntryGate(): void {
  document.documentElement.removeAttribute('data-gate')
}
