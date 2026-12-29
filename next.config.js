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

/**
 * ไฟล์ตัวอ่านบัตรประชาชน (lib/idCardBrowser.ts) → public/ocr/v7 : คัดลอกจาก node_modules ทุกครั้งที่ build จึงไม่เก็บใน git (รวม ~15 MB)
 * โหลดจากเว็บนี้เองเท่านั้น ไม่ใช้ CDN ข้างนอก ; เปลี่ยนรุ่น tesseract.js = เปลี่ยนเลขโฟลเดอร์ด้วย (เบราว์เซอร์จำไฟล์ไว้ 1 ปี)
 */
const OCR_DIR = 'ocr/v7'
function copyOcrFiles() {
  const from = p => path.join(__dirname, 'node_modules', p), to = path.join(__dirname, 'public', OCR_DIR)
  const files = [
    'tesseract.js/dist/tesseract.esm.min.js', 'tesseract.js/dist/worker.min.js',
    ...['', '-simd', '-relaxedsimd'].map(v => `tesseract.js-core/tesseract-core${v}-lstm.wasm.js`),
    'tesseract.js/dist/worker.min.js.LICENSE.txt', 'tesseract.js/LICENSE.md', // Apache-2.0: ต้องแนบสัญญาอนุญาตไปกับไฟล์
    '@tesseract.js-data/tha/4.0.0/tha.traineddata.gz', '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  ]
  fs.mkdirSync(to, { recursive: true })
  for (const f of files) {
    const dest = path.join(to, path.basename(f)), size = fs.statSync(from(f)).size
    if (!fs.existsSync(dest) || fs.statSync(dest).size !== size) fs.copyFileSync(from(f), dest)
  }
}
// build = ต้องมีครบ (ขาด = build ไม่ผ่าน ดีกว่าปล่อยปุ่มที่ใช้ไม่ได้ขึ้นเว็บ) ; ตอนรันเว็บคัดลอกไม่ได้ก็ไม่ล้ม
try { copyOcrFiles() } catch (e) { if (process.argv.includes('build')) throw e }

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { WIDGET_CODE: widgetCode() },
  async headers() {
    return [{ source: `/${OCR_DIR}/:file*`, headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] }]
  },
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
