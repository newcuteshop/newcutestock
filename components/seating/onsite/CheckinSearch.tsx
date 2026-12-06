'use client'
// ช่องค้นหาแขกหน้างาน (ชื่อ/ชื่อเล่น/คนที่มาด้วย/เบอร์/รหัสโต๊ะ) + ผลลัพธ์พร้อมปุ่ม "เช็คอิน" ตัวใหญ่
import { CheckCircle2, ScanLine, Search, UserPlus } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiTime } from '@/lib/format'
import { SIDE_LABEL, type SeatGroup, type SeatParty } from '@/lib/seating'
import { expectedCounts, partyFlags, sizeText } from './onsiteModel'

const MAX_ROWS = 50

export default function CheckinSearch({
  query, onQuery, results, title, tableCodes, groups, onOpen, onScan, onWalkin, seatTextOf,
}: {
  /** เลขที่นั่งของแขก ("5–8") — fix-14 */
  seatTextOf?: (p: SeatParty) => string
  query: string
  onQuery: (q: string) => void
  results: readonly SeatParty[] | null
  title: string | null
  tableCodes: ReadonlyMap<string, string>
  groups: readonly SeatGroup[]
  onOpen: (p: SeatParty) => void
  onScan: () => void
  onWalkin: () => void
}) {
  const groupName = (id: string | null) => (id ? groups.find(g => g.id === id)?.name ?? null : null)
  const rows = results ? results.slice(0, MAX_ROWS) : []
  return (
    <section className="space-y-3" aria-label="ค้นหาและเช็คอิน">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <label htmlFor="onsite-q" className="sr-only">ค้นหาแขก</label>
          <input
            id="onsite-q"
            type="search"
            className="input h-14 pl-10 text-lg"
            value={query}
            onChange={e => onQuery(e.target.value)}
            placeholder="พิมพ์ชื่อ ชื่อเล่น เบอร์ หรือรหัสโต๊ะ"
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button type="button" className="btn-primary h-14" onClick={onScan}>
            <ScanLine {...ICON_SM} />
            สแกน QR
          </button>
          <button type="button" className="btn-secondary h-14" onClick={onWalkin}>
            <UserPlus {...ICON_SM} />
            แขกไม่มีชื่อ
          </button>
        </div>
      </div>

      {title && <h3 className="section-title">{title}</h3>}
      {results === null ? (
        <p className="text-sm text-gray-600">พิมพ์อย่างน้อย 2 ตัวอักษร หรือแตะโต๊ะด้านล่างเพื่อดูรายชื่อ</p>
      ) : results.length === 0 ? (
        <p className="empty-state">ไม่พบชื่อนี้ — ลองชื่อเล่น หรือกด &quot;แขกไม่มีชื่อ&quot; เพื่อเพิ่มทันที</p>
      ) : (
        <>
          <ul className="space-y-2" aria-live="polite">
            {rows.map(p => {
              const code = p.table_id ? tableCodes.get(p.table_id) ?? '' : ''
              const e = expectedCounts(p)
              const g = groupName(p.group_id)
              const flags = partyFlags(p)
              return (
                <li key={p.id} className="card flex items-center gap-3 p-3">
                  <div className="w-16 shrink-0 text-center">
                    <p className="text-xs text-gray-600">โต๊ะ</p>
                    <p className="text-2xl font-extrabold leading-tight text-brand-700 break-all">{code || '-'}</p>
                    {seatTextOf && seatTextOf(p) && <p className="text-sm font-semibold text-brand-700 break-words">ที่ {seatTextOf(p)}</p>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 break-words">
                      {p.name}
                      {p.nickname && <span className="font-normal text-gray-600"> ({p.nickname})</span>}
                    </p>
                    <p className="text-sm text-gray-600 break-words">
                      {[SIDE_LABEL[p.side], g, `${sizeText(e.adults, e.kids)} คน`, p.rsvp === 'no' ? 'ตอบไม่มา' : null, p.needs_review ? 'รอตรวจ' : null]
                        .filter(Boolean).join(' · ')}
                    </p>
                    {flags.length > 0 && <p className="text-xs text-gray-700 break-words">{flags.join(' · ')}</p>}
                  </div>
                  {p.checked_in_at ? (
                    <button type="button" className="btn-secondary shrink-0" onClick={() => onOpen(p)}>
                      <CheckCircle2 {...ICON_SM} className="text-green-700" />
                      <span>{formatThaiTime(p.checked_in_at)} น.</span>
                    </button>
                  ) : (
                    <button type="button" className="btn-primary h-12 shrink-0 px-5 text-base" onClick={() => onOpen(p)}>
                      เช็คอิน
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          {results.length > MAX_ROWS && (
            <p className="text-sm text-gray-600">แสดง {MAX_ROWS} จาก {results.length} รายการ — พิมพ์ให้ยาวขึ้นเพื่อหาให้ตรง</p>
          )}
        </>
      )}
    </section>
  )
}
