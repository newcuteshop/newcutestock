'use client'
// กระดาษ A4 ขาวดำของเอกสารทางการ (สัญญา ใบตรวจสภาพรถ หนังสือแจ้งชื่อผู้ขับ): แบ่งหน้าเอง มีเลข "หน้า x/y" ทุกเครื่อง
// ตัวหนังสือทุกตัวใช้ขนาดเดียวกันเป็นขั้นต่ำ: ประกาศคุมสัญญา 2568 ให้สูงไม่น้อยกว่า 2 มม. และไม่เกิน 11 ตัวอักษรต่อนิ้ว
//   วัดจริงกับฟอนต์ Prompt (26/12/2569) ที่ 15.7px + ระยะห่าง .105em: พยัญชนะไทย 2.34 มม. อังกฤษตัวเล็ก 2.01 มม. แน่นสุดไม่ถึง 11 ตัวต่อนิ้ว ห้ามลดสองค่านี้
import { forwardRef, useEffect, useImperativeHandle, useRef, type ReactNode } from 'react'
import { SignatureView } from '@/components/cars/kit/Signature'

const PAGE_CSS = '@page { size: A4; margin: 10mm 12mm 11mm; }'
const CSS = `
.cdoc { box-sizing: border-box; background: #FFFFFF; color: #000000; font-family: inherit; font-size: 15.7px; line-height: 1.4; letter-spacing: 0.105em; text-align: left; overflow-wrap: anywhere; }
.cdoc *, .cdoc *::before { box-sizing: border-box; border-color: #000000; }
.cdoc p, .cdoc h1, .cdoc h2 { margin: 0; }
.cdoc-page { display: flex; flex-direction: column; }
.cdoc-view, .cdoc-view .cdoc-page { width: 794px; }
.cdoc-view .cdoc-page { min-height: 1123px; padding: 10mm 12mm 11mm; }
.cdoc-view .cdoc-page + .cdoc-page { border-top: 2px dashed #000000; }
.cdoc-print { width: 186mm; margin: 0 auto; }
.cdoc-print .cdoc-page { min-height: 270mm; }
.cdoc-print .cdoc-page + .cdoc-page { break-before: page; page-break-before: always; }
.cdoc-b { display: flow-root; break-inside: avoid; page-break-inside: avoid; }
.cdoc-foot { display: flex; justify-content: space-between; gap: 12px; margin-top: auto; padding-top: 4px; white-space: nowrap; }
.cdoc-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding-bottom: 6px; border-bottom: 2px solid; }
.cdoc-logo { display: block; max-width: 170px; max-height: 64px; margin-bottom: 4px; object-fit: contain; }
.cdoc h1 { font-size: 21px; font-weight: 700; line-height: 1.35; letter-spacing: 0.02em; }
.cdoc h2 { margin-top: 8px; font-size: 16px; font-weight: 700; }
.cdoc-tag { display: inline-block; margin-top: 2px; padding: 0 10px; border: 1.5px solid; font-weight: 700; }
.cdoc-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 18px; }
.cdoc-grid > .wide { grid-column: 1 / -1; }
.cdoc-grid b, .cdoc-strong { font-weight: 700; }
.cdoc table { width: 100%; margin-top: 4px; border-collapse: collapse; }
.cdoc th, .cdoc td { padding: 1px 6px; border: 1px solid; vertical-align: top; text-align: left; line-height: 1.45; }
.cdoc th { font-weight: 700; }
.cdoc .num { text-align: right; white-space: nowrap; }
.cdoc .mid { padding: 1px 0; text-align: center; vertical-align: middle; }
.cdoc .mid svg { display: block; margin: 0 auto; }
.cdoc table.cdoc-line { margin-top: -1px; table-layout: fixed; }
.cdoc .cdoc-page > table.cdoc-line { margin-top: 0; }
.cdoc-clause { padding-top: 4px; }
.cdoc-in { padding-left: 24px; }
.cdoc-sign { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 28px; margin-top: 10px; text-align: center; }
.cdoc-sign-4 { grid-template-columns: repeat(4, 1fr); gap: 10px; }
.cdoc-ink { height: 50px; border-bottom: 1px dotted; }
.cdoc-ink svg { display: block; width: auto; height: 100%; max-width: 100%; margin: 0 auto; }
.cdoc-pics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding-top: 8px; }
.cdoc-pics img, .cdoc-nopic { display: flex; width: 100%; height: 150px; align-items: center; justify-content: center; border: 1px solid; object-fit: cover; }
`
/** ความสูงเนื้อหาต่อหน้า (px) — เหลือเผื่อราว 2 บรรทัด เพราะบางเครื่องตัดบรรทัดบนกระดาษต่างจากบนจอเล็กน้อย */
export const PAGE_LIMIT = 980

/** ก้อนที่ไม่ตัดกลาง ; glue = ต้องอยู่หน้าเดียวกับก้อนถัดไป (หัวข้อกับเนื้อหา, ข้อสุดท้ายกับช่องเซ็น) ; head = หัวตารางที่วาดซ้ำเมื่อก้อนนี้ขึ้นหน้าใหม่ */
export interface PaperBlock { node: ReactNode; glue?: boolean; head?: ReactNode }

