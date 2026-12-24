// ===== ตารางงานของฉัน: ฟังก์ชันล้วนของหน้าจอ (ปฏิทิน / เลือกหลายวัน / ฟอร์ม / คลังงานในหน้า) =====
// ไม่แตะเบราว์เซอร์/เน็ต — ทดสอบด้วย tools/seat-tests/agenda-ui.test.mjs
import {
  AGENDA_COLORS, AGENDA_DAYS_MAX, AGENDA_NOTE_MAX, AGENDA_PLACE_MAX, AGENDA_TITLE_MAX,
  compareJobs, isAgendaDay, isAgendaTime, minutesOf,
  type AgendaDraft, type AgendaJob, type AgendaWas,
} from '@/lib/agenda'
import { addDaysToKey } from '@/lib/format'
import {
  THAI_MONTHS_FULL, THAI_WEEKDAYS_FULL, addMonths, dayOfMonth, dayRange, monthGridRange, monthLastDay, monthOfDay,
  weekdayDayLabel, weekdayOf,
} from '@/components/rental/calendar/dates'

// ---------------------------------------------------------------------------
// วันที่
// ---------------------------------------------------------------------------

/** ทุกช่องของตารางเดือน (เริ่มอาทิตย์ จบเสาร์ : 28 / 35 / 42 วัน) */
export function gridDays(month: string): string[] {
  const r = monthGridRange(month)
  return dayRange(r.from, r.to)
}

/** ชื่อเดือน + ปี พ.ศ. แยกกัน (หัวปฏิทินจอแคบวางคนละบรรทัด) */
export function monthTitle(month: string): { name: string; year: string } {
  return { name: THAI_MONTHS_FULL[Number(month.slice(5, 7)) - 1] ?? '', year: String(Number(month.slice(0, 4)) + 543) }
}

/** 'วันพุธที่ 23 ธันวาคม 2569' — ป้ายเต็มสำหรับโปรแกรมอ่านจอ */
export function fullDayLabel(day: string): string {
  return `วัน${dayTitle(day).replace(' ', 'ที่ ')} ${Number(day.slice(0, 4)) + 543}`
}

/** 'พุธ 23 ธันวาคม' — หัวรายการของวัน */
export function dayTitle(day: string): string {
  return `${THAI_WEEKDAYS_FULL[weekdayOf(day)]} ${dayOfMonth(day)} ${THAI_MONTHS_FULL[Number(day.slice(5, 7)) - 1] ?? ''}`
}

/** เลื่อน n เดือน วันที่เดิม ; เดือนที่ไม่มีวันนั้น = วันสุดท้ายของเดือน (31 ม.ค. → 28 ก.พ.) */
export function addMonthsClamped(day: string, n: number): string {
  const month = addMonths(monthOfDay(day), n)
  const last = monthLastDay(month)
  const same = `${month}-${day.slice(8, 10)}`
  return same > last ? last : same
}

/** เดือนที่เปิดใหม่เลือกวันไหน: เดือนนี้ = วันนี้ ; เดือนอื่น = วันที่ 1 */
export function dayForMonth(month: string, today: string): string {
  return monthOfDay(today) === month ? today : `${month}-01`
}

/** ปุ่มลูกศร/PageUp/PageDown/Home/End ในตารางวัน → วันใหม่ ; ปุ่มอื่น = null */
export function dayFromKey(key: string, day: string): string | null {
  const next =
    key === 'ArrowLeft' ? addDaysToKey(day, -1)
      : key === 'ArrowRight' ? addDaysToKey(day, 1)
        : key === 'ArrowUp' ? addDaysToKey(day, -7)
          : key === 'ArrowDown' ? addDaysToKey(day, 7)
            : key === 'Home' ? addDaysToKey(day, -weekdayOf(day))
              : key === 'End' ? addDaysToKey(day, 6 - weekdayOf(day))
                : key === 'PageUp' ? addMonthsClamped(day, -1)
                  : key === 'PageDown' ? addMonthsClamped(day, 1)
                    : null
  return next !== null && isAgendaDay(next) ? next : null
}

/** อีกกี่มิลลิวินาทีถึงเที่ยงคืนเวลาไทย */
export function msToNextDay(nowMs: number): number {
  const day = 86400000
  return day - ((nowMs + 7 * 3600000) % day)
}

