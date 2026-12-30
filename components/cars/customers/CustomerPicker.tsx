'use client'
// เลือกลูกค้าเดิมหรือเพิ่มใหม่ (ฟอร์มจอง) — พิมพ์ชื่อ/เบอร์แล้วเลือกจากรายชื่อใต้ช่อง
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Ban, Loader2, Pencil, RefreshCw, Repeat, Search, UserPlus } from 'lucide-react'
import type { CarCustomer } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { bangkokTodayKey } from '@/lib/format'
import { ICON_SM } from '@/components/theme/icons'
import { CustomerBadges, tripsText } from './CustomerBits'
import CustomerDialog from './CustomerDialog'
import { licenseNote, missingForContract, presetFrom, searchTerm } from './customerModel'

const SHOW = 6

export default function CustomerPicker({ value, onChange, canManage, disabled, error, id }: {
  value: CarCustomer | null
  onChange(c: CarCustomer | null): void
  canManage: boolean
  disabled?: boolean
  error?: string | null
  id?: string                          // id ของช่องค้นหา (ให้ฟอร์มโฟกัสเมื่อยังไม่เลือก)
}) {
  const uid = useId()
  const inputId = id ?? uid
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ q: string; rows: CarCustomer[]; error: string } | null>(null)
  const [again, setAgain] = useState(0)
  const [dialog, setDialog] = useState<'new' | 'edit' | null>(null)
  const [today] = useState(bangkokTodayKey)
  const input = useRef<HTMLInputElement>(null)
  const changing = useRef(false)

  const term = searchTerm(q)
  const typed = term.length >= 2
  const ready = typed && found?.q === term

  useEffect(() => {
    if (term.length < 2) return
    let alive = true
    const t = setTimeout(async () => {
      const res = await carRpc<{ rows: CarCustomer[] }>('car_customers', { p_q: term })
      if (alive) setFound({ q: term, rows: res.ok ? res.data.rows : [], error: res.ok ? '' : res.error })
    }, 300)
    return () => { alive = false; clearTimeout(t) }
  }, [term, again])
  useEffect(() => { if (!value && changing.current) { changing.current = false; input.current?.focus() } }, [value])

  const pick = (c: CarCustomer) => { setQ(''); setFound(null); setDialog(null); onChange(c) }
  const lic = value && licenseNote(value, today)
  const missing = value ? missingForContract(value) : []

  return (
    <div>
      {value ? (
        <div className="panel space-y-3 p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <p className="flex flex-wrap items-center gap-2"><span className="font-semibold text-gray-900 break-words">{value.name}</span><CustomerBadges c={value} today={today} /></p>
              <p className="text-sm text-gray-600 tabular-nums break-words">{[value.phone, value.line && `LINE ${value.line}`, tripsText(value)].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary px-3" disabled={disabled} onClick={() => setDialog('edit')}><Pencil {...ICON_SM} />แก้ข้อมูล</button>
              <button type="button" className="btn-ghost px-3" disabled={disabled} onClick={() => { changing.current = true; onChange(null) }}><Repeat {...ICON_SM} />เปลี่ยนคน</button>
            </div>
          </div>
          {value.black && (
            <div className="alert-err" role="alert"><Ban {...ICON_SM} /><p className="min-w-0 break-words"><b>ลูกค้าติดบัญชีดำ</b>{value.black_reason ? ` เหตุผล: ${value.black_reason}` : ''} ถามผู้จัดการก่อนรับจอง</p></div>
          )}
          {lic && <div className="alert-warn"><AlertTriangle {...ICON_SM} /><p className="min-w-0 break-words">{lic.text}{lic.late ? ' ต้องใช้คนขับคนอื่น หรือรอต่ออายุก่อนรับรถ' : ''}</p></div>}
          {missing.length > 0 && <p className="text-xs text-gray-600">ยังขาด {missing.join(', ')} ลูกค้ากรอกเองในลิงก์ได้หลังบันทึกใบเช่า</p>}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="input-icon">
            <Search {...ICON_SM} />
            <input
              ref={input} id={inputId} type="search" className="input pl-11" placeholder="พิมพ์ชื่อหรือเบอร์โทรลูกค้า" aria-label="ค้นหาลูกค้า" autoComplete="off" maxLength={60}
              value={q} disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={error ? `${uid}-err` : undefined}
              onChange={e => setQ(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} // อยู่ในฟอร์มจอง: Enter ต้องไม่กลายเป็นกดบันทึก
            />
          </div>
          {typed && !ready && <p className="flex items-center gap-2 px-1 text-sm text-gray-600" role="status"><Loader2 {...ICON_SM} className="animate-spin" />กำลังค้นหา</p>}
          {ready && found.error && (
            <div className="alert-err" role="alert">
              <AlertTriangle {...ICON_SM} />
              <p className="min-w-0 flex-1 break-words">{found.error}</p>
              <button type="button" className="btn-secondary px-3" onClick={() => { setFound(null); setAgain(n => n + 1) }}><RefreshCw {...ICON_SM} />ลองใหม่</button>
            </div>
          )}
          {ready && !found.error && (
            <>
              <p className="px-1 text-xs text-gray-600" role="status">
                {found.rows.length === 0 ? 'ไม่พบลูกค้าเดิม เพิ่มเป็นลูกค้าใหม่ได้เลย' : found.rows.length > SHOW ? 'เจอหลายคน พิมพ์เพิ่มให้แคบลง' : 'แตะเพื่อเลือก'}
              </p>
              {found.rows.length > 0 && (
                <ul className="divide-y divide-gray-150 overflow-hidden rounded-lg border border-gray-200 bg-white">
                  {found.rows.slice(0, SHOW).map(c => (
                    <li key={c.id}>
                      <button type="button" disabled={disabled} onClick={() => pick(c)} className="block min-h-[56px] w-full px-3 py-2 text-left transition-colors active:bg-gray-100 [@media(hover:hover)]:hover:bg-gray-50">
                        <span className="flex flex-wrap items-center gap-2"><span className="font-medium text-gray-900 break-words">{c.name}</span><CustomerBadges c={c} today={today} /></span>
                        <span className="block text-sm text-gray-600 tabular-nums break-words">{[c.phone, c.line && `LINE ${c.line}`, tripsText(c)].filter(Boolean).join(' · ')}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <button type="button" className="btn-dashed w-full" disabled={disabled} onClick={() => setDialog('new')}>
            <UserPlus {...ICON_SM} /><span className="min-w-0 break-words">เพิ่มลูกค้าใหม่{q.trim() ? ` "${q.trim()}"` : ''}</span>
          </button>
        </div>
      )}
      {error && !value && <p id={`${uid}-err`} role="alert" className="mt-1 text-sm font-medium text-red-700">{error}</p>}
      {/* portal ออกนอกฟอร์มจอง: Enter ในช่องของลูกค้าต้องไม่ไปกดบันทึกใบจอง */}
      {dialog && createPortal(
        <CustomerDialog
          initial={dialog === 'edit' ? value : null}
          preset={dialog === 'new' ? presetFrom(q) : undefined}
          canManage={canManage}
          onClose={() => setDialog(null)}
          onSaved={c => pick(dialog === 'edit' ? { ...value, ...c } : c)}
        />,
        document.body,
      )}
    </div>
  )
}
