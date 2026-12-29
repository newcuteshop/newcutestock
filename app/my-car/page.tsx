import Notice from '@/components/cars/portal/Notice'
import Shell from '@/components/cars/portal/Shell'
import ShopTabIcon from '@/components/theme/ShopTabIcon'

// /my-car (ลิงก์ไม่มีรหัส) — บอกให้เปิดลิงก์ที่ร้านส่ง ไม่พาไปหน้าเข้าสู่ระบบ
export default function MyCarIndex() {
  return <><ShopTabIcon href="/cars/icon-192.png" /><Shell shop={null}><Notice kind="short" /></Shell></>
}
