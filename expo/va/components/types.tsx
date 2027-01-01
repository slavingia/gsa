import { Office } from '../../src/components/office';
import { VA_INTENT } from '../../src/hosted/published';
import { Header } from './va';

/** The acted staff side of the VA: it publishes its intent to file as one type. */
export const Types = () => <Office agency="va" published={VA_INTENT} header={<Header section="Forms, for staff" />} />;
