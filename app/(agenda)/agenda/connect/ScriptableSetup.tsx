'use client'
import type { ReactNode } from 'react'
import { AlertTriangle, ExternalLink, Loader2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { SCRIPTABLE_ADD_URL, SCRIPTABLE_APP_STORE_URL, SCRIPTABLE_SCRIPT_NAME } from '@/lib/agendaWidgetCode'
import CodeBox from './CodeBox'

const SIZES = [
  ['เล็ก', 'งานวันนี้ที่ใกล้ถึง 2–4 งาน'],
  ['กลาง', 'งานวันนี้และวันถัดไป พร้อมปุ่มเพิ่มงาน'],
  ['ใหญ่', 'ปฏิทิน งานวันนี้ครบทุกงาน และปุ่มเพิ่มงาน'],
  ['ใหญ่พิเศษ', 'ปฏิทินตัวใหญ่ขึ้น งานวันนี้ครบทุกงาน เห็นงานวันถัดไปมากขึ้น พร้อมสถานที่ (มีให้เลือกในไอโฟนที่รองรับ)'],
]

function Step({ n, title, children }: { n: number; title: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">{n}</span>
      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
        <p className="font-medium leading-relaxed text-gray-900">{title}</p>
        {children}
      </div>
    </li>
  )
}

const hint = 'text-sm leading-relaxed text-gray-600'

/** ขั้นตอนใส่ widget ด้วยแอป Scriptable — ทำบนไอโฟนเครื่องที่จะใช้ ; code = โค้ดที่เพิ่งสร้าง (แสดงครั้งเดียว) */
export default function ScriptableSetup({ code, creating, disabled, onCreate, onHide, note }: {
  code: string
  creating: boolean
  disabled: boolean
  onCreate: () => void
  onHide: () => void
  note: ReactNode
}) {
  return (
    <div className="space-y-5">
      <ol className="space-y-5">
        <Step n={1} title="ติดตั้งแอป Scriptable (ฟรี)">
          <a href={SCRIPTABLE_APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full sm:w-auto">
            <ExternalLink {...ICON_SM} />
            เปิดใน App Store
          </a>
        </Step>

        <Step n={2} title="สร้างโค้ดของคุณ แล้วคัดลอก">
          {note}
          {code ? (
            <div className="space-y-3">
              <div className="alert-warn">
                <AlertTriangle {...ICON_SM} />
                <p className="min-w-0">
                  โค้ดนี้เหมือนกุญแจของคุณ ใครมีก็เปิดตารางงานของคุณได้ทั้งหมด (อ่านรายละเอียด เพิ่ม แก้ และลบ) ห้ามส่งให้ใคร
                  และจะแสดงครั้งเดียว ถ้าหายให้สร้างใหม่
                </p>
              </div>
              <CodeBox label="โค้ด widget" value={code} />
              <button type="button" onClick={onHide} className="btn-secondary w-full sm:w-auto">วางเสร็จแล้ว ซ่อนโค้ด</button>
            </div>
          ) : (
            <>
              <p className={hint}>แต่ละคนต้องเข้าสู่ระบบด้วยชื่อของตัวเอง แล้วสร้างโค้ดของตัวเอง ห้ามใช้โค้ดร่วมกัน</p>
              <button type="button" onClick={onCreate} disabled={disabled} className="btn-primary min-h-[48px] w-full sm:w-auto">
                {creating && <Loader2 {...ICON_SM} className="animate-spin" />}
                สร้างโค้ด widget
              </button>
            </>
          )}
        </Step>

        <Step n={3} title="เปิดแอป Scriptable กดเครื่องหมาย + แล้ววางโค้ด">
          <a href={SCRIPTABLE_ADD_URL} className="btn-secondary w-full sm:w-auto">
            <ExternalLink {...ICON_SM} />
            เปิดหน้าใหม่ใน Scriptable
          </a>
          <p className={hint}>แตะค้างในหน้าว่างแล้วเลือก วาง (Paste) ให้หน้านั้นมีแค่โค้ดนี้อย่างเดียว</p>
          <p className={hint}>
            <b>เคยวางไว้แล้วและกำลังเปลี่ยนโค้ด:</b> ไม่ต้องเปิดหน้าใหม่ ให้เปิด {SCRIPTABLE_SCRIPT_NAME} อันเดิมในแอป Scriptable
            ลบโค้ดเก่าออกให้หมด วางโค้ดใหม่แทน แล้วกดปุ่มเล่น 1 ครั้ง widget เดิมจะใช้ได้เอง ไม่ต้องทำข้อ 4, 6 และ 7
          </p>
        </Step>

        <Step n={4} title={<>แตะชื่อด้านบน เปลี่ยนเป็น <b>{SCRIPTABLE_SCRIPT_NAME}</b></>} />

        <Step n={5} title="กดปุ่มเล่น (รูปสามเหลี่ยม) 1 ครั้ง">
          <p className={hint}>จะเห็นตัวอย่าง widget พร้อมงานของคุณ ปิดตัวอย่าง แล้วกลับไปหน้าจอโฮม</p>
        </Step>

        <Step n={6} title="เพิ่ม widget ของ Scriptable ที่หน้าจอโฮม">
          <p className={hint}>
            แตะค้างที่ว่างบนหน้าจอ กด <b>แก้ไข</b> มุมซ้ายบน เลือก <b>เพิ่มวิดเจ็ต</b> (บางรุ่นเป็นเครื่องหมาย +)
            ค้นหา Scriptable แล้วเลือกขนาดที่ชอบ
          </p>
          <dl className="panel divide-y divide-gray-200 px-3 text-sm">
            {SIZES.map(([size, what]) => (
              <div key={size} className="flex gap-3 py-2">
                <dt className="w-20 shrink-0 font-medium text-gray-900">{size}</dt>
                <dd className="min-w-0 text-gray-600">{what}</dd>
              </div>
            ))}
          </dl>
          <p className={hint}>
            ใส่ที่หน้าจอล็อกก็ได้: แตะค้างที่หน้าจอล็อก กด <b>กำหนดเอง</b> เลือกหน้าจอล็อก เพิ่มวิดเจ็ต Scriptable
            แล้วแตะ widget นั้นเพื่อเลือก Script เป็น {SCRIPTABLE_SCRIPT_NAME} (โชว์งานถัดไป หรือจำนวนงานวันนี้)
          </p>
        </Step>

        <Step n={7} title={<>แตะค้างที่ widget เลือก <b>แก้ไขวิดเจ็ต</b> แล้วเลือกช่อง Script เป็น <b>{SCRIPTABLE_SCRIPT_NAME}</b></>}>
          <p className={hint}>เสร็จแล้ว แตะ widget เข้าตารางงานได้เลย ไม่ต้องใส่รหัส</p>
        </Step>
      </ol>

      <p className="text-[13px] leading-relaxed text-gray-500">
        iPhone เป็นคนเลือกเองว่าจะอัปเดต widget เมื่อไร งานที่เพิ่งเพิ่มหรือแก้จึงอาจขึ้นช้าไปหลายนาที
        อยากเห็นทันที ให้แตะปุ่ม ↻ บน widget ขนาดใหญ่หรือใหญ่พิเศษ รอสักครู่ ปุ่มจะเปลี่ยนเป็น ✓ สีเขียวพร้อมเวลา (แอป Scriptable รุ่น 1.8 ขึ้นไป)
      </p>
      <p className="text-[13px] leading-relaxed text-gray-500">
        ถ้า widget ขึ้นเป็นแผ่นขาวว่าง ให้เปิดแอป Scriptable กด {SCRIPTABLE_SCRIPT_NAME} 1 ครั้ง แล้วรอ widget อัปเดต
        ถ้ายังขาวอยู่ ให้แตะค้างที่ widget เลือก แก้ไขวิดเจ็ต แล้วพิมพ์เลข 5 ในช่อง Parameter จะได้แบบสำรอง (วันที่มีงานเป็นพื้นสีแทนจุด งานละ 1 บรรทัด)
      </p>
      <p className="text-[13px] leading-relaxed text-gray-500">
        ถ้าตั้งไอคอนของ iPhone เป็นแบบใสหรือย้อมสี แล้วตัวหนังสือบน widget อ่านยาก ให้แตะค้างหน้าจอโฮม กด แก้ไข &gt; กำหนดเอง
        แล้วเลือกแบบสว่าง มืด หรืออัตโนมัติแทน
      </p>
    </div>
  )
}
