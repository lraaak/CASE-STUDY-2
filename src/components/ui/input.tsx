import * as React from 'react';
import { cn } from '@/lib/utils';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'flex h-8 w-full min-w-0 rounded-[4px] border border-border bg-background px-2.5 py-1 text-sm transition-[color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] outline-none selection:bg-foreground selection:text-background placeholder:text-muted-foreground hover:border-foreground/35 focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20',
        className
      )}
      {...props}
    />
  );
}

export { Input };
