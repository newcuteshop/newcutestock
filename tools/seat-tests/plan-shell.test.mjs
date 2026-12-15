// ===== แท็บ "วางแผนงาน" (UI ส่วนที่ 1) — โครงแท็บ / ตัวช่วยของสัญญากลาง / ข้อมูลบนจอ / สรุปแขก / ไฟล์หลักฐาน =====
// - แท็บ 'plan' อยู่ถัดจาก 'envelopes' ทั้งใน EventShell และหน้า page.tsx (?tab=plan เปิดได้)
// - ตัวช่วยวันที่/เงิน/% ของ contract.ts ตรงกับกติกาของ SQL (เดือนสั้นตัดเป็นวันสุดท้าย, ปัดครึ่งออกจากศูนย์, ไม่ปัดเงินเงียบๆ)
// - ตัวอ่าน JSON ไม่ throw กับข้อมูลเสีย ; รายการเริ่มต้นครบจำนวนและคีย์ไม่ซ้ำ
// - ไฟล์ของส่วนที่ 1 ไม่มีสีแบบ hex และไม่มี max-* / min-[..] ของ Tailwind (repo ใช้ไม่ได้)
// - usePlan: ใส่ผล RPC ลงข้อมูลบนจอ / แปลข้อผิดพลาด / แยก RPC อ่านอย่างเดียว
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด
import { createRequire, registerHooks } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import * as H from './lib/hook-harness.mjs'

installTsxHooks()

// usePlan ที่โหลดผ่าน ?harness: ตัวเรียก RPC ปลอม (คุมด้วย globalThis.__planRpc) + client ปลอม — ไม่แตะเน็ต
let fakePlanRpcInstalled = false
function installFakePlanRpc(repo) {
  if (fakePlanRpcInstalled) return
  fakePlanRpcInstalled = true
  const rpcUrl = pathToFileURL(path.join(repo, 'components/seating/rpc.ts')).href
  const FAKE_RPC = 'data:text/javascript,' + encodeURIComponent(
    `export * from ${JSON.stringify(rpcUrl)}\nexport function seatRpc(sb, fn, args) { return globalThis.__planRpc(fn, args) }`,
  )
  const FAKE_CLIENT = 'data:text/javascript,' + encodeURIComponent('export function createClient() { return {} }')
  registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL?.includes('usePlan.ts?harness')) {
        if (specifier === '@/components/seating/rpc') return { url: FAKE_RPC, format: 'module', shortCircuit: true }
        if (specifier === '@/lib/supabase/client') return { url: FAKE_CLIENT, format: 'module', shortCircuit: true }
      }
      return next(specifier, context)
    },
  })
}

/** ทุกไฟล์ของแท็บวางแผนงาน (ตรวจสี/ตัวแปร Tailwind) — ทั้ง 3 ส่วน + contract */
const PLAN_DIR = 'components/seating/plan'

function listFiles(repo, rel) {
  const abs = path.join(repo, rel)
  if (!fs.existsSync(abs)) return []
  if (fs.statSync(abs).isFile()) return [rel]
  const out = []
  for (const name of fs.readdirSync(abs)) out.push(...listFiles(repo, path.posix.join(rel, name)))
  return out.filter(f => /\.(ts|tsx)$/.test(f))
}

const VARIANT_RE = /(?:^|["'`\s])(?:max-(?:sm|md|lg|xl|2xl|w\d+|\[[^\]]+\])|min-\[[^\]]+\]):/
const HEX_RE = /(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z])/

function codeLines(src) {
  return src.split(/\r?\n/).filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l))
}

