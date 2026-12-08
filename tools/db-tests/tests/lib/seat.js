// ตัวช่วยร่วมของไฟล์ทดสอบผังงานแต่ง (seat_*) — ผู้ใช้ทุกแบบ + งาน/ผัง/แขกตั้งต้น (ผ่าน RPC จริงทั้งหมด)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uuid, REPO } from '../../run.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const SEED_VENUE_ID = '0c6f1d2e-5a7b-4c3d-9e8f-a1b2c3d4e5f6';

// ชนิดของในผังตามรายการในสเปก §4.10 (42 ชนิด — ข้อความสเปกเขียน 45 แต่รายการจริงมี 42) (ต้องตรงกับ seat_item_types() และ lib/seatingItems.ts)
export const ITEM_TYPES = [
  'table',
  'stage', 'aisle', 'arch', 'dance-floor', 'backdrop', 'photo-booth', 'monk-seats', 'water-pouring',
  'led-screen', 'speaker', 'dj',
  'buffet', 'food-station', 'bar', 'dessert', 'refill', 'dish-return', 'cake',
  'registration', 'gift', 'souvenir', 'guestbook', 'sign',
  'entrance', 'exit', 'emergency-exit', 'restroom', 'parking', 'kitchen', 'cashier', 'smoking', 'playground',
  'building', 'wall', 'pillar', 'door', 'tree', 'plant', 'water',
  'zone', 'label',
  // fix-16 (08/12/2569): +50 ชนิดต่อท้าย (ที่ดิน/อาคาร/ร้านอาหาร/งานแต่ง/บริการแขก)
  'road', 'garden-path', 'lawn', 'flower-bed', 'fence', 'gate', 'fountain', 'bench', 'umbrella', 'tent', 'pavilion', 'bridge',
  'lamp-post', 'string-lights', 'palm',
  'window', 'stairs', 'ramp', 'elevator', 'canopy', 'partition', 'room', 'storeroom',
  'counter', 'hand-sink', 'fridge', 'water-station', 'ice-bucket', 'trash', 'staff-point', 'grill', 'service-station', 'high-chair', 'coffee',
  'money-gate', 'altar', 'elders-seat', 'bride-room', 'prewedding', 'podium', 'band', 'champagne', 'wedding-car', 'bouquet-toss',
  'first-aid', 'nursing-room', 'charging', 'security', 'generator', 'cooling-fan',
];
/** 42 ชนิดแรก (fix-12) */
export const ITEM_TYPES_FIX12 = ITEM_TYPES.slice(0, 42);
/** ชนิดที่ค่าเริ่มต้นไม่แสดงให้แขก: fix-12 (3) + fix-16 (9) */
export const HIDDEN_TYPES = ['speaker', 'kitchen', 'cashier',
  'storeroom', 'fridge', 'ice-bucket', 'trash', 'staff-point', 'service-station', 'bride-room', 'generator', 'cooling-fan'];

// ฟังก์ชันของหน้าจอ 32 ตัว (สเปก §7) / หน้าแขก 5 ตัว (§8.1)
export const STAFF_FNS = [
  'seat_get_settings', 'seat_save_settings', 'seat_badges', 'seat_list_venues', 'seat_get_venue', 'seat_save_venue',
  'seat_set_venue_archived', 'seat_delete_venue', 'seat_list_events', 'seat_get_event', 'seat_event_changes',
  'seat_create_event', 'seat_update_event', 'seat_set_event_status', 'seat_set_event_archived', 'seat_delete_event',
  'seat_rotate_event_slug', 'seat_purge_event_personal', 'seat_save_layout', 'seat_apply_venue',
  'seat_save_venue_from_event', 'seat_save_group', 'seat_delete_group', 'seat_save_party', 'seat_delete_parties',
  'seat_bulk_update_parties', 'seat_import_parties', 'seat_assign', 'seat_checkin', 'seat_undo_checkin', 'seat_walkin',
  'seat_rotate_party_token',
];
export const PUB_FNS = ['seat_pub_event', 'seat_pub_search', 'seat_pub_party', 'seat_pub_rsvp', 'seat_pub_rsvp_open'];
export const TABLES = ['seat_settings', 'seat_venues', 'seat_events', 'seat_groups', 'seat_parties', 'seat_logs', 'seat_imports'];

export function normVectors() {
  return JSON.parse(readFileSync(path.join(HERE, 'seat-norm-vectors.json'), 'utf8'));
}

// ผังตั้งต้นตามที่ฝังไว้ในไฟล์ SQL (ระหว่าง $seed$ … $seed$) — ใช้เทียบว่าที่เก็บในฐานข้อมูลไม่ถูกแก้ระหว่างตรวจ
export function seedLayoutFromSql() {
  const sql = readFileSync(path.join(process.env.SQL_DIR ? path.resolve(process.env.SQL_DIR) : REPO, 'supabase-fix-12-seating.sql'), 'utf8');
  const a = sql.indexOf('$seed$');
  const b = sql.indexOf('$seed$', a + 6);
  return JSON.parse(sql.slice(a + 6, b));
}

export { REPO };

