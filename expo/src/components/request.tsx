// A share request: an agency or app asks for named facts, you switch each one on or off, then approve.
// Approving runs the checks one by one, stamps the seal, and takes you back.
import { Redirect, useFocusEffect, useIsFocused } from 'expo-router';
import { Fragment, useCallback, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { AskId } from '../data';
import { feel, timeline } from '../feel';
import { useShort } from '../frame';
import { closeFlow } from '../navigation';
import { isEarnings } from '../records/files';
import { activeShare, origin, type Plan, type Delivery } from '../records/routes';
import { DeliveryProgress } from '../records/transfer';
import { answerRequest, approveDelivery, dismissRecordRequest, useAnswer, usePersona, useWallet } from '../store';
import { C, type } from '../theme';
import { Stamp } from './cards';
import { useAnswers } from './checks';
import { Segmented, StepMark, Toggle } from './controls';
import { Button } from './glass';
import { Screen } from './screen';
import { IconTile, Note, Sheet, Txt, type IconName } from './ui';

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
  step: number | null;
  onChange: (value: boolean) => void;
  compact?: boolean;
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

type SheetProps = {
  title: string;
  icon: IconName;
  ask: string;
  done?: boolean;
  access: string;
  accessLabel: string;
  term?: ReactNode;
  mark?: ReactNode;
  compact?: boolean;
  flush?: boolean;
  children: ReactNode;
};

function RequestSheet({ title, icon, ask, done, access, accessLabel, term, mark, compact, flush, children }: SheetProps) {
  const short = useShort();
  return (
    <Sheet mt={short ? 6 : 16} style={{ paddingHorizontal: 18, paddingTop: compact ? 8 : short ? 12 : 18, paddingBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: compact ? 6 : short ? 10 : 16 }}>
        <View style={{ width: 48, height: 48 }}>{done ? <Stamp size={48} fill={C.green} check="#FFFFFF" /> : mark ?? <IconTile name={icon} size={48} />}</View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={[type(20, 24, 700), { letterSpacing: -0.2 }]}>{title}</Txt>
          <Txt style={type(14, 19, 400, C.ink2)}>{ask}</Txt>
        </View>
      </View>
      {children}
      <View style={{ flexDirection: 'row', alignItems: term ? 'center' : 'stretch', gap: term ? 14 : 12, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C3C9D4', paddingVertical: compact ? 5 : short ? 8 : 14, marginTop: flush ? 0 : 4 }}>
        {term ? <View style={{ flex: 2.4 }}>{term}</View> : <AccessTerm label={accessLabel} value={access} />}
        {term ? <AccessTerm label="Requested" value="Updates" /> : <AccessTerm label="Logged in" value="Activity" />}
      </View>
    </Sheet>
  );
}

function CardRequest({ id, title, ask, mark, card, confirmation, items, access, lead, leadMissing, approve, busyLabel, doneLead }: RequestProps) {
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
    <Screen
      title={title}
      card={card}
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
            onPress={done ? closeFlow : () => setStarted(true)}
            sound={done ? 'back' : 'send'}
          />
          {started ? null : <Button label="Decline" onPress={decline} sound="back" />}
        </>
      }>
      <RequestSheet title={done && confirmation ? confirmation : request.title} icon={request.icon} ask={done && confirmation ? request.title : ask} done={done} mark={mark} compact={compact} flush={!!card} access={access} accessLabel={id === 'tax' ? 'Access ends' : 'Access'}>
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
      </RequestSheet>
    </Screen>
  );
}

function AgencyReview({ plan }: { plan: Plan }) {
  const { files, log, sending, address } = useWallet();
  const { from, to, purpose, optional, refusal } = plan;
  const receiver = files[to]!.short;
  const short = useShort();
  const active = activeShare(plan, log);
  const years = plan.fields.filter(isEarnings);
  const [year, setYear] = useState(0);
  const fields = plan.fields.filter((key) => !isEarnings(key) || key === years[year]);
  const [selected, setSelected] = useState(() => fields.filter((key) => key !== 'Parent of'));
  const [term, setTerm] = useState(0);
  const [nudge, setNudge] = useState(0);
  const [delivery, setDelivery] = useState<Delivery>();
  if (delivery) return <DeliveryProgress delivery={delivery} />;
  const file = origin(from, files, address.current);
  if (!file) return <Redirect href="/records" />;
  const chooseTerm = plan.ongoing && !active;
  const ongoing = !!chooseTerm && term === 1;
  const missing = plan.fields.find((key) => !optional?.includes(key) && !selected.includes(key));
  const changeYear = (i: number) => {
    setSelected(selected.map((key) => key === years[year] ? years[i] : key));
    setYear(i);
  };
  const items = fields.map((key) => ({
    key,
    title: key === 'Parent of' ? 'Family link · optional' : optional?.includes(key) ? `${key} · optional` : key,
    sub: key === 'Parent of' ? `Parent of ${file.fields[key]}` : file.fields[key],
  }));
  const approve = () => setDelivery(approveDelivery(plan.id, selected, ongoing));
  const decline = () => {
    dismissRecordRequest(plan.id);
    closeFlow('/share');
  };
  const action = refusal ? 'Approve if accepted' : ongoing ? 'Approve updates' : 'Approve once';
  const title = `${receiver} request`;
  const lead = missing ? `${missing} is needed for this request.` : short ? undefined : 'Only the details you approve are shared.';
  const warning = years.length ? 'No new children or years.' : 'Includes future moves.';
  const note = ongoing ? `${warning} End in Activity. Earlier copies stay with ${receiver === 'IRS' ? 'the IRS' : receiver}.`
    : active ? 'You can end earlier updates in Activity. This approval is for one time only.' : plan.note;
  return (
    <Screen title={title} nav="close" nudge={nudge} lead={lead} actions={
      <View style={{ flexDirection: short ? 'row' : 'column', alignItems: short ? 'center' : 'stretch', gap: 10 }}>
        <View style={short ? { flex: 2 } : undefined}>
          <Button primary label={sending ? 'Please wait' : action} busy={!!sending} disabled={!!missing}
            onDisabledPress={() => setNudge((n) => n + 1)} onPress={approve} sound="send" />
        </View>
        <View style={short ? { flex: 1 } : undefined}>
          <Button label="Decline" onPress={decline} sound="back" />
        </View>
      </View>
    }>
      <RequestSheet title={`From ${file.agency.length > 20 ? file.short : file.agency}`} icon="building" ask={purpose} access="Once" accessLabel="Access"
        term={chooseTerm ? <Segmented inset label="How long to allow access" options={['Once', 'Ongoing']} index={term} onChange={setTerm} /> : null}>
        {items.map((item) => {
          const { key } = item;
          return (
            <Fragment key={isEarnings(key) ? 'earnings' : key}>
              <RecordChoice item={item} position={selected.indexOf(key)} step={null}
                onChange={(on) => setSelected(on ? [...selected, key] : selected.filter((f) => f !== key))} />
              {key === years[year] && years.length > 1 && selected.includes(key) ? (
                <View style={{ marginBottom: 6 }}>
                  <Segmented inset label="Earnings year" options={years.map((name) => name.slice(0, 4))} index={year} onChange={changeYear} />
                </View>
              ) : null}
            </Fragment>
          );
        })}
      </RequestSheet>
      {missing && short ? null : <Note>{note}</Note>}
    </Screen>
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

export function RequestScreen(props: RequestProps | { plan: Plan } | FixedRequest) {
  if ('plan' in props) return <AgencyReview plan={props.plan} />;
  return 'actions' in props ? <RequestPage {...props} /> : <CardRequest {...props} />;
}
