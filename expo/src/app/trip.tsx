import { RequestScreen } from '../components/request';
import { shareTrip } from '../store';

/** An airline asks for passport details before an international flight. They come from State, not from typing. */
export default function Trip() {
  return (
    <RequestScreen
      title="Check-in request"
      icon="plane"
      who="Airline app"
      ask="Wants your passport details to check you in for an international flight"
      items={[
        { title: 'Passport number and expiry', sub: 'From the State Department' },
        { title: 'Name, as on your passport', sub: 'From the State Department' },
        { title: 'Date of birth', sub: 'From your wallet · Verified person' },
        { title: 'Nationality', sub: 'From the State Department' },
      ]}
      foot={[
        ['Access', 'This flight'],
        ['Logged as', 'REQ-20261211-09'],
      ]}
      lead="Nothing to copy from the photo page. The details come straight from State."
      leadMissing="The airline needs all four to check you in."
      approve="Approve and share"
      busyLabel="Checking with State"
      doneLead="Shared. You are checked in with your passport details."
      onApproved={shareTrip}
    />
  );
}
