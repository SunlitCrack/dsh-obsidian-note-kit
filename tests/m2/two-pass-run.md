# 两遍走读记录（由 tests/m2/two-pass.test.mjs 生成）

执行者：本次会话的 agent（不走引擎，动作按其按 §4.1 三问人工判定后写在代码里）。

| 轮次 | 动作 | 判定依据 | 写入次数 | 新增文件 | 指纹变化 |
|---|---|---|---|---|---|
| A-第1遍 | update | 同对象同范围、新事实不可独立成篇 | 2 | 0 | true |
| A-第2遍 | skip | 事实已在、来源已记 | 0 | 0 | false |
| B-第1遍 | link | 事实已在、仅来源缺失 | 1 | 0 | true |
| B-第2遍 | skip | 来源已记 | 0 | 0 | false |
| C-第1遍 | create | 同组件但独立成篇 | 1 | 1 | true |
| C-第2遍 | skip | 内容已在目标路径 | 0 | 0 | false |

## 写入流水（op:路径）

- A-第1遍 → update:P/知识笔记/etcd/raft选举.md、update:P/知识笔记/etcd/raft选举.md
- B-第1遍 → link:P/知识笔记/etcd/raft日志复制.md
- C-第1遍 → create:P/知识笔记/etcd/成员变更.md

## 回读证据

### P/知识笔记/etcd/raft选举.md

- `- 来源：故障复盘/2026-10-01-etcd-选主超时.md`
- `- term 只在日志落盘后才递增`
- `- 来源：故障复盘/2026-11-01-etcd-leader-抖动.md`

### P/知识笔记/etcd/raft日志复制.md

- `- leader 把日志复制到多数派后提交`
- `- 来源：故障复盘/2026-11-02-etcd-写入变慢.md`

### P/知识笔记/etcd/成员变更.md

- `summary: 一次只改一个成员，被 StrictReconfigCheck 拦住时先看成员表状态`
- `- 成员变更一次只改一个节点`
- `## 关联`

零写入的判据是 `writeCount() === 0`；指纹只作旁证，同内容重写会让指纹不变。
