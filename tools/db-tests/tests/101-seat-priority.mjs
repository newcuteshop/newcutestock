// supabase-fix-17 (09/12/2569): ปุ่ม "ตั้งความสำคัญ" (A/B/C/D) หลายรายชื่อพร้อมกัน — seat_bulk_update_parties {"priority": …}
//   บอส: "ทำปุ่มตั้งความสำคัญเลยครับ" (หลังรีเซ็ตความสำคัญแขกทั้งงานเพื่อจัดใหม่เอง)
//   ตารางตรวจผลทุกแถว "ถูกต้อง" (+ CRLF), ผลเดียวกับแอป (seat-prio-vectors.json ชุดเดียวกับ setNotePriority),
//   แทนที่ความสำคัญเดิม/เอาออก หมายเหตุอื่นอยู่ครบ, หมายเหตุเดิมเก็บในประวัติ, ค่าผิด/ยาวเกิน = ไม่แก้ใคร, งานอื่นไม่โดน,
//   ใส่ note ตรงยังไม่ได้, คีย์อื่นทำพร้อมกันได้, สิทธิ์ (ตัวช่วยเรียกตรงไม่ได้ · ฟังก์ชันที่ผู้ใช้เรียกได้เท่าเดิม),
//   รันซ้ำ 2 รอบ / รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้ / ยังไม่รัน fix-12 = หยุด
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb, loadSqlFile, eq, ok, expectErr, uuid, REPO } from '../run.mjs';
import { makeUsers, seedEvent, party, uuids } from './lib/seat.js';

const FIX12 = 'supabase-fix-12-seating.sql';
const FIX16 = 'supabase-fix-16-seating-more-items.sql';
const FIX17 = 'supabase-fix-17-seating-priority.sql';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const VECTORS = JSON.parse(readFileSync(path.join(HERE, 'lib', 'seat-prio-vectors.json'), 'utf8')).cases;
const checkRows = (res) => res.at(-1).rows.map((r) => [r['ลำดับ'], r['ผล']]);
const allOk = (rows) => rows.every(([, v]) => typeof v === 'string' && v.startsWith('ถูกต้อง'));
const selfCheckSql = async () => (await readFile(path.join(REPO, FIX17), 'utf8')).replace(/\r\n/g, '\n').split('\ncommit;\n')[1];
const notes = async (ctx, ids) => (await ctx.pg.all(`select id, note from public.seat_parties where id = any($1::uuid[])`, [ids]))
  .reduce((m, r) => ({ ...m, [r.id]: r.note }), {});

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.ev = (await seedEvent(st.u.sstaff)).event;
  st.other = (await seedEvent(st.u.sstaff, { name1: 'งาน', name2: 'อื่น' })).event;
}

