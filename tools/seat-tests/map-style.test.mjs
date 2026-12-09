// ===== หน้าตาผังแบบ "2 มิติ สีสันชัด (มองจากด้านบน)" — บอสเลือก 07/12/2569 =====
// ตรวจ: ชนิดชิ้นทั้ง 92 ชนิด (08/12/2569 +50) → แบบวาด/ชั้นการวาด/สีหมวด ตรงกับหมวดในแคตตาล็อก · สีไม่ซ้ำกับร้านอื่น · สีสถานะ (ว่าง/ใกล้เต็ม/เต็ม/เกิน) คงความหมาย
//       ชุดสีงานพิมพ์ (ไม่มีเงา พื้นห้องขาว พื้นผิวอ่อนลง) · คำอธิบายสี (เฉพาะหมวดที่มีในผัง ภาษาไทยล้วนบนหน้าแขก)
//       เรนเดอร์จริง (react-dom/server): ลำดับชั้น พื้น → หลังคา → ต้นไม้ → ของ → โต๊ะ · ลวดลายใช้ id ไม่ซ้ำ ทุก url(#…) มีปลายทาง
//       ชิปโต๊ะตอนย่อ · ไม่มี filter/เงาเรือง/แอนิเมชัน · ทุกชนิดวาดได้ทุกระดับซูมทั้งจอและใบพิมพ์
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { foreignPalette } from '../qa/checks.mjs'

