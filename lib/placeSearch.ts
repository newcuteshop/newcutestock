// ===== ค้นหาสถานที่บนแผนที่ (OpenStreetMap: Nominatim + Photon) เรียกจากเบราว์เซอร์ของพนักงานเท่านั้น =====
// ทั้งสองที่ใช้ฟรี ไม่มีกุญแจ มีกติกา: ค้นเมื่อกดค้นหาเท่านั้น (ห้ามค้นระหว่างพิมพ์) ถามห่างกันอย่างน้อย 1 วินาที และต้องแสดงที่มาของแผนที่
// ส่งไปแค่คำค้นและจุดบนแผนที่ ตัดเบอร์โทรออกก่อนเสมอ
import { metersApart, type LatLng } from '@/lib/carsPlace'

export interface Spot extends LatLng { name: string; detail: string }
type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

const NOMINATIM = 'https://nominatim.openstreetmap.org', PHOTON = 'https://photon.komoot.io/api/'
const TIMEOUT_MS = 9_000, GAP_MS = 1_100, MAX = 7
const TH_BOX = '97.3,5.6,105.7,20.5'

let last = 0
const kept = new Map<string, unknown>()
async function ask(url: string, signal: AbortSignal, spaced: boolean): Promise<unknown> {
  if (kept.has(url)) return kept.get(url)
  if (spaced) {
    const at = Math.max(Date.now(), last + GAP_MS), wait = at - Date.now()
    last = at
    if (wait > 0) await new Promise(r => setTimeout(r, wait))
  }
  if (signal.aborted) throw new Error('aborted')
  const ctl = new AbortController(), stop = () => ctl.abort(), timer = setTimeout(stop, TIMEOUT_MS)
  signal.addEventListener('abort', stop)
  try {
    const res = await fetch(url, { signal: ctl.signal, credentials: 'omit' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data: unknown = await res.json()
    if (kept.size > 80) kept.clear()
    kept.set(url, data)
    return data
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}

/** ที่อยู่ยาว → ส่วนที่ช่วยแยกว่าที่ไหน (ตัดชื่อซ้ำ รหัสไปรษณีย์ ประเทศ และชื่อหน่วยงานท้องถิ่น) */
function addressParts(full: string, name: string): string[] {
  return full.split(',').map(x => x.trim()).filter((x, i, a) => x && x !== name && x !== 'ประเทศไทย' && !/^\d{5}$|^องค์การบริหาร|^เทศบาล/.test(x) && a.indexOf(x) === i)
}
function spot(lat: unknown, lng: unknown, name: string, detail: string): Spot | null {
  const a = Number(lat), b = Number(lng)
  return Number.isFinite(a) && Number.isFinite(b) && name ? { lat: a, lng: b, name, detail } : null
}
export function readNominatim(v: unknown): Spot[] {
  return (Array.isArray(v) ? v : []).map(obj).map(x => {
    const name = str(x.name), parts = addressParts(str(x.display_name), name), cut = name ? 0 : 2 // ไม่มีชื่อ = ใช้บ้านเลขที่กับถนนแทน
    return spot(x.lat, x.lon, name || parts.slice(0, cut).join(' '), parts.slice(cut, cut + 5).join(' '))
  }).filter((x): x is Spot => !!x)
}
export function readPhoton(v: unknown): Spot[] {
  const list = obj(v).features
  return (Array.isArray(list) ? list : []).map(obj).map(f => {
    const p = obj(f.properties), c = obj(f.geometry).coordinates, [lng, lat] = Array.isArray(c) ? c : []
    const name = str(p.name)
    return /[ก-๙A-Za-z0-9]{2}/.test(name) ? spot(lat, lng, name, [p.street, p.district, p.city, p.state].map(str).filter((x, i, a) => x && a.indexOf(x) === i).join(' ')) : null
  }).filter((x): x is Spot => !!x)
}
/** รวมสองแหล่ง ตัดจุดที่ชื่อเดียวกันอยู่ติดกัน */
export function mergeSpots(...lists: readonly Spot[][]): Spot[] {
  const out: Spot[] = []
  for (const s of lists.flat()) if (!out.some(x => metersApart(x, s) < (squash(x.name) === squash(s.name) ? 400 : 15))) out.push(s)
  return out.slice(0, MAX)
}
export const squash = (s: string) => s.toLowerCase().replace(/[\s.,()\-]/g, '')
/** มีที่เดียวที่ชื่อครบตามที่พิมพ์ : เลือกให้เลย ; ชื่อสั้นกว่าที่พิมพ์หรือมีหลายสาขา = ให้คนเลือกเอง */
export function sureSpot(q: string, list: readonly Spot[]): Spot | null {
  const a = squash(q), hits = a.length >= 4 ? list.filter(s => squash(s.name).includes(a)) : []
  return hits.length === 1 && hits[0] === list[0] ? hits[0] : null
}
/** คำที่ส่งออกไปค้น : ไม่มีเบอร์โทรของลูกค้า */
export const searchable = (q: string) => q.replace(/(?:โทร(?:ศัพท์)?\.?|เบอร์|tel\.?)?\s*:?\s*\+?\d(?:[\s-]?\d){8,}/gi, ' ').replace(/\s+/g, ' ').trim()

/** throw เมื่อค้นไม่ได้ทั้งสองแหล่ง (เน็ตหลุด) ; [] = ค้นได้แต่ไม่เจอ */
export async function searchSpots(typed: string, near: LatLng | null, signal: AbortSignal): Promise<Spot[]> {
  const q = searchable(typed)
  if (!q) return []
  const n = new URLSearchParams({ q, format: 'jsonv2', limit: '6', countrycodes: 'th', 'accept-language': 'th' })
  if (near) n.set('viewbox', [near.lng - 0.6, near.lat + 0.6, near.lng + 0.6, near.lat - 0.6].map(x => x.toFixed(2)).join(','))
  const p = new URLSearchParams({ q, limit: '6', bbox: TH_BOX, ...(near ? { lat: near.lat.toFixed(2), lon: near.lng.toFixed(2) } : {}) })
  const [a, b] = await Promise.allSettled([ask(`${NOMINATIM}/search?${n}`, signal, true), ask(`${PHOTON}?${p}`, signal, false)])
  if (a.status === 'rejected' && b.status === 'rejected') throw a.reason
  return mergeSpots(a.status === 'fulfilled' ? readNominatim(a.value) : [], b.status === 'fulfilled' ? readPhoton(b.value) : [])
}
/** จุดบนแผนที่ → ชื่อใกล้ๆ ; ถามไม่ได้ = null */
export async function spotAt(p: LatLng, signal: AbortSignal): Promise<Spot | null> {
  try {
    const q = new URLSearchParams({ lat: p.lat.toFixed(5), lon: p.lng.toFixed(5), format: 'jsonv2', zoom: '18', 'accept-language': 'th' })
    return readNominatim([await ask(`${NOMINATIM}/reverse?${q}`, signal, true)])[0] ?? null
  } catch { return null }
}
