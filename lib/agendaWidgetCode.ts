// ===== โค้ดที่วางในแอป Scriptable บนไอโฟน (24/12/2569) =====
// ข้อความนี้อยู่ในเครื่องของแต่ละคนถาวร แก้จากระยะไกลไม่ได้ → ให้สั้นที่สุดและพังยากที่สุด: หน้าตา/การดึงงานทั้งหมดอยู่ใน public/widget/agenda.js
// ซึ่งตัวโหลดนี้มาเอาเองอย่างช้าทุก 1 ชม. (agenda.js สั่งให้เอาใหม่ในรอบถัดไปอยู่แล้ว จึงช้าสุด 2 รอบวาด) → แก้ widget แล้ว deploy ทุกเครื่องได้ของใหม่โดยไม่ต้องวางโค้ดซ้ำ (กดรันในแอป = ได้ของใหม่ทันทีเฉพาะตัวอย่างในแอป)
// - ชุดใหม่พัง/โหลดไม่ได้ = ใช้ชุดเก่าที่เคยวาดสำเร็จ (จำแยกตามขนาด widget เพราะบางขนาดอาจพังขนาดเดียว)
// - KEY = กุญแจของคนที่สร้างโค้ด (w_…) ห้าม log / ส่งต่อ ; ส่งใน Authorization เท่านั้น
// ไฟล์นี้ห้าม import ของจริง (tools/seat-tests โหลดตรง)

export const SCRIPTABLE_SCRIPT_NAME = 'ตารางงาน'
export const SCRIPTABLE_APP_STORE_URL = 'https://apps.apple.com/app/scriptable/id1405459188'
/** เปิดแอป Scriptable ที่หน้าสร้างสคริปต์ใหม่ (คู่มือ Scriptable: URL scheme "add") */
export const SCRIPTABLE_ADD_URL = 'scriptable:///add'

/** ข้อความทั้งก้อนสำหรับวางใน Scriptable ; base = ที่อยู่เว็บไม่มี / ท้าย เช่น https://newcutestock.vercel.app */
export function scriptableLoader(base: string, token: string): string {
  return `// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: calendar-alt;
// widget ตารางงาน — โค้ดนี้เหมือนกุญแจของคุณ ห้ามส่งให้ใคร และไม่ต้องแก้อะไร
const KEY = ${JSON.stringify(token)}
const BASE = ${JSON.stringify(base.replace(/\/+$/, ''))}

async function makeWidget() {
  let old = null
  let why = ''
  const tries = []
  const fm = FileManager.local()
  const file = fm.joinPath(fm.libraryDirectory(), 'newcute-agenda-code-' + (config.widgetFamily || 'app') + '.json')
  try {
    if (fm.fileExists(file)) old = JSON.parse(fm.readString(file))
  } catch (e) {}
  if (config.runsInApp || !old || !(Math.abs(Date.now() - old.at) < 3600 * 1000)) {
    try {
      const r = new Request(BASE + '/widget/agenda.js')
      r.timeoutInterval = 10
      const code = await r.loadString()
      if (r.response.statusCode === 200) tries.push({ at: Date.now(), code: code })
    } catch (e) { why = String(e) }
  }
  if (old && old.code) tries.push(old)
  for (const t of tries) {
    try {
      const made = await eval(t.code)(KEY, BASE)
      if (!made) throw new Error('empty')
      try { if (t !== old) fm.writeString(file, JSON.stringify(t)) } catch (e) {}
      return made
    } catch (e) { why = String(e) }
  }
  // ไม่มีอะไรใช้ได้เลย: บอกว่าต้องทำอะไร (ลองใหม่เองทุก 5 นาที)
  const w = new ListWidget()
  w.url = BASE + '/day#k=' + KEY
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000)
  w.addText('ตารางงาน').font = Font.boldSystemFont(15)
  w.addText('ยังโหลดไม่ได้ ตรวจอินเทอร์เน็ต แล้วเปิดแอป Scriptable กด ${SCRIPTABLE_SCRIPT_NAME} 1 ครั้ง').font = Font.systemFont(12)
  if (config.runsInApp && why) w.addText(why.slice(0, 200)).font = Font.systemFont(11)
  return w
}

const widget = await makeWidget()
Script.setWidget(widget)
if (config.runsInApp) await widget.presentMedium()
Script.complete()
`
}
