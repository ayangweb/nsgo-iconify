"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  Check,
  CheckCheck,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Package,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { Collection, IconRecord, CodeFormat } from "@/lib/types";
import { generateCode, installationCommand } from "@/lib/codegen";
import { cn } from "@/lib/utils";
import { svgForPreview } from "@/lib/svg-preview";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { FavoriteButton } from "@/components/animate-ui/favorite-button";
import { AnimatedPanel } from "@/components/animate-ui/animated-panel";

interface IconDetailProps {
  icon: IconRecord | null;
  collection?: Collection;
  svg?: string;
  favorite: boolean;
  onFavorite: () => void;
  onClose: () => void;
  format: CodeFormat;
  onFormatChange: (format: CodeFormat) => void;
}

const previewColors = [
  "currentColor",
  "#167c55",
  "#3b82f6",
  "#a855f7",
  "#ef6b45",
];

function externalUrl(url?: string) {
  return url && /^https?:\/\//i.test(url) ? url : undefined;
}

function CodePreview({ code, format }: { code: string; format: CodeFormat }) {
  const parts = code.split(
    /("(?:[^"\\]|\\.)*"|\b(?:import|from|export|function|return|var|core|style|width|height|SVG|Label|Style|FontSize)\b)/g,
  );
  return (
    <pre
      className="max-h-[300px] min-h-44 overflow-auto px-5 py-5 font-mono text-[11px] leading-[1.85] text-foreground/85 selection:bg-primary/20"
      tabIndex={0}
      aria-label={`${format.toUpperCase()} 代码预览`}
    >
      <code>
        {parts.map((part, index) => (
          <span
            key={index}
            className={
              part.startsWith('"')
                ? "text-emerald-700 dark:text-emerald-400"
                : /^(import|from|export|function|return|var)$/.test(part)
                  ? "text-violet-600 dark:text-violet-400"
                  : undefined
            }
          >
            {part}
          </span>
        ))}
      </code>
    </pre>
  );
}

