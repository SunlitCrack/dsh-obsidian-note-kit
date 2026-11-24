# 本地适配层 · 运行环境能力：写入通道与限制

> 本文件记录当前 agent 能做什么，**不写死任何一套 MCP 的工具名**。四份笔记 skill 的这份 harness.md 内容相同；环境事实与落点规则见各自 `local-adaptation.md`。
> 工具名按本机 `tools/list` 实测填，不要照抄别处的清单：Obsidian 的 MCP 实现有多套，名字互不相同。

## 1. 写入通道

| 运行环境 | 检索与读取 | 写 / 改笔记库 | 索引刷新 | 远端命令 |
|---|---|---|---|---|
| **DSH** | `kb_find` 做项目索引、中文 BM25 和来源过滤；`kb_tree` 做只读目录树与前缀过滤（§1.3，可选能力）；`kb_read` 读取正文与 frontmatter；需要更细的段落读取时用 MCP 的读取工具 | **笔记正文唯一 writer = Obsidian MCP**。能力见 §1.1 的四个槽位；具体工具名查 §1.2 或本机实测 | dsh-kb 的 L0 按需内存渲染，不新写 `INDEX.md`；手维护 `index.md` / `log.md` 仍由体裁 skill 用 MCP 登记 | 本地命令可代跑；集群侧命令默认由使用者执行 |
| **Qoder** | 文件工具或可用的本地检索；无 DSH 时不假定 `kb_*` 存在 | 按当前会话可用 MCP 或文件工具；先读再局部改；批量/移动保留回退记录 | 无 dsh-kb 时由使用者或当前工具刷新 | 不代执行；命令写明环境/节点 |
| **Claude Code / Codex** | 当前可用 MCP / 文件工具 | 同上；优先原生 Obsidian MCP | 视是否连接 dsh-kb；无则由当前工具处理 | 同上 |

### 1.1 需要的四个能力槽位（与实现无关）

先确认本机 MCP 能覆盖下面四项，再挑工具名。缺任一项时按 §3 降级。

| 槽位 | 要能做到 | 判定要点 |
|---|---|---|
| **新建** | 在 vault 相对路径建笔记，父目录自动创建；同名默认不覆盖 | 有「已存在则失败」的语义，别用会静默覆盖的写 |
| **局部改** | 按标题小节 / 块引用 / 行区间 / frontmatter 键精准改，不重写整篇 | 能只改一段而不是整文件覆盖 |
| **移动 / 改名** | 移动或重命名笔记，并同步改写全库指向它的 wikilink | 能自动改链才用；不能就按 §3 手工处理链接 |
| **并发保护** | 写入前拿到该笔记的版本标识，写入时带上；版本不符则拒绝而不是覆盖 | 有 etag / 版本令牌 / 内容哈希之一 |

**误操作恢复**：本机 MCP 若提供写日志与撤销能力（能列出最近写入并回滚），优先用它；没有就依赖 §2 的回退纪律（改前留副本或确认 vault 有版本管理）。**不要为插件另建一套写入日志。**

### 1.2 已知实现的名字对照（仅供查名，务必本机复核）

| 槽位 | seekstone 类实现 | Obsidian Local REST API 类实现 |
|---|---|---|
| 检索 / 读取 | `search`、`query_notes`、`read_note`、`list_notes` | `search_simple`、`search_query`、`vault_read`、`vault_list` |
| 新建 | `create_note` | `vault_write` |
| 追加 / 局部改 | `append_note`、`patch_note`、`replace_in_note`、`patch_frontmatter` | `vault_append`、`vault_patch` |
| 移动 / 改名 | `move_note`、`rename_heading` | `vault_move`（部分版本无改链，见 §3） |
| 删除 | `delete_note` | `vault_delete` |
| 并发保护 | 读 `contentHash`，写入传 `prevHash` | `vault_get_document_map` 取 version，`vault_patch({ ifMatch })` |
| 写日志 / 撤销 | `list_writes`、`undo_write` | 通常没有 |

**这张表只用来「查名」，不是契约。** 两套之外的实现（`obsidian-mcp-remote`、各类社区 server）名字又不同，一律以本机实测为准：

```bash
node scripts/probe-mcp-tools.mjs            # 打印本机 server 的全部工具名与说明
node scripts/probe-mcp-tools.mjs --json     # 机器可读，便于比对
```

