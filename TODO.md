# 项目进度与 To Do

> 更新日期：2026-11-28
> 用途：在新会话中快速了解项目目标、已完成内容和后续工作。状态以当前仓库源码、README、生成数据及验证报告为依据；只有已有实现或验证证据的事项才标记完成。

## 项目目标

为 NSGo 提供独立、离线、可按需使用的 Iconify 图标库：通过 Iconify 官方 `icon-sets` 数据生成 Go 图标包，与 NSGo 的 `core.Icon` / `core.SVG` 接口配合；每个图标单独生成源码；保留来源、版本及各图标集自己的许可证；用真实编译产物验证未使用图标是否会被 Go 链接器裁剪。

## 已完成

### 调研与接口

- [x] 以 `go.mod` 锁定的 `github.com/nsgo-dev/nsgo v0.3.4` 为依据，检查 NSGo 的 `core.Icon`、`core.SVG`、SVG 解析能力及图标相关文档。
- [x] 检查 NSGo 已有的 Lucide 图标包及生成器，按其真实使用方式接入；没有另造图标组件或猜测不存在的 API。
- [x] 核实 Iconify 官方 `icon-sets` JSON、图标集合元数据和 Icônes 对 `@iconify/json` 的依赖关系。数据生成不依赖 Icônes 网站运行时。
- [x] 采用按图标集分包、按图标导出函数的 API。当前调用形式为 `core.Icon{SVG: lucide.Search(), Label: "Search"}`；图标函数返回 `*core.SVG`。
- [x] 通过 Go 包名空间区分图标集，允许不同包导出同名图标；没有全量图标的运行时注册表或全局 Map。

### 图标生成与数据

- [x] 实现 `cmd/iconiforge`，支持 `catalog`、`licenses`、`audit`、`generate` 和 `update`，可按图标集或指定图标名称生成，并可批量更新；`licenses -url` 可在目录仅缺许可证 URL 时锁定显式上游文本。
- [x] 固定 Iconify 数据源提交版本；为下载的原始图标集 JSON 记录 SHA-256、来源及上游版本信息。
- [x] 记录集合作者、版本、许可证、SPDX 标识、归属信息和上游来源；按图标集保存许可证文本及校验信息，Apache 集合另附完整许可证条款。
- [x] 解析 Iconify 别名和继承属性，处理尺寸、偏移、翻转、旋转及隐藏属性；保留源 SVG 的几何、显式颜色、`currentColor` 和比例信息。
- [x] 在生成前检查 NSGo 不支持或可能静默忽略的 SVG 特性，并调用实际的 `core.ParseSVG` 验证；不通过时报告具体图标，不静默删除或近似改写 SVG 特性。
- [x] 每个图标单独生成 Go 源码和 SVG 资源；每个 accessor 使用自己的零值缓存。测试访问器目录仅用于测试。
- [x] 支持生成文件校验、重复生成校验和按生成清单清理旧文件；单个图标集通过临时目录准备和替换，降低失败时破坏旧包的风险。
- [x] 当前仓库包含 281 个图标集的元数据目录，以及 19 个完整生成并检查入库的图标包：Ant Design Icons（1,888）、Bootstrap Icons（2,090）、BoxIcons（2,423）、Carbon（2,808）、Charm（263）、Clarity（1,105）、Codicons（665）、Feather（286）、Font Awesome Solid（2,000）、Heroicons（1,297）、Lucide（2,457）、Material Design Icons（14,001）、Material Symbols（24,701）、Octicons（988）、Phosphor（9,198）、Prime Icons（313）、Remix Icon（3,244）、Simple Icons（3,757）和 Tabler（6,806），共 80,290 个 accessor。
- [x] 提供 Go 示例和 TSX 静态 SVG 示例，并在 README 及设计说明中记录使用方式、限制和已核实的上游参考。

### 按需编译与验证

- [x] 用 Go 链接器实际构建并执行使用 0、1、10、100 个图标的程序；检查最终二进制中每个唯一 SVG 字符串的存在与否。报告见 [`docs/tree-shaking-results.json`](docs/tree-shaking-results.json)。
- [x] 已验证记录环境（Go 1.27.4、macOS arm64）下，0、1、10 个图标构建分别保留 0、1、10 个唯一 SVG 数据；100 个 accessor 对应 90 个唯一 SVG 数据。其余未使用的唯一 SVG 数据未出现在对应程序中。
- [x] 记录二进制大小及其边界：0、1、10 个图标均为 3,693,522 字节；100 个图标为 3,759,570 字节。小数量时文件尺寸相同不代表 SVG 数据未裁剪，报告同时检查了 payload。
- [x] 用独立模块验证 Ant Design Icons、Bootstrap Icons、Charm、Feather、Heroicons、Tabler、MDI、Octicons、Phosphor、Prime Icons、Remix Icon、Simple Icons 的完整包及 Logos、Noto、Flag 的指定样例；报告见 [`docs/collection-compatibility-results.json`](docs/collection-compatibility-results.json)。
- [x] 对 27 个集合（83,378 个条目）执行全量 SVG 源特性和 NSGo 解析审计；涵盖 Akar Icons、BoxIcons、Carbon、Charm、Clarity、Codicons、css.gg、Devicon、Font Awesome Solid、Iconoir、Prime Icons、Radix Icons、Teenyicons 等，报告见 [`docs/compatibility-audit-results.json`](docs/compatibility-audit-results.json)。
- [x] 提供 Go 测试、vet、race、生成一致性、TSX 只打包导入 SVG 的测试，以及 Linux / macOS GitHub Actions 验证工作流。
- [x] 验证 TSX 可导入本地生成的独立 `.svg` 文件，并由 NSGo `Image` 使用；`TestTSXBundlesOnlyImportedSVGAssets` 覆盖未使用资源的省略行为。

