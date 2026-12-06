'use client'
// ===== ร้านผังงานแต่ง: "แสดง QR ให้เจ้าหน้าที่" (หน้าลิงก์ส่วนตัว) =====
// แตะแล้วจึงโหลดตัวสร้าง QR (dynamic import — หน้าแขกครั้งแรกไม่ต้องโหลด) แล้วแสดง QR ของลิงก์ส่วนตัวนี้ในหน้าเดิม (ไม่ใช่ป็อปอัป)
// โต๊ะลงทะเบียนสแกนด้วยหน้าหน้างาน (parseSeatQrText อ่าน /seat/<slug>/p/<token>) → เช็คอินได้ทันทีไม่ต้องพิมพ์ชื่อ
import { useState } from 'react'
import { guestPartyPath } from './paths'
import { t, type GuestLang } from './i18n'
import { BTN_SECONDARY, Icon } from './ui'

export default function MyQrButton({ slug, token, name, lang }: { slug: string; token: string; name: string; lang: GuestLang }) {
  const [url, setUrl] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function toggle() {
    if (open) {
      setOpen(false)
      return
    }
    setOpen(true)
    if (url || busy) return
    setBusy(true)
    setFailed(false)
    try {
      const { makeQrDataUrl } = await import('@/components/rental/QrImage')
      setUrl(await makeQrDataUrl(`${window.location.origin}${guestPartyPath(slug, token)}`, 240))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 text-center">
      <button type="button" className={BTN_SECONDARY} aria-expanded={open} aria-controls="seat-my-qr" onClick={toggle}>
        <Icon name="qr" />
        {open ? t('my_qr_hide', lang) : t('my_qr', lang)}
      </button>
      <div id="seat-my-qr" hidden={!open} className="mt-3">
        {busy && <div className="skeleton mx-auto h-60 w-60 rounded-lg" role="status" aria-label={t('loading', lang)} />}
        {failed && !busy && <p className="text-sm text-red-700" role="alert">{t('my_qr_fail', lang)}</p>}
        {url && !busy && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- QR เป็น data URL ที่สร้างในเครื่อง */}
            <img src={url} alt={t('my_qr_alt', lang, { name })} width={240} height={240} className="mx-auto h-60 w-60 rounded-lg border border-gray-200 bg-white" />
            <p className="mt-2 text-sm text-gray-600">{t('my_qr_hint', lang)}</p>
          </>
        )}
      </div>
    </div>
  )
}
