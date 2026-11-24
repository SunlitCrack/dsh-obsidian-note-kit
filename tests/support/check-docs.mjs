// 文档结构回读自检：半截代码块、未闭合表格、未配对反引号。
// 这是 `technical-writing` §2「写完回读自检」里可机械化的那一部分。
//
//   node tests/support/check-docs.mjs          # 检查本仓全部 md
//
// `checkDocs(root)` 可被测试 import，对任意给定目录跑同一套判据；命令行入口只
// 指向本仓，不读 argv，避免它变形成"可以扫别人目录"的工具。

import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const collectMarkdown = (root, dir = root, out = []) => {
  for (const name of readdirSync(dir).sort()) {
    if (name === 'node_modules' || name === '.git') continue
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) collectMarkdown(root, full, out)
    else if (/\.md$/.test(name)) out.push(path.relative(root, full).replace(/\\/g, '/'))
  }
  return out
}

/** 扫一个目录下的全部 md，返回 { files: 相对路径[], problems: 人读的字符串[] }。 */
export function checkDocs(root) {
  const files = collectMarkdown(root)
  const problems = []

  for (const rel of files) {
    const lines = readFileSync(path.join(root, rel), 'utf8').split(/\r?\n/)

    // 先标出哪些行在围栏内部：围栏里的反引号与竖线是**原文**，不参与结构判定。
    let open = false
    const flags = lines.map((line) => {
      if (/^\s*```/.test(line)) {
        open = !open
        return { fence: true, inner: true }
      }
      return { fence: false, inner: open }
    })
    const fences = flags.filter((flag) => flag.fence).length
    if (open) problems.push(`${rel}: 代码围栏 ${fences} 个（末段未闭合）`)

    let tableCols = null
    lines.forEach((line, index) => {
      if (flags[index].inner || !/^\s*\|/.test(line)) {
        tableCols = null
        return
      }
      const cols = line.replace(/\\\|/g, '').split('|').length
      if (tableCols === null) tableCols = cols
      else if (cols !== tableCols) problems.push(`${rel}:${index + 1} 表格列数 ${cols} ≠ 表头 ${tableCols}`)
    })

    // 行内代码：一段反引号开启后须由同样长度的一段关闭；夹在中间的反引号属代码内容。
    lines.forEach((line, index) => {
      if (flags[index].inner) return
      const runs = [...line.matchAll(/`+/g)].map((match) => match[0].length)
      let cursor = 0
      while (cursor < runs.length) {
        const close = runs.findIndex((len, i) => i > cursor && len === runs[cursor])
        if (close < 0) {
          problems.push(`${rel}:${index + 1} 有未配对的 ${runs[cursor]} 连反引号`)
          break
        }
        cursor = close + 1
      }
    })
  }

  return { files, problems }
}

// 只有被直接执行时扫本仓；被 import 时不产生副作用。
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const root = path.resolve(import.meta.dirname, '../..')
  const { files, problems } = checkDocs(root)
  for (const problem of problems) console.error(`✗ ${problem}`)
  console.log(problems.length ? `\n结果：${problems.length} 处结构问题` : `\n结果：${files.length} 个 markdown 文件结构自检通过`)
  process.exitCode = problems.length ? 1 : 0
}
