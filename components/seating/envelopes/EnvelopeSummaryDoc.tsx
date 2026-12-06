// ===== "สรุปซองช่วยงาน" A4 แนวตั้ง สำหรับบ่าวสาว (ยอดรวม + ผลการนับล่าสุด + รายการทุกซอง + ช่องลงชื่อ) =====
// ยอดในเอกสารคิดจากรายการที่พิมพ์ชุดเดียวกัน (envTotalsOf) → ตัวเลขในเอกสารตรงกันเองเสมอ ; ซองที่ยกเลิกขีดฆ่า ไม่นับในยอด
// เงินในซองเป็นของบ่าวสาว ไม่ใช่รายได้ของร้าน (บอกไว้ท้ายเอกสาร)
import { formatThaiDateTime, formatThaiDayLong } from '@/lib/format'
import { SIDE_LABEL, type SeatEvent, type SeatSide } from '@/lib/seating'
import {
  ENV_METHOD_LABEL, envDiff, envGroupTotals, envTotalsOf,
  type SeatEnvCount, type SeatEnvelope,
} from '@/lib/seatingEnvelopes'
import { DocHead, SeatDocFrame, u } from '@/components/seating/print/SeatDocKit'

export type EnvDocSide = 'all' | SeatSide
export const ENV_DOC_SIDE_LABEL: Record<EnvDocSide, string> = {
  all: 'ทั้งหมด', groom: 'ฝ่ายเจ้าบ่าว', bride: 'ฝ่ายเจ้าสาว', both: 'ทั้งสองฝ่าย',
}
const SIDES: readonly SeatSide[] = ['groom', 'bride', 'both']

/** ตัวเลขเงินในเอกสาร: 1,000.00 */
export function docMoney(n: number | null): string {
  if (n === null) return '-'
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function countedSide(c: SeatEnvCount, s: SeatSide): number | null {
  return s === 'groom' ? c.counted_groom : s === 'bride' ? c.counted_bride : c.counted_both
}

export default function EnvelopeSummaryDoc({
  event, rows, side, latestCount, staleAfterCount, shopName, printedAt,
}: {
  event: SeatEvent
  /** รายการที่จะพิมพ์ (กรองฝ่าย/ซองที่ยกเลิก และเรียงแล้ว) */
  rows: readonly SeatEnvelope[]
  side: EnvDocSide
  latestCount: SeatEnvCount | null
  /** หลังการนับล่าสุดมีซองเพิ่ม/แก้ไข */
  staleAfterCount: boolean
  shopName: string
  printedAt: Date
}) {
  const t = envTotalsOf(rows)
  const g = envGroupTotals(t)
  const sides = side === 'all' ? SIDES : [side]
  const cell = (s: SeatSide, m: 'cash' | 'transfer' | 'other') => t.cells.find(c => c.side === s && c.method === m)?.sum ?? 0
  const withAmount = t.count - t.no_amount
  const live = rows.filter(r => !r.voided)
  const liveSum = g.all.sum ?? 0
  return (
    <SeatDocFrame paper="A4" orientation="portrait" label="สรุปซองช่วยงาน">
      <DocHead
        title="สรุปซองช่วยงาน"
        sub={`${event.name1} & ${event.name2} · ${formatThaiDayLong(event.event_date)}${event.venue_name ? ` · ${event.venue_name}` : ''}`}
        meta={<>พิมพ์ {formatThaiDateTime(printedAt)}{side !== 'all' && <><br />{ENV_DOC_SIDE_LABEL[side]}</>}</>}
      />

      <h2 className="sdoc-h2">ยอดรวม</h2>
      <table className="sdoc-table sdoc-keep">
        <thead>
          <tr>
            <th>ฝ่าย</th>
            <th className="c">จำนวนซอง</th>
            <th className="c">ไม่ระบุยอด</th>
            <th className="c">เงินสดในซอง</th>
            <th className="c">โอนเข้าบัญชี</th>
            <th className="c">อื่นๆ</th>
            <th className="c">รวม (บาท)</th>
          </tr>
        </thead>
        <tbody>
          {sides.map(s => (
            <tr key={s}>
              <td>{SIDE_LABEL[s]}</td>
              <td className="c">{g.side[s].count}</td>
              <td className="c">{g.side[s].no_amount}</td>
              <td className="c">{docMoney(cell(s, 'cash'))}</td>
              <td className="c">{docMoney(cell(s, 'transfer'))}</td>
              <td className="c">{docMoney(cell(s, 'other'))}</td>
              <td className="c">{docMoney(g.side[s].sum)}</td>
            </tr>
          ))}
          <tr style={{ fontWeight: 700 }}>
            <td>รวมทั้งหมด</td>
            <td className="c">{g.all.count}</td>
            <td className="c">{g.all.no_amount}</td>
            <td className="c">{docMoney(g.method.cash.sum)}</td>
            <td className="c">{docMoney(g.method.transfer.sum)}</td>
            <td className="c">{docMoney(g.method.other.sum)}</td>
            <td className="c">{docMoney(g.all.sum)}</td>
          </tr>
        </tbody>
      </table>
      <p className="sdoc-small" style={{ marginTop: u(1.5) }}>
        {t.avg !== null ? `เฉลี่ย ${docMoney(t.avg)} บาทต่อซอง (คิดจาก ${withAmount} ซองที่ใส่ยอด)` : 'ยังไม่มีซองที่ใส่ยอด'}
        {` · ยกเลิก ${t.void_count} ซอง ไม่นับในยอด`}
      </p>

      {side === 'all' && latestCount && <CountBlock c={latestCount} stale={staleAfterCount} />}

      <h2 className="sdoc-h2">รายการซอง</h2>
      <table className="sdoc-table">
        <thead>
          <tr>
            <th className="c" style={{ width: '9%' }}>เลขที่</th>
            <th>ผู้ให้ซอง</th>
            <th className="nw">ฝ่าย</th>
            <th className="nw">วิธี</th>
            <th className="c">ยอด (บาท)</th>
            <th>หมายเหตุ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(e => (
            <tr key={e.id} style={e.voided ? { color: '#777777', textDecoration: 'line-through' } : undefined}>
              <td className="c" style={{ fontWeight: 700 }}>{e.no}</td>
              <td>{e.giver_name}</td>
              <td className="nw">{SIDE_LABEL[e.side].replace('ฝ่าย', '')}</td>
              <td className="nw">{ENV_METHOD_LABEL[e.method]}</td>
              <td className="c">{e.voided ? 'ยกเลิก' : e.amount === null ? 'ไม่ระบุยอด' : docMoney(e.amount)}</td>
              <td>{e.voided ? `ยกเลิก: ${e.void_reason ?? ''}` : e.note ?? ''}</td>
            </tr>
          ))}
          <tr style={{ fontWeight: 700 }}>
            <td colSpan={4}>รวม {live.length} ซอง</td>
            <td className="c">{docMoney(liveSum)}</td>
            <td />
          </tr>
        </tbody>
      </table>
      {rows.length === 0 && <p style={{ marginTop: u(3) }}>ไม่มีซองในรายการ</p>}

      <div className="sdoc-keep" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: `${u(8)} ${u(10)}`, marginTop: u(10) }}>
        {['ผู้รับซอง/ผู้บันทึก', 'ผู้นับเงิน', 'พยาน', 'ผู้รับมอบเงิน (เจ้าบ่าว/เจ้าสาว)'].map(r => (
          <div key={r} style={{ lineHeight: 2 }}>
            <p>ลงชื่อ ........................................</p>
            <p style={{ paddingLeft: u(9) }}>( ........................................ )</p>
            <p style={{ paddingLeft: u(9) }}>{r}</p>
            <p>วันที่ ......./......./.......</p>
          </div>
        ))}
      </div>

      <p className="sdoc-small" style={{ marginTop: u(8) }}>
        สรุปจากระบบ {shopName} · เงินในซองเป็นของบ่าวสาว ไม่ใช่รายได้ของร้าน · เลขที่ที่ไม่มีในรายการ/ขีดฆ่า = ซองที่ยกเลิก
      </p>
    </SeatDocFrame>
  )
}

