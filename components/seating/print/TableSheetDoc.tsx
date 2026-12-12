// ใบสรุปต่อโต๊ะสำหรับทีมงาน/ครัว (A4): ยอดรวมด้านบน (ผู้ใหญ่/เด็ก ไม่ทานหมู มังสวิรัติ แพ้อาหาร เก้าอี้เด็ก แยกตามโซน)
// แล้วทีละโต๊ะ: รหัส · ชื่อ · โซน · ที่นั่ง · เตา · กลุ่มแขกพร้อมจำนวนและป้าย (VIP ฯลฯ) — กล่องโต๊ะไม่ถูกตัดข้ามหน้า
// fix-14: โต๊ะที่มีเลขที่นั่ง → รูปโต๊ะพร้อมเลขเก้าอี้ + แถวแขกขึ้นต้น "ที่ 5–8" เรียงตามที่นั่ง + "ยังไม่ระบุที่นั่ง: …"
// 11/12/2569 โต๊ะจัดเกินที่นั่ง → หัวโต๊ะบอก "เกิน N ที่" สีแดง + คนที่ไม่มีเก้าอี้ = "เก้าอี้เสริม: …" (เดิมขึ้น "ยังไม่ระบุที่นั่ง" ทีมจัดเก้าอี้ไม่รู้ต้องเสริม)
//   "ยังไม่ระบุที่นั่ง" เฉพาะตอนโต๊ะยังมีเก้าอี้ว่าง (กติกาเดียวกับหน้าต่างเลือกโต๊ะ — printModel.sheetSeatExtras) ; โต๊ะไม่มีเลข/ชื่อ = printCode
import { coupleTitle, partyNeed, type SeatEvent, type SeatParty } from '@/lib/seating'
import { formatThaiDateTime, formatThaiDayLong } from '@/lib/format'
import { expectedCounts, partyFlags, sizeText } from '@/components/seating/onsite/onsiteModel'
import { DocHead, SeatDocFrame, u } from './SeatDocKit'
import { byFile, bySeatThenName, overSeats, partySeatText, printCode, sheetSeatExtras, type TableInfo } from './printModel'
import { hasSeatNumbers } from '@/lib/seatingChairs'
import TableChart from '@/components/seating/map/TableChart'
import { mapPlan } from '@/components/seating/map/mapPlan'

interface Tot { parties: number; adults: number; kids: number; noPork: number; noPorkPeople: number; veg: number; vegPeople: number; allergy: number; chairs: number }
const zero = (): Tot => ({ parties: 0, adults: 0, kids: 0, noPork: 0, noPorkPeople: 0, veg: 0, vegPeople: 0, allergy: 0, chairs: 0 })

function add(t: Tot, p: SeatParty) {
  const e = p.checked_in_at ? { adults: p.arrived_adults ?? 0, kids: p.arrived_kids ?? 0 } : expectedCounts(p)
  const n = e.adults + e.kids
  t.parties += 1
  t.adults += e.adults
  t.kids += e.kids
  if (p.no_pork) { t.noPork += 1; t.noPorkPeople += n }
  if (p.vegetarian) { t.veg += 1; t.vegPeople += n }
  if (p.allergy) t.allergy += 1
  t.chairs += p.high_chair
}

function TotLine({ t }: { t: Tot }) {
  return (
    <span>
      {t.adults + t.kids} คน (ผู้ใหญ่ {t.adults} · เด็ก {t.kids}) · ไม่ทานหมู {t.noPork} กลุ่ม ({t.noPorkPeople} คน) · มังสวิรัติ {t.veg} กลุ่ม ({t.vegPeople} คน)
      {' '}· แพ้อาหาร {t.allergy} กลุ่ม · เก้าอี้เด็ก {t.chairs}
    </span>
  )
}

