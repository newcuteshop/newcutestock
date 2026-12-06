// โปสเตอร์ QR หน้างาน (A4/A3 แนวตั้ง, บันทึกเป็นรูปได้): ชื่อบ่าวสาว · วันงาน · QR ใหญ่ · "สแกนเพื่อหาโต๊ะของคุณ" · Wi-Fi (ถ้าเลือก) · ชื่อร้านตัวเล็ก
// ภาษาไทยเท่านั้น เหมือนหน้าหาโต๊ะที่ QR พาไป (บอสสั่ง 06/12/2569)
import { forwardRef } from 'react'
import { formatThaiDayLong } from '@/lib/format'
import { coupleTitle, type SeatEvent } from '@/lib/seating'
import { SeatDocFrame, u, type PaperSize } from './SeatDocKit'

const PosterDoc = forwardRef<HTMLDivElement, {
  event: SeatEvent
  shopName: string
  qr: string | null
  url: string
  paper: PaperSize
  showWifi: boolean
}>(function PosterDoc({ event, shopName, qr, url, paper, showWifi }, ref) {
  return (
    <SeatDocFrame ref={ref} paper={paper} orientation="portrait" label="โปสเตอร์ QR หาโต๊ะ">
      <div className="sdoc-keep" style={{ textAlign: 'center', padding: `${u(12)} ${u(6)} ${u(6)}` }}>
        <p style={{ fontSize: u(5), fontWeight: 600, color: 'rgb(var(--c-brand-700))' }}>ยินดีต้อนรับสู่งานแต่งงาน</p>
        <p style={{ fontSize: u(15), fontWeight: 800, lineHeight: 1.2, marginTop: u(4), color: 'rgb(var(--c-brand-900))' }}>{coupleTitle(event)}</p>
        <p style={{ fontSize: u(5), marginTop: u(3) }}>
          {formatThaiDayLong(event.event_date)}{event.start_time ? ` · ${event.start_time} น.` : ''}
        </p>
        {event.venue_name && <p style={{ fontSize: u(4.2), color: '#333333' }}>{event.venue_name}</p>}
        <div style={{ width: u(40), margin: `${u(7)} auto 0`, borderTop: `${u(0.6)} solid rgb(var(--c-brand-500))` }} />
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt={`QR หน้าแขก ${url}`} style={{ display: 'block', width: u(100), height: u(100), margin: `${u(7)} auto 0` }} />
        ) : (
          <div style={{ width: u(100), height: u(100), margin: `${u(7)} auto 0`, border: `${u(0.4)} dashed #999999` }} />
        )}
        <p style={{ fontSize: u(9.5), fontWeight: 800, marginTop: u(5), lineHeight: 1.2 }}>สแกนเพื่อหาโต๊ะของคุณ</p>
        <p style={{ fontSize: u(3.4), marginTop: u(2.5), color: '#444444', wordBreak: 'break-all' }}>{url}</p>
        {showWifi && event.wifi_name && (
          <div style={{ display: 'inline-block', marginTop: u(6), padding: `${u(2)} ${u(5)}`, border: `${u(0.4)} solid #555555`, borderRadius: u(2), fontSize: u(4.4) }}>
            ไวไฟ: <b>{event.wifi_name}</b>{event.wifi_pass ? <> · รหัส <b>{event.wifi_pass}</b></> : null}
          </div>
        )}
        <p style={{ fontSize: u(3.4), marginTop: u(8), color: '#555555' }}>{shopName}</p>
      </div>
    </SeatDocFrame>
  )
})

export default PosterDoc
