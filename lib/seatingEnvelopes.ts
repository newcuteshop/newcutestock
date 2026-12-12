// ===== ร้านผังงานแต่ง: บันทึกซองช่วยงาน — ชนิดข้อมูล + ตัวอ่าน JSON + ตัวคำนวณ (ใช้ร่วมทุกหน้าของแท็บ "ซอง") =====
// สัญญาข้อมูลกับฐานข้อมูล: supabase-fix-12-seating.sql ข้อ 14.5 (ฟังก์ชัน seat_env_*) — ชื่อช่อง snake_case ตรงกับ JSON ที่ RPC คืน
// กติกาไฟล์นี้: ไม่มี import ตอนรัน (ใช้ได้แค่ import type) ไม่มี enum/namespace — tools/seat-tests โหลดไฟล์นี้ตรงด้วย Node
// ตัวอ่าน (parse*) ไม่ throw: ข้อมูลเสีย → ค่าเริ่มต้น หรือ null (รายการที่ไม่มี id)
// เงินในซองเป็นของบ่าวสาว ไม่ใช่รายได้ร้าน — ไฟล์นี้ไม่เกี่ยวกับยอดขาย/ปิดยอดของร้านใดๆ
import type { SeatSide } from './seating'

export type SeatEnvMethod = 'cash' | 'transfer' | 'other'
/** ผู้ใช้คนนี้เห็นอะไร: manager = ทุกอย่าง / all = พนักงานที่ผู้จัดการเปิดให้เห็นทั้งหมด / own = เฉพาะซองที่ตัวเองบันทึก + จำนวนซอง */
export type SeatEnvView = 'manager' | 'all' | 'own'
export type SeatEnvCountMode = 'sides' | 'total'
export type SeatEnvLogAction = 'record' | 'update' | 'void' | 'unvoid' | 'settings' | 'count' | 'purge'

export const ENV_SIDES: readonly SeatSide[] = ['groom', 'bride', 'both']
export const ENV_METHODS: readonly SeatEnvMethod[] = ['cash', 'transfer', 'other']
export const ENV_METHOD_LABEL: Record<SeatEnvMethod, string> = { cash: 'เงินสดในซอง', transfer: 'โอนเข้าบัญชี', other: 'อื่นๆ' }
export const ENV_SIDE_SHORT: Record<SeatSide, string> = { groom: 'เจ้าบ่าว', bride: 'เจ้าสาว', both: 'ทั้งสองฝ่าย' }
export const ENV_QUICK_AMOUNTS: readonly number[] = [500, 1000, 2000]
export const ENV_NO_AMOUNT = 'ไม่ระบุยอด'
export const ENV_LIMITS = {
  amountMax: 10000000, countedMax: 100000000, giverMax: 120, noteMax: 300, deskMax: 40,
  reasonMin: 2, reasonMax: 300, witnessesMax: 200, countNoteMax: 500, perEvent: 5000,
} as const
export const ENV_ACTION_LABEL: Record<SeatEnvLogAction, string> = {
  record: 'บันทึกซอง', update: 'แก้ไข', void: 'ยกเลิกซอง', unvoid: 'กู้คืนซอง', settings: 'ตั้งค่าการมองเห็นยอด',
  count: 'นับเงินปิดยอด', purge: 'ลบข้อมูลส่วนตัว',
}

