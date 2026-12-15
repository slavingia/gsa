import { useIsFocused } from 'expo-router';
import { useLayoutEffect, useRef, type ReactNode } from 'react';

type Props = { children: ReactNode; title: string; tabs?: boolean };

export function FocusRegion({ children, title, tabs }: Props) {
  const active = useIsFocused();
  const region = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const root = region.current;
    if (!active || !root) return;
    const last = previous.current;
    if (tabs && (!last || document.activeElement?.getAttribute('role') === 'tab')) return;
    const target = last && root.contains(last) && !last.matches(':disabled') ? last : root;
    target.focus({ preventScroll: true });
  }, [active, tabs]);

  return (
    <div
      ref={region}
      id={tabs ? `panel-${title}` : undefined}
      role={tabs ? 'tabpanel' : 'region'}
      aria-labelledby={tabs ? `tab-${title}` : undefined}
      aria-label={tabs ? undefined : title}
      tabIndex={-1}
      inert={!active}
      onFocusCapture={(event) => {
        if (event.target !== event.currentTarget) previous.current = event.target;
      }}
      style={{ flex: 1, display: active || !tabs ? 'flex' : 'none', flexDirection: 'column', minHeight: 0 }}>
      {children}
    </div>
  );
}
