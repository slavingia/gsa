import { Office } from '../../src/components/office';
import { UTAH_SNAP } from '../../src/hosted/common';
import { UTAH_WEEKLY } from '../../src/hosted/published';
import { Header } from './dws';

const FORMS = [{ label: 'Weekly claim', source: UTAH_WEEKLY }, { label: 'SNAP', source: UTAH_SNAP }];

/** The acted staff side of Workforce Services: its weekly claim, and its application for SNAP in two languages. */
export const Types = ({ snap }: { snap: boolean }) => <Office agency="utah" first={snap ? 1 : 0} full={snap} published={FORMS} header={<Header section="Forms, for staff" />} />;
