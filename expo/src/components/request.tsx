// A share request: an agency or app asks for named facts, you switch each one on or off, then approve.
// Approving runs the checks one by one, stamps the seal, and takes you back.
import { Redirect, router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import type { AskId } from '../data';
import { feel, timeline } from '../feel';
import { useShort } from '../frame';
import { answerRequest, useAnswer, usePersona } from '../store';
import { C, type } from '../theme';
import { Stamp } from './cards';
import { useAnswers } from './checks';
import { StepMark, Toggle } from './controls';
import { Button } from './glass';
import { Screen } from './screen';
import { IconTile, Sheet, Txt } from './ui';

export type RequestItem = {
  title: string;
  sub: string;
  /** The request still goes through without it. */
  optional?: boolean;
  /** It starts switched off. */
  off?: boolean;
  /** A short name for the log. */
  short?: string;
};

type RequestProps = {
  title: string;
  id: AskId;
  ask: string;
  items: RequestItem[];
  access: string;
  lead: string;
  /** Shown when something that is needed is switched off, to say why Approve will not go. */
  leadMissing: string;
  /** The button's words. Given a function, it is told how many items are switched on. */
  approve: string | ((count: number) => string);
  busyLabel: string;
  doneLead: string;
};

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function RequestScreen({ id, title, ask, items, access, lead, leadMissing, approve, busyLabel, doneLead }: RequestProps) {
  const short = useShort();
  const request = usePersona().asks.find((a) => a.id === id);
  const answer = useAnswer(id);
  const [previous] = useState(answer);
  const focused = useIsFocused();
  const [on, setOn] = useState(() => items.map((item) => !item.off));
  const [sent, setSent] = useState<number[]>([]);
  const [nudge, setNudge] = useState(0);
  const chosen = items.map((_, i) => i).filter((i) => on[i]);
  const all = chosen.length > 0 && items.every((item, i) => item.optional || on[i]);
  const started = sent.length > 0;
  const step = useAnswers(sent.length, () => feel('success', 'success'), () => {
    if (focused) answerRequest(id, sent.map((i) => items[i].short ?? items[i].title));
  });
  const done = started && step === sent.length;
  useFocusEffect(useCallback(() => {
    if (done) return timeline([[1350, close]]);
  }, [done]));
  if (!request || (previous && previous !== 'Declined')) return <Redirect href="/share" />;

  const label = typeof approve === 'function' ? approve(chosen.length) : approve;
  const decline = () => {
    answerRequest(id);
    close();
  };

  return (
    <Screen
      title={title}
      nav="close"
      nudge={nudge}
      lead={done ? doneLead : started ? 'Checking the items you chose.' : all ? lead : leadMissing}
      actions={
        <>
          <Button
            primary
            label={done ? 'Done' : started ? busyLabel : label}
            busy={started && !done}
            disabled={!all}
            onDisabledPress={() => setNudge((n) => n + 1)}
            onPress={done ? close : () => setSent(chosen)}
            sound={done ? 'back' : 'send'}
          />
          {started ? null : <Button label="Decline" onPress={decline} sound="back" />}
        </>
      }>
      <Sheet mt={short ? 6 : 16} style={{ paddingHorizontal: 18, paddingTop: short ? 12 : 18, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: short ? 10 : 16 }}>
          <View style={{ width: 48, height: 48 }}>{done ? <Stamp size={48} fill={C.green} check="#FFFFFF" /> : <IconTile name={request.icon} size={48} />}</View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>{request.title}</Txt>
            <Txt style={type(14, 19, 400, C.ink2)}>{ask}</Txt>
          </View>
        </View>
        {items.map((item, i) => (
          <View key={item.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: short ? 49 : 56, borderTopWidth: 1, borderColor: C.hair }}>
            <View style={{ flex: 1, gap: 1 }}>
              <Txt style={type(16, 21, 600)}>{item.title}</Txt>
              <Txt style={type(13, 17, 400, C.ink2)}>{item.sub}</Txt>
            </View>
            {started ? (
              sent.includes(i) ? (
                <View style={{ width: 54, alignItems: 'flex-end' }}>
                  <StepMark state={step > sent.indexOf(i) ? 'done' : step === sent.indexOf(i) ? 'busy' : 'idle'} />
                </View>
              ) : (
                <Txt style={type(13, 17, 600, C.ink2)}>Not shared</Txt>
              )
            ) : (
              <Toggle label={`Share ${item.title}`} value={on[i]} onChange={(v) => setOn(on.map((x, j) => (j === i ? v : x)))} />
            )}
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: short ? 8 : 14, marginTop: 4 }}>
          {[[id === 'tax' ? 'Access ends' : 'Access', access], ['Logged in', 'Activity']].map(([label, value]) => (
            <View key={label} style={{ flex: 1, gap: 3 }}>
              <Txt style={[type(11, 14, 700, C.ink2), { letterSpacing: 0.8, textTransform: 'uppercase' }]}>{label}</Txt>
              <Txt style={type(15, 19, 600)}>{value}</Txt>
            </View>
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