脚本按 `mcp.json` 里该 server 的 `transport` 自动分支：`stdio` 起子进程、走行分隔 JSON-RPC；`streamable-http` 走 HTTP POST + SSE 并按 `mcp-session-id` 维持会话（Obsidian 的 Local REST API with MCP 插件属于后者）。

把实测到的名字填回本机副本的 §1.2，或直接记在 `local-adaptation.md`。**通用层与本文件都不该出现某个实现专属的工具名。**

### 1.3 目录树浏览与路径前缀过滤（可选能力，缺了走回退）

"某个深层目录下已经有什么"这个问题，全量检索答不了：分页与截断会漏掉深层目录，只看第一页就判"这里没有同类目录"会造出同义目录。归类要读目录现状，写知识笔记与故障文档时要确认目标目录已有内容与命名风格，都用得上这项能力。

本机（DSH + `dsh-kb`）具备这项能力的形态是 `kb_tree`（只读，不刷新索引、不写任何文件）。**它属于可选能力**：插件版本较旧或没有这个工具时，按本节末尾的回退路径走，结论必须一致。

> 本节的参数与返回形状按 `dsh-kb` 锁定的接口约定记录。**工具是否真在这台机器上可用，以探测结果为准**（见本节末尾），不看版本号、也不看这份文档——装了旧版就没有这个工具，那时走回退，别按本节写的参数硬调。

| 参数 | 语义 |
|---|---|
| `project` | vault 顶级目录名（同 `kb_find` 口径）；`(vault 根目录)` 表示只看根层——**只返回根层笔记，不含目录节点**。两者组合有约束：根层虚拟项目配非空 `pathPrefix` 报 `VALIDATION`（不是"返回全库"）；`pathPrefix` 落在给定 `project` 范围外同样报 `VALIDATION`（不是悄悄忽略 project） |
| `pathPrefix` | vault 相对路径前缀，可指向**任意深度**目录（`<项目>/<二级>/<三级>`）；空/省略 = 不限范围。只拒绝真正越界的前缀（顶层三分区、`<project>/Inbox`、隐藏段、`node_modules`）；`P/对象/Memory`、`P/层级/Inbox`、`P/Memory` 都是合法前缀 |
| `maxDepth` | 相对 `pathPrefix` 的最大递归层数；**省略 = 无上限**，任意深度都支持，没有人为层级上限 |
| `includeEmpty` | 布尔，默认 `false`。`false` 丢弃"子树内没有任何 `.md` 笔记"的目录；`true` 连空目录一起返回 |
| `limit` / `offset` | 分页，默认 `200` / `0`；`limit` 硬上限 `2000`。两者**先取整再判正**：`limit: 0.5` → 取整得 0 → 回落到默认 `200`（不是零行），`limit: 1.9` → 1，`offset: 0.9` → 0。目录特别多时靠翻页，不要靠加大 `limit` 一把捞完 |

`project` 与 `pathPrefix` 都只是**范围收窄**，不改变命中集合的相对顺序。二者都给时，`pathPrefix` 必须是 `project` 本身或它下面的一段；只给 `pathPrefix` 就等于全库按该前缀圈。


返回顶层含 `count`、`total`（范围过滤后的全量节点数）、`returned`（本页条数）、`hasMore`、`nextOffset`（仅 `hasMore` 为真时出现）、`nodes`、`rootExists`、`unreadable?`、`note?`。节点扁平、BFS 顺序，**父目录一定在子节点之前**；目录节点带 `dirs` / `notes`（直接子笔记数）/ `totalNotes`（递归笔记数），笔记节点只带 `path` / `type` / `depth`（**不带 title 或 origin**——树是纯磁盘结构视图，不依赖索引暖冷，同一份库两次调用逐字节一致）。

分页与排序的判读要点：

- 排序是**全序**：`depth` 升序（BFS），同层内目录先于笔记，再按 `path` 码位升序。分页在这个全序上切片，所以**翻完所有页拼起来等于一次全量**。判"没有同类目录"之前必须翻到 `hasMore` 为假，否则看到的是第一页而不是全库。
- `rootExists: false` **只表示 `pathPrefix` 本身在磁盘上不存在**（此时 `count: 0`、`nodes: []`，附一句 `note`），**不是报错**。前缀存在但目录为空时 `rootExists: true` 而 `nodes` 可能为空。这两件事要分开判：前者说明你猜的路径错了，后者说明目录建了但还没内容。**不要引申成"读不到就算不存在"**——读不出来是下面那条 `unreadable`，`rootExists` 仍是 `true`。
- `unreadable` 只在有子目录因权限或 IO 读不出来时出现（元素 `{ path, code }`，该目录节点带 `unreadable: true`）。**扫描途中目录被删除也走这条**，不改变 `rootExists`。看到它就不许把该子树当成空目录：读不出来 ≠ 没有笔记，据此新建分类会造出同义目录。

