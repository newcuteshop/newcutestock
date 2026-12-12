'use client'
// 11/12/2569 (fix-25): ตรวจธง "เบอร์ตรงกับลูกค้าบัญชีดำคนอื่น" จากประวัติการจองกับข้อมูลล่าสุด
// - ธงในประวัติเป็นภาพ ณ ตอนส่งคำขอ/สร้างการจอง → ถ้าผู้จัดการเอาคนนั้นออกจากบัญชีดำ หรือแก้เบอร์ภายหลัง ต้องไม่เตือนค้าง
// - อ่านลูกค้าคนนั้นแถวเดียว (เฉพาะการจองที่มีธง + ยังไม่ส่งมอบชุด) ; อ่านอย่างเดียว ไม่เขียนข้อมูล
// - ระหว่างตรวจ / ตรวจไม่ได้ (เน็ตหลุด) → เตือนตามประวัติไว้ก่อน (ปลอดภัยกว่าไม่เตือน)
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { blacklistPhoneLive, type BlacklistLiveRow, type BlacklistPhoneHit } from './rpc'

type LiveState = { key: string; result: BlacklistPhoneHit | null }

export function useBlacklistPhoneCheck(
  hit: BlacklistPhoneHit | null,
  phone: string | null,
  phone2: string | null,
): BlacklistPhoneHit | null {
  const supabase = useMemo(() => createClient(), [])
  const id = hit?.customerId ?? null
  const key = `${id ?? ''}|${phone ?? ''}|${phone2 ?? ''}`
  const [live, setLive] = useState<LiveState | null>(null)

  useEffect(() => {
    if (!hit || !id) return
    let alive = true
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('rental_customers')
          .select('name, phone, phone2, is_blacklisted, blacklist_reason')
          .eq('id', id)
          .maybeSingle()
        if (!alive || error) return
        const row = (data ?? null) as BlacklistLiveRow | null
        setLive({ key, result: blacklistPhoneLive(hit, row, { phone, phone2 }) })
      } catch {
        // ตรวจไม่ได้ → เตือนตามประวัติต่อ
      }
    })()
    return () => {
      alive = false
    }
    // hit เปลี่ยนตาม booking.logs ทุกครั้งที่โหลดใหม่ — ตรวจใหม่เฉพาะเมื่อคน/เบอร์เปลี่ยน (key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, key])

  if (!hit) return null
  if (!id) return hit
  return live && live.key === key ? live.result : hit
}
