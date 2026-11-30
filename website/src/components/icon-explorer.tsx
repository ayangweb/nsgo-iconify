"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTheme } from "next-themes";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronDown,
  Code2,
  Command,
  GitFork,
  Grid2X2,
  Heart,
  Layers3,
  LoaderCircle,
  Menu,
  Moon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { IconCard } from "@/components/icon-card";
import { IconDetail } from "@/components/icon-detail";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { Button } from "@/components/ui/button";
import { useFavorites } from "@/hooks/use-favorites";
import { useIconSearch } from "@/hooks/use-icon-search";
import { useSvgData } from "@/hooks/use-svg-data";
import {
  decodeIcon,
  type CodeFormat,
  type IconRecord,
  type Manifest,
  type SearchShard,
} from "@/lib/types";

const nf = new Intl.NumberFormat("en-US");
const suggestions = ["搜索", "用户", "箭头", "文件夹", "天气", "heart"];
const categoryLabels: Record<string, string> = {
  "UI 16px / 32px": "界面 · 16/32px",
  "UI 16px": "界面 · 16px",
  "UI 20px": "界面 · 20px",
  "UI 24px": "界面 · 24px",
  "UI 32px": "界面 · 32px",
  "UI 48px": "界面 · 48px",
  "UI 64px": "界面 · 64px",
  "UI 96px": "界面 · 96px",
  General: "通用图标",
  Logos: "品牌标志",
  Emoji: "表情符号",
  Flags: "旗帜",
  Thematic: "主题图标",
  Material: "Material",
  Other: "其他图标",
};

