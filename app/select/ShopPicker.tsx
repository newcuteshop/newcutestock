import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { ArrowRight, Check } from 'lucide-react'
import type { ShopAccess } from '@/lib/auth/permissions'
import { AGENDA_SHOP_KIND, AGENDA_SHOP_NAME } from '@/lib/agenda'
import { CAR_SHOP_KIND } from '@/lib/cars'
import { SEATING_SHOP_KIND } from '@/lib/seating'
import { WEDDING_SHOP_KIND } from '@/lib/wedding'
import BrandMark from '@/components/theme/BrandMark'
import RentalMark from '@/components/theme/RentalMark'
import WeddingMark from '@/components/theme/WeddingMark'
import WeddingLogo from '@/components/theme/WeddingLogo'
import SeatingMark from '@/components/seating/SeatingMark'
import AgendaMark from '@/components/agenda/AgendaMark'
import CarMark from '@/components/cars/CarMark'
import { nameFits } from './shopName'
import './select.css'

// หน้าเลือกร้าน: การ์ดของร้านที่เข้าได้ 2–6 ร้าน — บอสสั่ง 23/12/2569 "ฟิกอยู่ในหน้าเดียว ไม่ต้องมีให้เลื่อนขึ้นลง"
// ขนาด/การเรียงทั้งหมดอยู่ใน select.css (จอกว้าง = แถวเดียวทุกร้าน, 6 ร้านบนจอที่ไม่กว้างพอ = 3 ใบ × 2 แถว · จอตั้ง/มือถือ = แถวเต็มความกว้าง · จอเตี้ย = การ์ดเล็ก 2 คอลัมน์)
// ไฟล์นี้ไม่อ่านฐานข้อมูล (page.tsx ส่งชื่อ/โลโก้มา) · ปุ่มออกจากระบบส่งมาเป็น logout

type Shop = {
  key: 'newcute' | 'rental' | 'wedding' | 'seating' | 'agenda' | 'car'
  href: string
  mark: ReactNode
  name: string
  kind: string
  works: readonly string[] // งานหลักของร้าน (แสดงเฉพาะจอที่มีที่)
  latin?: boolean          // ชื่อภาษาอังกฤษตัวใหญ่ → เว้นช่องไฟตัวอักษรแบบโลโก้ NEWCUTE
}

