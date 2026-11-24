#!/usr/bin/env node
// 写前判据的机制验证：只验证「规则一旦被遵守，机械上成立的那几条」，不判定
// 「该用哪个动作」。
//
//   node tests/m2/actions.test.mjs
//
// 边界先说清，免得把模拟当实测：
//   - **这里不实现动作判定**。哪个动作由走 skill 的 agent 按
//     `skills/obsidian-note-placement/SKILL.md` §4.1 人工判，本文件把判断结果
//     当既定输入，按该动作的字面定义执行一次。
//   - 因此本文件证明的是**夹具上的机械性质**：零写入、旧来源不丢、写入不出声明的
//     目标、缺口清单与派生索引不被碰。它不证明某个 agent 真的会判对——那要靠
//     真实库上的只读走读（`tests/m2/evidence-2026-11-24.md`）与两遍执行记录
//     （`tests/m2/two-pass-run.md`）。
//   - **零写入的判据是 `sandbox.writeCount() === 0`，不是指纹不变**：同内容重写也会
//     让指纹不变，指纹证明不了"没写"。指纹只作旁证出现在断言旁边。
//   - 所有写入都在 `support/sandbox.mjs` 自建的进程私有临时库里，测完即删。

import * as sandbox from '../support/sandbox.mjs'

const fail = []
const ok = (message) => console.log(`✓ ${message}`)
const check = (condition, message) => (condition ? ok(message) : (fail.push(message), console.error(`✗ ${message}`)))

const NOTE = (fm, body) => `${['---', ...fm, '---', '', body, ''].join('\n')}`

// ---------------------------------------------------------------- 场景 1
// 动作 = skip。SKILL.md §4.1：同对象同范围、事实已含、来源已记 → 零写入。
{
  console.log('— skip：已覆盖且来源已记，零写入')
  const existing = NOTE(
    ['title: etcd raft 选举', 'summary: 选举按 term 递增', 'origin: local', 'updated: 2026-10-02'],
    [
      '# etcd raft 选举',
      '',
      '- 按 term 递增发起新一轮选举',
      '- 来源：故障复盘/2026-10-01-etcd-选主超时.md',
      '',
    ].join('\n')
  )
  sandbox.write('P/知识笔记/etcd/raft选举.md', existing)

  sandbox.resetLog()
  const fingerprintBefore = sandbox.fingerprint()
  // 该动作的定义就是「什么都不做」。这里真的不调用任何写入。
  check(sandbox.writeCount() === 0, `写入 0 次（实测 ${sandbox.writeCount()}）`)
  check(sandbox.fingerprint() === fingerprintBefore, '指纹未变（旁证，非判据）')
  check(sandbox.read('P/知识笔记/etcd/raft选举.md').includes('- 按 term 递增发起新一轮选举'), '正文事实仍在')
  check(!sandbox.exists('P/知识笔记/etcd/raft选举-2.md'), '没有多出第二份')
}

// ---------------------------------------------------------------- 场景 2
// 动作 = link。SKILL.md §4.1：事实已在、仅来源缺失 → 只补来源行；
// 且「原始来源保留：只追加，不改写已有来源行」。
{
  console.log('\n— link：只追加新来源，旧来源一字不动')
  const existing = NOTE(
    ['title: etcd raft 选举', 'summary: 选举按 term 递增', 'origin: local', 'updated: 2026-10-02'],
    [
      '# etcd raft 选举',
      '',
      '- 按 term 递增发起新一轮选举',
      '- 来源：故障复盘/2026-10-01-etcd-选主超时.md',
      '',
    ].join('\n')
  )
  sandbox.write('P/知识笔记/etcd/raft选举.md', existing)

  const newSource = '故障复盘/2026-11-01-etcd-leader-抖动.md'
  const oldSource = '故障复盘/2026-10-01-etcd-选主超时.md'
  const before = sandbox.read('P/知识笔记/etcd/raft选举.md')

  sandbox.resetLog()
  const filesBefore = sandbox.files()
  sandbox.append('P/知识笔记/etcd/raft选举.md', `- 来源：${newSource}`, 'link')

  const after = sandbox.read('P/知识笔记/etcd/raft选举.md')
  check(sandbox.writeCount() === 1, `写入 1 次（实测 ${sandbox.writeCount()}）`)
  check(sandbox.writeLog()[0]?.op === 'link', `流水记的动作是 link（${sandbox.writeLog()[0]?.op}）`)
  check(sandbox.files().length === filesBefore.length, 'link 不新增文件')
  check(after.includes(newSource), '新来源已写入')
  check(after.includes(oldSource), '原始来源保留')
  check(after.startsWith(before.trimEnd()), '原有内容作为前缀逐字保留（只追加）')
  const factCount = after.split('- 按 term 递增发起新一轮选举').length - 1
  check(factCount === 1, `正文事实未被重复追加（出现 ${factCount} 次）`)

  // 第二遍：来源已在 → skip，不调用写入。
  sandbox.resetLog()
  check(sandbox.writeCount() === 0, `第二遍写入 0 次（实测 ${sandbox.writeCount()}）`)
  const sourceCount = after.split(newSource).length - 1
  check(sourceCount === 1, `新来源行只出现 ${sourceCount} 次（据此判 skip 的依据）`)
}

