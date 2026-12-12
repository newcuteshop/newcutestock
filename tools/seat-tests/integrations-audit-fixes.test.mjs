// ===== ระบบเชื่อมต่อแพลตฟอร์ม — แก้บัคจากผลตรวจทั้งแอป 11/12/2569 (ฝั่ง TypeScript / หน้าจอ) =====
// บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
//   R1-C7 lib/integrations/store.ts productPushInfo: รูปสินค้าที่ส่งให้ Meta ต้องครบทุกรูป แม้รวมกันเกิน 1,000 แถว
//         (PostgREST ตัดผลที่ 1,000 แถวเงียบๆ) — ดึงทีละหน้า เรียงแบบไม่ซ้ำ ; หน้าไหนพัง = ทั้งชุดพัง ไม่ส่งรูปครึ่งๆ
//   R1-C6 components/integrations/OrdersTab.tsx + OversoldHelp.tsx: ปุ่ม "ไม่ต้องตัดชิ้นที่ขายเกิน" ไม่ลดยอดบิล
//         ข้อความหน้าจอต้องตรงกับที่ฐานข้อมูลทำจริง (supabase-fix-03 resolve_channel_order) และบอกทางยกเลิก/คืนเงินที่ใช้ได้จริง
//         ของแต่ละช่องทาง (oversoldRefundPath): LINE ไม่แจ้งยกเลิกบางชิ้น → กดปุ่ม ; CSV → นำเข้าซ้ำ + คอลัมน์ "ยกเลิก" ;
//         แพลตฟอร์มที่ซิงก์ยกเลิกบางชิ้นได้ → ยกเลิกที่แพลตฟอร์ม
//   (R1-C5 ฝั่งฐานข้อมูลอยู่ที่ tools/db-tests/tests/82-integrations-audit-fixes.mjs)
// ข้อมูลสมมติทั้งหมด ไม่แตะเน็ต/ฐานข้อมูลจริง
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

// client ปลอมแบบ PostgREST: select / in / order / range + ตัดผลที่ 1,000 แถวเงียบๆ เหมือน max-rows ของ Supabase
function fakeAdmin(tables, { maxRows = 1000, failOn = null } = {}) {
  const calls = []
  return {
    calls,
    factory: () => ({
      from(table) {
        const q = { table, col: null, vals: null, order: [], range: null }
        const b = {
          select() { return b },
          in(col, vals) { q.col = col; q.vals = new Set(vals); return b },
          order(col) { q.order.push(col); return b },
          range(from, to) { q.range = [from, to]; return b },
          then(res, rej) {
            calls.push({ table, order: q.order.slice(), range: q.range, inCount: q.vals ? q.vals.size : 0 })
            if (failOn && failOn(table, calls.filter(c => c.table === table).length)) {
              return Promise.resolve({ data: null, error: { message: 'canceling statement due to statement timeout', code: '57014' }, status: 500 }).then(res, rej)
            }
            let rows = (tables[table] ?? []).filter(r => !q.vals || q.vals.has(r[q.col]))
            if (q.order.length) {
              rows = rows.slice().sort((a, b2) => {
                for (const c of q.order) {
                  const x = a[c], y = b2[c]
                  if (x < y) return -1
                  if (x > y) return 1
                }
                return 0
              })
            }
            if (q.range) rows = rows.slice(q.range[0], q.range[1] + 1)
            rows = rows.slice(0, maxRows)
            return Promise.resolve({ data: rows.map(r => ({ ...r })), error: null, status: 200 }).then(res, rej)
          },
        }
        return b
      },
    }),
  }
}

// G แบบ × K รูป, แบบละ 1 สินค้า — แทรกลำดับแถวในตารางให้ปนกัน (อัปโหลดสลับแบบกันไปมา)
function catalog(G, K) {
  const products = []
  const images = []
  for (let g = 0; g < G; g++) {
    const gid = `g${String(g).padStart(4, '0')}`
    products.push({ id: `p${String(g).padStart(4, '0')}`, sell_price: String(100 + g), group_id: gid })
    for (let k = 0; k < K; k++) {
      images.push({ group_id: gid, path: `${gid}/img${String(k).padStart(2, '0')}.jpg`, sort_order: K - k, created_at: '2026-12-01T00:00:00Z' })
    }
  }
  images.sort((a, b) => a.sort_order - b.sort_order || a.group_id.localeCompare(b.group_id))
  return { products, product_images: images }
}