export default async function (t) {
  installTsxHooks()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const h = React.createElement

  const Th = await t.load('lib/seatingTheme.ts')
  const { ITEM_CATALOG } = await t.load('lib/seatingItems.ts')
  const P = await t.load('components/seating/map/mapPlan.ts')
  const ItemShapeMod = await t.load('components/seating/map/ItemShape.tsx')
  const { default: ItemShape } = ItemShapeMod
  const { default: LayoutSvg } = await t.load('components/seating/map/LayoutSvg.tsx')
  const { default: MapLegend } = await t.load('components/seating/map/MapLegend.tsx')
  const { SCREEN_THEME: S, PRINT_THEME: PR, STATE_STYLE, FILL_STATES } = Th
  const TYPES = Object.keys(ITEM_CATALOG)

  const hexes = obj => {
    const out = new Set()
    const walk = v => {
      if (typeof v === 'string') { for (const m of v.matchAll(/#[0-9A-Fa-f]{6}\b/g)) out.add(m[0].toUpperCase()) }
      else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x)
    }
    walk(obj)
    return [...out]
  }
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const lum = hex => {
    const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

  // ---------------------------------------------------------------------------
  // ชนิดชิ้น → แบบวาด / ชั้น / สี
  // ---------------------------------------------------------------------------
  const CAT_KINDS = {
    tables: ['table'], ceremony: ['ceremony'], av: ['ceremony'], food: ['food'], desk: ['desk'],
    facility: ['facility', 'entrance', 'backroom'], structure: ['building', 'wall', 'pillar', 'door', 'facility', 'backroom'], other: ['zone', 'label'],
    // 08/12/2569 หมวดที่ดินและสวน (ต้นไม้/ไม้ประดับ/น้ำย้ายมาอยู่หมวดนี้) ; พิธี: ห้องแต่งตัวเจ้าสาว = ห้องหลังร้าน
    outdoor: ['zone', 'plant', 'tree', 'water', 'wall', 'door', 'building', 'pillar', 'facility'],
  }
  CAT_KINDS.ceremony = ['ceremony', 'backroom']
  t.test('ทุกชนิดในแคตตาล็อก (92) มีแบบวาด และแบบวาดตรงกับหมวดของแคตตาล็อก', () => {
    t.eq(TYPES.length, 92, 'แคตตาล็อก 92 ชนิด')
    t.eq(Object.keys(Th.TYPE_KIND).sort(), [...TYPES].sort(), 'TYPE_KIND ครบทุกชนิด ไม่เกิน')
    for (const ty of TYPES) {
      const kind = Th.mapKind({ type: ty })
      t.ok(CAT_KINDS[ITEM_CATALOG[ty].category].includes(kind), `${ty} (${ITEM_CATALOG[ty].category}) → ${kind}`)
    }
    t.eq(Th.mapKind({ type: 'ufo' }), 'facility', 'ชนิดที่ไม่รู้จัก = สิ่งอำนวยความสะดวก (สีเทา)')
    t.eq(['entrance', 'exit', 'emergency-exit'].map(x => Th.mapKind({ type: x })), ['entrance', 'entrance', 'entrance'], 'ทางเข้า/ออก = สีเขียวทางเข้า')
    t.eq(Th.mapKind({ type: 'kitchen' }), 'backroom', 'ครัว = ห้องหลังร้าน (หลังคา + ป้ายครัว)')
  })

  t.test('ชั้นการวาด: พื้นนอกอาคาร → หลังคา → พื้นในอาคาร/ครัว → ต้นไม้ → ของ → โต๊ะ/ข้อความ', () => {
    const L = Th.LAYER
    t.eq(P.layerOf('zone', false), L.ground, 'โซนนอกอาคาร = พื้น')
    t.eq(P.layerOf('zone', true), L.indoor, 'โซนในอาคาร = พื้นในอาคาร (ทับหลังคา)')
    t.eq(P.layerOf('water', false), L.ground, 'บ่อน้ำ = พื้น')
    t.eq(P.layerOf('building', false), L.roof, 'อาคาร = หลังคา')
    t.eq(P.layerOf('backroom', false), L.indoor, 'ครัว = ในอาคาร')
    t.eq([P.layerOf('tree', false), P.layerOf('plant', false)], [L.green, L.green], 'ต้นไม้/กระถาง')
    t.eq([P.layerOf('table', false), P.layerOf('label', false)], [L.top, L.top], 'โต๊ะ/ข้อความบนสุด')
    for (const k of ['ceremony', 'food', 'desk', 'facility', 'entrance', 'wall', 'pillar', 'door']) t.eq(P.layerOf(k, false), L.fixture, `${k} = ชั้นของ`)
    t.ok(L.ground < L.roof && L.roof < L.indoor && L.indoor < L.green && L.green < L.fixture && L.fixture < L.top, 'ลำดับชั้นถูก')
    t.eq(Th.isHedge({ type: 'plant', w: 6, h: 0.6 }), true, 'กระถางยาว = แนวพุ่มไม้')
    t.eq(Th.isHedge({ type: 'tree', w: 1.4, h: 1.4 }), false, 'ต้นไม้กลม ไม่ใช่พุ่ม')
  })

  t.test('พื้นผิวโซน: สีขอบที่เลือก → ในอาคาร → คำในชื่อ → โซนธรรมดา ; สีเก้าอี้ตามอักษรรหัสโต๊ะ/ชื่อโซน', () => {
    t.eq(Th.zoneSurface({ label: 'สนามหญ้า โซน A' }), 'lawn', 'หญ้า')
    t.eq(Th.zoneSurface({ label: 'ลานจอดรถ' }), 'parking', 'จอดรถ (ก่อน "ลาน")')
    t.eq(Th.zoneSurface({ label: 'ลานหน้าร้าน (กรวด)' }), 'gravel', 'ลาน')
    t.eq(Th.zoneSurface({ label: 'ทางเดินริมน้ำ' }), 'path', 'ทางเดิน')
    t.eq(Th.zoneSurface({ label: 'ฝั่งซ้าย' }), 'plain', 'ไม่มีคำบอกพื้นผิว = โซนธรรมดา')
    t.eq(Th.zoneSurface({ label: 'ฝั่งซ้าย' }, true), 'floor', 'อยู่ในอาคาร = พื้นใต้หลังคา')
    t.eq(Th.zoneSurface({ label: 'สนามหญ้า', color: S.surface.gravel.edge }), 'gravel', 'สีที่เลือกชนะคำในชื่อ')
    // 08/12/2569 ชนิดใหม่ที่วาดแบบโซน: พื้นผิวตามชนิดเลย (ไม่ต้องพึ่งคำในชื่อ) ; สีที่เลือก/อยู่ในอาคาร ยังชนะเหมือนโซน
    t.eq(['road', 'garden-path', 'lawn'].map(type => Th.zoneSurface({ type, label: 'ฝั่งซ้าย' })), ['parking', 'path', 'lawn'], 'ถนน/ทางเดินในสวน/สนามหญ้า')
    t.eq(Th.zoneSurface({ type: 'lawn' }, true), 'floor', 'สนามหญ้าในอาคาร = พื้นใต้หลังคา')
    t.eq(Th.zoneSurface({ type: 'road', color: S.surface.gravel.edge }), 'gravel', 'สีที่เลือกชนะชนิด')
    t.eq(Th.zoneSurface({ type: 'zone', label: 'ฝั่งซ้าย' }), 'plain', 'โซนธรรมดายังเหมือนเดิม')
    const road = P.mapPlan([{ id: 'r', type: 'road', x: 10, y: 10, w: 12, h: 4, rot: 0 }])
    t.ok(road.surfaces.has('parking') && !road.legendSurfaces.has('parking'), 'ถนน: มีลายพื้น (ลวดลาย) แต่ไม่ขึ้นคำอธิบาย "ลานจอดรถ"')
    const lawn = P.mapPlan([{ id: 'l', type: 'lawn', x: 10, y: 10, w: 10, h: 8, rot: 0 }])
    t.ok(lawn.legendSurfaces.has('lawn'), 'สนามหญ้าขึ้นคำอธิบาย')
    t.eq(Th.tableAccent({ role: 'guest' }, 'B12'), 'B', 'อักษรรหัสโต๊ะ')
    t.eq(Th.tableAccent({ role: 'head' }, 'A1'), 'head', 'โต๊ะบ่าวสาว')
    t.eq(Th.tableAccent({ role: 'guest' }, '12', 'สนามหญ้า โซน C ฝั่งตะวันตก'), 'C', 'ไม่มีอักษร = อักษรโซน')
    t.eq(Th.tableAccent({ role: 'guest' }, '12', 'สนามหญ้า'), 'none', 'ไม่มีทั้งคู่ = สีกลาง')
    t.eq(Th.letterAccent('Z'), Th.ZONE_LETTERS['Z'.charCodeAt(0) % 6], 'อักษรนอก A–F วนสี A–F')
  })

  // ---------------------------------------------------------------------------
  // สี
  // ---------------------------------------------------------------------------
  t.test('สีผังไม่ซ้ำกับสีธีมของร้านอื่น (NEWCUTE / ร้านเช่า / b.oncloud)', () => {
    const foreign = foreignPalette(path.join(t.repo, 'app', 'globals.css'), 'seating')
    t.ok(Object.keys(foreign).length > 20, 'อ่านสีร้านอื่นได้')
    const all = new Set([...hexes(S), ...hexes(PR), ...hexes(STATE_STYLE)])
    t.ok(all.size > 60, `มีสีให้ตรวจ ${all.size} สี`)
    const clash = [...all].filter(hx => foreign[rgb(hx).join(',')]).map(hx => `${hx} = ${foreign[rgb(hx).join(',')]}`)
    t.eq(clash, [], 'ไม่มีสีตรงกับธีมร้านอื่น')
  })

  t.test('สีหมวดแยกกันชัด: เวที ชมพู · อาหาร อำพัน · ต้อนรับ ฟ้า · สิ่งอำนวยความสะดวก เทา ; สีเก้าอี้โซน A–F ไม่ซ้ำ เห็นชัดบนท็อปโต๊ะขาว', () => {
    const fills = ['ceremony', 'food', 'desk', 'facility'].map(k => S.cat[k].fill)
    t.eq(new Set(fills).size, 4, 'พื้นหมวดไม่ซ้ำ')
    const strokes = ['ceremony', 'food', 'desk', 'facility'].map(k => S.cat[k].stroke)
    t.eq(new Set(strokes).size, 4, 'ขอบหมวดไม่ซ้ำ')
    const [cr, cg, cb] = rgb(S.cat.ceremony.fill)
    t.ok(cr > cg && cb > cg, 'เวที = ชมพู')
    const [fr, fg, fb] = rgb(S.cat.food.fill)
    t.ok(fr > fg && fg > fb, 'อาหาร = อำพัน')
    const [dr, , db] = rgb(S.cat.desk.fill)
    t.ok(db > dr, 'ต้อนรับ = ฟ้า')
    const [gr, gg, gb] = rgb(S.cat.facility.fill)
    t.ok(Math.max(gr, gg, gb) - Math.min(gr, gg, gb) < 12, 'สิ่งอำนวยความสะดวก = เทา')
    t.eq(S.table.top, '#FFFFFF', 'ท็อปโต๊ะขาว')
    const chairs = ['A', 'B', 'C', 'D', 'E', 'F', 'none', 'head'].map(k => S.chair[k][0])
    t.eq(new Set(chairs).size, 8, 'สีเก้าอี้ 8 ชุดไม่ซ้ำ')
    for (const k of Object.keys(S.chair)) {
      t.ok(contrast(S.chair[k][0], '#FFFFFF') >= 3, `เก้าอี้ ${k} ตัดกับท็อปขาว ≥ 3:1 (${contrast(S.chair[k][0], '#FFFFFF').toFixed(2)})`)
      t.ok(contrast(S.chair[k][1], '#FFFFFF') >= 4.5, `ขอบโต๊ะ ${k} (สีรหัสบนท็อป) ≥ 4.5:1`)
    }
    t.ok(contrast(S.building.plate, S.building.plateInk) >= 7, 'ป้ายชื่ออาคาร (พื้นเข้ม ตัวขาว) อ่านง่าย')
    for (const k of Th.SURFACE_KEYS) t.ok(contrast(S.surface[k].ink, S.surface[k].base) >= 4.5, `ชื่อโซน${S.surface[k].th} อ่านได้บนพื้นของมัน`)
    t.ok(contrast(S.water.ink, S.water.base) >= 4.5, 'ชื่อบ่อน้ำอ่านได้')
  })

  t.test('สีสถานะความเต็ม: ว่าง เขียว · ใกล้เต็ม อำพัน · เต็ม แดง ตัวขาว · เกิน แดงเข้ม ตัวขาว — ไม่ซ้ำกัน และไม่ซ้ำสีหมวด/สีโซน', () => {
    t.eq(FILL_STATES, ['free', 'near', 'full', 'over'], 'ครบ 4 สถานะ')
    t.eq(FILL_STATES.map(s => STATE_STYLE[s].th), ['ว่าง', 'ใกล้เต็ม', 'เต็ม', 'เกิน'], 'ชื่อไทย')
    t.eq(new Set(FILL_STATES.map(s => STATE_STYLE[s].fill)).size, 4, 'พื้นไม่ซ้ำ')
    t.eq(new Set(FILL_STATES.map(s => STATE_STYLE[s].rim)).size, 4, 'ขอบไม่ซ้ำ')
    const [r1, g1, b1] = rgb(STATE_STYLE.free.rim)
    t.ok(g1 > r1 && g1 > b1, 'ว่าง = เขียว')
    const [r2, g2, b2] = rgb(STATE_STYLE.near.rim)
    t.ok(r2 > g2 && g2 > b2, 'ใกล้เต็ม = อำพัน')
    const [r3, g3, b3] = rgb(STATE_STYLE.over.rim)
    t.ok(r3 > 2 * g3 && r3 > 2 * b3, 'เกิน = แดง')
    // 09/12/2569 บอส: "โต๊ะไหนเต็มแล้วให้ขึ้นเป็นโต๊ะสีแดง ตัวหนังสือขาวครับ" — เต็ม แดงสด · เกิน แดงเข้ม ตัวขาวทั้งคู่
    for (const s of ['full', 'over']) {
      const [rr, gg, bb] = rgb(STATE_STYLE[s].fill)
      t.ok(rr > 2 * gg && rr > 2 * bb, `${STATE_STYLE[s].th} = พื้นแดง`)
      t.eq([STATE_STYLE[s].ink, STATE_STYLE[s].dark], ['#FFFFFF', true], `${STATE_STYLE[s].th} = ตัวหนังสือขาว`)
    }
    t.ok(lum(STATE_STYLE.over.fill) < lum(STATE_STYLE.full.fill) && lum(STATE_STYLE.full.fill) < lum(STATE_STYLE.near.fill) && lum(STATE_STYLE.near.fill) < lum(STATE_STYLE.free.fill) + 1,
      'ตาบอดสีแยกได้ด้วยความสว่าง: เกิน มืดกว่า เต็ม มืดกว่า ใกล้เต็ม/ว่าง')
    for (const s of FILL_STATES) {
      t.ok(contrast(STATE_STYLE[s].ink, STATE_STYLE[s].fill) >= 4.5, `รหัสโต๊ะ/ตัวเลข "8/10" ${STATE_STYLE[s].th} อ่านได้บนพื้นสถานะ (${contrast(STATE_STYLE[s].ink, STATE_STYLE[s].fill).toFixed(2)})`)
      t.ok(contrast(STATE_STYLE[s].text, '#FFFFFF') >= 4.5, `ตัวหนังสือสถานะ${STATE_STYLE[s].th} อ่านได้บนพื้นขาว`)
      t.eq(STATE_STYLE[s].dark, STATE_STYLE[s].ink === '#FFFFFF', `${STATE_STYLE[s].th}: dark ตรงกับตัวขาว`)
    }
    const cats = new Set(['ceremony', 'food', 'desk', 'facility'].map(k => S.cat[k].fill))
    for (const s of FILL_STATES) t.ok(!cats.has(STATE_STYLE[s].fill), `พื้น${STATE_STYLE[s].th} ไม่ซ้ำสีหมวด`)
    const [cs0] = S.chairState
    const [cr, cg, cb] = rgb(cs0)
    t.ok(Math.max(cr, cg, cb) - Math.min(cr, cg, cb) < 30, 'เก้าอี้ตอนแสดงสถานะ = สีกลาง (ไม่แย่งความหมายสี)')
  })

  t.test('ชุดสีงานพิมพ์: พื้นห้องขาว ไม่มีเงา พื้นผิว/หลังคาอ่อนกว่าจอ เส้นขอบเข้มเท่าเดิม (พิมพ์ขาวดำยังแยกได้)', () => {
    t.eq(Th.mapTheme('print'), PR, 'mapTheme(print)')
    t.eq(Th.mapTheme(), S, 'ค่าเริ่มต้น = จอ')
    t.eq(PR.room.fill, '#FFFFFF', 'พื้นห้องขาว (ประหยัดหมึก)')
    t.eq([PR.building.shadow, PR.green.shadow, PR.table.shadow], [null, null, null], 'ไม่มีเงา')
    for (const k of Th.SURFACE_KEYS) {
      t.ok(lum(PR.surface[k].base) > lum(S.surface[k].base), `${S.surface[k].th} อ่อนลง`)
      t.eq(PR.surface[k].edge, S.surface[k].edge, `${S.surface[k].th} ขอบเข้มเท่าเดิม`)
      t.ok(PR.surface[k].mark !== PR.surface[k].base, `${S.surface[k].th} ยังมีลวดลาย`)
    }
    t.ok(lum(PR.building.light) > lum(S.building.light), 'หลังคาอ่อนลง')
    t.eq(PR.building.edge, S.building.edge, 'ขอบอาคารเข้มเท่าเดิม')
    t.ok(lum(PR.green.canopy) > lum(S.green.canopy), 'พุ่มไม้อ่อนลง')
    for (const k of ['ceremony', 'food', 'desk', 'facility']) {
      t.ok(lum(PR.cat[k].fill) >= lum(S.cat[k].fill), `${S.cat[k].th} อ่อนลง`)
      t.eq(PR.cat[k].stroke, S.cat[k].stroke, `${S.cat[k].th} ขอบเท่าเดิม`)
    }
    t.ok(contrast(PR.surface.parking.mark, PR.surface.parking.base) >= 2, 'เส้นช่องจอดรถยังเห็นบนกระดาษ')
  })

  t.test('สีจาง (โต๊ะอื่นตอนเน้นโต๊ะเดียว) = ผสมขาว ไม่ใช้ความโปร่งใส ; ใช้ซ้ำค่าเดิม', () => {
    t.eq(Th.softColor('#000000', 0.5), '#808080', 'ผสมครึ่ง')
    t.eq(Th.softColor('#0F7C77', 0), '#0F7C77', 't=0 เท่าเดิม')
    t.eq(Th.softColor('rgb(var(--c-brand-600))', 0.5), 'rgb(var(--c-brand-600))', 'สีตัวแปร = คงเดิม')
    t.eq(Th.mixHex('#FFFFFF', '#000000', 1), '#000000', 'mixHex')
  })

  // ---------------------------------------------------------------------------
  // คำอธิบายสี
  // ---------------------------------------------------------------------------
  const ALL_INPUT = {
    kinds: new Set(['table', 'building', 'backroom', 'water', 'tree', 'plant', 'ceremony', 'food', 'desk', 'facility', 'entrance', 'zone']),
    surfaces: new Set(['lawn', 'gravel', 'parking']),
    letters: new Set(['A', 'C']),
    hasHead: true,
  }
  const keysOf = gs => gs.map(g => [g.title, g.rows.map(r => r.key)])
  t.test('คำอธิบายสี: เฉพาะหมวดที่มีในผัง ; หน้าแขกไม่มีครัว/สีโซน ; หลังร้านแยกสีเก้าอี้ตามโซน ; หน้าจัดที่นั่ง = สีสถานะ', () => {
    t.eq(keysOf(Th.legendGroups(ALL_INPUT, 'guest', { mine: true })), [
      ['พื้นที่และสิ่งปลูกสร้าง', ['building', 'gravel', 'lawn', 'parking', 'water', 'green']],
      ['โต๊ะ', ['mine', 'tables', 'head']],
      ['จุดต่างๆ', ['ceremony', 'food', 'desk', 'facility', 'entrance']],
    ], 'หน้าแขก')
    t.eq(keysOf(Th.legendGroups(ALL_INPUT, 'staff')), [
      ['พื้นที่และสิ่งปลูกสร้าง', ['building', 'gravel', 'lawn', 'parking', 'water', 'green']],
      ['โต๊ะ', ['zone-A', 'zone-C', 'head']],
      ['จุดต่างๆ', ['ceremony', 'food', 'desk', 'facility', 'backroom', 'entrance']],
    ], 'หลังร้าน')
    const st = Th.legendGroups(ALL_INPUT, 'state')
    t.eq(st[1], { title: 'โต๊ะ', rows: FILL_STATES.map(s => ({ key: `state-${s}`, th: `โต๊ะ${STATE_STYLE[s].th}` })) }, 'หน้าจัดที่นั่ง: 4 สถานะ')
    t.eq(Th.legendGroups(ALL_INPUT, 'staff')[1].rows[0].th, `โต๊ะโซน A · เก้าอี้สี${Th.ACCENT_TH.A}`, 'ข้อความสีโซน')
    t.eq(Th.legendGroups({ kinds: new Set(), surfaces: new Set(), letters: new Set(), hasHead: false }, 'guest'), [], 'ผังว่าง = ไม่มีคำอธิบาย')
    const onlyTables = { kinds: new Set(['table']), surfaces: new Set(), letters: new Set(), hasHead: false }
    t.eq(keysOf(Th.legendGroups(onlyTables, 'staff')), [['โต๊ะ', ['tables']]], 'โต๊ะไม่มีโซน = แถวเดียว')
    for (const g of Th.legendGroups(ALL_INPUT, 'guest', { mine: true })) {
      for (const r of g.rows) t.ok(!/[A-Za-z]/.test(r.th), `หน้าแขกไม่มีอักษรอังกฤษ: ${r.th}`)
    }
  })

  t.test('แถบย่อ (มือถือ): ไม่เกิน 6 อย่าง เรียง อาคาร · ต้นไม้ · โต๊ะ · เวที · อาหาร · ห้องน้ำ', () => {
    t.eq(Th.legendStrip(ALL_INPUT).map(r => r.th), ['อาคาร', 'ต้นไม้', 'โต๊ะ', 'เวที', 'อาหาร', 'ห้องน้ำ'], 'ครบ 6')
    t.eq(Th.legendStrip({ kinds: new Set(['table', 'water']), surfaces: new Set(['lawn']), letters: new Set(), hasHead: false }).map(r => r.key),
      ['tables', 'lawn', 'water'], 'ไม่ครบ 6 = เติมสนามหญ้า/บ่อน้ำ')
    t.eq(Th.legendStrip({ kinds: new Set(), surfaces: new Set(), letters: new Set(), hasHead: false }), [], 'ว่าง')
  })

  // ---------------------------------------------------------------------------
  // เรนเดอร์จริง
  // ---------------------------------------------------------------------------
  const it = (id, type, x, y, w, h, o = {}) => ({ id, type, x, y, w, h, rot: 0, ...o })
  const ITEMS = [
    it('z-lawn', 'zone', 14, 20, 26, 14, { label: 'สนามหญ้า โซน A' }),
    it('z-park', 'zone', 34, 34, 10, 8, { label: 'ลานจอดรถ' }),
    it('pond', 'water', 34, 8, 8, 5, { label: 'บ่อน้ำ' }),
    it('hall', 'building', 14, 6, 20, 10, { label: 'อาคารจัดเลี้ยง' }),
    it('z-in', 'zone', 14, 6, 10, 6, { label: 'ห้องโถง' }),
    it('kit', 'kitchen', 30, 22, 4, 4, { label: 'ครัว' }),
    it('tree1', 'tree', 3, 30, 2, 2),
    it('hedge', 'plant', 20, 29, 8, 0.6),
    it('stage', 'stage', 14, 4, 6, 3, { label: 'เวที' }),
    it('buf', 'buffet', 6, 14, 4, 0.9, { label: 'บุฟเฟต์' }),
    it('reg', 'registration', 26, 14, 2.4, 0.8, { label: 'ลงทะเบียน' }),
    it('wc', 'restroom', 38, 22, 3, 3, { label: 'ห้องน้ำ' }),
    it('ent', 'entrance', 14, 39.5, 3, 1, { label: 'ทางเข้า', main: true }),
    it('t1', 'table', 10, 20, 1.8, 1.8, { shape: 'round', seats: 10, role: 'guest', prefix: 'A', num: 1, code: 'A1' }),
    it('t2', 'table', 16, 20, 1.8, 1.8, { shape: 'round', seats: 10, role: 'guest', prefix: 'C', num: 2, code: 'C2' }),
    it('t3', 'table', 13, 24, 2.4, 1, { shape: 'rect', seats: 8, role: 'head', code: 'โต๊ะบ่าวสาว', name: 'โต๊ะบ่าวสาว' }),
    it('lbl', 'label', 30, 30, 3, 0.8, { label: 'ข้อความ' }),
  ]
  const DOC = { room: { w: 44, d: 40 }, grid: 1, view_rot: 0, items: ITEMS }
  const html = p => renderToStaticMarkup(h(LayoutSvg, { doc: DOC, ariaLabel: 'ผัง', pxPerM: 30, ...p }))
  const idOrder = s => [...s.matchAll(/data-item-id="([^"]+)"/g)].map(m => m[1])

  t.test('ลำดับการวาด: พื้นนอก → หลังคา → พื้นในอาคาร/ครัว → ต้นไม้ → ของ → โต๊ะ/ข้อความ (ของที่อยู่บนหลังคายังเห็น)', () => {
    const order = idOrder(html({}))
    const pos = id => order.indexOf(id)
    t.eq(order.length, ITEMS.length, 'ทุกชิ้นวาดครั้งเดียว')
    t.ok(pos('z-lawn') < pos('hall') && pos('pond') < pos('hall') && pos('z-park') < pos('hall'), 'พื้นนอกอาคารอยู่ใต้หลังคา')
    t.ok(pos('hall') < pos('z-in') && pos('hall') < pos('kit'), 'พื้นในอาคาร/ครัววาดทับหลังคา')
    t.ok(pos('kit') < pos('tree1') && pos('z-in') < pos('hedge'), 'ต้นไม้ทับพื้น')
    t.ok(pos('tree1') < pos('stage') && pos('hedge') < pos('buf'), 'ของทับต้นไม้')
    t.ok(['stage', 'buf', 'reg', 'wc', 'ent'].every(id => pos(id) < pos('t1')), 'โต๊ะอยู่บนสุด')
    t.ok(pos('t3') < pos('lbl') || pos('lbl') > pos('stage'), 'ข้อความอยู่ชั้นบน')
  })

  t.test('ลวดลายพื้นผิว: id ไม่ซ้ำแม้มีหลายผังในหน้าเดียว ; ทุก url(#…) มีปลายทาง ; ไม่มี filter/เงาเรือง/แอนิเมชัน', () => {
    const two = renderToStaticMarkup(h(React.Fragment, null,
      h(LayoutSvg, { doc: DOC, ariaLabel: 'ผัง 1', pxPerM: 30 }),
      h(LayoutSvg, { doc: DOC, ariaLabel: 'ผัง 2', pxPerM: 30, variant: 'print' }),
      h(MapLegend, { items: ITEMS, mode: 'staff' })))
    const ids = [...two.matchAll(/<pattern id="([^"]+)"/g)].map(m => m[1])
    t.ok(ids.length >= 8, `มีลวดลาย ${ids.length} ชุด`)
    t.eq(new Set(ids).size, ids.length, 'id ลวดลายไม่ซ้ำ')
    const refs = [...two.matchAll(/url\(#([^)"]+)\)/g)].map(m => m[1])
    t.ok(refs.length > 0, 'มีการใช้ลวดลาย')
    t.eq([...new Set(refs.filter(r => !ids.includes(r)))], [], 'ทุก url(#…) มีปลายทาง')
    for (const s of [two, html({ variant: 'print' })]) {
      t.ok(!/filter[=:]|drop-shadow|<animate|animate-|glow/i.test(s), 'ไม่มี filter/เงาเรือง/แอนิเมชัน')
    }
    const one = html({})
    for (const k of ['lawn', 'parking', 'floor', 'water']) t.ok(new RegExp(`<pattern id="[^"]+-${k}"`).test(one), `ลวดลาย ${k}`)
    t.ok(!/<pattern id="[^"]+-bank"/.test(one), 'ไม่สร้างลวดลายที่ผังไม่ใช้')
  })

  t.test('ลวดลายตามซูม: ตั้งแต่ 9 พิกเซล/เมตร = ละเอียด ; 4–9 (ดูทั้งผังบนมือถือ) = ลายหยาบ ; ต่ำกว่า 4 = สีพื้น (หญ้าเหลือแถบสลับ) ; ใบพิมพ์ลายละเอียดเสมอ ; ทุก url(#…) ยังมีปลายทาง ; ไม่มี <g rotate> ห่อข้อความ', () => {
    t.eq([P.PATTERN_MIN_PX, P.PATTERN_FINE_PX], [4, 9], 'เกณฑ์ 4 / 9 พิกเซล/เมตร')
    t.eq(['lawn', 'dance', 'gravel', 'floor', 'parking', 'water'].map(k => P.patternOn(k, 3)), [true, true, false, false, false, false], 'รูปย่อ: เหลือหญ้า/ฟลอร์เต้นรำ')
    t.eq(['gravel', 'floor', 'parking', 'water'].every(k => P.patternOn(k, 5)), true, 'ดูทั้งผังบนมือถือ (5 พิกเซล/เมตร) = มีลาย')
    t.eq(['gravel', 'floor', 'parking', 'water'].every(k => P.patternOn(k, 3, 'print')), true, 'ใบพิมพ์ = ลวดลายครบทุกขนาด (พิมพ์ขาวดำ)')
    t.eq([3, 4, 5.7, 8.9, 9, 30].map(px => P.patternGrade(px)), ['off', 'coarse', 'coarse', 'coarse', 'fine', 'fine'], 'ขนาดลายบนจอ')
    t.eq([3, 5.7].map(px => P.patternGrade(px, 'print')), ['fine', 'fine'], 'ใบพิมพ์ = ลายละเอียด')
    const patBody = (s, k) => { const i = s.indexOf(`-${k}"`); return i < 0 ? '' : s.slice(i, s.indexOf('</pattern>', i)) }
    const patSize = (s, k) => { const m = new RegExp(`<pattern id="[^"]+-${k}"[^>]*width="([0-9.]+)"`).exec(s); return m ? +m[1] : 0 }
    const fineHtml = html({ pxPerM: 30 })
    for (const px of [3, 5, 8.9, 9, 30]) {
      for (const variant of ['screen', 'print']) {
        const s = html({ pxPerM: px, variant })
        const ids = [...s.matchAll(/<pattern id="([^"]+)"/g)].map(m => m[1])
        const refs = [...s.matchAll(/url\(#([^)"]+)\)/g)].map(m => m[1])
        t.eq([...new Set(refs.filter(r => !ids.includes(r)))], [], `${variant} @${px}: ทุก url(#…) มีปลายทาง`)
        const grade = variant === 'print' || px >= 9 ? 'fine' : px >= 4 ? 'coarse' : 'off'
        const on = grade !== 'off'
        t.eq(['parking', 'floor', 'water'].map(k => ids.some(i => i.endsWith(`-${k}`))), [on, on, on], `${variant} @${px}: ลวดลายพื้น ${on ? 'มี' : 'ไม่มี'}`)
        t.ok(ids.some(i => i.endsWith('-lawn')), `${variant} @${px}: สนามหญ้ายังเป็นแถบสลับสี`)
        t.eq(patBody(s, 'lawn').includes('<path'), on, `${variant} @${px}: จุด/ขีดในหญ้า ${on ? 'มี' : 'ไม่มี'}`)
        if (grade === 'coarse') {
          // ลายหยาบ: ช่องลายใหญ่กว่าลายละเอียด (เส้น/จุดห่างขึ้น อ่านออกเป็นพื้นผิวไม่ใช่สีเทาเปื้อน)
          t.ok(['parking', 'floor'].some(k => patSize(s, k) > patSize(fineHtml, k)), `${variant} @${px}: ลายหยาบช่องใหญ่ขึ้น`)
        }
      }
    }
    // ข้อความ/ป้ายที่หมุนกลับให้ตั้งตรง: ใส่ transform ที่ตัวชิ้นเอง ไม่ห่อ <g> เพิ่ม (ลดจำนวนโหนดตอนผังหมุน)
    const rot = renderToStaticMarkup(h(LayoutSvg, { doc: { ...DOC, view_rot: 90 }, ariaLabel: 'ผัง', pxPerM: 30 }))
    t.ok(/<text[^>]*transform="rotate\(-90\)/.test(rot), 'ข้อความหมุนกลับที่ตัว <text>')
    t.ok(!/<g transform="rotate\(-90\)"><text/.test(rot), 'ไม่มี <g> ห่อข้อความชิ้นเดียว')
  })

  t.test('สีบนผังจริง: หมวด/เก้าอี้โซน/พื้นผิว ; ใบพิมพ์ไม่มีเงาและพื้นห้องขาว', () => {
    const s = html({})
    for (const c of [S.cat.ceremony.stroke, S.cat.food.stroke, S.cat.desk.stroke, S.cat.facility.stroke, S.entrance.stroke, S.chair.A[0], S.chair.C[0], S.chair.head[0], S.green.canopy, S.building.edge, S.room.fill]) {
      t.ok(s.includes(c), `มีสี ${c}`)
    }
    const p = html({ variant: 'print' })
    t.ok(!p.includes(S.building.shadow) && !p.includes(S.table.shadow) && !p.includes(S.green.shadow), 'ใบพิมพ์ไม่มีเงา')
    t.ok(p.includes(`fill:${PR.room.fill}`), 'ใบพิมพ์พื้นห้องขาว')
    t.ok(p.includes(PR.chair.A[0]) && !p.includes(S.chair.A[0]), 'ใบพิมพ์เก้าอี้สีอ่อน (ประหยัดหมึก)')
  })

  t.test('หน้าจัดที่นั่ง (fills): พื้นโต๊ะ/ขอบ/ตัวเลขเป็นสีสถานะ เก้าอี้สีกลาง', () => {
    const fills = new Map([
      ['t1', { seats: 10, fill: 2, free: 8, state: 'free' }],
      ['t2', { seats: 10, fill: 9, free: 1, state: 'near' }],
      ['t3', { seats: 8, fill: 9, free: -1, state: 'over' }],
    ])
    const s = html({ fills, showFillText: true })
    for (const st of ['free', 'near', 'over']) {
      t.ok(s.includes(`fill:${STATE_STYLE[st].fill}`), `พื้น${STATE_STYLE[st].th}`)
      t.ok(s.includes(STATE_STYLE[st].rim), `ขอบ${STATE_STYLE[st].th}`)
    }
    t.ok(s.includes('2/10') && s.includes('9/10') && s.includes('9/8'), 'ตัวเลขจัดแล้ว/ที่นั่ง')
    t.ok(s.includes(S.chairState[0]), 'เก้าอี้สีกลาง')
    t.ok(!s.includes(`fill:${S.chair.A[0]}`), 'ไม่ใช้สีเก้าอี้โซน (ไม่แย่งความหมาย)')
    const pr = html({ fills, showFillText: true, variant: 'print' })
    t.eq(['2/10', '9/10', '9/8'].filter(x => !pr.includes(x)), [], 'ใบพิมพ์แปลน (ติ๊กแสดงจำนวน) มีตัวเลขใต้รหัสโต๊ะ')
    const full = renderToStaticMarkup(h(ItemShape, { item: ITEMS[13], state: 'full', detail: 30 }))
    t.ok(full.includes(STATE_STYLE.full.fill) && full.includes(STATE_STYLE.full.rim), 'เต็ม = สีหลักร้าน')
  })

  t.test('ซูมออกไกล: โต๊ะเป็นชิป (ไม่มีเก้าอี้ มีรหัส) ; ซูมใกล้: เก้าอี้ครบ', () => {
    const far = renderToStaticMarkup(h(ItemShape, { item: ITEMS[13], detail: 8, accent: 'A' }))
    t.ok(!far.includes('<circle'), 'ชิป: ไม่วาดเก้าอี้')
    t.ok(far.includes('>A1</text>'), 'ชิป: มีรหัสโต๊ะ')
    const tiny = renderToStaticMarkup(h(ItemShape, { item: ITEMS[13], detail: 2, accent: 'A' }))
    t.ok(!tiny.includes('<circle') && !tiny.includes('<text'), 'ชิปเล็กเกินรหัส 9px (ไม่ขยายชิป) = ตัวชิปอย่างเดียว')
    t.ok(far.includes(S.chair.A[0]) || far.includes(S.chair.A[1]), 'ชิป: สีโซน')
    const near = renderToStaticMarkup(h(ItemShape, { item: ITEMS[13], detail: 60, accent: 'A' }))
    t.eq((near.match(/<circle/g) ?? []).length >= 10, true, 'ใกล้: เก้าอี้ 10 ตัว')
    t.ok(near.includes('>A1</text>'), 'ใกล้: มีรหัสโต๊ะ')
  })

  t.test('ทุกชนิด × ระดับซูม × จอ/ใบพิมพ์ วาดได้ ไม่มี NaN ; ชิ้นมี data-item-id ; โต๊ะมี data-table-id', () => {
    for (const ty of TYPES) {
      const d = ITEM_CATALOG[ty]
      const item = { id: `x-${ty}`, type: ty, x: 0, y: 0, w: d.w, h: d.h, rot: 30, label: d.th, ...(ty === 'table' ? { shape: 'round', seats: 10, code: 'B7' } : {}) }
      for (const detail of [1, 6, 30, 120]) {
        for (const variant of ['screen', 'print']) {
          let s = ''
          try { s = renderToStaticMarkup(h(ItemShape, { item, detail, variant, pid: 'mpx', viewRot: 90 })) } catch (e) { t.ok(false, `${ty} @${detail} ${variant}: ${e.message}`); continue }
          if (!s.includes(`data-item-id="x-${ty}"`)) t.ok(false, `${ty} @${detail} ${variant}: ไม่มี data-item-id`)
          if (/NaN|undefined|Infinity/.test(s)) t.ok(false, `${ty} @${detail} ${variant}: มี NaN/undefined`)
          if (ty === 'table' && !s.includes('data-table-id="x-table"')) t.ok(false, 'โต๊ะต้องมี data-table-id')
          t.ok(true)
        }
      }
    }
  })

  t.test('สีหมวดของทุกชนิด (ขนาดเริ่มต้น ซูมปกติ) ตรงกับหมวด', () => {
    const expect = {
      ceremony: [S.cat.ceremony.stroke, S.ledScreen], food: [S.cat.food.stroke], desk: [S.cat.desk.stroke],
      facility: [S.cat.facility.stroke], entrance: [S.entrance.stroke], backroom: [S.building.edge, S.backroom.badge],
      building: [S.building.light, S.building.dark], wall: [S.wall], pillar: [S.pillar], door: [S.wall],
      tree: [S.green.canopy], plant: [S.green.canopy, S.green.rim], water: ['-water)', S.water.edge],
      zone: [], label: [], table: [S.chair.B[0]],
    }
    for (const ty of TYPES) {
      const d = ITEM_CATALOG[ty]
      const item = { id: `c-${ty}`, type: ty, x: 0, y: 0, w: d.w, h: d.h, rot: 0, label: d.th, ...(ty === 'table' ? { shape: 'round', seats: 10, code: 'B7' } : {}) }
      const s = renderToStaticMarkup(h(ItemShape, { item, detail: 30, pid: 'mpx' }))
      const want = expect[Th.mapKind(item)]
      if (!want.length) continue
      t.ok(want.some(c => s.includes(c)), `${ty} (${Th.mapKind(item)}) ใช้สีหมวด ${want.join('/')}`)
    }
  })

  t.test('คำอธิบายสี (เรนเดอร์): หน้าแขก = ภาษาไทยล้วน มีแถบย่อ + ปุ่มดูทั้งหมด ; หน้าจัดที่นั่ง = แถบสีสถานะ ; ไม่มีน้ำหนักฟอนต์ 500–700', () => {
    const g = renderToStaticMarkup(h(MapLegend, { items: ITEMS, mode: 'guest', mine: true, layout: 'responsive' }))
    const text = g.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    t.ok(text.includes('คำอธิบายสี') && text.includes('ดูคำอธิบายสีทั้งหมด'), 'หัวข้อ + ปุ่ม')
    t.ok(text.includes('โต๊ะของคุณ (กรอบแดง)'), 'แถวโต๊ะของแขก')
    t.ok(!/[A-Za-z]/.test(text), `ไม่มีอักษรอังกฤษ: ${text.match(/[A-Za-z]+/g)}`)
    t.ok(!/font-(medium|semibold|bold)\b/.test(g), 'ใช้แค่ 400/800')
    t.ok(!g.includes('ครัว'), 'หน้าแขกไม่มีแถวครัว')
    t.ok(g.includes('aria-expanded="false"') && g.includes('min-h-[44px]'), 'ปุ่มแตะง่าย 44px + aria-expanded')
    const q = renderToStaticMarkup(h(MapLegend, { items: ITEMS, mode: 'guest', mine: true, mineText: 'โต๊ะ A1 (กรอบแดง)' }))
    t.ok(q.includes('โต๊ะ A1 (กรอบแดง)') && !q.includes('โต๊ะของคุณ'), 'ข้อความแถวโต๊ะที่เน้นเปลี่ยนได้ (QR โต๊ะ)')
    const a = renderToStaticMarkup(h(MapLegend, { items: ITEMS, mode: 'state', layout: 'strip' }))
    const at = a.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    t.eq(['โต๊ะว่าง', 'โต๊ะใกล้เต็ม', 'โต๊ะเต็ม', 'โต๊ะเกิน'].every(w => at.includes(w)), true, `แถบสถานะ: ${at}`)
    t.ok(!a.includes('คำอธิบายสี<'), 'แถบอย่างเดียว ไม่มีหัวข้อเต็ม')
    t.eq(renderToStaticMarkup(h(MapLegend, { items: [], mode: 'guest' })), '', 'ผังว่าง = ไม่วาดอะไร')
    // แถบย่อหน้าแขก: แถวเดียว (สูง 1 แถว + ซ่อนส่วนที่ตกบรรทัด) เรียงตามความสำคัญ ; แถบสีสถานะตกบรรทัดได้
    const stripUl = g.match(/<ul class="([^"]*)" aria-label="คำอธิบายสีแบบย่อ"/)
    t.ok(!!stripUl && /\bh-\[1\.75em\]/.test(stripUl[1]) && /\boverflow-hidden\b/.test(stripUl[1]), `แถบย่อแถวเดียว: ${stripUl && stripUl[1]}`)
    const s0 = g.indexOf('>', g.indexOf('aria-label="คำอธิบายสีแบบย่อ"')) + 1
    const stripText = g.slice(s0, g.indexOf('</ul>', s0)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    t.eq(stripText.split(' '), ['อาคาร', 'ต้นไม้', 'โต๊ะ', 'เวที', 'อาหาร', 'ห้องน้ำ'], 'ลำดับแถบย่อ')
    const stateUl = a.match(/<ul class="([^"]*)" aria-label="คำอธิบายสีแบบย่อ"/)
    t.ok(!!stateUl && !/overflow-hidden/.test(stateUl[1]), 'แถบสีสถานะไม่ซ่อนอะไร (4 สถานะเห็นครบ)')
    // แผงแคบ (แผงขวาของตัวแก้ผัง) = คอลัมน์เดียว ; ค่าเริ่มต้น = 2 คอลัมน์เมื่อจอ ≥ 420px
    const wide = renderToStaticMarkup(h(MapLegend, { items: ITEMS, mode: 'staff' }))
    const narrow = renderToStaticMarkup(h(MapLegend, { items: ITEMS, mode: 'staff', narrow: true }))
    t.ok(wide.includes('[@media(min-width:420px)]:grid-cols-2'), 'ค่าเริ่มต้น 2 คอลัมน์บนจอกว้าง')
    t.ok(!narrow.includes('grid-cols-2'), 'narrow = คอลัมน์เดียวเสมอ')
    t.ok(narrow.includes('ครัว หลังร้าน') && narrow.includes(`โต๊ะโซน A · เก้าอี้สี${Th.ACCENT_TH.A}`), 'หลังร้าน: แถวครัว + สีเก้าอี้แยกโซน')
  })

  t.test('โต๊ะชื่อภาษาไทยที่ชื่อไม่พอดีในตัวโต๊ะ (ป้ายแปะข้างโต๊ะ) ยังมีตัวเลข "จัดแล้ว/ที่นั่ง" ในตัวโต๊ะ ทั้งจอและใบพิมพ์', () => {
    const head = ITEMS.find(i => i.id === 't3')
    const f = { fill: 9, seats: 8 }
    for (const [detail, variant] of [[30, 'print'], [14, 'screen'], [12, 'screen']]) { // 12 = ชิป (เก้าอี้ < 6px)
      const s = renderToStaticMarkup(h(ItemShape, { item: head, state: 'over', fill: f, detail, variant, accent: 'head' }))
      t.ok(s.includes('>9/8</text>'), `${variant} @${detail}px/ม.: มีตัวเลข 9/8`)
      t.ok(!s.includes('>โต๊ะบ่าวสาว</text>') || P.tableNameFits('โต๊ะบ่าวสาว', 1, 2.4, P.textPx(detail, variant)), 'ชื่อไม่พอดี = ไม่วาดชื่อเบียดในตัวโต๊ะ')
    }
  })

  t.test('รอบแก้ 07/12: สีที่เลือกในตัวแก้ผังใช้จริงทุกชนิด · สีสถานะไม่ซ้ำ + ขอบ "เกิน" หนาขึ้น · เลขบนเก้าอี้อ่านออก ≥ 4.5:1', () => {
    const one = (ty, extra) => { const d = ITEM_CATALOG[ty]; return renderToStaticMarkup(h(ItemShape, { item: { id: `p-${ty}`, type: ty, x: 0, y: 0, w: d.w, h: d.h, rot: 0, label: d.th, ...extra }, detail: 30, pid: 'mpx' })) }
    const C = '#7A3EC8'
    t.ok(one('building', { color: C }).includes(Th.roofTheme(S, C, 'screen').light), 'อาคาร: หลังคาสีที่เลือก')
    t.ok(one('water', { color: C }).includes(Th.waterTheme(C, 'screen').base), 'บ่อน้ำ: สีที่เลือก')
    t.ok(one('tree', { color: C }).includes(Th.greenTheme(S, C, 'screen').canopy), 'ต้นไม้: สีที่เลือก')
    for (const ty of ['wall', 'pillar', 'door']) t.ok(one(ty, { color: C }).includes(C), `${ty}: สีที่เลือก`)
    t.ok(!one('wall', {}).includes(C) && one('wall', {}).includes(S.wall), 'ไม่เลือกสี = สีเดิมของแบบ')
    t.eq(new Set(FILL_STATES.map(k => STATE_STYLE[k].fill)).size, FILL_STATES.length, 'สีพื้นสถานะไม่ซ้ำกัน')
    t.eq(new Set(FILL_STATES.map(k => STATE_STYLE[k].rim)).size, FILL_STATES.length, 'สีขอบสถานะไม่ซ้ำกัน')
    t.ok(Th.stateRimBoost('over') > 0 && Th.stateRimBoost('free') === 0, 'ขอบ "เกิน" หนาขึ้น (ไม่พึ่งสีอย่างเดียว)')
    const { chairInk } = ItemShapeMod
    for (const [k, [cf, cr]] of Object.entries(S.chair)) {
      const soft = Th.softColor(cf, 0.55)
      t.ok(contrast(chairInk(cr), soft) >= 4.5, `เลขบนเก้าอี้สีอ่อน โซน ${k}: ${contrast(chairInk(cr), soft).toFixed(2)}`)
    }
    for (const [k, [cf, cr]] of Object.entries(PR.chair)) {
      t.ok(contrast(chairInk(cr), cf) >= 4.5, `ใบพิมพ์ เลขบนเก้าอี้ โซน ${k}: ${contrast(chairInk(cr), cf).toFixed(2)}`)
    }
  })

  t.test('หน้าแขกถ่างนิ้ว: ตัวอักษรที่ซ่อนได้มี class zoom-hide (ป้ายโซน/รหัสชิป/ชื่อของ/ทางเข้า) ; กรอบ/ป้ายโต๊ะของคุณ + เลขเก้าอี้ไม่ซ่อน ; zooming → data-zooming', () => {
    const far = html({ pxPerM: 5.7, highlightId: 't1', highlightTone: 'red' })
    t.ok(/<g class="zoom-hide"[^>]*aria-hidden="true"/.test(far), 'ป้ายชื่อโซน/อาคารทั้งกลุ่ม')
    t.ok(/<text class="zoom-hide"[^>]*>ทางเข้า<\/text>/.test(far), 'คำว่า "ทางเข้า"')
    t.ok(/<text class="zoom-hide"[^>]*>(A1|C2)<\/text>/.test(far), 'รหัสบนชิปโต๊ะ')
    t.ok(/>โต๊ะของคุณ<\/text>/.test(far) && !/<text class="zoom-hide"[^>]*>โต๊ะของคุณ/.test(far), 'ป้ายโต๊ะของคุณไม่ซ่อน')
    t.ok(!far.includes('data-zooming'), 'ปกติไม่มี data-zooming')
    t.ok(html({ pxPerM: 5.7, zooming: true }).includes('data-zooming=""'), 'zooming → data-zooming')
    const near = renderToStaticMarkup(h(ItemShape, { item: { ...ITEMS[13], seatno: { labels: { r1: '1' } } }, detail: 80, accent: 'A', chairMarks: { r1: { tone: 'mine', label: '1' } } }))
    t.ok(/<text(?![^>]*zoom-hide)[^>]*>1<\/text>/.test(near), 'เลขเก้าอี้ของแขกไม่ซ่อน')
  })

  t.test('รหัสโต๊ะบนชิปตอนดูทั้งผัง: ผังหมุน 0/90/180/270 ได้รหัสครบเท่ากัน (รหัสยาวแยก 2 บรรทัดแทนการหาย)', () => {
    const tabs = []
    for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) {
      const n = r * 8 + c + 1
      tabs.push(it(`g${n}`, 'table', 3 + c * 2.6, 3 + r * 2.6, 1.8, 1.8, { shape: 'round', seats: 10, role: 'guest', prefix: 'A', num: n, code: `A${n}` }))
    }
    const doc = { room: { w: 24, d: 18 }, grid: 1, view_rot: 0, items: tabs }
    const counts = [0, 90, 180, 270].map(rot => {
      const s = renderToStaticMarkup(h(LayoutSvg, { doc: { ...doc, view_rot: rot }, ariaLabel: 'ผัง', pxPerM: 14 }))
      return new Set([...s.matchAll(/>(A\d+)<\/text>/g)].map(m => m[1])).size
    })
    t.ok(counts[0] > 0, `มีรหัส ${counts}`)
    t.eq(new Set(counts).size, 1, `ทุกมุมหมุนได้รหัสเท่ากัน: ${counts}`)
  })

  t.test('คำอธิบายสี: ช่องสีไม่รับการลากวาง/แตะ (pointer-events:none) ; หน้าแขกไม่มีห้องน้ำ = "บริการ" ; ชื่อโซนจากรหัสโต๊ะ', () => {
    const s = renderToStaticMarkup(h(MapLegend, { items: ITEMS, mode: 'staff' }))
    const svgs = [...s.matchAll(/<svg[^>]*>/g)].map(m => m[0])
    t.ok(svgs.length > 0 && svgs.every(x => /pointer-events:none/.test(x)), `ทุกช่องสี pointer-events:none (${svgs.length})`)
    const noWc = ITEMS.filter(i => i.type !== 'restroom').concat([it('smk', 'smoking', 40, 30, 2, 2, { label: 'ที่สูบบุหรี่' })])
    const g = renderToStaticMarkup(h(MapLegend, { items: noWc, mode: 'guest', layout: 'responsive' }))
    t.ok(!g.includes('ห้องน้ำ') && g.includes('บริการ'), 'ไม่มีห้องน้ำในผัง = ไม่บอกแขกว่าห้องน้ำ')
    t.ok(s.includes('โต๊ะโซน A') && s.includes('โต๊ะโซน C'), 'ชื่อโซนตามอักษรรหัสโต๊ะ')
  })

  // ---------------------------------------------------------------------------
  // รอบแก้ก่อนขึ้นจริง 07/12/2569 (ตรวจรวมผังสีแบบ 1 + ผัง 3 มิติ)
  // ---------------------------------------------------------------------------
  const { default: TableSheetDoc } = await t.load('components/seating/print/TableSheetDoc.tsx')
  const PM = await t.load('components/seating/print/printModel.ts')
  const LS = await t.load('components/seating/map/LayoutSvg.tsx')
  const { colorPick } = await t.load('components/seating/editor/PropertiesPanel.tsx')
  const seatLabels = { a1: 'L1', a2: 'L2', a3: 'L3', b1: 'L4', b2: 'L5', b3: 'L6' }
  const lawnC = it('zc', 'zone', 20, 20, 20, 20, { label: 'สนามหญ้า โซน C ฝั่งตะวันตก' })
  // โต๊ะยาวไม่มีเลข/ชื่อ แต่มีเลขที่นั่ง (แบบโต๊ะยาว 18 ที่ของงานจริง 11/12) อยู่ในโซน C
  const longT = it('long', 'table', 20, 20, 4, 1, { shape: 'rect', role: 'guest', seats: 6, seatno: { scheme: 'sides', start: 'a1', dir: 'cw', first: 1, prefix: 'L', labels: seatLabels } })
  const sheetEvent = items => ({ id: 'e', slug: 's', name1: 'นุ่น', name2: 'บอส', event_date: '2026-12-11', layout: { v: 1, room: { w: 40, d: 40 }, grid: 1, view_rot: 0, items } })

  t.test('ใบสรุปต่อโต๊ะ: ผังที่นั่งของโต๊ะไม่มีอักษรรหัสในโซน C = สีเก้าอี้ C เหมือนแปลน/หน้าแขก/ลงทะเบียน (เดิมสีกลาง)', () => {
    const ev = sheetEvent([lawnC, longT])
    t.eq(P.mapPlan(ev.layout.items).byId.get('long').accent, 'C', 'ผังทั้งงาน: โต๊ะนี้สี C')
    const s = renderToStaticMarkup(h(TableSheetDoc, { event: ev, parties: [], tables: PM.tableInfos(ev), printedAt: new Date('2026-12-07T10:00:00Z') }))
    const count = hex => s.split(hex).length - 1
    t.eq(count(PR.chair.C[0]), 6, 'เก้าอี้ 6 ตัวสี C (ใบพิมพ์)')
    t.eq(count(PR.chair.none[0]), 0, 'ไม่มีเก้าอี้สีกลาง')
  })

  t.test('แปลนพิมพ์: ป้ายขนาดห้องด้านบน/ซ้ายอยู่ในกรอบมุมมอง (เดิม "30 ม." ด้านบนขาดครึ่งตัว) ; มุมมองที่ส่งมาเอง/ไม่แสดงขนาดห้อง = เหมือนเดิม', () => {
    const vbOf = s => s.match(/<svg[^>]*viewBox="([^"]+)"/)[1].split(' ').map(Number)
    const fit = vbOf(html({ variant: 'print' }))
    const s = html({ variant: 'print', showDimensions: true })
    const [x, y, w, hgt] = vbOf(s)
    const top = s.match(/<text x="22" y="([-\d.]+)"[^>]*font-size="([\d.]+)"[^>]*>44 ม\.<\/text>/)
    t.ok(!!top, 'มีป้าย "44 ม." ด้านบน')
    const fs = Number(top[2])
    t.eq(fs, LS.dimsFontSize(fit[2]), 'ขนาดตัวอักษรเท่าเดิม (ตามมุมมองที่ fit)')
    // ตัวอักษรสูงราว 1.1 เท่าของขนาดเหนือเส้นฐาน (ฟอนต์ไทย) — ขอบบนของมุมมองต้องสูงกว่านั้น
    t.ok(y <= Number(top[1]) - fs * 1.2, `ขอบบน ${y} เหนือยอดตัวอักษร ${Number(top[1]) - fs * 1.1}`)
    t.ok(x <= -fs * 1.8, `ขอบซ้าย ${x} พอสำหรับป้ายด้านซ้าย (หมุน 90°)`)
    t.ok(x + w >= fit[0] + fit[2] - 1e-6 && y + hgt >= fit[1] + fit[3] - 1e-6, 'ผังทั้งหมดยังอยู่ในกรอบ')
    t.eq(vbOf(html({ variant: 'print', showDimensions: true, viewBox: { x: 1, y: 2, w: 30, h: 20 } })), [1, 2, 30, 20], 'ส่งมุมมองมาเอง (รูปผัง/ตัวแก้ผัง) = ไม่เปลี่ยน')
    t.eq(LS.roomForDims({ x: -5, y: -6, w: 50, h: 50 }, 1), { x: -5, y: -6, w: 50, h: 50 }, 'มีที่พออยู่แล้ว = ไม่เปลี่ยน')
  })

  t.test('ป้ายเลขโต๊ะ: ไม่พิมพ์โต๊ะที่ไม่มีทั้งเลขและชื่อ (เดิมป้าย "-" ตัวใหญ่เหมือนแถบดำ) ; โต๊ะชื่ออย่างเดียวยังพิมพ์', () => {
    const named = it('head', 'table', 10, 10, 2.4, 1, { shape: 'rect', role: 'head', seats: 2, name: 'โต๊ะบ่าวสาว' })
    const coded = it('a1', 'table', 30, 30, 1.8, 1.8, { shape: 'round', seats: 10, role: 'guest', prefix: 'A', num: 1 })
    const ev = sheetEvent([lawnC, longT, named, coded])
    const all = PM.tableInfos(ev)
    t.eq(all.length, 3, 'โต๊ะทั้งหมด 3')
    t.eq(PM.signTables(all).map(x => x.table.id).sort(), ['a1', 'head'], 'พิมพ์ป้ายเฉพาะโต๊ะที่มีเลข/ชื่อ')
    const tab = t.readText('components/seating/print/PrintTab.tsx')
    t.ok(tab.includes('signTables(tables)') && tab.includes('signable.map(t =>') && !tab.includes("{t.code || '-'}"), 'แท็บพิมพ์: รายการ/ปุ่มเลือกโต๊ะของป้ายใช้ signTables')
  })

  t.test('ตัวแก้ผัง: เลือกสีแล้ว change ซ้ำด้วยสีเดิม (ตัวเล็ก/ตัวใหญ่) ไม่บันทึกซ้ำ — ย้อนกลับครั้งแรกได้ผลทันที', () => {
    t.eq(colorPick(undefined, '#aabbcc'), '#AABBCC', 'สีใหม่ = ตัวใหญ่')
    t.eq(colorPick('#AABBCC', '#aabbcc'), null, 'change ซ้ำหลัง input (เบราว์เซอร์คืนตัวเล็ก) = ไม่บันทึก')
    t.eq(colorPick('#aabbcc', '#AABBCC'), null, 'ตัวเล็ก/ใหญ่ไม่ต่างกัน')
    t.eq(colorPick('#AABBCC', '#aabbcd'), '#AABBCD', 'สีต่าง = บันทึก')
    const src = t.readText('components/seating/editor/PropertiesPanel.tsx')
    t.ok(/const c = colorPick\(value, e\.target\.value\)\s+if \(c\) onChange\(c\)/.test(src), 'ช่องเลือกสีใช้ colorPick')
  })
}
