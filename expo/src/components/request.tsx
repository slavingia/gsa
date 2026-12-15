// A share request: an agency or app asks for named facts, you switch each one on or off, then approve.
// Approving runs the checks one by one, stamps the seal, and takes you back.
import { Redirect, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { AskId } from '../data';
import { feel, timeline } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { answerRequest, useAnswer, usePersona } from '../store';
import { C, type } from '../theme';
import { Stamp } from './cards';
import { useAnswers } from './checks';
import { StepMark, Toggle } from './controls';
import { Button } from './glass';
import { Screen } from './screen';
import { IconTile, Sheet, Txt } from './ui';

type RequestItem = {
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
  mark?: ReactNode;
  card?: ReactNode;
  confirmation?: string;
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

type ChoiceProps = {
  item: RequestItem;
  position: number;
  compact: boolean;
  step: number | null;
  onChange: (value: boolean) => void;
};

function RecordChoice({ item, position, compact, step, onChange }: ChoiceProps) {
  const short = useShort();
  const selected = position >= 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: compact ? 45 : short ? 49 : 56, borderTopWidth: 1, borderColor: C.hair }}>
      <View style={{ flex: 1, gap: 1 }}>
        <Txt style={type(16, 21, 600)}>{item.title}</Txt>
        <Txt style={type(13, 17, 400, C.ink2)}>{item.sub}</Txt>
      </View>
      {step === null ? (
        <Toggle label={`Share ${item.title}`} value={selected} onChange={onChange} />
      ) : selected ? (
        <View style={{ width: 54, alignItems: 'flex-end' }}>
          <StepMark state={step > position ? 'done' : step === position ? 'busy' : 'idle'} />
        </View>
      ) : (
        <Txt style={type(13, 17, 600, C.ink2)}>Not shared</Txt>
      )}
    </View>
  );
}

export function AccessTerm({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <Txt style={[type(11, 14, 700, C.ink2), { letterSpacing: 0.8, textTransform: 'uppercase' }]}>{label}</Txt>
      <Txt style={type(15, 19, 600)}>{value}</Txt>
    </View>
  );
}

type FixedRequest = Pick<RequestProps, 'title' | 'ask' | 'lead' | 'access'> & {
  mark: ReactNode;
  name: string;
  actions: ReactNode;
  children: ReactNode;
  accessLabel?: string;
  note?: ReactNode;
};

export function RequestScreen(props: RequestProps | FixedRequest) {
  return 'actions' in props ? <RequestPage {...props} /> : <Choices {...props} />;
}

function Choices({ id, title, ask, mark, card, confirmation, items, access, lead, leadMissing, approve, busyLabel, doneLead }: RequestProps) {
  const short = useShort();
  const request = usePersona().asks.find((a) => a.id === id);
  const answer = useAnswer(id);
  const [previous] = useState(answer);
  const focused = useIsFocused();
  const [on, setOn] = useState(() => items.map((item) => !item.off));
  const [started, setStarted] = useState(false);
  const [nudge, setNudge] = useState(0);
  const chosen = items.filter((_, i) => on[i]);
  const all = chosen.length > 0 && items.every((item, i) => item.optional || on[i]);
  const step = useAnswers(started ? chosen.length : 0, {
    onLast() {
      if (focused) answerRequest(id, chosen.map((item) => item.short ?? item.title));
    },
    onDone: () => feel('success', 'success'),
  });
  const done = started && step === chosen.length;
  useFocusEffect(useCallback(() => {
    if (done && !confirmation) return timeline([[1350, closeFlow]]);
  }, [confirmation, done]));
  if (!request || (previous && previous !== 'Declined')) return <Redirect href="/share" />;

  const compact = short && !!card;
  const label = typeof approve === 'function' ? approve(chosen.length) : approve;
  const decline = () => {
    answerRequest(id);
    closeFlow();
  };

  return (
    <RequestPage
      title={title}
      name={done && confirmation ? confirmation : request.title}
      ask={done && confirmation ? request.title : ask}
      mark={done ? <Stamp size={48} fill={C.green} check="#FFFFFF" /> : mark ?? <IconTile name={request.icon} size={48} />}
      accessLabel={id === 'tax' ? 'Access ends' : 'Access'}
      access={access}
      card={card}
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
            onPress={done ? closeFlow : () => setStarted(true)}
            sound={done ? 'back' : 'send'}
          />
          {started ? null : <Button label="Decline" onPress={decline} sound="back" />}
        </>
      }>
      {items.map((item, i) => (
        <RecordChoice
          key={item.title}
          item={item}
          compact={compact}
          position={chosen.indexOf(item)}
          step={started ? step : null}
          onChange={(value) => setOn(on.map((x, j) => (j === i ? value : x)))}
        />
      ))}
    </RequestPage>
  );
}

function RequestPage({ title, mark, name, ask, card, nudge, lead, actions, children, accessLabel = 'Access', access, note }: FixedRequest & { card?: ReactNode; nudge?: number }) {
  const short = useShort();
  const compact = short && !!card;
  return (
    <Screen title={title} card={card} nav="close" nudge={nudge} lead={lead} actions={actions}>
      <Sheet mt={short ? 6 : 16} style={{ paddingHorizontal: 18, paddingTop: compact ? 8 : short ? 12 : 18, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: compact ? 6 : short ? 10 : 16 }}>
          <View style={{ width: 48, height: 48 }}>{mark}</View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>{name}</Txt>
            <Txt style={type(14, 19, 400, C.ink2)}>{ask}</Txt>
          </View>
        </View>
        {children}
        <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: compact ? 5 : short ? 8 : 14, marginTop: card ? 0 : 4 }}>
          <AccessTerm label={accessLabel} value={access} />
          <AccessTerm label="Logged in" value="Activity" />
        </View>
      </Sheet>
      {note}
    </Screen>
  );
}
