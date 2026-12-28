import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Stamp } from '../../src/components/cards';
import { Answers, useAnswers, type Source } from '../../src/components/checks';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { Rise } from '../../src/components/motion';
import { Screen } from '../../src/components/screen';
import { IconTile, Intro, Sheet, Txt } from '../../src/components/ui';
import { listNames } from '../../src/data';
import { feel } from '../../src/feel';
import { completeReview, useReview, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';

export default function RenewalCheck() {
  const found = useReview();
  const { children } = useWallet();
  const [open] = useState(found?.renewal.status === 'due' || found?.renewal.status === 'declined');
  const [done, setDone] = useState(false);
  const differ = found?.renewal.records === 'differ';
  const follow = differ || !!found?.renewal.change;
  const sources: Source[] = [
    { title: 'IRS', sub: 'Wages paid to you in 2026', left: <Mark name="irs" size={40} />, result: 'Confirmed' },
    { title: 'Utah wage records', sub: 'Already with DWS · Unemployment Insurance', left: <Mark name="dws" size={40} />, result: differ ? 'Differs' : 'Confirmed', tone: differ ? 'new' : 'good' },
    { title: 'Utah Medicaid', sub: 'DWS Eligibility Services decides', left: <Mark name="medicaid" size={40} />, result: follow ? 'Follow-up' : 'Renewed', tone: follow ? 'new' : 'good' },
  ];
  const step = useAnswers(open ? sources.length : 0, {
    onLast: completeReview,
    onDone() {
      setDone(true);
      feel(follow ? 'tick' : 'success', follow ? 'light' : 'success');
    },
  });
  if (!found) return <Redirect href="/benefits" />;
  if (!open) return <Redirect href="/medicaid" />;
  const kids = listNames(children.map((child) => child.first));
  return (
    <Screen
      title="Checking records"
      nav="close"
      reveal={done ? 1 : 0}
      lead={!done ? 'The IRS answers Utah. Utah decides.' : follow ? 'No one loses coverage while DWS checks.' : 'Your receipt is in your wallet and in Activity.'}
      actions={<Button primary label={done ? 'See your coverage' : 'Asking the agencies'} busy={!done} onPress={() => router.replace({ pathname: '/medicaid', params: { added: '1' } })} sound="cardOut" />}>
      <Intro>{`Sending DWS the federal records it needs for ${kids}.`}</Intro>
      <View style={{ marginTop: 16 }}>
        <Answers sources={sources} step={step} />
      </View>
      {done ? (
        <Rise from={10}>
          <Sheet mt={14}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
              {follow ? <IconTile name="clock" size={44} /> : <Stamp size={44} fill={C.green} check="#FFFFFF" quiet />}
              <View style={{ flex: 1, gap: 1 }}>
                <Txt style={type(17, 22, 700)}>{follow ? 'DWS needs one thing' : 'Review complete'}</Txt>
                <Txt style={type(13.5, 18, 400, C.ink2)}>
                  {follow ? `${kids} stay covered through ${found.review.followUp.covered} while DWS checks.` : `${kids} are covered through ${found.review.through}.`}
                </Txt>
              </View>
            </View>
          </Sheet>
        </Rise>
      ) : null}
    </Screen>
  );
}
