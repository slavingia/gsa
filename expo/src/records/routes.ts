import { listNames, type LogEntry } from '../data';
import { isEarnings, TODAY, type AgencyFile, type Files, type RecordId } from './files';

type Origin = RecordId | 'verified';
export type Address = { current: string; pending: string | null; version: number };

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

export type RecordRequestId = 'earnings' | 'family-review' | 'service' | 'student-name' | 'student-aid'
  | 'irs-mail' | 'va-mail' | 'residence' | 'rating' | 'coverage' | 'birth-date' | 'household' | `forward-${number}`;

export type Plan = {
  id: RecordRequestId;
  from: Origin;
  to: RecordId;
  summary: string;
  purpose: string;
  fields: string[];
  optional?: string[];
  update?: 'Name' | 'Mailing address';
  ongoing?: boolean;
  note: string;
  refusal?: string;
  blocked?: boolean;
  correction?: boolean;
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
  updated?: string;
  purpose: string;
  correction?: boolean;
  refusal?: string;
};

export function names(ids: RecordId[], files: Files) {
  return listNames(ids.map((id) => files[id]?.short ?? ''));
}

export function recordRequests(files: Files, log: LogEntry[], address: Address): Plan[] {
  const years = Object.keys(files.ssa?.fields ?? {}).filter(isEarnings);
  const family = !!files.ssa?.fields['Parent of'];
  const changed = files.ssa?.updated === TODAY && log.some((entry) => entry.request === 'earnings' && entry.receipt && entry.receipt.updated !== TODAY);
  const requests: Plan[] = [
    {
      id: changed ? 'family-review' : 'earnings', from: 'ssa', to: 'irs',
      summary: changed ? 'New review of your Social Security record' : 'Name and earnings from Social Security',
      purpose: files.irs?.fields.Name !== files.ssa?.fields.Name ? 'The IRS wants to update your name and check income.'
        : family ? 'The IRS is checking income and family ties for taxes.' : 'The IRS is checking your name and income for taxes.',
      fields: ['Name', ...years, ...(family ? ['Parent of'] : [])],
      optional: [...years, 'Parent of'], update: 'Name', ongoing: true,
      note: 'The IRS already gets wage reports. This review is separate.',
    },
    files.va ? {
      id: 'service', from: 'defense', to: 'va', fields: ['Name', 'Branch', 'Service began', 'Service ended'],
      summary: 'Service dates from Defense',
      purpose: 'Confirm your period of service for a benefits review.',
      note: 'Your discharge details and medical history stay out.',
    } : {
      id: 'service', from: 'defense', to: 'education', fields: ['Name', 'Status', 'Service began'],
      summary: 'Active duty status from Defense',
      purpose: 'Check your active duty dates for student loan benefits.',
      note: 'Your rank and assignment stay out.',
    },
    {
      id: 'irs-mail', from: 'usps', to: 'irs', fields: ['Mailing address'], update: 'Mailing address', ongoing: true,
      summary: 'Mailing address from USPS',
      purpose: 'Update where you get IRS account notices.',
      note: 'The IRS asks for future changes too. Choose Once to approve only today’s address.',
    },
    {
      id: 'va-mail', from: 'usps', to: 'va', fields: ['Mailing address'], update: 'Mailing address', ongoing: true,
      summary: 'Mailing address from USPS',
      purpose: 'Update where you get VA benefit letters.',
      note: 'VA asks for future changes too. Choose Once to approve only today’s address.',
    },
    {
      id: 'student-name', from: 'ssa', to: 'education', fields: ['Name'], update: 'Name',
      summary: 'Name from Social Security',
      purpose: 'Update the name on your student loan.',
      note: 'Your earnings stay private. Your printed ID keeps the name it had when issued.',
    },
    {
      id: 'student-aid', from: 'irs', to: 'education', fields: ['Tax year', 'Adjusted gross income'],
      summary: 'Income from the IRS',
      purpose: 'Check your income for a student aid review.',
      note: 'Federal law limits IRS disclosures. FAFSA has its own consent process.',
    },
    {
      id: 'rating', from: 'va', to: 'dmv', fields: ['Combined rating', 'Effective date'],
      summary: 'Disability rating from VA',
      purpose: 'Check your eligibility for Utah’s disabled veteran license plate.',
      note: 'Today the DMV takes a letter that certifies your status. No diagnosis or treatment details go with your rating.',
    },
    {
      id: 'coverage', from: 'medicare', to: 'va', fields: ['Part A · hospital', 'Part B · medical', 'Coverage'],
      summary: 'Coverage dates from Medicare',
      purpose: 'Check when your other coverage began and whether it is active.',
      note: 'Only enrollment dates and status are requested. Medicare claims stay private.',
    },
    {
      id: 'birth-date', from: 'state', to: 'dmv', fields: ['Name', 'Date of birth'], correction: true,
      summary: 'Birth date from your passport',
      purpose: 'Check a possible error in the birth date on your driving record.',
      note: `The DMV has ${files.dmv?.fields['Date of birth']}. Only the DMV can correct its file. It may ask for more proof.`,
    },
    {
      id: 'residence', from: 'usps', to: 'dmv', fields: ['Mailing address'],
      summary: 'Proof of residence',
      purpose: 'Verify where you live for a license renewal.',
      note: 'The DMV checks whether it accepts a forwarding order before it gets any address.',
      refusal: 'The DMV needs proof of where you live. A forwarding order only shows where your mail goes.',
    },
    {
      id: 'household', from: 'census', to: 'irs', fields: [], blocked: true,
      summary: 'Household answers from the Census Bureau',
      purpose: 'Check an address against confidential household answers.',
      note: 'Title 13, section 9 bars this use of confidential census reports. Approval can’t override the law.',
    },
  ];
  const before = files.usps?.fields['Mailing address'];
  if (before && !address.pending && address.current !== before) {
    const targets = mailShares(log).map((share) => share.to);
    requests.unshift({
      id: `forward-${address.version}`, from: 'verified', to: 'usps', fields: ['Mailing address'], update: 'Mailing address',
      summary: 'Confirmed address for mail forwarding',
      purpose: `Forward mail from ${before} to your confirmed address.`,
      note: targets.length
        ? `${names(targets, files)} will also get this address under your earlier approval. You can end updates in Activity first.`
        : 'Only USPS gets this address. No other agency has approval for updates.',
    });
  }
  return requests.filter(({ id, from, to }) => (from === 'verified' || files[from]) && files[to] && !log.some((e) => e.request === id));
}

export function dateInReview(log: LogEntry[]) {
  return log.some(({ receipt }) => receipt?.correction);
}

export function activeShare(plan: Plan, log: LogEntry[]) {
  return log.some(({ status, receipt }) => status === 'Active' && receipt?.from === plan.from && plan.to === receipt.to);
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
