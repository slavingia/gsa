import { RequestScreen } from '../components/request';
import { claimAccount } from '../store';

export default function Claim() {
  return (
    <RequestScreen
      title="Claim Mia’s account"
      icon="bank"
      who="Trump Accounts"
      ask="Treasury asks who you are and whether you can manage Mia’s account"
      items={[
        { title: 'Your identity', sub: 'From your wallet · Verified person' },
        { title: 'Your authority for Mia', sub: 'From your wallet · Family' },
        { title: 'Mia’s Social Security number', sub: 'From SSA' },
      ]}
      foot={[
        ['Access', 'One time'],
        ['Logged as', 'REQ-20261211-02'],
      ]}
      lead="Nothing to upload or retype. Each answer comes from the agency that holds the record."
      leadMissing="Treasury needs all three answers to hand over the account."
      approve="Approve and claim"
      busyLabel="Asking the agencies"
      doneLead="Claimed. Mia’s account is yours to manage."
      onApproved={claimAccount}
    />
  );
}
