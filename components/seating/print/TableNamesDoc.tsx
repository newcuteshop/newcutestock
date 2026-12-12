// ===== ร้านผังงานแต่ง: ป้ายรายชื่อโต๊ะ (11/12/2569 — บอสสั่ง "ป้ายติดโต๊ะเป็นรายชื่อว่าโต๊ะนี้มีใครนั่งบ้าง ตามผังงาน ขนาด A4 ต่อโต๊ะ พิมพ์ตั้งไว้ที่โต๊ะ") =====
// แก้ 11/12/2569 บ่าย (บอส): "รายชื่อต้องเป็น A4 แนวนอน ไม่ต้องมีรูปโต๊ะ แค่หมายเลขโต๊ะแล้วชื่อแขกตัวใหญ่ๆ"
// 1 โต๊ะต่อ A4 แนวนอน: "โต๊ะ" + รหัสโต๊ะตัวใหญ่ · รายชื่อแขกตัวใหญ่ (ไม่มีรูปโต๊ะ/เลขที่นั่ง/จำนวนคน/ชื่อบ่าวสาว)
// - แขกที่อยู่บนป้าย = จัดไว้ที่โต๊ะนี้ และ (เช็คอินแล้ว หรือ ไม่ได้ตอบไม่มา/ไม่รอตรวจ) — ตอบไม่มาแต่มาจริงและเช็คอินแล้ว = อยู่บนป้าย
// - เรียง: โต๊ะมีเลขที่นั่ง → ตามเลขที่นั่ง (ยังไม่เลือกที่นั่งไว้ท้าย) ; ไม่มีเลขที่นั่ง → ตามไฟล์รายชื่อ
// - โต๊ะที่รวมกัน (fix-20) = ป้ายเดียว รหัสรวม "C22,C23"
// - โต๊ะไม่มีเลขและไม่มีชื่อ (เช่น โต๊ะยาว 18 ที่ของงานจริง) = หัวป้าย "โต๊ะยาว" + "18 ที่นั่ง" ตัวเล็ก แทนช่องว่าง
// - ขนาดตัวอักษรรายชื่อปรับเองให้พอดีหน้า (fitNameList: 1–3 คอลัมน์ เลือกแบบที่ตัวใหญ่สุด) — กล่องรายชื่อซ่อนส่วนล้น จึงประมาณเผื่อไว้เสมอ
import { mergeGroupOf, tableCode, type LayoutItem, type SeatEvent, type SeatParty } from '@/lib/seating'
import { hasSeatNumbers } from '@/lib/seatingChairs'
import { expectedCounts } from '@/components/seating/onsite/onsiteModel'
import { SeatDocFrame, u } from './SeatDocKit'
import { byFile, bySeatThenName, partySeatText, type TableInfo } from './printModel'

// A4 แนวนอน ขอบกระดาษ 10 มม.: พื้นที่พิมพ์ 277 × 190 มม.
const SHEET_H = 188 // 190 − เผื่อปัดเศษ 2 มม. (ไม่ให้ล้นเป็นหน้าเปล่า)
const INNER_W = 236 // ความกว้างรายชื่อ (มม.) ≈ 277 − กรอบ/ขอบใน (≈ 246) เผื่อไว้
const HEAD_H = 50 // "โต๊ะ" + รหัสใหญ่ (+ คำอธิบายตัวเล็กของโต๊ะไม่มีเลข)
const FRAME_V = 26 // ขอบ/กรอบ/ระยะในแนวตั้งทั้งหมด + เส้นคั่น

export interface NameRow {
  id: string
  /** "ที่ 1–2" / "C22 · ที่ 1–2" / "C22" / "" */
  seat: string
  name: string
  nick: string
  /** จำนวนคนในกลุ่ม (> 1 แสดง "· 4 ท่าน") */
  size: number
  members: string
}

export interface NameSignUnit {
  /** id ของโต๊ะแรกในหน่วย (ใช้เป็น key/ตัวเลือก) */
  id: string
  tables: LayoutItem[]
  /** หัวป้าย: รหัสโต๊ะ (รวมโต๊ะ = "C22,C23") หรือคำแทนเมื่อไม่มีเลข/ชื่อ */
  code: string
  /** true = ไม่มีเลข/ชื่อโต๊ะ → code เป็นคำอธิบาย ("โต๊ะยาว") แสดงตัวเล็กกว่ารหัส */
  noCode: boolean
  sub: string
  rows: NameRow[]
}

