import { Mark } from '../components/marks';
import { RequestScreen } from '../components/request';
import { usePersona } from '../store';

export default function IRS() {
  const person = usePersona();
  return (
    <RequestScreen
      title="Sign in to the IRS"
      id="irs"
      mark={<Mark name="irs" size={48} />}
      ask="This sample account needs identity assurance level 2 (IAL2)."
      items={[
        { title: 'Verified identity', sub: `${person.name} · IAL2`, short: 'Name and IAL2 confirmation' },
        { title: 'Account identifier', sub: 'A unique link to your existing IRS account', short: 'IRS account link' },
      ]}
      access="One sign-in"
      lead="Your ID and selfie stay out of this request."
      leadMissing="The IRS needs both to match your account."
      approve="Approve sign-in"
      busyLabel="Signing in"
      doneLead="Signed in to the sample IRS account."
      confirmation="You’re signed in"
    />
  );
}
