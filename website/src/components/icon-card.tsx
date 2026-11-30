"use client";

import { memo, useId, useMemo } from "react";
import type { IconRecord } from "@/lib/types";
import { FavoriteButton } from "@/components/animate-ui/favorite-button";
import { svgForPreview } from "@/lib/svg-preview";
import { highlightParts } from "@/lib/search";

interface IconCardProps {
  icon: IconRecord;
  svg?: string;
  favorite: boolean;
  onFavorite: () => void;
  onSelect: () => void;
  query?: string;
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
  return (
    <article className="icon-card group relative h-32 overflow-hidden rounded-xl border border-border bg-card transition-[border-color,background-color,box-shadow] duration-150 hover:border-primary/40 hover:bg-primary/[0.025] hover:shadow-[0_4px_16px_-10px_rgba(22,124,85,0.3)] focus-within:border-primary/60">
      <button
        type="button"
        aria-label={`查看 ${icon.id}`}
        onClick={onSelect}
        className="flex size-full flex-col items-center justify-center gap-3 px-2 pb-3 pt-5 text-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50"
      >
        <span
          aria-hidden="true"
          className="icon-preview flex size-9 items-center justify-center text-foreground transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-110 motion-reduce:transform-none [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={preview ? { __html: preview } : undefined}
        >
          {svg ? undefined : (
            <span className="size-6 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
          )}
        </span>
        <span className="block w-full min-w-0">
          <span className="block truncate text-[11px] font-medium leading-4 text-foreground">
            <HighlightName text={icon.name} query={query} />
          </span>
          <span className="mt-0.5 block truncate text-[10px] leading-3.5 text-muted-foreground">
            {chineseMatch ? (
              <HighlightName text={icon.label} query={query} />
            ) : (
              icon.prefix
            )}
          </span>
        </span>
      </button>
      <FavoriteButton
        active={favorite}
        onToggle={onFavorite}
        label={`${favorite ? "取消收藏" : "收藏"} ${icon.id}`}
        className={`absolute right-1 top-1 size-7 bg-card/80 backdrop-blur-sm ${favorite ? "" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100"}`}
      />
    </article>
  );
});
