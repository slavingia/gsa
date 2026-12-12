import { DiscloseScreen, type Mode } from '../components/disclose';
import { Heading, Row, Sheet, Status } from '../components/ui';
import { usePersona } from '../store';

const MODES: Mode[] = [
  {
    label: 'Valid pass',
    what: 'Parks pass',
    shown: 'Valid or not, photo',
    lead: 'The gate learns your pass is good. Nothing else.',
    rows: [
      { title: 'Parks pass', sub: 'Checked with the Park Service today', says: 'Valid' },
      { title: 'Your photo', sub: 'So they can match your face', says: 'Shown' },
      { title: 'How you qualified', sub: 'Stays in your wallet', says: 'Hidden' },
    ],
    facts: () => [['Admits', 'Holder and one vehicle']],
    kept: 'name, how you qualified',
  },
  {
    label: 'Whole pass',
    what: 'National parks pass',
    shown: 'Everything on the pass',
    all: true,
    lead: 'The whole pass, as it reads at a park gate.',
    rows: [
      { title: 'Your name and photo', sub: 'As on the pass', says: 'Shown' },
      { title: 'Kind of pass', sub: 'Which says how you qualified', says: 'Shown' },
      { title: 'Valid through', sub: 'As on the pass', says: 'Shown' },
    ],
    facts: (p) => [['Name', p.name], ['Pass', p.pass?.kind ?? 'Annual'], ['Valid through', p.pass?.thru ?? '12 / 2027'], ['Admits', 'Holder and one vehicle']],
  },
];

/**
 * A card the wallet found. The Park Service gives veterans a free lifetime pass and people serving now a free
 * annual one. Another agency already knows which you are, so the pass can simply turn up.
 */
export default function Parks() {
  const { pass } = usePersona();
  return (
    <DiscloseScreen id="parks" title="National parks pass" by="the National Park Service" modes={MODES}>
      <Heading>On this pass</Heading>
      <Sheet>
        {pass ? <Row first minHeight={58} title={pass.kind} sub={`${pass.why} · ${pass.from} confirmed it`} right={<Status>Free</Status>} /> : null}
        <Row first={!pass} minHeight={58} title="Covers entrance fees" sub="At national parks and other federal recreation sites" />
      </Sheet>
    </DiscloseScreen>
  );
}
