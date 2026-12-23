'use client'
// กล่องโค้ดหลายบรรทัด + ปุ่มคัดลอกใหญ่ (โค้ด widget ที่ต้องวางในแอป Scriptable)
import { useEffect, useId, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'

type State = '' | 'copied' | 'manual'

export default function CodeBox({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<State>('')
  const box = useRef<HTMLTextAreaElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const id = useId()

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  /** เลือกข้อความทั้งหมด — Safari บนไอโฟนไม่รับ select() กับช่องอ่านอย่างเดียว ต้องกำหนดช่วงเอง */
  function selectAll() {
    const el = box.current
    if (!el) return
    el.focus()
    el.setSelectionRange(0, el.value.length)
  }

  function done(ok: boolean) {
    if (timer.current) clearTimeout(timer.current)
    setState(ok ? 'copied' : 'manual')
    if (ok) timer.current = setTimeout(() => setState(''), 4000)
    else selectAll() // เลือกไว้ให้แล้ว เหลือแค่กดคัดลอกเอง
  }

  // Safari ให้คัดลอกเฉพาะตอนที่นิ้วเพิ่งแตะปุ่ม → ต้องสั่งทันที ห้ามมี await คั่นก่อน
  function copy() {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(value).then(() => done(true), () => done(false))
      return
    }
    selectAll()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    done(ok)
  }

  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id} className="field-label">{label}</label>
      <textarea
        ref={box}
        id={id}
        readOnly
        rows={5}
        value={value}
        onFocus={selectAll}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="input w-full resize-none break-all font-mono leading-snug md:text-sm"
      />
      <button type="button" onClick={copy} className="btn-primary min-h-[48px] w-full">
        {state === 'copied' ? <Check {...ICON_SM} /> : <Copy {...ICON_SM} />}
        {state === 'copied' ? 'คัดลอกแล้ว' : 'คัดลอกโค้ด'}
      </button>
      <p className="field-hint min-h-[1rem]" aria-live="polite">
        {state === 'copied' ? 'คัดลอกแล้ว ไปวางในแอป Scriptable ได้เลย'
          : state === 'manual' ? 'คัดลอกให้ไม่ได้ — แตะค้างที่โค้ดในช่อง เลือกทั้งหมด แล้วกดคัดลอก' : ''}
      </p>
    </div>
  )
}
