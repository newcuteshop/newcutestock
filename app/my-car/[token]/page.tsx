import type { Metadata } from 'next'
import { headers } from 'next/headers'
import MyCarClient from '@/components/cars/portal/MyCarClient'
import Notice from '@/components/cars/portal/Notice'
import Shell, { shopName } from '@/components/cars/portal/Shell'
import ShopTabIcon from '@/components/theme/ShopTabIcon'
import { carName } from '@/lib/cars'
import { modelPhoto } from '@/lib/carModelPhotos'
import { CAR_HOST, myCarPath, type MyCarShop } from '@/lib/carsLink'
import { loadMyCar, type MyCarLoad } from '@/lib/carsLinkServer'
import { carPublicUrl } from '@/lib/carsServer'

// /my-car/<โทเคน> — ทุกสถานะ (ไม่พบ ปิด ยกเลิก) เป็นการ์ดในหน้านี้ ไม่ใช้ notFound() ; ข้อมูลต้องสดทุกครั้งที่เปิด
export const dynamic = 'force-dynamic'

type PageProps = { params: { token: string }; searchParams: { preview?: string | string[] } }

/** แอปแชตบางตัวพ่วงช่องว่างท้ายลิงก์มาด้วย */
const cleanToken = (raw: unknown) => String(raw ?? '').replace(/%20/g, ' ').trim().toLowerCase()
const shopOf = (r: MyCarLoad): MyCarShop | null => (!r.ok || r.view.state === 'none' ? null : r.view.state === 'ok' ? r.view.rent.shop : r.view.shop)

// ภาพตัวอย่างลิงก์ในแชต: รูปรถ → โลโก้ร้าน → รูปประจำร้าน กับรุ่นรถและชื่อร้านเท่านั้น (ไม่มีชื่อลูกค้า เบอร์ หรือเลขที่ใบเช่า)
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const r = await loadMyCar(cleanToken(params.token))
  const shop = shopOf(r), name = shopName(shop), car = r.ok && r.view.state === 'ok' ? r.view.rent.car : null
  const title = `รถเช่า${car ? ` ${carName(car)}` : ''} · ${name}`
  const description = 'กรอกข้อมูลผู้เช่า ดูรายละเอียดการเช่า อ่านและเซ็นสัญญา'
  const logo = carPublicUrl(shop?.logo_path), image = carPublicUrl(car?.photos[0]), sample = image ? null : modelPhoto(car)
  // รูปต้องเป็นที่อยู่เต็ม ; ใช้ชื่อเว็บที่เปิดอยู่ (ชื่อรายดีพลอยของ Vercel แอปแชตเปิดไม่ได้)
  const host = headers().get('host') || CAR_HOST, own = `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}${sample?.share ?? '/cars/share.png'}`
  return {
    title: { absolute: title }, description,
    openGraph: { type: 'website', locale: 'th_TH', title, description, images: [(sample ? '' : image || logo).startsWith('http') ? { url: image || logo } : { url: own, width: 1200, height: 630 }], siteName: name },
    twitter: { card: 'summary_large_image' },
    ...(logo ? { icons: { shortcut: [{ url: logo }], icon: [{ url: logo }], apple: [{ url: '/cars/apple-180.png', sizes: '180x180', type: 'image/png' }] } } : {}),
    applicationName: name, appleWebApp: { capable: true, title: name, statusBarStyle: 'default' },
    robots: { index: false, follow: false, nocache: true },
    referrer: 'no-referrer',
  }
}

export default async function MyCarPage({ params, searchParams }: PageProps) {
  const token = cleanToken(params.token)
  const r = await loadMyCar(token)
  if (!r.ok) return <Shell shop={null}><Notice kind={r.missing ? 'notReady' : 'error'} retryHref={r.missing ? undefined : myCarPath(encodeURIComponent(token))} /></Shell>
  const logo = carPublicUrl(shopOf(r)?.logo_path)
  return (
    <>
      <ShopTabIcon href={logo || '/cars/icon-192.png'} />
      <MyCarClient key={token} token={token} initial={r.view} preview={searchParams.preview === '1'} />
    </>
  )
}