function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand ${small ? "brand-small" : ""}`}>
      <span className="brand-symbol" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </span>
      <span>
        NSGo <strong>Iconify</strong>
      </span>
    </span>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="切换明暗主题"
      title="切换明暗主题"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Sun className="theme-sun size-[18px]" />
      <Moon className="theme-moon size-[18px]" />
    </Button>
  );
}

export function IconExplorer({ manifest }: { manifest: Manifest }) {
  const [query, setQuery] = useState("");
  const [prefix, setPrefix] = useState("");
  const [category, setCategory] = useState("");
  const [collectionQuery, setCollectionQuery] = useState("");
  const [view, setView] = useState<"all" | "favorites">("all");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selected, setSelected] = useState<IconRecord | null>(null);
  const [format, setFormat] = useState<CodeFormat>("go");
  const [locationReady, setLocationReady] = useState(false);
  const [columns, setColumns] = useState(7);
  const searchInput = useRef<HTMLInputElement>(null);
  const scrollElement = useRef<HTMLDivElement>(null);
  const {
    favorites,
    toggle,
    ready: favoritesReady,
    error: favoritesError,
  } = useFavorites();
  const results = useIconSearch(
    manifest,
    query,
    prefix,
    view === "favorites",
    favorites,
    category,
  );
  const collectionMap = useMemo(
    () =>
      new Map(
        manifest.collections.map((collection) => [
          collection.prefix,
          collection,
        ]),
      ),
    [manifest],
  );
  const currentCollection = collectionMap.get(prefix);
  const categories = useMemo(
    () =>
      [
        ...new Set(
          manifest.collections.map((collection) => collection.category),
        ),
      ].sort(),
    [manifest],
  );
  const collections = useMemo(
    () =>
      manifest.collections.filter(
        (collection) =>
          (!category || collection.category === category) &&
          `${collection.name} ${collection.prefix}`
            .toLowerCase()
            .includes(collectionQuery.toLowerCase()),
      ),
    [manifest, category, collectionQuery],
  );

  // TanStack Virtual deliberately exposes mutable measurement methods.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: Math.ceil(results.icons.length / columns),
    getScrollElement: () => scrollElement.current,
    estimateSize: () => 140,
    overscan: 3,
    initialRect: { width: 1000, height: 500 },
  });
  const virtualRows = virtualizer.getVirtualItems();
  const visibleIcons = useMemo(() => {
    const visible = virtualRows.flatMap((row) =>
      results.icons.slice(row.index * columns, (row.index + 1) * columns),
    );
    return selected ? [...visible, selected] : visible;
  }, [virtualRows, results.icons, columns, selected]);
  const { svgs, error: svgError, retry: retrySvg } = useSvgData(visibleIcons);

  useEffect(() => {
    const element = scrollElement.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setColumns(
        Math.max(
          2,
          Math.min(10, Math.floor((entry.contentRect.width + 12) / 124)),
        ),
      ),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    virtualizer.measure();
    // Resize measurement only; query resets happen below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns]);

  useEffect(() => {
    scrollElement.current?.scrollTo({ top: 0 });
  }, [query, prefix, category, view]);

  const lastRow = virtualRows.at(-1)?.index ?? 0;
  const { hasMore, loading: searchLoading, loadMore } = results;
  useEffect(() => {
    if (
      hasMore &&
      !searchLoading &&
      lastRow >= Math.ceil(results.icons.length / columns) - 4
    )
      loadMore();
  }, [
    lastRow,
    hasMore,
    searchLoading,
    results.icons.length,
    loadMore,
    columns,
  ]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      const editing =
        target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (
        (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) ||
        (event.key === "/" && !editing && !selected)
      ) {
        event.preventDefault();
        searchInput.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    setQuery((params.get("q") || "").slice(0, 160));
    const initialPrefix = params.get("set") || "";
    if (collectionMap.has(initialPrefix)) setPrefix(initialPrefix);
    if (params.get("view") === "favorites") setView("favorites");
    const initialCategory = params.get("category") || "";
    if (categories.includes(initialCategory)) setCategory(initialCategory);
    const id = params.get("icon");
    if (id) {
      const collection = collectionMap.get(id.split(":")[0]);
      if (collection)
        fetch(collection.index)
          .then(async (response) => {
            if (!response.ok) return;
            const data = (await response.json()) as SearchShard;
            const tuple = data.icons.find(
              (icon) => `${collection.prefix}:${icon[0]}` === id,
            );
            if (active && tuple)
              setSelected(decodeIcon(tuple, collection, manifest.concepts));
          })
          .catch(() => {});
    }
    setLocationReady(true);
    return () => {
      active = false;
    };
  }, [collectionMap, categories, manifest.concepts]);

  useEffect(() => {
    if (!locationReady) return;
    const timeout = setTimeout(() => {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (prefix) params.set("set", prefix);
      if (category) params.set("category", category);
      if (view === "favorites") params.set("view", "favorites");
      if (selected) params.set("icon", selected.id);
      const search = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${search ? `?${search}` : ""}`,
      );
    }, 180);
    return () => clearTimeout(timeout);
  }, [locationReady, query, prefix, category, view, selected]);

  const chooseCollection = useCallback((next: string) => {
    setPrefix(next);
    setSidebarOpen(false);
  }, []);
  const resetFilters = () => {
    setQuery("");
    setPrefix("");
    setCategory("");
    setCollectionQuery("");
  };
  const changeView = (next: "all" | "favorites") => {
    setView(next);
    setSidebarOpen(false);
  };
  const title =
    view === "favorites"
      ? "你的灵感收藏夹"
      : currentCollection?.name || "探索全部图标";
  const filtered = !!query || !!prefix || !!category;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#icon-results">
        跳到图标结果
      </a>
      <header className="site-header">
        <Link
          href="/"
          className="brand-link"
          aria-label="NSGo Iconify 首页"
          onClick={() => {
            resetFilters();
            setView("all");
          }}
        >
          <Brand />
        </Link>
        <span className="header-divider" />
        <span className="header-caption">图标，触手可及。</span>
        <nav aria-label="主导航" className="header-nav">
          <button
            onClick={() => changeView("all")}
            aria-current={view === "all" ? "page" : undefined}
            className={view === "all" ? "nav-item active" : "nav-item"}
          >
            探索图标
          </button>
          <button
            onClick={() => changeView("favorites")}
            aria-current={view === "favorites" ? "page" : undefined}
            className={view === "favorites" ? "nav-item active" : "nav-item"}
          >
            <Heart size={15} />
            我的收藏
            {favoritesReady && favorites.size > 0 && (
              <span className="nav-count">{favorites.size}</span>
            )}
          </button>
        </nav>
        <div className="header-actions">
          <a
            className="docs-link"
            href="https://github.com/ayangweb/nsgo-iconify#installation-and-usage"
            target="_blank"
            rel="noreferrer"
          >
            使用文档
            <ArrowUpRight size={13} />
          </a>
          <a
            href="https://github.com/ayangweb/nsgo-iconify"
            target="_blank"
            rel="noreferrer"
            className="icon-link"
            aria-label="GitHub 仓库"
          >
            <GitFork size={19} />
          </a>
          <span className="header-divider" />
          <ThemeToggle />
        </div>
      </header>

      <div className="workspace">
        {sidebarOpen && (
          <button
            className="sidebar-backdrop"
            aria-label="关闭图标集菜单"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        <aside
          className={`sidebar ${sidebarOpen ? "is-open" : ""}`}
          aria-label="图标集筛选"
        >
          <div className="sidebar-heading">
            <span className="eyebrow">YOUR ICON WORKSPACE</span>
            <button
              className="mobile-close"
              onClick={() => setSidebarOpen(false)}
              aria-label="关闭菜单"
            >
              <X size={19} />
            </button>
          </div>
          <button
            className={`sidebar-main-item ${view === "all" && !prefix && !category ? "selected" : ""}`}
            onClick={() => {
              changeView("all");
              setPrefix("");
              setCategory("");
            }}
          >
            <Grid2X2 size={17} />
            <span>全部图标</span>
            <span className="sidebar-badge">
              {Math.floor(manifest.totalIcons / 1000)}k
            </span>
          </button>
          <button
            className={`sidebar-main-item ${view === "favorites" ? "selected" : ""}`}
            onClick={() => changeView("favorites")}
          >
            <Heart size={17} />
            <span>我的收藏</span>
            <span className="sidebar-badge">
              {favoritesReady ? favorites.size : "—"}
            </span>
          </button>
          <div className="collection-heading">
            <span>图标集</span>
            <span>{manifest.collections.length}</span>
          </div>
          <label className="collection-search">
            <Search size={14} />
            <input
              aria-label="搜索图标集"
              placeholder="查找图标集…"
              value={collectionQuery}
              onChange={(event) => setCollectionQuery(event.target.value)}
            />
            {collectionQuery && (
              <button
                aria-label="清空图标集搜索"
                onClick={() => setCollectionQuery("")}
              >
                <X size={13} />
              </button>
            )}
          </label>
          <div className="collection-list">
            {collections.length === 0 ? (
              <p className="collection-empty">没有匹配的图标集</p>
            ) : (
              collections.map((collection) => (
                <button
                  key={collection.prefix}
                  title={`${collection.name} · ${nf.format(collection.count)} 个图标${collection.subset ? " · 兼容子集" : ""}`}
                  className={`collection-item ${prefix === collection.prefix ? "selected" : ""}`}
                  onClick={() => chooseCollection(collection.prefix)}
                >
                  <span
                    className={`collection-avatar ${collection.palette ? "colored" : ""}`}
                  >
                    {collection.name.slice(0, 1)}
                  </span>
                  <span className="collection-name">{collection.name}</span>
                  <span className="collection-count">
                    {nf.format(collection.count)}
                  </span>
                  {prefix === collection.prefix && <Check size={13} />}
                </button>
              ))
            )}
          </div>
          <div className="sidebar-footer">
            <span className="status-dot" />
            <span>开源图标 · 本地优先</span>
            <a
              href="https://github.com/ayangweb/nsgo-iconify"
              target="_blank"
              rel="noreferrer"
              aria-label="访问源代码"
            >
              <ArrowUpRight size={14} />
            </a>
          </div>
        </aside>

        <main className="main-content">
          <section className="intro-section" aria-labelledby="page-title">
            <div className="intro-copy">
              <div className="intro-kicker">
                <span className="kicker-line" />
                SMALL ICONS. BIG POSSIBILITIES.
              </div>
              <h1 id="page-title">
                为下一个灵感，<span>找到图标。</span>
              </h1>
              <p>从一个小图标，到一个好作品。为 Go 与 NSGo TSX 而准备。</p>
              <div className="intro-stats">
                <span>
                  <Layers3 size={14} />
                  <strong>
                    <NumberTicker value={manifest.collections.length} />
                  </strong>
                  个图标集
                </span>
                <span className="stat-divider" />
                <span>
                  <Box size={14} />
                  <strong>{nf.format(manifest.totalIcons)}</strong>个图标
                </span>
                <span className="availability">
                  <span className="status-dot" />
                  随时可用
                </span>
              </div>
            </div>
            <div className="intro-art" aria-hidden="true">
              <div className="art-dots" />
              <div className="art-orbit orbit-one" />
              <div className="art-tile tile-back">
                <Command size={36} strokeWidth={1.5} />
              </div>
              <div className="art-tile tile-front">
                <Sparkles size={48} strokeWidth={1.3} />
              </div>
              <div className="art-tile tile-side">
                <Code2 size={27} strokeWidth={1.5} />
              </div>
              <span className="art-label">
                made for your next idea <ArrowUpRight size={12} />
              </span>
              <span className="art-cross cross-one">+</span>
              <span className="art-cross cross-two">+</span>
            </div>
          </section>

          <section className="search-section" aria-label="图标搜索">
            <div className="primary-search">
              <Search size={22} strokeWidth={1.7} />
              <input
                ref={searchInput}
                type="search"
                aria-label="搜索图标"
                placeholder="搜索图标，试试「搜索」「用户」或 arrow…"
                maxLength={160}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              {query ? (
                <button
                  aria-label="清空搜索"
                  onClick={() => {
                    setQuery("");
                    searchInput.current?.focus();
                  }}
                >
                  <X size={18} />
                </button>
              ) : (
                <kbd>
                  <Command size={12} />K
                </kbd>
              )}
              {results.loading && (
                <LoaderCircle
                  className="search-spinner"
                  size={17}
                  aria-label="搜索中"
                />
              )}
            </div>
            <div className="search-bottom">
              <div className="suggestions">
                <span>试试搜索</span>
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    className={query === suggestion ? "active" : ""}
                    onClick={() => setQuery(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              <span className="search-hint">中文语义 · 英文 · 模糊匹配</span>
            </div>
          </section>

          <section className="results-section" aria-labelledby="results-title">
            <div className="results-toolbar">
              <div className="results-heading">
                <button
                  className="mobile-menu"
                  aria-label="打开图标集筛选"
                  onClick={() => setSidebarOpen(true)}
                >
                  <Menu size={18} />
                </button>
                <h2 id="results-title">{title}</h2>
                <span className="result-number" data-testid="result-count">
                  {nf.format(results.total)}
                </span>
                {results.loading && (
                  <span className="sr-only" role="status">
                    正在搜索
                  </span>
                )}
              </div>
              <div className="result-controls">
                <label className="category-select">
                  <SlidersHorizontal size={14} />
                  <select
                    aria-label="图标分类"
                    value={category}
                    onChange={(event) => {
                      setCategory(event.target.value);
                      setPrefix("");
                    }}
                  >
                    <option value="">全部分类</option>
                    {categories.map((item) => (
                      <option key={item} value={item}>
                        {categoryLabels[item] || item}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={12} />
                </label>
                <div className="format-switch" aria-label="默认复制格式">
                  {(["go", "tsx", "svg"] as const).map((item) => (
                    <button
                      key={item}
                      aria-pressed={format === item}
                      onClick={() => setFormat(item)}
                    >
                      {item === "go" ? "Go" : item.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {(filtered || currentCollection) && (
              <div className="active-filters">
                {prefix && (
                  <button onClick={() => setPrefix("")}>
                    {currentCollection?.name || prefix}
                    <X size={12} />
                  </button>
                )}
                {category && (
                  <button onClick={() => setCategory("")}>
                    {categoryLabels[category] || category}
                    <X size={12} />
                  </button>
                )}
                {query && <span>匹配「{query}」</span>}
                <button className="clear-filters" onClick={resetFilters}>
                  清空筛选
                </button>
              </div>
            )}
            {currentCollection?.subset && (
              <div className="inline-notice">
                当前展示经 NSGo 验证的兼容子集，不代表上游完整图标集。
                <a
                  href={currentCollection.attribution}
                  target="_blank"
                  rel="noreferrer"
                >
                  查看来源 <ArrowUpRight size={12} />
                </a>
              </div>
            )}
            {favoritesError && (
              <div className="inline-notice warning" role="status">
                {favoritesError}
              </div>
            )}
            {results.error && (
              <div className="inline-notice warning" role="alert">
                {results.error}
                <button onClick={results.retry}>重试加载</button>
              </div>
            )}
            {svgError && (
              <div className="inline-notice warning" role="alert">
                部分图标预览加载失败。
                <button onClick={retrySvg}>重试预览</button>
              </div>
            )}

            <div
              className="grid-scroll"
              ref={scrollElement}
              id="icon-results"
              tabIndex={0}
              aria-label="图标结果列表"
              aria-busy={results.loading && results.icons.length === 0}
            >
              {results.icons.length > 0 ? (
                <motion.div
                  className="virtual-grid"
                  initial={false}
                  animate={{ opacity: results.loading ? 0.65 : 1 }}
                  transition={{ duration: 0.15 }}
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
                      {results.icons
                        .slice(row.index * columns, (row.index + 1) * columns)
                        .map((icon) => (
                          <IconCard
                            key={icon.id}
                            icon={icon}
                            svg={svgs[icon.id]}
                            favorite={favorites.has(icon.id)}
                            onFavorite={() => toggle(icon.id)}
                            onSelect={() => setSelected(icon)}
                            query={query}
                          />
                        ))}
                    </div>
                  ))}
                </motion.div>
              ) : results.loading || results.pending ? (
                <div
                  className="skeleton-grid"
                  style={{
                    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                  }}
                  aria-label="正在载入图标"
                >
                  {Array.from({ length: columns * 3 }, (_, i) => (
                    <div className="skeleton-card" key={i}>
                      <span />
                      <i />
                      <i />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <span className="empty-icon">
                    {view === "favorites" ? (
                      <Heart size={30} strokeWidth={1.3} />
                    ) : (
                      <Search size={30} strokeWidth={1.3} />
                    )}
                  </span>
                  <h3>
                    {view === "favorites" && favorites.size === 0
                      ? "把喜欢的图标，留在这里"
                      : "还没有找到合适的图标"}
                  </h3>
                  <p>
                    {view === "favorites" && favorites.size === 0
                      ? "点击图标右上角的爱心，创建属于你的灵感收藏。"
                      : "试试更简短的关键词，或清除图标集与分类筛选。"}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      resetFilters();
                      if (!favorites.size) setView("all");
                    }}
                  >
                    {view === "favorites" && !favorites.size
                      ? "去发现图标"
                      : "清空筛选"}
                    <ArrowRight size={14} />
                  </Button>
                </div>
              )}
              {results.hasMore && !results.loading && (
                <button className="load-more" onClick={results.loadMore}>
                  继续加载图标
                  <ArrowDown size={14} />
                </button>
              )}
            </div>
            <footer className="results-footer">
              <span className="index-status" role="status">
                {results.indexing ? (
                  <>
                    <LoaderCircle size={12} className="animate-spin" />
                    索引加载中 {Math.round(results.progress * 100)}%
                  </>
                ) : (
                  <>
                    <span className="status-dot" />
                    {query ? "已完成本地搜索" : "为你的下一个作品，寻找灵感"}
                  </>
                )}
              </span>
              <span className="footer-tip">
                {view === "favorites"
                  ? "收藏保存在当前浏览器"
                  : "点击图标，预览并复制代码"}
                <span>↵</span>
              </span>
            </footer>
          </section>
        </main>
      </div>
      <IconDetail
        icon={selected}
        collection={selected ? collectionMap.get(selected.prefix) : undefined}
        svg={selected ? svgs[selected.id] : undefined}
        favorite={!!selected && favorites.has(selected.id)}
        onFavorite={() => {
          if (selected) toggle(selected.id);
        }}
        onClose={() => setSelected(null)}
        format={format}
        onFormatChange={setFormat}
      />
    </div>
  );
}