`kb_find` 另有 `pathPrefix`，但**只在带 `query` 时生效**：它与 `project` / `tag` / `type` / `origin` 同为范围谓词，在候选阶段就生效（不会被窗口截断饿死），hybrid 的目录候选同样受它约束。前缀按**路径段边界**匹配——`P/知识/` 不会命中 `P/知识库篇/x.md`，`P/知识笔记` 命中其下所有深度。无 `query` 时传它会报 `VALIDATION` 并提示改用 `kb_tree`（无 query 的 `kb_find` 是项目清单 / L0 渲染，前缀在那里没有意义）。**省略 `pathPrefix` 时 `kb_find` 输出与旧版本逐字节一致**，行里不新增任何键。

探测这台机器上到底有没有 `kb_tree`，**不能用"多传一个键看是否报错"**：本仓所有工具对未知参数都是静默忽略（只有必需参数缺失才报 `VALIDATION`）。按可靠性选：

1. 看工具表里有没有 `kb_tree`（`tools/list`、本回合可用工具清单、`node scripts/probe-mcp-tools.mjs`）；
2. 调 `kb_tree({ pathPrefix: '..' })`——非法前缀，有实现时返回 `{ ok: false, error: { code: 'VALIDATION' } }`，没有该工具时宿主报"未知工具"，两者可区分。不要用 `kb_tree({})` 探测：也能区分，但会白跑一次全库枚举。

**回退（`kb_tree` 未挂载时）**：用 `kb_find({ project })` 的 L0 `index` markdown 里的路径集合，配合 `kb_find({ query, project })` 行的 `group` 字段推断目录层级；或直接用文件工具逐层列目录、按前缀跑 `find`（归类 skill §4 给了参考命令）。这条路径是 `kb_tree` 出现之前唯一可用的手工方式，**深度信息可能不全**——回退时如果某个深层目录看不出来存不存在，宁可问用户，也不要凭"应该没有"新建。

能力全缺时照样要做目录现状核查，只是精度下降：以实际落盘 + 分类表登记为准，并在归类决定里说明"目录树只看到 N 层"。

**排除规则**（索引与树共用同一套边界）分三条，判的是**路径段位置**，不是名字本身：

| 规则 | 范围 | 例子 |
|---|---|---|
| 隐藏目录与 `node_modules` | **任意层级** | `.obsidian`、`.dsh-trash`、`a/b/node_modules` 都不进索引、不进树 |
| `Cards` / `Memory` / `Repos` / `Inbox` | **仅 vault 顶层** | 根下的 `Memory/` 是 cardian 三分区，不是知识；但 `P/对象/Memory/` 是**你自己的业务目录**，照常进索引与树 |
| 项目直属的 `Inbox` | `<project>/Inbox/`（**恰好一层**） | 这是 `kb_gap` 写缺口清单的地方，不是笔记落点；但 `P/层级/Inbox/` 是业务目录，照常可归类可检索 |

所以**不要把"名字叫 Memory/Inbox"当成排除信号**：`P/对象/Memory`、`P/Memory`、`P/层级/Inbox` 都是合法落点，可以归类也能检索到。匹配按路径段边界——`Inbox2`、`Inbox-old` 不被误伤，文件名就叫 `Inbox.md` 的笔记是正常笔记（文件名不参与目录段判定）。

**`kb_find` 的 `pathPrefix` 与树的前缀参数**遇到真正落在边界外的前缀（顶层 `Memory`、`<project>/Inbox`、含 `node_modules` 或隐藏段）会报 `VALIDATION` 而不是静默返回空集——**这正好可以用来确认"这个目录是否属于知识范围"**。反过来，前缀合法但目录为空时返回的是空结果而不是报错，两者要分清。

