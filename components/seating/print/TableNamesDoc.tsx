// ===== ร้านผังงานแต่ง: ป้ายรายชื่อโต๊ะ (11/12/2569 — บอสสั่ง "ป้ายติดโต๊ะเป็นรายชื่อว่าโต๊ะนี้มีใครนั่งบ้าง ตามผังงาน ขนาด A4 ต่อโต๊ะ พิมพ์ตั้งไว้ที่โต๊ะ") =====
// 1 โต๊ะต่อ A4 แนวตั้ง: ชื่อบ่าวสาว · "โต๊ะ" + รหัสโต๊ะตัวใหญ่ · ชื่อโต๊ะ/โซน · รูปโต๊ะพร้อมเลขที่นั่ง (ถ้าโต๊ะมีเลขที่นั่ง) · รายชื่อแขก
// - แขกที่อยู่บนป้าย = จัดไว้ที่โต๊ะนี้ และ (เช็คอินแล้ว หรือ ไม่ได้ตอบไม่มา/ไม่รอตรวจ) — ตอบไม่มาแต่มาจริงและเช็คอินแล้ว = อยู่บนป้าย
// - เรียง: โต๊ะมีเลขที่นั่ง → ตามเลขที่นั่ง (ยังไม่เลือกที่นั่งไว้ท้าย) ; ไม่มีเลขที่นั่ง → ตามไฟล์รายชื่อ
// - โต๊ะที่รวมกัน (fix-20) = ป้ายเดียว รหัสรวม "C22,C23" ; แถวแขกบอกโต๊ะย่อยของตัวเอง
// - โต๊ะไม่มีเลขและไม่มีชื่อ (เช่น โต๊ะยาว 18 ที่ของงานจริง) = หัวป้าย "โต๊ะยาว · 18 ที่นั่ง" แทนช่องว่าง
// - ขนาดตัวอักษรรายชื่อปรับเองให้พอดีหน้า (fitNameList) — คนน้อย = ตัวใหญ่ ; คนเยอะ = ตัวเล็กลง/แบ่ง 2 คอลัมน์
import { coupleTitle, displayCode, mergeGroupOf, tableCode, type LayoutItem, type SeatEvent, type SeatParty } from '@/lib/seating'
import { hasSeatNumbers } from '@/lib/seatingChairs'
import { expectedCounts } from '@/components/seating/onsite/onsiteModel'
import TableChart from '@/components/seating/map/TableChart'
import { mapPlan } from '@/components/seating/map/mapPlan'
import { SeatDocFrame, u } from './SeatDocKit'
import { byFile, bySeatThenName, partySeatText, type TableInfo } from './printModel'

const SHEET_H = 275 // 297 − ขอบ 10 มม. ×2 − เผื่อปัดเศษ 2 มม. (ไม่ให้ล้นเป็นหน้าเปล่า)
const INNER_W = 160 // ความกว้างรายชื่อ (มม.) ≈ 190 − ขอบใน/กรอบ (163) เผื่อไว้
const HEAD_H = 76 // ชื่อบ่าวสาว + "โต๊ะ" + รหัสใหญ่ + ชื่อโต๊ะ/โซน + เส้นคั่น
const CHART_H = 64
const FOOT_H = 14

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
    const code = multi ? displayCode(t.table) : t.code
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
    if (noCode && seats > 0) subBits.push(`${seats} ที่นั่ง`)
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

/** ประมาณจำนวนบรรทัดของข้อความ (ตัวอักษรไทย/อังกฤษกว้างเฉลี่ย ~0.55 ของขนาดตัวอักษร ; สระบน/ล่างไม่กินที่ — นับเกินไว้ก่อนให้ปลอดภัย) */
function linesOf(text: string, fs: number, widthMm: number): number {
  if (!text) return 0
  const w = Array.from(text).length * fs * 0.55
  return Math.max(1, Math.ceil(w / widthMm))
}

/**
 * ขนาดตัวอักษรรายชื่อ (มม.) + จำนวนคอลัมน์ ให้รายชื่อทั้งหมดพอดีพื้นที่ availMm
 *   ลอง 1 คอลัมน์จากตัวใหญ่สุด (9) ลงมา ; เล็กกว่า 5.2 → ลอง 2 คอลัมน์ (ใหญ่สุด 7) แล้วใช้แบบที่ตัวใหญ่กว่า
 */
