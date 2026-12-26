'use client'
// คิวอัปโหลดรูปของงานส่ง-รับรถ: ส่งทีละรูป (เน็ตมือถือ/หน่วยความจำ) อยู่กับหน้าหลัก จึงเดินต่อแม้เปลี่ยนขั้น
import { useCallback, useEffect, useRef, useState } from 'react'
import { uploadCarFile } from '@/lib/carsFiles'

/** to = ที่ที่รูปนี้ไปอยู่ ('spot:<มุม>' หรือ 'mark:<รหัสร่องรอย>') */
export interface Shot { key: string; to: string; url: string; error: string }
export interface PhotoQueue { shots: Shot[]; waiting: number; add(to: string, files: File[]): void; retry(key: string): void; drop(key: string): void }

let seq = 0
export function usePhotoQueue(rentalId: string, onDone: (to: string, path: string) => void): PhotoQueue {
  const [shots, setShots] = useState<Shot[]>([])
  const files = useRef(new Map<string, { file: File; url: string }>())
  const line = useRef(Promise.resolve())
  const done = useRef(onDone)
  done.current = onDone

  const drop = useCallback((key: string) => {
    const f = files.current.get(key)
    if (f) URL.revokeObjectURL(f.url)
    files.current.delete(key)
    setShots(v => v.filter(x => x.key !== key))
  }, [])
  const run = useCallback((key: string, to: string) => {
    line.current = line.current.then(async () => {
      const f = files.current.get(key)
      if (!f) return // เอาออกไประหว่างรอคิว
      try {
        const path = await uploadCarFile('rent', rentalId, f.file)
        if (!files.current.has(key)) return
        done.current(to, path)
        drop(key)
      } catch (e) {
        setShots(v => v.map(x => (x.key === key ? { ...x, error: e instanceof Error ? e.message : 'อัปโหลดไม่สำเร็จ' } : x)))
      }
    })
  }, [rentalId, drop])
  const add = useCallback((to: string, list: File[]) => {
    const next = list.map(file => ({ key: `s${++seq}`, to, url: URL.createObjectURL(file), error: '', file }))
    for (const { key, file, url } of next) files.current.set(key, { file, url })
    setShots(v => [...v, ...next.map(({ key, url }) => ({ key, to, url, error: '' }))])
    for (const { key } of next) run(key, to)
  }, [run])
  const retry = useCallback((key: string) => {
    const to = shots.find(x => x.key === key)?.to
    if (!to) return
    setShots(v => v.map(x => (x.key === key ? { ...x, error: '' } : x)))
    run(key, to)
  }, [shots, run])

  useEffect(() => {
    const all = files.current
    return () => { all.forEach(f => URL.revokeObjectURL(f.url)); all.clear() }
  }, [])
  return { shots, waiting: shots.filter(x => !x.error).length, add, retry, drop }
}
