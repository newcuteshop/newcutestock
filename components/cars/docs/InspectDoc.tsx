'use client'
// ใบตรวจสภาพรถ (เอกสารแนบสัญญา) ตอนส่งมอบ / ตอนรับคืน — ยังไม่ได้ตรวจ = แบบฟอร์มว่างให้เขียนด้วยปากกา
// ช่องตามใบตรวจสภาพท้ายประกาศ 2568: ปกติ / ไม่ปกติ / หมายเหตุ ลงชื่อสองฝ่าย + พยาน 2 คน
import { forwardRef } from 'react'
import { amount } from '@/components/rental/docs/docKit'
import { carName, carShopName, carSpan, carWhen, scratchRule, shopSign, type Car, type CarSettings, type HandoverInfo, type Rental } from '@/lib/cars'
import { checklistFor } from '@/lib/carsContract'
import { placeDoc } from '@/lib/carsPlace'
import { PaperDoc, Rows, Signers, Tick, type PaperBlock, type PaperProps } from './paper'

const LINE = '....................'
const n = (v: number | undefined, unit: string) => (typeof v === 'number' ? `${v.toLocaleString('en-US')}${unit}` : LINE)
export const inspectPhotos = (i: HandoverInfo | null) => (i?.photos ?? []).filter(p => p?.path)

export interface InspectProps { kind: 'out' | 'in'; rental: Rental; car: Car; settings: CarSettings; /** path → data URL ; null = เปิดไม่ได้ */ photos: Record<string, string | null>; logoSrc?: string | null }

