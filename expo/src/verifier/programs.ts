import type { Feature } from '../features';
import { dollars, type FactId } from './facts';
import { agencyOf, ask, held, matches, type Question, type Records } from './questions';

export const GUIDELINE = { year: 2026, one: 15960, each: 5680 };
export const guideline = (people: number) => GUIDELINE.one + GUIDELINE.each * (people - 1);
export const ceiling = (percent: number, people: number) => Math.floor(guideline(people) * percent / 100);

/** `under` is a figure a rule names for itself, where the catalog has no line for it. */
export type Need = { fact: FactId; line?: number; percent?: number; under?: number };
export type Route = { label: string; needs: Need[] };
export type Program = {
  id: string;
  code: number;
  name: string;
  what: string;
  decides: string;
  caveat: string;
  routes: Route[];
  /** An idea behind a flag: the program is listed only with it on. */
  feature?: Feature;
};

const income = (percent: number): Route => ({
  label: `Income at or under ${percent}% of the poverty guideline`,
  needs: [{ fact: 'household-size' }, { fact: 'agi', percent }],
});

export const PROGRAMS: Program[] = [
  { id: 'lifeline', code: 1, name: 'Lifeline', what: 'A monthly discount on phone or internet service', decides: 'Your phone company',
    caveat: 'Lifeline looks at current income. This shows last year’s return.',
    routes: [{ label: 'You receive SSI', needs: [{ fact: 'ssi' }] }, income(135)] },
  { id: 'snap', code: 2, name: 'SNAP', what: 'Help buying food', decides: 'Your state’s SNAP office',
    caveat: 'This is the gross income test only, from last year’s return. The office looks at this month, and skips this test for a household with someone 60 or older or disabled.',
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
  { id: 'medicare-savings', code: 7, name: 'Medicare Savings Program', what: 'Help paying the Medicare Part B premium', decides: 'Your state’s Medicaid office',
    caveat: 'This help is for people with Medicare. Some states also look at savings. Neither is checked here.',
    routes: [{ label: 'Income at or under 135% of the poverty guideline, and you receive retirement benefits',
      needs: [{ fact: 'household-size' }, { fact: 'agi', percent: 135 }, { fact: 'retirement' }] }] },
  // Two reliefs that one county office takes applications for: the exemption for a veteran with a disability, and the
  // low-income abatement. Utah State Tax Commission Publication 36 has both rules and the income figure for 2025.
  { id: 'tax-relief', code: 8, name: 'Utah property tax relief', what: 'A lower property tax bill on the home you own and live in', decides: 'Your county',
    caveat: 'The county also checks that you own the home and live in it, and counts everyone’s income there.', feature: 'betweenJobs',
    routes: [{ label: 'An identity Utah endorsed, a VA rating of 10% or more, and 2025 income under $44,221',
      needs: [{ fact: 'state-id' }, { fact: 'rating', line: 0 }, { fact: 'agi', under: 44221 }] }] },
  { id: 'unemployment', code: 9, name: 'Unemployment claim', what: 'Who is filing this claim', decides: 'Utah Workforce Services',
    caveat: 'Workforce Services still decides the claim.', feature: 'betweenJobs',
    routes: [{ label: 'An identity Utah endorsed', needs: [{ fact: 'state-id' }] }] },
];

/** A code works at any office. The others are named only when a poster, a desk or a site asked. */
export const OFFICES = ['Any office', 'County office', 'Public library', 'Phone store', 'Utah Workforce Services'];
export const CLAIMS = 4;

export const program = (id: string) => PROGRAMS.find((p) => p.id === id);
export const programByCode = (code: number) => PROGRAMS.find((p) => p.code === code);

export function resolve(route: Route, people: number | undefined): Question[] | null {
  const questions: Question[] = [];
  for (const need of route.needs) {
    if (need.under !== undefined) questions.push({ fact: need.fact, limit: need.under, under: true });
    else if (need.percent === undefined) questions.push(ask(need.fact, need.line));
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
    const questions = resolve(route, people);
    const passes = (q: Question) => {
      const attribute = records && held(records, q);
      return !!attribute && matches(q, attribute.value);
    };
    if (absent.length) {
      const failed = records && questions?.some((q) => heldAgencies.includes(agencyOf(q)) && !passes(q));
      if (!failed) absent.forEach((a) => missing.add(a));
      continue;
    }
    if (!questions || !records) continue;
    if (questions.every(passes)) return { state: 'met', route: index, questions };
  }
  return missing.size ? { state: 'missing', agencies: [...missing] } : { state: 'unmet' };
}
