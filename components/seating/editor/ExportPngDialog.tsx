'use client'
// ===== ตัวแก้ผัง: บันทึกรูปผัง (PNG) — กว้าง 1080 หรือ 2160 px, มี/ไม่มีชื่อแขกใต้โต๊ะ, กริด, ขนาดห้อง =====
// วาด LayoutSvg ขนาดจริงใน ScaledPreview (รูปที่ได้ = ที่เห็น) แล้วแปลงด้วย renderNodeToPng
// ชื่อไฟล์ "ผัง-<ชื่อ1>-<ชื่อ2>-<dd-mm-yyyy พ.ศ.>.png" ; แอป LINE/บันทึกไฟล์ไม่ได้ → แสดงรูปให้กดค้างบันทึก
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, ImageDown, Loader2, Share2, X } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import ScaledPreview from '@/components/wedding/docs/ScaledPreview'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { blobToDataUrl, canShareFiles, downloadBlob, isInAppBrowser, renderNodeToPng, shareOrDownload } from '@/lib/exportImage'
import { tablesOf, type LayoutDoc, type SeatParty, type SeatTableFill } from '@/lib/seating'
import { docBBox, fitViewBox, itemBBox, viewBBox, viewTransform } from '@/lib/seatingGeo'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import { seatPublicUrl } from '@/components/seating/storage'

const DOC_W = 1080
const PAD = 48

