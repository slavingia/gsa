import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';

import { Radio, Toggle } from '../components/controls';
import { FaceCheck } from '../components/face-check';
import { Button } from '../components/glass';
import { Mark, type Emblem } from '../components/marks';
import { Pop, Tap } from '../components/motion';
import { Heading, Icon, Row, Sheet, Txt, type IconName } from '../components/ui';
import { C, onDenim, type } from '../theme';
import { deliver, publish } from './agency';
import { needed, proofFor, type Held } from './attributes';
import { keyOf, problems, RESPONSES, say, shiftDate, visiblePages, type Answer, type Answers, type Element, type Form, type Origins } from './schema.mjs';
import { makeHolder, prepare, type Holder, type Receipt } from './submission.mjs';

export type Draft = { at: 'start' | 'review' | number; answers: Answers; shared: Record<string, boolean> };
export type Line = { label: string; value: string; proved: boolean };
export type Sent = { receipt: Receipt; lines: Line[] };
export type Step = { form: string; title: string; help: string };
export type Parts = { id: string; title: string; lead: string; body: ReactNode; actions: ReactNode; overlay: ReactNode };

type Props = {
  form: Form;
  mark: Emblem;
  held: Held;
  subject: string;
  endpoint?: string | null;
  draft?: Draft;
  sent?: Sent;
  onDraft?: (draft: Draft) => void;
  onSent?: (sent: Sent) => void;
  onDone: () => void;
  onCancel: () => void;
  onAsk?: (step: Step) => void;
  frame?: (parts: Parts) => ReactNode;
};

const EMPTY: Draft = { at: 'start', answers: {}, shared: {} };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

let holder: Promise<Holder> | undefined;

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function readDate(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function readTime(iso: string) {
  const d = new Date(iso);
  const hour = d.getHours() % 12 || 12;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ${hour}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

function sharing(element: Element, form: Form, draft: Draft) {
  const key = keyOf(element.scope)!;
  return draft.shared[key] ?? (form.data.required ?? []).includes(key);
}

function settled(form: Form, draft: Draft, held: Held) {
  const answers: Answers = { ...draft.answers };
  const origins: Origins = {};
  for (const page of form.pages) {
    for (const element of page.elements) {
      const key = keyOf(element.scope)!;
      const property = form.data.properties[key];
      if (element.control === 'proved') {
        const proof = proofFor(element, held);
        if (proof && sharing(element, form, draft)) {
          answers[key] = proof.value;
          origins[key] = `proved:${element.fill!.attribute}`;
        } else delete answers[key];
      } else if (answers[key] === undefined && element.control === 'stepper') answers[key] = property.minimum;
      else if (answers[key] === undefined && element.control === 'date') answers[key] = shiftDate(today(), element.earliest! >= 0 ? element.earliest! : element.latest!);
    }
  }
  return { answers, origins };
}

function valueOf(element: Element, value: Answer | undefined) {
  if (value === undefined || value === '') return 'Left blank';
  if (element.control === 'yesno') return value ? 'Yes' : 'No';
  if (element.control === 'date') return readDate(String(value));
  if (element.control === 'radio') return say(element.options![String(value)]);
  if (Array.isArray(value)) return value.length ? value.map((v) => say(element.options![v])).join(', ') : 'Left blank';
  return String(value);
}

function Fact({ icon, children }: { icon: IconName; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-start' }}>
      <View style={{ marginTop: 2 }}>
        <Icon name={icon} size={16} sw={2.2} color={icon === 'check' ? C.green : C.ink2} />
      </View>
      <Txt style={[type(13.5, 19, 400, C.ink2), { flex: 1 }]}>{children}</Txt>
    </View>
  );
}

function Label({ element, error }: { element: Element; error?: string }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 13, paddingBottom: 6, gap: 2 }}>
      <Txt accessibilityRole="header" aria-level={3} style={type(16.5, 22, 700)}>{say(element.label)}</Txt>
      {element.hint ? <Txt style={type(13.5, 18, 400, C.ink2)}>{say(element.hint)}</Txt> : null}
      {error ? (
        <Txt accessibilityRole="alert" accessibilityLiveRegion="assertive" style={type(13.5, 18, 600, C.red)}>{error}</Txt>
      ) : null}
    </View>
  );
}

