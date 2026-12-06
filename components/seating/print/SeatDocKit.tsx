// ===== ร้านผังงานแต่ง: ชิ้นส่วนร่วมของเอกสารพิมพ์ (โปสเตอร์ QR / ป้ายโต๊ะ / บอร์ดรายชื่อ / รายชื่อโต๊ะลงทะเบียน / ใบสรุปต่อโต๊ะ / การ์ดชื่อ / แปลน) =====
// แบบเดียวกับ docKit ของร้าน b.oncloud แต่เขียนแยก (WedDocFrame ผูกธีมทองแชมเปญ) — กล่องนอกสุดใส่ data-shop="seating" เสมอ
//   → ป็อปอัปพิมพ์ (#print-root ต่อท้าย body) และรูป PNG ได้สีไม้สักกับทองเหลืองถูกต้อง
// หน่วย: ขนาดทุกอย่าง = calc(var(--sdoc-u) * N) โดย N = มิลลิเมตรบนกระดาษ A4 ; A3 ใช้ --sdoc-u = 1.4142mm (ขยายทั้งหน้าเท่ากัน)
//   กล่องกว้างเท่าพื้นที่พิมพ์จริง (กระดาษ − ขอบ 10 มม. ×2) — หน้าจอแสดงขนาดเดียวกันแล้วย่อด้วย ScaledPreview
// ขาว-ดำเป็นหลัก (เครื่องพิมพ์ทั่วไป) สีของร้านใช้เฉพาะเส้น/หัวข้อ · ไม่มีเงา ไม่มีไล่สี
import { forwardRef, type CSSProperties, type ReactNode } from 'react'

export type PaperSize = 'A4' | 'A3'
export type Orientation = 'portrait' | 'landscape'

const PAPER_MM: Record<PaperSize, { w: number; h: number }> = { A4: { w: 210, h: 297 }, A3: { w: 297, h: 420 } }
export const PAGE_MARGIN_MM = 10
const MM_PX = 96 / 25.4

/** ขนาดกระดาษ (มม.) ตามแนว */
export function paperMm(paper: PaperSize, o: Orientation): { w: number; h: number } {
  const p = PAPER_MM[paper]
  return o === 'portrait' ? p : { w: p.h, h: p.w }
}
/** ความกว้างพื้นที่พิมพ์ (มม.) */
export function printWidthMm(paper: PaperSize, o: Orientation, margin = PAGE_MARGIN_MM): number {
  return paperMm(paper, o).w - margin * 2
}
/** ความกว้างกล่องเอกสารบนจอ (px) — ใช้กับ ScaledPreview docWidth */
export function frameWidthPx(paper: PaperSize, o: Orientation, margin = PAGE_MARGIN_MM): number {
  return Math.round(printWidthMm(paper, o, margin) * MM_PX)
}
/** หน่วย --sdoc-u (มม.) — A3 ขยาย √2 เท่าของ A4 */
export function unitMm(paper: PaperSize): number {
  return paper === 'A3' ? 1.4142 : 1
}
/** ขนาด N มิลลิเมตร (บน A4) ในหน่วยของเอกสาร */
export const u = (n: number): string => `calc(var(--sdoc-u) * ${n})`

