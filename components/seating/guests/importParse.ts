// ===== ร้านผังงานแต่ง: อ่านรายชื่อแขกที่วางมา (ข้อความ LINE / ตารางจาก Excel-Google Sheets / ไฟล์ CSV) =====
// ฟังก์ชันล้วน ไม่มี import ตอนรัน (ทดสอบด้วย tools/seat-tests/import.test.mjs) — แยก CSV เป็นตารางด้วย lib/csvCore ก่อนส่งเข้ามา
// ผลลัพธ์ = แถวรูปแบบเดียวกับ p_rows ของ seat_import_parties (ตรวจซ้ำ/ตรวจโต๊ะที่ฐานข้อมูลตอนดูตัวอย่าง)
//
// กติกาข้อความ LINE (1 บรรทัด = แขก 1 กลุ่ม):
//   - ตัดหัวข้อย่อย/เลขลำดับหน้าบรรทัด ("- ", "• ", "1. ", "2) ")
//   - บรรทัดที่ลงท้าย ":" และเป็นชื่อฝ่าย (ฝ่ายเจ้าบ่าว/เจ้าบ่าว/ฝ่ายบ่าว, ฝ่ายเจ้าสาว/เจ้าสาว/ฝ่ายสาว, ทั้งสองฝ่าย) = ตั้งฝ่ายของบรรทัดถัดไป
//     บรรทัดอื่นที่ลงท้าย ":" = ตั้งกลุ่มของบรรทัดถัดไป
//   - [บ่าว] / [สาว] ในบรรทัด = ฝ่ายของบรรทัดนั้น ; [VIP] / [ผู้ใหญ่] = VIP
//   - ท้ายบรรทัด "+N" = ผู้ใหญ่ 1+N ; "xN", "N คน", "(N)" หรือเลขท้ายบรรทัด = ผู้ใหญ่ N ; "เด็ก N" ตรงไหนก็ได้ = เด็ก N
//   - วงเล็บที่เป็นข้อความ = ชื่อกลุ่ม ; "ไม่ทานหมู" / "ไม่กินหมู" / "ฮาลาล" = ไม่ทานหมู ; "มังสวิรัติ" = มังสวิรัติ ; เบอร์โทรในบรรทัด = เบอร์โทร
import type { SeatSide } from '@/lib/seating'

export const IMPORT_MAX_ROWS = 2000

/** แถวที่ส่งให้ seat_import_parties */
export interface ImportRow {
  row: number
  name: string
  nickname?: string
  side?: SeatSide
  group_name?: string
  adults?: number
  kids?: number
  phone?: string
  note?: string
  members?: string
  vip?: boolean
  no_pork?: boolean
  vegetarian?: boolean
  table_code?: string
  allow_dup?: boolean
}

/** แถวที่อ่านได้ + ปัญหาที่เห็นก่อนส่ง (มีปัญหา = ยังนำเข้าไม่ได้จนกว่าจะแก้หรือข้าม) */
export interface ParsedRow {
  data: ImportRow
  problems: string[]
}

export type ImportFormat = 'tsv' | 'csv' | 'line'

export type ImportColumn =
  | 'name' | 'nickname' | 'side' | 'group_name' | 'adults' | 'kids' | 'phone' | 'note' | 'members'
  | 'vip' | 'no_pork' | 'vegetarian' | 'table_code' | 'skip'

export const IMPORT_COLUMNS: readonly ImportColumn[] = [
  'name', 'nickname', 'side', 'group_name', 'adults', 'kids', 'phone', 'note', 'members', 'vip', 'no_pork', 'vegetarian', 'table_code', 'skip',
]

export const IMPORT_COLUMN_LABEL: Record<ImportColumn, string> = {
  name: 'ชื่อ*',
  nickname: 'ชื่อเล่น',
  side: 'ฝ่าย',
  group_name: 'กลุ่ม',
  adults: 'ผู้ใหญ่',
  kids: 'เด็ก',
  phone: 'เบอร์โทร',
  note: 'หมายเหตุ',
  members: 'ชื่อคนในกลุ่ม',
  vip: 'VIP',
  no_pork: 'ไม่ทานหมู',
  vegetarian: 'มังสวิรัติ',
  table_code: 'โต๊ะ',
  skip: 'ไม่ใช้',
}

/** ชนิดข้อมูลที่วาง: มีแท็บ = ตารางที่คัดลอกจาก Excel/Sheets ; ไฟล์ .csv = CSV ; อื่นๆ = ข้อความ LINE */
export function detectImportFormat(text: string, fileName?: string | null): ImportFormat {
  if (fileName && /\.csv$/i.test(fileName.trim())) return 'csv'
  if (String(text ?? '').includes('\t')) return 'tsv'
  return 'line'
}