export interface SeatEnvelope {
  id: string; event_id: string; client_id: string; no: number
  party_id: string | null; giver_name: string; side: SeatSide
  /** null = ไม่ระบุยอด */
  amount: number | null; method: SeatEnvMethod; note: string | null; desk: string | null
  received_at: string; recorded_by_name: string | null; mine: boolean
  voided: boolean; void_at: string | null; void_by_name: string | null; void_reason: string | null
  edit_count: number; created_at: string; updated_at: string
}
export interface SeatEnvCell { side: SeatSide; method: SeatEnvMethod; count: number; no_amount: number; sum: number | null }
export interface SeatEnvTotals {
  /** ซองที่ไม่ยกเลิก */
  count: number; void_count: number; no_amount: number
  /** null = ผู้ใช้นี้ไม่มีสิทธิ์ดูยอด (view own) ; avg null = ไม่มีซองที่ใส่ยอดด้วย */
  sum: number | null; avg: number | null
  /** 9 ช่องเสมอ (ฝ่าย × วิธีรับ) ตามลำดับ ENV_SIDES × ENV_METHODS */
  cells: SeatEnvCell[]
  after_count: number; changed_after_count: number; last_count_at: string | null
}
export interface SeatEnvSettings { staff_see_all: boolean; settings_at: string | null; settings_by_name: string | null }
export interface SeatEnvRecCash { sum: number; count: number; no_amount: number }
export interface SeatEnvCount {
  id: string; event_id: string; client_id: string; mode: SeatEnvCountMode
  counted_groom: number | null; counted_bride: number | null; counted_both: number | null; counted_total: number
  recorded: Record<SeatSide | 'total', SeatEnvRecCash>
  recorded_total: number; diff_total: number
  witnesses: string | null; note: string | null; counted_by_name: string | null; created_at: string
}
export interface SeatEnvBook {
  event_id: string; view: SeatEnvView; settings: SeatEnvSettings; last_no: number
  /** true = รายการซองครบทั้งหมด / false = เฉพาะที่เปลี่ยนหลัง p_since */
  full: boolean
  envelopes: SeatEnvelope[]; totals: SeatEnvTotals; counts: SeatEnvCount[]; server_now: string
}
export interface SeatEnvLog {
  id: number; envelope_id: string | null; action: SeatEnvLogAction; detail: Record<string, unknown>
  actor_name: string | null; created_at: string
}
export interface SeatEnvRecordResult { envelope: SeatEnvelope; already_saved: boolean; same_giver_nos: number[]; totals: SeatEnvTotals | null }
export interface SeatEnvWriteResult { envelope: SeatEnvelope; changed: boolean; already: boolean; totals: SeatEnvTotals | null }
export interface SeatEnvCountResult { count: SeatEnvCount; already_saved: boolean; totals: SeatEnvTotals | null }

// ---------------------------------------------------------------------------
// ตัวอ่านค่าพื้นฐาน (สำเนาเล็กๆ ของ lib/seating.ts — ไฟล์นี้ห้าม import ตอนรัน)
// ---------------------------------------------------------------------------
function asObj(v: unknown): Record<string, unknown> | null {
  let x = v
  if (typeof x === 'string') {
    try { x = JSON.parse(x) } catch { return null }
  }
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null
}
function asArr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}
function str(v: unknown, def = ''): string {
  return typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : def
}
function strN(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v : null
}
function numN(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : null
}
function num(v: unknown, def = 0): number {
  return numN(v) ?? def
}
function int(v: unknown, def = 0): number {
  const n = numN(v)
  return n === null ? def : Math.trunc(n)
}
function oneOf<T extends string>(v: unknown, list: readonly T[], def: T): T {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : def
}
/** ปัดเงิน 2 ตำแหน่ง (ครึ่งปัดออกจากศูนย์ แบบ round ของ Postgres) */
export function envRound2(n: number): number {
  if (!Number.isFinite(n)) return 0
  const cents = Math.round(Number(Math.abs(n) + 'e2'))
  const out = (Number.isFinite(cents) ? cents : Math.round(Math.abs(n) * 100)) / 100
  return out === 0 ? 0 : n < 0 ? -out : out
}

// ---------------------------------------------------------------------------
// ตัวอ่าน JSON จาก RPC
// ---------------------------------------------------------------------------
const VIEWS: readonly SeatEnvView[] = ['manager', 'all', 'own']
const MODES: readonly SeatEnvCountMode[] = ['sides', 'total']
const ACTIONS: readonly SeatEnvLogAction[] = ['record', 'update', 'void', 'unvoid', 'settings', 'count', 'purge']

export function parseSeatEnvelope(raw: unknown): SeatEnvelope | null {
  const o = asObj(raw)
  const id = o ? str(o.id) : ''
  if (!o || !id) return null
  const amount = numN(o.amount)
  return {
    id, event_id: str(o.event_id), client_id: str(o.client_id), no: int(o.no),
    party_id: strN(o.party_id), giver_name: str(o.giver_name), side: oneOf(o.side, ENV_SIDES, 'both'),
    amount: amount === null || amount <= 0 ? null : envRound2(amount),
    method: oneOf(o.method, ENV_METHODS, 'cash'), note: strN(o.note), desk: strN(o.desk),
    received_at: str(o.received_at), recorded_by_name: strN(o.recorded_by_name), mine: o.mine === true,
    voided: o.voided === true, void_at: strN(o.void_at), void_by_name: strN(o.void_by_name), void_reason: strN(o.void_reason),
    edit_count: int(o.edit_count), created_at: str(o.created_at), updated_at: str(o.updated_at),
  }
}

