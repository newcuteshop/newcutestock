// ชุดทดสอบข้อความหน้าแขก (components/seating/guest/i18n.ts + i18nForms.ts ข้อความฟอร์มตอบรับที่แยกไว้ให้หน้าแรกเบา):
// ภาษาไทยเท่านั้น (บอสสั่ง 06/12/2569 "ลิ้งค์หาโต๊ะ คำต่างๆให้มีเฉพาะภาษาไทยเท่านั้น") — ทุกคีย์เป็นข้อความไทย ไม่มีคำอังกฤษ
// · t() แทนค่าถูก · วันที่ พ.ศ. · เพื่อนร่วมโต๊ะ (N) / และอีก N รายชื่อ · ไม่มีโค้ดภาษาอังกฤษเหลือในไฟล์หน้าแขก
// + ไฟล์หน้าแขกไม่มีคำต้องห้ามของเบราว์เซอร์ใน LINE (target=_blank / window.confirm / alert / prompt / capture=)
// + หน้าแขกไม่ใช้ฟอนต์น้ำหนัก 500/600/700 และไม่ import lucide-react (งบขนาดหน้า §13.1)
// (เรนเดอร์หน้าแขกจริงแล้วตรวจว่าไม่มีคำอังกฤษ = guest-render.test.mjs)
import fs from 'node:fs'
import path from 'node:path'

// คำละตินที่ยอมให้อยู่ในข้อความไทยได้ — ไม่มีแล้ว (ไวไฟ / คิวอาร์โค้ด / ไลน์ / จาวาสคริปต์ เขียนเป็นภาษาไทย)
const ALLOWED = []
const latinWords = s => {
  let v = String(s)
  for (const w of ALLOWED) v = v.split(w).join(' ')
  return v.match(/[A-Za-z]{2,}/g) ?? []
}

