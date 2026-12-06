// ผังงานแต่ง: ตารางสิทธิ์ทุกฟังก์ชันของหน้าจอ (ไม่มีสิทธิ์ / NEWCUTE / ร้านเช่า / b.oncloud / พนักงาน / ผู้จัดการ / แอดมิน / anon)
//   + อ่านตารางตรง (RLS)
import { eq, ok, expectErr, uuid } from '../run.mjs';
import { makeUsers, seedEvent, party, STAFF_FNS, TABLES } from './lib/seat.js';

const NO_PERM = 'ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง';
const MGR_ONLY = 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น';

// อาร์กิวเมนต์ของทุกฟังก์ชัน (ตรวจสิทธิ์ก่อนอ่านอาร์กิวเมนต์ — ใช้รหัสสุ่มได้ ไม่เขียนอะไรจริง)
function calls(st) {
  const ev = st.event.id;
  const x = uuid();
  return [
    ['seat_get_settings', {}, false],
    ['seat_save_settings', { p_settings: { bogus: 1 } }, true],
    ['seat_badges', {}, false],
    ['seat_list_venues', { p_include_archived: true }, false],
    ['seat_get_venue', { p_id: x }, false],
    ['seat_save_venue', { p: { id: x, updated_at: 'x' } }, true],
    ['seat_set_venue_archived', { p_id: x, p_archived: true }, true],
    ['seat_delete_venue', { p_id: x, p_reason: 'ทดสอบสิทธิ์' }, true],
    ['seat_list_events', { p_include_archived: true }, false],
    ['seat_get_event', { p_id: x }, false],
    ['seat_event_changes', { p_id: x, p_since: new Date().toISOString() }, false],
    ['seat_create_event', { p: { client_id: uuid() } }, false],
    ['seat_update_event', { p: { id: x, updated_at: 'x' } }, false],
    ['seat_set_event_status', { p_id: x, p_status: 'published', p_updated_at: 'x' }, false],
    ['seat_set_event_archived', { p_id: x, p_archived: true }, true],
    ['seat_delete_event', { p_id: x, p_reason: 'ทดสอบสิทธิ์' }, true],
    ['seat_rotate_event_slug', { p_id: x, p_reason: 'ทดสอบสิทธิ์' }, true],
    ['seat_purge_event_personal', { p_id: x, p_reason: 'ทดสอบสิทธิ์' }, true],
    ['seat_save_layout', { p_id: x, p_layout: {}, p_rev: 1 }, false],
    ['seat_apply_venue', { p_id: x, p_venue_id: x, p_rev: 1 }, false],
    ['seat_save_venue_from_event', { p_event_id: x, p_name: 'x' }, true],
    ['seat_save_group', { p: { id: x } }, false],
    ['seat_delete_group', { p_id: x }, false],
    ['seat_save_party', { p: { id: x, updated_at: 'x' } }, false],
    ['seat_delete_parties', { p_event_id: ev, p_ids: '{' + x + '}', p_reason: 'x' }, false],
    ['seat_bulk_update_parties', { p_event_id: ev, p_ids: '{' + x + '}', p_patch: { vip: true } }, false],
    ['seat_import_parties', { p_event_id: x, p_rows: [], p_client_id: uuid(), p_dry_run: true }, false],
    ['seat_assign', { p_event_id: x, p_moves: [] }, false],
    ['seat_checkin', { p_event_id: x, p_party_id: x, p_adults: 1, p_kids: 0, p_desk: null }, false],
    ['seat_undo_checkin', { p_event_id: x, p_party_id: x, p_reason: 'ทดสอบสิทธิ์' }, false],
    ['seat_walkin', { p_event_id: x, p: {} }, false],
    ['seat_rotate_party_token', { p_party_id: x }, false],
  ];
}

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  const s = await seedEvent(st.u.sstaff);
  st.event = s.event;
  st.party = await party(st.u.sstaff, s.event.id, { name: 'แขกสิทธิ์', phone: '0899999999' });
}