// ---------------------------------------------------------------------------
// เลือกหลายวัน
// ---------------------------------------------------------------------------

/** แตะวัน = เลือก/เอาออก (เรียงวันเสมอ) ; ครบเพดานแล้ว = คืนชุดเดิม (ตัวเดิม) */
export function toggleDay(days: readonly string[], day: string): readonly string[] {
  if (days.includes(day)) return days.filter(d => d !== day)
  if (days.length >= AGENDA_DAYS_MAX) return days
  return [...days, day].sort()
}

/** ลำดับวันที่ส่งไปบันทึก: แก้งานเดิม days[0] = วันที่งานนั้นย้ายไป → ถ้ายังเลือกวันเดิมอยู่ วันเดิมต้องมาก่อน
 * stay = ทำประจำต่อจากชุดเดิม: งานที่เปิดอยู่อยู่วันเดิมเสมอ (ไม่ย้ายไปซ้อนวันที่ชุดนั้นมีอยู่แล้ว) */
export function saveDays(jobDay: string | null, days: readonly string[], stay = false): string[] {
  const sorted = Array.from(new Set(stay && jobDay !== null ? [jobDay, ...days] : days)).sort()
  if (jobDay === null || !sorted.includes(jobDay)) return sorted
  return [jobDay, ...sorted.filter(d => d !== jobDay)]
}

/** 'พ. 23 ธ.ค., พฤ. 24 ธ.ค. และอีก 4 วัน' */
export function daysText(days: readonly string[], max = 4): string {
  const head = days.slice(0, max).map(weekdayDayLabel).join(', ')
  return days.length > max ? `${head} และอีก ${days.length - max} วัน` : head
}

// ---------------------------------------------------------------------------
// ทำประจำ (24/12/2569 บอสสั่งแทนสวิตช์ "ทั้งวัน") — คิดเป็นวันจริงแล้วบันทึกเป็นชุดเดียว : แก้/ลบทีละวันหรือทั้งชุดได้เหมือนงานหลายวันเดิม
// ---------------------------------------------------------------------------

/** every/months = ห่างกันกี่วัน/กี่เดือน ; only = เฉพาะวันในสัปดาห์ (0 = อาทิตย์) ; span = ทำนานกี่เดือนตอนเพิ่งเลือก */
export const REPEATS = {
  none: { name: 'ไม่ทำซ้ำ', span: 0 },
  day: { name: 'ทุกวัน', every: 1, span: 12 },
  weekday: { name: 'วันธรรมดา', every: 1, only: [1, 2, 3, 4, 5], span: 12 },
  weekend: { name: 'วันสุดสัปดาห์', every: 1, only: [0, 6], span: 12 },
  week: { name: 'ทุกสัปดาห์', every: 7, span: 12 },
  week2: { name: 'ทุก 2 สัปดาห์', every: 14, span: 12 },
  month: { name: 'ทุกเดือน', months: 1, span: 12 },
  month3: { name: 'ทุก 3 เดือน', months: 3, span: 24 },
  month6: { name: 'ทุก 6 เดือน', months: 6, span: 36 },
  year: { name: 'ทุกปี', months: 12, span: 120 },
} as const satisfies Record<string, { name: string; span: number; every?: number; months?: number; only?: readonly number[] }>
export type RepeatKey = keyof typeof REPEATS
type RepeatRule = { name: string; span: number; every?: number; months?: number; only?: readonly number[] }

/** ชุดหนึ่งยาวไม่เกิน 1 ปีของงานทุกวัน */
export const REPEAT_DAYS_MAX = 366
const SPANS = [1, 3, 6, 12, 24, 36, 60, 120]

export function spanName(months: number): string {
  return months % 12 === 0 ? `${months / 12} ปี` : `${months} เดือน`
}

/** วันสุดท้ายของช่วง: ทำ 1 ปีจาก 24 ธ.ค. = ถึง 23 ธ.ค. ปีหน้า */
export function repeatEnd(start: string, span: number): string {
  return addDaysToKey(addMonthsClamped(start, span), -1)
}