export function IconDetail({
  icon,
  collection,
  svg,
  favorite,
  onFavorite,
  onClose,
  format,
  onFormatChange,
}: IconDetailProps) {
  const instance = useId();
  const preview = useMemo(
    () => (svg ? svgForPreview(svg, instance) : undefined),
    [svg, instance],
  );
  const [size, setSize] = useState(64);
  const [color, setColor] = useState("currentColor");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy(value: string, key: string) {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(value);
      setCopied(`${icon?.id}::${key}`);
      toast.success(
        key === "command"
          ? "安装命令已复制"
          : `${key.toUpperCase()} 代码已复制`,
        { duration: 1800 },
      );
    } catch {
      toast.error("无法访问剪贴板，请选中代码手动复制。");
    }
  }

  function download() {
    if (!svg || !icon) return;
    const url = URL.createObjectURL(
      new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${icon.prefix}-${icon.name}.svg`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const code = icon ? generateCode(icon, format, svg) : "";
  const command = icon ? installationCommand(icon, format) : "";
  const copiedForIcon = copied?.startsWith(`${icon?.id}::`)
    ? copied.slice(`${icon?.id}::`.length)
    : null;

  return (
    <Dialog
      open={!!icon}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        {icon && (
          <>
            <header className="border-b border-border px-6 pb-5 pt-6 sm:px-7">
              <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="size-1.5 rounded-full bg-primary" />
                {collection?.name ?? icon.prefix}
                <span className="text-muted-foreground/45">/</span>
                <span>图标详情</span>
              </div>
              <DialogTitle className="max-w-[calc(100%-3rem)] break-all font-mono text-xl font-semibold tracking-tight">
                {icon.name}
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-xs leading-5 text-muted-foreground">
                {icon.id}
                {icon.label ? ` · ${icon.label}` : ""}
              </DialogDescription>
            </header>

            <div className="grid sm:grid-cols-[230px_minmax(0,1fr)]">
              <section
                className="border-b border-border bg-muted/25 p-5 sm:border-b-0 sm:border-r"
                aria-label="图标预览设置"
              >
                <div
                  className="icon-preview-board relative flex h-48 items-center justify-center overflow-hidden rounded-xl border border-border bg-card"
                  style={{
                    backgroundImage:
                      "radial-gradient(var(--border) 1px, transparent 1px)",
                    backgroundSize: "14px 14px",
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="icon-preview inline-flex items-center justify-center [&>svg]:h-full [&>svg]:w-full"
                    style={{ width: size, height: size, color }}
                    dangerouslySetInnerHTML={
                      preview ? { __html: preview } : undefined
                    }
                  >
                    {svg ? undefined : (
                      <span className="size-16 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
                    )}
                  </span>
                  <span className="absolute bottom-2.5 right-3 font-mono text-[10px] text-muted-foreground">
                    {size} × {size}
                  </span>
                </div>
                <div className="mt-5">
                  <label
                    htmlFor="preview-size"
                    className="mb-2.5 flex justify-between text-[11px] font-medium text-muted-foreground"
                  >
                    <span>预览尺寸</span>
                    <span className="font-mono">{size}px</span>
                  </label>
                  <input
                    id="preview-size"
                    aria-label="预览尺寸"
                    type="range"
                    min={24}
                    max={112}
                    step={4}
                    value={size}
                    onChange={(event) => setSize(Number(event.target.value))}
                    className="block h-2 w-full cursor-pointer accent-primary"
                  />
                </div>
                <div className="mt-5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    颜色
                  </span>
                  <div className="flex gap-1.5" aria-label="图标颜色">
                    {previewColors.map((swatch) => (
                      <button
                        type="button"
                        key={swatch}
                        aria-label={
                          swatch === "currentColor"
                            ? "默认颜色"
                            : `颜色 ${swatch}`
                        }
                        aria-pressed={color === swatch}
                        onClick={() => setColor(swatch)}
                        className={cn(
                          "flex size-5 items-center justify-center rounded-full border border-border outline-none ring-offset-2 ring-offset-background transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-primary",
                          color === swatch && "ring-1 ring-primary",
                        )}
                        style={{
                          backgroundColor:
                            swatch === "currentColor"
                              ? "var(--foreground)"
                              : swatch,
                        }}
                      >
                        <Check
                          aria-hidden="true"
                          size={11}
                          className={cn(
                            "text-white",
                            swatch === "currentColor" && "dark:text-black",
                            color !== swatch && "invisible",
                          )}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                {collection?.palette && (
                  <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                    多色图标保留原始配色；颜色选项只影响 currentColor。
                  </p>
                )}
                <div className="mt-5 flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={!svg}
                    onClick={download}
                  >
                    <Download />
                    SVG
                  </Button>
                  <FavoriteButton
                    active={favorite}
                    onToggle={onFavorite}
                    label={`${favorite ? "取消收藏" : "收藏"} ${icon.id}`}
                    className="border border-border bg-background"
                  />
                </div>
              </section>

              <section className="min-w-0 p-5 sm:p-6" aria-label="使用代码">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold">
                    <Code2 size={15} className="text-primary" />
                    开始使用
                  </span>
                  <Tabs
                    value={format}
                    onValueChange={(value) =>
                      onFormatChange(value as CodeFormat)
                    }
                  >
                    <TabsList aria-label="代码格式">
                      <TabsTrigger value="go">Go</TabsTrigger>
                      <TabsTrigger value="tsx">TSX</TabsTrigger>
                      <TabsTrigger value="svg">SVG</TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
                <AnimatedPanel
                  panelKey={`${icon.id}:${format}`}
                  className="overflow-hidden rounded-xl border border-border bg-muted/30"
                >
                  <div className="flex h-9 items-center justify-between border-b border-border bg-muted/40 px-3.5">
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {format === "go"
                        ? "main.go"
                        : format === "tsx"
                          ? "src/App.tsx"
                          : `${icon.name}.svg`}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="复制完整代码"
                      className="h-6 gap-1.5 px-2 text-[10px]"
                      disabled={format === "svg" && !svg}
                      onClick={() => void copy(code, format)}
                    >
                      {copiedForIcon === format ? (
                        <CheckCheck className="text-primary" />
                      ) : (
                        <Copy />
                      )}{" "}
                      {copiedForIcon === format ? "已复制" : "复制代码"}
                    </Button>
                  </div>
                  <CodePreview code={code || "图标加载中…"} format={format} />
                </AnimatedPanel>
                {command && (
                  <div className="mt-4">
                    <p className="mb-2 flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
                      <Package size={12} />
                      {format === "go"
                        ? "在你的 NSGo 项目中安装"
                        : "在本仓库根目录生成 SVG 资源"}
                    </p>
                    <div className="flex items-start gap-1 rounded-lg border border-border bg-muted/30 p-3">
                      <code className="min-w-0 flex-1 break-all font-mono text-[10px] leading-5 text-muted-foreground">
                        {command}
                      </code>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="复制安装命令"
                        className="size-6 shrink-0 [&_svg]:size-3"
                        onClick={() => void copy(command, "command")}
                      >
                        {copiedForIcon === "command" ? (
                          <Check className="text-primary" />
                        ) : (
                          <Copy />
                        )}
                      </Button>
                    </div>
                    {format === "tsx" && (
                      <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
                        将 ../my-app 替换为应用目录。组件代码放在应用的
                        src/App.tsx，使用 NSGo 的 Image 资源 API。
                      </p>
                    )}
                  </div>
                )}
                {format === "tsx" && (
                  <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                    需要继承文字颜色时，优先使用 Go 的 core.Icon；TSX 通过本地
                    ImageAsset 渲染。
                  </p>
                )}
                {format === "svg" && (
                  <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                    复制和下载保留仓库中的原始 SVG，预览设置不会修改资源。
                  </p>
                )}
              </section>
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border bg-muted/20 px-6 py-4 text-[10px] text-muted-foreground sm:px-7">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={12} />
                  {collection?.license.title ?? "请查看图标集许可证"}
                </span>
                {collection?.author.name && (
                  <span>by {collection.author.name}</span>
                )}
                {collection?.subset && (
                  <span className="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-amber-700 dark:text-amber-400">
                    兼容子集
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                {collection?.licenseText && (
                  <a
                    href={collection.licenseText}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-primary"
                  >
                    许可证
                    <ExternalLink size={10} />
                  </a>
                )}
                {collection?.licenseTerms && (
                  <a
                    href={collection.licenseTerms}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-primary"
                  >
                    附加条款
                    <ExternalLink size={10} />
                  </a>
                )}
                {collection?.attribution && (
                  <a
                    href={collection.attribution}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-primary"
                  >
                    归属声明
                    <ExternalLink size={10} />
                  </a>
                )}
                {externalUrl(collection?.source.sourceUrl) && (
                  <a
                    href={externalUrl(collection?.source.sourceUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono hover:text-primary"
                  >
                    来源 {collection?.source.commit.slice(0, 8)}
                    <ExternalLink size={10} />
                  </a>
                )}
              </div>
            </footer>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
