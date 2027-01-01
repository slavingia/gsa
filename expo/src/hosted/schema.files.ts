// The files the schema is published as. scripts/make_schema.ts writes them, and schema.test.ts holds them to this.
import { IRS_IDENTITY_THEFT, IRS_PAYMENT_PLAN, UTAH_WEEKLY, VA_HEALTH, VA_INTENT } from './published';
import { recordSchema, SCHEMA, toSchema } from './schema';
import { FACTS, FINISHES, readType, TYPED, WITH_IDENTITY } from './types';

export const EXAMPLES: Record<string, string> = { 'irs-9465': IRS_PAYMENT_PLAN, 'irs-14039': IRS_IDENTITY_THEFT, 'va-10-10ez': VA_HEALTH, 'va-21-0966': VA_INTENT, 'utah-weekly-claim': UTAH_WEEKLY };

const words = { type: 'string', minLength: 1, maxLength: 4000, pattern: '\\S' };
const rule = { type: 'string', minLength: 1, maxLength: 600, description: 'A rule in the schema’s small part of TypeScript, like `onReturn + otherBalances`. See https://slavingia.github.io/gsa/schema/#rules.' };
const ref = (to: string) => ({ $ref: `#/definitions/${to}` });
const fieldsOf = { type: 'array', minItems: 1, maxItems: 400, items: ref('field') };
const typed = [...new Set(Object.values(TYPED).map((t) => t.is))];

/** One kind of field: what every field can say, and what this kind adds. */
const kind = (type: object, adds: object, required: string[] = []) => ({
  type: 'object', additionalProperties: false, required: ['name', 'type', ...required],
  properties: {
    name: { type: 'string', pattern: '^[a-zA-Z]\\w*$', description: 'The key in the record.' },
    type,
    ask: { ...words, description: 'The question. Without one, it is made from the name.' },
    help: { ...words, description: 'A line under the question.' },
    optional: { const: true, description: 'Can be left out.' },
    when: { ...rule, description: 'Asked only when this is true.' },
    compute: { ...rule, description: 'Worked out from other answers and never asked. The agency works it out again.' },
    rules: ref('rules'),
    ...adds,
  },
});

