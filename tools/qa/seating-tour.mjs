// =========================================================================
// tools/qa/seating-tour.mjs — เดินทุกหน้าของร้านผังงานแต่ง ผ่าน qa-shell
//   หน้าทีมงาน (ผู้ใช้ smgr) ที่ 1440×900 และ 375×812 (+ 1024×1366 iPad แนวตั้ง สำหรับหน้าแก้ผัง)
//   หน้าแขก /seat/** ในแท็บที่ไม่ได้เข้าสู่ระบบ (มือถือ + จอใหญ่)
//   ถ่ายภาพเต็มหน้า + ตรวจ (ล้นจอแนวนอน, ตัวอักษรไทยถูกตัด, สีของร้านอื่น, ปุ่มเล็ก, console error, HTTP ≥ 400, error ฝั่ง mock)
//
//   node qa-shell.mjs --app <repo>:3485 --out <out>     (อีกหน้าต่าง)
//   node seating-tour.mjs [--only คำ] [--prefix seat]   → <out>/<prefix>-<d|m|t>-<ชื่อ>.png + <out>/<prefix>-report.json
// =========================================================================
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const CTL = `http://127.0.0.1:${opt('--ctl', 3499)}`;
const ONLY = opt('--only', '');
const PREFIX = opt('--prefix', 'seat');

export async function q(cmd) {
  const r = await fetch(CTL, { method: 'POST', body: JSON.stringify(cmd) });
  const j = await r.json();
  if (!j.ok) throw new Error(`${cmd.op}: ${j.error}`);
  return j.out;
}

const seed = await q({ op: 'seed' });
const S = seed.seating;
const ev = `/seating/events/${S.eventId}`;
const STAFF = [
  ['events', '/seating'], ['events-new', '/seating/events/new'],
  ['layout', `${ev}?tab=layout`], ['guests', `${ev}?tab=guests`], ['onsite', `${ev}?tab=onsite`], ['print', `${ev}?tab=print`], ['summary', `${ev}?tab=summary`],
  ['past-summary', `/seating/events/${S.pastId}?tab=summary`], ['event-404', '/seating/events/00000000-0000-4000-8000-000000000000'],
  ['venues', '/seating/venues'], ['venue-seed', `/seating/venues/${S.venueId}`], ['settings', '/seating/settings'],
].filter(([n]) => !ONLY || n.includes(ONLY));
const PUBLIC = [
  ['pub-root', '/seat'], ['pub-event', `/seat/${S.slug}`], ['pub-personal', `/seat/${S.slug}/p/${S.tokens.nun1}`],
  ['pub-table', `/seat/${S.slug}/t/${S.tableA1.id}`], ['pub-rsvp', `/seat/${S.slug}/rsvp`], ['pub-closed', `/seat/${S.pastSlug}`],
  ['pub-notfound', `/seat/${'0'.repeat(32)}`], ['pub-bad', '/seat/abc'],
].filter(([n]) => !ONLY || n.includes(ONLY));

const report = [];
async function visit(view, name, url, { settle = 1200 } = {}) {
  await q({ op: 'issues', clear: true });
  await q({ op: 'mockErrors', clear: true });
  const href = await q({ op: 'goto', url });
  await q({ op: 'eval', js: `new Promise((r) => setTimeout(r, ${settle}))` });
  const shot = await q({ op: 'shot', name: `${PREFIX}-${view}-${name}` });
  const chk = await q({ op: 'check' });
  const issues = await q({ op: 'issues', clear: true });
  const mockErr = await q({ op: 'mockErrors', clear: true });
  const row = {
    view, name, url, landed: href.replace(/^https?:\/\/[^/]+/, ''), shop: chk.shop, file: shot.file, foreignPixels: shot.foreignPixels,
    overflowX: chk.overflowX, wide: chk.wide, clipped: chk.clipped, foreignColors: chk.foreignColors, smallTargets: chk.smallTargets,
    issues: issues.map((i) => `${i.kind}: ${i.text}`), mockErrors: mockErr.map((e) => `${e.status} ${e.method} ${e.path.slice(0, 120)} ${e.code}: ${e.message}`),
  };
  report.push(row);
  const flags = [row.overflowX > 0 && `ล้น ${row.overflowX}px`, row.wide.length && `กว้างเกิน ${row.wide.length}`, row.clipped.length && `ตัดตัวอักษร ${row.clipped.length}`,
    row.foreignColors.length && `สีร้านอื่น ${row.foreignColors.length}`, Object.keys(row.foreignPixels).length && 'พิกเซลสีร้านอื่น', row.issues.length && `console/http ${row.issues.length}`,
    row.mockErrors.length && `mock ${row.mockErrors.length}`, row.smallTargets.length && `ปุ่มเล็ก ${row.smallTargets.length}`, row.shop !== 'seating' && `shop=${row.shop}`].filter(Boolean);
  console.log(`${view} ${name.padEnd(16)} ${row.landed.slice(0, 60).padEnd(60)} ${flags.join(', ') || 'ok'}`);
}

const VIEWS = [{ name: 'd', w: 1440, h: 900, mobile: false }, { name: 'm', w: 375, h: 812, mobile: true }];
for (const v of VIEWS) {
  await q({ op: 'page', name: `seat-${v.name}`, w: v.w, h: v.h, mobile: v.mobile, user: 'smgr' });
  for (const [name, url] of STAFF) await visit(v.name, name, url);
}
// iPad แนวตั้ง: หน้าแก้ผัง
if (!ONLY || 'layout venue-seed'.includes(ONLY)) {
  await q({ op: 'page', name: 'seat-t', w: 1024, h: 1366, mobile: true, user: 'smgr' });
  await visit('t', 'layout', `${ev}?tab=layout`);
  await visit('t', 'venue-seed', `/seating/venues/${S.venueId}`);
}
// หน้าแขก: ไม่ได้เข้าสู่ระบบ
for (const v of VIEWS) {
  await q({ op: 'anon', name: `seat-anon-${v.name}`, w: v.w, h: v.h, mobile: v.mobile });
  for (const [name, url] of PUBLIC) await visit(v.name, name, url);
}
const out = path.join(path.dirname((await q({ op: 'shot', name: `${PREFIX}-last` })).file), `${PREFIX}-report.json`);
writeFileSync(out, JSON.stringify(report, null, 1));
console.log('รายงาน:', out);
