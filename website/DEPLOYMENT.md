# 部署到 Vercel

本目录提供独立的 Next.js 项目及 `vercel.json` 配置。配置和本地构建成功不代表已创建云端项目或完成部署；以 Vercel 返回的实际项目、部署日志和访问地址为准。

## 推荐：关联现有 GitHub 仓库

1. 将 `website/` 的源码、`pnpm-lock.yaml` 和配置提交并推送到当前 GitHub 仓库。不要提交 `node_modules/`、`.next/`、`public/data/` 或本地 `.vercel/`。
2. 打开 [Vercel 新建项目](https://vercel.com/new)，选择 **Import Git Repository**，导入 `ayangweb/nsgo-iconify`，创建独立网站项目。
3. 按下表配置构建；项目创建后，也可在 **Settings → Build and Deployment** 中检查设置。
4. 确认允许构建读取项目根目录外的源文件，然后部署。
5. 部署完成后，用 Vercel 实际返回的地址检查搜索、预览、收藏和代码复制，再按需要绑定正式域名。

| 设置                                                                 | 值                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------- |
| Framework Preset                                                     | Next.js                                                       |
| Root Directory                                                       | `website`                                                     |
| Include source files outside of the Root Directory in the Build Step | **开启**                                                      |
| Node.js Version                                                      | **24.x**                                                      |
| Package manager                                                      | pnpm，版本由 `packageManager: pnpm@12.23.0` 指定              |
| Install Command                                                      | `pnpm install --frozen-lockfile`                              |
| Build Command                                                        | `pnpm build`                                                  |
| Output Directory                                                     | 保持 Next.js 自动识别，默认 `.next`；不要设为 `dist` 或 `out` |

`vercel.json` 已设置 Next.js 框架和安装、构建命令；**Root Directory 和包含根目录外源文件的开关需要在 Vercel 项目设置中配置**。

构建需要从 `../icons`、`../data` 读取完整仓库的既有图标与元信息，因此必须开启上述开关。[Vercel monorepo FAQ](https://vercel.com/docs/monorepos/monorepo-faq) 说明了该选项；新项目通常默认开启，仍应显式核实。

## 构建过程与资源

`pnpm build` 先运行数据导出，再运行 Next.js 生产构建。当前 259 个图标集、552,192 个访问器导出为约 678 MiB 的静态资源，数据导出在本地约需 2–3 分钟。云端耗时取决于构建机器、仓库检出及上传速度。

生成数据均来自检出的本地源文件，不需要构建时下载 Iconify 图标。SVG 与搜索索引不会打进首页 JavaScript：搜索索引渐进加载，SVG 按可见区域分块请求。内容哈希资源设置长期不可变缓存，manifest 要求重新验证。

首页由 Next.js 在服务端按语言 Cookie 渲染，避免刷新后先显示默认中文；SEO 标题、说明与 `html.lang` 使用同一请求语言。Open Graph 图片、`robots.txt` 和 sitemap 仍由 App Router 提供，不需要额外数据库。生产运行使用 Next.js / Vercel 原生部署方式；不能使用纯静态导出，也不要在 CDN 上将带语言偏好的首页强制缓存为公共 HTML。

## 域名与环境变量

| 变量                            | 是否必需        | 说明                                                                          |
| ------------------------------- | --------------- | ----------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`          | 可选            | 正式站点完整的 HTTPS 地址，用于 canonical、sitemap 等绝对地址；设置后重新部署 |
| `VERCEL_PROJECT_PRODUCTION_URL` | Vercel 自动提供 | 未显式配置站点地址时，用它生成生产域名地址                                    |

本地没有生产域名时可不配置。不要提交个人令牌或含凭据的 `.env*.local` 文件。正式域名请在 Vercel 项目 **Settings → Domains** 中绑定，之后按需设置 `NEXT_PUBLIC_SITE_URL` 并重新部署。

## CLI 的适用范围

当前交付不包含已认证的 Vercel 登录会话或部署令牌，也没有可以据此确认的生产部署地址。GitHub 集成是这个大规模仓库的推荐路径。

需要管理现有项目时，可通过 pnpm 调用 Vercel CLI 完成登录和关联；例如在 `website/` 中：

```sh
pnpm dlx vercel login
pnpm dlx vercel link
```

这两个命令只完成身份验证和本地项目关联，不构成部署。请关联上面创建的网站项目，并保留正确的 Root Directory 设置。

不要将 `website/` 单独上传后直接期待云端构建成功：仅上传子目录会缺少 `../icons` 和 `../data`。上传整个仓库也需要考虑大量源文件的限制。

[Vercel 限制文档](https://vercel.com/docs/limits) 当前说明：CLI 源文件上传最多 15,000 个文件，可使用归档方式规避文件数量限制；CLI 源文件大小上限为 Hobby 100 MB、Pro 1 GB。构建过程生成的输出文件不受同一个源文件数量上限约束。当前仓库包含超过 55 万个图标访问器，采用 Git 集成在构建阶段生成网站数据更合适。

## 部署检查与排错

- **提示找不到 `../icons` 或 `../data`**：确认关联的是完整 GitHub 仓库、Root Directory 为 `website`，且允许读取根目录外源文件。
- **锁文件不一致**：使用指定 pnpm 版本在本地安装并提交更新后的 `pnpm-lock.yaml`，保持部署安装命令为 `pnpm install --frozen-lockfile`。
- **构建停留在 Exported 日志**：正在导出完整图标数据；先查看进度和错误信息，不要误认为 Next.js 已卡死。
- **404 或预览加载失败**：检查部署输出包含自动生成的 `public/data/`；在浏览器重试预览或搜索索引请求，并检查网络请求。
- **canonical 或 sitemap 域名不正确**：检查正式域名绑定、`NEXT_PUBLIC_SITE_URL` 的完整 HTTPS 地址，以及环境变量变更后是否已重新部署。
- **复制按钮失败**：使用 HTTPS 部署地址，并允许浏览器访问剪贴板。

每次推送后，使用 Vercel 的真实部署日志及预览地址验收。至少验证英文 `search`、中文 `搜索`、拼写错误 `serach`、图标集筛选、收藏后刷新，以及 Go / TSX / SVG 三种格式复制。切换英文后刷新和重新打开网站，确认首屏及 404 页面直接显示英文；切换语言应保留当前搜索、筛选和滚动位置。
