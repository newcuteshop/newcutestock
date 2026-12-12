// ผังงานแต่ง: แขก (สร้างซ้ำ/กันเขียนทับ/โต๊ะต้องอยู่ในผัง/กลุ่มต้องอยู่ในงาน), คำค้นภาษาไทย (ชุดตัวอย่างร่วมกับ TS),
// นำเข้ารายชื่อ, แก้หลายรายการ, ลบ + ฟีดการเปลี่ยนแปลง, จัดโต๊ะ (เกินที่นั่ง/บังคับ), จำนวนที่นั่งที่ใช้, กลุ่ม, งาน
import { eq, ok, expectErr, uuid } from '../run.mjs';
import { makeUsers, seedEvent, party, normVectors, reloadEvent, uuids, bkkToday, addDays } from './lib/seat.js';

export async function setup(ctx, st) {
  st.u = await makeUsers(ctx);
  const s = await seedEvent(st.u.sstaff);
  st.ev = s.event;
  st.t = s.t;
  const other = await seedEvent(st.u.sstaff, { name1: 'งาน', name2: 'อื่น' });
  st.other = other.event;
  st.otherGroup = await st.u.sstaff.rpc('seat_save_group', { p: { event_id: other.event.id, client_id: uuid(), name: 'กลุ่มงานอื่น' } });
}

const need = (ctx, id, kids) => ctx.pg.one(`select public.seat_party_need(p, $2) as n from public.seat_parties as p where p.id = $1`, [id, kids]).then((r) => r.n);

