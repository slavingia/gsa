// What America says when a person asks for something in their own words. There is no model here. The words are
// matched on the phone against the short list below, and every answer points at a screen the app already has. What
// is typed is never logged, and never sent, with one exception: with the `askUsai` flag on and a proxy configured
// (usai.ts), a question that matches nothing here is sent alone to USAi, GSA's AI platform, and its reply is shown
// labelled as USAi's. It is kept on the phone as one of Home's chats. Asking is not a share, so nothing reaches Activity.
import type { Href } from 'expo-router';

import type { Emblem } from '../components/marks';
import type { IconName } from '../components/ui';
import type { Said } from './irs';

/** What the app already knows when a question arrives. It is read from the wallet, never from what was typed. */
export type Known = {
  /** The refund the IRS has for this person. It is the IRS's to say, so an answer names it only after the IRS app has. */
  refund: { amount: string } | null;
  review: { status: 'due' | 'declined' | 'renewed' | 'follow'; due: string; through: string; follow: string } | null;
  unread: number;
  newest: { from: string; title: string } | null;
  forms: number;
  requests: number;
  /** Records that disagree, as Home’s alert names them. */
  mismatch: string | null;
  children: string[];
  /** A child the records know about who is not on the Family card yet. */
  toAdd: string | null;
  acting: number;
  income: boolean;
  /** Signed in to the IRS app right now. */
  irs: boolean;
  /** A sign-in on a computer is waiting for this phone. */
  asked: boolean;
  /** This phone can ask another person questions: the idea is on and two phones can reach each other here. */
  asks: boolean;
  /** Property tax relief for someone between jobs is on: an idea behind a flag. */
  betweenJobs?: boolean;
  /** The IRS app is on this phone to be asked. Where it is not, the answer says who has it and asks nothing. */
  irsApp: boolean;
  /** What the IRS app said when it was last asked where the refund is, or that the person said no there. */
  irsSaid: Said | null;
};

export type Step = {
  title: string;
  sub: string;
  icon?: IconName;
  mark?: Emblem;
  /** A screen in this app. */
  href?: Href;
  /** One of this app’s tabs. */
  tab?: 'wallet' | 'activity';
  /** Another app, which this one opens to sign in to. */
  app?: 'irs';
  /** A question for another agency's app: this one opens it, the person agrees there, and the answer comes back here. */
  asks?: 'refund';
  /** What an office asks for (src/verifier/need.ts). The checklist opens with it. */
  need?: string;
};

export type Topic = 'request' | 'jobs' | 'verify' | 'refund' | 'review' | 'benefits' | 'moved' | 'show' | 'messages' | 'forms' | 'records' | 'family' | 'delegate' | 'signin' | 'activity' | 'income' | 'cards';
/** `from` is who an answer came from, when another agency's app gave it: its mark and a few words, shown over the answer. */
export type Answer = { topic: Topic | null; text: string; steps: Step[]; from?: { mark: Emblem; text: string }; /** The words came from USAi, not from this list. */ via?: 'usai' };

