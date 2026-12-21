// ===== หน้าแก้ผัง: ที่จับย่อขยายต้องไม่ทับกลางตัวของ + แผงเลื่อนไม่ดันหน้าเว็บ — 21/12/2569 =====
// บั๊กเดิม: วงกดของที่จับ 22px เท่ากันทุกขนาด → โต๊ะที่ซูมออกจนเล็กถูกทับทั้งตัว เลือกแล้วลากย้ายกลายเป็นปรับขนาด
//   และข้อความ sr-only (absolute) ในแผงเลื่อนที่ไม่ใช่ relative ดันหน้าเว็บให้ยาว จอกระโดดตอนเลือกโต๊ะ
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const O = await t.load('components/seating/editor/ops.ts')
  const key = l => l.list.map(h => h.join(',')).sort()
  /** จุด (x,y) px จากกลางของ โดนวงกดของที่จับไหม */
  const hits = (w, h, x, y) => {
    const g = O.resizeHandles(w, h)
    return g.list.some(([hx, hy]) => Math.hypot(x - hx * w / 2, y - hy * h / 2) <= g.r)
  }

  t.test('ของเล็กบนจอ (< 44px) = ไม่มีที่จับย่อขยาย', () => {
    for (const [w, h] of [[13, 13], [30, 30], [43.9, 43.9], [40, 4], [0, 0], [NaN, NaN]]) t.eq(O.resizeHandles(w, h).list, [], `${w}x${h}`)
    t.eq(O.resizeHandles(44, 44).list.length, 8)
  })

  t.test('ทุกขนาด: กลางตัวของลากย้ายได้ (เหลืออย่างน้อย ~40% ของด้านยาว)', () => {
    for (let w = 8; w <= 400; w += 4) for (let h = 2; h <= 400; h += 6) {
      t.ok(!hits(w, h, 0, 0), `กลาง ${w}x${h}`)
      const long = Math.max(w, h) * 0.2
      const [x, y] = w >= h ? [long, 0] : [0, long]
      t.ok(!hits(w, h, x, y) && !hits(w, h, -x, -y), `ใกล้กลาง ${w}x${h}`)
    }
  })

  t.test('ของใหญ่ (≥ 88px ทั้งสองด้าน) = ที่จับครบ 8 วงกด 22px เท่าเดิม', () => {
    for (const [w, h] of [[88, 88], [120, 300], [600, 90]]) {
      const g = O.resizeHandles(w, h)
      t.eq([g.list.length, g.r], [8, 22], `${w}x${h}`)
    }
  })

  t.test('กำแพง/รั้ว (เส้นบาง) = มุม + ปลายสองด้าน ไม่มีที่จับกลางขอบยาว', () => {
    t.eq(key(O.resizeHandles(300, 4)), ['-1,-1', '-1,0', '-1,1', '1,-1', '1,0', '1,1'])
    t.eq(key(O.resizeHandles(4, 300)), ['-1,-1', '-1,1', '0,-1', '0,1', '1,-1', '1,1'])
    t.eq(O.resizeHandles(300, 4).r, 22)
  })

  t.test('แผงเลื่อนของตัวแก้ผังเป็น relative ทุกอัน (กัน sr-only ดันหน้าเว็บ)', () => {
    for (const f of ['Editor.tsx', 'Palette.tsx']) {
      const lines = t.readText(`components/seating/editor/${f}`).split('\n').filter(l => /className=.*overflow-y-auto/.test(l))
      t.ok(lines.length > 0, f)
      for (const l of lines) t.ok(/\brelative\b/.test(l), `${f}: ${l.trim().slice(0, 90)}`)
    }
  })
}
