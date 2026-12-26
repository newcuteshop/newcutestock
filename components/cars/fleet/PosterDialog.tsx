'use client'
// ทำรูปโฆษณาให้รถ 1 คัน: แก้ข้อความ เลือกรูป/ราคา เห็นตัวอย่างทันที แล้วแชร์หรือบันทึกเป็น PNG
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { ClipboardCopy, Megaphone, RotateCcw } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { baht } from '@/lib/format'
import { imageUrlToDataUrl } from '@/lib/exportImage'
import { DEFAULT_CAR_SHOP_NAME, carTitle, rateLabel, type Car, type CarSettings } from '@/lib/cars'
import { carPublicUrl } from '@/lib/carsServer'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { Field } from '@/components/cars/kit/ui'
import { copyText } from '@/components/rental/booking/rpc'
import ImageExportBar, { ExportMessageBox, ExportResultView } from '@/components/wedding/docs/ImageExportBar'
import ScaledPreview from '@/components/wedding/docs/ScaledPreview'
import { useImageExport } from '@/components/wedding/docs/useImageExport'
import CarCover from './CarCover'
import ChipsEditor from './ChipsEditor'
import Poster, { type Shot } from './Poster'
import { splitFeatures } from './fleetModel'
import { MAX_CHIPS, MAX_RATES, MAX_SHOTS, POSTER_SIZE, posterCaption, posterDefaults, posterRates, type PosterKind, type PosterText } from './posterModel'

const EXTRA_CHIPS = ['รวมประกันภัย', 'ส่งรถถึงที่', 'มีเบาะนั่งเด็กให้เช่า']

/** รูปในถังสาธารณะ → data URL + สัดส่วน (ลิงก์ตรงๆ ทำให้รูปหายตอนแปลงเป็น PNG) ; โหลดไม่ได้ = null */
async function loadShot(path: string): Promise<Shot | null> {
  const src = await imageUrlToDataUrl(carPublicUrl(path), 5 * 1024 * 1024)
  if (!src) return null
  const img = new Image()
  img.src = src
  try { await img.decode() } catch { return null }
  return { src, ratio: img.naturalWidth / Math.max(1, img.naturalHeight) }
}

