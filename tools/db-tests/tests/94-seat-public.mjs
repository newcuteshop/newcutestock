// ผังงานแต่ง หน้าแขก (seat_pub_*): เรียกได้เฉพาะ service_role, สถานะงาน, ของที่ซ่อน, ตรวจทุกคำตอบว่าไม่มีข้อมูลส่วนตัว,
// ค้นชื่อ (สั้นไป/ชั้นผลลัพธ์/เพดาน 8/มากเกิน/วรรณยุกต์/คำนำหน้า/ไม่มา/รอตรวจ/ปิดค้น/งานถูกค้นถี่), เพื่อนร่วมโต๊ะ,
// ลิงก์ส่วนตัว, ตอบรับ, ตอบรับแบบเปิด, เปลี่ยนลิงก์, ลบข้อมูลส่วนตัวหลังงาน
import { eq, ok, expectErr, uuid } from '../run.mjs';
import { makeUsers, seedEvent, party, table, PUB_FNS, reloadEvent, bkkToday, addDays } from './lib/seat.js';

const SECRETS = ['0811110001', '0811110002', 'NOTE-A-SECRET', 'NOTE-B-SECRET', 'MEMBER-A-SECRET', 'MEMBER-B-SECRET', 'ALLERGY-B',
  'MSG-B-SECRET', 'DESK-SECRET', 'LINE-A-SECRET', '#123456', 'ญาติลับ', 'ครัวลับ', 'ป้ายภายในเท่านั้น', 'bg/plan-1.png'];

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  st.today = await bkkToday(ctx);
  const s = await seedEvent(st.u.sstaff, { event_date: addDays(st.today, 7) });
  st.ev = s.event;
  st.t = s.t;
  const s2 = await seedEvent(st.u.sstaff, { name1: 'อีก', name2: 'งาน', event_date: addDays(st.today, 7) });
  st.ev2 = s2.event;
  // fix-13 เปิดเพื่อนร่วมโต๊ะเป็นค่าเริ่มต้น — ไฟล์นี้ตรวจคำตอบแบบ "ปิด" เป็นหลัก (ทดสอบตอนเปิดในข้อของมันเอง + 97-seat-tablemates)
  for (const ev of [st.ev, st.ev2]) {
    const cur = await reloadEvent(st.u.sstaff, ev.id);
    await st.u.sstaff.rpc('seat_update_event', { p: { id: ev.id, updated_at: cur.updated_at, show_tablemates: false } });
  }
  st.gWork = await st.u.sstaff.rpc('seat_save_group', { p: { event_id: st.ev.id, client_id: uuid(), name: 'เพื่อนที่ทำงาน', color: '#123456' } });
  st.gHidden = await st.u.sstaff.rpc('seat_save_group', { p: { event_id: st.ev.id, client_id: uuid(), name: 'ญาติลับ', show_public: false } });
  st.A = await party(st.u.sstaff, st.ev.id, { name: 'คุณนุ่น ใจดี', nickname: 'นุ่น', phone: '0811110001', note: 'NOTE-A-SECRET',
    members: 'MEMBER-A-SECRET', allergy: 'ALLERGY-A', line_name: 'LINE-A-SECRET', rsvp_message: 'MSG-A', table_id: s.t.a1.id,
    group_id: st.gWork.id, adults: 2, kids: 1 });
  st.B = await party(st.u.sstaff, st.ev.id, { name: 'นุ่น สายลม', nickname: 'นุ่น', side: 'bride', phone: '0811110002', note: 'NOTE-B-SECRET',
    members: 'MEMBER-B-SECRET', allergy: 'ALLERGY-B', rsvp_message: 'MSG-B-SECRET', table_id: s.t.a1.id, group_id: st.gHidden.id });
  st.C = await party(st.u.sstaff, st.ev.id, { name: 'สมชาย ไม่มา', nickname: 'นุ่น', rsvp: 'no' });
  st.D = await party(st.u.sstaff, st.ev.id, { name: 'นุ่น รอตรวจ' });
  await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [st.D.id]);
  st.E = await party(st.u.sstaff, st.ev.id, { name: 'ต้นกล้า', table_id: s.t.a2.id });
  await st.u.sstaff.rpc('seat_checkin', { p_event_id: st.ev.id, p_party_id: st.B.id, p_adults: 1, p_kids: 0, p_desk: 'DESK-SECRET' });
  st.X = await party(st.u.sstaff, st.ev2.id, { name: 'คนงานอื่น' });
  st.responses = [];
}

const pub = async (ctx, st, fn, args) => {
  const r = await ctx.service.rpc(fn, args);
  st.responses.push({ fn, r });
  return r;
};

async function allTokens(ctx) {
  return (await ctx.pg.all(`select id::text as id, token from public.seat_parties`)).flatMap((x) => [x.id, x.token]);
}

