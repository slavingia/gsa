import { Redirect, useLocalSearchParams } from 'expo-router';

import { Screen } from '../components/screen';
import { useHeld } from '../forms/held';
import { listed } from '../forms/catalog';
import { FormFlow, type Parts } from '../forms/flow';
import { say } from '../forms/schema.mjs';
import { closeFlow } from '../navigation';
import { fileForm, formsEndpoint, saveForm, useWallet } from '../store';

function Framed({ id, title, lead, body, actions, overlay }: Parts) {
  return (
    <Screen key={id} title={title} nav="close" lead={lead} scrollLabel={title} overlay={overlay} actions={actions}>
      {body}
    </Screen>
  );
}

export default function FormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { forms, personaId } = useWallet();
  const held = useHeld();
  const item = listed(id);
  if (!item) return <Redirect href="/forms" />;
  const { form, mark } = item;
  const filed = forms[form.id];
  const leave = () => closeFlow('/forms');
  return (
    <FormFlow
      form={form}
      mark={mark}
      held={held}
      subject={`${form.agency.id}:${personaId}`}
      endpoint={formsEndpoint}
      draft={filed?.draft}
      sent={filed?.sent}
      onDraft={(draft) => saveForm(form.id, draft)}
      onSent={(sent) => fileForm(form.id, say(form.title), form.agency.name, sent)}
      onDone={leave}
      onCancel={leave}
      frame={Framed}
    />
  );
}
