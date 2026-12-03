"use client";

import { useLocale, useTranslations, useFormatter } from "next-intl";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { setLocale } from "@/i18n/actions";
import { isLocale, localeCookie } from "@/i18n/config";
import Link from "@/components/progress-link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Command,
  Heart,
  Languages,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { CollectionNavigation } from "@/components/collection-navigation";
import { IconGrid } from "@/components/icon-grid";
import { IconDetail } from "@/components/icon-detail";
import { generateCode } from "@/lib/codegen";
import { normalize } from "@/lib/search";
import { resolveThemePreference } from "@/lib/theme";
import { Button } from "@/components/ui/button";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useFavorites } from "@/hooks/use-favorites";
import { useIconSearch } from "@/hooks/use-icon-search";
import { useLoadingProgress } from "@/hooks/use-loading-progress";
import {
  decodeIcon,
  decodeAddedIcon,
  type CodeFormat,
  type ExplorerBootstrap,
  type IconRecord,
  type Manifest,
  type SearchShard,
} from "@/lib/types";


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

function SettingsDropdown({
  label,
  hint,
  icon,
  disabled,
  children,
}: {
  label: string;
  hint: string;
  icon: ReactNode;
  disabled?: boolean;
  children: ReactNode;
}) {
  const keyboardInteraction = useRef(false);

  return (
    <DropdownMenu>
      <Tooltip disableHoverableContent>
        <TooltipTrigger asChild onFocus={(event) => event.preventDefault()}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={label}
              disabled={disabled}
              onKeyDown={() => { keyboardInteraction.current = true; }}
              onPointerDown={() => { keyboardInteraction.current = false; }}
            >
              {icon}
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{hint}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="end"
        onKeyDownCapture={() => { keyboardInteraction.current = true; }}
        onPointerDownCapture={() => { keyboardInteraction.current = false; }}
        onPointerDownOutside={() => { keyboardInteraction.current = false; }}
        onCloseAutoFocus={(event) => {
          // Pointer selection should not focus the trigger and leave a focus ring.
          // Keyboard dismissal still returns focus for continued navigation.
          if (!keyboardInteraction.current) event.preventDefault();
        }}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ThemeDropdown() {
  const t = useTranslations("Explorer");
  const { theme, setTheme } = useTheme();
  const value = resolveThemePreference(theme);
  const label =
    value === "light"
      ? t("themeLight")
      : value === "dark"
        ? t("themeDark")
        : t("themeSystem");

  return (
    <SettingsDropdown
      label={t("theme")}
      hint={t("themeHint", { label: t("theme"), theme: label })}
      icon={<>
        <Sun data-theme-icon="light" />
        <Moon data-theme-icon="dark" />
        <Monitor data-theme-icon="system" />
      </>}
    >
      <DropdownMenuRadioGroup value={value} onValueChange={setTheme}>
        <DropdownMenuRadioItem value="light">
          <Sun />
          {t("themeLight")}
        </DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="dark">
          <Moon />
          {t("themeDark")}
        </DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="system">
          <Monitor />
          {t("themeSystem")}
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </SettingsDropdown>
  );
}

export function IconExplorer({
  manifest: initialManifest,
  githubSvg,
  bootstrap: initialBootstrap,
}: {
  manifest: Manifest;
  githubSvg: string;
  bootstrap: ExplorerBootstrap;
}) {
  // A locale Server Action refreshes the RSC tree. Keep immutable build data
  // stable so it does not restart the search worker or restore the URL again.
  const [manifest] = useState(initialManifest);
  const [bootstrap] = useState(initialBootstrap);
  const locale = useLocale();
  const t = useTranslations("Explorer");
  const nf = useFormatter();
  const [localePending, startLocaleTransition] = useTransition();
  const [query, setQuery] = useState(bootstrap.query);
  const [searchType, setSearchType] = useState(bootstrap.searchType);
  const isSearching = !!query.trim();
  const showCollections = isSearching && searchType === "collections";
  const [prefix, setPrefix] = useState(bootstrap.prefix);
  const [view, setView] = useState(bootstrap.view);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selected, setSelected] = useState<IconRecord | null>(null);
  const [format, setFormat] = useState<CodeFormat>("go");
  const [locationReady, setLocationReady] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const selectedTrigger = useRef<HTMLButtonElement | null>(null);
  const selectedIconId = useRef<string | null>(null);
  const {
    favorites,
    toggle,
    ready: favoritesReady,
    error: favoritesError,
  } = useFavorites();
  const results = useIconSearch(
    manifest,
    isSearching ? query : "",
    isSearching ? "" : prefix,
    !isSearching && view === "favorites",
    favorites,
    bootstrap,
  );
  useLoadingProgress(localePending || !locationReady);
  useLoadingProgress(!showCollections && results.loading, results.requestId, results.immediateProgress);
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
  // The result region reads one committed transaction. Requested filters stay
  // separate so loading a replacement never relabels the still-visible icons.
  const resultIsSearching = !!results.query.trim();
  const resultView = results.favoritesOnly ? "favorites" : "all";
  const currentCollection = collectionMap.get(results.prefix);
  const collections = useMemo(() => {
    const normalizedQuery = normalize(query).replace(/\s+/g, " ");
    const matches = manifest.collections.filter((collection) =>
      normalize(`${collection.name} ${collection.prefix}`).includes(
        normalizedQuery,
      ),
    );
    if (matches.length) return matches;
    const queryPrefix = normalizedQuery.split(/[\s:/]+/)[0];
    return manifest.collections.filter(
      (collection) => collection.prefix === queryPrefix,
    );
  }, [manifest, query]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 821px)");
    const onChange = () => {
      if (desktop.matches) setSidebarOpen(false);
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, []);

  const clearSearch = useCallback(() => {
    setQuery("");
    setSearchType("icons");
    searchInput.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    function onEscape(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || selected || sidebarOpen) return;
      if (
        event.key === "Escape" &&
        isSearching &&
        !document.querySelector(
          '[role="menu"][data-state="open"], [role="listbox"][data-state="open"], [role="dialog"][data-state="open"], [role="tooltip"]:not([data-state="closed"])',
        )
      ) {
        event.preventDefault();
        clearSearch();
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || selected || sidebarOpen) return;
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
    // Inspect open overlays before Radix's document listener. A just-dismissed
    // layer can retain that listener until its closing effects finish.
    window.addEventListener("keydown", onEscape, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onEscape, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selected, sidebarOpen, isSearching, clearSearch]);

  useEffect(() => {
    let active = true;
    // Restore browser-only workspace state; locale already came from SSR.
    const params = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery((params.get("q") || "").slice(0, 160));
    if (params.get("type") === "collections") setSearchType("collections");
    const initialPrefix = params.get("set") || "";
    if (collectionMap.has(initialPrefix)) setPrefix(initialPrefix);
    if (params.get("view") === "favorites") setView("favorites");
    const id = params.get("icon");
    let restoringIcon = false;
    if (id) {
      const collection = collectionMap.get(id.split(":")[0]);
      const addedIcon = decodeAddedIcon(id, manifest);
      if (addedIcon) {
        setSelected(addedIcon);
      } else if (collection) {
        restoringIcon = true;
        fetch(collection.index, { signal: AbortSignal.timeout(15_000) })
          .then(async (response) => {
            if (!response.ok) return;
            const data = (await response.json()) as SearchShard;
            const tuple = data.icons.find(
              (icon) => `${collection.prefix}:${icon[0]}` === id,
            );
            if (active && tuple)
              setSelected(decodeIcon(tuple, collection, manifest.concepts));
          })
          .catch(() => {})
          .finally(() => {
            if (active) setLocationReady(true);
          });
      }
    }
    if (!restoringIcon) setLocationReady(true);
    return () => {
      active = false;
    };
  }, [collectionMap, manifest]);

  useEffect(() => {
    if (!locationReady) return;
    const timeout = setTimeout(() => {
      const params = new URLSearchParams();
      if (isSearching) {
        params.set("q", query);
        if (searchType === "collections") params.set("type", "collections");
      }
      if (prefix) params.set("set", prefix);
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
  }, [locationReady, query, prefix, view, selected, isSearching, searchType]);

  const chooseCollection = useCallback((next: string) => {
    setPrefix(next);
    setView("all");
    setQuery("");
    setSearchType("icons");
    setSidebarOpen(false);
  }, []);
  const resetFilters = useCallback(() => {
    setQuery("");
    setPrefix("");
    setSearchType("icons");
  }, []);
  const changeView = useCallback((next: "all" | "favorites") => {
    setView(next);
    if (next === "all") setPrefix("");
    setQuery("");
    setSearchType("icons");
    setSidebarOpen(false);
  }, []);
  const title = resultIsSearching
    ? t("searchResults")
    : resultView === "favorites" ? t("favorites") : currentCollection?.name || t("all");
  const filtered = !!query || !!prefix;

  function changeLocale(next: string) {
    if (!isLocale(next) || next === locale || localePending) return;
    startLocaleTransition(async () => {
      try {
        await setLocale(next);
        if (!document.cookie.split("; ").includes(`${localeCookie}=${next}`)) {
          toast.error(t("persistenceError"));
        }
      } catch {
        toast.error(t("localeError"));
      }
    });
  }

  const selectIcon = useCallback((icon: IconRecord, trigger: HTMLButtonElement) => {
    selectedTrigger.current = trigger;
    selectedIconId.current = icon.id;
    setSelected(icon);
  }, []);

  const copyIcon = useCallback(async (icon: IconRecord, svg?: string): Promise<boolean> => {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      if (format === "svg" && !svg) return false;
      await navigator.clipboard.writeText(generateCode(icon, format, svg));
      return true;
    } catch {
      toast.error(t("clipboardError"));
      return false;
    }
  }, [format, t]);

  const emptyState = useMemo(() => (
    <Empty className="h-full min-h-56">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          {!resultIsSearching && resultView === "favorites" ? <Heart /> : <Search />}
        </EmptyMedia>
        <EmptyTitle>
          {!resultIsSearching && resultView === "favorites" && favorites.size === 0
            ? t("emptyFavorites")
            : t("empty")}
        </EmptyTitle>
        <EmptyDescription>
          {!resultIsSearching && resultView === "favorites" && favorites.size === 0
            ? t("favoriteHint")
            : t("emptyHint")}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          variant="outline"
          onClick={() => {
            if (isSearching) clearSearch();
            else {
              resetFilters();
              if (!favorites.size) setView("all");
            }
          }}
        >
          {isSearching ? t("exitSearch") : view === "favorites" && !favorites.size
            ? t("explore")
            : t("clear")}
          <ArrowRight />
        </Button>
      </EmptyContent>
    </Empty>
  ), [isSearching, view, resultIsSearching, resultView, favorites.size, t, clearSearch, resetFilters]);

  const sidebarContent = (
    <CollectionNavigation
      collections={manifest.collections}
      prefix={resultIsSearching ? prefix : results.prefix}
      view={resultIsSearching ? view : resultView}
      favoritesCount={favorites.size}
      favoritesReady={favoritesReady}
      onViewChange={changeView}
      onChooseCollection={chooseCollection}
    />
  );

  return (
    <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <div className="app-shell">
        <a className="skip-link" href="#main-content">
          {t("skip")}
        </a>
        <header className="site-header">
          <div className="header-brand">
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="mobile-menu"
                aria-label={t("openMenu")}
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <Link
              href="/"
              className="brand-link"
              aria-label={t("home")}
              onClick={() => {
                resetFilters();
                setView("all");
              }}
            >
              <Brand />
            </Link>
          </div>
          <InputGroup
            className="primary-search"
            role="search"
            aria-label={t("search")}
          >
            <InputGroupInput
              ref={searchInput}
              type="search"
              aria-label={t("search")}
              placeholder={t("searchPlaceholder")}
              maxLength={160}
              value={query}
              onChange={(event) => {
                if (!isSearching) setSearchType("icons");
                setQuery(event.target.value);
              }}
              autoComplete="off"
              spellCheck={false}
            />
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupAddon align="inline-end">
              {query ? (
                <InputGroupButton
                  size="icon-xs"
                  aria-label={t("clearSearch")}
                  onClick={clearSearch}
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
                <Button variant="ghost" size="icon" asChild>
                  <a
                    href="https://github.com/ayangweb/nsgo-iconify"
                    target="_blank"
                    rel="noreferrer"
                    aria-label={t("github")}
                  >
                    <span
                      aria-hidden="true"
                      dangerouslySetInnerHTML={{ __html: githubSvg }}
                    />
                  </a>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("github")}</TooltipContent>
            </Tooltip>
            <SettingsDropdown
              label={t("language")}
              hint={t("languageHint", { label: t("language"), language: locale === "zh-CN" ? "简体中文" : "English" })}
              disabled={localePending}
              icon={<Languages />}
            >
              <DropdownMenuRadioGroup value={locale} onValueChange={changeLocale}>
                <DropdownMenuRadioItem value="zh-CN">简体中文</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="en-US">English</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </SettingsDropdown>
            <ThemeDropdown />
          </div>
        </header>

        <div className="workspace">
          <aside
            className="sidebar desktop-sidebar"
            aria-label={t("filterCollections")}
          >
            {sidebarContent}
          </aside>
          <main className="main-content" id="main-content" tabIndex={-1}>
            <Tabs
              value={showCollections ? "collections" : "icons"}
              onValueChange={(value) => {
                if (value === "icons" || value === "collections") setSearchType(value);
              }}
              className="results-section gap-0"
              aria-labelledby="results-title"
            >
              <div className="results-toolbar">
                <div className="results-heading">
                  <h1 id="results-title" title={title} className={cn(isSearching && "sr-only")}>
                    {title}
                  </h1>
                  <TabsList
                    className={cn(!isSearching && "hidden")}
                    aria-label={t("searchType")}
                  >
                    <TabsTrigger value="icons" aria-label={t("icons")}>
                      {t("icons")}
                      <span className="result-number" aria-hidden="true">
                        {nf.number(results.total)}
                      </span>
                    </TabsTrigger>
                    <TabsTrigger value="collections" aria-label={t("collections")}>
                      {t("collections")}
                      <span className="result-number" aria-hidden="true">
                        {nf.number(collections.length)}
                      </span>
                    </TabsTrigger>
                  </TabsList>
                  <span
                    className={cn("result-number", isSearching && "sr-only")}
                    data-testid="result-count"
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    aria-busy={!showCollections && results.loading}
                    aria-label={t(showCollections ? "collectionCount" : "iconCount", { count: showCollections ? collections.length : results.total })}
                  >
                    {nf.number(showCollections ? collections.length : results.total)}
                  </span>
                  {!resultIsSearching && resultView === "favorites" && currentCollection && (
                    <Button
                      variant="secondary"
                      size="xs"
                      className="max-w-36 text-muted-foreground"
                      aria-label={t("clearCollection", { name: currentCollection.name })}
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
                      onClick={isSearching ? clearSearch : resetFilters}
                    >
                      {isSearching ? t("exitSearch") : t("clear")}
                      <X />
                    </Button>
                  )}
                  <div className={cn("copy-format", showCollections && "invisible")}>

                    <span>{t("copyAs")}</span>
                    <ToggleGroup
                      type="single"
                      size="sm"
                      value={format}
                      onValueChange={(value) => {
                        if (value) setFormat(value as CodeFormat);
                      }}
                      className="format-switch"
                      aria-label={t("format")}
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

              {!resultIsSearching && currentCollection?.subset && (
                <Alert className="inline-notice mb-2.5" role="status">
                  <AlertDescription className="flex flex-wrap items-center gap-2 text-xs">
                    {t("subset")}
                    <Button variant="link" size="xs" asChild>
                      <a
                        href={currentCollection.attribution}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("source")}
                        <ArrowUpRight />
                      </a>
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {favoritesError && (
                <Alert className="inline-notice mb-2.5" role="status">
                  <AlertDescription className="text-xs">
                    {t(favoritesError === "read" ? "storageReadError" : "storageWriteError")}
                  </AlertDescription>
                </Alert>
              )}
              {!showCollections && results.error && (
                <Alert variant="destructive" className="inline-notice mb-2.5">
                  <AlertDescription className="flex flex-wrap items-center gap-2 text-xs">
                    {results.error.kind === "indexes"
                      ? t("searchIndexError", { count: results.error.count })
                      : t(results.error.kind === "worker" ? "searchWorkerError" : "searchError")}
                    <Button variant="outline" size="xs" onClick={results.retry}>
                      {t("retry")}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              <TabsContent
                value="icons"
                forceMount
                className="flex min-h-0 flex-col data-[state=inactive]:hidden"
              >
                <IconGrid
                  icons={results.icons}
                  resultKey={results.key}
                  active={!showCollections}
                  loading={results.loading}
                  candidate={results.candidate}
                  onPrepared={results.prepare}
                  hasMore={results.hasMore}
                  loadMore={results.loadMore}
                  resetKey={results.targetKey}
                  initialSvgChunks={bootstrap.svgChunks}
                  failed={results.failed}
                  favorites={favorites}
                  onFavorite={toggle}
                  onSelect={selectIcon}
                  onCopy={copyIcon}
                  query={results.query}
                  showCollection={resultIsSearching || !results.prefix}
                  format={format}
                  emptyState={emptyState}
                />
              </TabsContent>
              <TabsContent
                value="collections"
                forceMount
                className="grid-scroll data-[state=inactive]:hidden"
              >
                {collections.length > 0 ? (
                  <ul className="grid content-start gap-2 p-1 sm:grid-cols-2 xl:grid-cols-3" aria-label={t("collections")}>
                    {collections.map((collection) => (
                      <li key={collection.prefix}>
                        <Button
                          variant="ghost"
                          className="collection-result h-auto w-full justify-between gap-3 py-4 text-left"
                          aria-label={t("browseCollection", { name: collection.name })}
                          onClick={() => chooseCollection(collection.prefix)}
                        >
                          <span className="min-w-0">
                            <span className="block truncate">{collection.name}</span>
                            <span className="mt-1 block truncate text-xs font-normal text-muted-foreground">
                              {collection.prefix} · {t("iconCount", { count: collection.count })}
                            </span>
                          </span>
                          <ArrowRight />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty className="h-full min-h-56">
                    <EmptyHeader>
                      <EmptyMedia variant="icon"><Search /></EmptyMedia>
                      <EmptyTitle>{t("noCollections")}</EmptyTitle>
                      <EmptyDescription>{t("collectionHint")}</EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button variant="outline" onClick={clearSearch}>{t("exitSearch")}<ArrowRight /></Button>
                    </EmptyContent>
                  </Empty>
                )}
              </TabsContent>
              <footer className="results-footer">
                <span className="index-status" role="status">
                  {results.indexing ? (
                    t("progress", { progress: Math.round(results.progress * 100) })
                  ) : (
                    <>
                      <Check size={11} />
                      {t("ready")}
                    </>
                  )}
                </span>
                <span className="footer-tip">
                  {showCollections ? t("collectionHint") : !resultIsSearching && resultView === "favorites" ? t("temporaryFavorites") : t("usage")}
                </span>
              </footer>
            </Tabs>
          </main>
        </div>
        <IconDetail
          icon={selected}
          collection={selected ? collectionMap.get(selected.prefix) : undefined}
          favorite={!!selected && favorites.has(selected.id)}
          onFavorite={() => {
            if (selected) toggle(selected.id);
          }}
          onClose={() => setSelected(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = selectedTrigger.current;
            const id = selectedIconId.current;
            const replacement = id ? document.querySelector<HTMLButtonElement>(
              `#icon-results button[data-icon-id="${CSS.escape(id)}"]`,
            ) : null;
            const target = trigger?.isConnected && trigger.getClientRects().length
              ? trigger
              : replacement?.getClientRects().length ? replacement : searchInput.current;
            target?.focus({
              preventScroll: true,
            });
          }}
          format={format}
          onFormatChange={setFormat}
        />
      </div>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="mobile-sidebar gap-0 bg-background px-3 pb-3 pt-12 data-[side=left]:w-[min(290px,85vw)]"
        aria-describedby={undefined}
      >
        <SheetTitle className="sr-only">{t("filterCollections")}</SheetTitle>
        {sidebarContent}
        <SheetClose asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute right-4 top-4 bg-secondary"
            aria-label={t("closeMenu")}
          >
            <X />
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
