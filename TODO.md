# 项目进度与 To Do

> 更新日期：2026-11-29
> 用途：在新会话中快速了解项目目标、已完成内容和后续工作。状态以当前仓库源码、README、生成数据及验证报告为依据；只有已有实现或验证证据的事项才标记完成。

## 项目目标

为 NSGo 提供独立、离线、可按需使用的 Iconify 图标库：通过 Iconify 官方 `icon-sets` 数据生成 Go 图标包，与 NSGo 的 `core.Icon` / `core.SVG` 接口配合；每个图标单独生成源码；保留来源、版本及各图标集自己的许可证；用真实编译产物验证未使用图标是否会被 Go 链接器裁剪。

## 已完成

### 调研与接口

- [x] 以 `go.mod` 锁定的 `github.com/nsgo-dev/nsgo v0.4.0` 为依据，检查 NSGo 的 `core.Icon`、`core.SVG`、SVG 解析能力及图标相关文档。
- [x] 检查 NSGo 已有的 Lucide 图标包及生成器，按其真实使用方式接入；没有另造图标组件或猜测不存在的 API。
- [x] 核实 Iconify 官方 `icon-sets` JSON、图标集合元数据和 Icônes 对 `@iconify/json` 的依赖关系。数据生成不依赖 Icônes 网站运行时。
- [x] 采用按图标集分包、按图标导出函数的 API。当前调用形式为 `core.Icon{SVG: lucide.Search(), Label: "Search"}`；图标函数返回 `*core.SVG`。
- [x] 通过 Go 包名空间区分图标集，允许不同包导出同名图标；没有全量图标的运行时注册表或全局 Map。

### 图标生成与数据

- [x] 实现 `cmd/iconiforge`，支持 `catalog`、`licenses`、`audit`、`generate` 和 `update`，可按图标集或指定图标名称生成，并可批量更新；`licenses -url` 可在目录缺 URL 或仅提供 HTML 页面时，用显式上游文本或规范许可证全文锁定。
- [x] 固定 Iconify 数据源提交版本；为下载的原始图标集 JSON 记录 SHA-256、来源及上游版本信息。
- [x] 记录集合作者、版本、许可证、SPDX 标识、归属信息和上游来源；按图标集保存许可证文本及校验信息，Apache 集合另附完整许可证条款。
- [x] 解析 Iconify 别名和继承属性，处理尺寸、偏移、翻转、旋转及隐藏属性；保留源 SVG 的几何、显式颜色、`currentColor` 和比例信息。
- [x] 在生成前检查 NSGo 不支持或可能静默忽略的 SVG 特性，并调用实际的 `core.ParseSVG` 验证；不通过时报告具体图标，不静默删除或近似改写 SVG 特性。
- [x] 每个图标单独生成 Go 源码和 SVG 资源；每个 accessor 使用自己的零值缓存。测试访问器目录仅用于测试。
- [x] 支持生成文件校验、重复生成校验和按生成清单清理旧文件；单个图标集通过临时目录准备和替换，降低失败时破坏旧包的风险。
- [x] 提高下载上限到 256 MiB 并延长请求超时：Iconify 现有的 Fluent Emoji 源已接近 100 MiB，旧的 64 MiB 上限会让 `audit`/`generate` 在解析前就失败；超出上限仍显式报错而不是截断。
- [x] 当前仓库包含 281 个图标集的元数据目录，以及 **182 个完整图标包和 77 个显式标注的兼容子集包，合计 259 个模块、552,192 个 accessor**（子集包共 145,931 个）；完整清单与许可证见 README 的 Included collections 表与 Compatible subset packs 表。
- [x] 提供 Go 示例和 TSX 静态 SVG 示例，并在 README 及设计说明中记录使用方式、限制和已核实的上游参考。

### 全量兼容性与许可证审计

