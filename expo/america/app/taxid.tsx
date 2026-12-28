import { DiscloseScreen, type Mode } from '../../src/components/disclose';
import { Heading, Row, Sheet, Status } from '../../src/components/ui';

const MODES: Mode[] = [
  {
    label: 'Valid ID',
    what: 'Taxpayer ID',
    shown: 'Valid or not, photo',
    lead: 'They learn you have a valid ITIN. Not the number.',
    rows: [
      { title: 'Taxpayer ID', sub: 'Checked with the IRS today', says: 'Valid' },
      { title: 'Your photo', sub: 'So they can match your face', says: 'Shown' },
      { title: 'The number', sub: 'Stays in your wallet', says: 'Hidden' },
    ],
    facts: () => [['Taxpayer ID', 'Valid']],
    kept: 'the number, name, birth date',
  },
  {
    label: 'Number',
    what: 'ITIN',
    shown: 'Name, number, photo',
    all: true,
    lead: 'Name and number, for a bank or a tax form.',
    rows: [
      { title: 'Your name and photo', sub: 'As on your passport', says: 'Shown' },
      { title: 'The number', sub: 'As the IRS issued it', says: 'Shown' },
      { title: 'Date of birth', sub: 'Stays in your wallet', says: 'Hidden' },
    ],
    facts: (p) => [['Name', p.name], ['ITIN', p.itin?.number ?? '900-00-0000']],
    kept: 'birth date',
  },
];

/**
 * The taxpayer number the IRS issues to someone who has no Social Security number. It can answer that the holder
 * has a valid one without giving the number away, or hand over the number where a form needs it.
 */
export default function TaxId() {
  return (
    <DiscloseScreen id="itin" title="Taxpayer ID" by="the IRS" modes={MODES}>
      <Heading>On this record</Heading>
      <Sheet>
        <Row first minHeight={58} title="Individual Taxpayer Identification Number" sub="For people with no Social Security number" right={<Status>Valid</Status>} />
        <Row minHeight={58} title="Stays valid while you file" sub="You are told before it would lapse" />
      </Sheet>
    </DiscloseScreen>
  );
}