/** จัดหน้า: ความสูงของแต่ละก้อน → ดัชนีก้อนแรกของแต่ละหน้า ; heads = ก้อนที่มีหัวตารางซ้ำ (ราว 28px) */
export function packPages(heights: readonly number[], glue: readonly boolean[], heads: readonly boolean[] = [], limit = PAGE_LIMIT): number[] {
  const cuts = [0]
  let used = 0
  heights.forEach((h, i) => {
    if (used > 0 && used + h > limit) {
      let at = i
      while (at - 1 > cuts[cuts.length - 1] && glue[at - 1]) at--
      cuts.push(at)
      used = heights.slice(at, i).reduce((a, b) => a + b, heads[at] ? 28 : 0)
    }
    used += h
  })
  return cuts
}

export interface PaperProps {
  mode: 'view' | 'print'
  /** หน้าที่จัดไว้แล้ว (วัดจากตัวอย่างบนจอ แล้วใช้ชุดเดียวกันตอนพิมพ์) ; null = ยังไม่ได้วัด พิมพ์ต่อเนื่องได้แต่ไม่มีเลขหน้า */
  cuts?: number[] | null
  onCuts?(cuts: number[]): void
}

/** copies = ชื่อแต่ละฉบับ (เนื้อหาเหมือนกันทุกฉบับ) ; blocks(copy) = ก้อนเนื้อหาของฉบับนั้น */
export const PaperDoc = forwardRef<HTMLDivElement, PaperProps & { label: string; foot: string; copies?: readonly string[]; blocks(copy: string): PaperBlock[] }>(
  function PaperDoc({ mode, cuts, onCuts, label, foot, copies = [''], blocks }, ref) {
    const box = useRef<HTMLDivElement>(null)
    useImperativeHandle(ref, () => box.current as HTMLDivElement)
    const list = blocks(copies[0])
    const latest = useRef({ list, cuts, onCuts })
    latest.current = { list, cuts, onCuts }
    const measure = useRef(() => {
      const l = latest.current, el = box.current
      if (!el || !l.onCuts || el.offsetWidth === 0) return
      const hs = Array.from(el.querySelectorAll<HTMLElement>('[data-copy="0"] > .cdoc-b')).map(x => x.offsetHeight)
      const next = packPages(hs, l.list.map(b => !!b.glue), l.list.map(b => !!b.head))
      if (next.join() !== l.cuts?.join()) l.onCuts(next)
    }).current
    useEffect(() => { measure() })
    // ฟอนต์ไทยมาทีหลัง = ความสูงเปลี่ยน
    useEffect(() => { void document.fonts?.ready.then(measure) }, [measure])

    return (
      <div ref={box} className={mode === 'view' ? 'cdoc cdoc-view' : 'cdoc cdoc-print'} role="document" aria-label={label} onLoadCapture={measure}>
        <style dangerouslySetInnerHTML={{ __html: mode === 'print' ? PAGE_CSS + CSS : CSS }} />
        {copies.map((copy, c) => {
          const all = blocks(copy)
          const at = cuts && cuts.every(x => x < all.length) ? cuts : [0]
          return at.map((from, p) => (
            <div key={`${c}-${p}`} data-copy={c} className="cdoc-page">
              {from > 0 && all[from].head}
              {all.slice(from, at[p + 1]).map((b, i) => <div key={from + i} className="cdoc-b">{b.node}</div>)}
              <div className="cdoc-foot"><span>{[foot, copy].filter(Boolean).join(' · ')}</span>{cuts && <span>หน้า {p + 1}/{at.length}</span>}</div>
            </div>
          ))
        })}
      </div>
    )
  },
)

export interface Row { label: string; value: string }
/** แถว ป้าย + ค่า 2 คอลัมน์ ; ข้อความยาวกินเต็มแถว */
export function Rows({ title, rows }: { title?: string; rows: readonly Row[] }) {
  return (
    <>
      {title && <h2>{title}</h2>}
      <div className="cdoc-grid">
        {rows.map((r, i) => <div key={i} className={(r.label + r.value).length > 36 ? 'wide' : undefined}>{r.label}: <b>{r.value || '-'}</b></div>)}
      </div>
    </>
  )
}

/** ช่องลงชื่อ: ยังไม่เซ็น = เส้นว่างให้เซ็นด้วยปากกา */
export function Signers({ list, four }: { list: readonly { role: string; name?: string; ink?: string | null }[]; four?: boolean }) {
  return (
    <div className={four ? 'cdoc-sign cdoc-sign-4' : 'cdoc-sign'}>
      {list.map((x, i) => (
        <div key={i}>
          <div className="cdoc-ink"><SignatureView path={x.ink} /></div>
          <div>({x.name?.trim() || (four ? '....................' : '..............................')})</div>
          <div className="cdoc-strong">{x.role}</div>
        </div>
      ))}
    </div>
  )
}

export function Tick() {
  return <svg width={14} height={14} viewBox="0 0 14 14" role="img" aria-label="ใช่"><path d="M2 7.5L5.6 11L12 3" fill="none" stroke="#000000" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /></svg>
}