export function register(test) {
  test('anon / ผู้ใช้ที่ล็อกอิน (แม้เป็นผู้จัดการ) เรียก seat_pub_* ไม่ได้ — service_role เท่านั้น', async (ctx, st) => {
    const args = {
      seat_pub_event: { p_slug: st.ev.slug },
      seat_pub_search: { p_slug: st.ev.slug, p_q: 'นุ่น' },
      seat_pub_party: { p_slug: st.ev.slug, p_token: st.A.token },
      seat_pub_rsvp: { p_slug: st.ev.slug, p_token: st.A.token, p: { status: 'yes' } },
      seat_pub_rsvp_open: { p_slug: st.ev.slug, p: { client_id: uuid() } },
    };
    eq(Object.keys(args).sort(), [...PUB_FNS].sort());
    for (const fn of PUB_FNS) {
      await expectErr(() => ctx.anon.rpc(fn, args[fn]), 'permission denied', { code: '42501' });
      await expectErr(() => st.u.smgr.rpc(fn, args[fn]), 'permission denied', { code: '42501' });
      await expectErr(() => st.u.admin.rpc(fn, args[fn]), 'permission denied', { code: '42501' });
    }
  });

  test('หน้างาน (seat_pub_event): ok = ข้อมูลครบ / ของที่ซ่อน + รูปพื้นหลัง + เลขดิบ ไม่ออก', async (ctx, st) => {
    const r = await pub(ctx, st, 'seat_pub_event', { p_slug: st.ev.slug });
    eq(r.state, 'ok');
    eq(Object.keys(r).sort(), ['announcement', 'event_date', 'flags', 'map', 'names', 'schedule', 'shop', 'start_time', 'state', 'updated_at',
      'venue', 'welcome', 'wifi'].sort());
    eq(r.shop, { name: 'ผังงานแต่ง', logo_url: null });
    eq(r.names, { name1: 'ปลา', name2: 'ต้น', name1_en: null, name2_en: null });
    eq(r.flags, { lookup: true, rsvp: false, rsvp_open: false, rsvp_deadline: null, en: true, tablemates: false });
    eq(r.wifi, null);
    eq([r.map.room, r.map.view_rot], [{ w: 30, d: 20 }, 0]);
    eq(r.map.items.map((i) => i.type).sort(), ['entrance', 'speaker', 'stage', 'table', 'table', 'table']);
    const allowed = new Set(['id', 'type', 'x', 'y', 'w', 'h', 'rot', 'shape', 'role', 'label', 'label_en', 'code', 'name', 'name_en', 'seats',
      'hint', 'hint_en', 'main', 'color']);
    for (const i of r.map.items) {
      for (const k of Object.keys(i)) ok(allowed.has(k), `คีย์ ${k} หลุดในของบนผัง`);
    }
    eq(r.map.items.filter((i) => i.type === 'table').map((i) => i.code).sort(), ['A1', 'A2', 'โต๊ะบ่าวสาว']);
    ok(r.map.items.find((i) => i.type === 'entrance').main === true, 'ทางเข้าหลัก');
    ok(!JSON.stringify(r).includes('"bg"'), 'มีรูปพื้นหลัง');
  });

  test('สถานะหน้าแขก: ร่าง / ปิดงาน / เก็บถาวร / เลยช่วงเปิดหลังงาน / ไม่พบ / slug ผิดรูปแบบ (ตอบเหมือนกัน)', async (ctx, st) => {
    const d = await seedEvent(st.u.sstaff, { name1: 'ร่าง', name2: 'งาน' }, { publish: false });
    const rd = await pub(ctx, st, 'seat_pub_event', { p_slug: d.event.slug });
    eq(rd, { state: 'draft', shop: { name: 'ผังงานแต่ง', logo_url: null } });
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: d.event.slug, p_q: 'ปลา' })).state, 'draft');
    const c = await seedEvent(st.u.sstaff, { name1: 'ปิด', name2: 'งาน', event_date: '2099-05-05' });
    const cl = await st.u.sstaff.rpc('seat_set_event_status', { p_id: c.event.id, p_status: 'closed', p_updated_at: c.event.updated_at });
    eq(await pub(ctx, st, 'seat_pub_event', { p_slug: c.event.slug }), {
      state: 'closed', shop: { name: 'ผังงานแต่ง', logo_url: null }, names: { name1: 'ปิด', name2: 'งาน', name1_en: null, name2_en: null }, event_date: '2099-05-05' });
    await st.u.sstaff.rpc('seat_set_event_status', { p_id: c.event.id, p_status: 'published', p_updated_at: cl.updated_at });
    eq((await pub(ctx, st, 'seat_pub_event', { p_slug: c.event.slug })).state, 'ok');
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: c.event.id, p_archived: true });
    eq((await pub(ctx, st, 'seat_pub_event', { p_slug: c.event.slug })).state, 'closed');
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: c.event.slug, p_q: 'ปิด' })).state, 'closed');
    // เลยช่วงเปิด: วันงาน + guest_window_days < วันนี้ (เวลาไทย)
    const w = await seedEvent(st.u.sstaff, { name1: 'เก่า', name2: 'งาน', event_date: addDays(st.today, -31) });
    eq((await pub(ctx, st, 'seat_pub_event', { p_slug: w.event.slug })).state, 'closed');
    const w2 = await seedEvent(st.u.sstaff, { name1: 'พอดี', name2: 'งาน', event_date: addDays(st.today, -30) });
    eq((await pub(ctx, st, 'seat_pub_event', { p_slug: w2.event.slug })).state, 'ok');
    const nf = await pub(ctx, st, 'seat_pub_event', { p_slug: 'f'.repeat(32) });
    eq(nf, { state: 'not_found', shop: { name: 'ผังงานแต่ง', logo_url: null } });
    for (const bad of ['abc', st.ev.slug.toUpperCase(), st.ev.slug + '0', "' or 1=1 --", null]) {
      eq(await ctx.service.rpc('seat_pub_event', { p_slug: bad }), nf);
      eq(await ctx.service.rpc('seat_pub_search', { p_slug: bad, p_q: 'นุ่น' }), { state: 'not_found', results: [], more: false, too_many: false });
      eq(await ctx.service.rpc('seat_pub_party', { p_slug: bad, p_token: st.A.token }), { state: 'not_found', party: null });
    }
  });

  test('ค้นชื่อ: วรรณยุกต์ผิด ("นุ้น" เจอ "นุ่น"), ตัดคำนำหน้า, แยกสองคนชื่อนุ่นด้วยชื่อเต็ม/ฝ่าย/กลุ่ม/โต๊ะ, ไม่มา + รอตรวจ ไม่ออก', async (ctx, st) => {
    for (const q of ['นุ้น', 'นุ่น', 'คุณนุ่น', ' นุ่น ']) {
      const r = await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: q });
      eq([r.state, r.more, r.too_many], ['ok', false, false]);
      eq(r.results.map((x) => x.name), ['คุณนุ่น ใจดี', 'นุ่น สายลม'], q);
    }
    const r = await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'นุ้น' });
    const [a, b] = r.results;
    eq(Object.keys(a).sort(), ['group', 'name', 'nickname', 'side', 'size', 'table']);
    eq([a.side, a.group, a.size, a.nickname], ['both', 'เพื่อนที่ทำงาน', 3, 'นุ่น']);
    eq([b.side, b.group, b.size], ['bride', null, 1]);
    eq(a.table, { id: st.t.a1.id, code: 'A1', title: 'โต๊ะ A1', title_en: 'Table A1', hint: null, hint_en: null, seats: 8, free: 4 });
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'สมชาย' })).results, []);
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'รอตรวจ' })).results, []);
    // ชั้นขึ้นต้นด้วย/มีคำนี้อยู่ ก็ต้องไม่ออก (รอตรวจ + ไม่มา)
    const r1 = await party(st.u.sstaff, st.ev.id, { name: 'กุหลาบแดง' });
    await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [r1.id]);
    const r2 = await party(st.u.sstaff, st.ev.id, { name: 'กุหลาบขาว', rsvp: 'no' });
    for (const q of ['กุหลาบ', 'หลาบ']) {
      eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: q })).results, [], q);
    }
    await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: `{${r1.id},${r2.id}}`, p_reason: 'ล้างทดสอบ' });
  });

  test('ค้นชื่อ: สั้นไป / ยาวเกิน 60 / ขึ้นต้นด้วย / มีคำนี้อยู่ (≥ 3 ตัว) / เพดาน 8 + more / มากเกิน = too_many ไม่มีรายชื่อ', async (ctx, st) => {
    for (const q of ['น', ' ', '', 'คุณ', '่', null]) {
      eq(await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: q }), { state: 'too_short', results: [], more: false, too_many: false }, String(q));
    }
    await expectErr(() => ctx.service.rpc('seat_pub_search', { p_slug: st.ev.slug, p_q: 'ก'.repeat(61) }), 'คำค้นยาวเกินไป');
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'ต้น' })).results.map((x) => x.name), ['ต้นกล้า']);
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'กล้า' })).results.map((x) => x.name), ['ต้นกล้า']);
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'ลา' })).results, [], 'มีคำนี้อยู่ต้อง ≥ 3 ตัว');
    const s = await seedEvent(st.u.sstaff, { name1: 'เพดาน', name2: 'ค้น' });
    for (let i = 0; i < 10; i++) {
      await party(st.u.sstaff, s.event.id, { name: `มะลิ${String(i).padStart(2, '0')}`, nickname: 'บี' });
    }
    const cap = await pub(ctx, st, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'บี' });
    eq([cap.results.length, cap.more, cap.too_many], [8, true, false]);
    const many = await pub(ctx, st, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'มะลิ' });
    eq(many, { state: 'ok', results: [], more: false, too_many: true });
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'มะลิ07' })).results.map((x) => x.name), ['มะลิ07']);
    // ถ้าขึ้นต้นด้วยไม่เกิน 8 → ได้รายชื่อ
    await st.u.sstaff.rpc('seat_bulk_update_parties', {
      p_event_id: s.event.id,
      p_ids: '{' + (await ctx.pg.all(`select id from public.seat_parties where event_id = $1 and name < 'มะลิ03'`, [s.event.id])).map((x) => x.id).join(',') + '}',
      p_patch: { rsvp: 'no' } });
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'มะลิ' })).results.length, 7);
  });

  test('ค้นชื่อ: ปิดการค้น = lookup_off / งานถูกค้นถี่เกินเพดาน = busy เฉพาะชั้นขึ้นต้นด้วย/มีคำนี้ (ชื่อตรงทั้งคำยังเจอเสมอ)', async (ctx, st) => {
    let e = await reloadEvent(st.u.sstaff, st.ev.id);
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, lookup_enabled: false } });
    eq(await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'นุ่น' }), { state: 'lookup_off', results: [], more: false, too_many: false });
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, lookup_enabled: true } });
    await ctx.pg.query(`insert into public.rental_rate_hits (bucket, window_start, hits)
                        values ($1, to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), 3000)
                        on conflict (bucket, window_start) do update set hits = 3000`, ['seat-ev:' + st.ev.id]);
    eq(await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'สาย' }), { state: 'busy', results: [], more: false, too_many: false });
    eq(await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'ใจด' }), { state: 'busy', results: [], more: false, too_many: false });
    // คนกวนใช้โควตาของงานจนหมด แขกที่พิมพ์ชื่อ/ชื่อเล่นเต็มยังหาโต๊ะเจอ (ไม่นับโควตา)
    const hits = async () => (await ctx.pg.one(`select sum(hits)::integer as h from public.rental_rate_hits where bucket = $1`, ['seat-ev:' + st.ev.id])).h;
    const before = await hits();
    const full = await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'นุ่น' });
    eq([full.state, full.results.length], ['ok', 2], 'ชื่อตรงทั้งคำต้องไม่โดนเพดานของงาน');
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'นุ่น สายลม' })).results.map((x) => x.name), ['นุ่น สายลม']);
    eq(await hits(), before, 'ค้นตรงทั้งคำไม่เพิ่มตัวนับ');
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev2.slug, p_q: 'คนงานอื่น' })).results.length, 1, 'งานอื่นไม่โดน');
    await ctx.pg.query(`delete from public.rental_rate_hits where bucket = $1`, ['seat-ev:' + st.ev.id]);
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'นุ่น' })).results.length, 2);
  });

  test('เพื่อนร่วมโต๊ะ: ปิด = ไม่มีคีย์ / เปิด = ชื่อเล่นหรือคำแรก ไม่รวมตัวเอง ไม่รวมไม่มา', async (ctx, st) => {
    const r0 = await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'สายลม' });
    ok(!('tablemates' in r0.results[0]), 'ปิดแล้วยังมีเพื่อนร่วมโต๊ะ');
    let e = await reloadEvent(st.u.sstaff, st.ev.id);
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, show_tablemates: true } });
    const extra = await party(st.u.sstaff, st.ev.id, { name: 'Mr. John Smith', table_id: st.t.a1.id });
    const gone = await party(st.u.sstaff, st.ev.id, { name: 'ไม่มา ร่วมโต๊ะ', table_id: st.t.a1.id, rsvp: 'no' });
    const r = await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'สายลม' });
    eq([r.results[0].tablemates, r.results[0].tablemates_total], [['John', 'นุ่น'], 2]);
    const p = await pub(ctx, st, 'seat_pub_party', { p_slug: st.ev.slug, p_token: st.A.token });
    eq([p.party.tablemates, p.party.tablemates_total], [['John', 'นุ่น'], 2]);
    await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: `{${extra.id},${gone.id}}`, p_reason: 'ล้างทดสอบ' });
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, show_tablemates: false } });
  });

  test('โต๊ะที่ปิด "แสดงให้แขกเห็น": ค้นเจอแต่ไม่บอกโต๊ะ/คำบอกทาง/ที่ว่าง/เพื่อนร่วมโต๊ะ (ทั้งค้นชื่อและลิงก์ส่วนตัว)', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'ซ่อน', name2: 'โต๊ะ', event_date: addDays(st.today, 7) });
    const hid = table({ prefix: 'Z', num: 99, name: 'โต๊ะทีมงานลับ', hint: 'HIDDEN-HINT ข้างห้องเก็บของ', pub: false, x: 20, y: 10 });
    const e0 = await reloadEvent(st.u.sstaff, s.event.id);
    await st.u.sstaff.rpc('seat_save_layout', { p_id: s.event.id, p_layout: { ...e0.layout, items: [...e0.layout.items, hid] }, p_rev: e0.layout_rev });
    let e = await reloadEvent(st.u.sstaff, s.event.id);
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, show_tablemates: true } });
    const me = await party(st.u.sstaff, s.event.id, { name: 'ทดสอบ ซ่อนโต๊ะ', table_id: hid.id });
    await party(st.u.sstaff, s.event.id, { name: 'TEAMMATE-SECRET ทีมงาน', table_id: hid.id });
    const shown = await party(st.u.sstaff, s.event.id, { name: 'เปิดเผย ปกติ', table_id: s.t.a1.id });
    const ev = await pub(ctx, st, 'seat_pub_event', { p_slug: s.event.slug });
    ok(ev.state === 'ok' && !ev.map.items.some((i) => i.id === hid.id), 'โต๊ะที่ซ่อนอยู่ในแผนที่แขก');
    const r = await pub(ctx, st, 'seat_pub_search', { p_slug: s.event.slug, p_q: 'ซ่อนโต๊ะ' });
    eq(r.results.length, 1);
    eq(r.results[0].table, null, 'ค้นชื่อแล้วยังเห็นโต๊ะที่ซ่อน');
    ok(!('tablemates' in r.results[0]), 'ค้นชื่อแล้วยังเห็นเพื่อนร่วมโต๊ะที่ซ่อน');
    const p = await pub(ctx, st, 'seat_pub_party', { p_slug: s.event.slug, p_token: me.token });
    eq([p.state, p.party.table], ['ok', null], 'ลิงก์ส่วนตัวยังเห็นโต๊ะที่ซ่อน');
    ok(!('tablemates' in p.party), 'ลิงก์ส่วนตัวยังเห็นเพื่อนร่วมโต๊ะที่ซ่อน');
    const txt = JSON.stringify([ev, r, p]);
    for (const bad of ['HIDDEN-HINT', 'โต๊ะทีมงานลับ', 'Z99', 'TEAMMATE-SECRET']) ok(!txt.includes(bad), `หลุด ${bad}`);
    // โต๊ะปกติในงานเดียวกันยังแสดงตามเดิม
    const n = await pub(ctx, st, 'seat_pub_party', { p_slug: s.event.slug, p_token: shown.token });
    eq([n.party.table.code, n.party.tablemates], ['A1', []]);
  });

  test('ลิงก์ส่วนตัว: token ของตัวเอง = โต๊ะ + คำตอบของตัวเอง / token งานอื่น / ผิดรูปแบบ = not_found', async (ctx, st) => {
    const r = await pub(ctx, st, 'seat_pub_party', { p_slug: st.ev.slug, p_token: st.A.token });
    eq(r.state, 'ok');
    eq(Object.keys(r.party).sort(), ['checked_in', 'group', 'invited', 'name', 'nickname', 'rsvp', 'rsvp_allow_more', 'rsvp_editable', 'side', 'size', 'table']);
    eq([r.party.name, r.party.invited, r.party.checked_in, r.party.table.code, r.party.rsvp_editable],
      ['คุณนุ่น ใจดี', { adults: 2, kids: 1 }, false, 'A1', false]);
    eq(r.party.rsvp, { status: 'pending', adults: null, kids: null, no_pork: false, vegetarian: false, allergy: 'ALLERGY-A', message: 'MSG-A', answered_at: null });
    // ลิงก์ของ B เอง (มีแพ้อาหาร/ข้อความของ B ได้) — ไม่เก็บเข้าชุดตรวจข้อมูลของคนอื่น
    eq((await ctx.service.rpc('seat_pub_party', { p_slug: st.ev.slug, p_token: st.B.token })).party.checked_in, true);
    eq(await pub(ctx, st, 'seat_pub_party', { p_slug: st.ev.slug, p_token: st.X.token }), { state: 'not_found', party: null });
    eq(await pub(ctx, st, 'seat_pub_party', { p_slug: st.ev2.slug, p_token: st.A.token }), { state: 'not_found', party: null });
    for (const bad of ['x', st.A.token.toUpperCase(), st.A.token + 'a', null]) {
      eq(await ctx.service.rpc('seat_pub_party', { p_slug: st.ev.slug, p_token: bad }), { state: 'not_found', party: null });
    }
  });

  test('ตอบรับผ่านลิงก์ส่วนตัว: ปิดรับ / เลยกำหนด / เกินที่เชิญ / allow_more / มาแต่ 0 คน / แก้ครบ 30 ครั้ง / งานยังเป็นร่าง', async (ctx, st) => {
    const F = await party(st.u.sstaff, st.ev.id, { name: 'เอฟ ตอบรับ', adults: 2, kids: 1 });
    const args = (p) => ({ p_slug: st.ev.slug, p_token: F.token, p });
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp', args({ status: 'yes', adults: 1, kids: 0 })), 'ปิดรับการตอบรับแล้ว');
    let e = await reloadEvent(st.u.sstaff, st.ev.id);
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, rsvp_enabled: true, rsvp_deadline: addDays(st.today, -1) } });
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp', args({ status: 'yes', adults: 1, kids: 0 })), 'เลยกำหนดตอบรับแล้ว ติดต่อเจ้าภาพได้เลย');
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, rsvp_deadline: st.today } });
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp', args({ status: 'yes', adults: 3, kids: 0 })), 'จำนวนเกินที่เชิญไว้ (ผู้ใหญ่ 2 เด็ก 1)');
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp', args({ status: 'yes', adults: 0, kids: 0 })), 'กรุณาระบุจำนวนคนที่จะมาอย่างน้อย 1 คน');
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp', args({ status: 'perhaps' })), 'คำตอบไม่ถูกต้อง');
    const r = await pub(ctx, st, 'seat_pub_rsvp', args({ status: 'yes', adults: 2, kids: 0, no_pork: true, allergy: 'ถั่ว', message: 'ยินดีด้วย' }));
    eq([r.state, r.party.rsvp.status, r.party.rsvp.adults, r.party.rsvp.kids, r.party.rsvp.no_pork, r.party.rsvp.allergy, r.party.rsvp.message, r.party.rsvp_editable],
      ['ok', 'yes', 2, 0, true, 'ถั่ว', 'ยินดีด้วย', true]);
    const row = await ctx.pg.one(`select rsvp_source, rsvp_changes from public.seat_parties where id = $1`, [F.id]);
    eq(row, { rsvp_source: 'guest', rsvp_changes: 1 });
    eq((await ctx.pg.one(`select actor_name, detail->>'status' as s from public.seat_logs where party_id = $1 and action = 'rsvp_guest'`, [F.id])), { actor_name: 'แขก', s: 'yes' });
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, rsvp_allow_more: true } });
    eq((await pub(ctx, st, 'seat_pub_rsvp', args({ status: 'yes', adults: 4, kids: 2 }))).party.rsvp.adults, 4);
    const no = (await pub(ctx, st, 'seat_pub_rsvp', args({ status: 'no' }))).party.rsvp;
    eq([no.status, no.adults, no.kids, no.allergy, no.message], ['no', 0, 0, null, null]);
    ok(no.answered_at, 'เวลาตอบ');
    await ctx.pg.query(`update public.seat_parties set rsvp_changes = 30 where id = $1`, [F.id]);
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp', args({ status: 'yes', adults: 1 })), 'แก้คำตอบครบจำนวนครั้งแล้ว กรุณาติดต่อเจ้าภาพ');
    eq((await pub(ctx, st, 'seat_pub_party', { p_slug: st.ev.slug, p_token: F.token })).party.rsvp_editable, false);
    // งานร่าง = state draft ไม่บันทึก
    const d = await seedEvent(st.u.sstaff, { name1: 'ร่าง', name2: 'ตอบ' }, { publish: false });
    const G = await party(st.u.sstaff, d.event.id, { name: 'จี' });
    eq(await ctx.service.rpc('seat_pub_rsvp', { p_slug: d.event.slug, p_token: G.token, p: { status: 'yes', adults: 1 } }), { state: 'draft', party: null });
    eq(await ctx.service.rpc('seat_pub_rsvp', { p_slug: st.ev.slug, p_token: G.token, p: { status: 'yes', adults: 1 } }), { state: 'not_found', party: null });
    await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: `{${F.id}}`, p_reason: 'ล้างทดสอบ' });
    e = await reloadEvent(st.u.sstaff, st.ev.id);
    await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, rsvp_enabled: false, rsvp_deadline: null, rsvp_allow_more: false } });
  });

  test('ตอบรับแบบเปิด: ปิด / ต้องยินยอมก่อนให้เบอร์ / ซ้ำกับแขกเดิม = dup_of โดยไม่แตะรายการเดิม / client_id เดิม / เพดานรายวัน 300 / รอตรวจ 1000 / ไม่ตอบโต๊ะ', async (ctx, st) => {
    const form = (over = {}) => ({ client_id: uuid(), name: 'คุณนุ่น ใจดี', phone: '081-111-0001', status: 'yes', adults: 2, kids: 0, consent: true, ...over });
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: form() }), 'ปิดรับการตอบรับแล้ว');
    let e = await reloadEvent(st.u.sstaff, st.ev.id);
    e = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, rsvp_open_enabled: true } });
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: form({ consent: false }) }), 'กรุณากดยินยอมให้เก็บเบอร์โทรก่อนส่ง');
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: form({ name: 'ก' }) }), 'ชื่อต้องมีอย่างน้อย 2 ตัวอักษร');
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: form({ adults: 21 }) }), 'จำนวนผู้ใหญ่ต้องเป็นจำนวนเต็ม 0 ถึง 20');
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: form({ status: 'maybe' }) }), 'คำตอบไม่ถูกต้อง');
    const before = await ctx.pg.one(`select * from public.seat_parties where id = $1`, [st.A.id]);
    const f = form({ message: 'MSG-OPEN', allergy: 'ALLERGY-OPEN' });
    const r = await pub(ctx, st, 'seat_pub_rsvp_open', { p_slug: st.ev.slug, p: f });
    eq(r, { state: 'ok', received: true });
    const row = await ctx.pg.one(`select * from public.seat_parties where client_id = $1`, [f.client_id]);
    eq([row.needs_review, row.dup_of, row.source, row.rsvp, row.rsvp_source, row.table_id, row.adults, row.phone], [true, st.A.id, 'rsvp_open', 'yes', 'guest', null, 2, '081-111-0001']);
    ok(row.consent_at, 'บันทึกเวลายินยอม');
    eq(await ctx.pg.one(`select * from public.seat_parties where id = $1`, [st.A.id]), before, 'รายการเดิมไม่ถูกแตะ');
    eq(await ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: f }), { state: 'ok', received: true, already_saved: true });
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_parties where client_id = $1`, [f.client_id])).n, 1);
    // ไม่มีเบอร์ = ไม่ต้องยินยอม, dup จากชื่อ (วรรณยุกต์ต่าง)
    const g = form({ name: 'ต้นกล้า้', phone: null, consent: false, status: 'no', adults: 0 });
    eq(await ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: g }), { state: 'ok', received: true });
    eq((await ctx.pg.one(`select dup_of, consent_at from public.seat_parties where client_id = $1`, [g.client_id])), { dup_of: st.E.id, consent_at: null });
    // ค้นไม่เจอรายการรอตรวจ
    eq((await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: 'นุ่น' })).results.length, 2);
    // badge รอตรวจ
    ok((await st.u.sstaff.rpc('seat_badges')).rsvp_review >= 3, 'ตัวเลขรอตรวจบนเมนู');
    // เพดานรายวัน 300 (นับเฉพาะ source rsvp_open วันนี้ตามเวลาไทย)
    await ctx.pg.query(`insert into public.seat_parties (event_id, name, source) select $1, 'เปิด ' || g, 'rsvp_open' from generate_series(1, 298) as g`, [st.ev.id]);
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: form({ phone: null }) }), 'ส่งคำตอบไม่ได้ตอนนี้ กรุณาติดต่อเจ้าภาพ');
    await ctx.pg.query(`update public.seat_parties set created_at = now() - interval '2 days' where event_id = $1 and name like 'เปิด %'`, [st.ev.id]);
    eq((await ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: form({ phone: null }) })).received, true);
    await ctx.pg.query(`delete from public.seat_parties where event_id = $1 and name like 'เปิด %'`, [st.ev.id]);
    // รอตรวจรวม 1000
    const n = (await ctx.pg.one(`select count(*)::int as n from public.seat_parties where event_id = $1 and needs_review`, [st.ev.id])).n;
    await ctx.pg.query(`insert into public.seat_parties (event_id, name, needs_review) select $1, 'รอ ' || g, true from generate_series(1, $2::int) as g`, [st.ev.id, 1000 - n]);
    await expectErr(() => ctx.service.rpc('seat_pub_rsvp_open', { p_slug: st.ev.slug, p: form({ phone: null }) }), 'ส่งคำตอบไม่ได้ตอนนี้ กรุณาติดต่อเจ้าภาพ');
    await ctx.pg.query(`delete from public.seat_parties where event_id = $1 and name like 'รอ %'`, [st.ev.id]);
    e = await reloadEvent(st.u.sstaff, st.ev.id);
    await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at, rsvp_open_enabled: false } });
  });

  test('ตรวจทุกคำตอบของหน้าแขก: ไม่มีเบอร์ หมายเหตุ ชื่อคนที่มาด้วย ชื่อ LINE แพ้อาหาร/ข้อความของคนอื่น โต๊ะลงทะเบียน token id สีกลุ่ม กลุ่มซ่อน ของซ่อน', async (ctx, st) => {
    // เก็บเพิ่มให้ครบทุกแบบ
    await pub(ctx, st, 'seat_pub_event', { p_slug: st.ev.slug });
    for (const q of ['นุ่น', 'สายลม', 'ใจดี', 'ต้น', 'A1']) await pub(ctx, st, 'seat_pub_search', { p_slug: st.ev.slug, p_q: q });
    await pub(ctx, st, 'seat_pub_party', { p_slug: st.ev.slug, p_token: st.A.token });
    const tokens = await allTokens(ctx);
    const own = new Set(['ALLERGY-A', 'MSG-A']);
    let n = 0;
    for (const { fn, r } of st.responses) {
      const text = JSON.stringify(r);
      for (const s of [...SECRETS, ...tokens]) {
        ok(!text.includes(s), `${fn} มี "${s}"`);
      }
      if (!(fn === 'seat_pub_party' || fn === 'seat_pub_rsvp')) {
        for (const s of own) ok(!text.includes(s), `${fn} มี "${s}"`);
      }
      ok(!/"(phone|note|members|line_name|token|search_words|checkin_desk|checked_in_by|event_id|group_id|dup_of|consent_at|rsvp_changes|bg|locked|fixed|prefix|num|stoves)"/.test(text),
        `${fn} มีคีย์ภายใน: ${text.slice(0, 200)}`);
      n += 1;
    }
    ok(n >= 30, `ตรวจคำตอบน้อยไป (${n})`);
  });

  test('เปลี่ยนลิงก์: token แขกใหม่ = ลิงก์เดิมใช้ไม่ได้ / slug งานใหม่ (ผู้จัดการ + เหตุผล) = QR เดิมใช้ไม่ได้', async (ctx, st) => {
    const r = await st.u.sstaff.rpc('seat_rotate_party_token', { p_party_id: st.E.id });
    ok(r.token !== st.E.token, 'token ใหม่');
    eq(await ctx.service.rpc('seat_pub_party', { p_slug: st.ev.slug, p_token: st.E.token }), { state: 'not_found', party: null });
    eq((await ctx.service.rpc('seat_pub_party', { p_slug: st.ev.slug, p_token: r.token })).state, 'ok');
    await expectErr(() => st.u.sstaff.rpc('seat_rotate_event_slug', { p_id: st.ev2.id, p_reason: 'QR หลุด' }), 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น');
    await expectErr(() => st.u.smgr.rpc('seat_rotate_event_slug', { p_id: st.ev2.id, p_reason: '' }), 'กรุณาระบุเหตุผลที่เปลี่ยนลิงก์');
    const e2 = await st.u.smgr.rpc('seat_rotate_event_slug', { p_id: st.ev2.id, p_reason: 'QR หลุด' });
    ok(e2.slug !== st.ev2.slug && /^[0-9a-f]{32}$/.test(e2.slug), 'slug ใหม่');
    eq((await ctx.service.rpc('seat_pub_event', { p_slug: st.ev2.slug })).state, 'not_found');
    eq((await ctx.service.rpc('seat_pub_event', { p_slug: e2.slug })).state, 'ok');
  });

  test('ลบข้อมูลส่วนตัวหลังงาน: ก่อนวันงาน = ไม่ได้ / หลังงาน = ข้อมูลส่วนตัวหาย ชื่อเป็น "แขก N" token ใหม่ ปิดงาน ประวัติไม่มีชื่อ', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'ลบ', name2: 'ข้อมูล', event_date: st.today });
    const p1 = await party(st.u.sstaff, s.event.id, { name: 'สมหญิง', nickname: 'หญิง', phone: '0899990000', note: 'โน้ต', members: 'สมชาย',
      allergy: 'ถั่ว', rsvp_message: 'ข้อความ', line_name: 'ying', table_id: s.t.a1.id, adults: 2 });
    const p2 = await party(st.u.sstaff, s.event.id, { name: 'กมล', phone: '0899990001' });
    await st.u.sstaff.rpc('seat_checkin', { p_event_id: s.event.id, p_party_id: p1.id, p_adults: 2, p_kids: 0, p_desk: 'หน้า' });
    await expectErr(() => st.u.sstaff.rpc('seat_purge_event_personal', { p_id: s.event.id, p_reason: 'ครบกำหนด' }), 'เฉพาะผู้จัดการระบบผังงานแต่งเท่านั้น');
    await expectErr(() => st.u.smgr.rpc('seat_purge_event_personal', { p_id: s.event.id, p_reason: 'ครบกำหนด' }), 'ลบข้อมูลส่วนตัวได้หลังวันงานเท่านั้น');
    await ctx.pg.query(`update public.seat_events set event_date = $2 where id = $1`, [s.event.id, addDays(st.today, -1)]);
    const e = await st.u.smgr.rpc('seat_purge_event_personal', { p_id: s.event.id, p_reason: 'ครบกำหนด' });
    eq([e.status, e.public_state], ['closed', 'closed']);
    ok(e.purged_at, 'purged_at');
    const b = await st.u.smgr.rpc('seat_get_event', { p_id: s.event.id });
    const rows = b.parties.map((p) => [p.name, p.nickname, p.phone, p.note, p.members, p.allergy, p.rsvp_message, p.line_name]).sort();
    eq(rows, [['แขก 1', null, null, null, null, null, null, null], ['แขก 2', null, null, null, null, null, null, null]]);
    const q1 = b.parties.find((p) => p.id === p1.id);
    eq([q1.table_id, q1.arrived_adults, q1.adults], [s.t.a1.id, 2, 2], 'ตัวเลขยังอยู่');
    ok(b.parties.every((p) => p.token !== p1.token && p.token !== p2.token), 'token ใหม่ทุกคน');
    const words = (await ctx.pg.all(`select search_words from public.seat_parties where event_id = $1`, [s.event.id])).flatMap((x) => x.search_words);
    ok(!words.includes('สมหญิง') && !words.includes('หญิง'), 'คำค้นเก่ายังอยู่');
    const logs = await ctx.pg.all(`select action, detail from public.seat_logs where event_id = $1`, [s.event.id]);
    ok(!JSON.stringify(logs).includes('สมหญิง') && !JSON.stringify(logs).includes('กมล'), 'ประวัติยังมีชื่อ');
    ok(logs.some((l) => l.action === 'purge' && l.detail.parties === 2), 'ประวัติการลบ');
    eq((await ctx.service.rpc('seat_pub_event', { p_slug: s.event.slug })).state, 'closed');
    await expectErr(() => party(st.u.sstaff, s.event.id, { name: 'เพิ่มหลังลบ' }), 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้');
    await expectErr(() => st.u.sstaff.rpc('seat_set_event_status', { p_id: s.event.id, p_status: 'published', p_updated_at: e.updated_at }),
      'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว แก้ไขไม่ได้');
    // กดซ้ำ = คืนงานเดิม ไม่ลบซ้ำ
    eq((await st.u.smgr.rpc('seat_purge_event_personal', { p_id: s.event.id, p_reason: 'ซ้ำ' })).purged_at, e.purged_at);
  });
}
