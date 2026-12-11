'use client'
// ===== ร้านผังงานแต่ง: หน้าแขกทั้งหมด /seat/<slug>/** (ไม่ต้องเข้าสู่ระบบ — เปิดจาก QR/LINE) =====
// โหมด:
// - event  /seat/<slug>             ค้นชื่อ → แตะชื่อ → การ์ด "โต๊ะของคุณ" + แผนที่เน้นโต๊ะ ; ใต้ช่องค้นหา = อยู่ตรงไหน + ผังทั้งหมด + กำหนดการ
// - party  /seat/<slug>/p/<token>   ลิงก์ส่วนตัว: เห็นโต๊ะทันที + QR ให้โต๊ะลงทะเบียน + ฟอร์มตอบรับ (ถ้าเปิด)
// - table  /seat/<slug>/t/<tableId> QR บนโต๊ะ: "คุณอยู่ที่โต๊ะ X" + แผนที่ + ค้นชื่อถ้าไม่ใช่โต๊ะตัวเอง
// - rsvp   /seat/<slug>/rsvp        ฟอร์มตอบรับแบบเปิดสำหรับคนที่ยังไม่มีชื่อ
// ข้อมูลสด: หน้าแรกมาจากเซิร์ฟเวอร์ ; กด "รีเฟรช" หรือกลับมาที่แท็บหลัง ≥ 15 วินาที → โหลดงานใหม่ + ผลของแขกใหม่ (ย้ายโต๊ะแล้วเห็นทันที)
// สัญญาณอ่อน: ใช้ข้อมูลล่าสุดที่จำไว้ในเครื่อง (useGuestCache) พร้อมบอกเวลา ; ไม่มีเลย → ปุ่มลองใหม่
// ไม่มี target=_blank / confirm / alert / ป็อปอัป (เบราว์เซอร์ใน LINE)
// ภาษาไทยเท่านั้น (บอสสั่ง 06/12/2569): ไม่มีปุ่มสลับภาษา ไม่แสดงช่อง *_en ของงาน (ชื่อ/ต้อนรับ/ประกาศ/กำหนดการ/ชื่อโต๊ะ) วันที่เป็น พ.ศ.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { SeatLandmark, SeatPublicEvent, SeatPublicParty, SeatPublicSearch } from '@/lib/seating'
import { fetchPubEvent, fetchPubParty, searchPub } from './api'
import GuestHeader, { coupleOf } from './GuestHeader'
import { bkkTime, partyForText, rsvpWord, sideWord, t, thaiDate, type GuestKey } from './i18n'
import MyQrButton from './MyQrButton'
import Notice from './Notice'
import type { GuestResult } from './parse'
import { guestEventPath as seatEventPath, guestPartyPath as seatPartyPath, guestRsvpPath as seatRsvpPath } from './paths'
import ResultCard from './ResultCard'
import SchedulePanel from './SchedulePanel'
import SearchBox, { searchKey } from './SearchBox'
import { seatQueryKey } from '@/lib/seatingSearch'
import { BTN_PRIMARY, BTN_SECONDARY, CARD, Icon, MAP3D_BOX } from './ui'
import { prefetchGuestMap3d } from '@/components/seating/map3d/load'
import useGuestCache from './useGuestCache'
import usePrefs from './usePrefs'

// ฟอร์มตอบรับโหลดแยก (React.lazy — ไม่ใช้ next/dynamic เพื่อประหยัดขนาดหน้าแรก) ; หน้าที่ไม่มีฟอร์มไม่ต้องโหลดเลย
const RsvpForm = lazy(() => import('./RsvpForm'))
// แผนที่ = ปุ่ม "อยู่ตรงไหน" + ผัง 3 มิติในหน้า (08/12/2569) → โหลดแยก เริ่มโหลดทันทีตอนหน้าเปิด
//   ตัวผัง 3 มิติ (ก้อนใหญ่สุด) เริ่มโหลดพร้อมกันเลยใน effect ข้างล่าง (prefetchGuestMap3d) — ไม่ต้องรอก้อนแผนที่มาก่อน
const MapBlock = lazy(() => import('./MapBlock'))
const OpenRsvpForm = lazy(() => import('./OpenRsvpForm'))
const formSkeleton = <div className="skeleton mt-4 h-48 w-full rounded-xl" />