/** ทุกวันที่ต้องทำ ตั้งแต่ start นาน span เดือน (เดือนที่ไม่มีวันนั้น = วันสุดท้ายของเดือน) */
export function repeatDays(start: string, key: RepeatKey, span: number): string[] {
  const rule: RepeatRule = REPEATS[key]
  if (key === 'none') return [start]
  const end = repeatEnd(start, span)
  const out: string[] = []
  for (let i = 0; out.length <= REPEAT_DAYS_MAX; i++) {
    const day = rule.months ? addMonthsClamped(start, rule.months * i) : addDaysToKey(start, (rule.every ?? 1) * i)
    if (day > end || !isAgendaDay(day)) break
    if (!rule.only || rule.only.includes(weekdayOf(day))) out.push(day)
  }
  return out
}

/** 'เริ่ม พฤ. 24 ธ.ค. 2569 ครั้งสุดท้าย พ. 23 ธ.ค. 2570' (+ บอกเมื่อบางเดือนไม่มีวันนั้น) */
export function repeatText(days: readonly string[], start: string): string {
  const label = (day: string) => `${weekdayDayLabel(day)} ${Number(day.slice(0, 4)) + 543}`
  const moved = days.length > 0 && Number(start.slice(8)) > 28 && days.some(d => d.slice(8) < '29')
  return days.length === 0 ? '' : `เริ่ม ${label(days[0])} ครั้งสุดท้าย ${label(days[days.length - 1])}${moved ? ` · เดือนที่ไม่มีวันที่ ${dayOfMonth(start)} ใช้วันสุดท้ายของเดือน` : ''}`
}

/** ระยะเวลาที่เลือกได้ของแบบนี้ (ได้อย่างน้อย 2 ครั้ง และไม่เกินเพดาน) */
export function spansOf(start: string, key: RepeatKey): number[] {
  if (key === 'none') return []
  return SPANS.filter(n => {
    const count = repeatDays(start, key, n).length
    return count >= 2 && count <= REPEAT_DAYS_MAX
  })
}

/**
 * ฐานข้อมูลรับครั้งละไม่เกิน AGENDA_DAYS_MAX วัน → ชุดยาวแบ่งส่งทีละส่วน (i = 0, 1, …) ; ครบแล้ว = null
 * ส่วนแรก = ตามที่กรอก ; ส่วนต่อไป = เพิ่มวันเข้าชุดเดิมผ่านงานของวันแรก (anchor) โดยไม่แก้อะไรในงานนั้น
 * req ของแต่ละส่วนคิดจาก req เดิมเสมอ → กดบันทึกซ้ำ = ไม่เพิ่มซ้ำทุกส่วน
 */
export function savePart(req: string, draft: AgendaDraft, days: readonly string[], i: number, anchor: AgendaJob | null): { req: string; job: AgendaDraft; days: string[] } | null {
  if (i === 0) return { req, job: draft, days: days.slice(0, AGENDA_DAYS_MAX) }
  const step = AGENDA_DAYS_MAX - 1
  const rest = days.slice(AGENDA_DAYS_MAX + (i - 1) * step, AGENDA_DAYS_MAX + i * step)
  if (rest.length === 0 || !anchor) return null
  const same = formOf(anchor, anchor.day)
  const head = ((parseInt(req.slice(0, 8), 16) ^ i) >>> 0).toString(16).padStart(8, '0')
  return { req: head + req.slice(8), job: { ...draftOf(same, anchor.id, 'one'), was: wasOf(same) }, days: [anchor.day, ...rest] }
}

// ---------------------------------------------------------------------------
// ฟอร์มเพิ่ม/แก้งาน
// ---------------------------------------------------------------------------

export type JobForm = {
  title: string
  note: string
  place: string
  color: number
  start: string // '' = ไม่ระบุเวลา (ทั้งวัน)
  end: string
  days: readonly string[] // วันที่แตะเลือก ; ทำประจำ = เริ่มที่วันแรก
  repeat: RepeatKey
  span: number // ทำนานกี่เดือน (repeat ไม่ใช่ none)
}

