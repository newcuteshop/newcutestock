// ผังงานแต่ง: บันทึกซองช่วยงาน (seat_env_*) — สิทธิ์ทุกบทบาท, อ่านตารางตรงไม่ได้, เลขซองรันต่อเนื่อง/กดซ้ำได้ซองเดิม,
// ใครเห็นยอด (ผู้จัดการ / พนักงานเห็นของตัวเอง / เปิดให้เห็นทั้งหมด), แก้-ยกเลิก-กู้คืน + ประวัติ, นับเงินปิดยอด,
// ไม่หลุดไปหน้าแขก/ข้อมูลแขก, ลบข้อมูลส่วนตัวหลังงาน, งานเก็บถาวร/ลบงานที่มีซอง, รันไฟล์ซ้ำ
import { eq, ok, money, expectErr, uuid, loadSqlFile } from '../run.mjs';
import { makeUsers, seedEvent, party, bkkToday, addDays, ENV_FNS, ENV_TABLES } from './lib/seat.js';

const NO_PERM = 'ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง';
const MGR_ONLY = 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น';

// การนับเงินล็อกงานแบบผูกขาด — ทดสอบด้วย PREPARE TRANSACTION (PGlite มีการเชื่อมต่อเดียว)
export const dbOptions = { preparedTransactions: 2 };

const rec = (u, ev, p) => u.rpc('seat_env_record', { p_event_id: ev, p });
const upd = (u, p) => u.rpc('seat_env_update', { p });
const setVoid = (u, id, v, reason, updatedAt) =>
  u.rpc('seat_env_set_void', { p_id: id, p_void: v, p_reason: reason, p_updated_at: updatedAt });
const cnt = (u, ev, p) => u.rpc('seat_env_save_count', { p_event_id: ev, p });
const book = (u, ev, since) => u.rpc('seat_env_get', since ? { p_event_id: ev, p_since: since } : { p_event_id: ev });

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.desk2 = await ctx.makeUser({ name: 'โต๊ะรับซอง 2', perms: { seating: true } });
  st.other = (await seedEvent(st.u.sstaff, { name1: 'งาน', name2: 'อื่น' })).event;
  st.otherParty = await party(st.u.sstaff, st.other.id, { name: 'แขกงานอื่น' });
}

