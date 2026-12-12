'use client'
// 11/12/2569 แถบ "ข้อมูลอาจไม่ล่าสุด" ของหน้างาน (แตะ = ลองใหม่) — ใช้ใน OnsiteTab
import { RefreshCw } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiTime } from '@/lib/format'

type SyncState = { syncError: string | null; lastSyncAt: number | null }

/**
 * ข้อความที่ต้องบอกที่โต๊ะลงทะเบียน (null = ไม่ต้องแสดง)
 * - เต็มจอ: แถบของหน้างาน (EventShell) ถูกหน้าเต็มจอบังหมด → แสดงข้อความของข้อมูลแขก/เช็คอินที่นี่แทน
 * - โหมดรับซอง: บันทึกซองอัปเดตไม่สำเร็จไม่เคยมีที่บอก → แสดงที่นี่ (ทั้งเต็มจอและไม่เต็มจอ)
 * - ไม่เต็มจอ ข้อมูลแขกอัปเดตไม่สำเร็จ = แถบของหน้างานแสดงอยู่แล้ว → ไม่ซ้ำ
 */
export function onsiteStale(
  full: boolean, mode: 'checkin' | 'envelope', store: SyncState, book: SyncState,
): { text: string; at: number | null } | null {
  if (full && store.syncError) return { text: store.syncError, at: store.lastSyncAt }
  if (mode === 'envelope' && book.syncError) return { text: book.syncError, at: book.lastSyncAt }
  return null
}

export default function StaleBar({ text, at, onRetry }: { text: string; at: number | null; onRetry(): void }): JSX.Element {
  return (
    <button type="button" onClick={onRetry} className="alert-warn min-h-[44px] w-full text-left">
      <RefreshCw {...ICON_SM} />
      <span className="min-w-0 break-words">
        {text}
        {at ? ` · อัปเดตล่าสุด ${formatThaiTime(new Date(at))} น.` : ''}
      </span>
    </button>
  )
}