export function formOf(job: AgendaJob | null, day: string, color = 0): JobForm {
  if (!job) return { title: '', note: '', place: '', color, start: '', end: '', days: [day], repeat: 'none', span: 0 }
  return {
    title: job.title, note: job.note, place: job.place, color: job.color,
    start: job.start ?? '', end: job.end ?? '', days: [job.day], repeat: 'none', span: 0,
  }
}

/** วันทั้งหมดที่จะบันทึก */
export function formDays(f: JobForm): readonly string[] {
  return f.repeat === 'none' || f.days.length === 0 ? f.days : repeatDays(f.days[0], f.repeat, f.span)
}

export function draftOf(f: JobForm, id?: string, scope?: 'one' | 'group'): AgendaDraft {
  const start = f.start === '' ? null : f.start
  return {
    ...(id ? { id, scope: scope ?? 'one' } : {}),
    title: f.title.trim(),
    start,
    end: start === null || f.end === '' ? null : f.end,
    note: f.note.trimEnd(),
    place: f.place.trim(),
    color: f.color,
  }
}

/** ค่าก่อนแก้ของฟอร์ม (AgendaDraft.was) */
export function wasOf(first: JobForm): AgendaWas {
  const d = draftOf(first)
  return { title: d.title, note: d.note, place: d.place, color: d.color, start_min: minutesOf(d.start), end_min: minutesOf(d.end), day: first.days[0] }
}

/** มีอะไรที่จะหายถ้าปิดฟอร์มไหม (งานใหม่ที่ยังไม่พิมพ์ข้อความ = ปิดได้เลย) */
export function isDirty(now: JobForm, first: JobForm, isNew: boolean): boolean {
  if (isNew && !now.title.trim() && !now.note.trim() && !now.place.trim()) return false
  return JSON.stringify([draftOf(now), formDays(now)]) !== JSON.stringify([draftOf(first), formDays(first)])
}

export type FormField = 'title' | 'start' | 'end' | 'days' | 'note' | 'place'

/** ตรวจก่อนส่ง (กติกาเดียวกับฐานข้อมูล) ; ผ่าน = null */
export function formError(f: JobForm): { field: FormField; text: string } | null {
  if (!f.title.trim()) return { field: 'title', text: 'ใส่ชื่องานก่อน' }
  if (f.title.trim().length > AGENDA_TITLE_MAX) return { field: 'title', text: `ชื่องานยาวเกิน ${AGENDA_TITLE_MAX} ตัวอักษร` }
  if (f.start !== '' && !isAgendaTime(f.start)) return { field: 'start', text: 'เวลาเริ่มไม่ถูกต้อง' }
  if (f.end !== '' && !isAgendaTime(f.end)) return { field: 'end', text: 'เวลาถึงไม่ถูกต้อง' }
  if (f.end !== '' && f.start === '') return { field: 'start', text: 'ใส่เวลาเริ่มก่อน' }
  if (f.end !== '' && f.end === f.start) return { field: 'end', text: 'เวลาเริ่มกับเวลาถึงต้องไม่เท่ากัน' }
  if (f.days.length === 0) return { field: 'days', text: 'เลือกอย่างน้อย 1 วัน' }
  if (f.days.length > AGENDA_DAYS_MAX) return { field: 'days', text: `เลือกได้ครั้งละไม่เกิน ${AGENDA_DAYS_MAX} วัน` }
  if (f.note.trimEnd().length > AGENDA_NOTE_MAX) return { field: 'note', text: `รายละเอียดยาวเกิน ${AGENDA_NOTE_MAX.toLocaleString('en-US')} ตัวอักษร` }
  if (f.place.trim().length > AGENDA_PLACE_MAX) return { field: 'place', text: `สถานที่ยาวเกิน ${AGENDA_PLACE_MAX} ตัวอักษร` }
  return null
}

export type ReqSlot = { key: string; req: string }

/** รหัสคำขอ: ส่งข้อมูลชุดเดิมซ้ำ (เน็ตหลุด) = รหัสเดิม ไม่เพิ่มซ้ำ ; แก้แล้วส่งใหม่ = รหัสใหม่ */
export function reqFor(prev: ReqSlot | null, draft: AgendaDraft, days: readonly string[], make: () => string): ReqSlot {
  const key = JSON.stringify([draft, days])
  return prev && prev.key === key ? prev : { key, req: make() }
}