const DOC_CSS = `
.sdoc { box-sizing: border-box; background: #FFFFFF; color: #111111; font-family: inherit; font-size: calc(var(--sdoc-u) * 3.6); line-height: 1.4; text-align: left; overflow-wrap: anywhere; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sdoc *, .sdoc *::before, .sdoc *::after { box-sizing: border-box; }
.sdoc p, .sdoc h1, .sdoc h2, .sdoc h3, .sdoc ul, .sdoc ol { margin: 0; padding: 0; }
.sdoc ul, .sdoc ol { list-style: none; }
.sdoc-keep { break-inside: avoid; page-break-inside: avoid; }
.sdoc-sheet { position: relative; overflow: hidden; break-after: page; page-break-after: always; }
.sdoc-sheet:last-child { break-after: auto; page-break-after: auto; }
@media screen { .sdoc-sheet + .sdoc-sheet { margin-top: 6mm; outline: 1px dashed #BBBBBB; } }
.sdoc-head { display: flex; align-items: flex-end; justify-content: space-between; gap: calc(var(--sdoc-u) * 4); padding-bottom: calc(var(--sdoc-u) * 2); margin-bottom: calc(var(--sdoc-u) * 3); border-bottom: calc(var(--sdoc-u) * 0.6) solid rgb(var(--c-brand-500)); }
.sdoc-title { font-size: calc(var(--sdoc-u) * 6); font-weight: 800; line-height: 1.2; color: rgb(var(--c-brand-800)); }
.sdoc-sub { font-size: calc(var(--sdoc-u) * 3.4); color: #333333; }
.sdoc-meta { font-size: calc(var(--sdoc-u) * 2.8); color: #444444; text-align: right; flex: none; }
.sdoc-h2 { font-size: calc(var(--sdoc-u) * 4.4); font-weight: 700; color: rgb(var(--c-brand-800)); margin: calc(var(--sdoc-u) * 3) 0 calc(var(--sdoc-u) * 1.5); }
.sdoc-small { font-size: calc(var(--sdoc-u) * 2.8); color: #444444; }
.sdoc-table { width: 100%; border-collapse: collapse; font-size: calc(var(--sdoc-u) * 3); }
.sdoc-table th { text-align: left; font-weight: 700; padding: calc(var(--sdoc-u) * 1.2) calc(var(--sdoc-u) * 1.4); border-bottom: calc(var(--sdoc-u) * 0.4) solid #222222; background: #F2F2F2; }
.sdoc-table td { padding: calc(var(--sdoc-u) * 1.2) calc(var(--sdoc-u) * 1.4); border-bottom: calc(var(--sdoc-u) * 0.2) solid #BBBBBB; vertical-align: top; }
.sdoc-table tr { break-inside: avoid; page-break-inside: avoid; }
.sdoc-table .c { text-align: center; white-space: nowrap; }
.sdoc-table .nw { white-space: nowrap; }
.sdoc-box { width: calc(var(--sdoc-u) * 4.2); height: calc(var(--sdoc-u) * 4.2); border: calc(var(--sdoc-u) * 0.35) solid #222222; display: inline-block; }
.sdoc-blank { display: inline-block; min-width: calc(var(--sdoc-u) * 12); border-bottom: calc(var(--sdoc-u) * 0.25) dotted #555555; }
.sdoc-chips { display: flex; flex-wrap: wrap; gap: calc(var(--sdoc-u) * 1) calc(var(--sdoc-u) * 2); }
.sdoc-chip { border: calc(var(--sdoc-u) * 0.25) solid #555555; border-radius: calc(var(--sdoc-u) * 1); padding: 0 calc(var(--sdoc-u) * 1.4); font-size: calc(var(--sdoc-u) * 2.8); }
`

/** สไตล์กระดาษตอนพิมพ์ — วางในกล่อง PrintPortal (ประกาศทีหลังจึงชนะขอบ 4 มม. ของใบเสร็จใน globals.css) */
export function SeatPageStyle({ paper, orientation, margin = PAGE_MARGIN_MM }: { paper: PaperSize; orientation: Orientation; margin?: number }) {
  return <style dangerouslySetInnerHTML={{ __html: `@page { size: ${paper} ${orientation}; margin: ${margin}mm; }` }} />
}

/** กล่องนอกสุดของเอกสาร (ธีมร้าน + สไตล์ + หน่วย) — ref = กล่องที่ส่งให้ renderNodeToPng */
export const SeatDocFrame = forwardRef<HTMLDivElement, {
  paper: PaperSize
  orientation: Orientation
  margin?: number
  label: string
  style?: CSSProperties
  children: ReactNode
}>(function SeatDocFrame({ paper, orientation, margin = PAGE_MARGIN_MM, label, style, children }, ref) {
  const vars = { '--sdoc-u': `${unitMm(paper)}mm`, width: `${printWidthMm(paper, orientation, margin)}mm`, ...style } as CSSProperties
  return (
    <div ref={ref} data-shop="seating" className="sdoc" style={vars} role="document" aria-label={label}>
      <style dangerouslySetInnerHTML={{ __html: DOC_CSS }} />
      {children}
    </div>
  )
})

/** หัวเอกสาร: ชื่อเอกสาร + ชื่อบ่าวสาว/วันงาน + เวลาพิมพ์ */
export function DocHead({ title, sub, meta }: { title: string; sub?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="sdoc-head">
      <div style={{ minWidth: 0 }}>
        <h1 className="sdoc-title">{title}</h1>
        {sub && <p className="sdoc-sub">{sub}</p>}
      </div>
      {meta && <div className="sdoc-meta">{meta}</div>}
    </div>
  )
}
