// 24/12/2569 b.oncloud — บอส: "เพิ่มสองปุ่มนี้" = ปุ่ม "ยกเลิกถ่ายเสร็จ" / "ยกเลิกส่งงาน" ในหน้างาน (SQL = fix-37, ทดสอบใน tools/db-tests/tests/41-wedding-undo.mjs)
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
  installTsxHooks()
  const logs = await t.load('components/wedding/booking/logs.ts')
  const rpc = await t.load('components/wedding/booking/rpc.ts')
  const BID = '00000000-0000-4000-8000-000000000001'
  const run = (fn, reply, opts = {}) => {
    let reloads = 0
    const sb = { rpc: () => ({ abortSignal: async () => reply }) }
    return rpc.runWedWrite({ sb, fn, args: { p_booking_id: BID }, reload: async () => { reloads++; return opts.fresh ?? null }, verify: opts.verify })
      .then(r => ({ ...r, reloads }))
  }
  const MISSING = { data: null, status: 404, error: { code: 'PGRST202', message: 'Could not find the function public.wed_unmark_shot(p_booking_id) in the schema cache', details: null, hint: null } }

  t.test('ยังไม่รัน SQL: สองปุ่มใหม่บอกไฟล์ fix-37 และบอกว่างานยังไม่เปลี่ยน ; ปุ่มเดิมยังบอก fix-07', async () => {
    for (const fn of ['wed_unmark_shot', 'wed_unmark_delivered']) {
      const r = await run(fn, MISSING)
      t.eq([r.status, r.message], ['rejected', rpc.FIX37_MISSING_MSG], fn)
    }
    t.ok(rpc.FIX37_MISSING_MSG.includes('supabase-fix-37-wedding-undo.sql') && t.exists('supabase-fix-37-wedding-undo.sql'), 'ชื่อไฟล์ตรงกับไฟล์จริง')
    const old = await run('wed_mark_shot', MISSING)
    t.ok(old.message.includes('supabase-fix-07-wedding.sql'), old.message)
  })

  t.test('ข้อความไทยจากฐานข้อมูล (ยังไม่ใช่ขั้นนี้ / ไม่ใช่ผู้จัดการ) ขึ้นตามจริง ไม่ถูกแทน', async () => {
    const msg = 'งานนี้บันทึกส่งงานแล้ว — กด "ยกเลิกส่งงาน" ก่อน แล้วค่อยยกเลิกถ่ายเสร็จ'
    const r = await run('wed_unmark_shot', { data: null, status: 400, error: { code: 'P0001', message: msg, details: null, hint: null } })
    t.eq([r.status, r.message, r.hint], ['rejected', msg, null])
    const p = await run('wed_unmark_shot', { data: null, status: 403, error: { code: '42501', message: 'เฉพาะผู้จัดการร้าน b.oncloud', details: null, hint: null } })
    t.eq(p.message, 'เฉพาะผู้จัดการร้าน b.oncloud')
  })

  t.test('ประวัติงานอ่านรู้เรื่องเป็นภาษาไทย', async () => {
    const view = (action, detail) => logs.describeLog({ id: 'l', action, detail, created_at: '2026-12-24T03:00:00Z', actor_name: null }, n => String(n), k => k, s => s)
    const a = view('unmark_shot', { sessions_back: 2, shot_at: '2026-12-24T02:46:00Z' })
    t.eq([a.label, a.lines], ['ยกเลิกถ่ายเสร็จ (กลับเป็น "ยืนยันแล้ว")', ['คิวที่กลับเป็นรอถ่าย 2 คิว']])
    t.eq(view('unmark_shot', { sessions_back: 0, items_removed: 0 }).lines, [])
    t.eq(view('unmark_shot', { sessions_back: 0, items_removed: 2 }).lines, ['เอารายการส่งงานที่ปุ่มถ่ายเสร็จสร้างให้ออก 2 รายการ'])
    const b = view('unmark_delivered', { delivered_at: '2026-12-24T02:46:00Z', open: 1 })
    t.eq([b.label, b.lines], ['ยกเลิกส่งงาน (กลับเป็น "ถ่ายเสร็จ รอส่งงาน")', ['ค้างส่ง 1 รายการ']])
    // บันทึกถ่ายเสร็จที่จดเลขคิวเพิ่ม → ข้อความเดิมทุกตัว ไม่มีเลขคิวหลุดขึ้นหน้าจอ
    const d = { sessions_done: 1, future_sessions: 1, forced: true }
    t.eq(view('mark_shot', { ...d, session_ids: [BID] }), view('mark_shot', d))
  })

  t.test('ปุ่มขึ้นเฉพาะผู้จัดการ และเฉพาะสถานะของตัวเอง', () => {
    const src = t.readText('components/wedding/booking/BookingDetailClient.tsx')
    t.ok(src.includes("if (canManage && b.status === 'delivered' && !shotToDelivered) secondary.push({ key: 'undo_delivered', label: 'ยกเลิกส่งงาน'"))
    t.ok(src.includes("if (canManage && (b.status === 'in_production' || shotToDelivered)) secondary.push({ key: 'undo_shot', label: 'ยกเลิกถ่ายเสร็จ'"))
  })

  t.test('ไฟล์ SQL อยู่ในคู่มือและชุดทดสอบ หลัง fix-36 ก่อน fix-27', () => {
    for (const file of ['README.md', 'tools/db-tests/run.mjs']) {
      const s = t.readText(file)
      const [a, b, z] = ['supabase-fix-36-agenda-wedding.sql', 'supabase-fix-37-wedding-undo.sql', 'supabase-fix-27-grants.sql'].map(x => s.lastIndexOf(file === 'README.md' ? `. \`${x}\`` : `'${x}'`))
      t.ok(a > 0 && a < b && b < z, `${file}: ${a} ${b} ${z}`)
    }
  })
}