// ---------------------------------------------------------------------------
// การแสดงผล
// ---------------------------------------------------------------------------

export function colorOf(n: number): (typeof AGENDA_COLORS)[number] {
  return AGENDA_COLORS[n] ?? AGENDA_COLORS[0]
}

/** สีเป็นตัวแปร CSS ให้ agenda.css ใช้ (--agd-soft / --agd-line / --agd-deep) */
export function colorVars(n: number): Record<string, string> {
  const c = colorOf(n)
  return { '--agd-soft': c.soft, '--agd-line': c.line, '--agd-deep': c.deep }
}

/** งานที่โชว์ในช่องวัน + จำนวนที่เหลือ */
export function cellView(jobs: readonly AgendaJob[], max: number): { shown: readonly AgendaJob[]; more: number } {
  const shown = jobs.slice(0, Math.max(0, max))
  return { shown, more: jobs.length - shown.length }
}

/** ช่องวันสูง h px โชว์แถบงานได้กี่อัน (1–3) — ขนาดตรงกับ agenda.css: ปกติหัวช่อง 41 แถบ 25 · ตารางกว้าง ≥ 1000px หัวช่อง 47 แถบ 30 */
export function chipsForHeight(h: number, big = false): number {
  return Math.min(3, Math.max(1, Math.floor(big ? (h - 47) / 30 : (h - 41) / 25)))
}

/** 'ชุด 5 วัน' ; งานเดี่ยว/เหลือวันเดียว = null */
export function groupLabel(j: Pick<AgendaJob, 'group' | 'group_size'>): string | null {
  return j.group !== null && j.group_size > 1 ? `ชุด ${j.group_size} วัน` : null
}

/** ผลค้นหาแยกตามวัน คงลำดับจากฐานข้อมูล (ใกล้จะถึงก่อน แล้วที่เพิ่งผ่าน) */
export function groupByDay(jobs: readonly AgendaJob[]): { day: string; jobs: AgendaJob[] }[] {
  const out: { day: string; jobs: AgendaJob[] }[] = []
  for (const j of jobs) {
    const g = out.find(x => x.day === j.day)
    if (g) g.jobs.push(j)
    else out.push({ day: j.day, jobs: [j] })
  }
  return out
}

// ---------------------------------------------------------------------------
// คลังงานในหน้า (เก็บรายวัน) — กันคำตอบเก่าที่มาช้าทับข้อมูลใหม่
// seq = ลำดับคำขอ/การแก้ในหน้า (เพิ่มทีละ 1) : คำตอบของคำขอเก่ากว่าสิ่งที่วันนั้นมีอยู่ = ทิ้งเฉพาะวันนั้น
// ---------------------------------------------------------------------------

export type AgendaStore = {
  /** วันที่โหลดครบแล้ว → งานของวัน (เรียงแล้ว) */
  jobs: ReadonlyMap<string, readonly AgendaJob[]>
  /** วัน → ลำดับล่าสุดที่เขียนวันนั้น */
  seq: ReadonlyMap<string, number>
  /** วัน → เวลา (ms) ที่ได้จากฐานข้อมูล ; 0 = ต้องโหลดใหม่ */
  at: ReadonlyMap<string, number>
}

export const EMPTY_STORE: AgendaStore = { jobs: new Map(), seq: new Map(), at: new Map() }

function without(jobs: Map<string, readonly AgendaJob[]>, seq: Map<string, number>, ids: ReadonlySet<string>, n: number): void {
  Array.from(jobs.entries()).forEach(([day, list]) => {
    const left = list.filter(j => !ids.has(j.id))
    if (left.length === list.length) return
    jobs.set(day, left)
    seq.set(day, Math.max(seq.get(day) ?? 0, n))
  })
}