// ---------------------------------------------------------------- 场景 3
// 动作 = update。SKILL.md §4.1：同对象、候选范围覆盖这块主题、有新事实 → 并入原笔记。
// 这是上一版缺失的正式场景。
{
  console.log('\n— update：新事实并入原笔记，不造第二份，旧来源保留')
  const existing = NOTE(
    ['title: etcd raft 选举', 'summary: 选举按 term 递增', 'origin: local', 'updated: 2026-10-02'],
    [
      '# etcd raft 选举',
      '',
      '- 按 term 递增发起新一轮选举',
      '- 来源：故障复盘/2026-10-01-etcd-选主超时.md',
      '',
    ].join('\n')
  )
  sandbox.write('P/知识笔记/etcd/raft选举.md', existing)
  const newSource = '故障复盘/2026-11-01-etcd-leader-抖动.md'
  const oldSource = '故障复盘/2026-10-01-etcd-选主超时.md'

  sandbox.resetLog()
  const filesBefore = sandbox.files()
  sandbox.append('P/知识笔记/etcd/raft选举.md', '- term 只在日志落盘后才递增', 'update')
  sandbox.append('P/知识笔记/etcd/raft选举.md', `- 来源：${newSource}`, 'update')

  const after = sandbox.read('P/知识笔记/etcd/raft选举.md')
  check(sandbox.writeCount() === 2, `写入 2 次（新事实 + 新来源，实测 ${sandbox.writeCount()}）`)
  check(sandbox.writeLog().every((item) => item.op === 'update'), '流水里两条都是 update')
  check(sandbox.writeLog().every((item) => item.rel === 'P/知识笔记/etcd/raft选举.md'), '两次都写在同一篇')
  check(sandbox.files().length === filesBefore.length, 'update 不新增文件')
  check(after.includes('term 只在日志落盘后才递增'), '新事实已并入')
  check(after.includes(oldSource), '原始来源保留')
  check(after.includes(newSource), '新来源已记')
  check(!sandbox.files().some((rel) => rel.includes('raft选举-2')), '没有造出第二份')

  // 第二遍：事实已在、来源已记 → skip，零写入。
  sandbox.resetLog()
  const fingerprintBefore = sandbox.fingerprint()
  check(sandbox.writeCount() === 0, `第二遍写入 0 次（实测 ${sandbox.writeCount()}）`)
  check(sandbox.fingerprint() === fingerprintBefore, '第二遍指纹未变（旁证）')
  const factCount = after.split('term 只在日志落盘后才递增').length - 1
  check(factCount === 1, `新事实只出现 ${factCount} 次`)
}

// ---------------------------------------------------------------- 场景 4
// 动作 = create。SKILL.md §4.1：对象不同或独立成篇 → 新建到声明的目标路径并互链；
// 加「范围：只作用在声明的目标路径」。
{
  console.log('\n— create：只新增声明的那一个文件，同库其它项目一字不动')
  sandbox.write('P/知识笔记/etcd/raft选举.md', NOTE(['title: etcd raft 选举', 'summary: 选举按 term 递增'], '# etcd raft 选举\n'))
  sandbox.write('Q/知识笔记/kafka/副本同步.md', NOTE(['title: kafka 副本同步', 'summary: ISR 收缩'], '# kafka 副本同步\n'))

  const qBefore = sandbox.read('Q/知识笔记/kafka/副本同步.md')
  const beforeFiles = sandbox.files()

  sandbox.resetLog()
  sandbox.write(
    'P/知识笔记/etcd/raft日志复制.md',
    NOTE(
      ['title: etcd raft 日志复制', 'summary: leader 复制到多数派后提交'],
      ['# etcd raft 日志复制', '', '- leader 把日志复制到多数派后提交', '', '## 关联', '- [[raft选举]]：同一组件的另一侧面', ''].join('\n')
    ),
    'create'
  )

  const added = sandbox.files().filter((rel) => !beforeFiles.includes(rel))
  check(sandbox.writeCount() === 1, `写入 1 次（实测 ${sandbox.writeCount()}）`)
  check(added.length === 1 && added[0] === 'P/知识笔记/etcd/raft日志复制.md', `只新增 1 个文件（${added.join(', ')}）`)
  check(sandbox.read('Q/知识笔记/kafka/副本同步.md') === qBefore, 'Q/ 下笔记零改动')
  check(sandbox.read('P/知识笔记/etcd/raft日志复制.md').includes('[[raft选举]]'), '新笔记链回同主题笔记')

  // 同一份材料第二遍：内容已在目标路径 → skip，不调用写入。
  sandbox.resetLog()
  const fingerprintBefore = sandbox.fingerprint()
  check(sandbox.writeCount() === 0, `第二遍写入 0 次（实测 ${sandbox.writeCount()}）`)
  check(sandbox.fingerprint() === fingerprintBefore, '第二遍指纹未变（旁证）')
  check(sandbox.files().filter((rel) => rel.includes('raft日志复制')).length === 1, '库里只有一份')
}