function emptyCells(withSums: boolean): SeatEnvCell[] {
  const out: SeatEnvCell[] = []
  for (const side of ENV_SIDES) for (const method of ENV_METHODS) out.push({ side, method, count: 0, no_amount: 0, sum: withSums ? 0 : null })
  return out
}

export function parseSeatEnvTotals(raw: unknown): SeatEnvTotals | null {
  const o = asObj(raw)
  if (!o) return null
  const sum = numN(o.sum)
  const cells = emptyCells(sum !== null)
  for (const c of asArr(o.cells)) {
    const x = asObj(c)
    if (!x) continue
    const hit = cells.find(k => k.side === x.side && k.method === x.method)
    if (!hit) continue
    hit.count = int(x.count)
    hit.no_amount = int(x.no_amount)
    const s = numN(x.sum)
    hit.sum = s === null ? null : envRound2(s)
  }
  const avg = numN(o.avg)
  return {
    count: int(o.count), void_count: int(o.void_count), no_amount: int(o.no_amount),
    sum: sum === null ? null : envRound2(sum), avg: avg === null ? null : envRound2(avg), cells,
    after_count: int(o.after_count), changed_after_count: int(o.changed_after_count), last_count_at: strN(o.last_count_at),
  }
}

export function parseSeatEnvSettings(raw: unknown): SeatEnvSettings {
  const o = asObj(raw) ?? {}
  return { staff_see_all: o.staff_see_all === true, settings_at: strN(o.settings_at), settings_by_name: strN(o.settings_by_name) }
}

function parseRec(raw: unknown): SeatEnvRecCash {
  const o = asObj(raw) ?? {}
  return { sum: envRound2(num(o.sum)), count: int(o.count), no_amount: int(o.no_amount) }
}

export function parseSeatEnvCount(raw: unknown): SeatEnvCount | null {
  const o = asObj(raw)
  const id = o ? str(o.id) : ''
  if (!o || !id) return null
  const rec = asObj(o.recorded) ?? {}
  const money = (v: unknown) => { const n = numN(v); return n === null ? null : envRound2(n) }
  return {
    id, event_id: str(o.event_id), client_id: str(o.client_id), mode: oneOf(o.mode, MODES, 'total'),
    counted_groom: money(o.counted_groom), counted_bride: money(o.counted_bride), counted_both: money(o.counted_both),
    counted_total: envRound2(num(o.counted_total)),
    recorded: { groom: parseRec(rec.groom), bride: parseRec(rec.bride), both: parseRec(rec.both), total: parseRec(rec.total) },
    recorded_total: envRound2(num(o.recorded_total)), diff_total: envRound2(num(o.diff_total)),
    witnesses: strN(o.witnesses), note: strN(o.note), counted_by_name: strN(o.counted_by_name), created_at: str(o.created_at),
  }
}

function list<T>(raw: unknown, parse: (v: unknown) => T | null): T[] {
  const out: T[] = []
  for (const x of asArr(raw)) {
    const v = parse(x)
    if (v) out.push(v)
  }
  return out
}

export function parseSeatEnvBook(raw: unknown): SeatEnvBook | null {
  const o = asObj(raw)
  if (!o || !str(o.event_id)) return null
  const totals = parseSeatEnvTotals(o.totals)
  if (!totals) return null
  return {
    event_id: str(o.event_id), view: oneOf(o.view, VIEWS, 'own'), settings: parseSeatEnvSettings(o.settings),
    last_no: int(o.last_no), full: o.full === true,
    envelopes: list(o.envelopes, parseSeatEnvelope), totals, counts: list(o.counts, parseSeatEnvCount), server_now: str(o.server_now),
  }
}

export function parseSeatEnvLog(raw: unknown): SeatEnvLog | null {
  const o = asObj(raw)
  if (!o || numN(o.id) === null) return null
  return {
    id: int(o.id), envelope_id: strN(o.envelope_id), action: oneOf(o.action, ACTIONS, 'update'),
    detail: asObj(o.detail) ?? {}, actor_name: strN(o.actor_name), created_at: str(o.created_at),
  }
}
export function parseSeatEnvLogs(raw: unknown): SeatEnvLog[] {
  return list(raw, parseSeatEnvLog)
}

