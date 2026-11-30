"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTheme } from "next-themes";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Command,
  GitFork,
  Grid2X2,
  Heart,
  Languages,
  LoaderCircle,
  Menu,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { IconCard } from "@/components/icon-card";
import { IconDetail } from "@/components/icon-detail";
import { generateCode } from "@/lib/codegen";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
type Locale = "zh" | "en";
const LOCALE_KEY = "nsgo-iconify:locale";
const messages = {
  zh: {
    skip: "跳到图标结果",
    home: "NSGo Iconify 首页",
    all: "全部图标",
    favorites: "我的收藏",
    navigation: "图标导航",
    collections: "图标集",
    filterCollections: "图标集筛选",
    searchCollections: "搜索图标集",
    collectionPlaceholder: "查找图标集…",
    clearCollections: "清空图标集搜索",
    noCollections: "没有匹配的图标集",
    closeMenu: "关闭菜单",
    openMenu: "打开图标集筛选",
    docs: "文档",
    github: "GitHub 仓库",
    theme: "切换明暗主题",
    search: "搜索图标",
    searchPlaceholder: "搜索图标，支持中文、英文与图标名称…",
    clearSearch: "清空搜索",
    searching: "搜索中",
    category: "图标分类",
    allCategories: "全部分类",
    copyAs: "复制为",
    format: "默认复制格式",
    clear: "清空筛选",
    clearCollection: "清除图标集筛选",
    subset: "当前展示经 NSGo 验证的兼容子集，不代表上游完整图标集。",
    source: "查看来源",
    retry: "重试加载",
    previewError: "部分图标预览加载失败。",
    retryPreview: "重试预览",
    results: "图标结果列表",
    loading: "正在载入图标",
    emptyFavorites: "还没有收藏图标",
    empty: "还没有找到合适的图标",
    favoriteHint: "点击图标上的爱心，保存常用图标。",
    emptyHint: "试试更简短的关键词，或清除图标集与分类筛选。",
    explore: "浏览全部图标",
    more: "继续加载图标",
    indexing: "索引加载中",
    ready: "索引就绪",
    temporaryFavorites: "收藏保存在当前浏览器",
    usage: "点击预览 · 悬停复制",
    clipboardError: "复制失败，请打开详情后选中代码手动复制。",
    searchError: "部分搜索索引加载失败，请重试。",
    storageError: "本地存储不可用，收藏仅保留在当前页面。",
  },
  en: {
    skip: "Skip to icons",
    home: "NSGo Iconify home",
    all: "All icons",
    favorites: "Favorites",
    navigation: "Icon navigation",
    collections: "Collections",
    filterCollections: "Filter collections",
    searchCollections: "Search collections",
    collectionPlaceholder: "Find a collection…",
    clearCollections: "Clear collection search",
    noCollections: "No matching collections",
    closeMenu: "Close menu",
    openMenu: "Open collection filters",
    docs: "Docs",
    github: "GitHub repository",
    theme: "Toggle color theme",
    search: "Search icons",
    searchPlaceholder: "Search icons by name or keyword…",
    clearSearch: "Clear search",
    searching: "Searching",
    category: "Icon category",
    allCategories: "All categories",
    copyAs: "Copy as",
    format: "Default copy format",
    clear: "Reset filters",
    clearCollection: "Clear collection filter",
    subset:
      "This is an NSGo-verified compatible subset of the upstream collection.",
    source: "View source",
    retry: "Retry loading",
    previewError: "Some icon previews failed to load.",
    retryPreview: "Retry previews",
    results: "Icon results",
    loading: "Loading icons",
    emptyFavorites: "No favorites yet",
    empty: "No icons found",
    favoriteHint: "Use the heart on an icon to save it here.",
    emptyHint:
      "Try a shorter keyword or reset your collection and category filters.",
    explore: "Browse all icons",
    more: "Load more icons",
    indexing: "Loading index",
    ready: "Index ready",
    temporaryFavorites: "Favorites stay in this browser",
    usage: "Click to preview · Hover to copy",
    clipboardError:
      "Copy failed. Open the icon details to copy the code manually.",
    searchError: "Some search indexes failed to load. Please retry.",
    storageError:
      "Local storage is unavailable. Favorites will only last for this session.",
  },
} as const;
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

