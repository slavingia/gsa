import { RequestScreen } from '../components/request';
import { shareTax } from '../store';

/**
 * A tax preparer app asks for the records it needs to file a return. Three it cannot work without. The fourth is
 * extra, so it starts switched off and the request goes through without it. Access lasts until the filing deadline,
 * and it can be ended from Activity before then.
 */
export default function Tax() {
  return (
    <RequestScreen
      title="Share request"
      icon="calc"
      who="Tax preparer app"
      ask="Wants records to prepare your 2026 federal return"
      items={[
        { title: 'Adjusted gross income, 2025', sub: 'From IRS', short: 'AGI' },
        { title: 'Identity protection PIN', sub: 'From IRS', short: 'IP PIN' },
        { title: 'Dependents', sub: 'From your wallet · Family', short: 'dependents' },
        { title: 'Wage statements, 2026', sub: 'From IRS and SSA · optional', short: 'wage statements', optional: true, off: true },
      ]}
      foot={[
        ['Access ends', 'Apr 15, 2027'],
        ['Logged as', 'REQ-20261211-07'],
      ]}
      lead="Records come straight from each agency. End access any time in Activity."
      leadMissing="The preparer needs the first three to file your return."
      approve={(count) => `Approve ${count} items`}
      busyLabel="Asking the agencies"
      doneLead="Shared until April 15. You can end it sooner in Activity."
      onApproved={(shared) => shareTax(shared.map((item) => item.short ?? item.title))}
    />
  );
}