export default async function (t) {
  const store = await t.load('lib/integrations/store.ts')

  t.test('R1-C7 รูปรวมเกิน 1,000 แถว (120 แบบ × 12 รูป): ทุกสินค้าได้รูปครบ 12 รูป เรียงตามลำดับ รูปปกถูก', async () => {
    const data = catalog(120, 12)
    const fake = fakeAdmin(data)
    store.setAdminClientFactory(fake.factory)
    try {
      const info = await store.productPushInfo(data.products.map(p => p.id))
      t.eq(info.size, 120, 'ครบทุกสินค้า')
      let bad = 0
      for (const p of data.products) {
        const i = info.get(p.id)
        // sort_order = K − k → รูปปก (sort_order น้อยสุด) = img11 ... ท้ายสุด img00
        const want = Array.from({ length: 12 }, (_, k) => `${p.group_id}/img${String(11 - k).padStart(2, '0')}.jpg`)
        if (JSON.stringify(i.image_paths) !== JSON.stringify(want)) bad++
      }
      t.eq(bad, 0, 'ไม่มีสินค้าที่รูปหาย/ไม่ครบ/ปกผิด (เดิม: ไม่มีรูปเลยบางตัว + ไม่ครบ + ปกผิด)')
      t.eq(info.get('p0005').price, 105, 'ราคาเป็นตัวเลข')
      const imgCalls = fake.calls.filter(c => c.table === 'product_images')
      t.ok(imgCalls.length >= 3, `ดึงหลายหน้า (${imgCalls.length} คำขอ)`)
      t.ok(imgCalls.every(c => c.range && c.range[1] - c.range[0] === 999), 'ทุกคำขอขอทีละ 1,000 แถว')
      t.ok(imgCalls.every(c => c.order.join(',') === 'group_id,sort_order,created_at,path'), 'เรียงแบบไม่ซ้ำ (ปิดท้ายด้วย path) กันแถวหาย/ซ้ำข้ามหน้า')
      t.ok(imgCalls.every(c => c.inCount <= 100), 'รหัสใน .in() ไม่เกิน 100 ต่อคำขอ (URL ไม่ยาวเกิน)')
    } finally {
      store.setAdminClientFactory(null)
    }
  })

  t.test('R1-C7 พอดี 1,000 แถว / น้อยกว่า 1,000 แถว / ไม่มีรูป: ผลถูกต้อง ไม่วนไม่จบ', async () => {
    for (const [G, K] of [[100, 10], [7, 3], [3, 0]]) {
      const data = catalog(G, K)
      const fake = fakeAdmin(data)
      store.setAdminClientFactory(fake.factory)
      try {
        const info = await store.productPushInfo(data.products.map(p => p.id))
        t.ok(data.products.every(p => info.get(p.id).image_paths.length === K), `${G}×${K}: ครบทุกสินค้า`)
        t.ok(fake.calls.filter(c => c.table === 'product_images').length <= 2, `${G}×${K}: ไม่ดึงซ้ำเกินจำเป็น`)
      } finally {
        store.setAdminClientFactory(null)
      }
    }
  })

  t.test('R1-C7 ดึงหน้าถัดไปพัง = ทั้งชุดพัง (DbError ลองใหม่ได้) ไม่คืนรูปครึ่งๆ ไปแทนรูปเดิมใน Meta', async () => {
    const data = catalog(120, 12)
    const fake = fakeAdmin(data, { failOn: (table, n) => table === 'product_images' && n === 2 })
    store.setAdminClientFactory(fake.factory)
    try {
      let err = null
      try { await store.productPushInfo(data.products.map(p => p.id)) } catch (e) { err = e }
      t.ok(err && err.name === 'DbError', `ต้องโยน DbError (${err && err.name})`)
      t.eq(err && err.retryable, true, 'statement timeout = ลองใหม่ได้')
    } finally {
      store.setAdminClientFactory(null)
    }
  })

  t.test('R1-C7 worker: ดึงข้อมูลรูปพัง → ส่งเฉพาะสต๊อก (ไม่ใส่ราคา/รูปลงงาน Meta)', async () => {
    const src = t.readText('lib/integrations/worker.ts')
    const i = src.indexOf('async function enrichMeta')
    const body = src.slice(i, src.indexOf('async function pushChannel', i))
    t.ok(/try\s*\{[\s\S]*productPushInfo[\s\S]*\}\s*catch/.test(body), 'productPushInfo อยู่ใน try/catch ก่อนตั้ง meta_product')
  })

  // ----- R1-C6: ข้อความตามช่องทาง (แก้ตามผลรีวิว 11/12/2569) -----
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToPipeableStream } = req('react-dom/server')
  const h = React.createElement
  const render = el => new Promise((resolve, reject) => {
    const chunks = []
    const sink = new Writable({
      write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
      final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
    })
    const s = renderToPipeableStream(el, { onAllReady() { s.pipe(sink) }, onShellError: reject, onError(err) { reject(err) } })
    setTimeout(() => reject(new Error('render timeout')), 10000).unref()
  })
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  t.test('R1-C6 oversoldRefundPath: LINE = กดปุ่ม (ไม่แจ้งยกเลิกบางชิ้น) ; ช่องทางที่ออเดอร์มาทาง CSV = นำเข้าซ้ำ ; ซิงก์ยกเลิกบางชิ้นได้ = ยกเลิกที่แพลตฟอร์ม', async () => {
    const P = await t.load('lib/integrations/platforms.ts')
    const ch = (platform, pull = true, dbPull = true) => ({ platform, options: { pull_orders: pull }, db_capabilities: { push_stock: true, pull_orders: dbPull } })
    // รอบนี้ (ตาม capabilities จริง)
    t.eq(P.oversoldRefundPath(ch('line')), 'waive', 'LINE ดึงออเดอร์อยู่')
    t.eq(P.oversoldRefundPath(ch('line', false)), 'waive', 'LINE ปิดดึงออเดอร์ — ถ้าเปิดใหม่ LINE ซิงก์ทับจำนวนยกเลิก จึงยังกดปุ่ม')
    for (const p of ['shopee', 'lazada', 'tiktok', 'meta', 'generic']) t.eq(P.oversoldRefundPath(ch(p)), 'csv', `${p} รอบนี้ออเดอร์มาทาง CSV เท่านั้น`)
    // capabilities ที่หน้าจออิงอยู่ ต้องตรงกับ adapter จริง
    t.eq(P.PLATFORM_META.line.capabilities.partialCancel, false, 'LINE ไม่แจ้งยกเลิกบางชิ้น')
    t.ok(['shopee', 'lazada', 'tiktok'].every(p => P.PLATFORM_META[p].capabilities.partialCancel === true), 'Shopee/Lazada/TikTok adapter ส่ง qty_cancelled ต่อบรรทัด')
    const lineSrc = t.readText('lib/integrations/adapters/line.ts')
    t.ok(!/qty_cancelled/.test(lineSrc), 'adapter LINE ไม่มี qty_cancelled (ถ้าเพิ่มเมื่อไร ต้องเปลี่ยน partialCancel ด้วย)')
    for (const p of ['shopee', 'lazada', 'tiktok']) t.ok(/qty_cancelled:/.test(t.readText(`lib/integrations/adapters/${p}.ts`)), `adapter ${p} ส่ง qty_cancelled`)
    // วันที่ Shopee/Lazada/TikTok เปิดดึงออเดอร์ผ่าน API → ยกเลิกที่แพลตฟอร์มแล้วรอซิงก์
    const saved = P.PLATFORM_META.shopee.capabilities.pullOrders
    try {
      P.PLATFORM_META.shopee.capabilities.pullOrders = true
      t.eq(P.oversoldRefundPath(ch('shopee')), 'sync', 'เปิด API + ช่องทางเปิดดึงออเดอร์')
      t.eq(P.oversoldRefundPath(ch('shopee', false)), 'csv', 'ช่องทางปิดดึงออเดอร์ = ยังเป็น CSV')
      t.eq(P.oversoldRefundPath(ch('shopee', true, false)), 'csv', 'ฐานข้อมูลยังไม่เปิดดึงออเดอร์ = ยังเป็น CSV')
    } finally {
      P.PLATFORM_META.shopee.capabilities.pullOrders = saved
    }
  })

  t.test('R1-C6 ข้อความแถบ "ขายเกิน" + กล่องยืนยันปุ่ม: ตรงกับที่ระบบทำจริงของแต่ละช่องทาง', async () => {
    const { OversoldBannerHelp, WaiveDialogHelp } = await t.load('components/integrations/OversoldHelp.tsx')
    const banner = async (path, name) => text(await render(h(OversoldBannerHelp, { path, platformName: name })))
    const dialog = async (path, name) => text(await render(h(WaiveDialogHelp, { path, platformName: name })))
    // LINE: ต้องกดปุ่ม (ไม่อย่างนั้นของใหม่ถูกตัด) + บอกตรงๆ ว่าบิลยังนับชิ้นนั้น ; ห้ามบอกให้รอซิงก์/ห้ามกด
    const lb = await banner('waive', 'LINE SHOPPING')
    t.ok(lb.includes('ถ้ายกเลิก/คืนเงินชิ้นที่ขาดกับลูกค้าแล้ว หรือลูกค้าได้รับของครบแล้ว ให้กด "ไม่ต้องตัดชิ้นที่ขายเกิน"'), 'LINE: แถบบอกให้กดปุ่ม')
    t.ok(lb.includes('LINE SHOPPING ไม่แจ้งการยกเลิกบางชิ้นมา') && lb.includes('ของที่รับเข้ามาใหม่จะถูกตัดไปให้ชิ้นที่คืนเงินแล้ว'), 'LINE: บอกเหตุผล')
    t.ok(lb.includes('ยอดขายในบิลยังนับชิ้นนั้นอยู่'), 'LINE: บอกว่าบิลยังนับชิ้นนั้น')
    t.ok(!lb.includes('รอซิงก์') && !lb.includes('เฉพาะเมื่อลูกค้าได้รับของครบแล้ว'), 'LINE: ไม่บอกทางที่ใช้ไม่ได้')
    const ld = await dialog('waive', 'LINE SHOPPING')
    t.ok(ld.includes('ใช้เมื่อยกเลิก/คืนเงินชิ้นที่ขาดกับลูกค้าแล้ว หรือเมื่อลูกค้าได้รับของครบแล้ว'), 'LINE: กล่องยืนยันบอกให้ใช้ตอนคืนเงิน')
    t.ok(ld.includes('ยอดขายในบิลยังนับชิ้นนี้ตามเดิม') && ld.includes('ยอดบิลของชิ้นที่คืนเงินยังลดในระบบไม่ได้'), 'LINE: บิลไม่ลด')
    t.ok(!ld.includes('อย่ากดปุ่มนี้') && !ld.includes('รอซิงก์'), 'LINE: ไม่ห้ามกด')
    // CSV: นำเข้าซ้ำ + คอลัมน์ "ยกเลิก" (เลข/สถานะ/จำนวนเท่าเดิม) ; ไม่บอกให้รอซิงก์
    const cb = await banner('csv', 'Shopee')
    t.ok(cb.includes('ให้นำเข้า CSV ออเดอร์นั้นซ้ำ') && cb.includes('คอลัมน์ "ยกเลิก" (qty_cancelled)'), 'CSV: แถบบอกให้นำเข้าซ้ำ')
    t.ok(cb.includes('เลขออเดอร์ สถานะ และจำนวนเท่าเดิม'), 'CSV: บอกเงื่อนไขที่ทำให้ได้ผล')
    t.ok(cb.includes('กด "ไม่ต้องตัดชิ้นที่ขายเกิน" เฉพาะเมื่อลูกค้าได้รับของครบแล้ว') && !cb.includes('รอซิงก์'), 'CSV: ปุ่มเฉพาะลูกค้าได้ของครบ')
    const cd = await dialog('csv', 'Shopee')
    t.ok(cd.includes('อย่ากดปุ่มนี้ — ให้นำเข้า CSV ออเดอร์นี้ซ้ำ') && cd.includes('ใส่จำนวนที่ยกเลิกในคอลัมน์ "ยกเลิก"'), 'CSV: กล่องยืนยัน')
    t.ok(cd.includes('ยอดขายในบิลยังนับชิ้นนี้ตามเดิม'), 'CSV: บอกว่าปุ่มไม่ลดบิล')
    // ซิงก์ยกเลิกบางชิ้นได้: ยกเลิกที่แพลตฟอร์ม แล้วรอซิงก์
    const sb = await banner('sync', 'Shopee')
    t.ok(sb.includes('ให้ยกเลิกชิ้นนั้นที่ Shopee แล้วรอซิงก์ (ยอดบิลและสต๊อกลดเอง)'), 'sync: แถบ')
    t.ok(sb.includes('กด "ไม่ต้องตัดชิ้นที่ขายเกิน" เฉพาะเมื่อลูกค้าได้รับของครบแล้ว'), 'sync: ปุ่มเฉพาะลูกค้าได้ของครบ')
    const sd = await dialog('sync', 'Shopee')
    t.ok(sd.includes('อย่ากดปุ่มนี้ — ให้ยกเลิกชิ้นนั้นที่ Shopee แล้วรอซิงก์ (ยอดบิลและสต๊อกจะลดเอง)'), 'sync: กล่องยืนยัน')
    // ทุกทาง: เริ่มด้วยหาของมาเติม / จบด้วยรับของเข้าแล้วประมวลผลใหม่
    for (const p of ['waive', 'csv', 'sync']) {
      t.ok((await banner(p, 'X')).includes('หาของมาเติมแล้วกด "ประมวลผลใหม่"'), `${p}: แถบเริ่มเหมือนเดิม`)
      t.ok((await dialog(p, 'X')).includes('ให้รับสินค้าเข้าสต๊อกก่อน แล้วกด "ประมวลผลใหม่" แทน'), `${p}: กล่องยืนยันจบเหมือนเดิม`)
    }
  })

  t.test('R1-C6 ต่อสาย OrdersTab: ใช้ข้อความตามช่องทาง ไม่เหลือข้อความรวมที่บอกทุกช่องทางให้ "ยกเลิกที่แพลตฟอร์ม"', () => {
    const src = t.readText('components/integrations/OrdersTab.tsx')
    t.ok(src.includes('const refundPath = oversoldRefundPath(channel)'), 'คำนวณทางจากช่องทาง')
    t.ok(src.includes('<OversoldBannerHelp path={refundPath} platformName={platformName} />'), 'แถบขายเกิน')
    t.ok(src.includes('<WaiveDialogHelp path={refundPath} platformName={platformName} />'), 'กล่องยืนยัน')
    t.ok(!src.includes('ถ้ายกเลิกกับลูกค้าแล้วกด'), 'ไม่เหลือข้อความเดิม (ก่อนแก้)')
    t.ok(!src.includes('ให้ยกเลิกชิ้นนั้นที่แพลตฟอร์ม'), 'ไม่เหลือข้อความรวมรอบก่อน (LINE ทำไม่ได้)')
    t.ok(src.includes("doResolve(confirm.order, 'waive_owed')"), 'ปุ่มยังเรียกคำสั่งเดิม (ไม่เปลี่ยนการทำงาน)')
    // ความหมายฝั่งฐานข้อมูล (ต้นทางของข้อความ): waive_owed = "ไม่ต้องตัดสต๊อก (นับสต๊อกผิด/หาของมาจากที่อื่นแล้ว)"
    const sql = t.readText('supabase-fix-03-integrations.sql')
    t.ok(sql.includes('waive_owed   ชิ้นที่ขายเกินค้างอยู่ "ไม่ต้องตัดสต๊อก" (เช่น นับสต๊อกผิด/หาของมาจากที่อื่นแล้ว)'), 'ความหมายในฐานข้อมูลเหมือนเดิม')
  })
}