export function register(test) {
  test('fix-17: ตารางตรวจผลท้ายไฟล์ถูกต้องทุกแถว (รันพร้อมไฟล์อื่นตามลำดับ)', async (ctx) => {
    const rows = checkRows(ctx.loadResults[FIX17]);
    eq(rows.map(([n]) => n), [1, 2, 3, 4]);
    ok(allOk(rows), `มีแถวที่ไม่ถูกต้อง: ${JSON.stringify(rows)}`);
    eq(rows[3][1], 'ถูกต้อง — แขกที่มีความสำคัญอยู่ตอนนี้ 0 รายการ (ไม่ได้แก้)');
  });

  test('ผลเดียวกับแอป: ทุกตัวอย่างใน seat-prio-vectors.json (ตัวช่วย + ผ่าน seat_bulk_update_parties)', async (ctx, st) => {
    ok(VECTORS.length >= 20, 'มีตัวอย่างพอ');
    for (const [note, letter, want] of VECTORS) {
      eq((await ctx.pg.one(`select public.seat_note_with_priority($1, $2) as r`, [note, letter])).r, want, `ตัวช่วย ${JSON.stringify([note, letter])}`);
      const p = await party(st.u.sstaff, st.ev.id, { name: 'ตัวอย่าง', note });
      const r = await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([p.id]), p_patch: { priority: letter } });
      eq(r, { updated: 1 });
      eq((await notes(ctx, [p.id]))[p.id], want, `ผ่านแก้หลายรายการ ${JSON.stringify([note, letter])}`);
      await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: uuids([p.id]), p_reason: 'ล้างตัวอย่าง' });
    }
  });

  test('ตั้งหลายรายชื่อ: แทนที่ของเดิม หมายเหตุอื่นอยู่ครบ ; เอาออก ; ประวัติเก็บหมายเหตุเดิม ; งานอื่นไม่โดน', async (ctx, st) => {
    const a = await party(st.u.sstaff, st.ev.id, { name: 'เอ', note: 'เชิญแล้ว รอตอบ · ความสำคัญ B · ข้อมูลติดต่อ: เพื่อนแม่' });
    const b = await party(st.u.sstaff, st.ev.id, { name: 'บี' });
    const c = await party(st.u.sstaff, st.ev.id, { name: 'ซี', note: 'ความสำคัญ A' });
    const o = await party(st.u.sstaff, st.other.id, { name: 'งานอื่น', note: 'ความสำคัญ D' });
    const ids = [a.id, b.id, c.id, o.id];
    const r = await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids(ids), p_patch: { priority: 'c' } });
    eq(r, { updated: 3 }, 'นับเฉพาะแขกของงานนี้');
    eq(await notes(ctx, ids), {
      [a.id]: 'ความสำคัญ C · เชิญแล้ว รอตอบ · ข้อมูลติดต่อ: เพื่อนแม่',
      [b.id]: 'ความสำคัญ C',
      [c.id]: 'ความสำคัญ C',
      [o.id]: 'ความสำคัญ D',
    });
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'party_bulk' order by id desc limit 1`, [st.ev.id]);
    eq(log.detail.priority, 'C');
    eq(log.detail.keys, ['priority']);
    eq(log.detail.before.map((x) => [x.id, x.note]).sort(), [
      [a.id, 'เชิญแล้ว รอตอบ · ความสำคัญ B · ข้อมูลติดต่อ: เพื่อนแม่'], [b.id, null], [c.id, 'ความสำคัญ A'],
    ].sort(), 'ประวัติเก็บหมายเหตุเดิมของทุกคนที่เปลี่ยน (กู้คืนได้)');
    // ซ้ำค่าเดิม = ไม่มีใครเปลี่ยน → ประวัติ before ว่าง
    await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([b.id]), p_patch: { priority: 'C' } });
    eq((await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'party_bulk' order by id desc limit 1`, [st.ev.id])).detail.before, []);
    // เอาออก + ทำพร้อม VIP ได้
    eq(await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id, b.id]), p_patch: { priority: null, vip: true } }), { updated: 2 });
    const after = await notes(ctx, [a.id, b.id]);
    eq([after[a.id], after[b.id]], ['เชิญแล้ว รอตอบ · ข้อมูลติดต่อ: เพื่อนแม่', null]);
    eq((await ctx.pg.all(`select vip from public.seat_parties where id = any($1::uuid[])`, [[a.id, b.id]])).map((x) => x.vip), [true, true]);
    // ฟีดการเปลี่ยนแปลงเห็นแขกที่แก้ (แอป sync แล้วป้ายเปลี่ยน)
    const ch = await st.u.sstaff.rpc('seat_event_changes', { p_id: st.ev.id, p_since: new Date(Date.now() - 60_000).toISOString() });
    ok(JSON.stringify(ch).includes(c.id), 'ฟีดการเปลี่ยนแปลงมีแขกที่ตั้งความสำคัญ');
  });

  test('ค่าผิด / ใส่หมายเหตุตรง / หมายเหตุยาวเกิน = ไม่แก้ใครเลย', async (ctx, st) => {
    const a = await party(st.u.sstaff, st.ev.id, { name: 'ค่าผิด', note: 'ความสำคัญ B' });
    for (const v of ['E', 'AB', '', 1, true, ['A'], { x: 1 }]) {
      await expectErr(() => st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id]), p_patch: { priority: v } }),
        'ความสำคัญต้องเป็น A, B, C หรือ D');
    }
    await expectErr(() => st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id]), p_patch: { note: 'x' } }),
      'แก้พร้อมกันได้เฉพาะ ฝ่าย/กลุ่ม/ป้าย/สถานะตอบรับ/ความสำคัญ');
    const long = await party(st.u.sstaff, st.ev.id, { name: 'ยาว', note: 'ก'.repeat(995) });
    await expectErr(() => st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id, long.id]), p_patch: { priority: 'A' } }),
      'หมายเหตุของแขก 1 รายการยาวเกิน 1000 ตัวอักษรเมื่อเติมความสำคัญ');
    eq(await notes(ctx, [a.id, long.id]), { [a.id]: 'ความสำคัญ B', [long.id]: 'ก'.repeat(995) }, 'ไม่มีใครโดนแก้');
    // เอาออกจากหมายเหตุยาว = สั้นลง ทำได้
    eq(await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([long.id]), p_patch: { priority: null } }), { updated: 1 });
  });

  test('สิทธิ์: ตัวช่วยเรียกตรงไม่ได้ทุกบทบาท ; คนไม่มีสิทธิ์ผังงานแต่งตั้งไม่ได้', async (ctx, st) => {
    await expectErr(() => ctx.anon.rpc('seat_note_with_priority', { p_note: 'x', p_letter: 'A' }), 'permission denied', { code: '42501' });
    await expectErr(() => st.u.smgr.rpc('seat_note_with_priority', { p_note: 'x', p_letter: 'A' }), 'permission denied', { code: '42501' });
    await expectErr(() => ctx.service.rpc('seat_note_with_priority', { p_note: 'x', p_letter: 'A' }), 'permission denied', { code: '42501' });
    const a = await party(st.u.sstaff, st.ev.id, { name: 'สิทธิ์' });
    await expectErr(() => st.u.none.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id]), p_patch: { priority: 'A' } }),
      'ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง');
    eq((await notes(ctx, [a.id]))[a.id], null);
  });

  test('SQL Editor เก็บไฟล์เป็น CRLF: รันทั้งไฟล์แบบ CRLF แล้วตารางตรวจผลยังถูกต้องทุกแถว', async () => {
    const ctx = await createDb({ upTo: FIX16 });
    const text = (await readFile(path.join(REPO, FIX17), 'utf8')).replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
    const rows = checkRows(await ctx.db.exec(text));
    ok(allOk(rows), JSON.stringify(rows));
  });

  test('ก่อนรันไฟล์นี้: ตั้งความสำคัญหลายรายการไม่ได้ (ข้อความเดิม — แอปแปลเป็น "ต้องรัน fix-17") และไม่มีใครโดนแก้', async () => {
    const ctx = await createDb({ upTo: FIX16 });
    const u = await makeUsers(ctx);
    const ev = (await seedEvent(u.sstaff)).event;
    const a = await party(u.sstaff, ev.id, { name: 'ก่อนรัน', note: 'ญาติ' });
    await expectErr(() => u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: ev.id, p_ids: uuids([a.id]), p_patch: { priority: 'A' } }),
      'แก้พร้อมกันได้เฉพาะ ฝ่าย/กลุ่ม/ป้าย/สถานะตอบรับ');
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX17))), 'รันไฟล์แล้วถูกต้อง');
    eq(await u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: ev.id, p_ids: uuids([a.id]), p_patch: { priority: 'A' } }), { updated: 1 });
    eq((await notes(ctx, [a.id]))[a.id], 'ความสำคัญ A · ญาติ');
  });

  test('รันไฟล์ซ้ำ 2 รอบ: ถูกต้อง แขกไม่ถูกแก้ ; รัน fix-12 ซ้ำแล้วตารางตรวจผลจับได้ ; รัน fix-17 ต่อท้ายกลับมาถูกต้อง', async () => {
    const ctx = await createDb();
    const u = await makeUsers(ctx);
    const ev = (await seedEvent(u.sstaff)).event;
    const a = await party(u.sstaff, ev.id, { name: 'รันซ้ำ', note: 'ความสำคัญ B · ญาติ' });
    for (let i = 0; i < 2; i++) {
      const rows = checkRows(await loadSqlFile(ctx, FIX17));
      ok(allOk(rows), JSON.stringify(rows));
      eq(rows[3][1], 'ถูกต้อง — แขกที่มีความสำคัญอยู่ตอนนี้ 1 รายการ (ไม่ได้แก้)');
    }
    eq((await notes(ctx, [a.id]))[a.id], 'ความสำคัญ B · ญาติ');
    await loadSqlFile(ctx, FIX12);
    const rows = checkRows(await ctx.db.exec(await selfCheckSql()));
    ok(rows[0][1].startsWith('ยังเป็นแบบเดิม'), JSON.stringify(rows));
    ok(allOk(checkRows(await loadSqlFile(ctx, FIX17))), 'รัน fix-17 ต่อท้ายแล้วถูกต้อง');
  });

  test('ยังไม่ได้รัน fix-12 → fix-17 หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    const ctx = await createDb({ upTo: 'supabase-fix-11-wedding-source-detail.sql' });
    await expectErr(() => loadSqlFile(ctx, FIX17),
      'ต้องรัน supabase-fix-12-seating.sql ให้เสร็จก่อน แล้วค่อยรันไฟล์นี้ (ยังไม่ได้แก้อะไรในฐานข้อมูล)');
    eq((await ctx.pg.one(`select count(*)::int as n from pg_proc where proname = 'seat_note_with_priority'`)).n, 0);
  });
}
