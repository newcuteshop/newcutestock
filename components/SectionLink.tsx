'use client'
// ลิงก์ไปส่วนหนึ่งในหน้าเดียวกัน (เช่น #low-stock) — เลื่อนไปเองโดยไม่เปลี่ยนที่อยู่หน้า
//   next/link กับ '#...' ในหน้าที่มี loading.tsx อาจโหลดหน้าใหม่แล้วค้างที่หัวหน้า
//   ลิงก์ <a href="#..."> ธรรมดาเพิ่มประวัติที่ Next ไม่รู้จัก → กดย้อนกลับจากหน้าอื่นแล้วหน้าไม่เปลี่ยน
import type { ReactNode } from 'react'

export default function SectionLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className={className}
      onClick={e => {
        const target = document.getElementById(href.slice(1))
        if (!target) return
        e.preventDefault()
        target.scrollIntoView({ block: 'start' })
        target.focus({ preventScroll: true })
      }}
    >
      {children}
    </a>
  )
}
