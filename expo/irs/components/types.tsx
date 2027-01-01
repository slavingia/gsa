import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Waiting } from '../../src/components/controls';
import { Office } from '../../src/components/office';
import { ink, Page } from '../../src/components/portal/daylight';
import { IRS_BUSINESS_EXTENSION } from '../../src/hosted/business';
import { IRS_83B, IRS_EIN, IRS_EXTENSION, IRS_S_CORP } from '../../src/hosted/common';
import { loadGraph } from '../../src/hosted/graph-load';
import { IRS_IDENTITY_THEFT, IRS_PAYMENT_PLAN } from '../../src/hosted/published';
import { IRS_RETURN } from '../../src/hosted/tax-return';
import { useFeature } from '../../src/store';
import { Header } from './irs';

const FORMS = [
  { label: 'Identity theft', source: IRS_IDENTITY_THEFT }, { label: 'Payment plan', source: IRS_PAYMENT_PLAN }, { label: 'EIN', source: IRS_EIN }, { label: '83(b) election', source: IRS_83B },
  { label: 'S corporation', source: IRS_S_CORP }, { label: 'More time to file', source: IRS_EXTENSION }, { label: 'More time for a business', source: IRS_BUSINESS_EXTENSION },
];
const RETURN = { label: 'Tax return', source: IRS_RETURN };
const FIRST: Record<string, number> = { 'types-plan': 1, 'types-ein': 2, 'types-83b': 3 };

const header = <Header section="Forms, for staff" />;

/** The acted staff side of the IRS: it publishes some of its forms. With `taxReturns` on, a tax return is one of them. */
export function Types({ start }: { start: string }) {
  const wanted = useFeature('taxReturns');
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    if (wanted) void loadGraph().then(setReady);
  }, [wanted]);
  // The engine is a moment away, and the return can't be read before it is here. Without it the other forms stay.
  if (wanted && ready === null) return <Page title="Publish a form" header={header} enter={false} background="#F4F6FA"><View style={{ padding: 40, alignItems: 'center' }}><Waiting color={ink} /></View></Page>;
  const forms = wanted && ready ? [RETURN, ...FORMS] : FORMS;
  const first = wanted && ready && start === 'types-irs' ? 0 : forms.indexOf(FORMS[FIRST[start] ?? 0]);
  return <Office agency="irs" first={first} full={start in FIRST || forms[first] === RETURN} published={forms} header={header} />;
}