/** คำบอกฝ่าย → ฝ่าย ; ไม่ใช่คำบอกฝ่าย → null */
export function parseSideWord(s: string | null | undefined): SeatSide | null {
  const v = String(s ?? '').trim().toLowerCase().replace(/\s+/g, '')
  if (!v) return null
  if (/^(ฝ่ายเจ้าบ่าว|เจ้าบ่าว|ฝ่ายบ่าว|บ่าว|groom)$/.test(v)) return 'groom'
  if (/^(ฝ่ายเจ้าสาว|เจ้าสาว|ฝ่ายสาว|สาว|bride)$/.test(v)) return 'bride'
  if (/^(ทั้งสองฝ่าย|ทั้งสอง|สองฝ่าย|both)$/.test(v)) return 'both'
  return null
}

// ช่องฝ่ายในตาราง (ผ่อนกว่า: "ฝ่ายเจ้าบ่าว (เพื่อน)", "ช", "ญ")
function sideCell(s: string): SeatSide | null | 'bad' {
  const v = s.trim().toLowerCase()
  if (!v) return null
  const w = parseSideWord(v)
  if (w) return w
  if (v.includes('บ่าว') || /^(g|ช|ชาย|m)$/.test(v)) return 'groom'
  if (v.includes('สาว') || /^(b|ญ|หญิง|f)$/.test(v)) return 'bride'
  if (v.includes('ทั้ง') || v.includes('both')) return 'both'
  return 'bad'
}

const BULLET_RE = /^\s*(?:[-•*·]|\d+[.)])\s*/
const HEAD_END_RE = /[:：]\s*$/
const NO_PORK_RE = /ไม่ทานหมู|ไม่กินหมู|ฮาลาล|halal/gi
const VEG_RE = /มังสวิรัติ|มังสะวิรัติ/g
const KIDS_RE = /เด็ก\s*(\d{1,2})\s*(?:คน)?/g
// เบอร์ไทยตามจำนวนหลักจริง: มือถือ 06/08/09 = 10 หลัก, บ้าน 02–07 = 9 หลัก (+66 แทน 0 ได้) คั่นด้วยเว้นวรรค/ขีดได้ทีละ 1 ตัว
// ห้ามกินเกินจำนวนหลัก — "สมชาย 0812345678 2 คน" ต้องได้เบอร์ 0812345678 และผู้ใหญ่ 2 (ไม่ใช่เบอร์ "0812345678 2")
const PHONE_RE = /(?:\+66[ -]?|0)(?:[689](?:[ -]?\d){8}|[2-7](?:[ -]?\d){7})(?!\d)/
const VIP_TAG_RE = /^(vip|ผู้ใหญ่)$/i

function tidy(s: string): string {
  return s
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,;:/|–—-]+/, '')
    .replace(/[\s,;:/|–—-]+$/, '')
    .trim()
}

function nameProblems(name: string): string[] {
  if (!name) return ['ไม่มีชื่อ']
  if (name.length > 120) return ['ชื่อยาวเกิน 120 ตัวอักษร']
  return []
}

