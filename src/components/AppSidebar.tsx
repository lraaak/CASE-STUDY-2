import {
  Cpu,
  ListOrdered,
  Repeat,
  Shuffle,
  Edit3,
  RefreshCw,
  AlertCircle,
  Play,
  Camera,
  Search,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MathTex } from '@/components/ui/math-tex';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MAIN_MEMORY_BLOCKS } from '@/engine/validators';
import type { ExecutionMode, ReadPolicy, TestCaseId } from '@/engine/types';

interface AppSidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  activeTestCase: TestCaseId;
  blockSizeInput: string;
  cacheBlocksInput: string;
  cacheTimeInput: string;
  memoryTimeInput: string;
  readPolicy: ReadPolicy;
  executionMode: ExecutionMode;
  showLookupAnimation: boolean;
  blockSizeError: string | null;
  cacheBlocksError: string | null;
  timingError: string | null;
  effectiveBlockSize: number;
  effectiveCacheBlocks: number;
  effectiveCacheTime: number;
  effectiveMemoryTime: number;
  onBlockSizeChange: (val: string) => void;
  onCacheBlocksChange: (val: string) => void;
  onCacheTimeChange: (val: string) => void;
  onMemoryTimeChange: (val: string) => void;
  onReadPolicyChange: (policy: ReadPolicy) => void;
  onExecutionModeChange: (mode: ExecutionMode) => void;
  onShowLookupAnimationChange: (enabled: boolean) => void;
  onSelectPreset: (preset: 'sequential' | 'mid-repeat' | 'random') => void;
}

const BLOCK_PRESETS = [2, 4, 8, 16, 32];
const CACHE_PRESETS = [4, 8, 16, 32];

