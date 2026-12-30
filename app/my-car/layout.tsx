import type { Metadata } from 'next'
import { DEFAULT_CAR_SHOP_NAME } from '@/lib/cars'
import { MAIN_ORIGIN } from '@/lib/carsLink'
import NoManifest from '@/components/cars/portal/NoManifest'
import ShopThemeSync from '@/components/theme/ShopThemeSync'

// หน้าลูกค้าเช่ารถ /my-car/<โทเคน> — เปิดจากลิงก์ที่ร้านส่งทาง LINE ไม่ต้องมีบัญชี (แบบเดียวกับ /wedding-status)
// - ไม่มีประตูเข้าระบบ (lib/auth/entry-gate.ts และ middleware ข้ามให้แล้ว) — ห้ามเรียก notFound() ใต้โฟลเดอร์นี้ หน้า 404 รากมีประตูเข้าระบบ
// - ที่อยู่หน้านี้มีโทเคน: ไม่ให้ search engine เก็บ และไม่ส่งเป็น referrer ให้เว็บอื่น
export const metadata: Metadata = {
  title: { absolute: `รถเช่า · ${DEFAULT_CAR_SHOP_NAME}`, template: '%s' },
  description: 'กรอกข้อมูลผู้เช่า ดูรายละเอียดการเช่า อ่านและเซ็นสัญญา',
  applicationName: DEFAULT_CAR_SHOP_NAME, appleWebApp: { capable: true, title: DEFAULT_CAR_SHOP_NAME, statusBarStyle: 'default' },
  openGraph: { type: 'website', locale: 'th_TH', title: `รถเช่า · ${DEFAULT_CAR_SHOP_NAME}`, description: 'กรอกข้อมูลผู้เช่า ดูรายละเอียดการเช่า อ่านและเซ็นสัญญา', siteName: DEFAULT_CAR_SHOP_NAME, images: [{ url: `${MAIN_ORIGIN}/cars/share.png`, width: 1200, height: 630 }] },
  icons: { icon: [{ url: '/cars/icon-192.png', type: 'image/png' }], shortcut: ['/cars/icon-192.png'], apple: [{ url: '/cars/apple-180.png', sizes: '180x180', type: 'image/png' }] },
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

export default function MyCarLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-shop="car" className="flex min-h-screen min-h-[100dvh] flex-col bg-canvas">
      <ShopThemeSync shop="car" />
      <NoManifest />
      <a href="#my-car-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold">ข้ามไปเนื้อหา</a>
      {children}
    </div>
  )
}
