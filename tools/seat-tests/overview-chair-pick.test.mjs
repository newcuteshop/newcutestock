// ===== แท็บผังภาพรวมงาน: แตะเก้าอี้ว่าง = เลือกแขกนั่งเก้าอี้ตัวนั้น (10/12/2569) =====
// บอส: "โต๊ะต้องทำให้จัดแขกนั่งตามตำแหน่งได้ โดยการกดตามเก้าอี้ได้เลย" — ข้อมูลสมมติทั้งหมด ไม่แตะเน็ต/ฐานข้อมูล
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('lib/seatingChairs.ts')

  t.test('การ์ดโต๊ะ (ผังภาพรวมงาน): ช่อง "ว่าง" กดได้ = เลือกแขกนั่งที่นี่ ; ไม่ส่ง chairPick = ดูอย่างเดียวเหมือนเดิม', async () => {
    const req = createRequire(path.join(t.repo, 'package.json'))
    const React = req('react')
    const { renderToStaticMarkup } = req('react-dom/server')
    const h = React.createElement
    const { PickCard } = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const b = { id: 'tC5', type: 'table', x: 5, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', role: 'guest', seats: 4, prefix: 'C', num: 5 }
    const T = { ...b, code: 'C5', seatno: C.defaultSeatNo(b, 1) }
    const info = tableInfoOf({ room: { w: 20, d: 12 }, view_rot: 0, items: [T] }).byId.get('tC5')
    const card = o => renderToStaticMarkup(h(PickCard, {
      sel: { tableId: 'tC5', chair: null }, t: info, fill: 0, need: 0, seats: { list: [], chairs: new Map() }, item: T,
      movingIds: new Set(), current: false, locked: false, kts: true, listAll: true, addMode: true,
      onTable() {}, onAssign() {}, onChair() {}, onRemove() {}, onMove() {}, onClose() {}, ...o,
    }))
    const on = card({ chairPick: true })
    const btn = on.match(/<button[^>]*aria-label="ที่นั่ง 1 ว่าง · เลือกแขกนั่งที่นี่"[^>]*>/)
    t.ok(btn && !/disabled=""/.test(btn[0]), 'ช่องว่างกดได้')
    const off = card({})
    t.ok(/<button[^>]*disabled=""[^>]*aria-label="ที่นั่ง 1 ว่าง"/.test(off), 'ไม่ส่ง chairPick = กดไม่ได้ (แบบเดิม)')
    const locked = card({ chairPick: true, locked: true })
    t.ok(/<button[^>]*disabled=""[^>]*aria-label="ที่นั่ง 1 ว่าง · เลือกแขกนั่งที่นี่"/.test(locked), 'งานล็อก = กดไม่ได้')
    const sel = card({ chairPick: true, sel: { tableId: 'tC5', chair: Object.keys(T.seatno.labels)[0] } })
    t.ok(sel.includes('เลือกแขกนั่งที่นั่ง'), 'แตะป้ายเก้าอี้ว่าง = ปุ่ม "เลือกแขกนั่งที่นั่ง N"')
  })

  t.test('ต่อสาย: แตะเก้าอี้ว่างในผัง 3D/การ์ด → onAddChair → หน้าต่างเลือกแขก → runAssign(ids, โต๊ะ, เก้าอี้)', () => {
    const tp = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(/if \(browse && !moveP\) \{ if \(!locked && onAddChair\) \{ setFocus\(tableId\); onAddChair\(tableId, chair\) \} return \}/.test(tp), 'pickChair ในผังภาพรวมงาน = เลือกแขกนั่งเก้าอี้นั้น')
    t.ok(/const canSeat = moving\.length > 0 \|\| \(browse && !!onAddChair\)/.test(tp), 'แตะเก้าอี้ว่างจัดได้ทั้งตอนย้ายแขก และตอนดูภาพรวม')
    t.ok(/if \(seatsAt\.get\(hit\.tableId\)\?\.chairs\.has\(hit\.chair\) \|\| locked \|\| !canSeat\) \{ setSel\(hit\); return \}/.test(tp), 'เก้าอี้มีคน = ดูว่าใครนั่ง (ไม่ทับใคร)')
    t.ok(/if \(locked \|\| !canSeat \|\| shown\.some\(m => m\.key === hit\.chair\)\) focusTable/.test(tp), 'โต๊ะยังไม่มีเลข: เก้าอี้ที่ระบายว่ามีคน = ดูโต๊ะ')
    t.ok(/if \(mergeBase\) \{ void mergeWith\(hit\.tableId\); return \}/.test(tp), 'โหมดรวมโต๊ะยังมาก่อน')
    t.ok(/chairPick=\{browse && !moveP && !!onAddChair\}/.test(tp), 'การ์ดโต๊ะเปิดช่องว่างให้กด')
    const lt = t.readText('components/seating/editor/LayoutTab.tsx')
    t.ok(/onAddChair=\{\(tableId, chair\) => setAddFor\(\{ tableId, chair \}\)\}/.test(lt), 'LayoutTab: แตะเก้าอี้ = เปิดหน้าต่างพร้อมเก้าอี้')
    t.ok(/onChairPick=\{ids => \{\s+const f = addFor\s+setAddFor\(null\)\s+if \(f\?\.chair\) void runAssign\(ids, f\.tableId, f\.chair\)/.test(lt), 'เลือกแล้ว = ปิดหน้าต่าง + จัดลงเก้าอี้นั้น (มีย้อนกลับ)')
    t.ok(/chair=\{addFor\?\.chair \? \{ key: addFor\.chair, label: hasSeatNumbers\(addTable\.item\) \? seatLabel\(addTable\.item, addFor\.chair\) \?\? '' : '' \} : undefined\}/.test(lt), 'เลขที่นั่งบนหัวหน้าต่าง')
    t.ok(/onAdd=\{tableId => setAddFor\(\{ tableId \}\)\}/.test(lt), 'ปุ่ม "เพิ่มแขกเข้าโต๊ะนี้" ยังเหมือนเดิม')
  })
}
