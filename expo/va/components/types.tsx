import { Office } from '../../src/components/office';
import { VA_HEALTH, VA_INTENT } from '../../src/hosted/published';
import { Header } from './va';

/** The acted staff side of the VA: it publishes two of its forms, each as one type. */
export const Types = ({ long }: { long: boolean }) => <Office agency="va" first={long ? 1 : 0} published={[{ label: 'Intent to file', source: VA_INTENT }, { label: 'Health care', source: VA_HEALTH }]} header={<Header section="Forms, for staff" />} />;
