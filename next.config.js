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
const nextConfig = {
  env: { WIDGET_CODE: widgetCode() },
  // ลิงก์ลูกค้าเช่ารถที่ส่งไปก่อนใช้ชื่อ maxevcars → พาไปชื่อใหม่ (CAR_HOST, MAIN_ORIGIN ใน lib/carsLink.ts)
  // ทำที่นี่เพราะหน้านี้มี loading.tsx: redirect() ในหน้าตอบ 200 ก่อน แอปแชตจึงไม่ตามไป ; ?preview=1 = ร้านเปิดดูตัวอย่าง อยู่ที่เดิม
  // ชั่วคราว (307) เสมอ: ถอดชื่อเว็บนี้ออกวันไหน เครื่องลูกค้าต้องไม่จำไว้
  async redirects() {
    return [{
      source: '/my-car/:token([0-9a-f]{32})', destination: 'https://maxevcars.vercel.app/:token', permanent: false,
      has: [{ type: 'host', value: 'newcutestock.vercel.app' }], missing: [{ type: 'query', key: 'preview', value: '1' }],
    }]
  },
}

module.exports = nextConfig
