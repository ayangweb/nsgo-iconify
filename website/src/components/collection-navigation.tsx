"use client";

import { memo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Check, Grid2X2, Heart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Collection } from "@/lib/types";

export const CollectionNavigation = memo(function CollectionNavigation({
  collections,
  prefix,
  view,
  favoritesCount,
  favoritesReady,
  onViewChange,
  onChooseCollection,
}: {
  collections: Collection[];
  prefix: string;
  view: "all" | "favorites";
  favoritesCount: number;
  favoritesReady: boolean;
  onViewChange: (view: "all" | "favorites") => void;
  onChooseCollection: (prefix: string) => void;
}) {
  const t = useTranslations("Explorer");
  const nf = useFormatter();
  return (
    <>
      <nav aria-label={t("navigation")} className="workspace-nav">
        <Button
          variant="ghost"
          className="justify-start text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
          aria-current={view === "all" ? "page" : undefined}
          onClick={() => onViewChange("all")}
        >
          <Grid2X2 />
          <span>{t("all")}</span>
        </Button>
        <Button
          variant="ghost"
          className="justify-start text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
          aria-current={view === "favorites" ? "page" : undefined}
          onClick={() => onViewChange("favorites")}
        >
          <Heart />
          <span>{t("favorites")}</span>
          {favoritesReady && favoritesCount > 0 && (
            <Badge variant="secondary" className="ml-auto tabular-nums">
              {nf.number(favoritesCount)}
            </Badge>
          )}
        </Button>
      </nav>
      <div className="collection-heading">
        <span>{t("collections")}</span>
        <span>{collections.length}</span>
      </div>
      <div className="collection-list">
        {collections.map((collection) => (
          <Tooltip key={collection.prefix}>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                className="collection-item w-full justify-start gap-2 text-xs font-normal text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                aria-pressed={prefix === collection.prefix}
                onClick={() => onChooseCollection(collection.prefix)}
              >
                <span className="truncate">{collection.name}</span>
                <span className="ml-auto text-[10px] tabular-nums opacity-75">
                  {nf.number(collection.count)}
                </span>
                {prefix === collection.prefix && <Check className="size-3" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {collection.name} · {t("iconCount", { count: collection.count })}
              {collection.subset && <> · {t("subsetLabel")}</>}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </>
  );
});
