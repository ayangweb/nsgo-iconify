# NSGo Iconify

中文 · [English](README.md)

面向 [NSGo](https://github.com/nsgo-dev/nsgo) 的离线 Iconify 图标库与 Go 代码生成器。图标访问函数直接返回 `*core.SVG`，可用于 NSGo 的 `core.Icon` 和 `core.SVGView`。

## 核心功能

- **按图标集安装**：每个 `icons/<prefix>` 都是独立 Go 模块，可直接导入，无需先生成代码。
- **离线使用**：图标 SVG 嵌入 Go 源码，首次调用时解析并缓存，运行时无需网络。
- **按需链接**：每个图标拥有独立访问函数与缓存，未被引用的函数及其 SVG 数据可由 Go 链接器移除。
- **按需生成**：支持完整图标集、指定图标子集，以及供 NSGo TSX 导入的独立 SVG 文件。
- **来源可追溯**：固定 Iconify 源提交，记录数据摘要，保留各图标集的许可证与署名。

仓库包含 **259 个图标模块、552,192 个访问函数**，其中 182 个为完整包，77 个为明确标注的兼容子集。全部图标集、数量和许可证见[图标集清单](docs/collections.md)。

## 安装与使用

技术栈为 Go、NSGo 和 Iconify JSON 数据。当前 `go.mod` 声明 Go **1.27.4**、NSGo **v0.4.0**；生成器使用 Go 标准库与 NSGo 的 SVG 解析器。

在 NSGo 项目中安装需要的图标包，例如 Lucide：

```sh
go get github.com/ayangweb/nsgo-iconify/icons/lucide@latest
```

```go
import (
	"github.com/ayangweb/nsgo-iconify/icons/lucide"
	"github.com/nsgo-dev/nsgo/core"
)

var search core.Node = core.Icon{
	SVG:   lucide.Search(),
	Label: "Search",
	Style: core.Style{FontSize: 20},
}
```

`core.Icon` 中的 SVG `currentColor` 继承周围文字颜色，`Label` 提供无障碍说明。需要按 SVG 文档自身的尺寸和颜色展示时，使用 `core.SVGView`。

其他图标集使用相同的导入方式：`github.com/ayangweb/nsgo-iconify/icons/<prefix>`。带连字符的前缀会移除连字符作为 Go 包名，例如 `ant-design` 对应 `antdesign`；可通过导入别名区分不同图标集的同名函数。

安装验证记录：2026-11-29 的[全部模块安装报告](docs/installation-results.json)使用直接 Git 下载及项目范围的 checksum 排除配置；同一记录版本的[默认代理与 checksum 服务检查](docs/installation-default-service-results.json)未通过。因此，该报告不代表默认公共服务已可安装全部模块。排查方法见[维护指南](docs/maintenance.md#public-installation-and-releases)。

## 生成图标

以下命令在本仓库根目录运行。生成需要网络下载 Iconify 源数据；`generate` 使用 `data/source.json` 固定的提交。

生成完整图标集，默认输出至 `icons/<prefix>`：

```sh
go run ./cmd/iconiforge generate -set lucide
```

将指定图标生成到另一个 Go 项目：

```sh
go run ./cmd/iconiforge generate -set lucide -icons search,house -out ../my-app/icons
```

将 `../my-app` 替换为实际项目路径，按该项目的模块路径导入生成包，例如 `<your-module>/icons/lucide`。目标模块需添加本仓库 `go.mod` 声明的 NSGo 依赖。外部输出为普通 Go 包，不依赖本仓库的内部包。

常用命令与参数：

| 命令或参数 | 用途 |
| --- | --- |
| `generate -set lucide,mdi,tabler` | 从固定源生成多个完整图标集 |
| `generate -set lucide -check` | 检查完整包能否重现，不修改文件；子集需传入相同的图标选择 |
| `generate -set lucide -icons-file names.json` | 从非空 JSON 字符串数组读取图标名称，避免命令行长度限制；不能与 `-icons` 同用 |
| `audit -set logos -list-compatible` | 输出兼容性 JSON 报告与兼容图标名称，不生成图标文件或获取许可证 |
| `catalog` | 仅刷新图标集目录与源提交 |
| `update -set lucide` | 刷新目录与源提交，再生成所选图标集 |
| `licenses -set lucide` | 刷新锁定的上游许可证文本 |
| `-out PATH` / `-data PATH` | 指定输出目录 / 目录元数据与源 pin、许可证快照所在目录 |

表中命令均接在 `go run ./cmd/iconiforge` 后运行。子集选择只适用于单个图标集。首次生成会获取并锁定上游许可证，后续生成校验并复用快照；`-check` 不创建快照。更新后应检查 Git diff，确认访问函数的新增、删除或重命名。

## TSX 使用

已收录的 Go 包默认不附带独立 `.svg` 文件。为 TSX 应用生成所需资源，并将其放在应用源码目录内：

```sh
go run ./cmd/iconiforge generate -set lucide -icons search,house -svg-assets -out ../my-app/src/assets/icons
```

在 `../my-app/src/App.tsx` 中导入：

```tsx
import { Image } from "nsgo";
import Search from "./assets/icons/lucide/search.svg";

export function SearchIcon() {
  return <Image src={Search} alt="Search" style={{ width: 20, height: 20 }} />;
}
```

NSGo TSX 将本地 SVG 作为 `ImageAsset` 打包，未使用的导入由 esbuild 移除。这条路径使用 `Image` 的资源渲染，不保证各原生后端都具有 Go `core.Icon` 的 `currentColor` 文字颜色继承行为。需要该行为时，使用 Go 访问函数与 `core.Icon`。可参考 [TSX 示例](examples/tsx)。

## 兼容性与许可

生成器先检查已知不受支持的 SVG 特性，再调用 `core.ParseSVG`。过滤器、蒙版、动画等不受支持的内容会导致生成失败；可通过 `audit` 检查并显式选择兼容子集。解析与构建通过不代表所有图标在各原生后端的像素完全一致。具体范围见[兼容性说明](docs/design-and-limitations.md)与[兼容性审计](docs/compatibility-audit-results.json)。

项目代码采用 [Apache-2.0](LICENSE) 许可证，图标数据遵循各自的上游许可证。使用和分发前请阅读对应包的 `LICENSE`、`ATTRIBUTION.md` 及存在时的 `LICENSE-TERMS`；`upstream.json` 记录来源与生成范围。目录中的许可证标签不替代上游实际条款，未收录图标集的相关决定见[许可证审查](docs/license-review.md)。

## 示例与开发

运行包含所有已集成图标集的 Go 展示窗口：

```sh
make example
```

基础检查：

```sh
go test ./...
go vet ./...
python3 scripts/verify-packs.py
```

根模块的测试不覆盖独立图标模块；`verify-packs.py` 逐模块执行测试和 vet。更新源数据、生成器或依赖后的完整验证流程见[维护指南](docs/maintenance.md)，原生渲染样例见[渲染检查](docs/native-rendering.md)，链接器载荷实验见[验证报告](docs/tree-shaking-results.json)。

开发约定、图标集接入与提交要求见[贡献指南](CONTRIBUTING.zh-CN.md)。
