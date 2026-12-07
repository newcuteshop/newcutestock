'use client'
// ===== ร้านผังงานแต่ง: การ์ด "โต๊ะของคุณ" (ผลค้นหา / ลิงก์ส่วนตัว) =====
// เลขโต๊ะตัวใหญ่ (≥ 72px) + ชื่อโต๊ะ + จำนวนท่าน + ที่ว่าง (เฉพาะเมื่อ > 0) + คำบอกทาง (โซน · จุดใกล้ · ระยะจากทางเข้า) + คำแนะนำที่ร้านเขียน
// + "เพื่อนร่วมโต๊ะ (N)" ชื่อสั้นของคนโต๊ะเดียวกัน (งานที่เปิดให้เห็น — เปิดเป็นค่าเริ่มต้นตั้งแต่ fix-13 ; เกิน 12 ชื่อ = "และอีก N รายชื่อ")
// + แผนที่ที่เน้นโต๊ะด้วยกรอบแดง (ส่งมาเป็น map) + ปุ่มแชร์/รีเฟรช/ค้นหาใหม่ ; ภาษาไทยเท่านั้น
// fix-14: กลุ่มที่เลือกที่นั่งแล้ว → "ที่นั่งของคุณ 5–8" ตัวใหญ่ + รูปโต๊ะที่เก้าอี้ของแขกเป็นสีแดง (เฉพาะที่นั่งของตัวเอง)
// ยังไม่มีโต๊ะ → บอกให้ติดต่อโต๊ะลงทะเบียน (หน้าหลักเน้นจุดลงทะเบียนในแผนที่ให้เอง)
// แชร์: Web Share API ถ้ามี ไม่งั้นคัดลอกลิงก์ (ไม่เปิดหน้าต่างใหม่ — เบราว์เซอร์ใน LINE)
import { Suspense, lazy, useState, type ReactNode } from 'react'
import type { SeatPublicItem } from '@/lib/seating'
import { formatSeatLabels } from '@/lib/seatingChairs'
import { copyGuestText } from './api'
import { partyForText, sideWord, t, tablematesView } from './i18n'
import type { GuestResult } from './parse'
import { BTN_GHOST, BTN_SECONDARY, CARD, Icon } from './ui'

// คำบอกทางใช้ lib/seatingGeo (อยู่ในก้อนแผนที่ที่โหลดแยก) → โหลดแยกเช่นกัน หน้าแรกจึงเบา
const DirectionBox = lazy(() => import('./DirectionBox'))
// รูปโต๊ะ + เก้าอี้สีแดง ใช้ตัววาดผัง (ก้อนแผนที่) → โหลดแยก
const SeatChartBox = lazy(() => import('./SeatChartBox'))

