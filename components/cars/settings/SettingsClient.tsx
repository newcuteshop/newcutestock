'use client'
// ตั้งค่าร้านเช่ารถ (ผู้จัดการ): 6 แท็บ ฟอร์มเดียว ปุ่มบันทึกเดียว ส่งเฉพาะช่องที่แก้ — กดซ้ำหลังเน็ตหลุดได้ (ทับค่าเดิม)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Banknote, Car, Loader2, RotateCcw, Save, ScrollText, SlidersHorizontal, Store, Tags, type LucideIcon } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import TabBar, { tabPanelProps } from '@/components/wedding/settings/TabBar'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { setPageUrl } from '@/components/cars/kit/useBackLayer'
import { useUnsavedGuard } from '@/components/cars/kit/useUnsavedGuard'
import { carTitle, parseCarSettings, type CarBoot } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { SettingsContext, type Ask, type SettingsCtx } from './parts'
import { TABS, TAB_KEYS, TAB_LABEL, changedKeys, collect, isTab, keyOfError, liveSettings, loadDraft, mergeSaved, saveDraft, tabOf, toForm, type FormKey, type SettingsForm, type TabKey } from './settingsForm'
import ShopTab from './ShopTab'
import MoneyTab from './MoneyTab'
import RulesTab from './RulesTab'
import { sameAsShop, type CarFollow } from './ownRules'
import HandoverTab from './HandoverTab'
import OptionsTab from './OptionsTab'
import ClausesTab from './ClausesTab'

const TAB_ICON: Readonly<Record<TabKey, LucideIcon>> = { shop: Store, money: Banknote, rules: SlidersHorizontal, handover: Car, options: Tags, clauses: ScrollText }
const NO_ERRORS = {}