export function register(test) {
  test('คำค้นภาษาไทย: ทุกตัวอย่างใน seat-norm-vectors.json (seat_norm / seat_query_key / search_words ของแขกจริง)', async (ctx, st) => {
    const v = normVectors();
    for (const [input, out] of v.norm) {
      eq((await ctx.pg.one(`select public.seat_norm($1) as r`, [input])).r, out, `norm ${input}`);
    }
    for (const [input, out] of v.qkey) {
      eq((await ctx.pg.one(`select public.seat_query_key($1) as r`, [input])).r, out, `qkey ${input}`);
    }
    for (const [[name, nick, members], words] of v.words) {
      const p = await party(st.u.sstaff, st.ev.id, { name, nickname: nick || null, members: members || null });
      eq((await ctx.pg.one(`select search_words from public.seat_parties where id = $1`, [p.id])).search_words, words, `words ${name}`);
      ok(!('search_words' in p) && !('rsvp_changes' in p) && !('consent_at' in p), 'JSON แขกมีคีย์ภายใน');
      await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: uuids([p.id]), p_reason: 'ล้างตัวอย่าง' });
    }
    // แก้ชื่อเล่น = คำค้นอัปเดตตาม
    const p = await party(st.u.sstaff, st.ev.id, { name: 'สมศรี' });
    const p2 = await st.u.sstaff.rpc('seat_save_party', { p: { id: p.id, updated_at: p.updated_at, nickname: 'นุ่น' } });
    eq((await ctx.pg.one(`select search_words from public.seat_parties where id = $1`, [p.id])).search_words, ['สมศรี', 'นุน']);
    await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: uuids([p2.id]), p_reason: 'ล้างตัวอย่าง' });
  });

  test('เพิ่มแขก: client_id เดิม = รายการเดิม (already_saved) / แก้ด้วย updated_at เก่า = ชนกัน / ช่องครบตามสเปก', async (ctx, st) => {
    const cid = uuid();
    const body = { event_id: st.ev.id, client_id: cid, name: '  ลุงสมชายและครอบครัว ', nickname: 'ลุงชาย', side: 'groom', adults: 3,
      kids: 2, members: 'ป้าแดง, น้องเอ', phone: '081-111 2222', line_name: 'somchai', note: 'ญาติ', vip: true, no_pork: true,
      vegetarian: false, wheelchair: true, allergy: 'กุ้ง', high_chair: 1, table_id: st.t.a1.id };
    const a = await st.u.sstaff.rpc('seat_save_party', { p: body });
    const b = await st.u.sstaff.rpc('seat_save_party', { p: { ...body, name: 'ชื่ออื่น' } });
    eq([a.already_saved, b.already_saved, b.id, b.name], [false, true, a.id, 'ลุงสมชายและครอบครัว']);
    eq([a.side, a.adults, a.kids, a.phone, a.vip, a.wheelchair, a.high_chair, a.table_id, a.rsvp, a.source, a.needs_review],
      ['groom', 3, 2, '081-111 2222', true, true, 1, st.t.a1.id, 'pending', 'staff', false]);
    ok(/^[0-9a-f]{32}$/.test(a.token), 'token');
    const keys = ['id', 'event_id', 'name', 'nickname', 'side', 'group_id', 'adults', 'kids', 'members', 'phone', 'line_name', 'note',
      'vip', 'no_pork', 'vegetarian', 'wheelchair', 'allergy', 'high_chair', 'rsvp', 'rsvp_adults', 'rsvp_kids', 'rsvp_message', 'rsvp_at',
      'rsvp_source', 'needs_review', 'dup_of', 'source', 'token', 'table_id', 'checked_in_at', 'arrived_adults', 'arrived_kids',
      'checkin_desk', 'checked_in_by_name', 'created_at', 'updated_at', 'already_saved'];
    eq(Object.keys(a).sort(), [...keys].sort());
    const c = await st.u.sstaff.rpc('seat_save_party', { p: { id: a.id, updated_at: a.updated_at, rsvp: 'yes', rsvp_adults: 2 } });
    eq([c.rsvp, c.rsvp_source, c.rsvp_adults, c.already_saved], ['yes', 'staff', 2, false]);
    ok(c.rsvp_at, 'rsvp_at');
    await expectErr(() => st.u.sstaff.rpc('seat_save_party', { p: { id: a.id, updated_at: a.updated_at, note: 'ทับ' } }),
      'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่');
    await expectErr(() => st.u.sstaff.rpc('seat_save_party', { p: { id: uuid(), updated_at: a.updated_at } }), 'ไม่พบแขกรายนี้ (อาจถูกลบแล้ว)');
    // ตรวจค่า
    const bad = [
      [{ name: ' ' }, 'กรุณาใส่ชื่อแขก'],
      [{ name: 'ก'.repeat(121) }, 'ชื่อแขกยาวเกินไป'],
      [{ adults: 51 }, 'จำนวนผู้ใหญ่ต้องเป็นจำนวนเต็ม 0 ถึง 50'],
      [{ side: 'x' }, 'ฝ่ายไม่ถูกต้อง'],
      [{ phone: 'โทร 081' }, 'เบอร์โทรใส่ได้เฉพาะตัวเลข'],
      [{ high_chair: 11 }, 'เก้าอี้เด็กต้องเป็นจำนวนเต็ม 0 ถึง 10'],
      [{ needs_review: true }, 'ข้อมูลที่ส่งมาไม่ถูกต้อง'],
      [{ table_id: '00000000-0000-4000-8000-000000000000' }, 'ไม่พบโต๊ะนี้ในผัง'],
      [{ table_id: st.t.a1.id.slice(0, 30) }, 'ไม่พบโต๊ะนี้ในผัง'],
      [{ group_id: st.otherGroup.id }, 'กลุ่มนี้ไม่ได้อยู่ในงานนี้'],
    ];
    for (const [over, msg] of bad) {
      await expectErr(() => party(st.u.sstaff, st.ev.id, { name: 'ตรวจค่า', ...over }), msg);
    }
    await expectErr(() => st.u.sstaff.rpc('seat_save_party', { p: '"x"' }), 'ข้อมูลที่ส่งมาไม่ถูกต้อง');
    await expectErr(() => st.u.sstaff.rpc('seat_save_party', { p: { event_id: uuid(), client_id: uuid(), name: 'x' } }), 'ไม่พบงานนี้ (อาจถูกลบแล้ว)');
  });

  test('กลุ่ม: สร้างซ้ำ client_id / ชื่อซ้ำ (ไม่สนตัวพิมพ์) / ลบแล้วแขกยังอยู่ (group_id ว่าง) / ฟีดได้รายการกลุ่ม', async (ctx, st) => {
    const cid = uuid();
    const g = await st.u.sstaff.rpc('seat_save_group', { p: { event_id: st.ev.id, client_id: cid, name: 'Office', color: '#112233' } });
    eq((await st.u.sstaff.rpc('seat_save_group', { p: { event_id: st.ev.id, client_id: cid, name: 'Office' } })).id, g.id);
    await expectErr(() => st.u.sstaff.rpc('seat_save_group', { p: { event_id: st.ev.id, client_id: uuid(), name: 'office' } }), 'มีกลุ่มชื่อนี้แล้ว');
    await expectErr(() => st.u.sstaff.rpc('seat_save_group', { p: { event_id: st.ev.id, client_id: uuid(), name: 'x', color: 'red' } }), 'สีกลุ่มไม่ถูกต้อง');
    const g2 = await st.u.sstaff.rpc('seat_save_group', { p: { id: g.id, name: 'ออฟฟิศ', show_public: false, sort: 3 } });
    eq([g2.name, g2.show_public, g2.sort, g2.color], ['ออฟฟิศ', false, 3, '#112233']);
    const p = await party(st.u.sstaff, st.ev.id, { name: 'คนในกลุ่ม', group_id: g.id });
    const since = new Date(Date.now() - 1000).toISOString();
    const before = await st.u.sstaff.rpc('seat_event_changes', { p_id: st.ev.id, p_since: new Date(Date.now() + 60000).toISOString() });
    eq([before.groups, before.event, before.parties], [null, null, []]);
    eq(await st.u.sstaff.rpc('seat_delete_group', { p_id: g.id }), { deleted: true });
    const ch = await st.u.sstaff.rpc('seat_event_changes', { p_id: st.ev.id, p_since: since });
    ok(Array.isArray(ch.groups) && !ch.groups.some((x) => x.id === g.id), 'ฟีดได้รายการกลุ่มหลังลบ');
    eq(ch.parties.find((x) => x.id === p.id).group_id, null);
  });

  test('จำนวนที่นั่งที่ใช้ (seat_party_need): ไม่มา=0, รอตรวจ=0, ตอบมาพร้อมจำนวน, เช็คอินแล้ว (ชนะไม่มา/รอตรวจ), เด็กไม่นับที่นั่ง', async (ctx, st) => {
    const p = await party(st.u.sstaff, st.ev.id, { name: 'นับที่นั่ง', adults: 3, kids: 2 });
    eq([await need(ctx, p.id, true), await need(ctx, p.id, false)], [5, 3]);
    let q = await st.u.sstaff.rpc('seat_save_party', { p: { id: p.id, updated_at: p.updated_at, rsvp: 'yes', rsvp_adults: 1, rsvp_kids: 1 } });
    eq([await need(ctx, p.id, true), await need(ctx, p.id, false)], [2, 1]);
    q = await st.u.sstaff.rpc('seat_save_party', { p: { id: p.id, updated_at: q.updated_at, rsvp: 'maybe' } });
    eq(await need(ctx, p.id, true), 5, 'maybe = จำนวนที่เชิญ');
    q = await st.u.sstaff.rpc('seat_save_party', { p: { id: p.id, updated_at: q.updated_at, rsvp: 'no' } });
    eq(await need(ctx, p.id, true), 0);
    q = await st.u.sstaff.rpc('seat_save_party', { p: { id: p.id, updated_at: q.updated_at, rsvp: 'yes' } });
    await st.u.sstaff.rpc('seat_checkin', { p_event_id: st.ev.id, p_party_id: p.id, p_adults: 4, p_kids: 3, p_desk: 'โต๊ะ 1' });
    eq([await need(ctx, p.id, true), await need(ctx, p.id, false)], [7, 4]);
    await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [p.id]);
    eq(await need(ctx, p.id, true), 7, 'รอตรวจแต่เช็คอินแล้ว = นั่งจริงตามที่มา');
    await st.u.sstaff.rpc('seat_undo_checkin', { p_event_id: st.ev.id, p_party_id: p.id, p_reason: 'ทดสอบ' });
    eq(await need(ctx, p.id, true), 0, 'รอตรวจ ยังไม่มา = 0');
  });

  test('ตอบไม่มาแต่มาจริง (เช็คอินแล้ว) = นับที่นั่ง: ความเต็มโต๊ะ + จัดโต๊ะเกินต้องถามก่อน', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff, { name1: 'มา', name2: 'จริง' });
    const no = await party(st.u.sstaff, event.id, { name: 'บอกไม่มา แต่มา', adults: 4, rsvp: 'no', table_id: t.a1.id });
    const fill = async () => (await ctx.pg.one(`select coalesce((select fill from public.seat_table_fill($1) where table_id = $2), 0) as f`, [event.id, t.a1.id])).f;
    eq(await fill(), 0, 'ตอบไม่มา ยังไม่มา = 0');
    await st.u.sstaff.rpc('seat_checkin', { p_event_id: event.id, p_party_id: no.id, p_adults: 4, p_kids: 0, p_desk: 'โต๊ะ 1' });
    eq(await fill(), 4, 'เช็คอินแล้วนับตามที่มาจริง');
    const big = await party(st.u.sstaff, event.id, { name: 'แปดคน', adults: 8 });
    const r = await st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [{ party_id: big.id, table_id: t.a1.id }] });
    eq(r.applied, false, 'จัด 8 คนเข้าโต๊ะ 8 ที่ที่มีคนนั่งแล้ว 4 ต้องถามก่อน');
    eq(r.over.map((x) => [x.code, x.seats, x.need]), [['A1', 8, 12]]);
  });

  test('นำเข้า: ดูตัวอย่างไม่บันทึก / ซ้ำ (ชื่อ, เบอร์, ในไฟล์) / แถวผิดกันทั้งชุด / allow_dup / สร้างกลุ่ม / โต๊ะ / client_id เดิม', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff, { name1: 'นำ', name2: 'เข้า' });
    const exist = await party(st.u.sstaff, event.id, { name: 'นางสาว สมศรี ใจดี', phone: '0812345678' });
    const g = await st.u.sstaff.rpc('seat_save_group', { p: { event_id: event.id, client_id: uuid(), name: 'ญาติ' } });
    const rows = [
      { row: 1, name: 'สมศรี ใจดี' },                                    // ซ้ำชื่อกับแขกเดิม (ตัดคำนำหน้า)
      { row: 2, name: 'วิชัย', phone: '081-234-5678' },                  // ซ้ำเบอร์
      { row: 3, name: 'คุณเอ๋', group_name: 'เพื่อนที่ทำงาน', adults: 2, table_code: 'a1' },
      { row: 4, name: 'เอ', group_name: 'เพื่อนที่ทำงาน' },              // ซ้ำแถว 3 (เอ๋ = เอ)
      { row: 5, name: 'ต้น', group_name: 'ญาติ', kids: 1, side: 'bride', vip: true, no_pork: true },
      { row: 6, name: 'โต', table_code: 'Z9' },                          // โต๊ะไม่มี
      { row: 7, name: '' },                                               // ไม่มีชื่อ
    ];
    const dry = await st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: rows, p_client_id: uuid(), p_dry_run: true });
    eq(dry.dry_run, true);
    eq(dry.rows.map((r) => [r.row, r.status]), [[1, 'duplicate'], [2, 'duplicate'], [3, 'ok'], [4, 'duplicate'], [5, 'ok'], [6, 'error'], [7, 'error']]);
    eq([dry.rows[0].existing_id, dry.rows[1].existing_id, dry.rows[3].existing_id], [exist.id, exist.id, undefined]);
    eq(dry.rows[5].message, 'ไม่พบโต๊ะ Z9 ในผัง');
    eq(dry.rows[6].message, 'กรุณาใส่ชื่อแขก');
    eq(dry.groups_created, ['เพื่อนที่ทำงาน']);
    eq(dry.created, 2);
    const count = async () => (await ctx.pg.one(`select count(*)::int as n from public.seat_parties where event_id = $1`, [event.id])).n;
    eq(await count(), 1, 'ดูตัวอย่างไม่บันทึก');
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_groups where event_id = $1`, [event.id])).n, 1);
    // บันทึกจริงทั้งที่ยังมีแถวผิด = ไม่บันทึกอะไรเลย
    await expectErr(() => st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: rows, p_client_id: uuid(), p_dry_run: false }),
      'นำเข้าไม่สำเร็จ: มีแถวที่ต้องแก้ 5 แถว (ยังไม่ได้บันทึกอะไร)');
    eq(await count(), 1);
    // แก้แถวผิด + ยืนยันชื่อซ้ำ 1 แถว (แถวซ้ำอื่นยังกัน)
    const fixed = rows.filter((r) => r.row <= 5).map((r) => (r.row === 1 ? { ...r, allow_dup: true } : r));
    await expectErr(() => st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: fixed, p_client_id: uuid(), p_dry_run: false }),
      'มีแถวที่ต้องแก้ 2 แถว');
    const ok3 = fixed.map((r) => ({ ...r, allow_dup: true }));
    const cid = uuid();
    const res = await st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: ok3, p_client_id: cid, p_dry_run: false });
    eq([res.dry_run, res.created, res.groups_created], [false, 5, ['เพื่อนที่ทำงาน']]);
    eq(await count(), 6);
    const again = await st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: ok3, p_client_id: cid, p_dry_run: false });
    eq(again, { already_saved: true, created: 5 });
    eq(await count(), 6);
    const b = await st.u.sstaff.rpc('seat_get_event', { p_id: event.id });
    const e3 = b.parties.find((p) => p.name === 'คุณเอ๋');
    const work = b.groups.find((x) => x.name === 'เพื่อนที่ทำงาน');
    eq([e3.adults, e3.kids, e3.table_id, e3.group_id, e3.source], [2, 0, t.a1.id, work.id, 'import']);
    const e5 = b.parties.find((p) => p.name === 'ต้น');
    eq([e5.side, e5.kids, e5.adults, e5.vip, e5.no_pork, e5.group_id], ['bride', 1, 1, true, true, g.id]);
    eq((await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'import'`, [event.id])).detail.created, 5);
    // เกิน 2000 แถว / ว่าง
    await expectErr(() => st.u.sstaff.rpc('seat_import_parties', {
      p_event_id: event.id, p_rows: Array.from({ length: 2001 }, (_, i) => ({ row: i + 1, name: 'แขก' + i })), p_client_id: uuid(), p_dry_run: true }),
    'นำเข้าได้ครั้งละ 1–2000 แถว');
    await expectErr(() => st.u.sstaff.rpc('seat_import_parties', { p_event_id: event.id, p_rows: [], p_client_id: uuid(), p_dry_run: true }),
      'นำเข้าได้ครั้งละ 1–2000 แถว');
    // 2000 แถวพอดีผ่าน (ดูตัวอย่าง)
    const big = await st.u.sstaff.rpc('seat_import_parties', {
      p_event_id: event.id, p_rows: Array.from({ length: 2000 }, (_, i) => ({ row: i + 1, name: 'แขกที่ ' + i })), p_client_id: uuid(), p_dry_run: true });
    eq(big.rows.length, 2000);
  });

  test('แก้หลายรายการ: เฉพาะ ฝ่าย/กลุ่ม/ป้าย/สถานะตอบรับ/ตรวจแล้ว', async (ctx, st) => {
    const a = await party(st.u.sstaff, st.ev.id, { name: 'หมู่ 1' });
    const b = await party(st.u.sstaff, st.ev.id, { name: 'หมู่ 2' });
    const g = await st.u.sstaff.rpc('seat_save_group', { p: { event_id: st.ev.id, client_id: uuid(), name: 'หมู่บ้าน' } });
    await ctx.pg.query(`update public.seat_parties set needs_review = true where id = $1`, [b.id]);
    const r = await st.u.sstaff.rpc('seat_bulk_update_parties', {
      p_event_id: st.ev.id, p_ids: uuids([a.id, b.id, uuid()]),
      p_patch: { side: 'bride', group_id: g.id, vip: true, no_pork: true, vegetarian: true, rsvp: 'yes', needs_review: false } });
    eq(r, { updated: 2 });
    const rows = await ctx.pg.all(`select side, group_id, vip, no_pork, vegetarian, rsvp, rsvp_source, needs_review from public.seat_parties
                                    where id = any($1::uuid[]) order by name`, [uuids([a.id, b.id])]);
    for (const x of rows) eq(x, { side: 'bride', group_id: g.id, vip: true, no_pork: true, vegetarian: true, rsvp: 'yes', rsvp_source: 'staff', needs_review: false });
    for (const patch of [{ name: 'x' }, { table_id: null }, { phone: '1' }, { vip: true, note: 'x' }]) {
      await expectErr(() => st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id]), p_patch: patch }),
        'แก้พร้อมกันได้เฉพาะ ฝ่าย/กลุ่ม/ป้าย/สถานะตอบรับ');
    }
    await expectErr(() => st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id]), p_patch: { needs_review: true } }),
      'ข้อมูลที่ส่งมาไม่ถูกต้อง');
    await expectErr(() => st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id]), p_patch: { group_id: st.otherGroup.id } }),
      'กลุ่มนี้ไม่ได้อยู่ในงานนี้');
    // รายการของงานอื่นไม่โดนแก้
    const o = await party(st.u.sstaff, st.other.id, { name: 'งานอื่น' });
    eq(await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: st.ev.id, p_ids: uuids([o.id]), p_patch: { vip: true } }), { updated: 0 });
  });

  test('ลบแขก: ต้องมีเหตุผล, ประวัติ 1 แถวต่อคน, ฟีดการเปลี่ยนแปลงได้ id ที่ลบ, งานอื่นไม่โดน', async (ctx, st) => {
    const a = await party(st.u.sstaff, st.ev.id, { name: 'ลบหนึ่ง' });
    const b = await party(st.u.sstaff, st.ev.id, { name: 'ลบสอง' });
    const o = await party(st.u.sstaff, st.other.id, { name: 'ของงานอื่น' });
    const since = (await st.u.sstaff.rpc('seat_get_event', { p_id: st.ev.id })).server_now;
    await expectErr(() => st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id]), p_reason: 'x' }), 'กรุณาระบุเหตุผลที่ลบ');
    await expectErr(() => st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: '{}', p_reason: 'ซ้ำ' }), '1–1000');
    const r = await st.u.sstaff.rpc('seat_delete_parties', { p_event_id: st.ev.id, p_ids: uuids([a.id, b.id, o.id]), p_reason: 'ลงชื่อซ้ำ' });
    eq(r, { deleted: 2 });
    const logs = await ctx.pg.all(`select party_id, detail from public.seat_logs where action = 'party_delete' and party_id = any($1::uuid[]) order by detail->>'name'`,
      [uuids([a.id, b.id])]);
    eq(logs.map((l) => [l.detail.name, l.detail.reason]), [['ลบสอง', 'ลงชื่อซ้ำ'], ['ลบหนึ่ง', 'ลงชื่อซ้ำ']]);
    const ch = await st.u.sstaff.rpc('seat_event_changes', { p_id: st.ev.id, p_since: since });
    eq([...ch.deleted_party_ids].sort(), [a.id, b.id].sort());
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_parties where id = $1`, [o.id])).n, 1);
  });

  test('ฟีดการเปลี่ยนแปลง: บันทึกผังอย่างเดียว = ได้ event / แก้แขก = ได้เฉพาะแขกที่แก้ / งานถูกลบ = error ไม่พบงาน', async (ctx, st) => {
    const s = await seedEvent(st.u.sstaff, { name1: 'ฟีด', name2: 'ทดสอบ' });
    const p = await party(st.u.sstaff, s.event.id, { name: 'ฟีด' });
    const b0 = await st.u.sstaff.rpc('seat_get_event', { p_id: s.event.id });
    const keys = ['server_now', 'event', 'groups', 'parties', 'deleted_party_ids'];
    const none = await st.u.sstaff.rpc('seat_event_changes', { p_id: s.event.id, p_since: b0.server_now });
    eq(Object.keys(none).sort(), [...keys].sort());
    eq([none.event, none.groups, none.parties, none.deleted_party_ids], [null, null, [], []]);
    await st.u.sstaff.rpc('seat_save_layout', { p_id: s.event.id, p_layout: b0.event.layout, p_rev: b0.event.layout_rev });
    const ch = await st.u.sstaff.rpc('seat_event_changes', { p_id: s.event.id, p_since: b0.server_now });
    eq([ch.event?.layout_rev, ch.event?.updated_at, ch.parties.length], [b0.event.layout_rev + 1, b0.event.updated_at, 0]);
    await st.u.sstaff.rpc('seat_save_party', { p: { id: p.id, updated_at: p.updated_at, vip: true } });
    const ch2 = await st.u.sstaff.rpc('seat_event_changes', { p_id: s.event.id, p_since: ch.server_now });
    eq([ch2.event, ch2.parties.map((x) => [x.id, x.vip])], [null, [[p.id, true]]]);
    await st.u.smgr.rpc('seat_delete_event', { p_id: s.event.id, p_reason: 'ทดสอบลบ' });
    await expectErr(() => st.u.sstaff.rpc('seat_event_changes', { p_id: s.event.id, p_since: b0.server_now }), 'ไม่พบงานนี้ (อาจถูกลบแล้ว)');
    const log = await ctx.pg.one(`select event_id, detail from public.seat_logs where action = 'event_delete' and detail->>'event_id' = $1`, [s.event.id]);
    eq([log.event_id, log.detail.names, log.detail.reason, log.detail.parties], [null, 'ฟีด & ทดสอบ', 'ทดสอบลบ', 1]);
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_logs where event_id = $1`, [s.event.id])).n, 0);
  });

  test('จัดโต๊ะ: เกินที่นั่ง = ไม่บันทึกอะไรเลย + รายการโต๊ะที่เกิน / บังคับ = บันทึก / ย้ายออก / แขกงานอื่นไม่ได้', async (ctx, st) => {
    const { event, t } = await seedEvent(st.u.sstaff, { name1: 'จัด', name2: 'โต๊ะ' });
    const a = await party(st.u.sstaff, event.id, { name: 'ก', adults: 5 });
    const b = await party(st.u.sstaff, event.id, { name: 'ข', adults: 3, kids: 1 });
    const c = await party(st.u.sstaff, event.id, { name: 'ค', adults: 2 });
    const r1 = await st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [{ party_id: a.id, table_id: t.a1.id }, { party_id: b.id, table_id: t.a1.id }] });
    eq(r1, { applied: false, over: [{ table_id: t.a1.id, code: 'A1', seats: 8, need: 9 }] });
    eq((await ctx.pg.one(`select count(*)::int as n from public.seat_parties where event_id = $1 and table_id is not null`, [event.id])).n, 0);
    const r2 = await st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [{ party_id: a.id, table_id: t.a1.id }, { party_id: c.id, table_id: t.a1.id }] });
    eq([r2.applied, r2.over, r2.parties.map((p) => p.table_id)], [true, [], [t.a1.id, t.a1.id]]);
    const r3 = await st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [{ party_id: b.id, table_id: t.a1.id }], p_force: true });
    eq([r3.applied, r3.over.length, r3.parties.length], [true, 1, 1]);
    // ย้ายออก + ย้ายเข้าในชุดเดียว (โต๊ะต้นทางไม่ต้องนับ) / ย้ายไปโต๊ะเดิม = ไม่นับว่าเปลี่ยน
    const r4 = await st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [{ party_id: b.id, table_id: null }, { party_id: a.id, table_id: t.a1.id }] });
    eq([r4.applied, r4.over, r4.parties.map((p) => [p.id, p.table_id])], [true, [], [[b.id, null]]]);
    const logs = await ctx.pg.all(`select detail from public.seat_logs where event_id = $1 and action = 'assign' order by id`, [event.id]);
    eq(logs.map((l) => l.detail.count), [2, 1, 1]);
    const o = await party(st.u.sstaff, st.other.id, { name: 'นอกงาน' });
    await expectErr(() => st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [{ party_id: o.id, table_id: t.a2.id }] }), 'ไม่พบแขกรายนี้');
    await expectErr(() => st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [{ party_id: a.id, table_id: uuid() }] }), 'ไม่พบโต๊ะนี้ในผัง');
    await expectErr(() => st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [] }), '1–3000');
    // ไม่มา = ไม่กินที่นั่ง
    await st.u.sstaff.rpc('seat_bulk_update_parties', { p_event_id: event.id, p_ids: uuids([b.id]), p_patch: { rsvp: 'no' } });
    const r5 = await st.u.sstaff.rpc('seat_assign', { p_event_id: event.id, p_moves: [{ party_id: b.id, table_id: t.a1.id }] });
    eq([r5.applied, r5.over], [true, []]);
  });

  test('งาน: สร้างซ้ำ client_id, ค่าเริ่มต้นจากตั้งค่าร้าน, คัดลอกงาน (+แขกใหม่ token ใหม่ ไม่มีโต๊ะ/เช็คอิน), สถานะ, รายการงานใหม่สุดก่อน', async (ctx, st) => {
    await st.u.smgr.rpc('seat_save_settings', { p_settings: { default_window_days: 10, default_spare_seats: 2, kids_take_seat: false } });
    const cid = uuid();
    const today = await bkkToday(ctx);
    const body = { client_id: cid, name1: 'แอน', name2: 'บอส', name1_en: 'Ann', event_date: addDays(today, 30), start_time: '17:30', room_w: 40, room_d: 25 };
    const e1 = await st.u.sstaff.rpc('seat_create_event', { p: body });
    const e2 = await st.u.sstaff.rpc('seat_create_event', { p: { ...body, name1: 'อื่น' } });
    eq([e1.already_saved, e2.already_saved, e2.id, e2.name1], [false, true, e1.id, 'แอน']);
    eq([e1.guest_window_days, e1.spare_seats, e1.kids_take_seat, e1.status, e1.public_state, e1.start_time], [10, 2, false, 'draft', 'draft', '17:30']);
    eq(e1.layout.room, { w: 40, d: 25 });
    ok(/^[0-9a-f]{32}$/.test(e1.slug), 'slug');
    await expectErr(() => st.u.sstaff.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'ก', name2: 'ข' } }), 'กรุณาใส่วันงาน');
    await expectErr(() => st.u.sstaff.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'ก', name2: ' ', event_date: today } }), 'กรุณาใส่ชื่อ');
    await expectErr(() => st.u.sstaff.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'ก', name2: 'ข', event_date: today, venue_id: uuid(), copy_from_event_id: uuid() } }),
      'เลือกต้นแบบได้อย่างเดียว');
    // คัดลอกงาน st.ev พร้อมแขก
    const src = await st.u.sstaff.rpc('seat_get_event', { p_id: st.ev.id });
    const cp = await st.u.sstaff.rpc('seat_create_event', { p: { client_id: uuid(), name1: 'คัด', name2: 'ลอก', event_date: today, copy_from_event_id: st.ev.id, copy_guests: true } });
    const cb = await st.u.sstaff.rpc('seat_get_event', { p_id: cp.id });
    eq(cb.event.layout, src.event.layout);
    eq(cb.groups.map((g) => g.name).sort(), src.groups.map((g) => g.name).sort());
    eq(cb.parties.length, src.parties.filter((p) => !p.needs_review).length);
    ok(cb.parties.every((p) => p.table_id === null && p.rsvp === 'pending' && p.checked_in_at === null), 'แขกที่คัดลอกไม่มีโต๊ะ/ตอบรับ/เช็คอิน');
    const srcTokens = new Set(src.parties.map((p) => p.token));
    ok(cb.parties.every((p) => !srcTokens.has(p.token)), 'token ใหม่');
    // สถานะ
    await expectErr(() => st.u.sstaff.rpc('seat_set_event_status', { p_id: e1.id, p_status: 'closed', p_updated_at: e1.updated_at }),
      'เปลี่ยนสถานะงานจากนี้ไปเป็นสถานะนั้นไม่ได้');
    const pub = await st.u.sstaff.rpc('seat_set_event_status', { p_id: e1.id, p_status: 'published', p_updated_at: e1.updated_at });
    eq([pub.status, pub.public_state], ['published', 'ok']);
    eq((await st.u.sstaff.rpc('seat_set_event_status', { p_id: e1.id, p_status: 'published', p_updated_at: e1.updated_at })).updated_at, pub.updated_at, 'กดซ้ำ');
    await expectErr(() => st.u.sstaff.rpc('seat_set_event_status', { p_id: e1.id, p_status: 'draft', p_updated_at: e1.updated_at }), /ถูกแก้ไขจากเครื่องอื่น/);
    const cl = await st.u.sstaff.rpc('seat_set_event_status', { p_id: e1.id, p_status: 'closed', p_updated_at: pub.updated_at });
    eq(cl.public_state, 'closed');
    // เก็บถาวร: แก้ไม่ได้
    await st.u.smgr.rpc('seat_set_event_archived', { p_id: e1.id, p_archived: true });
    await expectErr(() => st.u.sstaff.rpc('seat_update_event', { p: { id: e1.id, updated_at: cl.updated_at, note: 'x' } }), 'งานนี้ถูกเก็บถาวรแล้ว — เปิดกลับก่อนแก้ไข');
    await expectErr(() => party(st.u.sstaff, e1.id, { name: 'x' }), 'งานนี้ถูกเก็บถาวรแล้ว');
    ok(!(await st.u.sstaff.rpc('seat_list_events')).some((x) => x.id === e1.id), 'เก็บถาวรไม่อยู่ในรายการปกติ');
    // รายการงาน: ใหม่สุด (วันงานล่าสุด) ก่อน + ตัวเลขสรุป
    const list = await st.u.sstaff.rpc('seat_list_events', { p_include_archived: true });
    const dates = list.map((x) => x.event_date);
    eq(dates, [...dates].sort().reverse());
    const s0 = list.find((x) => x.id === st.ev.id);
    // 12/12/2569 fix-29: + seatable_parties / assigned_seatable (ตัวหาร "จัดโต๊ะแล้ว X%" ของการ์ดงาน — 107-seat-ui-audit3)
    eq(Object.keys(s0).sort(), ['archived', 'assigned_parties', 'assigned_seatable', 'checked_in_people', 'event_date', 'id', 'name1', 'name2', 'needs_review', 'parties',
      'people_expected', 'public_state', 'seatable_parties', 'seats', 'slug', 'start_time', 'status', 'tables', 'updated_at', 'venue_name'].sort());
    eq([s0.tables, s0.seats], [3, 20]);
    await st.u.smgr.rpc('seat_save_settings', { p_settings: { default_window_days: 30, default_spare_seats: 1, kids_take_seat: true } });
  });

  test('แก้ข้อมูลงาน: กำหนดการ/ตั้งค่าหน้าแขก ตรวจค่า + ประวัติ', async (ctx, st) => {
    const e = await reloadEvent(st.u.sstaff, st.ev.id);
    eq(e.show_tablemates, true, 'fix-13: งานใหม่เปิดเพื่อนร่วมโต๊ะเป็นค่าเริ่มต้น');
    const r = await st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: e.updated_at,
      schedule: [{ time: '18:00', label: 'เปิดงาน', label_en: 'Opening' }, { time: '19:30:00', label: 'รดน้ำสังข์' }],
      rsvp_enabled: true, rsvp_deadline: '2098-12-01', show_tablemates: false, wifi_name: 'NWS', wifi_pass: '1234', guest_window_days: 7 } });
    eq(r.schedule, [{ time: '18:00', label: 'เปิดงาน', label_en: 'Opening' }, { time: '19:30', label: 'รดน้ำสังข์', label_en: null }]);
    eq([r.rsvp_enabled, r.rsvp_deadline, r.show_tablemates, r.wifi_name, r.guest_window_days], [true, '2098-12-01', false, 'NWS', 7]);
    for (const [patch, msg] of [
      [{ schedule: [{ time: '25:00', label: 'x' }] }, 'ชั่วโมง:นาที'],
      [{ schedule: Array.from({ length: 21 }, () => ({ time: '10:00', label: 'x' })) }, 'กำหนดการได้ไม่เกิน 20 แถว'],
      [{ schedule: [{ time: '10:00' }] }, 'กรุณาใส่รายการในกำหนดการแถวที่ 1'],
      [{ lookup_enabled: null }, 'เปิดให้แขกค้นชื่อไม่ถูกต้อง'],
      [{ guest_window_days: 0 }, 'จำนวนวันที่เปิดหน้าแขกหลังวันงานต้องเป็นจำนวนเต็ม 1 ถึง 365'],
      [{ map_url: 'http://x' }, 'ต้องขึ้นต้นด้วย https://'],
      [{ name1: '' }, 'กรุณาใส่ชื่อ'],
    ]) {
      await expectErr(() => st.u.sstaff.rpc('seat_update_event', { p: { id: e.id, updated_at: r.updated_at, ...patch } }), msg);
    }
    const log = await ctx.pg.one(`select detail from public.seat_logs where event_id = $1 and action = 'event_update' order by id desc limit 1`, [e.id]);
    ok(log.detail.fields.includes('schedule'), 'ประวัติบอกช่องที่แก้');
  });
}
