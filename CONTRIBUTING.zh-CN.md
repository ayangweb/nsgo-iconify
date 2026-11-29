# 贡献指南

中文 · [English](CONTRIBUTING.md)

## 开发环境

Fork 仓库并为本次修改创建分支。使用 [go.mod](go.mod) 声明的 Go 版本。验证脚本需要 Python 3；运行原生示例可选用 `make`。源数据生成与图标集验证需要网络访问。

除非另有说明，以下命令均在仓库根目录运行：

```sh
go test ./...
go vet ./...
```

运行原生图标展示窗口：

```sh
make example
```

## 修改位置

| 路径 | 用途 |
| --- | --- |
| `cmd/iconiforge` | 生成器、SVG 兼容性检查与针对性测试 |
| `data/collections.json` / `data/source.json` | 图标集目录与固定的 Iconify 源提交 |
| `data/licenses` | 锁定的上游许可证文本与元数据 |
| `icons/<prefix>` | 生成的图标包，每个包都是独立 Go 模块 |
| `examples/go` / `examples/tsx` | 原生展示窗口与静态 SVG 示例 |
| `scripts` | 生成、模块、安装与链接载荷验证 |

## 代码与生成包

- 修改生成器后重新生成受影响的包。不要手动修改 `icons/<prefix>` 下的访问函数、SVG 资源、缓存与测试辅助代码、许可证或来源记录。
- 每个图标文件保留一个导出的访问函数及其 SVG 数据，使用独立的零值缓存。避免通过运行时注册表或包初始化器保留整个图标集；完整访问函数列表仅用于测试。
- 保留源几何、偏移、变换与颜色数据。对所选 SVG 执行兼容性检查和 `core.ParseSVG` 校验，不要通过删除不受支持的特性让图标通过检查。
- 修改名称转换、别名变换、SVG 生成或文件清理逻辑时，添加针对性的回归测试。固定源提交下的输出应保持确定性，Go 修改使用 `gofmt` 格式化。
- 通过生成器更新源 pin 与来源记录。`generate` 使用当前固定提交；`catalog` 刷新目录与源提交；`update` 刷新后再生成。日常修改避免使用 `update -all`。

生成命令见 [README](README.zh-CN.md#生成图标)。

## 新增或更新图标集

1. 对照 `data/collections.json` 和上游实际许可证文本，核对作者、许可证与适用条款。目录中的许可证标签本身不能证明可再分发。
2. 从固定源提交生成。首次生成会锁定上游许可证；刷新已有快照时显式运行 `go run ./cmd/iconiforge licenses -set PREFIX`。保留署名、来源记录及需要的 `LICENSE-TERMS`。
3. 对部分兼容的图标集，运行 `audit -set PREFIX -list-compatible`，通过 `-icons` 或 `-icons-file` 显式选择兼容名称。在生成元数据与文档中明确标注子集范围。
4. 每个新包都需在 `examples/go/main.go` 中添加导入和 `showcases` 代表图标，并在 `examples/go/go.mod` 中添加对应的 `require` 与 `replace` 条目。
5. 检查完整生成差异，包括访问函数的新增、删除和重命名。图标集总数或已记录行为变化时，同步更新两种语言的 README。

项目的 [Apache-2.0 许可证](LICENSE) 不替代图标数据的许可证。更新 Iconify 或 NSGo 时，核对源元数据、许可证变化与 SVG 兼容性，再执行下列相关检查。

## 验证

修改 Go 代码或生成包后运行：

```sh
go test ./...
go vet ./...
go test -race ./cmd/iconiforge
```

根模块测试不覆盖嵌套图标模块。根据修改范围补充检查：

| 修改范围 | 补充验证 |
| --- | --- |
| 生成包 | `python3 scripts/verify-packs.py` 逐包执行测试与 vet；先运行 `go build ./cmd/iconiforge` 构建生成器，再运行 `python3 scripts/verify-generation.py` 检查重新生成结果 |
| 跨图标集生成或 SVG 兼容性 | `python3 scripts/verify-collections.py` |
| 单图标布局、缓存或链接可达性 | `python3 scripts/verify-treeshaking.py` |
| 验证脚本 | `python3 -m unittest discover -s scripts -p 'test_*.py' -v` |
| Go 示例 | `make example-build`，并使用 `make example` 检查展示窗口 |
| TSX 示例或资源处理 | `go test ./...`，包含 SVG 资源打包测试 |
| 仅文档 | 检查双语内容、命令、相对链接与锚点 |

生成与图标集检查会下载固定的源数据。脚本将报告写入已忽略的 `reports/` 目录，CI 将报告上传为 artifacts。原生渲染检查仅覆盖选定样例，不代表所有图标或跨平台像素完全一致。在 `examples/go` 中运行 `go run ./cmd/rendercheck -output /tmp/nsgo-iconify-native` 可捕获原生样例。

推送图标包内容或依赖变更后，运行 `python3 scripts/verify-installation.py --revision REVISION` 检查全部模块的公开安装。报告记录其代理/checksum 策略，不代表其他策略下的可用性。正式版本发布时，每个嵌套包需单独使用 `icons/PREFIX/vX.Y.Z` 标签，根标签不会自动发布所有包。

## Issue 与 Pull Request

报告问题时请提供 Go 与 NSGo 版本、操作系统与架构、受影响的图标集与图标名称、最小复现，以及预期和实际行为。生成失败时附上源 pin 与错误输出；渲染差异可附上有助于定位的截图。

Pull Request 保持范围集中，说明问题、修改后的行为、已执行的测试与未完成的检查。明确指出公共访问函数的删除或重命名、源提交和许可证变化。提交信息遵循 Conventional Commits，例如 `fix: preserve alias transforms` 或 `docs: clarify subset generation`。

更新文档时，保持 [README.md](README.md) 与 [README.zh-CN.md](README.zh-CN.md)，以及两种语言的贡献指南内容一致。
