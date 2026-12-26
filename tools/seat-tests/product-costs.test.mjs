// ราคาทุนอ่านผ่าน product_costs() เท่านั้น (supabase-fix-38-newcute-read.sql) — ห้ามกลับไปอ่านคอลัมน์จากตารางตรงๆ
import fs from 'node:fs'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const { loadProductCosts, withProductCosts } = await t.load('lib/productCosts.ts')
  const MISSING = { code: 'PGRST202', message: 'Could not find the function public.product_costs without parameters in the schema cache' }
  // ฐานข้อมูลปลอม: rpcs = ผลของ product_costs ทีละครั้ง ; rows = ตาราง products แบบเดิม
  const fake = (rpcs, rows = []) => {
    const log = []
    const q = { select: c => (log.push(`select ${c}`), q), order: () => q, range: (a, b) => ({ abortSignal: async s => (log.push(`signal ${s instanceof AbortSignal}`), { data: rows.slice(a, b + 1), error: null }) }) }
    return { log, rpc: async n => (log.push(`rpc ${n}`), rpcs.length > 1 ? rpcs.shift() : rpcs[0]), from: n => (log.push(`from ${n}`), q) }
  }
  const fails = async fn => { try { await fn(); return '' } catch (e) { return String(e.message) } }

  await t.test('อ่านผ่านฟังก์ชัน: ได้ครบทุกตัว ตัวเลขแบบข้อความก็แปลงถูก และไม่แตะตาราง', async () => {
    const db = fake([{ data: { a: 123.45, b: '50.10' }, error: null }])
    t.eq([...(await loadProductCosts(db))], [['a', 123.45], ['b', 50.1]])
    t.eq(db.log, ['rpc product_costs'])
    t.eq((await loadProductCosts(fake([{ data: {}, error: null }]))).size, 0, 'ร้านไม่มีสินค้า')
  })

  await t.test('ฐานข้อมูลที่ยังไม่ได้รันไฟล์ใหม่: อ่านจากตารางแบบเดิม ครบเกิน 1,000 ตัว', async () => {
    const rows = Array.from({ length: 2301 }, (_, i) => ({ id: `p${i}`, cost_price: i }))
    const db = fake([{ data: null, error: MISSING }], rows)
    const m = await loadProductCosts(db)
    t.eq(m.size, 2301); t.eq(m.get('p2300'), 2300)
    t.eq(db.log.filter(x => x === 'signal true').length, 3, 'ทุกหน้าแนบ signal (Next ไม่ใช้คำตอบเก่าซ้ำตอนอ่านทุนรอบสอง)')
  })

  await t.test('ไม่มีสิทธิ์ / เน็ตหลุด / ผลผิดรูป = แจ้ง error ไม่ถอยไปอ่านตาราง ไม่คืนทุนว่าง', async () => {
    for (const error of [{ code: '42501', message: 'ไม่มีสิทธิ์ดูราคาทุน' }, { code: '', message: 'fetch failed' }]) {
      const db = fake([{ data: null, error }])
      t.ok(await fails(() => loadProductCosts(db)), error.message)
      t.ok(!db.log.some(x => x.startsWith('from')), 'ไม่อ่านตาราง')
    }
    for (const data of [null, [], 'x']) t.ok(await fails(() => loadProductCosts(fake([{ data, error: null }]))), JSON.stringify(data))
  })

  await t.test('สินค้าที่เพิ่งเพิ่มระหว่างสองคำขอ: อ่านทุนใหม่ 1 ครั้ง ไม่ปล่อยเป็น 0', async () => {
    const db = fake([{ data: { a: 10 }, error: null }, { data: { a: 10, b: 20 }, error: null }])
    const r = await withProductCosts(db, Promise.resolve([{ id: 'a' }, { id: 'b' }]), x => [x.id])
    t.eq(r.costs.get('b'), 20); t.eq(db.log.length, 2)
    const same = fake([{ data: { a: 10 }, error: null }])
    await withProductCosts(same, Promise.resolve([{ id: 'a' }]), x => [x.id])
    t.eq(same.log.length, 1, 'ครบแล้วไม่อ่านซ้ำ')
  })

  await t.test('ทั้งแอป: ไม่มีที่ไหน select ราคาทุน / unit_cost / summary ของรอบนับ จากตารางตรงๆ (ยกเว้นทางถอยของฐานข้อมูลเก่า)', () => {
    const files = []
    const walk = d => { for (const e of fs.readdirSync(path.join(t.repo, d), { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) walk(f); else if (/\.tsx?$/.test(e.name)) files.push(f) } }
    for (const d of ['app', 'components', 'lib']) walk(d)
    t.ok(files.length > 200, 'เจอไฟล์ของแอปครบ')
    const hits = []
    for (const f of files) {
      const src = t.readText(f)
      for (const m of src.matchAll(/\.select\(([\s\S]*?)\)\n?/g)) if (/cost_price|unit_cost|\bsummary\b/.test(m[1])) hits.push(f)
      if (/from\('(products|sales|sale_items|sale_returns|sale_return_items|stock_counts)'\)\s*\.select\(\s*(['"`])\*\2/.test(src)) hits.push(`${f} (*)`)
      if (/products \([^)]*cost_price/.test(src)) hits.push(`${f} (embed)`)
    }
    t.eq([...new Set(hits)].sort(), ['app/(dashboard)/stock/count/page.tsx', 'lib/productCosts.ts'])
    t.ok(/const COLUMNS = '[^']*'/.exec(t.readText('app/(dashboard)/stock/count/page.tsx'))[0].includes('summary') === false, 'หน้ารายการรอบนับไม่ดึง summary พร้อมหัวรอบ')
  })
}