/** แขกที่ควรอยู่บนป้าย: เช็คอินแล้ว หรือ (ไม่ได้ตอบไม่มา และไม่รอตรวจ) */
export function onSign(p: Pick<SeatParty, 'checked_in_at' | 'needs_review' | 'rsvp'>): boolean {
  return !!p.checked_in_at || (!p.needs_review && p.rsvp !== 'no')
}

const SHAPE_WORD: Record<string, string> = { rect: 'โต๊ะยาว', square: 'โต๊ะสี่เหลี่ยม', round: 'โต๊ะกลม' }

function peopleOf(p: SeatParty): number {
  if (p.checked_in_at) return (p.arrived_adults ?? 0) + (p.arrived_kids ?? 0)
  const e = expectedCounts(p)
  return e.adults + e.kids
}

function cleanMembers(s: string | null): string {
  return (s ?? '').split(/\s*[\r\n]+\s*/).map(x => x.trim()).filter(Boolean).join(', ')
}

/** หน่วยป้าย (1 หน่วย = 1 หน้า A4) ตามลำดับโต๊ะ — โต๊ะที่รวมกันเป็นหน่วยเดียว */
export function nameSignUnits(event: SeatEvent, parties: readonly SeatParty[], tables: readonly TableInfo[]): NameSignUnit[] {
  const items = event.layout.items
  const kts = event.kids_take_seat
  const order = new Map(tables.map((t, i) => [t.table.id, i]))
  const info = new Map(tables.map(t => [t.table.id, t]))
  const done = new Set<string>()
  const units: NameSignUnit[] = []
  for (const t of tables) {
    if (done.has(t.table.id)) continue
    const group = mergeGroupOf(items, t.table.id).filter(x => order.has(x.id))
    const list = (group.length ? group : [t.table]).slice().sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    for (const x of list) done.add(x.id)
    const multi = list.length > 1
    // โต๊ะรวม: ต่อรหัสของโต๊ะที่มีรหัสจริง (merge.code ใส่ "?" แทนโต๊ะไม่มีเลข — ไม่เอามาพิมพ์) ; ไม่มีเลยทั้งกลุ่ม = แบบไม่มีเลข
    const code = multi ? list.map(x => tableCode(x).trim()).filter(Boolean).join(',') : t.code
    const zones = Array.from(new Set(list.map(x => info.get(x.id)?.zone ?? '').filter(Boolean)))
    const names = list.map(x => (x.name ?? '').trim()).filter(Boolean)
    const seats = list.reduce((s, x) => s + (x.seats ?? 0), 0)
    let head = code.trim()
    let noCode = false
    if (!head) {
      head = SHAPE_WORD[t.table.shape ?? 'round'] ?? 'โต๊ะ'
      noCode = true
    }
    const subBits: string[] = []
    // ชื่อโต๊ะ: แสดงใต้รหัสเมื่อรหัสไม่ใช่ชื่อเอง (tableCode ใช้ชื่อแทนเมื่อไม่มีเลข)
    for (const n of names) if (n !== head) subBits.push(n)
    if (noCode && seats > 0) subBits.push(multi ? `รวม ${list.length} โต๊ะ · ${seats} ที่นั่ง` : `${seats} ที่นั่ง`)
    subBits.push(...zones)
    const rows: NameRow[] = []
    for (const tb of list) {
      const seated = hasSeatNumbers(tb)
      const ps = parties.filter(p => p.table_id === tb.id && onSign(p)).sort(seated ? bySeatThenName(tb, kts) : byFile)
      for (const p of ps) {
        const s = seated ? partySeatText(tb, p, kts) : ''
        const tcode = tableCode(tb)
        const seat = multi
          ? [tcode, s ? `ที่ ${s}` : ''].filter(Boolean).join(' · ')
          : s ? `ที่ ${s}` : ''
        rows.push({
          id: p.id, seat, name: p.name.trim(), nick: (p.nickname ?? '').trim(), size: peopleOf(p), members: cleanMembers(p.members),
        })
      }
    }
    units.push({ id: t.table.id, tables: list, code: head, noCode, sub: subBits.join(' · '), rows })
  }
  return units
}

/** ประมาณจำนวนบรรทัดของข้อความ (ตัวหนาไทย/อังกฤษกว้างเฉลี่ย ~0.6 ของขนาดตัวอักษร ; สระบน/ล่างไม่กินที่ — นับเกินไว้ก่อนให้ปลอดภัย) */
function linesOf(text: string, fs: number, widthMm: number): number {
  if (!text) return 0
  const w = Array.from(text).length * fs * 0.6
  return Math.max(1, Math.ceil(w / widthMm))
}

export const NAME_FS_MAX = 20
export const NAME_FS_MIN = 4
const COL_GAP = 10

