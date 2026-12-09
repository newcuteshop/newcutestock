// ===== หน้าต่างเลือกโต๊ะ: ช่องค้นหา = ชื่อแขกที่นั่งอยู่ — 09/12/2569 บอส: "บาร์ค้นหาตรงนี้เปลี่ยนเป็นค้นหาชื่อแขกที่นั่งอยู่ดีกว่าครับ" =====
// - searchSeated: เฉพาะแขกที่นั่งโต๊ะในผัง + ยังใช้ที่นั่ง · สะกดวรรณยุกต์ผิดก็เจอ · ตรงทั้งคำมาก่อน · คำค้นสั้นกว่า 2 ตัว = ไม่ค้น
// - ป้ายในผัง (pickSeatLabels): ชื่อที่ตรง = hit (พื้นเหลือง) เห็นเสมอ ไม่ต้องซูม + มาก่อนป้ายอื่น ; ตัวขับใส่คลาส "hit"
// - การ์ดโต๊ะ (PickCard): แถว/ช่องที่นั่งของคนที่ตรง = พื้นเหลือง (สีเดียวกับป้ายในผัง)
// ไม่แตะเน็ต/ฐานข้อมูล — ข้อมูลสมมติทั้งหมด (ห้ามใช้ชื่อจริงของแขก)
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
  installTsxHooks()
  const S = await t.load('lib/seatingSearch.ts')
  const M = await t.load('lib/seatingMap3d.ts')
  const C = await t.load('lib/seatingChairs.ts')

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const words = p => S.seatSearchWords(p.name, p.nickname, p.members)
  const uses = p => !(p.rsvp === 'no' || p.needs_review)

  t.test('searchSeated: เฉพาะแขกที่นั่งโต๊ะในผัง + ยังใช้ที่นั่ง ; สะกดวรรณยุกต์ผิดก็เจอ ; ตรงทั้งคำมาก่อน', () => {
    const tables = new Set(['tA', 'tB'])
    const a = party('ทดลอง สมมุติ', { table_id: 'tA' })
    const kin = party('ป้าทดลอง ใจดี', { table_id: 'tA' })
    const b = party('ทดลองดี ใจงาม', { table_id: 'tB' })
    const none = party('ทดลอง ไม่มีโต๊ะ')
    const gone = party('ทดลอง ตอบไม่มา', { table_id: 'tA', rsvp: 'no' })
    const old = party('ทดลอง โต๊ะที่ลบแล้ว', { table_id: 'tX' })
    const nick = party('นายสมมุติ ไกลบ้าน', { table_id: 'tB', nickname: 'ทดลอง' })
    const rows = [a, b, none, gone, old, nick, kin]
    const got = S.searchSeated(rows, words, 'ทดลอง', id => tables.has(id), uses)
    t.eq(got.map(p => p.id).sort(), [a.id, b.id, nick.id, kin.id].sort(), 'ไม่มีโต๊ะ / ตอบไม่มา / โต๊ะไม่อยู่ในผัง = ไม่นับ')
    t.ok(got.indexOf(b) > got.indexOf(a) && got.indexOf(b) > got.indexOf(nick) && got.indexOf(kin) > got.indexOf(nick), 'ขึ้นต้นด้วยคำค้น (ทดลองดี / ป้าทดลอง…) อยู่หลังคนที่ตรงทั้งคำ (ชื่อ/ชื่อเล่น)')
    t.eq(S.searchSeated(rows, words, 'ทดล่อง', id => tables.has(id), uses).length, 4, 'วรรณยุกต์ผิดก็เจอ (ทดล่อง = ทดลอง)')
    t.eq(S.searchSeated(rows, words, 'ป้าทดลอง', id => tables.has(id), uses).map(p => p.id), [kin.id], 'พิมพ์ทั้ง "ป้าทดลอง" = เจอคนนั้นคนเดียว')
    t.eq(S.searchSeated(rows, words, 'ท', id => tables.has(id), uses), [], 'คำค้น 1 ตัว = ไม่ค้น')
    t.eq(S.searchSeated(rows, words, '   ', id => tables.has(id), uses), [], 'ว่าง = ไม่ค้น')
  })

  t.test('pickSeatLabels: ชื่อที่ตรงคำค้น = hit · เจอน้อย = ขึ้นโดยไม่ต้องซูม · ไม่บังป้าย/เลขเก้าอี้ว่างของโต๊ะที่เลือก ; คนอื่นเหมือนเดิม', () => {
    const scene = { items: [{ id: 'tA' }, { id: 'tB' }], bldOf: [-1, -1] }
    const chairs = [
      { i: 0, key: 'r1', x: 0, y: 0 }, { i: 0, key: 'r2', x: 0.5, y: 0 },
      { i: 1, key: 'r1', x: 10, y: 0 }, { i: 1, key: 'r2', x: 13, y: 0 },
    ]
    const seats = [
      { i: 0, key: 'r1', label: '1', name: 'หนึ่ง', party: 'p1', hit: true },
      { i: 0, key: 'r2', label: '2', name: 'หนึ่ง', party: 'p1' },
      { i: 1, key: 'r1', label: '1', name: 'สอง', party: 'p2' },
      { i: 1, key: 'r2', label: '2', name: 'สาม', party: 'p3', hit: true },
    ]
    const L = M.pickSeatLabels(scene, chairs, seats, 1, null)
    const by = text => L.find(l => l.text === text)
    t.ok(by('1–2 หนึ่ง')?.hit === true, 'กลุ่มเก้าอี้ติดกัน: เก้าอี้ตัวใดตัวหนึ่งตรง = ทั้งป้ายเป็น hit')
    t.eq(by('1–2 หนึ่ง')?.minScale, undefined, 'โต๊ะที่ไม่ได้เลือกแต่ชื่อตรง (เจอ 2 คน) = ขึ้นโดยไม่ต้องซูม')
    t.eq(by('1–2 หนึ่ง')?.pri, 890, 'ชื่อตรงโต๊ะอื่น 890: เหนือรหัสโต๊ะ (700) แต่ต่ำกว่าป้ายโต๊ะที่เลือก (930) + เลขเก้าอี้ว่าง (900) — ไม่บังที่นั่งที่จะแตะ')
    t.ok(!by('1 สอง')?.hit && by('1 สอง')?.pri === 930, 'คนอื่นในโต๊ะที่เลือก = ป้ายเดิม')
    t.ok(by('2 สาม')?.hit === true && by('2 สาม')?.pri === 960, 'ชื่อตรงในโต๊ะที่เลือก = hit')
    const L0 = M.pickSeatLabels(scene, chairs, seats.map(({ hit, ...s }) => s), 1, null)
    t.ok(L0.every(l => !l.hit), 'ไม่ได้ค้น = ไม่มี hit')
    t.eq(L0.find(l => l.text === '1–2 หนึ่ง')?.minScale, 22, 'ไม่ได้ค้น: โต๊ะอื่นยังต้องซูมก่อนเห็นป้าย (เหมือนเดิม)')
    // เจอเกิน PICK_HIT_FORCE กลุ่ม = ป้ายเหลืองยังอยู่ แต่ต้องซูมก่อนเหมือนป้ายอื่น (ไม่บังรหัสโต๊ะทั้งผังตอนมองภาพรวม)
    const many = M.PICK_HIT_FORCE + 1
    const sceneN = { items: Array.from({ length: many + 1 }, (_, k) => ({ id: `t${k}` })), bldOf: Array(many + 1).fill(-1) }
    const chairsN = Array.from({ length: many + 1 }, (_, k) => ({ i: k, key: 'r1', x: k * 5, y: 0 }))
    const seatsN = Array.from({ length: many + 1 }, (_, k) => ({ i: k, key: 'r1', label: '1', name: `คน${k}`, party: `q${k}`, hit: k > 0 }))
    const LN = M.pickSeatLabels(sceneN, chairsN, seatsN, 0, null)
    const others = LN.filter(l => l.i > 0)
    t.ok(others.length === many && others.every(l => l.hit && l.minScale === 22), `เจอ ${many} คน = ยังเหลือง แต่ต้องซูมก่อน`)
    const LF = M.pickSeatLabels(sceneN, chairsN, seatsN.map((x, k) => ({ ...x, hit: k > 0 && k <= M.PICK_HIT_FORCE })), 0, null)
    t.ok(LF.filter(l => l.hit).every(l => l.minScale === undefined), `เจอ ${M.PICK_HIT_FORCE} คน = ขึ้นโดยไม่ต้องซูม`)
  })

  t.test('ตัวขับ + สี: ป้าย hit ได้คลาส "hit" ; สีพื้นเหลืองในการ์ด = สีป้ายในผัง', async () => {
    const eng = t.readText('components/seating/map3d/engine.ts')
    t.ok(/el\.className = 'm3d-lb ' \+ spec\.kind \+ \(spec\.hit \? ' hit' : ''\)/.test(eng), 'applyPick ใส่คลาส hit')
    const css = t.readText('components/seating/map3d/styles.ts')
    const rule = css.match(/\.m3d-lb\.pk\.hit\{([^}]*)\}/)
    t.ok(!!rule, 'มีกฎ .m3d-lb.pk.hit')
    const TP = await t.load('components/seating/guests/TablePicker.tsx')
    t.ok(rule && rule[1].includes(`background:${TP.HIT_BG_UI}`), `พื้น ${TP.HIT_BG_UI} ตรงกัน`)
    t.ok(rule && rule[1].includes(`border-color:${TP.HIT_RIM_UI}`), `ขอบ ${TP.HIT_RIM_UI} ตรงกัน`)
    t.ok(rule && rule[1].includes(`color:${TP.HIT_INK_UI}`), `ตัวอักษร ${TP.HIT_INK_UI} ตรงกัน`)
    const viewer = t.readText('components/seating/map3d/PickViewer.tsx')
    t.ok(/\.\.\.\(s\.hit \? \{ hit: true \} : \{\}\)/.test(viewer), 'PickViewer ส่ง hit ต่อให้ป้าย')
    const src = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(src.includes('placeholder="ค้นหาชื่อแขก หรือรหัสโต๊ะ"'), 'ช่องค้นหาบอกว่าค้นชื่อแขกได้')
    // ตรวจทาน: ผังไม่วาดป้ายใหม่ทุกตัวอักษร — Set ผูกกับรายชื่อ id ที่ตรง
    t.ok(/const hitKey = useMemo\(\(\) => guestHits\.map\(p => p\.id\)\.sort\(\)\.join\('\|'\), \[guestHits\]\)/.test(src)
      && /const hitIds = useMemo\(\(\) => new Set\(hitKey \? hitKey\.split\('\|'\) : \[\]\), \[hitKey\]\)/.test(src), 'hitIds เปลี่ยนเฉพาะเมื่อคนที่ตรงเปลี่ยน')
    // กฎค้นหาแบบ Google Sheets: ค้นชื่อเจอ = รายการไม่ซ่อนโต๊ะ (กรองเฉพาะค้นรหัสโต๊ะที่ไม่มีชื่อตรง)
    t.ok(src.includes('(q && guestHits.length === 0 ? codeMatches : filterTables(info.list, \'\'))'), 'รายการ: ค้นชื่อ = ไม่กรองโต๊ะ')
    // Enter ในรายการ: จัดเฉพาะรหัสโต๊ะตรงตัว ; ค้นชื่อ = เลื่อนไปโต๊ะ ไม่จัด
    t.ok(/if \(exact\) \{ e\.preventDefault\(\); pick\(exact\.id\); return \}/.test(src) && !/matches\.length === 1 \? matches\[0\]/.test(src), 'Enter จัดเฉพาะรหัสโต๊ะตรงตัว')
    t.ok(src.includes("'พิมพ์ชื่ออย่างน้อย 2 ตัวอักษร'"), 'พิมพ์ 1 ตัว = บอกให้พิมพ์ต่อ (ไม่ขึ้น "ไม่พบ")')
    t.ok(/searchSeated\(parties, p => words\.get\(p\.id\) \?\? \[\], q, id => info\.byId\.has\(id\), p => partyNeed\(p, kts\) > 0\)/.test(src),
      'ค้นจากแขกทุกคนในงาน · โต๊ะต้องอยู่ในผัง · ใช้ที่นั่ง (เกณฑ์เดียวกับเก้าอี้ที่ระบาย)')
  })

  t.test('การ์ดโต๊ะ (เรนเดอร์จริง): คนที่ชื่อตรงคำค้น = แถว/ช่องที่นั่งพื้นเหลือง ; คนอื่นไม่เปลี่ยน', async () => {
    const req = createRequire(path.join(t.repo, 'package.json'))
    const React = req('react')
    const { renderToStaticMarkup } = req('react-dom/server')
    const h = React.createElement
    const TP = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const rb = { id: 'tS', type: 'table', x: 5, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 4 }
    const T = { ...rb, code: 'S1', seatno: C.defaultSeatNo(rb) }
    const info = tableInfoOf({ room: { w: 20, d: 12 }, view_rot: 0, items: [T] }).byId.get('tS')
    const x = party('ทดสอบ เจอแล้ว', { table_id: 'tS', chairs: ['r1'] })
    const y = party('ทดสอบ คนอื่น', { table_id: 'tS', chairs: ['r2'] })
    const list = [x, y]
    const chairs = new Map([['r1', x], ['r2', y]])
    const card = hits => renderToStaticMarkup(h(TP.PickCard, {
      sel: { tableId: 'tS', chair: null }, t: info, fill: 2, need: 1, seats: { list, chairs }, item: T,
      movingIds: new Set(), hits, current: false, locked: false, kts: true,
      onTable() {}, onAssign() {}, onChair() {}, onClose() {}, onRemove() {}, onReplace() {},
    }))
    const bg = `background-color:${TP.HIT_BG_UI}`
    const withHit = card(new Set([x.id]))
    const count = (withHit.match(new RegExp(bg.replace(/[#]/g, '\\$&'), 'g')) ?? []).length
    t.eq(count, 2, 'ช่องที่นั่ง 1 + แถวในรายชื่อ ของคนที่ตรง = พื้นเหลือง (2 ที่)')
    const yellow = html => (html.match(new RegExp(bg.replace(/[#]/g, '\\$&'), 'g')) ?? []).length
    t.eq(yellow(card(new Set([x.id, y.id]))), 4, 'ตรง 2 คน = 4 ที่ (ทีละคน ไม่ลามไปคนอื่น)')
    // แถวในรายชื่อของคนที่ตรง: ชื่อเต็มอยู่ในแถวที่มีพื้นเหลือง
    const li = withHit.split('<li').find(part => part.includes('ทดสอบ เจอแล้ว') && part.includes('คน ·'))
    t.ok(!!li && li.includes(bg), 'แถวรายชื่อของ "ทดสอบ เจอแล้ว" = พื้นเหลือง')
    const other = withHit.split('<li').find(part => part.includes('ทดสอบ คนอื่น') && part.includes('คน ·'))
    t.ok(!!other && !other.includes(bg), 'แถวรายชื่อของคนอื่น = ไม่เหลือง')
    t.ok(yellow(card(undefined)) === 0 && yellow(card(new Set())) === 0, 'ไม่ได้ค้น = ไม่มีสีเหลือง')
  })
}