export function fitNameList(rows: readonly NameRow[], availMm: number, members: boolean, widthMm = INNER_W): { fs: number; cols: 1 | 2 } {
  const heightAt = (fs: number, colW: number, cols: number): number => {
    const hs = rows.map(r => {
      const main = `${r.seat ? r.seat + '   ' : ''}${r.name}${r.nick ? ` (${r.nick})` : ''}${r.size > 1 ? ` · ${r.size} ท่าน` : ''}`
      const mainH = linesOf(main, fs, colW) * fs * 1.4
      const memH = members && r.members ? linesOf(r.members, fs * 0.7, colW) * fs * 0.7 * 1.35 : 0
      return mainH + memH + fs * 0.45
    })
    if (cols === 1) return hs.reduce((s, h) => s + h, 0)
    // 2 คอลัมน์: แบ่งครึ่งตามลำดับ (คอลัมน์ซ้ายก่อน) — ความสูง = คอลัมน์ที่สูงกว่า
    const half = Math.ceil(hs.length / 2)
    const a = hs.slice(0, half).reduce((s, h) => s + h, 0)
    const b = hs.slice(half).reduce((s, h) => s + h, 0)
    return Math.max(a, b)
  }
  const room = availMm * 0.92
  let one = 3.4
  for (let fs = 9; fs >= 3.4; fs -= 0.2) {
    if (heightAt(fs, widthMm, 1) <= room) { one = fs; break }
  }
  if (one >= 5.2 || rows.length < 6) return { fs: Math.round(one * 10) / 10, cols: 1 }
  let two = 3.2
  const colW = (widthMm - 8) / 2
  for (let fs = 7; fs >= 3.2; fs -= 0.2) {
    if (heightAt(fs, colW, 2) <= room) { two = fs; break }
  }
  return two > one ? { fs: Math.round(two * 10) / 10, cols: 2 } : { fs: Math.round(one * 10) / 10, cols: 1 }
}

function codeSize(code: string, noCode: boolean): number {
  if (noCode) return 18
  const n = Array.from(code).length
  return n <= 3 ? 36 : n <= 5 ? 30 : n <= 8 ? 24 : n <= 14 ? 16 : 12
}

