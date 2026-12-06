'use client'
// เลือกผู้ให้ซอง: ค้นจากรายชื่อแขกของงาน (ชื่อ/ชื่อเล่น/คนที่มาด้วย/เบอร์/รหัสโต๊ะ) หรือพิมพ์ชื่อที่ไม่มีในรายชื่อ
// Enter: เจอ 1 รายการ = เลือก · ไม่เจอเลย = ใช้ชื่อที่พิมพ์ · ลูกศรขึ้น/ลงเลื่อนแถว
import { useId, useMemo, useState, type RefObject } from 'react'
import { Search, UserRound } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { SIDE_LABEL, tableCode, type SeatParty } from '@/lib/seating'
import { ENV_LIMITS } from '@/lib/seatingEnvelopes'
import { searchParties } from '@/lib/seatingSearch'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { displayName, partyWordsMap, sortedTables } from '@/components/seating/onsite/onsiteModel'

export interface GiverValue { party: SeatParty | null; name: string }

const MAX_RESULTS = 6

/** รายชื่อแขกของงาน + คำค้น + รหัสโต๊ะ (จาก EventStore ชุดเดียวกับแท็บหน้างาน) */
export function useGiverIndex(): { parties: readonly SeatParty[]; words: Map<string, string[]>; tableCodes: Map<string, string> } {
  const { event, parties } = useSeatEvent()
  const tableCodes = useMemo(() => new Map(sortedTables(event?.layout).map(t => [t.id, tableCode(t)])), [event?.layout])
  const words = useMemo(() => partyWordsMap(parties, tableCodes), [parties, tableCodes])
  return { parties, words, tableCodes }
}

export default function GiverPicker({
  parties, words, tableCodes, value, onPick, query, onQuery, disabled, inputRef, label = 'ผู้ให้ซอง', compact = false,
}: {
  parties: readonly SeatParty[]
  words: ReadonlyMap<string, string[]>
  tableCodes: ReadonlyMap<string, string>
  value: GiverValue | null
  onPick: (v: GiverValue | null) => void
  query: string
  onQuery: (q: string) => void
  disabled?: boolean
  inputRef?: RefObject<HTMLInputElement>
  label?: string
  compact?: boolean
}) {
  const uid = useId()
  const inputId = `${uid}-giver`
  const listId = `${uid}-list`
  const [activeIdx, setActiveIdx] = useState(-1)
  const q = query.trim().slice(0, ENV_LIMITS.giverMax)

  const results = useMemo(
    () => (q.length >= 2 ? searchParties(parties, p => words.get(p.id) ?? [], q).map(r => r.row).slice(0, MAX_RESULTS) : []),
    [parties, words, q],
  )
  // แถวสุดท้ายเสมอ: ใช้ชื่อที่พิมพ์ (ไม่มีในรายชื่อ)
  const rowCount = q ? results.length + 1 : 0

  function pickParty(p: SeatParty) {
    onPick({ party: p, name: displayName(p) })
    setActiveIdx(-1)
  }
  function pickFree() {
    if (!q) return
    onPick({ party: null, name: q })
    setActiveIdx(-1)
  }

  if (value) {
    return (
      <div>
        <p className="field-label">{label}</p>
        <div className="flex min-h-[56px] items-center gap-3 rounded-lg border border-brand-300 bg-brand-50 px-3 py-2">
          <UserRound {...ICON_SM} className="shrink-0 text-brand-700" />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold text-gray-900 break-words">{value.name}</p>
            <p className="text-xs text-gray-600">{value.party ? `ในรายชื่อแขก · ${SIDE_LABEL[value.party.side]}` : 'ไม่มีในรายชื่อแขก (พิมพ์ชื่อเอง)'}</p>
          </div>
          <button
            type="button"
            className="btn-secondary shrink-0"
            disabled={disabled}
            onClick={() => {
              onPick(null)
              window.setTimeout(() => inputRef?.current?.focus(), 0)
            }}
          >
            เปลี่ยน
          </button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <label htmlFor={inputId} className="field-label">{label}</label>
      <div className="relative">
        <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input
          id={inputId}
          ref={inputRef}
          type="text"
          className={compact ? 'input h-12 pl-10 !text-base' : 'input h-14 pl-10 !text-lg'}
          value={query}
          maxLength={ENV_LIMITS.giverMax + 20}
          placeholder="พิมพ์ชื่อหรือชื่อเล่นผู้ให้ซอง"
          autoComplete="off"
          enterKeyHint="next"
          disabled={disabled}
          role="combobox"
          aria-expanded={rowCount > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIdx >= 0 ? `${listId}-${activeIdx}` : undefined}
          onChange={e => { onQuery(e.target.value); setActiveIdx(-1) }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'ArrowDown' && rowCount > 0) {
              e.preventDefault()
              setActiveIdx(i => (i + 1) % rowCount)
            } else if (e.key === 'ArrowUp' && rowCount > 0) {
              e.preventDefault()
              setActiveIdx(i => (i <= 0 ? rowCount - 1 : i - 1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (activeIdx >= 0 && activeIdx < results.length) pickParty(results[activeIdx])
              else if (activeIdx === results.length && q) pickFree()
              else if (results.length === 1) pickParty(results[0])
              else if (results.length === 0 && q) pickFree()
            }
          }}
        />
      </div>
      {rowCount > 0 && (
        <ul id={listId} role="listbox" aria-label="ผลการค้นหาผู้ให้ซอง" className="mt-2 space-y-1.5">
          {results.map((p, i) => {
            const code = p.table_id ? tableCodes.get(p.table_id) ?? '' : ''
            return (
              <li key={p.id} id={`${listId}-${i}`} role="option" aria-selected={activeIdx === i}>
                <button
                  type="button"
                  className={`flex min-h-[56px] w-full items-center gap-3 rounded-lg border px-3 py-2 text-left ${activeIdx === i ? 'border-brand-500 bg-brand-50' : 'border-gray-200 bg-white'}`}
                  disabled={disabled}
                  onClick={() => pickParty(p)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-gray-900 break-words">{displayName(p)}</span>
                    <span className="block text-sm text-gray-600 break-words">
                      {[SIDE_LABEL[p.side], code ? `โต๊ะ ${code}` : null, p.checked_in_at ? 'เช็คอินแล้ว' : null, p.needs_review ? 'รอตรวจ' : null]
                        .filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
          <li id={`${listId}-${results.length}`} role="option" aria-selected={activeIdx === results.length}>
            <button
              type="button"
              className={`flex min-h-[56px] w-full items-center gap-3 rounded-lg border border-dashed px-3 py-2 text-left ${activeIdx === results.length ? 'border-brand-500 bg-brand-50' : 'border-gray-300 bg-white'}`}
              disabled={disabled}
              onClick={pickFree}
            >
              <span className="min-w-0 flex-1 break-words text-gray-800">ไม่มีในรายชื่อ — บันทึกชื่อ “{q}”</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
