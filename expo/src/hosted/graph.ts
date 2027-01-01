// The IRS's own engine for tax rules, the Fact Graph, asked for a figure (Sahil, 2027-01-01: “Add fact graph. Keep
// under dedicated flag off”). A form hands it what the person answered and gets back what the IRS's rules make of it.
// The engine and the rules are the IRS's files, which scripts/make_fact_graph.mjs brings in. Nothing of the tax code is
// written here, and nothing leaves the phone: the engine runs in the app. docs/hosted-forms/fact-graph.md is the design.

/** What the engine's own file gives. */
export type Library = {
  FactDictionaryFactory: { importFromXml(xml: string): unknown };
  GraphFactory: { apply(rules: unknown): Graph };
};
type Graph = {
  addToCollection(path: string, id: string): void;
  set(path: string, value: string): { errorType: string | null };
  get(path: string): { hasValue: boolean; get: unknown };
};
/** The items of each list, by an id, and what is known, each as plain text. */
export type Given = { lists: Record<string, string[]>; facts: Record<string, string> };
/** A figure, or undefined when the rules have none for these answers. */
export type Figure = number | boolean | string | undefined;
export type Engine = { work(given: Given): { read(path: string): Figure } | { refused: string } };

/** The rules America has, by the name a form asks for them by. A form can't name a file or an address. */
export const RULES: Record<string, { file: string; year: number }> = { 'irs-2026': { file: 'tax-2026.xml', year: 2026 } };

const engines = new Map<string, Engine>();
export const engineFor = (name: string) => engines.get(name);
export const addEngine = (name: string, engine: Engine) => void engines.set(name, engine);

/** An id for the nth item of a list. It only has to be the same each time and different from its neighbors’. */
export const idOf = (n: number) => `00000000-0000-4000-8000-${`${n}`.padStart(12, '0')}`;

export function makeEngine(library: Library, xml: string): Engine {
  const rules = library.FactDictionaryFactory.importFromXml(xml);
  // The engine takes any word for a choice, so a misspelled one would pass for an answer. The choices are in the rules.
  const facts = new Map([...xml.matchAll(/<Fact path="([^"]+)">([^]*?)<\/Fact>/g)].map(([, path, body]) => [path, body]));
  const choices = new Map([...facts].flatMap(([path, body]) => {
    const from = body.match(/<Writable><Enum optionsPath="([^"]+)"/)?.[1];
    return from ? [[path, [...(facts.get(from) ?? '').matchAll(/<String>([^<]*)<\/String>/g)].map(([, word]) => word)] as const] : [];
  }));
  let last: { key: string; out: ReturnType<Engine['work']> } | null = null;
  const build = ({ lists, facts }: Given): ReturnType<Engine['work']> => {
    const graph = library.GraphFactory.apply(rules);
    for (const [path, ids] of Object.entries(lists)) for (const id of ids) graph.addToCollection(path, id);
    for (const [path, value] of Object.entries(facts)) {
      if (choices.get(path.replace(/#[^/]+/, '*'))?.includes(value) === false) return { refused: path };
      try {
        if (graph.set(path, value).errorType) return { refused: path };
      } catch {
        // The engine throws for a fact it doesn't have.
        return { refused: path };
      }
    }
    return {
      read(path) {
        try {
          const found = graph.get(path);
          if (!found.hasValue) return undefined;
          const value = found.get;
          if (typeof value === 'number' || typeof value === 'boolean') return value;
          const text = `${value}`;
          return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : text;
        } catch {
          return undefined;
        }
      },
    };
  };
  return {
    work(given) {
      // A screen asks for one figure at a time, and they all come from the same answers.
      const key = JSON.stringify(given);
      if (last?.key !== key) last = { key, out: build(given) };
      return last.out;
    },
  };
}