// วันที่ 'YYYY-MM-DD' ± n วัน (คำนวณแบบปฏิทิน ไม่มีเรื่องเขตเวลา)
export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export async function bkkToday(ctx) {
  const r = await ctx.pg.one(`select public.pos_bkk_today()::text as d`);
  return r.d;
}

// ผู้ใช้ 7 แบบของตารางสิทธิ์
export async function makeUsers(ctx) {
  return {
    none: await ctx.makeUser({ name: 'ไม่มีสิทธิ์', perms: {} }),
    newcute: await ctx.makeUser({ name: 'พนักงานนิวคิวท์',
      perms: { products: true, stock: true, sales: true, labels: true, reports: true, users: false } }),
    rental: await ctx.makeUser({ name: 'พนักงานร้านเช่า', perms: { rental: true, rental_manage: true } }),
    wedding: await ctx.makeUser({ name: 'พนักงานบีออนคลาวด์', perms: { wedding: true, wedding_manage: true } }),
    sstaff: await ctx.makeUser({ name: 'พนักงานผังงาน', perms: { seating: true } }),
    smgr: await ctx.makeUser({ name: 'ผู้จัดการผังงาน', perms: { seating_manage: true } }),
    admin: await ctx.makeUser({ name: 'แอดมิน', role: 'admin', perms: {} }),
  };
}

// รายการในผัง
export function table(over = {}) {
  return { id: uuid(), type: 'table', x: 5, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', role: 'guest', seats: 8, ...over };
}
export function item(type, over = {}) {
  return { id: uuid(), type, x: 10, y: 10, w: 2, h: 1, rot: 0, ...over };
}
export function layout(items, over = {}) {
  return { v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null, items, ...over };
}

// งานทดสอบ: ห้อง 30×20 + โต๊ะ A1 (8), A2 (10), โต๊ะบ่าวสาว (2) + ทางเข้า/เวที/ครัว(ซ่อน)/ป้ายซ่อน/ลำโพงที่ตั้งให้แสดง
export async function seedEvent(user, over = {}, { publish = true } = {}) {
  const ev = await user.rpc('seat_create_event', {
    p: { client_id: uuid(), name1: 'ปลา', name2: 'ต้น', event_date: over.event_date ?? '2099-01-01', room_w: 30, room_d: 20,
      ...over },
  });
  const t = {
    a1: table({ prefix: 'A', num: 1, seats: 8, x: 5, y: 5 }),
    a2: table({ prefix: 'A', num: 2, seats: 10, x: 9, y: 5 }),
    head: table({ name: 'โต๊ะบ่าวสาว', name_en: 'Couple table', role: 'head', shape: 'rect', w: 2.4, h: 0.9, seats: 2, x: 15, y: 15 }),
  };
  const hidden = {
    kitchen: item('kitchen', { label: 'ครัวลับ', x: 25, y: 3 }),
    note: item('label', { label: 'ป้ายภายในเท่านั้น', pub: false, x: 20, y: 18 }),
  };
  const shown = {
    entrance: item('entrance', { main: true, label: 'ทางเข้า', x: 15, y: 0.5 }),
    stage: item('stage', { label: 'เวที', x: 15, y: 19, w: 6, h: 3 }),
    speaker: item('speaker', { pub: true, x: 12, y: 19, w: 0.6, h: 0.6 }),
  };
  const doc = layout([t.a1, t.a2, t.head, hidden.kitchen, hidden.note, shown.entrance, shown.stage, shown.speaker],
    { bg: { path: 'bg/plan-1.png', x: 0, y: 0, w: 30, h: 20, opacity: 0.5, locked: true } });
  const saved = await user.rpc('seat_save_layout', { p_id: ev.id, p_layout: doc, p_rev: ev.layout_rev });
  let event = (await user.rpc('seat_get_event', { p_id: ev.id })).event;
  if (publish) {
    event = await user.rpc('seat_set_event_status', { p_id: ev.id, p_status: 'published', p_updated_at: event.updated_at });
  }
  return { event, t, hidden, shown, rev: saved.rev };
}

// เพิ่มแขก 1 รายการ
export async function party(user, eventId, over = {}) {
  return user.rpc('seat_save_party', { p: { event_id: eventId, client_id: uuid(), name: 'แขกทดสอบ', ...over } });
}

export async function reloadEvent(user, id) {
  return (await user.rpc('seat_get_event', { p_id: id })).event;
}

// uuid[] สำหรับส่งเป็นพารามิเตอร์ (array ของ JS ถูกส่งเป็น jsonb — ต้องแปลงเป็นข้อความ '{…}' เอง)
export function uuids(arr) {
  return '{' + arr.join(',') + '}';
}

// บันทึกซองช่วยงาน (fix-12 ข้อ 14.5) — แยกจาก STAFF_FNS/TABLES (91 ตรวจ 32 ตัวพอดี / 90 ให้พนักงานอ่านตาราง TABLES ได้ทุกตาราง)
export const ENV_FNS = ['seat_env_get', 'seat_env_record', 'seat_env_update', 'seat_env_set_void', 'seat_env_save_settings',
  'seat_env_save_count', 'seat_env_history'];
export const ENV_TABLES = ['seat_env_books', 'seat_envelopes', 'seat_env_counts', 'seat_env_logs'];