export default function ExportPngDialog({
  doc, title, subtitle, fileBase, partiesByTable, fills, onClose,
}: {
  doc: LayoutDoc
  title: string
  subtitle: string
  /** ชื่อไฟล์ไม่รวม .png */
  fileBase: string
  partiesByTable: ReadonlyMap<string, readonly SeatParty[]> | null
  fills: ReadonlyMap<string, SeatTableFill> | null
  onClose: () => void
}) {
  const [hi, setHi] = useState(false)
  const [names, setNames] = useState(false)
  const [grid, setGrid] = useState(false)
  const [dims, setDims] = useState(true)
  const [guestView, setGuestView] = useState(true)
  const [withBg, setWithBg] = useState(false)
  const [busy, setBusy] = useState<'save' | 'share' | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err' | 'info'; text: string } | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [canShare, setCanShare] = useState(false)
  const nodeRef = useRef<HTMLDivElement>(null)
  const busyRef = useRef(false)

  useEffect(() => { setCanShare(canShareFiles()) }, [])

  const rot = guestView ? doc.view_rot : 0
  const view = useMemo(() => viewTransform(doc, rot), [doc, rot])
  const vb = useMemo(() => fitViewBox(viewBBox(docBBox(doc), view), 0, Math.max(1.5, doc.room.w / 30)), [doc, view])
  const innerW = DOC_W - PAD * 2
  const svgH = Math.round((innerW * vb.h) / vb.w)
  const pxPerM = (innerW / vb.w) * (hi ? 2 : 1)
  const fs = Math.max(0.35, vb.w / 110)

  const nameLabels = useMemo(() => {
    if (!names || !partiesByTable) return null
    const out: JSX.Element[] = []
    for (const t of tablesOf(doc)) {
      const ps = partiesByTable.get(t.id) ?? []
      if (ps.length === 0) continue
      const b = viewBBox(itemBBox(t), view)
      const cx = b.x + b.w / 2
      const lines = ps.slice(0, 3).map(p => {
        const n = Array.from((p.nickname || p.name).trim())
        return n.length > 12 ? `${n.slice(0, 11).join('')}…` : n.join('')
      })
      if (ps.length > 3) lines.push(`+${ps.length - 3} กลุ่ม`)
      lines.forEach((line, i) => {
        out.push(
          <text key={`${t.id}-${i}`} x={cx} y={b.y + b.h + fs * (1.5 + i * 1.15)} textAnchor="middle" fontSize={fs}
            style={{ fill: 'rgb(var(--c-gray-700))', paintOrder: 'stroke', stroke: '#FFFFFF', strokeLinejoin: 'round' }} strokeWidth={fs * 0.25}>
            {line}
          </text>,
        )
      })
    }
    return <g aria-hidden="true">{out}</g>
  }, [names, partiesByTable, doc, view, fs])

  const tables = tablesOf(doc)
  const seats = tables.reduce((s, t) => s + (t.seats ?? 0), 0)
  const fileName = `${fileBase.replace(/[\\/:*?"<>|]+/g, '-')}.png`

  async function make(): Promise<Blob | null> {
    const node = nodeRef.current
    if (!node) return null
    return renderNodeToPng(node, { pixelRatio: hi ? 2 : 1 })
  }

  async function run(kind: 'save' | 'share') {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(kind)
    setMsg(null)
    try {
      const blob = await make()
      if (!blob) throw new Error('สร้างรูปไม่สำเร็จ ลองใหม่อีกครั้ง')
      if (kind === 'share') {
        const r = await shareOrDownload(blob, fileName)
        if (r === 'shared') setMsg({ tone: 'ok', text: 'ส่งรูปไปที่แผ่นแชร์แล้ว' })
        else if (r === 'cancelled') setMsg(null)
        else if (r === 'downloaded') setMsg({ tone: 'ok', text: 'บันทึกรูปแล้ว (เครื่องนี้แชร์ไฟล์ไม่ได้)' })
        else setMsg({ tone: 'err', text: 'แชร์ไม่สำเร็จ ลองกด "บันทึกรูป"' })
      } else {
        const ok = downloadBlob(blob, fileName)
        setMsg(ok ? { tone: 'ok', text: `สั่งบันทึกรูป ${fileName} แล้ว` } : { tone: 'err', text: 'บันทึกไม่สำเร็จ — กดค้างที่รูปด้านล่างเพื่อบันทึก' })
        if (!ok || isInAppBrowser()) setResult(await blobToDataUrl(blob))
      }
    } catch (e) {
      setMsg({ tone: 'err', text: e instanceof Error && /[฀-๿]/.test(e.message) ? e.message : 'สร้างรูปไม่สำเร็จ ลองใหม่อีกครั้ง' })
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  const opt = (label: string, on: boolean, set: (v: boolean) => void, disabled = false) => (
    <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={on} disabled={disabled} onClick={() => set(!on)}>{label}</button>
  )

  return (
    <DialogShell
      title="บันทึกรูปผัง"
      subtitle={fileName}
      icon={<ImageDown {...ICON} />}
      wide
      busy={busy !== null}
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-primary" disabled={busy !== null} onClick={() => void run('save')}>
              {busy === 'save' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Download {...ICON_SM} />}บันทึกรูป
            </button>
            <button type="button" className="btn-secondary" disabled={busy !== null || !canShare} onClick={() => void run('share')}>
              {busy === 'share' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Share2 {...ICON_SM} />}แชร์
            </button>
          </div>
        </>
      }
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="ตัวเลือกรูป">
        {opt(hi ? 'กว้าง 2160 px' : 'กว้าง 1080 px', hi, setHi)}
        {opt('มุมมองแขก (หมุนตามที่ตั้ง)', guestView, setGuestView)}
        {partiesByTable && opt('ชื่อแขกใต้โต๊ะ', names, setNames)}
        {opt('เส้นกริด', grid, setGrid)}
        {opt('ขนาดห้อง', dims, setDims)}
        {doc.bg && opt('รูปพื้นหลัง', withBg, setWithBg)}
      </div>

      {result && (
        <section className="panel space-y-2 p-3" aria-label="รูปที่สร้างแล้ว">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-900">กดค้างที่รูปเพื่อบันทึก</p>
            <button type="button" className="btn-icon btn-icon-plain" aria-label="ปิดรูป" onClick={() => setResult(null)}><X {...ICON_SM} /></button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={result} alt="รูปผัง" className="mx-auto block h-auto max-h-[60dvh] w-auto max-w-full rounded-lg border border-gray-200" />
        </section>
      )}

      <ScaledPreview docWidth={DOC_W} label="ตัวอย่างรูปผัง" className="rounded-lg border border-gray-200">
        <div ref={nodeRef} data-shop="seating" style={{ width: DOC_W, padding: PAD }} className="bg-white text-ink">
          <h2 style={{ fontSize: 40, lineHeight: 1.25 }} className="font-extrabold break-words">{title}</h2>
          {subtitle && <p style={{ fontSize: 22, marginTop: 6 }} className="text-gray-600 break-words">{subtitle}</p>}
          <div style={{ marginTop: 20, height: svgH }} className="relative">
            <LayoutSvg
              seatNumbers={false}
              doc={doc}
              viewRotation={rot}
              viewBox={vb}
              fills={fills}
              showGrid={grid}
              showDimensions={dims}
              bgUrl={withBg && doc.bg ? seatPublicUrl(doc.bg.path) : null}
              pxPerM={pxPerM}
              ariaLabel={`ผัง ${title}`}
              className="absolute inset-0 h-full w-full"
            >
              {nameLabels}
            </LayoutSvg>
          </div>
          <p style={{ fontSize: 20, marginTop: 16 }} className="text-gray-700">
            {`โต๊ะ ${tables.length} · ที่นั่ง ${seats}`}
            {fills ? ` · จัดแล้ว ${tables.reduce((n, t) => n + (fills.get(t.id)?.fill ?? 0), 0)} ที่` : ''}
          </p>
        </div>
      </ScaledPreview>
    </DialogShell>
  )
}
