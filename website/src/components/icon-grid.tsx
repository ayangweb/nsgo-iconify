"use client";

import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown } from "lucide-react";
import { IconCard } from "@/components/icon-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSvgData } from "@/hooks/use-svg-data";
import type { CodeFormat, IconRecord } from "@/lib/types";

interface IconGridProps {
  icons: IconRecord[];
  active: boolean;
  loading: boolean;
  pending: boolean;
  hasMore: boolean;
  loadMore: () => void;
  resetKey: string;
  favorites: Set<string>;
  onFavorite: (id: string) => void;
  onSelect: (icon: IconRecord, trigger: HTMLButtonElement) => void;
  onCopy: (icon: IconRecord, svg?: string) => Promise<boolean>;
  query: string;
  locale: "zh" | "en";
  showCollection: boolean;
  format: CodeFormat;
  labels: {
    results: string;
    loading: string;
    more: string;
    previewError: string;
    retryPreview: string;
  };
  emptyState: ReactNode;
}

// Keep scrolling and preview arrivals inside this boundary. Neither should
// reconcile the page header or the full collection navigation.
export const IconGrid = memo(function IconGrid({
  icons,
  active,
  loading,
  pending,
  hasMore,
  loadMore,
  resetKey,
  favorites,
  onFavorite,
  onSelect,
  onCopy,
  query,
  locale,
  showCollection,
  format,
  labels,
  emptyState,
}: IconGridProps) {
  const scrollElement = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(7);
  const rowCount = Math.ceil(icons.length / columns);
  // Fixed-height rows need no per-card measurements or measurement resets.
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollElement.current,
    estimateSize: () => 116,
    overscan: 3,
    initialRect: { width: 1000, height: 500 },
    enabled: active,
  });
  const virtualRows = virtualizer.getVirtualItems();
  const visibleIcons = useMemo(
    () =>
      virtualRows.flatMap((row) =>
        icons.slice(row.index * columns, (row.index + 1) * columns),
      ),
    [virtualRows, icons, columns],
  );
  const { svgs, error, retry } = useSvgData(visibleIcons);

  useEffect(() => {
    const element = scrollElement.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      // A hidden result tab has no width. Preserve its last useful layout.
      if (!entry.contentRect.width) return;
      setColumns(
        Math.max(2, Math.min(16, Math.floor((entry.contentRect.width + 8) / 112))),
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    // Reset before painting a new filter, including when leaving a deep page.
    virtualizer.scrollToOffset(0);
  }, [resetKey, virtualizer]);

  const lastRow = virtualRows.at(-1)?.index ?? 0;
  useEffect(() => {
    if (active && hasMore && !loading && lastRow >= rowCount - 4) loadMore();
  }, [active, hasMore, loading, lastRow, rowCount, loadMore]);

  return (
    <>
      {error && active && (
        <Alert variant="destructive" className="inline-notice mb-2.5">
          <AlertDescription className="flex flex-wrap items-center gap-2 text-xs">
            {labels.previewError}
            <Button variant="outline" size="xs" onClick={retry}>
              {labels.retryPreview}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div
        className="grid-scroll"
        ref={scrollElement}
        id="icon-results"
        tabIndex={0}
        aria-label={labels.results}
        aria-busy={loading || pending}
      >
        {icons.length > 0 ? (
          <div
            className="virtual-grid"
            style={{ height: virtualizer.getTotalSize() }}
          >
            {virtualRows.map((row) => (
              <div
                key={row.key}
                className="virtual-row"
                style={{
                  transform: `translateY(${row.start}px)`,
                  gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                }}
              >
                {icons
                  .slice(row.index * columns, (row.index + 1) * columns)
                  .map((icon) => (
                    <IconCard
                      key={icon.id}
                      icon={icon}
                      svg={svgs[icon.id]}
                      favorite={favorites.has(icon.id)}
                      onFavorite={onFavorite}
                      onSelect={onSelect}
                      onCopy={onCopy}
                      query={query}
                      locale={locale}
                      showCollection={showCollection}
                      format={format}
                    />
                  ))}
              </div>
            ))}
          </div>
        ) : loading || pending ? (
          <div
            className="skeleton-grid"
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
            aria-label={labels.loading}
          >
            {Array.from({ length: columns * 5 }, (_, index) => (
              <div
                className="flex h-[108px] flex-col items-center justify-center gap-3.5"
                key={index}
              >
                <Skeleton className="size-7" />
                <Skeleton className="h-2 w-3/5" />
              </div>
            ))}
          </div>
        ) : emptyState}
        {hasMore && !loading && (
          <Button
            variant="secondary"
            className="mx-auto my-4 flex"
            onClick={loadMore}
          >
            {labels.more}
            <ArrowDown />
          </Button>
        )}
      </div>
    </>
  );
});
