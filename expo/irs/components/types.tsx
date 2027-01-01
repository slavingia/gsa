import { Office } from '../../src/components/office';
import { IRS_BUSINESS_EXTENSION } from '../../src/hosted/business';
import { IRS_83B, IRS_EIN, IRS_EXTENSION, IRS_S_CORP } from '../../src/hosted/common';
import { IRS_IDENTITY_THEFT, IRS_PAYMENT_PLAN } from '../../src/hosted/published';
import { Header } from './irs';

const FORMS = [
  { label: 'Identity theft', source: IRS_IDENTITY_THEFT }, { label: 'Payment plan', source: IRS_PAYMENT_PLAN }, { label: 'EIN', source: IRS_EIN }, { label: '83(b) election', source: IRS_83B },
  { label: 'S corporation', source: IRS_S_CORP }, { label: 'More time to file', source: IRS_EXTENSION }, { label: 'More time for a business', source: IRS_BUSINESS_EXTENSION },
];
const FIRST: Record<string, number> = { 'types-plan': 1, 'types-ein': 2, 'types-83b': 3 };

/** The acted staff side of the IRS: it publishes some of its forms. */
export const Types = ({ start }: { start: string }) => <Office agency="irs" first={FIRST[start] ?? 0} full={start in FIRST} published={FORMS} header={<Header section="Forms, for staff" />} />;