// ---------------------------------------------------------------- 场景 5
// 边界：缺口清单 / 派生索引 / 顶层 Memory 与业务笔记按路径位置可区分，
// 且写业务笔记时这三处不被顺手碰。
{
  console.log('\n— 边界：缺口清单 / 派生索引 / 顶层 Memory 不被顺手碰')
  sandbox.write('P/Inbox/缺口.md', '- [gap-1] 还不知道选主抖动时的 term 跳变原因\n')
  sandbox.write('P/INDEX.md', '# P 索引（历史派生）\n')
  sandbox.write('Memory/顶层.md', '顶层 Memory 不是知识\n')
  sandbox.write('P/Memory/业务笔记.md', NOTE(['title: 项目内 Memory 的业务笔记'], '# 业务笔记\n'))

  const byPath = (prefix) => sandbox.files().filter((rel) => rel.startsWith(prefix))
  check(byPath('P/Inbox/').length === 1, '缺口清单按路径可定位（它由缺口工具幂等维护，归位时不动）')
  check(byPath('P/').includes('P/Memory/业务笔记.md'), 'P/Memory 下的业务笔记是正常笔记')
  check(byPath('Memory/').length === 1, '顶层 Memory 独立可辨')

  const guarded = ['P/Inbox/缺口.md', 'P/INDEX.md', 'Memory/顶层.md']
  const snapshots = Object.fromEntries(guarded.map((rel) => [rel, sandbox.read(rel)]))

  sandbox.resetLog()
  sandbox.append('P/Memory/业务笔记.md', '- 新增一条业务事实', 'update')

  check(sandbox.writeCount() === 1, `写入 1 次（实测 ${sandbox.writeCount()}）`)
  check(sandbox.read('P/Memory/业务笔记.md').includes('新增一条业务事实'), '写入确实发生了（否则下面的比对没有意义）')
  for (const rel of guarded) {
    check(sandbox.read(rel) === snapshots[rel], `${rel} 逐字未变`)
  }
  check(sandbox.writeLog().every((item) => item.rel === 'P/Memory/业务笔记.md'), '流水里只有那一次业务写入')
}

// ---------------------------------------------------------------- 场景 6
// 夹具自身的护栏：只服务测试，不能被当成对任意路径可用的写入口。
{
  console.log('\n— 护栏：绝对路径与越界路径一律拒绝')
  const reject = (fn, label) => {
    try {
      fn()
      check(false, `${label} —— 竟然被接受`)
    } catch (error) {
      check(true, `${label} 被拒：${error.message}`)
    }
  }
  reject(() => sandbox.write('C:/Windows/win.ini', 'x'), '绝对路径写入')
  reject(() => sandbox.read('../../outside.md'), '越界相对路径读取')
  reject(() => sandbox.write('../escape.md', 'x'), '越界相对路径写入')
  check(sandbox.root().startsWith(process.env.TEMP ?? ''), '沙盒根在系统临时目录下')
  check(!sandbox.files().some((rel) => rel.includes('..')), '文件清单里没有越界项')
}

// ---------------------------------------------------------------- 场景 7
// 为什么必须用写次数而不是指纹：同内容重写会让指纹不变，若拿指纹当"零写入"的
// 判据，那一次真实写入就会被判成没写。这条用例把这个区别钉死。
{
  console.log('\n— 判据校准：同内容重写时指纹不变，但写次数会涨')
  sandbox.write('P/校准/样本.md', '原始内容\n')
  sandbox.resetLog()

  const fingerprintBefore = sandbox.fingerprint()
  // 故意写回同样的内容：这是**一次真实写入**，指纹却不会变。
  sandbox.write('P/校准/样本.md', '原始内容\n', 'noop-same-content')

  const sameContent = sandbox.fingerprint() === fingerprintBefore
  const wroteOnce = sandbox.writeCount() === 1
  check(sameContent, '同内容重写后指纹确实没变（所以指纹不能当零写入判据）')
  check(wroteOnce, `同内容重写仍记了 1 次写入（实测 ${sandbox.writeCount()}）`)
  check(sameContent && wroteOnce, '两条同时成立：指纹与写次数是两个不同的信号')

  // 真正的零写入：既不写，也不涨计数。
  sandbox.resetLog()
  check(sandbox.writeCount() === 0, `不调用写入时计数为 0（实测 ${sandbox.writeCount()}）`)
}

sandbox.dispose()

console.log(fail.length ? `\n结果：${fail.length} 项失败` : '\n结果：全部通过')
process.exitCode = fail.length ? 1 : 0
