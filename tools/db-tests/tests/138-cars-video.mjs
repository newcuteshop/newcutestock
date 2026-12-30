// supabase-fix-50 — วิดีโอรอบคันตอนส่ง-รับรถ และค่ารอยใหม่ที่ตกลงไว้ ; ชื่อ เบอร์ ทะเบียน สมมติทั้งหมด
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO, createDb, loadSqlFile, eq, ok, expectErr, uuid } from '../run.mjs';

const FILE = 'supabase-fix-50-cars-video.sql', B = 'car-video';
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const INK = 'M10 10L40 90L80 20L120 80';
let n = 0;
async function book(s, over = {}) {
  const car = uuid(), cus = uuid();
  await s.boss.rpc('car_save_car', { p_id: car, p: { brand: 'BYD', model: 'SEALION 7', plate: `${++n}ฮฮ ${7000 + n}`, province: 'ภูเก็ต', fuel: 'ev', rates: [{ min: 1, price: 1000 }] } });
  await s.staff.rpc('car_save_customer', { p_id: cus, p: { name: 'พี่บี', phone: '081-234-5678' } });
  return s.staff.rpc('car_save_booking', { p_id: uuid(), p: { car_id: car, customer_id: cus, start_at: at(-1), end_at: at(47), days: 2, day_price: 1000, deposit: 0, ...over } });
}
const info = (over = {}) => ({ odo: 100, energy: 90, checks: [{ name: 'ยาง', ok: true }], photos: [], damage: '', id_ok: true, sign: INK, ...over });
const move = (u, r, to, i = {}, p = {}) => u.rpc('car_move', { p_id: r.id, p_to: to, p: { info: info(i), skip: 'ทดสอบ', ...p } });
const put = (u, name, size = 1000) => u.query('insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)', [B, name, JSON.stringify({ size, mimetype: 'video/mp4' })]);
const add = (u, r, to, name, p = {}) => u.rpc('car_video_add', { p_id: r.id, p_to: to, p: { path: name, sec: 42, ...p } });
const clip = (r) => `rent/${r.id}/${uuid()}.mp4`;

export async function setup(ctx, s) {
  s.boss = await ctx.makeUser({ name: 'ผู้จัดการรถ', perms: { car: true, car_manage: true } });
  s.staff = await ctx.makeUser({ name: 'พนักงานรถ', perms: { car: true } });
  s.drive = await ctx.makeUser({ name: 'คนส่งรถ', perms: { car_drive: true } });
  s.other = await ctx.makeUser({ name: 'ร้านเช่าชุด', perms: { rental: true, rental_manage: true } });
}

