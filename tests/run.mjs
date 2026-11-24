// 本仓没有 package.json，用这个入口跑全部测试：任一失败即非零退出。
//
//   node tests/run.mjs
//
// 覆盖四类东西，各自的证明范围不同（别混着读，详见 tests/m2/README.md）：
//   1. 写前判据的机械性质 —— 夹具上的模拟，不证明 agent 会判对；零写入看写次数；
//   2. 两遍执行记录 —— 同一个执行者在临时库上按 §4.1 亲自判动作，逐轮记写操作；
//   3. MCP 探测脚本 —— 本来就在的回归；
//   4. 文档结构自检 —— 半截代码块 / 未闭合表格 / 未配对反引号。

import { spawnSync } from 'node:child_process'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')

const SUITES = [
  ['写前判据夹具', 'tests/m2/actions.test.mjs'],
  ['两遍执行记录', 'tests/m2/two-pass.test.mjs'],
  ['文档结构自检（自测）', 'tests/support/check-docs.test.mjs'],
  ['文档结构自检（本仓）', 'tests/support/check-docs.mjs'],
  ['MCP 探测脚本', 'scripts/probe-mcp-tools.test.mjs'],
]

const results = []
for (const [label, file] of SUITES) {
  const result = spawnSync(process.execPath, [path.join(root, file)], { cwd: root, encoding: 'utf8' })
  const stdout = result.stdout.trimEnd()
  const summary = stdout.split(/\r?\n/).filter((line) => /^结果：/.test(line)).pop() ?? '（无结果行）'
  results.push({ label, file, code: result.status, summary })
  console.log(`${result.status === 0 ? '✓' : '✗'} ${label} · ${summary}（exit ${result.status}）`)
  if (result.status !== 0) console.log(result.stdout, result.stderr)
}

console.log('\n| 套件 | 文件 | 退出码 | 结论 |')
console.log('|---|---|---|---|')
for (const item of results) console.log(`| ${item.label} | \`${item.file}\` | ${item.code} | ${item.summary} |`)

const failed = results.filter((item) => item.code !== 0).length
console.log(failed ? `\n结果：${failed} 个套件失败` : '\n结果：全部通过')
process.exitCode = failed ? 1 : 0
