'use client'
// ประวัติการแก้ไขซอง (ผู้จัดการ): ทั้งงาน หรือเฉพาะซองเดียว — ใหม่สุดก่อน · ใคร/เมื่อไร/ค่าเดิม → ค่าใหม่/เหตุผล
import { useEffect, useMemo, useState } from 'react'
import { History, Loader2, RefreshCw } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDateTime } from '@/lib/format'
import { SIDE_LABEL, type SeatSide } from '@/lib/seating'
import {
  ENV_ACTION_LABEL, ENV_METHOD_LABEL, envBaht, envDiff, parseSeatEnvLogs,
  type SeatEnvLog, type SeatEnvMethod, type SeatEnvelope,
} from '@/lib/seatingEnvelopes'
import { seatErrorText, seatRpc } from '@/components/seating/rpc'

const KEY_LABEL: Record<string, string> = {
  giver_name: 'ชื่อ', party_id: 'เชื่อมรายชื่อแขก', side: 'ฝ่าย', amount: 'ยอด', method: 'วิธีรับ', note: 'หมายเหตุ',
}

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : null
}
function val(key: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return key === 'amount' ? 'ไม่ระบุยอด' : '-'
  if (key === 'amount') return envBaht(num(v))
  if (key === 'side' && typeof v === 'string' && v in SIDE_LABEL) return SIDE_LABEL[v as SeatSide]
  if (key === 'method' && typeof v === 'string' && v in ENV_METHOD_LABEL) return ENV_METHOD_LABEL[v as SeatEnvMethod]
  if (key === 'party_id') return 'เชื่อม'
  return String(v)
}
function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}

/** รายละเอียดที่อ่านได้ของประวัติ 1 แถว */
export function envLogText(l: SeatEnvLog): string {
  const d = l.detail
  const no = num(d.no)
  const prefix = no !== null ? `#${no} ` : ''
  switch (l.action) {
    case 'record':
      return `${prefix}${[d.giver_name, val('amount', d.amount), val('method', d.method)].filter(x => typeof x === 'string' && x).join(' · ')}`
    case 'update': {
      const o = obj(d.old)
      const n = obj(d.new)
      const parts = Object.keys(n).map(k => `${KEY_LABEL[k] ?? k} ${val(k, o[k])} → ${val(k, n[k])}`)
      return `${prefix}${parts.join(' · ')}${typeof d.reason === 'string' ? ` · เหตุผล: ${d.reason}` : ''}`
    }
    case 'void':
      return `${prefix}${typeof d.giver_name === 'string' ? `${d.giver_name} · ` : ''}${val('amount', d.amount)}${typeof d.reason === 'string' ? ` · เหตุผล: ${d.reason}` : ''}`
    case 'unvoid':
      return `${prefix}${typeof d.reason === 'string' ? `เหตุผล: ${d.reason}` : ''}`
    case 'settings': {
      const o = obj(d.old).staff_see_all === true
      const n = obj(d.new).staff_see_all === true
      return `ให้พนักงานเห็นยอด: ${o ? 'เปิด' : 'ปิด'} → ${n ? 'เปิด' : 'ปิด'}`
    }
    case 'count': {
      const c = num(d.counted_total) ?? 0
      const r = num(d.recorded_total) ?? 0
      return `นับได้ ${envBaht(c)} · ในระบบ ${envBaht(r)} · ${envDiff(c, r).text}`
    }
    case 'purge':
      return `ลบข้อมูลส่วนตัว ${num(d.envelopes) ?? 0} ซอง`
    default:
      return ''
  }
}

export default function EnvHistoryDialog({
  eventId, envelope, onClose,
}: {
  eventId: string
  /** null = ทั้งงาน */
  envelope: SeatEnvelope | null
  onClose(): void
}) {
  const sb = useMemo(() => createClient(), [])
  const [rows, setRows] = useState<SeatEnvLog[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const envId = envelope?.id ?? null

  useEffect(() => {
    let cancelled = false
    setRows(null)
    setErr(null)
    void seatRpc(sb, 'seat_env_history', envId ? { p_event_id: eventId, p_envelope_id: envId } : { p_event_id: eventId }).then(res => {
      if (cancelled) return
      if (!res.ok) { setErr(seatErrorText(res.error)); return }
      setRows(parseSeatEnvLogs(res.data))
    })
    return () => { cancelled = true }
  }, [sb, eventId, envId, tick])

  return (
    <DialogShell
      title={envelope ? `ประวัติซองเลขที่ ${envelope.no}` : 'ประวัติการแก้ไขซอง'}
      subtitle="ใหม่สุดก่อน"
      icon={<History {...ICON_SM} />}
      wide
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone="err" text={err ?? ''} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={() => setTick(t => t + 1)}>
              <RefreshCw {...ICON_SM} />
              โหลดใหม่
            </button>
            <button type="button" className="btn-secondary" onClick={onClose}>ปิด</button>
          </div>
        </>
      }
    >
      {rows === null && !err && (
        <p className="flex items-center gap-2 text-gray-600"><Loader2 {...ICON_SM} className="animate-spin" />กำลังโหลด...</p>
      )}
      {rows && rows.length === 0 && <p className="text-gray-600">ยังไม่มีประวัติ</p>}
      {rows && rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map(l => (
            <li key={l.id} className="rounded-lg border border-gray-200 p-3 text-sm">
              <p className="text-gray-600">{formatThaiDateTime(l.created_at)} · {l.actor_name ?? '-'} · <span className="font-semibold text-gray-900">{ENV_ACTION_LABEL[l.action]}</span></p>
              <p className="mt-0.5 break-words text-gray-900">{envLogText(l)}</p>
            </li>
          ))}
        </ul>
      )}
    </DialogShell>
  )
}