export default function PosterDialog({ car, settings, onClose }: { car: Car; settings: CarSettings; onClose(): void }) {
  const node = useRef<HTMLDivElement>(null)
  const [kind, setKind] = useState<PosterKind>('post')
  const [t, setT] = useState<PosterText>(() => posterDefaults(car, settings))
  const [photos, setPhotos] = useState<string[]>(() => car.photos.slice(0, 1))
  const [got, setGot] = useState<Record<string, Shot | null>>({})
  const [copied, setCopied] = useState('')
  const asked = useRef(new Set<string>())
  const set = (p: Partial<PosterText>) => { setT(v => ({ ...v, ...p })); setCopied('') }

  const need = [settings.logo_path, ...photos].filter(Boolean), needKey = need.join('|')
  const load = (paths: string[]) => paths.forEach(p => {
    if (asked.current.has(p)) return
    asked.current.add(p)
    void loadShot(p).then(s => setGot(g => ({ ...g, [p]: s })))
  })
  useEffect(() => { load(needKey.split('|').filter(Boolean)) }, [needKey])
  const failed = need.filter(p => got[p] === null)
  function retry() {
    failed.forEach(p => asked.current.delete(p))
    setGot(g => Object.fromEntries(Object.entries(g).filter(([, v]) => v)))
    load(failed)
  }
  const ready = need.every(p => got[p] !== undefined)
  const shots = photos.map(p => got[p]).filter((s): s is Shot => !!s)

  const shopName = settings.shop_name || DEFAULT_CAR_SHOP_NAME
  const rates = posterRates(car, t.rates)
  const exp = useImageExport({
    getNode: () => node.current, fileBase: `car-ad-${car.brand}-${car.model}-${kind}`, ready, pixelRatio: 1,
    signature: JSON.stringify([kind, t, rates, shopName, need, need.map(p => !!got[p])]),
  })
  const flip = <T,>(list: T[], x: T, max: number): T[] => (list.includes(x) ? list.filter(y => y !== x) : list.length < max ? [...list, x] : list)
  const text = (k: 'headline' | 'tagline' | 'lead' | 'contact' | 'foot', label: string, max: number, hint?: string) => (
    <Field label={label} hint={hint}>{p => <input {...p} className="input" value={t[k]} maxLength={max} onChange={e => set({ [k]: e.target.value })} />}</Field>
  )

  return (
    <CarDialog full title="รูปโฆษณา" subtitle={carTitle(car)} icon={<Megaphone {...ICON_SM} />} busy={exp.busy} onClose={onClose} footer={
      <>
        <ExportMessageBox message={exp.message} />
        <div className="mx-auto w-full max-w-xl"><ImageExportBar exp={exp} disabled={!ready} /></div>
      </>
    }>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start xl:gap-8">
        <div className="mx-auto w-full max-w-md space-y-3 lg:sticky lg:top-0" aria-live="off">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="ขนาดรูป">
            {(Object.keys(POSTER_SIZE) as PosterKind[]).map(k => <button key={k} type="button" className="chip-toggle min-w-0 px-1.5 text-xs sm:text-sm" aria-pressed={kind === k} onClick={() => setKind(k)}>{POSTER_SIZE[k].label}</button>)}
          </div>
          {failed.length > 0 && <div className="space-y-2"><DialogMessage tone="warn" text="โหลดรูปบางรูปไม่ได้ รูปโฆษณาจะไม่มีรูปนั้น" /><button type="button" className="btn-secondary w-full" onClick={retry}><RotateCcw {...ICON_SM} />โหลดรูปอีกครั้ง</button></div>}
          <ExportResultView exp={exp} alt={`รูปโฆษณา ${carTitle(car)}`} />
          <ScaledPreview className="rounded-lg border border-gray-200 bg-white" label="ตัวอย่างรูปโฆษณา">
            <Poster ref={node} kind={kind} text={t} rates={rates} shopName={shopName} logo={got[settings.logo_path]?.src ?? null} shots={shots} />
          </ScaledPreview>
        </div>

        <div className="min-w-0 space-y-5">
          {text('headline', 'หัวเรื่อง', 40)}
          {text('tagline', 'บรรทัดรอง', 60)}
          <fieldset className="space-y-2">
            <legend className="field-label">รูปรถ</legend>
            {car.photos.length === 0 ? <p className="text-sm text-gray-600">ยังไม่มีรูปรถ ระบบวาดรูปรถให้แทน ผู้จัดการเพิ่มรูปได้ที่หน้าแก้ข้อมูลรถ</p> : (
              <>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {car.photos.map((p, i) => {
                    const at = photos.indexOf(p)
                    return (
                      <button key={p} type="button" aria-pressed={at >= 0} aria-label={`รูปที่ ${i + 1}${at === 0 ? ' เป็นรูปใหญ่' : at > 0 ? ' เป็นรูปเล็ก' : ''}`} disabled={at < 0 && photos.length >= MAX_SHOTS} onClick={() => setPhotos(v => flip(v, p, MAX_SHOTS))}
                        className={clsx('relative overflow-hidden rounded-lg border-2 disabled:opacity-40', at >= 0 ? 'border-brand-600' : 'border-gray-200')}>
                        <CarCover path={p} alt="" className="aspect-[4/3] w-full" iconSize={24} />
                        {at >= 0 && <span className="absolute left-1 top-1 rounded-full bg-brand-700 px-2 text-xs font-semibold text-white">{at === 0 ? 'ใหญ่' : at}</span>}
                      </button>
                    )
                  })}
                </div>
                <p className="field-hint">รูปแรกที่เลือกเป็นรูปใหญ่ เพิ่มรูปเล็กได้อีก {MAX_SHOTS - 1} รูป (2 ถึง 3 รูปกำลังสวย) แตะซ้ำเพื่อเอาออก</p>
              </>
            )}
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="field-label">ราคาที่โชว์</legend>
            {car.rates.length === 0 ? <p className="text-sm text-amber-800">รถคันนี้ยังไม่ได้ตั้งราคา ในรูปจะเขียนว่าให้สอบถาม</p> : (
              <div className="flex flex-wrap gap-2">
                {car.rates.map((r, i) => <button key={r.min} type="button" className="chip-toggle" aria-pressed={t.rates.includes(i)} disabled={!t.rates.includes(i) && t.rates.length >= MAX_RATES} onClick={() => set({ rates: flip(t.rates, i, MAX_RATES) })}>{rateLabel(car.rates, i)} {baht(r.price)}</button>)}
              </div>
            )}
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="field-label">จุดเด่น (ไม่เกิน {MAX_CHIPS} คำ)</legend>
            <ChipsEditor value={t.chips} onChange={chips => set({ chips })} max={MAX_CHIPS} suggestions={Array.from(new Set([...splitFeatures(car.features), ...(car.km_per_day ? [] : ['ไม่จำกัดระยะทาง']), ...EXTRA_CHIPS]))} placeholder="พิมพ์จุดเด่นเอง" label="เพิ่มจุดเด่นในรูป" />
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            {text('lead', 'คำชวน', 30)}
            {text('contact', 'ช่องทางติดต่อ', 60, t.contact ? undefined : 'ยังไม่มีเบอร์หรือ LINE ของร้าน ใส่ถาวรได้ที่เมนูตั้งค่าร้าน')}
          </div>
          {text('foot', 'บรรทัดเล็กท้ายรูป', 160, 'เว้นว่างได้ ใช้รูปคนอื่นให้ใส่ชื่อเจ้าของภาพตรงนี้')}
          <div className="space-y-2">
            <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => void copyText(posterCaption(t, rates, shopName)).then(ok => setCopied(ok ? 'คัดลอกข้อความแล้ว วางคู่กับรูปตอนโพสต์ได้เลย' : 'คัดลอกไม่ได้ ลองกดอีกครั้ง'))}><ClipboardCopy {...ICON_SM} />คัดลอกข้อความสำหรับโพสต์</button>
            {copied && <DialogMessage tone={copied.startsWith('คัดลอกข้อความ') ? 'ok' : 'err'} text={copied} />}
          </div>
        </div>
      </div>
    </CarDialog>
  )
}