export default function SettingsClient({ boot, canUsers }: { boot: CarBoot; canUsers: boolean }) {
  const router = useRouter()
  const [saved, setSaved] = useState(boot.settings)
  const [form, setForm] = useState(() => toForm(boot.settings))
  const [tab, setTab] = useState<TabKey>('shop')
  const [tried, setTried] = useState(0)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [asking, setAsking] = useState<Ask | null>(null)
  const [restored, setRestored] = useState(false)
  const [follow, setFollow] = useState<CarFollow[]>([]) // รถที่ยังใช้ตัวเลขเดิมของร้านหลังแก้กติกา

  const { values, errors } = useMemo(() => collect(form), [form])
  const was = useMemo(() => collect(toForm(saved)).values, [saved])
  const dirty = useMemo(() => changedKeys(values, was), [values, was])
  const live = useMemo(() => liveSettings(saved, values), [saved, values])
  const dirtyTabs = TABS.filter(t => TAB_KEYS[t].some(k => dirty.includes(k)))
  const guard = useUnsavedGuard(dirty.length > 0, '/cars')

  // ร่างที่พิมพ์ค้าง: อ่านก่อน แล้วค่อยเริ่มเขียน (effect ทำงานตามลำดับที่ประกาศ)
  useEffect(() => {
    const d = loadDraft(toForm(boot.settings))
    if (d) { setForm(d); setRestored(true) }
    const fromHash = () => { const h = window.location.hash.slice(1); if (isTab(h)) setTab(h) }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ครั้งแรกที่เปิดหน้าเท่านั้น
  }, [])
  useEffect(() => { saveDraft(form, dirty) }, [form, dirty])

  // บันทึกไม่ผ่าน → ไปช่องแดงช่องแรก (รอให้แท็บ/ข้อสัญญาเปิดก่อน)
  useEffect(() => {
    if (tried === 0) return
    const t = setTimeout(() => {
      const el = document.querySelector<HTMLElement>('[role="tabpanel"] [aria-invalid="true"], [role="tabpanel"] [data-bad]')
      el?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: 'center' })
    }, 80)
    return () => clearTimeout(t)
  }, [tried])

  const set = useCallback(<K extends FormKey>(k: K, v: SettingsForm[K]) => { setForm(f => ({ ...f, [k]: v })); setMsg(null) }, [])
  function choose(next: TabKey) {
    setTab(next)
    setPageUrl(`#${next}`)
  }
  function reset() {
    setForm(toForm(saved))
    setTried(0)
    setMsg(null)
  }

  async function save() {
    if (busyRef.current || dirty.length === 0) return
    const bad = Object.keys(errors).map(keyOfError).filter(k => dirty.includes(k)).map(tabOf)
    if (bad.length > 0) {
      const to = bad.includes(tab) ? tab : bad[0]
      choose(to)
      setTried(n => n + 1)
      setMsg({ ok: false, text: `ยังไม่ได้บันทึก แก้ช่องสีแดงในแท็บ "${TAB_LABEL[to]}" ก่อน` })
      return
    }
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    const res = await carRpc<unknown>('car_save_settings', { p: Object.fromEntries(dirty.map(k => [k, values[k]])) })
    busyRef.current = false
    setBusy(false)
    if (!res.ok || !res.data) { setMsg({ ok: false, text: res.ok ? 'บันทึกไม่สำเร็จ ลองกดบันทึกอีกครั้ง' : res.error }); return }
    const next = parseCarSettings(res.data)
    setFollow(sameAsShop(boot.cars, saved, next))
    setSaved(next)
    setForm(f => mergeSaved(f, next))
    setTried(0)
    setRestored(false)
    setMsg({ ok: true, text: 'บันทึกแล้ว' })
    router.refresh() // ชื่อร้าน/โลโก้บนเมนู + หน้าอื่นที่ใช้ค่าเหล่านี้
  }

  /** ปรับเฉพาะรถที่ค่าเดิมเท่ากับค่าเดิมของร้าน ; รถที่ตั้งเองต่างจากร้านไม่ถูกแตะ */
  async function applyFollow() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    let left = follow, fail = ''
    for (const x of follow) {
      const res = await carRpc('car_save_car', { p_id: x.car.id, p: x.patch })
      if (!res.ok) { fail = res.error; break }
      left = left.filter(y => y !== x)
    }
    busyRef.current = false
    setBusy(false)
    setFollow([])
    setMsg(fail ? { ok: false, text: `ปรับรถไม่ครบ เหลือ ${left.map(x => carTitle(x.car)).join(', ')} แก้ที่หน้ารถคันนั้น: ${fail}` } : { ok: true, text: `บันทึกแล้ว ปรับรถตามร้าน ${follow.length} คัน` })
    router.refresh()
  }

  const ctx: SettingsCtx = { form, set, errors: tried > 0 ? errors : NO_ERRORS, tried, live, boot, busy, ask: setAsking }

  return (
    <SettingsContext.Provider value={ctx}>
      <TabBar tabs={TABS.map(t => ({ key: t, label: TAB_LABEL[t], icon: TAB_ICON[t], dot: dirtyTabs.includes(t) }))} value={tab} onChange={choose} idPrefix="cs" label="หมวดการตั้งค่า" />
      {restored && dirty.length > 0 && <DialogMessage tone="info" text="เอาข้อมูลที่พิมพ์ค้างไว้กลับมาให้แล้ว ยังไม่ได้บันทึก" />}

      <div {...tabPanelProps('cs', tab)}>
        <fieldset disabled={busy} className="min-w-0">
          {tab === 'shop' && <ShopTab />}
          {tab === 'money' && <MoneyTab />}
          {tab === 'rules' && <RulesTab />}
          {tab === 'handover' && <HandoverTab canUsers={canUsers} />}
          {tab === 'options' && <OptionsTab />}
          {tab === 'clauses' && <ClausesTab />}
        </fieldset>
      </div>

      <div className="sticky bottom-0 z-20 -mx-3 sm:-mx-4 md:mx-0 bottom-bar px-3 py-3 sm:px-5 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[env(safe-area-inset-bottom)] after:bg-white">
        {msg && !msg.ok && <div className="mb-2"><DialogMessage tone="err" text={msg.text} /></div>}
        <div className="flex items-center gap-2 sm:gap-3">
          <p aria-live="polite" className="min-w-0 flex-1 break-words text-sm text-gray-700">
            {busy ? 'กำลังบันทึก...' : dirty.length > 0 ? `ยังไม่บันทึก: ${dirtyTabs.map(t => TAB_LABEL[t]).join(', ')}` : msg?.ok ? msg.text : 'บันทึกครบแล้ว'}
          </p>
          {dirty.length > 0 && (
            <button type="button" disabled={busy} className="btn-secondary shrink-0 px-3 sm:px-4" onClick={() => setAsking({
              title: 'ทิ้งสิ่งที่แก้ไว้', body: `ที่แก้ในแท็บ ${dirtyTabs.map(t => TAB_LABEL[t]).join(', ')} จะกลับเป็นค่าที่บันทึกไว้ล่าสุด`, confirm: 'ทิ้งที่แก้ไว้', run: reset,
            })}><RotateCcw {...ICON_SM} />ทิ้งที่แก้</button>
          )}
          <button type="button" disabled={busy || dirty.length === 0} onClick={() => void save()} className="btn-primary min-h-[48px] shrink-0 px-4 sm:px-6">
            {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}บันทึก
          </button>
        </div>
      </div>

      <ConfirmDialog open={asking !== null} title={asking?.title ?? ''} confirmLabel={asking?.confirm ?? ''} tone="danger" onCancel={() => setAsking(null)} onConfirm={() => { asking?.run(); setAsking(null) }}>
        <p>{asking?.body}</p>
      </ConfirmDialog>
      <ConfirmDialog open={follow.length > 0} title="ปรับรถที่ใช้ตัวเลขเดิมด้วยไหม" confirmLabel="ปรับรถด้วย" busy={busy} onCancel={() => setFollow([])} onConfirm={() => void applyFollow()}>
        <p>บันทึกค่าของร้านแล้ว แต่รถเหล่านี้ยังใช้ตัวเลขเดิมของร้านอยู่</p>
        <ul className="list-disc space-y-0.5 pl-5">{follow.map(x => <li key={x.car.id} className="break-words">{carTitle(x.car)}: {x.text}</li>)}</ul>
        <p>ใบเช่าที่ทำไว้แล้วไม่เปลี่ยน</p>
      </ConfirmDialog>
      <ConfirmDialog open={guard.leaveTo !== null} title="ยังไม่ได้บันทึก" confirmLabel="ออกโดยไม่บันทึก" tone="danger" onCancel={guard.stay} onConfirm={() => { saveDraft(form, []); guard.leave() }}>
        <p>ที่แก้ในแท็บ {dirtyTabs.map(t => TAB_LABEL[t]).join(', ')} จะหายไป</p>
      </ConfirmDialog>
    </SettingsContext.Provider>
  )
}
