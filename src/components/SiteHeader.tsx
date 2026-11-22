import { PanelLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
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
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur-sm lg:px-6">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          className="-ml-1"
        >
          <PanelLeft className="size-4" />
        </Button>
        <Separator orientation="vertical" className="mr-1 h-4" />
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
          <span className="hidden text-muted-foreground sm:inline">Machine 6</span>
          <ChevronRight className="hidden size-3.5 text-muted-foreground sm:inline" />
          <span className="font-medium text-foreground">FA + LRU vs. FA + MRU</span>
        </nav>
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
