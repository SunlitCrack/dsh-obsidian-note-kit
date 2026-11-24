// 测试专用沙盒：只有它自己创建的临时目录，没有命令行入口，不接受外部路径。
//
// 为什么这样设计（2026-11-24 审查后改）：早先版本把 `skip / link / update /
// create` 写成一个带 writer 的独立脚本，任何进程都能对任意真实库调用它——
// 那等于在插件外再造一个规则源与写入口，绕开宿主的权限与审批。规则的真源
// 是 `skills/obsidian-note-placement/SKILL.md` §4.1；这里只保留「测试自己要
// 复现的写入效果」这一小段。
//
// 三条限制，缺一条就失去意义：
//   1. 目录在进程内自建（mkdtemp），生命周期跟着测试进程，退出即删；
//   2. 所有写操作都过 `resolve()` 的前缀校验，越界直接抛，不做兼容；
//   3. 不读 argv、不导出可被 CLI 调用的入口，只能被 import 进测试。
//
// **每次写都记一笔**（`writeLog()`）。指纹只能证明「内容一样」，证不了「没写」——
// 同内容重写也会让指纹不变。判零写入必须看写次数，不能看指纹。

import { appendFileSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

/** 进程私有的临时库根目录。 */
const ROOT = realpathSync(mkdtempSync(path.join(tmpdir(), 'note-kit-fixture-')))

/** 写入流水：每一次经本沙盒落盘都追加一条，用作「写了几次」的唯一依据。 */
const writes = []

/** 把相对路径钉死在沙盒内；越界一律抛错，不做「用绝对路径就好」的兼容。 */
const resolve = (rel) => {
  if (path.isAbsolute(rel)) throw new Error(`沙盒只接受相对路径：${rel}`)
  const full = path.resolve(ROOT, rel)
  if (full !== ROOT && !full.startsWith(`${ROOT}${path.sep}`)) {
    throw new Error(`路径越出沙盒：${rel}`)
  }
  return full
}

export const root = () => ROOT

/**
 * 写一个文件。`op` 是调用方声明的动作名（update / link / create / 标注用），
 * 只进流水，不影响行为——本模块不判动作。
 */
export const write = (rel, text, op = 'write') => {
  const full = resolve(rel)
  const existed = (() => {
    try {
      statSync(full)
      return true
    } catch {
      return false
    }
  })()
  mkdirSync(path.dirname(full), { recursive: true })
  writeFileSync(full, text)
  writes.push({ op, rel, existed, bytes: Buffer.byteLength(text, 'utf8') })
  return { op, rel, existed, bytes: Buffer.byteLength(text, 'utf8') }
}

/** 追加一行（link / update 都是这种形状：只追加，不改写已有内容）。 */
export const append = (rel, line, op = 'append') => {
  const text = read(rel)
  const next = `${text.replace(/\s*$/, '')}\n${line}\n`
  return write(rel, next, op)
}

export const read = (rel) => readFileSync(resolve(rel), 'utf8')

export const exists = (rel) => {
  try {
    return statSync(resolve(rel)).isFile()
  } catch {
    return false
  }
}

const listFiles = (dir, base = ROOT, out = []) => {
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) listFiles(full, base, out)
    else out.push(path.relative(base, full).replace(/\\/g, '/'))
  }
  return out
}

export const files = () => listFiles(ROOT)

/** 本次进程内的写入流水（累计）。 */
export const writeLog = () => writes.map((item) => ({ ...item }))

/** 写次数。判「零写入」看它，不看指纹。 */
export const writeCount = () => writes.length

/** 清空流水，用于按轮次统计。 */
export const resetLog = () => {
  writes.length = 0
}

/**
 * 库快照：路径 + 大小 + 修改时间 + 内容。比指纹多带了 mtime/size，
 * 同内容重写也会在 mtime 上留下痕迹——它是「写入发生过」的旁证，
 * 但**零写入的判据仍然是 writeCount() === 0**。
 */
export const snapshot = () =>
  Object.fromEntries(
    files().map((rel) => {
      const full = path.join(ROOT, rel)
      const st = statSync(full)
      return [rel, { size: st.size, mtimeMs: st.mtimeMs, text: read(rel) }]
    })
  )

/** 内容指纹（只比内容，不含时间）。 */
export const fingerprint = () =>
  files()
    .map((rel) => `${rel}\n${read(rel)}`)
    .join('\u0000')

export const dispose = () => rmSync(ROOT, { recursive: true, force: true })
