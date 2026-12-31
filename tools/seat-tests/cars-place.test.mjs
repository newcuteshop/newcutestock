// ===== ร้านเช่ารถ: ปักหมุดที่รับ-คืนรถ อ่านลิงก์ Google Maps และค้นหาสถานที่ (ไม่แตะเน็ต/ฐานข้อมูล) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-place
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })
const PIN = 'https://www.google.com/maps/search/?api=1&query=13.988952,100.618440'

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      const from = context.parentURL ?? ''
      if (specifier === 'next/dynamic') return js('export default()=>()=>null')
      if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
      if (specifier === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useRouter=()=>({refresh(){},push(){},replace(){}})')
      if (from.includes('/place-link/')) {
        if (specifier === '@/lib/supabase/server') return js('export const createClient=()=>({rpc:async f=>({error:globalThis.__place.denied?{message:"no"}:null,data:{f}})})')
        if (specifier === 'next/server') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/server.js')).href, context)
      }
      return next(specifier, context)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react'), { renderToStaticMarkup } = require('react-dom/server')
  const P = await t.load('lib/carsPlace.ts'), S = await t.load('lib/placeSearch.ts')
  const short = (o) => [o.at && [o.at.lat, o.at.lng], o.cid, o.name]

  t.test('อ่านลิงก์: ใช้หมุดของสถานที่ ไม่ใช้กลางจอของคนแชร์', () => {
    const g = 'https://www.google.com/maps'
    const rows = [
      [`${g}/place/Tai+Tours/@13.72,100.5672463,17z/data=!3m1!4b1!4m6!3m5!1s0x30e29edb0244829f:0x1a0f476261c3fcfc!8m2!3d13.723184!4d100.5698212!16s`, [[13.723184, 100.5698212], BigInt('0x1a0f476261c3fcfc').toString(), 'Tai Tours']],
      // แชร์จากแอปมือถือ: มีแต่รหัสสถานที่
      [`${g}/place/${encodeURIComponent('โรงแรมทดสอบ')},+99/1+ถนนสมมุติ,+Bangkok+10900/data=!4m2!3m1!1s0x30e29d0005789d99:0x4ca07d638dfe7efb?utm_source=mstt_1&entry=gps`, [null, BigInt('0x4ca07d638dfe7efb').toString(), 'โรงแรมทดสอบ']],
      [`${g}/place/47.493101,19.061199/data=!4m6!3m5!1s0!7e2!8m2!3d47.4931007!4d19.0611988`, [[47.4931007, 19.0611988], '', '']],
      [`${g}/search/13.988952,+100.618440?entry=tts`, [[13.988952, 100.61844], '', '']],
      [PIN, [[13.988952, 100.61844], '', '']],
      ['https://maps.google.com/?q=13.9,100.6', [[13.9, 100.6], '', '']],
      ['https://maps.google.com/maps?q=loc:13.9,100.6', [[13.9, 100.6], '', '']],
      ['https://maps.google.com/?cid=5521799437612187387', [null, '5521799437612187387', '']],
      [`${g}?q=Future+Park,+94+Phahonyothin&ftid=0x30e27d3c4b1c2f3d:0x1234567890abcdef`, [null, BigInt('0x1234567890abcdef').toString(), 'Future Park']],
      [`${g}/@13.75,100.5,15z`, [[13.75, 100.5], '', '']],
      [`${g}/place/${encodeURIComponent('ร้านไม่มีรหัส')}/@13.75,100.5,15z`, [null, '', 'ร้านไม่มีรหัส']], // กลางจอไม่ใช่ตัวร้าน
      [`${g}/dir/13.1,100.1/13.2,100.2/@13.75,100.5,15z`, [null, '', '']],
      [`${g}/dir/?api=1&destination=13.2,100.2`, [null, '', '']],
      ['https://maps.apple.com/?ll=13.9,100.6&q=Test%20Hotel', [[13.9, 100.6], '', 'Test Hotel']],
      ['https://maps.apple.com/place?coordinate=13.9,100.6&name=Test', [[13.9, 100.6], '', 'Test']],
      ['https://evil.example/maps/place/X/data=!3d13.1!4d100.1', [null, '', '']],
      ['https://google.com.evil.example/maps/place/X/data=!3d13.1!4d100.1', [null, '', '']],
      [`${g}/place/x/data=!3d95.1!4d100.1`, [null, '', 'x']], ['ไม่ใช่ลิงก์', [null, '', '']],
    ]
    for (const [url, want] of rows) t.eq(short(P.readMapUrl(url)), want, url.slice(0, 90))
    t.eq(['13.98, 100.61', ' -8.5,115.2 ', '13.98', '95,100', '0,0', 'ห้อง 1,2', '081-234,5678'].map(x => { const p = P.parsePair(x); return p && [p.lat, p.lng] }), [[13.98, 100.61], [-8.5, 115.2], null, null, null, null, null])
  })

  t.test('ลิงก์ย่อ: ถามเฉพาะ goo.gl ปลายทางต้องเป็น Google Maps', () => {
    t.eq(['https://maps.app.goo.gl/abc', 'http://goo.gl/maps/abc', 'https://goo.gl/abc', 'https://maps.app.goo.gl/', 'https://maps.app.goo.gl.evil.example/x', 'https://evil.example/?u=https://maps.app.goo.gl/x', 'javascript:alert(1)'].map(P.isShortMapLink), [true, true, false, false, false, false, false])
    t.eq([PIN, 'https://www.google.com.tw/maps/place/x', 'https://maps.google.co.th/?q=1', 'https://www.google.com/search?q=x', 'http://www.google.com/maps/x', 'https://notgoogle.com/maps/x', 'https://169.254.169.254/maps'].map(P.isGoogleMapUrl), [true, true, true, false, false, false, false])
  })

  t.test('เก็บชื่อ + หมุดในช่องเดิม: อ่านกลับได้ ข้อมูลเก่าใช้ต่อได้', () => {
    const text = P.pinPlace(' ฟิวเจอร์พาร์ค รังสิต ', { lat: 13.9889524, lng: 100.6184404 })
    t.eq(text, `ฟิวเจอร์พาร์ค รังสิต ${PIN}`)
    t.eq(P.readPlace(text), { name: 'ฟิวเจอร์พาร์ค รังสิต', url: PIN, at: { lat: 13.988952, lng: 100.61844 }, cid: '' })
    t.eq([P.placeName(text), P.placeDoc(text), P.placeHref(text), P.placeNav(text)], ['ฟิวเจอร์พาร์ค รังสิต', 'ฟิวเจอร์พาร์ค รังสิต', PIN, 'https://www.google.com/maps/dir/?api=1&destination=13.988952,100.618440'])
    const old = ['ที่ร้าน', 'ร้าน', 'หน้าร้าน', '', null, 'สนามบิน', 'https://maps.example/hotel', `ที่ร้าน ${PIN}`]
    t.eq(old.map(P.placeHref), ['', '', '', '', '', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('สนามบิน')}`, 'https://maps.example/hotel', PIN])
    t.eq(old.map(P.placeName), ['ที่ร้าน', 'ร้าน', 'หน้าร้าน', '', '', 'สนามบิน', 'ตามลิงก์แผนที่', 'ที่ร้าน'])
    t.eq([P.placeDoc(PIN), P.placeDoc('https://maps.example/hotel'), P.placeNav('สนามบิน'), P.placeEmbed(P.readPlace('สนามบิน'))], ['พิกัด 13.988952,100.618440', 'https://maps.example/hotel', '', ''], 'เอกสารต้องบอกได้ว่าที่ไหน')
    t.ok(P.placeHref('javascript:alert(1)').startsWith('https://www.google.com/') && P.readPlace('"><img src=x onerror=1> https://a.co/"onclick=1').url === 'https://a.co/')
    t.eq(P.joinPlace('ก', ''), 'ก')
  })

  t.test('วางลิงก์: ได้พิกัด = หมุด, ได้แต่รหัส = เปิดตรงร้าน, อ่านไม่ออก = เก็บลิงก์เดิม', () => {
    const app = 'https://maps.app.goo.gl/abc', hotel = 'https://www.google.com/maps/place/Hotel+A/data=!4m2!3m1!1s0x1:0x4ca07d638dfe7efb'
    t.eq(P.placeFromUrl('', app, 'https://www.google.com/maps/place/Hotel+A/data=!3d13.988952!4d100.61844'), `Hotel A ${PIN}`)
    t.eq(P.placeFromUrl('โรงแรมเอ ชั้น G', app, hotel), `โรงแรมเอ ชั้น G https://maps.google.com/?cid=${BigInt('0x4ca07d638dfe7efb')}`)
    t.ok(P.placeEmbed(P.readPlace(P.placeFromUrl('', app, hotel))).includes('cid='))
    t.eq([P.placeFromUrl('บ้าน', app), P.placeFromUrl('', app)], [`บ้าน ${app}`, app])
  })

  t.test('แก้ชื่อ: พิมพ์ต่อท้ายหมุดอยู่ เปลี่ยนที่หมุดหลุด', () => {
    const was = 'ฟิวเจอร์พาร์ค'
    t.eq(['ฟิวเจอร์พาร์ค ประตู 3', 'ฟิวเจอร์พาร', 'หน้า ฟิวเจอร์พาร์ค', 'ฟิ', 'ฟ', '', 'เซ็นทรัล', 'ห'].map(x => P.sameSpotName(was, x)), [true, true, true, true, false, false, false, false])
    t.eq([['ที่ร้าน', 'ที่บ้านลูกค้า'], ['สนามบินดอนเมือง', 'สนามบินสุวรรณภูมิ'], ['โรงแรมเอ', 'โรงแรมบี หัวหิน']].map(x => P.sameSpotName(...x)), [false, false, false], 'ขึ้นต้นเหมือนกันแต่คนละที่ ห้ามพาไปหมุดเก่า')
    t.eq(P.sameSpotName('', 'อะไรก็ได้'), true, 'หมุดที่ยังไม่มีชื่อ')
    t.near(P.metersApart({ lat: 13.98, lng: 100.61 }, { lat: 13.98, lng: 100.62 }), 1080, 5)
  })

  t.test('ค้นหา: รวมสองแหล่ง ตัดซ้ำ ตัดชื่อขยะ เลือกให้เองเมื่อชื่อตรง', () => {
    const nom = S.readNominatim([
      { lat: '13.9889524', lon: '100.6184404', name: 'ฟิวเจอร์พาร์ค รังสิต', display_name: 'ฟิวเจอร์พาร์ค รังสิต, ถนนฟิวเจอร์พาร์ค, ตำบลประชาธิปัตย์, อำเภอธัญบุรี, จังหวัดปทุมธานี, 12130, ประเทศไทย' },
      { lat: 'x', lon: '1', name: 'เสีย' }, { lat: '13.1', lon: '100.1', name: '', display_name: '99, ถนนสมมุติ, เทศบาลทดสอบ, เขตทดสอบ' }])
    t.eq(nom, [{ lat: 13.9889524, lng: 100.6184404, name: 'ฟิวเจอร์พาร์ค รังสิต', detail: 'ถนนฟิวเจอร์พาร์ค ตำบลประชาธิปัตย์ อำเภอธัญบุรี จังหวัดปทุมธานี' }, { lat: 13.1, lng: 100.1, name: '99 ถนนสมมุติ', detail: 'เขตทดสอบ' }])
    const f = (name, lng, lat, o = {}) => ({ properties: { name, ...o }, geometry: { coordinates: [lng, lat] } })
    const pho = S.readPhoton({ features: [f('ฟิวเจอร์พาร์ครังสิต', 100.6161, 13.9872, { city: 'รังสิต', state: 'รังสิต' }), f("'", 104, 15), f(undefined, 1, 1), f('ก', 1, 1), { properties: { name: 'ไม่มีพิกัด' } }] })
    t.eq(pho.map(x => [x.name, x.detail]), [['ฟิวเจอร์พาร์ครังสิต', 'รังสิต']])
    t.eq(S.mergeSpots(nom, pho).length, 2, 'ชื่อเดียวกันห่างกัน 320 เมตร = แถวเดียว')
    t.eq([S.readNominatim(null), S.readPhoton(null), S.readPhoton({ features: 'x' }), S.mergeSpots()], [[], [], [], []])
    const sure = (q, ...names) => S.sureSpot(q, names.map(name => ({ name })))?.name ?? ''
    t.eq([sure('ฟิวเจอร์พาร์ค', 'ฟิวเจอร์พาร์ค รังสิต', 'ร้านอื่น'), sure('ฟิวเจอร์พาร์ค รังสิต ', 'ฟิวเจอร์พาร์ครังสิต')], ['ฟิวเจอร์พาร์ค รังสิต', 'ฟิวเจอร์พาร์ครังสิต'])
    t.eq([sure('โลตัส บางใหญ่', 'โลตัส'), sure('โลตัส', 'โลตัส บางใหญ่', 'โลตัส บางแค'), sure('โลตัส', 'ร้านอื่น', 'โลตัส บางแค'), sure('บีช', 'บีช'), sure('โลตัส')], ['', '', '', '', ''], 'ไม่แน่ใจ = ให้คนเลือก')
    t.eq(['บ้าน 99/12 ลาดพร้าว 71 โทร 081-234-5678', 'โทร. 0812345678', '+66 81 234 5678 โรงแรมเอ', 'ซอย 5 ถนน 12 10900', 'โรงแรม 1205'].map(S.searchable), ['บ้าน 99/12 ลาดพร้าว 71', '', 'โรงแรมเอ', 'ซอย 5 ถนน 12 10900', 'โรงแรม 1205'], 'เบอร์ลูกค้าไม่ออกนอกระบบ')
  })

  t.test('ค้นหาจริง: แหล่งเดียวล่มยังได้ผล ล่มทั้งคู่ = บอกว่าค้นไม่ได้ ถามซ้ำใช้ของเดิม', async () => {
    const real = globalThis.fetch, asked = []
    const reply = v => ({ ok: true, json: async () => v })
    try {
      globalThis.fetch = async u => { asked.push(String(u)); if (String(u).includes('photon')) throw new Error('down'); return reply([{ lat: '1', lon: '2', name: 'ทดสอบ', display_name: 'ทดสอบ, กทม' }]) }
      const sig = new AbortController().signal
      t.eq((await S.searchSpots('ทดสอบ', { lat: 13.7, lng: 100.5 }, sig)).map(x => x.name), ['ทดสอบ'])
      const n = new URL(asked.find(u => u.includes('nominatim')))
      t.eq([n.searchParams.get('q'), n.searchParams.get('countrycodes'), n.searchParams.get('viewbox')], ['ทดสอบ', 'th', '99.90,14.30,101.10,13.10'])
      const before = asked.filter(u => u.includes('nominatim')).length
      await S.searchSpots('ทดสอบ', { lat: 13.7, lng: 100.5 }, sig)
      t.eq(asked.filter(u => u.includes('nominatim')).length, before, 'คำเดิมไม่ถามซ้ำ')
      globalThis.fetch = async () => { throw new Error('offline') }
      t.eq(await S.searchSpots('081-234-5678', null, sig), [], 'มีแต่เบอร์ = ไม่ถามใคร')
      t.eq(await S.searchSpots('อื่น', null, sig).then(() => 'ok', () => 'fail'), 'fail')
      t.eq(await S.spotAt({ lat: 1, lng: 1 }, sig), null)
    } finally { globalThis.fetch = real }
  })

  t.test('เซิร์ฟเวอร์อ่านลิงก์ย่อ: ต้องมีสิทธิ์ ไม่ตามไปเว็บอื่น ไม่เปิดหน้าปลายทาง', async () => {
    const { POST } = await t.load('app/api/cars/place-link/route.ts'), real = globalThis.fetch
    const long = 'https://www.google.com/maps/place/X/data=!3d13.1!4d100.1'
    const run = async (url, hops, denied = false) => {
      const seen = []
      globalThis.__place = { denied }
      globalThis.fetch = async u => { seen.push(String(u)); const to = hops[String(u)]; if (to === 'throw') throw new Error('x'); return new Response(null, { status: to ? 302 : 200, headers: to ? { location: to } : {} }) }
      const r = await POST(new Request('http://localhost/api', { method: 'POST', body: JSON.stringify({ url }) }))
      return [r.status, (await r.json()).url, seen.length]
    }
    const A = 'https://maps.app.goo.gl/a', B = 'https://goo.gl/maps/b'
    try {
      t.eq(await run(A, { [A]: long }), [200, long, 1])
      t.eq(await run(B, { [B]: A, [A]: long }), [200, long, 2])
      t.eq(await run(A, { [A]: long }, true), [403, '', 0], 'ไม่มีสิทธิ์ = ไม่ถามเลย')
      t.eq(await run(A, { [A]: 'http://169.254.169.254/latest' }), [404, '', 1])
      t.eq(await run(A, { [A]: 'https://evil.example/maps' }), [404, '', 1])
      t.eq(await run(A, {}), [404, '', 1])
      t.eq(await run(A, { [A]: A }), [404, '', 3], 'วนไม่จบ')
      t.eq(await run(A, { [A]: 'throw' }), [502, '', 1])
      t.eq(await run('https://evil.example/', {}), [400, '', 0])
      t.eq((await POST(new Request('http://localhost/api', { method: 'POST', body: 'ไม่ใช่ json' }))).status, 400)
    } finally { globalThis.fetch = real; delete globalThis.__place }
  })

  t.test('หน้าจอ: ช่องในฟอร์ม ปุ่มคนส่งรถ และหน้าลูกค้า ไม่มีลิงก์ดิบให้อ่าน', async () => {
    const { default: Field } = await t.load('components/cars/place/PlaceField.tsx'), { PlaceText, PlaceButtons } = await t.load('components/cars/place/PlaceText.tsx')
    const { default: Trip } = await t.load('components/cars/portal/TripCard.tsx')
    const html = (C, p) => renderToStaticMarkup(h(C, p)), seen = s => s.replace(/<[^>]*>/g, '|')
    const pinned = `ฟิวเจอร์พาร์ค ${PIN}`, base = { label: 'ที่รับรถ', value: pinned, onChange() {}, choices: ['ที่ร้าน', `สาขา ${PIN}`], home: null }
    const a = html(Field, base)
    t.ok(a.includes('value="ฟิวเจอร์พาร์ค"') && a.includes('output=embed') && a.includes('ย้ายหมุด') && a.includes('เอาหมุดที่รับรถออก') && !seen(a).includes('http'))
    const b = html(Field, { ...base, value: 'ที่ร้าน' })
    t.ok(b.includes('ปักหมุดบนแผนที่') && !b.includes('<iframe') && b.includes('aria-pressed="true"'))
    t.ok(!html(Field, { ...base, same: 'ที่เดียวกับที่รับรถ' }).includes('<iframe'))
    const off = html(Field, { ...base, disabled: true })
    t.ok(off.includes('<iframe') && off.includes('Google Maps') && !off.includes('ย้ายหมุด') && !off.includes('ออก"'))
    t.ok(html(PlaceText, { place: pinned }).includes('maps/dir/') && !html(PlaceText, { place: 'สนามบิน' }).includes('maps/dir/') && html(PlaceText, { place: 'ที่ร้าน' }) === 'ที่ร้าน' && html(PlaceText, { place: '' }).includes('ยังไม่ได้ระบุ'))
    t.eq([html(PlaceButtons, { place: 'สนามบิน', pinOnly: true }), html(PlaceButtons, { place: 'ที่ร้าน' })], ['', ''])
    const rent = o => ({ status: 'booked', days: 2, start_at: '2026-12-31T03:00:00Z', end_at: '2027-01-02T03:00:00Z', out_at: null, in_at: null, pickup_place: pinned, return_place: 'สนามบิน', place_hidden: false, pin: 'ok', ...o })
    const trip = html(Trip, { rent: rent(), late: false, api: {} })
    t.eq([(trip.match(/เปิดแผนที่/g) ?? []).length, (trip.match(/นำทาง/g) ?? []).length, seen(trip).includes('http')], [1, 1, false])
    t.ok(!html(Trip, { rent: rent({ status: 'done', return_place: pinned }), late: false, api: {} }).includes('เปิดแผนที่'))
  })

  t.test('พิมพ์/วางในช่อง: หมุดไปกับที่เดิมเท่านั้น เปลี่ยนแค่ชื่อเอาหมุดกลับได้ คำตอบช้าไม่ทับ', async () => {
    const React = require('react'), { usePlaceText } = await t.load('components/cars/place/PlaceField.tsx')
    const inner = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE ?? React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
    // ตัวจำลอง hook เล็กๆ : เรียกซ้ำได้โดยไม่ต้องมีเบราว์เซอร์
    const field = (value, presets) => {
      const cells = []; let i = 0, api
      const slot = init => { const k = i++; if (!(k in cells)) cells[k] = typeof init === 'function' ? init() : init; return k }
      const D = { useState: init => { const k = slot(init); return [cells[k], v => { cells[k] = typeof v === 'function' ? v(cells[k]) : v }] }, useRef: init => { const k = slot({ current: init }); return cells[k] }, useEffect: f => { const k = i++; if (!(k in cells)) { cells[k] = 1; f() } } }
      const draw = () => { i = 0; const was = inner.ReactCurrentDispatcher.current; inner.ReactCurrentDispatcher.current = D; try { api = usePlaceText(value, v => { value = v }, presets) } finally { inner.ReactCurrentDispatcher.current = was } return api }
      return { get value() { return value }, set: v => { value = v; draw() }, type: v => { draw().onText(v); draw() }, get api() { return draw() } }
    }
    const keys = (f, from, to) => { let s = from; while (!to.startsWith(s)) f.type(s = s.slice(0, -1)); while (s !== to) f.type(s = to.slice(0, s.length + 1)) }
    for (const [from, to, stays] of [['ที่ร้าน', 'ที่บ้านลูกค้า ซอย 5', false], ['สนามบินดอนเมือง อาคาร 1', 'สนามบินสุวรรณภูมิ', false], ['โรงแรมเอ', 'โรงแรมเอ ล็อบบี้', true], ['', 'บ้านลูกค้า', true]]) {
      const f = field(from ? `${from} ${PIN}` : PIN, ['ที่ร้าน'])
      keys(f, from, to)
      t.eq(f.value, stays ? `${to} ${PIN}` : to, `${from} → ${to}`)
    }
    const g = field(`เขตบางพลัด ${PIN}`, [])
    g.type(''); t.eq([g.value, g.api.lost], ['', '']); keys(g, '', 'บ้านคุณเอ')
    t.eq([g.value, g.api.lost], ['บ้านคุณเอ', PIN]); g.api.restore(); t.eq([g.value, g.api.lost], [`บ้านคุณเอ ${PIN}`, ''])
    keys(g, 'บ้านคุณเอ', 'บ้านคุณเอ หลัง 2'); t.eq(g.value, `บ้านคุณเอ หลัง 2 ${PIN}`)
    g.type(''); g.set('ที่ร้าน'); t.eq(g.api.lost, '', 'แตะตัวเลือกอื่น = ไม่ชวนใช้หมุดเก่า')
    const B = 'https://www.google.com/maps/place/Hotel+B/data=!3d12.5!4d99.9', at = 'https://www.google.com/maps/search/?api=1&query=12.500000,99.900000'
    const paste = (was, presets) => { const f = field(was, presets); f.type(P.placeName(was) + B); return f.value }
    t.eq([paste('โรงแรมเอ', []), paste(`โรงแรมเอ ${PIN}`, []), paste('โรงแรมเอ', ['โรงแรมเอ']), paste('ที่ร้าน', []), paste('ที่ร้าน', null)], [`โรงแรมเอ ${at}`, `Hotel B ${at}`, `Hotel B ${at}`, `Hotel B ${at}`, `ที่ร้าน ${at}`], 'ชื่อของที่เก่าไม่ติดไปกับหมุดใหม่')
    const real = globalThis.fetch, short = 'https://maps.app.goo.gl/abc'
    try {
      const waits = []
      globalThis.fetch = () => new Promise(ok => { waits.push(() => ok({ ok: true, json: async () => ({ url: B }) })) })
      const f = field('', []), h2 = field('', [])
      f.type(short); h2.type(short); t.eq([f.value, f.api.reading], [short, true])
      f.type('ล็อบบี้'); h2.set('ที่ร้าน')
      waits.forEach(x => x()); await new Promise(r => setTimeout(r, 20))
      t.eq([f.value, f.api.reading, h2.value], [`ล็อบบี้ ${at}`, false, 'ที่ร้าน'], 'ตั้งชื่อระหว่างรอได้หมุดด้วย เลือกที่อื่นแล้วไม่ถูกทับ')
    } finally { globalThis.fetch = real }
  })

  t.test('LINE สัญญา และประวัติ: ลิงก์อยู่บรรทัดของตัวเอง เอกสารเป็นชื่อ', async () => {
    const { lineText } = await t.load('components/cars/detail/lineText.ts'), { logView } = await t.load('components/cars/detail/logText.ts'), { DEFAULT_CAR_SETTINGS } = await t.load('lib/cars.ts')
    const pinned = `ฟิวเจอร์พาร์ค ${PIN}`
    const r = { code: 'CR1', status: 'booked', start_at: '2026-12-31T03:00:00Z', end_at: '2027-01-02T03:00:00Z', days: 2, day_price: 1, discount: 0, extras: [], charges: [], total: 2, paid: 2, due: 0, deposit: 0, held: 0, customer: { name: 'สมมุติ' }, pickup_place: pinned, return_place: pinned, out_info: null }
    const car = { brand: 'BYD', model: 'X', plate: '', fuel: 'ev' }, say = (o, k = 'confirm') => lineText(k, { ...r, ...o }, car, DEFAULT_CAR_SETTINGS).split('\n')
    const both = say({})
    t.eq([both.filter(l => l === 'ที่: ฟิวเจอร์พาร์ค').length, both.filter(l => l === `แผนที่: ${PIN}`).length], [2, 1], 'ที่เดียวกัน ส่งลิงก์ครั้งเดียว')
    t.ok(say({ status: 'out' }, 'back').includes(`แผนที่: ${PIN}`))
    t.eq(say({ pickup_place: PIN, return_place: PIN }).filter(l => /^(ที่|แผนที่):/.test(l)), [`แผนที่: ${PIN}`, 'ที่: ที่เดียวกับที่รับรถ'], 'ต้องบอกที่คืนรถเสมอ')
    t.eq(say({ pickup_place: PIN, return_place: '' }).filter(l => /^(ที่|แผนที่):/.test(l)), [`แผนที่: ${PIN}`])
    const cid = n => `บ้าน https://maps.google.com/?cid=${n}`
    t.eq(logView({ id: 1, at: '', what: 'edit', by_name: 'ก', data: { pickup_place: [cid(1), cid(2)] } }, []).lines, [`จุดรับรถ: บ้าน (https://maps.google.com/?cid=1) → บ้าน (https://maps.google.com/?cid=2)`], 'เปลี่ยนหมุดต้องเห็นในประวัติ')
    const log = logView({ id: 1, at: '', what: 'edit', by_name: 'ก', data: { pickup_place: ['ที่ร้าน', pinned], return_place: ['', 'https://maps.example/x'] } }, [])
    t.eq(log.lines, ['จุดรับรถ: ที่ร้าน → ฟิวเจอร์พาร์ค (หมุด 13.988952,100.618440)', 'จุดคืนรถ: ว่าง → https://maps.example/x'])
  })
}