/** อ่านข้อความ LINE (ดูกติกาที่หัวไฟล์) */
export function parseLineText(text: string): ParsedRow[] {
  const out: ParsedRow[] = []
  let curSide: SeatSide | null = null
  let curGroup: string | null = null
  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r\n|\r|\n/)
  for (const raw of lines) {
    let t = raw.trim()
    if (!t) continue
    t = t.replace(BULLET_RE, '').trim()
    if (!t) continue

    if (HEAD_END_RE.test(t)) {
      const head = tidy(t.replace(HEAD_END_RE, ''))
      const s = parseSideWord(head)
      if (s) {
        curSide = s
        curGroup = null
      } else {
        curGroup = head ? head.slice(0, 60) : null
      }
      continue
    }

    let side = curSide
    let group = curGroup
    let vip = false
    let noPork = false
    let veg = false
    let adults: number | undefined
    let kids: number | undefined
    let phone: string | undefined
    let name = t

    name = name.replace(/\[([^\]]*)\]/g, (_m, inner: string) => {
      const v = inner.trim()
      const s = parseSideWord(v)
      if (s) side = s
      else if (VIP_TAG_RE.test(v)) vip = true
      else if (v) group = v.slice(0, 60)
      return ' '
    })
    if (NO_PORK_RE.test(name)) {
      noPork = true
      name = name.replace(NO_PORK_RE, ' ')
    }
    NO_PORK_RE.lastIndex = 0
    if (VEG_RE.test(name)) {
      veg = true
      name = name.replace(VEG_RE, ' ')
    }
    VEG_RE.lastIndex = 0
    name = name.replace(KIDS_RE, (_m, n: string) => {
      kids = Number(n)
      return ' '
    })
    const ph = PHONE_RE.exec(name)
    if (ph) {
      phone = ph[0].trim()
      name = name.replace(ph[0], ' ')
    }
    name = name.replace(/\(([^)]*)\)/g, (_m, inner: string) => {
      const v = inner.trim()
      if (/^\d{1,2}$/.test(v)) adults = Number(v)
      else if (/^\+\s*\d{1,2}$/.test(v)) adults = 1 + Number(v.replace(/\D/g, ''))
      else if (VIP_TAG_RE.test(v)) vip = true
      else if (parseSideWord(v)) side = parseSideWord(v)
      else if (v) group = v.slice(0, 60)
      return ' '
    })
    name = tidy(name)
    let m: RegExpExecArray | null
    if ((m = /\s*\+\s*(\d{1,2})$/.exec(name))) {
      adults = 1 + Number(m[1])
      name = name.slice(0, m.index)
    } else if ((m = /\s*[xX×]\s*(\d{1,2})$/.exec(name))) {
      adults = Number(m[1])
      name = name.slice(0, m.index)
    } else if ((m = /\s*(\d{1,2})\s*(?:คน|ท่าน)$/.exec(name))) {
      adults = Number(m[1])
      name = name.slice(0, m.index)
    } else if ((m = /\s+(\d{1,2})$/.exec(name))) {
      adults = Number(m[1])
      name = name.slice(0, m.index)
    }
    name = tidy(name)

    const row: ImportRow = { row: out.length + 1, name }
    if (side) row.side = side
    if (group) row.group_name = group
    if (adults !== undefined) row.adults = adults
    if (kids !== undefined) row.kids = kids
    if (phone) row.phone = phone
    if (vip) row.vip = true
    if (noPork) row.no_pork = true
    if (veg) row.vegetarian = true
    const problems = nameProblems(name)
    if (adults !== undefined && adults > 50) problems.push('จำนวนผู้ใหญ่ต้องไม่เกิน 50')
    out.push({ data: row, problems })
  }
  return out
}

// ----- ตาราง (TSV / CSV) -----
const HEADER_WORDS: Record<string, ImportColumn> = {}
function addHeads(col: ImportColumn, words: string[]) {
  for (const w of words) HEADER_WORDS[normHead(w)] = col
}
function normHead(s: string): string {
  return String(s ?? '').toLowerCase().replace(/[\s*_.()\-–—:/]+/g, '')
}
addHeads('name', ['ชื่อ', 'ชื่อแขก', 'ชื่อ-นามสกุล', 'ชื่อนามสกุล', 'ชื่อจริง', 'ชื่อ-สกุล', 'name', 'guest', 'fullname', 'full name'])
addHeads('nickname', ['ชื่อเล่น', 'nickname', 'nick'])
addHeads('side', ['ฝ่าย', 'side'])
addHeads('group_name', ['กลุ่ม', 'group', 'ความสัมพันธ์'])
addHeads('adults', ['ผู้ใหญ่', 'adults', 'adult', 'จำนวน', 'จำนวนคน', 'คน', 'pax'])
addHeads('kids', ['เด็ก', 'kids', 'children', 'child'])
addHeads('phone', ['เบอร์', 'เบอร์โทร', 'โทร', 'โทรศัพท์', 'phone', 'tel', 'mobile'])
addHeads('note', ['หมายเหตุ', 'note', 'notes'])
addHeads('members', ['ชื่อคนในกลุ่ม', 'คนในกลุ่ม', 'ผู้ติดตาม', 'members'])
addHeads('vip', ['vip'])
addHeads('no_pork', ['ไม่ทานหมู', 'ไม่กินหมู', 'ฮาลาล', 'halal', 'no pork'])
addHeads('vegetarian', ['มังสวิรัติ', 'vegetarian', 'veg'])
addHeads('table_code', ['โต๊ะ', 'เลขโต๊ะ', 'โต๊ะที่', 'table'])

/** หัวคอลัมน์ → ชนิดข้อมูล ; ไม่รู้จัก → null */
export function headerColumn(cell: string): ImportColumn | null {
  return HEADER_WORDS[normHead(cell)] ?? null
}

