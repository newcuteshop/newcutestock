// supabase-fix-33 แท็บ "วางแผนงาน": สองเครื่องกดพร้อมกัน (เพดานต่องาน / ชื่อหมวดซ้ำ)
//   ปัญหาเดิม: สร้างรายการนับจำนวนเดิมแล้วค่อยเพิ่ม โดยล็อกแค่แถวงานแบบ for share → สองเครื่องเห็น 499 พร้อมกัน เพิ่มได้ทั้งคู่ (501)
//              ชื่อหมวดเทียบด้วย wplan_norm (ช่องว่างซ้ำ = ชื่อเดียวกัน) แต่ index กันซ้ำมีแค่ lower(name) → สองเครื่องได้หมวดหน้าตาเหมือนกัน
//   แก้: ทุกจุดที่ "นับเพดาน / เทียบชื่อหมวดซ้ำ แล้วเพิ่ม" เข้าคิวต่องานก่อน (wplan_lock_book = ล็อกแถว wplan_books ของงาน)
//        แล้วดู client_id อีกครั้งหลังได้คิว (กดซ้ำระหว่างรอ = ผลเดิม ไม่ใช่ error ชื่อซ้ำ/เกินเพดาน)
//   ตรวจ: (ก) อีกรายการที่ยังไม่ commit (prepare transaction) กำลังสร้าง/เปลี่ยนชื่อ/นำเข้า → ถือคิวของงานนั้นอยู่จริง
//            (PGlite มีการเชื่อมต่อเดียว: ตรวจด้วย for update nowait — ได้ 55P03 = เครื่องที่สองต้องรอ ; SQL เดิมไม่ล็อก = ผ่านทันที)
//            แล้ว commit → เครื่องที่สอง (ที่รอคิวอยู่) ได้ "เกินเพดาน" / "ชื่อซ้ำ" ตามข้อมูลล่าสุด
//         (ข) ลำดับในตัวฟังก์ชัน: เข้าคิวก่อนนับเพดาน/เทียบชื่อซ้ำ และดู client_id ซ้ำหลังได้คิว ทุกจุดที่สร้างรายการ
//         (ค) แก้รายการเดิม (ไม่เปลี่ยนชื่อหมวด) ไม่ต้องเข้าคิว — ไม่ช้าลง
// ชื่อทั้งหมดในไฟล์นี้แต่งขึ้น
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seedEvent } from './lib/seat.js';

export const dbOptions = { preparedTransactions: 4 };

const SQL_DIR = process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO;
const FIX33 = 'supabase-fix-33-seating-plan.sql';
const LOCKED = /could not obtain lock on row/;

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
}

