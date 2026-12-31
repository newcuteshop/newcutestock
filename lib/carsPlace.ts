// ===== ร้านเช่ารถ: สถานที่รับ-คืนรถ = ชื่อ + ลิงก์ Google Maps ในข้อความเดียว =====
// เก็บเป็น "ชื่อสถานที่ https://www.google.com/maps/search/?api=1&query=13.988952,100.618440" ในช่องเดิม (ไม่ต้องแก้ฐานข้อมูล)
//   ข้อมูลเก่าที่มีแต่ชื่อ หรือมีแต่ลิงก์ที่ลูกค้าส่งมา อ่านได้เหมือนเดิม
// ใช้ได้ทั้งเซิร์ฟเวอร์และเบราว์เซอร์ ไม่มีการเรียกเน็ตในไฟล์นี้

export interface LatLng { lat: number; lng: number }
export interface Place {
  name: string
  url: string          // ลิงก์ที่เก็บไว้ ('' = ไม่มี)
  at: LatLng | null    // หมุดที่รู้พิกัดแน่นอน
  cid: string          // รหัสสถานที่ของ Google (ลิงก์ที่แชร์จากแอปมักมีแต่รหัส ไม่มีพิกัด)
}

export const PLACE_NAME_MAX = 200
const URL_RE = /https?:\/\/[^\s<>"']+/i
const NUM = String.raw`-?\d{1,3}(?:\.\d+)?`
const PAIR = new RegExp(String.raw`^\s*(?:loc:)?\s*(${NUM})\s*,\s*(${NUM})\s*$`)

function latLng(lat: unknown, lng: unknown): LatLng | null {
  const a = Number(lat), b = Number(lng)
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a !== 0 || b !== 0) ? { lat: a, lng: b } : null
}
/** "13.98, 100.61" → พิกัด */
export function parsePair(text: string | null | undefined): LatLng | null {
  const m = PAIR.exec(text ?? '')
  return m ? latLng(m[1], m[2]) : null
}
export const pairText = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`
/** ลิงก์แบบทางการของ Google: มือถือที่มีแอปเปิดในแอป ไม่มีก็เปิดบนเว็บ */
export const pinUrl = (p: LatLng) => `https://www.google.com/maps/search/?api=1&query=${pairText(p)}`
const cidUrl = (cid: string) => `https://maps.google.com/?cid=${cid}`

const isGoogle = (h: string) => /^(?:www\.|maps\.)?google(?:\.[a-z]{2,3}){1,2}$/.test(h)
const isApple = (h: string) => h === 'maps.apple.com'
const toUrl = (s: string): URL | null => { try { const u = new URL(s); return u.protocol === 'https:' || u.protocol === 'http:' ? u : null } catch { return null } }

/** ลิงก์ย่อที่ต้องถามปลายทางก่อนจึงรู้ว่าอยู่ตรงไหน (ให้เซิร์ฟเวอร์ถาม /api/cars/place-link) */
export function isShortMapLink(url: string): boolean {
  const u = toUrl(url)
  return !!u && ((u.hostname === 'maps.app.goo.gl' && u.pathname.length > 1) || (u.hostname === 'goo.gl' && u.pathname.startsWith('/maps/')))
}
/** ลิงก์แผนที่ฉบับเต็มของ Google (ปลายทางของลิงก์ย่อ) */
export function isGoogleMapUrl(url: string): boolean {
  const u = toUrl(url)
  return !!u && u.protocol === 'https:' && isGoogle(u.hostname) && (u.hostname.startsWith('maps.') || u.pathname.startsWith('/maps'))
}

/** ชื่อในลิงก์มักต่อด้วยที่อยู่ยาวๆ : เอาเฉพาะชื่อ (ส่วนแรกสั้นมาก เช่นบ้านเลขที่ = เอาส่วนถัดไปด้วย) */
function shortName(raw: string): string {
  const parts = raw.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').split(',').map(x => x.trim()).filter(Boolean)
  if (parts.length === 0) return ''
  const name = parts[0].length < 5 || /^[\d/\s-]+$/.test(parts[0]) ? parts.slice(0, 2).join(' ') : parts[0]
  return name.slice(0, PLACE_NAME_MAX)
}
const plain = (s: string) => { const t = s.replace(/\+/g, ' '); try { return decodeURIComponent(t) } catch { return t } }
const isDms = (s: string) => /\d°/.test(s)

/** อ่านลิงก์แผนที่ฉบับเต็ม ; @lat,lng ในลิงก์คือกลางจอของคนแชร์ ไม่ใช่ตัวสถานที่ (เคลื่อนได้หลายร้อยเมตร) จึงใช้เมื่อไม่มีสถานที่เท่านั้น */
export function readMapUrl(url: string): { at: LatLng | null; cid: string; name: string } {
  const none = { at: null, cid: '', name: '' }, u = toUrl(url)
  if (!u) return none
  const q = (k: string) => u.searchParams.get(k) ?? ''
  if (isApple(u.hostname)) {
    const at = parsePair(q('coordinate')) ?? parsePair(q('ll')) ?? parsePair(q('q')) ?? parsePair(q('daddr')), name = q('name') || q('q')
    return { at, cid: '', name: parsePair(name) ? '' : shortName(name) }
  }
  if (!isGoogle(u.hostname) || u.pathname.startsWith('/maps/dir') || q('daddr') || q('destination')) return none
  const seg = /\/(?:place|search)\/([^/]+)/.exec(u.pathname)?.[1] ?? '', word = plain(seg)
  const asked = [q('query'), q('q')].find(Boolean) ?? ''
  const pins = Array.from(url.matchAll(new RegExp(`!3d(${NUM})!4d(${NUM})`, 'g'))), pin = pins[pins.length - 1]
  const at = (pin && latLng(pin[1], pin[2])) || parsePair(word) || parsePair(asked)
  const hex = /(?:!1s|ftid=)0x[0-9a-f]+(?::|%3a)0x([0-9a-f]+)/i.exec(url)?.[1] ?? ''
  const cid = /^\d{5,20}$/.test(q('cid')) ? q('cid') : hex && hex !== '0' ? BigInt(`0x${hex}`).toString() : ''
  const text = word || asked, name = parsePair(text) || isDms(text) ? '' : shortName(text)
  if (at || cid || name) return { at, cid, name }
  const view = new RegExp(`/@(${NUM}),(${NUM})`).exec(u.pathname)
  return { at: parsePair(q('ll')) ?? (view ? latLng(view[1], view[2]) : null), cid: '', name: '' }
}

