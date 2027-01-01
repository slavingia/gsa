import { Office } from '../../src/components/office';
import { IRS_IDENTITY_THEFT, IRS_PAYMENT_PLAN } from '../../src/hosted/published';
import { Header } from './irs';

/** The acted staff side of the IRS: it publishes two of its forms. */
export const Types = ({ plan }: { plan: boolean }) => <Office agency="irs" first={plan ? 1 : 0} full={plan} published={[{ label: 'Identity theft', source: IRS_IDENTITY_THEFT }, { label: 'Payment plan', source: IRS_PAYMENT_PLAN }]} header={<Header section="Forms, for staff" />} />;
