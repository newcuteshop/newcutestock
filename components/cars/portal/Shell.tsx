// ===== โครงหน้าลูกค้าเช่ารถ: แถบบน (โลโก้ ชื่อร้าน ปุ่มโทร/LINE) + เนื้อหา + ท้ายหน้า =====
// ใช้ได้ทั้ง server และ client component ; ไม่รู้ว่าร้านไหน (ลิงก์ผิด/โหลดไม่ได้) = แสดงแค่ "เช่ารถ"
import type { ReactNode } from 'react'
import ContactButtons, { type ContactInfo } from '@/components/book/ContactButtons'
import { safeHttpUrl } from '@/components/book/links'
import CarMark from '@/components/cars/CarMark'
import WeddingLogo from '@/components/theme/WeddingLogo'
import { DEFAULT_CAR_SHOP_NAME } from '@/lib/cars'
import type { MyCarShop } from '@/lib/carsLink'
import { carPublicUrl } from '@/lib/carsServer'

/** ร้านกรอกช่อง LINE เป็นลิงก์หรือเป็นไอดีก็ได้ */
export function shopContact(shop: MyCarShop): ContactInfo {
  const url = safeHttpUrl(shop.line_id)
  return { phone: shop.phone, line_id: url ? null : shop.line_id, line_url: url, facebook_url: shop.facebook }
}
export const shopName = (shop: MyCarShop | null) => shop?.shop_name.trim() || DEFAULT_CAR_SHOP_NAME

export default function Shell({ shop, children }: { shop: MyCarShop | null; children: ReactNode }) {
  return (
    <>
      <header className="surface-topbar sticky top-0 pt-safe">
        <div className="mx-auto flex min-h-[56px] max-w-[40rem] items-center gap-2.5 px-4 py-1.5">
          <WeddingLogo src={carPublicUrl(shop?.logo_path)} className="max-h-10 max-w-[72px] rounded-lg" slot="h-10" fallback={<CarMark size="md" />} />
          <p className="line-clamp-2 min-w-0 flex-1 break-words text-base font-extrabold leading-tight text-gray-900">{shop ? shopName(shop) : 'เช่ารถ'}</p>
          {shop && <ContactButtons contact={shopContact(shop)} compact className="shrink-0" />}
        </div>
      </header>
      <main id="my-car-main" className="mx-auto w-full max-w-[40rem] flex-1 px-3 py-4 sm:px-4 sm:py-6">{children}</main>
      <footer className="pb-safe">
        {shop && (
          <div className="mx-auto max-w-[40rem] space-y-3 px-4 pb-6 pt-2">
            <p className="break-words text-sm text-gray-600">สอบถามหรือแจ้งเรื่องกับ {shopName(shop)}</p>
            <ContactButtons contact={shopContact(shop)} />
          </div>
        )}
      </footer>
    </>
  )
}
