// ===== ชุดทดสอบฟังก์ชันล้วนของร้านผังงานแต่ง (TypeScript) — ไม่แตะฐานข้อมูล/เน็ต =====
// วิธีรัน (จากโฟลเดอร์โปรเจกต์):  node tools/seat-tests/run.mjs [คำกรองชื่อไฟล์ …]
// ต้องใช้ Node ≥ 22.18 หรือ ≥ 23.6 (โหลดไฟล์ .ts ได้เองโดยตัดชนิดข้อมูลทิ้ง) — ไฟล์ .ts ที่ทดสอบจึงห้ามมี import ตอนรัน
// รันทุกไฟล์ tools/seat-tests/*.test.mjs ตามลำดับชื่อ ; แต่ละไฟล์ export default async function (t) แล้วใช้
//   t.test(ชื่อ, async () => { … })  · t.eq(ได้, ควรได้, ข้อความ)  · t.ok(ค่า, ข้อความ)  · t.near(ได้, ควรได้, คลาด, ข้อความ)
//   t.load('lib/seating.ts') = import ไฟล์ในโปรเจกต์ · t.repo = path โฟลเดอร์โปรเจกต์ · t.readText(rel) = อ่านไฟล์ในโปรเจกต์
// ผิดอย่างน้อย 1 ข้อ → exit code 1 · แบ่งรันพร้อมกันหลายหน้าต่างได้: PART=1/4 … PART=4/4
//   หลายไฟล์ = แบ่งทีละไฟล์ · ไฟล์เดียว = แบ่งทีละหัวข้อ (ใช้กับ agenda-scriptable ; บางไฟล์หัวข้อต้องทำต่อกัน แบ่งไม่ได้)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isDeepStrictEqual, inspect } from 'node:util'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..')

// Node เตือน "MODULE_TYPELESS_PACKAGE_JSON" ทุกไฟล์ .ts ที่โหลด (package.json ไม่ได้ระบุ type) — ไม่เกี่ยวกับผลทดสอบ ซ่อนไว้
process.removeAllListeners('warning')
process.on('warning', w => {
  if (w.code === 'MODULE_TYPELESS_PACKAGE_JSON' || w.name === 'ExperimentalWarning') return
  process.stderr.write(`${w.name}: ${w.message}\n`)
})

const [maj, min] = process.versions.node.split('.').map(Number)
if (!((maj === 22 && min >= 18) || (maj === 23 && min >= 6) || maj >= 24)) {
  process.stderr.write(`ต้องใช้ Node ≥ 22.18 / 23.6 (เครื่องนี้ ${process.versions.node})\n`)
  process.exit(1)
}

const filters = process.argv.slice(2)
const [part, parts] = /^[1-9]\d*\/[1-9]\d*$/.test(process.env.PART ?? '') ? process.env.PART.split('/').map(Number) : [1, 1]
let files = fs.readdirSync(HERE)
  .filter(f => f.endsWith('.test.mjs'))
  .filter(f => filters.length === 0 || filters.some(x => f.includes(x)))
  .sort()
const split = files.length === 1 ? parts : 1 // แบ่งหัวข้อในไฟล์
if (split === 1) files = files.filter((_, i) => i % parts === part - 1)

let pass = 0
let fail = 0
const failures = []

function show(v) {
  return inspect(v, { depth: 6, breakLength: 140 })
}

for (const file of files) {
  const tests = []
  let current = file
  const t = {
    repo: REPO,
    load: rel => import(pathToFileURL(path.join(REPO, rel)).href),
    readText: rel => fs.readFileSync(path.join(REPO, rel), 'utf8'),
    exists: rel => fs.existsSync(path.join(REPO, rel)),
    test(name, fn) { tests.push({ name, fn }) },
    ok(v, msg = 'ควรเป็นจริง') {
      if (v) pass++
      else { fail++; failures.push(`${current} › ${msg}`) }
    },
    eq(actual, expected, msg = 'ค่าไม่ตรง') {
      if (isDeepStrictEqual(actual, expected)) pass++
      else { fail++; failures.push(`${current} › ${msg}\n      ได้:      ${show(actual)}\n      ควรได้:  ${show(expected)}`) }
    },
    near(actual, expected, eps = 1e-6, msg = 'ค่าไม่ใกล้เคียง') {
      if (typeof actual === 'number' && Math.abs(actual - expected) <= eps) pass++
      else { fail++; failures.push(`${current} › ${msg}\n      ได้: ${show(actual)}  ควรได้: ${show(expected)} ±${eps}`) }
    },
  }
  const before = fail
  try {
    const mod = await import(pathToFileURL(path.join(HERE, file)).href)
    if (typeof mod.default !== 'function') throw new Error('ไฟล์ทดสอบต้อง export default async function (t)')
    await mod.default(t)
    for (const [i, { name, fn }] of tests.entries()) {
      if (i % split !== (split > 1 ? part - 1 : 0)) continue
      current = `${file} › ${name}`
      try {
        await fn()
      } catch (err) {
        fail++
        failures.push(`${current} › โยน error: ${err && err.stack ? err.stack : err}`)
      }
    }
  } catch (err) {
    fail++
    failures.push(`${file} › โหลด/รันไม่ได้: ${err && err.stack ? err.stack : err}`)
  }
  process.stdout.write(`${fail === before ? 'ผ่าน' : 'ไม่ผ่าน'}  ${file}  (${tests.length} หัวข้อ${split > 1 ? ` ส่วนที่ ${part}/${parts}` : ''})\n`)
}

for (const f of failures) process.stdout.write(`  - ${f}\n`)
process.stdout.write(`\nรวม: ผ่าน ${pass} ข้อ · ไม่ผ่าน ${fail} ข้อ · ${files.length} ไฟล์\n`)
process.exit(fail > 0 || files.length === 0 ? 1 : 0)
