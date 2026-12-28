import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../../src/components/glass';
import { Screen } from '../../src/components/screen';
import { Heading, Intro, Note, Row, Sheet, Status } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { C } from '../../src/theme';
import { checkAge, verifierAvailable, type Outcome } from '../../src/verifier';

const AGE = 21;

export default function IdVerifier() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  useEffect(() => {
    verifierAvailable().then(setReady);
  }, []);

  const check = async () => {
    setBusy(true);
    setOutcome(null);
    const result = await checkAge(AGE);
    setOutcome(result);
    feel(result.kind === 'approved' ? 'success' : 'end', result.kind === 'approved' ? 'success' : 'warning');
    setBusy(false);
  };

  const lead = outcome ? (outcome.kind === 'failed' ? 'That did not work. Nothing was read.' : 'Checked. This phone kept nothing.') : ready ? 'Hold the other phone near the top of this one.' : ready === null ? 'Looking for the ID reader.' : 'This phone has no ID reader.';
  return (
    <Screen
      title="Check an age in person"
      nav="close"
      mark={outcome && outcome.kind !== 'failed' ? 'Real check, nothing kept' : undefined}
      lead={lead}
      actions={ready ? busy ? <Button primary label="Waiting for the other phone" busy /> : <Button primary label={outcome ? 'Check another' : `Check for ${AGE} or over`} onPress={check} sound="send" /> : undefined}>
      <Intro>{ready ? 'The iPhone’s own reader checks an ID in the other phone’s wallet and shows the answer on its own sheet. This app is told only whether you approved it.' : 'On an iPhone built with Apple’s reader, this checks an ID in another phone’s wallet. Here there is nothing to check with.'}</Intro>
      <Heading>Asks for</Heading>
      <Sheet>
        <Row first minHeight={52} title={`${AGE} or over`} sub="From a driver’s license or a passport-based ID. Yes or no, shown by the iPhone" right={<Status color={C.ink2}>Not kept</Status>} />
      </Sheet>
      {outcome ? (
        <>
          <Heading>Came back</Heading>
          <Sheet>
            <Row
              first
              minHeight={58}
              title={outcome.kind === 'approved' ? 'Approved' : outcome.kind === 'rejected' ? 'Rejected' : outcome.kind === 'undecided' ? 'No decision' : 'Not checked'}
              sub={outcome.kind === 'failed' ? outcome.why : 'What you chose on the iPhone’s sheet'}
              right={outcome.kind === 'approved' ? <Status>Yes</Status> : <Status color={C.red}>No</Status>}
            />
          </Sheet>
          <Note>No name, birth date or photo reaches this app. The iPhone shows them to you and then forgets them.</Note>
        </>
      ) : null}
      <View style={{ height: 4 }} />
    </Screen>
  );
}
