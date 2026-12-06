import { PanelLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ViewFilter } from '@/engine/types';

interface SiteHeaderProps {
  viewFilter: ViewFilter;
  onViewFilterChange: (filter: ViewFilter) => void;
  onToggleSidebar: () => void;
}

export function SiteHeader({
  viewFilter,
  onViewFilterChange,
  onToggleSidebar,
}: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-13 shrink-0 items-center justify-between gap-4 border-b border-border bg-background/95 px-4 backdrop-blur-sm lg:px-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          className="-ml-1.5"
        >
          <PanelLeft className="size-4" />
        </Button>
        <div className="h-4 w-px bg-border" />
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-sm font-semibold tracking-[-0.02em] text-foreground">
            Fully Associative Cache
          </h1>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            LRU vs. MRU Replacement
          </span>
        </div>
      </div>

      <Tabs
        value={viewFilter}
        onValueChange={(v) => onViewFilterChange(v as ViewFilter)}
      >
        <TabsList>
          <TabsTrigger value="both">Compare Both</TabsTrigger>
          <TabsTrigger value="lru">FA + LRU</TabsTrigger>
          <TabsTrigger value="mru">FA + MRU</TabsTrigger>
        </TabsList>
      </Tabs>
    </header>
  );
}