/**
 * ขนาดตัวอักษรรายชื่อ (มม.) + จำนวนคอลัมน์ ให้รายชื่อทั้งหมดพอดีพื้นที่ availMm × widthMm (1–3 คอลัมน์)
 *   ก) แบบชื่อไม่ขาดบรรทัด: ตัวใหญ่สุดที่ทุกชื่ออยู่บรรทัดเดียวและพอดีความสูง
 *   ข) แบบยอมให้ชื่อยาวขึ้นบรรทัดใหม่: ตัวใหญ่สุดที่พอดีความสูง
 *   ใช้ ก) ถ้าตัวไม่เล็กกว่า ข) เกิน 20% (ชื่อขาดกลางชื่ออ่านยากกว่าตัวเล็กลงนิดหน่อย) ; เท่ากัน = คอลัมน์น้อยกว่า
 */
export function fitNameList(rows: readonly NameRow[], availMm: number, members: boolean, widthMm = INNER_W): { fs: number; cols: 1 | 2 | 3; overflow: boolean } {
  const room = availMm * 0.92
  const colWOf = (cols: number) => (widthMm - COL_GAP * (cols - 1)) / cols
  const heightAt = (fs: number, cols: number): number => {
    const colW = colWOf(cols)
    const hs = rows.map(r => {
      const mainH = linesOf(r.name, fs, colW) * fs * 1.3
      const memH = members && r.members ? linesOf(r.members, fs * 0.5, colW) * fs * 0.5 * 1.35 : 0
      return mainH + memH + fs * 0.3
    })
    // แบ่งตามลำดับ (คอลัมน์ซ้ายก่อน) เท่าๆ กัน — ความสูง = คอลัมน์ที่สูงที่สุด
    const per = Math.ceil(hs.length / cols)
    let max = 0
    for (let c = 0; c < cols; c++) max = Math.max(max, hs.slice(c * per, (c + 1) * per).reduce((s, h) => s + h, 0))
    return max
  }
  const largest = (cols: number, cap: number): number | null => {
    for (let fs = Math.min(NAME_FS_MAX, cap); fs >= NAME_FS_MIN; fs -= 0.25) {
      if (heightAt(fs, cols) <= room) return fs
    }
    return null
  }
  const longest = rows.reduce((m, r) => Math.max(m, Array.from(r.name).length), 1)
  let noWrap: { fs: number; cols: 1 | 2 | 3 } | null = null
  let wrap: { fs: number; cols: 1 | 2 | 3 } | null = null
  for (const cols of [1, 2, 3] as const) {
    if (cols > 1 && cols > rows.length) break
    const a = largest(cols, (colWOf(cols) / (longest * 0.6)) * 0.999)
    if (a !== null && (!noWrap || a > noWrap.fs + 0.01)) noWrap = { fs: a, cols }
    const b = largest(cols, NAME_FS_MAX)
    if (b !== null && (!wrap || b > wrap.fs + 0.01)) wrap = { fs: b, cols }
  }
  const pick = noWrap && (!wrap || noWrap.fs >= wrap.fs * 0.8) ? noWrap : wrap
  if (pick) return { fs: Math.round(pick.fs * 100) / 100, cols: pick.cols, overflow: false }
  // ไม่มีแบบไหนพอดีที่ตัวเล็กสุด (คนเยอะมาก) → 3 คอลัมน์ (จุคนได้มากสุด) ลดตัวลงอีกถึง 2.5 มม. ; ยังไม่พอ = overflow (แท็บพิมพ์เตือน)
  const cols = (Math.min(3, Math.max(1, rows.length)) as 1 | 2 | 3)
  for (let fs = NAME_FS_MIN - 0.25; fs >= 2.5; fs -= 0.25) {
    if (heightAt(fs, cols) <= room) return { fs, cols, overflow: false }
  }
  return { fs: 2.5, cols, overflow: true }
}

/** ป้ายนี้รายชื่อยาวเกินหน้า (บางชื่อจะไม่ถูกพิมพ์) — แท็บพิมพ์ใช้เตือนก่อนพิมพ์ */
export function signOverflows(unit: NameSignUnit, members: boolean): boolean {
  return fitNameList(unit.rows, SHEET_H - FRAME_V - headOf(unit), members).overflow
}

/** แบ่งแถวเป็นคอลัมน์ตามลำดับ (คอลัมน์ซ้ายก่อน) — ตรงกับที่ fitNameList ใช้คำนวณ */
export function splitCols<T>(rows: readonly T[], cols: number): T[][] {
  const per = Math.ceil(rows.length / Math.max(1, cols))
  const out: T[][] = []
  for (let c = 0; c < cols; c++) out.push(rows.slice(c * per, (c + 1) * per))
  return out.filter(x => x.length > 0)
}