## 未完成 / 后续 To Do

### 扩大图标集覆盖

- [ ] 从当前 19 个完整入库图标包继续扩展覆盖。每个新图标集先检查元数据和许可证，再运行兼容性审计、锁定许可证文本、生成并验证；不要把 281 个目录条目视为都已生成或都适合分发。
- [ ] 分批审计更多 Iconify 图标集，建立“可完整生成 / 仅兼容子集 / 暂不分发”的清单。现有全量审计覆盖 26 个集合，不等于已审计全部目录。
- [ ] 对审计通过且许可条件明确的集合，生成完整包并将独立包的生成、测试、vet 和许可证检查纳入 CI。兼容性和许可证均须逐集合确认。
- [x] 新一批六个集合已审计：Feather、Octicons、Phosphor、Remix Icon 全量通过，已锁定许可证并作为完整包入库；IonIcons 拒绝 217 个、MingCute 拒绝 2 个，暂不能作为完整包生成。
- [x] 再审计七个集合：Charm（263）和 Prime Icons（313）全量通过并锁定 MIT 许可证，两个集合均已作为完整包入库；css.gg（705）解析通过，但现行上游许可限制商用和修改，与目录 MIT 标记冲突，暂不分发；Akar Icons 拒绝 10 个、Iconoir 拒绝 40 个、Radix Icons 拒绝 6 个、Teenyicons 拒绝 2 个，需等待相应 SVG 特性支持或显式选择兼容子集。
- [ ] 处理审计中因 NSGo 当前 SVG 能力而被拒绝的图标：待 NSGo 支持相应 SVG 特性后重新审计。不要通过丢弃、简化或静默替换绘图内容来增加计数。
- [x] 再审计六个集合：BoxIcons（2,423）、Carbon（2,808）、Clarity（1,105）、Codicons（665）和 Font Awesome Solid（2,000）全量通过并锁定许可证；Devicon 拒绝 28 个，需显式兼容子集。Carbon 目录缺少许可证 URL，`licenses -set carbon -url` 现已支持在仅缺 URL 时用显式上游文本锁定。
- [ ] Solar 当前报告中有 9,981 / 10,002 个条目通过源特性与解析检查，但 `data/licenses/solar` 许可证快照缺失；在补齐并校验许可证来源前，不把 Solar 作为可分发完整包生成。

### 原生渲染与兼容性

- [ ] 在真实 NSGo 运行环境中补做代表性图标的视觉检查，覆盖单色、`currentColor`、多色、渐变、裁剪路径、透明度、非正方形比例和别名变换等类型。
- [ ] 评估并记录不同目标平台原生后端的显示差异。当前解析器检查和 Go 编译测试不证明像素级视觉一致性。
- [ ] 随 NSGo 版本更新重新核对 SVG 支持文档和解析器实现；升级 `go.mod` 中的 NSGo 依赖后，重新运行兼容性审计及代表性视觉验证。

### 数据更新与发布维护

- [ ] 明确 Iconify 数据更新和许可证复核的维护节奏。目前已有手动 `update`、`catalog`、`licenses` 命令及 push / pull request CI，但没有周期性上游更新任务。
- [ ] 每次更新后检查 pin 变化、图标新增/删除/重命名、许可证快照和生成 diff；更新 Tree Shaking 与兼容性报告，并审阅完整 Git diff。
- [x] 独立消费者已通过公开 `go get` 安装提交 `567fe5d76fc70aee06e0d425738fd45dd80d5c28`，并导入和运行全部 19 个图标包的代表 accessor；可用 `scripts/verify-installation.py --revision HEAD` 在推送后复验，报告见 [`docs/installation-results.json`](docs/installation-results.json)。
- [ ] 发布前确认版本标签；当前仍使用 Go pseudo-version，尚未创建或验证正式版本标签。发布标签后，重新验证对应版本的安装流程并更新 README。
- [ ] 若要声称特定工具链下的二进制大小，使用该工具链重跑实验并更新报告。当前 Tree Shaking 报告记录 Go 1.27.4，而模块的 `go.mod` 声明 Go 1.27.3；不同 Go 版本、平台和构建参数可能改变绝对大小。

## 后续会话的建议顺序

1. 先查看 `git status`、当前分支和最近提交，确认工作区状态及本 To Do 是否已有更新。
2. 按许可证和目标用户价值挑选下一批图标集，先运行 `iconiforge audit`，再处理许可证快照，最后生成完整包或兼容子集。
3. 运行仓库要求的测试、vet 和 Tree Shaking 验证；新增跨集合生成逻辑时，运行 `scripts/verify-collections.py` 并审阅更新后的报告。
4. 对 Native 渲染差异和发布版本流程单独补证据，不要把“能解析 / 能编译”表述成“所有平台视觉一致”或“所有图标集均已接入”。

## 重要技术边界

- Go 侧按 accessor 函数和其 SVG 字面量验证了链接器可达性裁剪；这不是 JavaScript bundler 意义上的模块 Tree Shaking，也不能保证所有构建环境的二进制大小按图标数线性变化。
- TSX 侧使用单独导入的 SVG `ImageAsset`，不是 Go accessor 的 TSX 调用形式，也不具备 `core.Icon` 对 `currentColor` 的相同继承语义。
- `core.ParseSVG` 成功及自动化构建通过，不代表 NSGo 所有平台后端都能逐像素复现所有 SVG；兼容性审计和可分发许可证检查是两件独立的事。
- 图标数据遵循各自上游许可证；仓库自身许可证不会覆盖或替代图标集许可证。
