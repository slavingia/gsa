import { FullCard } from '../../src/components/cards';
import { RequestScreen } from '../../src/components/request';

/** An airline asks for a Known Traveler Number. For service members that is the DoD ID number on the back of the CAC. */
export default function Ktn() {
  return (
    <RequestScreen
      title="Airline request"
      id="ktn"
      ask="For TSA PreCheck on this booking"
      card={<FullCard design="traveler" compact />}
      items={[
        { title: 'Known Traveler Number', sub: 'From your CAC · your DoD ID number' },
        { title: 'Name, as on your ID', sub: 'From your wallet · Verified person', short: 'name' },
        { title: 'Date of birth', sub: 'From your wallet · Verified person', short: 'birth date' },
      ]}
      access="This booking"
      lead="DoD supplies the number for this booking."
      leadMissing="All three details must match your booking."
      approve="Approve and share"
      busyLabel="Checking with DoD"
      doneLead="Your booking now has your traveler number."
    />
  );
}
