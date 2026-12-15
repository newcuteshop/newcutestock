// ===== แท็บ "วางแผนงาน": ฝั่งแอปกับ supabase-fix-33-seating-plan.sql ต้องตรงกันทุกจุด (ตรวจจากตัวไฟล์ — ไม่แตะฐานข้อมูล/เน็ต) =====
// อ่าน SQL (ตัดคอมเมนต์ออกก่อน) + contract.ts (TypeScript AST) + ทุกไฟล์ใน components/seating/plan/** และ components/seating/rpc.ts
// - ชื่อฟังก์ชัน / ชื่ออาร์กิวเมนต์ / ชนิด / ค่าเริ่มต้นของ 16 RPC = PlanRpcArgs (PostgREST จับคู่ด้วยชื่อคีย์ — ผิดตัวเดียว = PGRST202)
// - คีย์ใน p (jsonb) ที่แอปส่งได้ = คีย์ที่ SQL อ่าน ; คีย์แถวนำเข้าแต่ละชนิด = คีย์ที่ wplan_import_row อ่าน
// - คีย์ JSON ที่ SQL ส่งกลับ = คีย์ใน interface ของ contract = คีย์ที่ตัวอ่าน (PLAN_PARSERS) อ่าน — ไม่มีคีย์ตกหล่น/สะกดผิด
// - ทุกจุดที่แอปเรียก RPC: ชื่อมีในไฟล์ SQL, คีย์อาร์กิวเมนต์ตรง, ผ่าน runner ที่มีชนิดข้อมูล (ไม่เรียก supabase .rpc() ตรง)
// - ค่าที่สองฝั่งต้องเท่ากัน: hint, ข้อความไม่มีสิทธิ์ยอดเงิน, เพดานต่องาน, ความยาวข้อความ, ช่วงตัวเลข, ค่าที่เลือกได้ (enum),
//   ลำดับช่วงเวลา/หมวดของ, รูปแบบ path ไฟล์, ถังไฟล์, รายชื่อฟังก์ชันที่ให้สิทธิ์
// แก้ SQL หรือ contract ฝั่งเดียวแล้วลืมอีกฝั่ง = ชุดนี้ไม่ผ่าน
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const SQL_FILE = 'supabase-fix-33-seating-plan.sql'
const CONTRACT = 'components/seating/plan/contract.ts'
const PLAN_DIR = 'components/seating/plan'
const RPC_FILE = 'components/seating/rpc.ts'

// ---------------------------------------------------------------------------
// อ่าน SQL
// ---------------------------------------------------------------------------

/** ตัดคอมเมนต์ -- (นอกสตริง) */
function stripSqlComments(src) {
  let out = ''
  let q = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (q) {
      out += ch
      if (ch === "'") {
        if (src[i + 1] === "'") { out += "'"; i++ } else q = false
      }
      continue
    }
    if (ch === "'") { q = true; out += ch; continue }
    if (ch === '-' && src[i + 1] === '-') {
      while (i < src.length && src[i] !== '\n') i++
      out += '\n'
      continue
    }
    out += ch
  }
  return out
}

/** ตำแหน่งวงเล็บปิดที่คู่กับ src[open] === '(' (ข้ามสตริง) */
function closeParen(src, open) {
  let depth = 0
  let q = false
  for (let i = open; i < src.length; i++) {
    const ch = src[i]
    if (q) {
      if (ch === "'") { if (src[i + 1] === "'") i++; else q = false }
      continue
    }
    if (ch === "'") { q = true; continue }
    if (ch === '(') depth++
    else if (ch === ')') { depth--; if (depth === 0) return i }
  }
  return -1
}

/** แยกด้วยจุลภาคระดับบนสุด (ไม่นับในวงเล็บ/สตริง) */
function splitTop(s) {
  const parts = []
  let depth = 0
  let q = false
  let start = 0
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (q) {
      if (ch === "'") { if (s[i + 1] === "'") i++; else q = false }
      continue
    }
    if (ch === "'") { q = true; continue }
    if (ch === '(' || ch === '[') depth++
    else if (ch === ')' || ch === ']') depth--
    else if (ch === ',' && depth === 0) { parts.push(s.slice(start, i).trim()); start = i + 1 }
  }
  const last = s.slice(start).trim()
  if (last) parts.push(last)
  return parts
}

function sqlLiterals(s) {
  return Array.from(s.matchAll(/'((?:[^']|'')*)'/g), m => m[1].replace(/''/g, "'"))
}

/** ทุก create or replace function public.<ชื่อ>(…) → { args, returns, header, body } */
function sqlFunctions(sql) {
  const fns = new Map()
  const dups = []
  const re = /create\s+or\s+replace\s+function\s+public\.(\w+)\s*\(/gi
  let m
  while ((m = re.exec(sql))) {
    const open = m.index + m[0].length - 1
    const close = closeParen(sql, open)
    const after = sql.slice(close + 1)
    const b1 = after.indexOf('$$')
    const b2 = after.indexOf('$$', b1 + 2)
    const header = after.slice(0, b1).replace(/\s+/g, ' ').trim().toLowerCase()
    const rm = /^returns\s+(setof\s+)?([\w.]+(?:\s*\[\])?)/.exec(header)
    const args = splitTop(sql.slice(open + 1, close)).map(a => {
      const t = a.replace(/\s+/g, ' ').trim()
      const am = /^(?:(in|out|inout)\s+)?(\w+)\s+(.+?)(?:\s+default\s+(.+))?$/i.exec(t)
      return { mode: (am[1] || 'in').toLowerCase(), name: am[2], type: am[3].toLowerCase().replace(/\s+/g, ''), def: am[4] ?? null }
    })
    if (fns.has(m[1])) dups.push(m[1])
    fns.set(m[1], { name: m[1], args, returns: rm ? rm[2].replace(/\s+/g, '') : null, header, body: after.slice(b1 + 2, b2) })
    re.lastIndex = close
  }
  return { fns, dups }
}

/** ทุก jsonb_build_object(…) ในข้อความ: keys = คีย์ (null เมื่อมีคีย์ที่ไม่ใช่ข้อความคงที่) */
function jsonObjects(body) {
  const out = []
  const re = /jsonb_build_object\s*\(/gi
  let m
  while ((m = re.exec(body))) {
    const open = m.index + m[0].length - 1
    const close = closeParen(body, open)
    const parts = splitTop(body.slice(open + 1, close))
    let keys = []
    for (let i = 0; i < parts.length; i += 2) {
      const km = /^'([^']*)'$/.exec(parts[i])
      if (!km) { keys = null; break }
      keys.push(km[1])
    }
    out.push({ at: m.index, end: close, keys })
  }
  return out
}

/** ทุกคำสั่ง return …; ในเนื้อฟังก์ชัน (ข้อความหลัง return จนถึง ; ระดับบนสุด) */
function returnStatements(body) {
  const out = []
  const re = /\breturn\b/gi
  let m
  while ((m = re.exec(body))) {
    let depth = 0
    let q = false
    let i = m.index + m[0].length
    for (; i < body.length; i++) {
      const ch = body[i]
      if (q) { if (ch === "'") { if (body[i + 1] === "'") i++; else q = false } continue }
      if (ch === "'") { q = true; continue }
      if (ch === '(') depth++
      else if (ch === ')') depth--
      else if (ch === ';' && depth === 0) break
    }
    out.push(body.slice(m.index + m[0].length, i).trim())
    re.lastIndex = i
  }
  return out
}

/** คีย์ที่อ่านจากตัวแปร jsonb: <ตัวแปร> ? 'k' / -> 'k' / ->> 'k' */
function jsonReads(body, varSrc) {
  const re = new RegExp(`(?<![\\w.])${varSrc}\\s*(?:\\?|->>|->)\\s*'([a-z_]+)'`, 'g')
  return new Set(Array.from(body.matchAll(re), m => m[1]))
}

/** ทุกการเรียก <ชื่อ>( … ) → อาร์กิวเมนต์ระดับบนสุด */
function sqlCalls(body, fname) {
  const out = []
  const re = new RegExp(`\\b${fname}\\s*\\(`, 'g')
  let m
  while ((m = re.exec(body))) {
    const open = m.index + m[0].length - 1
    const close = closeParen(body, open)
    out.push(splitTop(body.slice(open + 1, close)))
  }
  return out
}

/** ส่วนของ if/elsif p_kind = '<ชนิด>' then … ใน wplan_import_row */
function kindBranches(body) {
  const marks = Array.from(body.matchAll(/(?:\bif|\belsif)\s+p_kind\s*=\s*'(\w+)'\s+then/g))
  const out = new Map()
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : body.length
    out.set(m[1], body.slice(m.index + m[0].length, end))
  })
  return out
}