export default function ShopPicker({
  who, access, rentalName, weddingName, weddingLogoUrl, seatingName, seatingLogoUrl, carName, carLogoUrl, logout,
}: {
  who: string
  access: ShopAccess
  rentalName: string
  weddingName: string
  weddingLogoUrl: string
  seatingName: string
  seatingLogoUrl: string
  carName: string
  carLogoUrl: string
  logout: ReactNode
}) {
  const all: Shop[] = [
    {
      key: 'newcute',
      href: '/dashboard',
      mark: <BrandMark size="lg" className="sel-mark" />,
      name: 'NEWCUTE',
      kind: 'ร้านขายเสื้อผ้า',
      works: ['สต๊อกสินค้า', 'บันทึกการขาย', 'รายงาน'],
      latin: true,
    },
    {
      key: 'rental',
      href: '/rental',
      mark: <RentalMark size="lg" className="sel-mark" />,
      name: rentalName,
      kind: 'ร้านเช่าชุด',
      works: ['การจอง', 'รับ-คืนชุด', 'ปฏิทินชุด', 'การเงิน'],
    },
    {
      key: 'wedding',
      href: '/wedding',
      // มีโลโก้ร้าน = โลโก้จริง ; ไม่มี/โหลดไม่ได้ = สัญลักษณ์เดิมของร้าน
      mark: <WeddingLogo src={weddingLogoUrl} className="sel-logo" fallback={<WeddingMark size="lg" className="sel-mark" />} />,
      name: weddingName,
      kind: WEDDING_SHOP_KIND,
      works: ['ปฏิทินงาน', 'การจอง', 'ทีมงาน', 'ส่งงาน'],
    },
    {
      key: 'seating',
      href: '/seating',
      mark: <WeddingLogo src={seatingLogoUrl} className="sel-logo" fallback={<SeatingMark size="lg" className="sel-mark" />} />,
      name: seatingName,
      // "ผังที่นั่งงานแต่ง · QR หาโต๊ะ" → ท่อนแรก (QR หาโต๊ะ อยู่ในงานหลักแล้ว — การ์ดแคบไม่ขึ้นบรรทัดใหม่)
      kind: SEATING_SHOP_KIND.split(' · ')[0],
      works: ['จัดผังโต๊ะ', 'รายชื่อแขก', 'QR หาโต๊ะ', 'เช็คอินหน้างาน', 'พิมพ์ป้าย'],
    },
    {
      key: 'agenda',
      href: '/agenda',
      mark: <AgendaMark size="lg" className="sel-mark" />,
      name: AGENDA_SHOP_NAME,
      kind: AGENDA_SHOP_KIND,
      works: ['ปฏิทินงาน', 'จดรายละเอียด', 'ติ๊กงานเสร็จ', 'widget ไอโฟน'],
    },
    {
      key: 'car',
      href: '/cars',
      mark: <WeddingLogo src={carLogoUrl} className="sel-logo" fallback={<CarMark size="lg" className="sel-mark" />} />,
      name: carName,
      // ท่อนแรกของประเภทร้าน (ที่เหลืออยู่ในงานหลักแล้ว — การ์ดแคบไม่ขึ้นบรรทัดใหม่)
      kind: CAR_SHOP_KIND.split(' · ')[0],
      works: ['ส่ง-รับรถ', 'สัญญาเช่า', 'ปฏิทินรถ', 'การเงิน'],
    },
  ]
  const shops = all.filter(s => access[s.key])
  const fits = nameFits(shops.map(s => s.name))

  return (
    <main className="sel" data-n={shops.length} style={{ '--sel-n': shops.length } as CSSProperties}>
      <header className="sel-head">
        <h1 className="sel-title">เลือกร้านที่ต้องการจัดการ</h1>
        <p className="sel-hello">
          <span>สวัสดี {who}</span>
          {/* บรรทัดเดียวเสมอ: จอที่ไม่มีที่ คำแนะนำนี้หลบไปทั้งท่อน (select.css .sel-hello) */}
          <span>&nbsp;— เปลี่ยนร้านได้ภายหลังจากเมนู &quot;เปลี่ยนร้าน&quot;</span>
        </p>
      </header>

      <ul className="sel-list" aria-label="ร้านที่เข้าได้">
        {shops.map((s, i) => (
          // data-shop บน li = การ์ดใบนั้นใช้สีของร้านตัวเองทั้งใบ (แถบบน/โลโก้/ปุ่ม/เส้น/เงา/แถบแสง) — เห็นทันทีว่าคนละร้าน
          <li key={s.key} className="sel-item" data-shop={s.key} style={{ '--sel-one': fits[i].one, '--sel-two': fits[i].two } as CSSProperties}>
            {/* ทั้งการ์ดเป็นลิงก์เดียว (พื้นที่แตะใหญ่) · .lift-hover .lift-card = ชี้เมาส์แล้วยก 4px + เงา + แถบแสงวิ่งผ่าน (app/globals.css) */}
            <Link href={s.href} className="sel-card lift-hover lift-card">
              <span className="sel-pic">{s.mark}</span>
              <span className={clsx('sel-name', s.latin && 'tracking-wide')}>{s.name}</span>
              {/* ชื่อร้านตรงกับประเภทร้าน (ค่าเริ่มต้น "ร้านเช่าชุด") → ไม่แสดงซ้ำ แต่คงแถวไว้ให้ตรงกันทุกใบ */}
              <span className="sel-kind">{s.kind.trim() !== s.name.trim() && s.kind}</span>
              <span className="sel-works">
                {s.works.map((w, k) => (
                  <span key={w} className="sel-work">
                    <Check strokeWidth={2.25} aria-hidden="true" />
                    {w}
                    {k < s.works.length - 1 && <span className="sr-only">, </span>}
                  </span>
                ))}
              </span>
              {/* ปุ่มเป็นของตกแต่ง (ทั้งการ์ดเป็นลิงก์อยู่แล้ว) → ซ่อนจากโปรแกรมอ่านจอ · จอเล็กเหลือเฉพาะลูกศร */}
              <span className="sel-go" aria-hidden="true">
                <span className="sel-go-text">เข้าสู่ร้าน</span>
                <ArrowRight strokeWidth={2} />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="sel-foot">{logout}</div>
    </main>
  )
}
