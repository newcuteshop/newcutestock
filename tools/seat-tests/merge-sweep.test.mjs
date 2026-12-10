// ===== รวมโต๊ะ: ตรวจแบบสุ่มผัง (ไม่มีโต๊ะซ้อนกัน / ทับของ / หลุดกลุ่ม) — 10/12/2569 =====
// ผังสมมติทั้งหมด (ตาราง/สลับฟันปลา, หมุน 0–45°, มีทางเดินบ่าวสาว/เสา) ไม่แตะเน็ต/ฐานข้อมูล
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const M = await t.load('lib/seatingMerge.ts')
  const S = await t.load('lib/seating.ts')
  const C = await t.load('lib/seatingChairs.ts')
  const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const padR = it => it.w / 2 + C.CHAIR_GAP + C.chairRadius(it) + 0.05

  t.test('สุ่ม 600 ผัง: โต๊ะที่ต่อไม่ซ้อนโต๊ะอื่น ไม่ตั้งบนทางเดิน/เสา และทุกตัวในกลุ่มติดกัน', () => {
    let seed = 20261210
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    const pick = a => a[Math.floor(rnd() * a.length)]
    let runs = 0
    let placed = 0
    const bad = []
    for (let iter = 0; iter < 600; iter++) {
      const size = pick([1.6, 1.8, 2.1])
      const seats = size === 1.6 ? 8 : size === 1.8 ? 10 : 12
      const P = pick([2.8, 3, 3.2, 3.5, 4, 4.5])
      const rot = pick([0, 0, 0, 15, 30, 45])
      const stag = rnd() < 0.3
      const items = []
      let n = 0
      for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
        n++
        items.push({ id: id(n), type: 'table', x: 3 + c * P + (stag && r % 2 ? P / 2 : 0), y: 3 + r * (stag ? P / 2 : P), w: size, h: size, rot, shape: 'round', role: 'guest', prefix: 'C', num: n, seats })
      }
      if (rnd() < 0.4) items.push({ id: id(900), type: 'aisle', x: 3 + 2.5 * P, y: 15, w: 1.5, h: 30, rot: 0 })
      if (rnd() < 0.3) items.push({ id: id(901), type: 'pillar', x: 3 + 1.5 * P, y: 3 + 1.5 * P, w: 0.5, h: 0.5, rot: 0 })
      const tables = items.filter(i => i.type === 'table')
      let crowded = false
      for (let i = 0; i < tables.length; i++) for (let j = i + 1; j < tables.length; j++) {
        if (Math.hypot(tables[i].x - tables[j].x, tables[i].y - tables[j].y) < padR(tables[i]) + padR(tables[j]) - 0.05) crowded = true
      }
      // ผังที่โต๊ะเดิมซ้อนกันอยู่แล้ว (ไม่ใช่ผังจริง) ข้าม — แต่ยังสุ่มต่อเพื่อให้ลำดับเหมือนเดิม
      const base = pick(tables)
      const near = tables.filter(o => o !== base && Math.hypot(o.x - base.x, o.y - base.y) < P * 2.3)
      const k = 1 + Math.floor(rnd() * Math.min(5, near.length))
      const sel = near.sort(() => rnd() - 0.5).slice(0, k)
      const seq = rnd() < 0.5
      if (crowded) continue
      runs++
      const doc = { v: 1, room: { w: 40, d: 30 }, grid: 0.5, view_rot: 0, bg: null, items }
      let d = doc
      if (!seq) {
        const r = M.mergeSelected(d, [base.id, ...sel.map(o => o.id)])
        if ('error' in r) continue
        d = r.doc
      } else {
        for (const o of sel) {
          const r = M.mergeTables(d, base.id, o.id)
          if ('error' in r) break
          d = r.doc
        }
      }
      const orig = new Map(doc.items.map(i => [i.id, i]))
      for (const m of d.items) {
        const o0 = orig.get(m.id)
        if (o0.x === m.x && o0.y === m.y) continue
        placed++
        for (const o of d.items) {
          if (o.id === m.id) continue
          if (o.type === 'table') {
            const dist = Math.hypot(o.x - m.x, o.y - m.y)
            if (dist < padR(o) + padR(m) - 0.17) bad.push(`#${iter} C${m.num} ซ้อน C${o.num} (${dist.toFixed(2)})`)
          } else {
            const a = o.rot * Math.PI / 180
            const lx = Math.abs((m.x - o.x) * Math.cos(a) + (m.y - o.y) * Math.sin(a))
            const ly = Math.abs(-(m.x - o.x) * Math.sin(a) + (m.y - o.y) * Math.cos(a))
            if (lx <= o.w / 2 && ly <= o.h / 2) bad.push(`#${iter} C${m.num} ตั้งบน ${o.type}`)
          }
        }
      }
      for (const list of Array.from(S.mergeGroups(d.items).values())) {
        for (const a of list) {
          if (!list.some(b => b !== a && Math.hypot(b.x - a.x, b.y - a.y) <= padR(a) + padR(b) + 0.1)) bad.push(`#${iter} C${a.num} หลุดกลุ่ม`)
        }
      }
    }
    t.ok(runs > 300 && placed > 300, `ผังที่ตรวจ ${runs} · โต๊ะที่ย้าย ${placed}`)
    t.eq(bad.slice(0, 5), [], `ผิด ${bad.length} จุด`)
  })
}
