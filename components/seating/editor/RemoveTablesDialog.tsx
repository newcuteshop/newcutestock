'use client'
// ===== ตัวแก้ผัง: ยืนยันลบโต๊ะที่ยังมีแขกนั่ง — "แขก N กลุ่มจะกลายเป็นยังไม่มีโต๊ะ" =====
// ยืนยัน = บันทึกผังพร้อม p_unassign_removed=true (แขกของโต๊ะนั้นกลับไปอยู่รายการ "ยังไม่มีโต๊ะ")
// ยกเลิก = ไม่ลบ (ถ้าลบไปแล้วในเครื่อง → ใส่โต๊ะกลับคืน)
// kind='chairs' (fix-14): ลดที่นั่ง/ปิดเลขที่นั่ง/เปลี่ยนรูปทรง จนเก้าอี้ที่แขกเลือกไว้หายไป → ยืนยัน = ล้างเฉพาะที่นั่งนั้น (แขกยังอยู่โต๊ะเดิม)
//   12/12/2569 (ผลตรวจรอบ 3): เดิมบอก "เลขที่นั่งของแขกกลุ่มอื่นไม่เปลี่ยน" — ไม่จริง (โต๊ะยาว/เหลี่ยม เลขเก้าอี้ที่เหลือเรียงใหม่ได้)
//   → บอกตามจริง + ชี้ไปแถบเตือนเลขที่นั่งเหนือผัง (ปุ่ม "คงเลขเดิม")
// context (fix-15): หน้าแก้ผังสถานที่ที่ผูกกับงาน — แขกเป็นของงานนั้น (บอกชื่องานให้ชัด)
// stale (09/12/2569): ไม่มีโต๊ะ/เก้าอี้ให้คืนทั้งในเครื่องและผังล่าสุดในระบบ → บอกตรงๆ ; "ยังไม่บันทึก" = ปิดกล่อง (ไม่ถามวน) ; busy = กำลังโหลดผังล่าสุด
//   หน้าผังสถานที่ไม่มีรายชื่อแขก → tables มาแบบไม่มีแขก = แสดงรหัสโต๊ะที่ลบ ("โต๊ะที่ลบ: A2, B12")
import { AlertTriangle } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON } from '@/components/theme/icons'
import { partySize, type SeatParty } from '@/lib/seating'

/** 12/12/2569 ข้อความจริงเรื่องเลขของเก้าอี้ที่เหลือ (เดิม "เลขที่นั่งของแขกกลุ่มอื่นไม่เปลี่ยน" — ไม่จริงกับโต๊ะยาว/เหลี่ยม) */
export const RELABEL_NOTE = 'เก้าอี้ที่เหลืออาจได้เลขใหม่ตามจำนวนที่นั่ง/รูปทรง (แขกกลุ่มอื่นยังนั่งเก้าอี้ตัวเดิม) — ถ้าบอกเลขที่นั่งหรือพิมพ์ป้ายไปแล้ว ดูแถบ "เลขที่นั่งเปลี่ยน" เหนือผัง แล้วกด "คงเลขเดิม"'

export interface RemovedTableInfo {
  id: string
  code: string
  parties: readonly SeatParty[]
}

