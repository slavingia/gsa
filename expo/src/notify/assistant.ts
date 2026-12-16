import type { Href } from 'expo-router';

import type { AgencyId } from './directory';

export type Source = { label: string; url: string };
export type Step = { label: string; about: string } & ({ opens: Href } | { with: AgencyId });
export type Answer = { text: string; steps?: string[]; sources: Source[]; step?: Step };
export type Turn = { id: string; at: number } & ({ from: 'person'; text: string } | { from: 'assistant'; answer: Answer | null });

type Written = { question: string; words: string[]; answer: Answer };

export const WRITTEN: Written[] = [
  {
    question: 'How do I renew my passport?',
    words: ['passport'],
    answer: {
      text: 'Most adults can renew a passport online or by mail, without going anywhere in person.',
      steps: ['Check that you can renew: your last passport was issued when you were 16 or older and within the last 15 years, and you still have it.', 'Renew online or fill out Form DS-82 to renew by mail.', 'Add a new photo and pay the fee.'],
      sources: [
        { label: 'usa.gov: Renew an adult passport', url: 'https://www.usa.gov/renew-adult-passport' },
        { label: 'travel.state.gov: Renew by mail', url: 'https://travel.state.gov/en/passports/renew-replace/mail.html' },
      ],
      step: { label: 'Open your conversation with the State Department', about: 'They asked you a question about your renewal.', with: 'state' },
    },
  },
  {
    question: 'I moved. How do I update my address?',
    words: ['moved', 'address', 'move'],
    answer: {
      text: 'Each agency keeps its own address for you, so a move is told to each one. The Postal Service forwards your mail while you do.',
      steps: ['Ask the Postal Service to forward your mail.', 'Tell the agencies that write to you, such as the IRS and Social Security.', 'Update your driver’s license with your state.'],
      sources: [
        { label: 'usps.com: Change your address', url: 'https://www.usps.com/manage/forward.htm' },
        { label: 'usa.gov: Change your address', url: 'https://www.usa.gov/change-address' },
      ],
      step: { label: 'Update your address here', about: 'Tell Login.gov where you live now. A letter there confirms it.', opens: '/address' },
    },
  },
  {
    question: 'How do I replace my Social Security card?',
    words: ['social security', 'ssn'],
    answer: {
      text: 'A replacement card is free. Many people can ask for one online with a my Social Security account.',
      steps: ['Answer a few questions to see whether you can ask online.', 'If you can’t, start the application online and finish it at a local office.', 'The card comes by mail.'],
      sources: [{ label: 'ssa.gov: Replace Social Security card', url: 'https://www.ssa.gov/number-card/replace-card' }],
    },
  },
  {
    question: 'How do I book a campsite in a national park?',
    words: ['campsite', 'camp', 'park'],
    answer: {
      text: 'Campsites in national parks and other federal lands are booked through Recreation.gov.',
      steps: ['Search for the park or campground.', 'Pick your dates and a site.', 'Pay to hold it. Popular sites open months ahead and go quickly.'],
      sources: [
        { label: 'recreation.gov', url: 'https://www.recreation.gov/' },
        { label: 'nps.gov: Camping', url: 'https://www.nps.gov/subjects/camping/index.htm' },
      ],
    },
  },
];

export const EXAMPLES = WRITTEN.map((w) => w.question);

export function answerTo(question: string): Answer | null {
  const asked = question.toLowerCase();
  return WRITTEN.find((w) => w.words.some((word) => asked.includes(word)))?.answer ?? null;
}
