import { RequestScreen } from '../components/request';
import { shareRental } from '../store';

/** A car rental app asks whether you may drive and are old enough. It gets those answers, not a picture of the license. */
export default function Rental() {
  return (
    <RequestScreen
      title="Rental request"
      icon="id"
      who="Car rental app"
      ask="Wants to know that you may drive and that you are over 25"
      items={[
        { title: 'Licensed to drive', sub: 'From State DMV · class D' },
        { title: 'Over 25', sub: 'Yes or no, not your birth date' },
        { title: 'Name, as on your license', sub: 'From State DMV' },
      ]}
      foot={[
        ['Access', 'This rental'],
        ['Logged as', 'REQ-20261211-08'],
      ]}
      lead="No picture of your license. Each answer comes straight from the DMV."
      leadMissing="The rental desk needs all three to hand over the keys."
      approve="Approve and share"
      busyLabel="Checking with the DMV"
      doneLead="Shared. The rental desk has what it needs."
      onApproved={shareRental}
    />
  );
}