export function inspectBlocks({ kind, rental: r, car, settings, photos, logoSrc }: InspectProps): PaperBlock[] {
  const back = kind === 'in'
  const out = r.out_info, now = back ? r.in_info : out
  const energy = car.fuel === 'ev' ? 'แบตเตอรี่' : car.fuel === 'hybrid' ? 'แบตเตอรี่/น้ำมัน' : 'น้ำมัน'
  const checks = now?.checks?.length ? now.checks : null
  const list = checks ?? checklistFor(settings, car.fuel).map(name => ({ name, ok: undefined, note: '' }))
  const before = new Map((out?.checks ?? []).map(c => [c.name, c]))
  const used = back && typeof now?.odo === 'number' && typeof out?.odo === 'number' ? now.odo - out.odo : undefined
  const late = back && r.in_at ? Date.parse(r.in_at) - Date.parse(r.end_at) : 0
  const pics = inspectPhotos(now), clips = now?.videos?.length ?? 0
  const rule = scratchRule(out ? out.scratch_fee : settings.scratch_fee) // แบบฟอร์มว่าง = อัตราของร้านตอนนี้
  const shop = now ? shopSign(settings) : null, did = back ? 'ผู้รับคืน' : 'ผู้ส่งมอบ' // แบบฟอร์มว่าง = เว้นให้เซ็นด้วยปากกา

  const cols = <colgroup><col />{back && <col style={{ width: 86 }} />}<col style={{ width: 62 }} /><col style={{ width: 86 }} /><col style={{ width: back ? '29%' : '36%' }} /></colgroup>
  const head = <table className="cdoc-line">{cols}<thead><tr><th>รายการตรวจ</th>{back && <th className="mid">ตอนส่ง</th>}<th className="mid">ปกติ</th><th className="mid">ไม่ปกติ</th><th>หมายเหตุ</th></tr></thead></table>

  const blocks: PaperBlock[] = [
    {
      node: (
        <>
          <div className="cdoc-head">
            <div style={{ minWidth: 0 }}>
              <h1>ใบตรวจสภาพรถ {back ? 'ตอนรับคืน' : 'ตอนส่งมอบ'}</h1>
              <div>แนบท้ายสัญญาเช่ารถ เลขที่ <b>{r.code}</b></div>
            </div>
            <div style={{ textAlign: 'right' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logoSrc && <img className="cdoc-logo" style={{ marginLeft: 'auto' }} src={logoSrc} alt="" />}
              <div className="cdoc-strong">{settings.lessor_name || carShopName(settings.shop_name)}</div>
            </div>
          </div>
          <div style={{ marginTop: 6 }}>
            <Rows rows={[
              { label: 'ผู้เช่า', value: r.customer.name }, { label: 'โทร', value: r.customer.phone },
              { label: 'รถ', value: carName(car) }, { label: 'ทะเบียน', value: `${car.plate} ${car.province}`.trim() },
              { label: 'สี', value: car.color }, { label: 'เลขตัวถัง', value: car.vin },
              { label: back ? 'รับคืนเมื่อ' : 'ส่งมอบเมื่อ', value: (back ? r.in_at : r.out_at) ? carWhen(back ? r.in_at : r.out_at) : LINE },
              { label: 'กำหนดคืน', value: carWhen(r.end_at) + (late > 0 && r.in_at ? ` (ช้า ${carSpan(late)})` : '') },
              { label: back ? 'สถานที่รับคืน' : 'สถานที่ส่งมอบ', value: placeDoc(back ? r.return_place : r.pickup_place) },
            ]} />
          </div>
          <table>
            <thead><tr><th></th>{back && <th>ตอนส่งมอบ</th>}<th>{back ? 'ตอนรับคืน' : 'ค่าที่อ่านได้'}</th>{back && <th>ต่างกัน</th>}</tr></thead>
            <tbody>
              <tr><td>เลขไมล์</td>{back && <td>{n(out?.odo, ' กม.')}</td>}<td><b>{n(now?.odo, ' กม.')}</b></td>{back && <td>{used === undefined ? '-' : `ใช้ไป ${used.toLocaleString('en-US')} กม.`}</td>}</tr>
              <tr><td>{energy}</td>{back && <td>{n(out?.energy, '%')}</td>}<td><b>{n(now?.energy, '%')}</b></td>{back && <td>{typeof now?.energy === 'number' && typeof out?.energy === 'number' ? `${now.energy > out.energy ? '+' : ''}${now.energy - out.energy}%` : '-'}</td>}</tr>
            </tbody>
          </table>
        </>
      ),
    },
    { glue: true, node: <div style={{ paddingTop: 9 }}>{head}</div> },
    // แถวละก้อน: รายการยาวตัดหน้าได้ และหัวตารางขึ้นซ้ำทุกหน้า
    ...list.map((c, i): PaperBlock => {
      const was = before.get(c.name)
      const worse = back && c.ok === false && was?.ok !== false
      return {
        head,
        glue: i === list.length - 2,
        node: (
          <table className="cdoc-line">{cols}<tbody><tr className={worse ? 'cdoc-strong' : undefined}>
            <td>{c.name}</td>
            {back && <td className="mid">{was ? (was.ok ? 'ปกติ' : 'ไม่ปกติ') : '-'}</td>}
            <td className="mid">{c.ok === true && <Tick />}</td>
            <td className="mid">{c.ok === false && <Tick />}</td>
            <td>{c.note || (back && c.ok === false && was?.note ? `เดิม: ${was.note}` : '')}</td>
          </tr></tbody></table>
        ),
      }
    }),
    {
      glue: true,
      node: (
        <>
          <h2>ร่องรอยและความเสียหาย</h2>
          {back && <div>ตอนส่งมอบ: {out?.damage?.trim() || 'ไม่มีบันทึก'}</div>}
          <div>{back && 'ตอนรับคืน: '}<b>{now ? now.damage?.trim() || 'ไม่พบ' : `${LINE}${LINE}${LINE}${LINE}${LINE}`}</b></div>
          {back && !!now?.charges?.length && <div>รายการที่เรียกเก็บตอนคืนรถ: {now.charges.map(l => `${l.name} ${amount(l.amount)} บาท`).join(', ')}</div>}
          {clips > 0 && <div>วิดีโอรอบคัน {clips} คลิป เก็บไว้ที่ร้าน ผู้เช่าขอดูได้</div>}
          {rule && <div style={{ marginTop: 5 }}><b>ข้อตกลงค่าซ่อมรอยใหม่:</b> {rule}</div>}
        </>
      ),
    },
    {
      node: (
        <>
          <p style={{ marginTop: 8 }}>{back ? 'ทั้งสองฝ่ายตรวจรถพร้อมกันตอนรับคืน และรับรองว่าบันทึกนี้ตรงตามจริง' : 'ผู้เช่าตรวจรถพร้อมร้านและรับรถไปในสภาพตามบันทึกนี้ ร่องรอยที่จดไว้แล้วผู้เช่าไม่ต้องรับผิดชอบ'}</p>
          <Signers four list={[{ role: back ? 'ผู้เช่า (ผู้คืนรถ)' : 'ผู้เช่า (ผู้รับรถ)', name: now?.sign ? now.sign_by?.name || r.customer.name : '', ink: now?.sign }, shop ? { role: now?.by && now.by !== shop.name ? `ผู้ให้เช่า (${did} ${now.by})` : `ผู้ให้เช่า (${did})`, ...shop } : { role: `ร้าน (${did})`, name: now?.by }, { role: 'พยาน' }, { role: 'พยาน' }]} />
        </>
      ),
    },
  ]
  // แถวละ 3 รูป ตัดหน้าได้ระหว่างแถว
  for (let i = 0; i < pics.length; i += 3) {
    blocks.push({
      node: (
        <>
          {i === 0 && <h2>รูปถ่าย{back ? 'ตอนรับคืน' : 'ตอนส่งมอบ'} {pics.length} รูป</h2>}
          <div className="cdoc-pics">
            {pics.slice(i, i + 3).map((p, k) => (
              <div key={p.path}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photos[p.path] ? <img src={photos[p.path] ?? ''} alt="" /> : <div className="cdoc-nopic">ไม่มีรูปในเอกสาร</div>}
                <div>{i + k + 1}. {p.spot || 'รูปเพิ่มเติม'}</div>
              </div>
            ))}
          </div>
        </>
      ),
    })
  }
  return blocks
}

const InspectDoc = forwardRef<HTMLDivElement, PaperProps & InspectProps>(function InspectDoc({ mode, cuts, onCuts, ...p }, ref) {
  const title = `ใบตรวจสภาพรถ ${p.kind === 'in' ? 'ตอนรับคืน' : 'ตอนส่งมอบ'}`
  return <PaperDoc ref={ref} mode={mode} cuts={cuts} onCuts={onCuts} label={`${title} ${p.rental.code}`} foot={`${title} เลขที่ ${p.rental.code}`} blocks={() => inspectBlocks(p)} />
})
export default InspectDoc
