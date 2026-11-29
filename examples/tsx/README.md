# TSX 静态 SVG 示例 / TSX static SVG example

`App.tsx` 将本地 SVG 作为 NSGo `ImageAsset` 导入。SVG 文件需位于应用源码目录内。在仓库根目录运行以下命令可重新生成本例使用的资源，也可将所需 SVG 复制到对应位置。

`App.tsx` imports a local SVG as an NSGo `ImageAsset`. SVG files must be inside the application’s source tree. Run the following command from the repository root to regenerate this example’s asset, or copy the SVG you need into the corresponding location.

```sh
go run ./cmd/iconiforge generate -set lucide -icons search -svg-assets -out examples/tsx/assets/icons
```

需要 `core.Icon` 的文字颜色继承行为时，使用 Go 图标访问函数。完整用法见[中文说明](../../README.zh-CN.md#tsx-使用)或 [English guide](../../README.md#tsx-usage)。

Use Go icon accessors when you need `core.Icon`’s inherited text color. See the [Chinese guide](../../README.zh-CN.md#tsx-使用) or [English guide](../../README.md#tsx-usage) for usage details.