export function register(test) {
  test('รายการทดสอบครอบคลุมฟังก์ชันของหน้าจอครบ 32 ตัว', async (ctx, st) => {
    eq(calls(st).map((c) => c[0]).sort(), [...STAFF_FNS].sort());
  });

  test('ไม่มีสิทธิ์ / NEWCUTE / ร้านเช่า / b.oncloud → 42501 "ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง" ทุกฟังก์ชัน', async (ctx, st) => {
    for (const who of ['none', 'newcute', 'rental', 'wedding']) {
      for (const [fn, args] of calls(st)) {
        await expectErr(() => st.u[who].rpc(fn, args), NO_PERM, { code: '42501' }).catch((e) => {
          throw new Error(`${who} ${fn}: ${e.message}`);
        });
      }
    }
  });

  test('พนักงาน (seating): ฟังก์ชันผู้จัดการ = 42501 "เฉพาะผู้จัดการ…" / ฟังก์ชันพนักงานผ่านด่านสิทธิ์', async (ctx, st) => {
    for (const [fn, args, mgr] of calls(st)) {
      if (mgr) {
        await expectErr(() => st.u.sstaff.rpc(fn, args), MGR_ONLY, { code: '42501' }).catch((e) => {
          throw new Error(`${fn}: ${e.message}`);
        });
      } else {
        try {
          await st.u.sstaff.rpc(fn, args);
        } catch (e) {
          ok(e.code !== '42501', `${fn}: พนักงานโดนปฏิเสธสิทธิ์ (${e.message})`);
        }
      }
    }
  });

  test('ผู้จัดการ (seating_manage) และแอดมิน: ผ่านด่านสิทธิ์ทุกฟังก์ชัน', async (ctx, st) => {
    for (const who of ['smgr', 'admin']) {
      for (const [fn, args] of calls(st)) {
        try {
          await st.u[who].rpc(fn, args);
        } catch (e) {
          ok(e.code !== '42501', `${who} ${fn}: โดนปฏิเสธสิทธิ์ (${e.message})`);
        }
      }
    }
    eq((await st.u.smgr.rpc('seat_get_settings')).shop_name, 'ผังงานแต่ง');
  });

  test('ไม่ได้ล็อกอิน (anon): เรียกฟังก์ชันหน้าจอไม่ได้ (permission denied)', async (ctx, st) => {
    for (const [fn, args] of calls(st)) {
      await expectErr(() => ctx.anon.rpc(fn, args), 'permission denied', { code: '42501' });
    }
  });

  test('อ่านตารางตรง: พนักงานเห็น / ไม่มีสิทธิ์ + NEWCUTE + ร้านเช่า + b.oncloud ได้ 0 แถว / anon โดนปฏิเสธ', async (ctx, st) => {
    eq((await st.u.sstaff.all(`select id from public.seat_parties`)).length, 1);
    eq((await st.u.sstaff.all(`select id from public.seat_settings`)).length, 1);
    eq((await st.u.smgr.all(`select id from public.seat_events`)).length, 1);
    for (const who of ['none', 'newcute', 'rental', 'wedding']) {
      for (const t of TABLES) {
        eq((await st.u[who].all(`select * from public.${t}`)).length, 0, `${who} ${t}`);
      }
    }
    for (const t of TABLES) {
      await expectErr(() => ctx.anon.all(`select * from public.${t}`), 'permission denied');
    }
    // เขียนตรงไม่ได้ (ต้องผ่านฟังก์ชัน)
    await expectErr(() => st.u.smgr.all(`update public.seat_parties set name = 'x'`), 'permission denied');
    await expectErr(() => st.u.smgr.all(`insert into public.seat_groups (event_id, name) values ($1, 'x')`, [st.event.id]),
      'permission denied');
    await expectErr(() => st.u.admin.all(`delete from public.seat_events`), 'permission denied');
  });

  test('ข้อความไม่ได้ล็อกอิน: ผู้ใช้ authenticated ที่ไม่มี uid → "กรุณาเข้าสู่ระบบใหม่"', async (ctx) => {
    await expectErr(() => ctx.asUser(null).rpc('seat_get_settings'), 'กรุณาเข้าสู่ระบบใหม่', { code: '42501' });
  });
}
