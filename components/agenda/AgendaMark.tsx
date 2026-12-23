import clsx from 'clsx'

// สัญลักษณ์ตารางงานของฉัน = หน้าปฏิทิน (ห่วงคู่บน + แถบหัว) มีเครื่องหมายถูกกลางหน้า บนแผ่นสีมุมมน
// (คู่กับ BrandMark / RentalMark / WeddingMark / SeatingMark) — วาดใหม่ทั้งหมด รูปเรขาคณิตเรียบๆ
// ธีม "คราม–ไอริส": แผ่น brand-400 + เส้นสี on-primary (ตัวแปร CSS ของร้าน → ตาม data-shop ที่ครอบอยู่)
// แผ่นสีเดียว ไม่มีไล่สี ไม่มีเงา ไม่มีแอนิเมชัน · ตกแต่งล้วน aria-hidden · ใช้ได้ทั้ง server และ client · ไม่ใช้ id ใน SVG

const SIZES = {
  sm: 'h-8 w-8', // แถบบนมือถือ 32px
  md: 'h-10 w-10', // เมนูข้าง / ลิ้นชัก 40px
  lg: 'h-16 w-16', // การ์ดหน้าเลือกร้าน 64px
} as const

export default function AgendaMark({ size = 'md', className }: { size?: keyof typeof SIZES; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={clsx('inline-block shrink-0 overflow-hidden rounded-[22%] bg-brand-400 text-[rgb(var(--c-on-primary))]', SIZES[size], className)}
    >
      <svg viewBox="0 0 64 64" className="block h-full w-full" focusable="false">
        {/* หน้าปฏิทิน + เส้นใต้แถบหัว + ห่วงคู่ */}
        <rect x="13.5" y="16.5" width="37" height="35" rx="6" fill="none" stroke="currentColor" strokeWidth={3.2} />
        <path d="M13.5 26.5H50.5M23.5 12.5V20M40.5 12.5V20" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" />
        {/* งานเสร็จ */}
        <path d="M24.8 39.4L30 44.4L39.8 34.2" fill="none" stroke="currentColor" strokeWidth={3.8} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}