export default function ResultCard({
  result,
  items,
  shareUrl,
  shareTitle,
  onRefresh,
  refreshing,
  updatedText,
  onBack,
  backHref,
  map,
  viewRot = 0,
  children,
}: {
  result: GuestResult
  items: readonly SeatPublicItem[]
  shareUrl: string
  shareTitle: string
  onRefresh: () => void
  refreshing: boolean
  updatedText: string
  onBack?: () => void
  backHref?: string
  map: ReactNode
  /** ทิศของแผนที่ (view_rot) — รูปโต๊ะหมุนตามแผนที่ */
  viewRot?: number
  children?: ReactNode
}) {
  const [shareMsg, setShareMsg] = useState('')
  const table = result.table
  const who = result.nickname || result.name
  const hint = table ? table.hint : null
  const codeTitle = table ? `โต๊ะ ${table.code}` : ''
  const title = table ? table.title : ''
  // ไม่มีคีย์ tablemates = เจ้าภาพปิดการแสดงเพื่อนร่วมโต๊ะ → ไม่แสดงส่วนนี้เลย
  const mates = table && result.tablemates ? tablematesView(result.tablemates, result.tablemates_total) : null
  const showTitle = !!title && title !== codeTitle && title !== table?.code
  const chairs = table && result.chairs && result.chairs.length > 0 ? result.chairs : null
  const seatText = chairs ? formatSeatLabels(chairs.map(c => c.label)) : ''
  const tableItem = table ? items.find(i => i.id === table.id && i.type === 'table') ?? null : null

  async function share() {
    setShareMsg('')
    const nav = typeof navigator !== 'undefined' ? navigator : null
    if (nav && typeof nav.share === 'function') {
      try {
        await nav.share({ title: shareTitle, url: shareUrl })
        return
      } catch (e) {
        // ผู้ใช้กดยกเลิกเอง → ไม่ต้องทำอะไร ; อย่างอื่น → คัดลอกแทน
        if (e && typeof e === 'object' && (e as { name?: string }).name === 'AbortError') return
      }
    }
    const ok = await copyGuestText(shareUrl)
    setShareMsg(ok ? t('copied') : t('copy_failed'))
  }

  return (
    <section className={`${CARD} p-4 sm:p-6`} aria-labelledby="seat-result-title">
      <p className="text-center text-lg text-gray-800">{t('hello', { name: who })}</p>
      {result.nickname && result.nickname !== result.name && <p className="text-center text-sm text-gray-500">{result.name}</p>}

      {table ? (
        <div className="mt-3 text-center">
          <h2 id="seat-result-title" className="text-base text-gray-600">{t('your_table')}</h2>
          <p className="break-words text-[4.5rem] font-extrabold leading-none text-brand-700 sm:text-[5.5rem]" aria-label={codeTitle}>
            {table.code}
          </p>
          {showTitle && <p className="mt-2 text-lg font-extrabold text-gray-900">{title}</p>}
          {chairs && seatText && (
            <div className="mt-3">
              <p className="text-base text-gray-600">{t('your_seats')}</p>
              <p className="break-words text-[2.5rem] font-extrabold leading-none text-brand-700" aria-label={t('seats_aria', { seats: seatText })}>
                {seatText}
              </p>
            </div>
          )}
          <p className="mt-2 text-[15px] text-gray-700">{partyForText(result.size)}</p>
          {table.free > 0 && <p className="mt-1 text-sm text-green-700">{t('free_seats', { n: table.free })}</p>}
          {result.checked_in && (
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-green-50 px-3 py-1 text-sm text-green-700">
              <Icon name="check" size={16} />
              {t('checked_in')}
            </p>
          )}
          {chairs && (
            <Suspense fallback={null}>
              <SeatChartBox item={tableItem} chairs={chairs} viewRot={viewRot} items={items} />
            </Suspense>
          )}
          <Suspense fallback={null}>
            <DirectionBox tableId={table.id} items={items} hint={hint} />
          </Suspense>
          {mates && (
            <section className="mx-auto mt-4 max-w-md rounded-lg border border-gray-200 bg-gray-50 px-3 py-3 text-left" aria-labelledby="seat-mates-title">
              <h3 id="seat-mates-title" className="text-base font-extrabold text-gray-900">{t('tablemates_title', { n: mates.total })}</h3>
              {mates.total === 0 ? (
                <p className="mt-1 text-[15px] text-gray-600">{t('tablemates_none')}</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {mates.names.map((n, i) => (
                    <li key={`${n}#${i}`} className="break-words rounded-full border border-gray-300 bg-white px-3 py-1 text-[15px] text-gray-900">{n}</li>
                  ))}
                  {mates.more > 0 && <li className="px-2 py-1 text-[15px] text-gray-600">{t('tablemates_more', { n: mates.more })}</li>}
                </ul>
              )}
            </section>
          )}
        </div>
      ) : (
        <div className="mt-3 text-center">
          <h2 id="seat-result-title" className="sr-only">{t('your_table')}</h2>
          <p className="mx-auto max-w-md rounded-lg bg-amber-50 px-3 py-3 text-[15px] text-amber-800" role="status">
            {t('no_table')}
          </p>
          <p className="mt-2 text-[15px] text-gray-700">
            {partyForText(result.size)} · {sideWord(result.side)}
          </p>
        </div>
      )}

      <div className="mt-4">{map}</div>

      {children}

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" className={BTN_SECONDARY} onClick={share}>
          <Icon name="share" />
          {t('share')}
        </button>
        <button type="button" className={BTN_SECONDARY} onClick={onRefresh} disabled={refreshing}>
          <Icon name="refresh" />
          {refreshing ? t('loading') : t('refresh')}
        </button>
        {onBack && (
          <button type="button" className={BTN_GHOST} onClick={onBack}>
            <Icon name="back" />
            {t('not_me')}
          </button>
        )}
        {backHref && (
          <a href={backHref} className={BTN_GHOST}>
            <Icon name="search" />
            {t('not_me')}
          </a>
        )}
      </div>
      <p className="mt-2 text-center text-xs text-gray-500" aria-live="polite">
        {shareMsg || updatedText}
      </p>
    </section>
  )
}
