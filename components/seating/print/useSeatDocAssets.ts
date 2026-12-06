'use client'
// เตรียม QR (data URL) ไว้ก่อนวาดเอกสาร — พิมพ์/บันทึกรูปแล้ว QR ไม่หาย (PrintPortal รอเฉพาะรูปที่อยู่ในหน้าแล้ว)
// - ลิงก์ใช้ที่อยู่เว็บหลักของร้าน (seatBaseUrl) ; warning = คำเตือนเมื่อที่อยู่อาจเป็นแบบชั่วคราว (แสดงเหนือปุ่มพิมพ์)
// - QR ของโต๊ะสร้างเฉพาะโต๊ะที่ขอ (ป้ายตั้งโต๊ะแบบมี QR) ทีละโต๊ะ แล้วเก็บไว้ (เปลี่ยนที่อยู่เว็บ = สร้างใหม่)
import { useEffect, useMemo, useState } from 'react'
import { makeQrDataUrl } from '@/components/rental/QrImage'
import { seatAbsUrl, seatBaseUrl, seatBaseUrlWarning, seatEventPath, seatTablePath, type SeatSettings } from '@/lib/seating'

export interface SeatDocAssets {
  base: string
  warning: string | null
  eventUrl: string
  eventQr: string | null
  tableQr: ReadonlyMap<string, string>
  ready: boolean
  error: string | null
}

export function useSeatDocAssets(slug: string, settings: SeatSettings | null, tableIds: readonly string[] | null): SeatDocAssets {
  const [base, setBase] = useState('')
  useEffect(() => { setBase(seatBaseUrl(settings)) }, [settings])
  const warning = useMemo(() => (base ? seatBaseUrlWarning(base, settings?.public_base_url) : null), [base, settings?.public_base_url])
  const eventUrl = base && slug ? seatAbsUrl(base, seatEventPath(slug)) : ''
  const [eventQr, setEventQr] = useState<{ url: string; data: string } | null>(null)
  const [tableQr, setTableQr] = useState<{ base: string; map: Map<string, string> }>({ base: '', map: new Map() })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!eventUrl) return
    let alive = true
    makeQrDataUrl(eventUrl, 380).then(
      data => { if (alive) setEventQr({ url: eventUrl, data }) },
      () => { if (alive) setError('สร้าง QR ไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วลองเปิดแท็บนี้ใหม่') },
    )
    return () => { alive = false }
  }, [eventUrl])

  const wantKey = tableIds ? tableIds.join(',') : ''
  useEffect(() => {
    if (!base || !slug || !wantKey) return
    let alive = true
    const ids = wantKey.split(',')
    void (async () => {
      const cur = tableQr.base === base ? new Map(tableQr.map) : new Map<string, string>()
      let changed = tableQr.base !== base
      for (const id of ids) {
        if (cur.has(id)) continue
        try {
          cur.set(id, await makeQrDataUrl(seatAbsUrl(base, seatTablePath(slug, id)), 160))
          changed = true
        } catch {
          if (alive) setError('สร้าง QR ของโต๊ะไม่สำเร็จ — ลองใหม่อีกครั้ง')
          return
        }
        if (!alive) return
      }
      if (alive && changed) setTableQr({ base, map: cur })
    })()
    return () => { alive = false }
    // tableQr อ่านค่าล่าสุดตอนเริ่มรอบ — ไม่ต้องรันใหม่เมื่อมันเปลี่ยน (รอบนี้เป็นคนเปลี่ยนเอง)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, slug, wantKey])

  const qrOk = !!eventQr && eventQr.url === eventUrl
  const tablesOk = !tableIds || (tableQr.base === base && tableIds.every(id => tableQr.map.has(id)))
  return {
    base, warning, eventUrl,
    eventQr: qrOk ? eventQr.data : null,
    tableQr: tableQr.base === base ? tableQr.map : new Map(),
    ready: qrOk && tablesOk,
    error,
  }
}
