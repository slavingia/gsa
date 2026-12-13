import { listNames, type LogEntry } from '../data';
import { isEarnings, type AgencyFile, type Files, type RecordId } from './files';

type Origin = RecordId | 'verified';

export function origin(from: Origin, files: Files, home: string): Pick<AgencyFile, 'agency' | 'short' | 'title' | 'fields'> | undefined {
  if (from !== 'verified') return files[from];
  return { agency: 'Verified person', short: 'Wallet', title: 'Home confirmed by letter', fields: { 'Mailing address': home } };
}

export function mailShares(log: LogEntry[]) {
  return log.flatMap(({ id, status, receipt }) => {
    if (status !== 'Active' || receipt?.from !== 'usps' || !receipt.facts.some(([key]) => key === 'Mailing address')) return [];
    return [{ id, to: receipt.to, purpose: receipt.purpose }];
  });
}

export function mailOrder(before: string, files: Files, log: LogEntry[]): Plan {
  const targets = mailShares(log).map((share) => share.to);
  return {
    from: 'verified', to: ['usps'], fields: ['Mailing address'], update: 'Mailing address',
    purpose: `Forward mail from ${before} to your confirmed home.`,
    note: targets.length
      ? `Your wallet will also send this address to ${names(targets, files)} automatically. End any unwanted shares in Activity first.`
      : 'Only USPS gets the new address. No offices are set to receive updates.',
  };
}

export type Plan = {
  from: Origin;
  to: RecordId[];
  purpose: string;
  fields: string[];
  optional?: string[];
  update?: 'Name' | 'Mailing address';
  ongoing?: boolean;
  note: string;
  refusal?: string;
  correction?: boolean;
  requested?: boolean;
};

export type Delivery = {
  id: string;
  plan: Plan;
  facts: [string, string][];
  ongoing: boolean;
  updates: ReturnType<typeof mailShares>;
};

export type Receipt = {
  from: Origin;
  to: RecordId;
  facts: [string, string][];
  purpose: string;
  correction?: boolean;
  refusal?: string;
};

export function names(ids: RecordId[], files: Files) {
  return listNames(ids.map((id) => files[id]?.short ?? ''));
}

export function choices(from: RecordId, files: Files): Plan[] {
  const source = files[from];
  if (!source) return [];
  switch (from) {
    case 'ssa': {
      const years = Object.keys(source.fields).filter(isEarnings);
      const family = !!source.fields['Parent of'];
      const name = (to: RecordId[]): Plan => ({
        from, to, fields: ['Name'], update: 'Name', ongoing: true,
        purpose: to.length > 1 ? 'Update the name on both accounts.' : 'Update the name on your student loan.',
        note: 'Your earnings stay here. A printed ID keeps the name it had when issued.',
      });
      return [
        {
          from, to: ['irs'], fields: ['Name', ...years, ...(family ? ['Parent of'] : [])],
          optional: [...years, 'Parent of'], update: 'Name', ongoing: true,
          purpose: family ? 'Check your name, earnings and family links against IRS records.' : 'Check your name and earnings against employer reports.',
          note: 'SSA already sends wage data to the IRS. You can send your own evidence for review.',
        },
        name(['education']),
        name(['irs', 'education']),
      ];
    }
    case 'irs':
      return [{
        from, to: ['education'], fields: ['Tax year', 'Adjusted gross income'],
        purpose: 'Check your income for a student aid review.',
        note: 'Only your own figures, once. Federal law limits IRS disclosures. FAFSA has its own consent process.',
      }];
    case 'usps': {
      const mail = (to: RecordId[]): Plan => ({
        from, to, fields: ['Mailing address'], update: 'Mailing address', ongoing: true,
        purpose: to.length > 1 ? 'Update both offices so their letters reach you.' : to[0] === 'irs' ? 'Update where the IRS sends account notices.' : 'Update where VA sends benefit letters.',
        note: 'Only your mailing address changes. Your home address and license stay as they are.',
      });
      return [
        mail(['irs']),
        ...(files.va ? [mail(['va']), mail(['irs', 'va'])] : []),
        {
          from, to: ['dmv'], fields: ['Mailing address'],
          purpose: 'Check whether this address can be used as proof of residence.',
          note: 'Your wallet checks the type of proof first. An agency may need a different document.',
          refusal: 'This DMV needs proof of where you live. A forwarding order only tells it where to send mail.',
        },
      ];
    }
    case 'defense':
      return [files.va ? {
        from, to: ['va'], fields: ['Name', 'Branch', 'Service began', 'Service ended'],
        purpose: 'Confirm your period of service for a VA benefits review.',
        note: 'Your discharge details and medical history stay out.',
      } : {
        from, to: ['education'], fields: ['Name', 'Status', 'Service began'], ongoing: true,
        purpose: 'Check your active duty dates for student loan benefits.',
        note: 'Your rank and assignment stay out.',
      }];
    case 'va':
      return [{
        from, to: ['dmv'], fields: ['Combined rating', 'Effective date'], ongoing: true,
        purpose: 'Check the rating for a state vehicle fee waiver.',
        note: 'This sample program asks for your rating. No diagnosis or treatment details go with it.',
      }];
    case 'medicare':
      return [{
        from, to: ['va'], fields: ['Part A · hospital', 'Part B · medical', 'Coverage'], ongoing: true,
        purpose: 'Check when your other health coverage began and whether it is active.',
        note: 'Only enrollment goes to VA. Claims stay with Medicare.',
      }];
    default:
      return [];
  }
}

