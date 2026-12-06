'use client'
// ===== ตัวแก้ผัง: ยืนยันลบโต๊ะที่ยังมีแขกนั่ง — "แขก N กลุ่มจะกลายเป็นยังไม่มีโต๊ะ" =====
// ยืนยัน = บันทึกผังพร้อม p_unassign_removed=true (แขกของโต๊ะนั้นกลับไปอยู่รายการ "ยังไม่มีโต๊ะ")
// ยกเลิก = ไม่ลบ (ถ้าลบไปแล้วในเครื่อง → ใส่โต๊ะกลับคืน)
// kind='chairs' (fix-14): ลดที่นั่ง/ปิดเลขที่นั่ง/เปลี่ยนรูปทรง จนเก้าอี้ที่แขกเลือกไว้หายไป → ยืนยัน = ล้างเฉพาะที่นั่งนั้น (แขกยังอยู่โต๊ะเดิม)
import { AlertTriangle } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON } from '@/components/theme/icons'
import { partySize, type SeatParty } from '@/lib/seating'

export interface RemovedTableInfo {
  id: string
  code: string
  parties: readonly SeatParty[]
}

export default function RemoveTablesDialog({
  tables, count, onConfirm, onCancel, kind = 'tables', chairsAlso = 0,
}: {
  tables: readonly RemovedTableInfo[]
  /** จำนวนกลุ่มแขก (จากฐานข้อมูลเมื่อรู้ ; ไม่รู้ = นับจากรายการในเครื่อง) */
  count: number
  onConfirm: () => void
  onCancel: () => void
  kind?: 'tables' | 'chairs'
  /** ยืนยันครั้งนี้จะล้างที่นั่งของแขกโต๊ะอื่นด้วย (เก้าอี้ที่เลือกไว้ไม่มีแล้ว) — ฐานข้อมูลบอกมาพร้อมกัน */
  chairsAlso?: number
}) {
  const n = count || tables.reduce((s, t) => s + t.parties.length, 0)
  if (kind === 'chairs') {
    return (
      <DialogShell
        title="เก้าอี้ที่แขกเลือกไว้จะหายไป"
        subtitle={`แขก ${n} กลุ่มต้องเลือกที่นั่งใหม่ (ยังอยู่โต๊ะเดิม)`}
        icon={<AlertTriangle {...ICON} />}
        tone="warn"
        onClose={onCancel}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onCancel}>ไม่บันทึก (คืนเก้าอี้)</button>
            <button type="button" className="btn-danger" onClick={onConfirm}>บันทึก และล้างที่นั่งที่หายไป</button>
          </div>
        }
      >
        <p className="text-sm text-gray-700">เกิดจากลดจำนวนที่นั่ง ปิดเลขที่นั่ง หรือเปลี่ยนรูปทรงโต๊ะ — เลขที่นั่งของแขกกลุ่มอื่นไม่เปลี่ยน</p>
      </DialogShell>
    )
  }
  return (
    <DialogShell
      title="ลบโต๊ะที่มีแขกนั่งอยู่"
      subtitle={`แขก ${n} กลุ่มจะกลายเป็นยังไม่มีโต๊ะ`}
      icon={<AlertTriangle {...ICON} />}
      tone="warn"
      onClose={onCancel}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onCancel}>ไม่ลบ (เก็บโต๊ะไว้)</button>
          <button type="button" className="btn-danger" onClick={onConfirm}>
            ลบโต๊ะ และย้ายแขกไป &quot;ยังไม่มีโต๊ะ&quot;{chairsAlso > 0 ? ` + ล้างที่นั่ง ${chairsAlso} กลุ่ม` : ''}
          </button>
        </div>
      }
    >
      {chairsAlso > 0 && (
        <p className="alert-warn text-sm">และแขก {chairsAlso} กลุ่มที่โต๊ะอื่นจะต้องเลือกที่นั่งใหม่ (เก้าอี้ที่เลือกไว้ไม่มีแล้วในผังใหม่ — ยังอยู่โต๊ะเดิม)</p>
      )}
      <p className="text-sm text-gray-700">
        แขกเหล่านี้จะยังอยู่ในรายชื่อ แต่ต้องจัดโต๊ะให้ใหม่ในแท็บ &quot;แขก&quot; — QR/ลิงก์ของแขกจะบอกว่ายังไม่ได้จัดโต๊ะ
      </p>
      {tables.length > 0 ? (
        <ul className="space-y-2">
          {tables.map(t => (
            <li key={t.id} className="panel p-3 text-sm">
              <p className="font-semibold text-gray-900">โต๊ะ {t.code || '(ไม่มีเลข)'} · {t.parties.length} กลุ่ม</p>
              <p className="break-words text-gray-700">
                {t.parties.slice(0, 8).map(p => `${p.nickname || p.name} (${partySize(p)})`).join(', ')}
                {t.parties.length > 8 ? ` และอีก ${t.parties.length - 8} กลุ่ม` : ''}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-700">ระบบพบว่ามีแขก {n} กลุ่มนั่งโต๊ะที่ถูกลบออกจากผัง (อาจถูกจัดโต๊ะจากอีกเครื่องเมื่อสักครู่)</p>
      )}
    </DialogShell>
  )
}
