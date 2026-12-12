import { RequestScreen } from '../components/request';
import { shareKtn } from '../store';

/** An airline asks for a Known Traveler Number. For service members that is the DoD ID number on the back of the CAC. */
export default function Ktn() {
  return (
    <RequestScreen
      title="Airline request"
      icon="plane"
      who="Airline app"
      ask="Wants your Known Traveler Number, so your boarding pass can carry TSA PreCheck"
      items={[
        { title: 'Known Traveler Number', sub: 'From your CAC · your DoD ID number' },
        { title: 'Name, as on your ID', sub: 'From your wallet · Verified person' },
        { title: 'Date of birth', sub: 'From your wallet · Verified person' },
      ]}
      foot={[
        ['Access', 'This booking'],
        ['Logged as', 'REQ-20261211-05'],
      ]}
      lead="Nothing to copy from the back of your card. The number comes straight from DoD."
      leadMissing="The airline needs all three to match you to your number."
      approve="Approve and share"
      busyLabel="Checking with DoD"
      doneLead="Shared. Your booking now has your traveler number."
      onApproved={shareKtn}
    />
  );
}