export function register(test) {
  test('ตารางตรวจผลถูกต้อง ไฟล์เล็กพอ รันซ้ำได้ แก้ฟังก์ชันเดิมเฉพาะที่บอก และไม่แตะข้อมูลเดิม', async (ctx) => {
    for (const r of ctx.loadResults[FILE].at(-1).rows) eq(r['ผล'], 'ถูกต้อง', r['รายการ']);
    ok(Buffer.byteLength(await readFile(path.join(REPO, FILE), 'utf8')) < 16000);
    const old = await createDb({ upTo: 'supabase-fix-49-cars-self-info.sql', tableGrants: 'none' });
    try {
      const FNS = `select p.oid::regprocedure::text f, p.prosrc src, p.prosecdef d, p.proconfig::text c, p.provolatile v, has_function_privilege('authenticated', p.oid, 'EXECUTE') a, has_function_privilege('anon', p.oid, 'EXECUTE') x, has_function_privilege('service_role', p.oid, 'EXECUTE') z
        from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'car\\_%' or p.proname like 'mycar\\_%') order by 1`;
      const boss = await old.makeUser({ name: 'ก', perms: { car: true, car_manage: true } }), s = { boss, staff: boss }, r = await book(s);
      await move(boss, r, 'out');
      const before = await old.pg.all(FNS), rows = () => old.pg.one(`select (select md5(string_agg(x::text, '|')) from public.car_bookings x) b, (select md5(string_agg(x::text, '|')) from public.car_customers x) c, (select count(*) from public.car_logs) g, (select md5(string_agg(x::text, '|')) from storage.buckets x where id <> 'car-video') k`), data = await rows();
      for (let i = 0; i < 2; i++) for (const x of (await loadSqlFile(old, FILE)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', `รอบ ${i + 1}`);
      const after = new Map((await old.pg.all(FNS)).map((f) => [f.f, f]));
      eq(before.filter((f) => after.get(f.f).src !== f.src).map((f) => f.f.split('(')[0]), ['car__rule_keep', 'car_report', 'mycar_open']);
      for (const f of before) eq([after.get(f.f).d, after.get(f.f).c, after.get(f.f).v, after.get(f.f).a, after.get(f.f).x, after.get(f.f).z], [f.d, f.c, f.v, f.a, f.x, f.z], `สิทธิ์ของ ${f.f}`);
      eq(await rows(), data, 'ข้อมูลเดิมไม่ถูกแก้');
      // รัน 42, 44 ซ้ำแล้วรันไฟล์ที่ตามมาครบ = กลับมาเหมือนเดิม
      const files = (await old.pg.all(FNS)).map((f) => f.src);
      for (const f of ['supabase-fix-47-cars-slips.sql', 'supabase-fix-48-cars-contract-fresh.sql', 'supabase-fix-49-cars-self-info.sql', FILE]) for (const x of (await loadSqlFile(old, f)).at(-1).rows) eq(x['ผล'], 'ถูกต้อง', f);
      eq((await old.pg.all(FNS)).map((f) => f.src), files);
    } finally { await old.db.close(); }
  });

  test('ที่เก็บวิดีโอ: พนักงานร้านส่งและดูได้ คนส่งรถเฉพาะงานช่วงนี้ คนนอกไม่ได้ ลบได้เฉพาะผู้จัดการ', async (ctx, s) => {
    const r = await book(s), far = await book(s, { start_at: at(24 * 30), end_at: at(24 * 32) });
    const a = clip(r), b = clip(r), c = clip(far);
    await put(s.staff, a); await put(s.drive, b); await put(s.staff, c);
    await expectErr(() => put(s.drive, clip(far)), 'row-level security');
    await expectErr(() => put(s.other, clip(r)), 'row-level security');
    for (const bad of [`cust/${r.id}/a.mp4`, `rent/x/a.mp4`, `rent/${r.id}/../a.mp4`, `rent/${r.id}/ก.mp4`, 'a.mp4']) await expectErr(() => put(s.staff, bad), 'row-level security', bad);
    const see = async (u) => (await u.all(`select name from storage.objects where bucket_id = $1`, [B])).map((x) => x.name).filter((x) => [a, b, c].includes(x)).sort();
    eq([await see(s.staff), await see(s.drive), await see(s.other)], [[a, b, c].sort(), [a, b].sort(), []]);
    for (const u of [s.staff, s.drive, s.other]) await u.query(`delete from storage.objects where bucket_id = $1 and name = $2`, [B, a]);
    eq((await see(s.staff)).length, 3, 'ลบไม่ได้ และแก้ไฟล์เดิมไม่ได้');
    await s.boss.query(`delete from storage.objects where bucket_id = $1 and name = $2`, [B, a]);
    eq((await see(s.staff)).length, 2);
  });

  test('คลิปที่ส่งทันไปพร้อมการยืนยัน ; ที่มาทีหลังแนบเพิ่มได้ จดเวลาและคน ไม่ทับของเดิม ส่งซ้ำไม่เพิ่ม', async (ctx, s) => {
    const r = await book(s), a = clip(r), b = clip(r);
    await put(s.drive, a);
    await expectErr(() => add(s.drive, r, 'out', a), 'ยังไม่ได้ส่งรถ');
    const o = await move(s.boss, r, 'out', { videos: [{ path: a, sec: 40 }], damage: 'รอยเดิม' });
    eq(o.out_info.videos, [{ path: a, sec: 40 }]);
    await expectErr(() => add(s.drive, r, 'out', b), 'ไม่พบวิดีโอ');
    await put(s.drive, b);
    const x = await add(s.drive, r, 'out', b), v = x.out_info.videos;
    eq([v.length, v[0], v[1].path, v[1].sec, v[1].late, v[1].by, Math.abs(Date.parse(v[1].at) - Date.now()) < 60000], [2, { path: a, sec: 40 }, b, 42, true, 'คนส่งรถ', true]);
    const { videos: _, ...rest } = x.out_info, { videos: __, ...was } = o.out_info;
    eq([rest, x.updated_at, x.status, x.total], [was, o.updated_at, 'out', o.total], 'ที่เหลือไม่เปลี่ยน');
    eq((await add(s.drive, r, 'out', b)).out_info.videos.length, 2, 'เน็ตหลุดแล้วส่งซ้ำ');
    eq((await s.staff.rpc('car_booking', { p_id: r.id })).logs.filter((l) => l.what === 'แนบวิดีโอตอนส่งรถเพิ่ม').length, 1);
    await expectErr(() => add(s.drive, r, 'done', b), 'ยังไม่ได้รับรถคืน');
    await expectErr(() => add(s.drive, r, 'x', b), 'ยังไม่ได้ส่งรถ');
    const q = await book(s), other = clip(q); await put(s.staff, other);
    await expectErr(() => add(s.staff, r, 'out', other), 'ไม่พบวิดีโอ', 'คลิปของใบอื่น');
    await expectErr(() => add(s.other, r, 'out', b), '');
    await expectErr(() => ctx.anon.rpc('car_video_add', { p_id: r.id, p_to: 'out', p: { path: b } }), 'permission denied');
    for (let i = 0; i < 4; i++) { const f = clip(r); await put(s.staff, f); await add(s.staff, r, 'out', f, { sec: 'x' }); }
    const f = clip(r); await put(s.staff, f);
    await expectErr(() => add(s.staff, r, 'out', f), 'ไม่เกิน 6 คลิป');
    const d = await move(s.boss, r, 'done', { odo: 150 }), g = clip(r); eq(d.in_info.videos, undefined);
    await put(s.drive, g);
    eq((await add(s.drive, r, 'done', g)).in_info.videos.map((z) => z.path), [g], 'ตอนรับคืนก็แนบทีหลังได้');
  });

  test('ค่ารอยใหม่ที่ลูกค้าเซ็นตกลง: อยู่ในใบส่งรถ และหน้าลูกค้าเห็นเฉพาะใบที่ตกลงไว้', async (ctx, s) => {
    const { default: X } = { default: async (over, terms) => {
      const r = await book(s);
      if (terms) await s.staff.rpc('car_sign', { p_id: r.id, p: { snap: { title: 'ส', seen: r.seen, clauses: [], terms }, signs: { lessor: INK, lessee: INK }, seen: r.updated_at } }).catch((e) => { throw new Error(`เซ็นสัญญา: ${e.message}`); });
      const o = await move(s.boss, r, 'out', { rule: { grace_hours: 1, late_day_after: 5, ...(over.scratch_fee ? { scratch_fee: over.scratch_fee } : {}) }, ...over });
      const l = await s.staff.rpc('car_link', { p_id: r.id }), token = l?.token ?? (await s.staff.rpc('car_link_ask', { p_id: r.id })).token;
      return { o, page: await ctx.service.rpc('mycar_open', { p_token: token, p_pin: '5678', p_seen: false }) };
    } };
    const yes = await X({ scratch_fee: 500 }), no = await X({});
    eq([yes.o.out_info.scratch_fee, yes.o.out_info.rule.scratch_fee, yes.page.terms.scratch_fee], [500, 500, 500]);
    eq([no.o.out_info.scratch_fee, no.page.terms.scratch_fee], [undefined, undefined]);
    // ส่งรถไปก่อนรันไฟล์นี้: ทริกเกอร์เดิมตัดค่ารอยออกจาก rule ลูกค้ายังต้องเห็นที่เซ็นตกลงไว้
    await ctx.pg.query(`update public.car_bookings set out_info = out_info #- '{rule,scratch_fee}' where id = $1`, [yes.o.id]);
    const token = (await s.staff.rpc('car_link', { p_id: yes.o.id })).token;
    eq((await ctx.service.rpc('mycar_open', { p_token: token, p_pin: '5678', p_seen: false })).terms.scratch_fee, 500);
  });

  test('พื้นที่ใกล้เต็ม: ไม่รับวิดีโอเพิ่ม รูปและไฟล์ร้านอื่นยังส่งได้', async (ctx, s) => {
    const r = await book(s), big = clip(r);
    await ctx.pg.query(`insert into storage.objects (bucket_id, name, metadata) values ('car-files', 'exp/x/huge.jpg', '{"size": 900000001}')`);
    try {
      eq([await s.drive.rpc('car_video_room'), (await s.boss.rpc('car_video_old')).max], [false, 900000000]);
      await expectErr(() => put(s.staff, big), 'row-level security');
      await s.staff.query(`insert into storage.objects (bucket_id, name) values ('car-files', $1)`, [`rent/${r.id}/ok.jpg`]);
    } finally { await ctx.pg.query(`delete from storage.objects where name = 'exp/x/huge.jpg'`); }
    eq(await s.drive.rpc('car_video_room'), true);
    await put(s.staff, big);
    await expectErr(() => ctx.anon.rpc('car_video_room'), 'permission denied');
  });

  test('คลิปที่ลบได้: เฉพาะใบที่จบ เงินลงตัว และเก่าพอ ; ดูได้เฉพาะผู้จัดการ ไม่ลบอะไรเอง', async (ctx, s) => {
    const mk = async (o = {}) => { const r = await book(s), f = clip(r); await put(s.staff, f, 5000); if (o.out !== false) await move(s.boss, r, 'out'); if (o.done !== false) await move(s.boss, r, 'done', {}, o.pay ? { pay: [{ id: uuid(), kind: 'rent', amount: 2000, method: 'cash', slip: null }] } : {}); return { r, f }; };
    const paid = await mk({ pay: true }), owes = await mk(), running = await mk({ done: false }), fresh = await mk({ pay: true }), lost = `rent/${uuid()}/x.mp4`;
    await put(s.staff, lost, 7000);
    const age = async (f, days) => { await ctx.pg.query(`update storage.objects set created_at = now() - make_interval(days => $2) where name = $1`, [f, days]); };
    for (const x of [paid, owes, running]) { await age(x.f, 100); await ctx.pg.query(`update public.car_bookings set in_at = case when in_at is null then null else now() - interval '100 days' end, out_at = now() - interval '101 days', start_at = now() - interval '101 days', end_at = now() - interval '99 days' where id = $1`, [x.r.id]); }
    await age(lost, 100);
    const ours = (v) => v.old.map((x) => x.path).filter((p) => [paid.f, owes.f, running.f, fresh.f, lost].includes(p)).sort();
    const v = await s.boss.rpc('car_video_old', { p_days: 90 });
    eq(ours(v), [paid.f, lost].sort(), 'ใบค้างเงินและใบที่ยังเช่าอยู่เก็บไว้');
    ok(v.all_n >= 5 && v.all_size >= 27000 && v.used >= v.all_size, JSON.stringify([v.all_n, v.all_size, v.used]));
    eq(ours(await s.boss.rpc('car_video_old', { p_days: 0 })), [paid.f, lost].sort(), 'น้อยสุด 30 วัน');
    eq(ours(await s.boss.rpc('car_video_old', { p_days: 120 })), []);
    for (const u of [s.staff, s.drive, s.other]) await expectErr(() => u.rpc('car_video_old'), '');
    const day = (h) => at(h).slice(0, 10), files = async () => (await s.boss.rpc('car_report', { p_from: day(-24), p_to: day(0) })).files, was = await files();
    await put(s.staff, clip(fresh.r), 1234);
    eq(await files(), was + 1234, 'รายงานพื้นที่นับวิดีโอด้วย');
  });
}
