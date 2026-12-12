// ===== แท็บพิมพ์/QR — แก้ก่อนงานจริง 11/12/2569 (ผลตรวจบัครอบ 2: R2-C14 … R2-C18) =====
// - การ์ดชื่อ/บอร์ด/ชื่อในแปลน: แขกที่ตอบไม่มา/รอตรวจแต่เช็คอินแล้ว (มาจริง นั่งโต๊ะอยู่) ต้องอยู่ในเอกสาร (เดิมหาย)
// - QR สร้างไม่สำเร็จ = ลองใหม่ได้ (ปุ่ม / กลับมาเปิดแท็บ / เน็ตกลับมา) ; ข้อความผิดพลาดหายเมื่อสำเร็จ ; ป้ายเลขโต๊ะไม่รอ QR ของงาน
// - กดพิมพ์ = อัปเดตข้อมูลก่อน ("กำลังอัปเดตข้อมูล...") ; ไม่สำเร็จ = ยังพิมพ์ได้แต่เตือน
// - ใบสรุปต่อโต๊ะ: โต๊ะจัดเกินที่นั่ง = "เกิน N ที่" + "เก้าอี้เสริม: …" (เดิม "ยังไม่ระบุที่นั่ง")
// - โต๊ะไม่มีเลขและชื่อ (แบบโต๊ะยาว 18 ที่ของงานจริง) = "โต๊ะยาว 18 ที่ (ไม่มีเลข)" แทนช่องว่าง + คำเตือนในแท็บบอร์ด/การ์ดชื่อ/รายชื่อลงทะเบียน
// ไม่แตะเน็ต/ฐานข้อมูล — ข้อมูลสมมติทั้งหมด (ชื่อแขกสมมติ)
import { createRequire, registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import * as H from './lib/hook-harness.mjs'

// ตัวสร้าง QR ปลอม (แทน components/rental/QrImage เฉพาะตอน useSeatDocAssets โหลดผ่าน ?harness) — คุมผลด้วย globalThis.__evPrintQr
const FAKE_QR = 'data:text/javascript,' + encodeURIComponent('export function makeQrDataUrl(text, size) { return globalThis.__evPrintQr(text, size) }')
let fakeInstalled = false
function installFakeQr() {
  if (fakeInstalled) return
  fakeInstalled = true
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === '@/components/rental/QrImage' && context.parentURL?.includes('useSeatDocAssets.ts?harness')) {
        return { url: FAKE_QR, format: 'module', shortCircuit: true }
      }
      return next(specifier, context)
    },
  })
}

const tick = () => new Promise(r => setTimeout(r, 0))

