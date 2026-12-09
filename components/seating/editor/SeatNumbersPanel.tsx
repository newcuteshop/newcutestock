'use client'
// ===== ตัวแก้ผัง: แผง "เลขที่นั่ง" ของโต๊ะ 1 ตัว (fix-14) =====
// บอส 06/12/2569: "อันนี้เป็นโต๊ะ longtable ผมต้องการกำหนดเลขที่นั่งแต่ละที่นั่งเลยครับ"
// - เปิด/ปิดเลขที่นั่ง · รูปแบบ (ฝั่งละชุด / คี่-คู่ คนละฝั่ง / วนรอบโต๊ะ) · ทิศทาง · เลขแรก + "ต่อจากโต๊ะก่อนหน้า" · อักษรนำหน้า
// - รูปโต๊ะตัวอย่าง: แตะเก้าอี้ = เลือกจุดเริ่ม หรือ แก้เลขเก้าอี้ตัวนั้นเอง ; เลขซ้ำขีดแดง (บันทึกผังไม่ได้จนกว่าจะแก้)
// ทุกการแก้ = commit 1 ครั้ง (ย้อนกลับได้) ; เลขของเก้าอี้ทุกตัวคำนวณใหม่ใน reducer (syncDocSeatNo)
import { useMemo, useState } from 'react'
import type { LayoutDoc, LayoutItem, SeatNo, SeatNoScheme, SeatParty } from '@/lib/seating'
import {
  chairKeys, defaultSeatNo, duplicateLabels, formatSeatLabels, generateLabels, hasSeatNumbers, nextFirstNumber,
  schemesFor, SEAT_LABEL_RE, SEAT_PREFIX_RE, SEATNO_SCHEME_LABEL,
} from '@/lib/seatingChairs'
import type { ChairMark } from '@/components/seating/map/ItemShape'
import TableChart from '@/components/seating/map/TableChart'
import { mapPlan } from '@/components/seating/map/mapPlan'
import ChairButtonGrid, { useBoxWidth } from '@/components/seating/map/ChairButtonGrid'
import { patchItems } from './ops'
import { NumField, Segmented, SwitchRow, TextField } from './fields'

type TapMode = 'start' | 'edit'

