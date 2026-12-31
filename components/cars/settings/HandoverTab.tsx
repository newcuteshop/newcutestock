'use client'
// แท็บ "ส่ง-รับรถ": สิ่งที่พนักงานต้องทำทุกครั้ง คนส่งรถ จุดส่ง รูปถ่าย รายการตรวจ
import Link from 'next/link'
import { Camera, ClipboardCheck, ListChecks, MapPin, Users } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { DEFAULT_CAR_SHOP_NAME, HANDOVER_STEP_LABEL, handoverMissing, type HandoverStep } from '@/lib/cars'
import { checklistFor, photoSpotsOf } from '@/lib/carsContract'
import { placeName, readPlace } from '@/lib/carsPlace'
import PlaceCell from './PlaceCell'
import { NumField, SectionCard, WordList, useSettings } from './parts'

export default function HandoverTab({ canUsers }: { canUsers: boolean }) {
  const { live, form } = useSettings()
  const home = form.places.map(r => readPlace(r.text).at).find(Boolean) ?? null
  const photos = live.min_photos, spots = photoSpotsOf(live).length, checks = checklistFor(live, 'ev').length
  const how: Readonly<Record<HandoverStep, [out: string, back: string]>> = {
    id: ['ดูบัตรประชาชนและใบขับขี่ตัวจริง หน้าต้องตรงกับคนรับรถ ใบขับขี่ยังไม่หมดอายุ', ''],
    contract: ['ให้ลูกค้าสแกน QR อ่านและเซ็นบนมือถือตัวเอง หรือเซ็นบนเครื่องพนักงาน ก่อนมอบกุญแจ', ''],
    meter: ['จดตามหน้าปัดต่อหน้าลูกค้า', 'จดตามหน้าปัด ระบบคิดส่วนที่เกินหรือขาดให้'],
    photos: [`ถ่ายอย่างน้อย ${photos} รูป ให้เห็นรอยเดิมชัด`, `ถ่ายมุมเดิมอย่างน้อย ${photos} รูป เพื่อเทียบกับตอนส่ง`],
    checks: [`ตรวจทีละข้อ ${checks} ข้อ`, `ตรวจซ้ำ ${checks} ข้อ มีรอยใหม่หรือของขาดต้องบอกลูกค้าตอนนั้นเลย`],
    sign: ['ลูกค้าเซ็นว่ารับรถแล้ว ในลิงก์ของตัวเองหรือบนเครื่องพนักงาน', 'ลูกค้าเซ็นว่าคืนรถแล้ว ในลิงก์หรือบนเครื่องพนักงาน'],
  }
  // รายการมาจากเงื่อนไขจริงที่ใช้กันปิดงาน ไม่ได้พิมพ์ซ้ำ
  const film = { out: 'เดินช้าๆ 1 รอบ ให้เห็นรอยเดิม ก่อนมอบกุญแจ', done: 'เดินรอบรถแบบเดิมต่อหน้าลูกค้า เทียบกับตอนส่ง' }
  const duty = (title: string, to: 'out' | 'done', last: string) => (
    <div className="panel p-3 sm:p-4">
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-gray-700">
        {handoverMissing(to, {}, false, photos).map(k => <li key={k}><b className="font-semibold text-gray-900">{HANDOVER_STEP_LABEL[k]}</b> {how[k][to === 'out' ? 0 : 1]}</li>)}
        <li><b className="font-semibold text-gray-900">วิดีโอรอบคัน</b> {film[to]}</li>
        {to === 'out' && <li>ให้ลูกค้ากดแชร์ตำแหน่งในลิงก์ ถ้าไม่สะดวกให้เลือกเหตุผลแล้วไปต่อได้</li>}
        <li>{last}</li>
      </ol>
    </div>
  )

  return (
    <div className="space-y-4 sm:space-y-6">
      <SectionCard icon={ClipboardCheck} title="สิ่งที่พนักงานต้องทำทุกครั้ง" note="ทำบนมือถือที่เมนู ส่ง-รับรถ">
        <div className="grid gap-3 lg:grid-cols-2">
          {duty('ตอนส่งรถให้ลูกค้า', 'out', 'เก็บค่าเช่าที่ค้างและเงินประกัน แล้วจึงมอบกุญแจ')}
          {duty('ตอนรับรถคืน', 'done', 'สรุปค่าใช้จ่ายเพิ่มและคืนเงินประกันให้จบในวันนั้น')}
        </div>
        <DialogMessage tone="info" text="ข้อที่เป็นตัวหนาระบบบังคับ ถ้ายังทำไม่ครบจะปิดงานไม่ได้ ผู้จัดการข้ามได้คนเดียว โดยต้องใส่เหตุผล และระบบจดไว้ว่าใครข้าม" />
      </SectionCard>

      <SectionCard icon={Users} title="พนักงานส่ง-รับรถ" note="ชื่อที่เลือกได้ตอนมอบหมายงาน">
        <WordList k="staff" item="ชื่อ" placeholder="เช่น สมชาย ใจดี" empty="ยังไม่มีชื่อ เพิ่มชื่อคนส่งรถก่อน แล้วจะเลือกมอบหมายงานในใบเช่าได้" />
        <div className="panel space-y-2 p-3 text-sm text-gray-700 sm:p-4">
          <p className="font-semibold text-gray-900">ให้พนักงานเข้าระบบเองได้</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>เปิดเมนู <b>จัดการผู้ใช้</b> (อยู่ในร้าน NEWCUTE) แล้วกดเพิ่มผู้ใช้ หรือเลือกคนที่มีอยู่</li>
            <li>ที่หัวข้อ <b>{DEFAULT_CAR_SHOP_NAME}</b> เปิด <b>พนักงานส่ง-รับรถ</b> อย่างเดียว แล้วกดบันทึก</li>
            <li>ใส่ชื่อในรายการด้านบนให้ตรงกับชื่อผู้ใช้</li>
          </ol>
          <p>คนที่มีสิทธิ์นี้เห็นแค่เมนู ส่ง-รับรถ และเฉพาะงานช่วงนี้ ไม่เห็นรายการจองทั้งหมด การเงิน และรายงาน</p>
          {canUsers ? <Link href="/users" className="btn-secondary px-4"><Users {...ICON_SM} />เปิดหน้าจัดการผู้ใช้</Link> : <p>บัญชีของคุณเปิดหน้านั้นไม่ได้ ให้แอดมินเปิดสิทธิ์ให้</p>}
        </div>
      </SectionCard>

      <SectionCard icon={MapPin} title="จุดส่งและรับรถ" note="ปักหมุดไว้ครั้งเดียว ใบจองใหม่ที่เลือกจุดนี้จะมีแผนที่ให้เอง">
        <WordList k="places" item="จุดส่ง-รับ" placeholder="เช่น สนามบินดอนเมือง อาคาร 1" empty="ยังไม่มีจุดส่ง-รับ ตอนจองต้องพิมพ์เองทุกครั้ง" show={placeName} cell={p => <PlaceCell {...p} home={home} />} />
      </SectionCard>

      <SectionCard icon={Camera} title="รูปถ่ายรถ" note="ใช้เทียบก่อนส่งกับหลังคืน เป็นหลักฐานเรื่องรอยใหม่">
        <div className="sm:max-w-xs">
          <NumField k="min_photos" label="ต้องมีรูปอย่างน้อย" hint={photos === 0 ? 'ใส่ 0 = ปิดงานได้โดยไม่มีรูปเลย ไม่แนะนำ' : photos > spots ? `มากกว่ามุมที่ตั้งไว้ ${spots} มุม พนักงานต้องถ่ายรูปเพิ่มเองให้ครบ` : `จากมุมที่ตั้งไว้ ${spots} มุม · ใส่ได้ไม่เกิน 20`} />
        </div>
        <h3 className="field-label">มุมที่ต้องถ่าย</h3>
        <WordList k="photo_spots" item="มุมถ่ายรูป" placeholder="เช่น ล้อหน้าซ้าย" />
      </SectionCard>

      <SectionCard icon={ListChecks} title="รายการตรวจรถ" note="พนักงานติ๊กทีละข้อทั้งตอนส่งและตอนรับคืน">
        <p className="field-hint">ข้อที่มีคำว่า (รถไฟฟ้า) จะขึ้นเฉพาะรถที่ชาร์จไฟได้</p>
        <WordList k="checklist" item="ข้อตรวจ" placeholder="เช่น ร่มในรถ" />
      </SectionCard>
    </div>
  )
}
