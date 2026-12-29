'use client'
// วาดสัญญาฉบับที่เซ็น (หน้าตาเดียวกับที่ร้านพิมพ์) แล้วแชร์/บันทึกเป็นรูป — ใช้ชุดส่งออกเดียวกับ CarDocDialog
// ฉบับเดิมมีคำว่า "ฉบับเดิม" บนหัวเอกสาร ท้ายทุกหน้า และชื่อไฟล์
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import ContractDoc, { COPIES } from '@/components/cars/docs/ContractDoc'
import { ICON_SM } from '@/components/theme/icons'
import ImageExportBar, { ExportMessageBox, ExportResultView } from '@/components/wedding/docs/ImageExportBar'
import ScaledPreview from '@/components/wedding/docs/ScaledPreview'
import { useImageExport } from '@/components/wedding/docs/useImageExport'
import { carPublicUrl } from '@/lib/carsServer'
import { imageUrlToDataUrl } from '@/lib/exportImage'
import type { SignedDoc } from './portalModel'

export default function SaveContract({ doc: d }: { doc: SignedDoc }) {
  const { snap, signs } = d, old = d.old ? ' (ฉบับเดิม)' : ''
  const node = useRef<HTMLDivElement>(null)
  const [cuts, setCuts] = useState<number[] | null>(null)
  // โลโก้ต้องเป็น data URL รูปจึงไม่หายตอนแปลง ; undefined = กำลังโหลด, null = ไม่มี/โหลดไม่ได้ (เอกสารไม่มีโลโก้)
  const url = carPublicUrl(snap.shop.logo_path)
  const [logo, setLogo] = useState<string | null | undefined>(url ? undefined : null)
  useEffect(() => {
    if (!url) return
    let alive = true
    void imageUrlToDataUrl(url, 5 * 1024 * 1024).then(x => { if (alive) setLogo(x) })
    return () => { alive = false }
  }, [url])
  const ready = logo !== undefined && cuts !== null
  const exp = useImageExport({ getNode: () => node.current, fileBase: `contract-${d.code}${d.old ? `-old-${d.no}` : ''}`, ready, autoPrepare: false, pixelRatio: 2, signature: [d.sha, logo ? 1 : 0, cuts?.join()].join('|') })
  return (
    <>
      {!ready && <p role="status" className="flex items-center gap-2 text-base text-gray-700"><Loader2 {...ICON_SM} className="animate-spin" />กำลังเตรียมเอกสาร</p>}
      <ImageExportBar exp={exp} disabled={!ready} />
      <ExportMessageBox message={exp.message} />
      <ExportResultView exp={exp} alt={`รูป${snap.title} ${d.code}${old}`} />
      <ScaledPreview docWidth={794} className="border border-gray-200 bg-white" label={`ตัวอย่าง${snap.title}${old}`}>
        <ContractDoc
          ref={node} mode="view" copies={[`${COPIES[1]}${old}`]} cuts={cuts} onCuts={setCuts} snap={snap} signs={signs} logoSrc={logo ?? null}
          meta={{ no: d.no, sha: d.sha, at: d.at, by: signs?.online ? 'ลูกค้าเซ็นผ่านลิงก์' : '' }}
        />
      </ScaledPreview>
    </>
  )
}
