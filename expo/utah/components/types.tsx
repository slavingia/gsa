import { Office } from '../../src/components/office';
import { UTAH_WEEKLY } from '../../src/hosted/published';
import { Header } from './dws';

/** The acted staff side of Workforce Services: it publishes its weekly claim as one type. */
export const Types = () => <Office agency="utah" published={[{ label: 'Weekly claim', source: UTAH_WEEKLY }]} header={<Header section="Forms, for staff" />} />;