const INT_RE = /^\d{1,3}$/
const PHONE_CELL_RE = /^[+0-9][0-9 -]{7,}$/

/** เดาว่ามีแถวหัวตารางไหม + คอลัมน์ไหนเป็นอะไร (ผู้ใช้ปรับเองได้ในหน้าตัวอย่าง) */
export function guessMapping(table: readonly (readonly string[])[]): { hasHeader: boolean; mapping: ImportColumn[] } {
  const width = table.reduce((w, r) => Math.max(w, r.length), 0)
  const first = table[0] ?? []
  const heads = Array.from({ length: width }, (_, j) => headerColumn(first[j] ?? ''))
  const recognised = heads.filter(h => h !== null).length
  if (recognised > 0) {
    const used = new Set<ImportColumn>()
    const mapping = heads.map(h => {
      if (!h || used.has(h)) return 'skip' as ImportColumn
      used.add(h)
      return h
    })
    if (!used.has('name')) {
      const j = mapping.findIndex(c => c === 'skip')
      if (j >= 0) mapping[j] = 'name'
    }
    return { hasHeader: true, mapping }
  }
  // ไม่มีหัวตาราง → ดูจากค่าในคอลัมน์
  const sample = table.slice(0, 30)
  const mapping: ImportColumn[] = []
  let numeric = 0
  let textCols = 0
  for (let j = 0; j < width; j++) {
    const vals = sample.map(r => (r[j] ?? '').trim()).filter(v => v !== '')
    let col: ImportColumn = 'skip'
    if (vals.length > 0 && vals.every(v => INT_RE.test(v))) {
      col = numeric === 0 ? 'adults' : numeric === 1 ? 'kids' : 'skip'
      numeric++
    } else if (vals.length > 0 && vals.every(v => PHONE_CELL_RE.test(v))) {
      col = 'phone'
    } else if (vals.length > 0 && vals.every(v => parseSideWord(v) !== null)) {
      col = 'side'
    } else if (vals.length > 0) {
      col = textCols === 0 ? 'name' : 'skip'
      textCols++
    }
    if (col !== 'skip' && mapping.includes(col)) col = 'skip'
    mapping.push(col)
  }
  return { hasHeader: false, mapping }
}

function boolCell(v: string): boolean | undefined {
  const s = v.trim().toLowerCase()
  if (!s) return undefined
  if (/^(n|no|false|0|ไม่|ไม่ใช่|ไม่มี|-)$/.test(s)) return false
  return true
}

/** ตาราง + การจับคู่คอลัมน์ → แถวนำเข้า (แถวที่ช่องที่ใช้ว่างทั้งหมดถูกข้าม) */
export function rowsFromTable(
  table: readonly (readonly string[])[],
  mapping: readonly ImportColumn[],
  hasHeader: boolean,
): ParsedRow[] {
  const out: ParsedRow[] = []
  const body = hasHeader ? table.slice(1) : table
  for (const cells of body) {
    const used = mapping.some((c, j) => c !== 'skip' && (cells[j] ?? '').trim() !== '')
    if (!used) continue
    const row: ImportRow = { row: out.length + 1, name: '' }
    const problems: string[] = []
    mapping.forEach((col, j) => {
      const v = (cells[j] ?? '').trim()
      if (col === 'skip' || v === '') return
      switch (col) {
        case 'name': row.name = v.replace(/\s{2,}/g, ' '); break
        case 'nickname': row.nickname = v; break
        case 'group_name': row.group_name = v; break
        case 'phone': row.phone = v; break
        case 'note': row.note = v; break
        case 'members': row.members = v; break
        case 'table_code': row.table_code = v.replace(/^โต๊ะ\s*/, ''); break
        case 'side': {
          const s = sideCell(v)
          if (s === 'bad') problems.push(`ฝ่าย "${v}" ไม่รู้จัก (ใช้ เจ้าบ่าว / เจ้าสาว / ทั้งสองฝ่าย)`)
          else if (s) row.side = s
          break
        }
        case 'adults':
        case 'kids': {
          const label = col === 'adults' ? 'ผู้ใหญ่' : 'เด็ก'
          if (!INT_RE.test(v) || Number(v) > 50) problems.push(`${label} "${v}" ต้องเป็นตัวเลข 0–50`)
          else row[col] = Number(v)
          break
        }
        case 'vip':
        case 'no_pork':
        case 'vegetarian': {
          const b = boolCell(v)
          if (b) row[col] = true
          break
        }
      }
    })
    problems.unshift(...nameProblems(row.name))
    out.push({ data: row, problems })
  }
  return out
}