/** ข้อความในช่อง → ชื่อ + ลิงก์ + หมุด */
export function readPlace(text: string | null | undefined): Place {
  const raw = text ?? '', url = URL_RE.exec(raw)?.[0] ?? '', { at, cid } = url ? readMapUrl(url) : { at: null, cid: '' }
  return { name: (url ? raw.replace(url, ' ') : raw).replace(/\s+/g, ' ').trim(), url, at, cid }
}
/** ชื่อ + ลิงก์ → ข้อความที่เก็บ */
export const joinPlace = (name: string, url: string): string => (url ? `${name.trim()} ${url}`.trim() : name)
export const pinPlace = (name: string, at: LatLng): string => joinPlace(name, pinUrl(at))

/** ลิงก์ฉบับเต็มที่ได้มา → ข้อความที่จะเก็บ (typed = ชื่อที่คนพิมพ์ไว้แล้ว ใช้ก่อนชื่อในลิงก์) ; อ่านไม่ออก = เก็บลิงก์เดิม */
export function placeFromUrl(typed: string, link: string, full = link): string {
  const x = readMapUrl(full), name = typed.trim() || x.name
  return x.at ? pinPlace(name, x.at) : x.cid ? joinPlace(name, cidUrl(x.cid)) : joinPlace(name, link)
}

const SHOP = /^(ที่|หน้า)?ร้าน$/
export const isShopPlace = (name: string) => SHOP.test(name.trim())
/** ลิงก์เปิด Google Maps ; มีแต่ชื่อ = ค้นด้วยชื่อ ; 'ที่ร้าน' ที่ยังไม่ปักหมุด หรือว่าง = '' */
export function placeHref(text: string | null | undefined): string {
  const p = readPlace(text)
  if (p.url) return p.url
  return !p.name || isShopPlace(p.name) ? '' : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}`
}
/** เปิดนำทางทันที (เฉพาะจุดที่รู้พิกัดแน่นอน) */
export function placeNav(text: string | null | undefined): string {
  const { at } = readPlace(text)
  return at ? `https://www.google.com/maps/dir/?api=1&destination=${pairText(at)}` : ''
}
/** แผนที่ Google ในกรอบเล็ก ('' = ไม่มีหมุดให้แสดง) */
export function placeEmbed(p: Pick<Place, 'at' | 'cid'>): string {
  return p.at ? `https://maps.google.com/maps?q=${pairText(p.at)}&z=16&hl=th&output=embed` : p.cid ? `https://maps.google.com/maps?cid=${p.cid}&hl=th&output=embed` : ''
}
/** ข้อความสั้นสำหรับอ่านบนจอ (ไม่มีลิงก์ปน) */
export function placeName(text: string | null | undefined): string {
  const p = readPlace(text)
  return p.name || (p.url ? 'ตามลิงก์แผนที่' : '')
}
/** ข้อความที่พิมพ์ลงเอกสาร/ประวัติ: ไม่มีชื่อ = พิมพ์พิกัดหรือลิงก์ ให้รู้ว่าที่ไหน */
export function placeDoc(text: string | null | undefined): string {
  const p = readPlace(text)
  return p.name || (p.at ? `พิกัด ${pairText(p.at)}` : p.url)
}

/** ที่นัดในข้อความ LINE: ชื่อ + ลิงก์แผนที่แยกบรรทัด กดได้ ; told = ส่งลิงก์นี้ไปแล้วในข้อความเดียวกัน */
export function placeLines(text: string, told = false): string[] {
  const { name, url } = readPlace(text)
  return [name ? `ที่: ${name}` : told && url ? 'ที่: ที่เดียวกับที่รับรถ' : '', url && !told ? `แผนที่: ${url}` : ''].filter(Boolean)
}
/** แก้ชื่อแล้วหมุดเดิมยังเป็นของที่เดิมไหม (was = ชื่อตอนปักหมุด ไม่ใช่ชื่อก่อนกดแป้นล่าสุด) : พิมพ์เพิ่มรอบชื่อเดิม หรือกำลังลบท้าย = ที่เดิม ; นอกนั้น = คนละที่ */
export function sameSpotName(was: string, now: string): boolean {
  const a = was.trim(), b = now.trim()
  if (!b) return false
  return !a || b.includes(a) || (b.length >= 2 && a.startsWith(b))
}
/** ระยะห่างเป็นเมตร (ระยะใกล้ แม่นพอสำหรับเทียบจุด) */
export function metersApart(a: LatLng, b: LatLng): number {
  const k = Math.PI / 180
  return Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * Math.cos(((a.lat + b.lat) / 2) * k))
}
