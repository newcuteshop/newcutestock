// กติกาส่งตำแหน่ง (ฟังก์ชันล้วน ทดสอบได้ ไม่มี import)
const RETRY_MS = 20_000 // ส่งไม่สำเร็จ: เว้นเท่านี้แล้วลองใหม่

/** sentAt = ส่งสำเร็จล่าสุด ; triedAt = ลองส่งล่าสุด ; busy = กำลังส่งอยู่ (เวลาเป็นมิลลิวินาที) */
export interface SendGate { sentAt: number | null; triedAt: number | null; busy: boolean }

/** ถึงเวลาส่งตำแหน่งครั้งต่อไปหรือยัง: ครั้งแรกส่งทันที จากนั้นห่างกันอย่างน้อย everyS วินาที */
export function shouldSend(now: number, g: SendGate, everyS: number): boolean {
  if (g.busy) return false
  const since = (t: number | null) => (t === null || now < t ? Infinity : now - t) // นาฬิกาเครื่องถอยหลัง = ไม่ค้าง ส่งได้เลย
  return since(g.sentAt) >= everyS * 1000 && since(g.triedAt) >= RETRY_MS
}
