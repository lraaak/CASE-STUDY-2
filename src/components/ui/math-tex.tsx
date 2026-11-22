import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { cn } from '@/lib/utils';

interface MathTexProps {
  tex: string;
  display?: boolean;
  className?: string;
}

export function MathTex({ tex, display = false, className }: MathTexProps) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      }),
    [tex, display]
  );

  return (
    <span
      className={cn(
        display ? 'block overflow-x-auto py-0.5' : 'inline-block align-middle',
        className
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
