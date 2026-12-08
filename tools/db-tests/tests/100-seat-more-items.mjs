// supabase-fix-16 (08/12/2569): ของในผังเพิ่ม 50 ชนิด (ที่ดิน อาคาร ร้านอาหาร งานแต่ง บริการแขก)
//   บอส: "ใส่วัตถุทุกอย่างที่เกี่ยวกับที่ดิน อาคาร ร้านอาหาร เกี่ยวกับงานแต่งเพิ่มมาให้ครบๆ"
//   ตารางตรวจผลทุกแถว "ถูกต้อง" (+ แบบ CRLF ของ SQL Editor), รายชื่อ = ITEM_TYPES (ลำดับเดียวกับแอป), บันทึกผังที่มีของใหม่ได้,
//   หน้าแขกซ่อน 9 ชนิดหลังร้านเอง (เปิด pub เองได้), ก่อนรันไฟล์ = บันทึกของใหม่ไม่ได้ (ข้อความไทยบอกชนิด),
//   รันซ้ำ 2 รอบ / รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้ / ยังไม่รัน fix-12 = หยุด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seedEvent, item, layout, ITEM_TYPES, ITEM_TYPES_FIX12, HIDDEN_TYPES } from './lib/seat.js';

const FIX12 = 'supabase-fix-12-seating.sql';
const FIX15 = 'supabase-fix-15-seating-venue-link.sql';
const FIX16 = 'supabase-fix-16-seating-more-items.sql';
const NEW_TYPES = ITEM_TYPES.slice(42);
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const selfCheckSql = async () => (await readFile(path.join(REPO, FIX16), 'utf8')).replace(/\r\n/g, '\n').split('\ncommit;\n')[1];
const types = (ctx) => ctx.pg.one(`select public.seat_item_types() as t, public.seat_item_hidden_types() as h`);

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
}

