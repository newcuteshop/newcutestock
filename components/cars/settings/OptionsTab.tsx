'use client'
// แท็บ "ตัวเลือก": บริการเสริมพร้อมราคา + ลูกค้ารู้จักร้านจากไหน
import { Megaphone, PackagePlus } from 'lucide-react'
import { LinesEditor } from '@/components/cars/kit/ui'
import { DEFAULT_CAR_SETTINGS } from '@/lib/cars'
import { GroupError, SectionCard, WordList, useSettings } from './parts'

export default function OptionsTab() {
  const { form, set, errors } = useSettings()
  return (
    <div className="space-y-4 sm:space-y-6">
      <SectionCard icon={PackagePlus} title="บริการเสริม" note="เลือกได้ตอนจอง ราคาต่อการเช่า 1 ครั้ง แก้ยอดในใบเช่าได้">
        <LinesEditor lines={form.extras} onChange={v => set('extras', v)} presets={DEFAULT_CAR_SETTINGS.extras} addLabel="เพิ่มบริการเสริม" />
        <GroupError text={errors.extras} />
        <p className="field-hint">แก้ราคาแล้วมีผลกับการจองใหม่เท่านั้น ใบเช่าเดิมใช้ราคาเดิม</p>
      </SectionCard>
      <SectionCard icon={Megaphone} title="ลูกค้ารู้จักร้านจาก" note="เลือกตอนจอง แล้วดูในรายงานได้ว่าลูกค้ามาจากช่องทางไหน">
        <WordList k="sources" item="ช่องทาง" placeholder="เช่น Google Maps" empty="ยังไม่มีช่องทาง รายงานจะบอกไม่ได้ว่าลูกค้ามาจากไหน" />
      </SectionCard>
    </div>
  )
}