function Round({ label, icon, onPress, disabled }: { label: string; icon: IconName; onPress: () => void; disabled: boolean }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} sound="select" hap="select" scale={0.92} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#E8EDF5', alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}>
      <Icon name={icon} size={20} sw={2.4} color="#1B3A6B" />
    </Tap>
  );
}

function Stepped({ says, less, more, onLess, onMore }: { says: string; less: string | null; more: string | null; onLess: () => void; onMore: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 14 }}>
      <Round label={less ?? 'No lower'} icon="back" disabled={!less} onPress={onLess} />
      <Txt accessibilityLiveRegion="polite" style={[type(19, 25, 700), { flex: 1, textAlign: 'center' }]}>{says}</Txt>
      <Round label={more ?? 'No higher'} icon="next" disabled={!more} onPress={onMore} />
    </View>
  );
}

function Ticks({ element, value, set }: { element: Element; value: string[]; set: (next: string[]) => void }) {
  return (
    <View accessibilityRole="list" accessibilityLabel={say(element.label)}>
      {Object.keys(element.options!).map((option) => {
        const on = value.includes(option);
        const title = say(element.options![option]);
        return (
          <Tap key={option} accessibilityRole="checkbox" accessibilityLabel={title} accessibilityState={{ checked: on }} scale={1} highlight="rgba(20,33,61,0.07)" sound="select" hap="select" onPress={() => set(on ? value.filter((v) => v !== option) : [...value, option])}>
            <View style={{ minHeight: 52, marginLeft: 16, paddingRight: 16, borderTopWidth: 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Txt style={[type(16, 21, 600), { flex: 1 }]}>{title}</Txt>
              <View style={{ width: 24, height: 24 }}>
                <View style={{ position: 'absolute', width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#758197' }} />
                <Pop show={on} style={{ width: 24, height: 24, borderRadius: 6, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="check" size={15} sw={3} color="#FFFFFF" />
                </Pop>
              </View>
            </View>
          </Tap>
        );
      })}
    </View>
  );
}

function Question({ form, element, draft, held, error, change }: { form: Form; element: Element; draft: Draft; held: Held; error?: string; change: (draft: Draft) => void }) {
  const key = keyOf(element.scope)!;
  const property = form.data.properties[key];
  const label = say(element.label);
  const value = draft.answers[key];
  const set = (next: Answer | undefined) => change({ ...draft, answers: { ...draft.answers, [key]: next } });

  if (element.control === 'proved') {
    const proof = proofFor(element, held);
    const on = sharing(element, form, draft);
    return (
      <Sheet mt={10}>
        <Label element={element} error={error} />
        <View style={{ paddingHorizontal: 16, paddingBottom: 13, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, gap: 1 }}>
              <Txt style={type(17, 23, 600, proof && on ? C.ink : C.ink2)}>{proof ? (on ? proof.value : 'Left off this form') : 'Not in your wallet'}</Txt>
              <Txt style={type(13.5, 18, 400, C.ink2)}>{proof ? proof.source : `Your wallet doesn’t hold ${needed(element)}, so this is left off.`}</Txt>
            </View>
            {proof ? <Toggle label={`Fill in ${label}`} value={on} onChange={(next) => change({ ...draft, shared: { ...draft.shared, [key]: next } })} /> : null}
          </View>
          <Fact icon="info">{say(element.why)}</Fact>
        </View>
      </Sheet>
    );
  }

  if (element.control === 'radio' || element.control === 'yesno') {
    const options: [Answer, string][] = element.control === 'yesno' ? [[true, 'Yes'], [false, 'No']] : Object.keys(element.options!).map((option) => [option, say(element.options![option])]);
    return (
      <Sheet mt={10}>
        <Label element={element} error={error} />
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {options.map(([option, title], i) => (
            <Row key={String(option)} minHeight={52} title={title} checked={value === option} tabStop={value === undefined ? i === 0 : value === option} right={<Radio on={value === option} />} onPress={() => set(option)} sound="select" hap="select" />
          ))}
        </View>
      </Sheet>
    );
  }

  if (element.control === 'checkboxes') {
    return (
      <Sheet mt={10}>
        <Label element={element} error={error} />
        <Ticks element={element} value={Array.isArray(value) ? value : []} set={set} />
      </Sheet>
    );
  }

  if (element.control === 'stepper') {
    const n = typeof value === 'number' ? value : property.minimum!;
    return (
      <Sheet mt={10}>
        <Label element={element} error={error} />
        <Stepped says={String(n)} less={n > property.minimum! ? `One fewer. ${label}` : null} more={n < property.maximum! ? `One more. ${label}` : null} onLess={() => set(n - 1)} onMore={() => set(n + 1)} />
      </Sheet>
    );
  }

  if (element.control === 'date') {
    const first = shiftDate(today(), element.earliest!);
    const last = shiftDate(today(), element.latest!);
    const day = typeof value === 'string' ? value : element.earliest! >= 0 ? first : last;
    return (
      <Sheet mt={10}>
        <Label element={element} error={error} />
        <Stepped says={readDate(day)} less={day > first ? `A day earlier. ${label}` : null} more={day < last ? `A day later. ${label}` : null} onLess={() => set(shiftDate(day, -1))} onMore={() => set(shiftDate(day, 1))} />
      </Sheet>
    );
  }

  const written = typeof value === 'string' ? value : '';
  return (
    <Sheet mt={10}>
      <Label element={element} error={error} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 13, gap: 4 }}>
        <TextInput
          accessibilityLabel={label}
          value={written}
          onChangeText={(next) => set(next)}
          maxLength={property.maxLength}
          placeholder="Type here"
          placeholderTextColor="#8A93A3"
          style={[type(16.5, 23, 500), { minHeight: 46, borderWidth: 2, borderColor: '#758197', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }]}
        />
        <Txt style={[type(12.5, 16, 400, C.ink2), { textAlign: 'right' }]}>{`${[...written].length} of ${property.maxLength}`}</Txt>
      </View>
    </Sheet>
  );
}

function Stack({ title, lead, body, actions, overlay }: Omit<Parts, 'id'>) {
  return (
    <View style={{ gap: 0, paddingVertical: 10 }}>
      <Txt accessibilityRole="header" aria-level={2} style={[type(22, 28, 800, '#FFFFFF'), onDenim, { marginHorizontal: 20 }]}>{title}</Txt>
      {body}
      <Txt style={[type(13, 18, 400, C.soft), onDenim, { textAlign: 'center', marginHorizontal: 24, marginTop: 12 }]}>{lead}</Txt>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 10 }}>{actions}</View>
      {overlay}
    </View>
  );
}

const WHY = {
  missing: 'Choose an answer to go on.',
  invalid: 'That answer doesn’t fit. Check it and try again.',
  unproved: 'This has to come from your wallet.',
  unasked: '',
};

export function FormFlow({ form, mark, held, subject, endpoint, draft: given, sent: kept, onDraft, onSent, onDone, onCancel, onAsk, frame = Stack }: Props) {
  const [own, setOwn] = useState<Draft>(given ?? EMPTY);
  const [done, setDone] = useState<Sent | undefined>(kept);
  const sent = kept ?? done;
  const draft = given ?? own;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [helping, setHelping] = useState(false);
  const [ways, setWays] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'face' | 'sending' | 'failed'>('idle');
  const live = useRef(true);
  useEffect(() => () => {
    live.current = false;
  }, []);

  const agency = form.agency.name;
  const change = (next: Draft) => {
    setOwn(next);
    onDraft?.(next);
  };
  const { answers, origins } = settled(form, draft, held);
  const pages = visiblePages(form, answers);
  const fills = form.pages.flatMap((p) => p.elements).filter((e) => e.control === 'proved');
  const lacking = fills.filter((e) => (form.data.required ?? []).includes(keyOf(e.scope)!) && !proofFor(e, held));
  const go = (at: Draft['at']) => {
    setErrors({});
    setHelping(false);
    change({ ...draft, at });
  };
  const otherWays = (
    <Sheet mt={10}>
      <Row first minHeight={54} left={<Icon name="mail" size={22} color="#1B3A6B" />} title="Other ways to do this" sub={ways ? undefined : 'The app is never the only way.'} right={<Icon name={ways ? 'up' : 'down'} size={18} sw={2.2} color="#718096" />} label={`Other ways to do this, ${ways ? 'shown' : 'hidden'}`} onPress={() => setWays(!ways)} />
      {ways ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 7 }}>
          {form.otherWays.map((way) => (
            <Fact key={say(way)} icon="next">{say(way)}</Fact>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
  const header = (
    <Sheet mt={10} style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Mark name={mark} size={44} />
        <View style={{ flex: 1 }}>
          <Txt style={type(16, 21, 700)}>{agency}</Txt>
          <Txt style={type(13.5, 18, 400, C.ink2)}>{say(form.summary)}</Txt>
        </View>
      </View>
    </Sheet>
  );

  if (sent) {
    const { receipt, lines } = sent;
    return frame({
      id: 'sent',
      title: 'Sent',
      lead: 'Find this again under Forms.',
      overlay: null,
      actions: <Button primary label="Done" onPress={onDone} />,
      body: (
        <>
          <Sheet mt={10} style={{ padding: 18, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Mark name={mark} size={44} />
              <View style={{ flex: 1 }}>
                <Txt accessibilityRole="header" aria-level={2} style={type(18, 24, 700)}>{`${agency} has your form`}</Txt>
                <Txt style={type(13.5, 18, 400, C.ink2)}>{say(form.title)}</Txt>
              </View>
            </View>
            <View style={{ gap: 2 }}>
              <Txt style={type(13.5, 18, 400, C.ink2)}>Confirmation number</Txt>
              <Txt selectable style={type(24, 30, 800)}>{receipt.number}</Txt>
              <Txt style={type(13.5, 18, 400, C.ink2)}>{`Received ${readTime(receipt.receivedAt)}`}</Txt>
            </View>
            <View style={{ gap: 7, paddingTop: 12, borderTopWidth: 1, borderColor: C.hair }}>
              <Fact icon="check">{`The receipt is signed by ${agency} and was checked on this phone.`}</Fact>
              <Fact icon="lock">{`Your answers were sealed for ${agency}. Login.gov could not read them.`}</Fact>
              <Fact icon="person">Signed on this phone after Face ID.</Fact>
            </View>
          </Sheet>
          <Heading>What you sent</Heading>
          <Sheet>
            {lines.map((line, i) => (
              <Row key={line.label} first={i === 0} minHeight={54} title={line.value} sub={line.proved ? `${line.label} · from your wallet` : line.label} />
            ))}
          </Sheet>
        </>
      ),
    });
  }

  if (draft.at === 'start' || lacking.length) {
    const { notice } = form;
    const count = fills.filter((e) => proofFor(e, held)).length;
    return frame({
      id: 'start',
      title: say(form.title),
      lead: lacking.length ? 'Nothing was sent.' : 'Nothing is sent until you sign at the end.',
      overlay: null,
      actions: lacking.length ? <Button primary label="Close" onPress={onCancel} /> : <Button primary label={Object.keys(draft.answers).length ? 'Pick up where you left off' : 'Start'} onPress={() => go(pages[0].index)} />,
      body: (
        <>
          {header}
          {lacking.length ? (
            <Sheet mt={10} style={{ padding: 16, gap: 8 }}>
              <Txt accessibilityRole="header" aria-level={2} style={type(17, 23, 700)}>This form can’t be filled in here</Txt>
              <Txt style={type(15, 21, 400, '#2A3344')}>{`It needs ${lacking.map(needed).join(' and ')}, and your wallet doesn’t hold ${lacking.length === 1 ? 'one' : 'them'}. ${agency} takes this form other ways.`}</Txt>
              {form.otherWays.map((way) => (
                <Fact key={say(way)} icon="next">{say(way)}</Fact>
              ))}
            </Sheet>
          ) : (
            <>
              <Sheet mt={10} style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 8 }}>
                <Fact icon="clock">{`About ${notice.minutes} minutes, in ${form.pages.length} short steps.`}</Fact>
                <Fact icon="wallet">{count ? `${count} ${count === 1 ? 'answer comes' : 'answers come'} from your wallet. You choose each one.` : 'Nothing is taken from your wallet.'}</Fact>
                <Fact icon="lock">{`Your answers go to ${agency} only. Login.gov can’t read them.`}</Fact>
              </Sheet>
              <Heading>Before you start</Heading>
              <Sheet style={{ padding: 16, gap: 8 }}>
                <Txt style={type(14.5, 20, 400, '#2A3344')}>{`${say(notice.purpose)} ${say(notice.use)}`}</Txt>
                <Txt style={type(14.5, 20, 400, '#2A3344')}>{`${RESPONSES[notice.response]}${notice.authority ? ` ${say(notice.authority)}` : ''}`}</Txt>
                <Txt style={type(13, 18, 400, C.ink2)}>{`OMB No. ${notice.omb} · Expires ${readDate(notice.expires).slice(5)}. An agency may not ask for, and you are not required to give, this information unless a valid OMB control number is shown. ${say(notice.comments)}`}</Txt>
              </Sheet>
              {otherWays}
            </>
          )}
        </>
      ),
    });
  }

  if (draft.at === 'review') {
    const lines: Line[] = pages.flatMap((p) => p.elements.map((element) => ({ label: say(element.label), value: valueOf(element, answers[keyOf(element.scope)!]), proved: !!origins[keyOf(element.scope)!] })));
    const send = async () => {
      setPhase('sending');
      try {
        const ready = await publish(form, endpoint);
        const signed = await prepare({ form: ready, answers, origins, holder: await (holder ??= makeHolder()), subject });
        const receipt = await deliver(ready, signed, endpoint);
        if (!live.current) return;
        setPhase('idle');
        const result = { receipt, lines: lines.filter((line) => line.value !== 'Left blank') };
        setDone(result);
        onSent?.(result);
      } catch {
        if (live.current) setPhase('failed');
      }
    };
    return frame({
      id: 'review',
      title: 'Review your information',
      lead: phase === 'failed' ? 'Nothing was sent. You can try again.' : 'Nothing has been sent yet.',
      overlay: phase === 'face' ? <FaceCheck onPassed={send} /> : null,
      actions: (
        <>
          <Button primary busy={phase === 'sending'} label={phase === 'sending' ? 'Sending' : phase === 'failed' ? 'Try again' : 'Sign and send'} onPress={() => setPhase('face')} />
          <Button label="Back" sound="back" onPress={() => go(pages[pages.length - 1].index)} />
        </>
      ),
      body: (
        <>
          {phase === 'failed' ? (
            <View accessibilityRole="alert" style={{ marginHorizontal: 20, marginTop: 10, borderRadius: 14, backgroundColor: '#FDECEA', borderLeftWidth: 4, borderColor: C.red, paddingHorizontal: 14, paddingVertical: 11 }}>
              <Txt style={type(15, 21, 600, '#7A1712')}>{`${agency} didn’t take the form just now. Your answers are still here.`}</Txt>
            </View>
          ) : null}
          {pages.map((p) => (
            <View key={p.index}>
              <Heading right={<Tap accessibilityRole="button" accessibilityLabel={`Change ${say(p.page.title)}`} onPress={() => go(p.index)} style={{ minHeight: 30, justifyContent: 'center', paddingLeft: 12 }}><Txt style={[type(13.5, 18, 700, '#FFFFFF'), onDenim]}>Change</Txt></Tap>}>{say(p.page.title)}</Heading>
              <Sheet>
                {p.elements.map((element, i) => {
                  const key = keyOf(element.scope)!;
                  const off = element.control === 'proved' && !origins[key];
                  return <Row key={key} first={i === 0} minHeight={54} title={off ? 'Left off this form' : valueOf(element, answers[key])} sub={origins[key] ? `${say(element.label)} · from your wallet` : say(element.label)} />;
                })}
              </Sheet>
            </View>
          ))}
          <Heading>Your signature</Heading>
          <Sheet style={{ padding: 16, gap: 8 }}>
            <Txt style={type(16, 23, 600)}>{say(form.sign.statement)}</Txt>
            <Fact icon="person">Face ID signs this on your phone. It takes the place of a signature on paper.</Fact>
          </Sheet>
        </>
      ),
    });
  }

  const index = pages.findIndex((p) => p.index === draft.at);
  const current = pages[Math.max(index, 0)];
  const title = say(current.page.title);
  const help = say(current.page.help);
  const next = () => {
    const found = problems(form, answers, origins);
    const said: Record<string, string> = {};
    for (const element of current.elements) {
      const key = keyOf(element.scope)!;
      const why = found[key];
      if (!why) continue;
      said[key] = element.control === 'proved' ? `${agency} needs this to take the form. Turn it on, or use another way.` : element.control === 'text' ? 'That is too long.' : WHY[why];
    }
    if (Object.keys(said).length) return setErrors(said);
    change({ ...draft, answers: Object.fromEntries(Object.entries(answers).filter(([key]) => !origins[key])) as Answers, at: index + 1 < pages.length ? pages[index + 1].index : 'review' });
    setErrors({});
    setHelping(false);
  };
  return frame({
    id: `step-${current.index}`,
    title: say(form.title),
    lead: Object.keys(errors).length ? 'One answer needs another look.' : 'Saved on this phone as you go.',
    overlay: null,
    actions: (
      <>
        <Button primary label="Continue" onPress={next} />
        <Button label="Back" sound="back" onPress={() => go(index > 0 ? pages[index - 1].index : 'start')} />
      </>
    ),
    body: (
      <>
        <Heading mt={12}>{`Step ${index + 1} of ${pages.length} · ${title}`}</Heading>
        <View style={{ marginTop: -10 }}>
          {current.elements.map((element) => (
            <Question key={keyOf(element.scope)} form={form} element={element} draft={draft} held={held} error={errors[keyOf(element.scope)!]} change={change} />
          ))}
        </View>
        <Sheet mt={10}>
          <Row first minHeight={54} left={<Icon name="info" size={22} color="#1B3A6B" />} title="Help with this step" right={<Icon name={helping ? 'up' : 'down'} size={18} sw={2.2} color="#718096" />} label={`Help with this step, ${helping ? 'shown' : 'hidden'}`} onPress={() => setHelping(!helping)} />
          {helping ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 10 }}>
              <Txt style={type(15, 21, 400, '#2A3344')}>{help}</Txt>
              {onAsk ? (
                <Tap accessibilityRole="button" accessibilityLabel="Ask about this step" onPress={() => onAsk({ form: form.id, title, help })} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Txt style={type(15.5, 21, 600, C.blue)}>Ask about this step</Txt>
                </Tap>
              ) : null}
            </View>
          ) : null}
        </Sheet>
      </>
    ),
  });
}
