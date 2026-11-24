// check-docs 的自测：既要有「能报出真缺陷」，也要有「不误报」。
//
//   node tests/support/check-docs.test.mjs
//
// 只 import 同一个 `checkDocs`，不另写一份判据——否则测的是副本，不是产品里跑的那份。

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { checkDocs } from './check-docs.mjs'

const fail = []
const ok = (message) => console.log(`✓ ${message}`)
const check = (condition, message) => (condition ? ok(message) : (fail.push(message), console.error(`✗ ${message}`)))

const sandboxes = []
const withDocs = (files) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'note-kit-docs-'))
  sandboxes.push(dir)
  for (const [rel, text] of Object.entries(files)) {
    const full = path.join(dir, rel)
    mkdirSync(path.dirname(full), { recursive: true })
    writeFileSync(full, text)
  }
  return checkDocs(dir)
}

console.log('— 好样本：不误报')
{
  const { problems, files } = withDocs({
    'ok.md': [
      '# 标题',
      '',
      '| 列 A | 列 B |',
      '|---|---|',
      '| 一 | 二 |',
      '',
      '行内代码 `kb_find` 与双反引号 `` ```mermaid `` 都合法。',
      '',
      '```powershell',
      '"{0}`thits={1}" -f $x',
      '```',
      '',
    ].join('\n'),
  })
  check(problems.length === 0, `零问题（${problems.join('; ') || '无'}）`)
  check(files.length === 1, `扫到 1 个文件（${files.length}）`)
}

console.log('\n— 坏样本：半截代码块')
{
  const { problems } = withDocs({ 'bad.md': '# x\n\n```js\nconst a = 1\n' })
  check(problems.some((p) => /代码围栏/.test(p)), `报出代码围栏问题：${problems[0] ?? '无'}`)
}

console.log('\n— 坏样本：表格列数不一致')
{
  const { problems } = withDocs({ 'bad.md': '| A | B |\n|---|---|\n| 1 | 2 | 3 |\n' })
  check(problems.some((p) => /表格列数/.test(p)), `报出表格列数问题：${problems[0] ?? '无'}`)
}

console.log('\n— 坏样本：反引号未配对')
{
  const { problems } = withDocs({ 'bad.md': '这里有个落单的反引号 ` 在后面。\n' })
  check(problems.some((p) => /未配对/.test(p)), `报出反引号未配对：${problems[0] ?? '无'}`)
}

console.log('\n— 围栏内的反引号与竖线不参与判定')
{
  const { problems } = withDocs({
    'code.md': ['```powershell', '"{0}`thits={1}" -f $x', '| a | b |', '```', ''].join('\n'),
  })
  check(problems.length === 0, `围栏内容未被误判（${problems.join('; ') || '无'}）`)
}

console.log('\n— 本仓真实文档')
{
  const root = path.resolve(import.meta.dirname, '../..')
  const { problems, files } = checkDocs(root)
  check(problems.length === 0, `${files.length} 个文件全过${problems.length ? `：${problems[0]}` : ''}`)
}

for (const dir of sandboxes) rmSync(dir, { recursive: true, force: true })

console.log(fail.length ? `\n结果：${fail.length} 项失败` : '\n结果：全部通过')
process.exitCode = fail.length ? 1 : 0
