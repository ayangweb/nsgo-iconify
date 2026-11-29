# 生产可用性审计（2026-11-29）

## 结论与适用范围

**固定版本、受支持图标范围内，运行时与生成器已具备有条件的生产使用基础；公开分发链路尚不能判定为无条件就绪。**

本轮从 `33659379ca` 开始检查代码质量、生成架构、异常处理、并发、性能、
文件及网络资源、安全边界、SVG/别名边界、许可证溯源、独立模块安装和三平台验证。
发现的 11 个可独立处理的问题已逐项修复、测试、提交和推送。没有通过扩大
SVG 接受范围、替换许可证、关闭全部校验或仅执行根模块测试来取得通过结果。

本结论针对以下固定组合：

- Iconify 源：`2f52b4c291f69e6a5de6515a6188f1a5f63ff576`。
- NSGo：`github.com/nsgo-dev/nsgo v0.3.4`。
- 最低 Go：`1.27.4`，与根模块、示例、259 个生成模块及生成器模板一致。
- 分发范围：259 个独立模块、552,192 个 accessor，含 182 个完整包和 77 个明确标注的兼容子集。
- 安装及原生截图证据对应实现提交 `cbbbc6d2cb620cadece46c73686a0c8a97884b00`；
  后续 `07fe2aa507` 只升级工作流 Actions，未改变生成器、图标包或运行时依赖。

默认 `proxy.golang.org` / `sum.golang.org` 安装在三次有限重试后仍失败，
服务返回的错误指向校验服务器连接 GitHub 失败。公开 Git 源安装全部通过，
但该补充验证使用了项目范围的 checksum 豁免，不能替代默认服务验证。
因此，已经取得并锁定依赖的应用可在自身验收后采用本固定版本；要求新环境
经默认公共服务直接完成安装的发布流程，仍有一个未通过的外部门禁。

## 已修复问题

以下提交均已单独推送。优先级表示发现时对本项目的影响，不代表已证实的远程攻击路径。

| 优先级 | 问题及实际影响 | 修复与验证 | 提交 |
| --- | --- | --- | --- |
| 高 | 已有输出中的符号链接可能被写入流程跟随；同名手写文件可能被覆盖。 | 写入及清理前检查输出归属、文件类型、manifest 和链接；拒绝冲突，保留无关文件与链接。新增真实文件系统回归，验证外部文件不变、旧包保留及正常重生成。 | `5391618011` |
| 高 | 不可信集合名称含换行时可逃逸生成代码注释，注入声明甚至初始化代码。 | 将元数据规范为单行注释；回归验证恶意换行不能变成 Go 声明。 | `796ebc46b0` |
| 中 | 逐图标重复编译正则，放大全量生成成本。 | 复用名称、commit 和 SVG definitions 正则；标识符基准分配 72→6 次/op，变换基准 51→13 次/op，生成检查及全量测试通过。 | `833a4866a4` |
| 高 | 深别名链递归解析及嵌套错误展开会造成过量栈/内存消耗。 | 改为迭代解析及有界错误；覆盖 2,000 层链、环、缺失父级、有效分支恢复和覆盖属性。 | `25ddb87704` |
| 高 | SVG body 可提前关闭包装根节点；多个根或根外文本未被完整拒绝。 | 要求且仅允许一个完整 SVG 根，拒绝根逃逸、额外根、根外内容和不完整 XML；现有合法集合完整复核。 | `97878bc2c0` |
| 中 | 验证脚本面对空包目录或错误 prefix 时可能执行零项仍成功。 | 空集合、未知或路径形式的选择立即失败；Python 回归扩至 14 项。 | `2d048a8b11` |
| 中 | 显式选择的子集归因将所有未选图标称为不兼容，产生不实分发声明。 | 区分选择范围与兼容性结论；经生成器重生成 77 个子集 attribution，仅更新对应说明。 | `4fb156bf64` |
| 中 | 官方目录合法条目可不提供许可证 URL；空/不完整目录还可能产生成功的空审计。 | 保留可选 URL，要求实际生成时取得有效许可；拒绝空或不完整目录，增加目录与许可证回归。 | `0a89c96f5c` |
| 中 | Go 版本基线未包含当前安全补丁，CI 缺少持续静态/漏洞检查。 | 升至 Go 1.27.4，生成器重生成全部模块版本；加入 Staticcheck v0.8.2、govulncheck v1.10.0（含 `-test`），根模块和原生示例均通过。 | `94361c7352` |
| 中 | 对整集合中每个坏别名重新解析相同失败链，仍有二次开销。 | 在不可变 source resolver 内缓存结构性失败，保留调用者相关错误；不缓存可被子级尺寸覆盖修复的错误。缺失父级/环的 2,000 链集合基准分别从约 276/638 MB/op 降至约 1.21/1.20 MB/op。 | `cbbbc6d2cb` |
| 中 | 两个 CI 工作流使用 Node.js 20 Actions，实际执行已出现强制迁移警告。 | 审核官方 Node.js 24 迁移说明，升级 checkout 7.0.1、setup-go/setup-python 7.1.0、upload-artifact 7.0.2，并锁定完整 commit SHA；actionlint 与 14 项脚本回归通过。 | `07fe2aa507` |

