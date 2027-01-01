// The parts of a form an agency wrote and America draws: a question with its choices, and a step on the receipt.
import { View } from 'react-native';

import { Radio } from './controls';
import { Tap } from './motion';
import { box, edge, gray, green, ink } from './portal/page';
import { Icon, Txt } from './ui';
import { useSay } from '../hosted/say';
import { type } from '../theme';

/** One question and its choices. With `many`, more than one can be on. */
export function Choices({ ask, choices, value, many, onChange }: { ask: string; choices: string[]; value?: string | string[]; many?: boolean; onChange: (choice: string) => void }) {
  const { say } = useSay();
  const on = (choice: string) => (Array.isArray(value) ? value.includes(choice) : choice === value);
  const any = choices.some(on);
  return (
    <View style={{ ...box, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 4 }}>
      <Txt accessibilityRole="header" aria-level={2} style={type(17, 23, 600, ink)}>{ask}</Txt>
      {many ? <Txt style={type(14, 20, 400, gray)}>{say('Choose all that apply')}</Txt> : null}
      <View role={many ? 'group' : 'radiogroup'} accessibilityLabel={ask}>
        {choices.map((choice, i) => (
          <Tap key={choice} accessibilityRole={many ? 'checkbox' : 'radio'} accessibilityLabel={choice} accessibilityState={{ checked: on(choice) }} tabIndex={many || (any ? on(choice) : i === 0) ? 0 : -1} sound={!many && on(choice) ? null : 'select'} hap={!many && on(choice) ? null : 'select'} onPress={() => onChange(choice)} scale={0.99}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderTopWidth: i ? 1 : 0, borderColor: edge }}>
            <Radio on={on(choice)} />
            <Txt style={[type(16.5, 22, on(choice) ? 600 : 400, ink), { flex: 1 }]}>{choice}</Txt>
          </Tap>
        ))}
      </View>
    </View>
  );
}

export function Line({ done, title, sub, first }: { done: boolean; title: string; sub: string; first?: boolean }) {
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