- [x] 对全部 281 个集合执行全量 SVG 源特性和 NSGo 解析审计，共 607,924 个条目（含别名），报告见 [`docs/compatibility-audit-results.json`](docs/compatibility-audit-results.json)。
- [x] 结果：**197 个集合全部通过**，其中 182 个已作为完整包入库；78 个集合存在被拒绝条目，其中 77 个已按兼容子集入库（其余 1 个因许可来源仍待核实而跳过）；`circle-flags`、`icon-park-twotone`、`line-md`、`streamline-cyber`、`svg-spinners`、`uix-sharp` 六个集合被整体拒绝。
- [x] 15 个全量通过的集合因分发许可决定未入库：`gg` 条款与目录 MIT 冲突；`icomoon-free`、`wordpress`、`dashicons`、`gridicons`、`et`、`gala` 按 GPL 分发政策排除；`cbi`、`ps` 限非商业用途；`wpf` 实际为 Good Boy License；`marketeq`、`foundation`、`raphael`、`weui`、`il` 的具体图标资产许可证据不足。逐项来源见 `docs/license-review.md`。
- [x] 全量审计已核验全部 259 个入库模块的许可证快照；CC BY 系列在目录只给 HTML 页面时锁定规范纯文本 legal code，OFL 1.1 与 Apache-2.0 使用官方纯文本，GitHub 分支无法通过 API 解析时改用 `git ls-remote` 取得提交号后以不可变 raw URL 锁定。

### 按需编译与验证

- [x] 用 Go 链接器实际构建并执行使用 0、1、10、100 个图标的程序；检查最终二进制中每个唯一 SVG 字符串的存在与否。报告见 [`docs/tree-shaking-results.json`](docs/tree-shaking-results.json)。
- [x] 已验证记录环境（Go 1.27.4、macOS arm64）下，0、1、10 个图标构建分别保留 0、1、10 个唯一 SVG 数据；100 个 accessor 对应 90 个唯一 SVG 数据。其余未使用的唯一 SVG 数据未出现在对应程序中。
- [x] 记录二进制大小及其边界：0、1、10 个图标均为 3,693,522 字节；100 个图标为 3,759,570 字节。小数量时文件尺寸相同不代表 SVG 数据未裁剪，报告同时检查了 payload。
- [x] 用独立模块验证 Ant Design Icons、Bootstrap Icons、Charm、Feather、Heroicons、Tabler、MDI、Octicons、Phosphor、Prime Icons、Remix Icon、Simple Icons 的完整包及 Logos、Noto、Flag 的指定样例；报告见 [`docs/collection-compatibility-results.json`](docs/collection-compatibility-results.json)。
- [x] 对全部 259 个入库模块重新执行 `go test ./...` 与 `go vet ./...`，全部通过，最新完整记录见 `docs/pack-module-results.json`；CI 生成器 `-check` 也覆盖全部 259 个包。
- [x] 提供生成一致性、TSX 只打包导入 SVG 的测试，以及 Linux / macOS / Windows GitHub Actions 验证工作流。
- [x] 验证 TSX 可导入本地生成的独立 `.svg` 文件，并由 NSGo `Image` 使用；`TestTSXBundlesOnlyImportedSVGAssets` 覆盖未使用资源的省略行为。

## 后续模块完成记录

### 兼容子集

- [x] 78 个部分兼容集合中，77 个已按 `audit -set PREFIX -list-compatible` 的兼容名单生成子集包并入库；每个包在 `upstream.json` 记录 `generation_scope=subset` 与源条目数，`ATTRIBUTION.md` 明确声明是子集，README 的 Compatible subset packs 表列出范围。被拒条目和原因保留在审计报告，未做丢弃后冒充完整包。
- [x] `flat-color-icons` 的上游 `LICENSE.md` 明确允许 MIT 或 Good Boy License；按 Icons8 固定提交锁定完整双许可证文本，并以 MIT 许可生成 324 个通过兼容审计的图标。
- [x] IconOven 官方 `@iconoven/svg@1.0.1` 包的 18,236 个 SVG 文件与固定 Iconify 集合条目数相同；其版本化 `LICENSE` 明确许可 Stroke 图标为 MIT，已锁定许可文本并生成通过兼容审计的子集。
- [x] Teenyicons 的官方 `teenyicons@0.4.1` 发布包保留完整 MIT 文本及原作者版权；锁定版本化许可证并生成 1,198 个兼容 accessor（排除 2 个不支持图标）。
- [x] Struq 的官方 `@struq/icons@1.2.1` 发布包包含对应的 347 个名称和 MIT 全文；锁定版本化文本并生成 207 个兼容 accessor，140 个不支持条目仍不分发。
- [x] 复核 `unjs`：官方设计网站为 CC BY-NC-SA 4.0，部分标志源于 Noto，未建立目录 Apache-2.0 与具体美术资产的许可对应关系；决定暂不分发。证据见 `docs/license-review.md`。

