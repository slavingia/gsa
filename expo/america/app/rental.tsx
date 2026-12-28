import { RequestScreen } from '../../src/components/request';

/** A car rental app asks whether you may drive and are old enough. It gets those answers, not a picture of the license. */
export default function Rental() {
  return (
    <RequestScreen
      title="Rental request"
      id="rental"
      ask="Wants to know that you may drive and that you are over 25"
      items={[
        { title: 'Licensed to drive', sub: 'From Utah DLD · class D' },
        { title: 'Over 25', sub: 'Yes or no, not your birth date', short: 'over 25' },
        { title: 'Name, as on your license', sub: 'From Utah DLD', short: 'name' },
      ]}
      access="This rental"
      lead="The rental desk gets no image of your license."
      leadMissing="The rental desk needs all three answers."
      approve="Approve and share"
      busyLabel="Checking the license"
      doneLead="Shared. The rental desk has what it needs."
    />
  );
}
