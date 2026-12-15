import { useEffect, useState, type ReactNode } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { Tap } from '../components/motion';
import { Heading, Sheet, Txt } from '../components/ui';
import { C, type } from '../theme';
import { idp, IdpError, type Inbox } from './client';

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  first?: boolean;
  secret?: boolean;
  hint?: string;
  kind?: 'email' | 'code' | 'phone' | 'text';
  complete?: TextInputProps['autoComplete'];
  onSubmit?: () => void;
};

export function Field({ label, value, onChange, first, secret, hint, kind = 'text', complete, onSubmit }: FieldProps) {
  const [shown, setShown] = useState(false);
  return (
    <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderColor: C.hair, gap: 2 }}>
      <Txt style={type(13.5, 18, 400, C.ink2)}>{label}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          placeholder={hint}
          placeholderTextColor="#A7AFBD"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          secureTextEntry={secret && !shown}
          autoComplete={complete}
          keyboardType={kind === 'email' ? 'email-address' : kind === 'code' ? 'number-pad' : kind === 'phone' ? 'phone-pad' : 'default'}
          inputMode={kind === 'email' ? 'email' : kind === 'code' ? 'numeric' : kind === 'phone' ? 'tel' : 'text'}
          onSubmitEditing={onSubmit}
          style={[type(17, 24, 600), { flex: 1, minWidth: 0, paddingVertical: 4, letterSpacing: kind === 'code' ? 2 : 0 }]}
        />
        {secret ? (
          <Tap accessibilityRole="button" accessibilityLabel={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} onPress={() => setShown(!shown)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
            <Txt style={type(14, 18, 600, C.blue)}>{shown ? 'Hide' : 'Show'}</Txt>
          </Tap>
        ) : null}
      </View>
    </View>
  );
}

export function Problem({ error }: { error: IdpError | null }) {
  if (!error) return null;
  const wait = error.retryAfter ? ` Try again in ${error.retryAfter >= 120 ? `${Math.ceil(error.retryAfter / 60)} minutes` : `${error.retryAfter} seconds`}.` : '';
  const left = error.attemptsRemaining ? ` ${error.attemptsRemaining} ${error.attemptsRemaining === 1 ? 'try' : 'tries'} left.` : '';
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ marginHorizontal: 20, marginTop: 12, borderRadius: 14, backgroundColor: '#FDECEA', borderLeftWidth: 4, borderColor: C.red, paddingHorizontal: 14, paddingVertical: 11 }}>
      <Txt style={type(15, 21, 600, '#7A1712')}>{`${error.message}${left}${wait}`}</Txt>
    </View>
  );
}

export function LinkRow({ label, onPress, first }: { label: string; onPress: () => void; first?: boolean }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ minHeight: 48, marginLeft: 16, paddingRight: 16, justifyContent: 'center', borderTopWidth: first ? 0 : 1, borderColor: C.hair }}>
      <Txt style={type(15.5, 21, 600, C.blue)}>{label}</Txt>
    </Tap>
  );
}

export function Fact({ label, value, first, right }: { label: string; value: string; first?: boolean; right?: ReactNode }) {
  return (
    <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, minHeight: 56, borderTopWidth: first ? 0 : 1, borderColor: C.hair, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={type(16, 21, 600)}>{value}</Txt>
        <Txt style={type(13.5, 18, 400, C.ink2)}>{label}</Txt>
      </View>
      {right}
    </View>
  );
}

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

export function TextTap({ label, says, onPress, color = C.blue }: { label: string; says: string; onPress: () => void; color?: string }) {
  return (
    <Tap accessibilityRole="button" accessibilityLabel={says} onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 8 }}>
      <Txt style={type(14.5, 20, 600, color)}>{label}</Txt>
    </Tap>
  );
}