export function register(test) {
  test('fix-16: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ)', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX16]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4, 5]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows.slice(0, 3).map(([, v]) => v), [
      'ถูกต้อง — 92 ชนิด',
      'ถูกต้อง — 12 ชนิด',
      'ถูกต้อง — ผ่านการตรวจผัง 50 ชนิด · แขกเห็น 41 ชนิด (ซ่อน 9)',
    ]);
    eq(rows[4][1], 'ถูกต้อง — ผังของงาน 0 งาน · ผังสถานที่ 1 ผัง (ไม่ได้แก้)'); // ผังตัวอย่างของ fix-12
  });

  test('รายชื่อชนิด = แอป (lib/seatingItems.ts) ทุกตัว ลำดับเดียวกัน ; 42 ชนิดแรกไม่เปลี่ยน ; ไม่ซ้ำ', async (ctx) => {
    const r = await types(ctx);
    eq(r.t, ITEM_TYPES);
    eq(r.t.slice(0, 42), ITEM_TYPES_FIX12);
    eq(new Set(r.t).size, 92);
    eq(r.h, HIDDEN_TYPES);
    ok(r.h.every((h) => r.t.includes(h)), 'ชนิดที่ซ่อนอยู่ในรายชื่อชนิดทั้งหมด');
    // สำเนาในแอปต้องตรงกัน (seat-tests core เทียบไฟล์ .ts ด้วย) — กันลืมแก้ฝั่งใดฝั่งหนึ่ง
    const ts = await readFile(path.join(REPO, 'lib', 'seatingItems.ts'), 'utf8');
    for (const t of NEW_TYPES) ok(ts.includes(`'${t}'`), `lib/seatingItems.ts มีชนิด ${t}`);
  });

  test('บันทึกผังที่มีของชนิดใหม่ทุกชนิดได้ ; หน้าแขกไม่เห็น 9 ชนิดหลังร้าน (เว้นแต่เปิด "แสดงให้แขก" เอง)', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'ของ', name2: 'ใหม่' });
    const ev = s.event;
    const cur = (await st.u.sstaff.rpc('seat_get_event', { p_id: ev.id })).event;
    const extra = NEW_TYPES.map((t, i) => item(t, { x: 1 + (i % 25), y: 1 + Math.floor(i / 25) * 3, w: 1, h: 0.8, label: t === 'tent' ? 'เต็นท์ A' : undefined }));
    const shownFridge = item('fridge', { pub: true, x: 28, y: 18, w: 1, h: 0.8 });
    const doc = { ...cur.layout, items: [...cur.layout.items, ...extra, shownFridge] };
    const saved = await st.u.sstaff.rpc('seat_save_layout', { p_id: ev.id, p_layout: doc, p_rev: cur.layout_rev, p_unassign_removed: false });
    ok(saved.rev > cur.layout_rev, 'บันทึกผังได้');
    const back = (await st.u.sstaff.rpc('seat_get_event', { p_id: ev.id })).event;
    eq(back.layout.items.filter((i) => NEW_TYPES.includes(i.type)).length, 51, 'ของใหม่ครบทุกชิ้น');
    eq(back.layout.items.find((i) => i.type === 'tent').label, 'เต็นท์ A');
    const pub = await ctx.service.rpc('seat_pub_event', { p_slug: ev.slug });
    const pubTypes = pub.map.items.map((i) => i.type);
    for (const t of NEW_TYPES) {
      const hidden = HIDDEN_TYPES.includes(t);
      const n = pubTypes.filter((x) => x === t).length;
      eq(n, t === 'fridge' ? 1 : hidden ? 0 : 1, `${t}: ${hidden ? 'ซ่อน' : 'แสดง'}ให้แขก`);
    }
  });

  test('ฐานข้อมูลที่ยังไม่รันไฟล์นี้: บันทึกของชนิดใหม่ไม่ได้ (บอกชนิด) ; รันแล้วบันทึกได้', async () => {
    const ctx = await createDb({ upTo: FIX15 });
    const u = await makeUsers(ctx);
    const s = await seedEvent(u.sstaff, {}, { publish: false });
    const cur = (await u.sstaff.rpc('seat_get_event', { p_id: s.event.id })).event;
    const doc = { ...cur.layout, items: [...cur.layout.items, item('tent', { x: 20, y: 10, w: 6, h: 6 })] };
    await expectErr(() => u.sstaff.rpc('seat_save_layout', { p_id: s.event.id, p_layout: doc, p_rev: cur.layout_rev, p_unassign_removed: false }),
      'ชนิดของไม่ถูกต้อง (tent)');
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX16))), 'รันไฟล์แล้วถูกต้อง');
    const saved = await u.sstaff.rpc('seat_save_layout', { p_id: s.event.id, p_layout: doc, p_rev: cur.layout_rev, p_unassign_removed: false });
    ok(saved.rev > cur.layout_rev, 'บันทึกได้หลังรันไฟล์');
  });

  test('SQL Editor เก็บไฟล์เป็น CRLF: รันทั้งไฟล์แบบ CRLF แล้วตารางตรวจผลยังถูกต้องทุกแถว', async () => {
    const ctx = await createDb({ upTo: FIX15 });
    const text = (await readFile(path.join(REPO, FIX16), 'utf8')).replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
    const rows = checkRows(await ctx.db.exec(text));
    ok(allOk(rows), JSON.stringify(rows));
  });

  test('รันไฟล์ซ้ำ 2 รอบ: ถูกต้อง ผังไม่เปลี่ยน ; รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้ ("ยังเป็นแบบเดิม") ; รัน fix-16 ต่อท้ายกลับมาถูกต้อง', async () => {
    const ctx = await createDb();
    const u = await makeUsers(ctx);
    const s = await seedEvent(u.sstaff, {}, { publish: false });
    const before = (await u.sstaff.rpc('seat_get_event', { p_id: s.event.id })).event;
    for (let i = 0; i < 2; i++) {
      const rows = checkRows(await loadSqlFile(ctx, FIX16));
      ok(allOk(rows), JSON.stringify(rows));
      eq(rows[4][1], 'ถูกต้อง — ผังของงาน 1 งาน · ผังสถานที่ 1 ผัง (ไม่ได้แก้)');
    }
    const after = (await u.sstaff.rpc('seat_get_event', { p_id: s.event.id })).event;
    eq([after.layout, after.layout_rev], [before.layout, before.layout_rev], 'ผังของงานไม่ถูกแก้');
    await loadSqlFile(ctx, FIX12);
    const rows = checkRows(await ctx.db.exec(await selfCheckSql()));
    eq(rows.filter(([n]) => [1, 2, 3].includes(n)).map(([, v]) => v.startsWith('ยังเป็นแบบเดิม')), [true, true, true]);
    eq((await types(ctx)).t.length, 42, 'fix-12 เขียนรายชื่อกลับเป็น 42 ชนิด');
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX16))), 'รัน fix-16 ต่อท้ายแล้วถูกต้อง');
    eq((await types(ctx)).t, ITEM_TYPES);
  });

  test('สิทธิ์: seat_item_types / seat_item_hidden_types เรียกตรงไม่ได้ทุกบทบาท (เหมือน fix-12)', async (ctx, st) => {
    for (const fn of ['seat_item_types', 'seat_item_hidden_types']) {
      await expectErr(() => ctx.anon.rpc(fn, {}), 'permission denied', { code: '42501' });
      await expectErr(() => st.u.smgr.rpc(fn, {}), 'permission denied', { code: '42501' });
      await expectErr(() => ctx.service.rpc(fn, {}), 'permission denied', { code: '42501' });
    }
  });

  test('ยังไม่ได้รัน fix-12 → fix-16 หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    const ctx = await createDb({ upTo: 'supabase-fix-11-wedding-source-detail.sql' });
    await expectErr(() => loadSqlFile(ctx, FIX16),
      'ต้องรัน supabase-fix-12-seating.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)');
    eq((await ctx.pg.one(`select count(*)::int as n from pg_proc where proname in ('seat_item_types', 'seat_item_hidden_types')`)).n, 0);
  });
}
