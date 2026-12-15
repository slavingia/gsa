import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { Platform, type Pressable, type ScrollView } from 'react-native';

function keyDown({ currentTarget: target, nativeEvent: event }: { currentTarget: unknown; nativeEvent: unknown }) {
  if (!(target instanceof HTMLElement) || !(event instanceof KeyboardEvent)) return;
  const { key } = event;
  const role = target.getAttribute('role');
  if (event.altKey || event.ctrlKey || event.metaKey || !role) return;
  if (key === ' ' && ['tab', 'radio', 'switch'].includes(role)) {
    event.preventDefault();
    if (!event.repeat) target.click();
    return;
  }
  if (role !== 'tab' && role !== 'radio') return;
  const group = target.closest(role === 'tab' ? '[role="tablist"]' : '[role="radiogroup"]');
  if (!group) return;
  const options = Array.from(group.querySelectorAll<HTMLElement>(`[role="${role}"]:not([aria-disabled="true"])`));
  const current = options.indexOf(target);
  if (current < 0) return;
  let next: number;
  if (key === 'Home') next = 0;
  else if (key === 'End') next = options.length - 1;
  else if (key === 'ArrowRight' || (role === 'radio' && key === 'ArrowDown')) next = (current + 1) % options.length;
  else if (key === 'ArrowLeft' || (role === 'radio' && key === 'ArrowUp')) next = (current + options.length - 1) % options.length;
  else return;
  event.preventDefault();
  options[next].focus();
  options[next].click();
}

export function useWebInput(disabled: boolean, controls?: string) {
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (Platform.OS === 'web' && node instanceof HTMLElement) node.ariaDisabled = disabled ? 'true' : null;
  }, [disabled]);
  if (Platform.OS !== 'web') return {};
  return { onKeyDown: keyDown, ref, 'aria-controls': controls };
}

export function useScrollKeys() {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  useLayoutEffect(() => {
    const view = ref.current;
    if (Platform.OS !== 'web' || !(view instanceof HTMLElement)) return;
    const update = () => {
      if (view.scrollHeight > view.clientHeight + 1 && !view.querySelector('[tabindex="0"]')) view.tabIndex = 0;
      else view.removeAttribute('tabindex');
    };
    const resize = new ResizeObserver(update);
    resize.observe(view);
    if (view.firstElementChild) resize.observe(view.firstElementChild);
    const content = new MutationObserver(update);
    content.observe(view, { childList: true, subtree: true });
    update();
    return () => {
      resize.disconnect();
      content.disconnect();
    };
  }, []);
  return ref;
}
