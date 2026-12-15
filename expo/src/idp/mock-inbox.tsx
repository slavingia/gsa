import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Heading, Sheet, Txt } from '../components/ui';
import { C, type } from '../theme';
import { idp, type Inbox } from './client';
import { LinkRow } from './parts';

export function MockInbox({ want, to, watch, onUse }: { want: 'message' | 'authenticator'; to?: string; watch: unknown; onUse: (code: string) => void }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  useEffect(() => {
    let live = true;
    idp.inbox().then((next) => live && setInbox(next), () => live && setInbox(null));
    return () => {
      live = false;
    };
  }, [watch]);
  if (!inbox) return null;
  const message = want === 'message' ? inbox.messages.find((m) => !to || m.to === to) ?? inbox.messages[0] : null;
  const app = want === 'authenticator' ? inbox.authenticator_codes.find((c) => !to || c.email === to) : null;
  const code = message?.code ?? app?.code ?? null;
  if (!message && !app) return null;
  return (
    <>
      <Heading>Mock API inbox</Heading>
      <Sheet>
        <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 4 }}>
          <Txt style={type(13.5, 18, 600, C.ink2)}>{message ? `${message.kind === 'sms' ? 'Text message' : 'Email'} to ${message.to}` : 'Authentication app'}</Txt>
          <Txt style={type(15, 21, 400)}>{message ? message.text : `Current code: ${app?.code}`}</Txt>
        </View>
        {code ? <LinkRow label={`Use code ${code}`} onPress={() => onUse(code)} /> : null}
      </Sheet>
    </>
  );
}
