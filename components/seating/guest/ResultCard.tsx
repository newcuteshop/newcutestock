'use client'
// ===== ร้านผังงานแต่ง: การ์ด "โต๊ะของคุณ" (ผลค้นหา / ลิงก์ส่วนตัว) =====
// เลขโต๊ะตัวใหญ่ (≥ 72px) + ชื่อโต๊ะ + จำนวนท่าน + ที่ว่าง (เฉพาะเมื่อ > 0) + คำบอกทาง (โซน · จุดใกล้ · ระยะจากทางเข้า) + คำแนะนำที่ร้านเขียน
// + เพื่อนร่วมโต๊ะ (เฉพาะงานที่เปิดให้เห็น) + แผนที่ที่เน้นโต๊ะ (ส่งมาเป็น map) + ปุ่มแชร์/รีเฟรช/ค้นหาใหม่
// ยังไม่มีโต๊ะ → บอกให้ติดต่อโต๊ะลงทะเบียน (หน้าหลักเน้นจุดลงทะเบียนในแผนที่ให้เอง)
// แชร์: Web Share API ถ้ามี ไม่งั้นคัดลอกลิงก์ (ไม่เปิดหน้าต่างใหม่ — เบราว์เซอร์ใน LINE)
import { Suspense, lazy, useState, type ReactNode } from 'react'
import type { SeatPublicItem } from '@/lib/seating'
import { copyGuestText } from './api'
import { partyForText, sideWord, t, type GuestLang } from './i18n'
import type { GuestResult } from './parse'
import { BTN_GHOST, BTN_SECONDARY, CARD, Icon } from './ui'

// คำบอกทางใช้ lib/seatingGeo (อยู่ในก้อนแผนที่ที่โหลดแยก) → โหลดแยกเช่นกัน หน้าแรกจึงเบา
const DirectionBox = lazy(() => import('./DirectionBox'))

export default function ResultCard({
  result,
  lang,
  items,
  shareUrl,
  shareTitle,
  onRefresh,
  refreshing,
  updatedText,
  onBack,
  backHref,
  map,
  children,
}: {
  result: GuestResult
  lang: GuestLang
  items: readonly SeatPublicItem[]
  shareUrl: string
  shareTitle: string
  onRefresh: () => void
  refreshing: boolean
  updatedText: string
  onBack?: () => void
  backHref?: string
  map: ReactNode
  children?: ReactNode
}) {
  const [shareMsg, setShareMsg] = useState('')
  const table = result.table
  const who = result.nickname || result.name
  const hint = table ? (lang === 'en' ? table.hint_en || table.hint : table.hint) : null
  const codeTitle = table ? (lang === 'en' ? `Table ${table.code}` : `โต๊ะ ${table.code}`) : ''
  const title = table ? (lang === 'en' ? table.title_en || table.title : table.title) : ''
  const showTitle = !!title && title !== codeTitle && title !== table?.code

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
    setShareMsg(ok ? t('copied', lang) : t('copy_failed', lang))
  }

  return (
    <section className={`${CARD} p-4 sm:p-6`} aria-labelledby="seat-result-title">
      <p className="text-center text-lg text-gray-800">{t('hello', lang, { name: who })}</p>
      {result.nickname && result.nickname !== result.name && <p className="text-center text-sm text-gray-500">{result.name}</p>}

      {table ? (
        <div className="mt-3 text-center">
          <h2 id="seat-result-title" className="text-base text-gray-600">{t('your_table', lang)}</h2>
          <p className="break-words text-[4.5rem] font-extrabold leading-none text-brand-700 sm:text-[5.5rem]" aria-label={codeTitle}>
            {table.code}
          </p>
          {showTitle && <p className="mt-2 text-lg font-extrabold text-gray-900">{title}</p>}
          <p className="mt-2 text-[15px] text-gray-700">{partyForText(result.size, lang)}</p>
          {table.free > 0 && <p className="mt-1 text-sm text-green-700">{t('free_seats', lang, { n: table.free })}</p>}
          {result.checked_in && (
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-green-50 px-3 py-1 text-sm text-green-700">
              <Icon name="check" size={16} />
              {t('checked_in', lang)}
            </p>
          )}
          <Suspense fallback={null}>
            <DirectionBox tableId={table.id} items={items} hint={hint} lang={lang} />
          </Suspense>
          {result.tablemates && result.tablemates.length > 0 && (
            <p className="mx-auto mt-3 max-w-md break-words text-sm text-gray-700">{t('sit_with', lang, { names: result.tablemates.join(', ') })}</p>
          )}
        </div>
      ) : (
        <div className="mt-3 text-center">
          <h2 id="seat-result-title" className="sr-only">{t('your_table', lang)}</h2>
          <p className="mx-auto max-w-md rounded-lg bg-amber-50 px-3 py-3 text-[15px] text-amber-800" role="status">
            {t('no_table', lang)}
          </p>
          <p className="mt-2 text-[15px] text-gray-700">
            {partyForText(result.size, lang)} · {sideWord(result.side, lang)}
          </p>
        </div>
      )}

      <div className="mt-4">{map}</div>

      {children}

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" className={BTN_SECONDARY} onClick={share}>
          <Icon name="share" />
          {t('share', lang)}
        </button>
        <button type="button" className={BTN_SECONDARY} onClick={onRefresh} disabled={refreshing}>
          <Icon name="refresh" />
          {refreshing ? t('loading', lang) : t('refresh', lang)}
        </button>
        {onBack && (
          <button type="button" className={BTN_GHOST} onClick={onBack}>
            <Icon name="back" />
            {t('not_me', lang)}
          </button>
        )}
        {backHref && (
          <a href={backHref} className={BTN_GHOST}>
            <Icon name="search" />
            {t('not_me', lang)}
          </a>
        )}
      </div>
      <p className="mt-2 text-center text-xs text-gray-500" aria-live="polite">
        {shareMsg || updatedText}
      </p>
    </section>
  )
}