function codeSize(code: string, noCode: boolean): number {
  if (noCode) return 26
  const n = Array.from(code).length
  return n <= 4 ? 40 : n <= 7 ? 32 : n <= 12 ? 22 : 16
}

function headOf(unit: NameSignUnit): number {
  return unit.noCode && unit.sub ? HEAD_H : HEAD_H - 6
}

function Sign({ unit, members }: { unit: NameSignUnit; members: boolean }) {
  const head = headOf(unit)
  // ชื่อโต๊ะที่ขึ้นต้นด้วย "โต๊ะ" อยู่แล้ว (เช่น โต๊ะประธาน) = ไม่ใส่ "โต๊ะ" ซ้ำ (เหมือน tableWord ของ printModel)
  const word = !unit.noCode && !unit.code.startsWith('โต๊ะ')
  const avail = SHEET_H - FRAME_V - head
  const { fs, cols } = fitNameList(unit.rows, avail, members)
  const columns = splitCols(unit.rows, cols)
  return (
    <div className="sdoc-sheet" style={{ height: u(SHEET_H), padding: u(2) }}>
      <div style={{ height: '100%', border: `${u(0.7)} solid rgb(var(--c-brand-600))`, borderRadius: u(3), padding: u(1.4) }}>
        <div style={{
          height: '100%', border: `${u(0.25)} solid rgb(var(--c-brand-400))`, borderRadius: u(2), padding: `${u(3)} ${u(10)} ${u(4)}`,
          display: 'flex', flexDirection: 'column', textAlign: 'center',
        }}>
          {/* overflow visible: รหัสตัวใหญ่ที่เป็นชื่อไทย (สระล่าง) ไม่ถูกตัด — ใต้หัวป้ายมีที่ว่างก่อนเส้นคั่น */}
          <div style={{ flex: 'none', height: u(head), display: 'flex', flexDirection: 'column', justifyContent: 'center', overflow: 'visible' }}>
            <p style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: u(5), lineHeight: 1.05 }}>
              {word && <span style={{ fontSize: u(14), fontWeight: 700, color: 'rgb(var(--c-brand-700))' }}>โต๊ะ</span>}
              <span style={{ fontSize: u(codeSize(unit.code, unit.noCode)), fontWeight: 800, color: '#111111' }}>{unit.code}</span>
            </p>
            {/* โต๊ะไม่มีเลข/ชื่อ: บอกจำนวนที่นั่งตัวเล็ก ให้รู้ว่าป้ายนี้ของโต๊ะไหน */}
            {unit.noCode && unit.sub && <p style={{ fontSize: u(6), fontWeight: 600, color: '#333333' }}>{unit.sub}</p>}
          </div>
          <div aria-hidden="true" style={{ flex: 'none', height: 0, borderTop: `${u(0.5)} solid rgb(var(--c-brand-500))`, margin: `${u(1)} ${u(50)} ${u(3)}` }} />
          <div style={{
            flex: '1 1 auto', minHeight: 0, overflow: 'hidden', display: 'flex', justifyContent: 'center', gap: u(COL_GAP),
            textAlign: cols === 1 ? 'center' : 'left',
          }}>
            {unit.rows.length === 0 && (
              <p style={{ flex: 1, textAlign: 'center', fontSize: u(9), color: '#666666', marginTop: u(14) }}>ยังไม่มีรายชื่อแขกที่โต๊ะนี้</p>
            )}
            {columns.map((col, ci) => (
              <ul key={ci} style={{ flex: '1 1 0', minWidth: 0 }}>
                {col.map(r => (
                  <li key={r.id} style={{ fontSize: u(fs), fontWeight: 700, lineHeight: 1.3, paddingBottom: u(fs * 0.3), color: '#111111' }}>
                    {r.name}
                    {members && r.members && (
                      <span style={{ display: 'block', fontSize: '0.5em', fontWeight: 500, lineHeight: 1.35, color: '#444444' }}>{r.members}</span>
                    )}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function TableNamesDoc({
  units, members,
}: {
  event?: SeatEvent
  units: readonly NameSignUnit[]
  members: boolean
}) {
  return (
    <SeatDocFrame paper="A4" orientation="landscape" label="ป้ายรายชื่อโต๊ะ">
      {units.length === 0 && <p>ยังไม่ได้เลือกโต๊ะ</p>}
      {units.map(un => (
        <Sign key={un.id} unit={un} members={members} />
      ))}
    </SeatDocFrame>
  )
}