export function register(test) {
  test('สิทธิ์: ฟังก์ชันซอง 7 ตัว × ผู้ใช้ทุกแบบ / anon และ service_role เรียกไม่ได้ / ตารางซองอ่าน-เขียนตรงไม่ได้ทุกบทบาท', async (ctx, st) => {
    const ev = st.other.id;
    const x = uuid();
    // [ชื่อ, อาร์กิวเมนต์, ผู้จัดการเท่านั้น]
    const calls = [
      ['seat_env_get', { p_event_id: ev }, false],
      ['seat_env_record', { p_event_id: ev, p: { client_id: uuid() } }, false],
      ['seat_env_update', { p: { id: x, updated_at: 'x' } }, false],
      ['seat_env_set_void', { p_id: x, p_void: true, p_reason: 'ทดสอบสิทธิ์', p_updated_at: 'x' }, false],
      ['seat_env_save_settings', { p_event_id: ev, p: { bogus: 1 } }, true],
      ['seat_env_save_count', { p_event_id: ev, p: { client_id: uuid() } }, false],
      ['seat_env_history', { p_event_id: ev }, true],
    ];
    eq(calls.map((c) => c[0]).sort(), [...ENV_FNS].sort(), 'ครอบคลุมครบ 7 ตัว');
    for (const who of ['none', 'newcute', 'rental', 'wedding']) {
      for (const [fn, args] of calls) {
        await expectErr(() => st.u[who].rpc(fn, args), NO_PERM, { code: '42501' }).catch((e) => { throw new Error(`${who} ${fn}: ${e.message}`); });
      }
    }
    for (const [fn, args, mgr] of calls) {
      if (mgr) {
        await expectErr(() => st.u.sstaff.rpc(fn, args), MGR_ONLY, { code: '42501' });
      } else if (fn === 'seat_env_save_count') {
        await expectErr(() => st.u.sstaff.rpc(fn, args), 'นับเงินปิดยอดได้เฉพาะผู้จัดการ', { code: '42501' });
      } else {
        try { await st.u.sstaff.rpc(fn, args); } catch (e) { ok(e.code !== '42501', `พนักงาน ${fn} โดนปฏิเสธสิทธิ์ (${e.message})`); }
      }
      for (const who of ['smgr', 'admin']) {
        try { await st.u[who].rpc(fn, args); } catch (e) { ok(e.code !== '42501', `${who} ${fn} โดนปฏิเสธสิทธิ์ (${e.message})`); }
      }
      await expectErr(() => ctx.anon.rpc(fn, args), 'permission denied', { code: '42501' });
      await expectErr(() => ctx.service.rpc(fn, args), 'permission denied', { code: '42501' });
    }
    await expectErr(() => st.u.sstaff.rpc('seat_env_set_void', { p_id: x, p_void: false, p_reason: 'กู้คืน', p_updated_at: 'x' }), MGR_ONLY, { code: '42501' });
    for (const t of ENV_TABLES) {
      for (const s of [st.u.sstaff, st.u.smgr, st.u.admin, st.u.none, ctx.anon, ctx.service]) {
        await expectErr(() => s.all(`select * from public.${t}`), 'permission denied');
      }
    }
    await expectErr(() => st.u.admin.all(`delete from public.seat_envelopes`), 'permission denied');
    await expectErr(() => ctx.service.all(`update public.seat_env_books set staff_see_all = true`), 'permission denied');
  });

  test('บันทึกซอง: เลขรัน 1,2,3… / client_id เดิม = ซองเดิมเลขเดิม / ฝ่ายตามแขก / 0 หรือว่าง = ไม่ระบุยอด / ตรวจค่าแล้วเลขไม่ข้าม', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'ซอง', name2: 'เลขรัน' });
    const pA = await party(st.u.sstaff, event.id, { name: 'ป้าแดง', nickname: 'แดง', side: 'bride' });
    const cid = uuid();
    const r1 = await rec(st.u.sstaff, event.id, { client_id: cid, party_id: pA.id, amount: 1000, desk: 'โต๊ะซอง 1' });
    eq([r1.already_saved, r1.envelope.no, r1.envelope.giver_name, r1.envelope.side, r1.envelope.method, r1.envelope.desk,
      r1.envelope.mine, r1.envelope.recorded_by_name, r1.envelope.voided, r1.envelope.party_id, r1.envelope.client_id],
    [false, 1, 'ป้าแดง (แดง)', 'bride', 'cash', 'โต๊ะซอง 1', true, 'พนักงานผังงาน', false, pA.id, cid]);
    money(r1.envelope.amount, 1000);
    const again = await rec(st.u.sstaff, event.id, { client_id: cid, party_id: pA.id, amount: 5000 });
    eq([again.already_saved, again.envelope.no, again.envelope.id], [true, 1, r1.envelope.id]);
    money(again.envelope.amount, 1000);
    const r2 = await rec(st.u.sstaff, event.id, { client_id: uuid(), giver_name: 'ลุงชัย', side: 'groom', amount: 0, method: 'transfer' });
    eq([r2.envelope.no, r2.envelope.amount, r2.envelope.party_id, r2.envelope.side, r2.envelope.method], [2, null, null, 'groom', 'transfer']);
    const r3 = await rec(st.u.sstaff, event.id, { client_id: uuid(), giver_name: 'เพื่อนบ้าน', amount: '' });
    eq([r3.envelope.no, r3.envelope.amount, r3.envelope.side], [3, null, 'both']);
    const r4 = await rec(st.u.sstaff, event.id, { client_id: uuid(), giver_name: 'คุณสมศรี', amount: '1500.50', method: 'other', note: 'มีทอง 1 สลึง' });
    eq([r4.envelope.no, r4.envelope.method, r4.envelope.note], [4, 'other', 'มีทอง 1 สลึง']);
    money(r4.envelope.amount, 1500.5);
    for (const [p, msg] of [
      [{ giver_name: '' }, 'กรุณาใส่ชื่อผู้ให้ซอง'],
      [{ giver_name: 'ก'.repeat(121) }, 'ชื่อผู้ให้ซองยาวเกินไป'],
      [{ giver_name: 'x', amount: -1 }, 'ยอดเงินต้องไม่ติดลบ'],
      [{ giver_name: 'x', amount: 10000000.01 }, 'ยอดเงินต้องไม่เกิน 10,000,000 บาท'],
      [{ giver_name: 'x', amount: 1.234 }, 'ยอดเงินใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง'],
      [{ giver_name: 'x', amount: '1,000' }, 'ยอดเงินไม่ถูกต้อง'],
      [{ giver_name: 'x', method: 'cheque' }, 'วิธีรับไม่ถูกต้อง'],
      [{ giver_name: 'x', side: 'left' }, 'ฝ่ายไม่ถูกต้อง'],
      [{ party_id: st.otherParty.id }, 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)'],
    ]) {
      await expectErr(() => rec(st.u.sstaff, event.id, { client_id: uuid(), ...p }), msg);
    }
    await expectErr(() => rec(st.u.sstaff, event.id, { giver_name: 'ไม่มีรหัสคำขอ' }), 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
    await expectErr(() => rec(st.u.sstaff, st.other.id, { client_id: cid, giver_name: 'ใช้รหัสของงานอื่น' }), 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
    // สองโต๊ะสลับกันบันทึก → เลขไม่ซ้ำ ไม่ข้าม (ที่บันทึกไม่ผ่านด้านบนไม่กินเลข)
    for (let i = 0; i < 6; i++) await rec(i % 2 ? st.desk2 : st.u.sstaff, event.id, { client_id: uuid(), giver_name: `สลับ ${i}` });
    // ชื่อซ้ำ → บอกเลขซองเดิม (ไม่บล็อก): แขกคนเดิม / ชื่อเดียวกันหลังตัดคำนำหน้า
    eq((await rec(st.desk2, event.id, { client_id: uuid(), party_id: pA.id })).same_giver_nos, [1]);
    eq((await rec(st.desk2, event.id, { client_id: uuid(), giver_name: 'สมศรี' })).same_giver_nos, [4]);
    const all = await book(st.u.smgr, event.id);
    eq(all.envelopes.map((e) => e.no), [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 'ใหม่สุดก่อน ไม่ซ้ำ ไม่ข้าม');
    eq([all.last_no, all.full], [12, true]);
    const logs = await ctx.pg.all(`select action, detail from public.seat_env_logs where envelope_id = $1`, [r1.envelope.id]);
    eq(logs.map((l) => [l.action, l.detail.no, l.detail.giver_name]), [['record', 1, 'ป้าแดง (แดง)']]);
  });

  test('ใครเห็นยอด: ผู้จัดการ/แอดมินเห็นทั้งหมด / พนักงานเห็นเฉพาะที่ตัวเองบันทึก + จำนวนซอง / เปิดให้เห็นทั้งหมดรายงาน / p_since', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'เห็น', name2: 'ยอด' });
    await rec(st.u.sstaff, event.id, { client_id: uuid(), giver_name: 'ของโต๊ะหนึ่ง', side: 'groom', amount: 1000 });
    await rec(st.u.sstaff, event.id, { client_id: uuid(), giver_name: 'ของโต๊ะหนึ่งไม่มียอด', side: 'bride' });
    await rec(st.desk2, event.id, { client_id: uuid(), giver_name: 'ความลับโต๊ะสอง', side: 'bride', amount: 4321.5 });
    await rec(st.u.smgr, event.id, { client_id: uuid(), giver_name: 'ผู้จัดการรับเอง', side: 'both', amount: 500, method: 'transfer' });
    const own = await book(st.u.sstaff, event.id);
    eq([own.view, own.envelopes.length, own.totals.count, own.totals.no_amount, own.totals.sum, own.totals.avg, own.counts],
      ['own', 2, 4, 1, null, null, []]);
    ok(own.envelopes.every((e) => e.mine), 'เห็นแต่ของตัวเอง');
    ok(own.totals.cells.length === 9 && own.totals.cells.every((c) => c.sum === null), 'cells ต้องไม่มียอด');
    eq(own.totals.cells.find((c) => c.side === 'bride' && c.method === 'cash').count, 2);
    const ownText = JSON.stringify(own);
    for (const bad of ['4321.5', 'ความลับโต๊ะสอง', 'ผู้จัดการรับเอง']) ok(!ownText.includes(bad), `พนักงานเห็น ${bad}`);
    const mgr = await book(st.u.smgr, event.id);
    eq([mgr.view, mgr.envelopes.length, mgr.totals.count, mgr.totals.no_amount], ['manager', 4, 4, 1]);
    money(mgr.totals.sum, 5821.5);
    money(mgr.totals.avg, 1940.5);
    money(mgr.totals.cells.find((c) => c.side === 'bride' && c.method === 'cash').sum, 4321.5);
    money(mgr.totals.cells.find((c) => c.side === 'both' && c.method === 'transfer').sum, 500);
    eq((await book(st.u.admin, event.id)).view, 'manager');
    await expectErr(() => st.u.sstaff.rpc('seat_env_save_settings', { p_event_id: event.id, p: { staff_see_all: true } }), MGR_ONLY, { code: '42501' });
    await expectErr(() => st.u.smgr.rpc('seat_env_save_settings', { p_event_id: event.id, p: { staff_see_all: 'yes' } }), 'การให้พนักงานเห็นยอดซองไม่ถูกต้อง');
    const s1 = await st.u.smgr.rpc('seat_env_save_settings', { p_event_id: event.id, p: { staff_see_all: true } });
    eq([s1.staff_see_all, s1.settings_by_name], [true, 'ผู้จัดการผังงาน']);
    const seeAll = await book(st.u.sstaff, event.id);
    eq([seeAll.view, seeAll.envelopes.length, seeAll.settings.staff_see_all], ['all', 4, true]);
    money(seeAll.totals.sum, 5821.5);
    await st.u.smgr.rpc('seat_env_save_settings', { p_event_id: event.id, p: { staff_see_all: false } });
    eq((await book(st.u.sstaff, event.id)).view, 'own');
    const h = await st.u.smgr.rpc('seat_env_history', { p_event_id: event.id });
    eq(h.filter((l) => l.action === 'settings').map((l) => l.detail.new.staff_see_all), [false, true]);
    // อัปเดตเฉพาะที่เปลี่ยน
    const target = mgr.envelopes.find((e) => e.giver_name === 'ของโต๊ะหนึ่ง');
    await upd(st.u.sstaff, { id: target.id, updated_at: target.updated_at, note: 'แก้หลังโหลด' });
    const delta = await book(st.u.smgr, event.id, mgr.server_now);
    eq([delta.full, delta.envelopes.map((e) => e.note)], [false, ['แก้หลังโหลด']]);
    eq(delta.totals.count, 4, 'ยอดรวมมาเต็มทุกครั้ง');
  });

  test('แก้ไข/ยกเลิก/กู้คืน: เจ้าของแก้ของตัวเองได้ / ของคนอื่นไม่ได้ / ผู้จัดการได้ / กันเขียนทับ / เหตุผล / ประวัติค่าเดิม→ค่าใหม่', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'แก้', name2: 'ซอง' });
    const a = (await rec(st.u.sstaff, event.id, { client_id: uuid(), giver_name: 'ลุงแก้', amount: 100 })).envelope;
    const b = (await rec(st.desk2, event.id, { client_id: uuid(), giver_name: 'ของคนอื่น', amount: 200 })).envelope;
    const u1 = await upd(st.u.sstaff, { id: a.id, updated_at: a.updated_at, amount: 1000, side: 'groom' });
    eq([u1.changed, u1.envelope.side, u1.envelope.edit_count, u1.envelope.no], [true, 'groom', 1, a.no]);
    money(u1.envelope.amount, 1000);
    await expectErr(() => upd(st.u.sstaff, { id: a.id, updated_at: a.updated_at, amount: 2000 }), 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่');
    const same = await upd(st.u.sstaff, { id: a.id, updated_at: u1.envelope.updated_at, amount: '1000.00' });
    eq([same.changed, same.envelope.edit_count, same.envelope.updated_at], [false, 1, u1.envelope.updated_at]);
    await expectErr(() => upd(st.u.sstaff, { id: b.id, updated_at: b.updated_at, amount: 1 }), 'แก้ไข/ยกเลิกได้เฉพาะซองที่คุณบันทึกเอง', { code: '42501' });
    await expectErr(() => setVoid(st.u.sstaff, b.id, true, 'ผิดคน', b.updated_at), 'แก้ไข/ยกเลิกได้เฉพาะซองที่คุณบันทึกเอง', { code: '42501' });
    const ub = await upd(st.u.smgr, { id: b.id, updated_at: b.updated_at, note: 'ผู้จัดการแก้ให้', side: 'bride' });
    eq([ub.envelope.note, ub.envelope.side], ['ผู้จัดการแก้ให้', 'bride']);
    await expectErr(() => upd(st.u.sstaff, { id: uuid(), updated_at: 'x' }), 'ไม่พบบันทึกซองนี้');
    await expectErr(() => setVoid(st.u.sstaff, a.id, true, '', u1.envelope.updated_at), 'กรุณาระบุเหตุผลที่ยกเลิกซอง');
    const v1 = await setVoid(st.u.sstaff, a.id, true, 'บันทึกซ้ำกับเลข 2', u1.envelope.updated_at);
    eq([v1.already, v1.envelope.voided, v1.envelope.void_reason, v1.envelope.void_by_name], [false, true, 'บันทึกซ้ำกับเลข 2', 'พนักงานผังงาน']);
    eq((await setVoid(st.u.sstaff, a.id, true, 'กดซ้ำ', u1.envelope.updated_at)).already, true, 'ยกเลิกซ้ำ = คืนสถานะเดิม');
    await expectErr(() => upd(st.u.sstaff, { id: a.id, updated_at: v1.envelope.updated_at, amount: 5 }), 'ซองนี้ถูกยกเลิกแล้ว แก้ไขไม่ได้');
    eq([v1.totals.count, v1.totals.void_count], [1, 1]);
    await expectErr(() => setVoid(st.u.sstaff, a.id, false, 'ขอคืน', v1.envelope.updated_at), MGR_ONLY, { code: '42501' });
    await expectErr(() => setVoid(st.u.smgr, a.id, false, 'ก', v1.envelope.updated_at), 'กรุณาระบุเหตุผลที่กู้คืนซอง');
    const v3 = await setVoid(st.u.smgr, a.id, false, 'ยกเลิกผิดซอง', v1.envelope.updated_at);
    eq([v3.envelope.voided, v3.envelope.void_reason, v3.envelope.no], [false, null, a.no]);
    await expectErr(() => st.u.sstaff.rpc('seat_env_history', { p_event_id: event.id }), MGR_ONLY, { code: '42501' });
    const h = await st.u.smgr.rpc('seat_env_history', { p_event_id: event.id, p_envelope_id: a.id });
    eq(h.map((x) => x.action), ['unvoid', 'void', 'update', 'record']);
    eq([h[2].detail.old, h[2].detail.new, h[2].actor_name], [{ amount: 100, side: 'both' }, { amount: 1000, side: 'groom' }, 'พนักงานผังงาน']);
    eq([h[1].detail.reason, h[0].detail.reason, h[0].detail.old_reason, h[0].actor_name],
      ['บันทึกซ้ำกับเลข 2', 'ยกเลิกผิดซอง', 'บันทึกซ้ำกับเลข 2', 'ผู้จัดการผังงาน']);
  });

  test('นับเงินปิดยอด: เทียบเฉพาะเงินสดที่ไม่ยกเลิก / client_id เดิม / หลังปิดยอดพนักงานแก้ไม่ได้ ผู้จัดการแก้ยอดต้องมีเหตุผล / ซองมาหลังนับ', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'นับ', name2: 'เงิน' });
    const r = async (p) => (await rec(st.u.sstaff, event.id, { client_id: uuid(), ...p })).envelope;
    const g1 = await r({ giver_name: 'บ่าวหนึ่ง', side: 'groom', amount: 1000 });
    await r({ giver_name: 'บ่าวสอง', side: 'groom', amount: 500 });
    const g3 = await r({ giver_name: 'บ่าวไม่ใส่ยอด', side: 'groom' });
    await r({ giver_name: 'สาวหนึ่ง', side: 'bride', amount: 2000 });
    await r({ giver_name: 'สาวโอน', side: 'bride', amount: 3000, method: 'transfer' });
    const bv = await r({ giver_name: 'สาวยกเลิก', side: 'bride', amount: 999 });
    await setVoid(st.u.sstaff, bv.id, true, 'บันทึกผิดงาน', bv.updated_at);
    await expectErr(() => cnt(st.u.sstaff, event.id, { client_id: uuid(), mode: 'total', counted_total: 1 }), 'นับเงินปิดยอดได้เฉพาะผู้จัดการ', { code: '42501' });
    await expectErr(() => cnt(st.u.smgr, event.id, { client_id: uuid() }), 'กรุณาเลือกแบบการนับ');
    await expectErr(() => cnt(st.u.smgr, event.id, { client_id: uuid(), mode: 'sides' }), 'กรุณาใส่ยอดเงินที่นับได้อย่างน้อย 1 ฝ่าย');
    await expectErr(() => cnt(st.u.smgr, event.id, { client_id: uuid(), mode: 'total' }), 'กรุณาใส่ยอดเงินที่นับได้');
    await expectErr(() => cnt(st.u.smgr, event.id, { client_id: uuid(), mode: 'total', counted_total: -5 }), 'ต้องไม่ติดลบ');
    const cid = uuid();
    const c1 = await cnt(st.u.smgr, event.id, { client_id: cid, mode: 'sides', counted_groom: 2000, counted_bride: '1990', witnesses: 'แม่เจ้าบ่าว, น้าเจ้าสาว' });
    eq([c1.already_saved, c1.count.mode, c1.count.counted_both, c1.count.counted_by_name, c1.count.witnesses],
      [false, 'sides', null, 'ผู้จัดการผังงาน', 'แม่เจ้าบ่าว, น้าเจ้าสาว']);
    money(c1.count.counted_total, 3990);
    money(c1.count.recorded_total, 3500);
    money(c1.count.diff_total, 490);
    eq(c1.count.recorded.groom, { sum: 1500, count: 3, no_amount: 1 });
    eq(c1.count.recorded.bride, { sum: 2000, count: 1, no_amount: 0 });
    eq(c1.count.recorded.total, { sum: 3500, count: 4, no_amount: 1 });
    eq((await cnt(st.u.smgr, event.id, { client_id: cid, mode: 'total', counted_total: 1 })).already_saved, true);
    await expectErr(() => upd(st.u.sstaff, { id: g3.id, updated_at: g3.updated_at, amount: 490 }), 'ปิดยอดซองแล้ว', { code: '42501' });
    await expectErr(() => setVoid(st.u.sstaff, g3.id, true, 'ทดสอบ', g3.updated_at), 'ปิดยอดซองแล้ว', { code: '42501' });
    await expectErr(() => upd(st.u.smgr, { id: g3.id, updated_at: g3.updated_at, amount: 490 }), 'กรุณาระบุเหตุผลที่แก้ยอดหลังปิดยอด');
    await upd(st.u.smgr, { id: g3.id, updated_at: g3.updated_at, amount: 490, reason: 'เปิดซองแล้วนับได้ 490' });
    await upd(st.u.smgr, { id: g1.id, updated_at: g1.updated_at, note: 'ซองสีชมพู' });
    await r({ giver_name: 'มาสาย', side: 'groom', amount: 100 });
    const t = (await book(st.u.smgr, event.id)).totals;
    eq([t.after_count, t.changed_after_count, !!t.last_count_at], [1, 2, true]);
    const c2 = await cnt(st.u.smgr, event.id, { client_id: uuid(), mode: 'total', counted_total: 4090 });
    money(c2.count.recorded_total, 4090);
    money(c2.count.diff_total, 0);
    const b = await book(st.u.smgr, event.id);
    eq([b.counts.map((c) => c.mode), b.totals.after_count, b.totals.changed_after_count], [['total', 'sides'], 0, 0]);
    // ผู้จัดการเปิดให้พนักงานเห็นยอด → พนักงานนับได้
    await st.u.smgr.rpc('seat_env_save_settings', { p_event_id: event.id, p: { staff_see_all: true } });
    eq((await cnt(st.u.sstaff, event.id, { client_id: uuid(), mode: 'total', counted_total: 4000 })).count.diff_total, -90);
  });

  test('ปิดสิทธิ์เห็นยอดแล้ว: client_id เก่า (การนับ/ซองของคนอื่น) เรียกซ้ำไม่ได้ข้อมูล / client_id ส่งให้เฉพาะคนที่บันทึก-นับ', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'ปิด', name2: 'สิทธิ์' });
    const ev = event.id;
    await st.u.smgr.rpc('seat_env_save_settings', { p_event_id: ev, p: { staff_see_all: true } });
    const myCid = uuid();
    await rec(st.u.sstaff, ev, { client_id: myCid, giver_name: 'ของฉันเอง', amount: 100 });
    const otherCid = uuid();
    const other = (await rec(st.desk2, ev, { client_id: otherCid, giver_name: 'ลุงลับ', amount: 5000 })).envelope;
    // เห็นทั้งหมดอยู่: เห็นซองคนอื่นได้ แต่ไม่ได้ client_id ของซองคนอื่น
    const seen = await book(st.u.sstaff, ev);
    eq(seen.view, 'all');
    eq(seen.envelopes.map((e) => [e.giver_name, e.client_id]), [['ลุงลับ', null], ['ของฉันเอง', myCid]]);
    eq((await rec(st.u.sstaff, ev, { client_id: otherCid, giver_name: 'x' })).envelope.client_id, null, 'เรียกซ้ำตอนเห็นทั้งหมด = ไม่ได้ client_id');
    const countCid = uuid();
    const c = await cnt(st.u.sstaff, ev, { client_id: countCid, mode: 'total', counted_total: 5100 });
    eq(c.count.client_id, countCid, 'คนนับได้ client_id ของตัวเอง');
    eq((await book(st.u.smgr, ev)).counts.map((x) => x.client_id), [null], 'คนอื่นไม่ได้ client_id ของการนับ');
    // ผู้จัดการปิดสิทธิ์ แล้วแก้ยอด
    await st.u.smgr.rpc('seat_env_save_settings', { p_event_id: ev, p: { staff_see_all: false } });
    await upd(st.u.smgr, { id: other.id, updated_at: other.updated_at, amount: 9999, note: 'แก้หลังปิดสิทธิ์', reason: 'ทดสอบ' });
    const own = await book(st.u.sstaff, ev);
    eq([own.view, own.totals.sum], ['own', null]);
    await expectErr(() => cnt(st.u.sstaff, ev, { client_id: countCid }), 'นับเงินปิดยอดได้เฉพาะผู้จัดการ', { code: '42501' });
    await expectErr(() => rec(st.u.sstaff, ev, { client_id: otherCid, giver_name: 'x' }), 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
    // ของตัวเองยังเรียกซ้ำได้ (เน็ตหลุดแล้วกดซ้ำ) ; ผู้จัดการ/เจ้าของซองเรียกซ้ำได้ตามเดิม
    const mine = await rec(st.u.sstaff, ev, { client_id: myCid, giver_name: 'ของฉันเอง' });
    eq([mine.already_saved, mine.envelope.client_id, mine.totals.sum], [true, myCid, null]);
    eq((await rec(st.desk2, ev, { client_id: otherCid, giver_name: 'x' })).already_saved, true);
    const m = await rec(st.u.smgr, ev, { client_id: otherCid, giver_name: 'x' });
    eq([m.already_saved, m.envelope.client_id], [true, null]);
    money(m.totals.sum, 10099);
    eq((await cnt(st.u.smgr, ev, { client_id: countCid })).already_saved, true);
  });

  test('นับเงินระหว่างมีซองค้างอยู่: การนับล็อกงานแบบผูกขาด (รอซองที่กำลังบันทึกเสร็จก่อน) / ซองที่มาหลังนับขึ้น "หลังนับ" แม้รายการเริ่มก่อน', async (ctx, st) => {
    const { event } = await seedEvent(st.u.sstaff, { name1: 'นับ', name2: 'พร้อมกัน' });
    const ev = event.id;
    const first = (await rec(st.u.sstaff, ev, { client_id: uuid(), giver_name: 'มาก่อน', amount: 1000 })).envelope;
    const as = async (user, sql, params) => {
      await ctx.db.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true),
                                 set_config('role', 'authenticated', true)`, [user.uid]);
      return (await ctx.db.query(sql, params)).rows[0]?.r;
    };
    const countSql = 'select public.seat_env_save_count($1, $2::jsonb) as r';
    // 1) การนับที่ยังไม่ commit ถือล็อกงานแบบผูกขาด → บันทึก/แก้/ยกเลิกซอง (ล็อกแบบแชร์) ต้องรอ
    await ctx.db.exec('begin');
    try {
      await as(st.u.smgr, countSql, [ev, JSON.stringify({ client_id: uuid(), mode: 'total', counted_total: 1000 })]);
      await ctx.db.exec('reset role');
      await ctx.db.exec(`prepare transaction 'seat_env_count_lock'`);
    } catch (e) {
      await ctx.db.exec('rollback');
      throw e;
    }
    try {
      await expectErr(() => ctx.pg.query('select 1 from public.seat_events where id = $1 for share nowait', [ev]), 'could not obtain lock', { code: '55P03' });
    } finally {
      await ctx.db.exec(`rollback prepared 'seat_env_count_lock'`);
    }
    eq((await book(st.u.smgr, ev)).counts.length, 0);
    // 2) ในรายการเดียวกัน: นับก่อน แล้วซองใหม่ + แก้ซอง → ต้องขึ้นว่า "หลังนับ" (เวลาจริง ไม่ใช่เวลาเริ่มรายการ)
    await ctx.db.exec('begin');
    try {
      await as(st.u.smgr, countSql, [ev, JSON.stringify({ client_id: uuid(), mode: 'total', counted_total: 1000 })]);
      await as(st.u.sstaff, 'select public.seat_env_record($1, $2::jsonb) as r', [ev, JSON.stringify({ client_id: uuid(), giver_name: 'มาระหว่างนับ', amount: 300 })]);
      await as(st.u.smgr, 'select public.seat_env_update($1::jsonb) as r', [JSON.stringify({ id: first.id, updated_at: first.updated_at, note: 'ซองสีทอง' })]);
      await ctx.db.exec('reset role');
      await ctx.db.exec('commit');
    } catch (e) {
      await ctx.db.exec('rollback');
      throw e;
    }
    const b = await book(st.u.smgr, ev);
    eq([b.totals.count, b.totals.after_count, b.totals.changed_after_count], [2, 1, 1]);
    money(b.totals.sum, 1300);
    money(b.counts[0].recorded_total, 1000);
  });

  test('ไม่หลุดไปหน้าแขก/ข้อมูลแขก: ค้นชื่อผู้ให้ซองไม่เจอ / คำตอบหน้าแขกและข้อมูลงานไม่มีชื่อ-ยอดซอง', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'ลับ', name2: 'ซอง' });
    const p = await party(st.u.sstaff, s.event.id, { name: 'แขกมีโต๊ะ', table_id: s.t.a1.id });
    await rec(st.u.sstaff, s.event.id, { client_id: uuid(), giver_name: 'ผู้ให้ลับเฉพาะ', amount: 7777.77, note: 'โน้ตซองลับ' });
    await rec(st.u.sstaff, s.event.id, { client_id: uuid(), party_id: p.id, amount: 8888.88 });
    const miss = await ctx.service.rpc('seat_pub_search', { p_slug: s.event.slug, p_q: 'ผู้ให้ลับเฉพาะ' });
    eq([miss.state, miss.results.length], ['ok', 0]);
    const answers = [
      await ctx.service.rpc('seat_pub_event', { p_slug: s.event.slug }),
      await ctx.service.rpc('seat_pub_search', { p_slug: s.event.slug, p_q: 'แขกมีโต๊ะ' }),
      await ctx.service.rpc('seat_pub_party', { p_slug: s.event.slug, p_token: p.token }),
      await st.u.sstaff.rpc('seat_get_event', { p_id: s.event.id }),
      await st.u.sstaff.rpc('seat_event_changes', { p_id: s.event.id, p_since: '2000-01-01T00:00:00Z' }),
      await st.u.sstaff.rpc('seat_list_events', {}),
      await st.u.sstaff.all(`select * from public.seat_logs`),
      await st.u.sstaff.all(`select * from public.seat_parties`),
    ];
    eq(answers[1].results.length, 1);
    const text = JSON.stringify(answers);
    for (const bad of ['7777.77', '8888.88', 'ผู้ให้ลับเฉพาะ', 'โน้ตซองลับ']) ok(!text.includes(bad), `หลุด: ${bad}`);
    eq((await st.u.sstaff.all(`select count(*)::int as n from public.seat_parties where name = 'ผู้ให้ลับเฉพาะ'`))[0].n, 0, 'ไม่สร้างเป็นแขก');
  });

  test('ลบข้อมูลส่วนตัวหลังงาน: ชื่อผู้ให้/หมายเหตุ/เหตุผล/พยาน หาย ยอดเงินและการนับยังอยู่ / บันทึกซองหลังลบไม่ได้', async (ctx, st) => {
    const today = await bkkToday(ctx);
    const s = await seedEvent(st.u.sstaff, { name1: 'ล้าง', name2: 'ชื่อ', event_date: today });
    const p = await party(st.u.sstaff, s.event.id, { name: 'สมหญิงให้ซอง' });
    await rec(st.u.sstaff, s.event.id, { client_id: uuid(), party_id: p.id, amount: 1000, note: 'ฝากบอกสมหญิง' });
    const e2 = (await rec(st.u.sstaff, s.event.id, { client_id: uuid(), giver_name: 'กมลชนกให้', amount: 500 })).envelope;
    await upd(st.u.sstaff, { id: e2.id, updated_at: e2.updated_at, giver_name: 'กมลชนก ใจดี', reason: 'สะกดชื่อกมลชนกผิด' });
    const e2b = (await book(st.u.sstaff, s.event.id)).envelopes.find((e) => e.id === e2.id);
    await setVoid(st.u.sstaff, e2.id, true, 'กมลชนกขอคืน', e2b.updated_at);
    await cnt(st.u.smgr, s.event.id, { client_id: uuid(), mode: 'total', counted_total: 1000, witnesses: 'สมปองพยาน', note: 'นับที่บ้านสมปอง' });
    await ctx.pg.query(`update public.seat_events set event_date = $2 where id = $1`, [s.event.id, addDays(today, -1)]);
    await st.u.smgr.rpc('seat_purge_event_personal', { p_id: s.event.id, p_reason: 'ครบกำหนด' });
    const b = await book(st.u.smgr, s.event.id);
    eq(b.envelopes.map((e) => [e.no, e.giver_name, e.party_id, e.note, e.void_reason]),
      [[2, 'ผู้ให้ซอง 2', null, null, '(ลบข้อมูลส่วนตัวแล้ว)'], [1, 'ผู้ให้ซอง 1', null, null, null]]);
    money(b.totals.sum, 1000);
    eq([b.counts[0].witnesses, b.counts[0].note], [null, null]);
    money(b.counts[0].counted_total, 1000);
    const hist = JSON.stringify(await st.u.smgr.rpc('seat_env_history', { p_event_id: s.event.id }));
    for (const bad of ['สมหญิง', 'กมลชนก', 'สมปอง']) ok(!hist.includes(bad), `ประวัติซองยังมี ${bad}`);
    ok(hist.includes('"purge"'), 'ประวัติการลบ');
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'purge'`, [s.event.id]);
    eq([log.detail.parties, log.detail.envelopes], [1, 2]);
    await expectErr(() => rec(st.u.sstaff, s.event.id, { client_id: uuid(), giver_name: 'หลังลบ' }), 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้');
    // ลบข้อมูลส่วนตัวแล้วยกเลิกซองไม่ได้ → ข้อความลบงานต้องไม่บอกให้ไปยกเลิกซอง แต่ให้เก็บถาวรแทน (และเก็บถาวรได้จริง)
    const live = b.envelopes.find((e) => !e.voided);
    await expectErr(() => setVoid(st.u.smgr, live.id, true, 'ยกเลิกหลังลบ', live.updated_at), 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้');
    const delErr = await expectErr(() => st.u.smgr.rpc('seat_delete_event', { p_id: s.event.id, p_reason: 'ลบงานเก่า' }),
      'งานนี้ลบข้อมูลส่วนตัวไปแล้ว และยังมีบันทึกซอง 1 ซอง');
    ok(!String(delErr?.message ?? '').includes('ยกเลิกซองทุกซอง'), 'ไม่บอกให้ทำสิ่งที่ทำไม่ได้');
    eq((await st.u.smgr.rpc('seat_set_event_archived', { p_id: s.event.id, p_archived: true })).archived, true);
  });

  test('งานเก็บถาวร = บันทึกซองไม่ได้ (อ่านได้) / ลบงานที่ยังมีซองไม่ได้ จนกว่าจะยกเลิกทุกซอง', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'ลบ', name2: 'งานซอง' });
    const e1 = (await rec(st.u.sstaff, s.event.id, { client_id: uuid(), giver_name: 'ก', amount: 100 })).envelope;
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: s.event.id, p_archived: true });
    await expectErr(() => rec(st.u.sstaff, s.event.id, { client_id: uuid(), giver_name: 'ข' }), 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับก่อนแก้ไข');
    await expectErr(() => upd(st.u.smgr, { id: e1.id, updated_at: e1.updated_at, amount: 1 }), 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับก่อนแก้ไข');
    eq((await book(st.u.sstaff, s.event.id)).totals.count, 1, 'ยังอ่านได้');
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: s.event.id, p_archived: false });
    await expectErr(() => st.u.smgr.rpc('seat_delete_event', { p_id: s.event.id, p_reason: 'ทดสอบลบ' }), 'งานนี้มีบันทึกซอง 1 ซอง');
    await setVoid(st.u.smgr, e1.id, true, 'งานทดสอบ', e1.updated_at);
    eq((await st.u.smgr.rpc('seat_delete_event', { p_id: s.event.id, p_reason: 'ทดสอบลบ' })).deleted, true);
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_envelopes where event_id = $1`, [s.event.id])).n, 0);
  });

  test('รัน fix-12 ซ้ำ: ซอง/ตั้งค่า/การนับอยู่ครบ และเลขซองต่อจากเดิม', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'รัน', name2: 'ซ้ำ' });
    await rec(st.u.sstaff, s.event.id, { client_id: uuid(), giver_name: 'ก', amount: 100 });
    await rec(st.u.sstaff, s.event.id, { client_id: uuid(), giver_name: 'ข' });
    await st.u.smgr.rpc('seat_env_save_settings', { p_event_id: s.event.id, p: { staff_see_all: true } });
    await cnt(st.u.smgr, s.event.id, { client_id: uuid(), mode: 'total', counted_total: 100 });
    const r2 = await loadSqlFile(ctx, 'supabase-fix-12-seating.sql');
    eq(r2[r2.length - 1].rows.filter((r) => r['ค่า'] !== 'ถูกต้อง').length, 0, 'ตารางตรวจผลหลังรันซ้ำ');
    eq((await rec(st.u.sstaff, s.event.id, { client_id: uuid(), giver_name: 'ค' })).envelope.no, 3);
    const b = await book(st.u.sstaff, s.event.id);
    eq([b.view, b.envelopes.length, b.counts.length], ['all', 3, 1]);
  });
}
