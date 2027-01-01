import { Office } from '../../src/components/office';
import { IRS_IDENTITY_THEFT } from '../../src/hosted/published';
import { Header } from './irs';

/** The acted staff side of the IRS: it publishes its identity theft affidavit as one type. */
export const Types = () => <Office agency="irs" published={[{ label: 'Identity theft', source: IRS_IDENTITY_THEFT }]} header={<Header section="Forms, for staff" />} />;
