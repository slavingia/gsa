import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { C, type } from '../theme';
import { Txt } from './ui';

type Props = { label: string; hint: string; value: string; onChange: (v: string) => void; first?: boolean; numeric?: boolean };

/**
 * One of the things typed to open a chip: capitals and digits, or digits alone. The box owns its own text and only
 * reports what was typed, cleaned. Text pushed back into a box while someone types loses characters when they type
 * fast, and fights a screen reader. A value set from outside, as when saved details arrive, starts the box afresh.
 */
export function ChipField({ label, hint, value, onChange, first, numeric }: Props) {
  const [typed, setTyped] = useState(value);
  const [box, setBox] = useState({ key: 0, text: value });
  if (value !== typed) {
    setTyped(value);
    setBox((b) => ({ key: b.key + 1, text: value }));
  }
  return (
    <View style={{ marginLeft: 16, paddingRight: 16, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderColor: C.hair, gap: 2 }}>
      <Txt style={type(13.5, 18, 400, C.ink2)}>{label}</Txt>
      <TextInput
        key={box.key}
        accessibilityLabel={label}
        defaultValue={box.text}
        onChangeText={(v) => {
          const clean = v.toUpperCase().replace(numeric ? /[^0-9]/g : /[^A-Z0-9]/g, '');
          setTyped(clean);
          onChange(clean);
        }}
        placeholder={hint}
        placeholderTextColor="#A7AFBD"
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        textContentType="none"
        importantForAutofill="no"
        keyboardType={numeric ? 'number-pad' : 'default'}
        maxLength={numeric ? 6 : 14}
        style={[type(17, 22, 600), { paddingVertical: 2, letterSpacing: 1 }]}
      />
    </View>
  );
}