const REFRESH_GAP_MS = 15000

export type GuestMode = 'event' | 'party' | 'table' | 'rsvp'

interface SearchState {
  busy: boolean
  res: SeatPublicSearch | null
  err: string | null
}

function matchKey(m: GuestResult): string {
  return `${m.name}|${m.nickname ?? ''}|${m.side}|${m.group ?? ''}`
}

/**
 * 11/12/2569 เปิดการ์ด "โต๊ะของคุณ" ให้เองเฉพาะเมื่อพิมพ์ชื่อจริงเต็มตรงกับคนเดียวที่เจอ
 * (เดิมเจอ 1 คนก็เปิดเลย — พิมพ์ชื่อเล่นที่ตรงกับชื่อเล่นของคนอื่น = เห็นโต๊ะของคนอื่นเป็น "โต๊ะของคุณ") ; นอกนั้นให้แตะชื่อในรายการเอง
 */
export function openOne(d: SeatPublicSearch, q: string): boolean {
  // เทียบแบบเดียวกับฐานข้อมูล (seat_query_key: ตัดคำนำหน้า คุณ/นาย/นางสาว… และคำท้าย และครอบครัว/+2…)
  return d.state === 'ok' && !d.too_many && !d.more && d.results.length === 1 && seatQueryKey(d.results[0].name) === seatQueryKey(q)
}

/** กดค้นหาคำเดิมภายในเวลานี้หลังค้นอัตโนมัติ = ใช้ผลเดิม */
export const REUSE_MS = 10_000

function timeOf(ms: number | null): string {
  return ms ? bkkTime(ms) : ''
}