type Entry = {
  topic: Topic;
  /** The words a suggestion offers for it. */
  ask: string;
  /** Whole words and phrases that point at it. A word ending in * also matches longer words that start with it. */
  words: string[];
  /** Whether to suggest it now. */
  offer: (known: Known) => boolean;
  /** An idea behind a flag: with this false the topic is not there at all, so nothing typed can reach it. */
  when?: (known: Known) => boolean;
  answer: (known: Known) => Omit<Answer, 'topic'>;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

const FIND: Step = { title: 'Benefits', sub: 'Find them by what happened in your life.', icon: 'heart', href: '/benefits' };
const FORMS: Step = { title: 'Forms', sub: 'Filled in from your records. You sign.', icon: 'doc', href: '/forms' };
const RECORDS: Step = { title: 'Your records', sub: 'See what agencies keep. Download your copy.', icon: 'folder', href: '/records' };
const ACTIVITY: Step = { title: 'Activity', sub: 'What you shared and where you signed in.', icon: 'activity', tab: 'activity' };

/** The question Utah's claim page hands over when someone asks what else may help. */
export const BETWEEN_JOBS = 'What can help between jobs?';

/** In the order they are suggested and, when two match a question equally, the order they win. */
export const TOPICS: Entry[] = [
  {
    topic: 'request',
    ask: 'Answer the sign-in request',
    words: ['sign in request', 'signin request', 'computer', 'approve', 'someone is signing in'],
    offer: (k) => k.asked,
    answer: (k) => k.asked
      ? { text: 'Someone is signing in on a computer and is waiting for this phone. A tap alone does nothing. You read the code off that screen first.', steps: [{ title: 'Answer the sign-in request', sub: 'It closes by itself in ten minutes.', icon: 'computer', href: '/approve' }] }
      : { text: 'Nothing is waiting for an answer. When a computer asks to sign in as you, the request shows up on Home.', steps: [ACTIVITY] },
  },
  {
    topic: 'jobs',
    ask: BETWEEN_JOBS,
    words: ['between jobs', 'lost my job', 'laid off', 'unemploy*', 'out of work', 'property tax', 'mortgage', 'veteran* help'],
    when: (k) => !!k.betweenJobs,
    offer: (k) => !!k.betweenJobs,
    answer: () => ({
      text: 'If you own your home, your county may lower its property tax. Utah has relief for veterans with a VA rating of 10% or more, and for lower incomes with a disability or hardship. Your Utah ID says who you are. The VA and the IRS can answer the rest, and each asks you first.',
      steps: [
        { title: 'Property tax relief', sub: 'Your county decides. Two answers to collect.', icon: 'building', need: '1.8.1.d.24_10a10_3u44221' },
        { title: 'Other benefits', sub: 'A few questions, every agency.', icon: 'folder', href: '/benefits' },
      ],
    }),
  },
  {
    topic: 'verify',
    ask: 'Verify someone',
    words: ['verify someone', 'verify a person', 'verify', 'check someone', 'ask someone', 'ask a person', 'check a discount', 'check their age', 'check eligibility'],
    when: (k) => k.asks,
    offer: (k) => k.asks,
    answer: () => ({
      text: 'Ask someone up to four yes-or-no questions. They scan your code, see what you asked and choose what to answer. Each answer comes from the agency that holds the record.',
      steps: [{ title: 'Verify someone', sub: 'Ask up to four yes-or-no questions.', icon: 'verify', href: '/verify-someone' }],
    }),
  },
  {
    topic: 'refund',
    ask: 'Where is my refund?',
    words: ['refund*', 'tax refund', 'my taxes', 'irs owe*', 'deposit*', 'tax money'],
    offer: (k) => !!k.refund,
    answer: ({ refund, irsApp, irsSaid }) => {
      // Where a refund is sits in the person's IRS account, which this app cannot see into. With the IRS app on the
      // phone, America asks it, and the IRS app asks the person before it says anything (src/ask/irs.ts). The IRS
      // pays a refund itself. Nothing here claims one or chooses where it goes (Sahil, 2026-12-29: “Remove claim
      // with America”, “Not realistic to absorb that so no need for that part of the concept”).
      const ask: Step = { title: 'Ask the IRS', sub: 'Opens the IRS app. You agree there and come back.', mark: 'irs', asks: 'refund' };
      if (!irsApp) return { text: 'The IRS has that, and America can’t see into your IRS account. Your IRS account shows where a refund is. The IRS sends it to the bank account on your return.', steps: [RECORDS] };
      if (!irsSaid) return { text: 'The IRS has that, and America can’t see into your IRS account. It can ask the IRS app, which checks with you first and then answers here.', steps: [ask] };
      if (irsSaid === 'declined') return { text: 'You said no in the IRS app, so the IRS told America nothing. You can ask again whenever you like.', steps: [ask] };
      const from = { mark: 'irs' as const, text: 'From the IRS app · shared once' };
      const account: Step = { title: 'Your IRS account', sub: 'Opens the IRS app.', mark: 'irs', app: 'irs' };
      if (irsSaid === 'none' || !refund) return { from, text: 'The IRS says it has no refund for you right now.', steps: [account] };
      return { from, text: `The IRS says it is sending your ${refund.amount} refund to the bank account on your return.`, steps: [account] };
    },
  },
  {
    topic: 'review',
    ask: 'Renew my Medicaid',
    words: ['medicaid', 'renew*', 'health coverage', 'health insurance', 'coverage', 'chip', 'dws', 'my review'],
    offer: (k) => k.review?.status === 'due',
    answer: ({ review }) => {
      if (!review) return { text: 'America has no coverage review for you. To see what you may be eligible for, start with what happened in your life.', steps: [FIND] };
      const open: Step = { title: 'Utah Medicaid review', sub: `Due ${review.due}. Review and approve.`, mark: 'dws', href: '/renewal' };
      const card: Step = { title: 'Utah Medicaid', sub: review.status === 'follow' ? `DWS needs one thing by ${review.follow}.` : `Renewed through ${review.through}.`, mark: 'dws', href: '/medicaid' };
      if (review.status === 'due') return { text: `Your Utah Medicaid review is due ${review.due}. The records agencies already hold fill it in, so there is nothing to type. You check it and approve.`, steps: [open] };
      if (review.status === 'declined') return { text: `You declined to share, and nothing was sent. The review is still due ${review.due}. You can do it here or another way.`, steps: [open] };
      if (review.status === 'follow') return { text: `DWS needs one more thing by ${review.follow}. Your coverage continues while they check.`, steps: [card] };
      return { text: `Your coverage is renewed through ${review.through}.`, steps: [card] };
    },
  },
  {
    topic: 'benefits',
    ask: 'What benefits can I get?',
    words: ['benefit*', 'eligib*', 'qualif*', 'assistance', 'snap', 'food stamps', 'wic', 'housing', 'unemploy*', 'disabilit*', 'retire*', 'lost my job', 'had a baby', 'died', 'financial help', 'help paying'],
    offer: () => true,
    answer: () => ({
      text: 'Start with what happened in your life. After a few questions, America lists what you may be eligible for across agencies. Your answers stay on this phone, and each agency decides.',
      steps: [FIND],
    }),
  },
  {
    topic: 'moved',
    ask: 'I moved',
    words: ['moved', 'moving', 'move', 'address*', 'new home', 'new house', 'new apartment', 'relocat*'],
    offer: (k) => !k.mismatch,
    answer: ({ mismatch }) => mismatch
      ? { text: `${mismatch}. Two agencies hold different records for you. You can see both side by side and ask the one that is wrong to fix it.`, steps: [{ title: 'Compare records', sub: 'See who has what.', icon: 'folder', href: '/compare' }] }
      : { text: 'Tell America your new address once. A letter confirms it, and then you choose which agencies hear about it.', steps: [{ title: 'New address', sub: 'Confirmed by a code in the mail.', icon: 'pin', href: '/address' }] },
  },
  {
    topic: 'show',
    ask: 'Show my ID',
    words: ['show', 'prove', 'my id', 'my age', 'over 21', 'bar', 'tsa', 'airport', 'checkpoint', 'fly', 'flying', 'citizen*', 'in person'],
    offer: () => true,
    answer: () => ({
      text: 'You can prove one thing, such as being over 21, without handing over your card. The other person sees a yes or a no, and it goes into Activity.',
      steps: [
        { title: 'Show an ID', sub: 'Prove one thing to a person in front of you.', icon: 'qr', href: '/show' },
        { title: 'TSA checkpoint', sub: 'Show your verified identity by QR or tap.', mark: 'tsa', href: '/checkpoint' },
      ],
    }),
  },
  {
    topic: 'forms',
    ask: 'What do I need to sign?',
    words: ['form*', 'sign', 'signature', 'paperwork', 'request*', 'fill out', 'fill in', 'application*', 'waiting for me'],
    offer: (k) => k.forms + k.requests > 0,
    answer: ({ forms, requests }) => ({
      text: [
        forms ? `${plural(forms, 'form is', 'forms are')} filled in from your records and waiting for you to sign.` : 'No forms are waiting for your signature.',
        requests ? `${plural(requests, 'request is', 'requests are')} waiting for an answer.` : '',
      ].filter(Boolean).join(' '),
      steps: [FORMS],
    }),
  },
  {
    topic: 'messages',
    ask: 'Any new messages?',
    words: ['message*', 'mail', 'inbox', 'letter*', 'notice*', 'unread', 'alert*', 'notification*'],
    offer: (k) => k.unread > 0,
    answer: ({ unread, newest }) => ({
      text: unread && newest ? `You have ${plural(unread, 'new message')}. The newest is from ${newest.from}: “${newest.title}”.`
        : 'Nothing new. Agencies you use reach you here, and America checks that each message is really from them.',
      steps: [{ title: 'Inbox', sub: 'Letters and questions from agencies.', icon: 'mail', href: '/inbox' }],
    }),
  },
  {
    topic: 'records',
    ask: 'What does the government know about me?',
    words: ['record*', 'know about me', 'my data', 'my file*', 'my information', 'copy', 'copies', 'earnings', 'statement*', 'privacy', 'foia', 'what do you have'],
    offer: () => true,
    answer: () => ({
      text: 'Each agency keeps its own file. You can see what it holds, pull a copy and share it yourself. America does not merge them.',
      steps: [RECORDS],
    }),
  },
  {
    topic: 'signin',
    ask: 'Sign in to the IRS',
    words: ['sign in', 'signin', 'log in', 'login', 'irs account', 'irs app', 'password', 'passkey', 'face id', 'irs'],
    offer: (k) => !k.irs,
    answer: ({ irs }) => ({
      text: irs ? 'You are signed in to the IRS on this phone. You can end that session in Activity at any time.'
        : 'Government apps offer Login with America. You approve with Face ID, and the app gets your verified name and an identifier made just for it. No password and no code.',
      steps: irs ? [ACTIVITY] : [{ title: 'Sign in to the IRS', sub: 'Opens the IRS app and comes back here to check it’s you.', mark: 'irs', app: 'irs' }],
    }),
  },
  {
    topic: 'activity',
    ask: 'Who has my information?',
    words: ['shared', 'sharing', 'share', 'who has', 'access', 'history', 'activity', 'session*', 'stop sharing', 'revoke', 'signed in', 'who can see'],
    offer: () => true,
    answer: () => ({ text: 'Activity lists everything you shared and every place you signed in. Anything still going can be ended there.', steps: [ACTIVITY] }),
  },
  {
    topic: 'family',
    ask: 'Add my child',
    words: ['child*', 'kid*', 'baby', 'son', 'daughter', 'family', 'dependent*', 'trump account*', 'newborn'],
    offer: (k) => !!k.toAdd,
    answer: ({ children, toAdd }) => ({
      text: [
        children.length ? `${list(children)} ${children.length === 1 ? 'is' : 'are'} on your Family card.` : 'Your Family card has no children on it yet.',
        toAdd ? `You can add ${toAdd}. Records confirm you are the parent, so there is nothing to upload.` : '',
      ].filter(Boolean).join(' '),
      steps: [
        ...(children.length ? [{ title: 'Family', sub: 'Your children and their accounts.', icon: 'spouse', href: '/family' } satisfies Step] : []),
        ...(toAdd ? [{ title: 'Add a child', sub: 'Records confirm you are the parent.', icon: 'heart', href: '/child' } satisfies Step] : []),
        ...(children.length || toAdd ? [] : [{ title: 'Add to your wallet', sub: 'A card an agency holds, or a person you are tied to.', icon: 'plus', href: '/add' } satisfies Step]),
      ],
    }),
  },
  {
    topic: 'delegate',
    ask: 'Let someone act for me',
    words: ['act for me', 'on my behalf', 'behalf', 'delegate*', 'caregiver', 'power of attorney', 'representative', 'my spouse', 'my mom', 'my dad', 'my parent*', 'help someone'],
    offer: () => false,
    answer: ({ acting }) => ({
      text: `${acting ? `${plural(acting, 'person acts', 'people act')} for you now. ` : ''}You can let someone act for you at one agency, for a set time. They sign in as themselves, and every use shows up in Activity.`,
      steps: [{ title: 'Let someone act for you', sub: 'A spouse, a child or a caregiver.', icon: 'person', href: '/delegates' }],
    }),
  },
  {
    topic: 'income',
    ask: 'Prove my income',
    words: ['income', 'wage*', 'pay stub*', 'fee waiver', 'scholarship', 'agi', 'salary', 'how much i make'],
    offer: () => false,
    answer: ({ income }) => ({
      text: 'You can prove your income is under a limit without showing the amount. The IRS signs the answer, and the office that asked checks the signature.',
      steps: [{ title: 'Proof of income', sub: 'For a scholarship, without pay stubs.', icon: 'doc', href: income ? '/income' : '/income-request' }],
    }),
  },
  {
    topic: 'cards',
    ask: 'Show my cards',
    words: ['passport', 'license', 'card*', 'wallet', 'veteran', 'my ids', 'credential*'],
    offer: () => false,
    answer: () => ({
      text: 'Your IDs and the cards agencies gave you are in Wallet. Tap one to open it, or the + to add another.',
      steps: [{ title: 'Wallet', sub: 'Your IDs and the cards agencies gave you.', icon: 'wallet', tab: 'wallet' }],
    }),
  },
];

/** The question as plain lowercase words with a space at each end, so a whole word can be looked for. */
const plain = (text: string) => ` ${text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

function weight(question: string, words: string[]) {
  let total = 0;
  for (const word of words) {
    const stem = word.endsWith('*');
    const want = plain(stem ? word.slice(0, -1) : word);
    if (question.includes(stem ? want.trimEnd() : want)) total += word.split(' ').length;
  }
  return total;
}

const there = (entry: Entry, known: Known) => !entry.when || entry.when(known);

/** Up to six things to ask, the ones that matter now first. */
export function suggestions(known: Known): { topic: Topic; ask: string }[] {
  return TOPICS.filter((entry) => there(entry, known) && entry.offer(known)).slice(0, 6).map(({ topic, ask }) => ({ topic, ask }));
}

/** The answer to a question in the person’s own words. A question nothing matches gets a short list of what can be asked. */
export function answer(question: string, known: Known): Answer {
  const asked = plain(question);
  let best: Entry | null = null;
  let most = 0;
  for (const entry of TOPICS) {
    if (!there(entry, known)) continue;
    const found = entry.ask === question.trim() ? 99 : weight(asked, entry.words);
    if (found > most) {
      best = entry;
      most = found;
    }
  }
  if (!best) return { topic: null, text: 'I can’t answer that yet. Here is some of what I can do.', steps: [FIND, FORMS, RECORDS] };
  return { topic: best.topic, ...best.answer(known) };
}