function Brand() {
  return (
    <span className="brand">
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

function ThemeToggle({ label }: { label: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <Sun className="theme-sun" />
          <Moon className="theme-moon" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function IconExplorer({ manifest }: { manifest: Manifest }) {
  const [locale, setLocale] = useState<Locale>("zh");
  const t = messages[locale];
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
  const selectedTrigger = useRef<HTMLButtonElement | null>(null);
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
    estimateSize: () => 116,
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
          Math.min(16, Math.floor((entry.contentRect.width + 8) / 112)),
        ),
      ),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 821px)");
    const onChange = () => {
      if (desktop.matches) setSidebarOpen(false);
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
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
      if (selected || sidebarOpen) return;
      const target = event.target as HTMLElement;
      const editing =
        target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (
        (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) ||
        (event.key === "/" && !editing)
      ) {
        event.preventDefault();
        searchInput.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, sidebarOpen]);

  useEffect(() => {
    let active = true;
    try {
      if (localStorage.getItem(LOCALE_KEY) === "en") setLocale("en");
    } catch {
      // Language switching still works when storage is unavailable.
    }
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
    view === "favorites" ? t.favorites : currentCollection?.name || t.all;
  const filtered = !!query || !!prefix || !!category;
  const categoryLabel = (value: string) =>
    locale === "zh" ? categoryLabels[value] || value : value;

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  }, [locale]);

  function toggleLocale() {
    const next = locale === "zh" ? "en" : "zh";
    setLocale(next);
    try {
      localStorage.setItem(LOCALE_KEY, next);
    } catch {
      // Persistence is optional; keep the current page usable.
    }
  }

  async function copyIcon(icon: IconRecord): Promise<boolean> {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      const svg = svgs[icon.id];
      if (format === "svg" && !svg) return false;
      await navigator.clipboard.writeText(generateCode(icon, format, svg));
      return true;
    } catch {
      toast.error(t.clipboardError);
      return false;
    }
  }

  const sidebarContent = (
    <>
      <nav aria-label={t.navigation} className="workspace-nav">
        <Button
          variant="ghost"
          className="justify-start text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
          aria-current={view === "all" ? "page" : undefined}
          onClick={() => {
            changeView("all");
            setPrefix("");
            setCategory("");
          }}
        >
          <Grid2X2 />
          <span>{t.all}</span>
        </Button>
        <Button
          variant="ghost"
          className="justify-start text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
          aria-current={view === "favorites" ? "page" : undefined}
          onClick={() => changeView("favorites")}
        >
          <Heart />
          <span>{t.favorites}</span>
          {favoritesReady && favorites.size > 0 && (
            <Badge variant="secondary" className="ml-auto tabular-nums">
              {nf.format(favorites.size)}
            </Badge>
          )}
        </Button>
      </nav>
      <div className="collection-heading">
        <span>{t.collections}</span>
        <span>{manifest.collections.length}</span>
      </div>
      <InputGroup className="collection-search mb-2.5 h-8 shrink-0 bg-background">
        <InputGroupInput
          aria-label={t.searchCollections}
          placeholder={t.collectionPlaceholder}
          value={collectionQuery}
          onChange={(event) => setCollectionQuery(event.target.value)}
          className="text-xs"
        />
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        {collectionQuery && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label={t.clearCollections}
              onClick={() => setCollectionQuery("")}
            >
              <X />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
      <div className="collection-list">
        {collections.length === 0 ? (
          <p className="collection-empty">{t.noCollections}</p>
        ) : (
          collections.map((collection) => (
            <Tooltip key={collection.prefix}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  className="collection-item w-full justify-start gap-2 text-xs font-normal text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                  aria-pressed={prefix === collection.prefix}
                  onClick={() =>
                    chooseCollection(
                      prefix === collection.prefix ? "" : collection.prefix,
                    )
                  }
                >
                  <span className="truncate">{collection.name}</span>
                  <span className="ml-auto text-[10px] tabular-nums opacity-75">
                    {nf.format(collection.count)}
                  </span>
                  {prefix === collection.prefix && <Check className="size-3" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {collection.name} · {nf.format(collection.count)}{" "}
                {locale === "zh" ? "个图标" : "icons"}
                {collection.subset
                  ? locale === "zh"
                    ? " · 兼容子集"
                    : " · compatible subset"
                  : ""}
              </TooltipContent>
            </Tooltip>
          ))
        )}
      </div>
    </>
  );

  return (
    <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <div className="app-shell">
        <a className="skip-link" href="#icon-results">
          {t.skip}
        </a>
        <header className="site-header">
          <div className="header-brand">
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="mobile-menu"
                aria-label={t.openMenu}
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <Link
              href="/"
              className="brand-link"
              aria-label={t.home}
              onClick={() => {
                resetFilters();
                setView("all");
              }}
            >
              <Brand />
            </Link>
          </div>
          <InputGroup
            className="primary-search h-10 bg-muted dark:bg-muted focus-within:bg-background dark:focus-within:bg-background"
            role="search"
            aria-label={t.search}
          >
            <InputGroupInput
              ref={searchInput}
              type="search"
              aria-label={t.search}
              placeholder={t.searchPlaceholder}
              maxLength={160}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupAddon align="inline-end">
              {results.loading && (
                <LoaderCircle
                  className="animate-spin"
                  aria-label={t.searching}
                />
              )}
              {query ? (
                <InputGroupButton
                  size="icon-xs"
                  aria-label={t.clearSearch}
                  onClick={() => {
                    setQuery("");
                    searchInput.current?.focus();
                  }}
                >
                  <X />
                </InputGroupButton>
              ) : (
                <Kbd className="hidden sm:inline-flex">
                  <Command />K
                </Kbd>
              )}
            </InputGroupAddon>
          </InputGroup>
          <div className="header-actions">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" asChild>
                  <a
                    aria-label={t.docs}
                    href="https://github.com/ayangweb/nsgo-iconify#installation-and-usage"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <BookOpen />
                    <span className="hidden sm:inline">{t.docs}</span>
                  </a>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t.docs}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" asChild>
                  <a
                    href="https://github.com/ayangweb/nsgo-iconify"
                    target="_blank"
                    rel="noreferrer"
                    aria-label={t.github}
                  >
                    <GitFork />
                  </a>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t.github}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={toggleLocale}
                  aria-label={
                    locale === "zh" ? "切换为英文" : "Switch to Chinese"
                  }
                >
                  <Languages className="hidden sm:inline" />
                  <span>{locale === "zh" ? "EN" : "中"}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {locale === "zh" ? "English" : "简体中文"}
              </TooltipContent>
            </Tooltip>
            <ThemeToggle label={t.theme} />
          </div>
        </header>

        <div className="workspace">
          <aside
            className="sidebar desktop-sidebar"
            aria-label={t.filterCollections}
          >
            {sidebarContent}
          </aside>
          <main className="main-content">
            <section
              className="results-section"
              aria-labelledby="results-title"
            >
              <div className="results-toolbar">
                <div className="results-heading">
                  <h1 id="results-title" title={title}>
                    {title}
                  </h1>
                  <span
                    className="result-number"
                    data-testid="result-count"
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    aria-busy={results.loading || results.indexing}
                    aria-label={`${nf.format(results.total)} ${locale === "zh" ? "个图标" : "icons"}`}
                  >
                    {nf.format(results.total)}
                  </span>
                  {view === "favorites" && currentCollection && (
                    <Button
                      variant="secondary"
                      size="xs"
                      className="max-w-36 text-muted-foreground"
                      aria-label={`${t.clearCollection}: ${currentCollection.name}`}
                      onClick={() => setPrefix("")}
                    >
                      <span className="truncate">{currentCollection.name}</span>
                      <X />
                    </Button>
                  )}
                </div>
                <div className="result-controls">
                  {filtered && (
                    <Button
                      variant="ghost"
                      size="xs"
                      className="clear-filters text-muted-foreground"
                      onClick={resetFilters}
                    >
                      {t.clear}
                      <X />
                    </Button>
                  )}
                  <Select
                    value={category || "all"}
                    onValueChange={(value) => {
                      setCategory(value === "all" ? "" : value);
                      setPrefix("");
                    }}
                  >
                    <SelectTrigger
                      size="sm"
                      className="category-select max-w-44 text-xs"
                      aria-label={t.category}
                    >
                      <SlidersHorizontal className="size-3.5 text-muted-foreground" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t.allCategories}</SelectItem>
                      {categories.map((item) => (
                        <SelectItem key={item} value={item}>
                          {categoryLabel(item)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="copy-format">
                    <span>{t.copyAs}</span>
                    <ToggleGroup
                      type="single"
                      size="sm"
                      value={format}
                      onValueChange={(value) => {
                        if (value) setFormat(value as CodeFormat);
                      }}
                      className="format-switch"
                      aria-label={t.format}
                    >
                      {(["go", "tsx", "svg"] as const).map((item) => (
                        <ToggleGroupItem
                          key={item}
                          value={item}
                          className="font-mono text-xs"
                        >
                          {item === "go" ? "Go" : item.toUpperCase()}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                </div>
              </div>

              {currentCollection?.subset && (
                <Alert className="inline-notice mb-2.5" role="status">
                  <AlertDescription className="flex flex-wrap items-center gap-2 text-xs">
                    {t.subset}
                    <Button variant="link" size="xs" asChild>
                      <a
                        href={currentCollection.attribution}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t.source}
                        <ArrowUpRight />
                      </a>
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {favoritesError && (
                <Alert className="inline-notice mb-2.5" role="status">
                  <AlertDescription className="text-xs">
                    {locale === "zh" ? favoritesError : t.storageError}
                  </AlertDescription>
                </Alert>
              )}
              {results.error && (
                <Alert variant="destructive" className="inline-notice mb-2.5">
                  <AlertDescription className="flex flex-wrap items-center gap-2 text-xs">
                    {locale === "zh" ? results.error : t.searchError}
                    <Button variant="outline" size="xs" onClick={results.retry}>
                      {t.retry}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {svgError && (
                <Alert variant="destructive" className="inline-notice mb-2.5">
                  <AlertDescription className="flex flex-wrap items-center gap-2 text-xs">
                    {t.previewError}
                    <Button variant="outline" size="xs" onClick={retrySvg}>
                      {t.retryPreview}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              <div
                className="grid-scroll"
                ref={scrollElement}
                id="icon-results"
                tabIndex={0}
                aria-label={t.results}
                aria-busy={results.loading && results.icons.length === 0}
              >
                {results.icons.length > 0 ? (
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
                        {results.icons
                          .slice(row.index * columns, (row.index + 1) * columns)
                          .map((icon) => (
                            <IconCard
                              key={icon.id}
                              icon={icon}
                              svg={svgs[icon.id]}
                              favorite={favorites.has(icon.id)}
                              onFavorite={() => toggle(icon.id)}
                              onSelect={(event) => {
                                selectedTrigger.current = event.currentTarget;
                                setSelected(icon);
                              }}
                              onCopy={() => copyIcon(icon)}
                              query={query}
                              locale={locale}
                              showCollection={!prefix}
                              format={format}
                            />
                          ))}
                      </div>
                    ))}
                  </div>
                ) : results.loading || results.pending ? (
                  <div
                    className="skeleton-grid"
                    style={{
                      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                    }}
                    aria-label={t.loading}
                  >
                    {Array.from({ length: columns * 5 }, (_, i) => (
                      <div
                        className="flex h-[108px] flex-col items-center justify-center gap-3.5"
                        key={i}
                      >
                        <Skeleton className="size-7" />
                        <Skeleton className="h-2 w-3/5" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty className="h-full min-h-56">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        {view === "favorites" ? <Heart /> : <Search />}
                      </EmptyMedia>
                      <EmptyTitle>
                        {view === "favorites" && favorites.size === 0
                          ? t.emptyFavorites
                          : t.empty}
                      </EmptyTitle>
                      <EmptyDescription>
                        {view === "favorites" && favorites.size === 0
                          ? t.favoriteHint
                          : t.emptyHint}
                      </EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button
                        variant="outline"
                        onClick={() => {
                          resetFilters();
                          if (!favorites.size) setView("all");
                        }}
                      >
                        {view === "favorites" && !favorites.size
                          ? t.explore
                          : t.clear}
                        <ArrowRight />
                      </Button>
                    </EmptyContent>
                  </Empty>
                )}
                {results.hasMore && !results.loading && (
                  <Button
                    variant="secondary"
                    className="mx-auto my-4 flex"
                    onClick={results.loadMore}
                  >
                    {t.more}
                    <ArrowDown />
                  </Button>
                )}
              </div>
              <footer className="results-footer">
                <span className="index-status" role="status">
                  {results.indexing ? (
                    <>
                      <LoaderCircle size={11} className="animate-spin" />
                      {t.indexing} {Math.round(results.progress * 100)}%
                    </>
                  ) : (
                    <>
                      <Check size={11} />
                      {t.ready}
                    </>
                  )}
                </span>
                <span className="footer-tip">
                  {view === "favorites" ? t.temporaryFavorites : t.usage}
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
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = selectedTrigger.current;
            (trigger?.isConnected ? trigger : searchInput.current)?.focus({
              preventScroll: true,
            });
          }}
          format={format}
          onFormatChange={setFormat}
          locale={locale}
        />
      </div>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="mobile-sidebar gap-0 bg-background px-3 pb-3 pt-12 data-[side=left]:w-[min(290px,85vw)]"
        aria-describedby={undefined}
      >
        <SheetTitle className="sr-only">{t.filterCollections}</SheetTitle>
        {sidebarContent}
        <SheetClose asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute right-3 top-3"
            aria-label={t.closeMenu}
          >
            <X />
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
