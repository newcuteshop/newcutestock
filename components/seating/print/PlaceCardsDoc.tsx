// การ์ดชื่อวางบนโต๊ะ: 8 ใบต่อ A4 (2 × 4) พับครึ่งตามเส้นประ — ครึ่งบนกลับหัวให้อ่านได้ทั้งสองด้าน · ชื่อ (ชื่อเล่น) + รหัสโต๊ะ
// fix-14: เลือกที่นั่งแล้ว → "โต๊ะ L1 · ที่นั่ง 5–8"
// 11/12/2569 codes มาจาก printCode (โต๊ะไม่มีเลข/ชื่อ = "โต๊ะยาว 18 ที่ (ไม่มีเลข)") — ป้ายขึ้นต้นด้วย "โต๊ะ" แล้วไม่ใส่ซ้ำ (tableWord)
import type { SeatParty } from '@/lib/seating'
import { SeatDocFrame, u } from './SeatDocKit'
import { tableWord } from './printModel'

export const PLACE_MARGIN = 8
const SHEET_H = 279
const CARD_H = SHEET_H / 4

function Half({ name, nick, code, seat, flip }: { name: string; nick: string | null; code: string; seat: string; flip: boolean }) {
  return (
    <div
      style={{
        height: u(CARD_H / 2), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', padding: `0 ${u(4)}`, transform: flip ? 'rotate(180deg)' : undefined,
      }}
    >
      <p style={{ fontSize: u(name.length > 22 ? 4.6 : 6), fontWeight: 800, lineHeight: 1.15 }}>{name}</p>
      {nick && <p style={{ fontSize: u(4), color: '#333333' }}>({nick})</p>}
      <p style={{ fontSize: u(4.2), fontWeight: 700, marginTop: u(1), color: 'rgb(var(--c-brand-800))' }}>{tableWord(code)}{seat ? ` · ที่นั่ง ${seat}` : ''}</p>
    </div>
  )
}

export default function PlaceCardsDoc({ parties, codes, seats }: {
  parties: readonly SeatParty[]; codes: ReadonlyMap<string, string>
  /** id แขก → เลขที่นั่ง ("5–8") */
  seats?: ReadonlyMap<string, string>
}) {
  const sheets: SeatParty[][] = []
  for (let i = 0; i < parties.length; i += 8) sheets.push(parties.slice(i, i + 8))
  return (
    <SeatDocFrame paper="A4" orientation="portrait" margin={PLACE_MARGIN} label="การ์ดชื่อ">
      {sheets.length === 0 && <p>ยังไม่มีแขกที่จัดโต๊ะแล้ว</p>}
      {sheets.map((ps, si) => (
        <div key={si} className="sdoc-sheet" style={{ height: u(SHEET_H), display: 'grid', gridTemplateColumns: '1fr 1fr', gridAutoRows: u(CARD_H) }}>
          {ps.map(p => {
            const code = p.table_id ? codes.get(p.table_id) ?? '' : ''
            const seat = seats?.get(p.id) ?? ''
            return (
              <div key={p.id} style={{ border: `${u(0.25)} dotted #888888`, overflow: 'hidden' }}>
                <Half name={p.name} nick={p.nickname} code={code} seat={seat} flip />
                <div style={{ borderTop: `${u(0.25)} dashed #AAAAAA` }} aria-hidden="true" />
                <Half name={p.name} nick={p.nickname} code={code} seat={seat} flip={false} />
              </div>
            )
          })}
        </div>
      ))}
    </SeatDocFrame>
  )
}
