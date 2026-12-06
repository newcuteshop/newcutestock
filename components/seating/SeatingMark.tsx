import clsx from 'clsx'

// สัญลักษณ์ร้านผังงานแต่ง = โต๊ะกลม + จุดเก้าอี้ 6 ตัว + หมุดตำแหน่งเจาะกลางโต๊ะ บนแผ่นสีมุมมน
// (คู่กับ BrandMark / RentalMark / WeddingMark) — วาดใหม่ทั้งหมด รูปเรขาคณิตเรียบๆ
// ธีม "ไม้สักกับทองเหลือง": แผ่น brand-400 + เส้น/จุดสี on-primary (ตัวแปร CSS ของร้าน → ตาม data-shop ที่ครอบอยู่)
// แผ่นสีเดียว ไม่มีไล่สี ไม่มีเงา ไม่มีแอนิเมชัน · ตกแต่งล้วน aria-hidden · ใช้ได้ทั้ง server และ client · ไม่ใช้ id ใน SVG

const SIZES = {
  sm: 'h-8 w-8', // แถบบนมือถือ 32px
  md: 'h-10 w-10', // เมนูข้าง / ลิ้นชัก 40px
  lg: 'h-16 w-16', // การ์ดหน้าเลือกร้าน / หัวเอกสาร 64px
} as const

// เก้าอี้ 6 ตัวรอบโต๊ะ (รัศมี 21 จากกึ่งกลาง 32,32 ทุก 60°)
const SEATS = [0, 60, 120, 180, 240, 300].map(a => {
  const r = (a - 90) * (Math.PI / 180)
  return { cx: Math.round((32 + 21 * Math.cos(r)) * 10) / 10, cy: Math.round((32 + 21 * Math.sin(r)) * 10) / 10 }
})

export default function SeatingMark({ size = 'md', className }: { size?: keyof typeof SIZES; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={clsx('inline-block shrink-0 overflow-hidden rounded-[22%] bg-brand-400 text-[rgb(var(--c-on-primary))]', SIZES[size], className)}
    >
      <svg viewBox="0 0 64 64" className="block h-full w-full" focusable="false">
        <circle cx="32" cy="32" r="13" fill="none" stroke="currentColor" strokeWidth={3.2} />
        {SEATS.map(s => (
          <circle key={`${s.cx}-${s.cy}`} cx={s.cx} cy={s.cy} r={3.6} fill="currentColor" />
        ))}
        {/* หมุดตำแหน่งกลางโต๊ะ (หยดน้ำคว่ำ + รูกลาง) */}
        <path
          d="M32 40.5C28.6 36.6 26.5 33.6 26.5 30.8a5.5 5.5 0 0 1 11 0c0 2.8-2.1 5.8-5.5 9.7Z"
          fill="currentColor"
        />
        <circle cx="32" cy="30.8" r="2" className="fill-brand-400" />
      </svg>
    </span>
  )
}