/** ตาราง → { คอลัมน์: ค่าที่ check (… in (…)) อนุญาต } */
function tableChecks(sql) {
  const out = new Map()
  const re = /create\s+table\s+if\s+not\s+exists\s+public\.(\w+)\s*\(/gi
  let m
  while ((m = re.exec(sql))) {
    const open = m.index + m[0].length - 1
    const close = closeParen(sql, open)
    const body = sql.slice(open + 1, close)
    const cols = {}
    for (const c of body.matchAll(/\bcheck\s*\(\s*(\w+)\s+in\s*\(([^)]*)\)\s*\)/gi)) cols[c[1]] = sqlLiterals(c[2])
    out.set(m[1], { body, cols })
  }
  return out
}

// ---------------------------------------------------------------------------
// อ่าน TypeScript (AST ของ typescript ใน node_modules — ไม่สร้าง Program ไม่ตรวจชนิดทั้งโปรเจกต์)
// ---------------------------------------------------------------------------

function tsModel(ts, sf) {
  const ifaces = new Map()
  const aliases = new Map()
  const fns = new Map()
  sf.statements.forEach(st => {
    if (ts.isInterfaceDeclaration(st)) ifaces.set(st.name.text, st)
    else if (ts.isTypeAliasDeclaration(st)) aliases.set(st.name.text, st)
    else if (ts.isFunctionDeclaration(st) && st.name) fns.set(st.name.text, st)
  })
  const K = ts.SyntaxKind
  const isNullish = t => t.kind === K.UndefinedKeyword || t.kind === K.NullKeyword
    || (ts.isLiteralTypeNode(t) && t.literal.kind === K.NullKeyword)
  const propName = n => (n && (ts.isIdentifier(n) || ts.isStringLiteral(n)) ? n.text : null)
  const members = list => {
    const m = new Map()
    list.forEach(x => {
      if (!ts.isPropertySignature(x)) return
      const n = propName(x.name)
      if (n) m.set(n, { optional: !!x.questionToken, type: x.type })
    })
    return m
  }
  const merge = (a, b) => {
    const m = new Map(a)
    b.forEach((v, k) => { if (!m.has(k)) m.set(k, v) })
    return m
  }
  function keysOf(name) {
    const d = ifaces.get(name)
    if (d) {
      let m = members(d.members)
      ;(d.heritageClauses || []).forEach(h => h.types.forEach(t => {
        const k = keysOf(t.expression.getText(sf))
        if (k) m = merge(m, k)
      }))
      return m
    }
    const a = aliases.get(name)
    return a ? keysOfNode(a.type) : null
  }
  function keysOfNode(node) {
    if (!node) return null
    if (ts.isParenthesizedTypeNode(node)) return keysOfNode(node.type)
    if (ts.isTypeLiteralNode(node)) return members(node.members)
    if (ts.isIntersectionTypeNode(node) || ts.isUnionTypeNode(node)) {
      let m = new Map()
      for (const t of node.types) {
        if (isNullish(t)) continue
        const k = keysOfNode(t)
        if (!k) return null
        m = merge(m, k)
      }
      return m
    }
    if (ts.isTypeReferenceNode(node)) return keysOf(node.typeName.getText(sf))
    return null
  }
  function literalsOf(node) {
    if (!node) return null
    if (ts.isParenthesizedTypeNode(node)) return literalsOf(node.type)
    if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) return [node.literal.text]
    if (ts.isUnionTypeNode(node)) {
      const out = []
      for (const t of node.types) {
        if (isNullish(t)) continue
        const l = literalsOf(t)
        if (!l) return null
        out.push(...l)
      }
      return out
    }
    if (ts.isTypeReferenceNode(node)) {
      const a = aliases.get(node.typeName.getText(sf))
      return a ? literalsOf(a.type) : null
    }
    return null
  }
  function kindOf(node) {
    if (!node) return '?'
    if (ts.isParenthesizedTypeNode(node)) return kindOf(node.type)
    if (ts.isUnionTypeNode(node)) {
      const ks = Array.from(new Set(node.types.filter(t => !isNullish(t)).map(kindOf)))
      return ks.length === 1 ? ks[0] : ks.sort().join('|')
    }
    if (node.kind === K.StringKeyword) return 'string'
    if (node.kind === K.BooleanKeyword) return 'boolean'
    if (node.kind === K.NumberKeyword) return 'number'
    if (ts.isLiteralTypeNode(node)) {
      if (ts.isStringLiteral(node.literal)) return 'string'
      if (node.literal.kind === K.TrueKeyword || node.literal.kind === K.FalseKeyword) return 'boolean'
      return 'number'
    }
    if (ts.isArrayTypeNode(node)) return `${kindOf(node.elementType)}[]`
    if (ts.isTypeLiteralNode(node) || ts.isIntersectionTypeNode(node)) return 'object'
    if (ts.isTypeReferenceNode(node)) {
      const n = node.typeName.getText(sf)
      if (aliases.has(n)) return kindOf(aliases.get(n).type)
      if (ifaces.has(n)) return 'object'
      return `?${n}`
    }
    return '?'
  }
  const elementType = node => (node && ts.isArrayTypeNode(node) ? node.elementType : null)
  return { ifaces, aliases, fns, keysOf, keysOfNode, literalsOf, kindOf, elementType, isNullish }
}

/** คีย์ที่ฟังก์ชันอ่านจากตัวแปร (ชื่อ.คีย์) — ไม่นับการเรียกเมธอด */
function propReads(ts, sf, fnNode, varNames) {
  const out = new Map(varNames.map(v => [v, new Set()]))
  const visit = n => {
    if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && out.has(n.expression.text)
        && !(ts.isCallExpression(n.parent) && n.parent.expression === n)) {
      out.get(n.expression.text).add(n.name.text)
    }
    ts.forEachChild(n, visit)
  }
  visit(fnNode)
  return out
}

function listFiles(repo, rel) {
  const abs = path.join(repo, rel)
  if (!fs.existsSync(abs)) return []
  if (fs.statSync(abs).isFile()) return [rel]
  const out = []
  for (const name of fs.readdirSync(abs)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue
    out.push(...listFiles(repo, path.posix.join(rel, name)))
  }
  return out.filter(f => /\.(ts|tsx)$/.test(f))
}

const sorted = it => Array.from(it).sort()
const SQL_TS_KIND = { uuid: 'string', text: 'string', boolean: 'boolean', jsonb: 'object', 'uuid[]': 'string[]', 'text[]': 'string[]', integer: 'number', numeric: 'number' }

// แถวที่ RPC บันทึกส่งกลับ: ชนิดใน PlanWriteResult<…> → ตัวสร้าง JSON ใน SQL
const ROW_BUILDER = {
  PlanCategory: 'wplan_category_json',
  PlanTask: 'wplan_task_json',
  PlanVendor: 'wplan_vendor_json',
  PlanPayment: 'wplan_payment_json',
  PlanTimelineRow: 'wplan_timeline_json',
  PlanKitItem: 'wplan_kit_json',
}

// คีย์ที่ SQL อ่านเพื่อ "ปฏิเสธ" เท่านั้น — แอปต้องไม่มีคีย์นี้ในชนิดข้อมูลที่ส่ง
const SQL_REJECTED_KEYS = { wplan_save_payment: ['slip_path', 'receipt_path'] }

