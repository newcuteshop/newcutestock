'use client'
// ===== ตัวรูปโฆษณา (กล่อง HTML ขนาดจริง 1080 px ที่แปลงเป็น PNG) =====
// สีของร้านเช่ารถ + เขียว + เหลือง ; รูป/โลโก้ต้องเป็น data URL ; ไม่มีรูปก็ได้ (วาดรถให้)
// รูปรถวางชิดล่างเต็มความกว้างตามสัดส่วนจริง → เห็นรถครบคัน ส่วนบนไล่สีให้ชื่อรถอ่านออกเสมอ
import { forwardRef, useEffect, useRef, type ReactNode } from 'react'
import clsx from 'clsx'
import { CarFront, Check } from 'lucide-react'
import CarMark from '@/components/cars/CarMark'
import { POSTER_SIZE, type PosterKind, type PosterRate, type PosterText } from './posterModel'

export interface Shot { src: string; ratio: number }

/** ข้อความบรรทัดเดียวที่ย่อตัวเองให้พอดีความกว้าง */
function Fit({ text, max, width, className, children }: { text: string; max: number; width: number; className?: string; children?: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let alive = true
    const fit = () => {
      const el = ref.current
      if (!el || !alive) return
      el.style.fontSize = `${max}px`
      const w = el.offsetWidth
      if (w > width) el.style.fontSize = `${Math.floor((max * width) / w)}px`
    }
    fit()
    void document.fonts?.ready.then(fit) // ฟอนต์ตัวหนามาทีหลัง ความกว้างเปลี่ยน
    return () => { alive = false }
  }, [text, max, width])
  return <span ref={ref} className={clsx('inline-block shrink-0 whitespace-pre', className)} style={{ fontSize: max }}>{children ?? text}</span>
}

const Poster = forwardRef<HTMLDivElement, { kind: PosterKind; text: PosterText; rates: PosterRate[]; shopName: string; logo: string | null; shots: Shot[] }>(
  function Poster({ kind, text: t, rates, shopName, logo, shots }, ref) {
    const story = kind === 'story', [main, ...small] = shots
    const cols = rates.length <= 4 ? Math.max(1, rates.length) : 3
    const cell = (1000 - (cols - 1) * 16) / cols
    return (
      <div ref={ref} data-shop="car" className="relative flex flex-col overflow-hidden bg-white font-sans text-gray-900" style={{ width: 1080, height: POSTER_SIZE[kind].h, lineHeight: 1.25 }}>
        <div className="relative min-h-0 flex-1 overflow-hidden bg-brand-200">
          {main ? (
            <div className="absolute bottom-0 left-0 max-h-full w-full overflow-hidden" style={{ aspectRatio: String(Math.min(main.ratio, story ? 1.5 : 1.7)) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={main.src} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-x-0 top-0" style={{ height: '46%', background: 'linear-gradient(to bottom, rgb(var(--c-brand-200)) 25%, rgb(var(--c-brand-200) / 0) 100%)' }} />
            </div>
          ) : (
            <>
              <div className="absolute inset-x-0 bottom-0 h-[90px] bg-green-600" />
              <div className="absolute inset-x-0 bottom-[34px] flex justify-center text-gray-900"><CarFront size={story ? 640 : 500} strokeWidth={1.1} aria-hidden="true" /></div>
            </>
          )}
          <div className="relative px-10" style={{ paddingTop: story ? 150 : 34 }}>
            <div className="flex items-center" style={{ height: story ? 180 : 146 }}><Fit text={t.headline || ' '} max={story ? 156 : 132} width={1000} className="font-extrabold leading-none tracking-tight" /></div>
            <div className="flex items-center justify-between gap-4">
              {t.tagline ? <div className="flex h-[76px] items-center rounded-full bg-yellow-300 px-9"><Fit text={t.tagline} max={42} width={520} className="font-bold" /></div> : <span />}
              <div className="flex h-[76px] items-center gap-3 rounded-full bg-white pl-2.5 pr-7">
                {logo
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={logo} alt="" className="block h-[56px] w-[56px] shrink-0 rounded-full object-contain" />
                  : <CarMark className="!h-[56px] !w-[56px]" />}
                <Fit text={shopName} max={30} width={270} className="font-bold" />
              </div>
            </div>
          </div>
        </div>
        <div className="flex h-3 shrink-0"><span className="flex-1 bg-brand-400" /><span className="flex-1 bg-yellow-300" /><span className="flex-1 bg-green-600" /></div>
        <div className="flex shrink-0 flex-col gap-5 px-10 pt-6" style={{ paddingBottom: story ? 150 : t.foot ? 14 : 28 }}>
          {small.length > 0 && (
            <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${small.length}, minmax(0, 1fr))` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {small.map((s, i) => <img key={i} src={s.src} alt="" className="block w-full rounded-2xl object-cover" style={{ height: small.length === 1 ? 260 : story ? 220 : 168 }} />)}
            </div>
          )}
          {rates.length > 0 ? (
            <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
              {rates.map(r => (
                <div key={r.label} className={clsx('flex flex-col items-center rounded-3xl py-4 text-center', r.best ? 'bg-yellow-300' : 'bg-brand-100')}>
                  <Fit text={r.label} max={32} width={cell - 24} className="font-bold" />
                  <Fit text={r.price} max={62} width={cell - 24} className={clsx('font-extrabold', !r.best && 'text-green-700')} />
                  <span className={clsx('text-[24px]', r.best ? 'font-bold' : 'font-medium')}>{r.best ? 'ต่อวัน คุ้มสุด' : 'ต่อวัน'}</span>
                </div>
              ))}
            </div>
          ) : <div className="flex justify-center rounded-3xl bg-yellow-300 py-7"><Fit text="สอบถามราคาและวันว่างได้เลย" max={46} width={940} className="font-bold" /></div>}
          {t.chips.length > 0 && (
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-3">
              {t.chips.map(c => <span key={c} className="flex items-center gap-2 rounded-full border-2 border-brand-400 px-5 py-1.5 text-[27px] font-semibold"><span className="shrink-0 text-green-600"><Check size={28} strokeWidth={3} aria-hidden="true" /></span>{c}</span>)}
            </div>
          )}
          {(t.lead || t.contact) && (
            <div className="flex h-[96px] items-center justify-center rounded-full bg-green-700 text-white">
              <Fit text={`${t.lead}  ${t.contact}`} max={48} width={900} className="font-bold">{t.lead}{t.lead && t.contact && <span className="inline-block w-6" />}<span className="text-yellow-300">{t.contact}</span></Fit>
            </div>
          )}
          {t.foot && <p className="-mt-2 break-words text-center text-[19px] text-gray-600">{t.foot}</p>}
        </div>
      </div>
    )
  },
)
export default Poster
