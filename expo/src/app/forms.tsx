import { router } from 'expo-router';

import { Mark } from '../components/marks';
import { Screen } from '../components/screen';
import { chevron, Heading, Note, Row, Sheet, Status } from '../components/ui';
import { FORMS, type Listed } from '../forms/catalog';
import { say } from '../forms/schema.mjs';
import { useWallet } from '../store';
import { C } from '../theme';

export default function Forms() {
  const { forms } = useWallet();
  const open = ({ form }: Listed) => router.push({ pathname: '/form', params: { id: form.id } });
  const sent = FORMS.filter((f) => forms[f.form.id]?.sent);
  const rest = FORMS.filter((f) => !forms[f.form.id]?.sent);
  const rows = (items: Listed[]) => (
    <Sheet>
      {items.map((item, i) => {
        const { form, mark } = item;
        const filed = forms[form.id];
        const state = filed?.sent ? `Sent · ${filed.sent.receipt.number}` : filed?.draft && filed.draft.at !== 'start' ? 'Draft on this phone' : `About ${form.notice.minutes} minutes`;
        return (
          <Row
            key={form.id}
            first={i === 0}
            minHeight={68}
            label={`${say(form.title)}. ${form.agency.name}. ${state}.`}
            left={<Mark name={mark} size={40} />}
            title={say(form.title)}
            sub={`${form.agency.name} · ${state}`}
            right={filed?.sent ? <Status>Sent</Status> : filed?.draft && filed.draft.at !== 'start' ? <Status color={C.blue}>Resume</Status> : chevron}
            onPress={() => open(item)}
          />
        );
      })}
    </Sheet>
  );
  return (
    <Screen title="Forms" nav="back" lead="Agencies write the questions. This app asks them." scrollLabel="Forms">
      {rest.length ? <Heading>Ready to fill in</Heading> : null}
      {rest.length ? rows(rest) : null}
      {sent.length ? <Heading>Sent</Heading> : null}
      {sent.length ? rows(sent) : null}
      <Note>Each form fills in what you have already proved, if you say so, and goes straight to its agency.</Note>
    </Screen>
  );
}
