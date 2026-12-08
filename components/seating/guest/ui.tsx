// ===== ร้านผังงานแต่ง: คลาสปุ่ม/ช่อง + ไอคอนเส้นของหน้าแขก (ไม่ใช้ lucide — หน้าแขกต้องเบา) =====
// หน้าแขกใช้ฟอนต์ Prompt แค่ 2 น้ำหนัก: 400 (ปกติ) และ 800 (font-extrabold) — ห้ามใช้ font-medium/semibold/bold ในหน้าแขก
// (คลาส .btn-* ของระบบหลังร้านเป็น 600 จึงไม่ใช้ที่นี่) ; ทุกปุ่มสูงอย่างน้อย 44px ; ไม่มีเงา/ไล่สี/แอนิเมชัน
// ไอคอน = เส้นเรียบง่ายวาดเองในกรอบ 24×24 (เส้น 1.75 ปลายมน) ตกแต่งล้วน aria-hidden

const BTN_BASE =
  'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border text-[15px] leading-snug text-center select-none ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-50'

export const BTN_PRIMARY = `${BTN_BASE} border-transparent bg-brand-400 font-extrabold text-[rgb(var(--c-on-primary))] hover:bg-brand-500`
export const BTN_SECONDARY = `${BTN_BASE} border-gray-300 bg-white text-gray-900 hover:bg-gray-50`
export const BTN_GHOST = `${BTN_BASE} border-transparent bg-transparent text-brand-700 hover:bg-brand-50`
/** ปุ่มตัวเลือก (กดแล้วค้าง aria-pressed) */
export const BTN_CHOICE =
  `${BTN_BASE} border-gray-300 bg-white text-gray-900 hover:bg-gray-50 ` +
  'aria-pressed:border-brand-600 aria-pressed:bg-brand-100 aria-pressed:text-brand-800 aria-pressed:font-extrabold'
export const ICON_BTN =
  'inline-flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-50'
export const LABEL = 'mb-1.5 block text-sm text-gray-700'
/**
 * ความสูงกล่องผัง 3 มิติของหน้าแขก (รวมแถบปุ่มล่าง ~60px) — 08/12/2569 ; โครงรอโหลด (GuestApp, loading.tsx) ใช้ขนาดเดียวกัน
 * 66dvh: iPhone ในแอป LINE (จอใช้ได้ ~750px) = ~495px → พื้นที่ผัง ~435px ≥ ผัง 2 มิติเดิม (56dvh) และยังเหลือหน้าเว็บนอกกล่อง ≥ 1/3 จอไว้ปัดเลื่อนหน้า
 * 620px: จอสูง (iPad/คอมพิวเตอร์) ไม่ให้กล่องยาวเกิน ; min 360px: มือถือแนวนอน/จอเตี้ยยังเห็นผังพอใช้ (ปัดเลื่อนหน้าที่ขอบซ้ายขวาของการ์ด)
 */
export const MAP3D_BOX = 'h-[min(66dvh,620px)] min-h-[360px]'
export const CARD = 'rounded-xl border border-gray-200 bg-white'

type IconName = 'search' | 'refresh' | 'share' | 'fit' | 'target' | 'plus' | 'minus' | 'qr' | 'alert' | 'check' | 'back' | 'pin' | 'clock' | 'wifi'

const PATHS: Record<IconName, string> = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4-4',
  refresh: 'M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4',
  share: 'M12 3v12M8 7l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7',
  fit: 'M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4',
  target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2',
  alert: 'M12 4 2.8 19.5h18.4zM12 10v4M12 17h.01',
  check: 'M5 12.5 10 17.5 19 7',
  back: 'M15 5 8 12l7 7',
  pin: 'M12 21s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10zm0-12.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 4v4l3 2',
  wifi: 'M3.5 9a12 12 0 0 1 17 0M6.5 12.2a7.5 7.5 0 0 1 11 0M9.5 15.3a3.2 3.2 0 0 1 5 0M12 18.5h.01',
}

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