export default async function (t) {
  const m = await t.load('components/seating/guest/i18n.ts')
  const f = await t.load('components/seating/guest/i18nForms.ts')

  t.test('ทุกคีย์เป็นข้อความไทย ไม่ว่าง ไม่มีคำภาษาอังกฤษ (ไม่มีชุดภาษาอังกฤษอีกแล้ว)', () => {
    const all = { ...m.GUEST_DICT }
    for (const k of Object.keys(f.FORM_DICT)) {
      t.ok(!(k in m.GUEST_DICT), `${k}: คีย์ซ้ำกันระหว่าง i18n.ts กับ i18nForms.ts`)
      all[k] = f.FORM_DICT[k]
    }
    const keys = Object.keys(all)
    t.ok(keys.length >= 110, `ควรมีข้อความอย่างน้อย 110 คีย์ (ได้ ${keys.length})`)
    for (const k of keys) {
      const v = all[k]
      t.ok(typeof v === 'string' && v.trim().length > 0, `${k}: ต้องเป็นข้อความไทยตรงๆ (ไม่ใช่ {th, en}) และไม่ว่าง`)
      if (typeof v !== 'string') continue
      t.ok(/[\u0E00-\u0E7F]/.test(v) || /^\{\w+\}(: \{\w+\})?$/.test(v), `${k}: ไม่มีอักษรไทย "${v}"`)
      t.eq(latinWords(v.replace(/\{\w+\}/g, '')), [], `${k}: มีคำภาษาอังกฤษ "${v}"`)
    }
    for (const gone of ['lang_button', 'lang_aria', 'server_msg', 'sit_with']) t.ok(!(gone in all), `${gone}: ต้องเอาออกแล้ว`)
    t.eq(m.englishDate, undefined, 'ไม่มีวันที่ภาษาอังกฤษในหน้าแขกแล้ว')
  })

  t.test('t() แทนค่าตัวแปร (ภาษาไทยเท่านั้น)', () => {
    t.eq(m.t('hello', { name: 'นุ่น' }), 'สวัสดีคุณนุ่น')
    t.eq(m.t('table_here', { code: 'A3' }), 'คุณอยู่ที่โต๊ะ A3')
    t.eq(m.t('free_seats', { n: 2 }), 'โต๊ะนี้ยังว่างอีก 2 ที่')
    t.eq(m.t('hello'), 'สวัสดีคุณ{name}', 'ไม่ส่งค่า = คง {name} ไว้')
    t.eq(m.t('search_label'), 'พิมพ์ชื่อหรือชื่อเล่นของคุณ')
    t.eq(m.t('your_table'), 'โต๊ะของคุณ')
    t.eq(m.t('size_group_aria'), 'ขนาดตัวอักษร')
    t.eq(m.partyForText(1), 'สำหรับ 1 ท่าน')
    t.eq(m.partyForText(3), 'สำหรับ 3 ท่าน')
    t.eq(m.sideWord('bride'), 'ฝ่ายเจ้าสาว')
    t.eq(m.rsvpWord('yes'), 'มาแน่นอน')
    t.eq(f.tf('rsvp_deadline', { date: '20/12/2569' }), 'ตอบได้ถึง 20/12/2569')
    t.eq(f.tf('fewer', { label: 'ผู้ใหญ่' }), 'ลดจำนวนผู้ใหญ่')
    t.eq(f.tf('rsvp_saved'), 'บันทึกคำตอบแล้ว ขอบคุณค่ะ')
  })

  t.test('เพื่อนร่วมโต๊ะ (N) / และอีก N รายชื่อ — เรียงตามชื่อ ชื่อซ้ำไม่หาย จำนวนจริงจาก tablemates_total', () => {
    t.eq(m.t('tablemates_title', { n: 3 }), 'เพื่อนร่วมโต๊ะ (3)')
    t.eq(m.t('tablemates_more', { n: 2 }), 'และอีก 2 รายชื่อ', 'นับเป็นรายชื่อ (กลุ่มแขก) ไม่ใช่จำนวนคน')
    t.eq(m.t('tablemates_none'), 'ยังไม่มีแขกคนอื่นที่โต๊ะนี้')
    t.eq(m.tablematesView(['ต้น', 'กุ้ง', 'John', 'กุ้ง'], 4), { names: ['กุ้ง', 'กุ้ง', 'ต้น', 'John'].sort((a, b) => a.localeCompare(b, 'th')), total: 4, more: 0 })
    t.eq(m.tablematesView(Array.from({ length: 12 }, (_, i) => `ก${i}`), 14).more, 2)
    t.eq(m.tablematesView(Array.from({ length: 12 }, (_, i) => `ก${i}`), 14).total, 14)
    t.eq(m.tablematesView(['ก', 'ข']), { names: ['ก', 'ข'], total: 2, more: 0 }, 'ฐานข้อมูลยังไม่รัน fix-13 = นับจากรายชื่อ')
    t.eq(m.tablematesView(['ก', 'ข'], 1).total, 2, 'จำนวนน้อยกว่ารายชื่อ (ข้อมูลเพี้ยน) = ใช้จำนวนรายชื่อ')
    t.eq(m.tablematesView([], 0), { names: [], total: 0, more: 0 })
    t.eq(m.tablematesView(undefined, null), { names: [], total: 0, more: 0 })
  })

  t.test('ข้อความตามสเปก §13', () => {
    t.eq(m.t('too_many'), 'มีชื่อคล้ายกันหลายคน พิมพ์ให้ยาวขึ้นอีกนิด เช่น ชื่อจริง')
    t.eq(m.t('no_match'), 'ไม่พบชื่อนี้ ลองพิมพ์ชื่อเล่นหรือชื่อจริง หรือสอบถามที่โต๊ะลงทะเบียน')
    t.eq(m.t('lookup_off'), 'เจ้าภาพยังไม่เปิดให้ค้นหาโต๊ะ')
    t.eq(m.t('no_table'), 'ยังไม่ได้จัดโต๊ะ กรุณาติดต่อโต๊ะลงทะเบียน')
    t.eq(m.t('state_draft'), 'ผังงานนี้ยังไม่เปิดให้ดู')
    t.eq(m.t('state_closed'), 'งานนี้จบแล้ว ขอบคุณที่มาร่วมงาน')
    t.eq(m.t('state_not_found'), 'ไม่พบงานนี้ ตรวจลิงก์หรือสแกนคิวอาร์โค้ดใหม่อีกครั้ง')
    t.eq(m.t('wifi'), 'ไวไฟของงาน')
    t.eq(m.t('my_qr'), 'แสดงคิวอาร์โค้ดให้เจ้าหน้าที่')
    t.eq(m.t('party_invalid'), 'ลิงก์นี้ใช้ไม่ได้แล้ว ลองค้นหาด้วยชื่อแทน')
    t.eq(f.tf('consent_needed'), 'กรุณากดยินยอมให้เก็บเบอร์โทรก่อนส่ง')
    // 11/12/2569 แขกทั้งงานใช้ Wi-Fi เดียวกัน → บอกให้ไปถามโต๊ะลงทะเบียนแทนการกดซ้ำ
    t.eq(m.t('rate_limited'), 'ระบบค้นหามีผู้ใช้พร้อมกันมาก กรุณารอสักครู่แล้วลองใหม่ หรือสอบถามที่โต๊ะลงทะเบียน')
    t.eq(m.t('offline_cached', { time: '18:40' }), 'ข้อมูลล่าสุดเมื่อ 18:40 — สัญญาณอ่อน')
  })

  t.test('วันที่ไทยเป็น พ.ศ. dd/mm/yyyy และเวลาเป็นเวลาไทย', () => {
    t.eq(m.thaiDate('2026-12-06'), '06/12/2569')
    t.eq(m.thaiDayLong('2026-12-12'), 'วันเสาร์ที่ 12 ธ.ค. 2569')
    t.eq(m.thaiDate('xx'), '')
    t.eq(m.bkkTime('2026-12-06T11:40:00Z'), '18:40')
    t.eq(m.bkkTime(Date.UTC(2026, 11, 6, 17, 5)), '00:05')
    t.eq(m.bkkTime(null), '')
  })

  t.test('สำเนาที่อยู่หน้าแขก (paths.ts) ตรงกับ lib/seating.ts', async () => {
    const p = await t.load('components/seating/guest/paths.ts')
    const s = await t.load('lib/seating.ts')
    const slug = '0123456789abcdef0123456789abcdef'
    const tok = 'fedcba9876543210fedcba9876543210'
    t.eq(p.guestEventPath(slug), s.seatEventPath(slug))
    t.eq(p.guestPartyPath(slug, tok), s.seatPartyPath(slug, tok))
    t.eq(p.guestRsvpPath(slug), s.seatRsvpPath(slug))
    t.eq(s.parseSeatQrText(`https://x.example${p.guestPartyPath(slug, tok)}`, slug), { token: tok }, 'QR ส่วนตัวของแขกอ่านกลับได้ที่โต๊ะลงทะเบียน')
  })

  t.test('ไฟล์หน้าแขก: กติกาเบราว์เซอร์ใน LINE + งบขนาดหน้า', () => {
    const roots = ['components/seating/guest', 'app/seat']
    const files = []
    const walk = rel => {
      for (const ent of fs.readdirSync(path.join(t.repo, rel), { withFileTypes: true })) {
        const r = `${rel}/${ent.name}`
        if (ent.isDirectory()) walk(r)
        else if (/\.(tsx?|mjs)$/.test(ent.name)) files.push(r)
      }
    }
    for (const r of roots) walk(r)
    t.ok(files.length >= 15, `ควรพบไฟล์หน้าแขกอย่างน้อย 15 ไฟล์ (ได้ ${files.length})`)
    for (const file of files) {
      // ตัดคอมเมนต์ออกก่อนตรวจ (คอมเมนต์อธิบายกติกาเหล่านี้อยู่)
      const src = t.readText(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
      t.ok(!/target=["'{]_blank/.test(src), `${file}: ห้าม target=_blank`)
      t.ok(!/window\.(confirm|alert|prompt)\s*\(|[^.\w](confirm|alert|prompt)\s*\(/.test(src), `${file}: ห้าม confirm/alert/prompt`)
      t.ok(!/capture=/.test(src), `${file}: ห้าม capture=`)
      t.ok(!/from ['"]lucide-react['"]/.test(src), `${file}: ห้าม lucide-react ในหน้าแขก`)
      t.ok(!/\bfont-(medium|semibold|bold)\b/.test(src), `${file}: หน้าแขกใช้ฟอนต์แค่ 400/800 (ห้าม font-medium/semibold/bold)`)
      t.ok(!/\bconsole\.log\b/.test(src), `${file}: ห้าม console.log`)
      t.ok(!/className=\{?["'`][^"'`]*\bbtn-(primary|secondary|soft|ghost|danger)\b/.test(src), `${file}: ห้ามคลาส .btn-* (น้ำหนัก 600) ในหน้าแขก`)
      t.ok(!/from ['"]@\/lib\/format['"]|from ['"]next\/dynamic['"]/.test(src), `${file}: ห้าม lib/format / next/dynamic ในหน้าแขก (งบขนาดหน้า)`)
      // ภาษาไทยเท่านั้น: ไม่มีโค้ดเลือกภาษา/ปุ่มสลับภาษา/วันที่อังกฤษ และไม่อ่านช่อง *_en ของงาน (parse.ts ตั้งเป็น null เท่านั้น)
      t.ok(!/lang\s*===|'en'|"en"|GuestLang|englishDate|lang_button|onLang|enAllowed/.test(src), `${file}: ยังมีโค้ดภาษาอังกฤษ/ปุ่มสลับภาษา`)
      t.ok(!/\.(\w+_en|en)\b(?!\w)(?!\s*:)/.test(src.replace(/\b(name1_en|name2_en|label_en|title_en|hint_en|en): null/g, '')), `${file}: ยังอ่านช่องภาษาอังกฤษของงาน`)
      // ข้อความที่เขียนตรงในไฟล์ (JSX / title= / message= ฯลฯ) ต้องไม่มีคำอังกฤษ
      for (const mm of src.matchAll(/>([^<>{}\n"'`=;]*[A-Za-z][^<>{}\n"'`=;]*)</g)) {
        const txt = mm[1].trim()
        if (!txt || /[()]|=>|&&|\|\|/.test(txt)) continue
        t.eq(latinWords(txt), [], `${file}: ข้อความในหน้าแขกมีคำอังกฤษ "${txt}"`)
      }
      for (const mm of src.matchAll(/\s(?:title|message|placeholder|alt|aria-label|label)="([^"]*)"|\b(?:absolute|description|title):\s*'([^']*)'/g)) {
        const txt = mm[1] ?? mm[2] ?? ''
        t.eq(latinWords(txt), [], `${file}: ข้อความ "${txt}" มีคำอังกฤษ`)
      }
    }
  })

  t.test('ตัววาดผังที่หน้าแขกใช้ (LayoutSvg/ItemShape) ไม่มีข้อความอังกฤษ + มีกรอบแดงสำหรับหน้าแขก', () => {
    const svg = t.readText('components/seating/map/LayoutSvg.tsx')
    const shape = t.readText('components/seating/map/ItemShape.tsx')
    for (const [name, src] of [['LayoutSvg', svg], ['ItemShape', shape]]) {
      t.ok(!/Your table|Enter here|lang === 'en'|label_en \?\?/.test(src), `${name}: ยังมีข้อความ/โค้ดภาษาอังกฤษ`)
    }
    t.ok(/GUEST_TABLE_RED = '#DC2626'/.test(svg) && /highlightTone\?: 'brand' \| 'red'/.test(svg), 'LayoutSvg ต้องมีโทนแดงสำหรับหน้าแขก')
    t.ok(/highlightTone="red"/.test(t.readText('components/seating/guest/GuestMap.tsx')), 'แผนที่ของแขกต้องใช้กรอบแดง')
    t.ok(!/highlightTone/.test(t.readText('components/seating/guests/AssignMap.tsx')), 'หน้าจัดที่นั่ง (หลังร้าน) ต้องคงหน้าตาเดิม')
  })
}
