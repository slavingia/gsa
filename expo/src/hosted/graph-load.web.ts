// Fetches the IRS's engine and its rules, which are about a megabyte on the way down. Only the `taxReturns` flag asks for it.
import { addEngine, makeEngine, RULES, type Library } from './graph';

/** The phone page's folder, which holds one copy for every app. An app's own address has its folder in front. */
function folder() {
  const entry = document.querySelector<HTMLScriptElement>('script[src*="_expo/static/js/web/"]')?.src;
  return new URL('fact-graph/', entry ? new URL('../../../../../', entry) : new URL('../', location.href)).href;
}

let loading: Promise<boolean> | null = null;
export const loadGraph = () => (loading ??= load());

async function load() {
  try {
    // Hidden from the bundler, which would try to pack the address it can't know.
    const bring = new Function('address', 'return import(address)') as (address: string) => Promise<Library>;
    const library = await bring(`${folder()}engine.mjs`);
    for (const [name, { file }] of Object.entries(RULES)) {
      const rules = await fetch(folder() + file);
      if (!rules.ok) throw new Error(`${rules.status}`);
      addEngine(name, makeEngine(library, await rules.text()));
    }
    return true;
  } catch {
    // Asked again the next time.
    loading = null;
    return false;
  }
}
