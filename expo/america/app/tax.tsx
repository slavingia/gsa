import { RequestScreen } from '../../src/components/request';
import { useFeature } from '../../src/store';

/**
 * A tax preparer app asks for the records it needs to file a return. Three it cannot work without. The fourth is
 * extra, so it starts switched off and the request goes through without it. Access lasts until the filing deadline,
 * and it can be ended from Activity before then. When the phone asks about each return that arrives, no PIN is needed.
 */
export default function Tax() {
  const asked = useFeature('returnAlert');
  return (
    <RequestScreen
      title="Share request"
      id="tax"
      ask="Wants records to prepare your 2026 federal return"
      items={[
        { title: 'Adjusted gross income, 2025', sub: 'From IRS', short: 'AGI' },
        ...(asked ? [] : [{ title: 'Identity protection PIN', sub: 'From IRS', short: 'IP PIN' }]),
        { title: 'Dependents', sub: 'From your wallet · Family', short: 'dependents' },
        { title: 'Wage statements, 2026', sub: 'From IRS and SSA · optional', short: 'wage statements', optional: true, off: true },
      ]}
      access="Apr 15, 2027"
      lead={asked ? 'No IP PIN. Your phone asks when a return arrives.' : 'You can end access early in Activity.'}
      leadMissing={asked ? 'The preparer needs the first two items.' : 'The preparer needs the first three items.'}
      approve={(count) => `Approve ${count} items`}
      busyLabel="Asking the agencies"
      doneLead="Shared until April 15. End early in Activity."
    />
  );
}
