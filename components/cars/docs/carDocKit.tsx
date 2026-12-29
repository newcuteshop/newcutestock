// กรอบเอกสารสีของร้านเช่ารถ 2 โหมด (รูป LINE กว้าง 1080 / A4) + ตัวช่วยที่เอกสารทุกใบใช้ร่วมกัน
import { forwardRef, type ReactNode } from 'react'
import CarMark from '@/components/cars/CarMark'
import { WedDocStyle, type DocMode } from '@/components/wedding/docs/docKit'
import { DEFAULT_CAR_SHOP_NAME, type CarSettings } from '@/lib/cars'

// เพิ่มจากชุด .wdoc-* เดิม (สีจากตัวแปรของร้านเท่านั้น) ; ปิดพื้นหลังตอนพิมพ์แล้วยังอ่านได้ เพราะทุกกล่องมีเส้นขอบ
const CAR_CSS = `
.wdoc .cardoc-mark { width: 2.9em; height: 2.9em; }
.cardoc-photo { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 0.45em; border: 1px solid rgb(var(--c-gray-200)); }
.cardoc-car { display: flex; align-items: center; gap: 1em; margin-top: 0.9em; padding: 0.75em; border: 1px solid rgb(var(--c-brand-200)); border-radius: 0.6em; background: rgb(var(--c-brand-50)); }
.cardoc-car-pic { flex: none; width: 38%; }
.cardoc-car-name { font-size: calc(var(--wdoc-u) * 36); font-weight: 700; line-height: 1.25; color: rgb(var(--c-brand-900)); }
.cardoc-trip { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6em; margin-top: 0.6em; }
.cardoc-stop { min-width: 0; padding: 0.55em 0.75em; border: 1px solid rgb(var(--c-brand-300)); border-radius: 0.5em; }
.cardoc-stop b { display: block; font-size: calc(var(--wdoc-u) * 25); line-height: 1.35; color: rgb(var(--c-gray-900)); }
.cardoc-words { font-size: calc(var(--wdoc-u) * 21); font-weight: 600; color: rgb(var(--c-gray-800)); }
.wdoc .cardoc-ink { height: 3.4em; }
.wdoc .cardoc-ink svg { display: block; width: auto; height: 100%; max-width: 100%; margin: 0 auto; }
.wdoc-print .cardoc-cols { display: grid; grid-template-columns: 2fr 3fr; gap: 1.2em; }
.wdoc-print .cardoc-car-pic { width: 24%; }
.wdoc-print .wdoc-sec { margin-top: 0.75em; }
.wdoc-print .wdoc-qr-lg img { width: 7.5em; height: 7.5em; }
`

/** data-shop="car" ทำให้ได้สีร้านแม้อยู่ใน #print-root นอก layout (WedDocFrame เดิมล็อกเป็น data-shop="wedding") */
export const CarDocFrame = forwardRef<HTMLDivElement, { mode: DocMode; label?: string; children: ReactNode }>(
  function CarDocFrame({ mode, label, children }, ref) {
    return (
      <div ref={ref} data-shop="car" className={mode === 'image' ? 'wdoc wdoc-img' : 'wdoc wdoc-print'} role={label ? 'document' : undefined} aria-label={label}>
        <WedDocStyle />
        <style dangerouslySetInnerHTML={{ __html: CAR_CSS }} />
        {children}
      </div>
    )
  },
)

/** หัวเอกสาร: โลโก้ + ร้าน (ซ้าย) ชื่อเอกสาร + เลขที่ (ขวา) ; lessor = ใส่ชื่อ เลขประจำตัว ที่อยู่ผู้ให้เช่า (เอกสารเงิน) */
export function CarDocHead({ s, logoSrc, title, meta, lessor }: { s: CarSettings; logoSrc: string | null; title: string; meta: ReactNode; lessor?: boolean }) {
  const contact = [s.phone && `โทร ${s.phone}`, s.line_id && `LINE ${s.line_id}`, !lessor && s.facebook && `FB ${s.facebook}`].filter(Boolean).join(' · ')
  const shop = s.shop_name || DEFAULT_CAR_SHOP_NAME
  return (
    <div className="wdoc-head">
      <div className="wdoc-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logoSrc ? <img className="wdoc-logo" src={logoSrc} alt="" /> : <CarMark className="cardoc-mark" />}
        <div style={{ minWidth: 0 }}>
          <p className="wdoc-shop">{shop}</p>
          {lessor && s.lessor_name && s.lessor_name !== shop && <p className="wdoc-contact">{s.lessor_name}</p>}
          {lessor && s.lessor_id_no && <p className="wdoc-contact">เลขประจำตัว {s.lessor_id_no}</p>}
          {lessor && s.lessor_address && <p className="wdoc-contact wdoc-pre">{s.lessor_address}</p>}
          {contact && <p className="wdoc-contact">{contact}</p>}
        </div>
      </div>
      <div className="wdoc-docbox"><p className="wdoc-title">{title}</p><div className="wdoc-meta">{meta}</div></div>
    </div>
  )
}

const DIGIT = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
const PLACE = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']
function thaiInt(n: number, tail = false): string {
  if (n >= 1e6) return `${thaiInt(Math.floor(n / 1e6))}ล้าน${thaiInt(n % 1e6, true)}`
  const s = String(n)
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]), at = s.length - 1 - i
    if (d === 0) continue
    // หลักหน่วยเป็น 1 และมีหลักอื่นนำหน้า = เอ็ด ; หลักสิบ: 1 = สิบ, 2 = ยี่สิบ
    if (at === 0 && d === 1 && (n > 1 || tail)) out += 'เอ็ด'
    else out += (at === 1 && d === 1 ? '' : at === 1 && d === 2 ? 'ยี่' : DIGIT[d]) + PLACE[at]
  }
  return out
}
/** จำนวนเงินเป็นตัวอักษร: 1250.5 → 'หนึ่งพันสองร้อยห้าสิบบาทห้าสิบสตางค์' */
export function bahtText(n: number): string {
  const satang = Math.round(Math.abs(Number(n)) * 100)
  if (!Number.isFinite(satang)) return '-'
  if (satang === 0) return 'ศูนย์บาทถ้วน'
  const b = Math.floor(satang / 100), c = satang % 100
  return `${n < 0 ? 'ลบ' : ''}${b > 0 ? `${thaiInt(b)}บาท` : ''}${c > 0 ? `${thaiInt(c)}สตางค์` : 'ถ้วน'}`
}
