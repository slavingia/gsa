import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '../../src/components/glass';
import { AccessTerm } from '../../src/components/request';
import { Screen } from '../../src/components/screen';
import { IconTile, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { closeFlow } from '../../src/navigation';
import { declineInPerson, show, usePersona, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';

export default function Tow() {
  const short = useShort();
  const person = usePersona();
  const { marriage } = person;
  const { log } = useWallet();
  if (!marriage) return <Redirect href="/" />;
  const { spouse, clerk, tow } = marriage;
  const what = `Married to ${spouse}`;
  const shown = log.some((e) => e.title === tow.yard && e.status === 'Shared');
  const code = () => {
    show({ signed: 'marriage', to: tow.yard, what, shown: 'Both names, photo', by: clerk, photo: true, facts: [['Married to', spouse], ['Name', person.name]], kept: 'wedding date, county, record number' });
    router.push('/present');
  };
  const decline = () => {
    declineInPerson(tow.yard, 'Proof of marriage');
    closeFlow();
  };
  return (
    <Screen
      title="Release request"
      nav="close"
      lead={shown ? 'Shown. It’s logged in Activity.' : 'Or bring the certificate, or the owner comes in.'}
      actions={
        <>
          {shown ? <Button primary label="Done" onPress={closeFlow} sound="back" /> : null}
          <Button primary={!shown} label={shown ? 'Show a new code' : 'Show a code'} onPress={code} />
          {shown ? null : <Button label="Decline" onPress={decline} sound="back" />}
        </>
      }>
      <Sheet mt={short ? 6 : 16} style={{ paddingHorizontal: 18, paddingTop: short ? 12 : 18, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: short ? 10 : 16 }}>
          <IconTile name="id" />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={type(18, 23, 700)}>{tow.yard}</Txt>
            <Txt style={type(14, 19, 400, C.ink2)}>Asks if you’re married to the registered owner</Txt>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: short ? 10 : 14 }}>
          <AccessTerm label="Vehicle" value={tow.vehicle} />
          <AccessTerm label="Plate" value={tow.plate} />
          <AccessTerm label="Owner" value={spouse} />
        </View>
      </Sheet>
      <Sheet mt={10}>
        <Row first minHeight={58} title={what} sub={`Signed by the ${clerk}`} right={<Status>Yes</Status>} />
        <Row minHeight={58} title="Your name and photo" sub="So the desk can match your face" right={<Status>Shown</Status>} />
        <Row minHeight={58} title="Wedding date and county" sub="And the record number" right={<Status color={C.ink2}>Hidden</Status>} />
      </Sheet>
      <Note>The yard’s reader checks the clerk’s signature. The clerk isn’t told.</Note>
    </Screen>
  );
}
