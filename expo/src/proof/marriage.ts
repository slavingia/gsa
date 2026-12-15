import type { Shape } from './mdl';

export const shared = {
  given_name: 'Given name',
  family_name: 'Family name',
  spouse_given_name: 'Spouse’s given name',
  spouse_family_name: 'Spouse’s family name',
};
export const kept = {
  marriage_date: 'Wedding date',
  issuing_county: 'County',
  record_number: 'Record number',
};
export const marriage: Shape = {
  namespace: 'org.example.marriage.1',
  docType: 'org.example.marriage.1.record',
  elements: [...Object.keys(shared), ...Object.keys(kept)],
};
export const storyDate = '2026-12-14T12:00:00Z';
