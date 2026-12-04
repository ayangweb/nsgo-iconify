"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTranslations } from "next-intl";
import { ArrowDown } from "lucide-react";
import { IconCard } from "@/components/icon-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useLoadingProgress } from "@/hooks/use-loading-progress";
import { useSvgData, useSvgPrefetch } from "@/hooks/use-svg-data";
import type { SearchSnapshot } from "@/lib/icon-search-state";
import type { SvgChunk } from "@/lib/svg-data";
import type { CodeFormat, IconRecord } from "@/lib/types";

interface IconGridProps {
  icons: IconRecord[];
  resultKey: string;
  active: boolean;
  loading: boolean;
  failed: boolean;
  candidate: SearchSnapshot | null;
  onPrepared: (candidate: SearchSnapshot, status: "loading" | "error" | "ready") => void;
  hasMore: boolean;
  loadMore: () => void;
  resetKey: string;
  initialSvgChunks: Record<string, SvgChunk>;
  favorites: Set<string>;
  onFavorite: (id: string) => void;
  onSelect: (icon: IconRecord, trigger: HTMLButtonElement) => void;
  onCopy: (icon: IconRecord, svg?: string) => Promise<boolean>;
  query: string;
  showCollection: boolean;
  format: CodeFormat;
  emptyState: ReactNode;
}

const columnStyles = Array.from({ length: 16 }, (_, index) => ({
  gridColumn: index + 1,
}));

// Preview arrivals and scrolling stay inside this boundary, without updating
// the page header or collection navigation.
export const IconGrid = memo(function IconGrid({
  icons,
  resultKey,
  active,
  loading,
  failed,
  candidate,
  onPrepared,
  hasMore,
  loadMore,
  resetKey,
  initialSvgChunks,
  favorites,
  onFavorite,
  onSelect,
  onCopy,
  query,
  showCollection,
  format,
  emptyState,
}: IconGridProps) {
  const t = useTranslations("Explorer");
  const scrollElement = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(2);
  const [measured, setMeasured] = useState(false);
  // A ranked icon can move between virtual rows. Keep copy feedback here so
  // remounting its card does not erase a completed clipboard action.
  const [copied, setCopied] = useState<{ id: string; format: CodeFormat } | null>(null);
  const rowCount = Math.ceil(icons.length / columns);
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
    () => !measured
      ? icons.slice(0, 128)
      : virtualRows.flatMap((row) =>
          icons.slice(row.index * columns, (row.index + 1) * columns),
        ),
    [measured, virtualRows, icons, columns],
  );
  const shown = useSvgData(visibleIcons, initialSvgChunks);
  const isCurrent = resultKey === resetKey;
  const changingView = resultKey !== resetKey;
  const viewportRows = Math.ceil((virtualizer.scrollRect?.height ?? 500) / 116);
  // Prepare just the next visible viewport before committing a new result set.
  // Already visible content stays usable while its replacement is loading.
  const candidateIcons = useMemo(() => {
    if (!active || !candidate) return [];
    if (candidate.key !== resultKey || !measured)
      return candidate.icons.slice(0, Math.max(2, columns) * (viewportRows + 3));
    return virtualRows.flatMap((row) =>
      candidate.icons.slice(row.index * columns, (row.index + 1) * columns),
    );
  }, [active, candidate, resultKey, measured, columns, viewportRows, virtualRows]);
  const prepared = useSvgData(candidateIcons, initialSvgChunks);
  useLayoutEffect(() => {
    if (!active || !candidate) return;
    // Readiness is reported to the request coordinator. Only it can commit
    // title, total and records together after validating this exact candidate.
    onPrepared(candidate, prepared.error ? "error" : prepared.loading ? "loading" : "ready");
  }, [active, candidate, prepared.error, prepared.loading, onPrepared]);
  const lastRow = virtualRows.at(-1)?.index ?? 0;
  const ahead = useMemo(
    () => active && !changingView
      ? icons.slice((lastRow + 1) * columns, (lastRow + 1 + viewportRows * 2) * columns)
      : [],
    [active, changingView, icons, lastRow, columns, viewportRows],
  );
  useSvgPrefetch(ahead, initialSvgChunks);

  const previewError = shown.error || prepared.error;
  const scrolling = active && shown.loading && !shown.error;
  const busy = active && (loading || scrolling);
  useLoadingProgress(scrolling, resultKey);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const copyIcon = useCallback(async (record: IconRecord, value?: string) => {
    const success = await onCopy(record, value);
    if (success) setCopied({ id: record.id, format });
    return success;
  }, [onCopy, format]);

  useLayoutEffect(() => {
    const element = scrollElement.current;
    if (!element) return;
    const updateColumns = (width: number) => {
      if (!width) return;
      const nextColumns = Math.max(2, Math.min(16, Math.floor((width + 8) / 112)));
      setColumns((current) => current === nextColumns ? current : nextColumns);
      setMeasured(true);
    };
    // The horizontal gutter is padding on the scroller, so the content box —
    // not clientWidth — is the width the CSS grid actually fills.
    const contentWidth = () => {
      const styles = getComputedStyle(element);
      return (
        element.clientWidth -
        parseFloat(styles.paddingLeft) -
        parseFloat(styles.paddingRight)
      );
    };
    // The same CSS grid is used for SSR and hydration. Measure before the first
    // client paint, then switch to the bounded virtual viewport.
    updateColumns(contentWidth());
    const observer = new ResizeObserver(() => {
      updateColumns(contentWidth());
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    virtualizer.scrollToOffset(0);
  }, [resultKey, virtualizer]);

  useEffect(() => {
    if (active && isCurrent && hasMore && !loading && !candidate && lastRow >= rowCount - 4)
      loadMore();
  }, [active, isCurrent, hasMore, loading, candidate, lastRow, rowCount, loadMore]);

  function renderIcon(icon: IconRecord, column?: number) {
    const svg = shown.svgs[icon.id];
    if (!svg) return null;
    return (
      <IconCard
        key={icon.id}
        icon={icon}
        svg={svg}
        style={column === undefined ? undefined : columnStyles[column]}
        favorite={favorites.has(icon.id)}
        onFavorite={onFavorite}
        onSelect={onSelect}
        copied={copied?.id === icon.id && copied.format === format}
        onCopy={copyIcon}
        query={query}
        showCollection={showCollection}
        format={format}
      />
    );
  }

  return (
    <>
      {previewError && active && (
        <Alert variant="destructive" className="inline-notice mb-2.5">
          <AlertDescription className="flex flex-wrap items-center gap-2 text-xs">
            {t("previewError")}
            <Button variant="outline" size="xs" onClick={() => { shown.retry(); prepared.retry(); }}>
              {t("retryPreview")}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div
        className="grid-scroll"
        ref={scrollElement}
        id="icon-results"
        tabIndex={0}
        aria-label={t("results")}
        aria-busy={busy}
      >
        {icons.length > 0 ? (
          !measured ? (
            <div className="initial-grid">{visibleIcons.map((icon) => renderIcon(icon))}</div>
          ) : (
            <div className="virtual-grid" style={{ height: virtualizer.getTotalSize() }}>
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
                    .map((icon, column) => renderIcon(icon, column))}
                </div>
              ))}
            </div>
          )
        ) : !busy && !failed ? emptyState : null}
        {hasMore && !loading && !changingView && !candidate && (
          <Button variant="secondary" className="mx-auto my-4 flex" onClick={loadMore}>
            {t("more")}
            <ArrowDown />
          </Button>
        )}
      </div>
    </>
  );
});