export function parseEnvRecordResult(raw: unknown): SeatEnvRecordResult | null {
  const o = asObj(raw)
  const envelope = o ? parseSeatEnvelope(o.envelope) : null
  if (!o || !envelope) return null
  return {
    envelope, already_saved: o.already_saved === true,
    same_giver_nos: asArr(o.same_giver_nos).map(x => int(x)).filter(n => n > 0),
    totals: parseSeatEnvTotals(o.totals),
  }
}
export function parseEnvWriteResult(raw: unknown): SeatEnvWriteResult | null {
  const o = asObj(raw)
  const envelope = o ? parseSeatEnvelope(o.envelope) : null
  if (!o || !envelope) return null
  return { envelope, changed: o.changed === true, already: o.already === true, totals: parseSeatEnvTotals(o.totals) }
}
export function parseEnvCountResult(raw: unknown): SeatEnvCountResult | null {
  const o = asObj(raw)
  const count = o ? parseSeatEnvCount(o.count) : null
  if (!o || !count) return null
  return { count, already_saved: o.already_saved === true, totals: parseSeatEnvTotals(o.totals) }
}

// ---------------------------------------------------------------------------
// ตัวคำนวณ (หน้าจอ / เอกสารพิมพ์ / CSV ใช้ชุดเดียวกัน)
// ---------------------------------------------------------------------------
/** "฿1,500.50" / "฿1,000" ; null = "ไม่ระบุยอด" */
export function envBaht(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return ENV_NO_AMOUNT
  const v = envRound2(n)
  const text = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
  return v < 0 ? `-฿${text}` : `฿${text}`
}

/** ตรวจยอดที่ผู้ใช้พิมพ์ (หลัง parseMoneyInput) — ข้อความเดียวกับฐานข้อมูล ; null = ผ่าน (0/ว่าง = ไม่ระบุยอด ก็ผ่าน) */
export function envAmountError(n: number | null, max: number = ENV_LIMITS.amountMax, label = 'ยอดเงิน'): string | null {
  if (n === null) return null
  if (!Number.isFinite(n)) return `${label}ไม่ถูกต้อง`
  if (n < 0) return `${label}ต้องไม่ติดลบ`
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return `${label}ใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง`
  if (n > max) return `${label}ต้องไม่เกิน ${max.toLocaleString('en-US')} บาท`
  return null
}

/** ยอดรวมจากรายการในเครื่อง (ใช้กับรายการที่กรอง/ค้นหาอยู่) — นับเฉพาะซองที่ไม่ยกเลิก ; ผลเหมือน seat_env_totals แบบเห็นยอด */
export function envTotalsOf(rows: readonly SeatEnvelope[]): SeatEnvTotals {
  const cells = emptyCells(true)
  let count = 0
  let voidCount = 0
  let noAmount = 0
  let sum = 0
  let withAmount = 0
  for (const r of rows) {
    if (r.voided) { voidCount++; continue }
    count++
    const cell = cells.find(c => c.side === r.side && c.method === r.method)
    if (cell) cell.count++
    if (r.amount === null) {
      noAmount++
      if (cell) cell.no_amount++
    } else {
      sum += r.amount
      withAmount++
      if (cell) cell.sum = envRound2((cell.sum ?? 0) + r.amount)
    }
  }
  return {
    count, void_count: voidCount, no_amount: noAmount, sum: envRound2(sum), avg: withAmount ? envRound2(sum / withAmount) : null,
    cells, after_count: 0, changed_after_count: 0, last_count_at: null,
  }
}

