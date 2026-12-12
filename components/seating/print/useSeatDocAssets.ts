'use client'
// เตรียม QR (data URL) ไว้ก่อนวาดเอกสาร — พิมพ์/บันทึกรูปแล้ว QR ไม่หาย (PrintPortal รอเฉพาะรูปที่อยู่ในหน้าแล้ว)
// - ลิงก์ใช้ที่อยู่เว็บหลักของร้าน (seatBaseUrl) ; warning = คำเตือนเมื่อที่อยู่อาจเป็นแบบชั่วคราว (แสดงเหนือปุ่มพิมพ์)
// - QR ของโต๊ะสร้างเฉพาะโต๊ะที่ขอ (ป้ายตั้งโต๊ะแบบมี QR) ทีละโต๊ะ แล้วเก็บไว้ (เปลี่ยนที่อยู่เว็บ = สร้างใหม่)
// - 11/12/2569 สร้างไม่สำเร็จ (เน็ตหน้างานหลุดตอนโหลดตัวสร้าง QR) เดิมไม่ลองใหม่เลย ปุ่มหมุน "กำลังเตรียม QR..." จนรีโหลดหน้า
//   → retry() (ปุ่ม "ลองสร้าง QR อีกครั้ง" / กลับมาเปิดแท็บพิมพ์ — PrintTab) + เน็ตกลับมา (online) ลองเอง ; ล้างข้อความผิดพลาดทุกรอบที่เริ่มใหม่
//   error ของ QR งานกับ QR โต๊ะแยกกัน (สำเร็จแล้วข้อความของตัวนั้นหาย) ; tablesOk = ป้ายเลขโต๊ะไม่ต้องรอ QR ของงาน
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { makeQrDataUrl } from '@/components/rental/QrImage'
import { seatAbsUrl, seatBaseUrl, seatBaseUrlWarning, seatEventPath, seatTablePath, type SeatSettings } from '@/lib/seating'

export interface SeatDocAssets {
  base: string
  warning: string | null
  eventUrl: string
  eventQr: string | null
  tableQr: ReadonlyMap<string, string>
  ready: boolean
  /** 11/12/2569 QR ของโต๊ะที่ขอครบแล้ว (ไม่ได้ขอ = true) */
  tablesOk: boolean
  error: string | null
  /** 11/12/2569 ลองสร้าง QR ที่ยังขาดอีกครั้ง (ตัวที่มีแล้วไม่สร้างซ้ำ) */
  retry: () => void
}

export const QR_EVENT_FAIL_MSG = 'สร้าง QR ไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วกดปุ่ม "ลองสร้าง QR อีกครั้ง" (หรือโหลดหน้านี้ใหม่)'
export const QR_TABLE_FAIL_MSG = 'สร้าง QR ของโต๊ะไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วกดปุ่ม "ลองสร้าง QR อีกครั้ง"'

export function useSeatDocAssets(slug: string, settings: SeatSettings | null, tableIds: readonly string[] | null): SeatDocAssets {
  const [base, setBase] = useState('')
  useEffect(() => { setBase(seatBaseUrl(settings)) }, [settings])
  const warning = useMemo(() => (base ? seatBaseUrlWarning(base, settings?.public_base_url) : null), [base, settings?.public_base_url])
  const eventUrl = base && slug ? seatAbsUrl(base, seatEventPath(slug)) : ''
  const [eventQr, setEventQr] = useState<{ url: string; data: string } | null>(null)
  const [tableQr, setTableQr] = useState<{ base: string; map: Map<string, string> }>({ base: '', map: new Map() })
  const [eventError, setEventError] = useState<string | null>(null)
  const [tableError, setTableError] = useState<string | null>(null)
  // เพิ่มทีละ 1 = ลองสร้างตัวที่ยังขาดใหม่ (effect ทั้งสองรันใหม่)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(a => a + 1), [])
  const eventQrRef = useRef(eventQr)
  eventQrRef.current = eventQr

  useEffect(() => {
    if (!eventUrl) return
    // มีรูปของลิงก์นี้แล้ว (กดลองใหม่เพราะ QR ของโต๊ะ) = ไม่สร้างซ้ำ
    if (eventQrRef.current?.url === eventUrl) { setEventError(null); return }
    let alive = true
    setEventError(null)
    makeQrDataUrl(eventUrl, 380).then(
      data => { if (alive) { setEventQr({ url: eventUrl, data }); setEventError(null) } },
      () => { if (alive) setEventError(QR_EVENT_FAIL_MSG) },
    )
    return () => { alive = false }
  }, [eventUrl, attempt])

  const wantKey = tableIds ? tableIds.join(',') : ''
  useEffect(() => {
    if (!base || !slug || !wantKey) { setTableError(null); return }
    let alive = true
    setTableError(null)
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
          if (alive) {
            // โต๊ะที่สร้างเสร็จแล้วเก็บไว้ — ลองใหม่สร้างเฉพาะโต๊ะที่ขาด
            if (changed) setTableQr({ base, map: cur })
            setTableError(QR_TABLE_FAIL_MSG)
          }
          return
        }
        if (!alive) return
      }
      if (alive && changed) setTableQr({ base, map: cur })
    })()
    return () => { alive = false }
    // tableQr อ่านค่าล่าสุดตอนเริ่มรอบ — ไม่ต้องรันใหม่เมื่อมันเปลี่ยน (รอบนี้เป็นคนเปลี่ยนเอง)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, slug, wantKey, attempt])

  // เน็ตกลับมา = ลองใหม่เอง (เฉพาะตอนที่ยังมี QR ที่สร้างไม่สำเร็จ)
  const failed = !!(eventError || tableError)
  useEffect(() => {
    if (!failed || typeof window === 'undefined') return
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [failed, retry])

  const qrOk = !!eventQr && eventQr.url === eventUrl
  const tablesOk = !tableIds || (tableQr.base === base && tableIds.every(id => tableQr.map.has(id)))
  return {
    base, warning, eventUrl,
    eventQr: qrOk ? eventQr.data : null,
    tableQr: tableQr.base === base ? tableQr.map : new Map(),
    ready: qrOk && tablesOk,
    tablesOk,
    error: eventError ?? tableError,
    retry,
  }
}
