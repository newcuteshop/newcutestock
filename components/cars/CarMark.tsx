import clsx from 'clsx'

// สัญลักษณ์ร้านเช่ารถ = รถ SUV มองจากด้านหน้า (ไฟหน้ากลมเป็นตา กระจังหน้ายิ้ม) บนแผ่นสองสี: ฟ้าน้ำทะเล + พื้นเขียว
// (คู่กับ BrandMark / RentalMark / WeddingMark / SeatingMark / AgendaMark) — วาดใหม่ทั้งหมด รูปเรขาคณิตเรียบๆ
// ธีม "ทะเลใส": แผ่น brand-400 + ตัวรถสี on-primary (ตัวแปร CSS ของร้าน → ตาม data-shop ที่ครอบอยู่) · พื้นถนน green-600 สีเดียวทุกร้าน
// สีเรียบ ไม่มีไล่สี ไม่มีเงา ไม่มีแอนิเมชัน · ตกแต่งล้วน aria-hidden · ใช้ได้ทั้ง server และ client · ไม่ใช้ id ใน SVG

const SIZES = {
  sm: 'h-8 w-8', // แถบบนมือถือ 32px
  md: 'h-10 w-10', // เมนูข้าง / ลิ้นชัก 40px
  lg: 'h-16 w-16', // การ์ดหน้าเลือกร้าน / หัวเอกสาร 64px
} as const

export default function CarMark({ size = 'md', className }: { size?: keyof typeof SIZES; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={clsx('inline-block shrink-0 overflow-hidden rounded-[22%] bg-brand-400 text-[rgb(var(--c-on-primary))]', SIZES[size], className)}
    >
      <svg viewBox="0 0 64 64" className="block h-full w-full" focusable="false">
        {/* เนินเขียว (พื้น) */}
        <path d="M0 47.5C18 43.5 46 43.5 64 47.5V64H0Z" className="fill-green-600" />
        {/* ราวหลังคา + กระจกมองข้าง + ล้อ */}
        <path d="M23.5 13.2H40.5" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
        <path d="M9.6 27.4H15M49 27.4H54.4" stroke="currentColor" strokeWidth={5} strokeLinecap="round" />
        <path d="M17.2 47V52.6M46.8 47V52.6" stroke="currentColor" strokeWidth={8.4} strokeLinecap="round" />
        {/* ตัวถัง: หลังคา → ฝากระโปรงหน้า */}
        <path
          d="M23.8 15.4H40.2C42.6 15.4 44.2 16.7 44.9 18.9L48.3 29.4C51 30.2 52.6 32.2 52.6 35V44.6C52.6 47 51 48.6 48.6 48.6H15.4C13 48.6 11.4 47 11.4 44.6V35C11.4 32.2 13 30.2 15.7 29.4L19.1 18.9C19.8 16.7 21.4 15.4 23.8 15.4Z"
          fill="currentColor"
        />
        {/* กระจกหน้า */}
        <path d="M24.9 19.6H39.1C40 19.6 40.6 20.1 40.9 20.9L43.2 28.4H20.8L23.1 20.9C23.4 20.1 24 19.6 24.9 19.6Z" className="fill-brand-100" />
        {/* ไฟหน้า + กระจังหน้า */}
        <circle cx="19.6" cy="37.6" r="3.7" className="fill-brand-50" />
        <circle cx="44.4" cy="37.6" r="3.7" className="fill-brand-50" />
        <path d="M27.6 38.6C30 41.4 34 41.4 36.4 38.6" fill="none" className="stroke-brand-300" strokeWidth={3} strokeLinecap="round" />
      </svg>
    </span>
  )
}