export default function SeatNumbersPanel({
  item, doc, commit, parties,
}: {
  item: LayoutItem
  doc: LayoutDoc
  commit: (doc: LayoutDoc) => void
  /** แขกที่โต๊ะนี้ (null = ผังต้นแบบ ไม่มีแขก) */
  parties: readonly SeatParty[] | null
}) {
  const [mode, setMode] = useState<TapMode>('start')
  const [editKey, setEditKey] = useState<string | null>(null)
  // ขนาดรูปโต๊ะตามกล่องจริง (คอลัมน์ข้าง ~210px / แผ่นล่างบนมือถือ) — ขนาดเลขบนเก้าอี้คิดจากขนาดที่วาดจริง
  const [chartBox, chartW] = useBoxWidth<HTMLDivElement>(320)
  const on = hasSeatNumbers(item)
  const sn = on ? (item.seatno as SeatNo) : null
  const keys = chairKeys(item.shape, item.seats)
  const withChairs = (parties ?? []).filter(p => p.chairs && p.chairs.length > 0).length

  const setSn = (next: SeatNo | null) => {
    commit(patchItems(doc, new Set([item.id]), it => {
      const n: LayoutItem = { ...it }
      if (next) n.seatno = next
      else delete n.seatno
      return n
    }))
  }
  const patchSn = (p: Partial<SeatNo>) => {
    if (sn) setSn({ ...sn, ...p })
  }

  const dups = useMemo(() => (sn ? duplicateLabels(item) : []), [item, sn])
  const dupSet = useMemo(() => new Set(dups.map(d => d.toUpperCase())), [dups])
  const marks = useMemo(() => {
    if (!sn) return null
    const m: Record<string, ChairMark> = {}
    const dupSet = new Set(dups)
    for (const [k, v] of Object.entries(sn.labels)) if (dupSet.has(v.toUpperCase())) m[k] = { tone: 'dup' }
    if (mode === 'start' && !m[sn.start]) m[sn.start] = { tone: 'start' }
    if (mode === 'edit' && editKey && sn.labels[editKey] !== undefined) m[editKey] = { tone: 'picked' }
    return m
  }, [sn, dups, mode, editKey])

  if (item.type !== 'table') return null

  const nf = sn ? nextFirstNumber(doc, item, sn.prefix ?? '') : 1
  const schemes = schemesFor(item.shape)
  const manualCount = sn?.manual ? Object.keys(sn.manual).length : 0
  const editAuto = sn && editKey
    ? generateLabels(item, { scheme: sn.scheme, start: sn.start, dir: sn.dir, first: sn.first, prefix: sn.prefix })[editKey]
    : undefined
  const code = item.num !== undefined ? `${item.prefix ?? ''}${item.num}` : item.name ?? ''

  function tap(key: string) {
    if (!sn) return
    if (mode === 'start') {
      if (key !== sn.start) patchSn({ start: key })
    } else {
      setEditKey(key)
    }
  }
  function setManual(key: string, v: string) {
    if (!sn) return
    const manual = { ...(sn.manual ?? {}) }
    if (!v || v === editAuto) delete manual[key]
    else manual[key] = v
    setSn({ ...sn, manual: Object.keys(manual).length > 0 ? manual : undefined })
  }

  return (
    <section className="panel space-y-3 p-3" aria-label="เลขที่นั่ง">
      <SwitchRow
        label="กำหนดเลขที่นั่งแต่ละที่"
        on={on}
        disabled={!on && keys.length === 0}
        onToggle={() => {
          if (on) {
            setSn(null)
            setEditKey(null)
          } else {
            // 09/12/2569 เปิดเลขที่นั่ง = เริ่มที่ 1 (โต๊ะ 4 ที่ = 1–4) ; อยากต่อจากโต๊ะก่อนหน้า กดปุ่ม "ต่อจากโต๊ะก่อนหน้า" เอง
            const d = defaultSeatNo(item, 1)
            if (d) setSn(d)
          }
        }}
        note={on && withChairs > 0
          ? `แขก ${withChairs} กลุ่มเลือกที่นั่งไว้ — ปิดแล้วระบบจะถามก่อนล้างที่นั่ง`
          : 'เลขขึ้นบนเก้าอี้ในผัง แล้วจัดแขกลงเก้าอี้ได้ที่แท็บ "จัดการแขก"'}
      />
      {sn && (
        <>
          {schemes.length > 1 && (
            <Segmented<SeatNoScheme>
              label="รูปแบบเลข"
              value={sn.scheme}
              options={schemes.map(s => ({ value: s, label: SEATNO_SCHEME_LABEL[s] }))}
              onChange={v => v !== sn.scheme && patchSn({ scheme: v })}
            />
          )}
          {sn.scheme === 'around' && (
            <Segmented<'cw' | 'ccw'>
              label="ทิศทาง"
              value={sn.dir}
              options={[{ value: 'cw', label: 'ตามเข็มนาฬิกา' }, { value: 'ccw', label: 'ทวนเข็มนาฬิกา' }]}
              onChange={v => v !== sn.dir && patchSn({ dir: v })}
            />
          )}
          <div className="grid grid-cols-2 items-end gap-3">
            <NumField label="เลขแรก" value={sn.first} integer min={0} max={9999} onCommit={n => n !== null && n !== sn.first && patchSn({ first: n })} />
            <TextField
              label="อักษรนำหน้า"
              value={sn.prefix}
              max={3}
              placeholder="เช่น A"
              validate={v => (SEAT_PREFIX_RE.test(v) ? null : 'ตัวอักษร/ตัวเลข ไม่เกิน 3 ตัว')}
              onCommit={v => patchSn({ prefix: v || undefined })}
            />
          </div>
          {nf !== sn.first && (
            <button type="button" className="btn-secondary min-h-[44px] w-full" onClick={() => patchSn({ first: nf })}>
              ต่อจากโต๊ะก่อนหน้า ({nf})
            </button>
          )}
          <Segmented<TapMode>
            label="แตะเก้าอี้เพื่อ"
            value={mode}
            options={[{ value: 'start', label: 'เลือกจุดเริ่ม' }, { value: 'edit', label: 'แก้เลขเอง' }]}
            onChange={v => {
              setMode(v)
              if (v === 'start') setEditKey(null)
            }}
          />
          <div ref={chartBox} className="rounded-lg border border-gray-200 bg-white p-2">
            <TableChart
              item={item}
              marks={marks}
              interactive
              sideTags
              onChairTap={tap}
              widthPx={chartW}
              maxHeightPx={360}
              accent={mapPlan(doc.items).byId.get(item.id)?.accent}
              ariaLabel={`ผังที่นั่งโต๊ะ ${code}`.trim()}
            />
          </div>
          {/* ปุ่มเลข 44px แยกตามฝั่ง — แตะง่ายกว่าเก้าอี้ในรูป (iPad/คอลัมน์แคบ) */}
          <ChairButtonGrid
            item={item}
            onTap={tap}
            stateOf={(k, label) => {
              const dup = dupSet.has(label.toUpperCase())
              const isStart = mode === 'start' && k === sn.start
              const isEdit = mode === 'edit' && k === editKey
              const extra = `${isStart ? ' (จุดเริ่ม)' : ''}${isEdit ? ' (กำลังแก้)' : ''}${dup ? ' (เลขซ้ำ)' : ''}`
              return {
                tone: isEdit ? 'active' : dup ? 'dup' : isStart ? 'start' : 'free',
                pressed: isStart || isEdit,
                sub: isStart ? 'เริ่ม' : dup ? 'ซ้ำ' : undefined,
                ariaLabel: `ที่นั่ง ${label}${extra}`,
              }
            }}
          />
          {mode === 'edit' && sn && editKey && sn.labels[editKey] !== undefined && (
            <div className="space-y-2 rounded-lg bg-gray-50 p-2">
              <TextField
                key={editKey}
                label={`เลขของเก้าอี้นี้ (อัตโนมัติ ${editAuto ?? '-'})`}
                value={sn.manual?.[editKey] ?? ''}
                max={8}
                placeholder={editAuto}
                validate={v => (v === '' || SEAT_LABEL_RE.test(v) ? null : 'ตัวอักษร/ตัวเลข 1–8 ตัว')}
                onCommit={v => setManual(editKey, v)}
              />
              {sn.manual?.[editKey] !== undefined && (
                <button type="button" className="btn-secondary min-h-[44px]" onClick={() => setManual(editKey, '')}>ใช้เลขอัตโนมัติ</button>
              )}
            </div>
          )}
          {mode === 'edit' && !editKey && <p className="field-hint">แตะเก้าอี้ในรูปเพื่อแก้เลขของเก้าอี้ตัวนั้น</p>}
          <p className="text-sm text-gray-700">
            เลขที่นั่ง {formatSeatLabels(Object.values(sn.labels))}
            {manualCount > 0 && <span className="text-gray-600"> · แก้เอง {manualCount} ที่</span>}
          </p>
          {manualCount > 0 && (
            <button type="button" className="btn-secondary min-h-[44px]" onClick={() => { setSn({ ...sn, manual: undefined }); setEditKey(null) }}>
              ล้างเลขที่แก้เองทั้งหมด
            </button>
          )}
          {dups.length > 0 && (
            <p className="alert-err text-sm" role="alert">เลข {dups.join(', ')} ซ้ำกัน — แก้ให้ไม่ซ้ำก่อน ระบบจึงจะบันทึกผัง</p>
          )}
        </>
      )}
      {!on && keys.length === 0 && <p className="field-hint">ตั้งจำนวนที่นั่ง 1–60 ก่อน จึงกำหนดเลขที่นั่งได้</p>}
    </section>
  )
}
