// ===== อ่านบัตรประชาชนในเบราว์เซอร์ (tesseract.js) =====
// ทุกอย่างทำในเครื่องของผู้ใช้: รูปและข้อความบนบัตรไม่ถูกส่งไปที่ไหน ; ไฟล์ตัวอ่านโหลดจากเว็บนี้เอง (/ocr — next.config.js คัดลอกมาตอน build)
// โหลดเฉพาะตอนอ่านครั้งแรก (~7 MB) ครั้งต่อไปใช้ที่เก็บไว้ในเครื่อง
import { parsePlaces, readIdCard, toLines, type CardRead, type Gray, type Ocr, type OcrBlocks, type Pix } from '@/lib/idCard'

const BASE = '/ocr/v7' // ต้องตรงกับ OCR_DIR ใน next.config.js
const EDGE = 2600, LIMIT_MS = 90_000, SLOW_MS = 25_000

interface OcrWorker {
  reinitialize(lang: string, oem: number): Promise<unknown>
  setParameters(p: Record<string, string>): Promise<unknown>
  recognize(img: HTMLCanvasElement, opt: object, out: { blocks: boolean; text: boolean }): Promise<{ data: { blocks: OcrBlocks[] | null } }>
  terminate(): Promise<unknown>
}
interface OcrLib { createWorker(lang: string, oem: number, opt: Record<string, unknown>): Promise<OcrWorker> }

async function pixelsOf(photo: Blob): Promise<Pix> {
  const url = URL.createObjectURL(photo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, EDGE / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('canvas')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const { width: w, height: h, data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    canvas.width = canvas.height = 0 // คืนหน่วยความจำทันที (iPhone มีเพดานรวมของ canvas)
    return { w, h, data }
  } finally {
    URL.revokeObjectURL(url)
  }
}
function toCanvas(g: Gray): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = g.w
  canvas.height = g.h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const img = ctx.createImageData(g.w, g.h)
  for (let i = 0; i < g.data.length; i++) { img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = g.data[i]; img.data[i * 4 + 3] = 255 }
  ctx.putImageData(img, 0, 0)
  return canvas
}

/** อ่านเลขบัตรและที่อยู่จากรูป ; ยกเลิกผ่าน signal ได้ ; ไม่สำเร็จ = throw Error ข้อความไทยพร้อมแสดง */
export async function readCardPhoto(photo: Blob, signal: AbortSignal): Promise<CardRead> {
  let worker: OcrWorker | null = null, over = false
  const end = () => { over = true; const w = worker; worker = null; if (w) void w.terminate().catch(() => {}) }
  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('อ่านบัตรนานเกินไป พิมพ์เอง หรือกดอ่านอีกครั้ง')), LIMIT_MS)
    signal.addEventListener('abort', () => reject(new DOMException('ยกเลิก', 'AbortError')), { once: true })
    if (signal.aborted) reject(new DOMException('ยกเลิก', 'AbortError'))
  })
  const work = async () => {
    let pix: Pix
    try { pix = await pixelsOf(photo) } catch { throw new Error('เปิดรูปนี้ไม่ได้ ลองถ่ายใหม่') }
    let lang = 'tha', places
    try {
      const url = `${BASE}/tesseract.esm.min.js`
      const [lib, list] = await Promise.all([import(/* webpackIgnore: true */ url) as Promise<{ default: OcrLib }>, import('@/lib/thaiPlaces')])
      places = parsePlaces(list.THAI_PLACES)
      // โหลดชุดภาษาให้ครบก่อนเปิดตัวอ่าน (ตัวอ่านใช้ไฟล์ที่เบราว์เซอร์เก็บไว้ต่อ): เน็ตหลุดตรงนี้ = รู้ทันที ไม่มีตัวอ่านค้างในเครื่อง
      await Promise.all(['tha', 'eng'].map(async l => {
        const res = await fetch(`${BASE}/${l}.traineddata.gz`, { signal })
        if (!res.ok) throw new Error(String(res.status))
        await res.arrayBuffer()
      }))
      // ชุดภาษาเสียระหว่างเปิด: createWorker ไม่จบเอง แจ้งทาง errorHandler ทางเดียว
      let fail: (e: unknown) => void = () => {}
      const broken = new Promise<never>((_, reject) => { fail = reject })
      broken.catch(() => {})
      const made = await Promise.race([lib.default.createWorker(lang, 1, { workerPath: `${BASE}/worker.min.js`, corePath: BASE, langPath: BASE, cachePath: BASE, workerBlobURL: false, gzip: true, errorHandler: (e: unknown) => fail(e) }), broken])
      if (over) { void made.terminate(); throw new DOMException('ยกเลิก', 'AbortError') }
      worker = made
    } catch (e) {
      if (over) throw e
      throw new Error('โหลดตัวอ่านบัตรไม่สำเร็จ เช็กอินเทอร์เน็ตแล้วกดอ่านอีกครั้ง')
    }
    const ocr: Ocr = async (g, mode) => {
      const w = worker
      if (!w) throw new DOMException('ยกเลิก', 'AbortError')
      const want = mode === 'digits' ? 'eng' : 'tha' // ตัวเลขใช้ชุดอังกฤษ: อ่านเครื่องหมาย / และเลขแม่นกว่าชุดไทย
      if (want !== lang) { await w.reinitialize(want, 1); lang = want }
      await w.setParameters({ tessedit_pageseg_mode: mode === 'block' ? '6' : mode === 'sparse' ? '11' : '7', tessedit_char_whitelist: mode === 'digits' ? '0123456789/ ' : '', preserve_interword_spaces: mode === 'digits' ? '0' : '1', user_defined_dpi: '300' })
      const canvas = toCanvas(g)
      try { return toLines((await w.recognize(canvas, {}, { blocks: true, text: false })).data.blocks) } finally { canvas.width = canvas.height = 0 }
    }
    const from = Date.now()
    try { return await readIdCard(pix, ocr, places, () => Date.now() - from > SLOW_MS) } catch (e) {
      if (over) throw e
      throw new Error('อ่านบัตรไม่สำเร็จ พิมพ์เอง หรือกดอ่านอีกครั้ง')
    }
  }
  const job = work()
  job.catch(() => {}) // ยกเลิกไปก่อนแล้ว: ผลที่ตามมาทีหลังไม่มีใครรอ
  try { return await Promise.race([job, stop]) } finally { clearTimeout(timer); end() }
}
