import type { Shape } from './mdl';

/**
 * What Treasury would sign when someone who claimed a Trump Account asks to add it to Login.gov: who its own ID
 * check found them to be, when and how it checked, and the account they manage. It is a statement about a check
 * that already happened, so it carries no photo, no selfie, no Social Security number and no account number.
 */
export const identity = {
  given_name: 'Given name',
  family_name: 'Family name',
  birth_date: 'Date of birth',
  proofing_date: 'ID checked',
  evidence: 'How',
};
export const account = {
  child_given_name: 'Child’s given name',
  child_family_name: 'Child’s family name',
  relationship: 'Your role',
};
export const vouch: Shape = {
  namespace: 'org.example.proofing.1',
  docType: 'org.example.proofing.1.result',
  elements: [...Object.keys(identity), ...Object.keys(account)],
};
/** The statement is made for one hand-off and is only good for the few minutes around it. */
export const storyDate = '2026-12-13T12:00:00Z';