export function AppSidebar({
  open,
  onCloseMobile,
  activeTestCase,
  blockSizeInput,
  cacheBlocksInput,
  cacheTimeInput,
  memoryTimeInput,
  readPolicy,
  executionMode,
  showLookupAnimation,
  blockSizeError,
  cacheBlocksError,
  timingError,
  effectiveBlockSize,
  effectiveCacheBlocks,
  effectiveCacheTime,
  effectiveMemoryTime,
  onBlockSizeChange,
  onCacheBlocksChange,
  onCacheTimeChange,
  onMemoryTimeChange,
  onReadPolicyChange,
  onExecutionModeChange,
  onShowLookupAnimationChange,
  onSelectPreset,
}: AppSidebarProps) {
  const missPenalty =
    readPolicy === 'load-through'
      ? effectiveCacheTime + effectiveMemoryTime
      : 2 * effectiveCacheTime + effectiveBlockSize * effectiveMemoryTime;

  const totalMainMemWords = MAIN_MEMORY_BLOCKS * effectiveBlockSize;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Cpu className="size-4" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight">Machine 6</div>
            <div className="text-[11px] text-muted-foreground">CSARCH2 · FA Cache</div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onCloseMobile}
          className="lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="size-4" />
        </Button>
      </div>

      {/* Scrollable Controls Body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* Execution Mode */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-medium text-muted-foreground">
            Execution Mode
          </div>
          <Tabs
            value={executionMode}
            onValueChange={(v) => onExecutionModeChange(v as ExecutionMode)}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="animated">
                <Play className="size-3" />
                Animated
              </TabsTrigger>
              <TabsTrigger value="final">
                <Camera className="size-3" />
                Snapshot
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Hit / Miss Lookup Animation Toggle */}
          <div
            className={cn(
              'flex items-center justify-between gap-2.5 rounded-md border border-sidebar-border/80 bg-sidebar-accent/35 px-2.5 py-2 transition-opacity',
              executionMode === 'final' && 'opacity-55'
            )}
          >
            <div className="min-w-0 space-y-0.5">
              <Label
                htmlFor="lookup-animation-toggle"
                className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-sidebar-foreground"
              >
                <Search className="size-3 shrink-0 text-sky-400" />
                <span className="truncate">Hit/Miss Lookup</span>
              </Label>
              <p className="text-[10px] leading-tight text-muted-foreground">
                {executionMode === 'final'
                  ? 'Applies in Animated mode'
                  : 'Animate CPU searching cache'}
              </p>
            </div>
            <Switch
              id="lookup-animation-toggle"
              checked={showLookupAnimation}
              onCheckedChange={onShowLookupAnimationChange}
              aria-label="Toggle cache hit and miss lookup animation"
            />
          </div>
        </div>

        <Separator />

        {/* Test Cases Nav */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">
              Test Cases
            </span>
            {activeTestCase === 'random' && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => onSelectPreset('random')}
                className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className="size-3" />
                Regenerate
              </Button>
            )}
          </div>

          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => onSelectPreset('sequential')}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                activeTestCase === 'sequential'
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
              )}
            >
              <span className="flex items-center gap-2">
                <ListOrdered className="size-3.5" />
                A. Sequential
              </span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {4 * effectiveCacheBlocks}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectPreset('mid-repeat')}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                activeTestCase === 'mid-repeat'
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
              )}
            >
              <span className="flex items-center gap-2">
                <Repeat className="size-3.5" />
                B. Mid-Repeat
              </span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {10 * effectiveCacheBlocks}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectPreset('random')}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                activeTestCase === 'random'
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
              )}
            >
              <span className="flex items-center gap-2">
                <Shuffle className="size-3.5" />
                C. Random
              </span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                64
              </span>
            </button>

            {activeTestCase === 'custom' && (
              <div className="flex items-center justify-between rounded-md bg-sidebar-accent px-2.5 py-1.5 text-xs font-medium text-sidebar-accent-foreground">
                <span className="flex items-center gap-2">
                  <Edit3 className="size-3.5" />
                  Custom Sequence
                </span>
              </div>
            )}
          </nav>
        </div>

        <Separator />

        {/* Configuration Parameters */}
        <div className="space-y-4">
          <div className="text-[11px] font-medium text-muted-foreground">
            Parameters
          </div>

          {/* Block Size */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="block-size">
                Block Size (<MathTex tex="B" /> words)
              </Label>
              <MathTex tex="2^k \ge 2" className="text-[11px] text-muted-foreground" />
            </div>
            <Input
              id="block-size"
              type="number"
              min={2}
              step={2}
              value={blockSizeInput}
              aria-invalid={Boolean(blockSizeError)}
              onChange={(e) => onBlockSizeChange(e.target.value)}
              className="font-mono tabular-nums"
            />
            <div className="grid grid-cols-5 gap-1">
              {BLOCK_PRESETS.map((p) => (
                <Button
                  key={p}
                  type="button"
                  size="xs"
                  variant={
                    Number(blockSizeInput) === p && !blockSizeError
                      ? 'secondary'
                      : 'outline'
                  }
                  onClick={() => onBlockSizeChange(String(p))}
                  className="h-6 px-0 font-mono text-[11px]"
                >
                  {p}
                </Button>
              ))}
            </div>
            {blockSizeError && (
              <p className="flex items-start gap-1 text-[11px] text-red-400">
                <AlertCircle className="mt-0.5 size-3 shrink-0" />
                <span>{blockSizeError}</span>
              </p>
            )}
          </div>

          {/* Cache Blocks */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="cache-blocks">
                Cache Blocks (<MathTex tex="n" />)
              </Label>
              <MathTex tex="2^k \ge 4" className="text-[11px] text-muted-foreground" />
            </div>
            <Input
              id="cache-blocks"
              type="number"
              min={4}
              step={4}
              value={cacheBlocksInput}
              aria-invalid={Boolean(cacheBlocksError)}
              onChange={(e) => onCacheBlocksChange(e.target.value)}
              className="font-mono tabular-nums"
            />
            <div className="grid grid-cols-4 gap-1">
              {CACHE_PRESETS.map((p) => (
                <Button
                  key={p}
                  type="button"
                  size="xs"
                  variant={
                    Number(cacheBlocksInput) === p && !cacheBlocksError
                      ? 'secondary'
                      : 'outline'
                  }
                  onClick={() => onCacheBlocksChange(String(p))}
                  className="h-6 px-0 font-mono text-[11px]"
                >
                  {p}
                </Button>
              ))}
            </div>
            {cacheBlocksError && (
              <p className="flex items-start gap-1 text-[11px] text-red-400">
                <AlertCircle className="mt-0.5 size-3 shrink-0" />
                <span>{cacheBlocksError}</span>
              </p>
            )}
          </div>

          {/* Read Policy */}
          <div className="space-y-1.5">
            <Label htmlFor="read-policy">Read Policy</Label>
            <Select
              value={readPolicy}
              onValueChange={(v) => onReadPolicyChange(v as ReadPolicy)}
            >
              <SelectTrigger id="read-policy">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="non-load-through">Non-load-through</SelectItem>
                <SelectItem value="load-through">Load-through</SelectItem>
              </SelectContent>
            </Select>
            <div className="text-[11px] text-muted-foreground">
              <MathTex
                tex={
                  readPolicy === 'load-through'
                    ? '\\text{MP} = t_c + t_m'
                    : '\\text{MP} = 2t_c + (B \\times t_m)'
                }
              />
            </div>
          </div>

          {/* Access Timing */}
          <div className="space-y-1.5">
            <Label>Access Timing (ns)</Label>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="block text-[11px] text-muted-foreground">
                  Cache (<MathTex tex="t_c" />)
                </span>
                <Input
                  id="cache-time"
                  type="number"
                  min={0.1}
                  step={1}
                  value={cacheTimeInput}
                  onChange={(e) => onCacheTimeChange(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] text-muted-foreground">
                  Memory (<MathTex tex="t_m" />)
                </span>
                <Input
                  id="memory-time"
                  type="number"
                  min={0.1}
                  step={1}
                  value={memoryTimeInput}
                  onChange={(e) => onMemoryTimeChange(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
            {timingError && (
              <p className="flex items-start gap-1 text-[11px] text-red-400">
                <AlertCircle className="mt-0.5 size-3 shrink-0" />
                <span>{timingError}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Fixed Architecture Spec Footer */}
      <div className="shrink-0 border-t border-sidebar-border px-4 py-3 text-[11px] text-muted-foreground">
        <div className="flex items-center justify-between py-0.5">
          <span>Mapping</span>
          <span className="font-mono text-foreground">Fully Associative</span>
        </div>
        <div className="flex items-center justify-between py-0.5">
          <span>Main Memory</span>
          <span className="font-mono text-foreground tabular-nums">
            {MAIN_MEMORY_BLOCKS.toLocaleString()} blk ({totalMainMemWords.toLocaleString()}w)
          </span>
        </div>
        <div className="flex items-center justify-between py-0.5">
          <span>Miss Penalty</span>
          <span className="font-mono text-foreground tabular-nums">
            {missPenalty} ns
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar Rail */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-sidebar-border transition-[width] duration-200 lg:block',
          open ? 'w-68' : 'w-0 overflow-hidden border-r-0'
        )}
      >
        <div className="sticky top-0 h-screen w-68">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-72 border-r border-sidebar-border shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
