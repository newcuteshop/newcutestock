// ชุดทดสอบข้อความหน้าแขก (components/seating/guest/i18n.ts + i18nForms.ts ข้อความฟอร์มตอบรับที่แยกไว้ให้หน้าแรกเบา):
// ทุกคีย์มีทั้งไทยและอังกฤษ ไม่ว่าง · ตัวแปร {x} ในสองภาษาตรงกัน · t() แทนค่าถูก · วันที่อังกฤษเป็น ค.ศ.
// + ไฟล์หน้าแขกไม่มีคำต้องห้ามของเบราว์เซอร์ใน LINE (target=_blank / window.confirm / alert / prompt / capture=)
// + หน้าแขกไม่ใช้ฟอนต์น้ำหนัก 500/600/700 และไม่ import lucide-react (งบขนาดหน้า §13.1)
import fs from 'node:fs'
import path from 'node:path'

export default async function (t) {
  const m = await t.load('components/seating/guest/i18n.ts')
  const f = await t.load('components/seating/guest/i18nForms.ts')

  t.test('ทุกคีย์มีไทยและอังกฤษ ไม่ว่าง และตัวแปรตรงกัน', () => {
    const all = { ...m.GUEST_DICT }
    for (const k of Object.keys(f.FORM_DICT)) {
      t.ok(!(k in m.GUEST_DICT), `${k}: คีย์ซ้ำกันระหว่าง i18n.ts กับ i18nForms.ts`)
      all[k] = f.FORM_DICT[k]
    }
    const keys = Object.keys(all)
    t.ok(keys.length >= 110, `ควรมีข้อความอย่างน้อย 110 คีย์ (ได้ ${keys.length})`)
    for (const k of keys) {
      const e = all[k]
      t.ok(typeof e.th === 'string' && e.th.trim().length > 0, `${k}: ภาษาไทยว่าง`)
      t.ok(typeof e.en === 'string' && e.en.trim().length > 0, `${k}: ภาษาอังกฤษว่าง`)
      t.eq(m.placeholdersOf(e.th), m.placeholdersOf(e.en), `${k}: ตัวแปร {…} ในสองภาษาไม่ตรงกัน`)
      t.ok(!/[฀-๿]/.test(e.en) || k === 'lang_button', `${k}: ข้อความอังกฤษมีอักษรไทย`)
    }
  })

  t.test('t() แทนค่าตัวแปรและเลือกภาษา', () => {
    t.eq(m.t('hello', 'th', { name: 'นุ่น' }), 'สวัสดีคุณนุ่น')
    t.eq(m.t('hello', 'en', { name: 'Noon' }), 'Hello, Noon')
    t.eq(m.t('table_here', 'th', { code: 'A3' }), 'คุณอยู่ที่โต๊ะ A3')
    t.eq(m.t('free_seats', 'en', { n: 2 }), '2 seats still free at this table')
    t.eq(m.t('hello', 'th'), 'สวัสดีคุณ{name}', 'ไม่ส่งค่า = คง {name} ไว้')
    t.eq(m.t('search_label', 'th'), 'พิมพ์ชื่อหรือชื่อเล่นของคุณ')
    t.eq(m.t('search_label', 'en'), 'Type your name or nickname')
    t.eq(m.partyForText(1, 'en'), 'For 1 guest')
    t.eq(m.partyForText(3, 'th'), 'สำหรับ 3 ท่าน')
    t.eq(m.sideWord('bride', 'th'), 'ฝ่ายเจ้าสาว')
    t.eq(m.rsvpWord('yes', 'th'), 'มาแน่นอน')
    t.eq(f.tf('rsvp_deadline', 'th', { date: '20/12/2569' }), 'ตอบได้ถึง 20/12/2569')
    t.eq(f.tf('fewer', 'en', { label: 'Adults' }), 'Fewer Adults')
    t.eq(f.tf('rsvp_saved', 'th'), 'บันทึกคำตอบแล้ว ขอบคุณค่ะ')
  })

  t.test('ข้อความตามสเปก §13', () => {
    t.eq(m.t('too_many', 'th'), 'มีชื่อคล้ายกันหลายคน พิมพ์ให้ยาวขึ้นอีกนิด เช่น ชื่อจริง')
    t.eq(m.t('no_match', 'th'), 'ไม่พบชื่อนี้ ลองพิมพ์ชื่อเล่นหรือชื่อจริง หรือสอบถามที่โต๊ะลงทะเบียน')
    t.eq(m.t('lookup_off', 'th'), 'เจ้าภาพยังไม่เปิดให้ค้นหาโต๊ะ')
    t.eq(m.t('no_table', 'th'), 'ยังไม่ได้จัดโต๊ะ กรุณาติดต่อโต๊ะลงทะเบียน')
    t.eq(m.t('state_draft', 'th'), 'ผังงานนี้ยังไม่เปิดให้ดู')
    t.eq(m.t('state_closed', 'th'), 'งานนี้จบแล้ว ขอบคุณที่มาร่วมงาน')
    t.eq(m.t('state_not_found', 'th'), 'ไม่พบงานนี้ ตรวจลิงก์หรือสแกน QR ใหม่อีกครั้ง')
    t.eq(m.t('party_invalid', 'th'), 'ลิงก์นี้ใช้ไม่ได้แล้ว ลองค้นหาด้วยชื่อแทน')
    t.eq(f.tf('consent_needed', 'th'), 'กรุณากดยินยอมให้เก็บเบอร์โทรก่อนส่ง')
    t.eq(m.t('rate_limited', 'th'), 'ค้นหาบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่')
    t.eq(m.t('offline_cached', 'th', { time: '18:40' }), 'ข้อมูลล่าสุดเมื่อ 18:40 — สัญญาณอ่อน')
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

  t.test('วันที่ภาษาอังกฤษเป็น ค.ศ.', () => {
    t.eq(m.englishDate('2026-12-12'), 'Saturday 12 December 2026')
    t.eq(m.englishDate('2026-01-05', false), '5 January 2026')
    t.eq(m.englishDate('ไม่ใช่วันที่'), '')
    t.eq(m.englishDate(null), '')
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
    }
  })
}
