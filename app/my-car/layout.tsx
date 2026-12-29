import type { Metadata } from 'next'
import ShopThemeSync from '@/components/theme/ShopThemeSync'

// หน้าลูกค้าเช่ารถ /my-car/<โทเคน> — เปิดจากลิงก์ที่ร้านส่งทาง LINE ไม่ต้องมีบัญชี (แบบเดียวกับ /wedding-status)
// - ไม่มีประตูเข้าระบบ (lib/auth/entry-gate.ts และ middleware ข้ามให้แล้ว) — ห้ามเรียก notFound() ใต้โฟลเดอร์นี้ หน้า 404 รากมีประตูเข้าระบบ
// - ที่อยู่หน้านี้มีโทเคน: ไม่ให้ search engine เก็บ และไม่ส่งเป็น referrer ให้เว็บอื่น
export const metadata: Metadata = {
  title: { absolute: 'รถเช่า', template: '%s' },
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

export default function MyCarLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-shop="car" className="flex min-h-screen min-h-[100dvh] flex-col bg-canvas">
      <ShopThemeSync shop="car" />
      <a href="#my-car-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold">ข้ามไปเนื้อหา</a>
      {children}
    </div>
  )
}
