import type { Source } from '../components/checks';
import type { IconName } from '../components/ui';

type Option = {
  title: string;
  sub: string;
  icon: IconName;
  intro: string;
  checks: Source[];
  note: string;
  tryIt: string;
};

export const options = {
  passport: {
    title: 'Passport chip',
    sub: 'Use a passport book and a phone',
    icon: 'doc',
    intro: 'Open the passport to the photo page. Hold the phone against the book to let it read the chip.',
    checks: [
      { title: 'Passport book', sub: 'Check the chip’s signed data', icon: 'doc', result: 'Valid' },
      { title: 'Photo match', sub: 'Compare a selfie to the chip photo', icon: 'person', result: 'Match' },
    ],
    note: 'Keep your passport still until the chip check finishes.',
    tryIt: 'Read passport chip',
  },
  id: {
    title: 'State ID card',
    sub: 'No driver’s license needed',
    icon: 'id',
    intro: 'A state can issue a photo ID to someone who doesn’t drive. Use that card and a selfie for this check.',
    checks: [
      { title: 'State ID', sub: 'Check the card with the issuer', icon: 'id', result: 'Valid' },
      { title: 'Photo match', sub: 'Compare a selfie to the ID photo', icon: 'person', result: 'Match' },
    ],
    note: 'Use a current photo ID in your legal name.',
    tryIt: 'Use state ID',
  },
  visit: {
    title: 'At a Post Office',
    sub: 'Bring a physical license or state ID',
    icon: 'building',
    intro: 'Some services let you finish a Login.gov check in person. Start online and bring the same ID and your enrollment barcode.',
    checks: [
      { title: 'Before the visit', sub: 'Complete the online steps', icon: 'doc', result: 'Ready' },
      { title: 'At the counter', sub: 'Show your ID to the clerk', icon: 'person', result: 'Match' },
    ],
    note: 'You’ll get the result after the clerk checks your ID.',
    tryIt: 'Check visit result',
  },
  agency: {
    title: 'Without an SSN',
    sub: 'Ask the agency about other options',
    icon: 'person',
    intro: 'If you don’t have a Social Security number, the agency needs another way to match you to your records.',
    checks: [
      { title: 'Passport and photo', sub: 'Check the document and face', icon: 'doc', result: 'Match' },
      { title: 'Agency review', sub: 'Confirm an existing record', icon: 'building', result: 'Linked' },
    ],
    note: 'An Individual Taxpayer Identification Number (ITIN) is for federal taxes. It can’t prove your identity on its own.',
    tryIt: 'Request agency review',
  },
} satisfies Record<string, Option>;

export type Method = keyof typeof options;
export const methods = Object.keys(options) as Method[];
