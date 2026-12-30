'use client'
// แท็บ "ร้าน": ข้อมูลที่ลูกค้าเห็น ผู้ให้เช่าในสัญญา และ VAT
import { useRef, useState } from 'react'
import { ImagePlus, Loader2, PenLine, Receipt, ScrollText, Store, Trash2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import CarMark from '@/components/cars/CarMark'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import SignaturePad from '@/components/cars/kit/Signature'
import { DateField, SwitchRow } from '@/components/wedding/booking-form/fields'
import { DEFAULT_CAR_SHOP_NAME, dayPriceFor, isCompanyName, vatParts } from '@/lib/cars'
import { badIdNo } from '@/lib/carsContract'
import { uploadCarFile } from '@/lib/carsFiles'
import { carPublicUrl } from '@/lib/carsServer'
import { baht } from '@/lib/format'
import { newUuid } from '@/lib/products'
import { GroupError, SectionCard, TextField, useSettings } from './parts'
import { sampleRates } from './ruleExamples'

function LogoField() {
  const { form, set } = useSettings()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [broken, setBroken] = useState('')
  const url = carPublicUrl(form.logo_path)

  async function pick(file: File | undefined) {
    if (!file || busy) return
    setBusy(true)
    setError('')
    try {
      // ไม่ลบรูปเก่า: สัญญาที่เซ็นแล้วยังชี้ไฟล์โลโก้เดิม
      set('logo_path', await uploadCarFile('logo', newUuid(), file))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'อัปโหลดไม่สำเร็จ ลองเลือกรูปอีกครั้ง')
    } finally { setBusy(false) }
  }

  return (
    <div className="space-y-2">
      <p className="field-label">โลโก้ร้าน</p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-gray-200 bg-white">
          {busy ? <Loader2 {...ICON_SM} className="animate-spin text-gray-500" />
            // eslint-disable-next-line @next/next/no-img-element
            : url && broken !== url ? <img src={url} alt="โลโก้ร้าน" className="h-full w-full object-contain p-1" onError={() => setBroken(url)} />
              : <CarMark size="lg" />}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn-secondary px-4"><ImagePlus {...ICON_SM} />{busy ? 'กำลังอัปโหลด...' : form.logo_path ? 'เปลี่ยนโลโก้' : 'เลือกรูปโลโก้'}</button>
            {form.logo_path && <button type="button" disabled={busy} onClick={() => set('logo_path', '')} className="btn-danger-soft px-4"><Trash2 {...ICON_SM} />เอาโลโก้ออก</button>}
          </div>
          <p className="field-hint">{url && broken === url ? 'เปิดรูปโลโก้ไม่ได้ ลองเลือกรูปใหม่' : 'ใช้บนเมนู สัญญา และใบเสร็จ · พื้นหลังโปร่งใสจะกลายเป็นสีขาว · กดบันทึกหลังเลือกรูป'}</p>
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" tabIndex={-1} aria-hidden="true" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f) }} />
      <DialogMessage tone="err" text={error} />
    </div>
  )
}

