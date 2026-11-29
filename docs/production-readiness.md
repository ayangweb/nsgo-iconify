# 生产可用性审计（2026-11-29，NSGo v0.4.0）

## 结论

**固定依赖、受支持图标和受控构建条件下，运行时与生成器达到有条件的生产使用标准；默认公共分发链路仍有未通过的外部门禁，不能评为无条件就绪。**

本轮以干净且与远端同步的 `586af15cf1` 为起点，重新检查 NSGo v0.4.0
迁移后的代码、架构、功能、异常、稳定性、性能、安全、资源和边界处理。
发现并修复六个独立问题，每项均验证后单独提交、推送到 `main`。
最终代码基准为 `2e630179061eaadff342c9e5a40ab7cd751647f4`。
未修改任何生成 accessor、SVG 载荷、许可证、源 pin 或公共 API。

适用范围：

- Go `1.27.4`，NSGo `v0.4.0`；根模块、生成器模板、示例与全部图标模块一致。
- Iconify 固定源 `2f52b4c291f69e6a5de6515a6188f1a5f63ff576`。
- 259 个独立图标模块：182 个完整包、77 个显式子集，共 552,192 个 accessor。
- Linux、macOS、Windows 的自动检查，以及每个平台九种原生渲染样例。

没有发现仍未修复、可稳定复现的受支持 accessor 崩溃、缓存竞争或生成结果错误。
这不是对所有 SVG、所有后端像素或未来依赖版本的无缺陷保证。
此前 NSGo v0.3.4 的 11 项修复和验证保留在
[历史审计快照](https://github.com/ayangweb/nsgo-iconify/blob/3268630913c9b5c1a9dc82f60568bed98787f657/docs/production-readiness.md)。

## 本轮修复及逐项验证

| 优先级 | 问题与影响 | 修复及验证 | 已推送提交 |
| --- | --- | --- | --- |
| 中 | `generate -check` 只比较内容，可把指向外部文件或整个包目录的符号链接误判为可复现输出，且与写入路径的拒绝策略不一致。 | 只读检查复用文件类型、归属和 manifest 检查；增加六种真实文件系统回归，覆盖 accessor、缓存、manifest、许可证、SVG 目录及包目录；验证链接目标不变，正常重生成仍通过。 | `f60a2e88cc` |
| 中 | 验证脚本相信 manifest 的 prefix；错配时可能重复检查/安装另一个有效包，遗漏实际目录而成功退出。 | 再生成和公开安装验证都要求 manifest prefix 与包目录一致；增加两个错配回归，错误包不能重定向覆盖范围，合法包仍会被检查。16 项 Python 回归全部通过。 | `dd9254efd3` |
| 中 | CSS 属性名检查区分大小写，而 NSGo 会转为小写；`FILTER`、`MaSk`、`FiLl:var(...)` 等可绕过不支持特性检查，产生不完整绘制。 | 只规范用于校验的 CSS 属性名，保留实际 SVG 字节；覆盖 style 属性、样式表、外部引用及合法混合大小写声明。根 suite、vet、race 与独立集合检查通过。 | `f26717b91c` |
| 中 | HTTPS 来源可被默认 HTTP 客户端跟随重定向降级到 HTTP，削弱下载来源的传输完整性。 | 来源及每次重定向都必须保持 HTTPS；保留十次跳转、两分钟请求超时和 256 MiB 响应上限。回归验证正常 HTTPS 跳转、不发出 HTTP 请求、拒绝 HTTP 起点及跳转环。 | `538441c298` |
| 中 | 大写 `URL(...)`、部分 paint 关键字拼写及 CSS 转义会通过源检查，却被 NSGo 静默忽略。 | 对这些未实现语法明确报错，不改写或近似替换 SVG。新增回归；重审全部 281 个集合、607,924 个条目，报告与固定目录既有结果完全一致；现有包不需删改。 | `207a675637` |
| 低 | `make example-build` 未引用包含工作目录的输出路径，项目位于含空格目录时构建失败。 | 对输出路径加引号；在含空格的真实临时工作目录中复现失败，再成功生成 20,772,210 字节的示例可执行文件。 | `2e63017906` |

检查同时覆盖 SVG 源特性与实际解析，并保留原始载荷、资产许可证及第三方依赖校验。
公开安装的 checksum 资格在下文单列。

## 全面检查结果

| 方面 | 检查结果与边界 |
| --- | --- |
| 代码质量 | 根模块及示例的 test/vet、Staticcheck、含测试代码的 govulncheck 通过；依赖缓存 `go mod verify` 通过。根模块测试之外，另逐个运行全部嵌套图标模块检查。 |
| 架构 | 每个 accessor 只引用自己的 SVG 和零值 `sync.Once` 缓存；完整目录只进入测试，没有把全包挂入运行时 registry。Go API 直接返回 NSGo 的 `*core.SVG`，外部 `-out` 仍可生成普通 package。 |
| 功能完整性 | Go accessor、独立模块消费、显式子集、可选 TSX SVG assets、许可证锁、来源审计及维护流程都有实现和验证；Go showcase 的 259 个 import 与入库模块完全对应。 |
| 异常处理 | 无效参数、空目录、未知 prefix、重名、别名环/缺失父级、错误 SVG、损坏许可锁与下载错误明确失败。单个输出包通过相邻临时目录准备和替换，验证失败保留旧包及无关文件。 |
| 稳定性与并发 | 生成器 race 检查及 Lucide 冷缓存 32 路并发首次调用回归通过；三个原生后端截图作业通过。这不意味着任意 NSGo UI 操作可跨线程调用。 |
| 性能 | 没有新发现的受支持运行时性能瓶颈；缓存避免重复解析。名称处理、变换及深坏别名集合基准保持有界；链接载荷实验确认未使用图标的唯一 SVG 不进入程序。 |
| 安全与供应链 | 固定数据源、依赖、原始数据摘要与许可快照；核对输出归属/链接，维持元数据注释防逃逸和 SVG 根完整性检查；修复 HTTPS 降级及校验绕过。扫描通过仅代表本次工具、平台和范围内未报告可达漏洞。 |
| 资源管理 | 下载有 body 关闭、超时、跳转及大小边界；临时输出有清理和失败恢复路径。已用图标的缓存常驻是有界设计成本；本库没有后台轮询、运行时网络或无界全局注册。256 MiB 是单响应上限，不是总 RSS 承诺。 |
| 边界场景 | 覆盖默认/显式零尺寸、偏移与非正方形、翻转与负旋转、隐藏覆盖、名称冲突、2,000 层别名链及环、坏 XML/多根、CSS、局部/外部引用、子集范围、符号链接和用户文件冲突。 |

目录/许可更新及多个包的生成不是全局事务，也不提供跨进程输出锁或断电恢复保证。
维护时一次运行一个生成器，审查 diff 并保留版本控制和备份；本工具不是用于处理
任意无限规模恶意输入的网络服务。

## 验证证据

[最终代码 Verify 运行 46250235852](https://github.com/ayangweb/nsgo-iconify/actions/runs/46250235852)
固定到 `2e63017906`。**8/8 作业全部成功**，包含三平台模块测试/构建/链接检查、三个原生渲染作业、完整生成与兼容性审计、静态及漏洞检查。已下载并核对原始 artifacts：三个平台各 259 模块 test/vet 全通过，完整目录 JSON 与入库报告一致，三套原生 PNG/JSON 与本次保留文件逐字节一致。

| 验证 | 本次实际结果 | 持久证据 |
| --- | --- | --- |
| 根 suite、vet、生成器 race | 通过，含 TSX 仅打包导入资源、输出安全、CSS 与 HTTP 新回归 | 最终代码 CI；`cmd/iconiforge/*_test.go`、`tsx_test.go` |
| 静态/漏洞检查 | 根模块和原生示例的 Staticcheck、`govulncheck -test` 均通过；`go mod verify` 通过 | CI `Static analysis and vulnerability checks` |
| 验证脚本 | 16 项通过 | `scripts/test_verification.py`；三平台 CI |
| 全部生成模块 | 本地 259/259 test/vet 通过；三平台结果见最终代码 CI | [pack-module-results.json](pack-module-results.json) 与 CI artifacts |
| 全部再生成 | 259 包，含 77 个子集，全部 `-check` 通过；原始 SVG/API 未改动 | 本地最终生成器及 CI `Verify all bundled generated packs` |
| 独立消费模块 | 15 个集合、44,138 个 accessor 的 generate/check/test/vet 通过 | [collection-compatibility-results.json](collection-compatibility-results.json) |
| 完整固定目录 | 281 集合、607,924 条目；558,572 兼容，49,352 拒绝；与已有 v0.4.0 报告相同 | [compatibility-audit-results.json](compatibility-audit-results.json)；最终代码 CI |
| 链接载荷 | 0/1/10/100 个 accessor 分别保留 0/1/10/90 个唯一 SVG；未使用的唯一载荷均缺席 | [tree-shaking-results.json](tree-shaking-results.json)，三个平台重复执行 |
| 缓存竞争 | Lucide `TestGeneratedCacheConcurrentFirstUse` 的独立 `-race` 运行通过 | 生成缓存模板/测试，本地 Go 1.27.4 darwin/arm64 |
| 原生绘制 | 三个平台各九种样例成功捕获，已逐张目视复核；PNG 与已审查的 v0.3.4 基线相同，JSON 记录 v0.4.0 | [native-rendering.md](native-rendering.md) 及原始 PNG/JSON |
| 公开 Git 消费 | 全部 259 模块安装成功，独立程序逐包执行一个 accessor，无本地 replace；有下述 checksum 资格限制 | [installation-results.json](installation-results.json) |
| 默认公共服务 | 三次批次尝试失败；取得全部 Git 包后，对 fontelico 的全新独立默认环境复测仍失败 | [installation-default-service-results.json](installation-default-service-results.json) |

链接实验在本地 Go 1.27.4 / darwin arm64 测得：0、1、10 个 accessor 的
程序均为 3,492,338 字节，100 个为 3,558,386 字节。小数量时相同文件尺寸
不表示载荷没有裁剪，检查同时扫描全部唯一 SVG 字符串并运行每个程序。

完整目录仍有 197 个集合全部兼容、78 个部分兼容、6 个整体拒绝。
兼容性和可分发许可是不同门槛；未入库集合的决定见
[license-review.md](license-review.md)。月度只读比较已更新 NSGo pin 为 v0.4.0；
Iconify 新源及其 4 个新增、10 个元数据变更集合仍只是维护候选，没有自动采用。

## 安装资格、剩余风险与生产条件

1. **默认公共服务尚未全量通过。**`f26717b91c` 在
   `GOPROXY=https://proxy.golang.org,direct`、`GOSUMDB=sum.golang.org`、
   无 checksum 豁免的环境中，前四批共 64 个模块的 `go get` 成功。
   第五批（65–80）因 fontelico checksum 查询 HTTP 404，在三次有限尝试后失败；
   服务响应报告其 `git ls-remote` 无法连接 `github.com:443`。
   全量消费程序未执行，不能把前 64 个下载步骤算作完整功能验证。
   补充 Git 安装后，对 fontelico 的全新默认环境复查仍得到相同错误。
   Lucide 单包默认环境成功只证明该单包/提交，不外推为全部模块通过。
2. **补充 Git 安装已通过但有资格限制。**全部 259 模块在公开提交
   `f26717b91c8f5598849b41cb28871b5502a8063c` 上通过安装和逐包 accessor 调用。
   环境为 `GOPROXY=direct`、`GONOSUMDB=github.com/ayangweb/nsgo-iconify*`，
   其他依赖仍启用 checksum 校验；没有本地替换。已比较 Git 对象：该提交的
   `icons`、`examples/go`、`data`、根 `go.mod`/`go.sum` 与最终代码提交完全相同，
   后续变更只涉及生成器校验、测试、验证脚本和构建 helper。
   此证据不能替代默认服务门禁，也不是建议长期关闭校验；生产构建应固定审核版本，
   按自身供应链要求保留来源、校验材料及可重复取得的依赖。
3. **仓库下载体积接近上限。**`git archive --format=zip 2e63017906 | wc -c`
   为 **499,926,417 字节**，距 524,288,000 字节上限余 **24,361,583 字节**。
   单个包是独立模块，但首次来源抓取仍可能下载/切分仓库归档。
   后续新增包必须复核体积，不能无检查地恢复重复 SVG assets。
4. **SVG 与视觉验收仍有范围。**不支持条目继续拒绝；九个原生样例不足以证明
   552,192 个图标逐像素等价。生产应用应验收实际依赖的关键图标、平台、缩放和主题，
   并注意字体、抗锯齿、透明组重叠等已记录的后端边界。
5. **许可和未来版本。**每个包保留自己的资产条款及归属；使用方仍需满足对应分发
   要求。当前验证不包含未来 NSGo/Iconify 版本或任意上游许可变更；更新按
   [maintenance.md](maintenance.md) 重新完整审查。
6. **发布方式。**验证的是公开提交的 pseudo-version，没有新增 release tag。
   正式语义版本发布时，每个嵌套模块仍需自己的 `icons/PREFIX/vX.Y.Z` 标签，
   并对确切标签重做公开安装验证；根模块标签不自动发布全部图标包。

**最终评估：**受支持的离线图标路径和固定版本生成流程具备生产采用基础，本轮可在
项目内复现的问题均已处理。若要求全新环境必须经默认公共代理与 checksum 服务
无例外安装全部包，则当前仍未达到该发布标准。默认服务恢复后，需在固定版本、
无豁免条件下完成全量重验，才能关闭此门禁。

## 后续复查（2026-11-29，`cfcd399426`）

复查公开安装核验器时发现：Go module 代理若没有返回 `Origin.Hash`，旧检查会接受任意
非空解析版本，无法仅凭该字段证明版本确实对应请求提交。现在核验伪版本后缀与完整
Git revision 的前 12 位一致，再安装精确版本；新增回归覆盖错误提交后缀，且继续验证
无替换、模块覆盖完整以及安装后版本一致。修改在
[`cfcd399426`](https://github.com/ayangweb/nsgo-iconify/commit/cfcd399426a1ec9b077523659cb012de7a91cd73)
单独提交并推送，25 项验证脚本回归、本地单包公开安装与推送后的
[8/8 CI 作业](https://github.com/ayangweb/nsgo-iconify/actions/runs/46270354911)
通过。CI 包含 Linux/macOS/Windows 模块测试、生成检查、兼容性审计、原生样例及静态/漏洞扫描。

默认公共服务的最新复验仍未通过：`fontelico` 单包安装成功，但全量复验在首批
16 个模块失败。三次尝试均由 checksum 服务返回 HTTP 404，错误响应指出其后端无法连接
`github.com:443`；未执行全量消费者构建和 accessor 调用。详情见
[默认服务复验记录](installation-default-service-results.json)。因此本次修复提高了核验
准确性，但没有关闭全量默认代理/checksum 服务这一外部发布门槛。
