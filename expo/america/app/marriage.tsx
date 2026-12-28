import { Redirect, router } from 'expo-router';
import { useMemo } from 'react';

import { DiscloseScreen, type Mode } from '../../src/components/disclose';
import { chevron, IconTile, Note, Row, Sheet } from '../../src/components/ui';
import type { Marriage as Record } from '../../src/data';
import { usePersona } from '../../src/store';

const modes = ({ spouse, date, clerk, county, record }: Record): Mode[] => [
  {
    label: 'Married',
    what: 'Married',
    shown: 'Yes or no, photo',
    lead: 'They see that you’re married, and your photo.',
    rows: [
      { title: 'Married', sub: `Signed by the ${clerk}`, says: 'Yes' },
      { title: 'Your photo', sub: 'So they can match your face', says: 'Shown' },
      { title: 'Your spouse’s name', sub: 'And when and where you married', says: 'Hidden' },
    ],
    facts: () => [['Married', 'Yes']],
    kept: 'your spouse’s name, wedding date, record number',
  },
  {
    label: 'Spouse',
    what: `Married to ${spouse}`,
    shown: 'Both names, photo',
    lead: 'They see both names and your photo.',
    rows: [
      { title: `Married to ${spouse}`, sub: `Signed by the ${clerk}`, says: 'Yes' },
      { title: 'Your name and photo', sub: 'So they can match your face', says: 'Shown' },
      { title: 'Wedding date and place', sub: 'And the record number', says: 'Hidden' },
    ],
    facts: (p) => [['Married to', spouse], ['Name', p.name]],
    kept: 'wedding date, county, record number',
  },
  {
    label: 'Whole record',
    what: 'Marriage record',
    shown: 'Everything on the record',
    all: true,
    lead: 'They see everything on the record.',
    rows: [
      { title: 'Both names and your photo', sub: (p) => `${p.name} and ${spouse}`, says: 'Shown' },
      { title: 'Wedding date and place', sub: `${date} · ${county}`, says: 'Shown' },
      { title: 'Record number', sub: record, says: 'Shown' },
    ],
    facts: (p) => [['Spouses', `${p.name} and ${spouse}`], ['Married', date], ['County', county], ['Record', record]],
  },
];

export default function Marriage() {
  const { marriage } = usePersona();
  const list = useMemo(() => (marriage ? modes(marriage) : []), [marriage]);
  if (!marriage) return <Redirect href="/" />;
  const { clerk, tow } = marriage;
  return (
    <DiscloseScreen id="marriage" title="Marriage" by={clerk} modes={list} signed="marriage" after={<Note>{`The ${clerk} signed this record. Only the clerk can correct or withdraw it.`}</Note>}>
      <Sheet mt={10}>
        <Row first minHeight={62} left={<IconTile name="id" />} title={tow.yard} sub="Asks if you’re married to a car’s owner." right={chevron} onPress={() => router.push('/tow')} />
      </Sheet>
    </DiscloseScreen>
  );
}