export default function ShopTab() {
  const { form, set, errors, busy, live, boot } = useSettings()
  const price = dayPriceFor(sampleRates(boot.cars), 1), split = vatParts(price)
  const isCompany = isCompanyName(form.lessor_name)
  const missing = [
    !form.lessor_name.trim() && 'ชื่อผู้ให้เช่า', !form.lessor_id_no.trim() && 'เลขประจำตัว', !form.lessor_address.trim() && 'ที่อยู่', !form.phone.trim() && 'เบอร์โทรร้าน',
    isCompany && !form.signer.trim() && 'ผู้มีอำนาจลงนาม',
  ].filter(Boolean)
  const badId = !!form.lessor_id_no.trim() && badIdNo(form.lessor_id_no, true)

  return (
    <div className="space-y-4 sm:space-y-6">
      <SectionCard icon={Store} title="ข้อมูลร้าน" note="ลูกค้าเห็นบนใบเสร็จและเอกสารที่ส่งให้">
        <LogoField />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField k="shop_name" label="ชื่อร้าน" placeholder={DEFAULT_CAR_SHOP_NAME} hint={`ขึ้นบนเมนู หัวเอกสาร และหน้าลูกค้า · เว้นว่าง = ${DEFAULT_CAR_SHOP_NAME}`} />
          <TextField k="phone" label="เบอร์โทรร้าน" type="tel" inputMode="tel" placeholder="เช่น 0812345678" hint="ลูกค้าโทรเมื่อรถเสียหรือเกิดเหตุ จึงพิมพ์ในสัญญาด้วย" />
          <TextField k="line_id" label="LINE ของร้าน" placeholder="เช่น @carshop" />
          <TextField k="facebook" label="Facebook" placeholder="ชื่อเพจหรือลิงก์" />
          <TextField k="email" label="อีเมล" type="email" inputMode="email" placeholder="เช่น shop@example.com" hint="แบบสัญญาของ สคบ. มีช่องอีเมลร้าน" />
        </div>
      </SectionCard>

      <SectionCard icon={ScrollText} title="ผู้ให้เช่าในสัญญา" note="ต้องตรงกับบัตรประชาชน หรือหนังสือรับรองบริษัท">
        {missing.length > 0 && <DialogMessage tone="warn" text={`สัญญายังขาด: ${missing.join(' · ')}`} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField k="lessor_name" label="ชื่อผู้ให้เช่า" placeholder="ชื่อ-สกุล หรือชื่อบริษัท" hint="ต้องใส่ก่อนส่งสัญญาให้ลูกค้า" />
          <TextField k="lessor_id_no" label="เลขบัตรประชาชน / เลขผู้เสียภาษี" inputMode="numeric" placeholder="เลข 13 หลัก"
            hint={badId ? <span className="font-medium text-amber-800">เลขไม่ถูกต้อง ต้องมี 13 หลักและตรงกับบัตร ตรวจทีละตัวอีกครั้ง</span> : undefined} />
          <TextField k="lessor_address" label="ที่อยู่" rows={3} className="sm:col-span-2" placeholder="บ้านเลขที่ ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์" />
          <TextField k="signer" label="ผู้มีอำนาจลงนาม" placeholder="ชื่อ-สกุล" hint="ใส่เมื่อผู้ให้เช่าเป็นบริษัท" />
        </div>
      </SectionCard>

      <SectionCard icon={PenLine} title="ชื่อและลายเซ็นร้าน" note="เซ็นครั้งเดียว ระบบใส่ให้ในสัญญา ใบรับเงิน ใบตรวจรถ และหนังสือแจ้งชื่อผู้ขับ">
        <div className="grid gap-4 lg:grid-cols-2">
          <TextField k="sign_name" label="ชื่อผู้เซ็น" placeholder="ชื่อ-สกุล" hint="ไม่ใช้แล้ว = ลบชื่อและกดเซ็นใหม่ให้ช่องว่าง แล้วบันทึก" />
          <div className="space-y-2">
            <SignaturePad label="ลายเซ็น" value={form.sign_ink} disabled={busy} onChange={path => set('sign_ink', path)} />
            <GroupError text={errors.sign_ink} />
          </div>
        </div>
        <DialogMessage tone="info" text="พนักงานที่ออกเอกสารให้ลูกค้าจะได้เอกสารที่มีลายเซ็นนี้ ระบบจดชื่อคนที่กดไว้ทุกครั้ง สัญญาที่เซ็นไปแล้วไม่เปลี่ยน" />
      </SectionCard>

      <SectionCard icon={Receipt} title="ภาษีมูลค่าเพิ่ม (VAT)">
        <SwitchRow checked={form.vat} onChange={v => { set('vat', v); if (v && !form.vat_from) set('vat_from', boot.today) }} label="ร้านจดทะเบียน VAT แล้ว" sub="เปิดได้เฉพาะร้านที่มีใบ ภ.พ.20 เท่านั้น" />
        {form.vat && <DateField id="cs-vat-from" label="วันที่เริ่มจด VAT" value={form.vat_from} onChange={v => set('vat_from', v)} hint="ตามใบ ภ.พ.20 เงินที่รับก่อนวันนี้ไม่แยก VAT" className="sm:max-w-xs" />}
        <div className="panel space-y-1 p-3 text-sm text-gray-700">
          {live.vat ? (
            <>
              <p>ราคาที่กรอกในระบบคือราคาที่ <b>รวม VAT 7% แล้ว</b> สัญญาและใบเสร็จจะแยกยอดให้ลูกค้าเห็น</p>
              <p className="font-medium text-brand-800">เช่น ค่าเช่า {baht(price)} = ก่อน VAT {baht(split.base)} + VAT {baht(split.vat)}</p>
            </>
          ) : <p>ราคาที่กรอกคือราคาที่ลูกค้าจ่ายจริง สัญญาและใบเสร็จไม่มีบรรทัด VAT</p>}
          <p>ยอดเงินที่ลูกค้าจ่ายเท่าเดิมทั้งสองแบบ</p>
        </div>
      </SectionCard>
    </div>
  )
}