export default async function (t) {
  const req = createRequire(path.join(t.repo, 'package.json'))
  const ts = req('typescript')
  const C = await t.load(CONTRACT)

  const sql = stripSqlComments(t.readText(SQL_FILE).replace(/\r\n/g, '\n'))
  const { fns: SQLF, dups } = sqlFunctions(sql)
  const fnBody = name => (SQLF.get(name) ? SQLF.get(name).body : '')

  const csf = ts.createSourceFile(CONTRACT, t.readText(CONTRACT), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const M = tsModel(ts, csf)
  const ifaceKeys = name => {
    const k = M.keysOf(name)
    if (!k) throw new Error(`ไม่พบชนิด ${name} ใน contract.ts`)
    return sorted(k.keys())
  }
  const rpcArgs = M.keysOf('PlanRpcArgs')
  const rpcReturn = M.keysOf('PlanRpcReturn')
  const USER_RPCS = Array.from(C.PLAN_RPC_NAMES)
  const ALL_GRANTED = [...USER_RPCS, C.PLAN_FILE_CHECK_FN]

  /** ต้องมี object ใน fn ที่คีย์ตรงชุด expected — ไม่เจอ = บอกชุดที่ใกล้ที่สุด */
  function expectObject(fn, expected, label) {
    const objs = jsonObjects(fnBody(fn)).filter(o => o.keys)
    const want = sorted(expected)
    const hit = objs.find(o => JSON.stringify(sorted(o.keys)) === JSON.stringify(want))
    if (hit) { t.ok(true); return }
    let best = null
    let bestScore = -1
    objs.forEach(o => {
      const score = o.keys.filter(k => want.includes(k)).length
      if (score > bestScore) { best = o; bestScore = score }
    })
    t.eq(best ? sorted(best.keys) : null, want, `${fn}: ต้องมี jsonb_build_object ที่คีย์ตรงกับ ${label}`)
  }

  /** ทุก return ของ fn = jsonb_build_object ที่คีย์ตรงชุด expected */
  function expectReturns(fn, expected, label) {
    const rets = returnStatements(fnBody(fn))
    t.ok(rets.length > 0, `${fn}: ต้องมี return`)
    rets.forEach(r => {
      t.ok(/^jsonb_build_object\s*\(/.test(r), `${fn}: return ต้องเป็น jsonb_build_object (${label}) — ได้ "${r.slice(0, 60)}"`)
      const o = jsonObjects(r)[0]
      t.eq(o && o.keys ? sorted(o.keys) : null, sorted(expected), `${fn}: คีย์ของ return ตรงกับ ${label}`)
    })
  }

  // ---------------------------------------------------------------------------
  await t.test('รายชื่อ RPC: SQL 16 ตัว + ตัวตรวจไฟล์ = PLAN_RPC_NAMES = PLAN_RPC = PLAN_PARSERS = PlanRpcArgs = PlanRpcReturn (ไม่มีชื่อซ้ำ/overload)', async () => {
    t.eq(dups, [], 'ไฟล์ SQL ไม่ประกาศฟังก์ชันชื่อเดียวกันซ้ำ (overload ทำให้ PostgREST เลือกไม่ได้ — PGRST203)')
    t.eq(USER_RPCS.length, 16, 'PLAN_RPC_NAMES มี 16 ตัว')
    t.eq(new Set(USER_RPCS).size, 16, 'PLAN_RPC_NAMES ไม่ซ้ำ')
    USER_RPCS.forEach(fn => t.ok(SQLF.has(fn), `SQL มีฟังก์ชัน ${fn}`))
    t.ok(SQLF.has(C.PLAN_FILE_CHECK_FN), `SQL มี ${C.PLAN_FILE_CHECK_FN}`)
    t.eq(sorted(Object.values(C.PLAN_RPC)), sorted(USER_RPCS), 'PLAN_RPC (ชื่อเล่น) ครบ 16 ตัวเดียวกัน')
    t.eq(sorted(Object.keys(C.PLAN_PARSERS)), sorted(USER_RPCS), 'PLAN_PARSERS มีตัวอ่านครบทุก RPC')
    t.eq(sorted(rpcArgs.keys()), sorted(USER_RPCS), 'PlanRpcArgs มีครบทุก RPC')
    t.eq(sorted(rpcReturn.keys()), sorted(USER_RPCS), 'PlanRpcReturn มีครบทุก RPC')
    // ฟังก์ชันที่ผู้ใช้เรียกได้ = เฉพาะ 16 + ตัวตรวจไฟล์ — ตัวช่วยอื่นต้องไม่อยู่ในรายชื่อ contract
    const helpers = Array.from(SQLF.keys()).filter(n => !ALL_GRANTED.includes(n))
    t.ok(helpers.length > 10, 'มีตัวช่วยภายในแยกจาก RPC')
    helpers.forEach(h => t.ok(!USER_RPCS.includes(h), `${h} เป็นตัวช่วยภายใน ไม่อยู่ใน PLAN_RPC_NAMES`))
    // ไม่มีไฟล์ SQL อื่นประกาศฟังก์ชัน/ตาราง wplan_
    const others = fs.readdirSync(t.repo).filter(f => /^supabase-.*\.sql$/.test(f) && f !== SQL_FILE)
    others.forEach(f => {
      const s = stripSqlComments(t.readText(f))
      t.ok(!/function\s+public\.wplan_|table\s+(if\s+not\s+exists\s+)?public\.wplan_/i.test(s), `${f} ไม่ประกาศของ wplan_ (มีที่ ${SQL_FILE} ที่เดียว)`)
    })
  })

  await t.test('หัวฟังก์ชัน: RPC คืน jsonb · security definer · search_path = public ; ตัวตรวจไฟล์คืน boolean (p_name text, p_write boolean)', async () => {
    USER_RPCS.forEach(fn => {
      const f = SQLF.get(fn)
      if (!f) return
      t.eq(f.returns, 'jsonb', `${fn} returns jsonb`)
      t.ok(/\bsecurity definer\b/.test(f.header), `${fn} security definer`)
      t.ok(/\bset search_path = public\b/.test(f.header), `${fn} set search_path = public`)
      t.ok(/\blanguage plpgsql\b/.test(f.header), `${fn} language plpgsql`)
    })
    const ok = SQLF.get(C.PLAN_FILE_CHECK_FN)
    t.eq(ok.returns, 'boolean', 'wplan_file_ok returns boolean')
    t.eq(ok.args.map(a => `${a.name} ${a.type}`), ['p_name text', 'p_write boolean'], 'wplan_file_ok(p_name text, p_write boolean)')
    t.ok(/\bsecurity definer\b/.test(ok.header) && /\bset search_path = public\b/.test(ok.header), 'wplan_file_ok security definer + search_path')
    // ทุกฟังก์ชัน wplan_ (ตัวช่วยด้วย) ตั้ง search_path ตายตัว
    SQLF.forEach((f, name) => t.ok(/\bset search_path = public\b/.test(f.header), `${name}: set search_path = public`))
  })

  await t.test('อาร์กิวเมนต์: ชื่อ / ลำดับ / ชนิด / ค่าเริ่มต้นของทุก RPC = PlanRpcArgs', async () => {
    USER_RPCS.forEach(fn => {
      const f = SQLF.get(fn)
      const tsArgs = rpcArgs.get(fn)
      if (!f || !tsArgs) return
      const tsMembers = M.keysOfNode(tsArgs.type)
      t.ok(f.args.every(a => a.mode === 'in'), `${fn}: อาร์กิวเมนต์เป็น in ทั้งหมด`)
      t.eq(sorted(tsMembers.keys()), sorted(f.args.map(a => a.name)), `${fn}: ชื่ออาร์กิวเมนต์ตรงกับ PlanRpcArgs`)
      f.args.forEach(a => {
        const m = tsMembers.get(a.name)
        if (!m) return
        t.ok(a.type in SQL_TS_KIND, `${fn}.${a.name}: ชนิด SQL ${a.type} รู้จัก`)
        t.eq(M.kindOf(m.type), SQL_TS_KIND[a.type], `${fn}.${a.name}: ชนิด TS ตรงกับ SQL ${a.type}`)
        // ไม่มีค่าเริ่มต้นใน SQL = แอปต้องส่งทุกครั้ง (คีย์ไม่ optional)
        if (a.def === null) t.ok(!m.optional, `${fn}.${a.name}: SQL ไม่มีค่าเริ่มต้น → TS ต้องไม่ optional`)
        // ชนิดที่เป็นชุดค่า (union ของข้อความ) = ชุดที่ SQL ตรวจ (<arg> in / not in (…))
        const lits = M.literalsOf(m.type)
        if (lits) {
          const cm = new RegExp(`\\b${a.name}\\s+(?:not\\s+)?in\\s*\\(([^)]*)\\)`).exec(f.body)
          t.ok(cm, `${fn}.${a.name}: SQL ตรวจค่าที่อนุญาต`)
          if (cm) t.eq(sorted(sqlLiterals(cm[1])), sorted(lits), `${fn}.${a.name}: ค่าที่อนุญาตตรงกับชนิด TS`)
        }
      })
    })
    // ค่าเริ่มต้นใน SQL มีเฉพาะ wplan_history (ตัวกรอง) — PlanRpcArgs ส่งครบอยู่แล้ว
    const withDefault = []
    USER_RPCS.forEach(fn => (SQLF.get(fn)?.args || []).forEach(a => { if (a.def !== null) withDefault.push(`${fn}.${a.name}=${a.def}`) }))
    t.eq(withDefault, ['wplan_history.p_entity=null', 'wplan_history.p_entity_id=null'], 'อาร์กิวเมนต์ที่มีค่าเริ่มต้น')
  })

  await t.test('p (jsonb): คีย์ที่แอปส่งได้ = คีย์ที่ SQL อ่าน (สร้าง/แก้ไข/งบรายหมวด/นำเข้า)', async () => {
    let checked = 0
    USER_RPCS.forEach(fn => {
      const f = SQLF.get(fn)
      if (!f || !f.args.some(a => a.name === 'p' && a.type === 'jsonb')) return
      checked++
      const pType = M.keysOfNode(rpcArgs.get(fn).type).get('p').type
      const tsKeys = M.keysOfNode(pType)
      t.ok(tsKeys, `${fn}: อ่านชนิดของ p ได้`)
      if (!tsKeys) return
      const sqlKeys = jsonReads(f.body, 'p')
      if (/\bwplan_ref\s*\(\s*p\s*\)/.test(f.body)) {
        jsonReads(fnBody('wplan_ref'), 'p').forEach(k => sqlKeys.add(k))
      }
      const rejected = SQL_REJECTED_KEYS[fn] || []
      rejected.forEach(k => {
        t.ok(sqlKeys.has(k), `${fn}: SQL ปฏิเสธคีย์ ${k}`)
        t.ok(!tsKeys.has(k), `${fn}: ชนิด TS ต้องไม่มีคีย์ ${k} (SQL ปฏิเสธ)`)
        sqlKeys.delete(k)
      })
      t.eq(sorted(tsKeys.keys()), sorted(sqlKeys), `${fn}: คีย์ของ p ตรงกัน (TS ↔ SQL)`)
    })
    t.eq(checked, 10, 'RPC ที่รับ p jsonb ครบ 10 ตัว')

    // งบรายหมวด: แต่ละรายการใน items
    const itemsType = M.elementType(M.keysOfNode(M.keysOfNode(rpcArgs.get('wplan_save_category_budgets').type).get('p').type).get('items').type)
    const itemKeys = M.keysOfNode(itemsType)
    const body = fnBody('wplan_save_category_budgets')
    const sqlItem = new Set([...jsonReads(body, 'v_item'), ...jsonReads(body, 't\\.i')])
    t.eq(sorted(itemKeys.keys()), sorted(sqlItem), 'wplan_save_category_budgets: คีย์ของแต่ละหมวดใน items ตรงกัน')
  })

  await t.test('นำเข้า: ชนิด / คีย์แถวของแต่ละชนิด = wplan_import_row ; ชนิดที่ wplan_import รับ = PlanImportKind', async () => {
    const kinds = M.literalsOf(M.aliases.get('PlanImportKind').type)
    const imp = fnBody('wplan_import')
    const km = /\(p\s*->>\s*'kind'\)\s*=\s*any\s*\(\s*array\[([^\]]*)\]/.exec(imp)
    t.ok(km, 'wplan_import ตรวจชนิดด้วย array[…]')
    if (km) t.eq(sorted(sqlLiterals(km[1])), sorted(kinds), 'ชนิดที่ wplan_import รับ = PlanImportKind')
    t.eq(sorted(['categories', ...C.PLAN_IMPORT_KINDS]), sorted(kinds), 'PLAN_IMPORT_KINDS + categories = PlanImportKind')
    t.ok(jsonReads(imp, 'v_item').has('row'), 'wplan_import อ่านเลขแถว (row) ของแต่ละแถว')
    const branches = kindBranches(fnBody('wplan_import_row'))
    t.eq(sorted(branches.keys()), sorted(kinds), 'wplan_import_row ตรวจครบทุกชนิด')
    const byKind = M.keysOf('PlanImportRowsByKind')
    kinds.forEach(k => {
      const rowType = byKind.get(k)
      t.ok(rowType, `PlanImportRowsByKind.${k}`)
      if (!rowType || !branches.has(k)) return
      const tsKeys = sorted(M.keysOfNode(rowType.type).keys())
      const sqlKeys = sorted(new Set([...jsonReads(branches.get(k), 'r'), 'row']))
      t.eq(tsKeys, sqlKeys, `แถวนำเข้า ${k}: คีย์ TS = คีย์ที่ SQL อ่าน`)
    })
    // seed ของรายการเริ่มต้นใช้คีย์ที่ SQL รู้จัก (กดซ้ำ = ซ้ำ ไม่เพิ่ม)
    const seedRows = {
      categories: C.planDefaultCategoryRows(), tasks: C.planDefaultTaskRows(), kit: C.planDefaultKitRows(), timeline: C.planDefaultTimelineRows(),
    }
    Object.entries(seedRows).forEach(([k, rows]) => {
      const allowed = new Set([...jsonReads(branches.get(k), 'r'), 'row'])
      const used = new Set(rows.flatMap(r => Object.keys(r)))
      t.eq(sorted(Array.from(used).filter(x => !allowed.has(x))), [], `แถวเริ่มต้น ${k}: ใช้เฉพาะคีย์ที่ SQL อ่าน`)
      t.ok(rows.every(r => typeof r.seed_key === 'string' && /^[a-z][a-z0-9_]{0,39}$/.test(r.seed_key)), `แถวเริ่มต้น ${k}: seed_key ตรงรูปแบบที่ SQL ตรวจ`)
      t.ok(rows.length >= 1 && rows.length <= C.PLAN_LIMITS.importRows, `แถวเริ่มต้น ${k}: 1–${C.PLAN_LIMITS.importRows} แถวต่อครั้ง`)
    })
  })

  await t.test('ผลลัพธ์: คีย์ JSON ที่ SQL ส่งกลับ = interface ใน contract (แถว / ชุดข้อมูล / สรุป / ผลบันทึก / ลบ / เรียง / นำเข้า / ประวัติ)', async () => {
    // ตัวสร้างแถว — มี object เดียว คีย์ตรงทุกตัว
    ;[
      ['wplan_category_json', 'PlanCategory'], ['wplan_task_json', 'PlanTask'], ['wplan_vendor_json', 'PlanVendor'],
      ['wplan_payment_json', 'PlanPayment'], ['wplan_timeline_json', 'PlanTimelineRow'], ['wplan_kit_json', 'PlanKitItem'],
      ['wplan_book_json', 'PlanBook'], ['wplan_result', 'PlanWriteResult'],
    ].forEach(([fn, iface]) => {
      const objs = jsonObjects(fnBody(fn))
      t.eq(objs.length, 1, `${fn}: jsonb_build_object ตัวเดียว`)
      t.eq(objs[0] && objs[0].keys ? sorted(objs[0].keys) : null, ifaceKeys(iface), `${fn} = ${iface}`)
    })
    t.eq(Object.values(ROW_BUILDER).length, 6, 'ตัวสร้างแถว 6 ชนิด')

    expectReturns('wplan_get', ifaceKeys('PlanBundle'), 'PlanBundle')
    expectObject('wplan_get', ifaceKeys('PlanAccess'), 'PlanAccess')
    expectReturns('wplan_history', ifaceKeys('PlanHistory'), 'PlanHistory')
    expectObject('wplan_history', ifaceKeys('PlanLogRow'), 'PlanLogRow')
    expectReturns('wplan_save_settings', ifaceKeys('PlanBookResult'), 'PlanBookResult')
    expectReturns('wplan_save_budget', ifaceKeys('PlanBookResult'), 'PlanBookResult')
    expectReturns('wplan_save_category_budgets', ifaceKeys('PlanCategoriesResult'), 'PlanCategoriesResult')
    expectReturns('wplan_delete', ifaceKeys('PlanDeleteResult'), 'PlanDeleteResult')
    expectReturns('wplan_reorder', ifaceKeys('PlanReorderResult'), 'PlanReorderResult')
    const reorderRow = M.keysOfNode(M.elementType(M.keysOf('PlanReorderResult').get('rows').type))
    expectObject('wplan_reorder', sorted(reorderRow.keys()), 'PlanReorderResult.rows[]')

    // นำเข้า: ผลเต็ม + ผลรายแถว + counts ; ทุก return ใส่ได้เฉพาะคีย์ของ PlanImportResult
    expectObject('wplan_import', ifaceKeys('PlanImportResult'), 'PlanImportResult')
    expectObject('wplan_import', ifaceKeys('PlanImportRowResult'), 'PlanImportRowResult')
    expectObject('wplan_import', sorted(M.keysOfNode(M.keysOf('PlanImportResult').get('counts').type).keys()), 'PlanImportResult.counts')
    const impRets = returnStatements(fnBody('wplan_import'))
    t.ok(impRets.length >= 3, 'wplan_import มีหลายทางออก (ตรวจ / ส่งซ้ำ / บันทึก)')
    impRets.forEach(r => {
      t.ok(/^(v_result|imp\.result)\b/.test(r), `wplan_import: return เริ่มจากผลเต็ม (v_result / imp.result) — ได้ "${r.slice(0, 40)}"`)
      jsonObjects(r).forEach(o => {
        t.ok(o.keys && o.keys.every(k => ifaceKeys('PlanImportResult').includes(k)), `wplan_import: คีย์ที่เติมตอน return อยู่ใน PlanImportResult (${o.keys})`)
      })
    })

    // สรุป (wplan_summary)
    expectReturns('wplan_summary', ifaceKeys('PlanSummary'), 'PlanSummary')
    expectObject('wplan_summary', ifaceKeys('PlanTaskSummary').filter(k => k !== 'by_period'), 'PlanTaskSummary (ก่อนเติม by_period)')
    expectObject('wplan_summary', ['by_period'], 'PlanTaskSummary.by_period (เติมทีหลัง)')
    expectObject('wplan_summary', ifaceKeys('PlanPeriodProgress'), 'PlanPeriodProgress')
    expectObject('wplan_summary', ifaceKeys('PlanVendorSummary').filter(k => k !== 'by_category'), 'PlanVendorSummary (ก่อนเติม by_category)')
    expectObject('wplan_summary', ['by_category'], 'PlanVendorSummary.by_category (เติมทีหลัง)')
    expectObject('wplan_summary', Array.from(C.PLAN_VENDOR_STATUSES), 'PlanVendorSummary.by_status = PLAN_VENDOR_STATUSES')
    expectObject('wplan_summary', ifaceKeys('PlanVendorCategoryRow'), 'PlanVendorCategoryRow')
    expectObject('wplan_summary', ifaceKeys('PlanMoneySummary'), 'PlanMoneySummary')
    expectObject('wplan_summary', ifaceKeys('PlanMoneyCategoryRow'), 'PlanMoneyCategoryRow')
    expectObject('wplan_summary', ifaceKeys('PlanMoneyRow'), 'PlanMoneyRow (แถวรวม)')
    expectObject('wplan_summary', ifaceKeys('PlanPaymentAlert'), 'PlanPaymentAlert')
    expectObject('wplan_summary', ifaceKeys('PlanEnvelopeCompare'), 'PlanEnvelopeCompare')
    const sumBody = fnBody('wplan_summary')
    t.ok(/v_tasks\s*:=\s*v_tasks\s*\|\|\s*jsonb_build_object\s*\(\s*'by_period'/.test(sumBody), 'wplan_summary เติม by_period ลงใน tasks')
    t.ok(/v_vendors\s*:=\s*v_vendors\s*\|\|\s*jsonb_build_object\s*\(\s*'by_category'/.test(sumBody), 'wplan_summary เติม by_category ลงใน vendors')
  })

  await t.test('RPC บันทึกแถว: ทุก return = wplan_result(e, <ตัวสร้างแถวตามชนิดใน PlanRpcReturn>, …)', async () => {
    let n = 0
    rpcReturn.forEach((m, fn) => {
      const tn = m.type
      if (!ts.isTypeReferenceNode(tn) || tn.typeName.getText(csf) !== 'PlanWriteResult') return
      n++
      const rowType = tn.typeArguments[0].getText(csf)
      const builder = ROW_BUILDER[rowType]
      t.ok(builder, `${fn}: รู้จักชนิดแถว ${rowType}`)
      const rets = returnStatements(fnBody(fn))
      t.ok(rets.length > 0, `${fn}: มี return`)
      rets.forEach(r => t.ok(new RegExp(`^public\\.wplan_result\\s*\\(\\s*e\\s*,\\s*public\\.${builder}\\s*\\(`).test(r),
        `${fn}: return ใช้ wplan_result + ${builder} — ได้ "${r.slice(0, 70)}"`))
    })
    t.eq(n, 8, 'RPC ที่คืน PlanWriteResult มี 8 ตัว')
  })

  await t.test('ตัวอ่าน JSON (PLAN_PARSERS): อ่านคีย์ครบและตรงกับ interface (= คีย์ที่ SQL ส่ง)', async () => {
    const rowsItem = sorted(M.keysOfNode(M.elementType(M.keysOf('PlanReorderResult').get('rows').type)).keys())
    const countsKeys = sorted(M.keysOfNode(M.keysOf('PlanImportResult').get('counts').type).keys())
    const moneyRow = ifaceKeys('PlanMoneyRow')
    const SPEC = [
      ['parsePlanAccess', { o: ifaceKeys('PlanAccess') }],
      ['parsePlanBook', { o: ifaceKeys('PlanBook') }],
      ['parsePlanCategory', { v: ifaceKeys('PlanCategory') }],
      ['parsePlanTask', { v: ifaceKeys('PlanTask') }],
      ['parsePlanVendor', { v: ifaceKeys('PlanVendor') }],
      ['parsePlanPayment', { v: ifaceKeys('PlanPayment') }],
      ['parsePlanTimelineRow', { v: ifaceKeys('PlanTimelineRow') }],
      ['parsePlanKitItem', { v: ifaceKeys('PlanKitItem') }],
      ['parsePeriodProgress', { v: ifaceKeys('PlanPeriodProgress') }],
      ['parseMoneyRow', { o: moneyRow }],
      ['parseMoneyCategoryRow', { v: ifaceKeys('PlanMoneyCategoryRow').filter(k => !moneyRow.includes(k)) }],
      ['parseAlert', { v: ifaceKeys('PlanPaymentAlert') }],
      ['parseVendorCategoryRow', { v: ifaceKeys('PlanVendorCategoryRow') }],
      ['parsePlanSummary', {
        v: ifaceKeys('PlanSummary'), t: ifaceKeys('PlanTaskSummary'), vs: ifaceKeys('PlanVendorSummary'),
        m: ifaceKeys('PlanMoneySummary'), env: ifaceKeys('PlanEnvelopeCompare'),
      }],
      ['parsePlanBundle', { v: ifaceKeys('PlanBundle') }],
      ['parsePlanLogRow', { v: ifaceKeys('PlanLogRow') }],
      ['parsePlanHistory', { v: ifaceKeys('PlanHistory') }],
      ['writeResult', { v: ifaceKeys('PlanWriteResult') }],
      ['bookResult', { v: ifaceKeys('PlanBookResult') }],
      ['categoriesResult', { v: ifaceKeys('PlanCategoriesResult') }],
      ['deleteResult', { v: ifaceKeys('PlanDeleteResult') }],
      ['reorderResult', { v: ifaceKeys('PlanReorderResult'), x: rowsItem }],
      ['importRowResult', { v: ifaceKeys('PlanImportRowResult') }],
      ['parsePlanImportResult', { v: ifaceKeys('PlanImportResult'), c: countsKeys }],
    ]
    SPEC.forEach(([name, vars]) => {
      const fnNode = M.fns.get(name)
      t.ok(fnNode, `contract.ts มีฟังก์ชัน ${name}`)
      if (!fnNode) return
      const reads = propReads(ts, csf, fnNode, Object.keys(vars))
      Object.entries(vars).forEach(([v, want]) => t.eq(sorted(reads.get(v)), sorted(want), `${name}: คีย์ที่อ่านจาก ${v}`))
    })
    const src = t.readText(CONTRACT)
    t.ok(/parseMoneyCategoryRow[\s\S]{0,200}\.\.\.parseMoneyRow\(v\)/.test(src), 'parseMoneyCategoryRow อ่านคีย์เงินผ่าน parseMoneyRow')
    t.ok(/for \(const s of PLAN_VENDOR_STATUSES\) byStatus\[s\] = int\(bs\[s\]\)/.test(src), 'by_status อ่านครบทุกสถานะใน PLAN_VENDOR_STATUSES')
  })

  await t.test('จุดเรียก RPC ในแอป: ชื่อมีใน SQL, คีย์อาร์กิวเมนต์ตรง, ผ่าน runner เท่านั้น, ทุก RPC มีที่ใช้', async () => {
    const files = [...listFiles(t.repo, PLAN_DIR), RPC_FILE]
    const calls = []
    const strayLiterals = []
    let untypedSeatRpc = 0
    files.forEach(file => {
      const src = t.readText(file)
      const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
      const line = n => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1
      const visit = n => {
        if (ts.isStringLiteralLike(n) && /^wplan_/.test(n.text) && file !== CONTRACT && !USER_RPCS.includes(n.text)) {
          strayLiterals.push(`${file}:${line(n)} '${n.text}'`)
        }
        if (ts.isCallExpression(n)) {
          const args = n.arguments
          let idx = args.findIndex(a => ts.isStringLiteralLike(a) && /^wplan_/.test(a.text))
          let fn = idx >= 0 ? args[idx].text : null
          if (idx < 0) {
            idx = args.findIndex(a => ts.isPropertyAccessExpression(a) && a.expression.getText(sf) === 'PLAN_RPC')
            if (idx >= 0) fn = C.PLAN_RPC[args[idx].name.text] ?? `PLAN_RPC.${args[idx].name.text}`
          }
          const callee = n.expression.getText(sf)
          if (fn) calls.push({ file, line: line(n), callee, fn, arg: args[idx + 1] ?? null, sf })
          else if (/(^|\.)seatRpc$/.test(callee)) {
            untypedSeatRpc++
            t.ok(file === 'components/seating/plan/usePlan.ts', `${file}:${line(n)} seatRpc ที่ไม่ระบุชื่อ RPC อยู่ได้เฉพาะใน runner ของ usePlan`)
          }
        }
        ts.forEachChild(n, visit)
      }
      visit(sf)
      if (file !== RPC_FILE) {
        t.ok(!/\.rpc\s*\(/.test(src), `${file}: ไม่เรียก supabase .rpc() ตรง (ใช้ props.run / usePlan)`)
        t.ok(!/\.from\(\s*['"`]wplan_/.test(src), `${file}: ไม่อ่าน/เขียนตาราง wplan_ ตรง (RLS ปิด — ต้องผ่าน RPC)`)
      }
    })
    t.eq(strayLiterals, [], 'ข้อความ \'wplan_…\' ในโค้ดแอปเป็นชื่อ RPC ที่มีจริงทั้งหมด (สะกดผิด = ไม่ผ่าน)')
    t.eq(untypedSeatRpc, 1, 'seatRpc แบบส่งชื่อเป็นตัวแปรมีจุดเดียว (runner)')
    t.ok(calls.length >= 40, `พบจุดเรียก RPC ${calls.length} จุด`)

    const perFn = new Map(USER_RPCS.map(f => [f, 0]))
    calls.forEach(c => {
      const where = `${c.file}:${c.line} ${c.fn}`
      t.ok(USER_RPCS.includes(c.fn) && SQLF.has(c.fn), `${where}: ชื่อ RPC มีในไฟล์ SQL`)
      if (!USER_RPCS.includes(c.fn)) return
      perFn.set(c.fn, perFn.get(c.fn) + 1)
      t.ok(['run', 'props.run', 'seatRpc'].includes(c.callee), `${where}: เรียกผ่าน run (PlanRunner มีชนิดข้อมูล) — ได้ ${c.callee}`)
      t.ok(c.arg, `${where}: มีอาร์กิวเมนต์`)
      if (!c.arg) return
      t.ok(!ts.isAsExpression(c.arg) && !ts.isTypeAssertionExpression(c.arg), `${where}: ไม่ cast อาร์กิวเมนต์ (ข้ามการตรวจชนิด)`)
      const f = SQLF.get(c.fn)
      const names = f.args.map(a => a.name)
      const required = f.args.filter(a => a.def === null).map(a => a.name)
      if (!ts.isObjectLiteralExpression(c.arg)) {
        t.ok(c.callee !== 'seatRpc', `${where}: seatRpc ต้องส่ง object ตรงๆ (ไม่มีชนิดข้อมูลช่วยตรวจ)`)
        return
      }
      const keys = []
      let spread = false
      c.arg.properties.forEach(p => {
        if (ts.isSpreadAssignment(p)) spread = true
        else if (p.name) keys.push(p.name.getText(c.sf))
      })
      t.ok(!spread, `${where}: อาร์กิวเมนต์ไม่ใช้ ...spread`)
      t.eq(keys.filter(k => !names.includes(k)), [], `${where}: ไม่มีคีย์เกินจาก SQL (${names.join(', ')})`)
      t.eq(required.filter(k => !keys.includes(k)), [], `${where}: ส่งครบทุกอาร์กิวเมนต์ที่ SQL ไม่มีค่าเริ่มต้น`)
      // p แบบเขียนตรง: คีย์ที่เขียนไว้ต้องเป็นคีย์ที่ SQL อ่าน
      const pProp = c.arg.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText(c.sf) === 'p')
      if (pProp && ts.isObjectLiteralExpression(pProp.initializer)) {
        const allowed = jsonReads(f.body, 'p')
        if (/\bwplan_ref\s*\(\s*p\s*\)/.test(f.body)) jsonReads(fnBody('wplan_ref'), 'p').forEach(k => allowed.add(k))
        ;(SQL_REJECTED_KEYS[c.fn] || []).forEach(k => allowed.delete(k))
        pProp.initializer.properties.forEach(p => {
          if (ts.isSpreadAssignment(p) || !p.name) return
          const k = p.name.getText(c.sf)
          t.ok(allowed.has(k), `${where}: คีย์ p.${k} เป็นคีย์ที่ SQL อ่าน`)
        })
      }
    })
    perFn.forEach((n, fn) => t.ok(n > 0, `${fn}: มีจุดเรียกในแอปอย่างน้อย 1 จุด`))

    // นอก components/seating/plan ไม่มีใครเรียก wplan_
    const outside = ['app', 'components', 'lib'].flatMap(d => listFiles(t.repo, d))
      .filter(f => !f.startsWith(`${PLAN_DIR}/`))
      .filter(f => /['"`]wplan_/.test(t.readText(f)))
    t.eq(outside, [], 'โค้ดนอกแท็บวางแผนงานไม่เรียก wplan_ เอง')

    // usePlan ใส่ผลลงจอครบทุก RPC (switch case)
    const up = t.readText('components/seating/plan/usePlan.ts')
    const apply = up.slice(up.indexOf('export function applyPlanResult'), up.indexOf('function errCode'))
    const cases = new Set(Array.from(apply.matchAll(/case '(wplan_\w+)'/g), m => m[1]))
    t.eq(sorted(cases), sorted(USER_RPCS), 'applyPlanResult มี case ครบทุก RPC')
  })

  await t.test('ค่าที่เลือกได้ (enum) + ลำดับช่วงเวลา/หมวดของ: SQL = contract', async () => {
    const enumArrays = body => {
      const out = {}
      sqlCalls(body, 'seat_json_enum').forEach(parts => {
        const fm = /->\s*'(\w+)'/.exec(parts[0])
        const am = /^array\[(.*)\]$/s.exec(parts[2] || '')
        if (fm && am) (out[fm[1]] = out[fm[1]] || []).push(sqlLiterals(am[1]))
      })
      return out
    }
    const P = Array.from(C.PLAN_PERIOD_KEYS)
    const EXPECT = {
      wplan_save_task: { period: P, owner: Array.from(C.PLAN_OWNERS), status: Array.from(C.PLAN_TASK_STATUSES) },
      wplan_save_vendor: { status: Array.from(C.PLAN_VENDOR_STATUSES) },
      wplan_save_payment: { paid_method: Array.from(C.PLAN_PAY_METHODS) },
      wplan_save_kit_item: { grp: Array.from(C.PLAN_KIT_GROUPS) },
      wplan_save_category_budgets: { mode: Array.from(C.PLAN_BUDGET_MODES) },
    }
    Object.entries(EXPECT).forEach(([fn, fields]) => {
      const got = enumArrays(fnBody(fn))
      t.eq(sorted(Object.keys(got)), sorted(Object.keys(fields)), `${fn}: ช่อง enum`)
      Object.entries(fields).forEach(([k, want]) => (got[k] || [[]]).forEach(a => t.eq(a, want, `${fn}.${k}: ค่าที่เลือกได้ (ตามลำดับ)`)))
    })
    const branches = kindBranches(fnBody('wplan_import_row'))
    const EXPECT_IMPORT = {
      tasks: EXPECT.wplan_save_task, vendors: EXPECT.wplan_save_vendor, payments: EXPECT.wplan_save_payment, kit: EXPECT.wplan_save_kit_item,
      categories: {}, timeline: {},
    }
    Object.entries(EXPECT_IMPORT).forEach(([k, fields]) => {
      const got = enumArrays(branches.get(k) || '')
      t.eq(sorted(Object.keys(got)), sorted(Object.keys(fields)), `นำเข้า ${k}: ช่อง enum`)
      Object.entries(fields).forEach(([f, want]) => (got[f] || [[]]).forEach(a => t.eq(a, want, `นำเข้า ${k}.${f}: ค่าที่เลือกได้`)))
    })
    // ลำดับการเรียงของเซิร์ฟเวอร์ = ลำดับของแอป (usePlan.sortTasks / sortKit ใช้ PLAN_PERIOD_KEYS / PLAN_KIT_GROUPS)
    const get = fnBody('wplan_get')
    const pos = Array.from(get.matchAll(/array_position\s*\(\s*array\[([^\]]*)\]\s*,\s*(\w+)\.(\w+)\s*\)/g), m => [m[3], sqlLiterals(m[1])])
    t.eq(pos, [['period', P], ['grp', Array.from(C.PLAN_KIT_GROUPS)]], 'wplan_get เรียงเช็คลิสต์ตามช่วงเวลา / ของตามหมวด ลำดับเดียวกับ contract')
    const un = /unnest\s*\(\s*array\[([^\]]*)\]\s*\)\s*with\s+ordinality/.exec(fnBody('wplan_summary'))
    t.eq(un ? sqlLiterals(un[1]) : null, P, 'wplan_summary.by_period เรียงตาม PLAN_PERIOD_KEYS')

    // check ของตาราง
    const tbl = tableChecks(sql)
    const lit = name => M.literalsOf(M.aliases.get(name).type)
    const TABLE = [
      ['wplan_tasks', 'period', P], ['wplan_tasks', 'owner', C.PLAN_OWNERS], ['wplan_tasks', 'status', C.PLAN_TASK_STATUSES],
      ['wplan_vendors', 'status', C.PLAN_VENDOR_STATUSES], ['wplan_payments', 'paid_method', C.PLAN_PAY_METHODS],
      ['wplan_kit_items', 'grp', C.PLAN_KIT_GROUPS], ['wplan_categories', 'budget_mode', C.PLAN_BUDGET_MODES],
      ['wplan_logs', 'entity', lit('PlanLogEntity')], ['wplan_logs', 'action', lit('PlanLogAction')],
      ['wplan_imports', 'kind', lit('PlanImportKind')],
    ]
    TABLE.forEach(([tb, col, want]) => {
      const got = tbl.get(tb)?.cols[col]
      t.eq(got ? sorted(got) : null, sorted(want), `${tb}.${col}: check ของตาราง = contract`)
    })
    t.eq(sorted(Object.keys(C.PLAN_LOG_ACTION_LABEL)), sorted(lit('PlanLogAction')), 'PLAN_LOG_ACTION_LABEL ครบทุก action')
    t.eq(sorted(tbl.keys()), sorted(['wplan_books', 'wplan_categories', 'wplan_tasks', 'wplan_vendors', 'wplan_payments',
      'wplan_timeline', 'wplan_kit_items', 'wplan_logs', 'wplan_imports']), 'ตาราง wplan_ 9 ตาราง')
    // สถานะรายการจ่าย
    const states = new Set(Array.from(fnBody('wplan_pay_state').matchAll(/then\s+'(\w+)'|else\s+'(\w+)'/g), m => m[1] || m[2]))
    t.eq(sorted(states), sorted(lit('PlanPayState')), 'wplan_pay_state = PlanPayState')
    t.eq(sorted(Object.keys(C.PLAN_PAY_STATE_LABEL)), sorted(lit('PlanPayState')), 'PLAN_PAY_STATE_LABEL ครบ')
    // เหตุผลที่ล็อก
    const getBody = fnBody('wplan_get')
    const lockLits = M.literalsOf(M.keysOf('PlanAccess').get('lock_reason').type)
    lockLits.forEach(l => t.ok(new RegExp(`then '${l}'`).test(getBody), `wplan_get ส่ง lock_reason '${l}'`))
  })

  await t.test('เพดาน / ความยาวข้อความ / ช่วงตัวเลข / เงินสูงสุด: SQL = contract', async () => {
    // ความยาวข้อความ (seat_json_text(<ช่อง>, label, min, max))
    const textMax = body => {
      const out = {}
      sqlCalls(body, 'seat_json_text').forEach(parts => {
        const fm = /->\s*'(\w+)'/.exec(parts[0])
        if (fm) out[fm[1]] = Number(parts[3])
      })
      return out
    }
    const X = C.PLAN_TEXT_MAX
    const EXPECT = {
      wplan_save_category: { name: X.categoryName },
      wplan_save_task: { title: X.taskTitle, owner_other: X.ownerOther, note: X.taskNote },
      wplan_save_vendor: { name: X.vendorName, contact_name: X.contactName, address: X.address, line_id: X.lineId, note: X.vendorNote },
      wplan_save_payment: { title: X.paymentTitle, note: X.paymentNote },
      wplan_save_timeline: { activity: X.activity, person: X.person, note: X.timelineNote },
      wplan_save_kit_item: { name: X.kitName, note: X.kitNote },
    }
    Object.entries(EXPECT).forEach(([fn, want]) => t.eq(textMax(fnBody(fn)), want, `${fn}: ความยาวสูงสุดของข้อความ = PLAN_TEXT_MAX`))
    const branches = kindBranches(fnBody('wplan_import_row'))
    const EXPECT_IMPORT = {
      categories: { name: X.categoryName },
      tasks: { ...EXPECT.wplan_save_task, category: X.categoryName },
      vendors: { ...EXPECT.wplan_save_vendor, category: X.categoryName },
      payments: { ...EXPECT.wplan_save_payment, vendor: X.vendorName, category: X.categoryName },
      timeline: EXPECT.wplan_save_timeline,
      kit: EXPECT.wplan_save_kit_item,
    }
    Object.entries(EXPECT_IMPORT).forEach(([k, want]) => t.eq(textMax(branches.get(k) || ''), want, `นำเข้า ${k}: ความยาวสูงสุดเท่าหน้าบันทึก`))
    const web = sqlCalls(fnBody('wplan_json_web'), 'seat_json_text')
    t.eq(web.length === 1 ? Number(web[0][3]) : null, X.website, 'เว็บไซต์ยาวได้ PLAN_TEXT_MAX.website')
    t.ok(/check\s*\(\s*char_length\(cancel_reason\)\s*<=\s*(\d+)\s*\)/.test(sql)
      && Number(/check\s*\(\s*char_length\(cancel_reason\)\s*<=\s*(\d+)\s*\)/.exec(sql)[1]) === X.reason, 'เหตุผลยกเลิกยาวได้ PLAN_TEXT_MAX.reason (seat_reason 2–300)')

    // ช่วงตัวเลข (seat_json_int(<ช่อง>, label, min, max))
    const ints = {}
    SQLF.forEach(f => sqlCalls(f.body, 'seat_json_int').forEach(parts => {
      const fm = /->\s*'(\w+)'/.exec(parts[0])
      if (fm) (ints[fm[1]] = ints[fm[1]] || new Set()).add(`${parts[2]}..${parts[3]}`)
    }))
    t.eq(sorted(ints.quota_groom), [`0..${C.PLAN_MAX_QUOTA}`], 'โควตาเจ้าบ่าว 0..PLAN_MAX_QUOTA')
    t.eq(sorted(ints.quota_bride), [`0..${C.PLAN_MAX_QUOTA}`], 'โควตาเจ้าสาว 0..PLAN_MAX_QUOTA')
    t.eq(sorted(ints.quota_both), [`0..${C.PLAN_MAX_QUOTA}`], 'โควตาทั้งสองฝ่าย 0..PLAN_MAX_QUOTA')
    t.eq(sorted(ints.capacity), [`0..${C.PLAN_MAX_CAPACITY}`], 'จำนวนแขกที่รองรับ 0..PLAN_MAX_CAPACITY')
    t.eq(sorted(ints.qty), [`1..${C.PLAN_MAX_QTY}`], 'จำนวนของ 1..PLAN_MAX_QTY')

    // เงินสูงสุดทุกช่อง
    const moneyMax = new Set()
    SQLF.forEach(f => sqlCalls(f.body, 'seat_json_money').forEach(parts => moneyMax.add(Number(parts[2]))))
    t.eq(sorted(moneyMax), [C.PLAN_MAX_MONEY], 'seat_json_money ทุกช่องใช้เพดาน PLAN_MAX_MONEY')
    const colMax = new Set(Array.from(sql.matchAll(/<=\s*(\d{6,})\s*\)/g), m => Number(m[1])))
    t.eq(sorted(colMax), [C.PLAN_MAX_MONEY], 'check ของคอลัมน์เงินในตาราง = PLAN_MAX_MONEY')

    // เพดานต่องาน (wplan_check_limit(total, N, 'สิ่งนั้น'))
    const THING = { หมวด: 'categories', รายการในเช็คลิสต์: 'tasks', เวนเดอร์: 'vendors', รายการจ่ายเงิน: 'payments', รายการในลำดับงาน: 'timeline', ของที่ต้องเตรียม: 'kit' }
    let direct = 0
    SQLF.forEach((f, name) => sqlCalls(f.body, 'wplan_check_limit').forEach(parts => {
      if (name === 'wplan_check_limit') return
      const thing = /^'(.*)'$/.exec(parts[2] || '')
      if (!thing || !/^\d+$/.test(parts[1])) return
      direct++
      t.ok(thing[1] in THING, `${name}: รู้จักเพดานของ "${thing[1]}"`)
      t.eq(Number(parts[1]), C.PLAN_LIMITS[THING[thing[1]]], `${name}: เพดาน "${thing[1]}" = PLAN_LIMITS.${THING[thing[1]]}`)
    }))
    t.ok(direct >= 8, `เรียก wplan_check_limit แบบตัวเลขตรง ${direct} จุด`)
    const imp = fnBody('wplan_import')
    const caseMax = /wplan_check_limit\s*\(\s*v_existing\s*\+\s*v_cnt_ok\s*,\s*case\s+v_kind\s+([\s\S]*?)\bend\s*,\s*case\s+v_kind\s+([\s\S]*?)\bend\s*\)/.exec(imp)
    t.ok(caseMax, 'wplan_import ตรวจเพดานตามชนิด')
    if (caseMax) {
      const nums = Object.fromEntries(Array.from(caseMax[1].matchAll(/when\s+'(\w+)'\s+then\s+(\d+)/g), m => [m[1], Number(m[2])]))
      const elseN = Number(/else\s+(\d+)/.exec(caseMax[1])[1])
      const things = Object.fromEntries(Array.from(caseMax[2].matchAll(/when\s+'(\w+)'\s+then\s+'([^']*)'/g), m => [m[1], m[2]]))
      const elseT = /else\s+'([^']*)'/.exec(caseMax[2])[1]
      lit_kinds(M).forEach(k => {
        const n = nums[k] ?? elseN
        const th = things[k] ?? elseT
        t.eq(n, C.PLAN_LIMITS[k], `นำเข้า ${k}: เพดาน = PLAN_LIMITS.${k}`)
        t.eq(THING[th], k, `นำเข้า ${k}: ข้อความเพดาน "${th}"`)
      })
    }
    t.ok(new RegExp(`v_n\\s*<\\s*1\\s+or\\s+v_n\\s*>\\s*${C.PLAN_LIMITS.importRows}\\b`).test(imp), 'นำเข้าครั้งละ 1..PLAN_LIMITS.importRows แถว')
    const hist = fnBody('wplan_history')
    t.ok(new RegExp(`rn\\s*<=\\s*${C.PLAN_LIMITS.historyRows}\\b`).test(hist) && new RegExp(`count\\(\\*\\)\\s*>\\s*${C.PLAN_LIMITS.historyRows}\\b`).test(hist)
      && new RegExp(`limit\\s+${C.PLAN_LIMITS.historyRows + 1}\\b`).test(hist), 'ประวัติ PLAN_LIMITS.historyRows แถว (+1 เพื่อรู้ว่ามีต่อ)')
    t.ok(new RegExp(`limit\\s+${C.PLAN_LIMITS.alerts}\\b`).test(fnBody('wplan_summary')), 'รายการค้างจ่ายในสรุปไม่เกิน PLAN_LIMITS.alerts')
    t.ok(new RegExp(`v_n\\s*<\\s*1\\s+or\\s+v_n\\s*>\\s*${C.PLAN_LIMITS.categories}\\b`).test(fnBody('wplan_save_category_budgets')), 'งบรายหมวดส่งได้ 1..PLAN_LIMITS.categories หมวด')
  })

  await t.test('hint / ข้อความ / ไฟล์หลักฐาน / ถังไฟล์ / รายชื่อที่ให้สิทธิ์: SQL = contract', async () => {
    const hints = new Set(Array.from(sql.matchAll(/\bhint\s*=\s*'(\w+)'/g), m => m[1]))
    t.eq(sorted(hints), sorted(Object.values(C.PLAN_HINT)), 'hint ทุกตัวใน SQL = PLAN_HINT (ไม่ขาด ไม่เกิน)')
    const noMoney = /raise exception '([^']*)'\s*using errcode = '42501', hint = 'no_money'/.exec(fnBody('wplan_no_money'))
    t.eq(noMoney ? noMoney[1] : null, C.PLAN_NO_MONEY_MSG, 'ข้อความไม่มีสิทธิ์ยอดเงิน = PLAN_NO_MONEY_MSG')
    t.ok(!/raise exception\s+'[^']*'\s*using\s+[^;]*hint\s*=\s*'no_money'/.test(sql.replace(fnBody('wplan_no_money'), '')),
      'no_money มาจาก wplan_no_money ที่เดียว (ข้อความเดียวกันทุก RPC)')

    // path ไฟล์ = PLAN_FILE_PATH_RE / PLAN_FILE_EXT_RE ทั้งตัวตรวจ storage และตอนผูกไฟล์กับรายการ
    const jsPath = C.PLAN_FILE_PATH_RE.source.replace(/\\\//g, '/')
    ;['wplan_file_ok', 'wplan_set_payment_file'].forEach(fn => {
      const b = fnBody(fn)
      const pm = /!~\s*'([^']*)'/.exec(b)
      const em = /!~\*\s*'([^']*)'/.exec(b)
      t.eq(pm ? pm[1] : null, jsPath, `${fn}: รูปแบบ path = PLAN_FILE_PATH_RE`)
      t.eq(em ? em[1] : null, C.PLAN_FILE_EXT_RE.source, `${fn}: นามสกุลไฟล์ = PLAN_FILE_EXT_RE`)
    })
    t.ok(C.PLAN_FILE_EXT_RE.flags.includes('i'), 'PLAN_FILE_EXT_RE ไม่สนตัวพิมพ์ (เหมือน !~*)')
    t.ok(new RegExp(`bucket_id = '${C.PLAN_FILES_BUCKET}'`).test(fnBody('wplan_set_payment_file')), 'wplan_set_payment_file หาไฟล์ในถัง PLAN_FILES_BUCKET')
    const bucket = /insert\s+into\s+storage\.buckets\s*\([^)]*\)\s*values\s*\(\s*'([^']*)'\s*,\s*'[^']*'\s*,\s*false\s*,\s*(\d+)\s*,\s*array\[([^\]]*)\]\s*\)/i.exec(sql)
    t.ok(bucket, 'มีแถวถังไฟล์')
    if (bucket) {
      t.eq(bucket[1], C.PLAN_FILES_BUCKET, 'ชื่อถัง = PLAN_FILES_BUCKET')
      t.eq(Number(bucket[2]), C.PLAN_FILE_MAX_BYTES, 'ขนาดไฟล์สูงสุด = PLAN_FILE_MAX_BYTES')
      t.eq(sqlLiterals(bucket[3]), Array.from(C.PLAN_FILE_MIME), 'ชนิดไฟล์ = PLAN_FILE_MIME')
    }
    const pol = Array.from(sql.matchAll(/create policy (\w+) on storage\.objects for (\w+) to authenticated\s+(?:using|with check)\s*\(\s*bucket_id = '([^']*)' and public\.(\w+)\(name, (true|false)\)\)/gi),
      m => [m[1], m[2].toLowerCase(), m[3], m[4], m[5]])
    t.eq(pol, [
      ['wplan_files_objects_select', 'select', C.PLAN_FILES_BUCKET, C.PLAN_FILE_CHECK_FN, 'false'],
      ['wplan_files_objects_insert', 'insert', C.PLAN_FILES_BUCKET, C.PLAN_FILE_CHECK_FN, 'true'],
    ], 'นโยบาย storage: ดู + อัปโหลด ผ่าน PLAN_FILE_CHECK_FN')
    const storageSrc = t.readText('components/seating/plan/storage.ts')
    t.ok(storageSrc.includes('PLAN_FILES_BUCKET') && !/['"`]wplan-files['"`]/.test(storageSrc), 'storage.ts ใช้ PLAN_FILES_BUCKET (ไม่พิมพ์ชื่อถังเอง)')

    // รายชื่อที่ให้สิทธิ์ (DO loop) + ตารางตรวจผลข้อ 4/5 = PLAN_RPC_NAMES (+ ตัวตรวจไฟล์)
    const lists = Array.from(sql.matchAll(/proname\s+(not\s+)?in\s*\(([^)]*)\)/gi), m => ({ not: !!m[1], names: sorted(sqlLiterals(m[2])) }))
    t.eq(lists.length, 3, 'รายชื่อฟังก์ชันในไฟล์ SQL 3 ชุด (ให้สิทธิ์ / ตรวจ 16 ตัว / ตรวจตัวช่วย)')
    t.eq(lists.filter(l => !l.not && l.names.length === 17).map(l => l.names), [sorted(ALL_GRANTED)], 'ให้สิทธิ์ authenticated = PLAN_RPC_NAMES + wplan_file_ok')
    t.eq(lists.filter(l => !l.not && l.names.length === 16).map(l => l.names), [sorted(USER_RPCS)], 'ตารางตรวจผลข้อ 4 = PLAN_RPC_NAMES')
    t.eq(lists.filter(l => l.not).map(l => l.names), [sorted(ALL_GRANTED)], 'ตารางตรวจผลข้อ 5 (ตัวช่วย) ไม่นับ 16 RPC + wplan_file_ok')
  })
}

/** ชนิดนำเข้าทั้ง 6 (ชื่อเดียวกับคีย์ของ PLAN_LIMITS) */
function lit_kinds(M) {
  return M.literalsOf(M.aliases.get('PlanImportKind').type)
}