/** ใส่ผลของ list ; retry = มีวันที่ยังไม่เคยโหลดแต่คำตอบนี้เก่าไปแล้ว → ต้องขอใหม่ */
export function applyList(
  s: AgendaStore, n: number, from: string, to: string, list: readonly AgendaJob[], at: number,
): { store: AgendaStore; retry: boolean } {
  const jobs = new Map(s.jobs)
  const seq = new Map(s.seq)
  const ats = new Map(s.at)
  const fresh = dayRange(from, to).filter(day => (seq.get(day) ?? 0) <= n)
  const freshSet = new Set(fresh)
  // งานที่เครื่องอื่นย้ายวันมา: เอาออกจากวันเก่านอกช่วงนี้ก่อน
  without(jobs, seq, new Set(list.filter(j => freshSet.has(j.day)).map(j => j.id)), n)
  fresh.forEach(day => {
    jobs.set(day, list.filter(j => j.day === day).sort(compareJobs))
    seq.set(day, n)
    ats.set(day, at)
  })
  return { store: { jobs, seq, at: ats }, retry: dayRange(from, to).some(day => !jobs.has(day)) }
}

/** ใส่งานที่เพิ่ม/แก้/กู้คืน (คำตอบของคำสั่ง) — ย้ายวันได้ ; วันที่ยังไม่โหลดจดแค่ลำดับ */
export function applyJobs(s: AgendaStore, n: number, list: readonly AgendaJob[]): AgendaStore {
  const jobs = new Map(s.jobs)
  const seq = new Map(s.seq)
  without(jobs, seq, new Set(list.map(j => j.id)), n)
  list.forEach(j => {
    seq.set(j.day, n)
    const day = jobs.get(j.day)
    if (day) jobs.set(j.day, [...day, j].sort(compareJobs))
  })
  return { ...s, jobs, seq }
}

export function removeJobs(s: AgendaStore, n: number, ids: readonly string[]): AgendaStore {
  const jobs = new Map(s.jobs)
  const seq = new Map(s.seq)
  without(jobs, seq, new Set(ids), n)
  return { ...s, jobs, seq }
}

/** งานที่เปิดแผ่นดูค้างไว้ ตามข้อมูลล่าสุด ; null = วันของงานโหลดใหม่แล้วไม่มีงานนี้ (b.oncloud เลื่อน/ยกเลิก) ; วันยังไม่ได้โหลด = ของที่เปิดไว้ */
export function liveJob(s: AgendaStore, job: AgendaJob): AgendaJob | null {
  for (const list of Array.from(s.jobs.values())) {
    const hit = list.find(j => j.id === job.id)
    if (hit) return hit
  }
  return s.jobs.has(job.day) ? null : job
}

/** ทุกวันต้องโหลดใหม่ (ข้อมูลเดิมยังโชว์ได้) — ใช้หลังเพิ่ม/ลบ เพราะ "ชุด N วัน" ของวันอื่นเปลี่ยนตาม */
export function markStale(s: AgendaStore): AgendaStore {
  return { ...s, at: new Map() }
}

/** เวลาที่เก่าสุดของช่วง ; มีวันที่ยังไม่โหลด/ต้องโหลดใหม่ = 0 */
export function rangeAge(s: AgendaStore, from: string, to: string): number {
  return dayRange(from, to).reduce((min, day) => Math.min(min, s.at.get(day) ?? 0), Infinity)
}

// ---------------------------------------------------------------------------
// ตารางที่ใช้ร่วมกัน: โหลดเดือนที่ดูอยู่ใหม่เบื้องหลัง ให้จอที่เปิดค้างเห็นงานที่อีกคนเพิ่งลง
// ---------------------------------------------------------------------------

export const POLL_MS = 60_000

/** มีชื่อคนลงงานในงานที่โหลดไว้ = ใช้ตารางร่วมกับคนอื่นอยู่ (ไม่ได้ใช้ร่วมกัน ฐานข้อมูลไม่ส่งชื่อมา) */
export function isShared(s: AgendaStore): boolean {
  return Array.from(s.jobs.values()).some(list => list.some(j => j.by !== null))
}

/** โหลดเบื้องหลังตอนนี้ได้ไหม: หน้าจอเปิดดูอยู่ · ไม่ได้เปิดแผ่นงานค้าง · ไม่มีคำสั่งอื่นกำลังวิ่ง · โหลดล่าสุดเกิน 1 นาที */
export function pollDue(o: { visible: boolean; sheetOpen: boolean; busy: boolean; lastMs: number; nowMs: number }): boolean {
  return o.visible && !o.sheetOpen && !o.busy && o.nowMs - o.lastMs >= POLL_MS
}