function Sign({ unit, couple, chart, members, plan }: {
  unit: NameSignUnit; couple: string; chart: boolean; members: boolean; plan: ReturnType<typeof mapPlan>
}) {
  const charts = chart ? unit.tables.filter(hasSeatNumbers) : []
  const avail = SHEET_H - HEAD_H - (charts.length ? CHART_H : 0) - FOOT_H
  const { fs, cols } = fitNameList(unit.rows, avail, members)
  const half = Math.ceil(unit.rows.length / 2)
  const columns = cols === 2 ? [unit.rows.slice(0, half), unit.rows.slice(half)] : [unit.rows]
  // กว้างสุดเกือบเต็มป้าย (โต๊ะยาวจะได้ไม่เล็ก) — โต๊ะกลม/สี่เหลี่ยมถูกจำกัดด้วยความสูงของแถบรูปอยู่แล้ว (maxHeightPx)
  const chartW = Math.round(560 / Math.max(1, charts.length))
  return (
    <div className="sdoc-sheet" style={{ height: u(SHEET_H), padding: u(3) }}>
      <div style={{
        height: '100%', border: `${u(0.7)} solid rgb(var(--c-brand-600))`, borderRadius: u(3), padding: u(1.4),
      }}>
        <div style={{
          height: '100%', border: `${u(0.25)} solid rgb(var(--c-brand-400))`, borderRadius: u(2), padding: `${u(5)} ${u(8)} ${u(4)}`,
          display: 'flex', flexDirection: 'column', textAlign: 'center',
        }}>
          <div style={{ flex: 'none', height: u(HEAD_H - 8), display: 'flex', flexDirection: 'column', justifyContent: 'center', overflow: 'hidden' }}>
            {couple && <p style={{ fontSize: u(5), fontWeight: 700, letterSpacing: '0.04em', color: 'rgb(var(--c-brand-800))' }}>{couple}</p>}
            {/* ไม่มีเลข/ชื่อโต๊ะ = หัวป้ายเป็น "โต๊ะยาว" อยู่แล้ว ไม่ต้องมี "โต๊ะ" ซ้ำ */}
            {!unit.noCode && <p style={{ fontSize: u(7), fontWeight: 600, color: 'rgb(var(--c-brand-700))', marginTop: u(1) }}>โต๊ะ</p>}
            <p style={{ fontSize: u(codeSize(unit.code, unit.noCode)), fontWeight: 800, lineHeight: 1.05, color: '#111111' }}>{unit.code}</p>
            {unit.sub && <p style={{ fontSize: u(5), fontWeight: 600, color: '#333333', marginTop: u(1) }}>{unit.sub}</p>}
          </div>
          <div aria-hidden="true" style={{ flex: 'none', height: 0, borderTop: `${u(0.4)} solid rgb(var(--c-brand-500))`, margin: `${u(2)} ${u(30)} ${u(2)}` }} />
          {charts.length > 0 && (
            <div style={{ flex: 'none', height: u(CHART_H - 4), display: 'flex', justifyContent: 'center', alignItems: 'center', gap: u(4), overflow: 'hidden' }}>
              {charts.map(tb => (
                <TableChart key={tb.id} item={tb} widthPx={chartW} maxHeightPx={Math.round((CHART_H - 6) * 96 / 25.4)} variant="print"
                  ariaLabel={`ผังที่นั่งโต๊ะ ${tableCode(tb) || unit.code}`} accent={plan.byId.get(tb.id)?.accent} />
              ))}
            </div>
          )}
          <div style={{ flex: '1 1 auto', minHeight: 0, overflow: 'hidden', display: 'flex', gap: u(8), textAlign: 'left', marginTop: u(2) }}>
            {unit.rows.length === 0 && (
              <p style={{ flex: 1, textAlign: 'center', fontSize: u(7), color: '#666666', marginTop: u(10) }}>ยังไม่มีรายชื่อแขกที่โต๊ะนี้</p>
            )}
            {unit.rows.length > 0 && columns.map((col, ci) => (
              <ul key={ci} style={{ flex: '1 1 0', minWidth: 0 }}>
                {col.map(r => (
                  <li key={r.id} style={{ fontSize: u(fs), lineHeight: 1.4, paddingBottom: u(fs * 0.45), breakInside: 'avoid' }}>
                    {r.seat && <span style={{ fontWeight: 700, color: 'rgb(var(--c-brand-800))', marginRight: u(fs * 0.5) }}>{r.seat}</span>}
                    <span style={{ fontWeight: 700 }}>{r.name}</span>
                    {r.nick && <span style={{ color: '#333333' }}> ({r.nick})</span>}
                    {r.size > 1 && <span style={{ color: '#555555', fontSize: '0.8em' }}> · {r.size} ท่าน</span>}
                    {members && r.members && (
                      <span style={{ display: 'block', fontSize: '0.7em', lineHeight: 1.35, color: '#444444' }}>{r.members}</span>
                    )}
                  </li>
                ))}
              </ul>
            ))}
          </div>
          <p style={{ flex: 'none', fontSize: u(3.6), color: '#555555', marginTop: u(2) }}>ขอบคุณที่มาร่วมงาน</p>
        </div>
      </div>
    </div>
  )
}

export default function TableNamesDoc({
  event, units, chart, members,
}: {
  event: SeatEvent
  units: readonly NameSignUnit[]
  chart: boolean
  members: boolean
}) {
  const couple = coupleTitle(event)
  const plan = mapPlan(event.layout.items)
  return (
    <SeatDocFrame paper="A4" orientation="portrait" label="ป้ายรายชื่อโต๊ะ">
      {units.length === 0 && <p>ยังไม่ได้เลือกโต๊ะ</p>}
      {units.map(un => (
        <Sign key={un.id} unit={un} couple={couple} chart={chart} members={members} plan={plan} />
      ))}
    </SeatDocFrame>
  )
}
