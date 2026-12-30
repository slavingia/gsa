// How one app opens another. On a phone it is a link the system hands over. In the browser the apps run side by
// side inside one page that stands in for the phone (phone/phone.js), and that page passes the links between them.
import { Linking, Platform } from 'react-native';

import { thisApp, type App } from './which';

export type AppLink = { path: string; params: Record<string, string> };
type Message =
  | { kind: 'ready' }
  | { kind: 'open' | 'tell'; to: App; link: AppLink }
  | { kind: 'notify'; text: string; link: AppLink }
  | { kind: 'reset'; query: string; stay: boolean }
  | { kind: 'service'; link: AppLink }
  | { kind: 'camera' };

/** Who a link came from: another app, America’s own service, which only America hears from, or the phone itself. */
export type From = App | 'service' | null;

export const SCHEMES: Record<App, string> = { america: 'america-concept', irs: 'irs-concept', va: 'va-concept', utah: 'utah-concept' };

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const query = web ? new URLSearchParams(window.location.search) : null;

/** The page that stands in for the phone, when this app is running in it. */
export const inPhone = web && window.parent !== window && !!query?.has('phone');

const post = (message: Message) => window.parent.postMessage({ phone: 1, ...message }, window.location.origin);

// On a phone the system names no sender, so a link says which app sent it in `from`. Anyone can write that, as anyone
// can open an app's address: what an answer carries is still checked against the request that asked for it.
const address = (to: App, { path, params }: AppLink) =>
  `${SCHEMES[to]}://${path}?${new URLSearchParams({ ...params, from: thisApp() })}`;

const APPS = Object.keys(SCHEMES) as App[];

/** Reads a link the phone opened this app with. Anything addressed to another app is not ours. */
export function readLink(url: string): AppLink | null {
  const start = `${SCHEMES[thisApp()]}://`;
  if (!url.startsWith(start)) return null;
  const [path, search = ''] = url.slice(start.length).split('?');
  return { path, params: Object.fromEntries(new URLSearchParams(search)) };
}

/** Who a link from the system says sent it: one of these apps, or nobody. */
const senderOf = ({ params }: AppLink): From => (APPS as string[]).includes(params.from) ? (params.from as App) : null;

/**
 * For an app's `+native-intent`: a link to this app is one of the links between the apps, which `onAppLink` hands to
 * the app, so the router opens no screen for it. Anything else is left to the router.
 */
export function routeOfLink(path: string, initial: boolean): string | null | undefined {
  if (!readLink(path)) return undefined;
  return initial ? '/' : null;
}

/** Switches to another app, at the screen the link names. */
export function openApp(to: App, path = '', params: Record<string, string> = {}) {
  const link = { path, params };
  if (inPhone) post({ kind: 'open', to, link });
  // An app opened in a tab of its own has no phone around it, so the other app opens in one.
  else if (web) window.location.assign(new URL(`../?open=${to}`, new URL(document.baseURI)).href);
  else void Linking.openURL(address(to, link)).catch(() => {});
}

/**
 * Tells another app something without opening it: a sign-out, a letter. The browser’s phone delivers it. A real
 * app would hear it from its own service, so a native build sends nothing.
 */
export function tellApp(to: App, path: string, params: Record<string, string> = {}) {
  if (inPhone) post({ kind: 'tell', to, link: { path, params } });
}

/** Puts a banner on the phone, over whichever app is open. Tapping it opens this app at the link. */
export function notifyPhone(text: string, path: string, params: Record<string, string> = {}) {
  if (inPhone) post({ kind: 'notify', text, link: { path, params } });
}

/** The person or the start changed here, so the other apps start over with the same one. */
export function resetPhone(params: Record<string, string>, stay = true) {
  if (inPhone) post({ kind: 'reset', query: new URLSearchParams(params).toString(), stay });
}

/**
 * America’s own line to its sign-in service. A real app would call it. In the browser the page that plays the phone
 * also plays that service, for the computer on the desk beside it (phone/computer.js), so a native build sends nothing.
 */
export function tellService(path: string, params: Record<string, string> = {}) {
  if (inPhone) post({ kind: 'service', link: { path, params } });
}

/**
 * Browser harness: what the phone’s camera sees when it is pointed at the computer beside it. The page hands over the
 * picture on that screen, and the app reads the code out of it as it would out of a camera frame.
 */
export function lookAtComputer(): Promise<ImageData | null> {
  if (!inPhone) return Promise.resolve(null);
  return new Promise((resolve) => {
    const done = (image: ImageData | null) => {
      clearTimeout(timer);
      window.removeEventListener('message', listen);
      resolve(image);
    };
    const listen = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== window.location.origin || event.data?.phone !== 1 || event.data.kind !== 'seen') return;
      done(event.data.image instanceof ImageData ? event.data.image : null);
    };
    const timer = setTimeout(() => done(null), 2000);
    window.addEventListener('message', listen);
    post({ kind: 'camera' });
  });
}

/** Hears the links the phone passes in, and says once that this app is ready for them. */
export function onAppLink(open: (link: AppLink, from: From) => void, active?: (front: boolean) => void) {
  if (!web) {
    // A native build: the system opens the app at its address, when it starts or while it runs.
    const take = (url?: string | null) => {
      const link = url ? readLink(url) : null;
      if (link) open(link, senderOf(link));
    };
    let live = true;
    void Linking.getInitialURL().then((url) => live && take(url)).catch(() => {});
    const listener = Linking.addEventListener('url', ({ url }) => take(url));
    return () => {
      live = false;
      listener.remove();
    };
  }
  if (!inPhone) return () => {};
  const listen = (event: MessageEvent) => {
    if (event.source !== window.parent || event.origin !== window.location.origin || event.data?.phone !== 1) return;
    if (event.data.kind === 'link') open(event.data.link, event.data.from ?? null);
    if (event.data.kind === 'front') active?.(event.data.front);
  };
  window.addEventListener('message', listen);
  post({ kind: 'ready' });
  return () => window.removeEventListener('message', listen);
}
