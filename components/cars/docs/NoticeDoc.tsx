'use client'
// หนังสือแจ้งชื่อผู้ขับขี่ (ใบสั่งจราจรทางไปรษณีย์: เจ้าของรถต้องแจ้งภายใน 30 วันว่าใครเป็นผู้ขับ)
import { forwardRef } from 'react'
import { carName, carShopName, carWhen, shopSign, type Car, type CarSettings, type Rental } from '@/lib/cars'
import { formatThaiDate, formatThaiDayLong } from '@/lib/format'
import { PaperDoc, Rows, Signers, type PaperProps } from './paper'

export interface NoticeForm { day: string; time: string; no: string; place: string; unit: string; offence: string; got: string; who: number }
export interface NoticeProps { rental: Rental; car: Car; settings: CarSettings; form: NoticeForm; today: string }
const DOTS = '........................................'

/** ผู้ขับที่เลือก: -1 = ผู้เช่า ; อื่นๆ = ลำดับในรายชื่อผู้ขับเพิ่ม */
export function noticeDriver(r: Rental, who: number) {
  const c = r.customer
  // บริษัทเป็นผู้ขับไม่ได้ และผู้ลงนามอาจไม่ใช่คนขับ : ไม่ได้ระบุชื่อ = เว้นเส้นให้เขียนเอง
  const d = r.drivers[who] ?? (c.kind === 'company' ? { name: '', license_no: '', phone: '' } : null)
  return d ? { name: d.name, rows: [{ label: 'เลขบัตรประชาชน/หนังสือเดินทาง', value: '' }, { label: 'ใบขับขี่เลขที่', value: d.license_no }, { label: 'โทร', value: d.phone }, { label: 'ที่อยู่', value: '' }] } : {
    name: c.name,
    rows: [
      { label: 'เลขบัตรประชาชน/หนังสือเดินทาง', value: c.id_no }, { label: 'ใบขับขี่', value: [c.license_kind, c.license_no && `เลขที่ ${c.license_no}`].filter(Boolean).join(' ') },
      { label: 'โทร', value: c.phone }, { label: 'ที่อยู่', value: c.address },
    ],
  }
}

const NoticeDoc = forwardRef<HTMLDivElement, PaperProps & NoticeProps>(function NoticeDoc({ rental: r, car, settings: s, form: f, today, ...paper }, ref) {
  const d = noticeDriver(r, f.who)
  const lessor = s.lessor_name || carShopName(s.shop_name), shop = shopSign(s)
  const plate = `${car.plate} ${car.province}`.trim()
  const when = f.day ? `${formatThaiDate(f.day)}${f.time ? ` เวลา ${f.time} น.` : ''}` : ''
  return (
    <PaperDoc
      ref={ref} {...paper} label={`หนังสือแจ้งชื่อผู้ขับขี่ ${r.code}`} foot={`หนังสือแจ้งชื่อผู้ขับขี่ อ้างถึงสัญญาเช่ารถ เลขที่ ${r.code}`}
      blocks={() => [
        {
          node: (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="cdoc-strong">{lessor || DOTS}</div>
                  {s.lessor_id_no && <div>เลขประจำตัว {s.lessor_id_no}</div>}
                  <div>{s.lessor_address}</div>
                  {s.phone && <div>โทร {s.phone}</div>}
                </div>
                <div style={{ flex: 'none' }}>{formatThaiDayLong(today)}</div>
              </div>
              <h1 style={{ marginTop: 18, textAlign: 'center' }}>หนังสือแจ้งชื่อผู้ขับขี่</h1>
              <p style={{ marginTop: 12 }}><b>เรียน</b> {f.unit || DOTS}</p>
              <p><b>อ้างถึง</b> ใบสั่งเลขที่ {f.no || DOTS}{f.got && ` ได้รับเมื่อ ${formatThaiDate(f.got)}`}</p>
              <p style={{ marginTop: 10, textIndent: 40 }}>
                ตามใบสั่งที่อ้างถึง {lessor || DOTS} เป็นเจ้าของหรือผู้ครอบครองรถคันดังกล่าวและประกอบกิจการให้เช่ารถ
                ขอแจ้งว่าในวันและเวลาตามใบสั่ง ร้านไม่ได้เป็นผู้ขับ รถอยู่ในความครอบครองของผู้เช่าตามสัญญาเช่ารถ จึงขอแจ้งชื่อผู้ขับขี่ตามกฎหมายว่าด้วยการจราจรทางบก ดังนี้
              </p>
            </>
          ),
        },
        { node: <Rows title="ข้อมูลตามใบสั่ง" rows={[{ label: 'วันเวลา', value: when || DOTS }, { label: 'ทะเบียนรถ', value: plate }, { label: 'สถานที่', value: f.place || DOTS }, { label: 'ข้อหา', value: f.offence || DOTS }]} /> },
        { node: <Rows title="รถ" rows={[{ label: 'ยี่ห้อ รุ่น', value: carName(car) }, { label: 'สี', value: car.color }, { label: 'เลขตัวถัง', value: car.vin }]} /> },
        { node: <Rows title="ผู้ขับขี่ในวันเวลาดังกล่าว" rows={[{ label: 'ชื่อ', value: d.name }, ...d.rows].map(x => ({ ...x, value: x.value || DOTS }))} /> },
        { node: <Rows title="การเช่า" rows={[{ label: 'ผู้เช่า', value: r.customer.name }, { label: 'สัญญาเช่ารถเลขที่', value: r.code }, { label: 'รับรถ', value: carWhen(r.out_at ?? r.start_at) }, { label: r.in_at ? 'คืนรถ' : 'กำหนดคืนรถ', value: carWhen(r.in_at ?? r.end_at) }]} /> },
        { glue: true, node: <p style={{ marginTop: 12 }}><b>สิ่งที่ส่งมาด้วย</b> 1. สำเนาใบสั่ง 2. สำเนาสัญญาเช่ารถ 3. สำเนาบัตรประชาชนหรือหนังสือเดินทางและใบขับขี่ของผู้ขับขี่ 4. ใบตรวจสภาพรถตอนส่งมอบและรับคืน</p> },
        {
          node: (
            <>
              <p style={{ marginTop: 10, textIndent: 40 }}>จึงเรียนมาเพื่อโปรดดำเนินการกับผู้ขับขี่ต่อไป</p>
              <div style={{ marginTop: 26 }}>
                <Signers list={[{ role: 'ผู้ขับขี่ (รับว่าเป็นผู้ขับในวันเวลาดังกล่าว)', name: d.name }, { role: 'ผู้ให้เช่า', name: shop?.name || s.signer || s.lessor_name, ink: shop?.ink }]} />
              </div>
            </>
          ),
        },
      ]}
    />
  )
})
export default NoticeDoc