export default async function (t) {
  installTsxHooks()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const h = React.createElement
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

  const PM = await t.load('components/seating/print/printModel.ts')
  const C = await t.load('lib/seatingChairs.ts')
  const CM = await t.load('components/seating/guests/chairMoves.ts')
  const { default: BoardDoc } = await t.load('components/seating/print/BoardDoc.tsx')
  const { default: PlaceCardsDoc } = await t.load('components/seating/print/PlaceCardsDoc.tsx')
  const { default: DeskListDoc } = await t.load('components/seating/print/DeskListDoc.tsx')
  const { default: TableSheetDoc } = await t.load('components/seating/print/TableSheetDoc.tsx')
  const { default: PlanDoc } = await t.load('components/seating/print/PlanDoc.tsx')
  const { tableFills } = await t.load('lib/seating.ts')
  const tab = t.readText('components/seating/print/PrintTab.tsx')

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', file_order: n, ...o,
  })
  const table = (id, o = {}) => ({ id, type: 'table', x: 5, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', role: 'guest', seats: 10, ...o })
  const numbered = item => ({ ...item, seatno: C.defaultSeatNo(item, 1) })
  const eventOf = items => ({
    id: 'e1', slug: 'test-slug', name1: 'เจ้าบ่าวสมมติ', name2: 'เจ้าสาวสมมติ', event_date: '2026-12-11', start_time: '16:00', venue_name: null,
    kids_take_seat: true, public_state: 'ok', updated_at: '2026-12-01T00:00:00Z', layout_rev: 1,
    layout: { v: 1, room: { w: 30, d: 20 }, grid: 1, view_rot: 0, items },
  })
  const CI = '2026-12-11T09:00:00Z'

  // ---------------------------------------------------------------------------
  // R2-C14 แขกตอบไม่มา/รอตรวจแต่เช็คอินแล้ว
  // ---------------------------------------------------------------------------
  t.test('comingParties: เช็คอินแล้ว = มาจริง (ตอบไม่มา/รอตรวจก็ตาม) ; ยังไม่เช็คอิน = กติกาเดิม', () => {
    const ok = party('แขกปกติ หนึ่ง', { table_id: 'A1' })
    const yes0 = party('แขกตอบมา ศูนย์คน', { rsvp: 'yes', rsvp_adults: 0, rsvp_kids: 0, table_id: 'A1' })
    const no = party('แขกตอบไม่มา สอง', { rsvp: 'no', table_id: 'A1' })
    const noCi = party('แขกตอบไม่มา มาจริง', { rsvp: 'no', table_id: 'A1', checked_in_at: CI, arrived_adults: 2, arrived_kids: 0 })
    const rev = party('แขกรอตรวจ สาม', { needs_review: true, table_id: 'A1' })
    const revCi = party('แขกรอตรวจ มาจริง', { needs_review: true, table_id: 'A1', checked_in_at: CI, arrived_adults: 1, arrived_kids: 0 })
    const got = PM.comingParties([ok, yes0, no, noCi, rev, revCi]).map(p => p.name)
    t.eq(got, ['แขกปกติ หนึ่ง', 'แขกตอบมา ศูนย์คน', 'แขกตอบไม่มา มาจริง', 'แขกรอตรวจ มาจริง'], 'เพิ่มเฉพาะคนที่เช็คอินแล้ว ไม่ตัดใครที่เคยอยู่')
    t.ok(tab.includes('const coming = useMemo(() => comingParties(parties), [parties])'), 'แท็บพิมพ์ใช้ comingParties ชุดเดียว (การ์ดชื่อ/บอร์ด/แปลน/คำเตือนยังไม่มีโต๊ะ)')
  })

  t.test('การ์ดชื่อ/บอร์ด/ชื่อในแปลน มีแขกที่ตอบไม่มาแต่เช็คอินแล้ว (ตรงกับใบสรุปต่อโต๊ะและตัวเลขจัดแล้ว)', () => {
    const A1 = table('A1', { prefix: 'A', num: 1 })
    const ev = eventOf([A1])
    const ok = party('แขกปกติ หนึ่ง', { adults: 2, table_id: 'A1' })
    const noCi = party('แขกตอบไม่มา มาจริง', { rsvp: 'no', table_id: 'A1', checked_in_at: CI, arrived_adults: 2, arrived_kids: 0 })
    const revCi = party('แขกรอตรวจ มาจริง', { needs_review: true, table_id: 'A1', checked_in_at: CI, arrived_adults: 1, arrived_kids: 0 })
    const all = [ok, noCi, revCi]
    const coming = PM.comingParties(all)
    const tables = PM.tableInfos(ev)
    const codes = new Map(tables.map(x => [x.table.id, PM.printCode(x)]))
    const place = text(renderToStaticMarkup(h(PlaceCardsDoc, { parties: coming, codes, seats: new Map() })))
    for (const p of all) t.ok(place.includes(p.name), `การ์ดชื่อ: ${p.name}`)
    t.ok(place.includes('โต๊ะ A1'), 'การ์ดชื่อบอกโต๊ะ A1')
    const board = text(renderToStaticMarkup(h(BoardDoc, { event: ev, parties: coming, tables, paper: 'A3', size: 'M', side: 'all', byTable: false })))
    for (const p of all) t.ok(board.includes(p.name), `บอร์ด: ${p.name}`)
    t.ok(board.includes('3 รายชื่อ'), 'บอร์ดนับ 3 รายชื่อ')
    const fills = tableFills(ev.layout, all, true)
    t.eq(fills.get('A1').fill, 5, 'ตัวเลขจัดแล้วของโต๊ะ = 5')
    const plan = renderToStaticMarkup(h(PlanDoc, { event: ev, parties: coming, tables, fills, paper: 'A3', names: true, showFill: true, bg: false }))
    for (const nm of ['แขกปกติ', 'แขกตอบไม่มา', 'แขกรอตรวจ']) t.ok(plan.includes(nm), `ชื่อใต้โต๊ะในแปลน: ${nm}`)
    const sheet = text(renderToStaticMarkup(h(TableSheetDoc, { event: ev, parties: all, tables, printedAt: new Date('2026-12-11T08:00:00Z') })))
    for (const p of all) t.ok(sheet.includes(p.name), `ใบสรุปต่อโต๊ะ: ${p.name}`)
  })

  // ---------------------------------------------------------------------------
  // R2-C15 QR สร้างไม่สำเร็จ = ลองใหม่ได้
  // ---------------------------------------------------------------------------
  H.installHookHarness()
  installFakeQr()
  const A = await import(`${pathToFileURL(path.join(t.repo, 'components/seating/print/useSeatDocAssets.ts')).href}?harness`)
  const settings = { public_base_url: 'https://seat.example.test' }

  const S = await t.load('lib/seating.ts')
  const BASE = 'https://seat.example.test'
  const EVENT_URL = S.seatAbsUrl(BASE, S.seatEventPath('test-slug'))
  const tableUrl = id => S.seatAbsUrl(BASE, S.seatTablePath('test-slug', id))
  // ตัวสร้าง QR ปลอม: fails = ลิงก์ที่จะพลาดอีกกี่ครั้ง
  const fakeQr = (calls, fails) => async txt => {
    calls.push(txt)
    if ((fails.get(txt) ?? 0) > 0) { fails.set(txt, fails.get(txt) - 1); throw new Error('chunk load failed') }
    return `data:qr:${txt}`
  }
  const settle = async hk => { for (let i = 0; i < 6; i++) { await tick(); hk.flush() } }

  t.test('QR ของงานพลาดครั้งแรก → เรนเดอร์ซ้ำไม่ช่วย → กดลองใหม่ = ได้ QR + ข้อความผิดพลาดหาย', async () => {
    await H.withDom(async dom => {
      const calls = []
      globalThis.__evPrintQr = fakeQr(calls, new Map([[EVENT_URL, 1]]))
      const hk = H.mountHook(p => A.useSeatDocAssets(p.slug, p.settings, p.ids), { slug: 'test-slug', settings, ids: null })
      await settle(hk)
      t.eq(hk.result.eventUrl, EVENT_URL)
      t.eq(hk.result.eventQr, null, 'ยังไม่มี QR')
      t.eq(hk.result.error, A.QR_EVENT_FAIL_MSG, 'บอกให้กดปุ่มลองใหม่')
      t.ok(A.QR_EVENT_FAIL_MSG.includes('ลองสร้าง QR อีกครั้ง') && !A.QR_EVENT_FAIL_MSG.includes('ลองเปิดแท็บนี้ใหม่'), 'ข้อความบอกปุ่มที่ต้องกดจริง')
      t.eq(dom.count('online'), 1, 'พลาดอยู่ = รอเน็ตกลับมาเพื่อลองเอง')
      hk.update({ slug: 'test-slug', settings, ids: null })
      await settle(hk)
      t.eq(calls.length, 1, 'เรนเดอร์ซ้ำเฉยๆ ไม่ลองใหม่ (ต้องกดปุ่ม/กลับมาเปิดแท็บ/เน็ตกลับมา)')
      hk.result.retry()
      hk.flush()
      t.eq(hk.result.error, null, 'เริ่มลองใหม่ = ล้างข้อความเดิม')
      await settle(hk)
      t.eq(calls.length, 2, 'ลองใหม่ 1 ครั้ง')
      t.eq(hk.result.eventQr, `data:qr:${EVENT_URL}`, 'ได้ QR ของงาน')
      t.eq(hk.result.error, null, 'สำเร็จแล้วไม่มีข้อความผิดพลาดค้าง')
      t.ok(hk.result.ready, 'พร้อมพิมพ์โปสเตอร์')
      t.eq(dom.count('online'), 0, 'ครบแล้วเลิกฟังเหตุการณ์เน็ตกลับมา')
      hk.result.retry()
      await settle(hk)
      t.eq(calls.length, 2, 'มี QR แล้ว กดลองใหม่ไม่สร้างซ้ำ')
      hk.unmount()
    })
  })

  t.test('QR ของโต๊ะพลาด: เก็บโต๊ะที่สร้างแล้ว ลองใหม่เฉพาะที่ขาด ; ป้ายเลขโต๊ะไม่รอ QR ของงาน ; เน็ตกลับมา = ลองเอง', async () => {
    await H.withDom(async dom => {
      const calls = []
      globalThis.__evPrintQr = fakeQr(calls, new Map([[EVENT_URL, 1], [tableUrl('tb'), 1]]))
      const hk = H.mountHook(p => A.useSeatDocAssets(p.slug, p.settings, p.ids), { slug: 'test-slug', settings, ids: ['ta', 'tb'] })
      await settle(hk)
      t.eq(hk.result.eventQr, null, 'QR ของงานยังไม่มี')
      t.eq(Array.from(hk.result.tableQr.keys()), ['ta'], 'โต๊ะ ta สร้างแล้ว เก็บไว้')
      t.eq(hk.result.tablesOk, false)
      t.eq(hk.result.error, A.QR_EVENT_FAIL_MSG, 'ข้อความของ QR งานมาก่อน')
      t.ok(A.QR_TABLE_FAIL_MSG.includes('ลองสร้าง QR อีกครั้ง'), 'ข้อความ QR โต๊ะบอกปุ่มเดียวกัน')
      const before = calls.length
      dom.emit('online', {})
      hk.flush()
      await settle(hk)
      t.eq(calls.slice(before).sort(), [EVENT_URL, tableUrl('tb')].sort(), 'เน็ตกลับมา = ลองเฉพาะ QR งาน + โต๊ะ tb (ไม่สร้าง ta ซ้ำ)')
      t.ok(hk.result.tablesOk && hk.result.tableQr.size === 2, 'QR โต๊ะครบ')
      t.eq(hk.result.eventQr, `data:qr:${EVENT_URL}`, 'QR ของงานมาแล้ว')
      t.eq(hk.result.error, null, 'ไม่มีข้อความผิดพลาดค้าง')
      t.eq(dom.count('online'), 0, 'ครบแล้วเลิกฟัง')
      hk.unmount()
    })
    await H.withDom(async () => {
      const calls = []
      globalThis.__evPrintQr = fakeQr(calls, new Map([[EVENT_URL, 99], [tableUrl('tc'), 1]]))
      const hk = H.mountHook(p => A.useSeatDocAssets(p.slug, p.settings, p.ids), { slug: 'test-slug', settings, ids: ['ta'] })
      await settle(hk)
      t.eq(hk.result.eventQr, null, 'QR ของงานพลาด')
      t.ok(hk.result.tablesOk, 'QR ของโต๊ะครบ → ป้ายเลขโต๊ะพิมพ์ได้ (tablesOk)')
      t.eq(hk.result.ready, false, 'ready (ต้องครบทั้งคู่) ยังเป็นเท็จ — แท็บพิมพ์จึงใช้ tablesOk กับป้ายเลขโต๊ะ')
      // QR โต๊ะ tc พลาด แล้วเปลี่ยนไปเอกสารอื่น (ไม่ขอ QR โต๊ะ) = ข้อความของ QR โต๊ะไม่ค้าง
      hk.update({ slug: 'test-slug', settings, ids: ['ta', 'tc'] })
      await settle(hk)
      t.eq(hk.result.tablesOk, false)
      hk.update({ slug: 'test-slug', settings, ids: null })
      await settle(hk)
      t.eq(hk.result.error, A.QR_EVENT_FAIL_MSG, 'เหลือเฉพาะข้อความของ QR งาน (ข้อความ QR โต๊ะหายเมื่อไม่ได้ขอแล้ว)')
      hk.unmount()
    })
    t.ok(/doc === 'tents' \? !tentQr \|\| assets\.tablesOk/.test(tab), 'แท็บพิมพ์: ป้ายเลขโต๊ะรอเฉพาะ QR โต๊ะ')
  })

  t.test('แท็บพิมพ์: ปุ่ม "ลองสร้าง QR อีกครั้ง" + กลับมาเปิดแท็บ = ลองเอง + ปุ่มพิมพ์ไม่หมุนค้างเมื่อพลาด', () => {
    t.ok(/<button type="button" className="btn-secondary" onClick=\{assets\.retry\}>\s*<RefreshCw \{\.\.\.ICON_SM\} \/>\s*ลองสร้าง QR อีกครั้ง/.test(tab), 'ปุ่มลองใหม่อยู่ใต้ข้อความผิดพลาด')
    t.ok(/useEffect\(\(\) => \{\s*if \(active && qrErrRef\.current\) retryQr\(\)\s*\}, \[active, retryQr\]\)/.test(tab), 'กลับมาเปิดแท็บ = ลองใหม่เอง (ไม่วนเมื่อพลาดซ้ำ — ขึ้นกับ active เท่านั้น)')
    t.ok(tab.includes("const qrFailed = !docReady && !!assets.error") && tab.includes('QR ยังไม่พร้อม — กด "ลองสร้าง QR อีกครั้ง" ด้านบน'), 'ปุ่มพิมพ์บอกสิ่งที่ต้องกด')
    const src = t.readText('components/seating/print/useSeatDocAssets.ts')
    t.ok(!src.includes('ลองเปิดแท็บนี้ใหม่'), 'เลิกบอกให้เปิดแท็บใหม่ (ไม่ได้ผล)')
    t.ok(/\}, \[eventUrl, attempt\]\)/.test(src) && /\}, \[base, slug, wantKey, attempt\]\)/.test(src), 'ลองใหม่ = รัน effect ทั้งสองอีกครั้ง')
  })

  // ---------------------------------------------------------------------------
  // R2-C16 กดพิมพ์ = อัปเดตข้อมูลก่อน
  // ---------------------------------------------------------------------------
  t.test('กดพิมพ์ = อัปเดตข้อมูลก่อน ("กำลังอัปเดตข้อมูล...") ; ไม่สำเร็จ = พิมพ์ได้แต่เตือน ; เปิดแท็บ = อัปเดตทันที', () => {
    t.ok(tab.includes('onClick={() => void refreshThenPrint()}'), 'ปุ่มพิมพ์เรียก refreshThenPrint')
    t.ok(!/onClick=\{\(\) => \{ setPrintedAt\(new Date\(\)\); setPrinting\(true\) \}\}/.test(tab), 'ไม่เปิดหน้าพิมพ์ทันทีแบบเดิม')
    const fn = tab.slice(tab.indexOf('async function refreshThenPrint()'), tab.indexOf('return (', tab.indexOf('async function refreshThenPrint()')))
    t.ok(/await Promise\.race\(\[sync\(\), new Promise<void>\(r => window\.setTimeout\(r, PRINT_SYNC_WAIT_MS\)\)\]\)/.test(fn), 'รอ sync แต่ไม่เกินเวลาที่กำหนด')
    t.ok(/if \(\(syncAtRef\.current \?\? 0\) >= t0 \|\| syncErrRef\.current\) break/.test(fn), 'sync คืนทันทีเพราะมีรอบอื่นอยู่ = รอจนข้อมูลรอบใหม่มาถึงจริง')
    t.ok(fn.indexOf('setPrintedAt(new Date())') > fn.indexOf('await Promise.race') && fn.indexOf('setPrinting(true)') > fn.indexOf('await Promise.race'), '"พิมพ์เมื่อ" = หลังอัปเดตเสร็จ')
    t.ok(/finally \{[\s\S]*setStale\(go && !\(\(syncAtRef\.current \?\? 0\) >= t0 && !syncErrRef\.current\)\)[\s\S]*if \(go\) \{\s+setPrintedAt\(new Date\(\)\)\s+setPrinting\(true\)/.test(fn), 'ไม่สำเร็จก็ยังพิมพ์ได้ + จำว่าข้อมูลอาจเก่า')
    t.ok(/const PRINT_SYNC_WAIT_MS = 8000/.test(tab), 'รอไม่เกิน 8 วินาที')
    t.ok(tab.includes("refreshing ? 'กำลังอัปเดตข้อมูล...'") && /disabled=\{printing \|\| refreshing \|\| !docReady\}/.test(tab), 'ระหว่างอัปเดต: ปุ่มขึ้นข้อความและกดซ้ำไม่ได้')
    t.ok(tab.includes('อัปเดตข้อมูลล่าสุดไม่สำเร็จ — เอกสารที่พิมพ์อาจไม่ตรงกับเครื่องอื่น'), 'คำเตือนข้อมูลอาจไม่ล่าสุด')
    t.ok(/if \(!active\) return\s+setPollMs\(60000\)[\s\S]{0,200}void sync\(\)\s+\}, \[active, setPollMs, sync\]\)/.test(tab), 'เปิดแท็บพิมพ์ = อัปเดตทันที')
  })

  t.test('ระหว่างรออัปเดต: ออกจากแท็บพิมพ์/เปลี่ยนเอกสาร/QR ไม่พร้อม = ไม่เปิดหน้าพิมพ์ + บอกให้กดพิมพ์ใหม่', () => {
    const fn = tab.slice(tab.indexOf('async function refreshThenPrint()'), tab.indexOf('return (', tab.indexOf('async function refreshThenPrint()')))
    // ref อัปเดตทุก render (ค่าปัจจุบันตอนรอเสร็จ ไม่ใช่ค่าตอนกด)
    t.ok(/const activeRef = useRef\(active\)\s+activeRef\.current = active/.test(tab), 'activeRef ตามแท็บที่เปิดอยู่')
    t.ok(/const docRef = useRef\(doc\)\s+docRef\.current = doc/.test(tab), 'docRef ตามเอกสารที่เลือกอยู่')
    t.ok(/const docReadyRef = useRef\(docReady\)\s+docReadyRef\.current = docReady/.test(tab), 'docReadyRef ตามความพร้อมของ QR')
    // ref ประกาศก่อน early return (hooks ต้องเรียกทุก render)
    t.ok(tab.indexOf('const docReadyRef = useRef(docReady)') < tab.indexOf("if (!event) return <div className=\"empty-state\">"), 'useRef อยู่ก่อน early return')
    t.ok(/const docAtClick = doc/.test(fn), 'จำเอกสารตอนกด')
    t.ok(/const go = activeRef\.current && docRef\.current === docAtClick && docReadyRef\.current/.test(fn), 'ตรวจซ้ำตอนรอเสร็จ: แท็บ + เอกสารเดิม + พร้อม')
    const fin = fn.slice(fn.indexOf('} finally {'))
    t.ok(fin.indexOf('setRefreshing(false)') >= 0 && fin.indexOf('setRefreshing(false)') < fin.indexOf('if (go)'), 'เลิกสถานะ "กำลังอัปเดต" เสมอ')
    t.ok(/setPrintSkipped\(!go\)/.test(fin), 'ไม่พิมพ์ = จำไว้บอกผู้ใช้')
    t.eq((fin.match(/setPrinting\(true\)/g) || []).length, 1, 'เปิดหน้าพิมพ์ที่เดียว')
    t.ok(/if \(go\) \{\s+setPrintedAt\(new Date\(\)\)\s+setPrinting\(true\)\s+\}/.test(fin), 'เปิดหน้าพิมพ์เฉพาะเมื่อ go')
    t.ok(/setPrintSkipped\(false\)\s+setRefreshing\(true\)/.test(fn), 'กดพิมพ์ใหม่ = ล้างข้อความเดิม')
    t.ok(tab.includes('{printSkipped && !refreshing && (') && tab.includes('ยังไม่ได้พิมพ์ — ระหว่างอัปเดตข้อมูลมีการเปลี่ยนเอกสาร/ออกจากแท็บพิมพ์ หรือ QR ยังไม่พร้อม · ตรวจตัวอย่างแล้วกดพิมพ์อีกครั้ง'), 'ข้อความบอกให้กดพิมพ์อีกครั้ง')

    // จำลองลำดับเหตุการณ์ด้วยนิพจน์ go จากโค้ดจริง (แท็บ/เอกสาร/ความพร้อม ณ ตอนรอเสร็จ)
    const goExpr = (fn.match(/const go = ([^\n]+)/) || [])[1] ?? 'false'
    const goFn = new Function('activeRef', 'docRef', 'docReadyRef', 'docAtClick', `return (${goExpr})`)
    const decide = (now, atClick) => !!goFn({ current: now.active }, { current: now.doc }, { current: now.ready }, atClick)
    t.eq(decide({ active: true, doc: 'tables', ready: true }, 'tables'), true, 'ปกติ = พิมพ์')
    t.eq(decide({ active: false, doc: 'tables', ready: true }, 'tables'), false, 'สลับไปจุดต้อนรับระหว่างรอ = ไม่เด้งหน้าพิมพ์')
    t.eq(decide({ active: true, doc: 'poster', ready: false }, 'board'), false, 'เปลี่ยนเป็นโปสเตอร์ที่ QR พลาด = ไม่พิมพ์กล่องว่าง')
    t.eq(decide({ active: true, doc: 'tents', ready: false }, 'tents'), false, 'เปิด "ใส่ QR ของโต๊ะ" ระหว่างรอ (QR ยังไม่ครบ) = ไม่พิมพ์ป้ายไร้ QR')
  })

  // ---------------------------------------------------------------------------
  // R2-C17 ใบสรุปต่อโต๊ะ: โต๊ะเกินที่นั่ง
  // ---------------------------------------------------------------------------
  const R4 = numbered(table('A1', { prefix: 'A', num: 1, seats: 4 }))
  const sheetOf = parties => text(renderToStaticMarkup(h(TableSheetDoc, {
    event: eventOf([R4]), parties, tables: PM.tableInfos(eventOf([R4])), printedAt: new Date('2026-12-11T08:00:00Z'),
  })))

  t.test('ใบสรุปต่อโต๊ะ: จัดเกินที่นั่ง = "เกิน N ที่" + "เก้าอี้เสริม" (ไม่ใช่ "ยังไม่ระบุที่นั่ง") — ตรงกับหน้าต่างเลือกโต๊ะ', () => {
    const p1 = party('กลุ่มหนึ่ง ทดสอบ', { adults: 2, table_id: 'A1', chairs: ['r1', 'r2'] })
    const p2 = party('กลุ่มสอง ทดสอบ', { adults: 2, table_id: 'A1', chairs: ['r3', 'r4'] })
    const p3 = party('กลุ่มสาม ทดสอบ', { adults: 2, table_id: 'A1' })
    const s = sheetOf([p1, p2, p3])
    t.ok(s.includes('6 คน') && s.includes('เกิน 2 ที่ (เตรียมเก้าอี้เสริม 2 ตัว)'), 'หัวโต๊ะบอกเกิน 2 ที่')
    t.ok(s.includes('เก้าอี้เสริม: กลุ่มสาม ทดสอบ 2 ที่'), 'กลุ่มที่ไม่มีเก้าอี้ = เก้าอี้เสริม')
    t.ok(!s.includes('ยังไม่ระบุที่นั่ง'), 'ไม่บอกว่า "ยังไม่ระบุที่นั่ง" (โต๊ะไม่มีเก้าอี้ว่าง)')
    const ex = PM.sheetSeatExtras(R4, [p1, p2, p3], true)
    t.eq(ex, [{ name: 'กลุ่มสาม ทดสอบ', party: p3.id, n: 2, full: true }], 'ผลเดียวกับ chairMoves.tableSeatExtras')
    // ตรวจกับตัวที่หน้าต่างเลือกโต๊ะใช้ตรงๆ
    const chairs = new Map([['r1', p1], ['r2', p1], ['r3', p2], ['r4', p2]])
    const names = new Map([p1, p2, p3].map(p => [p.id, p.name]))
    t.eq(CM.tableSeatExtras(CM.tableSeatMarks(R4, chairs, [p1, p2, p3], true, names), [p1, p2, p3], 'A1', 4, true, names), ex)
  })

  t.test('ใบสรุปต่อโต๊ะ: กลุ่มมีเก้าอี้ไม่ครบที่โต๊ะเต็ม = เก้าอี้เสริมเท่าที่ขาด ; โต๊ะยังว่าง = "ยังไม่ระบุที่นั่ง" (+ ขาดกี่ที่)', () => {
    const p1 = party('กลุ่มหนึ่ง ทดสอบ', { adults: 2, table_id: 'A1', chairs: ['r1', 'r2'] })
    const big = party('กลุ่มใหญ่ ทดสอบ', { adults: 4, table_id: 'A1', chairs: ['r3', 'r4'] })
    const s = sheetOf([p1, big])
    t.ok(s.includes('เกิน 2 ที่') && s.includes('เก้าอี้เสริม: กลุ่มใหญ่ ทดสอบ 2 ที่'), 'ขาด 2 ที่ที่โต๊ะเต็ม = เก้าอี้เสริม 2 (เดิมไม่บอกเลย)')
    const few = party('กลุ่มน้อย ทดสอบ', { adults: 2, table_id: 'A1' })
    const s2 = sheetOf([p1, few])
    t.ok(s2.includes('ยังไม่ระบุที่นั่ง: กลุ่มน้อย ทดสอบ') && !s2.includes('เกิน') && !s2.includes('เก้าอี้เสริม'), 'ยังมีเก้าอี้ว่าง = ยังไม่ระบุที่นั่ง (เดิม)')
    const part = party('กลุ่มสาม ทดสอบ', { adults: 3, table_id: 'A1', chairs: ['r3'] })
    const s3 = sheetOf([p1, part])
    t.ok(s3.includes('ยังไม่ระบุที่นั่ง: กลุ่มสาม ทดสอบ (ขาด 2 ที่)') && s3.includes('ที่ 3'), 'เลือกเก้าอี้ไม่ครบ (โต๊ะยังว่าง) = บอกว่าขาดอีกกี่ที่')
    // โต๊ะไม่มีเลขที่นั่งก็บอกเกิน (นับแบบเดียวกับสีแดงในแปลน)
    const plain = table('B1', { prefix: 'B', num: 1, seats: 2 })
    const ev = eventOf([plain])
    const s4 = text(renderToStaticMarkup(h(TableSheetDoc, {
      event: ev, parties: [party('กลุ่มสี่ ทดสอบ', { adults: 3, table_id: 'B1' })], tables: PM.tableInfos(ev), printedAt: new Date('2026-12-11T08:00:00Z'),
    })))
    t.ok(s4.includes('เกิน 1 ที่') && !s4.includes('ยังไม่ระบุที่นั่ง'), 'โต๊ะไม่มีเลขที่นั่ง: บอกเกิน ไม่มีบรรทัดที่นั่ง')
    t.eq(PM.overSeats(plain, [party('x', { adults: 3, table_id: 'B1' })], true), 1)
    t.eq(PM.overSeats(plain, [party('x', { adults: 2, table_id: 'B1' })], true), 0, 'ไม่เกิน = 0')
  })

  // ---------------------------------------------------------------------------
  // R2-C18 โต๊ะไม่มีเลขและชื่อ (โต๊ะยาว 18 ที่ของงานจริง)
  // ---------------------------------------------------------------------------
  const LONG = numbered(table('long', { shape: 'rect', w: 9, h: 1.2, seats: 18 }))
  const A1 = table('A1', { prefix: 'A', num: 1 })
  const HEAD = table('head', { shape: 'rect', w: 2.4, h: 1, seats: 2, role: 'head', name: 'โต๊ะประธาน' })
  const evL = eventOf([LONG, A1, HEAD])
  const tablesL = PM.tableInfos(evL)
  const g1 = party('แขกโต๊ะยาว หนึ่ง', { adults: 2, table_id: 'long', chairs: ['a1', 'a2'].filter(k => C.validChairs(LONG, [k]).length) })
  const g2 = party('แขกโต๊ะยาว สอง', { adults: 1, table_id: 'long' })
  const g3 = party('แขกโต๊ะเอ หนึ่ง', { adults: 1, table_id: 'A1' })

  t.test('printCode / tableWord: โต๊ะไม่มีเลข/ชื่อ = ชื่อทรง + จำนวนที่ (ไม่มีเลข) ; มีรหัส/ชื่อ = เดิม', () => {
    const by = id => tablesL.find(x => x.table.id === id)
    t.eq(by('long').code, '', 'รหัสเดิมยังว่าง (ป้ายเลขโต๊ะ/การเรียงไม่เปลี่ยน)')
    t.eq(PM.printCode(by('long')), 'โต๊ะยาว 18 ที่ (ไม่มีเลข)')
    t.eq(PM.printCode(by('A1')), 'A1')
    t.eq(PM.printCode(by('head')), 'โต๊ะประธาน', 'ชื่อโต๊ะ (ไม่มีเลข) = ชื่อ')
    t.eq(PM.printCode({ code: '', table: table('r', { seats: 10 }) }), 'โต๊ะกลม 10 ที่ (ไม่มีเลข)')
    t.eq(PM.printCode({ code: '', table: table('s', { shape: 'square', seats: 0 }) }), 'โต๊ะเหลี่ยม (ไม่มีเลข)')
    t.eq(PM.tableWord('A1'), 'โต๊ะ A1')
    t.eq(PM.tableWord('โต๊ะยาว 18 ที่ (ไม่มีเลข)'), 'โต๊ะยาว 18 ที่ (ไม่มีเลข)', 'ไม่ใส่ "โต๊ะ" ซ้ำ')
    t.eq(PM.signTables(tablesL).map(x => x.table.id).sort(), ['A1', 'head'], 'ป้ายเลขโต๊ะยังไม่พิมพ์โต๊ะไม่มีเลข/ชื่อ (เดิม)')
  })

  t.test('โต๊ะยาวไม่มีเลข: การ์ดชื่อ/บอร์ด/รายชื่อลงทะเบียน/ใบสรุปต่อโต๊ะ พิมพ์ชื่อโต๊ะที่แขกหาเจอ (เดิมว่าง)', () => {
    const label = 'โต๊ะยาว 18 ที่ (ไม่มีเลข)'
    const all = [g1, g2, g3]
    const seat1 = PM.partySeatText(LONG, g1, true)
    t.ok(seat1 !== '', `แขกหนึ่งมีเลขที่นั่ง (${seat1})`)
    const codes = new Map(tablesL.map(x => [x.table.id, PM.printCode(x)]))
    const seats = new Map([[g1.id, seat1]])
    const place = text(renderToStaticMarkup(h(PlaceCardsDoc, { parties: all, codes, seats })))
    t.ok(place.includes(`${label} · ที่นั่ง ${seat1}`), 'การ์ดชื่อ: ชื่อโต๊ะ + ที่นั่ง')
    t.ok(!/โต๊ะ\s+·/.test(place) && !/โต๊ะ\s+โต๊ะ/.test(place), 'ไม่มี "โต๊ะ ·" ว่าง / "โต๊ะ โต๊ะ"')
    t.ok(place.includes('โต๊ะ A1'), 'โต๊ะมีเลขเหมือนเดิม')
    const board = text(renderToStaticMarkup(h(BoardDoc, { event: evL, parties: all, tables: tablesL, paper: 'A3', size: 'M', side: 'all', byTable: false })))
    t.ok(board.includes(`${label} · ${seat1}`) && board.includes(`แขกโต๊ะยาว สอง ${label}`), 'บอร์ด ก–ฮ: ช่องโต๊ะไม่ว่าง')
    const byT = text(renderToStaticMarkup(h(BoardDoc, { event: evL, parties: all, tables: tablesL, paper: 'A3', size: 'M', side: 'all', byTable: true })))
    t.ok(byT.includes(label) && !/โต๊ะ\s+โต๊ะ/.test(byT) && byT.includes('โต๊ะ A1'), 'บอร์ดเรียงตามโต๊ะ: หัวโต๊ะไม่ว่าง')
    const desk = text(renderToStaticMarkup(h(DeskListDoc, { event: evL, parties: all, tables: tablesL, groupNames: new Map(), side: 'all', printedAt: new Date('2026-12-11T08:00:00Z') })))
    t.ok(desk.includes(`${label} · ${seat1}`) && desk.includes(`แขกโต๊ะยาว สอง`), 'รายชื่อลงทะเบียน: ช่องโต๊ะไม่ว่าง')
    const sheet = renderToStaticMarkup(h(TableSheetDoc, { event: evL, parties: all, tables: tablesL, printedAt: new Date('2026-12-11T08:00:00Z') }))
    t.ok(text(sheet).includes(label) && !/<h2[^>]*>-<\/h2>/.test(sheet), 'ใบสรุปต่อโต๊ะ: หัวโต๊ะไม่ใช่ "-"')
  })

  t.test('แท็บพิมพ์: เตือนโต๊ะไม่มีเลข/ชื่อในแท็บบอร์ด/การ์ดชื่อ/รายชื่อลงทะเบียน (เดิมเตือนเฉพาะป้ายเลขโต๊ะ)', () => {
    t.ok(/if \(doc !== 'board' && doc !== 'desk' && doc !== 'place'\) return null/.test(tab), 'คำนวณเฉพาะ 3 เอกสารนี้')
    t.ok(/const used = tables\.filter\(t => !t\.code\.trim\(\) && list\.some\(p => p\.table_id === t\.table\.id\)\)/.test(tab), 'นับเฉพาะโต๊ะที่มีแขกในเอกสาร')
    t.ok(tab.includes('โต๊ะที่ยังไม่มีเลขหรือชื่อ {noCodeInfo.tables} โต๊ะ (แขก {noCodeInfo.guests} กลุ่ม)'), 'บอกจำนวนโต๊ะ + กลุ่มแขก')
    t.ok(tab.includes('ตั้งเลข/ชื่อโต๊ะที่เมนูผังสถานที่ก่อน'), 'บอกวิธีแก้')
    t.ok(tab.includes('const codes = useMemo(() => new Map(tables.map(t => [t.table.id, printCode(t)])), [tables])'), 'การ์ดชื่อใช้ printCode')
  })
}