**`<project>/Inbox/缺口.md`** 是 `kb_gap` 维护的结构化缺口清单，属于**插件自有状态**：不是待审笔记，也不是知识笔记。它落在项目直属 `Inbox` 里，所以在 `kb_tree` 与 `kb_find` 里**都不可见**，也不计入任何目录节点的 `notes` / `totalNotes`（树不会因为一个项目只有缺口清单就显示成有笔记）。据此：

- **不当作"该项目已有什么笔记"的证据**——它记的是"还不知道什么"，不是知识；
- **不按归类规则给它挪位置**——它是插件按确定性 ID 幂等维护的，挪走等于破坏插件状态；
- **不引用它的内容当事实**——要看缺口，用 `kb_gap` 的 `list`，不要靠读文件猜。

新建目录后不要指望自动索引或缓存立刻反映它：判"新目录是否已可见"不算验收项，以实际落盘 + 分类表登记为准。**目录树读的是磁盘实际路径**，所以新目录在树里出现与否只取决于它是否真的建成了，不取决于有没有人手抄一份索引——这也是不该为"让索引看见"而手抄目录树的原因。

## 2. 共同限制

- 高风险动作只给步骤和回退，不代执行删除数据、重启生产组件或批量变更。
- 笔记归类、体裁、frontmatter、摘要、证据等级、手维护索引和日志由四份 skill 分工负责；dsh-kb 只提供发现、读取、体检、结构化缺口和只读目录树。
- **笔记正文不走 Inbox 待审中转。** 直接写目标目录；新建目录和登记动作按 `obsidian-note-placement` 与体裁适配层执行。
- `origin` 缺失在 dsh-kb 中显示为 `unlabeled`，仍参与默认召回；`web` / `inferred` 默认不进 `kb_find`，引用前核对 frontmatter。MCP 的通用检索工具不按 origin 过滤，知识发现优先使用 `kb_find`。
- **改已有笔记先拿版本标识**（§1.1 第四项），写入时带上。出现版本冲突就重新读、重新生成差异，**绝不覆盖并发修改**。误操作按 §1.1 的恢复能力处理，不要自行建立第二套写日志。
- `kb_gap` 是唯一的 dsh-kb 结构化写入特例：它维护带确定性 ID 的项目 `Inbox/缺口.md`，用于 `add/list/resolve` 幂等缺口记录；它不写知识笔记正文。该文件是插件元数据，不是待审笔记；MCP 的通用检索可能看到它，引用知识前不要把缺口清单当成事实笔记。
- dsh-kb 不开放 `.obsidian`、`.dsh-trash` 等隐藏路径；主题、界面和插件配置不属于知识索引，按文件工具与 Obsidian 配置流程处理。
- **不要手改或依赖磁盘上的 `<项目>/INDEX.md`**：dsh-kb 的 L0 是按需内存渲染，不再维护该文件。要看项目索引，用 `kb_find({ project })`。已有 `INDEX.md` 不迁移、不删除，但它不再随笔记更新。
- 手维护的 `index.md` / `log.md` 仍是笔记工作流的一部分，**必须当场登记**，不能由自动索引替代。注意大小写：大写 `INDEX.md` 是历史派生物，小写 `index.md` 是人维护的登记表。
- 写入配置类文件遵循：① 写盘 → ② 让宿主重载 → ③ 回读确认未被覆盖。运行中的 Obsidian 插件配置不要直接改 `data.json`。
- MCP 服务重载或宿主重启后，sessionful MCP 连接可能返回 `Session not found`；重建连接并确认状态后再继续。该问题属于 MCP 通道，不是 dsh-kb 检索层。

## 3. 通用降级顺序

① dsh-kb `kb_find` / `kb_tree` / `kb_read` 做发现、目录浏览与读取 → ② Obsidian MCP 的「局部改」槽位做笔记写入 → ③ 文件工具直写绝对路径。

降级时保持两条不变：

- **先读后写**，改前留可回退副本（无写日志时这是唯一退路）。
- **移动 / 改名**若 MCP 不自动改链，按 `obsidian-note-placement` 的移动流程手工修全库链接，并记「原路径 → 新路径」清单。

## 4. 能力表怎么用

- `SKILL.md` 只定义归类、证据与体裁；当前通道和限制以本文件为准。
- 换宿主或换 MCP 实现时重写本文件 §1.2，**不要改四份 `SKILL.md`**，也不要把具体工具名写进通用层。
- 无 dsh-kb 或 Obsidian MCP 时，按 §3 降级，并明确哪些索引/撤销能力未接入。