export default async function (t) {
  const C = await t.load('components/seating/plan/contract.ts')
  const R = await t.load('components/seating/rpc.ts')
  const U = await t.load('components/seating/plan/usePlan.ts')
  const S = await t.load('components/seating/plan/storage.ts')
  const G = await t.load('components/seating/plan/overview/guestSummary.ts')
  const O = await t.load('components/seating/plan/overview/OverviewPanel.tsx')

  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const h = React.createElement
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  // ---------------------------------------------------------------------------
  // แท็บ 'plan'
  // ---------------------------------------------------------------------------
  await t.test('EventShell: แท็บ plan อยู่ถัดจาก envelopes + มีแผงและชื่อแท็บ', async () => {
    const src = t.readText('components/seating/event/EventShell.tsx')
    const m = /SEAT_EVENT_TABS[^=]*=\s*\[([^\]]+)\]/.exec(src)
    t.ok(m, 'มี SEAT_EVENT_TABS')
    const list = m[1].match(/'([a-z]+)'/g).map(s => s.slice(1, -1))
    t.eq(list, ['layout', 'guests', 'onsite', 'envelopes', 'plan', 'print', 'summary'], 'ลำดับแท็บ')
    t.ok(/\|\s*'envelopes'\s*\|\s*'plan'\s*\|/.test(src), 'ชนิด SeatEventTab มี plan ต่อจาก envelopes')
    const iEnv = src.indexOf("key: 'envelopes'")
    const iPlan = src.indexOf("key: 'plan'")
    const iPrint = src.indexOf("key: 'print'")
    t.ok(iEnv > 0 && iPlan > iEnv && iPrint > iPlan, 'ปุ่มแท็บ plan อยู่ระหว่าง envelopes กับ print')
    t.ok(/label:\s*PLAN_TAB_LABEL/.test(src), 'ชื่อแท็บมาจาก PLAN_TAB_LABEL')
    t.ok(/plan:\s*PlanTab/.test(src), 'PANELS.plan = PlanTab')
    t.ok(/from '@\/components\/seating\/plan\/PlanTab'/.test(src), 'import PlanTab')
    t.eq(C.PLAN_TAB_LABEL, 'วางแผนงาน')
  })

  await t.test('page.tsx: ?tab=plan ใช้ได้ และรายการแท็บตรงกับ EventShell', async () => {
    const page = t.readText('app/(seating)/seating/events/[id]/page.tsx')
    const shell = t.readText('components/seating/event/EventShell.tsx')
    const pm = /const TABS[^=]*=\s*\[([^\]]+)\]/.exec(page)
    t.ok(pm, 'page.tsx มีรายการ TABS')
    const sm = /SEAT_EVENT_TABS[^=]*=\s*\[([^\]]+)\]/.exec(shell)
    const parse = s => s.match(/'([a-z]+)'/g).map(x => x.slice(1, -1))
    t.eq(parse(pm[1]), parse(sm[1]), 'สองรายการเหมือนกัน')
    t.ok(parse(pm[1]).includes('plan'), 'page.tsx รับ plan')
    t.ok(!/^\s*['"]use client['"]/.test(page), 'page.tsx ยังเป็นหน้า server')
  })

  await t.test('PlanTab: import แผงทุกส่วนตามที่อยู่ในสัญญา + ปุ่มนำเข้าปุ่มเดียว', async () => {
    const src = t.readText('components/seating/plan/PlanTab.tsx')
    for (const p of [
      './overview/OverviewPanel', './checklist/ChecklistPanel', './vendors/VendorsPanel', './budget/BudgetPanel',
      './timetable/TimetablePanel', './kit/KitPanel', './budget/CategoryManagerDialog', './budget/PlanHistoryDialog',
      './import/PlanImportDialog',
    ]) t.ok(src.includes(`from '${p}'`), `import ${p}`)
    t.eq((src.match(/นำเข้าจากชีต/g) ?? []).length >= 1, true)
    t.eq((src.match(/<PlanImportDialog\b/g) ?? []).length, 1, 'หน้าต่างนำเข้ามีที่เดียว')
    t.ok(/seat-plan-sub:/.test(src), 'จำส่วนย่อยต่องานใน sessionStorage')
    t.ok(/FIX33_MISSING_MSG/.test(src) && /PLAN_LOCKED_ARCHIVED_MSG/.test(src) && /PLAN_LOCKED_PURGED_MSG/.test(src), 'สถานะ missing / ล็อก')
    t.ok(/getDerivedStateFromError/.test(src), 'แต่ละส่วนมีตัวกันพัง')
  })

  await t.test('PlanTab: ชนิดที่เลือกให้ในหน้าต่างนำเข้า / จุดเตือนแท็บย่อย / ข้อความหลังนำเข้า', async () => {
    const P = await t.load('components/seating/plan/PlanTab.tsx')
    t.eq(P.importKindFor('overview', true), 'tasks')
    t.eq(P.importKindFor('checklist', true), 'tasks')
    t.eq(P.importKindFor('vendors', true), 'vendors')
    t.eq(P.importKindFor('budget', true), 'payments')
    t.eq(P.importKindFor('budget', false), 'tasks', 'ไม่มีสิทธิ์ยอดเงิน = ไม่เปิดนำเข้ารายการจ่าย')
    t.eq(P.importKindFor('timetable', true), 'timeline')
    t.eq(P.importKindFor('kit', true), 'kit')
    t.eq(P.planSubDots(null), {})
    t.eq(P.planSubDots({ summary: { tasks: { overdue: 2 }, money: null } }), { checklist: true, budget: false })
    t.eq(P.planSubDots({ summary: { tasks: { overdue: 0 }, money: { overdue_count: 1 } } }), { checklist: false, budget: true })
    t.eq(P.importDoneText({ created: 12, counts: { ok: 12, duplicate: 3, error: 0 }, already_imported: false }), 'นำเข้า 12 รายการ (ข้าม 3 รายการที่ซ้ำ)')
    t.ok(P.importDoneText({ created: 12, counts: { ok: 0, duplicate: 0, error: 0 }, already_imported: true }).includes('ไปแล้ว'))
  })

  // ---------------------------------------------------------------------------
  // ตัวช่วยของสัญญากลาง
  // ---------------------------------------------------------------------------
  await t.test('วันที่: planAddMonths ตัดเป็นวันสุดท้ายของเดือน + planPeriodDue / planPeriodForDue', async () => {
    t.eq(C.planAddMonths('2027-03-31', -1), '2027-02-28')
    t.eq(C.planAddMonths('2028-02-29', -12), '2027-02-28')
    t.eq(C.planAddMonths('2028-03-31', -1), '2028-02-29', 'ปีอธิกสุรทิน')
    t.eq(C.planAddMonths('2027-01-15', 13), '2028-02-15')
    t.eq(C.planAddMonths('bad', 1), '')
    t.eq(C.planPeriodDue('2027-03-31', 'm1'), '2027-02-28')
    t.eq(C.planPeriodDue('2028-02-29', 'm12'), '2027-02-28')
    t.eq(C.planPeriodDue('2027-06-01', 'w2'), '2027-05-18')
    t.eq(C.planPeriodDue('2027-06-01', 'day'), '2027-06-01')
    t.eq(C.planPeriodDue('2027-06-01', 'after'), '2027-06-15', 'หลังงาน = +14 วัน')
    t.eq(C.planPeriodForDue('2027-06-01', '2026-01-01'), 'm12')
    t.eq(C.planPeriodForDue('2027-06-01', '2027-05-20'), 'w1')
    t.eq(C.planPeriodForDue('2027-06-01', '2027-06-10'), 'after')
    t.eq(C.planPeriodForDue('2027-06-01', '2027-07-30'), 'after')
    t.eq(C.planPeriodForDue('x', '2027-01-01'), 'm1')
  })

  await t.test('นับถอยหลัง / ข้อความครบกำหนด', async () => {
    t.eq(C.planCountdown('2027-06-01', '2027-05-30'), { kind: 'before', days: 2, text: 'อีก 2 วัน' })
    t.eq(C.planCountdown('2027-06-01', '2027-06-01').kind, 'today')
    t.eq(C.planCountdown('2027-06-01', '2027-06-04'), { kind: 'after', days: 3, text: 'ผ่านมาแล้ว 3 วัน' })
    t.eq(C.planCountdown('', '2027-06-04').kind, 'unknown')
    t.eq(C.planDueText('2027-01-01', '2027-01-04'), 'เลยกำหนด 3 วัน')
    t.eq(C.planDueText('2027-01-04', '2027-01-04'), 'ครบกำหนดวันนี้')
    t.eq(C.planDueText('2027-01-14', '2027-01-04'), 'อีก 10 วัน')
    t.eq(C.planDueText(null, '2027-01-04'), 'ไม่ระบุวันครบกำหนด')
    t.eq(C.planTodayKey(new Date('2026-12-31T17:30:00Z')), '2027-01-01', 'เวลาไทย = UTC+7')
  })

  await t.test('เงิน: planMoney / planMoneyCsv ไม่ปัดเงียบๆ', async () => {
    t.eq(C.planMoney(1234.5), '฿1,234.50')
    t.eq(C.planMoney(1000), '฿1,000')
    t.eq(C.planMoney(-1000), '-฿1,000')
    t.eq(C.planMoney(0), '฿0')
    t.eq(C.planMoney(null), '—')
    t.eq(C.planMoney(1.005), '฿1.005', 'ทศนิยม 3 ตำแหน่งแสดงตามจริง')
    t.eq(C.planMoney(0.1 + 0.2), '฿0.30', 'ค่าคลาดเล็กน้อยของทศนิยมไม่ทำให้เพี้ยน')
    t.eq(C.planMoneyCsv(1234.5), '1234.50')
    t.eq(C.planMoneyCsv(-500), '-500.00')
    t.eq(C.planMoneyCsv(null), '')
    t.eq(C.planMoneyCsv(1.005), '1.005')
  })

  await t.test('% และงบรายหมวด (ปัดครึ่งออกจากศูนย์แบบ Postgres)', async () => {
    t.eq(C.planPercent(1, 3), 33)
    t.eq(C.planPercent(2, 3), 66, 'ปัดลงเสมอ')
    t.eq(C.planPercent(0, 0), null)
    t.eq(C.planCategoryBudget('percent', 12.5, null, 300000), 37500)
    t.eq(C.planCategoryBudget('percent', 33.33, null, 100000.01), 33330)
    t.eq(C.planCategoryBudget('percent', 0.5, null, 1), 0.01, '0.005 → 0.01')
    t.eq(C.planCategoryBudget('percent', 12.5, null, null), null, 'ยังไม่ตั้งงบรวม')
    t.eq(C.planCategoryBudget('amount', null, 5000.5, null), 5000.5)
    t.eq(C.planCategoryBudget('none', 10, 10, 100), null)
  })

  await t.test('planNorm / planTimeKey / planSafeUrl', async () => {
    t.eq(C.planNorm('  ร้าน  ดอกไม้ สมมุติ  '), 'ร้าน ดอกไม้ สมมุติ')
    t.eq(C.planNorm('ABC'), 'abc')
    t.eq(C.planNorm(5), '')
    t.eq(C.planTimeKey('9:05'), '09:05')
    t.eq(C.planTimeKey('18.30 น.'), '18:30')
    t.eq(C.planTimeKey('24:00'), null)
    t.eq(C.planTimeKey('ช่วงเช้า'), null)
    t.eq(C.planSafeUrl('javascript:alert(1)'), null)
    t.eq(C.planSafeUrl(' https://example.com/x '), 'https://example.com/x')
  })

  await t.test('ตัวอ่าน JSON ไม่ throw + ครบ 16 RPC', async () => {
    t.eq(Object.keys(C.PLAN_PARSERS).sort(), C.PLAN_RPC_NAMES.slice().sort())
    t.eq(C.PLAN_RPC_NAMES.length, 16)
    const junk = [null, undefined, 0, 1, 'x', '', [], {}, { row: 'x' }, { rows: 5 }, { summary: [] }, [1, 2], { book: null, summary: {} }]
    for (const name of C.PLAN_RPC_NAMES) {
      for (const v of junk) {
        let threw = null
        let out
        try { out = C.PLAN_PARSERS[name](v) } catch (e) { threw = e }
        t.eq(threw, null, `${name} ไม่ throw`)
        if (name !== 'wplan_history') t.eq(out, null, `${name}(${JSON.stringify(v)}) = null`)
      }
    }
  })

  await t.test('รายการเริ่มต้น: จำนวน / คีย์ไม่ซ้ำ / อ้างหมวด-ช่วง-กลุ่มที่มีจริง / ไม่มีงบตั้งต้น', async () => {
    t.eq(C.PLAN_DEFAULT_CATEGORIES.length, 12)
    t.eq(C.PLAN_DEFAULT_TASKS.length, 45)
    t.eq(C.PLAN_DEFAULT_KIT.length, 29)
    t.eq(C.PLAN_DEFAULT_TIMELINE.length, 11)
    const uniq = a => new Set(a).size === a.length
    t.ok(uniq(C.PLAN_DEFAULT_CATEGORIES.map(x => x.key)), 'คีย์หมวดไม่ซ้ำ')
    t.ok(uniq(C.PLAN_DEFAULT_CATEGORIES.map(x => C.planNorm(x.name))), 'ชื่อหมวดไม่ซ้ำ')
    t.ok(uniq(C.PLAN_DEFAULT_TASKS.map(x => x.key)), 'คีย์งานไม่ซ้ำ')
    t.ok(uniq(C.PLAN_DEFAULT_KIT.map(x => x.key)), 'คีย์ของไม่ซ้ำ')
    t.ok(uniq(C.PLAN_DEFAULT_TIMELINE.map(x => x.key)), 'คีย์ลำดับงานไม่ซ้ำ')
    const catKeys = new Set(C.PLAN_DEFAULT_CATEGORIES.map(x => x.key))
    for (const x of C.PLAN_DEFAULT_TASKS) {
      t.ok(x.category === null || catKeys.has(x.category), `งาน ${x.key} อ้างหมวดที่มีจริง`)
      t.ok(C.PLAN_PERIOD_KEYS.includes(x.period), `งาน ${x.key} ช่วงเวลาถูก`)
    }
    for (const x of C.PLAN_DEFAULT_KIT) t.ok(C.PLAN_KIT_GROUPS.includes(x.grp), `ของ ${x.key} กลุ่มถูก`)
    for (const x of C.PLAN_DEFAULT_TIMELINE) t.eq(C.planTimeKey(x.time), x.time, `เวลา ${x.key}`)
    const rows = C.planDefaultCategoryRows()
    t.eq(rows.length, 12)
    t.ok(rows.every(r => !('budget' in r) && !('percent' in r) && !('amount' in r)), 'หมวดเริ่มต้นไม่มีงบ')
  })

  // ---------------------------------------------------------------------------
  // สี / ตัวแปร Tailwind ทุกไฟล์ใน components/seating/plan/**
  // ---------------------------------------------------------------------------
  await t.test('ทุกไฟล์ของแท็บวางแผนงาน: ไม่มีสี hex และไม่มี max-* / min-[..] ของ Tailwind', async () => {
    const files = listFiles(t.repo, PLAN_DIR)
    for (const sub of ['overview', 'budget', 'vendors', 'checklist', 'timetable', 'kit', 'import']) {
      t.ok(files.some(f => f.startsWith(`${PLAN_DIR}/${sub}/`)), `ตรวจโฟลเดอร์ ${sub}`)
    }
    t.ok(files.length >= 35, `พบไฟล์ ${files.length} ไฟล์`)
    for (const f of files) {
      const lines = codeLines(t.readText(f))
      const v = lines.find(l => VARIANT_RE.test(l))
      t.eq(v ?? null, null, `${f}: ตัวแปร Tailwind ที่ใช้ไม่ได้`)
      const hx = lines.find(l => HEX_RE.test(l))
      t.eq(hx ?? null, null, `${f}: สี hex`)
    }
  })

  await t.test('ทุกไฟล์ของแท็บวางแผนงาน: จุดกดบนมือถือสูงอย่างน้อย 44px (ไม่มี min-h-[..] ต่ำกว่า 44px ที่ไม่มีขนาดจอกำกับ) ; ลิงก์โทรออกสูง 44px', async () => {
    const files = listFiles(t.repo, PLAN_DIR)
    for (const f of files) {
      const lines = codeLines(t.readText(f))
      // min-h-[NNpx] ที่ไม่มี prefix ขนาดจอ (sm:/md:/lg:…) = ค่าบนมือถือ
      const small = lines.find(l => Array.from(l.matchAll(/(^|[\s"'`])min-h-\[(\d+)px\]/g)).some(m => Number(m[2]) < 44))
      t.eq(small ?? null, null, `${f}: จุดกดเตี้ยกว่า 44px บนมือถือ`)
      lines.forEach(l => {
        if (/<a\b[^>]*href=\{tel/.test(l)) t.ok(/(^|\s|")min-h-\[44px\]/.test(l), `${f}: ลิงก์ tel: ต้องมี min-h-[44px] — ${l.trim()}`)
      })
    }
  })

  // ---------------------------------------------------------------------------
  // rpc.ts
  // ---------------------------------------------------------------------------
  await t.test('rpc.ts: planErrorText / planMissing / planHint', async () => {
    t.eq(R.planErrorText({ code: 'PGRST202', message: 'Could not find the function public.wplan_get' }), C.FIX33_MISSING_MSG)
    t.eq(R.planErrorText({ code: '42883', message: 'function wplan_get(uuid) does not exist' }), C.FIX33_MISSING_MSG)
    t.eq(R.planMissing({ code: 'PGRST205', message: 'x' }), true)
    t.eq(R.planMissing({ code: 'P0001', message: 'ไม่พบรายการนี้' }), false)
    t.eq(R.planErrorText({ code: 'P0001', message: 'มีหมวดชื่อนี้แล้ว', hint: 'duplicate_name' }), 'มีหมวดชื่อนี้แล้ว')
    t.eq(R.planHint({ code: 'P0001', message: 'x', hint: ' version_conflict ' }), 'version_conflict')
    t.eq(R.planHint({ code: 'P0001', message: 'x', hint: '' }), null)
    t.eq(R.planHint(null), null)
    t.eq(R.planErrorText({ code: 'XX000', message: 'internal error' }), R.PLAN_GENERIC_ERROR_MSG, 'ข้อความอังกฤษดิบ → ข้อความไทยกลาง')
    t.eq(R.planErrorText({ code: '23505', message: 'duplicate key value violates unique constraint' }), R.PLAN_DUPLICATE_MSG, 'ไม่ใช้ข้อความ SKU ของหน้าสต๊อก')
    t.ok(/[฀-๿]/.test(R.planErrorText(new Error('Failed to fetch'))), 'เน็ตหลุด = ข้อความไทย')
    t.eq(R.planErrorText({ code: '42501', message: 'ไม่มีสิทธิ์ดูยอดเงินของงานนี้', hint: 'no_money' }), 'ไม่มีสิทธิ์ดูยอดเงินของงานนี้')
  })

  // ---------------------------------------------------------------------------
  // usePlan (ฟังก์ชันล้วน)
  // ---------------------------------------------------------------------------
  const sum = (o = {}) => ({
    today: '2027-01-10',
    tasks: { total: 0, todo: 0, doing: 0, done: 0, skip: 0, countable: 0, overdue: 0, percent: null, by_period: [] },
    vendors: { total: 0, by_status: { contacted: 0, meeting: 0, quote: 0, booked: 0, declined: 0 }, by_category: [] },
    money: null,
    ...o,
  })
  const cat = (id, o = {}) => ({ id, name: `หมวดทดสอบ ${id}`, sort: 10, hidden: false, seed_key: null, budget_mode: 'none', budget_percent: null, budget_amount: null, updated_at: '2027-01-01T00:00:00Z', ...o })
  const pay = (id, o = {}) => ({
    id, title: `รายการทดสอบ ${id}`, vendor_id: null, vendor_name: null, category_id: null, amount: 1000, due_date: null, paid: false,
    paid_date: null, paid_method: null, note: null, slip_path: null, receipt_path: null, state: 'nodue', days: null, cancelled: false,
    cancelled_at: null, cancelled_by_name: null, cancel_reason: null, created_at: `2027-01-01T00:00:0${id.length}Z`, created_by_name: null,
    updated_at: '2027-01-01T00:00:00Z', updated_by_name: null, ...o,
  })
  const vendor = (id, o = {}) => ({
    id, name: `ร้านสมมุติ ${id}`, contact_name: null, category_id: null, status: 'contacted', address: null, phone: null, website: null,
    line_id: null, capacity: null, price: null, note: null, sort: 10, payments_count: null, updated_at: '2027-01-01T00:00:00Z', updated_by_name: null, ...o,
  })
  const bundle = (o = {}) => ({
    event_id: 'e1',
    access: { view: 'manager', can_money: true, can_edit: true, is_manager: true, locked: false, lock_reason: null },
    book: { quota_groom: null, quota_bride: null, quota_both: null, settings_at: null, settings_by_name: null, budget_total: null, budget_at: null, budget_by_name: null },
    categories: [], tasks: [], vendors: [], payments: [], timeline: [], kit: [], summary: sum(), today: '2027-01-10', server_now: '2027-01-10T03:00:00Z',
    ...o,
  })

  await t.test('applyPlanResult: เพิ่ม/แก้แถว + summary ใหม่ + เรียงลำดับ', async () => {
    const d0 = bundle({ categories: [cat('a', { sort: 10 }), cat('b', { sort: 20 })] })
    const s2 = sum({ today: '2027-01-11' })
    const d1 = U.applyPlanResult(d0, 'wplan_save_category', { row: cat('c', { sort: 5 }), already_saved: false, summary: s2 })
    t.eq(d1.categories.map(c => c.id), ['c', 'a', 'b'], 'แถวใหม่เข้าตามลำดับ sort')
    t.eq(d1.summary.today, '2027-01-11')
    t.eq(d1.today, '2027-01-11')
    t.eq(d0.categories.length, 2, 'ไม่แก้ของเดิม')
    const d2 = U.applyPlanResult(d1, 'wplan_save_category', { row: cat('a', { name: 'เปลี่ยนชื่อ', sort: 10 }), already_saved: false, summary: s2 })
    t.eq(d2.categories.find(c => c.id === 'a').name, 'เปลี่ยนชื่อ')
    t.eq(d2.categories.length, 3)
    const d3 = U.applyPlanResult(d2, 'wplan_delete', { kind: 'category', id: 'b', summary: s2 })
    t.eq(d3.categories.map(c => c.id), ['c', 'a'])
    const d4 = U.applyPlanResult(d3, 'wplan_reorder', { kind: 'category', rows: [{ id: 'a', sort: 1, updated_at: '2027-01-02T00:00:00Z' }, { id: 'c', sort: 2, updated_at: '2027-01-02T00:00:00Z' }] })
    t.eq(d4.categories.map(c => c.id), ['a', 'c'])
    t.eq(d4.categories[0].updated_at, '2027-01-02T00:00:00Z')
  })

  await t.test('applyPlanResult: รายการจ่าย / ชื่อเวนเดอร์ / นำเข้า / ประวัติ', async () => {
    const d0 = bundle({ vendors: [vendor('v1')], payments: [pay('p1', { vendor_id: 'v1', vendor_name: 'ร้านสมมุติ v1' })] })
    const s2 = sum({ today: '2027-01-12' })
    const d1 = U.applyPlanResult(d0, 'wplan_save_vendor', { row: vendor('v1', { name: 'ร้านสมมุติใหม่' }), already_saved: false, summary: s2 })
    t.eq(d1.payments[0].vendor_name, 'ร้านสมมุติใหม่', 'รายการจ่ายแสดงชื่อเวนเดอร์ใหม่')
    const d2 = U.applyPlanResult(d1, 'wplan_set_payment_cancelled', { row: pay('p1', { cancelled: true, state: 'cancelled' }), already_saved: false, summary: s2 })
    t.eq(d2.payments.length, 1, 'ยกเลิก = เก็บไว้ ไม่ลบ')
    t.eq(d2.payments[0].state, 'cancelled')
    t.eq(U.applyPlanResult(d2, 'wplan_history', { rows: [], more: false }), d2, 'ประวัติไม่เปลี่ยนข้อมูล')
    t.eq(U.applyPlanResult(d2, 'wplan_import', { dry_run: true, summary: null }), d2, 'ตรวจนำเข้าไม่เปลี่ยนข้อมูล')
    const d3 = U.applyPlanResult(d2, 'wplan_import', { dry_run: false, summary: sum({ today: '2027-01-13' }) })
    t.eq(d3.summary.today, '2027-01-13', 'นำเข้าจริง = summary ใหม่')
  })

  await t.test('บันทึกซ้อนกัน: createPlanWriteTracker + applyPlanResult(useSummary=false) ไม่ใส่ summary ที่อาจเก่า', async () => {
    const w = U.createPlanWriteTracker()
    // ทีละรายการ = ใส่ summary ตามปกติ ไม่โหลดใหม่
    w.start()
    t.eq(w.finish(), { summary: true, reload: false }, 'บันทึกเดี่ยว')
    // A เริ่ม → B เริ่มก่อน A ได้คำตอบ (ซ้อน) → ทั้งคู่ไม่ใส่ summary ; ครบแล้วโหลดใหม่ครั้งเดียว
    w.start()
    w.start()
    t.eq(w.inFlight(), 2)
    t.eq(w.finish(), { summary: false, reload: false }, 'ตัวแรกที่จบ (อีกตัวยังวิ่ง)')
    w.start() // C เริ่มระหว่างที่ B ยังวิ่ง = ช่วงซ้อนเดียวกัน
    t.eq(w.finish(), { summary: false, reload: false })
    t.eq(w.finish(), { summary: false, reload: true }, 'ตัวสุดท้ายของช่วงซ้อน = โหลดใหม่ 1 ครั้ง')
    t.eq(w.inFlight(), 0)
    // ช่วงใหม่หลังจากนั้นกลับเป็นปกติ
    w.start()
    t.eq(w.finish(), { summary: true, reload: false }, 'หลังช่วงซ้อนจบ บันทึกเดี่ยวใส่ summary ได้อีก')
    t.eq(w.finish(), { summary: true, reload: false }, 'finish เกินไม่ติดลบ')
    t.eq(w.inFlight(), 0)

    const task = (id, o = {}) => ({
      id, period: 'm1', title: `งานทดสอบ ${id}`, category_id: null, owner: 'both', owner_other: null, due_date: null,
      due: '2027-05-01', overdue: false, status: 'todo', note: null, sort: 10, seed_key: null, done_at: null,
      updated_at: '2027-01-01T00:00:00Z', updated_by_name: null, ...o,
    })
    const newer = sum({ tasks: { ...sum().tasks, total: 2, done: 2 } })
    const d0 = bundle({ tasks: [task('a', { status: 'done' }), task('b')], summary: newer })
    const stale = sum({ today: '2027-01-11', tasks: { ...sum().tasks, total: 2, done: 1 } })
    const d1 = U.applyPlanResult(d0, 'wplan_save_task', { row: task('b', { status: 'done' }), already_saved: false, summary: stale }, false)
    t.eq(d1.tasks.find(x => x.id === 'b').status, 'done', 'แถวยังใส่')
    t.eq(d1.summary, newer, 'summary เดิมคงอยู่ (ไม่ถอยไปค่าที่คำนวณก่อนอีกรายการบันทึก)')
    t.eq(d1.today, d0.today)
    const d2 = U.applyPlanResult(d0, 'wplan_save_task', { row: task('b', { status: 'done' }), already_saved: false, summary: stale })
    t.eq(d2.summary, stale, 'ค่าเริ่มต้น = ใส่ summary ตามปกติ')
    for (const fn of ['wplan_save_vendor', 'wplan_save_payment', 'wplan_delete', 'wplan_save_budget']) {
      const r = fn === 'wplan_delete' ? { kind: 'task', id: 'a', summary: stale }
        : fn === 'wplan_save_budget' ? { book: d0.book, summary: stale }
        : fn === 'wplan_save_vendor' ? { row: vendor('v9'), already_saved: false, summary: stale }
        : { row: pay('p9'), already_saved: false, summary: stale }
      t.eq(U.applyPlanResult(d0, fn, r, false).summary, newer, `${fn}: ไม่ใส่ summary เมื่อซ้อน`)
    }
  })

  await t.test('planIsRead / planFailure', async () => {
    t.eq(U.planIsRead('wplan_get', {}), true)
    t.eq(U.planIsRead('wplan_history', {}), true)
    t.eq(U.planIsRead('wplan_import', { p: { dry_run: true } }), true)
    t.eq(U.planIsRead('wplan_import', { p: { dry_run: false } }), false)
    t.eq(U.planIsRead('wplan_save_payment', {}), false)
    const miss = U.planFailure({ code: 'PGRST202', message: 'Could not find the function' }, true, false)
    t.eq(miss.missing, true)
    t.eq(miss.error, C.FIX33_MISSING_MSG)
    const conflict = U.planFailure({ code: 'P0001', message: 'รายการนี้ถูกแก้ไขจากเครื่องอื่น กรุณาโหลดใหม่', hint: 'version_conflict' }, true, false)
    t.eq(conflict.conflict, true)
    t.eq(conflict.hint, 'version_conflict')
    const stale = U.planFailure({ code: 'P0001', message: 'ลำดับเปลี่ยนไปแล้ว', hint: 'stale_list' }, true, false)
    t.eq(stale.conflict, true)
    const net = U.planFailure(new Error('timeout'), false, false)
    t.eq(net.answered, false)
    t.eq(net.conflict, false)
    t.ok(/[฀-๿]/.test(net.error), 'เน็ตหลุดตอนบันทึก = ข้อความไทย (ไม่แน่ใจว่าบันทึกหรือยัง)')
    t.eq(U.planFailure(new Error('timeout'), false, true).error, U.PLAN_NET_MSG, 'เน็ตหลุดตอนอ่าน')
    const plain = U.planFailure({ code: 'P0001', message: 'ยอดเงินต้องมากกว่า 0' }, true, false)
    t.eq(plain.error, 'ยอดเงินต้องมากกว่า 0')
    t.eq(plain.conflict, false)
  })

  await t.test('planShouldReload: ทุกส่วนของแท็บโหลดใหม่ตามกติกาเดียวกัน (รวม not_found — แถวถูกลบจากเครื่องอื่น)', async () => {
    const fail = (err, answered = true) => U.planFailure(err, answered, false)
    const gone = fail({ code: 'P0001', message: 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)', hint: 'not_found' })
    t.eq(gone.conflict, false, 'not_found ไม่ใช่ conflict (ป็อปอัปยังแก้ต่อได้ เช่นเลือกหมวดใหม่)')
    t.eq(U.planShouldReload(gone, false, 'P0001'), true, 'บันทึกแล้วเจอ not_found → โหลดใหม่')
    t.eq(U.planShouldReload(gone, true, 'P0001'), false, 'อ่านอย่างเดียว → ไม่โหลดใหม่')
    t.eq(U.planShouldReload(fail({ code: 'P0001', message: 'ถูกแก้ไขจากเครื่องอื่น', hint: 'version_conflict' }), false, 'P0001'), true, 'version_conflict')
    t.eq(U.planShouldReload(fail({ code: 'P0001', message: 'ลำดับเปลี่ยน', hint: 'stale_list' }), false, 'P0001'), true, 'stale_list')
    t.eq(U.planShouldReload(fail({ code: '42501', message: C.PLAN_NO_MONEY_MSG, hint: 'no_money' }), false, '42501'), true, 'no_money')
    t.eq(U.planShouldReload(fail({ code: '42501', message: 'ไม่มีสิทธิ์' }), false, '42501'), true, 'ถูกถอนสิทธิ์')
    t.eq(U.planShouldReload(fail(new Error('timeout'), false), false, ''), true, 'ไม่รู้ผล (เน็ตหลุดระหว่างบันทึก)')
    t.eq(U.planShouldReload(fail({ code: 'P0001', message: 'ยอดเงินต้องมากกว่า 0', hint: 'invalid' }), false, 'P0001'), false, 'กรอกผิด → ไม่โหลดใหม่ (ไม่ล้างที่กรอกไว้)')
    t.eq(U.planShouldReload(fail({ code: 'P0001', message: 'ชื่อซ้ำ', hint: 'duplicate' }), false, 'P0001'), false, 'ชื่อซ้ำ → ไม่โหลดใหม่')
    const miss = fail({ code: 'PGRST202', message: 'Could not find the function' })
    t.eq(U.planShouldReload(miss, false, 'PGRST202'), false, 'ยังไม่รัน fix-33 → หน้าประกาศ ไม่โหลดวน')
    const src = t.readText('components/seating/plan/usePlan.ts')
    t.ok(/else if \(planShouldReload\(f, read, errCode\(res\.error\)\)( \|\| done\.reload)?\)/.test(src), 'runner ใช้ planShouldReload')
    const others = listFiles(t.repo, 'components/seating/plan').filter(f => f !== 'components/seating/plan/usePlan.ts')
    t.eq(others.filter(f => /PLAN_HINT\.notFound/.test(t.readText(f))), [], 'ส่วนย่อยไม่สั่งโหลดใหม่เองเมื่อ not_found (ไม่โหลดซ้ำ 2 รอบ)')
  })

  // ---------------------------------------------------------------------------
  // ไฟล์หลักฐาน
  // ---------------------------------------------------------------------------
  await t.test('storage: ชนิดไฟล์ / path / อายุลิงก์', async () => {
    t.eq(S.planProofTypeOk({ type: 'image/jpeg', name: 'a.jpg' }), true)
    t.eq(S.planProofTypeOk({ type: 'image/heic', name: 'a.heic' }), false)
    t.eq(S.planProofTypeOk({ type: 'application/pdf', name: 'a.jpg' }), false, 'ดูชนิดไฟล์ก่อนนามสกุล')
    t.eq(S.planProofTypeOk({ type: '', name: 'slip.PNG' }), true, 'ไม่มีชนิด → ดูนามสกุล')
    t.eq(S.planProofTypeOk({ type: '', name: 'slip.gif' }), false)
    const eid = '0b6c5a4e-1111-4222-8333-944455556666'
    t.eq(S.isPlanProofPath(`${eid}/abc.jpg`, eid), true)
    t.eq(S.isPlanProofPath(`${eid}/abc.jpg`, eid.toUpperCase()), true)
    t.eq(S.isPlanProofPath(`${eid}/abc.jpg`, '0b6c5a4e-1111-4222-8333-944455556667'), false, 'คนละงาน')
    t.eq(S.isPlanProofPath(`${eid}/../x.jpg`), false)
    t.eq(S.isPlanProofPath(`${eid}/abc.pdf`), false)
    t.eq(S.isPlanProofPath(null), false)
    const now = 1_000_000_000
    t.eq(S.isFreshPlanProof({ url: 'https://x', at: now - 60_000 }, now), true)
    t.eq(S.isFreshPlanProof({ url: 'https://x', at: now - 9 * 60_000 }, now), false, 'เกิน 8 นาที = ขอใหม่')
    t.eq(S.isFreshPlanProof({ url: null, at: now }, now), false)
    t.eq(S.isFreshPlanProof(undefined, now), false)
    t.eq(S.PLAN_FILE_ACCEPT, 'image/jpeg,image/png,image/webp')
  })

  // ---------------------------------------------------------------------------
  // สรุปแขก
  // ---------------------------------------------------------------------------
  let n = 0
  const party = (o = {}) => ({
    id: `g${++n}`, side: 'groom', note: null, needs_review: false, rsvp: 'pending', adults: 1, kids: 0, rsvp_adults: null, rsvp_kids: null,
    arrived_adults: null, arrived_kids: null, no_pork: false, vegetarian: false, table_id: null, ...o,
  })
  const guests = [
    party({ side: 'groom', adults: 2, rsvp: 'yes', rsvp_adults: 3, rsvp_kids: 1, note: 'ความสำคัญ A' }), // 4 คน (ตอบรับ)
    party({ side: 'groom', adults: 2, rsvp: 'no', note: 'ความสำคัญ B' }), // 2
    party({ side: 'bride', adults: 5, kids: 1 }), // 6
    party({ side: 'bride', adults: 1, needs_review: true }), // รอตรวจ ไม่นับ
    party({ side: 'both', adults: 1, needs_review: true, arrived_adults: 2 }), // รอตรวจแต่มาแล้ว = นับ 2
    party({ side: 'both', adults: 3, note: 'ความสำคัญ E · โต๊ะในไฟล์ A1' }), // 3, อักษรนอก A–D
  ]

  await t.test('planGuestSummary: ฝ่าย / โควตา / ความสำคัญ / รอตรวจ', async () => {
    const s = G.planGuestSummary(guests, { quota_groom: 5, quota_bride: 10, quota_both: null })
    const by = Object.fromEntries(s.sides.map(r => [r.side, r]))
    t.eq(by.groom.people, 6)
    t.eq(by.groom.parties, 2)
    t.eq(by.groom.yes, 4)
    t.eq(by.groom.no, 2)
    t.eq(by.groom.quota, 5)
    t.eq(by.groom.over, 1, 'เจ้าบ่าวเกินโควตา 1')
    t.eq(by.bride.people, 6)
    t.eq(by.bride.over, -4)
    t.eq(by.both.people, 5)
    t.eq(by.both.quota, null)
    t.eq(by.both.over, null)
    t.eq(s.total.people, 17)
    t.eq(s.total.parties, 5)
    t.eq(s.total.quota, 15, 'โควตารวม = ฝ่ายที่ตั้ง')
    t.eq(s.total.over, -3, 'คนของฝ่ายที่ตั้งโควตา (12) − 15')
    t.eq(s.review, 2)
    t.eq(s.priority.map(p => p.letter), ['A', 'B', 'C', 'D', 'E', null])
    const pr = Object.fromEntries(s.priority.map(p => [p.letter ?? '-', p]))
    t.eq(pr.A, { letter: 'A', parties: 1, people: 4 })
    t.eq(pr.B.people, 2)
    t.eq(pr.C.parties, 0)
    t.eq(pr.E.people, 3)
    t.eq(pr['-'].parties, 2, 'ไม่ระบุ = 2 กลุ่มที่นับ (ไม่รวมรอตรวจที่ยังไม่มา)')
    t.eq(pr['-'].people, 8)
    const none = G.planGuestSummary([], null)
    t.eq(none.total.quota, null)
    t.eq(none.total.people, 0)
  })

  // ---------------------------------------------------------------------------
  // ภาพรวม
  // ---------------------------------------------------------------------------
  await t.test('ภาพรวม: nextTasks / quotaPatch', async () => {
    const task = (id, o = {}) => ({ id, period: 'm1', title: `งานทดสอบ ${id}`, category_id: null, owner: 'both', owner_other: null, due_date: null, due: '2027-05-01', overdue: false, status: 'todo', note: null, sort: 10, seed_key: null, done_at: null, updated_at: 'x', updated_by_name: null, ...o })
    const list = [task('a', { due: '2027-05-03' }), task('b', { due: '2027-05-01', status: 'done' }), task('c', { due: '2027-05-02', status: 'doing' }), task('d', { due: '2027-05-02', sort: 5 }), task('e', { status: 'skip' })]
    t.eq(O.nextTasks(list).map(x => x.id), ['d', 'c', 'a'])
    t.eq(O.nextTasks(list, 1).map(x => x.id), ['d'])
    const book = { quota_groom: 100, quota_bride: null, quota_both: null, settings_at: '2027-01-01T00:00:00Z' }
    t.eq(O.quotaPatch({ groom: '100', bride: '', both: '' }, book), { patch: null }, 'ไม่เปลี่ยน')
    t.eq(O.quotaPatch({ groom: '120', bride: '๘๐', both: '' }, book), { patch: { settings_at: '2027-01-01T00:00:00Z', quota_groom: 120, quota_bride: 80 } })
    t.eq(O.quotaPatch({ groom: '', bride: '', both: '' }, book), { patch: { settings_at: '2027-01-01T00:00:00Z', quota_groom: null } }, 'ล้างโควตา = null')
    t.ok('error' in O.quotaPatch({ groom: '1.5', bride: '', both: '' }, book), 'ต้องเป็นจำนวนเต็ม')
    t.ok('error' in O.quotaPatch({ groom: '100001', bride: '', both: '' }, book), 'เกินเพดาน')
  })

  await t.test('ภาพรวม (เรนเดอร์): ยอดเงินมาจาก summary ตรงๆ / ไม่มีสิทธิ์ = ไม่มีตัวเลขเงิน', async () => {
    const money = {
      budget_total: 500000, budgeted: 300000, unallocated: 200000, percent_total: 0,
      total: { budget: 300000, actual: 123456.5, diff: -176543.5, paid: 100000, unpaid: 23456.5, overdue: 3456.5 },
      remaining: 376543.5, unpaid_count: 3, overdue_count: 1, cancelled_count: 1, by_category: [],
      alerts: [{ payment_id: 'p1', title: 'มัดจำทดสอบ', vendor_name: 'ร้านสมมุติ ก', category_id: null, amount: 3456.5, due_date: '2027-01-05', state: 'overdue', days: -5 }],
      alerts_total: 3, envelope: { count: 12, sum: 150000, net: 26543.5 },
    }
    const data = bundle({ summary: sum({ money }), book: { ...bundle().book, budget_total: 500000, quota_groom: 5 } })
    const event = { id: 'e1', name1: 'ทดสอบ ก', name2: 'ทดสอบ ข', event_date: '2027-06-01', archived: false, purged_at: null, status: 'active', schedule: [] }
    const props = {
      event, data, locked: false, run: async () => ({ ok: false, error: 'x' }), reload: async () => {}, notify: () => {},
      openCategories: () => {}, openImport: () => {}, openHistory: () => {}, parties: guests, onGo: () => {},
    }
    const out = text(renderToStaticMarkup(h(O.default, props)))
    for (const s of ['฿500,000', '฿123,456.50', '฿100,000', '฿23,456.50', '฿3,456.50', '฿376,543.50', '฿150,000', '฿26,543.50', 'เลยกำหนด 5 วัน', 'ดูทั้งหมด (3)', '12 ซอง', 'อีก 142 วัน']) {
      t.ok(out.includes(s), `แสดง ${s}`)
    }
    t.ok(out.includes('เกิน 1'), 'แขกเจ้าบ่าวเกินโควตา')
    const noMoney = bundle({ access: { ...bundle().access, can_money: false, view: 'own' } })
    const out2 = text(renderToStaticMarkup(h(O.default, { ...props, data: noMoney })))
    t.ok(out2.includes(C.PLAN_NO_MONEY_MSG), 'ข้อความไม่มีสิทธิ์')
    t.ok(!/฿/.test(out2), 'ไม่มีตัวเลขเงิน')
  })

  // ---------------------------------------------------------------------------
  // usePlan จริง (React ปลอม + RPC ปลอม): บันทึก 2 แถวซ้อนกัน คำตอบมาสลับลำดับ → ยอดรวมไม่ถอยไปค่าที่เก่า + โหลดใหม่ 1 ครั้ง
  // ---------------------------------------------------------------------------
  H.installHookHarness()
  installFakePlanRpc(t.repo)
  const UP = await import(`${pathToFileURL(path.join(t.repo, 'components/seating/plan/usePlan.ts')).href}?harness`)
  const tick = () => new Promise(r => setTimeout(r, 0))
  const settleHook = async hk => { for (let i = 0; i < 6; i++) { await tick(); hk.flush() } }
  const task = (id, o = {}) => ({
    id, period: 'm1', title: `งานทดสอบ ${id}`, category_id: null, owner: 'both', owner_other: null, due_date: null,
    due: '2027-05-01', overdue: false, status: 'todo', note: null, sort: 10, seed_key: null, done_at: null,
    updated_at: '2027-01-01T00:00:00Z', updated_by_name: null, ...o,
  })
  const doneSum = n => sum({ tasks: { ...sum().tasks, total: 2, todo: 2 - n, done: n, countable: 2, percent: n * 50 } })

  async function withPlanHook(fn) {
    const hadDoc = Object.prototype.hasOwnProperty.call(globalThis, 'document')
    const oldDoc = globalThis.document
    globalThis.document = { visibilityState: 'hidden', addEventListener() {}, removeEventListener() {} }
    try {
      await H.withDom(async () => {
        const calls = []
        globalThis.__planRpc = (fn, args) => new Promise(res => calls.push({ fn, args, res }))
        const hk = H.mountHook(p => UP.usePlan(p.id, p.active), { id: 'e1', active: true })
        await settleHook(hk)
        t.eq(calls.map(c => c.fn), ['wplan_get'], 'เปิดแท็บ = โหลดทั้งชุด')
        calls.shift().res({ ok: true, data: bundle({ tasks: [task('a'), task('b')], summary: doneSum(0) }) })
        await settleHook(hk)
        t.eq(hk.result.status, 'ready')
        try { await fn(hk, calls) } finally { hk.unmount() }
      })
    } finally {
      delete globalThis.__planRpc
      if (hadDoc) globalThis.document = oldDoc
      else delete globalThis.document
    }
  }

  await t.test('usePlan: ติ๊ก 2 ข้อติดกัน คำตอบมาสลับลำดับ → ไม่ใส่ summary ที่อาจเก่า แล้วโหลดใหม่ครั้งเดียวเมื่อครบ', async () => {
    await withPlanHook(async (hk, calls) => {
      const seen = []
      const pA = hk.result.run('wplan_save_task', { p_event_id: 'e1', p: { id: 'a', updated_at: '2027-01-01T00:00:00Z', status: 'done' } })
      const pB = hk.result.run('wplan_save_task', { p_event_id: 'e1', p: { id: 'b', updated_at: '2027-01-01T00:00:00Z', status: 'done' } })
      await tick()
      t.eq(calls.map(c => c.fn), ['wplan_save_task', 'wplan_save_task'])
      const [cA, cB] = calls.splice(0, 2)
      // B บันทึกหลัง A → summary ของ B นับครบ 2 ; A คำนวณก่อน B บันทึก → summary ของ A นับ 1 (เก่า) แต่มาถึงทีหลัง
      cB.res({ ok: true, data: { row: task('b', { status: 'done' }), already_saved: false, summary: doneSum(2) } })
      await settleHook(hk)
      seen.push(hk.result.data.summary.tasks.done)
      cA.res({ ok: true, data: { row: task('a', { status: 'done' }), already_saved: false, summary: doneSum(1) } })
      await settleHook(hk)
      seen.push(hk.result.data.summary.tasks.done)
      t.eq((await pA).ok, true)
      t.eq((await pB).ok, true)
      t.eq(hk.result.data.tasks.map(x => x.status), ['done', 'done'], 'แถวใส่ทั้งคู่')
      t.ok(!seen.includes(1), `ยอด "เสร็จแล้ว" ไม่ถอยไปค่าที่เก่า (เห็น ${seen.join(', ')})`)
      t.eq(calls.map(c => c.fn), ['wplan_get'], 'ครบแล้วโหลดใหม่ทั้งชุด 1 ครั้ง')
      calls.shift().res({ ok: true, data: bundle({ tasks: [task('a', { status: 'done' }), task('b', { status: 'done' })], summary: doneSum(2) }) })
      await settleHook(hk)
      t.eq(hk.result.data.summary.tasks.done, 2, 'ยอดตรงฐานข้อมูลหลังโหลดใหม่')
      t.eq(calls.length, 0, 'ไม่โหลดซ้ำเกิน')
    })
  })

  await t.test('usePlan: บันทึกทีละรายการ = ใส่ summary ของผลทันที ไม่โหลดใหม่เพิ่ม', async () => {
    await withPlanHook(async (hk, calls) => {
      const pA = hk.result.run('wplan_save_task', { p_event_id: 'e1', p: { id: 'a', updated_at: '2027-01-01T00:00:00Z', status: 'done' } })
      await tick()
      calls.shift().res({ ok: true, data: { row: task('a', { status: 'done' }), already_saved: false, summary: doneSum(1) } })
      t.eq((await pA).ok, true)
      await settleHook(hk)
      t.eq(hk.result.data.summary.tasks.done, 1, 'summary ใหม่ใส่ทันที')
      t.eq(calls.length, 0, 'ไม่มีการโหลดใหม่เพิ่ม')
      // ซ้อนกันแล้วอีกรายการไม่สำเร็จ = ยังโหลดใหม่ให้ครั้งเดียว (ยอดบนจอไม่ค้างค่าที่ไม่ได้ใส่)
      const pB = hk.result.run('wplan_save_task', { p_event_id: 'e1', p: { id: 'b', updated_at: '2027-01-01T00:00:00Z', status: 'done' } })
      const pC = hk.result.run('wplan_save_task', { p_event_id: 'e1', p: { id: 'a', updated_at: '2027-01-01T00:00:00Z', note: 'ทดสอบ' } })
      await tick()
      const [cB, cC] = calls.splice(0, 2)
      cB.res({ ok: true, data: { row: task('b', { status: 'done' }), already_saved: false, summary: doneSum(2) } })
      await settleHook(hk)
      t.eq(hk.result.data.summary.tasks.done, 1, 'ซ้อนอยู่ = ยังไม่ใส่ summary')
      cC.res({ ok: false, answered: true, error: { code: 'P0001', message: 'ชื่อรายการยาวเกินไป', hint: null } })
      t.eq((await pB).ok, true)
      t.eq((await pC).ok, false)
      await settleHook(hk)
      t.eq(calls.map(c => c.fn), ['wplan_get'], 'ช่วงซ้อนจบ (แม้รายการสุดท้ายไม่สำเร็จ) = โหลดใหม่ 1 ครั้ง')
      calls.shift().res({ ok: true, data: bundle({ tasks: [task('a', { status: 'done' }), task('b', { status: 'done' })], summary: doneSum(2) }) })
      await settleHook(hk)
      t.eq(hk.result.data.summary.tasks.done, 2)
    })
  })
}
