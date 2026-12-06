'use client'
// โลโก้ร้านผังงานแต่ง (เมนู/การ์ดหน้าเลือกร้าน/ไอคอนแท็บ/หน้าแขก) — แบบเดียวกับ LogoUploader ของร้าน b.oncloud แต่ใช้ถัง seating-public
// บันทึกทันทีที่เลือกรูป: ย่อรูป (ขอบ 800 px) → อัปโหลดชื่อใหม่ → seat_save_settings({logo_path}) → ลบไฟล์เก่า "หลัง" บันทึกสำเร็จเท่านั้น
//   - ถูกปฏิเสธแน่นอน → ลบไฟล์ที่เพิ่งอัปโหลดทิ้ง โลโก้เดิมยังใช้ได้
//   - ไม่รู้ผล → อ่านตั้งค่าล่าสุดมาดูว่าชี้ไฟล์ใหม่แล้วหรือยัง · ไม่ลบไฟล์ใดๆ ระหว่างไม่แน่ใจ
import { useMemo, useRef, useState } from 'react'
import { AlertCircle, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { createClient } from '@/lib/supabase/client'
import { parseSeatSettings, type SeatSettings } from '@/lib/seating'
import SeatingMark from '@/components/seating/SeatingMark'
import { SEAT_LOGO_MAX_EDGE, prepareSeatImage, removeSeatPublic, seatPublicUrl, uploadSeatPublic } from '@/components/seating/storage'
import { seatErrorText, seatRpc } from '@/components/seating/rpc'

type SaveResult = { ok: true; next: SeatSettings } | { ok: false; message: string; definite: boolean }

export default function SeatLogoUploader({
  settings, disabled, onSaved, onMessage,
}: {
  settings: SeatSettings
  disabled: boolean
  onSaved: (next: SeatSettings) => void
  onMessage: (text: string) => void
}) {
  const sb = useMemo(() => createClient(), [])
  const inputRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null)
  const [error, setError] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [broken, setBroken] = useState<string | null>(null)

  const url = seatPublicUrl(settings.logo_path)
  const showImg = url !== '' && broken !== url

  async function saveLogoPath(path: string | null): Promise<SaveResult> {
    const res = await seatRpc(sb, 'seat_save_settings', { p_settings: { logo_path: path } })
    if (res.ok) return { ok: true, next: parseSeatSettings(res.data) }
    if (res.answered) return { ok: false, message: seatErrorText(res.error), definite: true }
    const r = await seatRpc(sb, 'seat_get_settings', {})
    if (r.ok) {
      const fresh = parseSeatSettings(r.data)
      if (fresh.logo_path === path) return { ok: true, next: fresh }
    }
    return {
      ok: false,
      message: 'ไม่แน่ใจว่าบันทึกโลโก้แล้วหรือยัง (เน็ตหลุด/เซิร์ฟเวอร์ตอบช้า) — โหลดหน้าใหม่เพื่อดูโลโก้ล่าสุด แล้วลองอีกครั้งถ้ายังไม่เปลี่ยน',
      definite: false,
    }
  }

  async function handleFile(file: File | null | undefined) {
    if (!file || busyRef.current) return
    busyRef.current = true
    setBusy('upload')
    setError('')
    const oldPath = settings.logo_path
    try {
      const img = await prepareSeatImage(file, SEAT_LOGO_MAX_EDGE)
      const newPath = await uploadSeatPublic(sb, 'logo', img)
      const r = await saveLogoPath(newPath)
      if (!r.ok) {
        if (r.definite) void removeSeatPublic(sb, [newPath])
        setError(r.message)
        return
      }
      onSaved(r.next)
      if (oldPath && oldPath !== r.next.logo_path) void removeSeatPublic(sb, [oldPath])
      onMessage('บันทึกโลโก้ร้านแล้ว')
    } catch (err) {
      setError(err instanceof Error && /[฀-๿]/.test(err.message) ? err.message : seatErrorText(err))
    } finally {
      busyRef.current = false
      setBusy(null)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function handleRemove() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy('remove')
    setError('')
    const oldPath = settings.logo_path
    try {
      const r = await saveLogoPath(null)
      if (!r.ok) {
        setError(r.message)
        return
      }
      onSaved(r.next)
      setConfirmRemove(false)
      void removeSeatPublic(sb, [oldPath])
      onMessage('ลบโลโก้แล้ว — ใช้สัญลักษณ์ของร้านแทน')
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  const locked = disabled || busy !== null

  return (
    <div className="space-y-2">
      <p className="field-label">โลโก้ร้าน</p>
      <div className="panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-gray-200 bg-white">
          {busy === 'upload' ? (
            <Loader2 {...ICON_SM} className="animate-spin text-gray-500" />
          ) : showImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={`โลโก้ร้าน ${settings.shop_name}`} className="h-full w-full object-contain p-1" onError={() => setBroken(url)} />
          ) : (
            <SeatingMark size="lg" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm text-gray-700">
            {settings.logo_path
              ? showImg ? 'ใช้โลโก้นี้ในเมนู หน้าเลือกร้าน ไอคอนแท็บ และหน้าแขก' : 'โหลดรูปโลโก้ไม่ได้ — ลองอัปโหลดใหม่'
              : 'ยังไม่มีโลโก้ — ใช้สัญลักษณ์ของร้านแทน'}
          </p>
          <p className="field-hint">รูป JPG / PNG / WEBP — ระบบย่อให้เอง (ขอบยาวสุด 800 px ไม่เกิน 3 MB) · พื้นโปร่งใสใช้ได้ · บันทึกทันทีที่เลือกรูป</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => inputRef.current?.click()} disabled={locked} className="btn-secondary w-full sm:w-auto">
              {busy === 'upload' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <ImagePlus {...ICON_SM} />}
              {busy === 'upload' ? 'กำลังอัปโหลด...' : settings.logo_path ? 'เปลี่ยนโลโก้' : 'อัปโหลดโลโก้'}
            </button>
            {settings.logo_path && (
              <button type="button" onClick={() => { setError(''); setConfirmRemove(true) }} disabled={locked} className="btn-danger-soft w-full sm:w-auto">
                <Trash2 {...ICON_SM} />
                ลบโลโก้
              </button>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={e => void handleFile(e.target.files?.[0])}
          />
        </div>
      </div>
      <div aria-live="polite">
        {error && !confirmRemove && (
          <div role="alert" className="alert-err">
            <AlertCircle {...ICON_SM} />
            <p className="min-w-0 break-words">{error}</p>
          </div>
        )}
      </div>

      {confirmRemove && (
        <DialogShell
          title="ลบโลโก้ร้าน"
          tone="warn"
          busy={busy === 'remove'}
          onClose={() => { if (!busyRef.current) setConfirmRemove(false) }}
          footer={
            <>
              <DialogMessage tone="err" text={error} />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" className="btn-secondary" onClick={() => setConfirmRemove(false)} disabled={busy === 'remove'}>ยกเลิก</button>
                <button type="button" className="btn-danger" onClick={() => void handleRemove()} disabled={busy === 'remove'}>
                  {busy === 'remove' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Trash2 {...ICON_SM} />}
                  ลบโลโก้
                </button>
              </div>
            </>
          }
        >
          <p className="text-gray-800">เมนู หน้าเลือกร้าน และหน้าแขกจะใช้สัญลักษณ์ของร้านแทนโลโก้ — ป้ายที่พิมพ์ไปแล้วไม่เปลี่ยน</p>
        </DialogShell>
      )}
    </div>
  )
}