export interface EnvGroupTotal { count: number; no_amount: number; sum: number | null }
/** รวมตามฝ่าย / ตามวิธีรับ / ทั้งหมด จาก cells (sum = null เมื่อไม่มีสิทธิ์ดูยอด) */
export function envGroupTotals(t: SeatEnvTotals): {
  side: Record<SeatSide, EnvGroupTotal>; method: Record<SeatEnvMethod, EnvGroupTotal>; all: EnvGroupTotal
} {
  const blank = (): EnvGroupTotal => ({ count: 0, no_amount: 0, sum: t.sum === null ? null : 0 })
  const side = { groom: blank(), bride: blank(), both: blank() }
  const method = { cash: blank(), transfer: blank(), other: blank() }
  const all = blank()
  for (const c of t.cells) {
    for (const g of [side[c.side], method[c.method], all]) {
      g.count += c.count
      g.no_amount += c.no_amount
      if (g.sum !== null) g.sum = envRound2(g.sum + (c.sum ?? 0))
    }
  }
  return { side, method, all }
}

export type EnvDiffState = 'match' | 'over' | 'short'
/** ผลต่าง = นับได้ − ในระบบ ; ข้อความ "ตรงกัน" / "เงินเกิน ฿490" / "เงินขาด ฿90" */
export function envDiff(counted: number, recorded: number): { diff: number; state: EnvDiffState; text: string } {
  const diff = envRound2(counted - recorded)
  if (Math.abs(diff) < 0.005) return { diff: 0, state: 'match', text: 'ตรงกัน' }
  return diff > 0 ? { diff, state: 'over', text: `เงินเกิน ${envBaht(diff)}` } : { diff, state: 'short', text: `เงินขาด ${envBaht(-diff)}` }
}

/** ยอด "เงินสดในซอง" ที่บันทึกไว้ต่อฝ่าย (ไม่รวมโอน/อื่นๆ/ซองที่ยกเลิก) — ใช้แสดงก่อนกดบันทึกการนับ (ฐานข้อมูลคิดซ้ำตอนบันทึก) */
export function envRecordedCash(t: SeatEnvTotals): Record<SeatSide | 'total', SeatEnvRecCash> {
  const out = {
    groom: { sum: 0, count: 0, no_amount: 0 }, bride: { sum: 0, count: 0, no_amount: 0 },
    both: { sum: 0, count: 0, no_amount: 0 }, total: { sum: 0, count: 0, no_amount: 0 },
  }
  for (const c of t.cells) {
    if (c.method !== 'cash') continue
    for (const k of [c.side, 'total'] as const) {
      out[k].sum = envRound2(out[k].sum + (c.sum ?? 0))
      out[k].count += c.count
      out[k].no_amount += c.no_amount
    }
  }
  return out
}

/** ตัวอย่างผลการนับก่อนบันทึก — สูตรเดียวกับ seat_env_save_count (แยกฝ่าย: เทียบเฉพาะฝ่ายที่ใส่ยอดนับ) */
export function envCountPreview(
  mode: SeatEnvCountMode,
  counted: { groom: number | null; bride: number | null; both: number | null; total: number | null },
  t: SeatEnvTotals,
): { counted_total: number; recorded_total: number; diff: number; state: EnvDiffState; text: string; ready: boolean } {
  const rec = envRecordedCash(t)
  let countedTotal = 0
  let recordedTotal = 0
  let ready = false
  if (mode === 'total') {
    ready = counted.total !== null
    countedTotal = counted.total ?? 0
    recordedTotal = rec.total.sum
  } else {
    for (const s of ENV_SIDES) {
      const v = counted[s]
      if (v === null) continue
      ready = true
      countedTotal += v
      recordedTotal += rec[s].sum
    }
  }
  const d = envDiff(envRound2(countedTotal), envRound2(recordedTotal))
  return { counted_total: envRound2(countedTotal), recorded_total: envRound2(recordedTotal), ...d, ready }
}

/** รวมรายการจาก seat_env_get แบบเฉพาะที่เปลี่ยน: ตาม id — updated_at ใหม่กว่าชนะ ; เรียงเลขซองมากไปน้อย (ใหม่สุดก่อน) */
export function mergeEnvelopes(cur: readonly SeatEnvelope[], inc: readonly SeatEnvelope[]): SeatEnvelope[] {
  const map = new Map(cur.map(r => [r.id, r]))
  for (const r of inc) {
    const old = map.get(r.id)
    if (!old || envNewer(r.updated_at, old.updated_at) || r.updated_at === old.updated_at) map.set(r.id, r)
  }
  return Array.from(map.values()).sort((a, b) => b.no - a.no)
}
function envNewer(a: string, b: string): boolean {
  const ta = Date.parse(a)
  const tb = Date.parse(b)
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta > tb
  return a > b
}

