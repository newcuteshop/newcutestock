'use client'
import { useEffect } from 'react'

// หน้าลูกค้าได้ manifest ของหลังร้านมาด้วย (Next ใส่ให้ทุกหน้า) : เพิ่มลงหน้าจอโฮมแล้วจะเปิดหน้าเข้าสู่ระบบแทนลิงก์ของลูกค้า
// เปลี่ยน rel แทนการลบ เพราะ React ยังดูแลแท็กนี้อยู่
export default function NoManifest() {
  useEffect(() => { document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]').forEach(x => { x.rel = 'x-manifest-off' }) }, [])
  return null
}
