// ===== ทดสอบผัง 3 มิติ (lib/seatingMap3d.ts) — ปุ่ม "ดู 3 มิติ" หน้าแขก + หลังร้าน =====
// สร้างฉากได้ทุกชนิดของ · ชนิดที่ไม่รู้จัก = กล่อง · หน้าแขกไม่มีของที่ซ่อน/เตา/ชื่อแขก + ข้อความถูก escape
// โต๊ะที่เน้น (กรอบ/ลาย/หมุด/เก้าอี้ของแขก) · ทิศเริ่มต้น = view_rot · ตัดชิ้นนอกจอ · ป้ายตามความสำคัญ + ชนกันแล้วหลบ
// ช่วงกันสลับ (ความคม/หลังคา/เก้าอี้แบน) · เปิดหลังคาอาคารที่มีโต๊ะของแขก · จำนวนหน้าของงานขนาดจริงไม่บวม
// + 07/12/2569 ข้อความไทยล้วน · ต่อสายกับแผนที่ 2 มิติ (ทิ้งนิ้วค้างตอนเปิด) · หน้าถูกซูม · ฉากหลังร้านช่องเดียว · ปุ่มล่องหนตอน SSR
// + 08/12/2569 หน้าแขกใช้ผัง 3 มิติในหน้าเท่านั้น (ไม่มีปุ่ม "ดู 3 มิติ" / ปุ่มสลับ) — ปุ่มกับกรอบเต็มจอเหลือแต่หลังร้าน ; ผังในหน้าทดสอบใน map3d-inline.test.mjs
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
  const M = await t.load('lib/seatingMap3d.ts')
  const I = await t.load('lib/seatingItems.ts')
  const C = await t.load('lib/seatingChairs.ts')
  const deps = { catalog: I.ITEM_CATALOG, chairSlots: C.chairSlots, chairRadius: C.chairRadius }
  const build = (items, o = {}) => M.buildScene3d({ room: o.room ?? { w: 40, d: 30 }, viewRot: o.viewRot ?? 0, items, mode: o.mode ?? 'staff', highlightId: o.highlightId ?? null, highlightLabel: o.highlightLabel ?? null, chairs: o.chairs ?? null, mates: o.mates ?? null }, deps)
  let seq = 0
  const item = (type, extra = {}) => {
    const d = I.ITEM_CATALOG[type]
    return { id: 'i' + (++seq), type, x: 20, y: 15, w: d ? d.w : 2, h: d ? d.h : 2, rot: 0, ...extra }
  }
  const table = (extra = {}) => item('table', { shape: 'rect', role: 'guest', seats: 10, w: 2.4, h: 1.4, prefix: 'A', num: 21, ...extra })
  const groupOf = (scene, i) => new RegExp('<b class="g[^"]*" data-i="' + i + '"').test(scene.worldHtml)

  t.test('ทุกชนิดของในแคตตาล็อกมีหน้าตา 3 มิติ (ไม่ตกไปกรณีไม่รู้จัก) และสร้างฉากได้', () => {
    const src = t.readText('lib/seatingMap3d.ts')
    const empty = build([])
    t.ok(empty.worldHtml.length > 0, 'ฉากว่างยังมีพื้น')
    for (const type of I.SEAT_ITEM_TYPES) {
      t.ok(src.includes("case '" + type + "'"), `ชนิด ${type} ต้องมี case ของตัวเองใน buildScene3d`)
      const it = type === 'table' ? table() : item(type, { label: type === 'label' || type === 'zone' ? 'ป้ายทดสอบ' : '' })
      const sc = build([it])
      t.eq(sc.items.length, 1, `${type}: อ่านของได้ 1 ชิ้น`)
      t.ok(sc.looks[0] && sc.looks[0] !== 'unknown', `${type}: มีหน้าตา (${sc.looks[0]})`)
      t.ok(sc.worldHtml.length > empty.worldHtml.length, `${type}: วาดอะไรสักอย่าง (พื้นหรือกล่อง)`)
      t.ok(!/NaN|undefined|Infinity/.test(sc.worldHtml), `${type}: ไม่มี NaN/undefined ใน HTML`)
      t.eq(sc.info.length, 1, `${type}: มีข้อความตอนแตะ`)
    }
    t.eq(I.SEAT_ITEM_TYPES.length, Object.keys(I.ITEM_CATALOG).length, 'แคตตาล็อกกับรายชื่อชนิดตรงกัน')
  })

  t.test('ชนิดที่ไม่รู้จัก (ผังจากเวอร์ชันใหม่) = กล่องเตี้ยธรรมดา ไม่มีป้าย ; ข้อมูลเสียข้ามไป', () => {
    const sc = build([{ id: 'u1', type: 'spaceship', x: 5, y: 5, w: 2, h: 1, rot: 0, label: 'ยาน' }])
    t.eq(sc.looks[0], 'box', 'กล่อง')
    t.ok(groupOf(sc, 0), 'มีกลุ่ม 3 มิติ')
    t.eq(sc.labels.length, 0, 'ไม่มีป้าย')
    const bad = build([{ type: 'table', x: 1, y: 1, w: 0, h: 1 }, { type: '', x: 1, y: 1, w: 1, h: 1 }, null, { type: 'tree', x: 'x', y: NaN, w: 1, h: 1 }])
    t.eq(bad.items.length, 1, 'ขนาด ≤ 0 / ไม่มีชนิด / null = ข้าม ; ตัวเลขเสีย = 0')
    t.eq([bad.items[0].x, bad.items[0].y], [0, 0], 'พิกัดเสีย = 0')
  })

  t.test('หน้าแขก: ของ pub:false ไม่มา, ไม่มีเตา, ไม่มีชื่อแขก, ข้อความ/สีถูกกรอง', () => {
    const items = [
      table({ stoves: 3, guests: ['สมชาย ใจดี'], party_name: 'คุณสมหญิง' }),
      item('kitchen', { pub: false, label: 'ครัวหลังร้าน' }),
      item('zone', { x: 10, y: 10, w: 10, h: 8, label: '<img src=x onerror=alert(1)> โซน "A"', color: 'red;background:url(x)' }),
      item('stage', { label: 'เวที</b><script>x</script>' }),
    ]
    const g = build(items, { mode: 'guest' })
    t.eq(g.items.map(i => i.type), ['table', 'zone', 'stage'], 'ครัวที่ซ่อนจากแขกไม่มา')
    t.eq(g.items[0].stoves, 0, 'ไม่มีเตา')
    t.ok(!g.worldHtml.includes('#4B5563 0 40%'), 'ไม่มีวงเตาบนโต๊ะ')
    const all = g.worldHtml + JSON.stringify(g.labels) + JSON.stringify(g.info)
    t.ok(!all.includes('สมชาย') && !all.includes('สมหญิง'), 'ไม่มีชื่อแขก')
    t.ok(!g.worldHtml.includes('<img') && !g.worldHtml.includes('<script'), 'ข้อความถูก escape ใน HTML')
    t.ok(!g.worldHtml.includes('url(x)'), 'สีที่ไม่ใช่ #RRGGBB ไม่ถูกใช้')
    t.eq(g.items[1].color, null, 'สีเสีย = null')
    const s = build(items, { mode: 'staff' })
    t.eq(s.items.map(i => i.type), ['table', 'kitchen', 'zone', 'stage'], 'หลังร้านเห็นทุกชิ้น')
    t.eq(s.items[0].stoves, 3, 'หลังร้านมีเตา')
    t.ok(s.worldHtml.includes('#4B5563 0 40%'), 'วาดวงเตาบนโต๊ะ')
    t.eq(s.hl, null, 'หลังร้านไม่มีโต๊ะเน้น')
  })

  t.test('รหัสโต๊ะ: code > prefix+num > ชื่อ ; ป้ายรหัสโต๊ะ/โต๊ะบ่าวสาว', () => {
    const sc = build([
      table({ code: 'VIP1', x: 5, y: 5 }),
      table({ prefix: 'B', num: 3, x: 10, y: 5 }),
      table({ prefix: undefined, num: undefined, name: 'โต๊ะญาติ', x: 15, y: 5 }),
      table({ role: 'head', name: 'โต๊ะบ่าวสาว', prefix: undefined, num: undefined, x: 25, y: 5 }),
    ])
    t.eq(sc.items.map(i => i.code), ['VIP1', 'B3', 'โต๊ะญาติ', 'โต๊ะบ่าวสาว'], 'รหัส')
    const codes = sc.labels.filter(l => l.kind === 'code').map(l => l.text)
    t.eq(codes, ['VIP1', 'B3', 'โต๊ะญาติ'], 'ป้ายรหัสโต๊ะ')
    t.ok(sc.labels.some(l => l.kind === 'obj' && l.text === 'โต๊ะบ่าวสาว' && l.pri > 700), 'โต๊ะบ่าวสาวเป็นป้ายของสำคัญ')
    t.eq(sc.info[1], 'โต๊ะ B3 · 10 ที่นั่ง', 'ข้อความตอนแตะโต๊ะ')
  })

  t.test('โต๊ะที่เน้น: กรอบแดงขาว + ผ้าลาย + รหัสบนโต๊ะ + หมุด "โต๊ะของคุณ · รหัส"', () => {
    const tb = table({ x: 12, y: 10 })
    const other = table({ prefix: 'A', num: 22, x: 20, y: 10 })
    const sc = build([tb, other, item('entrance', { x: 20, y: 28, main: true })], { mode: 'guest', highlightId: tb.id })
    t.ok(sc.hl, 'มีโต๊ะเน้น')
    t.eq([sc.hl.title, sc.hl.codeText, sc.hl.code], ['โต๊ะของคุณ', 'A21', 'A21'], 'หมุด')
    t.ok(sc.worldHtml.includes('stroke="#DC2626"'), 'กรอบแดงบนพื้น')
    t.ok(sc.worldHtml.includes('repeating-linear-gradient(90deg,'), 'ผ้าลายทาง')
    t.ok(/class="tcode" data-a="[^"]*">A21</.test(sc.worldHtml), 'รหัสบนโต๊ะ')
    t.ok(!sc.labels.some(l => l.kind === 'code' && l.text === 'A21'), 'โต๊ะที่เน้นไม่มีป้ายรหัสซ้ำ (ใช้หมุดแทน)')
    t.ok(sc.labels.some(l => l.kind === 'code' && l.text === 'A22'), 'โต๊ะอื่นยังมีป้ายรหัส')
    t.eq(sc.tables.map(x => sc.items[x.i].code), ['A22'], 'รายการโต๊ะที่หมุดต้องหลบ = โต๊ะอื่น')
    t.ok(sc.info[0].endsWith(' · โต๊ะของคุณ'), 'แตะโต๊ะที่เน้น = บอกว่าโต๊ะของคุณ')
    t.ok(sc.labels.some(l => l.kind === 'gate' && l.text === 'ทางเข้า'), 'หมุดทางเข้า')
    const q = build([tb], { mode: 'guest', highlightId: tb.id, highlightLabel: 'โต๊ะ A21' })
    t.eq([q.hl.title, q.hl.codeText], ['โต๊ะ A21', ''], 'หน้า QR โต๊ะ = ป้ายที่ส่งมา ไม่มีรหัสซ้ำ')
    const none = build([item('stage', { id: 'st1' })], { mode: 'guest', highlightId: 'st1' })
    t.eq(none.hl, null, 'ไอดีที่ไม่ใช่โต๊ะ = ไม่เน้น')
    const miss = build([tb], { mode: 'guest', highlightId: 'nope' })
    t.eq(miss.hl, null, 'ไม่พบโต๊ะ = ไม่เน้น')
  })

  t.test('ที่นั่งของแขก: เก้าอี้สีแดงทีละตัว + ป้าย "ที่ N" (ซูมใกล้เท่านั้น)', () => {
    const tb = table({ x: 12, y: 10 })
    const keys = C.chairSlots({ type: 'table', shape: 'rect', seats: 10, w: 2.4, h: 1.4 }).map(s => s.key)
    const sc = build([tb], { mode: 'guest', highlightId: tb.id, chairs: [{ key: keys[0], label: '1' }, { key: keys[1], label: '2' }] })
    t.eq(sc.hl.chairs.map(c => [c.key, c.label]), [[keys[0], '1'], [keys[1], '2']], 'เก้าอี้ของแขก')
    const seat = sc.labels.filter(l => l.kind === 'seat')
    t.eq(seat.map(l => l.text), ['ที่นั่ง 1, 2'], 'เก้าอี้ติดกัน = ป้ายเดียว (ป้ายแยกจะชนกันเอง)')
    const mid = { x: (sc.hl.chairs[0].x + sc.hl.chairs[1].x) / 2, y: (sc.hl.chairs[0].y + sc.hl.chairs[1].y) / 2 }
    t.near(seat[0].x, mid.x, 1e-9, 'ป้ายอยู่กึ่งกลางกลุ่ม x')
    t.near(seat[0].y, mid.y, 1e-9, 'ป้ายอยู่กึ่งกลางกลุ่ม y')
    const apart = build([tb], { mode: 'guest', highlightId: tb.id, chairs: [{ key: 'a1', label: '1' }, { key: 'a5', label: '5' }, { key: 'b1', label: '6' }] })
    t.eq(apart.labels.filter(l => l.kind === 'seat').map(l => l.text).sort(), ['ที่นั่ง 1', 'ที่นั่ง 5', 'ที่นั่ง 6'], 'เก้าอี้ห่างกัน = ป้ายแยก')
    t.eq(M.seatText(['3', '1', '2', '4', '7']), 'ที่นั่ง 1–4, 7', 'เลขเรียงกัน 3 ตัวขึ้นไปย่อเป็นช่วง')
    t.eq(M.seatText(['2', '1']), 'ที่นั่ง 1, 2', 'สองตัวคั่นจุลภาค')
    t.eq(M.seatText(['ก', '1']), 'ที่นั่ง ก, 1', 'ไม่ใช่ตัวเลข = คงลำดับเดิม')
    t.eq(M.seatGroups([{ label: '', x: 0, y: 0 }, { label: '1', x: NaN, y: 0 }]), [], 'ไม่มีเลข/พิกัดเสีย = ไม่มีป้าย')
    t.ok(seat.every(l => l.minScale >= 10), 'ป้ายเลขที่นั่งแสดงเมื่อซูมใกล้')
    t.ok(sc.worldHtml.includes('#E5484D'), 'เก้าอี้ของแขกสีแดง')
    const plain = build([tb], { mode: 'guest', highlightId: tb.id })
    t.eq(plain.hl.chairs, [], 'ไม่มีเลขที่นั่ง = ไม่มีเก้าอี้รายตัว')
    t.ok(plain.worldHtml.includes('#E5484D'), 'แต่เก้าอี้ทั้งโต๊ะเป็นสีแดง')
    const wrong = build([tb], { mode: 'guest', highlightId: tb.id, chairs: [{ key: 'zz9', label: '9' }] })
    t.eq(wrong.hl.chairs, [], 'รหัสเก้าอี้ไม่ตรง = เน้นทั้งโต๊ะ')
  })

  t.test('ทิศเริ่มต้น = view_rot ("มองจากทางเข้า") ; มุมบน = view_rot ตรง ๆ', () => {
    const items = [table({ x: 10, y: 10 }), table({ prefix: 'A', num: 2, x: 30, y: 20 })]
    for (const vr of [0, 90, 180, 270]) {
      const sc = build(items, { viewRot: vr })
      t.eq(sc.viewRot, vr, `viewRot ${vr}`)
      const phone = { vw: 390, vh: 700, W: sc.W, D: sc.D, pad: M.safePad(390, false), viewRot: vr }
      const desk = { vw: 1440, vh: 800, W: sc.W, D: sc.D, pad: M.safePad(1440, false), viewRot: vr }
      t.eq(M.openCam(sc, phone).yaw, vr + 10, `มือถือ: เอียงเพิ่ม 10° จาก view_rot ${vr}`)
      t.eq(M.openCam(sc, desk).yaw, vr + 15, `จอกว้าง: เอียงเพิ่ม 15° จาก view_rot ${vr}`)
      t.eq(M.openCam(sc, desk).tilt, 50, 'เปิดมาแบบเอียง')
      const top = M.topCam(sc, phone)
      t.eq([top.yaw, top.tilt], [vr, 0], `มุมบน view_rot ${vr}`)
      t.eq(M.yawOff(vr + 10, vr, 390), 0, 'ยังไม่หมุน')
      t.ok(M.yawOff(vr + 40, vr, 390) >= 20, 'หมุนเกิน 20° = แสดงปุ่มหันกลับ')
    }
    t.eq(build(items, { viewRot: 45 }).viewRot, 0, 'ค่าแปลก = 0')
    const tb = items[0]
    const sc = build(items, { mode: 'guest', highlightId: tb.id, viewRot: 180 })
    const cam = M.openCam(sc, { vw: 390, vh: 700, W: sc.W, D: sc.D, pad: M.safePad(390, false), viewRot: 180 })
    t.eq([cam.yaw, cam.tilt], [190, 46], 'มือถือ + มีโต๊ะ = รอบโต๊ะ เอียง 46°')
    t.ok(cam.Z <= 24, 'ไม่ซูมเกินตอนเปิด')
    const p = M.project(tb.x, tb.y, 0.8, cam, { vw: 390, vh: 700, W: sc.W, D: sc.D })
    t.ok(p && p.x > 0 && p.x < 390 && p.y > 0 && p.y < 700, 'โต๊ะของแขกอยู่ในจอตอนเปิด')
    const mc = M.mineCam(sc, cam, { vw: 390, vh: 700, W: sc.W, D: sc.D }, 36)
    t.eq([mc.tx, mc.ty], [tb.x, tb.y], 'ปุ่ม "โต๊ะของคุณ" ไปที่โต๊ะ')
    t.eq(M.mineCam(build(items), cam, { vw: 390, vh: 700, W: 40, D: 30 }, 36), null, 'ไม่มีโต๊ะเน้น = ไม่มีปุ่ม')
  })

  t.test('ตัดชิ้นนอกจอ + ด้านที่หันหนีกล้อง', () => {
    const a = table({ x: 5, y: 5 }), b = table({ prefix: 'B', num: 1, x: 95, y: 95 })
    const sc = build([a, b], { room: { w: 100, d: 100 } })
    const f = { vw: 390, vh: 700, W: 100, D: 100 }
    const st = { tx: 5, ty: 5, Z: 40, yaw: 0, tilt: 0 }
    t.eq(M.cullOff(sc.cull, st, f, M.perspOf(st, f)), [false, true], 'โต๊ะไกลนอกจอ = ไม่วาด')
    const wide = { tx: 50, ty: 50, Z: 3, yaw: 30, tilt: 40 }
    t.eq(M.cullOff(sc.cull, wide, f, M.perspOf(wide, f)), [false, false], 'ซูมออก = วาดทั้งสองโต๊ะ')
    t.eq(M.hiddenSides(0), { N: true, S: false, E: false, W: false }, 'มองไปทางเหนือ = ซ่อนด้านเหนือ')
    t.eq(M.hiddenSides(90), { N: false, S: false, E: false, W: true }, 'หมุน 90° = ซ่อนด้านตะวันตก')
  })

  t.test('ป้ายบนจอ: ความสำคัญมากวางก่อน · ป้ายที่แสดงอยู่ได้เปรียบ +30 · หลบปุ่ม · เลขที่นั่ง/รหัสเล็กเกินซ่อน', () => {
    const scene = { hl: null, items: [], buildings: [], tables: [] }
    const f = { vw: 400, vh: 400, W: 20, D: 20 }
    const st = { tx: 10, ty: 10, Z: 10, yaw: 0, tilt: 0 }
    const ctx = (hud = [], s = st) => ({ st: s, f, Pv: M.perspOf(s, f), roofOn: false, lod0: false, xray: new Set(), hud })
    const lb = (text, pri, on = false, extra = {}) => ({ spec: { i: -1, text, kind: 'obj', x: 10, y: 10, z: 0, pri, anchor: 'c', bi: -1, ...extra }, w: 60, h: 20, on, x: 0, y: 0, alt: -1 })
    let A = lb('ก', 500), B = lb('ข', 600)
    M.layoutLabels(scene, [A, B], null, ctx())
    t.eq([A.on, B.on], [false, true], 'ชนกัน = ตัวสำคัญกว่าได้ที่')
    t.near(B.x, 200 - 30, 0.5, 'วางกึ่งกลางจุด (x)')
    A = lb('ก', 590, true); B = lb('ข', 600)
    M.layoutLabels(scene, [A, B], null, ctx())
    t.eq([A.on, B.on], [true, false], 'ป้ายที่แสดงอยู่ได้เปรียบ (กันกระพริบ)')
    A = lb('ก', 500); B = lb('ข', 600, false, { x: 20 })
    M.layoutLabels(scene, [A, B], null, ctx())
    t.eq([A.on, B.on], [true, true], 'ไม่ชน = แสดงทั้งคู่')
    A = lb('ก', 900)
    M.layoutLabels(scene, [A], null, ctx([{ x0: 150, y0: 150, x1: 250, y1: 250 }]))
    t.eq(A.on, false, 'ใต้ปุ่ม/แผงบนจอ = ซ่อน')
    A = lb('ก', 900, false, { x: -30 })
    M.layoutLabels(scene, [A], null, ctx())
    t.eq(A.on, false, 'ล้นจอ = ซ่อน')
    const seat = lb('ที่ 1', 900, false, { kind: 'seat', minScale: 16 })
    M.layoutLabels(scene, [seat], null, ctx())
    t.eq(seat.on, false, 'เลขที่นั่ง: ยังไกล = ซ่อน')
    M.layoutLabels(scene, [seat], null, ctx([], { ...st, Z: 20 }))
    t.eq(seat.on, true, 'เลขที่นั่ง: ซูมใกล้ = แสดง')
    const code = lb('A1', 700, false, { kind: 'code' })
    M.layoutLabels(scene, [code], null, ctx([], { ...st, Z: 5 }))
    t.eq(code.on, false, 'รหัสโต๊ะเล็กกว่า 7 px/ม. = ซ่อน')
    const roofed = lb('ใต้หลังคา', 900, false, { bi: 0 })
    M.layoutLabels(scene, [roofed], null, { ...ctx(), roofOn: true })
    t.eq(roofed.on, false, 'ของใต้หลังคา = ซ่อน')
    M.layoutLabels(scene, [roofed], null, { ...ctx(), roofOn: true, xray: new Set([0]) })
    t.eq(roofed.on, true, 'อาคารเปิดหลังคา = แสดง')
  })

  t.test('หมุดโต๊ะของแขก: อยู่ในจอ = มีเส้นโยง ; นอกจอ = ติดขอบจอ', () => {
    const tb = table({ x: 20, y: 15 })
    const sc = build([tb, table({ prefix: 'A', num: 22, x: 23, y: 15 })], { mode: 'guest', highlightId: tb.id })
    const f = { vw: 390, vh: 700, W: sc.W, D: sc.D }
    const mine = { w: 120, h: 32, on: false, cand: -1, edge: false, px: 0, py: 0, lead: null, dot: null }
    const st = { tx: 20, ty: 15, Z: 20, yaw: 10, tilt: 40 }
    M.layoutLabels(sc, [], mine, { st, f, Pv: M.perspOf(st, f), roofOn: false, lod0: false, xray: new Set(), hud: [] })
    t.ok(mine.on && !mine.edge && mine.lead && mine.dot, 'ในจอ: หมุด + เส้นโยง + จุด')
    t.ok(mine.px >= 3 && mine.py >= 3 && mine.px + mine.w <= 387 && mine.py + mine.h <= 697, 'หมุดอยู่ในจอ')
    const far = { tx: 2, ty: 2, Z: 60, yaw: 0, tilt: 0 }
    M.layoutLabels(sc, [], mine, { st: far, f, Pv: M.perspOf(far, f), roofOn: false, lod0: false, xray: new Set(), hud: [] })
    t.ok(mine.on && mine.edge && !mine.lead, 'นอกจอ: ติดขอบจอ ไม่มีเส้นโยง')
    // เลขที่นั่งของแขกอยู่บนเก้าอี้ในกรอบโต๊ะที่เน้น → ต้องไม่ถูกกรอบนั้นบัง (ซูมใกล้แล้วเห็น "ที่ 1" "ที่ 2")
    const sc2 = build([tb], { mode: 'guest', highlightId: tb.id, chairs: [{ key: 'a1', label: '1' }, { key: 'a5', label: '5' }] })
    const seats = sc2.labels.filter(x => x.kind === 'seat').map(spec => ({ spec, w: 34, h: 18, on: false, x: 0, y: 0, alt: -1 }))
    const near = { tx: 20, ty: 15, Z: 34, yaw: 10, tilt: 40 }
    const m2 = { w: 120, h: 32, on: false, cand: -1, edge: false, px: 0, py: 0, lead: null, dot: null }
    M.layoutLabels(sc2, seats, m2, { st: near, f, Pv: M.perspOf(near, f), roofOn: false, lod0: false, xray: new Set(), hud: [] })
    t.eq(seats.map(x => [x.spec.text, x.on]), [['ที่นั่ง 1', true], ['ที่นั่ง 5', true]], 'เลขที่นั่งของแขกแสดงเมื่อซูมใกล้')
  })

  t.test('เพื่อนร่วมโต๊ะ (fix-18): ป้าย "เลข ชื่อ" ที่เก้าอี้ของเขา ; ติดกันรวมป้าย ; ข้ามของตัวเอง/ไม่มีในโต๊ะ/ซ้ำ ; ซูมใกล้แสดงครบ', () => {
    const tb = table({ x: 20, y: 15, seats: 8 })
    const mates = [
      { name: 'สมชาย', chairs: [{ key: 'a2', label: '2' }, { key: 'a3', label: '3' }] },
      { name: 'มานี', chairs: [{ key: 'a1', label: '1' }, { key: 'zz', label: '99' }, { key: 'a2', label: '2' }, { key: 'b4', label: '8' }] },
      { name: 'ต่าย', chairs: [{ key: 'b1', label: '5' }] },
      { name: '  ', chairs: [{ key: 'b2', label: '6' }] },
    ]
    const sc = build([tb, table({ prefix: 'A', num: 22, x: 30, y: 15 })], { mode: 'guest', highlightId: tb.id, chairs: [{ key: 'a1', label: '1' }], mates })
    const ml = sc.labels.filter(l => l.kind === 'mate')
    t.eq(ml.map(l => l.text).sort(), ['2–3 สมชาย', '5 ต่าย', '8 มานี'].sort(), `ข้อความป้าย ${ml.map(l => l.text)}`)
    t.ok(ml.every(l => l.i === sc.hl.i && l.pri < 900 && l.minScale === 16), 'โต๊ะที่เน้นเท่านั้น ; ต่ำกว่าเลขที่นั่งของแขกเอง ; เมื่อซูมใกล้')
    t.eq(sc.labels.filter(l => l.kind === 'seat').map(l => l.text), ['ที่นั่ง 1'], 'ที่นั่งของแขกเองยังเป็นป้ายแดงแยก')
    t.eq(build([tb], { mode: 'guest', highlightId: null, mates }).labels.filter(l => l.kind === 'mate').length, 0, 'ไม่มีโต๊ะที่เน้น = ไม่มีป้าย')
    t.eq(M.mateGroups(null, new Map(), new Map()), [], 'ไม่มีข้อมูล = ว่าง')
    // ซูมใกล้ (มือถือ 390 px) — ป้ายทุกใบขึ้น (ชนกัน = ดันเป็นแถวพร้อมเส้นโยง) ไม่ทับกัน
    const f = { vw: 390, vh: 700, W: sc.W, D: sc.D }
    const near = { tx: 20, ty: 15, Z: 54, yaw: 0, tilt: 40 }
    const lbs = sc.labels.filter(l => l.kind === 'mate' || l.kind === 'seat').map(spec => ({ spec, w: 84, h: 20, on: false, x: 0, y: 0, alt: -1 }))
    const mine = { w: 120, h: 32, on: false, cand: -1, edge: false, px: 0, py: 0, lead: null, dot: null }
    M.layoutLabels(sc, lbs, mine, { st: near, f, Pv: M.perspOf(near, f), roofOn: false, lod0: false, xray: new Set(), hud: [] })
    t.ok(lbs.every(l => l.on), `ทุกป้ายแสดง ${lbs.map(l => l.spec.text + ':' + l.on)}`)
    const hit = lbs.some((a, i) => lbs.some((b, j) => j > i && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y))
    t.ok(!hit, 'ไม่ทับกัน')
  })

  t.test('ช่วงกันสลับ: ความคมของภาพ · หลังคา/ตัดหลังคา · เก้าอี้แบน', () => {
    t.eq(M.levelsFor(3), [6, 12, 18], 'DPR 3')
    t.eq(M.levelsFor(1), [18, 36, 54], 'DPR 1')
    t.eq(M.levelsFor(0), [18, 36, 54], 'DPR เสีย = 1')
    // 09/12/2569 บอส "ต้องทำให้ซูมเข้าไปได้อีก ให้เห็นชื่อคนที่นั่งให้ครบๆ" — จาก 2 เท่า (36/54/90) เป็น 3 เท่า
    t.eq(M.zMaxFor([6, 12, 18]), 54, 'ซูมสุด = 3 เท่าของความคมสูงสุด (มือถือ DPR 3)')
    t.eq(M.zMaxFor([9, 18, 27]), 81, 'DPR 2')
    t.eq(M.zMaxFor([18, 36, 54]), 135, 'ไม่เกิน 135')
    const L = [6, 12, 18]
    t.eq(M.pickLevel(10, 0, L), 12, 'เริ่ม')
    t.eq(M.pickLevel(7, 12, L), 12, 'ยังอยู่ในช่วงเดิม (≥ ×0.55)')
    t.eq(M.pickLevel(6, 12, L), 6, 'ออกนอกช่วง = ระดับใหม่')
    t.eq(M.pickLevel(17, 12, L), 12, 'ยังอยู่ในช่วงเดิม (≤ ×1.5)')
    t.eq(M.pickLevel(19, 12, L), 18, 'ซูมเข้า = คมขึ้น')
    t.eq(M.pickLevel(80, 18, L), 18, 'สูงสุด')
    const f = { vw: 390, vh: 844, W: 50, D: 50 }
    const cam = (Z, tilt) => ({ tx: 25, ty: 25, Z, yaw: 0, tilt })
    t.eq(M.viewModes(cam(10, 45), f, { roof: false, lod0: false }), { roof: true, lod0: true, cut: false }, 'ไกล + เอียง = มีหลังคา + เก้าอี้แบน')
    t.eq(M.viewModes(cam(12, 45), f, { roof: true, lod0: true }).roof, true, 'ช่วงกลาง: เดิมมีหลังคา = ยังมี')
    t.eq(M.viewModes(cam(12, 45), f, { roof: false, lod0: false }).roof, false, 'ช่วงกลาง: เดิมไม่มี = ยังไม่มี')
    t.eq(M.viewModes(cam(20, 45), f, { roof: true, lod0: true }), { roof: false, lod0: false, cut: true }, 'ใกล้ + เอียง = ตัดหลังคา + เก้าอี้ 3 มิติ')
    t.eq(M.viewModes(cam(20, 2), f, { roof: false, lod0: false }), { roof: false, lod0: true, cut: false }, 'มุมบน = โครงเสา + เก้าอี้แบน')
  })

  t.test('เปิดหลังคา: อาคารที่มีโต๊ะของแขก + อาคารที่หลังคาบังโต๊ะ', () => {
    const bld = item('building', { x: 20, y: 12, w: 14, h: 10, label: 'ศาลา' })
    const tb = table({ x: 20, y: 12 })
    const tb2 = table({ prefix: 'A', num: 30, x: 20, y: 19.5 })
    const sc = build([bld, tb, tb2], { mode: 'guest', highlightId: tb.id })
    t.eq(sc.hl.bi, 0, 'โต๊ะอยู่ในอาคาร 0')
    t.ok(sc.bldOf[1] === 0 && sc.bldOf[2] === -1, 'อาคารของแต่ละชิ้น')
    const f = { vw: 390, vh: 700, W: sc.W, D: sc.D }
    const st = { tx: 20, ty: 15, Z: 8, yaw: 10, tilt: 45 }
    const Pv = M.perspOf(st, f)
    t.eq(Array.from(M.xrayBuildings(sc, st, f, Pv, true, new Set())), [0], 'มีหลังคา = เปิดอาคารของโต๊ะแขก')
    t.eq(M.xrayBuildings(sc, st, f, Pv, false, new Set()).size, 0, 'ไม่มีหลังคาอยู่แล้ว = ไม่ต้องเปิด')
    const sc2 = build([bld, tb2], { mode: 'guest', highlightId: tb2.id })
    const behind = { tx: 20, ty: 18, Z: 8, yaw: 180, tilt: 45 }
    const xs = M.xrayBuildings(sc2, behind, f, M.perspOf(behind, f), true, new Set())
    t.eq(Array.from(xs), [0], 'หลังคาบังโต๊ะของแขกบนจอ = เปิด')
    const front = { tx: 20, ty: 18, Z: 8, yaw: 0, tilt: 45 }
    t.eq(M.xrayBuildings(sc2, front, f, M.perspOf(front, f), true, new Set()).size, 0, 'อาคารอยู่หลังโต๊ะ = ไม่เปิด')
    const css = M.roofCss(sc, '.m3d-world')
    t.ok(css.includes('.m3d-world.rf:not(.x0) .B0 .roofg{display:block}'), 'CSS หลังคาต่ออาคาร')
  })

  t.test('งานขนาดจริง (อาคาร 2 หลัง + โต๊ะ 70 ตัว + ต้นไม้/โซน) จำนวนหน้าไม่บวม + ตัดชิ้นได้', () => {
    const items = [
      item('zone', { x: 30, y: 30, w: 56, h: 56, label: 'สนามหญ้า' }),
      item('building', { x: 18, y: 20, w: 22, h: 16, label: 'ศาลาใหญ่' }),
      item('building', { x: 44, y: 20, w: 16, h: 12, label: 'ศาลาเล็ก' }),
      item('entrance', { x: 30, y: 58, w: 4, h: 1, main: true }),
      item('stage', { x: 30, y: 6, w: 8, h: 4 }),
    ]
    for (let i = 0; i < 70; i++) items.push(table({ prefix: 'A', num: i + 1, x: 6 + (i % 10) * 5, y: 30 + Math.floor(i / 10) * 3.6, stoves: 2 }))
    for (let i = 0; i < 12; i++) items.push(item('tree', { x: 3 + i * 4.5, y: 57, w: 2.5, h: 2.5 }))
    const g = build(items, { mode: 'guest', room: { w: 60, d: 60 }, viewRot: 180, highlightId: items[20].id, chairs: [{ key: 'a1', label: '1' }] })
    t.ok(g.faces > 300 && g.faces < 2500, `หน้าทั้งฉาก ${g.faces}`)
    t.eq(g.cull.length, items.length - 1, 'ทุกชิ้นที่เป็น 3 มิติตัดได้ (ยกเว้นพื้นโซน)')
    t.ok(g.worldHtml.length < 600 * 1024, `HTML ${Math.round(g.worldHtml.length / 1024)} KB`)
    const f = { vw: 390, vh: 700, W: 60, D: 60 }
    const st = M.openCam(g, { ...f, pad: M.safePad(390, false), viewRot: 180 })
    const off = M.cullOff(g.cull, st, f, M.perspOf(st, f))
    t.ok(off.filter(Boolean).length > 0, `เปิดมาบนมือถือ (รอบโต๊ะ) ตัดชิ้นนอกจอ ${off.filter(Boolean).length} ชิ้น`)
    t.ok(!off[g.cull.findIndex(c => c.i === g.hl.i)], 'โต๊ะของแขกไม่ถูกตัด')
  })

  t.test('ข้อความอิสระ (label) ชิดโต๊ะ: ทาบนพื้นไม่ได้ = ป้ายลอยตรงจุดที่วาง (ผัง 2 มิติแสดงเสมอ) ; ที่ว่าง = ทาบนพื้น', () => {
    const a = table({ x: 10, y: 10 }), b = table({ prefix: 'A', num: 22, x: 14, y: 10 })
    const lab = item('label', { x: 12, y: 10, label: 'ฝั่งเจ้าสาว' })
    for (const mode of ['guest', 'staff']) {
      const sc = build([a, b, lab], { mode })
      const painted = sc.worldHtml.includes('>ฝั่งเจ้าสาว</text>')
      const fl = sc.labels.find(l => l.text === 'ฝั่งเจ้าสาว')
      t.ok(painted || fl, mode + ': ข้อความระหว่างโต๊ะต้องแสดง (ทาบนพื้นหรือป้ายลอย)')
      t.ok(!painted && fl && fl.kind === 'obj' && fl.anchor === 'c' && !fl.mk, mode + ': ชิดโต๊ะ = ป้ายลอย ไม่มีเครื่องหมายหมวด')
      t.eq([fl.x, fl.y], [12, 10], mode + ': ป้ายลอยอยู่ตรงจุดที่วาง')
      t.ok(fl.pri < 700 && fl.pri > 650, mode + ': รองจากรหัสโต๊ะ (700) แต่มาก่อนชื่ออาคาร/ของอื่น')
    }
    const open = build([a, lab, item('label', { x: 30, y: 25, label: 'ทางไปห้องน้ำ' })])
    t.ok(open.worldHtml.includes('>ทางไปห้องน้ำ</text>'), 'ที่ว่าง = ทาบนพื้นเหมือนเดิม')
    t.ok(!open.labels.some(l => l.text === 'ทางไปห้องน้ำ'), 'ทาแล้วไม่มีป้ายลอยซ้ำ')
    const esc = build([a, b, item('label', { x: 12, y: 10, label: '<b>x</b>' })])
    t.ok(!esc.worldHtml.includes('<b>x'), 'ข้อความไม่ถูกต่อเป็น HTML (ป้ายลอยใส่เป็น textContent)')
    t.ok(esc.labels.some(l => l.text === '<b>x</b>'), 'ป้ายลอยเก็บข้อความดิบ')
  })

  t.test('ชื่อโซนทาบนพื้นหลบโต๊ะ/ของ (ห่าง ≥ 0.25 ม. จากกรอบเผื่อ) — ผลคงที่', () => {
    const items = [item('zone', { x: 15, y: 12, w: 24, h: 18, label: 'สนามหญ้า โซน C' })]
    for (let i = 0; i < 12; i++) items.push(table({ prefix: 'C', num: i + 1, x: 6 + (i % 4) * 5, y: 7 + Math.floor(i / 4) * 5 }))
    const sc = build(items)
    t.ok(sc.paints.length >= 1, 'มีชื่อโซนทาบนพื้น')
    const p = sc.paints[0]
    const solids = sc.items.filter(it => it.type === 'table').map(it => M.bbox(it, 0.6))
    const d = Math.min(...solids.map(q => Math.hypot(Math.max(q.x0 - p.x, 0, p.x - q.x1), Math.max(q.y0 - p.y, 0, p.y - q.y1))))
    t.ok(d > 0.25, 'จุดกลางชื่อโซนไม่ทับโต๊ะ')
    t.eq(JSON.stringify(build(items).paints), JSON.stringify(sc.paints), 'สร้างซ้ำได้ผลเดิม')
  })

  t.test('"มองจากทางเข้า" เฉพาะเมื่อทิศเริ่มต้นมีทางเข้าอยู่ฝั่งใกล้กล้อง', () => {
    const items = [table({ x: 20, y: 12 }), item('entrance', { x: 20, y: 2, w: 4, h: 1, main: true })]
    t.eq(build(items, { viewRot: 180 }).fromGate, true, 'ทางเข้าอยู่ขอบบนของผัง + หมุน 180° = มองจากทางเข้า')
    t.eq(build(items, { viewRot: 0 }).fromGate, false, 'ไม่หมุน = ทางเข้าอยู่ไกลกล้อง')
    t.eq(build([items[0], item('entrance', { x: 38, y: 15, w: 1, h: 4, main: true })], { viewRot: 90 }).fromGate, true, 'ทางเข้าทางขวา + 90° (ขวาของผังลงล่างจอ) = ใช่')
    t.eq(build([items[0], item('entrance', { x: 38, y: 15, w: 1, h: 4, main: true })], { viewRot: 270 }).fromGate, false, 'ทางเข้าทางขวา + 270° = ไม่ใช่')
    t.eq(build([items[0]], { viewRot: 180 }).fromGate, false, 'ไม่มีทางเข้า = ไม่อ้าง')
  })

  t.test('หน้าแขก: เปิดมาทางเข้าอยู่ขอบล่างจอเสมอ (ไม่ขึ้นกับ view_rot) ; หลังร้าน = view_rot เดิม', () => {
    const tb = table({ x: 20, y: 15 })
    const gates = {
      top: item('entrance', { x: 20, y: 2, w: 4, h: 1, main: true }),
      bottom: item('entrance', { x: 20, y: 28, w: 4, h: 1, main: true }),
      right: item('entrance', { x: 38, y: 15, w: 1, h: 4, main: true }),
      left: item('entrance', { x: 2, y: 15, w: 1, h: 4, main: true }),
      // ทางเข้าค่อนมุมล่างขวาของห้องกว้าง: ชิดขอบล่างกว่า (เทียบครึ่งความลึก) = ขอบล่าง
      corner: item('entrance', { x: 32, y: 28, w: 4, h: 1, main: true }),
    }
    const want = { top: 180, bottom: 0, right: 90, left: 270, corner: 0 }
    const f = { vw: 390, vh: 700 }
    for (const [k, g] of Object.entries(gates)) {
      for (const vr of [0, 90, 180, 270]) {
        const sc = build([tb, g], { mode: 'guest', viewRot: vr, highlightId: tb.id })
        t.eq(sc.homeRot, want[k], `ทางเข้า${k} view_rot ${vr} → หมุน ${want[k]}`)
        t.eq(sc.fromGate, true, 'มองจากทางเข้า')
        const ctx = { ...f, W: sc.W, D: sc.D, pad: M.safePad(390, false), viewRot: sc.homeRot }
        for (const cam of [M.openCam(sc, ctx), M.tiltCam(sc, ctx), M.topCam(sc, ctx)]) {
          const pg = M.project(g.x, g.y, 0, cam, { ...f, W: sc.W, D: sc.D })
          const pc = M.project((sc.core.x0 + sc.core.x1) / 2, (sc.core.y0 + sc.core.y1) / 2, 0, cam, { ...f, W: sc.W, D: sc.D })
          t.ok(pg && pc && pg.y > pc.y, `ทางเข้า${k} (view_rot ${vr}) อยู่ล่างกลางผังบนจอ (tilt ${cam.tilt})`)
        }
        t.eq(M.yawOff(M.openCam(sc, ctx).yaw, sc.homeRot, 390), 0, 'เปิดมา = ไม่มีปุ่มหันกลับ')
      }
      const staff = build([tb, g], { mode: 'staff', viewRot: 0 })
      t.eq(staff.homeRot, 0, `หลังร้าน ทางเข้า${k} = view_rot เดิม`)
    }
    t.eq(build([tb], { mode: 'guest', viewRot: 270 }).homeRot, 270, 'ไม่มีทางเข้า = view_rot เดิม')
  })

  t.test('หมุดโต๊ะของแขกไม่อยู่ใต้ปุ่ม/ข้อความบนจอ และไม่ทับหมุดทางเข้า', () => {
    const tb = table({ x: 20, y: 15 })
    const sc = build([tb, item('entrance', { x: 20, y: 20, w: 4, h: 1, main: true })], { mode: 'guest', highlightId: tb.id })
    const f = { vw: 390, vh: 700, W: sc.W, D: sc.D }
    const st = { tx: 20, ty: 15, Z: 20, yaw: 0, tilt: 40 }
    const ctx = (hud, s = st) => ({ st: s, f, Pv: M.perspOf(s, f), roofOn: false, lod0: false, xray: new Set(), hud })
    const mk = () => ({ w: 150, h: 34, on: false, cand: -1, edge: false, px: 0, py: 0, lead: null, dot: null })
    const ov = (m, h) => m.px < h.x1 && m.px + m.w > h.x0 && m.py < h.y1 && m.py + m.h > h.y0
    const gateL = () => sc.labels.filter(l => l.kind === 'gate').map(spec => ({ spec, w: 74, h: 50, on: false, x: 0, y: 0, alt: -1 }))
    // ไม่มีปุ่มบัง: ป้ายอยู่ทิศแรก (เหนือโต๊ะ)
    let m = mk(), g = gateL()
    M.layoutLabels(sc, g, m, ctx([]))
    t.ok(m.on && !m.edge, 'ในจอ')
    t.ok(g[0].on, 'หมุดทางเข้ายังแสดง (ป้ายของแขกไม่ทับ)')
    const p = M.project(20, 15, 0.8, st, f)
    // ข้อความ/ปุ่มบังเหนือโต๊ะ + ซ้ายขวา → ป้ายต้องไปที่อื่นหรือขยับออก
    const hud = [{ x0: 0, y0: 0, x1: 390, y1: p.y - 10 }]
    m = mk()
    M.layoutLabels(sc, [], m, ctx(hud))
    t.ok(m.on && !hud.some(h => ov(m, h)), 'ป้ายไม่อยู่ใต้กล่องบนจอ')
    // บังทุกทิศรอบโต๊ะ ยกเว้นแถบล่าง → ขยับออก + เส้นโยงยังไปถึงป้าย
    const all = [{ x0: 0, y0: 0, x1: 390, y1: p.y + 110 }]
    m = mk()
    M.layoutLabels(sc, [], m, ctx(all))
    t.ok(m.on && !all.some(h => ov(m, h)), 'ทับทุกทิศ = ขยับป้ายออกจากกล่อง')
    t.ok(m.lead && m.lead.len > 0, 'ยังมีเส้นโยงไปที่ป้าย')
    const ex = m.lead.x + Math.cos(m.lead.ang * Math.PI / 180) * (m.lead.len - 3), ey = m.lead.y + Math.sin(m.lead.ang * Math.PI / 180) * (m.lead.len - 3)
    t.ok(ex >= m.px - 1 && ex <= m.px + m.w + 1 && ey >= m.py - 1 && ey <= m.py + m.h + 1, 'ปลายเส้นโยงแตะป้าย')
    // นอกจอ (ติดขอบล่าง) + ข้อความตอนแตะอยู่ล่างจอ → ป้ายอยู่เหนือข้อความ
    const below = { tx: 20, ty: 0, Z: 30, yaw: 0, tilt: 0 }
    const info = [{ x0: 40, y0: 640, x1: 350, y1: 696 }]
    m = mk()
    M.layoutLabels(sc, [], m, ctx(info, below))
    t.ok(m.on && m.edge, 'โต๊ะอยู่นอกจอ = ติดขอบ')
    t.ok(!ov(m, info[0]) && m.py + m.h <= 640, 'ติดขอบล่างแต่ไม่อยู่ใต้ข้อความ')
  })

  t.test('คำอธิบายสี: ภาษาไทย ไม่มีอีโมจิ ไอคอนเป็น SVG คงที่', () => {
    const rows = M.legendRows()
    t.eq(rows.length, 9, '9 แถว')
    t.ok(rows.every(r => r.svg.startsWith('<svg') && /[ก-๙]/.test(r.text)), 'SVG + ข้อความไทย')
    t.ok(rows.every(r => !/\p{Extended_Pictographic}/u.test(r.text)), 'ไม่มีอีโมจิ')
    t.ok(rows.some(r => r.text.startsWith('โต๊ะของคุณ')), 'มีแถวโต๊ะของคุณ')
    t.eq(M.floorSwatches().map(s => s.text), ['หญ้า', 'กรวด', 'ทางเดิน', 'ในอาคาร', 'ที่จอดรถ', 'บ่อน้ำ'], 'พื้น')
    t.eq(M.esc('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;', 'escape')
  })

  t.test('ไฟล์ฉากไม่มี import ตอนรัน + ปุ่มโหลดผัง 3 มิติแบบแยกก้อน (ไม่เรนเดอร์ฝั่งเซิร์ฟเวอร์)', () => {
    const src = t.readText('lib/seatingMap3d.ts')
    t.ok(!/^import (?!type )/m.test(src), 'lib/seatingMap3d.ts ใช้แค่ import type')
    const btn = t.readText('components/seating/map3d/Map3dButton.tsx')
    t.ok(btn.includes("import('./Map3dViewer')") && btn.includes('lazy(loadViewer)'), 'Map3dViewer โหลดแยกก้อน (React.lazy แบบเดียวกับ GuestApp)')
    t.ok((btn.match(/lazy\(loadViewer\)/g) || []).length >= 2, 'พังแล้วสร้างตัวโหลดใหม่ (React.lazy จำผลพังไว้ถาวร — กดใหม่ต้องโหลดได้โดยไม่รีเฟรช)')
    t.ok(/\.catch\(\(\) => new Promise/.test(btn), 'โหลดก้อนไม่ได้ = ลองใหม่เอง 1 ครั้ง')
    t.ok(!/from '\.\/(Map3dViewer|engine|styles)'/.test(btn) && !btn.includes("from '@/lib/seatingMap3d'"), 'ปุ่มไม่ import ตัวผังตรง ๆ (ไม่เพิ่ม JS หน้าแขก)')
    t.ok(btn.includes("CSS.supports('transform-style', 'preserve-3d')"), 'ตรวจว่ารองรับ CSS 3D')
    t.ok(btn.includes('เปิดแบบ 3 มิติไม่ได้ ใช้ผัง 2 มิติแทน'), 'ข้อความเมื่อพัง')
  })

  // ---------- 07/12/2569: ผัง 3 มิติคู่กับแผนที่ 2 มิติ (ซ่อมนิ้วค้าง) บนหน้าแขก — QA + ตรวจโค้ด ----------
  /** ข้อความที่มีอักษรไทยในโค้ด (สตริง/ข้อความ JSX — ไม่นับคอมเมนต์และ console) ที่มีคำละติน 2 ตัวขึ้นไป */
  function thaiWithLatin(src) {
    const out = []
    src.split(/\r?\n/).forEach((raw, i) => {
      const s = raw.trim()
      if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*') || /\bconsole\./.test(s)) return
      const line = raw.replace(/\/\*.*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/.*$/, '$1')
      for (const seg of line.split(/['"`<>{}]/)) {
        if (!/[฀-๿]/.test(seg)) continue
        const lat = seg.match(/[A-Za-z]{2,}/g)
        if (lat) out.push(`${i + 1}: ${lat.join(',')} :: ${seg.trim()}`)
      }
    })
    return out
  }

  t.test('ข้อความบนจอของผัง 3 มิติเป็นภาษาไทยล้วน (หน้าแขกห้ามคำอังกฤษ — เดิมคำแนะนำบนคอมพิวเตอร์มี "Ctrl")', () => {
    t.eq(thaiWithLatin("const a = 'คลิกขวาลาก หรือ Ctrl+ลาก'\n// คอมเมนต์ Ctrl ไม่นับ\nconsole.error('[map3d] เปิดไม่ได้')"), ["1: Ctrl :: คลิกขวาลาก หรือ Ctrl+ลาก"], 'ตัวตรวจเจอคำละตินในข้อความไทย (ไม่นับคอมเมนต์/console)')
    for (const f of ['components/seating/map3d/Map3dButton.tsx', 'components/seating/map3d/Map3dViewer.tsx', 'components/seating/map3d/engine.ts', 'components/seating/map3d/styles.ts',
      'components/seating/map3d/load.ts', 'components/seating/guest/GuestMap3d.tsx', 'components/seating/guest/MapBlock.tsx', 'components/seating/guest/GuestMap.tsx', 'lib/seatingMap3dGuard.ts']) {
      t.eq(thaiWithLatin(t.readText(f)), [], `${f}: มีคำภาษาอังกฤษในข้อความที่ผู้ใช้เห็น`)
    }
  })

  t.test('ต่อสายแล้ว: หน้าแขกไม่มีปุ่ม "ดู 3 มิติ" (08/12/2569) ; หลังร้านยังมีปุ่ม + กรอบเต็มจอ ; หน้าถูกซูม = กรอบตามส่วนที่เห็น ; ฉากหลังร้านช่องเดียว ; ซ่อมนิ้วค้างในผัง 3 มิติ', () => {
    // หน้าแขก: ไม่มีไฟล์ไหนใช้ปุ่ม "ดู 3 มิติ" / กรอบเต็มจอ — ผังในหน้า (GuestMap3d) เท่านั้น
    const dir = path.join(t.repo, 'components/seating/guest')
    for (const f of fs.readdirSync(dir).filter(n => /\.tsx?$/.test(n))) {
      const lines = t.readText('components/seating/guest/' + f).split(/\r?\n/).filter(l => !l.trim().startsWith('//'))
      t.ok(!lines.some(l => l.includes('Map3dButton')), `components/seating/guest/${f}: หน้าแขกห้ามใช้ปุ่ม "ดู 3 มิติ" (Map3dButton)`)
      t.ok(!lines.some(l => l.includes('ดู 3 มิติ')), `components/seating/guest/${f}: หน้าแขกห้ามมีคำ "ดู 3 มิติ"`)
    }
    const block = t.readText('components/seating/guest/MapBlock.tsx')
    t.ok(block.includes("import GuestMap3d from './GuestMap3d'") && !/import GuestMap from/.test(block), 'MapBlock ใช้ผัง 3 มิติในหน้า (ผัง 2 มิติไม่อยู่ในก้อนแผนที่)')
    const host = t.readText('components/seating/guest/GuestMap3d.tsx')
    t.ok(/lazy\(load2d\)/.test(host) && host.includes("import('./GuestMap')") && !/^import GuestMap\b/m.test(host), 'ผัง 2 มิติสำรองโหลดแยก เฉพาะตอนต้องใช้')
    t.ok(host.includes('variant="inline"') && !/<button/.test(host), 'ผังในหน้าแบบ inline ; ตัววางผังไม่มีปุ่มสลับ')
    for (const f of ['components/seating/editor/Editor.tsx', 'components/seating/editor/LayoutTab.tsx']) {
      t.ok(/<Map3dButton source=\{\{ kind: 'staff'/.test(t.readText(f)), `${f}: หลังร้านยังมีปุ่ม "ดู 3 มิติ" (กรอบเต็มจอ)`)
    }
    const btn = t.readText('components/seating/map3d/Map3dButton.tsx')
    t.ok(/setSnap\(source\)\s*\r?\n\s*try \{ onOpen\?\.\(\) \}/.test(btn), 'ปุ่มเรียก onOpen ตอนกดเปิด')
    t.ok(!/variant=/.test(btn), 'กรอบเต็มจอของหลังร้านใช้แบบเดิม (ไม่ส่ง variant)')
    t.ok(btn.includes('window.visualViewport') && /v\.scale > 1\.01/.test(btn) && btn.includes("addEventListener('scroll', onVv)") && btn.includes('style={box}'),
      'หน้าถูกถ่างซูม = กรอบวางทับส่วนที่เห็นบนจอ และตามเมื่อเลื่อน/ซูม')
    t.ok(/zoom: vv \? 1 \/ vv\.scale : undefined/.test(btn) && /\['--m3d-z' as string\]: String\(1 \/ vv\.scale\)/.test(btn) &&
      /\.m3d-bar\{[^}]*zoom:var\(--m3d-z,1\)\}/.test(t.readText('components/seating/map3d/styles.ts')),
      'หน้าถูกถ่างซูม = หัวจอ + แถบล่างย่อด้วย CSS zoom (ขนาดบนจอเท่าปกติ) ; ไม่ซูม = zoom 1')
    t.ok(/if \(!notice\) return[\s\S]{0,400}?onVv\(\)[\s\S]{0,160}?addEventListener\('scroll', onVv\)/.test(btn) &&
      /vv \? \([\s\S]{0,300}?style=\{\{ left: vv\.left, top: vv\.top, width: vv\.width, height: vv\.height \}\}[\s\S]{0,200}?role="alert"/.test(btn),
      'ข้อความแจ้งพังตอนหน้าถูกถ่างซูม = วางในส่วนที่เห็นบนจอ และตามเมื่อเลื่อน/ซูม')
    const viewer = t.readText('components/seating/map3d/Map3dViewer.tsx')
    t.ok(viewer.includes('let STAFF') && viewer.includes('SCENES.set(s.map,') && !viewer.includes('s.doc, key'), 'ฉากหลังร้านเก็บช่องเดียว (ไม่ผูกกับ doc ทุกชุดในประวัติย้อนกลับ)')
    const eng = t.readText('components/seating/map3d/engine.ts')
    t.ok(eng.includes("from '@/lib/seatingPanZoomCore'") && eng.includes('judgeTouchList(tracked, list)'), 'ผัง 3 มิติใช้ตัวจับคู่นิ้วชุดเดียวกับผัง 2 มิติ')
    t.ok(/for \(const t of \['touchstart', 'touchend', 'touchcancel'\] as const\) window\.addEventListener\(t, onTouchList, TOUCH_OPT\)/.test(eng) &&
      /window\.removeEventListener\(t, onTouchList, TOUCH_OPT\)/.test(eng), 'ฟังรายชื่อนิ้วจริงที่ window ; ถอดออกตอนปิด')
    t.ok(/tv: tver \}\)/.test(eng) && /old: p\.tv < v - 1/.test(eng), 'นิ้วเก่าจับคู่กับนิ้วที่เพิ่งวางไม่ได้ (นิ้วค้างไม่ยืมนิ้วใหม่)')
  })

  t.test('ปุ่ม "ดู 3 มิติ" ตอน SSR / ก่อนรู้ว่ารองรับ = ปุ่มล่องหนขนาดเท่ากัน (ปุ่มโผล่ทีหลังไม่ดันเนื้อหาลง) — กดไม่ได้ อ่านหน้าจอไม่เห็น', async () => {
    installTsxHooks()
    const req = createRequire(path.join(t.repo, 'package.json'))
    const React = req('react')
    const { renderToString } = req('react-dom/server')
    const { default: Map3dButton } = await import(pathToFileURL(path.join(t.repo, 'components/seating/map3d/Map3dButton.tsx')).href)
    const html = renderToString(React.createElement(Map3dButton, { source: { kind: 'staff', doc: { room: { w: 10, d: 10 }, view_rot: 0, items: [] } }, className: 'btn-x' }))
    const btns = html.match(/<button[^>]*>/g) || []
    t.eq(btns.length, 1, 'ปุ่มเดียว')
    const b = btns[0] || ''
    t.ok(b.includes('class="btn-x"') && b.includes('aria-hidden="true"') && b.includes('tabindex="-1"') && /\sdisabled=""/.test(b) && /visibility:\s*hidden/.test(b),
      `ปุ่มล่องหน คลาสเดียวกัน กดไม่ได้: ${b}`)
    t.ok(html.includes('ดู 3 มิติ') && html.includes('<svg'), 'ข้อความ + ไอคอนเดียวกับปุ่มจริง (ขนาดเท่ากัน)')
    t.ok(!html.includes('aria-haspopup'), 'ยังไม่ใช่ปุ่มจริง')
  })
}
