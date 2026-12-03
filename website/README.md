# NSGo Iconify Explorer

NSGo Iconify 的独立在线图标工作台。浏览仓库中已集成的全部图标集，通过英文名称、访问器、中文语义和模糊关键词搜索，收藏常用图标，并复制符合 NSGo 实际用法的 Go、TSX 和 SVG 代码。

网站位于 `website/`，拥有独立的依赖、构建和部署配置，不参与 Go 图标模块的生成、测试或发布。网站图标和索引作为静态资源版本化保存在 `website/public/`。

## 本地运行

需要 **Node.js 24.x** 和 **pnpm 12.23.0**。依赖版本以 `package.json` 和 `pnpm-lock.yaml` 为准；使用 pnpm 安装和运行本项目。

在仓库根目录执行：

```sh
make website-install
make website
```

`make website`（等同于 `make website-dev`）启动开发服务器。Makefile 会自动在 `website/` 内执行对应的 pnpm 命令；也可以进入该目录直接使用 pnpm。

打开终端提示的本地地址，默认是 `http://127.0.0.1:3000`。

`dev` 和 `build` 直接使用已提交的静态目录，不扫描 Go 图标包，也不生成或转换图标数据。首次页面请求由服务端读取小型 manifest；浏览器渐进加载索引，并只为当前虚拟视口和打开的详情请求 SVG。

生产构建与本地预览：

```sh
make website-build
make website-start
```

## 功能

- 浏览全部图标集、按图标集筛选，查看实际 SVG 及来源信息。
- 通过同一个搜索框查找图标集名称、前缀、图标英文名称、Go 访问器、`lucide:search` 等标识符、中文同义词和拼写近似词。
- 左侧导航始终保留全部图标集及原始顺序；全局搜索在右侧按“图标 / 图标集”展示，匹配内容高亮，关键词与结果类型同步到 URL。
- 搜索与当前浏览范围独立；清空或按 Esc 返回原图标集或收藏，选择导航或图标集结果则退出搜索并进入目标。
- 使用浏览器 `localStorage` 保存收藏，支持刷新恢复、多个标签页同步和快速取消收藏，无需账号。
- 按当前 Go、NSGo TSX 或 SVG 格式从图标卡片快捷复制，或打开详情调整预览、复制完整代码、下载原始 SVG。
- 独立下拉菜单切换中英文界面，以及浅色、深色或跟随系统主题，刷新后恢复偏好；界面语言与搜索语言相互独立。
- 移动端 shadcn Sheet 图标集侧栏、键盘搜索快捷键及可访问的详情对话框。
- 轻量悬停、收藏、弹层和操作反馈动画，遵循 `prefers-reduced-motion`。

试试 `搜索`、`用户设置`、`serach`、`SearchOutlined` 或 `lucide:search`。按 `⌘K` / `Ctrl+K` 聚焦搜索框。

## 界面布局

顶部保留一个紧凑且固定的搜索入口，以及文档、语言和主题操作。左侧全部图标、收藏和完整图标集列表保持稳定，不随关键词、结果类型或结果数量变化；移动端使用同一份导航的 Sheet 抽屉。输入关键词后，右侧在原工具栏位置显示“图标 / 图标集”结果切换及各自数量；切换类型时保留关键词，清空或按 Esc 返回原浏览范围。图标集结果显示名称、前缀与图标数量，点击即可结束搜索并进入该集合。普通浏览时隐藏结果类型切换，工具栏和内容区域保持固定位置。

