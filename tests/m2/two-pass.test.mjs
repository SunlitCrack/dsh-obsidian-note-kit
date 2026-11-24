#!/usr/bin/env node
// 两遍走读：同一个执行者（本 agent）在自建临时库上，按 SKILL.md §4.1 亲自判动作，
// 逐轮记录「动作 → 实际写操作 → 前后指纹」。
//
//   node tests/m2/two-pass.test.mjs
//
// 与 actions.test.mjs 的分工：
//   - 本文件是**执行记录**：动作由我按 §4.1 的三问（对象 / 范围 / 独立性）判，写在
//     每轮的 `round(...)` 第二个参数里，不是引擎算的；文件本身就是"我判了什么"的留痕。
//   - 断言只钉机械后果：写了几个文件、写了几次、旧来源是否逐字还在、第二遍是否为 0。
//
// **零写入的判据是 `sandbox.writeCount() === 0`，不是指纹不变**——同内容重写会让
// 指纹不变，指纹证不了"没写"。指纹在这里只作旁证，一并打印便于人复核。

import { writeFileSync } from 'node:fs'
import path from 'node:path'
import * as sandbox from '../support/sandbox.mjs'

const fail = []
const ok = (message) => console.log(`✓ ${message}`)
const check = (condition, message) => (condition ? ok(message) : (fail.push(message), console.error(`✗ ${message}`)))

const NOTE = (fm, body) => `${['---', ...fm, '---', '', body, ''].join('\n')}`
const records = []

/** 运行一轮：清流水 → 执行 → 读回流水与指纹。 */
const round = (label, action, justify, fn) => {
  sandbox.resetLog()
  const beforeText = Object.fromEntries(sandbox.files().map((rel) => [rel, sandbox.read(rel)]))
  const beforeFingerprint = sandbox.fingerprint()
  const beforeFiles = sandbox.files()

  fn()

  const log = sandbox.writeLog()
  const afterFiles = sandbox.files()
  const record = {
    label,
    action,
    justify,
    writes: log.length,
    ops: log,
    added: afterFiles.filter((rel) => !beforeFiles.includes(rel)),
    fingerprintChanged: beforeFingerprint !== sandbox.fingerprint(),
    keptOldSources: null,
  }
  records.push(record)
  console.log(
    `  [${label}] 动作=${action}｜写入=${record.writes} 次｜新增=${record.added.length}｜指纹变化=${record.fingerprintChanged}`
  )
  return { record, beforeText }
}

// ================================================================ 材料 A
// 同对象（etcd 选举）、同范围（选举这一整块）、带候选没有的事实、不能独立成篇
// → update。这是上一版缺的正式场景。
console.log('— 材料 A：同对象同范围的新增事实 → update')
{
  sandbox.write(
    'P/知识笔记/etcd/raft选举.md',
    NOTE(
      ['title: etcd raft 选举', 'summary: 选举按 term 递增，多数派应答才成 leader', 'origin: local', 'updated: 2026-10-02'],
      ['# etcd raft 选举', '', '- 按 term 递增发起新一轮选举', '- 来源：故障复盘/2026-10-01-etcd-选主超时.md', ''].join('\n')
    )
  )
  const oldSource = '故障复盘/2026-10-01-etcd-选主超时.md'
  const newSource = '故障复盘/2026-11-01-etcd-leader-抖动.md'

  const { record } = round(
    'A-第1遍',
    'update',
    '同对象同范围、新事实不可独立成篇',
    () => {
      sandbox.append('P/知识笔记/etcd/raft选举.md', '- term 只在日志落盘后才递增', 'update')
      sandbox.append('P/知识笔记/etcd/raft选举.md', `- 来源：${newSource}`, 'update')
    }
  )
  const text1 = sandbox.read('P/知识笔记/etcd/raft选举.md')
  record.keptOldSources = text1.includes(oldSource)

  check(record.writes === 2, `第 1 遍写了 2 次（新事实 + 新来源）`)
  check(record.fingerprintChanged, '第 1 遍指纹变化')
  check(record.added.length === 0, 'update 不新增文件')
  check(text1.includes('term 只在日志落盘后才递增'), '新事实已并入')
  check(text1.includes(oldSource), '原始来源逐字保留')
  check(text1.includes(newSource), '新来源已记')

  const second = round('A-第2遍', 'skip', '事实已在、来源已记', () => {})
  check(second.record.writes === 0, `第 2 遍写入 0 次（实测 ${second.record.writes}）`)
  check(second.record.fingerprintChanged === false, '第 2 遍指纹未变（旁证）')
  const factCount = sandbox.read('P/知识笔记/etcd/raft选举.md').split('term 只在日志落盘后才递增').length - 1
  check(factCount === 1, `新事实出现 ${factCount} 次，未被重复追加`)
}