export default function GuestApp({
  slug,
  mode,
  initial,
  logoUrl,
  token = null,
  initialParty = null,
  tableId = null,
  partyFailed = false,
}: {
  slug: string
  mode: GuestMode
  /** ข้อมูลงานจากเซิร์ฟเวอร์ (null = เซิร์ฟเวอร์ต่อฐานข้อมูลไม่ได้ตอนเปิดหน้า) */
  initial: SeatPublicEvent | null
  logoUrl: string | null
  token?: string | null
  initialParty?: SeatPublicParty | null
  tableId?: string | null
  /** เซิร์ฟเวอร์อ่านข้อมูลลิงก์ส่วนตัวไม่ได้ตอนเปิดหน้า (ไม่ใช่ลิงก์เสีย) → ลองใหม่จากเบราว์เซอร์ */
  partyFailed?: boolean
}) {
  const [ev, setEv] = useState<SeatPublicEvent | null>(initial)
  const [evAt, setEvAt] = useState<number | null>(null)
  const [offline, setOffline] = useState<'none' | 'stale' | 'rate'>(initial ? 'none' : 'stale')
  const [refreshing, setRefreshing] = useState(false)
  const [party, setParty] = useState<SeatPublicParty | null>(initialParty)
  const [selected, setSelected] = useState<GuestResult | null>(null)
  const [search, setSearch] = useState<SearchState>({ busy: false, res: null, err: null })
  const [landmark, setLandmark] = useState<SeatLandmark | null>(null)
  const [partyLost, setPartyLost] = useState(partyFailed)

  const { size, setSize } = usePrefs()
  const cache = useGuestCache(slug)

  const lastFetch = useRef(0)
  const inflight = useRef(false)
  const lastQuery = useRef<string>('')
  const lastKey = useRef<string>('')
  /** ผลค้นหาล่าสุดที่สำเร็จ (คีย์ + ผล + เวลา) — กดค้นหาคำเดิมภายใน 10 วินาทีหลังค้นอัตโนมัติ = ใช้ผลนี้ ไม่ส่งซ้ำ */
  const lastRes = useRef<{ key: string; data: SeatPublicSearch; at: number } | null>(null)
  const searchSeq = useRef(0)
  const resultRef = useRef<HTMLDivElement | null>(null)
  const selectedRef = useRef<GuestResult | null>(null)
  selectedRef.current = selected

  const ok = ev?.state === 'ok'
  const items = useMemo(() => (ev?.map?.items ?? []), [ev])
  // หน้านี้มีผัง → เริ่มโหลดก้อนผัง 3 มิติทันที (เครื่องที่จะใช้ 2 มิติแทน = ไม่โหลด)
  const hasMap = ok && !!ev?.map && mode !== 'rsvp'
  useEffect(() => { if (hasMap) prefetchGuestMap3d() }, [hasMap])
  const hasRegistration = useMemo(() => items.some(i => i.type === 'registration'), [items])

  const showResult = useCallback((m: GuestResult | null, scroll: boolean) => {
    setSelected(m)
    cache.saveResult(m)
    setLandmark(m && !m.table && hasRegistration ? 'registration' : null)
    if (m && scroll) window.requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: 'start' }))
  }, [cache, hasRegistration])

  // ลิงก์ส่วนตัวที่ยังไม่มีโต๊ะ → เน้นจุดลงทะเบียนในแผนที่ให้เลย (มีโต๊ะแล้ว → ปิดการเน้น)
  const partyHasTable = party ? !!party.table : null
  useEffect(() => {
    if (mode !== 'party' || partyHasTable === null) return
    setLandmark(!partyHasTable && hasRegistration ? 'registration' : null)
  }, [mode, partyHasTable, hasRegistration])

  // ----- โหลดใหม่ (ปุ่มรีเฟรช / กลับมาที่แท็บ) -----
  const refresh = useCallback(async () => {
    if (inflight.current) return
    inflight.current = true
    lastFetch.current = Date.now()
    setRefreshing(true)
    try {
      const r = await fetchPubEvent(slug)
      if (!r.ok) {
        setOffline(r.rateLimited ? 'rate' : 'stale')
        return
      }
      setEv(r.data)
      setEvAt(Date.now())
      setOffline('none')
      cache.saveEvent(r.data)
      if (r.data.state !== 'ok') return
      if (mode === 'party' && token) {
        const p = await fetchPubParty(slug, token)
        if (p.ok) {
          setParty(p.data.state === 'ok' ? p.data.party : null)
          setPartyLost(false)
          if (p.data.party) cache.saveResult(p.data.party)
        } else {
          setOffline(p.rateLimited ? 'rate' : 'stale')
        }
      } else if (selectedRef.current && lastQuery.current) {
        // ค้นคำเดิมซ้ำเพื่อดูโต๊ะล่าสุดของคนที่เลือกไว้ (ผลค้นหาไม่มีรหัสคน → จับคู่ด้วยชื่อ/ชื่อเล่น/ฝ่าย/กลุ่ม)
        const want = matchKey(selectedRef.current)
        // จำคำค้น/ลำดับก่อนรอผล — ระหว่างรอแขกค้นคำใหม่แล้ว = ทิ้งผลนี้ (ไม่ทับผลของคำใหม่)
        const q0 = lastQuery.current
        const seq0 = searchSeq.current
        const s = await searchPub(slug, q0)
        if (seq0 !== searchSeq.current) return
        if (s.ok) {
          lastRes.current = { key: searchKey(q0), data: s.data, at: Date.now() }
          setSearch({ busy: false, res: s.data, err: null })
          const again = s.data.results.find(m => matchKey(m) === want)
          if (again) showResult(again, false)
        } else {
          setOffline(s.rateLimited ? 'rate' : 'stale')
        }
      }
    } finally {
      inflight.current = false
      setRefreshing(false)
    }
  }, [slug, mode, token, cache, showResult])

  // เปิดหน้า: มีข้อมูลจากเซิร์ฟเวอร์ = จดเวลา + จำไว้ในเครื่อง ; ไม่มี = ใช้ข้อมูลที่จำไว้ (ถ้ามี) แล้วลองโหลดใหม่ทันที
  useEffect(() => {
    if (initial) {
      setEvAt(Date.now())
      lastFetch.current = Date.now()
      cache.saveEvent(initial)
      if (initialParty) cache.saveResult(initialParty)
      if (!partyFailed) return
    }
    const c = cache.load()
    if (!initial && c.event) {
      setEv(c.event)
      setEvAt(c.eventAt)
    }
    if (c.result && (c.event || initial)) {
      setSelected(c.result)
      // 11/12/2569 ผลที่จำไว้ต้องตรวจใหม่ได้: จำชื่อไว้เป็นคำค้น → รีเฟรชครั้งถัดไปค้นชื่อนี้ซ้ำ (เดิมไม่มีคำค้น = การ์ดค้างโต๊ะเก่าตลอด)
      const nm = c.result.name.trim()
      if (mode !== 'party' && !lastQuery.current && searchKey(nm).length >= 2 && nm.length <= 60) lastQuery.current = nm
    }
    void refresh()
    // ครั้งเดียวตอนเปิดหน้า
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetch.current >= REFRESH_GAP_MS) void refresh()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [refresh])

  // ----- ค้นหา -----
  const doSearch = useCallback(async (q: string, explicit: boolean) => {
    const key = searchKey(q)
    if (key.length < 2) return
    if (!explicit && key === lastKey.current) return
    // 11/12/2569 กดค้นหา/Enter ทันทีหลังค้นอัตโนมัติคำเดิม (ภายใน 10 วินาที) → ใช้ผลเดิม ไม่ส่งซ้ำ (แขกทั้งงานใช้ Wi-Fi เดียวกัน = นับรวมกันต่อ IP)
    //   เกิน 10 วินาที = ค้นใหม่จริง (เจ้าหน้าที่อาจเพิ่งย้ายโต๊ะ/เพิ่มชื่อ)
    const prev = lastRes.current
    if (explicit && key === lastKey.current && prev && prev.key === key && prev.data.state === 'ok' && Date.now() - prev.at < REUSE_MS) {
      if (openOne(prev.data, q)) showResult(prev.data.results[0], true)
      return
    }
    lastKey.current = key
    lastQuery.current = q.trim()
    const seq = ++searchSeq.current
    setSearch(s => ({ ...s, busy: true }))
    const r = await searchPub(slug, q.trim())
    if (seq !== searchSeq.current) return
    if (!r.ok) {
      lastKey.current = ''
      lastRes.current = null
      setSearch({ busy: false, res: null, err: r.rateLimited ? 'rate_limited' : r.network || r.unsure ? 'offline' : r.message || 'send_failed' })
      return
    }
    lastRes.current = { key, data: r.data, at: Date.now() }
    setSearch({ busy: false, res: r.data, err: null })
    const st = r.data.state
    if (st === 'draft' || st === 'closed' || st === 'not_found') {
      void refresh()
      return
    }
    if (st === 'ok' && !r.data.too_many && r.data.results.length === 0 && hasRegistration) setLandmark('registration')
    else if (st === 'ok') setLandmark(null)
    if (explicit && openOne(r.data, q)) showResult(r.data.results[0], true)
  }, [slug, refresh, hasRegistration, showResult])

  // ----- ส่วนประกอบ -----
  const couple = ev ? coupleOf(ev) : ''
  const updatedText = evAt ? t('updated_at', { time: timeOf(evAt) }) : ''
  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  function mapBlock(highlightId: string | null, highlightLabel?: string, showTableButton = true, chairs: GuestResult['chairs'] | null = null, mates: GuestResult['mates'] | null = null): ReactNode {
    if (!ev?.map) return null
    const code = highlightId ? items.find(i => i.id === highlightId)?.code ?? '' : ''
    return (
      <Suspense fallback={<div className={`skeleton w-full rounded-xl ${MAP3D_BOX}`} role="status" aria-label={t('loading')} />}>
        <MapBlock
          map={ev.map}
          highlightId={highlightId}
          highlightLabel={highlightLabel}
          landmark={landmark}
          onLandmark={setLandmark}
          showTableButton={showTableButton}
          chairs={chairs}
          mates={mates}
          ariaLabel={code ? t('map_label_table', { code }) : t('map_label')}
        />
      </Suspense>
    )
  }

  function resultCard(r: GuestResult, opts: { onBack?: () => void; backHref?: string; shareUrl: string; children?: ReactNode }) {
    return (
      <div ref={resultRef} className="scroll-mt-4">
        <ResultCard
          result={r}
          items={items}
          shareUrl={opts.shareUrl}
          shareTitle={t('share_title', { couple })}
          onRefresh={() => void refresh()}
          refreshing={refreshing}
          updatedText={updatedText}
          onBack={opts.onBack}
          backHref={opts.backHref}
          map={mapBlock(r.table?.id ?? null, undefined, true, r.chairs ?? null, r.mates ?? null)}
          viewRot={ev?.map?.view_rot ?? 0}
        >
          {opts.children}
        </ResultCard>
      </div>
    )
  }

  function searchArea(label?: string): ReactNode {
    if (!ev?.flags?.lookup) {
      return (
        <p className={`${CARD} px-4 py-4 text-center text-[15px] text-gray-700`} role="status">
          {t('lookup_off')}
        </p>
      )
    }
    const res = search.res
    let msg: GuestKey | null = null
    let raw = ''
    if (search.err) {
      if (search.err === 'rate_limited' || search.err === 'offline' || search.err === 'send_failed') msg = search.err === 'offline' ? 'offline_none' : (search.err as GuestKey)
      else raw = search.err
    } else if (res) {
      if (res.state === 'too_short') msg = 'search_min'
      else if (res.state === 'lookup_off') msg = 'lookup_off'
      else if (res.state === 'busy') msg = 'busy'
      else if (res.state === 'ok' && res.too_many) msg = 'too_many'
      else if (res.state === 'ok' && res.results.length === 0) msg = 'no_match'
    }
    return (
      <section className={`${CARD} p-4 sm:p-5`} aria-label={t('search_label')}>
        <SearchBox busy={search.busy} onSearch={(q, ex) => void doSearch(q, ex)} label={label} />
        <div aria-live="polite" className="mt-3 empty:hidden">
          {(msg || raw) && (
            <p className={`rounded-lg px-3 py-2.5 text-[15px] ${msg === 'no_match' || msg === 'too_many' || msg === 'search_min' ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-700'}`}>
              {msg ? t(msg) : raw}
            </p>
          )}
          {res && res.state === 'ok' && res.results.length > 0 && (
            <div>
              <h2 className="mb-2 text-sm text-gray-600">{t('results_title')}</h2>
              <ul className="space-y-2">
                {res.results.map((m, i) => (
                  <li key={`${matchKey(m)}#${i}`}>
                    <button
                      type="button"
                      onClick={() => showResult(m, true)}
                      className="flex min-h-[64px] w-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-left hover:border-brand-400 hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-base font-extrabold text-gray-900">
                          {m.name}
                          {m.nickname && m.nickname !== m.name ? <span className="font-normal text-gray-600"> ({m.nickname})</span> : null}
                        </span>
                        <span className="block text-sm text-gray-600">
                          {sideWord(m.side)}
                          {m.group ? ` · ${m.group}` : ''} · {partyForText(m.size)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        {m.table ? (
                          <>
                            <span className="block text-xs text-gray-500">{t('table_word')}</span>
                            <span className="block text-2xl font-extrabold leading-none text-brand-700">{m.table.code}</span>
                          </>
                        ) : (
                          <span className="text-sm text-amber-800">{t('no_table_short')}</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {res.more && <p className="mt-2 text-sm text-gray-600">{t('more_results')}</p>}
            </div>
          )}
        </div>
      </section>
    )
  }

  const offlineBar =
    offline !== 'none' && ev ? (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
        <span>{offline === 'rate' ? t('rate_limited') : t('offline_cached', { time: timeOf(evAt) || '-' })}</span>
        <button type="button" className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-brand-800 underline underline-offset-4" onClick={() => void refresh()} disabled={refreshing}>
          <Icon name="refresh" size={18} />
          {refreshing ? t('loading') : t('retry')}
        </button>
      </div>
    ) : null

  // ----- เนื้อหาตามสถานะ/โหมด -----
  let body: ReactNode
  if (!ev) {
    body = (
      <Notice tone="error" title={t('offline_none')} role="alert">
        <button type="button" className={BTN_PRIMARY} onClick={() => void refresh()} disabled={refreshing}>
          <Icon name="refresh" />
          {refreshing ? t('loading') : t('retry')}
        </button>
      </Notice>
    )
  } else if (ev.state === 'not_found') {
    body = <Notice tone="warn" title={t('state_not_found')} />
  } else if (ev.state === 'draft') {
    body = <Notice tone="info" title={t('state_draft')} message={t('state_draft_hint')} />
  } else if (ev.state === 'closed') {
    const names = couple
    const date = ev.event_date ? thaiDate(ev.event_date) : ''
    body = <Notice tone="ok" title={t('state_closed')} message={names ? <>{names}{date ? <><br />{date}</> : null}</> : date || undefined} />
  } else if (mode === 'rsvp') {
    body = ev.flags?.rsvp_open ? (
      <>
        <Suspense fallback={formSkeleton}>
          <OpenRsvpForm slug={slug} />
        </Suspense>
        <p className="text-center">
          <a href={seatEventPath(slug)} className="inline-flex min-h-[44px] items-center gap-1.5 text-brand-700 underline underline-offset-4">
            <Icon name="back" size={18} />
            {t('back_event')}
          </a>
        </p>
      </>
    ) : (
      <Notice tone="info" title={t('open_closed')}>
        <a href={seatEventPath(slug)} className={BTN_PRIMARY}>{t('back_event')}</a>
      </Notice>
    )
  } else if (mode === 'party') {
    if (!party && partyLost && token) {
      body = selected ? resultCard(selected, { backHref: seatEventPath(slug), shareUrl: `${origin}${seatPartyPath(slug, token)}` }) : (
        <Notice tone="error" title={t('offline_none')} role="alert">
          <button type="button" className={BTN_PRIMARY} onClick={() => void refresh()} disabled={refreshing}>
            <Icon name="refresh" />
            {refreshing ? t('loading') : t('retry')}
          </button>
        </Notice>
      )
    } else if (!party || !token) {
      body = (
        <Notice tone="warn" title={t('party_invalid')}>
          <a href={seatEventPath(slug)} className={BTN_PRIMARY}>
            <Icon name="search" />
            {t('go_search')}
          </a>
        </Notice>
      )
    } else {
      const flags = ev.flags
      let rsvpPart: ReactNode = null
      if (flags?.rsvp) {
        if (party.rsvp_editable) {
          rsvpPart = (
            <Suspense fallback={formSkeleton}>
              <RsvpForm slug={slug} token={token} party={party} deadline={flags.rsvp_deadline} onSaved={setParty} />
            </Suspense>
          )
        } else {
          rsvpPart = (
            <p className="mt-4 rounded-lg bg-gray-50 px-3 py-2.5 text-center text-sm text-gray-700">
              {party.rsvp.status !== 'pending' ? t('rsvp_current', { answer: rsvpWord(party.rsvp.status) }) + ' · ' : ''}
              {t('rsvp_closed')}
            </p>
          )
        }
      }
      body = resultCard(party, {
        backHref: seatEventPath(slug),
        shareUrl: `${origin}${seatPartyPath(slug, token)}`,
        children: (
          <>
            <MyQrButton slug={slug} token={token} name={party.nickname || party.name} />
            {rsvpPart}
          </>
        ),
      })
    }
  } else {
    // event / table
    const tableItem = mode === 'table' && tableId ? items.find(i => i.id === tableId && i.type === 'table') ?? null : null
    if (selected) {
      body = resultCard(selected, { onBack: () => showResult(null, false), shareUrl: `${origin}${seatEventPath(slug)}` })
    } else if (tableItem) {
      const code = tableItem.code ?? ''
      const named = tableItem.name ?? ''
      // โต๊ะที่ไม่มีเลข (เช่น "โต๊ะบ่าวสาว") รหัส = ชื่อ → หัวข้อ "คุณอยู่ที่โต๊ะบ่าวสาว" ไม่ใช่ "คุณอยู่ที่โต๊ะ โต๊ะบ่าวสาว"
      const codeIsName = !!tableItem.name && code === tableItem.name
      const heading = codeIsName ? t('table_here_named', { name: named || code }) : t('table_here', { code })
      const badge = codeIsName ? named || code : `${t('table_word')} ${code}`
      body = (
        <>
          <section className={`${CARD} p-4 text-center sm:p-6`} aria-labelledby="seat-here-title">
            <h2 id="seat-here-title" className="break-words text-3xl font-extrabold leading-tight text-brand-700 sm:text-4xl">
              {heading}
            </h2>
            {named && !codeIsName && named !== code && <p className="mt-1 text-lg font-extrabold text-gray-900">{named}</p>}
            <div className="mt-4 text-left">{mapBlock(tableItem.id, badge, true)}</div>
          </section>
          {searchArea(t('table_not_yours'))}
        </>
      )
    } else {
      body = (
        <>
          {mode === 'table' && (
            <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800" role="status">{t('table_unknown')}</p>
          )}
          {searchArea()}
          {ev.flags?.rsvp_open && (
            <p className="text-center">
              <a href={seatRsvpPath(slug)} className="inline-flex min-h-[44px] items-center text-brand-700 underline underline-offset-4">
                {t('rsvp_open_link')}
              </a>
            </p>
          )}
          <section className={`${CARD} p-4 sm:p-5`}>{mapBlock(null)}</section>
        </>
      )
    }
  }

  const welcome = ok ? ev?.welcome?.th : null
  const announce = ok ? ev?.announcement?.th : null

  return (
    <div className="flex flex-1 flex-col">
      <GuestHeader ev={ev} logoUrl={logoUrl} size={size} onSize={setSize} />
      <main id="seat-main" className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
        {offlineBar}
        {welcome && <p className="whitespace-pre-line break-words text-center text-[15px] leading-relaxed text-gray-700">{welcome}</p>}
        {announce && (
          <div className="rounded-xl border border-brand-300 bg-brand-50 px-4 py-3 text-[15px] text-gray-900" role="note">
            <p className="font-extrabold text-brand-800">{t('announcement')}</p>
            <p className="mt-0.5 whitespace-pre-line break-words">{announce}</p>
          </div>
        )}
        {body}
        {ok && ev && mode !== 'rsvp' && <SchedulePanel ev={ev} />}
        {ok && mode !== 'party' && !selected && updatedText && (
          <p className="flex flex-wrap items-center justify-center gap-2 text-xs text-gray-500">
            <span>{updatedText}</span>
            <button type="button" className={`${BTN_SECONDARY} px-3 text-sm`} onClick={() => void refresh()} disabled={refreshing}>
              <Icon name="refresh" size={16} />
              {refreshing ? t('loading') : t('refresh')}
            </button>
          </p>
        )}
      </main>
    </div>
  )
}
