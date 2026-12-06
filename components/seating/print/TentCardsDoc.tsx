// ป้ายเลขโต๊ะแบบตั้งโต๊ะ: ครึ่ง A4 ต่อ 1 ป้าย (A5 แนวนอน) → พับครึ่งเป็นสามเหลี่ยม ; หน้าบนกลับหัว 180° ให้อ่านได้ทั้งสองด้าน
// แต่ละหน้า: รหัสโต๊ะตัวใหญ่ + ชื่อโต๊ะ + ชื่อบ่าวสาวตัวเล็ก + QR ของโต๊ะ (ถ้าเลือก — แขกสแกนแล้วเห็น "คุณอยู่โต๊ะนี้")
import { coupleTitle, type SeatEvent } from '@/lib/seating'
import { SeatDocFrame, u } from './SeatDocKit'
import type { TableInfo } from './printModel'

export const TENT_MARGIN = 8
const SHEET_H = 279 // 297 − 2×8 (เผื่อปัดเศษไม่ให้ล้นเป็นหน้าเปล่า)

function Face({ t, couple, qr, flip }: { t: TableInfo; couple: string; qr: string | null; flip: boolean }) {
  return (
    <div
      style={{
        height: u(SHEET_H / 4), display: 'flex', alignItems: 'center', gap: u(6), padding: `${u(4)} ${u(10)}`,
        transform: flip ? 'rotate(180deg)' : undefined,
      }}
    >
      <div style={{ flex: '1 1 auto', minWidth: 0, textAlign: qr ? 'left' : 'center' }}>
        <p style={{ fontSize: u(6), fontWeight: 600, color: 'rgb(var(--c-brand-700))' }}>โต๊ะ · Table</p>
        <p style={{ fontSize: u(30), fontWeight: 800, lineHeight: 1.05, color: '#111111' }}>{t.code || '-'}</p>
        {t.table.name && <p style={{ fontSize: u(5.5), fontWeight: 600 }}>{t.title}</p>}
        <p style={{ fontSize: u(3.6), marginTop: u(1.5), color: '#444444' }}>{couple}</p>
      </div>
      {qr && (
        <div style={{ flex: 'none', textAlign: 'center' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={`QR โต๊ะ ${t.code}`} style={{ display: 'block', width: u(36), height: u(36) }} />
          <p style={{ fontSize: u(2.8), color: '#444444' }}>สแกนดูผัง</p>
        </div>
      )}
    </div>
  )
}

export default function TentCardsDoc({
  event, tables, qrs, withQr,
}: {
  event: SeatEvent
  tables: readonly TableInfo[]
  qrs: ReadonlyMap<string, string>
  withQr: boolean
}) {
  const couple = coupleTitle(event)
  const sheets: TableInfo[][] = []
  for (let i = 0; i < tables.length; i += 2) sheets.push(tables.slice(i, i + 2))
  return (
    <SeatDocFrame paper="A4" orientation="portrait" margin={TENT_MARGIN} label="ป้ายเลขโต๊ะ">
      {sheets.length === 0 && <p>ยังไม่ได้เลือกโต๊ะ</p>}
      {sheets.map((pair, si) => (
        <div key={si} className="sdoc-sheet" style={{ height: u(SHEET_H) }}>
          {pair.map(t => {
            const qr = withQr ? qrs.get(t.table.id) ?? null : null
            return (
              <div key={t.table.id} style={{ height: u(SHEET_H / 2), borderBottom: `${u(0.3)} dotted #888888` }}>
                <Face t={t} couple={couple} qr={qr} flip />
                <div style={{ borderTop: `${u(0.3)} dashed #AAAAAA` }} aria-hidden="true" />
                <Face t={t} couple={couple} qr={qr} flip={false} />
              </div>
            )
          })}
        </div>
      ))}
    </SeatDocFrame>
  )
}