// ================================================================ 材料 B
// 同对象同范围、事实齐了、来源没记 → link（只补来源行，正文不动）。
console.log('\n— 材料 B：事实齐了但来源没记 → link')
{
  sandbox.write(
    'P/知识笔记/etcd/raft日志复制.md',
    NOTE(
      ['title: etcd raft 日志复制', 'summary: leader 复制到多数派后提交', 'origin: local', 'updated: 2026-10-05'],
      ['# etcd raft 日志复制', '', '- leader 把日志复制到多数派后提交', ''].join('\n')
    )
  )
  const newSource = '故障复盘/2026-11-02-etcd-写入变慢.md'

  const { record } = round('B-第1遍', 'link', '事实已在、仅来源缺失', () => {
    sandbox.append('P/知识笔记/etcd/raft日志复制.md', `- 来源：${newSource}`, 'link')
  })
  check(record.writes === 1, `第 1 遍写了 1 次（实测 ${record.writes}）`)
  check(record.added.length === 0, 'link 不新增文件')
  const text1 = sandbox.read('P/知识笔记/etcd/raft日志复制.md')
  check(text1.includes(newSource), '来源已补')
  const factCount = text1.split('leader 把日志复制到多数派后提交').length - 1
  check(factCount === 1, `正文事实未重复（${factCount} 次）`)

  const second = round('B-第2遍', 'skip', '来源已记', () => {})
  check(second.record.writes === 0, `第 2 遍写入 0 次（实测 ${second.record.writes}）`)
}

// ================================================================ 材料 C
// 同组件，但材料是独立的一块（成员变更有自己的问题与结论）→ create；再喂一遍不建第二份。
console.log('\n— 材料 C：独立的一块 → create，再喂一遍不建第二份')
{
  const body = [
    '# etcd 成员变更',
    '',
    '- 成员变更一次只改一个节点',
    '- 被 StrictReconfigCheck 拦住时先看成员表里该成员的状态',
    '',
    '## 关联',
    '- [[raft选举]]：同一组件的另一块机制',
    '',
  ].join('\n')
  const content = NOTE(
    ['title: etcd 成员变更', 'summary: 一次只改一个成员，被 StrictReconfigCheck 拦住时先看成员表状态', 'origin: local', 'updated: 2026-11-24'],
    body
  )

  const { record } = round('C-第1遍', 'create', '同组件但独立成篇', () => {
    sandbox.write('P/知识笔记/etcd/成员变更.md', content, 'create')
  })
  check(record.writes === 1, `第 1 遍写了 1 次（实测 ${record.writes}）`)
  check(record.added.length === 1 && record.added[0] === 'P/知识笔记/etcd/成员变更.md', `只新增目标文件（${record.added.join(', ')}）`)
  check(sandbox.read('P/知识笔记/etcd/成员变更.md').includes('[[raft选举]]'), '新笔记链回同组件笔记')

  const second = round('C-第2遍', 'skip', '内容已在目标路径', () => {})
  check(second.record.writes === 0, `第 2 遍写入 0 次（实测 ${second.record.writes}）`)
  check(second.record.added.length === 0, '第 2 遍没有新增文件')
  check(sandbox.files().filter((rel) => rel.includes('成员变更')).length === 1, '库里只有一份成员变更笔记')
}

// 回读证据：三份文件的关键行，给人复核用。
console.log('\n— 回读证据（关键行）')
const readback = ['P/知识笔记/etcd/raft选举.md', 'P/知识笔记/etcd/raft日志复制.md', 'P/知识笔记/etcd/成员变更.md'].map(
  (rel) => {
    const text = sandbox.read(rel)
    const lines = text
      .split(/\r?\n/)
      .filter((line) => /term 只在日志落盘|leader 把日志复制|一次只改一个|来源：|关联|sheet/.test(line))
      .map((line) => line.trim())
    console.log(`  ${rel}: ${lines.length} 条关键行`)
    return { rel, lines }
  }
)
const sample = sandbox.read('P/知识笔记/etcd/raft选举.md')
check(sample.includes('- term 只在日志落盘后才递增'), 'raft选举.md 回读可见新事实')
check(sample.split('来源：').length - 1 === 2, `raft选举.md 有 2 条来源行（实测 ${sample.split('来源：').length - 1}）`)

// 汇总表落盘，供 review 直接看。
const summary = [
  '# 两遍走读记录（由 tests/m2/two-pass.test.mjs 生成）',
  '',
  '执行者：本次会话的 agent（不走引擎，动作按其按 §4.1 三问人工判定后写在代码里）。',
  '',
  '| 轮次 | 动作 | 判定依据 | 写入次数 | 新增文件 | 指纹变化 |',
  '|---|---|---|---|---|---|',
  ...records.map(
    (item) => `| ${item.label} | ${item.action} | ${item.justify} | ${item.writes} | ${item.added.length} | ${item.fingerprintChanged} |`
  ),
  '',
  '## 写入流水（op:路径）',
  '',
  ...records
    .filter((item) => item.ops.length)
    .map((item) => `- ${item.label} → ${item.ops.map((op) => `${op.op}:${op.rel}`).join('、')}`),
  '',
  '## 回读证据',
  '',
  ...readback.flatMap((item) => [`### ${item.rel}`, '', ...item.lines.map((line) => `- \`${line}\``), '']),
  '零写入的判据是 `writeCount() === 0`；指纹只作旁证，同内容重写会让指纹不变。',
].join('\n')

writeFileSync(path.join(import.meta.dirname, 'two-pass-run.md'), `${summary}\n`)
console.log('\n记录写入 tests/m2/two-pass-run.md')

console.log('\n结果：' + (fail.length ? `${fail.length} 项失败` : '全部通过'))
sandbox.dispose()
process.exitCode = fail.length ? 1 : 0
