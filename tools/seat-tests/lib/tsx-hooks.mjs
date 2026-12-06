// ===== ตัวช่วยชุดทดสอบ: โหลดคอมโพเนนต์ .tsx ของโปรเจกต์ใน Node (แปลงด้วย sucrase ที่มีใน node_modules อยู่แล้ว) =====
// ใช้กับชุดทดสอบที่ต้องเรนเดอร์หน้าแขกจริง (react-dom/server) — ไม่แตะเน็ต/ฐานข้อมูล
// - '@/x' → <โปรเจกต์>/x ; import แบบไม่ใส่นามสกุล → ลอง .ts / .tsx / index.ts / index.tsx
// - ไฟล์ .ts/.tsx ของโปรเจกต์ (นอก node_modules) แปลง TypeScript + JSX (runtime อัตโนมัติ) เป็น ES module
import fs from 'node:fs'
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..', '..')
const require = createRequire(path.join(REPO, 'package.json'))
const { transform } = require('sucrase')

const EXTS = ['.ts', '.tsx', '/index.ts', '/index.tsx']
const isOurs = file => file.startsWith(REPO) && !file.includes(`${path.sep}node_modules${path.sep}`)

function probe(base) {
  if (/\.(tsx?|mjs|js)$/.test(base) && fs.existsSync(base)) return base
  for (const e of EXTS) if (fs.existsSync(base + e)) return base + e
  return null
}

let installed = false

export function installTsxHooks() {
  if (installed) return
  installed = true
  registerHooks({
    resolve(specifier, context, next) {
      let base = null
      if (specifier.startsWith('@/')) base = path.join(REPO, specifier.slice(2))
      else if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
        const parent = fileURLToPath(context.parentURL)
        if (isOurs(parent)) base = path.resolve(path.dirname(parent), specifier)
      }
      if (base) {
        const hit = probe(base)
        if (hit) return { url: pathToFileURL(hit).href, format: 'module', shortCircuit: true }
      }
      return next(specifier, context)
    },
    load(url, context, next) {
      if (url.startsWith('file:')) {
        const file = fileURLToPath(url)
        if (isOurs(file) && /\.tsx?$/.test(file)) {
          const src = fs.readFileSync(file, 'utf8')
          const out = transform(src, {
            transforms: ['typescript', 'jsx'],
            jsxRuntime: 'automatic',
            production: true,
            disableESTransforms: true,
            filePath: file,
          })
          return { format: 'module', source: out.code, shortCircuit: true }
        }
      }
      return next(url, context)
    },
  })
}