const form = {
  $schema: 'http://json-schema.org/draft-07/schema#', $id: SCHEMA, title: 'America form schema, version 1',
  description: 'Describes a government form once, so an app can fill it in, check it and send back a record of a known shape. A personal design concept by Sahil Lavingia. Not an official GSA or Login.gov schema, and no agency has reviewed or adopted it.',
  type: 'object', additionalProperties: false, required: ['$schema', 'name', 'fields'],
  properties: {
    $schema: { const: SCHEMA },
    name: { ...words, description: 'What a person calls it: “Ask for a payment plan”.' },
    form: { ...words, description: 'The agency’s number for it.' },
    omb: { ...words, description: 'The OMB control number a federal form has to show.' },
    sign: { ...words, description: 'The words a person signs. Without them nothing is sworn to.' },
    notice: { ...words, description: 'The Privacy Act notice, the burden statement and anything else that has to be shown.' },
    due: { ...words, description: 'The deadline, in the agency’s words.' },
    without: { ...words, description: 'What the agency’s own form asks that this one leaves out.' },
    finish: { enum: FINISHES, description: '`sealed` (the default) is signed on the phone and sent. The others are filled in here and finished on paper.' },
    rules: ref('rules'),
    signers: {
      type: 'array', minItems: 1, maxItems: 4, description: 'Who else has to sign.',
      items: { type: 'object', additionalProperties: false, required: ['who', 'name'], properties: { who: { ...words, description: 'What they are to the person: “Spouse”.' }, name: { ...rule, description: 'Where their name is in the form.' }, when: { ...rule, description: 'Only when this is true.' } } },
    },
    fields: fieldsOf,
  },
  definitions: {
    rules: {
      type: 'array', minItems: 1, maxItems: 50, description: 'What has to be true before the form can go.',
      items: { type: 'object', additionalProperties: false, required: ['check', 'say'], properties: { check: rule, say: { ...words, description: 'What to tell the person when it isn’t.' } } },
    },
    field: {
      oneOf: [
        kind({ const: 'fact' }, { fact: { enum: Object.keys(FACTS), description: 'A fact America may already hold. facts.v1.json lists them.' } }, ['fact']),
        kind({ enum: typed }, { sample: { ...words, description: 'A made-up answer, for trying the form.' }, min: { type: 'number', description: 'The least it can be, or the fewest letters.' }, max: { type: 'number', description: 'The most it can be, or the most letters.' } }),
        kind({ const: 'yesno' }, { then: { ...fieldsOf, description: 'Asked after a yes. The record then holds these in place of `true`.' } }),
        kind({ const: 'choice' }, { options: { oneOf: [
          { type: 'array', minItems: 1, maxItems: 70, uniqueItems: true, items: words },
          { type: 'array', minItems: 1, maxItems: 70, items: { type: 'object', additionalProperties: false, required: ['value'], properties: { value: words, then: { ...fieldsOf, minItems: 0, description: 'Asked after this answer, beside it in the record.' } } } },
        ] } }, ['options']),
        kind({ const: 'choices' }, { options: { type: 'array', minItems: 1, maxItems: 70, uniqueItems: true, items: words } }, ['options']),
        kind({ const: 'document' }, { record: { ...words, description: 'The wallet record that answers it, if there is one.' } }),
        kind({ const: 'section' }, { fields: fieldsOf, branch: { const: true, description: 'Holds one branching choice and needs no heading.' } }, ['fields']),
        kind({ const: 'list' }, { fields: { ...fieldsOf, description: 'The questions for each item.' }, each: { ...words, description: 'What one is called: “Child”.' }, min: { type: 'integer', minimum: 0, maximum: 25 }, max: { type: 'integer', minimum: 0, maximum: 25 }, single: { const: true, description: 'Each item is one answer and not a record.' } }, ['fields']),
      ],
    },
  },
};

/** What an editor needs to know the names a type can use. */
const declarations = () => `// The names a form's types can use. Add this file to a project and an editor will check a form as it is written.
// A personal design concept, not an official GSA or Login.gov schema. https://slavingia.github.io/gsa/schema/

// Date is TypeScript's own name, so it isn't here. In a record it is text, like 1988-03-14. Document is a browser's
// name too: leave "dom" out of "lib" where the forms are.

// Facts America may already hold. Filled in when it does, asked when it doesn't.
${Object.entries(FACTS).map(([name, f]) => `/** ${f.source}. */\ndeclare type ${name} = ${name === 'SocialSecurityNumber' ? `'${WITH_IDENTITY}'` : 'string'};`).join('\n')}

// Typed by the person, and kept only when it is what the type says.
${Object.entries(TYPED).filter(([name]) => !['string', 'number', 'Date'].includes(name)).map(([name, t]) => `/** Like ${t.sample} */\ndeclare type ${name} = ${['dollars', 'number', 'year'].includes(t.is) ? 'number' : 'string'};`).join('\n')}

/** A file, or a record from the wallet. The record holds its name and SHA-256, and the file travels beside it. */
declare type Document = { name: string; sha256: string };
`;

const json = (o: object) => `${JSON.stringify(o, null, 2)}\n`;
/** Every file, by its path in schema/. */
export function published(): Record<string, string> {
  const files: Record<string, string> = {
    'form.v1.json': json(form),
    'facts.v1.json': json({
      title: 'Facts a form can ask America for, version 1',
      facts: Object.entries(FACTS).map(([name, f]) => ({ name, type: f.is, source: f.source })),
      typed: Object.entries(TYPED).map(([name, t]) => ({ name, type: t.is, sample: t.sample })),
    }),
    'form.d.ts': declarations(),
  };
  for (const [name, source] of Object.entries(EXAMPLES)) {
    const read = readType(source);
    files[`examples/${name}.ts`] = source;
    files[`examples/${name}.json`] = json(toSchema(read));
    files[`examples/${name}.record.json`] = json(recordSchema(read));
  }
  return files;
}
