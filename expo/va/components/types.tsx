import { Office } from '../../src/components/office';
import { VA_CAREGIVER } from '../../src/hosted/common';
import { VA_HEALTH, VA_INTENT } from '../../src/hosted/published';
import { Header } from './va';

const FORMS = [{ label: 'Intent to file', source: VA_INTENT }, { label: 'Health care', source: VA_HEALTH }, { label: 'Caregiver support', source: VA_CAREGIVER }];
const FIRST: Record<string, number> = { 'types-long': 1, 'types-caregiver': 2 };

/** The acted staff side of the VA: it publishes three of its forms, each as one type. */
export const Types = ({ start }: { start: string }) => <Office agency="va" first={FIRST[start] ?? 0} full={start === 'types-caregiver'} published={FORMS} header={<Header section="Forms, for staff" />} />;
