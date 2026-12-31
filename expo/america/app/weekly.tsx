import { useState } from 'react';
import { Platform, View } from 'react-native';

import { openApp } from '../../src/apps/phone';
import { Connection } from '../../src/components/connect';
import { Radio } from '../../src/components/controls';
import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Tap } from '../../src/components/motion';
import { Action, Body, box, Close, edge, gray, green, ink, Link, Masthead, Page, Title } from '../../src/components/portal/page';
import { Icon, Txt } from '../../src/components/ui';
import { useShort } from '../../src/frame';
import { asked, lastWeek, QUESTIONS, whole, type Answers } from '../../src/hosted/form';
import { openArrived, sendReply, sendWeek, useHosted } from '../../src/hosted/mine';
import { look } from '../../src/look';
import { closeFlow } from '../../src/navigation';
import { type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

function Choices({ ask, choices, value, onChange }: { ask: string; choices: string[]; value?: string; onChange: (choice: string) => void }) {
  return (
    <View style={{ ...box, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 4 }}>
      <Txt accessibilityRole="header" aria-level={2} style={type(17, 23, 600, ink)}>{ask}</Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel={ask}>
        {choices.map((choice, i) => (
          <Tap key={choice} accessibilityRole="radio" accessibilityLabel={choice} accessibilityState={{ checked: choice === value }} tabIndex={(value ? choice === value : i === 0) ? 0 : -1} sound={choice === value ? null : 'select'} hap={choice === value ? null : 'select'} onPress={() => onChange(choice)} scale={0.99}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderTopWidth: i ? 1 : 0, borderColor: edge }}>
            <Radio on={choice === value} />
            <Txt style={[type(16.5, 22, choice === value ? 600 : 400, ink), { flex: 1 }]}>{choice}</Txt>
          </Tap>
        ))}
      </View>
    </View>
  );
}

function Line({ done, title, sub, first }: { done: boolean; title: string; sub: string; first?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${title}. ${sub}`} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderColor: edge }}>
      <Icon name={done ? 'check' : 'clock'} size={22} sw={2.4} color={done ? green : gray} />
      <View style={{ flex: 1 }}>
        <Txt style={type(16.5, 22, 600, ink)}>{title}</Txt>
        <Txt style={type(15, 21, 400, gray)}>{sub}</Txt>
      </View>
    </View>
  );
}

/**
 * Utah's weekly claim, hosted here: the state writes the questions and decides, and has no website to run for it
 * (Sahil, 2026-12-31: “they could just use login/america to do all this wouldn’t really need to even host their own
 * website at all”). The answers are sealed on this phone before they leave it (“all end to end encrypted we can’t
 * read”), and what Utah writes back stays sealed until the person opens it.
 */
export default function Weekly() {
  const { sent, carrying, arrived, question, replied, decision } = useHosted();
  const short = useShort();
  const face = useFaceGate();
  const [answers, setAnswers] = useState<Answers>({});
  const [seen, setSeen] = useState(false);
  const [reply, setReply] = useState<string | undefined>();
  const [week] = useState(() => lastWeek(new Date()));
  const ready = whole(answers);
  const open = !!question && !replied && !arrived && !decision;

  const passed = () => {
    face.passed();
    if (!sent) void sendWeek(week, Object.fromEntries(asked(answers).map((q) => [q.id, answers[q.id]])));
    else if (arrived) void openArrived();
    else if (reply) void sendReply(reply);
  };
  const ask = () => { if (!face.asking) face.ask(); };
  const title = !sent ? 'Your weekly claim' : arrived ? 'Utah wrote back' : decision ? (decision.allowed ? 'Utah allowed this week' : 'Utah didn’t allow this week') : open ? 'Utah has a question' : 'Sent to Utah';

  return (
    <>
      <Page title="Utah weekly claim" header={<Masthead right={<Close onPress={() => closeFlow()} />} />}>
        <View style={{ paddingHorizontal: 22, paddingTop: short ? 12 : 22, paddingBottom: 16, gap: short ? 12 : 16 }}>
          <View style={{ alignItems: 'center', gap: short ? 8 : 14 }}>
            <Connection from="utah" to="america" size={short ? 44 : 60} dark={look().night} label="Utah Workforce Services’ form, in America" />
            <View style={{ gap: 4 }}>
              <Title center>{title}</Title>
              <Body center>{!sent ? `${week}. Utah wrote these questions, and Utah decides.` : arrived ? 'It’s sealed to this phone.' : decision ? (decision.allowed ? 'Utah pays you from its own system.' : decision.why ?? '') : open ? 'It’s about the week you filed.' : `Your claim for ${sent.week}.`}</Body>
            </View>
          </View>

          {!sent ? <>
            {QUESTIONS.filter((q) => !q.when || q.when(answers)).map((q) => <Choices key={q.id} ask={q.ask} choices={q.choices} value={answers[q.id]} onChange={(choice) => setAnswers((a) => ({ ...a, [q.id]: choice }))} />)}
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="lock" size={19} color={gray} />
              <Txt style={[type(15, 21, 400, gray), { flexShrink: 1 }]}>Only Utah can open your answers. America can’t.</Txt>
            </View>
            {face.note ? <Body small center>{face.note}</Body> : null}
            <Action label={ready ? `Send with ${UNLOCK}` : 'Answer each question to send'} disabled={!ready} busy={face.asking} onPress={ask} />
          </> : arrived ? <>
            {face.note ? <Body small center>{face.note}</Body> : null}
            <Action label={`Open with ${UNLOCK}`} busy={face.asking} onPress={ask} />
          </> : open ? <>
            <Choices ask={question.ask} choices={question.replies} value={reply} onChange={setReply} />
            {face.note ? <Body small center>{face.note}</Body> : null}
            <Action label={`Reply with ${UNLOCK}`} disabled={!reply} busy={face.asking} onPress={ask} />
          </> : <>
            <View style={box}>
              <Line first done title="Sealed on this phone" sub="Only Utah has the key." />
              {replied ? <Line done title="You replied" sub={replied} /> : null}
              <Line done={!carrying.length} title={carrying.length ? 'Waiting for Utah to pick up' : 'Utah has it'} sub={carrying.length ? 'America is carrying it and can’t read it.' : 'America kept no copy.'} />
              <Line done={!!decision} title={decision ? 'Decided' : 'Utah decides'} sub={decision ? 'You can appeal any decision to Utah.' : 'We’ll tell you when Utah writes back.'} />
            </View>
            {carrying.length ? (
              <View style={{ gap: 8 }}>
                <Link center label={seen ? 'Hide what America sees' : 'See what America sees'} onPress={() => setSeen((s) => !s)} />
                {seen ? <View style={{ ...box, padding: 14, gap: 6 }}>
                  <Txt style={type(15, 21, 600, ink)}>{`From ${carrying[0].recipient.slice(0, 8)}, to Utah, ${new Date(carrying[0].at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`}</Txt>
                  <Txt numberOfLines={4} style={type(13, 19, 400, gray)}>{carrying[0].envelope.ct}</Txt>
                </View> : null}
              </View>
            ) : null}
            <Action outline label="Done" onPress={() => closeFlow()} />
            <Link center label={`${Platform.OS === 'web' ? 'Browser harness' : 'Demo'}: see Utah’s side`} onPress={() => openApp('utah', 'desk', { parcels: JSON.stringify(carrying) })} />
          </>}
        </View>
      </Page>
      {face.asking ? <FaceCheck caption={sent ? 'Your weekly claim' : 'Send your weekly claim'} onPassed={passed} onCancel={face.cancel} /> : null}
    </>
  );
}
