import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Connection } from '../../src/components/connect';
import { Toggle } from '../../src/components/controls';
import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Action, Body, box, Close, edge, gray, ink, Masthead, Page, Title } from '../../src/components/portal/page';
import { Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { look } from '../../src/look';
import { answerMedicaid, cancelSignIn, readPassport, usePersona, useSender, useWallet } from '../../src/store';
import { type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

/**
 * What goes to a Utah Medicaid application, before any of it goes. The details come from the passport's chip. The one
 * extra number is off until the person turns it on. America says plainly what it leaves to Utah: it never asks for
 * someone's immigration status, checks it or keeps it.
 */
export default function MedicaidShare() {
  const sender = useSender();
  const { proof } = useWallet();
  const person = usePersona();
  const short = useShort();
  const [i94, setI94] = useState(false);
  const face = useFaceGate();
  if (sender !== 'medicaid') return <Redirect href="/" />;
  const passport = readPassport(proof);
  const rows = [
    ['Name', person.name],
    ['Birth date', person.born],
    ...(passport ? [['Passport', `${person.itin ? `${person.itin.country} · ` : ''}${person.passport.number}`]] : []),
  ];
  const row = (first: boolean) => ({ minHeight: short ? 46 : 50, paddingHorizontal: 16, paddingVertical: short ? 6 : 11, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 12, borderTopWidth: first ? 0 : 1, borderColor: edge });
  return (
    <>
      <Page title="Share with Utah Medicaid" header={<Masthead right={<Close onPress={cancelSignIn} />} />}>
        <View style={{ paddingHorizontal: 22, paddingTop: short ? 12 : 28, paddingBottom: 16, gap: short ? 12 : 18 }}>
          <View style={{ alignItems: 'center', gap: short ? 10 : 18 }}>
            <Connection from="medicaid" to="america" size={short ? 48 : 72} dark={look().night} label="Your Utah Medicaid application is asking America who you are" />
            <Title center>Share with your Medicaid application?</Title>
          </View>
          <View style={box}>
            {rows.map(([label, value], i) => (
              <View key={label} style={row(i === 0)}>
                <Txt style={type(16, 21, 400, gray)}>{label}</Txt>
                <Txt style={[type(16, 21, 600, ink), { flexShrink: 1, textAlign: 'right' }]}>{value}</Txt>
              </View>
            ))}
            {passport ? (
              <View style={row(false)}>
                <View style={{ flex: 1 }}>
                  <Txt style={type(16, 21, 600, ink)}>Add your I-94 number</Txt>
                  <Txt style={type(14, 19, 400, gray)}>Optional. It can help Utah find your record.</Txt>
                </View>
                <Toggle label="Add your I-94 number" value={i94} onChange={setI94} />
              </View>
            ) : null}
          </View>
          <Body small>America doesn’t ask for your immigration status, check it or keep it. Utah checks it with USCIS and decides.</Body>
          {face.note ? <Body small>{face.note}</Body> : null}
          <View style={{ gap: 10 }}>
            <Action label={`Share with ${UNLOCK}`} busy={face.asking} onPress={() => { if (!face.asking) face.ask(); }} />
            <Action outline label="Don’t share" onPress={cancelSignIn} />
          </View>
        </View>
      </Page>
      {face.asking ? <FaceCheck caption="Share with your application" onPassed={() => { face.passed(); answerMedicaid(i94); }} onCancel={face.cancel} /> : null}
    </>
  );
}
