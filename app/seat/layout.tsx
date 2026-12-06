import type { Metadata } from 'next'
import ShopThemeSync from '@/components/theme/ShopThemeSync'

// หน้าแขกของร้านผังงานแต่ง /seat/** — แขกเปิดจาก QR หน้างาน / ลิงก์ส่วนตัวทาง LINE / QR บนโต๊ะ ไม่ต้องมีบัญชี
// - ไม่มีประตูเข้าระบบ (EntryGate) ไม่มีเมนูหลังร้าน: middleware ข้ามเส้นทางนี้ และสคริปต์ใน <head> ข้าม /seat แล้ว (lib/auth/entry-gate.ts)
//   ห้ามใส่ EntryGate / เรียก notFound() ในหน้าใต้โฟลเดอร์นี้ (หน้า 404 รากมีประตูเข้าระบบ) — ใช้การ์ด Notice แทน
// - ไม่ให้ search engine เก็บ และไม่ส่งที่อยู่หน้านี้ (มีรหัสลิงก์) เป็น referrer ให้เว็บอื่น
// - ชื่อแท็บตั้งเต็มในแต่ละหน้า (absolute — ไม่มีคำว่า NEWCUTE)
// - data-shop="seating" ใน HTML จากเซิร์ฟเวอร์ → ธีมไม้สักกับทองเหลืองแม้ปิด JavaScript ; ปิด JavaScript เห็นหัวหน้า + คำแนะนำให้เปิด
// - ภาษาไทยเท่านั้น (บอสสั่ง 06/12/2569 "ลิ้งค์หาโต๊ะ คำต่างๆให้มีเฉพาะภาษาไทยเท่านั้น") — ไม่มีปุ่มสลับภาษา ไม่มีข้อความอังกฤษ
export const metadata: Metadata = {
  title: { absolute: 'หาโต๊ะของคุณ', template: '%s' },
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
  // ชื่อตอน "เพิ่มลงหน้าจอโฮม" เป็นภาษาไทย (แทน NEWCUTE ของแอปหลังร้าน)
  applicationName: 'หาโต๊ะ',
  appleWebApp: { capable: true, title: 'หาโต๊ะ', statusBarStyle: 'default' },
}

export default function SeatLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-shop="seating" lang="th" className="flex min-h-screen min-h-[100dvh] flex-col bg-canvas pl-safe pr-safe">
      <ShopThemeSync shop="seating" />
      <a
        href="#seat-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm"
      >
        ข้ามไปเนื้อหา
      </a>
      <noscript>
        <p className="mx-4 mt-3 rounded-lg bg-amber-50 px-4 py-3 text-center text-[15px] text-amber-800">
          กรุณาเปิดจาวาสคริปต์ในเบราว์เซอร์เพื่อค้นหาโต๊ะ
        </p>
      </noscript>
      {children}
    </div>
  )
}
