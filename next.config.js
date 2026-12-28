const fs = require('node:fs')
const path = require('node:path')

/**
 * ลายเซ็นของโค้ด widget ไอโฟน (public/widget/agenda.js) ชุดที่ build นี้ปล่อยออกไป → lib/agendaServer.ts ส่งไปกับรายการงาน
 * สูตรต้องตรงกับ sign() ใน public/widget/agenda.js (มีชุดทดสอบเทียบ) ; อ่านไฟล์ไม่ได้ = ว่าง → widget มาโหลดโค้ดใหม่ทุก ~15 นาทีแบบเดิม
 */
function widgetCode() {
  try {
    const s = fs.readFileSync(path.join(__dirname, 'public/widget/agenda.js'), 'utf8')
    let h = 5381
    for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0
    return `${(h >>> 0).toString(36)}-${s.length}`
  } catch {
    return ''
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = { env: { WIDGET_CODE: widgetCode() } }

module.exports = nextConfig