// อีกเครื่องที่ยังไม่ commit: เรียกฟังก์ชันในชื่อผู้ใช้ (แบบ PostgREST) แล้ว prepare ไว้ — ล็อกทั้งหมดยังถืออยู่
async function hold(ctx, uid, fn, args, name) {
  const db = ctx.db;
  const keys = Object.keys(args);
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true),
                           set_config('role', 'authenticated', true)`, [uid]);
    const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}${typeof args[k] === 'object' && args[k] !== null && !Array.isArray(args[k]) ? '::jsonb' : ''}`).join(', ')}) as r`;
    const vals = keys.map((k) => (typeof args[k] === 'object' && args[k] !== null && !Array.isArray(args[k]) ? JSON.stringify(args[k]) : args[k]));
    const r = (await db.query(sql, vals)).rows[0].r;
    await db.exec(`prepare transaction '${name}'`);
    return r;
  } catch (e) {
    await db.exec('rollback');
    throw e;
  }
}
const commitHeld = (ctx, name) => ctx.db.exec(`commit prepared '${name}'`);
const rollbackHeld = (ctx, name) => ctx.db.exec(`rollback prepared '${name}'`);

// คิวของงานถูกถืออยู่ไหม (อีกเครื่องที่จะสร้างรายการในงานนี้ต้องรอ)
const queueBusy = (ctx, ev) =>
  expectErr(() => ctx.pg.query(`select 1 from public.wplan_books where event_id = $1 for update nowait`, [ev]), LOCKED, { code: '55P03' });
const queueFree = async (ctx, ev) => {
  const rows = await ctx.pg.query(`select 1 as x from public.wplan_books where event_id = $1 for update nowait`, [ev]);
  eq(rows.length, 1, 'มีแถว wplan_books ของงาน');
};

// งานใหม่ + แถว wplan_books ที่ commit แล้ว (แถวที่อีกรายการเพิ่งสร้างแต่ยังไม่ commit มองไม่เห็นจากรายการอื่น — nowait ตรวจไม่ได้)
async function freshEvent(st, names) {
  const { event } = await seedEvent(st.u.smgr, names, { publish: false });
  await st.u.smgr.rpc('wplan_save_settings', { p_event_id: event.id, p: { quota_groom: 10, settings_at: null } });
  return event.id;
}

/** เนื้อฟังก์ชันใน SQL (ตัดคอมเมนต์ -- ออก) */
async function fnBody(name) {
  const src = (await readFile(path.join(SQL_DIR, FIX33), 'utf8')).replace(/\r\n/g, '\n');
  const start = src.indexOf(`create or replace function public.${name}(`);
  ok(start >= 0, `ไม่พบฟังก์ชัน ${name}`);
  const open = src.indexOf('$$', start);
  const close = src.indexOf('$$;', open + 2);
  return src.slice(open + 2, close).split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
}

export function register(test) {
  test('สร้างรายการทุกชนิด / นำเข้า: อีกเครื่องที่ยังไม่ commit ถือคิวของงานอยู่ (เครื่องที่สองต้องรอ) ; คนละงานไม่รอกัน', async (ctx, st) => {
    const m = st.u.smgr;
    const ev = await freshEvent(st, { name1: 'คิว', name2: 'สร้าง' });
    const other = await freshEvent(st, { name1: 'คิว', name2: 'งานอื่น' });
    const cases = [
      ['wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name: 'หมวดคิวสมมุติ' } }],
      ['wplan_save_task', { p_event_id: ev, p: { client_id: uuid(), period: 'm6', title: 'งานคิวสมมุติ' } }],
      ['wplan_save_vendor', { p_event_id: ev, p: { client_id: uuid(), name: 'ร้านคิวสมมุติ' } }],
      ['wplan_save_payment', { p_event_id: ev, p: { client_id: uuid(), title: 'มัดจำคิวสมมุติ', amount: 100 } }],
      ['wplan_save_timeline', { p_event_id: ev, p: { client_id: uuid(), activity: 'กิจกรรมคิวสมมุติ' } }],
      ['wplan_save_kit_item', { p_event_id: ev, p: { client_id: uuid(), name: 'ของคิวสมมุติ' } }],
      ['wplan_import', { p_event_id: ev, p: { client_id: uuid(), kind: 'kit', dry_run: false, rows: [{ row: 1, name: 'ของนำเข้าคิว' }] } }],
    ];
    for (const [fn, args] of cases) {
      await queueFree(ctx, ev);
      await hold(ctx, m.uid, fn, args, 'q1');
      try {
        await queueBusy(ctx, ev);
        await queueFree(ctx, other); // งานอื่นไม่ต้องรอ
      } finally {
        await rollbackHeld(ctx, 'q1');
      }
    }
    await queueFree(ctx, ev);
  });

  test('เพดานต่องาน: เครื่อง ก เพิ่มรายการที่ 500 ค้างไว้ → เครื่อง ข ต้องรอ แล้วได้ "เกินเพดาน" (ไม่ได้ 501 รายการ)', async (ctx, st) => {
    const ev = await freshEvent(st, { name1: 'เพดาน', name2: 'พร้อมกัน' });
    await ctx.pg.query(`insert into public.wplan_tasks (event_id, period, title, sort)
                        select $1, 'm6', 'งานสมมุติ ' || g, g * 10 from generate_series(1, 499) as g`, [ev]);
    await hold(ctx, st.u.smgr.uid, 'wplan_save_task',
      { p_event_id: ev, p: { client_id: uuid(), period: 'm6', title: 'งานที่ 500 (เครื่อง ก)' } }, 'q2');
    try {
      await queueBusy(ctx, ev); // เครื่อง ข เรียก wplan_save_task ตอนนี้ = รอที่คิวนี้ (ก่อนนับจำนวน)
    } catch (e) {
      await rollbackHeld(ctx, 'q2');
      throw e;
    }
    await commitHeld(ctx, 'q2');
    // ได้คิวแล้วนับจากข้อมูลล่าสุด (500) → ปฏิเสธ
    await expectErr(() => st.u.sstaff.rpc('wplan_save_task', { p_event_id: ev, p: { client_id: uuid(), period: 'm6', title: 'งานที่ 500 (เครื่อง ข)' } }),
      'งานหนึ่งมีรายการในเช็คลิสต์ได้ไม่เกิน 500 รายการ', { hint: 'limit' });
    eq((await ctx.pg.one(`select count(*)::int as n from public.wplan_tasks where event_id = $1`, [ev])).n, 500);
  });

  test('ชื่อหมวดซ้ำ: เครื่อง ก สร้าง/เปลี่ยนชื่อเป็น "ดอกไม้  สมมุติ" ค้างไว้ → เครื่อง ข ต้องรอ แล้วได้ "ชื่อซ้ำ" (ไม่ได้หมวดหน้าตาเหมือนกัน 2 หมวด)', async (ctx, st) => {
    const m = st.u.smgr;
    const ev = await freshEvent(st, { name1: 'ชื่อหมวด', name2: 'พร้อมกัน' });
    // สร้าง
    await hold(ctx, m.uid, 'wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name: 'ดอกไม้  สมมุติ' } }, 'q3');
    try {
      await queueBusy(ctx, ev);
    } catch (e) {
      await rollbackHeld(ctx, 'q3');
      throw e;
    }
    await commitHeld(ctx, 'q3');
    await expectErr(() => st.u.sstaff.rpc('wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name: 'ดอกไม้ สมมุติ' } }),
      'มีหมวดชื่อ "ดอกไม้ สมมุติ" อยู่แล้ว', { hint: 'duplicate_name' });
    // เปลี่ยนชื่อ
    const b = (await m.rpc('wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name: 'ดนตรีสมมุติ' } })).row;
    await hold(ctx, m.uid, 'wplan_save_category', { p_event_id: ev, p: { id: b.id, updated_at: b.updated_at, name: 'ช่างภาพ  สมมุติ' } }, 'q4');
    try {
      await queueBusy(ctx, ev);
    } catch (e) {
      await rollbackHeld(ctx, 'q4');
      throw e;
    }
    await commitHeld(ctx, 'q4');
    await expectErr(() => st.u.sstaff.rpc('wplan_save_category', { p_event_id: ev, p: { client_id: uuid(), name: 'ช่างภาพ สมมุติ' } }),
      'อยู่แล้ว', { hint: 'duplicate_name' });
    const names = (await ctx.pg.all(`select name from public.wplan_categories where event_id = $1 order by sort`, [ev])).map((r) => r.name);
    eq(names, ['ดอกไม้  สมมุติ', 'ช่างภาพ  สมมุติ']);
    // ซ่อน/แสดงหมวด (ไม่เปลี่ยนชื่อ) / แก้รายการเดิม = ไม่ต้องเข้าคิว
    const cur = (await m.rpc('wplan_get', { p_event_id: ev })).categories.find((x) => x.id === b.id);
    await hold(ctx, m.uid, 'wplan_save_category', { p_event_id: ev, p: { id: cur.id, updated_at: cur.updated_at, hidden: true } }, 'q5');
    try {
      await queueFree(ctx, ev);
    } finally {
      await rollbackHeld(ctx, 'q5');
    }
  });

  test('ลำดับในตัวฟังก์ชัน: เข้าคิวก่อนนับเพดาน/เทียบชื่อซ้ำ และดู client_id อีกครั้งหลังได้คิว (กดซ้ำระหว่างรอ = ผลเดิม)', async () => {
    const TABLE = {
      wplan_save_category: 'wplan_categories', wplan_save_task: 'wplan_tasks', wplan_save_vendor: 'wplan_vendors',
      wplan_save_payment: 'wplan_payments', wplan_save_timeline: 'wplan_timeline', wplan_save_kit_item: 'wplan_kit_items',
    };
    for (const [fn, table] of Object.entries(TABLE)) {
      const b = await fnBody(fn);
      const lock = b.indexOf('public.wplan_lock_book(e.id)');
      ok(lock > 0, `${fn}: เข้าคิวต่องาน`);
      const limit = b.indexOf('public.wplan_check_limit(');
      ok(limit > lock, `${fn}: เข้าคิวก่อนนับเพดาน`);
      const recheck = b.indexOf(`from public.${table} as x where x.client_id = v_client`, lock);
      ok(recheck > lock && recheck < limit, `${fn}: ดู client_id อีกครั้งหลังได้คิว (ก่อนนับเพดาน)`);
    }
    const cat = await fnBody('wplan_save_category');
    const dupAt = [];
    for (let i = cat.indexOf('public.wplan_norm(n.name)'); i >= 0; i = cat.indexOf('public.wplan_norm(n.name)', i + 1)) dupAt.push(i);
    eq(dupAt.length, 2, 'เทียบชื่อซ้ำ 2 จุด (สร้าง / เปลี่ยนชื่อ)');
    const locks = [];
    for (let i = cat.indexOf('public.wplan_lock_book(e.id)'); i >= 0; i = cat.indexOf('public.wplan_lock_book(e.id)', i + 1)) locks.push(i);
    eq(locks.length, 2, 'เข้าคิว 2 จุด (สร้าง / เปลี่ยนชื่อ)');
    ok(locks[0] < dupAt[0] && locks[1] < dupAt[1], 'เข้าคิวก่อนเทียบชื่อซ้ำทั้งตอนสร้างและเปลี่ยนชื่อ');
    ok(locks[1] < cat.indexOf('for update', locks[1]), 'เปลี่ยนชื่อ: เข้าคิวก่อนล็อกแถวหมวด (ลำดับล็อกเดียวกับการสร้าง/นำเข้า)');
    const imp = await fnBody('wplan_import');
    const il = imp.indexOf('public.wplan_lock_book(e.id)');
    ok(il > 0 && il < imp.indexOf('public.wplan_check_limit('), 'นำเข้า: เข้าคิวเดียวกันก่อนนับเพดาน');
    ok(!/insert into public\.wplan_books[\s\S]*?for update/.test(imp), 'นำเข้าใช้ wplan_lock_book (คิวเดียวกับการสร้างทีละรายการ)');
  });
}
