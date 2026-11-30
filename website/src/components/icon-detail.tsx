"use client";

import { useId, useMemo, useState, type ComponentProps } from "react";
import {
  Check,
  Code2,
  Download,
  ExternalLink,
  Package,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Collection, IconRecord, CodeFormat } from "@/lib/types";
import { generateCode, installationCommand } from "@/lib/codegen";
import { cn } from "cn";
import { svgForPreview } from "@/lib/svg-preview";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { FavoriteButton } from "@/components/favorite-button";
import { Badge } from "@/components/ui/badge";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { useSvgData } from "@/hooks/use-svg-data";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface IconDetailProps {
  icon: IconRecord | null;
  collection?: Collection;
  favorite: boolean;
  onFavorite: () => void;
  onClose: () => void;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
  format: CodeFormat;
  onFormatChange: (format: CodeFormat) => void;
  locale?: "zh" | "en";
}

const messages = {
  zh: {
    close: "关闭详情",
    codePreview: "代码预览",
    commandCopied: "安装命令已复制",
    codeCopied: "代码已复制",
    clipboardError: "无法访问剪贴板，请选中代码手动复制。",
    preview: "图标预览设置",
    size: "预览尺寸",
    color: "颜色",
    colors: "图标颜色",
    defaultColor: "默认颜色",
    paletteNote: "多色图标保留原始配色；颜色选项只影响 currentColor。",
    favorite: "收藏",
    unfavorite: "取消收藏",
    usage: "使用代码",
    start: "使用图标",
    format: "代码格式",
    copyFull: "复制完整代码",
    copied: "已复制",
    loading: "图标加载中…",
    previewError: "图标预览加载失败。",
    retryPreview: "重试预览",
    install: "在你的 NSGo 项目中安装",
    generate: "在本仓库根目录生成 SVG 资源",
    copyCommand: "复制安装命令",
    tsxLocation: "将 ../my-app 替换为应用目录，组件代码放在 src/App.tsx。",
    tsxColor: "TSX 使用本地 ImageAsset；需要继承文字颜色时使用 Go core.Icon。",
    svgNote: "复制和下载保留原始 SVG，预览设置不会修改资源。",
    licenseFallback: "请查看图标集许可证",
    subset: "兼容子集",
    license: "许可证",
    terms: "附加条款",
    attribution: "归属声明",
    source: "来源",
  },
  en: {
    close: "Close details",
    codePreview: "code preview",
    commandCopied: "Installation command copied",
    codeCopied: "code copied",
    clipboardError: "Clipboard unavailable. Select and copy the code manually.",
    preview: "Icon preview settings",
    size: "Preview size",
    color: "Color",
    colors: "Icon colors",
    defaultColor: "Default color",
    paletteNote:
      "Multicolor icons retain their palette. Color only affects currentColor.",
    favorite: "Favorite",
    unfavorite: "Unfavorite",
    usage: "Usage code",
    start: "Use icon",
    format: "Code format",
    copyFull: "Copy full code",
    copied: "Copied",
    loading: "Loading icon…",
    previewError: "The icon preview failed to load.",
    retryPreview: "Retry preview",
    install: "Install in your NSGo project",
    generate: "Generate SVG assets from this repository root",
    copyCommand: "Copy installation command",
    tsxLocation:
      "Replace ../my-app with your app directory and put the component in src/App.tsx.",
    tsxColor:
      "TSX uses a local ImageAsset. Use Go core.Icon to inherit text color.",
    svgNote:
      "Copy and download preserve the original SVG. Preview settings do not alter the asset.",
    licenseFallback: "Check the collection license",
    subset: "Compatible subset",
    license: "License",
    terms: "Additional terms",
    attribution: "Attribution",
    source: "Source",
  },
};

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

