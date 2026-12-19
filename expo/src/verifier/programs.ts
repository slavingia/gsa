import { dollars, type FactId } from './facts';
import { agencyOf, ask, held, matches, type Question, type Records } from './questions';

export const GUIDELINE = { year: 2025, one: 15650, each: 5500 };
export const guideline = (people: number) => GUIDELINE.one + GUIDELINE.each * (people - 1);
export const ceiling = (percent: number, people: number) => Math.floor(guideline(people) * percent / 100);

export type Need = { fact: FactId; line?: number; percent?: number };
export type Route = { label: string; needs: Need[] };
export type Program = {
  id: string;
  code: number;
  name: string;
  what: string;
  decides: string;
  caveat: string;
  routes: Route[];
};

const income = (percent: number): Route => ({
  label: `Income at or under ${percent}% of the poverty guideline`,
  needs: [{ fact: 'household-size' }, { fact: 'agi', percent }],
});

export const PROGRAMS: Program[] = [
  { id: 'lifeline', code: 1, name: 'Lifeline', what: 'A monthly discount on phone or internet service', decides: 'Your phone company or the Lifeline administrator',
    caveat: 'Lifeline looks at current income. This shows last year’s return.',
    routes: [{ label: 'You receive SSI', needs: [{ fact: 'ssi' }] }, income(135)] },
  { id: 'snap', code: 2, name: 'SNAP', what: 'Help buying food', decides: 'Your state’s SNAP office',
    caveat: 'This is the gross income test only, from last year’s return. The office looks at this month.',
    routes: [income(130)] },
  { id: 'fee-waiver', code: 3, name: 'USCIS fee waiver', what: 'No filing fee on some immigration forms', decides: 'USCIS',
    caveat: 'USCIS decides each request and may ask for more.',
    routes: [{ label: 'You receive a means-tested benefit', needs: [{ fact: 'ssi' }] }, income(150)] },
  { id: 'senior-pass', code: 4, name: 'Senior Pass', what: 'A lower-cost pass to national parks and federal lands', decides: 'The agency that sells the pass',
    caveat: 'The pass is for U.S. citizens and permanent residents. That is not checked here.',
    routes: [{ label: 'You are 62 or older', needs: [{ fact: 'age', line: 2 }] }] },
  { id: 'access-pass', code: 5, name: 'Access Pass', what: 'A free lifetime pass to national parks and federal lands', decides: 'The agency that issues the pass',
    caveat: 'The pass is for a permanent disability. A benefit is one accepted document, not the decision.',
    routes: [{ label: 'You receive SSI', needs: [{ fact: 'ssi' }] }, { label: 'You receive SSDI', needs: [{ fact: 'ssdi' }] }] },
  { id: 'property-tax', code: 6, name: 'Veteran property tax exemption', what: 'A lower property tax bill in Utah', decides: 'Your county',
    caveat: 'Utah’s rule is used as the example. Counties ask for more than this.',
    routes: [{ label: 'A veteran rated 10% or more', needs: [{ fact: 'veteran' }, { fact: 'rating', line: 0 }] }] },
];

export const OFFICES = ['Any office', 'Harlow County benefits office', 'Cinder Mill library help desk', 'Wexcombe Street phone shop'];

export const program = (id: string) => PROGRAMS.find((p) => p.id === id);
export const programByCode = (code: number) => PROGRAMS.find((p) => p.code === code);

export function resolve(route: Route, people: number | undefined): Question[] | null {
  const questions: Question[] = [];
  for (const need of route.needs) {
    if (need.percent === undefined) questions.push(ask(need.fact, need.line));
    else if (!people) return null;
    else questions.push({ fact: need.fact, limit: ceiling(need.percent, people) + 1, under: true });
  }
  return questions;
}

export function needText(need: Need, people?: number) {
  if (need.percent === undefined) return null;
  return people ? `At or under ${dollars(ceiling(need.percent, people))} for a household of ${people}` : `At or under ${need.percent}% of the poverty guideline`;
}

export type Standing =
  | { state: 'met'; route: number; questions: Question[] }
  | { state: 'missing'; agencies: string[] }
  | { state: 'unmet' };

export function standing(p: Program, records: Records | null, heldAgencies: string[]): Standing {
  const missing = new Set<string>();
  const people = records && heldAgencies.includes('irs') ? records.attributes['irs.household']?.value : undefined;
  for (const [index, route] of p.routes.entries()) {
    const wanted = route.needs.map((need) => agencyOf({ fact: need.fact }));
    const absent = wanted.filter((a) => !heldAgencies.includes(a));
    if (absent.length) {
      absent.forEach((a) => missing.add(a));
      continue;
    }
    const questions = resolve(route, people);
    if (!questions || !records) continue;
    if (questions.every((q) => {
      const attribute = held(records, q);
      return attribute && matches(q, attribute.value);
    })) return { state: 'met', route: index, questions };
  }
  return missing.size ? { state: 'missing', agencies: [...missing] } : { state: 'unmet' };
}
