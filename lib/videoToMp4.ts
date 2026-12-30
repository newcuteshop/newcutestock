// ===== ย่อวิดีโอที่เลือกจากเครื่องให้ไม่เกิน 1080p ในเบราว์เซอร์ก่อนส่ง (โหลดเมื่อใช้เท่านั้น: import('@/lib/videoToMp4')) =====
// คลิปจากกล้อง iPhone 1 นาทีใหญ่ราว 65-130 MB เกินเพดานที่เก็บ ; ตัดเสียงและพิกัดในไฟล์ออกด้วย
import { BlobSource, BufferTarget, Conversion, Input, MP4, Mp4OutputFormat, Output, QTFF, Quality, WEBM, type ConversionVideoOptions } from 'mediabunny'

export type ShrinkFail = 'unreadable' | 'no-video' | 'too-long' | 'undecodable' | 'no-encoder' | 'stalled'
export class ShrinkError extends Error {
  readonly why: ShrinkFail
  constructor(why: ShrinkFail) { super(why); this.name = 'ShrinkError'; this.why = why }
}
export interface ShrinkOptions { bits: number; maxSec: number; maxBytes: number; onProgress(ratio: number): void; signal: AbortSignal }
const LONG_SIDE = 1920
const STALL_MS = 45_000 // ตัวเข้ารหัสของบางเครื่องค้างเงียบๆ โดยไม่แจ้งข้อผิดพลาด

export async function videoToMp4(file: Blob, { bits, maxSec, maxBytes, onProgress, signal }: ShrinkOptions): Promise<{ blob: Blob; sec: number }> {
  signal.throwIfAborted()
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM] })
  let conversion: Conversion | undefined, timer: ReturnType<typeof setInterval> | undefined, onAbort: (() => void) | undefined
  try {
    if (!(await input.canRead())) throw new ShrinkError('unreadable')
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new ShrinkError('no-video')
    const w = await track.getDisplayWidth(), h = await track.getDisplayHeight()
    const sec = (await track.getDurationFromMetadata()) || (await track.computeDuration())
    if (sec > maxSec) throw new ShrinkError('too-long')
    const scale = Math.min(1, LONG_SIDE / Math.max(w, h))

    // H.264 ขนาดพอดีอยู่แล้ว = คัดลอกภาพเดิม ไม่ลดคุณภาพ ; นอกนั้นเข้ารหัสใหม่
    let video: ConversionVideoOptions = {}
    const small = async () => ((await track.computePacketStats()).averageBitrate * sec) / 8 < maxBytes * 0.95
    if (!((await track.getCodec()) === 'avc' && scale === 1 && (await small()))) {
      const fps = (await track.computeFrameRateMetrics()).bestGuessFrameRate
      const px = (w * scale * h * scale) / (1920 * 1080)
      // คลิปยาวกว่าเพดานของปุ่มถ่าย: ลดบิตเรตให้พอดีขนาดไฟล์
      const rate = Math.min(bits * Math.min(1, px), (maxBytes * 8 * 0.85) / Math.max(1, sec))
      video = {
        codec: 'avc', quality: new Quality({ bitrate: Math.max(1_000_000, Math.round(rate)) }),
        ...(w >= h ? { width: Math.round(w * scale) } : { height: Math.round(h * scale) }), // ด้านเดียว อีกด้านตามสัดส่วน
        ...(fps > 31 ? { frameRate: 30 } : {}),
        ...((await track.hasHighDynamicRange()) ? { crop: { left: 0, top: 0, width: w, height: h } } : {}), // HDR ของ iPhone → สีปกติ
      }
    }
    const target = new BufferTarget()
    conversion = await Conversion.init({ input, output: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }), tracks: 'primary', video, audio: { discard: true }, tags: {}, showWarnings: false })
    if (!conversion.isValid) throw new ShrinkError(conversion.discardedTracks.some(d => d.reason === 'no_encodable_target_codec') ? 'no-encoder' : 'undecodable')

    let last = Date.now()
    conversion.onProgress = p => { last = Date.now(); onProgress(p) }
    const cut = new Promise<never>((_, reject) => {
      onAbort = () => reject(new DOMException('cancelled', 'AbortError'))
      signal.addEventListener('abort', onAbort, { once: true })
      if (signal.aborted) onAbort()
      timer = setInterval(() => {
        if (document.hidden) last = Date.now()
        else if (Date.now() - last > STALL_MS) reject(new ShrinkError('stalled'))
      }, 1000)
    })
    const run = conversion.execute()
    run.catch(() => {}) // แพ้การแข่งไปแล้ว: ข้อผิดพลาดจากการยกเลิกเป็นเรื่องปกติ
    await Promise.race([run, cut])
    if (!target.buffer) throw new ShrinkError('undecodable')
    return { blob: new Blob([target.buffer], { type: 'video/mp4' }), sec }
  } finally {
    clearInterval(timer)
    if (onAbort) signal.removeEventListener('abort', onAbort)
    if (conversion && conversion.state !== 'done' && conversion.state !== 'canceled') void conversion.cancel().catch(() => {})
    input.dispose()
  }
}
