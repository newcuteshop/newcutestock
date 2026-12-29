'use client'
// สัญญาเช่ารถ A4 ขาวดำ 2 ฉบับข้อความตรงกัน — วาดจาก snap เท่านั้น (เซ็นแล้ว = ชุดที่เก็บไว้ตอนเซ็น ห้ามวาดใหม่จากข้อมูลวันนี้)
// ตัวหนังสือทุกตัวต้องไม่เล็กกว่าค่าใน paper.tsx (ประกาศคุมสัญญาเช่ารถ 2568)
import { forwardRef } from 'react'
import { amount } from '@/components/rental/docs/docKit'
import type { ContractSigns } from '@/lib/carsContract'
import { formatThaiDateTime, formatThaiDayLong } from '@/lib/format'
import { bahtText } from './carDocKit'
import { snapMoney, snapParts, type DocSnap } from './contractData'
import { PaperDoc, Rows, Signers, type PaperBlock, type PaperProps } from './paper'

export const COPIES = ['ฉบับผู้ให้เช่า', 'ฉบับผู้เช่า'] as const
/** ที่มาของฉบับที่เซ็นแล้ว (จากฐานข้อมูล) */
export interface SignedMeta { no: number; sha: string; at: string; by: string }

export function contractBlocks(s: DocSnap, signs: ContractSigns | null, meta: SignedMeta | null, logoSrc: string | null, copy: string): PaperBlock[] {
  const out: PaperBlock[] = [{
    node: (
      <>
        <div className="cdoc-head">
          <div style={{ minWidth: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoSrc && <img className="cdoc-logo" src={logoSrc} alt="" />}
            <h1>{s.title}</h1>
            <div>เลขที่ <b>{s.code}</b></div>
          </div>
          <div style={{ textAlign: 'right' }}>
            {copy && <div className="cdoc-tag">{copy}</div>}
            <div>ทำที่ {s.place || '........................................'}</div>
            <div>{meta ? formatThaiDayLong(meta.at) : 'วันที่ ........ / ........ / ............'}</div>
          </div>
        </div>
        <p style={{ marginTop: 6 }}>สัญญานี้ทำขึ้นระหว่างผู้ให้เช่า (เรียกว่า ร้าน) กับผู้เช่า ตกลงเช่ารถตามรายละเอียดและข้อตกลงต่อไปนี้</p>
        {/* แบบสัญญาให้แสดงค่าปรับคืนช้าไว้หน้าแรก จึงอยู่ก้อนแรกเสมอ (มีในตารางเงินด้วย) */}
        <p style={{ marginTop: 4 }}><b>ค่าปรับคืนรถช้า</b> ชั่วโมงละ {amount(s.money.late_hour)} บาท ({bahtText(s.money.late_hour)}) วันละ {amount(s.money.late_day)} บาท ({bahtText(s.money.late_day)})</p>
      </>
    ),
  }]
  // ฉบับที่ยังไม่เซ็น: ช่องที่ไม่มีข้อมูลเว้นเส้นให้เขียนด้วยปากกา
  const fill = (v: string) => ((!v || v === '-') && !meta ? '..............................' : v)
  for (const p of snapParts(s)) out.push({ node: <Rows title={p.title} rows={p.rows.map(x => ({ label: x.label, value: fill(x.value) }))} /> })
  out.push({
    node: (
      <>
        <h2>ค่าเช่า เงินประกัน และค่าปรับ</h2>
        <table>
          <thead><tr><th>รายการ</th><th className="num">บาท</th><th>ตัวอักษร</th></tr></thead>
          <tbody>{snapMoney(s).map((l, i) => <tr key={i} className={l.strong ? 'cdoc-strong' : undefined}><td>{l.name}</td><td className="num">{amount(l.amount)}</td><td>{bahtText(l.amount)}</td></tr>)}</tbody>
        </table>
        <p style={{ marginTop: 6 }}>เอกสารแนบท้าย: ใบตรวจสภาพรถตอนส่งมอบและตอนรับคืน เลขที่ {s.code} พร้อมรูปถ่าย เป็นส่วนหนึ่งของสัญญานี้</p>
      </>
    ),
  })
  s.clauses.forEach((c, i) => {
    // ข้อที่มีหลายบรรทัด (รายการย่อย) ตัดหน้าได้ระหว่างบรรทัด แต่ชื่อข้อติดกับบรรทัดแรก และบรรทัดแรกติดกับรายการ
    const lines = c.body.split('\n').filter(x => x.trim())
    const last = i === s.clauses.length - 1
    out.push({
      glue: lines.length > 1 || last,
      node: <>{i === 0 && <h2>ข้อตกลงการเช่า</h2>}<div className="cdoc-clause"><b>ข้อ {i + 1} {c.title}</b> {lines[0]}</div></>,
    })
    lines.slice(1).forEach((x, k) => out.push({ glue: k === lines.length - 3 || (last && k === lines.length - 2), node: <div className="cdoc-in">{x}</div> }))
  })
  const online = signs?.online // ลูกค้าเซ็นเองผ่านลิงก์: ไม่มีพยาน จึงไม่เขียนว่าต่อหน้าพยานและไม่เว้นช่องพยาน
  out.push({
    node: (
      <>
        <p style={{ marginTop: 8 }}>{online ? 'ทั้งสองฝ่ายอ่านและเข้าใจข้อความทั้งหมดแล้ว จึงลงลายมือชื่อทางอิเล็กทรอนิกส์ไว้' : 'ทั้งสองฝ่ายอ่านและเข้าใจข้อความทั้งหมดแล้ว จึงลงลายมือชื่อไว้ต่อหน้าพยาน'}</p>
        <Signers list={[
          { role: 'ผู้เช่า', name: signs?.names?.customer || (signs ? s.customer.name : ''), ink: signs?.customer },
          { role: 'ผู้ให้เช่าหรือผู้รับมอบอำนาจ', name: signs?.names?.shop, ink: signs?.shop },
          ...(online ? [] : [{ role: 'พยาน', name: signs?.names?.witness1, ink: signs?.witness1 }, { role: 'พยาน', name: signs?.names?.witness2, ink: signs?.witness2 }]),
        ]} />
        {meta && (
          <div style={{ marginTop: 10, paddingTop: 4, borderTop: '1px solid' }}>
            {online
              ? <div>ลงนามทางอิเล็กทรอนิกส์ ครั้งที่ {meta.no} ผู้เช่าเปิดอ่านและลงนามผ่านลิงก์ที่ร้านส่งให้ เมื่อ {formatThaiDateTime(meta.at)} น.</div>
              : <div>ลงนามทางอิเล็กทรอนิกส์ ครั้งที่ {meta.no} เมื่อ {formatThaiDateTime(meta.at)} น. ผู้บันทึก {meta.by || '-'}</div>}
            {online?.shop_at && <div>ผู้ให้เช่าลงนามเมื่อ {formatThaiDateTime(online.shop_at)} น.{online.shop_by && ` ผู้บันทึก ${online.shop_by}`}</div>}
            <div>รหัสกันแก้ไข (SHA-256)</div>
            <div style={{ letterSpacing: 0 }}>{meta.sha.toUpperCase()}</div>
          </div>
        )}
      </>
    ),
  })
  return out
}

const ContractDoc = forwardRef<HTMLDivElement, PaperProps & { snap: DocSnap; signs: ContractSigns | null; meta: SignedMeta | null; logoSrc?: string | null; copies?: readonly string[] }>(
  function ContractDoc({ snap, signs, meta, logoSrc = null, copies = COPIES, ...paper }, ref) {
    return <PaperDoc ref={ref} {...paper} copies={copies} label={`${snap.title} ${snap.code}`} foot={`${snap.title} เลขที่ ${snap.code}`} blocks={copy => contractBlocks(snap, signs, meta, logoSrc, copy)} />
  },
)
export default ContractDoc
