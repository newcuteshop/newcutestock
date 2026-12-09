// ===== หน้าแก้ผัง: "ไม่ลบ (เก็บโต๊ะไว้)" ต้องไม่วนถามซ้ำ — 09/12/2569 =====
// บั๊กเดิม (จดไว้ 07/12): ฐานข้อมูลนับแขกของทุกโต๊ะที่ไม่มีในผังที่ส่ง แต่ในเครื่องคืนได้แค่โต๊ะที่ "ผังที่บันทึกไว้ในเครื่อง" มี
//   → โต๊ะที่เพิ่มจากที่อื่น (SQL / ผังสถานที่ไม่ตรงงาน / ข้อมูลค้าง) = ไม่มีอะไรให้คืน → บันทึกผังเดิมซ้ำ → ถามซ้ำไม่จบ
//   ทางออกเหลือแต่ปุ่มแดง (ลบโต๊ะ + แขกหลุดโต๊ะ)
// ตอนนี้: ในเครื่องไม่มีให้คืน → โหลดผังล่าสุดในระบบมาคืน ; ยังไม่มีจริงๆ = กล่องบอกตรงๆ (stale) ปิดได้โดยไม่ส่งซ้ำ
// ข้อมูลสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('lib/seatingChairs.ts')
  const O = await t.load('components/seating/editor/ops.ts')
  const tb = (id, code, x, seats = 4, o = {}) => ({ id, type: 'table', x, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats, code, ...o })
  const A = tb('tA', 'A1', 3), B = tb('tB', 'B1', 6), N = tb('tN', 'N1', 9)
  const room = { w: 20, d: 12 }, view_rot = 0
  const D = items => ({ room, view_rot, items })

  t.test('restoreFrom tables: คืนโต๊ะที่ผังต้นทางมีแต่ในเครื่องไม่มี (ตำแหน่งเดิมในรายการ) ; ไม่มีให้คืน = ids ว่าง + doc ตัวเดิม', () => {
    const saved = D([A, B])
    const doc = D([A]) // ลบ B ในเครื่อง
    const r = O.restoreFrom('tables', saved, doc)
    t.eq(r.ids, ['tB'])
    t.eq(r.next.items.map(i => i.id), ['tA', 'tB'])
    const none = O.restoreFrom('tables', saved, saved)
    t.eq(none.ids, [], 'ไม่ได้ลบอะไร')
    t.ok(none.next === saved, 'doc ตัวเดิม (ผู้เรียกรู้ว่าไม่มีอะไรเปลี่ยน)')
  })

  t.test('บั๊กเดิม: โต๊ะ N ถูกเพิ่มในระบบ (เวอร์ชันไม่ขยับ) → ผังในเครื่องคืนไม่ได้ แต่ผังล่าสุดในระบบคืนได้ และงานที่แก้ไว้ในเครื่องยังอยู่', () => {
    const saved = D([A, B])                       // ผังที่บันทึกไว้ในเครื่อง (ไม่รู้จัก N)
    const latest = D([A, B, N])                   // ผังจริงในระบบ
    const doc = D([{ ...A, x: 4 }, B])            // ในเครื่องเลื่อน A
    t.eq(O.restoreFrom('tables', saved, doc).ids, [], 'ในเครื่อง: ไม่มีให้คืน (เดิม = บันทึกซ้ำ ถามวน)')
    const r = O.restoreFrom('tables', latest, doc)
    t.eq(r.ids, ['tN'], 'ผังล่าสุด: คืนโต๊ะ N')
    t.eq(r.next.items.map(i => i.id), ['tA', 'tB', 'tN'])
    t.eq(r.next.items[0].x, 4, 'ที่เลื่อน A ไว้ยังอยู่')
  })

  t.test('ข้อมูลค้าง (แขกนั่งโต๊ะที่ไม่มีในผังไหนเลย) = ไม่มีให้คืนทั้งสองทาง → stale', () => {
    const latest = D([A, B])
    t.eq(O.restoreFrom('tables', latest, D([A, B])).ids, [])
  })

  t.test('restoreFrom chairs: โต๊ะที่เก้าอี้ชุดเดิมหายไป → คืนโต๊ะทั้งตัวจากผังต้นทาง', () => {
    const S = { ...B, seatno: C.defaultSeatNo(B, 1) }
    const from = D([A, S])
    const doc = D([A, { ...S, seats: 2 }]) // ลดที่นั่ง
    const r = O.restoreFrom('chairs', from, doc)
    t.eq(r.ids, ['tB'])
    t.eq(r.next.items[1].seats, 4)
    t.eq(O.restoreFrom('chairs', from, from).ids, [])
  })

  // ---------- กล่อง stale (เรนเดอร์จริง) ----------
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToPipeableStream } = req('react-dom/server')
  const h = React.createElement
  const render = el => new Promise((resolve, reject) => {
    const chunks = []
    const sink = new Writable({
      write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
      final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
    })
    const s = renderToPipeableStream(el, { onAllReady() { s.pipe(sink) }, onShellError: reject, onError(err) { reject(err) } })
    setTimeout(() => reject(new Error('render timeout')), 10000).unref()
  })
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  t.test('กล่อง: stale = บอกตรงๆ ไม่มีปุ่ม "ไม่ลบ" ; busy = ปุ่มกดไม่ได้ + "กำลังโหลดผังล่าสุด…"', async () => {
    const { default: Dlg } = await t.load('components/seating/editor/RemoveTablesDialog.tsx')
    const base = { tables: [], count: 2, onConfirm() {}, onCancel() {} }
    const s = text(await render(h(Dlg, { ...base, stale: true })))
    t.ok(s.includes('มีแขกนั่งโต๊ะที่ไม่มีในผังนี้') && s.includes('แขก 2 กลุ่ม'), 'หัวกล่อง')
    t.ok(s.includes('ยังไม่บันทึก (ปิดกล่องนี้)') && s.includes('บันทึก และให้แขกกลุ่มนี้เป็น "ยังไม่มีโต๊ะ"'), 'ปุ่มสองทาง')
    t.ok(!s.includes('ไม่ลบ (เก็บโต๊ะไว้)'), 'ไม่มีปุ่มที่วนซ้ำ')
    const c = text(await render(h(Dlg, { ...base, stale: true, kind: 'chairs' })))
    t.ok(c.includes('ที่นั่งที่แขกเลือกไว้ไม่มีในผังนี้') && c.includes('บันทึก และล้างที่นั่งที่ไม่มีแล้ว'), 'แบบเก้าอี้')
    const v = text(await render(h(Dlg, { ...base, stale: true, context: 'ผังนี้ผูกกับงาน ก & ข' })))
    t.ok(v.includes('ผังสถานที่นี้') && v.includes('ของงานนั้น'), 'หน้าผังสถานที่: บอกว่าเป็นแขกของงานที่ผูก')
    const busyHtml = await render(h(Dlg, { ...base, busy: true }))
    t.ok(text(busyHtml).includes('กำลังโหลดผังล่าสุด…') && (busyHtml.match(/disabled=""/g) || []).length === 2, 'ระหว่างโหลด กดซ้ำไม่ได้')
    t.ok(text(await render(h(Dlg, base))).includes('ไม่ลบ (เก็บโต๊ะไว้)'), 'ปกติ = เหมือนเดิม')
  })

  t.test('ต่อสายครบ (Editor): ไม่มีให้คืนในเครื่อง → โหลดผังล่าสุด ; stale ปิดกล่องโดยไม่ส่งซ้ำ ; เวอร์ชันใหม่กว่า = กล่องผังชน', () => {
    const e = t.readText('components/seating/editor/Editor.tsx')
    t.ok(/if \(ids\.length === 0\) \{ void keepFromLatest\('chairs'\); return \}/.test(e) && /if \(ids\.length === 0\) \{ void keepFromLatest\('tables'\); return \}/.test(e), 'ไม่มีให้คืน = ไปผังล่าสุด')
    t.ok(/if \(removeInfo\.stale\) \{ setDialog\(null\); return \}/.test(e), 'stale = ปิดกล่อง ไม่ resume')
    const k = e.slice(e.indexOf('async function keepFromLatest'), e.indexOf('function downloadJson'))
    t.ok(/String\(r\.rev\) !== String\(auto\.rev\(\)\)\) \{ setRemoveInfo\(null\); setDialog\('conflict'\)/.test(k), 'เวอร์ชันต่าง = ผังชน')
    t.ok(/restoreFrom\(kind, r\.doc, doc\)/.test(k) && /auto\.adopt\(r\.doc, r\.rev\)/.test(k), 'คืนจากผังล่าสุด + ใช้ผังล่าสุดเป็นฐาน')
    t.ok(/stale: true/.test(k) && !/auto\.resume\(\)/.test(k), 'ไม่มีให้คืนจริงๆ = stale ไม่บันทึกซ้ำ')
    t.ok(/if \(removeBusy\) return/.test(e), 'ระหว่างโหลด กดซ้ำไม่ได้')
  })
}
