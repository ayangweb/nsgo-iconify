import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

const domain =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined);

export const metadata: Metadata = {
  metadataBase: new URL(domain || "http://localhost:3000"),
  ...(domain ? { alternates: { canonical: "/" } } : {}),
  title: "NSGo Iconify — 为下一个灵感，找到图标",
  description:
    "探索 NSGo Iconify 已集成的全部开源图标。中文语义搜索、英文与模糊匹配、本地收藏，一键复制真实可用的 Go、NSGo TSX 与 SVG 代码。",
  applicationName: "NSGo Iconify",
  keywords: [
    "NSGo",
    "Iconify",
    "图标",
    "中文图标搜索",
    "Go",
    "TSX",
    "SVG",
    "开源图标",
  ],
  openGraph: {
    title: "NSGo Iconify · Small icons. Big possibilities.",
    description:
      "为开发者准备的图标工作台。用中文或英文寻找灵感，收藏常用图标，直接带走代码。",
    type: "website",
    locale: "zh_CN",
    siteName: "NSGo Iconify",
  },
  twitter: {
    card: "summary_large_image",
    title: "NSGo Iconify",
    description: "搜索、收藏与使用开源图标，为下一个灵感找到图标。",
  },
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8faf7" },
    { media: "(prefers-color-scheme: dark)", color: "#111813" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
