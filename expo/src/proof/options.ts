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
    note: 'This button stands in for the chip read, signature check and selfie. Your phone won’t scan anything.',
    tryIt: 'Try the sample passport',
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
    note: 'This sample assumes a current ID in your name. No card photos or selfies are taken.',
    tryIt: 'Try the sample ID',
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
    note: 'This sample skips the trip and wait for a result. No barcode or appointment is created.',
    tryIt: 'Try the sample visit',
  },
  agency: {
    title: 'Without an SSN',
    sub: 'Ask the agency about other options',
    icon: 'person',
    intro: 'Login.gov asks for a Social Security number today. If you don’t have one, ask the service you need for another way in.',
    checks: [
      { title: 'Passport and photo', sub: 'Check the document and face', icon: 'doc', result: 'Match' },
      { title: 'Agency review', sub: 'Confirm an existing record', icon: 'building', result: 'Linked' },
    ],
    note: 'This review is a proposal. An Individual Taxpayer Identification Number (ITIN) is for federal taxes. It can’t prove identity on its own.',
    tryIt: 'Try a sample agency review',
  },
} satisfies Record<string, Option>;

export type Method = keyof typeof options;
export const methods = Object.keys(options) as Method[];
