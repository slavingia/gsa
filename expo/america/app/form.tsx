import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Chip } from '../../src/components/controls';
import { FaceCheck } from '../../src/components/face-check';
import { useFaceGate } from '../../src/components/face-gate';
import { Button } from '../../src/components/glass';
import { Mark } from '../../src/components/marks';
import { Screen } from '../../src/components/screen';
import { chevron, Heading, IconTile, Intro, Note, Row, Sheet, Status, Txt } from '../../src/components/ui';
import { feel } from '../../src/feel';
import { fill, formsFor, type Form } from '../../src/forms/forms';
import { closeFlow } from '../../src/navigation';
import { announce, sendForm, usePersona, useWallet } from '../../src/store';
import { C, type } from '../../src/theme';
import { UNLOCK } from '../../src/unlock';

export default function FormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { files, sent } = useWallet();
  const form = formsFor(files).find((f) => f.id === id);
  if (!form) return <Redirect href="/forms" />;
  return sent[form.id] ? <Sent form={form} /> : <Fill form={form} />;
}

/** A form with everything on record already in it. Each answer names the office it came from. */
function Fill({ form }: { form: Form }) {
  const person = usePersona();
  const { files, address } = useWallet();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const signing = useFaceGate();
  const [nudge, setNudge] = useState(0);
  const rows = fill(form, person, files, address.current);
  const left = form.questions.filter((q) => !answers[q.id]).length;
  const sign = () => {
    signing.passed();
    feel('success', 'success');
    sendForm(form, [...rows.map((r) => r.title), ...form.questions.map((q) => q.title)].map((t) => t.toLowerCase()), {
      id: `form-${form.id}`, agency: form.from, title: form.reply.title, at: Date.now(), read: false,
      messages: [{ from: 'agency', text: form.reply.text }], choices: form.reply.choices,
    });
  };
  return (
    <Screen
      title={form.name}
      nav="close"
      nudge={nudge}
      lead={left ? `${left === 1 ? 'One question is' : `${left} questions are`} left for you.` : signing.note ?? 'Nothing is sent until you sign.'}
      overlay={signing.asking ? <FaceCheck caption={`Sign with ${UNLOCK}`} reason={`Sign ${form.number}`} onPassed={sign} onCancel={signing.cancel} /> : null}
      actions={<Button primary label={`Sign with ${UNLOCK}`} disabled={left > 0} busy={signing.asking} onDisabledPress={() => setNudge((n) => n + 1)} onPress={signing.ask} sound="send" />}>
      <Intro>{`${form.number}. Offices that know the answer filled it in.`}</Intro>
      {form.questions.map((q) => (
        <View key={q.id}>
          <Heading>{q.title}</Heading>
          <View accessibilityRole="radiogroup" accessibilityLabel={q.title} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 20 }}>
            {q.choices.map((choice) => (
              <Chip key={choice} role="radio" label={choice} selected={answers[q.id] === choice} onPress={() => setAnswers({ ...answers, [q.id]: choice })} />
            ))}
          </View>
        </View>
      ))}
      <Heading>Already filled in</Heading>
      <Sheet>
        {rows.map((r, i) => <Row key={r.title} first={i === 0} minHeight={58} title={r.value} sub={`${r.title} · ${r.source}`} right={<Status>Filled</Status>} />)}
      </Sheet>
      <Note>{`This covers part of the form. ${form.otherWays}`}</Note>
    </Screen>
  );
}

function Sent({ form }: { form: Form }) {
  // The agency answers in the Inbox. Its banner waits until this receipt closes.
  useFocusEffect(useCallback(() => () => announce(`form-${form.id}`), [form.id]));
  return (
    <Screen title="Sent" nav="close" lead="Your receipt is in Activity." actions={<Button primary label="Done" onPress={closeFlow} sound="back" />}>
      <Sheet mt={12} style={{ padding: 18, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Mark name={form.from} size={48} />
          <View style={{ flex: 1 }}>
            <Txt accessibilityRole="header" aria-level={2} style={type(20, 25, 700)}>{form.agency}</Txt>
            <Txt style={type(14, 19, 400, '#4A5568')}>{`${form.number} · signed today`}</Txt>
          </View>
        </View>
        <Txt style={type(16, 23, 400, C.body)}>{`${form.agency} has your form. Login with America confirmed it was you who signed it.`}</Txt>
      </Sheet>
      <Heading>What happens next</Heading>
      <Sheet>
        <Row first minHeight={62} left={<IconTile name="mail" />} title="Answers come to your Inbox" sub="A letter comes too if you don’t open them." />
      </Sheet>
      <Sheet mt={10}>
        <Row first minHeight={62} left={<IconTile name="activity" />} title="See what you sent" sub="In Activity" right={chevron} onPress={() => { if (router.canDismiss()) router.dismissAll(); router.navigate('/activity'); }} />
      </Sheet>
    </Screen>
  );
}