export function IconDetail({
  icon,
  collection,
  favorite,
  onFavorite,
  onClose,
  onCloseAutoFocus,
  format,
  onFormatChange,
  locale = "zh",
}: IconDetailProps) {
  const t = messages[locale];
  const icons = useMemo(() => icon ? [icon] : [], [icon]);
  const { svgs, error, retry } = useSvgData(icons);
  const svg = icon ? svgs[icon.id] : undefined;
  const instance = useId();
  const preview = useMemo(
    () => (svg ? svgForPreview(svg, instance) : undefined),
    [svg, instance],
  );
  const [size, setSize] = useState(64);
  const [color, setColor] = useState("currentColor");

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
  // Large SVGs stay selectable as plain text without creating thousands of tokens.
  const lines = useHighlightedCode(
    code || t.loading,
    icon && code.length <= 100_000
      ? format === "svg"
        ? "xml"
        : format
      : "text",
  );
  const clipboardError = () => toast.error(t.clipboardError);

  return (
    <Dialog
      open={!!icon}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-3xl"
      >
        {icon && (
          <>
            <DialogHeader className="gap-1 border-b px-5 py-5 sm:px-6">
              <DialogTitle className="max-w-[calc(100%-2.5rem)] break-all font-mono text-lg font-semibold tracking-tight">
                {icon.name}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs leading-5 text-muted-foreground">
                {collection?.name ?? icon.prefix}
                {locale === "zh" && icon.label ? ` · ${icon.label}` : ""}
              </DialogDescription>
            </DialogHeader>

            {error && (
              <Alert variant="destructive" className="mx-5 mt-4 w-auto sm:mx-6">
                <AlertDescription className="flex items-center gap-2 text-xs">
                  {t.previewError}
                  <Button variant="outline" size="xs" onClick={retry}>
                    {t.retryPreview}
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            <div className="grid sm:grid-cols-[224px_minmax(0,1fr)]">
              <section
                className="border-b border-border p-5 sm:border-b-0 sm:border-r"
                aria-label={t.preview}
              >
                <div className="icon-preview-board relative flex h-36 items-center justify-center overflow-hidden rounded-lg bg-muted/60 sm:h-48">
                  <span
                    aria-hidden="true"
                    className="icon-preview inline-flex items-center justify-center [&>svg]:h-full [&>svg]:w-full"
                    style={{ width: size, height: size, color }}
                    dangerouslySetInnerHTML={
                      preview ? { __html: preview } : undefined
                    }
                  >
                    {svg ? undefined : (
                      <Skeleton className="size-16 rounded-xl" />
                    )}
                  </span>
                  <span className="absolute bottom-2.5 right-3 font-mono text-[10px] text-muted-foreground">
                    {size} × {size}
                  </span>
                </div>
                <div className="mt-5">
                  <div className="mb-3 flex justify-between text-[11px] text-muted-foreground">
                    <Label htmlFor="preview-size" className="text-[11px]">
                      {t.size}
                    </Label>
                    <span className="font-mono">{size}px</span>
                  </div>
                  <Slider
                    id="preview-size"
                    aria-label={t.size}
                    min={24}
                    max={112}
                    step={4}
                    value={[size]}
                    onValueChange={([value]) => setSize(value)}
                  />
                </div>
                <div className="mt-5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {t.color}
                  </span>
                  <ToggleGroup
                    type="single"
                    value={color}
                    onValueChange={(value) => {
                      if (value) setColor(value);
                    }}
                    spacing={1}
                    aria-label={t.colors}
                  >
                    {previewColors.map((swatch) => (
                      <ToggleGroupItem
                        value={swatch}
                        key={swatch}
                        aria-label={
                          swatch === "currentColor"
                            ? t.defaultColor
                            : `${t.color} ${swatch}`
                        }
                        className="size-6 min-w-6 rounded-full border p-0 ring-offset-2 ring-offset-background data-[state=on]:ring-1 data-[state=on]:ring-primary"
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
                            "size-3 text-white",
                            swatch === "currentColor" && "dark:text-black",
                            color !== swatch && "invisible",
                          )}
                        />
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </div>
                {collection?.palette && (
                  <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                    {t.paletteNote}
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
                    variant="outline"
                    active={favorite}
                    onToggle={onFavorite}
                    label={`${favorite ? t.unfavorite : t.favorite} ${icon.id}`}
                  />
                </div>
              </section>

              <section className="min-w-0 p-5 sm:p-6" aria-label={t.usage}>
                <Tabs
                  value={format}
                  onValueChange={(value) => onFormatChange(value as CodeFormat)}
                >
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold">
                      <Code2 size={15} className="text-primary" />
                      {t.start}
                    </span>
                    <TabsList aria-label={t.format}>
                      <TabsTrigger value="go">Go</TabsTrigger>
                      <TabsTrigger value="tsx">TSX</TabsTrigger>
                      <TabsTrigger value="svg">SVG</TabsTrigger>
                    </TabsList>
                  </div>
                  <TabsContent value={format} className="min-w-0">
                    <CodeBlock size="sm">
                      <CodeBlockHeader>
                        <CodeBlockTitle className="font-mono">
                          {format === "go"
                            ? "main.go"
                            : format === "tsx"
                              ? "src/App.tsx"
                              : `${icon.name}.svg`}
                        </CodeBlockTitle>
                        <CodeBlockActions>
                          <CodeBlockCopyButton
                            key={`${icon.id}:${format}`}
                            value={code}
                            copyLabel={t.copyFull}
                            copiedLabel={t.copied}
                            disabled={format === "svg" && !svg}
                            onCopy={() =>
                              toast.success(
                                `${format.toUpperCase()} ${t.codeCopied}`,
                                { duration: 1800 },
                              )
                            }
                            onCopyError={clipboardError}
                          />
                        </CodeBlockActions>
                      </CodeBlockHeader>
                      <CodeBlockContent
                        aria-label={`${format.toUpperCase()} ${t.codePreview}`}
                        className="max-h-80 min-h-44 selection:bg-primary/20"
                      >
                        {lines.map((line, index) => (
                          <CodeBlockLine key={index}>{line}</CodeBlockLine>
                        ))}
                      </CodeBlockContent>
                    </CodeBlock>
                    {command && (
                      <div className="mt-4">
                        <p className="mb-2 flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
                          <Package size={12} />
                          {format === "go" ? t.install : t.generate}
                        </p>
                        <CodeBlock size="sm">
                          <CodeBlockActions>
                            <CodeBlockCopyButton
                              key={`${icon.id}:command:${format}`}
                              value={command}
                              copyLabel={t.copyCommand}
                              copiedLabel={t.copied}
                              onCopy={() =>
                                toast.success(t.commandCopied, {
                                  duration: 1800,
                                })
                              }
                              onCopyError={clipboardError}
                            />
                          </CodeBlockActions>
                          <CodeBlockContent
                            wrap
                            aria-label={
                              format === "go" ? t.install : t.generate
                            }
                            className="pr-10 text-[11px] text-muted-foreground"
                          >
                            {command}
                          </CodeBlockContent>
                        </CodeBlock>
                        {format === "tsx" && (
                          <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
                            {t.tsxLocation}
                          </p>
                        )}
                      </div>
                    )}
                    {format === "tsx" && (
                      <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                        {t.tsxColor}
                      </p>
                    )}
                    {format === "svg" && (
                      <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                        {t.svgNote}
                      </p>
                    )}
                  </TabsContent>
                </Tabs>
              </section>
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-5 py-4 text-[11px] text-muted-foreground sm:px-6">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={12} />
                  {collection?.license.title ?? t.licenseFallback}
                </span>
                {collection?.author.name && (
                  <span>by {collection.author.name}</span>
                )}
                {collection?.subset && (
                  <Badge variant="secondary">{t.subset}</Badge>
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
                    {t.license}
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
                    {t.terms}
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
                    {t.attribution}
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
                    {t.source} {collection?.source.commit.slice(0, 8)}
                    <ExternalLink size={10} />
                  </a>
                )}
              </div>
            </footer>
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t.close}
                className="absolute right-4 top-4 bg-secondary"
              >
                <X />
              </Button>
            </DialogClose>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