function CountBlock({ c, stale }: { c: SeatEnvCount; stale: boolean }) {
  const rows = c.mode === 'sides'
    ? SIDES.filter(s => countedSide(c, s) !== null).map(s => ({ key: s, label: SIDE_LABEL[s], rec: c.recorded[s].sum, counted: countedSide(c, s) ?? 0 }))
    : [{ key: 'total', label: 'รวมกล่องเดียว', rec: c.recorded_total, counted: c.counted_total }]
  const total = envDiff(c.counted_total, c.recorded_total)
  return (
    <div className="sdoc-keep">
      <h2 className="sdoc-h2">ผลการนับเงินสดล่าสุด</h2>
      <table className="sdoc-table">
        <thead>
          <tr>
            <th>ฝ่าย</th>
            <th className="c">เงินสดในระบบ</th>
            <th className="c">นับได้จริง</th>
            <th className="c">ผลต่าง</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.key}>
              <td>{r.label}</td>
              <td className="c">{docMoney(r.rec)}</td>
              <td className="c">{docMoney(r.counted)}</td>
              <td className="c">{envDiff(r.counted, r.rec).text}</td>
            </tr>
          ))}
          {c.mode === 'sides' && (
            <tr style={{ fontWeight: 700 }}>
              <td>รวม</td>
              <td className="c">{docMoney(c.recorded_total)}</td>
              <td className="c">{docMoney(c.counted_total)}</td>
              <td className="c">{total.text}</td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="sdoc-small" style={{ marginTop: u(1.5) }}>
        นับเมื่อ {formatThaiDateTime(c.created_at)} โดย {c.counted_by_name ?? '-'}{c.witnesses ? ` · พยาน: ${c.witnesses}` : ''}
      </p>
      {stale && <p className="sdoc-small" style={{ fontWeight: 700 }}>ตารางนี้เป็นยอด ณ เวลานับ — หลังการนับมีซองเพิ่ม/แก้ไข ยอดล่าสุดอยู่ในตาราง “ยอดรวม” ด้านบน ควรนับใหม่</p>}
    </div>
  )
}