export default function TableSheetDoc({
  event, parties, tables, printedAt,
}: {
  event: SeatEvent
  parties: readonly SeatParty[]
  tables: readonly TableInfo[]
  printedAt: Date
}) {
  const coming = parties.filter(p => partyNeed(p, true) > 0 || !!p.checked_in_at)
  // สีโซนของโต๊ะจากผังทั้งงาน (ชุดเดียวกับแปลน/หน้าแขก/ลงทะเบียน) — โต๊ะไม่มีอักษรรหัสในโซน C ได้สี C (เดิมสีกลาง ไม่ตรงกับแปลน)
  const plan = mapPlan(event.layout.items)
  const all = zero()
  const byZone = new Map<string, Tot & { tables: number }>()
  const blocks = tables.map(t => {
    const ps = coming.filter(p => p.table_id === t.table.id).sort(hasSeatNumbers(t.table) ? bySeatThenName(t.table, event.kids_take_seat) : byFile)
    const tot = zero()
    for (const p of ps) add(tot, p)
    const key = (t.table.prefix ?? '').trim() || t.zone || 'อื่นๆ'
    const z = byZone.get(key) ?? { ...zero(), tables: 0 }
    z.tables += 1
    for (const p of ps) add(z, p)
    byZone.set(key, z)
    // 11/12/2569 เกินที่นั่งกี่คน + ใครไม่มีเก้าอี้ (เก้าอี้เสริม / ยังไม่ระบุที่นั่ง) — กติกาเดียวกับหน้าต่างเลือกโต๊ะ
    const over = overSeats(t.table, ps, event.kids_take_seat)
    const extras = hasSeatNumbers(t.table) ? sheetSeatExtras(t.table, ps, event.kids_take_seat) : []
    return { t, ps, tot, over, extras }
  })
  for (const p of coming) add(all, p)
  const ids = new Set(tables.map(t => t.table.id))
  const unassigned = coming.filter(p => !p.table_id || !ids.has(p.table_id)).sort(byFile)

  return (
    <SeatDocFrame paper="A4" orientation="portrait" label="ใบสรุปต่อโต๊ะ">
      <DocHead
        title="ใบสรุปต่อโต๊ะ (ทีมงาน/ครัว)"
        sub={`${coupleTitle(event)} · ${formatThaiDayLong(event.event_date)}`}
        meta={<>พิมพ์เมื่อ {formatThaiDateTime(printedAt)}</>}
      />
      <div className="sdoc-keep" style={{ border: `${u(0.4)} solid #333333`, borderRadius: u(2), padding: u(3) }}>
        <p style={{ fontWeight: 700 }}>รวมทั้งงาน: <TotLine t={all} /></p>
        <ul style={{ marginTop: u(1.5) }} className="sdoc-small">
          {Array.from(byZone.entries()).map(([k, z]) => (
            <li key={k}>โซน {k}: {z.tables} โต๊ะ · <TotLine t={z} /></li>
          ))}
        </ul>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: u(3), marginTop: u(4) }}>
        {blocks.map(({ t, ps, tot, over, extras }) => (
          <section key={t.table.id} className="sdoc-keep" style={{ border: `${u(0.3)} solid #777777`, borderRadius: u(1.5), padding: u(2.4) }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: u(2), alignItems: 'baseline' }}>
              <h2 style={{ fontSize: t.code ? u(6) : u(4.4), fontWeight: 800 }}>{printCode(t)}</h2>
              <span className="sdoc-small">
                {[t.table.name ? t.title : '', t.zone, `${t.table.seats ?? 0} ที่`, t.table.stoves ? `เตา ${t.table.stoves}` : ''].filter(Boolean).join(' · ')}
              </span>
            </div>
            <p className="sdoc-small" style={{ fontWeight: 700, color: '#111111' }}>
              {tot.adults + tot.kids} คน{tot.kids ? ` (เด็ก ${tot.kids})` : ''}
              {tot.noPork ? ` · ไม่ทานหมู ${tot.noPorkPeople}` : ''}{tot.veg ? ` · มังฯ ${tot.vegPeople}` : ''}{tot.chairs ? ` · เก้าอี้เด็ก ${tot.chairs}` : ''}
              {over > 0 && <span style={{ color: '#B91C1C' }}> · เกิน {over} ที่ (เตรียมเก้าอี้เสริม {over} ตัว)</span>}
            </p>
            {hasSeatNumbers(t.table) && (
              <div style={{ margin: `${u(1)} 0` }}>
                <TableChart item={t.table} widthPx={260} ariaLabel={`ผังที่นั่งโต๊ะ ${printCode(t)}`} sideTags variant="print"
                  accent={plan.byId.get(t.table.id)?.accent} />
              </div>
            )}
            <ul style={{ marginTop: u(1), fontSize: u(3) }}>
              {ps.length === 0 && <li style={{ color: '#666666' }}>ว่าง</li>}
              {ps.map(p => {
                const e = p.checked_in_at ? { adults: p.arrived_adults ?? 0, kids: p.arrived_kids ?? 0 } : expectedCounts(p)
                const f = partyFlags(p)
                return (
                  <li key={p.id} style={{ borderTop: `${u(0.15)} dotted #AAAAAA`, padding: `${u(0.5)} 0` }}>
                    {partySeatText(t.table, p, event.kids_take_seat) && <b>ที่ {partySeatText(t.table, p, event.kids_take_seat)} · </b>}
                    {p.vip && <b>[VIP] </b>}{p.name}{p.nickname ? ` (${p.nickname})` : ''} · {sizeText(e.adults, e.kids)}
                    {f.filter(x => x !== 'VIP').length > 0 && <span> · {f.filter(x => x !== 'VIP').join(', ')}</span>}
                  </li>
                )
              })}
            </ul>
            {extras.some(x => !x.full) && (
              <p className="sdoc-small" style={{ marginTop: u(0.8) }}>
                ยังไม่ระบุที่นั่ง: {extras.filter(x => !x.full).map(x => {
                  const p = ps.find(q => q.id === x.party)
                  // มีเก้าอี้บางตัวแล้วแต่ยังไม่ครบ = บอกว่าขาดอีกกี่ที่
                  return p && partySeatText(t.table, p, event.kids_take_seat) ? `${x.name} (ขาด ${x.n} ที่)` : x.name
                }).join(', ')}
              </p>
            )}
            {extras.some(x => x.full) && (
              <p className="sdoc-small" style={{ marginTop: u(0.8), fontWeight: 700, color: '#B91C1C' }}>
                เก้าอี้เสริม: {extras.filter(x => x.full).map(x => `${x.name} ${x.n} ที่`).join(', ')}
              </p>
            )}
          </section>
        ))}
      </div>
      {unassigned.length > 0 && (
        <section className="sdoc-keep" style={{ marginTop: u(4) }}>
          <h2 className="sdoc-h2">ยังไม่มีโต๊ะ ({unassigned.length} กลุ่ม)</h2>
          <p style={{ fontSize: u(3) }}>
            {unassigned.map(p => {
              const e = expectedCounts(p)
              return `${p.name} (${sizeText(e.adults, e.kids)})`
            }).join(' · ')}
          </p>
        </section>
      )}
    </SeatDocFrame>
  )
}
