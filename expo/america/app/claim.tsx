import { Mark } from '../../src/components/marks';
import { RequestScreen } from '../../src/components/request';

export default function Claim() {
  return (
    <RequestScreen
      title="Claim Mia’s account"
      id="claim"
      mark={<Mark name="accounts" size={48} />}
      ask="Treasury asks who you are and if you can act for Mia"
      items={[
        { title: 'Your identity', sub: 'From your wallet · Verified person', short: 'Identity' },
        { title: 'Your authority for Mia', sub: 'From your wallet · Family', short: 'authority for Mia' },
        { title: 'Mia’s Social Security number', sub: 'From SSA', short: 'SSN' },
      ]}
      access="One time"
      lead="The agencies confirm the records for you."
      leadMissing="Treasury needs all three to verify your claim."
      approve="Approve and claim"
      busyLabel="Asking the agencies"
      doneLead="Claimed. You can manage Mia’s account."
    />
  );
}
