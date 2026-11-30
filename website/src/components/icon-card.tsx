"use client";

import {
  memo,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
import { Check, Copy } from "lucide-react";
import type { CodeFormat, IconRecord } from "@/lib/types";
import { FavoriteButton } from "@/components/favorite-button";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { svgForPreview } from "@/lib/svg-preview";
import { highlightParts } from "@/lib/search";
import { cn } from "cn";

interface IconCardProps {
  icon: IconRecord;
  svg?: string;
  favorite: boolean;
  onFavorite: (id: string) => void;
  onSelect: (icon: IconRecord, trigger: HTMLButtonElement) => void;
  query?: string;
  locale?: "zh" | "en";
  showCollection?: boolean;
  format?: CodeFormat;
  onCopy?: (icon: IconRecord, svg?: string) => Promise<boolean>;
}

function HighlightName({ text, query }: { text: string; query?: string }) {
  if (!query?.trim() || query.length > 120) return <>{text}</>;
  return (
    <>
      {highlightParts(text, query).map((part, index) =>
        part.match ? (
          <mark key={index} className="rounded-sm bg-primary/15 text-primary">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

export const IconCard = memo(function IconCard({
  icon,
  svg,
  favorite,
  onFavorite,
  onSelect,
  query,
  locale = "zh",
  showCollection = true,
  format = "go",
  onCopy,
}: IconCardProps) {
  const instance = useId();
  const preview = useMemo(
    () => (svg ? svgForPreview(svg, instance) : undefined),
    [svg, instance],
  );
  const chineseMatch =
    !!query &&
    /[\u4e00-\u9fff]/.test(query) &&
    highlightParts(icon.label, query).some((part) => part.match);
  const [copied, setCopied] = useState<{
    id: string;
    format: CodeFormat;
  } | null>(null);
  const [copying, setCopying] = useState(false);
  const isCopied = copied?.id === icon.id && copied.format === format;
  const formatLabel = format === "go" ? "Go" : format.toUpperCase();
  const copyLabel = isCopied
    ? `${locale === "zh" ? "已复制" : "Copied"} ${icon.id}`
    : locale === "zh"
      ? `复制 ${formatLabel} 代码 ${icon.id}`
      : `Copy ${formatLabel} code for ${icon.id}`;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    if (!onCopy || copying) return;
    setCopying(true);
    try {
      if (await onCopy(icon, svg)) setCopied({ id: icon.id, format });
    } finally {
      setCopying(false);
    }
  }

  return (
    <article className="icon-card group relative h-[108px] min-w-0 overflow-hidden rounded-lg transition-colors duration-150 hover:bg-muted/70 focus-within:bg-muted/70">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            aria-label={`${locale === "zh" ? "查看" : "View"} ${icon.id}`}
            onClick={(event) => onSelect(icon, event.currentTarget)}
            className="size-full flex-col justify-end gap-2 px-2 pb-2 pt-7 text-center hover:bg-transparent focus-visible:ring-inset"
          >
            <span
              aria-hidden="true"
              className="icon-preview flex size-8 shrink-0 items-center justify-center text-foreground [&>svg]:size-full!"
              dangerouslySetInnerHTML={
                preview ? { __html: preview } : undefined
              }
            >
              {svg ? undefined : <Skeleton className="size-6" />}
            </span>
            <span className="block h-[30px] w-full min-w-0 shrink-0">
              <span className="block truncate text-[11px] leading-4 text-foreground/85">
                <HighlightName text={icon.name} query={query} />
              </span>
              {(chineseMatch || showCollection) && (
                <span className="block truncate text-[10px] leading-3.5 text-muted-foreground">
                  {chineseMatch ? (
                    <HighlightName text={icon.label} query={query} />
                  ) : (
                    icon.prefix
                  )}
                </span>
              )}
            </span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{icon.id}</TooltipContent>
      </Tooltip>
      {onCopy && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={copyLabel}
              disabled={copying || (format === "svg" && !svg)}
              onClick={() => void copy()}
              className={cn(
                "absolute left-1 top-1 text-muted-foreground hover:bg-background",
                isCopied
                  ? "text-primary"
                  : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100",
              )}
            >
              {isCopied ? (
                <Check className="size-3.5" />
              ) : (
                <Copy className="size-3.5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{copyLabel}</TooltipContent>
        </Tooltip>
      )}
      <FavoriteButton
        size="icon-xs"
        active={favorite}
        onToggle={() => onFavorite(icon.id)}
        label={`${locale === "zh" ? (favorite ? "取消收藏" : "收藏") : favorite ? "Unfavorite" : "Favorite"} ${icon.id}`}
        className={cn(
          "absolute right-1 top-1",
          !favorite &&
            "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100",
        )}
      />
    </article>
  );
});