图标使用高密度虚拟网格，平时不显示卡片边框，悬停或键盘聚焦时展示操作反馈。跨集合浏览显示所属集合，选定集合后省去重复前缀；收藏与快捷复制在触屏上保持可见。设计参考 [Lucide 的图标浏览](https://lucide.dev/icons/)和开源 [Icônes](https://github.com/antfu-collective/icones) 的搜索优先与紧凑浏览思路。

## 技术栈

| 模块       | 实现                                                                     |
| ---------- | ------------------------------------------------------------------------ |
| 框架       | Next.js 16.4.6、App Router、React 19                                     |
| 类型       | TypeScript 7 原生编译器；TypeScript 6 API 兼容层供 Next.js / ESLint 使用 |
| 样式       | Tailwind CSS 4                                                           |
| 基础组件   | shadcn/ui 官方 `radix-luma` registry 源码、Radix UI 可访问性原语         |
| 代码预览   | shadcn Code Block、官方 `useHighlightedCode` 与 Shiki                    |
| 交互动画   | Motion 14，仅补充收藏反馈与内容过渡                                      |
| 大列表     | TanStack Virtual 虚拟网格                                                |
| 搜索       | Web Worker、倒排索引、中文语义映射、有界 Damerau–Levenshtein 模糊匹配    |
| 国际化     | next-intl 4.16.2；服务端按持久 Cookie 确定语言，统一中英文消息目录         |
| 偏好与收藏 | Cookie 保存语言、`localStorage` 保存收藏，next-themes 保存主题             |
| 质量检查   | ESLint、Vitest、Playwright                                               |

组件来源、使用规范与相关许可见 [COMPONENTS.md](./COMPONENTS.md)。按钮、输入框、选择器、弹层、提示与代码预览统一复用 shadcn/ui **Luma**；新增或更新组件必须使用 `radix-luma`，不要混用其他 Style。

## 国际化与首屏语言

使用 Next.js 官方国际化指南列出的 [next-intl](https://next-intl.dev/docs/getting-started/app-router)；采用其无语言路由模式，保留现有 `/` 地址和搜索参数。消息文件为 `messages/zh-CN.json` 与 `messages/en-US.json`，类型声明会检查消息键；动态数量与占位内容使用 ICU 消息格式。

- `src/i18n/request.ts` 在渲染前读取 `nsgo-iconify-locale` Cookie，加载对应消息。无偏好或值无效时默认 `zh-CN`。服务端 HTML、`html.lang`、客户端 Provider 和 SEO 元信息使用同一语言；不再挂载后从 localStorage 切换语言。
- 选择语言时通过 Server Action 写入有效期一年的 Cookie（`Path=/; SameSite=Lax`），由 Next.js 一次往返更新界面。工作台不更换 key、不整页导航；保留搜索、筛选、收藏、代码格式、滚动和搜索 Worker。
- 旧版 `nsgo-iconify:locale` 的 `zh` / `en` 值由 `<head>` 中独立的同步迁移脚本一次性转入 Cookie。旧英文用户仅在首次迁移时额外请求一次页面，迁移期间不展示中文正文；已有有效 Cookie 始终优先。迁移完成后不再使用 localStorage 管理语言。
- 导航、卡片、详情、移动端抽屉、提示、错误页、404 和元信息共享消息目录。Worker 与收藏存储返回错误代码或数量，由 UI 按当前语言翻译；图标名、作者、许可证原文与中文搜索语义属于源数据，保留原文。
- 网站需要 Next.js 服务端运行时，首页按请求渲染；图标索引与 SVG 仍按内容哈希作为静态资源缓存。不要将个性化首页配置成公共静态 HTML 缓存或 `output: "export"`。
- 语言持久化不依赖 localStorage。禁用 Cookie、清除站点数据或更换域名会影响偏好保存；检测到 Cookie 未保存或请求失败时会显示提示。

新增翻译时同时更新两个消息文件，并运行类型、单元与浏览器测试。`tests/i18n.test.tsx` 检查双语消息覆盖、ICU 格式、Cookie 校验与旧偏好迁移；`tests/i18n.spec.ts` 验证无 JavaScript 首屏、刷新无语言闪烁、重新打开、切换状态保留、移动端、存储受限与失败路径。

## 图标数据与加载方式

当前静态基线为 **259 个图标集、552,192 个图标**，包括 182 个完整图标集和 77 个明确标注的兼容子集。网站展示的是已经集成的图标；子集的范围可能小于上游原始图标集。

```text
public/data/manifest.json
public/data/json/<prefix>-index.<hash>.json.br
public/data/json/<prefix>-svg-<chunk>.<hash>.json.br
public/data/text/<prefix>-license* / attribution*.br
public/icons/<prefix>/<name>.svg  (可选的单图静态补充)
             ↓
按语言服务端渲染首页 → 搜索 Worker 渐进加载索引 → 虚拟网格按需加载 SVG
```

- 网站资源已经包含在项目中。`dev`、`build` 与 Vercel 构建只运行 Next.js，不再读取仓库外的 `icons/`、不生成图标导出目录，也不把图标数据打进 JavaScript。
- 索引、SVG 分块、许可证和 attribution 以 Brotli 静态文件保存，Next.js 和 Vercel 通过 `Content-Encoding: br` 直接交付；浏览器自动解压。SVG 仍按可见区域分块按需加载，保留原始几何和绘制内容。
- 新增单个 SVG 时，将资源放入 `public/icons/<prefix>/<name>.svg`，并在 `public/data/manifest.json` 的 `addedIcons` 中添加一条记录（`prefix`、`name`、Go `accessor` 和可选 `conceptIds`）。无需运行生成或导出命令；新增记录会参与搜索、计数和详情展示，SVG 文件只在图标进入视口或打开详情时请求。图标必须使用所属集合已声明的许可证与 attribution。
- 中文搜索使用 **185 组人工整理的语义及同义词**。它们用于语义检索，没有声称为所有专业、品牌或小众图标提供逐一中文翻译。新增单图可通过 `conceptIds` 引用现有语义；维护整套语义索引时，修改 `scripts/semantic-concepts.json` 并显式刷新静态数据。
- 索引采用紧凑元组，当前原始 JSON 合计约 **25 MiB**，在 Worker 中以有限并发渐进加载。输入有防抖，索引进度合并更新；分页每次追加 600 条，刷新仅传输变化区间，主线程复用未变的图标对象。
- 虚拟网格独立管理滚动与预览更新，只挂载可见行和少量缓冲行；侧栏及卡片使用稳定属性，滚动不会重新渲染整个工作台。
- 基础 SVG 按内容哈希分块，每块最多 256 个图标或约 4 MiB 原始 JSON；单图补充使用独立 `.svg` 文件。共享 LRU 限制并发和驻留分块数量，切换集合或滚动时只请求所需资源。
- 静态导出原始数据约 **678.4 MiB**，预压缩后的完整资源约 **123 MiB / 3,086 个文件**。这批资源已经随项目版本管理，构建期间不再重复解析、压缩或生成。

如需把整个网站目录单独复制到另一个部署项目，请一并保留 `public/data/` 与 `public/icons/`。网站运行不再依赖仓库根目录中的 Go 图标包。

现有包的上游数据同步仍通过仓库的 icon pack 更新流程完成；只有需要刷新整套网站基线时，才运行显式的 `make website-data`。添加单个网站图标使用上面的静态资源和 manifest 记录，无需该流程。

## 代码复制规范

Go 代码来自真实包路径和访问器，使用明确的导入别名，再交给 `core.Icon`。TSX 代码采用仓库已验证的 **NSGo `Image` + 本地 SVG ImageAsset** 用法；详情同时提供生成所需静态 SVG 的命令及运行位置说明。TSX 命令应在 NSGo Iconify 仓库根目录运行，并按实际应用位置调整输出目录。

`core.Icon` 的颜色继承与 TSX 静态图片渲染行为可能不同，具体用法见仓库 [Go / TSX 指南](../README.zh-CN.md)。剪贴板复制需要 HTTPS 或浏览器认可的本地安全上下文。

## 检查与测试

在仓库根目录执行 `make website-check`，一次运行类型检查、ESLint 和单元 / 集成测试。也可以分别运行 `make website-typecheck`、`make website-lint`、`make website-test`。生产构建完成并安装 Chromium 后，使用 `make website-test-e2e` 运行浏览器测试。

在 `website/` 内执行：

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

浏览器测试运行前需要生产构建；Playwright 会自动启动本地生产服务器，也可复用已运行的同端口服务。首次运行需安装 Chromium。

测试覆盖源数据解析、SVG 安全边界、确定性导出、真实代码格式、中文及模糊搜索、组合筛选、收藏持久化、代码复制、虚拟网格、移动端、主题和失败重试。测试报告及截图位于被忽略的 `playwright-report/`、`test-results/`。

完整数据集搜索基准测试为显式启用，先生成数据：

```sh
pnpm data
ICONIFY_BENCHMARK=1 pnpm exec vitest run tests/search-benchmark.test.ts
```

基准结果写入 `test-results/search-benchmark.json`，以当前运行环境为准。

列表性能也可在运行中的**生产服务器**上单独复测。先完成构建并在另一个终端执行 `pnpm start --port 3100`，然后运行：

```sh
node scripts/benchmark-list.mjs --label current --output test-results/list-benchmark.json
```

可用 `--url` 指定服务地址。脚本等待完整索引就绪，在 Material Design Icons 中连续加载 10 页，再以每帧一行的步长往返滚动 80 次，记录 Worker 传输数量、DOM 卡片上限、长任务和帧间隔。应在同一机器、相同浏览器及构建模式下比较；时间指标用于诊断，不作为 CI 阈值。React DevTools 的组件渲染计数依赖 React 内部结构，仅用于相同 React 版本的辅助比较。

`tests/list-performance.spec.ts` 对分页增量传输、深度滚动时的 DOM 上限、SVG 缓存复用和搜索后的滚动复位提供自动回归检查。

## 目录

```text
src/app/                  App Router、元信息、SEO 与全局样式
src/components/           工作台、图标卡片、详情与基础组件
src/hooks/                搜索 Worker、收藏及 SVG 加载
src/lib/                  类型、搜索引擎、代码生成与语义工具
src/workers/              后台索引加载及搜索
scripts/                  显式静态数据刷新工具、中文语义映射
tests/                    单元、集成、浏览器及可选基准测试
public/data/              版本化的搜索索引、Brotli SVG 分块及许可文件
public/icons/             无需打包的单图 SVG 补充资源
```

## 部署与使用边界

Vercel 的项目根目录设为 `website`；构建无需访问根目录外的图标源数据。完整步骤、Node.js 设置和域名配置见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

浏览器首次访问仍需联网获取本站索引和 SVG；未实现 Service Worker 或完整离线下载。索引加载时结果会继续补全，失败的请求可重试。收藏保存在当前浏览器和站点域名下，不会跨设备同步；清除站点数据会移除收藏。浏览器禁用本地存储时会显示提示，当前页面仍可临时收藏。

项目代码遵循仓库根目录许可证；**图标仍适用各自上游许可**。详情保留作者、许可、来源提交、许可正文、归属声明，以及适用时的附加条款链接。商业使用或重新分发前请阅读对应图标集的许可与条款。