Go 工具链安全项参考 [GO-2026-6859](https://vuln.go.dev/ID/GO-2026-6859.json)：
该公告描述 HTTP/1 服务端 `MaxBytesReader` 相关竞争问题，修复版包括 Go 1.27.4。
本库离线图标路径未被证实存在该远程利用路径；升级属于安全基线加固，不能将
扫描命中表述为本库已有可利用远程漏洞。

Actions 升级依据各官方仓库对应版本的 `action.yml`、README 和 release notes：
[checkout](https://github.com/actions/checkout/releases/tag/v7.0.1)、
[setup-go](https://github.com/actions/setup-go/releases/tag/v7.1.0)、
[setup-python](https://github.com/actions/setup-python/releases/tag/v7.1.0)、
[upload-artifact](https://github.com/actions/upload-artifact/releases/tag/v7.0.2)。
四者均声明 Node.js 24；当前使用 GitHub 托管 runner，无旧自托管 runner 迁移要求。
工作流未使用 checkout 新版限制的 `pull_request_target` / `workflow_run` 触发方式。

## 架构、资源与稳定性检查

- **运行时离线及按需使用：**每个 accessor 只引用自己的 SVG 和零值 `sync.Once`
  缓存；不存在引用全包的 eager registry 或运行时网络请求。完整 accessor 表仅进测试。
  初次调用解析，后续共享该 SVG。已使用图标的缓存常驻是明确的设计成本；本次未发现
  无限制增长的应用级 registry、后台轮询或每次调用重复解析。
- **并发：**缓存初次调用由 `sync.Once` 保护，32 路并发回归通过；生成器 race 检查
  和代表性 Lucide 缓存 race 检查通过。这不能外推为任意 NSGo UI 操作可跨线程执行。
- **输出完整性：**先在相邻临时目录准备完整包，格式化及验证通过后替换；错误时
  保留旧目录，替换失败尝试恢复，恢复失败则报告备份位置。单个包是提交单位，
  多集合生成并非全局事务；也未声称具备断电恢复、跨进程写锁或对恶意并发文件系统
  修改的隔离能力。生产维护应一次只运行一个生成器，保留版本控制和备份。
- **网络及内存边界：**源数据请求有 context、两分钟 HTTP 超时、响应体关闭及
  256 MiB 单响应上限；过大或不完整数据失败。该上限是下载限制，不是整个进程的
  峰值 RSS 限制，JSON 解析、全量 SVG 验证和暂存仍会消耗额外内存/磁盘。
- **合法性及异常：**校验输入名称、pin、目录结构、别名环/父级/尺寸、SVG 结构和
  NSGo 不支持特性；对不支持内容明确拒绝而非静默删除。生成器不用于处理无限规模的
  恶意输入；生产更新仍需审查固定上游数据和完整 diff。
- **可复现性及供应链：**固定源 commit、源摘要、许可证快照摘要与模块依赖；
  生成结果可只读复核。模块自身 Apache-2.0 不替代美术资产许可。许可证快照完整性
  与应用的法律适用性是不同结论，具体分发仍需满足各集合条款。
- **功能完整性：**Go accessor、独立模块消费、外部模块 `-out`、可选 TSX SVG assets、
  显式子集、许可证、审计和维护流程都有实现与测试；没有将不支持集合伪装成已完整接入。

## 验证结果与证据

实现提交 `cbbbc6d2cb` 的 [Verify 运行 46241789168](https://github.com/ayangweb/nsgo-iconify/actions/runs/46241789168)
**8/8 作业成功**，包含 Linux/macOS/Windows 测试、示例构建和链接载荷检查、三个
原生截图作业、全量生成/兼容性作业，以及静态分析和漏洞检查。每个平台均运行全部
259 个独立模块的 test/vet，而不是将根目录测试误当成覆盖所有嵌套模块。

| 检查 | 实际结果 / 范围 | 持久证据 |
| --- | --- | --- |
| 根 Go suite / vet / generator race | 全部通过，含 TSX 仅导入资源行为及本轮回归 | 上述 CI 的三平台 `Test and vet` |
| 静态及漏洞检查 | 根模块、原生示例 Staticcheck 与 `govulncheck -test` 均通过 | CI `Static analysis and vulnerability checks`；工作流锁定工具版本 |
| Python 验证脚本 | 14 项通过 | CI `Test verification scripts`，`scripts/test_*.py` |
| 生成模块 | 259/259 test/vet 通过，覆盖全部生成 accessor 解析/缓存测试 | [pack-module-results.json](pack-module-results.json) 与三平台 CI artifact |
| 独立再生成 | 259 包，含 77 显式子集，零失败；最终 alias 缓存修复后 CI 再次通过 | CI `Verify all bundled generated packs` |
| 独立消费模块跨集合验证 | 15 个集合、44,138 个 accessor，生成/check/test/vet 通过 | [collection-compatibility-results.json](collection-compatibility-results.json) |
| 完整固定目录审计 | 281 集合、607,924 条目，558,572 兼容、49,352 拒绝；最终报告与入库 JSON 相同 | [compatibility-audit-results.json](compatibility-audit-results.json) |
| 链接可达性 | 用 0/1/10/100 accessor 时保留 0/1/10/90 个唯一 SVG 载荷；别名可共享载荷 | [tree-shaking-results.json](tree-shaking-results.json)，三平台执行程序及二进制检查 |
| 缓存竞争 | Lucide `TestGeneratedCacheConcurrentFirstUse` 在 `-race` 下通过 | 生成缓存模板及回归；本地 Go 1.27.4 darwin/arm64 |
| 原生渲染 | Linux GTK/Cairo、macOS、Windows 九种样例截图作业成功并已目视检查 | [native-rendering.md](native-rendering.md) 及原始 PNG/JSON |
| 公开 Git 安装 | 全部 259 模块 `go get` 成功，无本地替换；消费程序逐包执行一个 accessor | [installation-results.json](installation-results.json)；确切环境见下节 |
| 默认公共服务安装 | 三次尝试后失败，第一批即失败，不能判定通过 | [installation-default-service-results.json](installation-default-service-results.json) |
| 工作流迁移 | 两个工作流 actionlint 通过，14 项 Python 回归通过；升级后真实工作流见链接 | [Verify 提交检查](https://github.com/ayangweb/nsgo-iconify/actions/workflows/verify.yml)、[已成功的 upstream review 46243837381](https://github.com/ayangweb/nsgo-iconify/actions/runs/46243837381) |

完整目录中 197 个集合全部兼容、78 个部分兼容、6 个整体拒绝。兼容不等于允许
分发；实际上入库 182 个完整包和 77 个子集，其余许可/分发决定见
[license-review.md](license-review.md)。三个原生后端的截图均已保留；本轮 Go
1.27.4 截图与前次 Go 1.27.3 对应 PNG 字节一致，测量 JSON 记录新工具链。
这九种样例没有发现遗漏绘制或错位，不能代替 552,192 个图标的逐像素验收。

## 公开安装与未解决风险

1. **默认服务门禁未通过。**2026-11-29 在 Go 1.27.4、
   `GOPROXY=https://proxy.golang.org,direct`、`GOSUMDB=sum.golang.org`、无 checksum
   豁免条件下重验 `cbbbc6d2cb`，首批 16 模块在三次有限重试后失败。
   具体返回包括 bitcoin-icons 与 brandico 的 checksum 查询 HTTP 404，响应中的
   `git ls-remote` 错误报告无法连接 `github.com:443`。另外以精确 pseudo-version
   查询 Lucide 的新缓存实验也失败，不能用改写版本号宣称解决。现有证据指向外部
   服务获取失败，尚不能承诺该服务恢复时间或所有用户都可默认安装。
2. **补充 Git 安装的限制。**成功结果使用 `GOPROXY=direct`、
   `GONOSUMDB=github.com/ayangweb/nsgo-iconify*`；其他依赖校验保持启用。
   报告未用 `replace`，记录了全部 prefix、真实 module version 和尺寸。
   该运行验证公共 Git 源及包内容可消费，不意味着默认 checksum 服务已成功。
   这不是要求应用长期关闭校验；受控生产构建应使用审核过的版本、内部代理或 vendoring，
   并按自身供应链要求保留来源与校验材料。服务恢复后依照
   [maintenance.md](maintenance.md) 用默认环境重验全部模块。
3. **仓库体积接近限制。**`git archive --format=zip cbbbc6d2cb | wc -c`
   实测 499,860,300 字节，距 524,288,000 字节限制仅余 24,427,700 字节。
   独立模块减小单包下载结果，但首次直接抓取可能仍需下载/切分整个仓库。
   新增集合必须复核下载体积，不能随意恢复重复 SVG assets。
4. **SVG 与平台边界。**不支持条目继续拒绝。解析/编译通过不等于每个后端
   的每个像素一致；业务依赖的关键图标应在实际窗口、缩放、主题和平台上验收。
5. **许可与上游迁移。**固定许可证快照不构成所有商业场景适用的法律意见。
   NSGo v0.4.0 与新 Iconify pin 已列为维护候选，未自动升级，需另行完成 API、
   SVG、许可和全量验证。保留已审查固定版本比无证据追新更可控。
6. **发布范围。**当前验证的是公开提交对应 pseudo-version，未创建版本标签，
   未宣称验证任意未来 release。每个嵌套模块发布版本需自己的 `icons/PREFIX/vX.Y.Z`
   标签及确切版本安装检查；根模块标签不会自动发布所有包。

本轮没有发现仍未修复、可稳定复现的受支持 accessor 崩溃、缓存竞争或生成结果错误。
此表述不是绝对无缺陷保证，也不包含任意并发修改输出目录、全部图标视觉等价或
外部网络服务可用性的承诺。