export default function RemoveTablesDialog({
  tables, count, onConfirm, onCancel, kind = 'tables', chairsAlso = 0, context = null, stale = false, busy = false,
}: {
  tables: readonly RemovedTableInfo[]
  /** จำนวนกลุ่มแขก (จากฐานข้อมูลเมื่อรู้ ; ไม่รู้ = นับจากรายการในเครื่อง) */
  count: number
  onConfirm: () => void
  onCancel: () => void
  kind?: 'tables' | 'chairs'
  /** ยืนยันครั้งนี้จะล้างที่นั่งของแขกโต๊ะอื่นด้วย (เก้าอี้ที่เลือกไว้ไม่มีแล้ว) — ฐานข้อมูลบอกมาพร้อมกัน */
  chairsAlso?: number
  /** บริบท เช่น "ผังนี้ผูกกับงาน ก & ข — แขกเป็นของงานนั้น" (fix-15) */
  context?: string | null
  /** ไม่มีอะไรให้คืนแล้ว (โหลดผังล่าสุดมาเทียบแล้ว) */
  stale?: boolean
  /** กำลังโหลดผังล่าสุด — ปุ่มกดไม่ได้ */
  busy?: boolean
}) {
  const n = count || tables.reduce((s, t) => s + t.parties.length, 0)
  const withGuests = tables.filter(t => t.parties.length > 0)
  const codesOnly = withGuests.length > 0 ? [] : tables
  if (stale) {
    const chairs = kind === 'chairs'
    return (
      <DialogShell
        title={chairs ? 'ที่นั่งที่แขกเลือกไว้ไม่มีในผังนี้' : 'มีแขกนั่งโต๊ะที่ไม่มีในผังนี้'}
        subtitle={`แขก ${n} กลุ่ม — ผังยังไม่ถูกบันทึกจนกว่าจะเลือก`}
        icon={<AlertTriangle {...ICON} />}
        tone="warn"
        onClose={onCancel}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onCancel}>ยังไม่บันทึก (ปิดกล่องนี้)</button>
            <button type="button" className="btn-danger" onClick={onConfirm}>
              {chairs ? 'บันทึก และล้างที่นั่งที่ไม่มีแล้ว' : 'บันทึก และให้แขกกลุ่มนี้เป็น "ยังไม่มีโต๊ะ"'}
            </button>
          </div>
        }
      >
        {context && <p className="alert-info text-sm">{context}</p>}
        <p className="text-sm text-gray-700">
          {chairs
            ? 'ผังในเครื่องนี้และผังล่าสุดในระบบไม่มีเก้าอี้ที่แขกกลุ่มนี้เลือกไว้ให้คืน (ข้อมูลค้างจากก่อนหน้า) — บันทึก = แขกยังอยู่โต๊ะเดิม แต่ต้องเลือกที่นั่งใหม่'
            : context
              ? 'แขกของงานนั้นนั่งโต๊ะที่ไม่มีในผังสถานที่นี้ (ผังสถานที่ไม่มีโต๊ะเหล่านั้นให้คืน) — บันทึก = งานนั้นจะไม่มีโต๊ะเหล่านั้น และแขกกลุ่มนี้ต้องจัดโต๊ะใหม่'
              : 'ผังในเครื่องนี้และผังล่าสุดในระบบไม่มีโต๊ะของแขกกลุ่มนี้ให้ใส่คืน (ข้อมูลค้างจากก่อนหน้า) — บันทึก = แขกกลุ่มนี้ต้องจัดโต๊ะใหม่ โต๊ะในผังไม่ถูกลบ'}
        </p>
        <p className="text-sm text-gray-700">
          ถ้าไม่แน่ใจ กด &quot;ยังไม่บันทึก&quot; แล้วเช็คแขกกลุ่มนี้ในแท็บ &quot;จัดการแขก&quot;{context ? ' ของงานนั้น' : ''} ก่อน — ผังที่แก้ไว้ยังอยู่ในเครื่องนี้ แตะสถานะการบันทึกเพื่อเปิดกล่องนี้อีกครั้ง
        </p>
      </DialogShell>
    )
  }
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
            <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>{busy ? 'กำลังโหลดผังล่าสุด…' : 'ไม่บันทึก (คืนเก้าอี้)'}</button>
            <button type="button" className="btn-danger" disabled={busy} onClick={onConfirm}>บันทึก และล้างที่นั่งที่หายไป</button>
          </div>
        }
      >
        {context && <p className="alert-info text-sm">{context}</p>}
        <p className="text-sm text-gray-700">เกิดจากลดจำนวนที่นั่ง ปิดเลขที่นั่ง หรือเปลี่ยนรูปทรงโต๊ะ</p>
        <p className="text-sm text-gray-700">{RELABEL_NOTE}</p>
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
          <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>{busy ? 'กำลังโหลดผังล่าสุด…' : 'ไม่ลบ (เก็บโต๊ะไว้)'}</button>
          <button type="button" className="btn-danger" disabled={busy} onClick={onConfirm}>
            ลบโต๊ะ และย้ายแขกไป &quot;ยังไม่มีโต๊ะ&quot;{chairsAlso > 0 ? ` + ล้างที่นั่ง ${chairsAlso} กลุ่ม` : ''}
          </button>
        </div>
      }
    >
      {context && <p className="alert-info text-sm">{context}</p>}
      {chairsAlso > 0 && (
        <p className="alert-warn text-sm">และแขก {chairsAlso} กลุ่มที่โต๊ะอื่นจะต้องเลือกที่นั่งใหม่ (เก้าอี้ที่เลือกไว้ไม่มีแล้วในผังใหม่ — ยังอยู่โต๊ะเดิม)</p>
      )}
      {withGuests.length > 0 ? (
        <ul className="space-y-2">
          {withGuests.map(t => (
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
        <p className="text-sm text-gray-700">
          {context ? `แขก ${n} กลุ่มของงานนั้นนั่งโต๊ะที่ถูกลบออกจากผัง` : `ระบบพบว่ามีแขก ${n} กลุ่มนั่งโต๊ะที่ถูกลบออกจากผัง (อาจถูกจัดโต๊ะจากอีกเครื่องเมื่อสักครู่)`}
          {codesOnly.length > 0 && (
            <span className="mt-1 block break-words font-semibold text-gray-900">
              โต๊ะที่ลบ: {codesOnly.map(t => t.code || '(ไม่มีเลข)').join(', ')}
            </span>
          )}
        </p>
      )}
      <p className="text-sm text-gray-700">
        แขกเหล่านี้จะยังอยู่ในรายชื่อ แต่ต้องจัดโต๊ะให้ใหม่ในแท็บ &quot;จัดการแขก&quot;{context ? ' ของงานนั้น' : ''} — QR/ลิงก์ของแขกจะบอกว่ายังไม่ได้จัดโต๊ะ
      </p>
    </DialogShell>
  )
}
