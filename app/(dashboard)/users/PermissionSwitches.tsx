'use client'
import { useRef } from 'react'
import { Check, Crown, Lock } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { commonMenus, menuCount, menusOfPermission, visibleNavItems } from '@/components/layout/Sidebar'
import {
  type Permissions, DEFAULT_PERMISSIONS, PERMISSION_DETAILS, PERMISSION_GROUPS, PERMISSION_LABELS, PERMISSION_NEEDS, SHOP_PERMISSION_KEYS,
} from '@/types'

// สวิตช์สิทธิ์ในหน้าจัดการผู้ใช้ แยกกลุ่มตามร้าน
// ชื่อเมนูใต้สวิตช์อ่านจากรายการเมนูจริง (components/layout/Sidebar.tsx) — เพิ่ม/เปลี่ยนชื่อเมนูแล้วหน้านี้เปลี่ยนตามเอง
type Key = keyof Permissions

export default function PermissionSwitches({
  permissions, role, isDisabled, whyDisabled, onToggle, onStaffSet,
}: {
  permissions: Permissions
  role: 'admin' | 'staff'
  isDisabled: (key: Key) => boolean
  whyDisabled: (key: Key) => string | null
  onToggle: (key: Key) => void
  onStaffSet?: () => void // เปิดชุดพนักงาน NEWCUTE ในครั้งเดียว
}) {
  const box = useRef<HTMLDivElement>(null)
  const isOpen = (shop: (typeof PERMISSION_GROUPS)[number]['shop']) => role === 'admin' || SHOP_PERMISSION_KEYS[shop].some(k => permissions[k])
  return (
    <div className="space-y-5" ref={box}>
      {/* 6 ร้านยาวหลายจอ: แตะชื่อร้านแล้วเลื่อนไปที่สวิตช์ของร้านนั้น */}
      <nav aria-label="ไปที่ร้าน" className="flex flex-wrap gap-2">
        {PERMISSION_GROUPS.map(({ shop, title }) => (
          <button key={shop} type="button" className={`btn-secondary px-3 text-sm ${isOpen(shop) ? 'border-brand-400 text-brand-800' : ''}`}
            onClick={() => box.current?.querySelector(`[data-shop="${shop}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>
            {isOpen(shop) && <Check {...ICON_XS} />}
            {title.replace(/ \(.*/, '')}
            {isOpen(shop) && <span className="sr-only"> เปิดสิทธิ์แล้ว</span>}
          </button>
        ))}
      </nav>
      {PERMISSION_GROUPS.map(({ shop, title, keys }) => {
        const seen = isOpen(shop) ? visibleNavItems(permissions, role, shop).length : 0
        const { everyone, adminOnly } = commonMenus(shop)
        return (
          <div key={shop} data-shop={shop} role="group" aria-label={title} className="scroll-mt-20">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <p aria-hidden="true" className="section-kicker min-w-0">{title}</p>
              <p className={`shrink-0 text-xs tabular-nums ${seen ? 'font-semibold text-brand-700' : 'text-gray-500'}`}>
                {seen ? `เห็น ${seen} จาก ${menuCount(shop)} เมนู` : 'ไม่เห็นร้านนี้'}
              </p>
            </div>
            {shop === 'newcute' && onStaffSet && !keys.some(k => DEFAULT_PERMISSIONS[k] && permissions[k]) && (
              <button type="button" className="btn-dashed mb-2 w-full" onClick={onStaffSet}>เปิดชุดพนักงาน (สินค้า สต๊อก ขาย บาร์โค้ด รายงาน)</button>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {keys.map(key => {
                const disabled = isDisabled(key)
                const why = whyDisabled(key)
                const menus = menusOfPermission(shop, key)
                const needs = PERMISSION_NEEDS[key]
                return (
                  <label key={key}
                    className={`panel flex items-start justify-between gap-3 px-4 py-3 min-h-[52px] ${
                      disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                    }`}>
                    <span className="min-w-0 text-xs text-gray-600">
                      <span className="block text-sm font-semibold text-gray-800">{PERMISSION_LABELS[key]}</span>
                      {menus.length > 0 && (
                        <span className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-medium text-gray-700">
                          {menus.map(({ href, label, icon: Icon }) => (
                            <span key={href} className="inline-flex items-center gap-1">
                              <Icon {...ICON_XS} />
                              {label}
                            </span>
                          ))}
                        </span>
                      )}
                      <span className="mt-1 block">{PERMISSION_DETAILS[key]}</span>
                      {needs && <span className="mt-0.5 block text-gray-500">{`เปิดแล้ว "${PERMISSION_LABELS[needs]}" จะเปิดให้ด้วย`}</span>}
                      {why && (
                        <span className="mt-1 flex items-center gap-1 text-gray-500">
                          <Lock {...ICON_XS} />
                          {why}
                        </span>
                      )}
                    </span>
                    {/* สวิตช์เปิด/ปิด: ตัวจริงยังเป็น checkbox (โปรแกรมอ่านจอ/คีย์บอร์ดใช้ได้เหมือนเดิม) ลายสวิตช์เป็นแค่หน้าตา */}
                    <span className="relative inline-flex shrink-0">
                      <input
                        type="checkbox"
                        checked={permissions[key]}
                        disabled={disabled}
                        onChange={() => onToggle(key)}
                        className="peer sr-only"
                      />
                      <span aria-hidden="true"
                        className="block h-7 w-12 rounded-full border border-gray-300 bg-gray-300 transition-colors peer-checked:border-brand-600 peer-checked:bg-brand-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600" />
                      <span aria-hidden="true"
                        className="pointer-events-none absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
                    </span>
                  </label>
                )
              })}
            </div>
            {/* เมนูที่ไม่มีสวิตช์ของตัวเอง */}
            {(everyone.length > 0 || adminOnly.length > 0) && (
              <p className="mt-2 text-xs text-gray-500">
                {everyone.length > 0 && <span className="block">{`ทุกคนที่มีสิทธิ์ในร้านนี้เห็น: ${everyone.join(', ')}`}</span>}
                {adminOnly.length > 0 && (
                  <span className="flex items-start gap-1">
                    <Crown {...ICON_SM} />
                    <span className="min-w-0">{`เฉพาะ Admin: ${adminOnly.join(', ')}`}</span>
                  </span>
                )}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
