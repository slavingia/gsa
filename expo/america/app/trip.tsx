import { RequestScreen } from '../../src/components/request';

/** An airline asks for passport details before an international flight. They come from State, not from typing. */
export default function Trip() {
  return (
    <RequestScreen
      title="Check-in request"
      id="trip"
      ask="Wants your passport details for international check-in"
      items={[
        { title: 'Passport number and expiry', sub: 'From the State Department' },
        { title: 'Name, as on your passport', sub: 'From the State Department', short: 'name' },
        { title: 'Date of birth', sub: 'From your wallet · Verified person', short: 'birth date' },
        { title: 'Nationality', sub: 'From the State Department', short: 'nationality' },
      ]}
      access="This flight"
      lead="State supplies your passport details."
      leadMissing="The airline needs all four to check you in."
      approve="Approve and share"
      busyLabel="Checking with State"
      doneLead="Shared. You’re checked in for this flight."
    />
  );
}
