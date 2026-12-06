// ผังงานแต่ง fix-12: ตารางตรวจผล, รันซ้ำ, ตรวจของที่ต้องมีก่อน, Supabase แบบไม่ให้สิทธิ์ตารางอัตโนมัติ, is_member,
// สิทธิ์เรียกฟังก์ชัน (รายชื่อแน่นอน), นโยบาย storage, ผังตั้งต้นในวันสุข อยุธยา
import { createDb, loadSqlFile, eq, ok, expectErr, uuid } from '../run.mjs';
import { makeUsers, seedEvent, party, STAFF_FNS, ENV_FNS, PUB_FNS, TABLES, SEED_VENUE_ID, seedLayoutFromSql } from './lib/seat.js';

const FIX = 'supabase-fix-12-seating.sql';

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
}

export function register(test) {
  test('ตารางตรวจผลท้าย fix-12 ขึ้น "ถูกต้อง" ทุกแถว', async (ctx) => {
    const res = ctx.loadResults[FIX];
    const rows = res[res.length - 1].rows;
    ok(rows.length >= 12, `ตารางตรวจผลมี ${rows.length} แถว`);
    const bad = rows.filter((r) => r['ค่า'] !== 'ถูกต้อง').map((r) => `${r['รายการ']}=${r['ค่า']}`);
    eq(bad, [], 'แถวที่ไม่ถูกต้อง');
  });

  test('ผังตั้งต้นในวันสุข อยุธยา: 102 รายการ 59 โต๊ะ 490 ที่นั่ง มุมมองแขก 180 องศา ตรงกับที่ฝังในไฟล์ทุกค่า', async (ctx, st) => {
    const v = await st.u.sstaff.rpc('seat_get_venue', { p_id: SEED_VENUE_ID });
    eq(v.name, 'ในวันสุข หมูกระทะ อยุธยา (ผังโดยประมาณ)');
    eq([v.is_seed, v.archived, v.tables, v.seats], [true, false, 59, 490]);
    eq(v.layout.items.length, 102);
    eq(v.layout.view_rot, 180);
    eq(v.layout.room, { w: 56, d: 66 });
    eq(v.layout.items.filter((i) => i.type === 'table').reduce((a, i) => a + i.seats, 0), 490);
    eq(v.layout, seedLayoutFromSql(), 'ผังที่เก็บ = ผังในไฟล์');
    ok(v.map_url.startsWith('https://www.google.com/maps/'), 'ลิงก์แผนที่');
    ok(v.note.includes('120 ที่') && !v.note.includes('216'), 'หมายเหตุผัง (ที่นั่งมีหลังคาเฉพาะโซน A 120 ที่)');
    const list = await st.u.sstaff.rpc('seat_list_venues');
    eq(list[0].id, SEED_VENUE_ID, 'ผังตั้งต้นอยู่บนสุด');
  });

  test('รัน fix-12 ซ้ำ 2 รอบ: งาน/แขก/ผังตั้งต้นที่แก้ไว้/ตั้งค่า อยู่ครบ นโยบายไม่ซ้อน', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff);
    const p = await party(st.u.sstaff, event.id, { name: 'คุณนุ่น', table_id: t.a1.id });
    const seed = await st.u.smgr.rpc('seat_get_venue', { p_id: SEED_VENUE_ID });
    const edited = await st.u.smgr.rpc('seat_save_venue', {
      p: { id: SEED_VENUE_ID, updated_at: seed.updated_at, name: 'ในวันสุข (แก้แล้ว)', layout: { ...seed.layout, items: seed.layout.items.slice(0, 10) } },
    });
    await st.u.smgr.rpc('seat_save_settings', { p_settings: { shop_name: 'ผังสุข' } });
    const before = await ctx.pg.one(`select (select count(*) from public.seat_parties)::int as p, (select count(*) from public.seat_logs)::int as l`);
    await loadSqlFile(ctx, FIX);
    const r2 = await loadSqlFile(ctx, FIX);
    const rows = r2[r2.length - 1].rows;
    eq(rows.filter((r) => r['ค่า'] !== 'ถูกต้อง').length, 0, 'ตารางตรวจผลหลังรันซ้ำ');
    const v = await st.u.sstaff.rpc('seat_get_venue', { p_id: SEED_VENUE_ID });
    eq(v.name, 'ในวันสุข (แก้แล้ว)');
    eq(v.layout.items.length, 10);
    eq(v.updated_at, edited.updated_at);
    eq((await st.u.sstaff.rpc('seat_get_settings')).shop_name, 'ผังสุข');
    const b = await st.u.sstaff.rpc('seat_get_event', { p_id: event.id });
    eq(b.parties.map((x) => [x.id, x.table_id, x.token]), [[p.id, t.a1.id, p.token]]);
    eq(b.event.slug, event.slug);
    const after = await ctx.pg.one(`select (select count(*) from public.seat_parties)::int as p, (select count(*) from public.seat_logs)::int as l`);
    eq(after, before);
    eq((await ctx.pg.one(`select count(*)::int as n from pg_policies where schemaname = 'public' and tablename like 'seat\\_%'`)).n, 7);
    eq((await ctx.pg.one(`select count(*)::int as n from pg_policies where schemaname = 'storage' and policyname like 'seating\\_%'`)).n, 4);
    eq((await ctx.pg.one(`select count(*)::int as n from storage.buckets where id = 'seating-public'`)).n, 1);
    eq((await ctx.pg.one(`select count(*)::int as n from pg_trigger where tgrelid = 'public.seat_parties'::regclass and not tgisinternal`)).n, 3); // touch + words (fix-12) + chairs (fix-14)
  });

  test('ลบผังตั้งต้นแล้วรันไฟล์ซ้ำ = ได้ผังตั้งต้นคืน (งานที่สร้างจากผังนั้นไม่กระทบ)', async (ctx, st) => {
    const cur = await st.u.sstaff.rpc('seat_get_venue', { p_id: SEED_VENUE_ID });
    const ev = await st.u.sstaff.rpc('seat_create_event', {
      p: { client_id: uuid(), name1: 'ก', name2: 'ข', event_date: '2099-02-02', venue_id: SEED_VENUE_ID },
    });
    await st.u.smgr.rpc('seat_delete_venue', { p_id: SEED_VENUE_ID, p_reason: 'ทดสอบลบ' });
    const e1 = await st.u.sstaff.rpc('seat_get_event', { p_id: ev.id });
    eq(e1.event.venue_id, null);
    eq(e1.event.layout, cur.layout);
    await loadSqlFile(ctx, FIX);
    const v = await st.u.sstaff.rpc('seat_get_venue', { p_id: SEED_VENUE_ID });
    eq([v.tables, v.seats, v.is_seed, v.layout.items.length], [59, 490, true, 102]);
  });

  test('ยังไม่ได้รัน fix-06 → หยุดทันทีพร้อมข้อความไทย และไม่สร้างอะไรเลย', async () => {
    const ctx2 = await createDb({ upTo: 'supabase-fix-04-pos.sql' });
    try {
      await expectErr(() => loadSqlFile(ctx2, FIX), 'ต้องรัน supabase-fix-01, 02, 04 และ 06 ก่อน (ยังไม่ได้แก้อะไรในฐานข้อมูล)');
      const r = await ctx2.pg.one(`select (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname like 'seat\\_%')::int as c,
                                          (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seat\\_%')::int as f,
                                          (select count(*) from storage.buckets where id = 'seating-public')::int as b`);
      eq(r, { c: 0, f: 0, b: 0 });
    } finally {
      await ctx2.db.close();
    }
  });

  test('Supabase ปัจจุบัน (ตารางใหม่ไม่ได้สิทธิ์อัตโนมัติ): พนักงานใช้ RPC + อ่านตารางได้, anon อ่านไม่ได้', async () => {
    const ctx2 = await createDb({ tableGrants: 'none' });
    try {
      const u = await makeUsers(ctx2);
      const { event } = await seedEvent(u.sstaff);
      await party(u.sstaff, event.id, { name: 'ทดสอบสิทธิ์' });
      for (const t of TABLES) {
        await u.sstaff.all(`select 1 from public.${t} limit 1`);
        await expectErr(() => ctx2.anon.all(`select 1 from public.${t} limit 1`), 'permission denied');
      }
      eq((await u.sstaff.all(`select id from public.seat_parties`)).length, 1);
      eq((await u.newcute.all(`select id from public.seat_parties`)).length, 0);
      eq((await ctx2.service.all(`select id from public.seat_parties`)).length, 1);
      eq((await u.sstaff.rpc('seat_get_event', { p_id: event.id })).parties.length, 1);
      eq((await ctx2.service.rpc('seat_pub_event', { p_slug: event.slug })).state, 'ok');
    } finally {
      await ctx2.db.close();
    }
  });

  test('is_member() ไม่มีคีย์ seating: พนักงานผังงานแต่งอ่านข้อมูล NEWCUTE ไม่ได้ และกลับกัน', async (ctx, st) => {
    const src = (await ctx.pg.one(`select pg_get_functiondef('public.is_member()'::regprocedure) as s`)).s;
    ok(!src.includes('seating'), 'is_member มี seating');
    eq((await st.u.sstaff.one(`select public.is_member() as m`)).m, false);
    eq((await st.u.smgr.one(`select public.is_member() as m`)).m, false);
    eq((await st.u.newcute.one(`select public.seat_staff() as m`)).m, false);
    eq((await st.u.wedding.one(`select public.seat_staff() as m`)).m, false);
    eq((await st.u.smgr.one(`select public.seat_staff() as s, public.seat_manager() as m`)), { s: true, m: true });
    eq((await st.u.sstaff.one(`select public.seat_staff() as s, public.seat_manager() as m`)), { s: true, m: false });
    eq((await st.u.sstaff.all(`select id from public.sales`)).length, 0);
    await expectErr(() => st.u.sstaff.rpc('wed_get_settings'), 'ไม่มีสิทธิ์ใช้งานระบบ b.oncloud', { code: '42501' });
  });

  test('สิทธิ์เรียกฟังก์ชัน: authenticated = ฟังก์ชันหน้าจอ 32 ตัว + ซอง 7 ตัว + seat_staff/seat_manager, anon = ไม่มี, service_role อย่างเดียว = หน้าแขก 5 ตัว', async (ctx) => {
    const rows = await ctx.pg.all(`
      select p.proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
             has_function_privilege('service_role', p.oid, 'EXECUTE') as svc
        from pg_proc as p
       where p.pronamespace = 'public'::regnamespace and p.proname like 'seat\\_%'`);
    const authSet = new Set([...STAFF_FNS, ...ENV_FNS, 'seat_staff', 'seat_manager']);
    eq(rows.filter((r) => r.auth).map((r) => r.proname).sort(), [...authSet].sort(), 'authenticated');
    eq(rows.filter((r) => r.anon).map((r) => r.proname), [], 'anon');
    eq(rows.filter((r) => r.svc && !r.auth).map((r) => r.proname).sort(), [...PUB_FNS].sort(), 'service_role อย่างเดียว');
    ok(rows.length > 80, `ฟังก์ชัน seat_ น้อยผิดปกติ (${rows.length})`);
    // ตัวช่วยเรียกตรงไม่ได้แม้เป็น service_role
    await expectErr(() => ctx.service.all(`select public.seat_check_layout('{}'::jsonb)`), 'permission denied');
    await expectErr(() => ctx.anon.all(`select public.seat_norm('x')`), 'permission denied');
    await expectErr(() => ctx.anon.all(`select public.seat_get_settings()`), 'permission denied');
  });

  test('ถังไฟล์ seating-public + นโยบาย storage: โลโก้ = ผู้จัดการ / bg = พนักงาน / ลบ = ผู้จัดการ / JPG PNG WEBP เท่านั้น', async (ctx, st) => {
    const b = await ctx.pg.one(`select public, file_size_limit::int as lim, allowed_mime_types from storage.buckets where id = 'seating-public'`);
    eq(b, { public: true, lim: 3145728, allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'] });
    const ins = (s, name) => s.all(`insert into storage.objects (bucket_id, name) values ('seating-public', $1)`, [name]);
    await ins(st.u.smgr, `logo/${uuid()}.png`);
    await ins(st.u.admin, `logo/${uuid()}.WEBP`);
    await expectErr(() => ins(st.u.sstaff, `logo/${uuid()}.png`), 'row-level security');
    await ins(st.u.sstaff, `bg/${uuid()}.jpg`);
    await ins(st.u.smgr, `bg/${uuid()}.jpeg`);
    for (const bad of ['svg', 'html', 'png.svg', 'gif']) {
      await expectErr(() => ins(st.u.smgr, `logo/${uuid()}.${bad}`), 'row-level security');
      await expectErr(() => ins(st.u.sstaff, `bg/${uuid()}.${bad}`), 'row-level security');
    }
    await expectErr(() => ins(st.u.smgr, `other/${uuid()}.png`), 'row-level security');
    await expectErr(() => ins(st.u.sstaff, `bg/../x.png`), 'row-level security');
    await expectErr(() => ins(st.u.sstaff, `bg/${uuid()}`), 'row-level security');
    for (const who of ['none', 'newcute', 'rental', 'wedding']) {
      await expectErr(() => ins(st.u[who], `bg/${uuid()}.png`), 'row-level security');
    }
    await expectErr(() => ins(ctx.anon, `bg/${uuid()}.png`), 'row-level security');
    eq((await st.u.sstaff.all(`select name from storage.objects where bucket_id = 'seating-public'`)).length, 4);
    eq((await st.u.newcute.all(`select name from storage.objects where bucket_id = 'seating-public'`)).length, 0);
    eq((await ctx.anon.all(`select name from storage.objects where bucket_id = 'seating-public'`)).length, 0);
    eq((await st.u.sstaff.all(`update storage.objects set name = 'bg/x.png' where bucket_id = 'seating-public' returning id`)).length, 0);
    eq((await st.u.sstaff.all(`delete from storage.objects where bucket_id = 'seating-public' returning id`)).length, 0);
    eq((await st.u.smgr.all(`delete from storage.objects where bucket_id = 'seating-public' returning id`)).length, 4);
  });

}
