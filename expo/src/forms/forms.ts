// Forms an agency already has, filled in from what other agencies have on file. A form lists where each answer comes
// from and asks only what no record can say. It never asks for anything to be typed, and it leaves out the parts
// this sample doesn't cover, the Social Security number first of all.
import type { Persona } from '../data';
import type { Files, RecordId } from '../records/files';
import type { Thread } from '../notify/threads';

export type FormId = 'va-health' | 'ssa-card';

type Filled = { title: string; source: string; value: (person: Persona, files: Files, home: string) => string | undefined };
export type Question = { id: string; title: string; choices: string[] };

export type Form = {
  id: FormId;
  number: string;
  name: string;
  about: string;
  agency: string;
  from: Thread['agency'];
  /** The records this person needs before the form is offered. */
  needs: RecordId[];
  filled: Filled[];
  questions: Question[];
  /** The same thing without this app. */
  otherWays: string;
  reply: Pick<Thread, 'title' | 'choices'> & { text: string };
};

const NAME: Filled = { title: 'Name', source: 'From your verified ID', value: (p) => p.name };
const BORN: Filled = { title: 'Date of birth', source: 'From your verified ID', value: (p) => p.born };
const HOME: Filled = { title: 'Mailing address', source: 'You confirmed it by mail', value: (_, __, home) => home };

export const FORMS: Form[] = [
  {
    id: 'va-health', number: 'VA Form 10-10EZ', name: 'Apply for VA health care', about: 'Two questions left to answer.', agency: 'Veterans Affairs', from: 'va', needs: ['va', 'archives', 'defense'],
    filled: [
      NAME, BORN, HOME,
      { title: 'Service', source: 'Department of Defense', value: (_, f) => f.defense && `${f.defense.fields.Branch}, ${f.defense.fields['Service began']} to ${f.defense.fields['Service ended']}` },
      { title: 'Discharge', source: 'National Archives', value: (_, f) => f.archives?.fields['Character of service'] },
      { title: 'Disability rating', source: 'Veterans Affairs', value: (_, f) => f.va?.fields['Combined rating'] },
    ],
    questions: [
      { id: 'where', title: 'Where would you like to go?', choices: ['Ogden clinic', 'Salt Lake City hospital'] },
      { id: 'contact', title: 'Should VA call to set up a first visit?', choices: ['Yes', 'Not now'] },
    ],
    otherWays: 'You can also apply at VA.gov, by phone, by mail or at any VA medical center.',
    reply: {
      title: 'We have your application', text: 'We have your health care application. While we review it, would you like your first visit by video or in person?',
      choices: [
        { label: 'By video', answer: 'Thanks. If you’re enrolled, we’ll offer you video times first.' },
        { label: 'In person', answer: 'Thanks. If you’re enrolled, we’ll offer you times at the place you chose.' },
      ],
    },
  },
  {
    id: 'ssa-card', number: 'Form SS-5', name: 'Replace a Social Security card', about: 'One question left to answer.', agency: 'Social Security', from: 'ssa', needs: ['ssa', 'state'],
    filled: [
      NAME, BORN, HOME,
      { title: 'Citizenship', source: 'State Department', value: (_, f) => f.state && 'U.S. citizen' },
    ],
    questions: [{ id: 'why', title: 'Why do you need a new card?', choices: ['It was lost or stolen', 'It’s damaged', 'My name changed'] }],
    otherWays: 'You can also ask at SSA.gov, by phone or at a local office.',
    reply: {
      title: 'Your card is on its way', text: 'We have your request. We’ll mail the card to the address on your form. Do you want a message when it ships?',
      choices: [
        { label: 'Yes, tell me', answer: 'You’ll hear from us here when it’s in the mail.' },
        { label: 'No, thanks', answer: 'OK. Look for a plain white envelope.' },
      ],
    },
  },
];

export const formsFor = (files: Files) => FORMS.filter((form) => form.needs.every((id) => files[id]));

export function fill(form: Form, person: Persona, files: Files, home: string) {
  return form.filled.flatMap(({ title, source, value }) => {
    const said = value(person, files, home);
    return said ? [{ title, source, value: said }] : [];
  });
}
