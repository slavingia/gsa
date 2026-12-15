import type { Emblem } from '../components/marks';
import address from './published/address-change.json';
import permit from './published/backcountry-permit.json';
import card from './published/replacement-card.json';
import type { Form } from './schema.mjs';

export type Listed = { form: Form; mark: Emblem };

export const FORMS: Listed[] = [
  { form: permit as unknown as Form, mark: 'parks' },
  { form: card as unknown as Form, mark: 'ssa' },
  { form: address as unknown as Form, mark: 'utah' },
];

export const listed = (id: string | undefined) => FORMS.find((f) => f.form.id === id);