export function serviceRequest(files: Files): Plan {
  return { ...choices('defense', files)[0], requested: true, ongoing: false };
}

export const correction: Plan = {
  from: 'state', to: ['dmv'], fields: ['Name', 'Date of birth'], correction: true,
  purpose: 'Ask the DMV to check the birth date against your passport.',
  note: 'Only the DMV can change its file. It may ask you for more proof.',
};

export function dateInReview(log: LogEntry[]) {
  return log.some(({ receipt }) => receipt?.correction);
}

export function activeShare(plan: Plan, log: LogEntry[]) {
  return log.some(({ status, receipt }) => status === 'Active' && receipt?.from === plan.from && plan.to.includes(receipt.to));
}

export function sharingOptions(id: RecordId, files: Files, log: LogEntry[]) {
  if (id === 'dmv') return dateInReview(log) ? 'Correction in review. Only the DMV can change this record.' : 'The birth date differs from your passport. Ask the DMV to check it first.';
  if (id === 'state') return 'Use your name and birth date to ask for a DMV correction, or show your passport in person.';
  if (id === 'census') return 'The IRS can’t inspect confidential household answers. This personal transcript is separate.';
  const targets = new Set(choices(id, files).filter((p) => !p.refusal).flatMap((p) => p.to));
  if (!targets.size) return 'For you only. No other office accepts this copy in the sample.';
  const offices = [...targets].map((to) => to === 'irs' ? 'the IRS' : files[to]?.short);
  return `Send selected details to ${offices.join(' or ')}${targets.size > 1 ? ', or both' : ''}.`;
}

export function sharedWith(id: RecordId, log: LogEntry[], files: Files) {
  const recipients = new Set<RecordId>();
  const active = new Set<RecordId>();
  let ended = false;
  for (const { receipt, status } of log) {
    if (receipt?.from !== id || receipt.refusal) continue;
    recipients.add(receipt.to);
    if (status === 'Active') active.add(receipt.to);
    if (status === 'Ended') ended = true;
  }
  if (!recipients.size) return '';
  const term = active.size === recipients.size ? 'Updates on'
    : active.size ? `Updates only to ${names([...active], files)}`
      : ended ? 'Updates ended' : 'Once';
  return `Shared with ${names([...recipients], files)} · ${term}`;
}