### 许可证

- [x] 完成 15 个全量通过但未入库集合的分发复核：保留 GPL、非商业、条款冲突和具体资产许可文本不足的排除决定；纠正 WPF 的目录 MIT 与实际 Good Boy License 冲突，未把 Raphaël 代码许可当成图标许可。逐项证据及重审条件见 `docs/license-review.md`。
- [x] 确定月度维护节奏：新增只读的 `Review upstream updates` GitHub Actions（每月 1 日 03:00 UTC，可手动执行）及 `scripts/check-upstream.py`，比较 Iconify 上游元数据与 NSGo 版本，不自动修改 pin 或许可证。首份比较见 `docs/upstream-status.json`。
- [x] 在 `docs/maintenance.md` 固化每次更新时的 pin、API 增删、许可证、完整生成 diff、全部模块检查、Tree Shaking、完整审计、公开安装和多模块发布标签流程；CI 已改为 `audit -all`，不再只审计 20 个集合。

### 原生渲染与发布

- [x] 新增 `examples/go/cmd/rendercheck`，在真实 NSGo macOS 后端捕获并目视检查九个样例，覆盖单色、父级 `currentColor`、多色、渐变、裁剪与偏移 viewBox、透明度、非正方形及受控别名变换；PNG/JSON 证据见 `docs/native-rendering.md`。CI 新增 Linux、macOS、Windows 原生截图作业。
- [x] 复核修复布局后的 Linux GTK/Cairo、macOS、Windows 原生截图；九个样例及完整卡片均可见，已记录字体、抗锯齿与可用窗口高度差异。原始 PNG/JSON 和确切 CI 提交见 `docs/native-rendering.md`；结论不扩展为全部图标的像素一致性。
- [x] 删除每个包里重复存放的 `svg/` 资源（182 个包共约 1.6 GiB），`git archive` 从 590,082,669 字节降到 338,279,675 字节，通过 Go 的仓库下载上限。
- [x] 生成器新增 `-svg-assets`：默认只写 `.go`（accessor 里的 SVG 字面量是唯一真源），需要给 TSX 打包时才额外产出独立 `.svg`；`generate -check` 会把残留的 `svg/*.svg` 报为 stale，182 个包的 `icons_gen_test.go` 改为「有资源时顺便比对尺寸」。
- [x] 每个 `icons/<prefix>` 现在是独立 Go 模块（自带 `go.mod`，require NSGo），`go get .../icons/<prefix>@<rev>` 只切该包，`module source tree too large` 已解决；182 个模块在 `8c6a8aa874` 上全部公开 `go get` 成功并逐个跑通一个 accessor（17m42）。
- [x] 生成器只在输出目录是本仓库 `icons` 树时才写 `go.mod`；`-out` 到其他模块仍产出普通 package，原有嵌入用法不受影响。
- [x] 测试与 CI 改为按模块执行：`scripts/verify-packs.py`（全部 259 个模块并行 `go test`/`go vet`，报告 `docs/pack-module-results.json`）、`examples/go` 独立模块、tree-shaking 改为消费模块 + `replace`，CI 增加对应步骤。
- [x] 归档体积复核：259 个包时 `git archive --format=zip cbbbc6d2cb | wc -c` 为 499,860,300 字节（上限 524,288,000）；每个包是独立模块，子集包增长不会计入根模块 zip。余量约 24.43 MB，后续新增集合继续复核。
- [x] [`docs/installation-results.json`](docs/installation-results.json) 已在公开提交 `cbbbc6d2cb` 上重新覆盖全部 259 个独立模块，包含 77 个子集包；在独立消费模块中逐包 `go get` 并编译运行一个 accessor，未使用本地替换。本次仍使用 `GOPROXY=direct`、仅本项目匹配的 `GONOSUMDB`；第三方依赖仍校验，报告记录实际环境，不宣称默认代理/校验服务已通过。
- [x] 安装脚本为临时网络故障增加有限重试；未知版本与校验不匹配立即失败，12 项脚本回归测试通过。根模块 `go test ./...`、`go vet ./...` 与生成器 race 测试通过。提交 `f50d0a875a` 的七个 CI 作业全部通过，覆盖三平台模块测试、示例编译、Tree Shaking、原生渲染以及完整生成与审计。
- [x] 收尾复核：提交 `1fe4e96783` 的七个 CI 作业全部通过（[运行记录](https://github.com/ayangweb/nsgo-iconify/actions/runs/46231072811)），12 项脚本回归再次通过；安装报告中的 259 个 prefix 与入库清单一致。2026-11-29 默认服务重验 `f50d0a875a` 时，Go 在安装嵌套模块过程中查询根模块 pseudo-version，`sum.golang.org` 返回 404；保留该外部服务限制，未扩大 checksum 豁免范围。两个验证提交间的图标包、示例和生成器内容一致。

### 生产可用性审计（NSGo v0.3.4 历史记录）

- [x] 完成代码、架构、异常、并发、资源、安全、性能与边界检查，11 个独立修复均逐项测试、提交、推送；确切提交与验证见 [历史生产审计](https://github.com/ayangweb/nsgo-iconify/blob/3268630913c9b5c1a9dc82f60568bed98787f657/docs/production-readiness.md)。
- [x] Go 最低版本统一为 1.27.4；根模块、示例的 Staticcheck 与含测试代码的 govulncheck 通过，加入持续 CI 门禁；两个工作流 Actions 升级到 Node.js 24 并锁定完整 SHA。
- [x] `cbbbc6d2cb` 的八个 CI 作业全部通过（[运行记录](https://github.com/ayangweb/nsgo-iconify/actions/runs/46241789168)）；本地 259 模块 test/vet、全部生成检查、完整目录审计、独立集合检查、Tree Shaking、代表性缓存 race、14 项 Python 回归通过。
- [x] 三平台原生截图证据更新为 Go 1.27.4；全部 259 模块已从公开 Git 安装并逐包调用一个 accessor，报告固定到 `cbbbc6d2cb`。
- [x] 同一 revision 默认服务重验三次仍失败：checksum 服务返回 404，响应报告连接 GitHub 失败。原始环境及失败范围单列于 [`docs/installation-default-service-results.json`](docs/installation-default-service-results.json)，不将 direct/项目范围 checksum 豁免结果算作默认服务通过。
- [x] 结论：固定依赖与受支持图标范围具备有条件生产基础；默认公共分发链路尚不能无条件判定就绪。无已知尚可本地修复的可复现运行时故障；保留外部服务、SVG/平台视觉、许可、归档余量与未来发布边界。

### 生产可用性复核（NSGo v0.4.0，当前）

- [x] 根模块、生成器模板、示例和全部 259 个图标模块统一到 NSGo v0.4.0；固定 Iconify pin 与现有 SVG/API 不变。
- [x] 完成六项独立修复并逐项测试、提交和推送：只读生成检查拒绝符号链接；验证 manifest 绑定实际目录；CSS 属性名按大小写无关校验；禁止 HTTPS 下载降级；拒绝渲染器忽略的 paint/转义语法；构建路径含空格可用。
- [x] 最终代码 `2e63017906` 的八个 CI 作业全部通过（[运行记录](https://github.com/ayangweb/nsgo-iconify/actions/runs/46250235852)），覆盖三个平台的全部 259 模块 test/vet、完整再生成、281 集合审计、独立集合、链接裁剪、原生渲染及静态/漏洞检查；16 项 Python 回归通过。
- [x] 下载并核对最终代码 CI artifacts；三平台原生样例逐张目视复核，JSON 标注 NSGo v0.4.0；完整固定目录结果与已有报告一致。
- [x] 全部 259 模块公开 Git 安装与逐包 accessor 调用通过，使用 direct/项目范围 checksum 豁免，确切资格保留在报告；默认服务在前四批 `go get` 后仍因 fontelico checksum 查询失败，未完成全量消费验证。
- [x] 当前结论：固定依赖、受支持图标、受控构建条件下有条件达到生产使用标准；默认公共分发链路尚未全量通过。完整问题、提交、证据和剩余边界见 [`docs/production-readiness.md`](docs/production-readiness.md)。

## 条件性后续维护

当前交付范围固定为 Iconify `2f52b4c291f69e6a5de6515a6188f1a5f63ff576` 与 NSGo v0.4.0。以下事项由上游支持或后续版本迁移触发，不属于当前固定版本尚未完成的实现：

- 78 个部分兼容集合及六个整体拒绝集合仍有不受支持的 SVG。待 NSGo 支持相应特性（蒙版、滤镜、未处理的 stroke 属性等）后重新审计，再决定升级子集或新增完整包。
- NSGo v0.4.0 已完成依赖迁移和后续审计；Iconify 新源仍为候选，采用时需要单独核对 SVG 文档、解析器、许可证及 API diff，重新执行全量验证和原生样例检查，不自动修改当前 pin。
- 仅在获得新的具体资产许可证据或明确改变分发政策时，重审 `docs/license-review.md` 中的排除决定。
- Go 公开代理/校验服务能完成对应版本查询后，按默认环境重跑全部模块安装验证；2026-11-29 对 `f26717b91c` 的第五批安装在三次有限尝试后仍因 fontelico checksum 查询返回 404 而失败。全部 259 模块公开 Git 源安装通过，但不替代默认服务可用性证据。

## 后续会话的建议顺序

1. 先查看 `git status`、当前分支和最近提交，确认工作区状态及本 To Do 是否已有更新。
2. 新加入集合时按顺序执行：`audit -set` 判断是否全量通过（部分兼容则 `-list-compatible` 取名单）→ `licenses` 锁定许可证文本（必要时用 `-url`）→ `generate -set`（子集传 `-icons`）→ 该包的 `go test`/`go vet` → 同步 `examples/go`（import、showcase、require/replace）→ 更新 README 的 Included collections / Compatible subset packs 表与审计报告 → 提交推送。
3. 改动生成逻辑或每图标布局后，运行 `go test ./...`、`go vet ./...`、`python3 scripts/verify-treeshaking.py`；改动跨集合生成规则时再加 `python3 scripts/verify-collections.py`。
4. 对 Native 渲染差异和发布版本流程单独补证据，不要把“能解析 / 能编译”表述成“所有平台视觉一致”或“所有图标集均已接入”。

## 重要技术边界

- Go 侧按 accessor 函数和其 SVG 字面量验证了链接器可达性裁剪；这不是 JavaScript bundler 意义上的模块 Tree Shaking，也不能保证所有构建环境的二进制大小按图标数线性变化。
- TSX 侧使用单独导入的 SVG `ImageAsset`，不是 Go accessor 的 TSX 调用形式，也不具备 `core.Icon` 对 `currentColor` 的相同继承语义。
- `core.ParseSVG` 成功及自动化构建通过，不代表 NSGo 所有平台后端都能逐像素复现所有 SVG；兼容性审计和可分发许可证检查是两件独立的事。
- 图标数据遵循各自上游许可证；仓库自身许可证不会覆盖或替代图标集许可证。