export type EnvFilter = 'all' | SeatSide | SeatEnvMethod | 'no_amount' | 'void' | 'mine'
export type EnvSort = 'new' | 'no' | 'name' | 'amount'
export const ENV_FILTER_LABEL: Record<EnvFilter, string> = {
  all: 'ทั้งหมด', groom: 'ฝ่ายเจ้าบ่าว', bride: 'ฝ่ายเจ้าสาว', both: 'ทั้งสองฝ่าย', cash: 'เงินสดในซอง', transfer: 'โอนเข้าบัญชี',
  other: 'อื่นๆ', no_amount: ENV_NO_AMOUNT, void: 'ยกเลิกแล้ว', mine: 'ที่ฉันบันทึก',
}
export const ENV_SORT_LABEL: Record<EnvSort, string> = { new: 'ล่าสุดก่อน', no: 'เลขซอง 1→', name: 'ชื่อ ก–ฮ', amount: 'ยอดมาก→น้อย' }

// 11/12/2569 ผลตรวจระบบ: สระที่พิมพ์ได้ 2 แบบแต่หน้าตาเหมือนกันบนจอ — "เเ" (สระเอ 2 ตัว) = "แ" ; "ํา" (นิคหิต + สระอา) = "ำ"
// กติกาเดียวกับ seatFold ใน lib/seatingSearch.ts (ไฟล์นี้ import ตอนรันไม่ได้ จึงเขียนซ้ำ — ชุดทดสอบเทียบกับ seat-fold-vectors.json ทั้งคู่)
// เขียนเป็นรหัสอักษร เพราะบนจอหน้าตาเหมือนกันทุกตัว
const envFold = (s: string): string => s.replace(/\u0e40\u0e40/g, '\u0e41').replace(/\u0e4d\u0e32/g, '\u0e33')

/**
 * กรอง + ค้นหา + เรียง (ไม่แก้ array เดิม)
 * - ซองที่ยกเลิกแสดงเฉพาะตัวกรอง "ยกเลิกแล้ว" ; ค้นหา: เลขซองตรงตัว (#12 หรือ 12) หรือชื่อ/หมายเหตุ/จุดรับซอง
 * - keyOf = ตัวทำคำค้น (หน้าจอส่ง s => seatNorm(seatClean(s)) จาก lib/seatingSearch) ; collator = Intl.Collator('th')
 * - 11/12/2569 ผลตรวจระบบ: พับ "เเ" → "แ" / "ํา" → "ำ" ทั้งคำค้นและชื่อ/หมายเหตุ/จุดรับซองก่อนเทียบ (envFold)
 *   ค้นด้วยตัวสะกดไหนก็เจอ เหมือนช่องเลือกผู้ให้ซอง (searchParties) — ข้อมูลที่เก็บไม่ถูกแก้
 */
export function envFilterRows(
  rows: readonly SeatEnvelope[], filter: EnvFilter, query: string, sort: EnvSort,
  keyOf: (s: string) => string, collator: Intl.Collator,
): SeatEnvelope[] {
  const q = query.trim().replace(/^#/, '')
  const noQ = /^\d{1,5}$/.test(q) ? Number(q) : null
  const key = q && noQ === null ? envFold(keyOf(q)) : ''
  const out = rows.filter(r => {
    if (filter === 'void' ? !r.voided : r.voided) return false
    if (filter === 'groom' || filter === 'bride' || filter === 'both') { if (r.side !== filter) return false }
    else if (filter === 'cash' || filter === 'transfer' || filter === 'other') { if (r.method !== filter) return false }
    else if (filter === 'no_amount') { if (r.amount !== null) return false }
    else if (filter === 'mine') { if (!r.mine) return false }
    if (noQ !== null) return r.no === noQ
    if (key) return [r.giver_name, r.note ?? '', r.desk ?? ''].some(s => envFold(keyOf(s)).includes(key))
    return true
  })
  const cmpNew = (a: SeatEnvelope, b: SeatEnvelope) => b.no - a.no
  if (sort === 'no') out.sort((a, b) => a.no - b.no)
  else if (sort === 'name') out.sort((a, b) => collator.compare(a.giver_name, b.giver_name) || a.no - b.no)
  else if (sort === 'amount') out.sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1) || a.no - b.no)
  else out.sort(cmpNew)
  return out
}
